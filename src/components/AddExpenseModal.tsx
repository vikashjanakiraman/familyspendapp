"use client";

import React, { useEffect, useState } from "react";
import { X, Upload, Check } from "lucide-react";
import { PAYMENT_MODES, getTodayISO } from "@/lib/constants";
import { useApp } from "./AppProvider";

export interface EditableExpense {
  expense_id: string;
  amount: number;
  description: string;
  category_id: string;
  payment_mode: string;
  paid_by: string;
  date: string;
  notes: string;
}

interface AddExpenseModalProps {
  open: boolean;
  onClose: () => void;
  editingExpense?: EditableExpense | null;
  onSaved?: () => void;
}

const LAST_CAT_KEY = "familyspend_last_category";
const LAST_PM_KEY = "familyspend_last_payment_mode";

export function AddExpenseModal({
  open,
  onClose,
  editingExpense,
  onSaved,
}: AddExpenseModalProps) {
  const {
    user,
    activeGroupId,
    activeGroup,
    members,
    categories,
    bumpDataVersion,
  } = useApp();

  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [paymentMode, setPaymentMode] = useState<string>("UPI");
  const [paidBy, setPaidBy] = useState("");
  const [date, setDate] = useState(getTodayISO());
  const [notes, setNotes] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [showExtra, setShowExtra] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setReceiptFile(null);

    if (editingExpense) {
      setAmount(String(editingExpense.amount));
      setDescription(editingExpense.description);
      setCategoryId(editingExpense.category_id);
      setPaymentMode(editingExpense.payment_mode);
      setPaidBy(editingExpense.paid_by);
      setDate(editingExpense.date);
      setNotes(editingExpense.notes || "");
      setShowExtra(Boolean(editingExpense.notes));
      return;
    }

    setAmount("");
    setDescription("");
    setDate(getTodayISO());
    setNotes("");
    setPaidBy(user?.user_id || members[0]?.user_id || "");
    setShowExtra(false);

    if (typeof window !== "undefined") {
      const savedCat = window.localStorage.getItem(
        `${LAST_CAT_KEY}_${activeGroupId}`
      );
      const validSavedCat = categories.find((c) => c.category_id === savedCat);
      setCategoryId(
        validSavedCat?.category_id || categories[0]?.category_id || ""
      );

      const savedPm = window.localStorage.getItem(LAST_PM_KEY);
      if (savedPm && PAYMENT_MODES.includes(savedPm as (typeof PAYMENT_MODES)[number])) {
        setPaymentMode(savedPm);
      } else {
        setPaymentMode("UPI");
      }
    } else {
      setCategoryId(categories[0]?.category_id || "");
    }
  }, [open, editingExpense, activeGroupId, categories, members, user]);

  if (!open || !activeGroupId) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError("Please enter a valid amount greater than 0.");
      return;
    }
    if (!categoryId) {
      setError("Please choose a category.");
      return;
    }

    setSubmitting(true);
    try {
      let res: Response;

      if (editingExpense) {
        res = await fetch(
          `/api/groups/${activeGroupId}/expenses/${editingExpense.expense_id}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              amount: numAmount,
              description,
              category_id: categoryId,
              payment_mode: paymentMode,
              paid_by: paidBy || user?.user_id,
              date,
              notes,
            }),
          }
        );
      } else if (receiptFile) {
        const form = new FormData();
        form.append("amount", String(numAmount));
        form.append("description", description);
        form.append("category_id", categoryId);
        form.append("payment_mode", paymentMode);
        form.append("paid_by", paidBy || user?.user_id || "");
        form.append("date", date);
        form.append("notes", notes);
        form.append("receipt_image", receiptFile);
        res = await fetch(`/api/groups/${activeGroupId}/expenses`, {
          method: "POST",
          body: form,
        });
      } else {
        res = await fetch(`/api/groups/${activeGroupId}/expenses`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amount: numAmount,
            description,
            category_id: categoryId,
            payment_mode: paymentMode,
            paid_by: paidBy || user?.user_id,
            date,
            notes,
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save expense");
        return;
      }

      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          `${LAST_CAT_KEY}_${activeGroupId}`,
          categoryId
        );
        window.localStorage.setItem(LAST_PM_KEY, paymentMode);
      }

      bumpDataVersion();
      onSaved?.();
      onClose();
    } catch {
      setError("Network error while saving expense");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {editingExpense ? "Edit Expense" : "Quick Add Expense"}
            </h2>
            <p className="text-xs text-slate-500">
              Group: {activeGroup?.group_name} • Entered by {user?.name}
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
          {/* Amount */}
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Amount ({activeGroup?.currency || "INR"}) *
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              autoFocus
              inputMode="decimal"
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-2xl border-2 border-green-200 bg-green-50/40 px-4 py-3.5 text-2xl font-bold text-slate-900 focus:border-green-600 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Description */}
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              What was this for?
            </label>
            <input
              type="text"
              placeholder="e.g. Milk & Vegetables, Auto fare, Electricity bill"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base text-slate-900 focus:border-green-600 focus:outline-none"
            />
          </div>

          {/* Category */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Category *
            </label>
            <div className="flex flex-wrap gap-2">
              {categories.slice(0, 8).map((cat) => {
                const selected = cat.category_id === categoryId;
                return (
                  <button
                    key={cat.category_id}
                    type="button"
                    onClick={() => setCategoryId(cat.category_id)}
                    className={`rounded-full px-3.5 py-2 text-sm font-medium transition ${
                      selected
                        ? "bg-green-700 text-white shadow-sm"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {cat.category_name}
                  </button>
                );
              })}
            </div>
            {categories.length > 8 && (
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:border-green-600 focus:outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat.category_id} value={cat.category_id}>
                    {cat.category_name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Payment Method */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Payment Method
            </label>
            <div className="grid grid-cols-3 gap-2">
              {PAYMENT_MODES.map((mode) => {
                const selected = paymentMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPaymentMode(mode)}
                    className={`rounded-xl border px-2 py-2.5 text-center text-xs font-semibold transition sm:text-sm ${
                      selected
                        ? "border-green-700 bg-green-50 text-green-800"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {mode}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Paid by & Date */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Paid by
              </label>
              <select
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 focus:border-green-600 focus:outline-none"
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
                Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 focus:border-green-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Optional Notes & Receipt Photo */}
          <div>
            <button
              type="button"
              onClick={() => setShowExtra((s) => !s)}
              className="text-sm font-medium text-green-700 hover:underline"
            >
              {showExtra
                ? "Hide notes & receipt attachment"
                : "+ Add notes or receipt photo (optional)"}
            </button>

            {showExtra && (
              <div className="mt-3 space-y-3 rounded-2xl bg-slate-50 p-3.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Notes
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Any extra context..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-600 focus:outline-none"
                  />
                </div>
                {!editingExpense && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Attach Receipt Image (optional)
                    </label>
                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:border-green-600">
                      <Upload className="h-4 w-4 text-green-700" />
                      <span>
                        {receiptFile ? receiptFile.name : "Choose or take photo"}
                      </span>
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        capture="environment"
                        className="hidden"
                        onChange={(e) =>
                          setReceiptFile(e.target.files?.[0] || null)
                        }
                      />
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-green-700 px-5 py-4 text-base font-bold text-white shadow-sm transition hover:bg-green-800 disabled:opacity-60"
          >
            <Check className="h-5 w-5" />
            {submitting
              ? "Saving..."
              : editingExpense
              ? "Save Changes"
              : "Save Expense"}
          </button>
        </form>
      </div>
    </div>
  );
}
