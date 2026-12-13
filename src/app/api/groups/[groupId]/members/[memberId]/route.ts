import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { listGroupMembers, requireGroupMember } from "@/lib/group-auth";
import { getStore } from "@/lib/store";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ groupId: string; memberId: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { groupId, memberId } = await context.params;
  const access = await requireGroupMember(groupId, auth.user.user_id);
  if (access.error) return access.error;

  if (access.membership.role !== "admin") {
    return NextResponse.json(
      { error: "Only group admins can update member roles" },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const newRole = body?.role === "admin" ? "admin" : "member";

    const store = getStore();
    const target = await store.getActiveMemberByMembershipId(groupId, memberId);
    if (!target) {
      return NextResponse.json(
        { error: "Member not found" },
        { status: 404 }
      );
    }

    if (target.role === "admin" && newRole !== "admin") {
      const adminCount = await store.countActiveAdmins(groupId);
      if (adminCount <= 1) {
        return NextResponse.json(
          { error: "Group must have at least one admin" },
          { status: 400 }
        );
      }
    }

    await store.updateMemberRole(memberId, newRole);
    return NextResponse.json({ members: await listGroupMembers(groupId) });
  } catch (err) {
    console.error("Update member role error:", err);
    return NextResponse.json(
      { error: "Unable to update member role" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ groupId: string; memberId: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { groupId, memberId } = await context.params;
  const access = await requireGroupMember(groupId, auth.user.user_id);
  if (access.error) return access.error;

  if (access.membership.role !== "admin") {
    return NextResponse.json(
      { error: "Only group admins can remove members" },
      { status: 403 }
    );
  }

  const store = getStore();
  const target = await store.getActiveMemberByMembershipId(groupId, memberId);
  if (!target) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  if (target.role === "admin") {
    const adminCount = await store.countActiveAdmins(groupId);
    if (adminCount <= 1) {
      return NextResponse.json(
        { error: "Cannot remove the only admin from the group" },
        { status: 400 }
      );
    }
  }

  await store.setMembershipStatus(groupId, memberId, "membership_id", "removed");
  return NextResponse.json({ members: await listGroupMembers(groupId) });
}
