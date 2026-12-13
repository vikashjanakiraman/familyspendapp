import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { getStore } from "@/lib/store";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { token } = await context.params;
  const store = getStore();
  const inv = await store.getInvitationByToken(token);

  if (!inv || inv.group_status !== "active") {
    return NextResponse.json(
      { error: "Invitation not found" },
      { status: 404 }
    );
  }

  if (inv.status !== "pending") {
    return NextResponse.json(
      { error: `Invitation is ${inv.status}` },
      { status: 400 }
    );
  }

  if (new Date(inv.expires_at).getTime() <= Date.now()) {
    await store.markInvitationStatus(inv.invitation_id, "expired");
    return NextResponse.json(
      { error: "Invitation has expired" },
      { status: 400 }
    );
  }

  if (
    inv.invited_email &&
    inv.invited_email.toLowerCase() !== auth.user.email.toLowerCase()
  ) {
    return NextResponse.json(
      {
        error: `This invitation was issued for ${inv.invited_email}. You are signed in as ${auth.user.email}.`,
      },
      { status: 403 }
    );
  }

  const existingMember = await store.getMembershipByUser(
    inv.group_id,
    auth.user.user_id
  );
  if (!existingMember || existingMember.status !== "active") {
    await store.addOrReactivateMember({
      membership_id: crypto.randomUUID(),
      group_id: inv.group_id,
      user_id: auth.user.user_id,
      role: "member",
      joined_at: new Date().toISOString(),
      existing_membership_id: existingMember?.membership_id,
    });
  }

  if (inv.invited_email) {
    await store.markInvitationStatus(inv.invitation_id, "accepted");
  }

  return NextResponse.json({
    ok: true,
    group_id: inv.group_id,
    group_name: inv.group_name,
  });
}
