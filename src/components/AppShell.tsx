"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  ChevronDown,
  Home,
  ListOrdered,
  LogOut,
  Plus,
  Users,
  Wallet,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { AddExpenseModal, EditableExpense } from "./AddExpenseModal";
import { UploadBillModal } from "./UploadBillModal";

const PUBLIC_PATHS = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
];

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/expenses", label: "Expenses", icon: ListOrdered },
  { href: "/groups", label: "Groups", icon: Users },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    authLoading,
    groups,
    activeGroupId,
    selectGroup,
    logout,
    addExpenseOpen,
    setAddExpenseOpen,
    uploadBillOpen,
    setUploadBillOpen,
    openAddExpense,
  } = useApp();

  const [editingExpense, setEditingExpense] = useState<EditableExpense | null>(
    null
  );

  const isPublicRoute =
    PUBLIC_PATHS.some((p) => pathname.startsWith(p)) ||
    pathname.startsWith("/invite/");

  useEffect(() => {
    if (!authLoading && !user && !isPublicRoute) {
      router.replace("/login");
    }
  }, [authLoading, user, isPublicRoute, router]);

  if (isPublicRoute) {
    return <div className="min-h-screen bg-[#f6f8f6]">{children}</div>;
  }

  if (authLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f8f6]">
        <div className="rounded-2xl bg-white px-6 py-4 text-sm font-medium text-slate-600 shadow-sm">
          Loading FamilySpend...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f6f8f6] pb-24 md:flex md:pb-0">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:border-r md:border-[#e2eae4] md:bg-white">
        <div className="flex items-center gap-2.5 border-b border-[#e2eae4] px-5 py-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-700 text-white">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <div className="text-lg font-extrabold tracking-tight text-slate-900">
              FamilySpend
            </div>
            <div className="text-xs text-slate-500">Shared Group Tracker</div>
          </div>
        </div>

        {/* Desktop Group Switcher */}
        {groups.length > 0 && (
          <div className="border-b border-[#e2eae4] p-4">
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Active Group
            </label>
            <div className="relative">
              <select
                value={activeGroupId ?? ""}
                onChange={(e) => selectGroup(e.target.value)}
                aria-label="Select group"
                className="w-full appearance-none rounded-xl border border-green-200 bg-green-50/70 py-2.5 pl-3 pr-8 text-sm font-bold text-green-900 focus:border-green-600 focus:outline-none"
              >
                {groups.map((g) => (
                  <option key={g.group_id} value={g.group_id}>
                    {g.group_name} ({g.currency})
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-3 h-4 w-4 text-green-800" />
            </div>
          </div>
        )}

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition ${
                  active
                    ? "bg-green-700 text-white shadow-sm"
                    : "text-slate-700 hover:bg-green-50 hover:text-green-900"
                }`}
              >
                <Icon className="h-5 w-5" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[#e2eae4] p-4">
          {activeGroupId && (
            <button
              type="button"
              onClick={() => {
                setEditingExpense(null);
                openAddExpense();
              }}
              className="mb-4 flex w-full items-center justify-center gap-2 rounded-xl bg-green-700 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-green-800"
            >
              <Plus className="h-4 w-4" /> Add Expense
            </button>
          )}
          <div className="flex items-center justify-between">
            <div className="min-w-0">
              <div className="truncate text-sm font-bold text-slate-900">
                {user.name}
              </div>
              <div className="truncate text-xs text-slate-500">{user.email}</div>
            </div>
            <button
              type="button"
              onClick={async () => {
                await logout();
                router.push("/login");
              }}
              title="Sign out"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-red-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#e2eae4] bg-white/95 px-4 py-3 backdrop-blur md:hidden">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-green-700 text-white">
              <Wallet className="h-4 w-4" />
            </div>
            <span className="text-base font-extrabold text-slate-900">
              FamilySpend
            </span>
          </Link>

          {activeGroupId && (
            <button
              type="button"
              onClick={() => {
                setEditingExpense(null);
                openAddExpense();
              }}
              className="flex items-center gap-1.5 rounded-full bg-green-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm active:scale-95"
            >
              <Plus className="h-4 w-4" /> Add Expense
            </button>
          )}
        </header>

        <main className="mx-auto max-w-5xl p-4 sm:p-6">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-4 border-t border-[#e2eae4] bg-white pb-safe md:hidden">
        {NAV_ITEMS.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 text-xs font-semibold ${
                active ? "text-green-700" : "text-slate-500"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <AddExpenseModal
        open={addExpenseOpen}
        editingExpense={editingExpense}
        onClose={() => {
          setAddExpenseOpen(false);
          setEditingExpense(null);
        }}
      />
      <UploadBillModal
        open={uploadBillOpen}
        onClose={() => setUploadBillOpen(false)}
      />
    </div>
  );
}
