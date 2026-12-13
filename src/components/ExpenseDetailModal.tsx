"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Edit3,
  Receipt,
  Trash2,
  X,
} from "lucide-react";
import { formatCurrency } from "@/lib/constants";
import { useApp } from "./AppProvider";
import { EditableExpense } from "./AddExpenseModal";

interface ExpenseDetailItem {
  item_id: string;
  item_name: string;
  quantity: number;
  unit: string;
  unit_price: number;
  total_price: number;
  category_name: string;
}

interface ExpenseDetailRecord {
  expense_id: string;
  group_id: string;
  paid_by: string;
  entered_by: string;
  paid_by_name: string;
  entered_by_name: string;
  date: string;
  amount: number;
  category_id: string;
  category_name: string;
  payment_mode: string;
  description: string;
  notes: string;
  receipt_id: string | null;
  receipt_image_url: string | null;
  receipt_merchant: string | null;
  items_total: number;
  discrepancy: number;
  has_discrepancy: boolean;
}

interface ExpenseDetailModalProps {
  expenseId: string | null;
  onClose: () => void;
  onEdit: (expense: EditableExpense) => void;
  onDeleted: () => void;
}

export function ExpenseDetailModal({
  expenseId,
  onClose,
  onEdit,
  onDeleted,
}: ExpenseDetailModalProps) {
  const { user, activeGroupId, activeGroup, bumpDataVersion } = useApp();
  const [detail, setDetail] = useState<ExpenseDetailRecord | null>(null);
  const [items, setItems] = useState<ExpenseDetailItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!expenseId || !activeGroupId) {
      setDetail(null);
      setItems([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError("");
    fetch(`/api/groups/${activeGroupId}/expenses/${expenseId}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load expense");
        if (!cancelled) {
          setDetail(data.expense);
          setItems(data.items ?? []);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [expenseId, activeGroupId]);

  if (!expenseId || !activeGroupId) return null;

  const currency = activeGroup?.currency || "INR";
  const canModify =
    detail &&
    (detail.entered_by === user?.user_id || activeGroup?.role === "admin");

  const handleDelete = async () => {
    if (!detail) return;
    if (!window.confirm("Delete this expense permanently?")) return;

    setDeleting(true);
    try {
      const res = await fetch(
        `/api/groups/${activeGroupId}/expenses/${detail.expense_id}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to delete expense");
        return;
      }
      bumpDataVersion();
      onDeleted();
      onClose();
    } catch {
      setError("Network error deleting expense");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            Transaction Details
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading && (
          <div className="py-10 text-center text-sm text-slate-500">
            Loading details...
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {detail && !loading && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-green-50 p-4 text-center">
              <div className="text-xs font-semibold uppercase tracking-wide text-green-700">
                {detail.category_name} • {detail.payment_mode}
              </div>
              <div className="mt-1 text-3xl font-extrabold text-slate-900">
                {formatCurrency(detail.amount, currency)}
              </div>
              <div className="mt-1 text-sm font-medium text-slate-700">
                {detail.description || detail.receipt_merchant || "Expense"}
              </div>
              <div className="mt-1 text-xs text-slate-500">{detail.date}</div>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 p-3.5 text-sm">
              <div>
                <div className="text-xs text-slate-500">Paid by</div>
                <div className="font-semibold text-slate-900">
                  {detail.paid_by_name}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Entered by</div>
                <div className="font-semibold text-slate-900">
                  {detail.entered_by_name}
                </div>
              </div>
              {detail.notes && (
                <div className="col-span-2 border-t border-slate-100 pt-2">
                  <div className="text-xs text-slate-500">Notes</div>
                  <div className="text-slate-800">{detail.notes}</div>
                </div>
              )}
            </div>

            {detail.receipt_image_url && (
              <div className="rounded-2xl border border-slate-200 p-3">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <Receipt className="h-4 w-4 text-green-700" />
                  Uploaded Receipt
                </div>
                <a
                  href={detail.receipt_image_url}
                  target="_blank"
                  rel="noreferrer"
                  className="block overflow-hidden rounded-xl border border-slate-100 bg-slate-50"
                >
                  <img
                    src={detail.receipt_image_url}
                    alt="Receipt"
                    className="max-h-64 w-full object-contain"
                  />
                </a>
              </div>
            )}

            {items.length > 0 && (
              <div className="rounded-2xl border border-slate-200 p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Itemised Bill ({items.length} items)
                  </h3>
                  <span className="text-xs font-semibold text-slate-600">
                    Sum: {formatCurrency(detail.items_total, currency)}
                  </span>
                </div>

                {detail.has_discrepancy && (
                  <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      Items total ({formatCurrency(detail.items_total, currency)})
                      differs from receipt total (
                      {formatCurrency(detail.amount, currency)}) by{" "}
                      {formatCurrency(Math.abs(detail.discrepancy), currency)}.
                    </span>
                  </div>
                )}

                <div className="divide-y divide-slate-100">
                  {items.map((item) => (
                    <div
                      key={item.item_id}
                      className="flex items-center justify-between py-2 text-sm"
                    >
                      <div>
                        <div className="font-medium text-slate-900">
                          {item.item_name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {item.quantity} {item.unit}
                          {item.unit_price > 0
                            ? ` × ${formatCurrency(item.unit_price, currency)}`
                            : ""}{" "}
                          • {item.category_name}
                        </div>
                      </div>
                      <div className="font-semibold text-slate-900">
                        {formatCurrency(item.total_price, currency)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {canModify && (
              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onEdit({
                      expense_id: detail.expense_id,
                      amount: detail.amount,
                      description: detail.description,
                      category_id: detail.category_id,
                      payment_mode: detail.payment_mode,
                      paid_by: detail.paid_by,
                      date: detail.date,
                      notes: detail.notes,
                    });
                    onClose();
                  }}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Edit3 className="h-4 w-4" /> Edit
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                >
                  <Trash2 className="h-4 w-4" />
                  {deleting ? "Deleting..." : "Delete"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
