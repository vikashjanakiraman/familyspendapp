"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Camera,
  Check,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  ITEM_UNITS,
  PAYMENT_MODES,
  formatCurrency,
  getTodayISO,
} from "@/lib/constants";
import { useApp } from "./AppProvider";

interface LineItemDraft {
  id: string;
  item_name: string;
  quantity: string;
  unit: string;
  unit_price: string;
  total_price: string;
  category_id: string;
}

interface UploadBillModalProps {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

export function UploadBillModal({
  open,
  onClose,
  onSaved,
}: UploadBillModalProps) {
  const {
    user,
    activeGroupId,
    activeGroup,
    members,
    categories,
    bumpDataVersion,
  } = useApp();

  const [merchant, setMerchant] = useState("");
  const [billDate, setBillDate] = useState(getTodayISO());
  const [totalAmount, setTotalAmount] = useState("");
  const [paymentMode, setPaymentMode] = useState<string>("UPI");
  const [paidBy, setPaidBy] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [notes, setNotes] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [items, setItems] = useState<LineItemDraft[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setMerchant("");
    setBillDate(getTodayISO());
    setTotalAmount("");
    setPaymentMode("UPI");
    setPaidBy(user?.user_id || members[0]?.user_id || "");
    const groceries =
      categories.find((c) => c.category_name === "Groceries") || categories[0];
    const defaultCatId = groceries?.category_id || "";
    setCategoryId(defaultCatId);
    setNotes("");
    setReceiptFile(null);
    setPreviewUrl(null);
    setItems([
      {
        id: "1",
        item_name: "",
        quantity: "1",
        unit: "unit",
        unit_price: "",
        total_price: "",
        category_id: defaultCatId,
      },
    ]);
  }, [open, user, members, categories]);

