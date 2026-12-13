import crypto from "node:crypto";
import fs from "node:fs";
import { getDb } from "@/lib/db";
import {
  findReceiptFileOnDisk,
  removeReceiptFileOnDisk,
  saveReceiptFile,
} from "@/lib/receipt-upload";
import type {
  AnalyticsExpenseRow,
  AnalyticsItemRow,
  AuthUser,
  CategoryRecord,
  DataStore,
  ExpenseDetailRecord,
  ExpenseFilters,
  ExpenseItemRecord,
  ExpenseListItem,
  GroupMemberWithUser,
  GroupMembership,
  GroupRecord,
  GroupSummary,
  InvitationPreview,
  InvitationRecord,
  NewReceiptItemInput,
  PendingInvitationForUser,
  ReceiptSummary,
} from "./types";

function ensureStoragePathColumn() {
  const db = getDb();
  const cols = db.prepare("PRAGMA table_info(receipts)").all() as Array<{
    name: string;
  }>;
  if (!cols.some((c) => c.name === "storage_path")) {
    db.exec("ALTER TABLE receipts ADD COLUMN storage_path TEXT");
  }
}

export class SqliteStore implements DataStore {
  async getUserByEmail(email: string): Promise<AuthUser | null> {
    const db = getDb();
    const row = db
      .prepare(
        "SELECT user_id, name, email, created_at FROM users WHERE email = ?"
      )
      .get(email) as AuthUser | undefined;
    return row ?? null;
  }

  async getUserWithHashByEmail(email: string) {
    const db = getDb();
    const row = db
      .prepare(
        "SELECT user_id, name, email, password_hash, created_at FROM users WHERE email = ?"
      )
      .get(email) as (AuthUser & { password_hash: string }) | undefined;
    return row ?? null;
  }

  async getUserWithHashById(userId: string) {
    const db = getDb();
    const row = db
      .prepare(
        "SELECT user_id, name, email, password_hash, created_at FROM users WHERE user_id = ?"
      )
      .get(userId) as (AuthUser & { password_hash: string }) | undefined;
    return row ?? null;
  }

  async createUser(input: {
    user_id: string;
    name: string;
    email: string;
    password_hash: string;
    created_at: string;
  }): Promise<AuthUser> {
    const db = getDb();
    db.prepare(
      "INSERT INTO users (user_id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)"
    ).run(
      input.user_id,
      input.name,
      input.email,
      input.password_hash,
      input.created_at
    );
    return {
      user_id: input.user_id,
      name: input.name,
      email: input.email,
      created_at: input.created_at,
    };
  }

  async updateUserProfile(
    userId: string,
    name: string,
    passwordHash?: string
  ): Promise<AuthUser> {
    const db = getDb();
    if (passwordHash) {
      db.prepare(
        "UPDATE users SET name = ?, password_hash = ? WHERE user_id = ?"
      ).run(name, passwordHash, userId);
    } else {
      db.prepare("UPDATE users SET name = ? WHERE user_id = ?").run(
        name,
        userId
      );
    }
    return db
      .prepare(
        "SELECT user_id, name, email, created_at FROM users WHERE user_id = ?"
      )
      .get(userId) as unknown as AuthUser;
  }

  async createSession(input: {
    session_id: string;
    user_id: string;
    expires_at: string;
    created_at: string;
  }): Promise<void> {
    const db = getDb();
    db.prepare(
      "INSERT INTO sessions (session_id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)"
    ).run(
      input.session_id,
      input.user_id,
      input.expires_at,
      input.created_at
    );
  }

