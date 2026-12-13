"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, TrendingDown, TrendingUp } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCurrency, getMonthRange, getTodayISO } from "@/lib/constants";
import { useApp } from "@/components/AppProvider";
import { GroupOnboardingCard } from "@/components/GroupOnboardingCard";

interface ReportsResponse {
  range: {
    startDate: string;
    endDate: string;
    prevStart: string;
    prevEnd: string;
  };
  monthlySummary: {
    total_expenditure: number;
    transaction_count: number;
    average_daily_expenditure: number;
    previous_period_total: number;
    previous_period_change_amount: number;
    previous_period_change_pct: number | null;
  };
  categoryBreakdown: Array<{
    category_id: string;
    category_name: string;
    amount: number;
    percentage: number;
  }>;
  paymentModeAnalysis: Array<{
    payment_mode: string;
    amount: number;
    count: number;
    percentage: number;
  }>;
  memberAnalysis: Array<{
    user_id: string;
    name: string;
    paid_amount: number;
    paid_count: number;
    entered_amount: number;
    entered_count: number;
    contribution_pct: number;
  }>;
  dailyTrend: Array<{
    date: string;
    label: string;
    amount: number;
    count: number;
  }>;
  weeklyTrend: Array<{
    week_start: string;
    label: string;
    amount: number;
    count: number;
  }>;
  monthlyTrend: Array<{
    month: string;
    label: string;
    total: number;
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

export default function ReportsPage() {
  const { groups, activeGroupId, activeGroup, members, dataVersion } = useApp();

  const today = getTodayISO();
  const [ty, tm] = today.split("-").map(Number);
  const currentMonthRange = getMonthRange(ty, tm - 1);

  const [startDate, setStartDate] = useState(currentMonthRange.start);
  const [endDate, setEndDate] = useState(currentMonthRange.end);
  const [memberId, setMemberId] = useState("");
  const [trendView, setTrendView] = useState<"daily" | "weekly">("daily");
  const [report, setReport] = useState<ReportsResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const loadReports = useCallback(async () => {
    if (!activeGroupId) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        startDate,
        endDate,
      });
      if (memberId) params.set("memberId", memberId);

      const res = await fetch(
        `/api/groups/${activeGroupId}/reports?${params.toString()}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = await res.json();
        setReport(data);
      }
    } finally {
      setLoading(false);
    }
  }, [activeGroupId, startDate, endDate, memberId]);

  useEffect(() => {
    void loadReports();
  }, [loadReports, dataVersion]);

  if (groups.length === 0) {
    return <GroupOnboardingCard />;
  }

  const currency = activeGroup?.currency || "INR";

  const setMonthPreset = (offsetMonths: number) => {
    const d = new Date(ty, tm - 1 + offsetMonths, 1);
    const range = getMonthRange(d.getFullYear(), d.getMonth());
    setStartDate(range.start);
    setEndDate(range.end);
  };

  return (
    <div className="space-y-5">
      {/* Header & Filters */}
      <div className="rounded-3xl border border-[#e2eae4] bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">
              Spending Reports
            </h1>
            <p className="text-xs text-slate-500">
              {activeGroup?.group_name} • {startDate} to {endDate}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMonthPreset(0)}
              className="rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-xs font-bold text-green-800 hover:bg-green-100"
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => setMonthPreset(-1)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              Last Month
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">
              Start Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-green-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">
              End Date
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-green-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">
              Filter by Member (Paid By)
            </label>
            <select
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-green-600 focus:outline-none"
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
      </div>

      {/* A. Monthly Spending Overview */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#e2eae4] bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">
            Total Expenditure
          </div>
          <div className="mt-1 text-xl font-extrabold text-slate-900 sm:text-2xl">
            {loading && !report
              ? "—"
              : formatCurrency(
                  report?.monthlySummary.total_expenditure ?? 0,
                  currency
                )}
          </div>
        </div>
        <div className="rounded-2xl border border-[#e2eae4] bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">
            Transactions
          </div>
          <div className="mt-1 text-xl font-extrabold text-slate-900 sm:text-2xl">
            {loading && !report
              ? "—"
              : report?.monthlySummary.transaction_count ?? 0}
          </div>
        </div>
        <div className="rounded-2xl border border-[#e2eae4] bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">
            Avg Daily Spend
          </div>
          <div className="mt-1 text-xl font-extrabold text-slate-900 sm:text-2xl">
            {loading && !report
              ? "—"
              : formatCurrency(
                  report?.monthlySummary.average_daily_expenditure ?? 0,
                  currency
                )}
          </div>
        </div>
        <div className="rounded-2xl border border-[#e2eae4] bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">
            vs Previous Period
          </div>
          {report ? (
            <div className="mt-1">
              <div className="flex items-center gap-1 text-lg font-extrabold text-slate-900 sm:text-xl">
                {report.monthlySummary.previous_period_change_amount >= 0 ? (
                  <TrendingUp className="h-4 w-4 text-amber-600" />
                ) : (
                  <TrendingDown className="h-4 w-4 text-green-700" />
                )}
                <span>
                  {report.monthlySummary.previous_period_change_pct !== null
                    ? `${
                        report.monthlySummary.previous_period_change_pct > 0
                          ? "+"
                          : ""
                      }${report.monthlySummary.previous_period_change_pct}%`
                    : "New baseline"}
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                Prev:{" "}
                {formatCurrency(
                  report.monthlySummary.previous_period_total,
                  currency
                )}
              </div>
            </div>
          ) : (
            <div className="mt-1 text-xl font-extrabold">—</div>
          )}
        </div>
      </div>

      {/* Spending Increase Alerts */}
      {report && report.spendingAlerts.length > 0 && (
        <div className="rounded-3xl border border-amber-200 bg-amber-50 p-5">
          <div className="mb-3 flex items-center gap-2 text-amber-900">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            <h2 className="text-base font-extrabold">
              Unusual Spending Increase Alerts (&gt;20% &amp; ≥500)
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {report.spendingAlerts.map((a) => (
              <div
                key={a.category_id}
                className="rounded-2xl border border-amber-200 bg-white p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">
                    {a.category_name}
                  </span>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                    +{a.percentage_increase}% (+
                    {formatCurrency(a.absolute_increase, currency)})
                  </span>
                </div>
                <div className="mt-2 text-xs text-slate-600">
                  Prev ({a.elapsed_days}d):{" "}
                  <strong>{formatCurrency(a.previous_amount, currency)}</strong>{" "}
                  → Current:{" "}
                  <strong>{formatCurrency(a.current_amount, currency)}</strong>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* B. Category Breakdown & 6-Month Trend */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-3xl border border-[#e2eae4] bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-extrabold text-slate-900">
            Category-wise Spending
          </h2>
          {!report || report.categoryBreakdown.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No category spending in this period.
            </p>
          ) : (
            <div className="space-y-3">
              {report.categoryBreakdown.map((cat) => (
                <div key={cat.category_id}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="font-medium text-slate-800">
                      {cat.category_name}
                    </span>
                    <span className="font-bold text-slate-900">
                      {formatCurrency(cat.amount, currency)}{" "}
                      <span className="text-xs font-normal text-slate-500">
                        ({cat.percentage}%)
                      </span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-green-700"
                      style={{ width: `${Math.min(cat.percentage, 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-[#e2eae4] bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-extrabold text-slate-900">
            6-Month Spending Trend
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report?.monthlyTrend ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2eae4" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip
                  formatter={(val) =>
                    formatCurrency(Number(val ?? 0), currency)
                  }
                />
                <Bar dataKey="total" fill="#15803d" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* C. Payment-mode Analysis & D. Member-wise Analysis */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-3xl border border-[#e2eae4] bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-extrabold text-slate-900">
            Payment-mode Analysis
          </h2>
          <div className="space-y-2.5">
            {(report?.paymentModeAnalysis ?? []).map((pm) => (
              <div
                key={pm.payment_mode}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-sm"
              >
                <div>
                  <span className="font-semibold text-slate-900">
                    {pm.payment_mode}
                  </span>
                  <span className="ml-2 text-xs text-slate-500">
                    ({pm.count} txn{pm.count === 1 ? "" : "s"})
                  </span>
                </div>
                <div className="font-bold text-slate-900">
                  {formatCurrency(pm.amount, currency)}{" "}
                  <span className="text-xs font-normal text-slate-500">
                    ({pm.percentage}%)
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-[#e2eae4] bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-extrabold text-slate-900">
            Member-wise Analysis
          </h2>
          {!report || report.memberAnalysis.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No member data yet.
            </p>
          ) : (
            <div className="space-y-3">
              {report.memberAnalysis.map((m) => (
                <div
                  key={m.user_id}
                  className="rounded-2xl border border-slate-200 p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{m.name}</span>
                    <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-bold text-green-800">
                      {m.contribution_pct}% of spend
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-600">
                    <div>
                      Paid:{" "}
                      <strong className="text-slate-900">
                        {formatCurrency(m.paid_amount, currency)}
                      </strong>{" "}
                      ({m.paid_count})
                    </div>
                    <div>
                      Entered:{" "}
                      <strong className="text-slate-900">
                        {formatCurrency(m.entered_amount, currency)}
                      </strong>{" "}
                      ({m.entered_count})
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* E. Daily & Weekly Trends */}
      <section className="rounded-3xl border border-[#e2eae4] bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-extrabold text-slate-900">
            Daily &amp; Weekly Spending Trends
          </h2>
          <div className="flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setTrendView("daily")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                trendView === "daily"
                  ? "bg-white text-green-800 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              Daily
            </button>
            <button
              type="button"
              onClick={() => setTrendView("weekly")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                trendView === "weekly"
                  ? "bg-white text-green-800 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              Weekly
            </button>
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={(trendView === "daily"
                ? report?.dailyTrend ?? []
                : report?.weeklyTrend ?? []
              ).map((d) => ({
                label: d.label,
                amount: d.amount,
                count: d.count,
              }))}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2eae4" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip
                formatter={(val) =>
                  formatCurrency(Number(val ?? 0), currency)
                }
              />
              <Area
                type="monotone"
                dataKey="amount"
                stroke="#15803d"
                fill="#bbf7d0"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