  useEffect(() => {
    if (!receiptFile) {
      setPreviewUrl(null);
      return;
    }
    if (receiptFile.type.startsWith("image/")) {
      const url = URL.createObjectURL(receiptFile);
      setPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setPreviewUrl(null);
  }, [receiptFile]);

  if (!open || !activeGroupId) return null;

  const currency = activeGroup?.currency || "INR";

  const addItemRow = () => {
    setItems((prev) => [
      ...prev,
      {
        id: String(Date.now() + Math.random()),
        item_name: "",
        quantity: "1",
        unit: "unit",
        unit_price: "",
        total_price: "",
        category_id: categoryId,
      },
    ]);
  };

  const removeItemRow = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const updateItemField = (
    id: string,
    field: keyof LineItemDraft,
    value: string
  ) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next = { ...item, [field]: value };
        if (field === "quantity" || field === "unit_price") {
          const q = Number(next.quantity);
          const up = Number(next.unit_price);
          if (Number.isFinite(q) && Number.isFinite(up) && next.unit_price !== "") {
            next.total_price = (q * up).toFixed(2).replace(/\.00$/, "");
          }
        }
        return next;
      })
    );
  };

  const filledItems = items.filter((it) => it.item_name.trim() !== "");
  const itemsSum = filledItems.reduce(
    (sum, it) => sum + (Number(it.total_price) || 0),
    0
  );
  const billTotalNum = Number(totalAmount) || 0;
  const discrepancy = Number((billTotalNum - itemsSum).toFixed(2));
  const hasDiscrepancy =
    filledItems.length > 0 && billTotalNum > 0 && Math.abs(discrepancy) > 0.01;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!Number.isFinite(billTotalNum) || billTotalNum <= 0) {
      setError("Please enter a valid total bill amount.");
      return;
    }

    const payloadItems = filledItems.map((it) => ({
      item_name: it.item_name.trim(),
      quantity: Number(it.quantity) || 1,
      unit: it.unit || "unit",
      unit_price: Number(it.unit_price) || 0,
      total_price: Number(it.total_price) || 0,
      category_id: it.category_id || categoryId,
    }));

    setSubmitting(true);
    try {
      const form = new FormData();
      form.append("merchant", merchant);
      form.append("bill_date", billDate);
      form.append("total_amount", String(billTotalNum));
      form.append("payment_mode", paymentMode);
      form.append("paid_by", paidBy || user?.user_id || "");
      form.append("category_id", categoryId);
      form.append("notes", notes);
      form.append("items", JSON.stringify(payloadItems));
      if (receiptFile) {
        form.append("receipt_image", receiptFile);
      }

      const res = await fetch(`/api/groups/${activeGroupId}/receipts`, {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save receipt");
        return;
      }

      bumpDataVersion();
      onSaved?.();
      onClose();
    } catch {
      setError("Network error while uploading bill");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
      <div className="max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Upload Bill & Line Items
            </h2>
            <p className="text-xs text-slate-500">
              Group: {activeGroup?.group_name} • Saved once without double-counting
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Receipt photo upload */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Receipt Photo / Bill Scan (optional)
            </label>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-green-300 bg-green-50/40 p-4 text-center transition hover:bg-green-50">
              <Camera className="h-6 w-6 text-green-700" />
              <span className="text-sm font-semibold text-green-800">
                {receiptFile
                  ? `Selected: ${receiptFile.name}`
                  : "Tap to take photo or upload bill"}
              </span>
              <input
                type="file"
                accept="image/*,application/pdf"
                capture="environment"
                className="hidden"
                onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
              />
            </label>
            {previewUrl && (
              <div className="mt-2 overflow-hidden rounded-xl border border-slate-200">
                <img
                  src={previewUrl}
                  alt="Receipt preview"
                  className="max-h-48 w-full object-contain bg-slate-50"
                />
              </div>
            )}
          </div>

          {/* Merchant, Date, Total */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Merchant / Store
              </label>
              <input
                type="text"
                placeholder="e.g. Reliance Fresh"
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-green-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Bill Date *
              </label>
              <input
                type="date"
                required
                value={billDate}
                onChange={(e) => setBillDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-green-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Total Bill Amount ({currency}) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                inputMode="decimal"
                placeholder="1250"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                className="w-full rounded-xl border-2 border-green-200 bg-green-50/40 px-3 py-2.5 text-base font-bold focus:border-green-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Payment Method
              </label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-green-600 focus:outline-none"
              >
                {PAYMENT_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Paid by
              </label>
              <select
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-green-600 focus:outline-none"
              >
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.name}
                    {m.user_id === user?.user_id ? " (You)" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Default Category
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-green-600 focus:outline-none"
              >
                {categories.map((c) => (
                  <option key={c.category_id} value={c.category_id}>
                    {c.category_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Line items */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Itemised Bill Details
                </h3>
                <p className="text-xs text-slate-500">
                  Add individual items (e.g. Rice 5 kg ₹350)
                </p>
              </div>
              <button
                type="button"
                onClick={addItemRow}
                className="flex items-center gap-1 rounded-xl bg-green-700 px-3 py-2 text-xs font-semibold text-white hover:bg-green-800"
              >
                <Plus className="h-3.5 w-3.5" /> Add Item
              </button>
            </div>

            <div className="space-y-2.5">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-3"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-400">
                      Item #{idx + 1}
                    </span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItemRow(item.id)}
                        className="text-red-600 hover:text-red-700"
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
                    <input
                      type="text"
                      placeholder="Item name (e.g. Rice)"
                      value={item.item_name}
                      onChange={(e) =>
                        updateItemField(item.id, "item_name", e.target.value)
                      }
                      className="col-span-2 rounded-lg border border-slate-300 px-2.5 py-2 text-sm focus:border-green-600 focus:outline-none"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      placeholder="Qty"
                      value={item.quantity}
                      onChange={(e) =>
                        updateItemField(item.id, "quantity", e.target.value)
                      }
                      className="rounded-lg border border-slate-300 px-2.5 py-2 text-sm focus:border-green-600 focus:outline-none"
                    />
                    <select
                      value={item.unit}
                      onChange={(e) =>
                        updateItemField(item.id, "unit", e.target.value)
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm focus:border-green-600 focus:outline-none"
                    >
                      {ITEM_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Unit price"
                      value={item.unit_price}
                      onChange={(e) =>
                        updateItemField(item.id, "unit_price", e.target.value)
                      }
                      className="rounded-lg border border-slate-300 px-2.5 py-2 text-sm focus:border-green-600 focus:outline-none"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Total ₹"
                      value={item.total_price}
                      onChange={(e) =>
                        updateItemField(item.id, "total_price", e.target.value)
                      }
                      className="rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-semibold focus:border-green-600 focus:outline-none"
                    />
                  </div>
                  <div className="mt-2">
                    <select
                      value={item.category_id}
                      onChange={(e) =>
                        updateItemField(item.id, "category_id", e.target.value)
                      }
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 focus:border-green-600 focus:outline-none"
                    >
                      {categories.map((c) => (
                        <option key={c.category_id} value={c.category_id}>
                          Category: {c.category_name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>

            {filledItems.length > 0 && (
              <div
                className={`mt-3 flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                  hasDiscrepancy
                    ? "border border-amber-300 bg-amber-50 text-amber-900"
                    : "bg-green-50 text-green-800"
                }`}
              >
                <div className="flex items-center gap-2">
                  {hasDiscrepancy && (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                  )}
                  <span>
                    Items total: <strong>{formatCurrency(itemsSum, currency)}</strong>
                    {billTotalNum > 0 &&
                      ` vs Bill total: ${formatCurrency(billTotalNum, currency)}`}
                  </span>
                </div>
                {hasDiscrepancy ? (
                  <span className="font-bold">
                    Difference: {formatCurrency(Math.abs(discrepancy), currency)}
                  </span>
                ) : billTotalNum > 0 ? (
                  <span className="font-bold">Matched</span>
                ) : null}
              </div>
            )}
          </div>

          <input
            type="text"
            placeholder="Optional notes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-green-600 focus:outline-none"
          />

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-green-700 px-5 py-4 text-base font-bold text-white shadow-sm transition hover:bg-green-800 disabled:opacity-60"
          >
            <Check className="h-5 w-5" />
            {submitting ? "Saving Bill..." : "Save Bill & Items"}
          </button>
        </form>
      </div>
    </div>
  );
}