  async getSessionWithUser(sessionId: string) {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT u.user_id, u.name, u.email, u.created_at, s.expires_at
         FROM sessions s
         JOIN users u ON u.user_id = s.user_id
         WHERE s.session_id = ?`
      )
      .get(sessionId) as (AuthUser & { expires_at: string }) | undefined;
    return row ?? null;
  }

  async deleteSession(sessionId: string): Promise<void> {
    getDb().prepare("DELETE FROM sessions WHERE session_id = ?").run(sessionId);
  }

  async deleteUserSessions(userId: string): Promise<void> {
    getDb().prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
  }

  async createPasswordReset(input: {
    token: string;
    user_id: string;
    expires_at: string;
    created_at: string;
  }): Promise<void> {
    getDb()
      .prepare(
        "INSERT INTO password_resets (token, user_id, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?)"
      )
      .run(input.token, input.user_id, input.expires_at, input.created_at);
  }

  async getPasswordReset(token: string) {
    const row = getDb()
      .prepare(
        "SELECT token, user_id, expires_at, used FROM password_resets WHERE token = ?"
      )
      .get(token) as
      | { token: string; user_id: string; expires_at: string; used: number }
      | undefined;
    if (!row) return null;
    return { ...row, used: row.used === 1 };
  }

  async markPasswordResetUsed(token: string): Promise<void> {
    getDb()
      .prepare("UPDATE password_resets SET used = 1 WHERE token = ?")
      .run(token);
  }

  async listUserGroups(userId: string): Promise<GroupSummary[]> {
    return getDb()
      .prepare(
        `SELECT g.group_id, g.group_name, g.description, g.created_by, g.currency, g.created_at, g.status,
                gm.role, gm.joined_at,
                (SELECT COUNT(*) FROM group_members gm2 WHERE gm2.group_id = g.group_id AND gm2.status = 'active') AS member_count
         FROM groups g
         JOIN group_members gm ON gm.group_id = g.group_id
         WHERE gm.user_id = ? AND gm.status = 'active' AND g.status = 'active'
         ORDER BY g.created_at DESC`
      )
      .all(userId) as unknown as GroupSummary[];
  }

  async listPendingInvitationsForEmail(
    email: string,
    nowIso: string
  ): Promise<PendingInvitationForUser[]> {
    return getDb()
      .prepare(
        `SELECT i.invitation_id, i.group_id, i.invitation_token, i.expires_at, i.created_at,
                g.group_name, g.description, g.currency, u.name AS invited_by_name
         FROM group_invitations i
         JOIN groups g ON g.group_id = i.group_id
         JOIN users u ON u.user_id = i.invited_by
         WHERE LOWER(i.invited_email) = LOWER(?)
           AND i.status = 'pending'
           AND i.expires_at > ?
           AND g.status = 'active'
         ORDER BY i.created_at DESC`
      )
      .all(email, nowIso) as unknown as PendingInvitationForUser[];
  }

  async createGroup(input: {
    group_id: string;
    group_name: string;
    description: string;
    created_by: string;
    currency: string;
    created_at: string;
    membership_id: string;
    defaultCategories: readonly string[];
  }): Promise<GroupSummary> {
    const db = getDb();
    db.exec("BEGIN");
    try {
      db.prepare(
        `INSERT INTO groups (group_id, group_name, description, created_by, currency, created_at, status)
         VALUES (?, ?, ?, ?, ?, ?, 'active')`
      ).run(
        input.group_id,
        input.group_name,
        input.description,
        input.created_by,
        input.currency,
        input.created_at
      );

      db.prepare(
        `INSERT INTO group_members (membership_id, group_id, user_id, role, joined_at, status)
         VALUES (?, ?, ?, 'admin', ?, 'active')`
      ).run(
        input.membership_id,
        input.group_id,
        input.created_by,
        input.created_at
      );

      const catStmt = db.prepare(
        `INSERT OR IGNORE INTO categories (category_id, group_id, category_name, parent_category, is_active)
         VALUES (?, ?, ?, NULL, 1)`
      );
      for (const name of input.defaultCategories) {
        catStmt.run(crypto.randomUUID(), input.group_id, name);
      }

      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    return {
      group_id: input.group_id,
      group_name: input.group_name,
      description: input.description,
      created_by: input.created_by,
      currency: input.currency,
      created_at: input.created_at,
      status: "active",
      role: "admin",
      joined_at: input.created_at,
      member_count: 1,
    };
  }

  async getActiveMembership(groupId: string, userId: string) {
    const row = getDb()
      .prepare(
        `SELECT g.group_id, g.group_name, g.description, g.created_by, g.currency, g.created_at, g.status,
                gm.membership_id, gm.role, gm.joined_at, gm.status AS member_status
         FROM groups g
         JOIN group_members gm ON gm.group_id = g.group_id
         WHERE g.group_id = ? AND g.status = 'active' AND gm.user_id = ? AND gm.status = 'active'`
      )
      .get(groupId, userId) as
      | (GroupRecord & {
          membership_id: string;
          role: "admin" | "member";
          joined_at: string;
          member_status: string;
        })
      | undefined;

    if (!row) return null;
    return {
      group: {
        group_id: row.group_id,
        group_name: row.group_name,
        description: row.description,
        created_by: row.created_by,
        currency: row.currency,
        created_at: row.created_at,
        status: row.status,
      },
      membership: {
        membership_id: row.membership_id,
        group_id: row.group_id,
        user_id: userId,
        role: row.role,
        joined_at: row.joined_at,
        status: row.member_status,
      },
    };
  }

  async updateGroup(
    groupId: string,
    updates: { group_name: string; description: string; currency: string }
  ): Promise<void> {
    getDb()
      .prepare(
        "UPDATE groups SET group_name = ?, description = ?, currency = ? WHERE group_id = ?"
      )
      .run(
        updates.group_name,
        updates.description,
        updates.currency,
        groupId
      );
  }

  async listGroupMembers(groupId: string): Promise<GroupMemberWithUser[]> {
    return getDb()
      .prepare(
        `SELECT gm.membership_id, gm.user_id, gm.role, gm.joined_at, gm.status,
                u.name, u.email
         FROM group_members gm
         JOIN users u ON u.user_id = gm.user_id
         WHERE gm.group_id = ? AND gm.status = 'active'
         ORDER BY CASE WHEN gm.role = 'admin' THEN 0 ELSE 1 END, u.name ASC`
      )
      .all(groupId) as unknown as GroupMemberWithUser[];
  }

  async getMembershipByUser(groupId: string, userId: string) {
    const row = getDb()
      .prepare(
        "SELECT membership_id, status FROM group_members WHERE group_id = ? AND user_id = ?"
      )
      .get(groupId, userId) as
      | { membership_id: string; status: string }
      | undefined;
    return row ?? null;
  }

  async addOrReactivateMember(input: {
    membership_id: string;
    group_id: string;
    user_id: string;
    role: "admin" | "member";
    joined_at: string;
    existing_membership_id?: string;
  }): Promise<void> {
    const db = getDb();
    if (input.existing_membership_id) {
      db.prepare(
        "UPDATE group_members SET status = 'active', role = ?, joined_at = ? WHERE membership_id = ?"
      ).run(input.role, input.joined_at, input.existing_membership_id);
    } else {
      db.prepare(
        "INSERT INTO group_members (membership_id, group_id, user_id, role, joined_at, status) VALUES (?, ?, ?, ?, ?, 'active')"
      ).run(
        input.membership_id,
        input.group_id,
        input.user_id,
        input.role,
        input.joined_at
      );
    }
  }

  async getActiveMemberByMembershipId(groupId: string, membershipId: string) {
    const row = getDb()
      .prepare(
        "SELECT membership_id, user_id, role FROM group_members WHERE membership_id = ? AND group_id = ? AND status = 'active'"
      )
      .get(membershipId, groupId) as
      | { membership_id: string; user_id: string; role: string }
      | undefined;
    return row ?? null;
  }

  async countActiveAdmins(groupId: string): Promise<number> {
    const row = getDb()
      .prepare(
        "SELECT COUNT(*) AS cnt FROM group_members WHERE group_id = ? AND role = 'admin' AND status = 'active'"
      )
      .get(groupId) as { cnt: number };
    return Number(row.cnt);
  }

  async updateMemberRole(
    membershipId: string,
    role: "admin" | "member"
  ): Promise<void> {
    getDb()
      .prepare("UPDATE group_members SET role = ? WHERE membership_id = ?")
      .run(role, membershipId);
  }

  async setMembershipStatus(
    groupId: string,
    userIdOrMembershipId: string,
    by: "user_id" | "membership_id",
    status: "left" | "removed"
  ): Promise<void> {
    const col = by === "user_id" ? "user_id" : "membership_id";
    getDb()
      .prepare(
        `UPDATE group_members SET status = ? WHERE group_id = ? AND ${col} = ?`
      )
      .run(status, groupId, userIdOrMembershipId);
  }

  async archiveGroup(groupId: string): Promise<void> {
    getDb()
      .prepare("UPDATE groups SET status = 'archived' WHERE group_id = ?")
      .run(groupId);
  }

  async listGroupInvitations(
    groupId: string,
    pendingOnlyAfterIso?: string
  ): Promise<InvitationRecord[]> {
    const db = getDb();
    if (pendingOnlyAfterIso) {
      return db
        .prepare(
          `SELECT invitation_id, group_id, invited_email, invitation_token, invited_by, expires_at, status, created_at
           FROM group_invitations
           WHERE group_id = ? AND status = 'pending' AND expires_at > ?
           ORDER BY created_at DESC`
        )
        .all(groupId, pendingOnlyAfterIso) as unknown as InvitationRecord[];
    }
    return db
      .prepare(
        `SELECT invitation_id, group_id, invited_email, invitation_token, invited_by, expires_at, status, created_at
         FROM group_invitations
         WHERE group_id = ?
         ORDER BY created_at DESC`
      )
      .all(groupId) as unknown as InvitationRecord[];
  }

  async createInvitation(input: InvitationRecord): Promise<void> {
    getDb()
      .prepare(
        `INSERT INTO group_invitations
         (invitation_id, group_id, invited_email, invitation_token, invited_by, expires_at, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.invitation_id,
        input.group_id,
        input.invited_email,
        input.invitation_token,
        input.invited_by,
        input.expires_at,
        input.status,
        input.created_at
      );
  }

