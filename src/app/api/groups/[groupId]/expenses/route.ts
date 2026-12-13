import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { getTodayISO, PAYMENT_MODES } from "@/lib/constants";
import { isGroupActiveMember, requireGroupMember } from "@/lib/group-auth";
import { getStore } from "@/lib/store";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { groupId } = await context.params;
  const access = await requireGroupMember(groupId, auth.user.user_id);
  if (access.error) return access.error;

  const { searchParams } = new URL(req.url);
  const limitParam = Number(searchParams.get("limit") ?? 0);

  const expenses = await getStore().listGroupExpenses(groupId, {
    q: String(searchParams.get("q") ?? "").trim() || undefined,
    startDate: String(searchParams.get("startDate") ?? "").trim() || undefined,
    endDate: String(searchParams.get("endDate") ?? "").trim() || undefined,
    categoryId:
      String(searchParams.get("categoryId") ?? "").trim() || undefined,
    paymentMode:
      String(searchParams.get("paymentMode") ?? "").trim() || undefined,
    memberId: String(searchParams.get("memberId") ?? "").trim() || undefined,
    limit: limitParam > 0 && Number.isFinite(limitParam) ? limitParam : undefined,
  });

  return NextResponse.json({ expenses });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { groupId } = await context.params;
  const access = await requireGroupMember(groupId, auth.user.user_id);
  if (access.error) return access.error;

  try {
    const contentType = req.headers.get("content-type") || "";
    let amountRaw: unknown;
    let description = "";
    let categoryId = "";
    let paymentMode = "UPI";
    let paidBy = auth.user.user_id;
    let date = getTodayISO();
    let notes = "";
    let receiptFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      amountRaw = form.get("amount");
      description = String(form.get("description") ?? "").trim();
      categoryId = String(form.get("category_id") ?? "").trim();
      paymentMode = String(form.get("payment_mode") ?? "UPI").trim();
      paidBy = String(form.get("paid_by") ?? auth.user.user_id).trim();
      date = String(form.get("date") ?? getTodayISO()).trim() || getTodayISO();
      notes = String(form.get("notes") ?? "").trim();
      const maybeFile = form.get("receipt_image");
      if (maybeFile instanceof File && maybeFile.size > 0) {
        receiptFile = maybeFile;
      }
    } else {
      const body = await req.json();
      amountRaw = body?.amount;
      description = String(body?.description ?? "").trim();
      categoryId = String(body?.category_id ?? "").trim();
      paymentMode = String(body?.payment_mode ?? "UPI").trim();
      paidBy = String(body?.paid_by ?? auth.user.user_id).trim();
      date = String(body?.date ?? getTodayISO()).trim() || getTodayISO();
      notes = String(body?.notes ?? "").trim();
    }

    const amount = Number(amountRaw);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Amount must be greater than zero" },
        { status: 400 }
      );
    }

    if (!PAYMENT_MODES.includes(paymentMode as (typeof PAYMENT_MODES)[number])) {
      return NextResponse.json(
        { error: "Invalid payment mode" },
        { status: 400 }
      );
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json(
        { error: "Date must be in YYYY-MM-DD format" },
        { status: 400 }
      );
    }

    if (!(await isGroupActiveMember(groupId, paidBy))) {
      return NextResponse.json(
        { error: "Paid-by user must be an active member of this group" },
        { status: 400 }
      );
    }

    const store = getStore();
    const cat = await store.findActiveCategoryById(groupId, categoryId);
    if (!cat) {
      return NextResponse.json(
        { error: "Selected category does not belong to this group" },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    let receiptInfo:
      | { receipt_id: string; image_url: string; storage_path: string }
      | undefined;

    if (receiptFile) {
      const receiptId = crypto.randomUUID();
      const saved = await store.saveReceiptAsset(receiptId, receiptFile);
      receiptInfo = {
        receipt_id: receiptId,
        image_url: saved.imageUrl,
        storage_path: saved.storagePath,
      };
    }

    const created = await store.createExpense({
      expense_id: crypto.randomUUID(),
      group_id: groupId,
      paid_by: paidBy,
      entered_by: auth.user.user_id,
      date,
      amount: Number(amount.toFixed(2)),
      category_id: categoryId,
      payment_mode: paymentMode,
      description,
      notes,
      now,
      receipt: receiptInfo,
    });

    return NextResponse.json({ expense: created }, { status: 201 });
  } catch (err) {
    console.error("Create expense error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to add expense" },
      { status: 500 }
    );
  }
}
