import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { PAYMENT_MODES } from "@/lib/constants";
import { isGroupActiveMember, requireGroupMember } from "@/lib/group-auth";
import { getStore } from "@/lib/store";
import type { NewReceiptItemInput } from "@/lib/store/types";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ groupId: string; expenseId: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { groupId, expenseId } = await context.params;
  const access = await requireGroupMember(groupId, auth.user.user_id);
  if (access.error) return access.error;

  const detail = await getStore().getExpenseDetail(groupId, expenseId);
  if (!detail) {
    return NextResponse.json({ error: "Expense not found" }, { status: 404 });
  }

  return NextResponse.json(detail);
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ groupId: string; expenseId: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { groupId, expenseId } = await context.params;
  const access = await requireGroupMember(groupId, auth.user.user_id);
  if (access.error) return access.error;

  const store = getStore();
  const existing = await store.getExpenseRaw(groupId, expenseId);
  if (!existing) {
    return NextResponse.json({ error: "Expense not found" }, { status: 404 });
  }

  if (
    existing.entered_by !== auth.user.user_id &&
    access.membership.role !== "admin"
  ) {
    return NextResponse.json(
      { error: "You can only edit your own expenses unless you are group admin" },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const amount =
      body?.amount !== undefined ? Number(body.amount) : existing.amount;
    const description =
      body?.description !== undefined
        ? String(body.description).trim()
        : existing.description;
    const categoryId =
      body?.category_id !== undefined
        ? String(body.category_id).trim()
        : existing.category_id;
    const paymentMode =
      body?.payment_mode !== undefined
        ? String(body.payment_mode).trim()
        : existing.payment_mode;
    const paidBy =
      body?.paid_by !== undefined
        ? String(body.paid_by).trim()
        : existing.paid_by;
    const date =
      body?.date !== undefined ? String(body.date).trim() : existing.date;
    const notes =
      body?.notes !== undefined ? String(body.notes).trim() : existing.notes;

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
        { error: "Invalid date format" },
        { status: 400 }
      );
    }
    if (!(await isGroupActiveMember(groupId, paidBy))) {
      return NextResponse.json(
        { error: "Paid-by user must be an active member of this group" },
        { status: 400 }
      );
    }

    const cat = await store.findActiveCategoryById(groupId, categoryId);
    if (!cat) {
      return NextResponse.json(
        { error: "Category does not belong to this group" },
        { status: 400 }
      );
    }

    let itemsPayload: NewReceiptItemInput[] | undefined;
    if (Array.isArray(body?.items) && existing.receipt_id) {
      itemsPayload = [];
      for (const item of body.items) {
        const itemName = String(item?.item_name ?? "").trim();
        if (!itemName) continue;
        const qty = Number(item?.quantity ?? 1);
        const unit = String(item?.unit ?? "unit").trim() || "unit";
        const unitPrice = Number(item?.unit_price ?? 0);
        const totalPrice = Number(item?.total_price ?? qty * unitPrice);
        const itemCatId = String(item?.category_id || categoryId);
        itemsPayload.push({
          item_id: crypto.randomUUID(),
          item_name: itemName,
          normalized_item_name: itemName.toLowerCase(),
          quantity: qty > 0 ? qty : 1,
          unit,
          unit_price: unitPrice >= 0 ? Number(unitPrice.toFixed(2)) : 0,
          total_price: totalPrice >= 0 ? Number(totalPrice.toFixed(2)) : 0,
          category_id: itemCatId,
        });
      }
    }

    const updated = await store.updateExpense({
      expense_id: expenseId,
      group_id: groupId,
      amount: Number(amount.toFixed(2)),
      description,
      category_id: categoryId,
      payment_mode: paymentMode,
      paid_by: paidBy,
      date,
      notes,
      now: new Date().toISOString(),
      receipt_id: existing.receipt_id,
      items: itemsPayload,
    });

    return NextResponse.json({ expense: updated });
  } catch (err) {
    console.error("Update expense error:", err);
    return NextResponse.json(
      { error: "Unable to update expense" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ groupId: string; expenseId: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { groupId, expenseId } = await context.params;
  const access = await requireGroupMember(groupId, auth.user.user_id);
  if (access.error) return access.error;

  const store = getStore();
  const existing = await store.getExpenseRaw(groupId, expenseId);
  if (!existing) {
    return NextResponse.json({ error: "Expense not found" }, { status: 404 });
  }

  if (
    existing.entered_by !== auth.user.user_id &&
    access.membership.role !== "admin"
  ) {
    return NextResponse.json(
      {
        error:
          "You can only delete your own expenses unless you are group admin",
      },
      { status: 403 }
    );
  }

  const { deletedReceiptId, deletedStoragePath } = await store.deleteExpense(
    groupId,
    expenseId
  );
  if (deletedReceiptId) {
    await store.deleteReceiptAsset(deletedReceiptId, deletedStoragePath);
  }

  return NextResponse.json({ ok: true });
}