  async revokeInvitation(invitationId: string, groupId: string): Promise<void> {
    getDb()
      .prepare(
        `UPDATE group_invitations SET status = 'revoked'
         WHERE invitation_id = ? AND group_id = ? AND status = 'pending'`
      )
      .run(invitationId, groupId);
  }

  async getInvitationByToken(token: string): Promise<InvitationPreview | null> {
    const row = getDb()
      .prepare(
        `SELECT i.invitation_id, i.group_id, i.invited_email, i.expires_at, i.status,
                g.group_name, g.description, g.currency, g.status AS group_status,
                u.name AS invited_by_name
         FROM group_invitations i
         JOIN groups g ON g.group_id = i.group_id
         JOIN users u ON u.user_id = i.invited_by
         WHERE i.invitation_token = ?`
      )
      .get(token) as InvitationPreview | undefined;
    return row ?? null;
  }

  async markInvitationStatus(
    invitationId: string,
    status: "accepted" | "expired"
  ): Promise<void> {
    getDb()
      .prepare("UPDATE group_invitations SET status = ? WHERE invitation_id = ?")
      .run(status, invitationId);
  }

  async listActiveCategories(groupId: string): Promise<CategoryRecord[]> {
    return getDb()
      .prepare(
        `SELECT category_id, group_id, category_name, parent_category, is_active
         FROM categories
         WHERE group_id = ? AND is_active = 1
         ORDER BY category_name ASC`
      )
      .all(groupId) as unknown as CategoryRecord[];
  }

