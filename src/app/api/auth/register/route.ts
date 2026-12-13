import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  attachSessionCookie,
  createSession,
  hashPassword,
} from "@/lib/auth";
import { getStore } from "@/lib/store";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = String(body?.name ?? "").trim();
    const email = String(body?.email ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");

    if (!name || name.length < 2) {
      return NextResponse.json(
        { error: "Name must be at least 2 characters" },
        { status: 400 }
      );
    }
    if (!email || !email.includes("@")) {
      return NextResponse.json(
        { error: "Please provide a valid email address" },
        { status: 400 }
      );
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters" },
        { status: 400 }
      );
    }

    const store = getStore();
    const existing = await store.getUserByEmail(email);
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists" },
        { status: 409 }
      );
    }

    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);

    const user = await store.createUser({
      user_id: userId,
      name,
      email,
      password_hash: passwordHash,
      created_at: now,
    });

    const { sessionId, expiresAt } = await createSession(userId);
    const res = NextResponse.json({ user }, { status: 201 });
    return attachSessionCookie(res, sessionId, expiresAt);
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json(
      { error: "Unable to register user" },
      { status: 500 }
    );
  }
}
