import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getStore } from "./store";
import type { AuthUser } from "./store/types";

export type { AuthUser };

export const SESSION_COOKIE_NAME = "familyspend_session";
const SESSION_TTL_DAYS = 30;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export async function createSession(userId: string): Promise<{
  sessionId: string;
  expiresAt: string;
}> {
  const store = getStore();
  const sessionId = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_DAYS * 86400 * 1000);
  const expiresAt = expires.toISOString();
  await store.createSession({
    session_id: sessionId,
    user_id: userId,
    expires_at: expiresAt,
    created_at: now.toISOString(),
  });
  return { sessionId, expiresAt };
}

export async function deleteSession(sessionId: string): Promise<void> {
  await getStore().deleteSession(sessionId);
}

export async function getSessionUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const store = getStore();
  const row = await store.getSessionWithUser(token);
  if (!row) return null;

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await store.deleteSession(token);
    return null;
  }

  return {
    user_id: row.user_id,
    name: row.name,
    email: row.email,
    created_at: row.created_at,
  };
}

export function attachSessionCookie(
  res: NextResponse,
  sessionId: string,
  expiresAt: string
): NextResponse {
  res.cookies.set(SESSION_COOKIE_NAME, sessionId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires: new Date(expiresAt),
    secure: process.env.FORCE_SECURE_COOKIES === "true",
  });
  return res;
}

export function clearSessionCookie(res: NextResponse): NextResponse {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}

export async function requireAuth(): Promise<
  | { user: AuthUser; error: null }
  | { user: null; error: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  return { user, error: null };
}
