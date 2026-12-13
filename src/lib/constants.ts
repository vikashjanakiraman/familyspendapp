export const PAYMENT_MODES = [
  "Cash",
  "UPI",
  "Credit Card",
  "Debit Card",
  "Bank Transfer",
  "Other",
] as const;

export type PaymentMode = (typeof PAYMENT_MODES)[number];

export const DEFAULT_CATEGORIES = [
  "Groceries",
  "Food",
  "Utilities",
  "Transport",
  "Healthcare",
  "Household",
  "Shopping",
  "Housing",
  "Entertainment",
  "Financial",
  "Travel",
  "Other",
] as const;

export const ITEM_UNITS = [
  "unit",
  "kg",
  "g",
  "L",
  "ml",
  "pack",
  "pcs",
  "dozen",
] as const;

export const CURRENCIES = [
  { code: "INR", symbol: "₹", label: "INR (₹)" },
  { code: "USD", symbol: "$", label: "USD ($)" },
  { code: "EUR", symbol: "€", label: "EUR (€)" },
  { code: "GBP", symbol: "£", label: "GBP (£)" },
  { code: "SGD", symbol: "S$", label: "SGD (S$)" },
  { code: "AED", symbol: "AED", label: "AED" },
] as const;

export function formatCurrency(amount: number, currency = "INR"): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    const locale = currency === "INR" ? "en-IN" : "en-US";
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `${currency} ${safe.toFixed(2)}`;
  }
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getMonthRange(year: number, monthIndex0: number): {
  start: string;
  end: string;
  daysInMonth: number;
} {
  const daysInMonth = new Date(year, monthIndex0 + 1, 0).getDate();
  const mStr = String(monthIndex0 + 1).padStart(2, "0");
  return {
    start: `${year}-${mStr}-01`,
    end: `${year}-${mStr}-${String(daysInMonth).padStart(2, "0")}`,
    daysInMonth,
  };
}
