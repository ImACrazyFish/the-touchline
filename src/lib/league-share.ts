"use client";
import { check, getSupabase } from "./supabase/client";

// Sharing a multiplayer career. The person who imports the .fm file owns the league and its saves;
// everyone with an account who opens the invite link can read them. The rules live in the database
// (migration 0006): this file only asks.

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

export interface LeaguePerson { userId: string; name: string; clubUid: number | null; isOwner: boolean; isMe: boolean }
export interface League {
  id: string;
  name: string;
  mine: boolean; // you own it
  people: LeaguePerson[];
  code: string | null; // only the owner gets to see it
}

async function me(): Promise<string> {
  const { data } = await getSupabase().auth.getSession();
  if (!data.session) throw new Error("Please sign in again.");
  return data.session.user.id;
}

export async function loadLeague(id: string): Promise<League | null> {
  const sb = getSupabase();
  const [uid, league, people, invite] = await Promise.all([
    me(),
    sb.from("leagues").select("*").eq("id", id).maybeSingle(),
    sb.from("league_members").select("*").eq("league_id", id).order("joined_at"),
    sb.from("league_invites").select("code").eq("league_id", id).maybeSingle(),
  ]);
  const l = check(league) as Row | null;
  if (!l) return null;
  return {
    id, name: l.name, mine: l.owner_id === uid, code: (check(invite) as Row | null)?.code ?? null,
    people: (check(people) as Row[]).map((p) => ({ userId: p.user_id, name: p.display_name, clubUid: p.club_uid, isOwner: p.user_id === l.owner_id, isMe: p.user_id === uid })),
  };
}

/** Share these saves of yours. Returns the league's id. */
export async function createLeague(input: { name: string; displayName: string; clubUid: number | null; saveIds: string[] }): Promise<string> {
  return check(await getSupabase().rpc("create_league", {
    p_name: input.name.slice(0, 80), p_display_name: input.displayName.slice(0, 60), p_club_uid: input.clubUid, p_save_ids: input.saveIds,
  })) as string;
}

export async function previewLeague(code: string): Promise<{ id: string; name: string; invitedBy: string } | null> {
  const [row] = check(await getSupabase().rpc("league_preview", { p_code: code })) as Row[];
  return row ? { id: row.id, name: row.name, invitedBy: row.invited_by } : null;
}

export async function joinLeague(code: string, displayName: string): Promise<string> {
  return check(await getSupabase().rpc("join_league", { p_code: code, p_display_name: displayName.trim().slice(0, 60) })) as string;
}

/** Say which club you manage, so the others see it and the app opens on it. */
export async function claimClub(leagueId: string, clubUid: number | null) {
  const res = await getSupabase().from("league_members").update({ club_uid: clubUid }).eq("league_id", leagueId).eq("user_id", await me());
  if (res.error?.code === "23505") throw new Error("Someone else in the league already picked that club.");
  check(res);
}

export async function renewInvite(leagueId: string): Promise<string> {
  return check(await getSupabase().rpc("renew_league_invite", { p_league_id: leagueId })) as string;
}

/** Remove someone (the invite link changes too), or leave yourself. */
export async function removePerson(leagueId: string, userId: string) {
  check(await getSupabase().from("league_members").delete().eq("league_id", leagueId).eq("user_id", userId));
}
export const leaveLeague = async (leagueId: string) => removePerson(leagueId, await me());

export async function stopSharing(leagueId: string) {
  check(await getSupabase().from("leagues").delete().eq("id", leagueId));
}

/** Add a save of yours to a league you are in. */
export async function shareSave(saveId: string, leagueId: string) {
  check(await getSupabase().from("saves").update({ league_id: leagueId }).eq("id", saveId));
}
