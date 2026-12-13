import { NextRequest, NextResponse } from "next/server";
import { hashPassword, requireAuth, verifyPassword } from "@/lib/auth";
import { getStore } from "@/lib/store";

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const store = getStore();
    const name =
      body?.name !== undefined ? String(body.name).trim() : auth.user.name;

    if (!name || name.length < 2) {
      return NextResponse.json(
        { error: "Name must be at least 2 characters" },
        { status: 400 }
      );
    }

    let newHash: string | undefined;
    if (body?.newPassword) {
      const currentPassword = String(body?.currentPassword ?? "");
      const newPassword = String(body.newPassword);
      if (newPassword.length < 6) {
        return NextResponse.json(
          { error: "New password must be at least 6 characters" },
          { status: 400 }
        );
      }

      const row = await store.getUserWithHashById(auth.user.user_id);
      if (!row || !verifyPassword(currentPassword, row.password_hash)) {
        return NextResponse.json(
          { error: "Current password is incorrect" },
          { status: 400 }
        );
      }
      newHash = hashPassword(newPassword);
    }

    const updated = await store.updateUserProfile(
      auth.user.user_id,
      name,
      newHash
    );
    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error("Profile update error:", err);
    return NextResponse.json(
      { error: "Failed to update profile" },
      { status: 500 }
    );
  }
}
