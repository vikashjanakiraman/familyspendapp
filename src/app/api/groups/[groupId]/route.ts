import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { CURRENCIES } from "@/lib/constants";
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

  const store = getStore();
  const [members, categories, invitations] = await Promise.all([
    listGroupMembers(groupId),
    store.listActiveCategories(groupId),
    access.membership.role === "admin"
      ? store.listGroupInvitations(groupId, new Date().toISOString())
      : Promise.resolve([]),
  ]);

  return NextResponse.json({
    group: access.group,
    role: access.membership.role,
    members,
    categories,
    invitations,
  });
}

export async function PATCH(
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
      { error: "Only group admins can update group settings" },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const groupName =
      body?.group_name !== undefined
        ? String(body.group_name).trim()
        : access.group.group_name;
    const description =
      body?.description !== undefined
        ? String(body.description).trim()
        : access.group.description;
    const requestedCurrency =
      body?.currency !== undefined
        ? String(body.currency).trim().toUpperCase()
        : access.group.currency;

    if (!groupName || groupName.length < 2) {
      return NextResponse.json(
        { error: "Group name must be at least 2 characters" },
        { status: 400 }
      );
    }

    const validCurrency = CURRENCIES.some((c) => c.code === requestedCurrency)
      ? requestedCurrency
      : access.group.currency;

    await getStore().updateGroup(groupId, {
      group_name: groupName,
      description,
      currency: validCurrency,
    });

    return NextResponse.json({
      group: {
        ...access.group,
        group_name: groupName,
        description,
        currency: validCurrency,
      },
    });
  } catch (err) {
    console.error("Update group error:", err);
    return NextResponse.json(
      { error: "Failed to update group" },
      { status: 500 }
    );
  }
}
