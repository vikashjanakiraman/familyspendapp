export interface AuthUser {
  user_id: string;
  name: string;
  email: string;
  created_at: string;
}

export interface GroupRecord {
  group_id: string;
  group_name: string;
  description: string;
  created_by: string;
  currency: string;
  created_at: string;
  status: string;
}

export interface GroupSummary extends GroupRecord {
  role: "admin" | "member";
  joined_at: string;
  member_count: number;
}

export interface GroupMembership {
  membership_id: string;
  group_id: string;
  user_id: string;
  role: "admin" | "member";
  joined_at: string;
  status: string;
}

export interface GroupMemberWithUser {
  membership_id: string;
  user_id: string;
  role: "admin" | "member";
  joined_at: string;
  status: string;
  name: string;
  email: string;
}

export interface CategoryRecord {
  category_id: string;
  group_id: string;
  category_name: string;
  parent_category: string | null;
  is_active: boolean | number;
}

export interface InvitationRecord {
  invitation_id: string;
  group_id: string;
  invited_email: string | null;
  invitation_token: string;
  invited_by: string;
  expires_at: string;
  status: string;
  created_at: string;
}

export interface PendingInvitationForUser {
  invitation_id: string;
  group_id: string;
  invitation_token: string;
  expires_at: string;
  created_at: string;
  group_name: string;
  description: string;
  currency: string;
  invited_by_name: string;
}

export interface InvitationPreview {
  invitation_id: string;
  group_id: string;
  invited_email: string | null;
  expires_at: string;
  status: string;
  group_name: string;
  description: string;
  currency: string;
  group_status: string;
  invited_by_name: string;
}

export interface ExpenseListItem {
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
  created_at: string;
  updated_at: string;
  paid_by_name: string;
  entered_by_name: string;
  category_name: string;
  receipt_image_url: string | null;
  receipt_merchant: string | null;
  item_count: number;
  items_total: number;
  discrepancy: number;
  has_discrepancy: boolean;
}

export interface ExpenseItemRecord {
  item_id: string;
  receipt_id: string;
  expense_id: string;
  item_name: string;
  normalized_item_name: string;
  quantity: number;
  unit: string;
  unit_price: number;
  total_price: number;
  category_id: string;
  category_name: string;
}

export interface ExpenseDetailRecord {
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
  created_at: string;
  updated_at: string;
  paid_by_name: string;
  entered_by_name: string;
  category_name: string;
  receipt_image_url: string | null;
  receipt_merchant: string | null;
  receipt_bill_date: string | null;
  receipt_total_amount: number | null;
  receipt_processing_status: string | null;
  items_total: number;
  discrepancy: number;
  has_discrepancy: boolean;
}

export interface AnalyticsExpenseRow {
  expense_id: string;
  group_id: string;
  paid_by: string;
  paid_by_name: string;
  entered_by: string;
  entered_by_name: string;
  date: string;
  amount: number;
  category_id: string;
  category_name: string;
  payment_mode: string;
  description: string;
  receipt_id: string | null;
}

export interface AnalyticsItemRow {
  expense_id: string;
  category_id: string;
  category_name: string;
  total_price: number;
}

export interface ReceiptSummary {
  receipt_id: string;
  group_id: string;
  image_url: string | null;
  merchant: string;
  bill_date: string;
  total_amount: number;
  payment_mode: string;
  processing_status: string;
  created_by: string;
  created_at: string;
  created_by_name: string;
  expense_id: string | null;
  item_count: number;
}

export interface ExpenseFilters {
  q?: string;
  startDate?: string;
  endDate?: string;
  categoryId?: string;
  paymentMode?: string;
  memberId?: string;
  limit?: number;
}

export interface NewReceiptItemInput {
  item_id: string;
  item_name: string;
  normalized_item_name: string;
  quantity: number;
  unit: string;
  unit_price: number;
  total_price: number;
  category_id: string;
}

export interface DataStore {
  // Users & Auth
  getUserByEmail(email: string): Promise<AuthUser | null>;
  getUserWithHashByEmail(
    email: string
  ): Promise<(AuthUser & { password_hash: string }) | null>;
  getUserWithHashById(
    userId: string
  ): Promise<(AuthUser & { password_hash: string }) | null>;
  createUser(input: {
    user_id: string;
    name: string;
    email: string;
    password_hash: string;
    created_at: string;
  }): Promise<AuthUser>;
  updateUserProfile(
    userId: string,
    name: string,
    passwordHash?: string
  ): Promise<AuthUser>;

  // Sessions
  createSession(input: {
    session_id: string;
    user_id: string;
    expires_at: string;
    created_at: string;
  }): Promise<void>;
  getSessionWithUser(
    sessionId: string
  ): Promise<(AuthUser & { expires_at: string }) | null>;
  deleteSession(sessionId: string): Promise<void>;
  deleteUserSessions(userId: string): Promise<void>;

