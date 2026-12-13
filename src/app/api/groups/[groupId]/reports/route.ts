import { NextRequest, NextResponse } from "next/server";
import { buildReportsData } from "@/lib/analytics";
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
  const startDate = searchParams.get("startDate") || undefined;
  const endDate = searchParams.get("endDate") || undefined;
  const memberId = searchParams.get("memberId") || undefined;
  const asOf = searchParams.get("asOf") || getTodayISO();

  const data = await buildReportsData(groupId, {
    startDate,
    endDate,
    memberId,
    referenceDateISO: asOf,
  });

  return NextResponse.json({
    group: access.group,
    ...data,
  });
}
