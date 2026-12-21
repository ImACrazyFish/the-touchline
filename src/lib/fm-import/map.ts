import type { ClubReputation, Fixture, LeagueRow, SaveEventInput, SaveInput } from "../types";
import type { FmFixture, FmSaveSummary } from "./types";

// Turns what the .fm reader found into THE TOUCHLINE's own save, events, fixtures and table.
// Pure functions, so the import preview and the import itself always agree.

export type NewFixture = Omit<Fixture, "id" | "saveId">;

/** Competition names keyed by the save's competition id (the save stores no names). */
export type CompetitionNames = Record<string, string>;

export interface CompetitionSummary {
  id: string;
  matches: number;
  played: number;
  isLeague: boolean;
  example: string; // "vs Bala Town, 12 Aug"
  rounds: string[];
}

export interface ImportPlan {
  events: SaveEventInput[];
  fixtures: NewFixture[];
  table: LeagueRow[];
}

const compKey = (id: number | null) => (id === null ? "none" : String(id));

/** The league is the competition of the table, or before the first league match, the one with the most fixtures. */
export function leagueKey(s: FmSaveSummary): string | null {
  if (s.table) return compKey(s.table.competitionId);
  const counts = new Map<string, number>();
  for (const f of s.fixtures) counts.set(compKey(f.competitionId), (counts.get(compKey(f.competitionId)) ?? 0) + 1);
  const [best] = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  return best && best[1] >= 10 ? best[0] : null;
}

/** League fixtures of the season the save is in: a save holds earlier seasons too. */
function currentLeagueDates(s: FmSaveSummary): string[] {
  const league = leagueKey(s);
  const dates = s.fixtures.filter((f) => f.date && compKey(f.competitionId) === league).map((f) => f.date!).sort();
  if (!dates.length) return [];
  // Split into seasons wherever the league pauses for more than 45 days.
  const blocks: string[][] = [[dates[0]]];
  for (let i = 1; i < dates.length; i++) {
    const gap = (Date.parse(dates[i]) - Date.parse(dates[i - 1])) / 86_400_000;
    if (gap > 45) blocks.push([]);
    blocks[blocks.length - 1].push(dates[i]);
  }
  const now = s.gameDate ?? dates[dates.length - 1];
  return blocks.find((b) => b[b.length - 1] >= now) ?? blocks[blocks.length - 1];
}

export function competitionsIn(s: FmSaveSummary): CompetitionSummary[] {
  const league = leagueKey(s);
  const map = new Map<string, CompetitionSummary>();
  for (const f of s.fixtures) {
    const id = compKey(f.competitionId);
    const c = map.get(id) ?? { id, matches: 0, played: 0, isLeague: id === league, example: "", rounds: [] };
    c.matches++;
    if (f.played) c.played++;
    if (!c.example) c.example = `vs ${f.atHome ? f.away : f.home}${f.date ? `, ${shortDate(f.date)}` : ""}`;
    if (f.round && !c.rounds.includes(f.round)) c.rounds.push(f.round);
    map.set(id, c);
  }
  return [...map.values()].sort((a, b) => Number(b.isLeague) - Number(a.isLeague) || b.matches - a.matches);
}