  // Password Resets
  createPasswordReset(input: {
    token: string;
    user_id: string;
    expires_at: string;
    created_at: string;
  }): Promise<void>;
  getPasswordReset(token: string): Promise<{
    token: string;
    user_id: string;
    expires_at: string;
    used: boolean;
  } | null>;
  markPasswordResetUsed(token: string): Promise<void>;

  // Groups & Members
  listUserGroups(userId: string): Promise<GroupSummary[]>;
  listPendingInvitationsForEmail(
    email: string,
    nowIso: string
  ): Promise<PendingInvitationForUser[]>;
  createGroup(input: {
    group_id: string;
    group_name: string;
    description: string;
    created_by: string;
    currency: string;
    created_at: string;
    membership_id: string;
    defaultCategories: readonly string[];
  }): Promise<GroupSummary>;
  getActiveMembership(
    groupId: string,
    userId: string
  ): Promise<{ group: GroupRecord; membership: GroupMembership } | null>;
  updateGroup(
    groupId: string,
    updates: { group_name: string; description: string; currency: string }
  ): Promise<void>;
  listGroupMembers(groupId: string): Promise<GroupMemberWithUser[]>;
  getMembershipByUser(
    groupId: string,
    userId: string
  ): Promise<{ membership_id: string; status: string } | null>;
  addOrReactivateMember(input: {
    membership_id: string;
    group_id: string;
    user_id: string;
    role: "admin" | "member";
    joined_at: string;
    existing_membership_id?: string;
  }): Promise<void>;
  getActiveMemberByMembershipId(
    groupId: string,
    membershipId: string
  ): Promise<{ membership_id: string; user_id: string; role: string } | null>;
  countActiveAdmins(groupId: string): Promise<number>;
  updateMemberRole(
    membershipId: string,
    role: "admin" | "member"
  ): Promise<void>;
  setMembershipStatus(
    groupId: string,
    userIdOrMembershipId: string,
    by: "user_id" | "membership_id",
    status: "left" | "removed"
  ): Promise<void>;
  archiveGroup(groupId: string): Promise<void>;

  // Invitations
  listGroupInvitations(
    groupId: string,
    pendingOnlyAfterIso?: string
  ): Promise<InvitationRecord[]>;
  createInvitation(input: InvitationRecord): Promise<void>;
  revokeInvitation(invitationId: string, groupId: string): Promise<void>;
  getInvitationByToken(token: string): Promise<InvitationPreview | null>;
  markInvitationStatus(
    invitationId: string,
    status: "accepted" | "expired"
  ): Promise<void>;

  // Categories
  listActiveCategories(groupId: string): Promise<CategoryRecord[]>;
  findCategoryByName(
    groupId: string,
    categoryName: string
  ): Promise<{ category_id: string; is_active: boolean } | null>;
  findActiveCategoryById(
    groupId: string,
    categoryId: string
  ): Promise<CategoryRecord | null>;
  createCategory(input: {
    category_id: string;
    group_id: string;
    category_name: string;
    parent_category: string | null;
  }): Promise<CategoryRecord>;
  reactivateCategory(
    categoryId: string,
    categoryName: string,
    parentCategory: string | null
  ): Promise<CategoryRecord>;

  // Receipts & Assets
  saveReceiptAsset(
    receiptId: string,
    file: File
  ): Promise<{ imageUrl: string; storagePath: string }>;
  readReceiptAsset(
    receiptId: string,
    storagePath?: string | null
  ): Promise<{ bytes: Buffer; mimeType: string } | null>;
  deleteReceiptAsset(
    receiptId: string,
    storagePath?: string | null
  ): Promise<void>;
  getReceiptBasic(
    receiptId: string
  ): Promise<{ receipt_id: string; group_id: string; storage_path: string | null } | null>;
  listGroupReceipts(groupId: string): Promise<ReceiptSummary[]>;
  createReceiptWithExpenseAndItems(input: {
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
  }): Promise<void>;

  // Expenses
  listGroupExpenses(
    groupId: string,
    filters: ExpenseFilters
  ): Promise<ExpenseListItem[]>;
  getExpenseDetail(
    groupId: string,
    expenseId: string
  ): Promise<{ expense: ExpenseDetailRecord; items: ExpenseItemRecord[] } | null>;
  getExpenseRaw(
    groupId: string,
    expenseId: string
  ): Promise<{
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
  } | null>;
  createExpense(input: {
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
  }): Promise<ExpenseListItem>;
  updateExpense(input: {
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
  }): Promise<ExpenseListItem>;
  deleteExpense(
    groupId: string,
    expenseId: string
  ): Promise<{
    deletedReceiptId: string | null;
    deletedStoragePath: string | null;
  }>;

  // Analytics
  listExpensesForAnalytics(
    groupId: string,
    startDate: string,
    endDate: string,
    memberId?: string
  ): Promise<{
    expenses: AnalyticsExpenseRow[];
    itemsByExpense: Map<string, AnalyticsItemRow[]>;
  }>;
  listRecentTransactions(
    groupId: string,
    limit: number
  ): Promise<
    Array<{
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
    }>
  >;
}
