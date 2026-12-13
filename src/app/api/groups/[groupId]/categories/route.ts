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

  const categories = await getStore().listActiveCategories(groupId);
  return NextResponse.json({ categories });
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

  try {
    const body = await req.json();
    const categoryName = String(body?.category_name ?? "").trim();
    const parentCategory = body?.parent_category
      ? String(body.parent_category).trim()
      : null;

    if (!categoryName || categoryName.length < 2) {
      return NextResponse.json(
        { error: "Category name must be at least 2 characters" },
        { status: 400 }
      );
    }

    const store = getStore();
    const existing = await store.findCategoryByName(groupId, categoryName);

    if (existing) {
      if (existing.is_active) {
        return NextResponse.json(
          { error: "This category already exists in the group" },
          { status: 409 }
        );
      }
      const reactivated = await store.reactivateCategory(
        existing.category_id,
        categoryName,
        parentCategory
      );
      return NextResponse.json({ category: reactivated }, { status: 201 });
    }

    const category = await store.createCategory({
      category_id: crypto.randomUUID(),
      group_id: groupId,
      category_name: categoryName,
      parent_category: parentCategory,
    });

    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    console.error("Create category error:", err);
    return NextResponse.json(
      { error: "Unable to create category" },
      { status: 500 }
    );
  }
}
