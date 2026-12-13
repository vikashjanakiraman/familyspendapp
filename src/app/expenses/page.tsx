"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Camera,
  Filter,
  Plus,
  Receipt,
  Search,
  X,
} from "lucide-react";
import { PAYMENT_MODES, formatCurrency } from "@/lib/constants";
import { useApp } from "@/components/AppProvider";
import { GroupOnboardingCard } from "@/components/GroupOnboardingCard";
import { ExpenseDetailModal } from "@/components/ExpenseDetailModal";
import { AddExpenseModal, EditableExpense } from "@/components/AddExpenseModal";

interface ExpenseListItem {
  expense_id: string;
  date: string;
  amount: number;
  description: string;
  payment_mode: string;
  category_id: string;
  category_name: string;
  paid_by: string;
  paid_by_name: string;
  entered_by: string;
  entered_by_name: string;
  receipt_id: string | null;
  receipt_image_url: string | null;
  receipt_merchant: string | null;
  item_count: number;
  has_discrepancy: boolean;
}

export default function ExpensesPage() {
  const {
    groups,
    activeGroupId,
    activeGroup,
    members,
    categories,
    dataVersion,
    openAddExpense,
    openUploadBill,
  } = useApp();

  const [expenses, setExpenses] = useState<ExpenseListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [paymentMode, setPaymentMode] = useState("");
  const [memberId, setMemberId] = useState("");
  const [showFilters, setShowFilters] = useState(false);

  const [selectedExpenseId, setSelectedExpenseId] = useState<string | null>(
    null
  );
  const [editingExpense, setEditingExpense] = useState<EditableExpense | null>(
    null
  );

  const fetchExpenses = useCallback(async () => {
    if (!activeGroupId) {
      setExpenses([]);
      return;
    }
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      if (categoryId) params.set("categoryId", categoryId);
      if (paymentMode) params.set("paymentMode", paymentMode);
      if (memberId) params.set("memberId", memberId);

      const res = await fetch(
        `/api/groups/${activeGroupId}/expenses?${params.toString()}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = await res.json();
        setExpenses(data.expenses ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [
    activeGroupId,
    q,
    startDate,
    endDate,
    categoryId,
    paymentMode,
    memberId,
  ]);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchExpenses();
    }, 150);
    return () => clearTimeout(t);
  }, [fetchExpenses, dataVersion]);

  if (groups.length === 0) {
    return <GroupOnboardingCard />;
  }

  const currency = activeGroup?.currency || "INR";
  const hasFilters = Boolean(
    startDate || endDate || categoryId || paymentMode || memberId || q
  );

  const clearFilters = () => {
    setQ("");
    setStartDate("");
    setEndDate("");
    setCategoryId("");
    setPaymentMode("");
    setMemberId("");
  };

  const totalFiltered = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Expense History
          </h1>
          <p className="text-xs text-slate-500">
            {activeGroup?.group_name} • {expenses.length} transaction
            {expenses.length === 1 ? "" : "s"} totaling{" "}
            <strong className="text-slate-800">
              {formatCurrency(totalFiltered, currency)}
            </strong>
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={openAddExpense}
            className="flex items-center gap-1.5 rounded-xl bg-green-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-green-800"
          >
            <Plus className="h-4 w-4" /> Add Expense
          </button>
          <button
            type="button"
            onClick={openUploadBill}
            className="flex items-center gap-1.5 rounded-xl border border-green-200 bg-white px-4 py-2.5 text-sm font-bold text-green-900 hover:bg-green-50"
          >
            <Camera className="h-4 w-4 text-green-700" /> Upload Bill
          </button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="rounded-3xl border border-[#e2eae4] bg-white p-4 shadow-sm">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search merchant, description, or item name..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3 text-sm focus:border-green-600 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((s) => !s)}
            className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold ${
              showFilters || hasFilters
                ? "border-green-600 bg-green-50 text-green-900"
                : "border-slate-300 bg-white text-slate-700"
            }`}
          >
            <Filter className="h-4 w-4" />
            <span className="hidden sm:inline">Filters</span>
          </button>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              <X className="h-3.5 w-3.5" /> Clear
            </button>
          )}
        </div>

        {showFilters && (
          <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">
                From Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-green-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">
                To Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-green-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">
                Category
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-green-600 focus:outline-none"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.category_id} value={c.category_id}>
                    {c.category_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">
                Payment Mode
              </label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-green-600 focus:outline-none"
              >
                <option value="">All Payment Modes</option>
                {PAYMENT_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">
                Group Member
              </label>
              <select
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-green-600 focus:outline-none"
              >
                <option value="">All Members</option>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Expense List */}
      <div className="rounded-3xl border border-[#e2eae4] bg-white shadow-sm">
        {loading && expenses.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Loading expenses...
          </div>
        ) : expenses.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No matching expenses found.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {expenses.map((exp) => (
              <button
                key={exp.expense_id}
                type="button"
                onClick={() => setSelectedExpenseId(exp.expense_id)}
                className="flex w-full items-center justify-between gap-3 p-4 text-left transition hover:bg-green-50/40"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-base font-bold text-slate-900">
                      {exp.description || exp.receipt_merchant || exp.category_name}
                    </span>
                    <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-[11px] font-semibold text-green-800">
                      {exp.category_name}
                    </span>
                    {exp.receipt_id && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        <Receipt className="h-3 w-3 text-green-700" />
                        {exp.item_count > 0 ? `${exp.item_count} items` : "Bill"}
                      </span>
                    )}
                    {exp.has_discrepancy && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        <AlertTriangle className="h-3 w-3" /> Mismatch
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {exp.date} • {exp.payment_mode} • Paid by{" "}
                    <strong className="text-slate-700">{exp.paid_by_name}</strong>
                    {exp.entered_by !== exp.paid_by && (
                      <span> (Entered by {exp.entered_by_name})</span>
                    )}
                  </div>
                </div>
                <div className="shrink-0 text-right text-base font-extrabold text-slate-900">
                  {formatCurrency(exp.amount, currency)}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <ExpenseDetailModal
        expenseId={selectedExpenseId}
        onClose={() => setSelectedExpenseId(null)}
        onEdit={(exp) => setEditingExpense(exp)}
        onDeleted={() => void fetchExpenses()}
      />

      <AddExpenseModal
        open={Boolean(editingExpense)}
        editingExpense={editingExpense}
        onClose={() => setEditingExpense(null)}
        onSaved={() => void fetchExpenses()}
      />
    </div>
  );
}
