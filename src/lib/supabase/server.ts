import "server-only";
import { createClient, isAuthRetryableFetchError } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL, supabaseConfigured } from "./config";

/** Verifies the bearer token sent by the browser. Returns the user id, or null. */
export async function userFromRequest(req: Request): Promise<string | null> {
  if (!supabaseConfigured) return null;
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
  let { data, error } = await supabase.auth.getUser(token);
  if (error && isAuthRetryableFetchError(error)) ({ data, error } = await supabase.auth.getUser(token)); // a hiccup, not a refusal
  if (error) console.error("[auth] couldn't confirm a browser's link", error.status, error.code, error.message);
  return error ? null : (data.user?.id ?? null);
}

export const supabaseServerConfigured = () => supabaseConfigured;
