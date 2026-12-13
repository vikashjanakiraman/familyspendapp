import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync as DatabaseSyncType } from "node:sqlite";

let dbInstance: DatabaseSyncType | null = null;
let initializedPath: string | null = null;

export function getDbPath(): string {
  return (
    process.env.FAMILYSPEND_DB_PATH ||
    path.join(process.cwd(), "data", "familyspend.db")
  );
}

export function getUploadDir(): string {
  return (
    process.env.FAMILYSPEND_UPLOAD_DIR ||
    path.join(process.cwd(), "uploads", "receipts")
  );
}

function runMigrations(db: DatabaseSyncType): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      user_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      session_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS groups (
      group_id TEXT PRIMARY KEY,
      group_name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
      currency TEXT NOT NULL DEFAULT 'INR',
      created_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived'))
    );

    CREATE TABLE IF NOT EXISTS group_members (
      membership_id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES groups(group_id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
      joined_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'removed', 'left')),
      UNIQUE (group_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS group_invitations (
      invitation_id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES groups(group_id) ON DELETE CASCADE,
      invited_email TEXT,
      invitation_token TEXT NOT NULL UNIQUE,
      invited_by TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      category_id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES groups(group_id) ON DELETE CASCADE,
      category_name TEXT NOT NULL,
      parent_category TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      UNIQUE (group_id, category_name)
    );

    CREATE TABLE IF NOT EXISTS receipts (
      receipt_id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES groups(group_id) ON DELETE CASCADE,
      image_url TEXT,
      merchant TEXT NOT NULL DEFAULT '',
      bill_date TEXT NOT NULL,
      total_amount REAL NOT NULL CHECK (total_amount >= 0),
      payment_mode TEXT NOT NULL,
      processing_status TEXT NOT NULL DEFAULT 'manual' CHECK (processing_status IN ('manual', 'ocr_pending', 'ocr_completed', 'ocr_failed')),
      raw_ocr_json TEXT,
      created_by TEXT NOT NULL REFERENCES users(user_id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expenses (
      expense_id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES groups(group_id) ON DELETE CASCADE,
      paid_by TEXT NOT NULL REFERENCES users(user_id),
      entered_by TEXT NOT NULL REFERENCES users(user_id),
      date TEXT NOT NULL,
      amount REAL NOT NULL CHECK (amount > 0),
      category_id TEXT NOT NULL REFERENCES categories(category_id),
      payment_mode TEXT NOT NULL CHECK (payment_mode IN ('Cash', 'UPI', 'Credit Card', 'Debit Card', 'Bank Transfer', 'Other')),
      description TEXT NOT NULL DEFAULT '',
      receipt_id TEXT REFERENCES receipts(receipt_id) ON DELETE SET NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expense_items (
      item_id TEXT PRIMARY KEY,
      receipt_id TEXT NOT NULL REFERENCES receipts(receipt_id) ON DELETE CASCADE,
      expense_id TEXT NOT NULL REFERENCES expenses(expense_id) ON DELETE CASCADE,
      item_name TEXT NOT NULL,
      normalized_item_name TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 1 CHECK (quantity > 0),
      unit TEXT NOT NULL DEFAULT 'unit',
      unit_price REAL NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
      total_price REAL NOT NULL CHECK (total_price >= 0),
      category_id TEXT NOT NULL REFERENCES categories(category_id)
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_group_members_user_active ON group_members(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_group_members_group_active ON group_members(group_id, status);
    CREATE INDEX IF NOT EXISTS idx_invitations_token ON group_invitations(invitation_token);
    CREATE INDEX IF NOT EXISTS idx_expenses_group_date ON expenses(group_id, date DESC);
    CREATE INDEX IF NOT EXISTS idx_expenses_group_category ON expenses(group_id, category_id);
    CREATE INDEX IF NOT EXISTS idx_expenses_paid_by ON expenses(paid_by);
    CREATE INDEX IF NOT EXISTS idx_receipts_group_date ON receipts(group_id, bill_date DESC);
    CREATE INDEX IF NOT EXISTS idx_expense_items_expense ON expense_items(expense_id);
    CREATE INDEX IF NOT EXISTS idx_expense_items_norm_name ON expense_items(normalized_item_name);
  `);
}

export function getDb(): DatabaseSyncType {
  const dbPath = getDbPath();
  if (dbInstance && initializedPath === dbPath) {
    return dbInstance;
  }
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const uploadDir = getUploadDir();
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  // Lazy load node:sqlite so Supabase deployments never depend on it at module load time
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require("node:sqlite") as typeof import("node:sqlite");
  dbInstance = new DatabaseSync(dbPath);
  initializedPath = dbPath;
  runMigrations(dbInstance);
  return dbInstance;
}
