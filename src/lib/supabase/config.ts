// Supabase settings, shared by browser and server. New projects hand out a "publishable" key,
// older ones an "anon" key; either works. NEXT_PUBLIC_ values are filled in at build time, so
// they have to be written out in full here.

const rawUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
const rawKey = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();

/** The dashboard also shows addresses like https://x.supabase.co/rest/v1/: only the origin counts. */
function origin(url: string): string {
  try { return url ? new URL(url).origin : ""; } catch { return ""; }
}

export const SUPABASE_URL = origin(rawUrl);
export const SUPABASE_KEY = rawKey;
export const supabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);
