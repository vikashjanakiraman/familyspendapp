import { SqliteStore } from "./sqlite-store";
import { SupabaseStore } from "./supabase-store";
import type { DataStore } from "./types";

let cachedStore: DataStore | null = null;
let cachedMode: string | null = null;

export function getStore(): DataStore {
  const rawUrl = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ""
  ).trim();
  const supabaseServiceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY || ""
  ).trim();

  if (rawUrl && supabaseServiceKey) {
    let supabaseUrl = rawUrl;
    try {
      // Strip any accidental path such as /rest/v1 copied from Supabase Data API docs
      supabaseUrl = new URL(rawUrl).origin;
    } catch {
      supabaseUrl = rawUrl.replace(/\/+$/, "");
    }
    const mode = `supabase:${supabaseUrl}`;
    if (cachedStore && cachedMode === mode) return cachedStore;
    cachedStore = new SupabaseStore(supabaseUrl, supabaseServiceKey);
    cachedMode = mode;
    return cachedStore;
  }

  if (process.env.VERCEL) {
    throw new Error(
      "Supabase environment variables (NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY) are required on Vercel."
    );
  }

  const sqliteMode = `sqlite:${process.env.FAMILYSPEND_DB_PATH || "default"}`;
  if (cachedStore && cachedMode === sqliteMode) return cachedStore;
  cachedStore = new SqliteStore();
  cachedMode = sqliteMode;
  return cachedStore;
}
