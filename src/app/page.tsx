"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Camera,
  ChevronDown,
  Plus,
  Receipt,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCurrency } from "@/lib/constants";
import { useApp } from "@/components/AppProvider";
import { GroupOnboardingCard } from "@/components/GroupOnboardingCard";
import { ExpenseDetailModal } from "@/components/ExpenseDetailModal";
import { AddExpenseModal, EditableExpense } from "@/components/AddExpenseModal";

interface DashboardResponse {
  group: {
    group_id: string;
    group_name: string;
    currency: string;
  };
  summary: {
    total_spending: number;
    transaction_count: number;
    average_daily_spending: number;
    elapsed_days: number;
    month_label: string;
  };
  categorySummary: Array<{
    category_id: string;
    category_name: string;
    amount: number;
    percentage: number;
  }>;
  recentTransactions: Array<{
    expense_id: string;
    date: string;
    amount: number;
    description: string;
    payment_mode: string;
    receipt_id: string | null;
    category_name: string;
    paid_by_name: string;
    entered_by_name: string;
    item_count: number;
  }>;
  spendingAlerts: Array<{
    category_id: string;
    category_name: string;
    previous_amount: number;
    current_amount: number;
    absolute_increase: number;
    percentage_increase: number;
    elapsed_days: number;
  }>;
}