  async findCategoryByName(groupId: string, categoryName: string) {
    const row = getDb()
      .prepare(
        "SELECT category_id, is_active FROM categories WHERE group_id = ? AND LOWER(category_name) = LOWER(?)"
      )
      .get(groupId, categoryName) as
      | { category_id: string; is_active: number }
      | undefined;
    if (!row) return null;
    return { category_id: row.category_id, is_active: row.is_active === 1 };
  }

  async findActiveCategoryById(
    groupId: string,
    categoryId: string
  ): Promise<CategoryRecord | null> {
    const row = getDb()
      .prepare(
        "SELECT category_id, group_id, category_name, parent_category, is_active FROM categories WHERE category_id = ? AND group_id = ? AND is_active = 1"
      )
      .get(categoryId, groupId) as CategoryRecord | undefined;
    return row ?? null;
  }

  async createCategory(input: {
    category_id: string;
    group_id: string;
    category_name: string;
    parent_category: string | null;
  }): Promise<CategoryRecord> {
    getDb()
      .prepare(
        `INSERT INTO categories (category_id, group_id, category_name, parent_category, is_active)
         VALUES (?, ?, ?, ?, 1)`
      )
      .run(
        input.category_id,
        input.group_id,
        input.category_name,
        input.parent_category
      );
    return { ...input, is_active: 1 };
  }

  async reactivateCategory(
    categoryId: string,
    categoryName: string,
    parentCategory: string | null
  ): Promise<CategoryRecord> {
    const db = getDb();
    db.prepare(
      "UPDATE categories SET is_active = 1, category_name = ?, parent_category = ? WHERE category_id = ?"
    ).run(categoryName, parentCategory, categoryId);
    return db
      .prepare("SELECT * FROM categories WHERE category_id = ?")
      .get(categoryId) as unknown as CategoryRecord;
  }

  async saveReceiptAsset(receiptId: string, file: File) {
    const saved = await saveReceiptFile(receiptId, file);
    return { imageUrl: saved.imageUrl, storagePath: saved.storedFilename };
  }

  async readReceiptAsset(receiptId: string) {
    const found = findReceiptFileOnDisk(receiptId);
    if (!found) return null;
    return {
      bytes: fs.readFileSync(found.filePath),
      mimeType: found.mimeType,
    };
  }

  async deleteReceiptAsset(receiptId: string) {
    removeReceiptFileOnDisk(receiptId);
  }

