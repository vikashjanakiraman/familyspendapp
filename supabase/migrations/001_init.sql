-- FamilySpend: Supabase PostgreSQL Schema & Storage Migration
-- Run this entire script once in your Supabase project's SQL Editor.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users
CREATE TABLE IF NOT EXISTS public.users (
  user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Sessions
CREATE TABLE IF NOT EXISTS public.sessions (
  session_id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Password Resets
CREATE TABLE IF NOT EXISTS public.password_resets (
  token TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Groups
CREATE TABLE IF NOT EXISTS public.groups (
  group_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_by UUID NOT NULL REFERENCES public.users(user_id) ON DELETE RESTRICT,
  currency TEXT NOT NULL DEFAULT 'INR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived'))
);

-- 5. Group Members
CREATE TABLE IF NOT EXISTS public.group_members (
  membership_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(group_id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'removed', 'left')),
  UNIQUE (group_id, user_id)
);

-- 6. Group Invitations
CREATE TABLE IF NOT EXISTS public.group_invitations (
  invitation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(group_id) ON DELETE CASCADE,
  invited_email TEXT,
  invitation_token TEXT NOT NULL UNIQUE,
  invited_by UUID NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Categories
CREATE TABLE IF NOT EXISTS public.categories (
  category_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(group_id) ON DELETE CASCADE,
  category_name TEXT NOT NULL,
  parent_category TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (group_id, category_name)
);

-- 8. Receipts
CREATE TABLE IF NOT EXISTS public.receipts (
  receipt_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(group_id) ON DELETE CASCADE,
  image_url TEXT,
  storage_path TEXT,
  merchant TEXT NOT NULL DEFAULT '',
  bill_date DATE NOT NULL,
  total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
  payment_mode TEXT NOT NULL,
  processing_status TEXT NOT NULL DEFAULT 'manual' CHECK (processing_status IN ('manual', 'ocr_pending', 'ocr_completed', 'ocr_failed')),
  raw_ocr_json JSONB,
  created_by UUID NOT NULL REFERENCES public.users(user_id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Expenses
CREATE TABLE IF NOT EXISTS public.expenses (
  expense_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(group_id) ON DELETE CASCADE,
  paid_by UUID NOT NULL REFERENCES public.users(user_id),
  entered_by UUID NOT NULL REFERENCES public.users(user_id),
  date DATE NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  category_id UUID NOT NULL REFERENCES public.categories(category_id),
  payment_mode TEXT NOT NULL CHECK (payment_mode IN ('Cash', 'UPI', 'Credit Card', 'Debit Card', 'Bank Transfer', 'Other')),
  description TEXT NOT NULL DEFAULT '',
  receipt_id UUID REFERENCES public.receipts(receipt_id) ON DELETE SET NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Expense Items (child line items of a receipt/expense)
CREATE TABLE IF NOT EXISTS public.expense_items (
  item_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id UUID NOT NULL REFERENCES public.receipts(receipt_id) ON DELETE CASCADE,
  expense_id UUID NOT NULL REFERENCES public.expenses(expense_id) ON DELETE CASCADE,
  item_name TEXT NOT NULL,
  normalized_item_name TEXT NOT NULL,
  quantity NUMERIC(12, 3) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit TEXT NOT NULL DEFAULT 'unit',
  unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  total_price NUMERIC(12, 2) NOT NULL CHECK (total_price >= 0),
  category_id UUID NOT NULL REFERENCES public.categories(category_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_sessions_user ON public.sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_group_members_user_active ON public.group_members(user_id, status);
CREATE INDEX IF NOT EXISTS idx_group_members_group_active ON public.group_members(group_id, status);
CREATE INDEX IF NOT EXISTS idx_invitations_token ON public.group_invitations(invitation_token);
CREATE INDEX IF NOT EXISTS idx_expenses_group_date ON public.expenses(group_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_group_category ON public.expenses(group_id, category_id);
CREATE INDEX IF NOT EXISTS idx_expenses_paid_by ON public.expenses(paid_by);
CREATE INDEX IF NOT EXISTS idx_receipts_group_date ON public.receipts(group_id, bill_date DESC);
CREATE INDEX IF NOT EXISTS idx_expense_items_expense ON public.expense_items(expense_id);
CREATE INDEX IF NOT EXISTS idx_expense_items_norm_name ON public.expense_items(normalized_item_name);

-- Private Storage bucket for uploaded receipt images
INSERT INTO storage.buckets (id, name, public)
VALUES ('receipts', 'receipts', false)
ON CONFLICT (id) DO NOTHING;

-- Enable Row Level Security (server API routes use SUPABASE_SERVICE_ROLE_KEY after validating session & group membership)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_resets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_items ENABLE ROW LEVEL SECURITY;
