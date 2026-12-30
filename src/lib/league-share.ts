"use client";
import { check, getSupabase } from "./supabase/client";

// Careers used to be shared with other accounts through an invite link. That is gone, but people who
// joined back then can still read along until the owner ends it. The rules live in migration 0006.

/** The people who can still read this league's careers, if it is yours. */
export async function readersOf(leagueId: string, me: string): Promise<string[]> {
  const sb = getSupabase();
  const league = check(await sb.from("leagues").select("owner_id").eq("id", leagueId).maybeSingle()) as { owner_id: string } | null;
  if (league?.owner_id !== me) return [];
  const people = check(await sb.from("league_members").select("user_id, display_name").eq("league_id", leagueId)) as { user_id: string; display_name: string }[];
  return people.filter((p) => p.user_id !== me).map((p) => p.display_name);
}

/** Ends their access. The careers themselves stay as they are. */
export async function stopSharing(leagueId: string) {
  check(await getSupabase().from("leagues").delete().eq("id", leagueId));
}