export default function HomePage() {
  const {
    groups,
    activeGroupId,
    activeGroup,
    selectGroup,
    dataVersion,
    openAddExpense,
    openUploadBill,
  } = useApp();

  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedExpenseId, setSelectedExpenseId] = useState<string | null>(
    null
  );
  const [editingExpense, setEditingExpense] = useState<EditableExpense | null>(
    null
  );

  const loadDashboard = useCallback(async () => {
    if (!activeGroupId) {
      setDashboard(null);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/groups/${activeGroupId}/dashboard`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setDashboard(data);
      }
    } finally {
      setLoading(false);
    }
  }, [activeGroupId]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard, dataVersion]);

  if (groups.length === 0) {
    return <GroupOnboardingCard />;
  }

  const currency = activeGroup?.currency || "INR";

  return (
    <div className="space-y-5">
      {/* Top Group Selector & Title */}
      <div className="flex flex-col gap-3 rounded-3xl border border-[#e2eae4] bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-green-700">
            Selected Group
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {activeGroup?.group_name || "Dashboard"}
          </h1>
          <p className="text-xs text-slate-500">
            {dashboard?.summary.month_label || "Current Month"} •{" "}
            {activeGroup?.member_count || 1} member
            {(activeGroup?.member_count || 1) === 1 ? "" : "s"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <select
              value={activeGroupId ?? ""}
              onChange={(e) => selectGroup(e.target.value)}
              aria-label="Switch active group"
              className="w-full appearance-none rounded-2xl border-2 border-green-200 bg-green-50/70 py-3 pl-4 pr-10 text-sm font-bold text-green-900 focus:border-green-600 focus:outline-none"
            >
              {groups.map((g) => (
                <option key={g.group_id} value={g.group_id}>
                  {g.group_name} ({g.currency})
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-3.5 h-4 w-4 text-green-800" />
          </div>
          <Link
            href="/groups"
            className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            Manage
          </Link>
        </div>
      </div>

      {/* Prominent Actions */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <button
          type="button"
          onClick={openAddExpense}
          className="flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-green-700 px-3 py-4 text-white shadow-sm transition hover:bg-green-800 active:scale-[0.98] sm:flex-row sm:gap-2.5"
        >
          <Plus className="h-5 w-5" />
          <span className="text-xs font-bold sm:text-sm">Add Expense</span>
        </button>

        <button
          type="button"
          onClick={openUploadBill}
          className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-green-200 bg-white px-3 py-4 text-green-900 shadow-sm transition hover:bg-green-50 active:scale-[0.98] sm:flex-row sm:gap-2.5"
        >
          <Camera className="h-5 w-5 text-green-700" />
          <span className="text-xs font-bold sm:text-sm">Upload Bill</span>
        </button>

        <Link
          href="/reports"
          className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#e2eae4] bg-white px-3 py-4 text-slate-800 shadow-sm transition hover:bg-slate-50 active:scale-[0.98] sm:flex-row sm:gap-2.5"
        >
          <BarChart3 className="h-5 w-5 text-green-700" />
          <span className="text-xs font-bold sm:text-sm">View Reports</span>
        </Link>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#e2eae4] bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">
            Total Spending (This Month)
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {loading && !dashboard
              ? "—"
              : formatCurrency(dashboard?.summary.total_spending ?? 0, currency)}
          </div>
        </div>

        <div className="rounded-2xl border border-[#e2eae4] bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">
            Transactions
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {loading && !dashboard
              ? "—"
              : dashboard?.summary.transaction_count ?? 0}
          </div>
        </div>

        <div className="rounded-2xl border border-[#e2eae4] bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">
            Average Daily Spending
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {loading && !dashboard
              ? "—"
              : formatCurrency(
                  dashboard?.summary.average_daily_spending ?? 0,
                  currency
                )}
          </div>
          {dashboard && (
            <div className="mt-0.5 text-[11px] text-slate-400">
              Across {dashboard.summary.elapsed_days} elapsed days
            </div>
          )}
        </div>
      </div>

      {/* Spending Increase Alerts */}
      {dashboard && dashboard.spendingAlerts.length > 0 && (
        <div className="rounded-3xl border border-amber-200 bg-amber-50/80 p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-2 text-amber-900">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            <h2 className="text-base font-extrabold">
              Spending Increase Alerts
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {dashboard.spendingAlerts.map((alert) => (
              <div
                key={alert.category_id}
                className="rounded-2xl border border-amber-200 bg-white p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">
                    {alert.category_name}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                    <TrendingUp className="h-3 w-3" />+
                    {alert.percentage_increase}%
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
                  <span>
                    Prev ({alert.elapsed_days}d):{" "}
                    {formatCurrency(alert.previous_amount, currency)}
                  </span>
                  <span>
                    Now:{" "}
                    <strong className="text-slate-900">
                      {formatCurrency(alert.current_amount, currency)}
                    </strong>
                  </span>
                </div>
                <div className="mt-1 text-xs font-semibold text-amber-800">
                  +{formatCurrency(alert.absolute_increase, currency)} increase
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Category Summary + Recent Transactions */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Category Summary */}
        <section className="rounded-3xl border border-[#e2eae4] bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-extrabold text-slate-900">
              Category Summary
            </h2>
            <Link
              href="/reports"
              className="flex items-center gap-1 text-xs font-bold text-green-700 hover:underline"
            >
              Full Report <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {!dashboard || dashboard.categorySummary.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              No spending recorded this month yet. Tap{" "}
              <strong>Add Expense</strong> to get started.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={dashboard.categorySummary.slice(0, 6)}
                    layout="vertical"
                    margin={{ top: 0, right: 16, left: 0, bottom: 0 }}
                  >
                    <XAxis type="number" hide />
                    <YAxis
                      type="category"
                      dataKey="category_name"
                      width={92}
                      tick={{ fontSize: 12, fill: "#334155" }}
                    />
                    <Tooltip
                      formatter={(val) =>
                        formatCurrency(Number(val ?? 0), currency)
                      }
                    />
                    <Bar
                      dataKey="amount"
                      fill="#15803d"
                      radius={[0, 8, 8, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2">
                {dashboard.categorySummary.slice(0, 5).map((cat) => (
                  <div
                    key={cat.category_id}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="font-medium text-slate-700">
                      {cat.category_name}
                    </span>
                    <span className="font-bold text-slate-900">
                      {formatCurrency(cat.amount, currency)}{" "}
                      <span className="text-xs font-normal text-slate-500">
                        ({cat.percentage}%)
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Recent Transactions */}
        <section className="rounded-3xl border border-[#e2eae4] bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-extrabold text-slate-900">
              Recent Transactions
            </h2>
            <Link
              href="/expenses"
              className="flex items-center gap-1 text-xs font-bold text-green-700 hover:underline"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {!dashboard || dashboard.recentTransactions.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              No transactions yet in this group.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {dashboard.recentTransactions.map((tx) => (
                <button
                  key={tx.expense_id}
                  type="button"
                  onClick={() => setSelectedExpenseId(tx.expense_id)}
                  className="flex w-full items-center justify-between gap-3 py-3 text-left transition hover:bg-slate-50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-semibold text-slate-900">
                        {tx.description || tx.category_name}
                      </span>
                      {tx.receipt_id && (
                        <Receipt className="h-3.5 w-3.5 shrink-0 text-green-700" />
                      )}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {tx.date} • {tx.category_name} • {tx.payment_mode} • Paid by{" "}
                      {tx.paid_by_name}
                      {tx.item_count > 0 ? ` • ${tx.item_count} items` : ""}
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-extrabold text-slate-900">
                    {formatCurrency(tx.amount, currency)}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      <ExpenseDetailModal
        expenseId={selectedExpenseId}
        onClose={() => setSelectedExpenseId(null)}
        onEdit={(exp) => setEditingExpense(exp)}
        onDeleted={() => void loadDashboard()}
      />

      <AddExpenseModal
        open={Boolean(editingExpense)}
        editingExpense={editingExpense}
        onClose={() => setEditingExpense(null)}
        onSaved={() => void loadDashboard()}
      />
    </div>
  );
}
