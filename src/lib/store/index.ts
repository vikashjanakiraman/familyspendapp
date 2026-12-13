import { SqliteStore } from "./sqlite-store";
import { SupabaseStore } from "./supabase-store";
import type { DataStore } from "./types";

let cachedStore: DataStore | null = null;
let cachedMode: string | null = null;

export function getStore(): DataStore {
  const supabaseUrl =
    process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (supabaseUrl && supabaseServiceKey) {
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
