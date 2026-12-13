import { NextRequest, NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { getStore } from "@/lib/store";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const token = String(body?.token ?? "").trim();
    const newPassword = String(body?.newPassword ?? "");

    if (!token) {
      return NextResponse.json(
        { error: "Reset token is required" },
        { status: 400 }
      );
    }
    if (newPassword.length < 6) {
      return NextResponse.json(
        { error: "New password must be at least 6 characters" },
        { status: 400 }
      );
    }

    const store = getStore();
    const reset = await store.getPasswordReset(token);

    if (!reset || reset.used) {
      return NextResponse.json(
        { error: "Invalid or already used reset token" },
        { status: 400 }
      );
    }

    if (new Date(reset.expires_at).getTime() <= Date.now()) {
      return NextResponse.json(
        { error: "Reset token has expired" },
        { status: 400 }
      );
    }

    const newHash = hashPassword(newPassword);
    const existingUser = await store.getUserWithHashById(reset.user_id);
    if (!existingUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    await store.updateUserProfile(reset.user_id, existingUser.name, newHash);
    await store.markPasswordResetUsed(token);
    await store.deleteUserSessions(reset.user_id);

    return NextResponse.json({
      message: "Password updated successfully. Please sign in.",
    });
  } catch (err) {
    console.error("Reset password error:", err);
    return NextResponse.json(
      { error: "Unable to reset password" },
      { status: 500 }
    );
  }
}
