import { PAYMENT_MODES, getMonthRange, getTodayISO } from "./constants";
import { getStore } from "./store";
import type { AnalyticsExpenseRow, AnalyticsItemRow } from "./store/types";

export interface CategoryAllocation {
  category_id: string;
  category_name: string;
  amount: number;
}

export interface SpendingAlert {
  category_id: string;
  category_name: string;
  previous_amount: number;
  current_amount: number;
  absolute_increase: number;
  percentage_increase: number;
  elapsed_days: number;
  previous_period: string;
  current_period: string;
}

/**
 * Attributes each expense's authoritative amount across categories without
 * ever double-counting parent receipt totals and child line items.
 */
export function computeCategoryBreakdown(
  expenses: AnalyticsExpenseRow[],
  itemsByExpense: Map<string, AnalyticsItemRow[]>
): Array<{
  category_id: string;
  category_name: string;
  amount: number;
  percentage: number;
}> {
  const totals = new Map<string, CategoryAllocation>();

  const addAmount = (catId: string, catName: string, amt: number) => {
    if (amt <= 0) return;
    const prev = totals.get(catId);
    if (prev) {
      prev.amount += amt;
    } else {
      totals.set(catId, { category_id: catId, category_name: catName, amount: amt });
    }
  };

  for (const exp of expenses) {
    const expAmt = Number(exp.amount || 0);
    const items = itemsByExpense.get(exp.expense_id);
    if (!items || items.length === 0) {
      addAmount(exp.category_id, exp.category_name, expAmt);
      continue;
    }

    const itemsSum = items.reduce(
      (sum, it) => sum + Number(it.total_price || 0),
      0
    );

    if (itemsSum <= 0) {
      addAmount(exp.category_id, exp.category_name, expAmt);
    } else if (itemsSum <= expAmt) {
      for (const it of items) {
        addAmount(it.category_id, it.category_name, Number(it.total_price || 0));
      }
      const remainder = expAmt - itemsSum;
      if (remainder > 0.005) {
        addAmount(exp.category_id, exp.category_name, remainder);
      }
    } else {
      const ratio = expAmt / itemsSum;
      for (const it of items) {
        addAmount(
          it.category_id,
          it.category_name,
          Number(it.total_price || 0) * ratio
        );
      }
    }
  }

  const grandTotal = Array.from(totals.values()).reduce(
    (s, c) => s + c.amount,
    0
  );

  return Array.from(totals.values())
    .map((c) => ({
      category_id: c.category_id,
      category_name: c.category_name,
      amount: Number(c.amount.toFixed(2)),
      percentage:
        grandTotal > 0 ? Number(((c.amount / grandTotal) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export async function computeSpendingAlerts(
  groupId: string,
  referenceDateISO = getTodayISO(),
  memberId?: string
): Promise<SpendingAlert[]> {
  const [yStr, mStr, dStr] = referenceDateISO.split("-");
  const year = Number(yStr);
  const month0 = Number(mStr) - 1;
  const elapsedDay = Number(dStr);

  if (!year || month0 < 0 || !elapsedDay) return [];

  const currRange = getMonthRange(year, month0);
  const currEndDay = Math.min(elapsedDay, currRange.daysInMonth);
  const currEnd = `${year}-${String(month0 + 1).padStart(2, "0")}-${String(
    currEndDay
  ).padStart(2, "0")}`;

  const prevDate = new Date(year, month0 - 1, 1);
  const prevYear = prevDate.getFullYear();
  const prevMonth0 = prevDate.getMonth();
  const prevRange = getMonthRange(prevYear, prevMonth0);
  const prevEndDay = Math.min(currEndDay, prevRange.daysInMonth);
  const prevEnd = `${prevYear}-${String(prevMonth0 + 1).padStart(
    2,
    "0"
  )}-${String(prevEndDay).padStart(2, "0")}`;

  const store = getStore();
  const [currData, prevData] = await Promise.all([
    store.listExpensesForAnalytics(groupId, currRange.start, currEnd, memberId),
    store.listExpensesForAnalytics(groupId, prevRange.start, prevEnd, memberId),
  ]);

  const currCats = computeCategoryBreakdown(
    currData.expenses,
    currData.itemsByExpense
  );
  const prevCats = computeCategoryBreakdown(
    prevData.expenses,
    prevData.itemsByExpense
  );

  const prevMap = new Map(prevCats.map((c) => [c.category_id, c]));
  const alerts: SpendingAlert[] = [];

  for (const curr of currCats) {
    const prev = prevMap.get(curr.category_id);
    const prevAmount = prev ? prev.amount : 0;
    if (prevAmount <= 0) continue;

    const absIncrease = Number((curr.amount - prevAmount).toFixed(2));
    const pctIncrease = Number(
      (((curr.amount - prevAmount) / prevAmount) * 100).toFixed(1)
    );

    if (pctIncrease > 20 && absIncrease >= 500) {
      alerts.push({
        category_id: curr.category_id,
        category_name: curr.category_name,
        previous_amount: prevAmount,
        current_amount: curr.amount,
        absolute_increase: absIncrease,
        percentage_increase: pctIncrease,
        elapsed_days: currEndDay,
        previous_period: `${prevRange.start} to ${prevEnd}`,
        current_period: `${currRange.start} to ${currEnd}`,
      });
    }
  }

  return alerts.sort((a, b) => b.absolute_increase - a.absolute_increase);
}

export async function buildDashboardData(
  groupId: string,
  referenceDateISO = getTodayISO()
) {
  const [yStr, mStr, dStr] = referenceDateISO.split("-");
  const year = Number(yStr);
  const month0 = Number(mStr) - 1;
  const elapsedDays = Math.max(Number(dStr) || 1, 1);
  const range = getMonthRange(year, month0);

  const store = getStore();
  const [{ expenses, itemsByExpense }, spendingAlerts, recentTransactions] =
    await Promise.all([
      store.listExpensesForAnalytics(groupId, range.start, range.end),
      computeSpendingAlerts(groupId, referenceDateISO),
      store.listRecentTransactions(groupId, 6),
    ]);

  const totalSpending = Number(
    expenses.reduce((s, e) => s + Number(e.amount || 0), 0).toFixed(2)
  );
  const transactionCount = expenses.length;
  const averageDailySpending = Number((totalSpending / elapsedDays).toFixed(2));
  const categorySummary = computeCategoryBreakdown(expenses, itemsByExpense);

  const monthLabel = new Date(year, month0, 1).toLocaleString("en-US", {
    month: "long",
    year: "numeric",
  });

  return {
    summary: {
      total_spending: totalSpending,
      transaction_count: transactionCount,
      average_daily_spending: averageDailySpending,
      elapsed_days: elapsedDays,
      month_label: monthLabel,
      month_start: range.start,
      month_end: range.end,
    },
    categorySummary,
    recentTransactions,
    spendingAlerts,
  };
}

function daysInclusive(startISO: string, endISO: string): number {
  const s = new Date(`${startISO}T00:00:00Z`).getTime();
  const e = new Date(`${endISO}T00:00:00Z`).getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return 1;
  return Math.floor((e - s) / 86400000) + 1;
}

function getPrevPeriod(startISO: string, endISO: string): {
  prevStart: string;
  prevEnd: string;
} {
  const [sy, sm, sd] = startISO.split("-").map(Number);
  const [ey, em, ed] = endISO.split("-").map(Number);
  if (sy === ey && sm === em && sd === 1) {
    const prevDate = new Date(sy, sm - 2, 1);
    const py = prevDate.getFullYear();
    const pm0 = prevDate.getMonth();
    const prevRange = getMonthRange(py, pm0);
    const currRange = getMonthRange(sy, sm - 1);
    const isFullMonth = ed >= currRange.daysInMonth;
    const prevEndDay = isFullMonth
      ? prevRange.daysInMonth
      : Math.min(ed, prevRange.daysInMonth);
    return {
      prevStart: prevRange.start,
      prevEnd: `${py}-${String(pm0 + 1).padStart(2, "0")}-${String(
        prevEndDay
      ).padStart(2, "0")}`,
    };
  }

  const span = daysInclusive(startISO, endISO);
  const startMs = new Date(`${startISO}T00:00:00Z`).getTime();
  const prevEndDate = new Date(startMs - 86400000);
  const prevStartDate = new Date(startMs - span * 86400000);
  return {
    prevStart: prevStartDate.toISOString().slice(0, 10),
    prevEnd: prevEndDate.toISOString().slice(0, 10),
  };
}

export async function buildReportsData(
  groupId: string,
  options: {
    startDate?: string;
    endDate?: string;
    memberId?: string;
    referenceDateISO?: string;
  }
) {
  const refISO = options.referenceDateISO || getTodayISO();
  const [ry, rm] = refISO.split("-").map(Number);
  const defaultRange = getMonthRange(ry, rm - 1);

  const startDate = options.startDate || defaultRange.start;
  const endDate = options.endDate || defaultRange.end;
  const memberId = options.memberId || undefined;
  const { prevStart, prevEnd } = getPrevPeriod(startDate, endDate);

  const store = getStore();
  const [{ expenses, itemsByExpense }, prevData, groupMembers, allRangeData] =
    await Promise.all([
      store.listExpensesForAnalytics(groupId, startDate, endDate, memberId),
      store.listExpensesForAnalytics(groupId, prevStart, prevEnd, memberId),
      store.listGroupMembers(groupId),
      memberId
        ? store.listExpensesForAnalytics(groupId, startDate, endDate, undefined)
        : Promise.resolve(null),
    ]);

  const totalExpenditure = Number(
    expenses.reduce((s, e) => s + Number(e.amount || 0), 0).toFixed(2)
  );
  const transactionCount = expenses.length;

  const effectiveEndForAvg =
    endDate > refISO && startDate <= refISO ? refISO : endDate;
  const spanDays = daysInclusive(startDate, effectiveEndForAvg);
  const averageDaily = Number((totalExpenditure / spanDays).toFixed(2));

  const prevTotal = Number(
    prevData.expenses.reduce((s, e) => s + Number(e.amount || 0), 0).toFixed(2)
  );
  const changeAmount = Number((totalExpenditure - prevTotal).toFixed(2));
  const changePct =
    prevTotal > 0
      ? Number(((changeAmount / prevTotal) * 100).toFixed(1))
      : null;

  const categoryBreakdown = computeCategoryBreakdown(expenses, itemsByExpense);

  const pmMap = new Map<string, { amount: number; count: number }>();
  for (const mode of PAYMENT_MODES) {
    pmMap.set(mode, { amount: 0, count: 0 });
  }
  for (const exp of expenses) {
    const entry = pmMap.get(exp.payment_mode) ?? { amount: 0, count: 0 };
    entry.amount += Number(exp.amount || 0);
    entry.count += 1;
    pmMap.set(exp.payment_mode, entry);
  }
  const paymentModeAnalysis = Array.from(pmMap.entries()).map(
    ([payment_mode, val]) => ({
      payment_mode,
      amount: Number(val.amount.toFixed(2)),
      count: val.count,
      percentage:
        totalExpenditure > 0
          ? Number(((val.amount / totalExpenditure) * 100).toFixed(1))
          : 0,
    })
  );

  const memberExpenses = allRangeData ? allRangeData.expenses : expenses;
  const allRangeTotal = memberExpenses.reduce(
    (s, e) => s + Number(e.amount || 0),
    0
  );

  const memberStats = new Map<
    string,
    {
      user_id: string;
      name: string;
      paid_amount: number;
      paid_count: number;
      entered_amount: number;
      entered_count: number;
    }
  >();

  for (const m of groupMembers) {
    memberStats.set(m.user_id, {
      user_id: m.user_id,
      name: m.name,
      paid_amount: 0,
      paid_count: 0,
      entered_amount: 0,
      entered_count: 0,
    });
  }

  for (const exp of memberExpenses) {
    const amt = Number(exp.amount || 0);
    if (!memberStats.has(exp.paid_by)) {
      memberStats.set(exp.paid_by, {
        user_id: exp.paid_by,
        name: exp.paid_by_name,
        paid_amount: 0,
        paid_count: 0,
        entered_amount: 0,
        entered_count: 0,
      });
    }
    const payer = memberStats.get(exp.paid_by)!;
    payer.paid_amount += amt;
    payer.paid_count += 1;

    if (!memberStats.has(exp.entered_by)) {
      memberStats.set(exp.entered_by, {
        user_id: exp.entered_by,
        name: exp.entered_by_name,
        paid_amount: 0,
        paid_count: 0,
        entered_amount: 0,
        entered_count: 0,
      });
    }
    const enterer = memberStats.get(exp.entered_by)!;
    enterer.entered_amount += amt;
    enterer.entered_count += 1;
  }

  const memberAnalysis = Array.from(memberStats.values())
    .map((m) => ({
      ...m,
      paid_amount: Number(m.paid_amount.toFixed(2)),
      entered_amount: Number(m.entered_amount.toFixed(2)),
      contribution_pct:
        allRangeTotal > 0
          ? Number(((m.paid_amount / allRangeTotal) * 100).toFixed(1))
          : 0,
    }))
    .sort((a, b) => b.paid_amount - a.paid_amount);

  const dailyMap = new Map<string, { amount: number; count: number }>();
  for (const exp of expenses) {
    const curr = dailyMap.get(exp.date) ?? { amount: 0, count: 0 };
    curr.amount += Number(exp.amount || 0);
    curr.count += 1;
    dailyMap.set(exp.date, curr);
  }
  const dailyTrend: Array<{
    date: string;
    label: string;
    amount: number;
    count: number;
  }> = [];

  const totalDaysSpan = daysInclusive(startDate, endDate);
  if (totalDaysSpan <= 62) {
    const cursor = new Date(`${startDate}T00:00:00Z`);
    const endMs = new Date(`${endDate}T00:00:00Z`).getTime();
    while (cursor.getTime() <= endMs) {
      const iso = cursor.toISOString().slice(0, 10);
      const val = dailyMap.get(iso) ?? { amount: 0, count: 0 };
      dailyTrend.push({
        date: iso,
        label: iso.slice(5),
        amount: Number(val.amount.toFixed(2)),
        count: val.count,
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  } else {
    for (const [iso, val] of Array.from(dailyMap.entries()).sort()) {
      dailyTrend.push({
        date: iso,
        label: iso,
        amount: Number(val.amount.toFixed(2)),
        count: val.count,
      });
    }
  }

  const weeklyMap = new Map<string, { amount: number; count: number }>();
  for (const exp of expenses) {
    const d = new Date(`${exp.date}T00:00:00Z`);
    const day = d.getUTCDay();
    const diffToMon = (day + 6) % 7;
    d.setUTCDate(d.getUTCDate() - diffToMon);
    const weekStart = d.toISOString().slice(0, 10);
    const curr = weeklyMap.get(weekStart) ?? { amount: 0, count: 0 };
    curr.amount += Number(exp.amount || 0);
    curr.count += 1;
    weeklyMap.set(weekStart, curr);
  }
  const weeklyTrend = Array.from(weeklyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([weekStart, val]) => ({
      week_start: weekStart,
      label: `Wk ${weekStart.slice(5)}`,
      amount: Number(val.amount.toFixed(2)),
      count: val.count,
    }));

  const [endY, endM] = endDate.split("-").map(Number);
  const monthSpecs = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(endY, endM - 1 - (5 - i), 1);
    const y = d.getFullYear();
    const m0 = d.getMonth();
    return {
      month: `${y}-${String(m0 + 1).padStart(2, "0")}`,
      label: d.toLocaleString("en-US", { month: "short", year: "2-digit" }),
      range: getMonthRange(y, m0),
    };
  });

  const monthlyDataList = await Promise.all(
    monthSpecs.map((spec) =>
      store.listExpensesForAnalytics(
        groupId,
        spec.range.start,
        spec.range.end,
        memberId
      )
    )
  );
  const monthlyTrend = monthSpecs.map((spec, idx) => {
    const total = monthlyDataList[idx].expenses.reduce(
      (s, e) => s + Number(e.amount || 0),
      0
    );
    return {
      month: spec.month,
      label: spec.label,
      total: Number(total.toFixed(2)),
    };
  });

  const alertRefDate =
    endDate.slice(0, 7) === refISO.slice(0, 7) ? refISO : endDate;
  const spendingAlerts = await computeSpendingAlerts(
    groupId,
    alertRefDate,
    memberId
  );

  return {
    range: { startDate, endDate, prevStart, prevEnd },
    monthlySummary: {
      total_expenditure: totalExpenditure,
      transaction_count: transactionCount,
      average_daily_expenditure: averageDaily,
      previous_period_total: prevTotal,
      previous_period_change_amount: changeAmount,
      previous_period_change_pct: changePct,
    },
    categoryBreakdown,
    paymentModeAnalysis,
    memberAnalysis,
    dailyTrend,
    weeklyTrend,
    monthlyTrend,
    spendingAlerts,
  };
}
