import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { CURRENCIES, DEFAULT_CATEGORIES } from "@/lib/constants";
import { getStore } from "@/lib/store";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const store = getStore();
  const nowIso = new Date().toISOString();
  const [groups, pendingInvitations] = await Promise.all([
    store.listUserGroups(auth.user.user_id),
    store.listPendingInvitationsForEmail(auth.user.email, nowIso),
  ]);

  return NextResponse.json({ groups, pendingInvitations });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const groupName = String(body?.group_name ?? "").trim();
    const description = String(body?.description ?? "").trim();
    const requestedCurrency = String(body?.currency ?? "INR")
      .trim()
      .toUpperCase();
    const validCurrency = CURRENCIES.some((c) => c.code === requestedCurrency)
      ? requestedCurrency
      : "INR";

    if (!groupName || groupName.length < 2) {
      return NextResponse.json(
        { error: "Group name must be at least 2 characters" },
        { status: 400 }
      );
    }

    const store = getStore();
    const group = await store.createGroup({
      group_id: crypto.randomUUID(),
      group_name: groupName,
      description,
      created_by: auth.user.user_id,
      currency: validCurrency,
      created_at: new Date().toISOString(),
      membership_id: crypto.randomUUID(),
      defaultCategories: DEFAULT_CATEGORIES,
    });

    return NextResponse.json({ group }, { status: 201 });
  } catch (err) {
    console.error("Create group error:", err);
    return NextResponse.json(
      { error: "Unable to create group" },
      { status: 500 }
    );
  }
}
