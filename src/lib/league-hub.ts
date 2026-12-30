import type { Outcome } from "./format";
import type { Article, Save, SaveEvent } from "./types";

// The league hub: every human manager of one multiplayer .fm file on one page.
// Each manager is imported as a save of their own; here those saves are linked back together,
// and results are pooled so a manager who isn't imported yet still shows up through the others.
// Pure functions, like rivalry.ts.

export interface HubMember {
  id: string; // the save's id, or "club:<uid>" for a manager who isn't imported yet
  clubUid?: number;
  clubName: string;
  managerName: string;
  save?: Save;
}

export interface HubMatch {
  date: string;
  home: string; // a member's id, or a club name
  away: string;
  homeName: string;
  awayName: string;
  homeGoals: number;
  awayGoals: number;
  competition: string;
}

export interface MemberData { events: SaveEvent[]; articles: Article[] }

/** Friendlies don't count: competition names come in the game's language. */
export const isFriendly = (competition: string) => /friendl|vriendschap|oefen|amical|freundschaft|amichevol|amistos|prijateljsk/i.test(competition);

const uidOf = (s: Save) => s.importedFrom?.clubUid;

/** Were these two saves imported from the same multiplayer career? */
export function sameCareer(a: Save, b: Save): boolean {
  const ia = a.importedFrom, ib = b.importedFrom;
  if (!ia || !ib || a.id === b.id || ia.game !== ib.game || ia.clubUid == null || ib.clubUid == null || ia.clubUid === ib.clubUid) return false;
  const knows = (x: typeof ia, uid: number) => x.humans?.some((h) => h.clubUid === uid);
  if (ia.humans && ib.humans) return Boolean(knows(ia, ib.clubUid) && knows(ib, ia.clubUid));
  if (ia.humans || ib.humans) return Boolean(knows(ia, ib.clubUid) || knows(ib, ia.clubUid));
  // Imported before the managers were remembered: the same in-game day is the best evidence there is.
  return a.currentDate === b.currentDate;
}

/** Everyone in the active save's career, the active save first. */
export function hubMembers(save: Save, saves: Save[]): HubMember[] {
  const members: HubMember[] = [{ id: save.id, clubUid: uidOf(save), clubName: save.clubName, managerName: save.managerName, save }];
  const linked = saves.filter((s) => sameCareer(save, s))
    .sort((a, b) => Number(a.shared ?? false) - Number(b.shared ?? false) || (b.importedFrom?.importedAt ?? "").localeCompare(a.importedFrom?.importedAt ?? ""));
  for (const s of linked) {
    if (members.some((m) => m.clubUid === uidOf(s))) continue; // the same club imported twice: yours wins, then the newest
    members.push({ id: s.id, clubUid: uidOf(s), clubName: s.clubName, managerName: s.managerName, save: s });
  }
  for (const h of save.importedFrom?.humans ?? []) {
    if (members.some((m) => m.clubUid === h.clubUid)) continue;
    members.push({ id: `club:${h.clubUid}`, clubUid: h.clubUid, clubName: h.clubName, managerName: h.managerName ?? "Human manager" });
  }
  return members;
}

export interface Career { key: string; label: string; clubs: HubMember[] }

/** All saves, grouped by the FM save they came from: the clubs of one group are what you switch between. */
export function careers(saves: Save[]): Career[] {
  const out: Career[] = [];
  const seen = new Set<string>();
  // A friend's copy of a club you have yourself would only be a second, read-only entry.
  const twin = (s: Save) => s.shared && uidOf(s) != null && saves.some((o) => !o.shared && uidOf(o) === uidOf(s) && o.importedFrom?.game === s.importedFrom?.game);
  for (const s of saves.filter((x) => !twin(x))) {
    if (seen.has(s.id)) continue;
    const clubs = hubMembers(s, saves).filter((m) => !m.save || (!seen.has(m.save.id) && !twin(m.save)));
    for (const m of clubs) seen.add(m.id);
    // A fixed order, whichever club is on screen.
    clubs.sort((a, b) => Number(!a.save) - Number(!b.save) || a.clubName.localeCompare(b.clubName));
    out.push({ key: s.id, label: s.importedFrom ? `${s.importedFrom.game} save, ${s.season}` : s.isDemo ? "Sample" : s.season, clubs });
  }
  return out;
}

/** A club can be renamed on import, so a member answers to the name in the file as well. */
function idByName(members: HubMember[]): Map<string, string> {
  const map = new Map<string, string>();
  const humans = members.flatMap((m) => m.save?.importedFrom?.humans ?? []);
  for (const m of members) {
    map.set(m.clubName, m.id);
    const inFile = humans.find((h) => h.clubUid === m.clubUid);
    if (inFile) map.set(inFile.clubName, m.id);
  }
  return map;
}

