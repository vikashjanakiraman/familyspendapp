import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { requireGroupMember } from "@/lib/group-auth";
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

  if (access.membership.role !== "admin") {
    return NextResponse.json(
      { error: "Only group admins can view invitations" },
      { status: 403 }
    );
  }

  const invitations = await getStore().listGroupInvitations(groupId);
  return NextResponse.json({ invitations });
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
      { error: "Only group admins can create invitations" },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const invitedEmailRaw = String(body?.invited_email ?? "").trim().toLowerCase();
    const invitedEmail = invitedEmailRaw ? invitedEmailRaw : null;

    if (invitedEmail && !invitedEmail.includes("@")) {
      return NextResponse.json(
        { error: "Please enter a valid email or leave blank for an invite link" },
        { status: 400 }
      );
    }

    const invitationId = crypto.randomUUID();
    const token = crypto.randomBytes(20).toString("hex");
    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + 7 * 24 * 60 * 60 * 1000
    ).toISOString();

    await getStore().createInvitation({
      invitation_id: invitationId,
      group_id: groupId,
      invited_email: invitedEmail,
      invitation_token: token,
      invited_by: auth.user.user_id,
      expires_at: expiresAt,
      status: "pending",
      created_at: now.toISOString(),
    });

    return NextResponse.json(
      {
        invitation: {
          invitation_id: invitationId,
          group_id: groupId,
          invited_email: invitedEmail,
          invitation_token: token,
          invite_path: `/invite/${token}`,
          expires_at: expiresAt,
          status: "pending",
          created_at: now.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create invitation error:", err);
    return NextResponse.json(
      { error: "Unable to create invitation" },
      { status: 500 }
    );
  }
}
