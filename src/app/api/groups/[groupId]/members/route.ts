import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { listGroupMembers, requireGroupMember } from "@/lib/group-auth";
import { getStore } from "@/lib/store";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { groupId } = await context.params;
  const access = await requireGroupMember(groupId, auth.user.user_id);
  if (access.error) return access.error;

  return NextResponse.json({ members: await listGroupMembers(groupId) });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { groupId } = await context.params;
  const access = await requireGroupMember(groupId, auth.user.user_id);
  if (access.error) return access.error;

  if (access.membership.role !== "admin") {
    return NextResponse.json(
      { error: "Only group admins can add members directly" },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const email = String(body?.email ?? "").trim().toLowerCase();
    const role = body?.role === "admin" ? "admin" : "member";

    if (!email) {
      return NextResponse.json(
        { error: "Member email is required" },
        { status: 400 }
      );
    }

    const store = getStore();
    const user = await store.getUserByEmail(email);

    if (!user) {
      return NextResponse.json(
        {
          error:
            "No registered user found with that email. Use Create Invitation to send them an invite link.",
        },
        { status: 404 }
      );
    }

    const existing = await store.getMembershipByUser(groupId, user.user_id);
    if (existing?.status === "active") {
      return NextResponse.json(
        { error: "User is already an active member of this group" },
        { status: 409 }
      );
    }

    await store.addOrReactivateMember({
      membership_id: crypto.randomUUID(),
      group_id: groupId,
      user_id: user.user_id,
      role,
      joined_at: new Date().toISOString(),
      existing_membership_id: existing?.membership_id,
    });

    return NextResponse.json(
      { members: await listGroupMembers(groupId) },
      { status: 201 }
    );
  } catch (err) {
    console.error("Add member error:", err);
    return NextResponse.json(
      { error: "Unable to add member" },
      { status: 500 }
    );
  }
}