function shortDate(iso: string) {
  return new Date(iso + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** "2027/28" for an August-May season, "2027" when the league plays within one calendar year. */
export function seasonFor(s: FmSaveSummary): string {
  const dates = currentLeagueDates(s);
  const year = (d: string) => Number(d.slice(0, 4));
  if (dates.length >= 2 && year(dates[0]) === year(dates[dates.length - 1])) return String(year(dates[0]));
  const ref = dates[0] ?? s.gameDate ?? "2026-08-01";
  const y = year(ref), m = Number(ref.slice(5, 7));
  const start = m >= 7 ? y : y - 1;
  return `${start}/${String((start + 1) % 100).padStart(2, "0")}`;
}

function reputationFor(rep: number | null): ClubReputation {
  // FM club reputation runs 0 to 10,000.
  if (rep === null) return "National";
  if (rep < 2000) return "Local";
  if (rep < 4000) return "Regional";
  if (rep < 6500) return "National";
  if (rep < 8500) return "Continental";
  return "World-class";
}

/** The save details we can fill in from the file. Country, league name and style stay with the user. */
export function saveInputFrom(s: FmSaveSummary, base: SaveInput): SaveInput {
  const club = s.club;
  const us = s.table?.rows.find((r) => r.isUs);
  return {
    ...base,
    name: s.saveName || (club ? `${club.name} career` : base.name),
    clubName: club?.name ?? base.clubName,
    clubShort: (club?.shortName ?? "").replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || base.clubShort,
    managerName: club?.managerName ?? base.managerName,
    season: seasonFor(s),
    currentDate: s.gameDate ?? base.currentDate,
    reputation: reputationFor(club?.reputation ?? null),
    leaguePosition: us?.position ?? club?.lastLeaguePosition ?? base.leaguePosition,
    leagueSize: s.table?.rows.length ?? leagueSizeFromFixtures(s) ?? base.leagueSize,
  };
}

function leagueSizeFromFixtures(s: FmSaveSummary): number | null {
  const league = leagueKey(s);
  const dates = new Set(currentLeagueDates(s));
  const opponents = new Set(s.fixtures.filter((f) => compKey(f.competitionId) === league && f.date && dates.has(f.date)).map((f) => (f.atHome ? f.away : f.home)));
  return opponents.size ? opponents.size + 1 : null;
}

const ROUND_LABEL: Record<string, string> = {
  third_round: "third round", fourth_round: "fourth round", quarter_final: "quarter-final", semi_final: "semi-final", final: "final",
};

function competitionName(f: FmFixture, names: CompetitionNames, league: string | null, leagueName: string) {
  // League matches always carry the save's league name: the table and form guide match on it.
  const key = compKey(f.competitionId);
  if (key === league) return leagueName;
  return names[key]?.trim() || f.competitionName || "Cup";
}

/** Events, upcoming fixtures and the league table for a save, using the names the user confirmed. */
export function buildImportPlan(s: FmSaveSummary, save: SaveInput, names: CompetitionNames): ImportPlan {
  const ourName = s.club?.name;
  const rename = (club: string) => (club === ourName ? save.clubName : club);
  const league = leagueKey(s);
  const events: SaveEventInput[] = [];

  for (const f of s.fixtures) {
    if (!f.played || f.homeGoals === null || f.awayGoals === null || !f.date) continue;
    const home = rename(f.home), away = rename(f.away);
    const opp = f.atHome ? away : home;
    const us = f.atHome ? f.homeGoals : f.awayGoals;
    const them = f.atHome ? f.awayGoals : f.homeGoals;
    const verb = us > them ? "Beat" : us < them ? "Lost to" : "Drew with";
    const competition = competitionName(f, names, league, save.league);
    const round = f.round ? ROUND_LABEL[f.round] : undefined;
    const isLeague = compKey(f.competitionId) === league;
    const importance: 1 | 2 | 3 =
      save.rivals.includes(opp) || f.round === "final" ? 3
      : f.round === "semi_final" || f.round === "quarter_final" || Math.abs(us - them) >= 4 ? 2
      : 1;
    events.push({
      type: "match_result",
      title: `${verb} ${opp} ${us}-${them}${f.atHome ? "" : " (away)"}`,
      description: [round && !isLeague ? `${competition} ${round}.` : null, f.stadium ? `Played at ${f.stadium}.` : null].filter(Boolean).join(" ") || undefined,
      date: f.date,
      players: [],
      clubs: [opp],
      importance,
      externalKey: `fm:match:${f.date}:${f.home}:${f.away}`,
      match: { homeTeam: home, awayTeam: away, homeScore: f.homeGoals, awayScore: f.awayGoals, competition },
    });
  }

  const fixtures: NewFixture[] = s.fixtures
    .filter((f) => !f.played && f.date && (!s.gameDate || f.date >= s.gameDate))
    .map((f) => ({
      date: f.date!,
      opponent: rename(f.atHome ? f.away : f.home),
      venue: f.atHome ? "H" : "A",
      competition: competitionName(f, names, league, save.league),
    }));

  const table: LeagueRow[] = (s.table?.rows ?? []).map((r) => ({
    club: r.isUs ? save.clubName : r.club,
    played: r.played, won: r.won, drawn: r.drawn, lost: r.lost, gf: r.gf, ga: r.ga, points: r.points,
  }));

  const snapshot = snapshotEvent(s, save, table);
  if (snapshot) events.push(snapshot);
  return { events, fixtures, table };
}

/** One "season so far" event so journalists know the squad's form, scorers and standing. */
function snapshotEvent(s: FmSaveSummary, save: SaveInput, table: LeagueRow[]): SaveEventInput | null {
  if (!s.gameDate || (!s.stats.length && !table.length)) return null;
  const us = table.findIndex((r) => r.club === save.clubName);
  const scorers = s.stats.filter((p) => p.goals > 0).slice(0, 5);
  const creators = [...s.stats].sort((a, b) => b.assists - a.assists).filter((p) => p.assists > 0).slice(0, 3);
  const rated = s.stats.filter((p) => p.rating !== null && p.apps >= 5).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).slice(0, 3);
  const lines = [
    us >= 0 ? `${save.clubName} are ${ordinal(us + 1)} of ${table.length} in the ${save.league || "league"} with ${table[us].points} ${table[us].points === 1 ? "point" : "points"} from ${table[us].played} ${table[us].played === 1 ? "match" : "matches"}.` : null,
    scorers.length ? `Top scorers: ${scorers.map((p) => `${p.name} ${p.goals}`).join(", ")}.` : null,
    creators.length ? `Most assists: ${creators.map((p) => `${p.name} ${p.assists}`).join(", ")}.` : null,
    rated.length ? `Best average ratings: ${rated.map((p) => `${p.name} ${p.rating!.toFixed(2)}`).join(", ")}.` : null,
    s.squad.length ? `Key players by ability: ${s.squad.slice(0, 6).map((p) => `${p.name} (${p.positions[0] ?? "?"}${p.age ? `, ${p.age}` : ""})`).join(", ")}.` : null,
  ].filter(Boolean);
  if (!lines.length) return null;
  return {
    type: "milestone",
    title: us >= 0 ? `Season so far: ${ordinal(us + 1)} in the ${save.league || "league"}` : "Season so far",
    description: lines.join(" "),
    date: s.gameDate,
    players: Array.from(new Set([...scorers, ...creators, ...rated].map((p) => p.name))),
    clubs: [],
    importance: 2,
    externalKey: `fm:snapshot:${s.gameDate}`,
  };
}

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
