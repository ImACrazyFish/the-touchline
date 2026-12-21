import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL, supabaseConfigured } from "./config";

/** Verifies the bearer token sent by the browser. Returns the user id, or null. */
export async function userFromRequest(req: Request): Promise<string | null> {
  if (!supabaseConfigured) return null;
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
  const { data, error } = await supabase.auth.getUser(token);
  return error ? null : (data.user?.id ?? null);
}

export const supabaseServerConfigured = () => supabaseConfigured;
