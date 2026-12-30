import {
  headToHeads, hubFixtures, hubMatches, isFriendly, monthRaces, positionOf, recordFor,
  type HubMatch, type HubMember, type MemberData,
} from "../league-hub";
import { eventBrief } from "../ai/prompt";
import { num, ordinal } from "../stats-desk";
import type { Article, ArticleDraft, SaveEvent, SaveEventInput } from "../types";

// The league newspaper: one front page about every manager in a multiplayer save.
// An edition covers the matches since the previous one. Its numbers are frozen in a "documentary"
// event (key paper:<date>) on one of the clubs, because tables and competitions are replaced by
// the next sync; the written pieces are articles that hang off that event.

export const PAPER_NAME = "The Dugout Post";
const KEY = "paper:";
const FIRST_EDITION_DAYS = 31;
const MAX_RESULTS = 40;
const MAX_DERBIES = 3;

export interface EditionManager {
  id: string;
  clubUid?: number;
  clubName: string;
  managerName: string;
  league: string;
  season: string;
  position: number | null;
  size: number | null;
  /** Position in the previous edition, when that was the same league and season. */
  was: number | null;
  /** Competitive matches in this edition's period. */
  record: { played: number; won: number; drawn: number; lost: number; gf: number; ga: number; points: number };
  /** The paper's one-line verdict. */
  line?: string;
}

export interface EditionRace {
  month: string;
  finished: boolean;
  entries: { id: string; managerName: string; clubName: string; ppg: number; played: number; eligible: boolean }[];
}

export interface EditionDerby {
  match: HubMatch;
  /** Wins over all meetings up to this one, home manager first. */
  homeWins: number;
  awayWins: number;
  draws: number;
  /** The club that went through on penalties, when the save knows. */
  shootoutWinner?: string;
}

export interface Edition {
  v: 1;
  number: number;
  date: string;
  /** Matches after this day are in the edition. */
  after: string;
  managers: EditionManager[];
  results: HubMatch[];
  lead: HubMatch;
  derbies: EditionDerby[];
  race: EditionRace | null;
  /** A manager of the month decided since the previous edition. */
  award: EditionRace | null;
  next: { date: string; home: string; away: string; competition: string } | null;
}

export interface PublishedEdition { edition: Edition; event: SaveEvent; articles: Article[]; saveId: string }

export type PaperRequest =
  | { kind: "front"; edition: Edition; facts: string[] }
  | { kind: "derby"; edition: Edition; derby: EditionDerby; facts: string[] };
export interface FrontPage { lead: ArticleDraft; lines: Record<string, string> }

export const isPaperEvent = (e: Pick<SaveEvent, "type" | "externalKey">) => e.type === "documentary" && Boolean(e.externalKey?.startsWith(KEY));

function parse(e: SaveEvent): Edition | null {
  try {
    const x = JSON.parse(e.description ?? "") as Edition;
    return x.v === 1 && x.lead && Array.isArray(x.managers) ? x : null;
  } catch { return null; }
}

/** Every edition found on any of the clubs, newest first. */
export function publishedEditions(data: Record<string, MemberData>): PublishedEdition[] {
  const out = new Map<string, PublishedEdition>();
  for (const [saveId, d] of Object.entries(data)) {
    for (const event of d.events.filter(isPaperEvent)) {
      const edition = parse(event);
      const have = out.get(event.externalKey!);
      if (!edition || (have && have.event.createdAt > event.createdAt)) continue;
      out.set(event.externalKey!, { edition, event, saveId, articles: d.articles.filter((a) => a.eventId === event.id) });
    }
  }
  return [...out.values()].sort((a, b) => b.edition.date.localeCompare(a.edition.date));
}