/** Every match with a member in it, from all the saves together, each match once, oldest first. */
export function hubMatches(members: HubMember[], data: Record<string, MemberData>): HubMatch[] {
  const ids = idByName(members);
  const label = new Map(members.map((m) => [m.id, m.clubName]));
  const found = new Map<string, HubMatch>();
  const add = (date: string, homeName: string, awayName: string, homeGoals: number, awayGoals: number, competition: string) => {
    const home = ids.get(homeName) ?? homeName, away = ids.get(awayName) ?? awayName;
    if (!label.has(home) && !label.has(away)) return;
    const key = `${date}|${home}|${away}`;
    if (!found.has(key)) found.set(key, { date, home, away, homeName: label.get(home) ?? homeName, awayName: label.get(away) ?? awayName, homeGoals, awayGoals, competition });
  };
  for (const m of members) {
    for (const e of data[m.id]?.events ?? []) {
      if (e.type === "match_result" && e.match) add(e.date, e.match.homeTeam, e.match.awayTeam, e.match.homeScore, e.match.awayScore, e.match.competition);
    }
  }
  for (const m of members) {
    for (const c of m.save?.competitions ?? []) {
      for (const x of c.matches) if (x.played && x.date && x.homeGoals != null && x.awayGoals != null) add(x.date, x.home, x.away, x.homeGoals, x.awayGoals, c.name);
    }
  }
  return [...found.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** The next time two members meet, from the fixture lists in the saves. */
export function hubFixtures(members: HubMember[], today: string): { date: string; home: string; away: string; competition: string }[] {
  const ids = idByName(members);
  const found = new Map<string, { date: string; home: string; away: string; competition: string }>();
  for (const m of members) {
    for (const c of m.save?.competitions ?? []) {
      for (const x of c.matches) {
        const home = ids.get(x.home), away = ids.get(x.away);
        if (x.played || !x.date || x.date < today || !home || !away) continue;
        found.set(`${x.date}|${home}|${away}`, { date: x.date, home, away, competition: c.name });
      }
    }
  }
  return [...found.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export interface HubRecord { played: number; won: number; drawn: number; lost: number; gf: number; ga: number; points: number; form: Outcome[] }

export function recordFor(id: string, matches: HubMatch[]): HubRecord {
  const r: HubRecord = { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0, form: [] };
  for (const m of matches) {
    if (m.home !== id && m.away !== id) continue;
    const us = m.home === id ? m.homeGoals : m.awayGoals, them = m.home === id ? m.awayGoals : m.homeGoals;
    r.played++; r.gf += us; r.ga += them;
    if (us > them) { r.won++; r.points += 3; r.form.push("W"); } else if (us === them) { r.drawn++; r.points++; r.form.push("D"); } else { r.lost++; r.form.push("L"); }
  }
  return r;
}

export interface HeadToHead { a: HubMember; b: HubMember; record: HubRecord; meetings: HubMatch[]; next?: { date: string; home: string; away: string; competition: string } }

/** Every pair of managers and how they have done against each other; the record is a's. */
export function headToHeads(members: HubMember[], matches: HubMatch[], fixtures: ReturnType<typeof hubFixtures>): HeadToHead[] {
  const out: HeadToHead[] = [];
  members.forEach((a, i) => members.slice(i + 1).forEach((b) => {
    const between = (m: { home: string; away: string }) => (m.home === a.id && m.away === b.id) || (m.home === b.id && m.away === a.id);
    const meetings = matches.filter(between);
    out.push({ a, b, record: recordFor(a.id, meetings), meetings, next: fixtures.find(between) });
  }));
  return out;
}

export interface MonthEntry { member: HubMember; record: HubRecord; ppg: number; eligible: boolean }
export interface MonthRace { month: string; finished: boolean; entries: MonthEntry[]; winner: MonthEntry | null }

/**
 * Manager of the month: points per game in competitive matches, then goal difference per game,
 * then goals scored. A manager needs at least half as many matches as the busiest one,
 * so a single win can't beat a full month.
 */
export function monthRaces(members: HubMember[], matches: HubMatch[]): MonthRace[] {
  const competitive = matches.filter((m) => !isFriendly(m.competition));
  const months = [...new Set(competitive.map((m) => m.date.slice(0, 7)))].sort().reverse();
  // A month is over once every imported save has moved past it.
  const seen = members.filter((m) => m.save).map((m) => m.save!.currentDate.slice(0, 7)).sort();
  return months.map((month) => {
    const inMonth = competitive.filter((m) => m.date.startsWith(month));
    const rows = members.map((member) => ({ member, record: recordFor(member.id, inMonth) }));
    const need = Math.max(1, Math.ceil(Math.max(...rows.map((r) => r.record.played)) / 2));
    const entries: MonthEntry[] = rows.map((r) => ({ ...r, ppg: r.record.played ? r.record.points / r.record.played : 0, eligible: r.record.played >= need }));
    const perGame = (e: MonthEntry) => (e.record.played ? (e.record.gf - e.record.ga) / e.record.played : 0);
    entries.sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.ppg - a.ppg || perGame(b) - perGame(a) || b.record.gf - a.record.gf);
    const finished = seen.length > 0 && seen[0] > month;
    return { month, finished, entries, winner: entries[0]?.eligible ? entries[0] : null };
  });
}

/** League position, from the member's own save or a table another member's save holds. */
export function positionOf(member: HubMember, members: HubMember[]): { position: number; size: number; league: string } | null {
  if (member.save) return { position: member.save.leaguePosition, size: member.save.leagueSize, league: member.save.league };
  for (const m of members) {
    const i = m.save?.leagueTable?.findIndex((r) => r.club === member.clubName) ?? -1;
    if (i >= 0) return { position: i + 1, size: m.save!.leagueTable!.length, league: m.save!.league };
  }
  return null;
}
