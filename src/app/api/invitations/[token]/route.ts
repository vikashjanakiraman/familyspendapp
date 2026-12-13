import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const inv = await getStore().getInvitationByToken(token);

  if (!inv || inv.group_status !== "active") {
    return NextResponse.json(
      { error: "Invitation not found" },
      { status: 404 }
    );
  }

  const isExpired = new Date(inv.expires_at).getTime() <= Date.now();
  return NextResponse.json({
    invitation: {
      invitation_id: inv.invitation_id,
      group_id: inv.group_id,
      group_name: inv.group_name,
      description: inv.description,
      currency: inv.currency,
      invited_email: inv.invited_email,
      invited_by_name: inv.invited_by_name,
      expires_at: inv.expires_at,
      status: isExpired && inv.status === "pending" ? "expired" : inv.status,
    },
  });
}