  async getReceiptBasic(receiptId: string) {
    ensureStoragePathColumn();
    const row = getDb()
      .prepare(
        "SELECT receipt_id, group_id, storage_path FROM receipts WHERE receipt_id = ?"
      )
      .get(receiptId) as
      | { receipt_id: string; group_id: string; storage_path: string | null }
      | undefined;
    return row ?? null;
  }

  async listGroupReceipts(groupId: string): Promise<ReceiptSummary[]> {
    return getDb()
      .prepare(
        `SELECT r.*, u.name AS created_by_name,
                (SELECT e.expense_id FROM expenses e WHERE e.receipt_id = r.receipt_id LIMIT 1) AS expense_id,
                (SELECT COUNT(*) FROM expense_items ei WHERE ei.receipt_id = r.receipt_id) AS item_count
         FROM receipts r
         JOIN users u ON u.user_id = r.created_by
         WHERE r.group_id = ?
         ORDER BY r.bill_date DESC, r.created_at DESC`
      )
      .all(groupId) as unknown as ReceiptSummary[];
  }

  async createReceiptWithExpenseAndItems(input: {
    receipt_id: string;
    expense_id: string;
    group_id: string;
    image_url: string | null;
    storage_path: string | null;
    merchant: string;
    bill_date: string;
    total_amount: number;
    payment_mode: string;
    raw_ocr_json: string | null;
    paid_by: string;
    entered_by: string;
    category_id: string;
    description: string;
    notes: string;
    now: string;
    items: NewReceiptItemInput[];
  }): Promise<void> {
    ensureStoragePathColumn();
    const db = getDb();
    db.exec("BEGIN");
    try {
      db.prepare(
        `INSERT INTO receipts
         (receipt_id, group_id, image_url, storage_path, merchant, bill_date, total_amount, payment_mode, processing_status, raw_ocr_json, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?, ?, ?)`
      ).run(
        input.receipt_id,
        input.group_id,
        input.image_url,
        input.storage_path,
        input.merchant,
        input.bill_date,
        input.total_amount,
        input.payment_mode,
        input.raw_ocr_json,
        input.entered_by,
        input.now
      );

      db.prepare(
        `INSERT INTO expenses
         (expense_id, group_id, paid_by, entered_by, date, amount, category_id, payment_mode, description, receipt_id, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        input.expense_id,
        input.group_id,
        input.paid_by,
        input.entered_by,
        input.bill_date,
        input.total_amount,
        input.category_id,
        input.payment_mode,
        input.description,
        input.receipt_id,
        input.notes,
        input.now,
        input.now
      );

      const itemStmt = db.prepare(
        `INSERT INTO expense_items
         (item_id, receipt_id, expense_id, item_name, normalized_item_name, quantity, unit, unit_price, total_price, category_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const item of input.items) {
        itemStmt.run(
          item.item_id,
          input.receipt_id,
          input.expense_id,
          item.item_name,
          item.normalized_item_name,
          item.quantity,
          item.unit,
          item.unit_price,
          item.total_price,
          item.category_id
        );
      }

      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }

  async listGroupExpenses(
    groupId: string,
    filters: ExpenseFilters
  ): Promise<ExpenseListItem[]> {
    const whereClauses: string[] = ["e.group_id = ?"];
    const params: (string | number)[] = [groupId];

    if (filters.startDate) {
      whereClauses.push("e.date >= ?");
      params.push(filters.startDate);
    }
    if (filters.endDate) {
      whereClauses.push("e.date <= ?");
      params.push(filters.endDate);
    }
    if (filters.categoryId) {
      whereClauses.push(
        `(e.category_id = ? OR EXISTS (SELECT 1 FROM expense_items ei WHERE ei.expense_id = e.expense_id AND ei.category_id = ?))`
      );
      params.push(filters.categoryId, filters.categoryId);
    }
    if (filters.paymentMode) {
      whereClauses.push("e.payment_mode = ?");
      params.push(filters.paymentMode);
    }
    if (filters.memberId) {
      whereClauses.push("(e.paid_by = ? OR e.entered_by = ?)");
      params.push(filters.memberId, filters.memberId);
    }
    if (filters.q) {
      const like = `%${filters.q.toLowerCase()}%`;
      whereClauses.push(
        `(LOWER(e.description) LIKE ? OR LOWER(e.notes) LIKE ? OR LOWER(COALESCE(r.merchant, '')) LIKE ? OR EXISTS (SELECT 1 FROM expense_items ei WHERE ei.expense_id = e.expense_id AND LOWER(ei.item_name) LIKE ?))`
      );
      params.push(like, like, like, like);
    }

    let limitSql = "";
    if (filters.limit && filters.limit > 0 && Number.isFinite(filters.limit)) {
      limitSql = `LIMIT ${Math.min(Math.floor(filters.limit), 200)}`;
    }

    const rows = getDb()
      .prepare(
        `SELECT e.expense_id, e.group_id, e.paid_by, e.entered_by, e.date, e.amount,
                e.category_id, e.payment_mode, e.description, e.receipt_id, e.notes,
                e.created_at, e.updated_at,
                up.name AS paid_by_name,
                ue.name AS entered_by_name,
                c.category_name,
                r.image_url AS receipt_image_url,
                r.merchant AS receipt_merchant,
                (SELECT COUNT(*) FROM expense_items ei WHERE ei.expense_id = e.expense_id) AS item_count,
                (SELECT COALESCE(SUM(ei.total_price), 0) FROM expense_items ei WHERE ei.expense_id = e.expense_id) AS items_total
         FROM expenses e
         JOIN users up ON up.user_id = e.paid_by
         JOIN users ue ON ue.user_id = e.entered_by
         JOIN categories c ON c.category_id = e.category_id
         LEFT JOIN receipts r ON r.receipt_id = e.receipt_id
         WHERE ${whereClauses.join(" AND ")}
         ORDER BY e.date DESC, e.created_at DESC
         ${limitSql}`
      )
      .all(...params) as Array<Record<string, unknown>>;

    return rows.map((row) => {
      const itemCount = Number(row.item_count ?? 0);
      const itemsTotal = Number(row.items_total ?? 0);
      const amount = Number(row.amount ?? 0);
      const discrepancy =
        itemCount > 0 ? Number((amount - itemsTotal).toFixed(2)) : 0;
      return {
        ...(row as unknown as ExpenseListItem),
        amount,
        item_count: itemCount,
        items_total: itemsTotal,
        discrepancy,
        has_discrepancy: itemCount > 0 && Math.abs(discrepancy) > 0.01,
      };
    });
  }

  async getExpenseDetail(groupId: string, expenseId: string) {
    const db = getDb();
    const expense = db
      .prepare(
        `SELECT e.*, up.name AS paid_by_name, ue.name AS entered_by_name, c.category_name,
                r.image_url AS receipt_image_url, r.merchant AS receipt_merchant,
                r.bill_date AS receipt_bill_date, r.total_amount AS receipt_total_amount,
                r.processing_status AS receipt_processing_status
         FROM expenses e
         JOIN users up ON up.user_id = e.paid_by
         JOIN users ue ON ue.user_id = e.entered_by
         JOIN categories c ON c.category_id = e.category_id
         LEFT JOIN receipts r ON r.receipt_id = e.receipt_id
         WHERE e.expense_id = ? AND e.group_id = ?`
      )
      .get(expenseId, groupId) as Record<string, unknown> | undefined;

    if (!expense) return null;

    const items = db
      .prepare(
        `SELECT ei.*, c.category_name
         FROM expense_items ei
         JOIN categories c ON c.category_id = ei.category_id
         WHERE ei.expense_id = ?
         ORDER BY ei.rowid ASC`
      )
      .all(expenseId) as unknown as ExpenseItemRecord[];

    const itemsTotal = items.reduce(
      (sum, item) => sum + Number(item.total_price || 0),
      0
    );
    const amount = Number(expense.amount || 0);
    const discrepancy =
      items.length > 0 ? Number((amount - itemsTotal).toFixed(2)) : 0;

    return {
      expense: {
        ...(expense as unknown as ExpenseDetailRecord),
        amount,
        items_total: Number(itemsTotal.toFixed(2)),
        discrepancy,
        has_discrepancy: items.length > 0 && Math.abs(discrepancy) > 0.01,
      },
      items,
    };
  }

  async getExpenseRaw(groupId: string, expenseId: string) {
    const row = getDb()
      .prepare("SELECT * FROM expenses WHERE expense_id = ? AND group_id = ?")
      .get(expenseId, groupId) as
      | {
          expense_id: string;
          group_id: string;
          paid_by: string;
          entered_by: string;
          date: string;
          amount: number;
          category_id: string;
          payment_mode: string;
          description: string;
          receipt_id: string | null;
          notes: string;
        }
      | undefined;
    return row ?? null;
  }

  async createExpense(input: {
    expense_id: string;
    group_id: string;
    paid_by: string;
    entered_by: string;
    date: string;
    amount: number;
    category_id: string;
    payment_mode: string;
    description: string;
    notes: string;
    now: string;
    receipt?: {
      receipt_id: string;
      image_url: string;
      storage_path: string;
    };
  }): Promise<ExpenseListItem> {
    ensureStoragePathColumn();
    const db = getDb();
    let receiptId: string | null = null;
    if (input.receipt) {
      receiptId = input.receipt.receipt_id;
      db.prepare(
        `INSERT INTO receipts
         (receipt_id, group_id, image_url, storage_path, merchant, bill_date, total_amount, payment_mode, processing_status, raw_ocr_json, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manual', NULL, ?, ?)`
      ).run(
        receiptId,
        input.group_id,
        input.receipt.image_url,
        input.receipt.storage_path,
        input.description,
        input.date,
        input.amount,
        input.payment_mode,
        input.entered_by,
        input.now
      );
    }

    db.prepare(
      `INSERT INTO expenses
       (expense_id, group_id, paid_by, entered_by, date, amount, category_id, payment_mode, description, receipt_id, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      input.expense_id,
      input.group_id,
      input.paid_by,
      input.entered_by,
      input.date,
      input.amount,
      input.category_id,
      input.payment_mode,
      input.description,
      receiptId,
      input.notes,
      input.now,
      input.now
    );

    const row = db
      .prepare(
        `SELECT e.*, up.name AS paid_by_name, ue.name AS entered_by_name, c.category_name,
                r.image_url AS receipt_image_url, r.merchant AS receipt_merchant
         FROM expenses e
         JOIN users up ON up.user_id = e.paid_by
         JOIN users ue ON ue.user_id = e.entered_by
         JOIN categories c ON c.category_id = e.category_id
         LEFT JOIN receipts r ON r.receipt_id = e.receipt_id
         WHERE e.expense_id = ?`
      )
      .get(input.expense_id) as unknown as ExpenseListItem;

    return {
      ...row,
      item_count: 0,
      items_total: 0,
      discrepancy: 0,
      has_discrepancy: false,
    };
  }

  async updateExpense(input: {
    expense_id: string;
    group_id: string;
    amount: number;
    description: string;
    category_id: string;
    payment_mode: string;
    paid_by: string;
    date: string;
    notes: string;
    now: string;
    receipt_id: string | null;
    items?: NewReceiptItemInput[];
  }): Promise<ExpenseListItem> {
    const db = getDb();
    db.exec("BEGIN");
    try {
      db.prepare(
        `UPDATE expenses
         SET amount = ?, description = ?, category_id = ?, payment_mode = ?, paid_by = ?, date = ?, notes = ?, updated_at = ?
         WHERE expense_id = ? AND group_id = ?`
      ).run(
        input.amount,
        input.description,
        input.category_id,
        input.payment_mode,
        input.paid_by,
        input.date,
        input.notes,
        input.now,
        input.expense_id,
        input.group_id
      );

      if (input.receipt_id) {
        db.prepare(
          `UPDATE receipts
           SET total_amount = ?, bill_date = ?, payment_mode = ?, merchant = COALESCE(NULLIF(?, ''), merchant)
           WHERE receipt_id = ?`
        ).run(
          input.amount,
          input.date,
          input.payment_mode,
          input.description,
          input.receipt_id
        );
      }

      if (Array.isArray(input.items) && input.receipt_id) {
        db.prepare("DELETE FROM expense_items WHERE expense_id = ?").run(
          input.expense_id
        );
        const itemStmt = db.prepare(
          `INSERT INTO expense_items
           (item_id, receipt_id, expense_id, item_name, normalized_item_name, quantity, unit, unit_price, total_price, category_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const item of input.items) {
          itemStmt.run(
            item.item_id,
            input.receipt_id,
            input.expense_id,
            item.item_name,
            item.normalized_item_name,
            item.quantity,
            item.unit,
            item.unit_price,
            item.total_price,
            item.category_id
          );
        }
      }

      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    return db
      .prepare(
        `SELECT e.*, up.name AS paid_by_name, ue.name AS entered_by_name, c.category_name
         FROM expenses e
         JOIN users up ON up.user_id = e.paid_by
         JOIN users ue ON ue.user_id = e.entered_by
         JOIN categories c ON c.category_id = e.category_id
         WHERE e.expense_id = ?`
      )
      .get(input.expense_id) as unknown as ExpenseListItem;
  }

  async deleteExpense(groupId: string, expenseId: string) {
    ensureStoragePathColumn();
    const db = getDb();
    const existing = db
      .prepare(
        "SELECT expense_id, receipt_id FROM expenses WHERE expense_id = ? AND group_id = ?"
      )
      .get(expenseId, groupId) as
      | { expense_id: string; receipt_id: string | null }
      | undefined;

    let deletedReceiptId: string | null = null;
    let deletedStoragePath: string | null = null;

    db.exec("BEGIN");
    try {
      db.prepare(
        "DELETE FROM expenses WHERE expense_id = ? AND group_id = ?"
      ).run(expenseId, groupId);

      if (existing?.receipt_id) {
        const remaining = db
          .prepare("SELECT COUNT(*) AS cnt FROM expenses WHERE receipt_id = ?")
          .get(existing.receipt_id) as { cnt: number };
        if (remaining.cnt === 0) {
          const rec = db
            .prepare("SELECT storage_path FROM receipts WHERE receipt_id = ?")
            .get(existing.receipt_id) as
            | { storage_path: string | null }
            | undefined;
          db.prepare("DELETE FROM receipts WHERE receipt_id = ?").run(
            existing.receipt_id
          );
          deletedReceiptId = existing.receipt_id;
          deletedStoragePath = rec?.storage_path ?? null;
        }
      }
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    return { deletedReceiptId, deletedStoragePath };
  }

  async listExpensesForAnalytics(
    groupId: string,
    startDate: string,
    endDate: string,
    memberId?: string
  ) {
    const db = getDb();
    const params: string[] = [groupId, startDate, endDate];
    let memberSql = "";
    if (memberId) {
      memberSql = " AND e.paid_by = ?";
      params.push(memberId);
    }

    const expenses = db
      .prepare(
        `SELECT e.expense_id, e.group_id, e.paid_by, up.name AS paid_by_name,
                e.entered_by, ue.name AS entered_by_name,
                e.date, e.amount, e.category_id, c.category_name,
                e.payment_mode, e.description, e.receipt_id
         FROM expenses e
         JOIN users up ON up.user_id = e.paid_by
         JOIN users ue ON ue.user_id = e.entered_by
         JOIN categories c ON c.category_id = e.category_id
         WHERE e.group_id = ? AND e.date >= ? AND e.date <= ?${memberSql}
         ORDER BY e.date DESC, e.created_at DESC`
      )
      .all(...params) as unknown as AnalyticsExpenseRow[];

    const itemsByExpense = new Map<string, AnalyticsItemRow[]>();
    if (expenses.length === 0) {
      return { expenses, itemsByExpense };
    }

    const itemParams: string[] = [groupId, startDate, endDate];
    const itemMemberSql = memberId ? " AND e.paid_by = ?" : "";
    if (memberId) itemParams.push(memberId);

    const items = db
      .prepare(
        `SELECT ei.expense_id, ei.category_id, c.category_name, ei.total_price
         FROM expense_items ei
         JOIN expenses e ON e.expense_id = ei.expense_id
         JOIN categories c ON c.category_id = ei.category_id
         WHERE e.group_id = ? AND e.date >= ? AND e.date <= ?${itemMemberSql}`
      )
      .all(...itemParams) as unknown as AnalyticsItemRow[];

    for (const item of items) {
      const list = itemsByExpense.get(item.expense_id) ?? [];
      list.push(item);
      itemsByExpense.set(item.expense_id, list);
    }

    return { expenses, itemsByExpense };
  }

  async listRecentTransactions(groupId: string, limit: number) {
    return getDb()
      .prepare(
        `SELECT e.expense_id, e.date, e.amount, e.description, e.payment_mode, e.receipt_id,
                c.category_name, up.name AS paid_by_name, ue.name AS entered_by_name,
                (SELECT COUNT(*) FROM expense_items ei WHERE ei.expense_id = e.expense_id) AS item_count
         FROM expenses e
         JOIN categories c ON c.category_id = e.category_id
         JOIN users up ON up.user_id = e.paid_by
         JOIN users ue ON ue.user_id = e.entered_by
         WHERE e.group_id = ?
         ORDER BY e.date DESC, e.created_at DESC
         LIMIT ?`
      )
      .all(groupId, limit) as unknown as Array<{
      expense_id: string;
      date: string;
      amount: number;
      description: string;
      payment_mode: string;
      receipt_id: string | null;
      category_name: string;
      paid_by_name: string;
      entered_by_name: string;
      item_count: number;
    }>;
  }
}
