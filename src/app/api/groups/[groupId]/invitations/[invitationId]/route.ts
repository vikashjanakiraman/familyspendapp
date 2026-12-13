import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { requireGroupMember } from "@/lib/group-auth";
import { getStore } from "@/lib/store";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ groupId: string; invitationId: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { groupId, invitationId } = await context.params;
  const access = await requireGroupMember(groupId, auth.user.user_id);
  if (access.error) return access.error;

  if (access.membership.role !== "admin") {
    return NextResponse.json(
      { error: "Only group admins can revoke invitations" },
      { status: 403 }
    );
  }

  await getStore().revokeInvitation(invitationId, groupId);
  return NextResponse.json({ ok: true });
}
