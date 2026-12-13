import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { getTodayISO, PAYMENT_MODES } from "@/lib/constants";
import { isGroupActiveMember, requireGroupMember } from "@/lib/group-auth";
import { getOcrProvider } from "@/lib/ocr";
import { getStore } from "@/lib/store";
import type { NewReceiptItemInput } from "@/lib/store/types";

interface RawItemInput {
  item_name: string;
  quantity?: number;
  unit?: string;
  unit_price?: number;
  total_price?: number;
  category_id?: string;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { groupId } = await context.params;
  const access = await requireGroupMember(groupId, auth.user.user_id);
  if (access.error) return access.error;

  const receipts = await getStore().listGroupReceipts(groupId);
  return NextResponse.json({ receipts });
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
    let merchant = "";
    let billDate = getTodayISO();
    let totalAmountRaw: unknown = 0;
    let paymentMode = "UPI";
    let paidBy = auth.user.user_id;
    let categoryId = "";
    let notes = "";
    let itemsInput: RawItemInput[] = [];
    let receiptFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      merchant = String(form.get("merchant") ?? "").trim();
      billDate =
        String(form.get("bill_date") ?? getTodayISO()).trim() || getTodayISO();
      totalAmountRaw = form.get("total_amount");
      paymentMode = String(form.get("payment_mode") ?? "UPI").trim();
      paidBy = String(form.get("paid_by") ?? auth.user.user_id).trim();
      categoryId = String(form.get("category_id") ?? "").trim();
      notes = String(form.get("notes") ?? "").trim();
      const itemsJson = String(form.get("items") ?? "[]");
      try {
        const parsed = JSON.parse(itemsJson);
        if (Array.isArray(parsed)) itemsInput = parsed;
      } catch {
        return NextResponse.json(
          { error: "Invalid items JSON payload" },
          { status: 400 }
        );
      }
      const maybeFile = form.get("receipt_image");
      if (maybeFile instanceof File && maybeFile.size > 0) {
        receiptFile = maybeFile;
      }
    } else {
      const body = await req.json();
      merchant = String(body?.merchant ?? "").trim();
      billDate =
        String(body?.bill_date ?? getTodayISO()).trim() || getTodayISO();
      totalAmountRaw = body?.total_amount;
      paymentMode = String(body?.payment_mode ?? "UPI").trim();
      paidBy = String(body?.paid_by ?? auth.user.user_id).trim();
      categoryId = String(body?.category_id ?? "").trim();
      notes = String(body?.notes ?? "").trim();
      if (Array.isArray(body?.items)) {
        itemsInput = body.items;
      }
    }

    const totalAmount = Number(totalAmountRaw);
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      return NextResponse.json(
        { error: "Total bill amount must be greater than zero" },
        { status: 400 }
      );
    }

    if (!PAYMENT_MODES.includes(paymentMode as (typeof PAYMENT_MODES)[number])) {
      return NextResponse.json(
        { error: "Invalid payment mode" },
        { status: 400 }
      );
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(billDate)) {
      return NextResponse.json(
        { error: "Bill date must be in YYYY-MM-DD format" },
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
    const validCategories = await store.listActiveCategories(groupId);
    const categorySet = new Set(validCategories.map((c) => c.category_id));
    if (!categoryId || !categorySet.has(categoryId)) {
      const fallback =
        validCategories.find((c) => c.category_name === "Groceries") ||
        validCategories.find((c) => c.category_name === "Other") ||
        validCategories[0];
      if (!fallback) {
        return NextResponse.json(
          { error: "Group has no active categories" },
          { status: 400 }
        );
      }
      categoryId = fallback.category_id;
    }

    const receiptId = crypto.randomUUID();
    let imageUrl: string | null = null;
    let storagePath: string | null = null;
    let rawOcrJson: string | null = null;

    if (receiptFile) {
      const saved = await store.saveReceiptAsset(receiptId, receiptFile);
      imageUrl = saved.imageUrl;
      storagePath = saved.storagePath;
      const ocrProvider = getOcrProvider();
      const ocrRes = await ocrProvider.extractReceipt(
        Buffer.from(await receiptFile.arrayBuffer()),
        receiptFile.type
      );
      rawOcrJson = JSON.stringify(ocrRes.raw_json);
    }

    const cleanItems: NewReceiptItemInput[] = [];
    for (const raw of itemsInput) {
      const itemName = String(raw?.item_name ?? "").trim();
      if (!itemName) continue;
      const quantity = Number(raw?.quantity ?? 1);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        return NextResponse.json(
          { error: `Invalid quantity for item "${itemName}"` },
          { status: 400 }
        );
      }
      const unit = String(raw?.unit ?? "unit").trim() || "unit";
      const unitPrice = Number(raw?.unit_price ?? 0);
      const totalPrice =
        raw?.total_price !== undefined
          ? Number(raw.total_price)
          : Number((quantity * unitPrice).toFixed(2));
      if (!Number.isFinite(totalPrice) || totalPrice < 0) {
        return NextResponse.json(
          { error: `Invalid total price for item "${itemName}"` },
          { status: 400 }
        );
      }
      const itemCatId =
        raw?.category_id && categorySet.has(raw.category_id)
          ? raw.category_id
          : categoryId;

      cleanItems.push({
        item_id: crypto.randomUUID(),
        item_name: itemName,
        normalized_item_name: itemName.toLowerCase(),
        quantity,
        unit,
        unit_price: Number((unitPrice >= 0 ? unitPrice : 0).toFixed(2)),
        total_price: Number(totalPrice.toFixed(2)),
        category_id: itemCatId,
      });
    }

    const now = new Date().toISOString();
    const expenseId = crypto.randomUUID();
    const description = merchant || "Uploaded Receipt";

    await store.createReceiptWithExpenseAndItems({
      receipt_id: receiptId,
      expense_id: expenseId,
      group_id: groupId,
      image_url: imageUrl,
      storage_path: storagePath,
      merchant,
      bill_date: billDate,
      total_amount: Number(totalAmount.toFixed(2)),
      payment_mode: paymentMode,
      raw_ocr_json: rawOcrJson,
      paid_by: paidBy,
      entered_by: auth.user.user_id,
      category_id: categoryId,
      description,
      notes,
      now,
      items: cleanItems,
    });

    const itemsTotal = cleanItems.reduce((sum, i) => sum + i.total_price, 0);
    const discrepancy =
      cleanItems.length > 0
        ? Number((totalAmount - itemsTotal).toFixed(2))
        : 0;

    return NextResponse.json(
      {
        receipt: {
          receipt_id: receiptId,
          group_id: groupId,
          image_url: imageUrl,
          merchant,
          bill_date: billDate,
          total_amount: Number(totalAmount.toFixed(2)),
          payment_mode: paymentMode,
        },
        expense_id: expenseId,
        items: cleanItems,
        items_total: Number(itemsTotal.toFixed(2)),
        discrepancy,
        has_discrepancy:
          cleanItems.length > 0 && Math.abs(discrepancy) > 0.01,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create receipt error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to save receipt" },
      { status: 500 }
    );
  }
}
