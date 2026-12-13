import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body?.email ?? "").trim().toLowerCase();
    if (!email) {
      return NextResponse.json(
        { error: "Email is required" },
        { status: 400 }
      );
    }

    const store = getStore();
    const user = await store.getUserByEmail(email);

    if (!user) {
      return NextResponse.json({
        message:
          "If an account exists for that email, a password reset link has been generated.",
      });
    }

    const token = crypto.randomBytes(24).toString("hex");
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 60 * 60 * 1000).toISOString();

    await store.createPasswordReset({
      token,
      user_id: user.user_id,
      expires_at: expiresAt,
      created_at: now.toISOString(),
    });

    return NextResponse.json({
      message:
        "Password reset link generated. Use the link below to set a new password.",
      resetToken: token,
      resetUrl: `/reset-password?token=${token}`,
    });
  } catch (err) {
    console.error("Forgot password error:", err);
    return NextResponse.json(
      { error: "Unable to process password reset request" },
      { status: 500 }
    );
  }
}
