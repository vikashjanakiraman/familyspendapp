import { NextRequest, NextResponse } from "next/server";
import { buildDashboardData } from "@/lib/analytics";
import { requireAuth } from "@/lib/auth";
import { getTodayISO } from "@/lib/constants";
import { requireGroupMember } from "@/lib/group-auth";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { groupId } = await context.params;
  const access = await requireGroupMember(groupId, auth.user.user_id);
  if (access.error) return access.error;

  const { searchParams } = new URL(req.url);
  const asOf = searchParams.get("asOf") || getTodayISO();

  const data = await buildDashboardData(groupId, asOf);
  return NextResponse.json({
    group: access.group,
    role: access.membership.role,
    ...data,
  });
}
