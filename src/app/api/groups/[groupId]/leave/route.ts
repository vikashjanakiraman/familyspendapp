import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { listGroupMembers, requireGroupMember } from "@/lib/group-auth";
import { getStore } from "@/lib/store";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { groupId } = await context.params;
  const access = await requireGroupMember(groupId, auth.user.user_id);
  if (access.error) return access.error;

  const activeMembers = await listGroupMembers(groupId);
  const otherMembers = activeMembers.filter(
    (m) => m.user_id !== auth.user.user_id
  );
  const otherAdmins = otherMembers.filter((m) => m.role === "admin");

  if (
    access.membership.role === "admin" &&
    otherMembers.length > 0 &&
    otherAdmins.length === 0
  ) {
    return NextResponse.json(
      {
        error:
          "Promote another member to admin before leaving, so the group always has an admin.",
      },
      { status: 400 }
    );
  }

  const store = getStore();
  await store.setMembershipStatus(
    groupId,
    auth.user.user_id,
    "user_id",
    "left"
  );

  if (otherMembers.length === 0) {
    await store.archiveGroup(groupId);
  }

  return NextResponse.json({ ok: true });
}
