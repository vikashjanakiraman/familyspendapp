import { NextResponse } from "next/server";
import { getStore } from "./store";
import type { GroupMembership, GroupRecord } from "./store/types";

export type { GroupMembership, GroupRecord };

export async function getActiveMembership(
  groupId: string,
  userId: string
): Promise<{ group: GroupRecord; membership: GroupMembership } | null> {
  return getStore().getActiveMembership(groupId, userId);
}

export async function requireGroupMember(
  groupId: string,
  userId: string
): Promise<
  | { group: GroupRecord; membership: GroupMembership; error: null }
  | { group: null; membership: null; error: NextResponse }
> {
  const access = await getActiveMembership(groupId, userId);
  if (!access) {
    return {
      group: null,
      membership: null,
      error: NextResponse.json(
        { error: "Forbidden: you are not an active member of this group" },
        { status: 403 }
      ),
    };
  }
  return { ...access, error: null };
}

export async function isGroupActiveMember(
  groupId: string,
  userId: string
): Promise<boolean> {
  return (await getActiveMembership(groupId, userId)) !== null;
}

export async function listGroupMembers(groupId: string) {
  return getStore().listGroupMembers(groupId);
}