const daysBefore = (iso: string, days: number) => new Date(Date.parse(`${iso}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
export const sameMatch = (a: HubMatch, b: HubMatch) => a.date === b.date && a.home === b.home && a.away === b.away;

/** The full match event behind a result, from whichever manager's save holds the most detail. */
export function matchEvent(m: HubMatch, data: Record<string, MemberData>): { event: SaveEvent; saveId: string } | null {
  const found = [m.home, m.away].flatMap((id) => (data[id]?.events ?? [])
    .filter((e) => e.type === "match_result" && e.match && e.date === m.date && e.match.homeScore === m.homeGoals && e.match.awayScore === m.awayGoals)
    .map((event) => ({ event, saveId: id })));
  return found.sort((a, b) => (b.event.match!.ratings?.length ?? 0) - (a.event.match!.ratings?.length ?? 0))[0] ?? null;
}

/** How much of a story a result is: meetings between managers first, then margin, goals, upsets and finals. */
function weight(m: HubMatch, members: HubMember[], data: Record<string, MemberData>): number {
  const ids = new Set(members.map((x) => x.id));
  let w = Math.abs(m.homeGoals - m.awayGoals) * 2 + (m.homeGoals + m.awayGoals) * 0.5;
  if (ids.has(m.home) && ids.has(m.away)) w += 8;
  if (matchEvent(m, data)?.event.match?.round === "final") w += 10;
  const us = members.find((x) => x.id === m.home || x.id === m.away);
  const table = us?.save?.leagueTable;
  const spot = (id: string, name: string) => table?.findIndex((r) => r.club === (id === us!.id ? us!.clubName : name)) ?? -1;
  if (table && m.homeGoals !== m.awayGoals) {
    const h = spot(m.home, m.homeName), a = spot(m.away, m.awayName);
    if (h >= 0 && a >= 0) w += Math.max(0, (m.homeGoals > m.awayGoals ? h - a : a - h) / table.length) * 6;
  }
  return isFriendly(m.competition) ? w - 20 : w;
}

/**
 * Put an edition together, or null when no manager has played since the last one.
 * An edition of the same day is rebuilt over the same period.
 */
export function buildEdition(members: HubMember[], data: Record<string, MemberData>, published: PublishedEdition[]): Edition | null {
  const imported = members.filter((m) => m.save);
  if (imported.length < 2) return null;
  const date = imported.map((m) => m.save!.currentDate).sort().at(-1)!;
  const replacing = published.find((p) => p.edition.date === date);
  const previous = published.find((p) => p.edition.date < date)?.edition;
  const after = replacing?.edition.after ?? previous?.date ?? daysBefore(date, FIRST_EDITION_DAYS);

  const all = hubMatches(members, data).filter((m) => m.date <= date);
  const recent = all.filter((m) => m.date > after);
  if (!recent.length) return null;
  const competitive = recent.filter((m) => !isFriendly(m.competition));

  const managers: EditionManager[] = members.map((m) => {
    const pos = positionOf(m, members);
    const before = previous?.managers.find((x) => (x.clubUid != null ? x.clubUid === m.clubUid : x.id === m.id));
    const { played, won, drawn, lost, gf, ga, points } = recordFor(m.id, competitive);
    const season = m.save?.season ?? "", league = pos?.league ?? "";
    return {
      id: m.id, clubUid: m.clubUid, clubName: m.clubName, managerName: m.managerName, league, season,
      position: pos?.position ?? null, size: pos?.size ?? null,
      was: before && before.league === league && before.season === season ? before.position : null,
      record: { played, won, drawn, lost, gf, ga, points },
    };
  }).filter((m) => m.season); // a manager who isn't imported has only the matches we happen to know

  const ids = new Set(members.map((m) => m.id));
  const derbies = recent.filter((m) => ids.has(m.home) && ids.has(m.away)).reverse().slice(0, MAX_DERBIES).map((match): EditionDerby => {
    const upTo = headToHeads(members, all.filter((m) => m.date <= match.date), []).find((d) => [d.a.id, d.b.id].includes(match.home) && [d.a.id, d.b.id].includes(match.away))!;
    const homeIsA = upTo.a.id === match.home;
    const found = matchEvent(match, data);
    const pens = found?.event.match?.penalties;
    const [club, other] = found?.saveId === match.home ? [match.homeName, match.awayName] : [match.awayName, match.homeName];
    return {
      match, homeWins: homeIsA ? upTo.record.won : upTo.record.lost, awayWins: homeIsA ? upTo.record.lost : upTo.record.won, draws: upTo.record.drawn,
      ...(pens === "won" ? { shootoutWinner: club } : pens === "lost" ? { shootoutWinner: other } : {}),
    };
  });

  const races = monthRaces(imported, all);
  const race = (r?: (typeof races)[number]): EditionRace | null => (r ? {
    month: r.month, finished: r.finished,
    entries: r.entries.map((e) => ({ id: e.member.id, managerName: e.member.managerName, clubName: e.member.clubName, ppg: e.ppg, played: e.record.played, eligible: e.eligible })),
  } : null);
  const next = hubFixtures(members, date)[0];
  const nameOf = (id: string) => members.find((m) => m.id === id)?.clubName ?? id;

  return {
    v: 1,
    number: replacing?.edition.number ?? (previous?.number ?? 0) + 1,
    date, after, managers,
    results: [...recent].reverse().slice(0, MAX_RESULTS),
    lead: [...recent].sort((a, b) => weight(b, members, data) - weight(a, members, data) || b.date.localeCompare(a.date))[0],
    derbies,
    race: race(races.find((r) => !r.finished)),
    award: race(races.find((r) => r.finished && r.winner && r.month >= after.slice(0, 7))),
    next: next ? { ...next, home: nameOf(next.home), away: nameOf(next.away) } : null,
  };
}

export function editionEventInput(edition: Edition): SaveEventInput {
  return {
    type: "documentary", title: `${PAPER_NAME}, edition ${edition.number}`, description: JSON.stringify(edition),
    date: edition.date, players: [], clubs: [], importance: 1, externalKey: `${KEY}${edition.date}`,
  };
}

// ---- What the writers are told ------------------------------------------------------

export const scoreline = (m: HubMatch) => `${m.homeName} ${m.homeGoals}-${m.awayGoals} ${m.awayName}`;
const monthName = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

function managerFacts(m: EditionManager): string {
  const r = m.record;
  const place = m.position ? `${ordinal(m.position)} of ${m.size} in the ${m.league}` : "league position unknown";
  const move = m.was && m.position ? (m.was > m.position ? `, up from ${ordinal(m.was)} at the last edition` : m.was < m.position ? `, down from ${ordinal(m.was)} at the last edition` : ", the same place as at the last edition") : "";
  return `${m.managerName} (${m.clubName}): ${place}${move}. In this edition's period: ${r.played ? `won ${r.won}, drew ${r.drawn}, lost ${r.lost} in competitive matches, goals ${r.gf}-${r.ga}` : "no competitive matches"}.`;
}

const raceFacts = (r: EditionRace) => r.entries.filter((e) => e.played).map((e) => `${e.managerName} ${e.ppg.toFixed(2)} points a game from ${e.played}${e.eligible ? "" : " (too few matches to win it)"}`).join("; ");

/** The verified detail behind one result. The save's own notes speak of "our club", so a shootout is named here instead. */
function matchFacts(m: HubMatch, data: Record<string, MemberData>, shootoutWinner?: string): string[] {
  const found = matchEvent(m, data);
  if (!found) return [`${m.date}, ${m.competition}: ${scoreline(m)}. Scorers unknown: do not name any.`];
  const { penalties, ...match } = found.event.match!;
  const pens = shootoutWinner ? [`The tie was settled on penalties: ${shootoutWinner} won the shootout. Its score is not known.`]
    : penalties === "won" || penalties === "lost" ? [`The tie was settled on penalties. ${data[found.saveId] ? `${found.saveId === m.home ? m.homeName : m.awayName} ${penalties} the shootout.` : ""} Its score is not known.`]
      : penalties ? ["The tie went to penalties and the winner is not known: say so or leave it out."] : [];
  return [`Date: ${m.date}.`, ...eventBrief({ ...found.event, title: scoreline(m), description: undefined, match }), ...pens];
}

export function frontFacts(ed: Edition, data: Record<string, MemberData>): string[] {
  const lead = ed.derbies.find((d) => sameMatch(d.match, ed.lead));
  return [
    `EDITION ${ed.number}, dated ${ed.date}. It covers matches after ${ed.after}.`,
    "THE MANAGERS:", ...ed.managers.map(managerFacts),
    "THE BIGGEST RESULT (lead with it):", ...matchFacts(ed.lead, data, lead?.shootoutWinner),
    "ALL RESULTS IN THIS PERIOD, newest first:", ...ed.results.map((m) => `${m.date}, ${m.competition || "unnamed competition"}: ${scoreline(m)}`),
    ...(ed.derbies.length ? ["MEETINGS BETWEEN THESE MANAGERS (each has its own report inside):", ...ed.derbies.map((d) => scoreline(d.match))] : []),
    ...(ed.award ? [`MANAGER OF THE MONTH, ${monthName(ed.award.month)}, won by ${ed.award.entries[0].managerName}: ${raceFacts(ed.award)}.`] : []),
    ...(ed.race && ed.race.entries.some((e) => e.played) ? [`MANAGER OF THE MONTH RACE, ${monthName(ed.race.month)}, still open: ${raceFacts(ed.race)}.`] : []),
    ...(ed.next ? [`NEXT MEETING BETWEEN MANAGERS: ${ed.next.home} v ${ed.next.away}, ${ed.next.date}${ed.next.competition ? `, ${ed.next.competition}` : ""}.`] : []),
  ];
}

export function derbyFacts(ed: Edition, d: EditionDerby, data: Record<string, MemberData>): string[] {
  const both = ed.managers.filter((m) => m.id === d.match.home || m.id === d.match.away);
  return [
    "THE MATCH:", ...matchFacts(d.match, data, d.shootoutWinner),
    "THE TWO MANAGERS (positions are as of this edition, after the match):", ...both.map(managerFacts),
    `HEAD TO HEAD in this save, this match included: ${d.match.homeName} ${d.homeWins} wins, ${d.match.awayName} ${d.awayWins} wins, ${d.draws} draws.`,
    ...(isFriendly(d.match.competition) ? ["It was a friendly: bragging rights only, no points."] : []),
  ];
}

/** "three wins from four" */
export const recordWords = (r: EditionManager["record"]) => `${num(r.won)} ${r.won === 1 ? "win" : "wins"} from ${num(r.played)}`;
