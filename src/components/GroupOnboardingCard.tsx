"use client";

import React, { useState } from "react";
import { CheckCircle2, Plus, Users } from "lucide-react";
import { CURRENCIES } from "@/lib/constants";
import { useApp } from "./AppProvider";

export function GroupOnboardingCard() {
  const { pendingInvitations, refreshGroups, selectGroup } = useApp();
  const [groupName, setGroupName] = useState("");
  const [description, setDescription] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          group_name: groupName,
          description,
          currency,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create group");
        return;
      }
      await refreshGroups(data.group.group_id);
      selectGroup(data.group.group_id);
    } catch {
      setError("Network error while creating group");
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptInvite = async (token: string) => {
    setError("");
    try {
      const res = await fetch(`/api/invitations/${token}/accept`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to join group");
        return;
      }
      await refreshGroups(data.group_id);
      selectGroup(data.group_id);
    } catch {
      setError("Network error");
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-5 py-4">
      {pendingInvitations.length > 0 && (
        <div className="rounded-3xl border border-green-200 bg-green-50 p-5">
          <h2 className="mb-3 text-lg font-bold text-green-900">
            Pending Group Invitations
          </h2>
          <div className="space-y-3">
            {pendingInvitations.map((inv) => (
              <div
                key={inv.invitation_id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm"
              >
                <div>
                  <div className="font-bold text-slate-900">
                    {inv.group_name}
                  </div>
                  <div className="text-xs text-slate-500">
                    Invited by {inv.invited_by_name} • {inv.currency}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleAcceptInvite(inv.invitation_token)}
                  className="flex items-center gap-1.5 rounded-xl bg-green-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-green-800"
                >
                  <CheckCircle2 className="h-4 w-4" /> Join
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-3xl border border-[#e2eae4] bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-green-100 text-green-800">
            <Users className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">
              Create Your First Expense Group
            </h1>
            <p className="text-sm text-slate-500">
              e.g. My Family, Apartment Expenses, Chennai Trip
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Group Name *
            </label>
            <input
              type="text"
              required
              minLength={2}
              placeholder="e.g. Home Expenses"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base focus:border-green-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Description (optional)
            </label>
            <input
              type="text"
              placeholder="Monthly household groceries, bills, and utilities"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm focus:border-green-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Currency
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm focus:border-green-600 focus:outline-none"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-green-700 py-3.5 text-base font-bold text-white shadow-sm hover:bg-green-800 disabled:opacity-60"
          >
            <Plus className="h-5 w-5" />
            {loading ? "Creating..." : "Create Group"}
          </button>
        </form>
      </div>
    </div>
  );
}
