"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL, supabaseConfigured } from "./config";

export { supabaseConfigured };

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!supabaseConfigured) throw new Error("Supabase is not configured");
  client ??= createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
  return client;
}

/** The database's answer, or a readable error. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function check(res: { data: unknown; error: { message: string; code?: string } | null }): any {
  if (!res.error) return res.data;
  // Table, column or function not found: the SQL hasn't been run, or a newer migration is missing.
  if (["PGRST205", "PGRST204", "PGRST202", "42P01", "42703"].includes(res.error.code ?? "")) {
    throw new Error("The database isn't fully set up yet. Run supabase/setup.sql in the Supabase SQL editor (or the newest file in supabase/migrations if you ran it before).");
  }
  throw new Error(res.error.message);
}
