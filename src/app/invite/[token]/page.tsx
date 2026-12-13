"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { CheckCircle2, Users } from "lucide-react";
import { useApp } from "@/components/AppProvider";

interface InvitationPreview {
  invitation_id: string;
  group_id: string;
  group_name: string;
  description: string;
  currency: string;
  invited_email: string | null;
  invited_by_name: string;
  status: string;
}

export default function InvitePage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const router = useRouter();
  const { user, authLoading, refreshGroups, selectGroup } = useApp();

  const [invite, setInvite] = useState<InvitationPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/invitations/${token}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Invalid invitation");
        setInvite(data.invitation);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [token]);

  const handleJoin = async () => {
    setJoining(true);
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
      router.push("/");
    } catch {
      setError("Network error while joining group");
    } finally {
      setJoining(false);
    }
  };

  const nextUrl = encodeURIComponent(`/invite/${token}`);

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl border border-[#e2eae4] bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-5 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-green-100 text-green-800">
            <Users className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Group Invitation
          </h1>
        </div>

        {loading ? (
          <p className="text-center text-sm text-slate-500">
            Loading invitation details...
          </p>
        ) : error && !invite ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-center text-sm text-red-700">
            {error}
          </div>
        ) : invite ? (
          <div className="space-y-5">
            <div className="rounded-2xl bg-green-50 p-4 text-center">
              <div className="text-xs font-semibold uppercase tracking-wide text-green-700">
                {invite.invited_by_name} invited you to join
              </div>
              <div className="mt-1 text-xl font-extrabold text-slate-900">
                {invite.group_name}
              </div>
              {invite.description && (
                <div className="mt-1 text-sm text-slate-600">
                  {invite.description}
                </div>
              )}
              <div className="mt-2 inline-block rounded-full bg-white px-3 py-1 text-xs font-semibold text-green-800">
                Currency: {invite.currency}
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            {invite.status !== "pending" ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-center text-sm text-amber-800">
                This invitation is {invite.status}.
              </div>
            ) : authLoading ? (
              <p className="text-center text-sm text-slate-500">Checking account...</p>
            ) : user ? (
              <div className="space-y-3">
                <p className="text-center text-xs text-slate-500">
                  Signed in as <strong>{user.email}</strong>
                </p>
                <button
                  type="button"
                  onClick={handleJoin}
                  disabled={joining}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-green-700 py-3.5 text-base font-bold text-white shadow-sm hover:bg-green-800 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-5 w-5" />
                  {joining ? "Joining Group..." : "Accept & Join Group"}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-center text-sm text-slate-600">
                  Sign in or create an account to join this group.
                </p>
                <Link
                  href={`/register?next=${nextUrl}`}
                  className="block w-full rounded-2xl bg-green-700 py-3.5 text-center text-base font-bold text-white hover:bg-green-800"
                >
                  Create Account & Join
                </Link>
                <Link
                  href={`/login?next=${nextUrl}`}
                  className="block w-full rounded-2xl border border-slate-300 bg-white py-3.5 text-center text-base font-bold text-slate-800 hover:bg-slate-50"
                >
                  Sign In to Existing Account
                </Link>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
