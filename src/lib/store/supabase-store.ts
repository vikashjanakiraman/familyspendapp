import crypto from "node:crypto";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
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
  GroupRecord,
  GroupSummary,
  InvitationPreview,
  InvitationRecord,
  NewReceiptItemInput,
  PendingInvitationForUser,
  ReceiptSummary,
} from "./types";

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/heic": ".heic",
  "image/heif": ".heif",
  "application/pdf": ".pdf",
};

const EXT_TO_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".heic": "image/heic",
  ".heif": "image/heif",
  ".pdf": "application/pdf",
};

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const RECEIPT_BUCKET = "receipts";

function unwrap<T>(res: {
  data: T | null;
  error: { message: string } | null;
}): NonNullable<T> {
  if (res.error) {
    throw new Error(res.error.message);
  }
  return res.data as NonNullable<T>;
}

export class SupabaseStore implements DataStore {
  private client: SupabaseClient;

  constructor(url: string, serviceRoleKey: string) {
    this.client = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async getUserByEmail(email: string): Promise<AuthUser | null> {
    const { data, error } = await this.client
      .from("users")
      .select("user_id, name, email, created_at")
      .eq("email", email)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ?? null;
  }

  async getUserWithHashByEmail(email: string) {
    const { data, error } = await this.client
      .from("users")
      .select("user_id, name, email, password_hash, created_at")
      .eq("email", email)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ?? null;
  }

  async getUserWithHashById(userId: string) {
    const { data, error } = await this.client
      .from("users")
      .select("user_id, name, email, password_hash, created_at")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ?? null;
  }

  async createUser(input: {
    user_id: string;
    name: string;
    email: string;
    password_hash: string;
    created_at: string;
  }): Promise<AuthUser> {
    const data = unwrap(
      await this.client
        .from("users")
        .insert(input)
        .select("user_id, name, email, created_at")
        .single()
    );
    return data;
  }

  async updateUserProfile(
    userId: string,
    name: string,
    passwordHash?: string
  ): Promise<AuthUser> {
    const patch = passwordHash ? { name, password_hash: passwordHash } : { name };
    const data = unwrap(
      await this.client
        .from("users")
        .update(patch)
        .eq("user_id", userId)
        .select("user_id, name, email, created_at")
        .single()
    );
    return data;
  }

  async createSession(input: {
    session_id: string;
    user_id: string;
    expires_at: string;
    created_at: string;
  }): Promise<void> {
    const { error } = await this.client.from("sessions").insert(input);
    if (error) throw new Error(error.message);
  }

  async getSessionWithUser(sessionId: string) {
    const { data, error } = await this.client
      .from("sessions")
      .select("expires_at, users(user_id, name, email, created_at)")
      .eq("session_id", sessionId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data || !data.users) return null;
    const u = (Array.isArray(data.users) ? data.users[0] : data.users) as AuthUser;
    return { ...u, expires_at: data.expires_at as string };
  }

  async deleteSession(sessionId: string): Promise<void> {
    const { error } = await this.client
      .from("sessions")
      .delete()
      .eq("session_id", sessionId);
    if (error) throw new Error(error.message);
  }

  async deleteUserSessions(userId: string): Promise<void> {
    const { error } = await this.client
      .from("sessions")
      .delete()
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
  }

  async createPasswordReset(input: {
    token: string;
    user_id: string;
    expires_at: string;
    created_at: string;
  }): Promise<void> {
    const { error } = await this.client
      .from("password_resets")
      .insert({ ...input, used: false });
    if (error) throw new Error(error.message);
  }

  async getPasswordReset(token: string) {
    const { data, error } = await this.client
      .from("password_resets")
      .select("token, user_id, expires_at, used")
      .eq("token", token)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ?? null;
  }

  async markPasswordResetUsed(token: string): Promise<void> {
    const { error } = await this.client
      .from("password_resets")
      .update({ used: true })
      .eq("token", token);
    if (error) throw new Error(error.message);
  }

  async listUserGroups(userId: string): Promise<GroupSummary[]> {
    const rows = unwrap(
      await this.client
        .from("group_members")
        .select(
          "role, joined_at, groups!inner(group_id, group_name, description, created_by, currency, created_at, status)"
        )
        .eq("user_id", userId)
        .eq("status", "active")
        .eq("groups.status", "active")
    ) as Array<{
      role: "admin" | "member";
      joined_at: string;
      groups: GroupRecord | GroupRecord[];
    }>;

    if (rows.length === 0) return [];
    const groupIds = rows.map((r) =>
      Array.isArray(r.groups) ? r.groups[0].group_id : r.groups.group_id
    );

    const activeMembers = unwrap(
      await this.client
        .from("group_members")
        .select("group_id")
        .in("group_id", groupIds)
        .eq("status", "active")
    ) as Array<{ group_id: string }>;

    const countMap = new Map<string, number>();
    for (const m of activeMembers) {
      countMap.set(m.group_id, (countMap.get(m.group_id) ?? 0) + 1);
    }

    return rows
      .map((r) => {
        const g = Array.isArray(r.groups) ? r.groups[0] : r.groups;
        return {
          ...g,
          role: r.role,
          joined_at: r.joined_at,
          member_count: countMap.get(g.group_id) ?? 1,
        };
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async listPendingInvitationsForEmail(
    email: string,
    nowIso: string
  ): Promise<PendingInvitationForUser[]> {
    const rows = unwrap(
      await this.client
        .from("group_invitations")
        .select(
          "invitation_id, group_id, invitation_token, expires_at, created_at, invited_email, groups!inner(group_name, description, currency, status), users!group_invitations_invited_by_fkey(name)"
        )
        .ilike("invited_email", email)
        .eq("status", "pending")
        .gt("expires_at", nowIso)
        .eq("groups.status", "active")
        .order("created_at", { ascending: false })
    ) as unknown as Array<{
      invitation_id: string;
      group_id: string;
      invitation_token: string;
      expires_at: string;
      created_at: string;
      groups:
        | { group_name: string; description: string; currency: string }
        | Array<{ group_name: string; description: string; currency: string }>;
      users: { name: string } | Array<{ name: string }>;
    }>;

    return rows.map((r) => {
      const grp = Array.isArray(r.groups) ? r.groups[0] : r.groups;
      const inviter = Array.isArray(r.users) ? r.users[0] : r.users;
      return {
        invitation_id: r.invitation_id,
        group_id: r.group_id,
        invitation_token: r.invitation_token,
        expires_at: r.expires_at,
        created_at: r.created_at,
        group_name: grp?.group_name ?? "",
        description: grp?.description ?? "",
        currency: grp?.currency ?? "INR",
        invited_by_name: inviter?.name ?? "Member",
      };
    });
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
    const { error: gErr } = await this.client.from("groups").insert({
      group_id: input.group_id,
      group_name: input.group_name,
      description: input.description,
      created_by: input.created_by,
      currency: input.currency,
      created_at: input.created_at,
      status: "active",
    });
    if (gErr) throw new Error(gErr.message);

    const { error: mErr } = await this.client.from("group_members").insert({
      membership_id: input.membership_id,
      group_id: input.group_id,
      user_id: input.created_by,
      role: "admin",
      joined_at: input.created_at,
      status: "active",
    });
    if (mErr) throw new Error(mErr.message);

    const catRows = input.defaultCategories.map((name) => ({
      category_id: crypto.randomUUID(),
      group_id: input.group_id,
      category_name: name,
      parent_category: null,
      is_active: true,
    }));
    const { error: cErr } = await this.client
      .from("categories")
      .insert(catRows);
    if (cErr) throw new Error(cErr.message);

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
    const { data, error } = await this.client
      .from("group_members")
      .select(
        "membership_id, group_id, user_id, role, joined_at, status, groups!inner(group_id, group_name, description, created_by, currency, created_at, status)"
      )
      .eq("group_id", groupId)
      .eq("user_id", userId)
      .eq("status", "active")
      .eq("groups.status", "active")
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return null;

    const g = (Array.isArray(data.groups)
      ? data.groups[0]
      : data.groups) as GroupRecord;
    return {
      group: g,
      membership: {
        membership_id: data.membership_id as string,
        group_id: data.group_id as string,
        user_id: data.user_id as string,
        role: data.role as "admin" | "member",
        joined_at: data.joined_at as string,
        status: data.status as string,
      },
    };
  }

  async updateGroup(
    groupId: string,
    updates: { group_name: string; description: string; currency: string }
  ): Promise<void> {
    const { error } = await this.client
      .from("groups")
      .update(updates)
      .eq("group_id", groupId);
    if (error) throw new Error(error.message);
  }

  async listGroupMembers(groupId: string): Promise<GroupMemberWithUser[]> {
    const rows = unwrap(
      await this.client
        .from("group_members")
        .select(
          "membership_id, user_id, role, joined_at, status, users!inner(name, email)"
        )
        .eq("group_id", groupId)
        .eq("status", "active")
    ) as Array<{
      membership_id: string;
      user_id: string;
      role: "admin" | "member";
      joined_at: string;
      status: string;
      users: { name: string; email: string } | Array<{ name: string; email: string }>;
    }>;

    return rows
      .map((r) => {
        const u = Array.isArray(r.users) ? r.users[0] : r.users;
        return {
          membership_id: r.membership_id,
          user_id: r.user_id,
          role: r.role,
          joined_at: r.joined_at,
          status: r.status,
          name: u.name,
          email: u.email,
        };
      })
      .sort((a, b) => {
        if (a.role !== b.role) return a.role === "admin" ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }

  async getMembershipByUser(groupId: string, userId: string) {
    const { data, error } = await this.client
      .from("group_members")
      .select("membership_id, status")
      .eq("group_id", groupId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ?? null;
  }

  async addOrReactivateMember(input: {
    membership_id: string;
    group_id: string;
    user_id: string;
    role: "admin" | "member";
    joined_at: string;
    existing_membership_id?: string;
  }): Promise<void> {
    if (input.existing_membership_id) {
      const { error } = await this.client
        .from("group_members")
        .update({
          status: "active",
          role: input.role,
          joined_at: input.joined_at,
        })
        .eq("membership_id", input.existing_membership_id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await this.client.from("group_members").insert({
        membership_id: input.membership_id,
        group_id: input.group_id,
        user_id: input.user_id,
        role: input.role,
        joined_at: input.joined_at,
        status: "active",
      });
      if (error) throw new Error(error.message);
    }
  }

  async getActiveMemberByMembershipId(groupId: string, membershipId: string) {
    const { data, error } = await this.client
      .from("group_members")
      .select("membership_id, user_id, role")
      .eq("membership_id", membershipId)
      .eq("group_id", groupId)
      .eq("status", "active")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ?? null;
  }

  async countActiveAdmins(groupId: string): Promise<number> {
    const { count, error } = await this.client
      .from("group_members")
      .select("*", { count: "exact", head: true })
      .eq("group_id", groupId)
      .eq("role", "admin")
      .eq("status", "active");
    if (error) throw new Error(error.message);
    return count ?? 0;
  }

  async updateMemberRole(
    membershipId: string,
    role: "admin" | "member"
  ): Promise<void> {
    const { error } = await this.client
      .from("group_members")
      .update({ role })
      .eq("membership_id", membershipId);
    if (error) throw new Error(error.message);
  }

  async setMembershipStatus(
    groupId: string,
    userIdOrMembershipId: string,
    by: "user_id" | "membership_id",
    status: "left" | "removed"
  ): Promise<void> {
    const { error } = await this.client
      .from("group_members")
      .update({ status })
      .eq("group_id", groupId)
      .eq(by, userIdOrMembershipId);
    if (error) throw new Error(error.message);
  }

  async archiveGroup(groupId: string): Promise<void> {
    const { error } = await this.client
      .from("groups")
      .update({ status: "archived" })
      .eq("group_id", groupId);
    if (error) throw new Error(error.message);
  }

  async listGroupInvitations(
    groupId: string,
    pendingOnlyAfterIso?: string
  ): Promise<InvitationRecord[]> {
    let q = this.client
      .from("group_invitations")
      .select(
        "invitation_id, group_id, invited_email, invitation_token, invited_by, expires_at, status, created_at"
      )
      .eq("group_id", groupId)
      .order("created_at", { ascending: false });

    if (pendingOnlyAfterIso) {
      q = q.eq("status", "pending").gt("expires_at", pendingOnlyAfterIso);
    }

    return unwrap(await q) as InvitationRecord[];
  }

  async createInvitation(input: InvitationRecord): Promise<void> {
    const { error } = await this.client.from("group_invitations").insert(input);
    if (error) throw new Error(error.message);
  }

  async revokeInvitation(invitationId: string, groupId: string): Promise<void> {
    const { error } = await this.client
      .from("group_invitations")
      .update({ status: "revoked" })
      .eq("invitation_id", invitationId)
      .eq("group_id", groupId)
      .eq("status", "pending");
    if (error) throw new Error(error.message);
  }

  async getInvitationByToken(token: string): Promise<InvitationPreview | null> {
    const { data, error } = await this.client
      .from("group_invitations")
      .select(
        "invitation_id, group_id, invited_email, expires_at, status, groups!inner(group_name, description, currency, status), users!group_invitations_invited_by_fkey(name)"
      )
      .eq("invitation_token", token)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return null;

    const g = (Array.isArray(data.groups) ? data.groups[0] : data.groups) as {
      group_name: string;
      description: string;
      currency: string;
      status: string;
    };
    const u = (Array.isArray(data.users) ? data.users[0] : data.users) as {
      name: string;
    };

    return {
      invitation_id: data.invitation_id as string,
      group_id: data.group_id as string,
      invited_email: (data.invited_email as string | null) ?? null,
      expires_at: data.expires_at as string,
      status: data.status as string,
      group_name: g.group_name,
      description: g.description,
      currency: g.currency,
      group_status: g.status,
      invited_by_name: u?.name ?? "Member",
    };
  }

  async markInvitationStatus(
    invitationId: string,
    status: "accepted" | "expired"
  ): Promise<void> {
    const { error } = await this.client
      .from("group_invitations")
      .update({ status })
      .eq("invitation_id", invitationId);
    if (error) throw new Error(error.message);
  }

  async listActiveCategories(groupId: string): Promise<CategoryRecord[]> {
    return unwrap(
      await this.client
        .from("categories")
        .select("category_id, group_id, category_name, parent_category, is_active")
        .eq("group_id", groupId)
        .eq("is_active", true)
        .order("category_name", { ascending: true })
    ) as CategoryRecord[];
  }

  async findCategoryByName(groupId: string, categoryName: string) {
    const { data, error } = await this.client
      .from("categories")
      .select("category_id, is_active")
      .eq("group_id", groupId)
      .ilike("category_name", categoryName)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    return {
      category_id: data.category_id as string,
      is_active: Boolean(data.is_active),
    };
  }

  async findActiveCategoryById(
    groupId: string,
    categoryId: string
  ): Promise<CategoryRecord | null> {
    const { data, error } = await this.client
      .from("categories")
      .select("category_id, group_id, category_name, parent_category, is_active")
      .eq("category_id", categoryId)
      .eq("group_id", groupId)
      .eq("is_active", true)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ?? null;
  }

  async createCategory(input: {
    category_id: string;
    group_id: string;
    category_name: string;
    parent_category: string | null;
  }): Promise<CategoryRecord> {
    return unwrap(
      await this.client
        .from("categories")
        .insert({ ...input, is_active: true })
        .select("*")
        .single()
    ) as CategoryRecord;
  }

  async reactivateCategory(
    categoryId: string,
    categoryName: string,
    parentCategory: string | null
  ): Promise<CategoryRecord> {
    return unwrap(
      await this.client
        .from("categories")
        .update({
          is_active: true,
          category_name: categoryName,
          parent_category: parentCategory,
        })
        .eq("category_id", categoryId)
        .select("*")
        .single()
    ) as CategoryRecord;
  }

  async saveReceiptAsset(receiptId: string, file: File) {
    if (file.size === 0) throw new Error("Uploaded receipt file is empty");
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new Error("Receipt file must be 10 MB or smaller");
    }
    const mime = file.type.toLowerCase();
    const extFromName = path.extname(file.name || "").toLowerCase();
    const ext =
      ALLOWED_MIME_TO_EXT[mime] ||
      (EXT_TO_MIME[extFromName] ? extFromName : null);
    if (!ext) {
      throw new Error(
        "Unsupported file type. Upload a JPG, PNG, WEBP, GIF, or PDF receipt."
      );
    }

    const storagePath = `${receiptId}${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    const { error } = await this.client.storage
      .from(RECEIPT_BUCKET)
      .upload(storagePath, buffer, {
        contentType: EXT_TO_MIME[ext] || mime,
        upsert: true,
      });
    if (error) throw new Error(`Receipt upload failed: ${error.message}`);

    return {
      imageUrl: `/api/receipts/${receiptId}/image`,
      storagePath,
    };
  }

  async readReceiptAsset(receiptId: string, storagePath?: string | null) {
    const target = storagePath || `${receiptId}.jpg`;
    const { data, error } = await this.client.storage
      .from(RECEIPT_BUCKET)
      .download(target);
    if (error || !data) return null;
    const ext = path.extname(target).toLowerCase();
    return {
      bytes: Buffer.from(await data.arrayBuffer()),
      mimeType: EXT_TO_MIME[ext] || data.type || "application/octet-stream",
    };
  }

  async deleteReceiptAsset(receiptId: string, storagePath?: string | null) {
    const target = storagePath || `${receiptId}.jpg`;
    await this.client.storage.from(RECEIPT_BUCKET).remove([target]);
  }

  async getReceiptBasic(receiptId: string) {
    const { data, error } = await this.client
      .from("receipts")
      .select("receipt_id, group_id, storage_path")
      .eq("receipt_id", receiptId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ?? null;
  }

  async listGroupReceipts(groupId: string): Promise<ReceiptSummary[]> {
    const rows = unwrap(
      await this.client
        .from("receipts")
        .select(
          "*, users!receipts_created_by_fkey(name), expenses(expense_id), expense_items(item_id)"
        )
        .eq("group_id", groupId)
        .order("bill_date", { ascending: false })
        .order("created_at", { ascending: false })
    ) as Array<
      Record<string, unknown> & {
        users?: { name: string } | Array<{ name: string }>;
        expenses?: Array<{ expense_id: string }>;
        expense_items?: Array<{ item_id: string }>;
      }
    >;

    return rows.map((r) => {
      const creator = Array.isArray(r.users) ? r.users[0] : r.users;
      return {
        receipt_id: r.receipt_id as string,
        group_id: r.group_id as string,
        image_url: (r.image_url as string | null) ?? null,
        merchant: String(r.merchant ?? ""),
        bill_date: String(r.bill_date),
        total_amount: Number(r.total_amount),
        payment_mode: String(r.payment_mode),
        processing_status: String(r.processing_status),
        created_by: String(r.created_by),
        created_at: String(r.created_at),
        created_by_name: creator?.name ?? "Member",
        expense_id: r.expenses?.[0]?.expense_id ?? null,
        item_count: r.expense_items?.length ?? 0,
      };
    });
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
    let parsedOcr: unknown = null;
    if (input.raw_ocr_json) {
      try {
        parsedOcr = JSON.parse(input.raw_ocr_json);
      } catch {
        parsedOcr = null;
      }
    }

    const { error: rErr } = await this.client.from("receipts").insert({
      receipt_id: input.receipt_id,
      group_id: input.group_id,
      image_url: input.image_url,
      storage_path: input.storage_path,
      merchant: input.merchant,
      bill_date: input.bill_date,
      total_amount: input.total_amount,
      payment_mode: input.payment_mode,
      processing_status: "manual",
      raw_ocr_json: parsedOcr,
      created_by: input.entered_by,
      created_at: input.now,
    });
    if (rErr) throw new Error(rErr.message);

    const { error: eErr } = await this.client.from("expenses").insert({
      expense_id: input.expense_id,
      group_id: input.group_id,
      paid_by: input.paid_by,
      entered_by: input.entered_by,
      date: input.bill_date,
      amount: input.total_amount,
      category_id: input.category_id,
      payment_mode: input.payment_mode,
      description: input.description,
      receipt_id: input.receipt_id,
      notes: input.notes,
      created_at: input.now,
      updated_at: input.now,
    });
    if (eErr) throw new Error(eErr.message);

    if (input.items.length > 0) {
      const rows = input.items.map((it) => ({
        item_id: it.item_id,
        receipt_id: input.receipt_id,
        expense_id: input.expense_id,
        item_name: it.item_name,
        normalized_item_name: it.normalized_item_name,
        quantity: it.quantity,
        unit: it.unit,
        unit_price: it.unit_price,
        total_price: it.total_price,
        category_id: it.category_id,
      }));
      const { error: iErr } = await this.client
        .from("expense_items")
        .insert(rows);
      if (iErr) throw new Error(iErr.message);
    }
  }

  async listGroupExpenses(
    groupId: string,
    filters: ExpenseFilters
  ): Promise<ExpenseListItem[]> {
    let query = this.client
      .from("expenses")
      .select(
        `expense_id, group_id, paid_by, entered_by, date, amount, category_id, payment_mode, description, receipt_id, notes, created_at, updated_at,
         paid_by_user:users!expenses_paid_by_fkey(name),
         entered_by_user:users!expenses_entered_by_fkey(name),
         categories!inner(category_name),
         receipts(image_url, merchant),
         expense_items(total_price, item_name, category_id)`
      )
      .eq("group_id", groupId)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false });

    if (filters.startDate) query = query.gte("date", filters.startDate);
    if (filters.endDate) query = query.lte("date", filters.endDate);
    if (filters.paymentMode) query = query.eq("payment_mode", filters.paymentMode);
    if (filters.memberId) {
      query = query.or(
        `paid_by.eq.${filters.memberId},entered_by.eq.${filters.memberId}`
      );
    }

    const rows = unwrap(await query) as Array<Record<string, unknown>>;

    const qLower = filters.q?.trim().toLowerCase() || "";
    const mapped: ExpenseListItem[] = [];

    for (const r of rows) {
      const items = (r.expense_items as Array<{
        total_price: number;
        item_name: string;
        category_id: string;
      }>) ?? [];

      if (filters.categoryId) {
        const matchesCat =
          r.category_id === filters.categoryId ||
          items.some((it) => it.category_id === filters.categoryId);
        if (!matchesCat) continue;
      }

      const rec = Array.isArray(r.receipts) ? r.receipts[0] : r.receipts;
      const receiptMerchant =
        (rec as { merchant?: string } | null)?.merchant ?? null;

      if (qLower) {
        const match =
          String(r.description ?? "")
            .toLowerCase()
            .includes(qLower) ||
          String(r.notes ?? "")
            .toLowerCase()
            .includes(qLower) ||
          String(receiptMerchant ?? "")
            .toLowerCase()
            .includes(qLower) ||
          items.some((it) => it.item_name.toLowerCase().includes(qLower));
        if (!match) continue;
      }

      const paidUser = Array.isArray(r.paid_by_user)
        ? r.paid_by_user[0]
        : r.paid_by_user;
      const enteredUser = Array.isArray(r.entered_by_user)
        ? r.entered_by_user[0]
        : r.entered_by_user;
      const cat = Array.isArray(r.categories) ? r.categories[0] : r.categories;

      const amount = Number(r.amount);
      const itemCount = items.length;
      const itemsTotal = Number(
        items.reduce((s, it) => s + Number(it.total_price || 0), 0).toFixed(2)
      );
      const discrepancy =
        itemCount > 0 ? Number((amount - itemsTotal).toFixed(2)) : 0;

      mapped.push({
        expense_id: r.expense_id as string,
        group_id: r.group_id as string,
        paid_by: r.paid_by as string,
        entered_by: r.entered_by as string,
        date: String(r.date),
        amount,
        category_id: r.category_id as string,
        payment_mode: String(r.payment_mode),
        description: String(r.description ?? ""),
        receipt_id: (r.receipt_id as string | null) ?? null,
        notes: String(r.notes ?? ""),
        created_at: String(r.created_at),
        updated_at: String(r.updated_at),
        paid_by_name: (paidUser as { name?: string })?.name ?? "Member",
        entered_by_name: (enteredUser as { name?: string })?.name ?? "Member",
        category_name:
          (cat as { category_name?: string })?.category_name ?? "Other",
        receipt_image_url:
          (rec as { image_url?: string } | null)?.image_url ?? null,
        receipt_merchant: receiptMerchant,
        item_count: itemCount,
        items_total: itemsTotal,
        discrepancy,
        has_discrepancy: itemCount > 0 && Math.abs(discrepancy) > 0.01,
      });

      if (
        filters.limit &&
        filters.limit > 0 &&
        mapped.length >= Math.min(filters.limit, 200)
      ) {
        break;
      }
    }

    return mapped;
  }

  async getExpenseDetail(groupId: string, expenseId: string) {
    const { data, error } = await this.client
      .from("expenses")
      .select(
        `*,
         paid_by_user:users!expenses_paid_by_fkey(name),
         entered_by_user:users!expenses_entered_by_fkey(name),
         categories!inner(category_name),
         receipts(image_url, merchant, bill_date, total_amount, processing_status)`
      )
      .eq("expense_id", expenseId)
      .eq("group_id", groupId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return null;

    const itemRows = unwrap(
      await this.client
        .from("expense_items")
        .select("*, categories!inner(category_name)")
        .eq("expense_id", expenseId)
    ) as Array<
      Record<string, unknown> & {
        categories?: { category_name: string } | Array<{ category_name: string }>;
      }
    >;

    const items: ExpenseItemRecord[] = itemRows.map((it) => {
      const cat = Array.isArray(it.categories)
        ? it.categories[0]
        : it.categories;
      return {
        item_id: it.item_id as string,
        receipt_id: it.receipt_id as string,
        expense_id: it.expense_id as string,
        item_name: String(it.item_name),
        normalized_item_name: String(it.normalized_item_name),
        quantity: Number(it.quantity),
        unit: String(it.unit),
        unit_price: Number(it.unit_price),
        total_price: Number(it.total_price),
        category_id: it.category_id as string,
        category_name: cat?.category_name ?? "Other",
      };
    });

    const paidUser = Array.isArray(data.paid_by_user)
      ? data.paid_by_user[0]
      : data.paid_by_user;
    const enteredUser = Array.isArray(data.entered_by_user)
      ? data.entered_by_user[0]
      : data.entered_by_user;
    const cat = Array.isArray(data.categories)
      ? data.categories[0]
      : data.categories;
    const rec = Array.isArray(data.receipts) ? data.receipts[0] : data.receipts;

    const amount = Number(data.amount);
    const itemsTotal = items.reduce(
      (sum, it) => sum + Number(it.total_price || 0),
      0
    );
    const discrepancy =
      items.length > 0 ? Number((amount - itemsTotal).toFixed(2)) : 0;

    const expense: ExpenseDetailRecord = {
      expense_id: data.expense_id as string,
      group_id: data.group_id as string,
      paid_by: data.paid_by as string,
      entered_by: data.entered_by as string,
      date: String(data.date),
      amount,
      category_id: data.category_id as string,
      payment_mode: String(data.payment_mode),
      description: String(data.description ?? ""),
      receipt_id: (data.receipt_id as string | null) ?? null,
      notes: String(data.notes ?? ""),
      created_at: String(data.created_at),
      updated_at: String(data.updated_at),
      paid_by_name: (paidUser as { name?: string })?.name ?? "Member",
      entered_by_name: (enteredUser as { name?: string })?.name ?? "Member",
      category_name:
        (cat as { category_name?: string })?.category_name ?? "Other",
      receipt_image_url:
        (rec as { image_url?: string } | null)?.image_url ?? null,
      receipt_merchant:
        (rec as { merchant?: string } | null)?.merchant ?? null,
      receipt_bill_date:
        (rec as { bill_date?: string } | null)?.bill_date ?? null,
      receipt_total_amount:
        (rec as { total_amount?: number } | null)?.total_amount !== undefined
          ? Number((rec as { total_amount: number }).total_amount)
          : null,
      receipt_processing_status:
        (rec as { processing_status?: string } | null)?.processing_status ??
        null,
      items_total: Number(itemsTotal.toFixed(2)),
      discrepancy,
      has_discrepancy: items.length > 0 && Math.abs(discrepancy) > 0.01,
    };

    return { expense, items };
  }

  async getExpenseRaw(groupId: string, expenseId: string) {
    const { data, error } = await this.client
      .from("expenses")
      .select("*")
      .eq("expense_id", expenseId)
      .eq("group_id", groupId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    return { ...data, amount: Number(data.amount) };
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
    let receiptId: string | null = null;
    if (input.receipt) {
      receiptId = input.receipt.receipt_id;
      const { error: rErr } = await this.client.from("receipts").insert({
        receipt_id: receiptId,
        group_id: input.group_id,
        image_url: input.receipt.image_url,
        storage_path: input.receipt.storage_path,
        merchant: input.description,
        bill_date: input.date,
        total_amount: input.amount,
        payment_mode: input.payment_mode,
        processing_status: "manual",
        raw_ocr_json: null,
        created_by: input.entered_by,
        created_at: input.now,
      });
      if (rErr) throw new Error(rErr.message);
    }

    const { error: eErr } = await this.client.from("expenses").insert({
      expense_id: input.expense_id,
      group_id: input.group_id,
      paid_by: input.paid_by,
      entered_by: input.entered_by,
      date: input.date,
      amount: input.amount,
      category_id: input.category_id,
      payment_mode: input.payment_mode,
      description: input.description,
      receipt_id: receiptId,
      notes: input.notes,
      created_at: input.now,
      updated_at: input.now,
    });
    if (eErr) throw new Error(eErr.message);

    const detail = await this.getExpenseDetail(input.group_id, input.expense_id);
    return {
      ...detail!.expense,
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
    const { error } = await this.client
      .from("expenses")
      .update({
        amount: input.amount,
        description: input.description,
        category_id: input.category_id,
        payment_mode: input.payment_mode,
        paid_by: input.paid_by,
        date: input.date,
        notes: input.notes,
        updated_at: input.now,
      })
      .eq("expense_id", input.expense_id)
      .eq("group_id", input.group_id);
    if (error) throw new Error(error.message);

    if (input.receipt_id) {
      await this.client
        .from("receipts")
        .update({
          total_amount: input.amount,
          bill_date: input.date,
          payment_mode: input.payment_mode,
          ...(input.description ? { merchant: input.description } : {}),
        })
        .eq("receipt_id", input.receipt_id);
    }

    if (Array.isArray(input.items) && input.receipt_id) {
      await this.client
        .from("expense_items")
        .delete()
        .eq("expense_id", input.expense_id);
      if (input.items.length > 0) {
        await this.client.from("expense_items").insert(
          input.items.map((it) => ({
            ...it,
            receipt_id: input.receipt_id,
            expense_id: input.expense_id,
          }))
        );
      }
    }

    const detail = await this.getExpenseDetail(input.group_id, input.expense_id);
    return {
      ...detail!.expense,
      item_count: detail!.items.length,
    };
  }

  async deleteExpense(groupId: string, expenseId: string) {
    const existing = await this.getExpenseRaw(groupId, expenseId);
    const { error } = await this.client
      .from("expenses")
      .delete()
      .eq("expense_id", expenseId)
      .eq("group_id", groupId);
    if (error) throw new Error(error.message);

    let deletedReceiptId: string | null = null;
    let deletedStoragePath: string | null = null;

    if (existing?.receipt_id) {
      const { count } = await this.client
        .from("expenses")
        .select("*", { count: "exact", head: true })
        .eq("receipt_id", existing.receipt_id);
      if ((count ?? 0) === 0) {
        const rec = await this.getReceiptBasic(existing.receipt_id);
        await this.client
          .from("receipts")
          .delete()
          .eq("receipt_id", existing.receipt_id);
        deletedReceiptId = existing.receipt_id;
        deletedStoragePath = rec?.storage_path ?? null;
      }
    }

    return { deletedReceiptId, deletedStoragePath };
  }

  async listExpensesForAnalytics(
    groupId: string,
    startDate: string,
    endDate: string,
    memberId?: string
  ) {
    let q = this.client
      .from("expenses")
      .select(
        `expense_id, group_id, paid_by, entered_by, date, amount, category_id, payment_mode, description, receipt_id,
         paid_by_user:users!expenses_paid_by_fkey(name),
         entered_by_user:users!expenses_entered_by_fkey(name),
         categories!inner(category_name)`
      )
      .eq("group_id", groupId)
      .gte("date", startDate)
      .lte("date", endDate)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false });

    if (memberId) q = q.eq("paid_by", memberId);

    const rows = unwrap(await q) as Array<Record<string, unknown>>;
    const expenses: AnalyticsExpenseRow[] = rows.map((r) => {
      const paidUser = Array.isArray(r.paid_by_user)
        ? r.paid_by_user[0]
        : r.paid_by_user;
      const enteredUser = Array.isArray(r.entered_by_user)
        ? r.entered_by_user[0]
        : r.entered_by_user;
      const cat = Array.isArray(r.categories) ? r.categories[0] : r.categories;
      return {
        expense_id: r.expense_id as string,
        group_id: r.group_id as string,
        paid_by: r.paid_by as string,
        paid_by_name: (paidUser as { name?: string })?.name ?? "Member",
        entered_by: r.entered_by as string,
        entered_by_name: (enteredUser as { name?: string })?.name ?? "Member",
        date: String(r.date),
        amount: Number(r.amount),
        category_id: r.category_id as string,
        category_name:
          (cat as { category_name?: string })?.category_name ?? "Other",
        payment_mode: String(r.payment_mode),
        description: String(r.description ?? ""),
        receipt_id: (r.receipt_id as string | null) ?? null,
      };
    });

    const itemsByExpense = new Map<string, AnalyticsItemRow[]>();
    if (expenses.length === 0) return { expenses, itemsByExpense };

    const expenseIds = expenses.map((e) => e.expense_id);
    const itemRows = unwrap(
      await this.client
        .from("expense_items")
        .select("expense_id, category_id, total_price, categories!inner(category_name)")
        .in("expense_id", expenseIds)
    ) as Array<Record<string, unknown>>;

    for (const it of itemRows) {
      const cat = Array.isArray(it.categories) ? it.categories[0] : it.categories;
      const expId = it.expense_id as string;
      const list = itemsByExpense.get(expId) ?? [];
      list.push({
        expense_id: expId,
        category_id: it.category_id as string,
        category_name:
          (cat as { category_name?: string })?.category_name ?? "Other",
        total_price: Number(it.total_price),
      });
      itemsByExpense.set(expId, list);
    }

    return { expenses, itemsByExpense };
  }

  async listRecentTransactions(groupId: string, limit: number) {
    const items = await this.listGroupExpenses(groupId, { limit });
    return items.map((e) => ({
      expense_id: e.expense_id,
      date: e.date,
      amount: e.amount,
      description: e.description,
      payment_mode: e.payment_mode,
      receipt_id: e.receipt_id,
      category_name: e.category_name,
      paid_by_name: e.paid_by_name,
      entered_by_name: e.entered_by_name,
      item_count: e.item_count,
    }));
  }
}
