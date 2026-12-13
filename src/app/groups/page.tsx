"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  CheckCircle2,
  Copy,
  Link2,
  LogOut,
  Plus,
  Shield,
  Tag,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { CURRENCIES } from "@/lib/constants";
import { useApp } from "@/components/AppProvider";
import { InstallAppCard } from "@/components/InstallAppCard";

interface InvitationRow {
  invitation_id: string;
  invited_email: string | null;
  invitation_token: string;
  expires_at: string;
  status: string;
}

export default function GroupsSettingsPage() {
  const router = useRouter();
  const {
    user,
    groups,
    pendingInvitations,
    activeGroupId,
    activeGroup,
    members,
    categories,
    selectGroup,
    refreshGroups,
    refreshGroupDetails,
    refreshAuth,
    logout,
  } = useApp();

  // Create group state
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupDesc, setNewGroupDesc] = useState("");
  const [newGroupCurrency, setNewGroupCurrency] = useState("INR");

  // Edit active group state
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editCurrency, setEditCurrency] = useState("INR");

  // Invite & Add Member state
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitations, setInvitations] = useState<InvitationRow[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [directAddEmail, setDirectAddEmail] = useState("");

  // Custom Category state
  const [newCategory, setNewCategory] = useState("");

  // Profile state
  const [profileName, setProfileName] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const isAdmin = activeGroup?.role === "admin";

  useEffect(() => {
    if (activeGroup) {
      setEditName(activeGroup.group_name);
      setEditDesc(activeGroup.description || "");
      setEditCurrency(activeGroup.currency || "INR");
    }
  }, [activeGroup]);

  useEffect(() => {
    if (user) {
      setProfileName(user.name);
    }
  }, [user]);

  const loadInvitations = useCallback(async () => {
    if (!activeGroupId || !isAdmin) {
      setInvitations([]);
      return;
    }
    const res = await fetch(`/api/groups/${activeGroupId}/invitations`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      setInvitations(
        (data.invitations ?? []).filter(
          (i: InvitationRow) => i.status === "pending"
        )
      );
    }
  }, [activeGroupId, isAdmin]);

  useEffect(() => {
    void loadInvitations();
  }, [loadInvitations]);

  const clearAlerts = () => {
    setStatusMsg("");
    setErrorMsg("");
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    const res = await fetch("/api/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        group_name: newGroupName,
        description: newGroupDesc,
        currency: newGroupCurrency,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Unable to create group");
      return;
    }
    setNewGroupName("");
    setNewGroupDesc("");
    setShowCreateGroup(false);
    await refreshGroups(data.group.group_id);
    selectGroup(data.group.group_id);
    setStatusMsg(`Created group "${data.group.group_name}".`);
  };

  const handleSaveGroupSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroupId) return;
    clearAlerts();
    const res = await fetch(`/api/groups/${activeGroupId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        group_name: editName,
        description: editDesc,
        currency: editCurrency,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Unable to update group");
      return;
    }
    await refreshGroups(activeGroupId);
    setStatusMsg("Group settings updated.");
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroupId) return;
    clearAlerts();
    const res = await fetch(`/api/groups/${activeGroupId}/invitations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ invited_email: inviteEmail }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Unable to create invitation");
      return;
    }
    setInviteEmail("");
    await loadInvitations();
    setStatusMsg("Invitation link created.");
  };

  const handleRevokeInvite = async (invitationId: string) => {
    if (!activeGroupId) return;
    clearAlerts();
    await fetch(
      `/api/groups/${activeGroupId}/invitations/${invitationId}`,
      { method: "DELETE" }
    );
    await loadInvitations();
  };

  const handleAcceptPendingInvite = async (token: string) => {
    clearAlerts();
    const res = await fetch(`/api/invitations/${token}/accept`, {
      method: "POST",
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Unable to accept invitation");
      return;
    }
    await refreshGroups(data.group_id);
    selectGroup(data.group_id);
    setStatusMsg(`Joined "${data.group_name}".`);
  };

  const handleDirectAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroupId) return;
    clearAlerts();
    const res = await fetch(`/api/groups/${activeGroupId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: directAddEmail }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Unable to add member");
      return;
    }
    setDirectAddEmail("");
    await refreshGroupDetails(activeGroupId);
    await refreshGroups(activeGroupId);
    setStatusMsg("Member added to group.");
  };

  const handleToggleRole = async (
    membershipId: string,
    currentRole: "admin" | "member"
  ) => {
    if (!activeGroupId) return;
    clearAlerts();
    const nextRole = currentRole === "admin" ? "member" : "admin";
    const res = await fetch(
      `/api/groups/${activeGroupId}/members/${membershipId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: nextRole }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Unable to update member role");
      return;
    }
    await refreshGroupDetails(activeGroupId);
    setStatusMsg("Member role updated.");
  };

  const handleRemoveMember = async (membershipId: string, name: string) => {
    if (!activeGroupId) return;
    if (!window.confirm(`Remove ${name} from this group?`)) return;
    clearAlerts();
    const res = await fetch(
      `/api/groups/${activeGroupId}/members/${membershipId}`,
      { method: "DELETE" }
    );
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Unable to remove member");
      return;
    }
    await refreshGroupDetails(activeGroupId);
    await refreshGroups(activeGroupId);
    setStatusMsg(`${name} removed from group.`);
  };

  const handleLeaveGroup = async () => {
    if (!activeGroupId || !activeGroup) return;
    if (!window.confirm(`Leave "${activeGroup.group_name}"?`)) return;
    clearAlerts();
    const res = await fetch(`/api/groups/${activeGroupId}/leave`, {
      method: "POST",
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Unable to leave group");
      return;
    }
    await refreshGroups();
    setStatusMsg(`Left "${activeGroup.group_name}".`);
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroupId) return;
    clearAlerts();
    const res = await fetch(`/api/groups/${activeGroupId}/categories`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category_name: newCategory }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Unable to add category");
      return;
    }
    setNewCategory("");
    await refreshGroupDetails(activeGroupId);
    setStatusMsg(`Added category "${data.category.category_name}".`);
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    const res = await fetch("/api/auth/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: profileName,
        ...(newPassword ? { currentPassword, newPassword } : {}),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Unable to update profile");
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    await refreshAuth();
    setStatusMsg("Profile updated.");
  };

  const copyInviteUrl = (token: string, id: string) => {
    const url = `${window.location.origin}/invite/${token}`;
    void navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Groups &amp; Settings
          </h1>
          <p className="text-xs text-slate-500">
            Manage groups, invite members, custom categories, and your account
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateGroup((s) => !s)}
          className="flex items-center gap-1.5 rounded-xl bg-green-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-green-800"
        >
          <Plus className="h-4 w-4" /> New Group
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-800">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Pending Email Invitations */}
      {pendingInvitations.length > 0 && (
        <section className="rounded-3xl border border-green-200 bg-green-50 p-5">
          <h2 className="mb-3 text-base font-extrabold text-green-900">
            Pending Group Invitations
          </h2>
          <div className="space-y-2.5">
            {pendingInvitations.map((inv) => (
              <div
                key={inv.invitation_id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3.5 shadow-sm"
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
                  onClick={() =>
                    handleAcceptPendingInvite(inv.invitation_token)
                  }
                  className="flex items-center gap-1.5 rounded-xl bg-green-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-green-800"
                >
                  <CheckCircle2 className="h-4 w-4" /> Accept &amp; Join
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Create New Group Form */}
      {showCreateGroup && (
        <section className="rounded-3xl border border-green-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-extrabold text-slate-900">
            Create New Group
          </h2>
          <form onSubmit={handleCreateGroup} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                minLength={2}
                placeholder="Group name (e.g. Goa Trip)"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-green-600 focus:outline-none"
              />
              <input
                type="text"
                placeholder="Description (optional)"
                value={newGroupDesc}
                onChange={(e) => setNewGroupDesc(e.target.value)}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-green-600 focus:outline-none"
              />
              <select
                value={newGroupCurrency}
                onChange={(e) => setNewGroupCurrency(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-green-600 focus:outline-none"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="rounded-xl bg-green-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-green-800"
              >
                Create Group
              </button>
              <button
                type="button"
                onClick={() => setShowCreateGroup(false)}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Your Groups Switcher */}
      <section className="rounded-3xl border border-[#e2eae4] bg-white p-5 shadow-sm">
        <h2 className="mb-3 flex items-center gap-2 text-base font-extrabold text-slate-900">
          <Users className="h-5 w-5 text-green-700" /> Your Groups (
          {groups.length})
        </h2>
        {groups.length === 0 ? (
          <p className="text-sm text-slate-500">
            You do not belong to any group yet. Create one above!
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {groups.map((g) => {
              const selected = g.group_id === activeGroupId;
              return (
                <button
                  key={g.group_id}
                  type="button"
                  onClick={() => selectGroup(g.group_id)}
                  className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                    selected
                      ? "border-green-700 bg-green-50/70"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div>
                    <div className="font-bold text-slate-900">
                      {g.group_name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {g.currency} • {g.member_count} member
                      {g.member_count === 1 ? "" : "s"} • {g.role}
                    </div>
                  </div>
                  {selected && (
                    <span className="rounded-full bg-green-700 px-2.5 py-1 text-[11px] font-bold text-white">
                      Active
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Active Group Management */}
      {activeGroup && (
        <>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Members */}
            <section className="rounded-3xl border border-[#e2eae4] bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-extrabold text-slate-900">
                  Members — {activeGroup.group_name}
                </h2>
                <button
                  type="button"
                  onClick={handleLeaveGroup}
                  className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  Leave Group
                </button>
              </div>

              <div className="divide-y divide-slate-100">
                {members.map((m) => (
                  <div
                    key={m.membership_id}
                    className="flex items-center justify-between gap-2 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-slate-900">
                          {m.name}
                          {m.user_id === user?.user_id ? " (You)" : ""}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            m.role === "admin"
                              ? "bg-green-100 text-green-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {m.role}
                        </span>
                      </div>
                      <div className="truncate text-xs text-slate-500">
                        {m.email}
                      </div>
                    </div>

                    {isAdmin && m.user_id !== user?.user_id && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleRole(m.membership_id, m.role)
                          }
                          title="Toggle Admin Role"
                          className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Shield className="inline h-3.5 w-3.5" />{" "}
                          {m.role === "admin" ? "Demote" : "Make Admin"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleRemoveMember(m.membership_id, m.name)
                          }
                          title="Remove Member"
                          className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {isAdmin && (
                <form
                  onSubmit={handleDirectAddMember}
                  className="mt-4 flex gap-2 border-t border-slate-100 pt-3"
                >
                  <input
                    type="email"
                    required
                    placeholder="Add existing user by email..."
                    value={directAddEmail}
                    onChange={(e) => setDirectAddEmail(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-green-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="flex items-center gap-1 rounded-xl bg-green-700 px-3 py-2 text-xs font-bold text-white hover:bg-green-800"
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Add
                  </button>
                </form>
              )}
            </section>

            {/* Invitations */}
            <section className="rounded-3xl border border-[#e2eae4] bg-white p-5 shadow-sm">
              <h2 className="mb-3 flex items-center gap-2 text-base font-extrabold text-slate-900">
                <Link2 className="h-5 w-5 text-green-700" /> Invite People
              </h2>

              {!isAdmin ? (
                <p className="text-sm text-slate-500">
                  Only group admins can create or manage invitations.
                </p>
              ) : (
                <>
                  <form onSubmit={handleCreateInvite} className="space-y-2.5">
                    <input
                      type="email"
                      placeholder="Optional email (leave blank for shareable link)"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-green-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="w-full rounded-xl bg-green-700 py-2.5 text-sm font-bold text-white hover:bg-green-800"
                    >
                      Generate Invite Link
                    </button>
                  </form>

                  {invitations.length > 0 && (
                    <div className="mt-4 space-y-2">
                      <div className="text-xs font-semibold text-slate-500">
                        Active Invitations
                      </div>
                      {invitations.map((inv) => (
                        <div
                          key={inv.invitation_id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-slate-800">
                              {inv.invited_email || "Open Invite Link"}
                            </div>
                            <div className="truncate text-[11px] text-slate-500">
                              /invite/{inv.invitation_token}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                copyInviteUrl(
                                  inv.invitation_token,
                                  inv.invitation_id
                                )
                              }
                              className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              {copiedId === inv.invitation_id ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-green-700" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  Copy
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleRevokeInvite(inv.invitation_id)
                              }
                              className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                              title="Revoke"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>
          </div>

          {/* Group Settings & Custom Categories */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {isAdmin && (
              <section className="rounded-3xl border border-[#e2eae4] bg-white p-5 shadow-sm">
                <h2 className="mb-3 text-base font-extrabold text-slate-900">
                  Group Settings
                </h2>
                <form onSubmit={handleSaveGroupSettings} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Group Name
                    </label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-green-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Description
                    </label>
                    <input
                      type="text"
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-green-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Currency
                    </label>
                    <select
                      value={editCurrency}
                      onChange={(e) => setEditCurrency(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-green-600 focus:outline-none"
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
                    className="rounded-xl bg-green-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-green-800"
                  >
                    Save Settings
                  </button>
                </form>
              </section>
            )}

            <section className="rounded-3xl border border-[#e2eae4] bg-white p-5 shadow-sm">
              <h2 className="mb-3 flex items-center gap-2 text-base font-extrabold text-slate-900">
                <Tag className="h-5 w-5 text-green-700" /> Group Categories
              </h2>
              <div className="mb-4 flex flex-wrap gap-2">
                {categories.map((c) => (
                  <span
                    key={c.category_id}
                    className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700"
                  >
                    {c.category_name}
                  </span>
                ))}
              </div>
              <form onSubmit={handleAddCategory} className="flex gap-2">
                <input
                  type="text"
                  required
                  minLength={2}
                  placeholder="Add custom category (e.g. Pets, Tuition)..."
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-green-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-green-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-green-800"
                >
                  Add
                </button>
              </form>
            </section>
          </div>
        </>
      )}

      {/* Install Mobile App */}
      <InstallAppCard />

      {/* User Profile & Logout */}
      <section className="rounded-3xl border border-[#e2eae4] bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Your Profile
            </h2>
            <p className="text-xs text-slate-500">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await logout();
              router.push("/login");
            }}
            className="flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>

        <form onSubmit={handleUpdateProfile} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Display Name
            </label>
            <input
              type="text"
              required
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-green-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Current Password (to change)
            </label>
            <input
              type="password"
              placeholder="Optional"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-green-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              New Password
            </label>
            <input
              type="password"
              placeholder="Optional (min 6 chars)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-green-600 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              className="rounded-xl bg-green-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-green-800"
            >
              Update Profile
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
