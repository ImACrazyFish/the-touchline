import type { ClubReputation, FootballStyle, Fixture, LeagueRow, MatchDetails, SaveCompetition, SaveEventInput, SaveInput, SquadPlayer } from "../types";
import type { FmFixture, FmSaveSummary } from "./types";
import { cupWinEvent, leagueFinishEvent } from "../moments";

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
  competitions: SaveCompetition[];
}

const compKey = (id: number | null) => (id === null ? "none" : String(id));
const isLeagueFixture = (f: FmFixture, league: string | null) => compKey(f.competitionId) === league;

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
    name: saveNameFor(s) || base.name,
    clubName: club?.name ?? base.clubName,
    clubShort: (club?.shortName ?? "").replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || base.clubShort,
    managerName: club?.managerName ?? base.managerName,
    season: seasonFor(s),
    currentDate: s.gameDate ?? base.currentDate,
    reputation: reputationFor(club?.reputation ?? null),
    leaguePosition: us?.position ?? club?.lastLeaguePosition ?? base.leaguePosition,
    ...budgetsFrom(s, base),
    style: styleFrom(s) ?? base.style,
    rivals: rivalsFrom(s, base),
    rivalDetails: s.club?.rivals?.length ? s.club.rivals : base.rivalDetails,
    leagueSize: s.table?.rows.length ?? leagueSizeFromFixtures(s) ?? base.leagueSize,
  };
}

/** The file's save name for the first human's career; "<manager> - <club>" for anyone else's. */
function saveNameFor(s: FmSaveSummary): string {
  const club = s.club;
  const first = s.humans?.[0]?.clubUid;
  const isFirst = s.clubUid == null || first == null || s.clubUid === first;
  if (isFirst && s.saveName) return s.saveName;
  if (!club) return s.saveName;
  return club.managerName ? `${club.managerName} - ${club.shortName || club.name}` : `${club.name} career`;
}

/** FM's own rivals list wins; otherwise keep what the user set, then fall back to same-city opponents. */
export function rivalsFrom(s: FmSaveSummary, base: SaveInput): string[] {
  const fm = (s.club?.rivals ?? []).map((r) => r.name);
  if (fm.length) return fm;
  return base.rivals.length ? base.rivals : (s.club?.localRivals ?? []);
}

function leagueSizeFromFixtures(s: FmSaveSummary): number | null {
  const league = leagueKey(s);
  const dates = new Set(currentLeagueDates(s));
  const opponents = new Set(s.fixtures.filter((f) => compKey(f.competitionId) === league && f.date && dates.has(f.date)).map((f) => (f.atHome ? f.away : f.home)));
  return opponents.size ? opponents.size + 1 : null;
}

/** FM's tactic style ("Custom Gegenpress", "Tiki-Taka", "Gioco sulle fasce"...) as one of the app's styles. */
export function styleFrom(s: FmSaveSummary): FootballStyle | null {
  const t = s.club?.tactic;
  if (!t) return null;
  const name = `${t.style} ${t.name}`.toLowerCase();
  const rules: [RegExp, FootballStyle][] = [
    [/gegen|press|pressing|vertical tiki/, "Gegenpress"],
    [/tiki|possess|positional|control|ballbesitz|juego de posici|possesso/, "Possession"],
    [/counter|contra|konter|contropiede|catenaccio/, "Counter-attacking"],
    [/park the bus|defens|low block|bus|fluid defen/, "Defensive solidity"],
    [/wing|fasce|flank|bande|banda|flügel/, "Wing play"],
    [/direct|route one|long ball|lungo|directo/, "Direct"],
  ];
  for (const [re, style] of rules) if (re.test(name)) return style;
  if (t.mentality === "very_defensive" || t.mentality === "defensive") return "Defensive solidity";
  return null;
}

/** Wage and transfer budgets from the club's latest finance month, rounded to what the form takes. */
export function budgetsFrom(s: FmSaveSummary, base: Pick<SaveInput, "wageBudget" | "transferBudget">) {
  const fin = s.club?.finances;
  const weekly = fin?.wageBudget || s.club?.wageBill || 0;
  return {
    wageBudget: weekly ? Math.max(1000, Math.round(weekly / 1000) * 1000) : base.wageBudget,
    // A negative figure means the budget is overspent: nothing left to spend.
    transferBudget: fin ? Math.max(0, Math.round(fin.transferBudget / 1000) * 1000) : base.transferBudget,
  };
}

/** The squad with this season's totals, kept on the save for the player profiles. */
export function squadFrom(s: FmSaveSummary): SquadPlayer[] {
  const stats = new Map(s.stats.map((p) => [p.name, p]));
  return s.squad.map((p) => {
    const t = stats.get(p.name);
    return {
      name: p.name, age: p.age ?? undefined, position: p.positions.join("/") || undefined, value: p.value ?? undefined,
      joined: p.joined ?? undefined, loanFrom: p.loanFrom ?? undefined,
      season: t ? { apps: t.apps, goals: t.goals, assists: t.assists, rating: t.rating, potm: t.potm } : undefined,
    };
  });
}

const ROUND_LABEL: Record<string, string> = {
  third_round: "third round", fourth_round: "fourth round", quarter_final: "quarter-final", semi_final: "semi-final", final: "final",
};

const KNOCKOUT = new Set(Object.keys(ROUND_LABEL));

/** How a knockout tie ended for us, from the fixtures around it. Exported for tests. */
export interface TieResult {
  /** Our goals and theirs over the whole tie (both legs of a two-legged tie). */
  aggUs: number;
  aggThem: number;
  /** This match settles the tie (a single match, or the second leg). */
  decisive: boolean;
  /** Level after the deciding match: penalties. "won"/"lost" when the later rounds tell us, else "unknown". */
  penalties?: "won" | "lost" | "unknown";
}

/**
 * Settle a knockout match. The save stores no shootout result, so a level tie is read from what
 * came after: we play on in the same competition (we won), or the competition carries on without
 * us (we lost). A final has nothing after it, so its shootout stays "unknown" for the user to settle.
 */
export function knockoutTie(f: FmFixture, s: FmSaveSummary): TieResult | null {
  if (!f.round || !KNOCKOUT.has(f.round) || !f.date || f.homeGoals === null || f.awayGoals === null) return null;
  const opp = f.atHome ? f.away : f.home;
  const legs = s.fixtures.filter((x) => x.played && x.date && x.competitionId === f.competitionId && x.round === f.round && (x.atHome ? x.away : x.home) === opp && x.homeGoals !== null && x.awayGoals !== null)
    .sort((a, b) => a.date!.localeCompare(b.date!));
  // Two meetings in one round: a two-legged tie, whose legs add up (a replay picks the same winner).
  const mine = legs.length > 1 ? legs : [f];
  const decisive = mine[mine.length - 1] === f;
  const goals = (x: FmFixture) => ({ us: x.atHome ? x.homeGoals! : x.awayGoals!, them: x.atHome ? x.awayGoals! : x.homeGoals! });
  const counted = mine.filter((x) => x.date! <= f.date!);
  const aggUs = counted.reduce((n, x) => n + goals(x).us, 0);
  const aggThem = counted.reduce((n, x) => n + goals(x).them, 0);
  const out: TieResult = { aggUs, aggThem, decisive };
  if (decisive && aggUs === aggThem) {
    // Only the rest of this season counts: next season's run in the same cup says nothing.
    const end = new Date(Date.parse(f.date) + 200 * 86400000).toISOString().slice(0, 10);
    const later = (d: string | null) => Boolean(d && d > f.date! && d <= end);
    const weGoOn = s.fixtures.some((x) => x.competitionId === f.competitionId && later(x.date) && x.round !== f.round);
    const comp = (s.competitions ?? []).find((c) => c.competitionId === f.competitionId);
    const goesOnWithoutUs = Boolean(comp?.matches.some((m) => later(m.date) && !m.us && m.round !== f.round));
    out.penalties = weGoOn ? "won" : goesOnWithoutUs && f.round !== "final" ? "lost" : "unknown";
  }
  return out;
}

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
    const tie = isLeagueFixture(f, league) ? null : knockoutTie(f, s);
    const pens = tie?.penalties;
    const verb = pens === "won" ? "Beat" : pens === "lost" ? "Lost to" : us > them ? "Beat" : us < them ? "Lost to" : "Drew with";
    const competition = competitionName(f, names, league, save.league);
    const round = f.round ? ROUND_LABEL[f.round] : undefined;
    const isLeague = compKey(f.competitionId) === league;
    const importance: 1 | 2 | 3 =
      save.rivals.includes(opp) || f.round === "final" ? 3
      : f.round === "semi_final" || f.round === "quarter_final" || Math.abs(us - them) >= 4 ? 2
      : 1;
    const details = matchDetails(f, rename);
    const ourSide = f.atHome ? "home" : "away";
    const ourStandouts = (details.ratings ?? []).filter((p) => p.side === ourSide && (p.goals || p.assists || p.name === details.playerOfTheMatch));
    const aggregate = tie && tie.decisive && (tie.aggUs !== us || tie.aggThem !== them) ? `${tie.aggUs}-${tie.aggThem} on aggregate` : null;
    const pensText = pens === "won" ? `${save.clubName} won on penalties.` : pens === "lost" ? `${opp} won on penalties.` : pens === "unknown" ? "Decided on penalties." : null;
    events.push({
      type: "match_result",
      title: pens === "won" || pens === "lost"
        ? `${verb} ${opp} on penalties after ${aggregate ?? `${us}-${them}`}${f.atHome ? "" : " (away)"}`
        : `${verb} ${opp} ${us}-${them}${pens ? ", went to penalties" : ""}${f.atHome ? "" : " (away)"}`,
      description: [round && !isLeague ? `${competition} ${round}.` : null, aggregate ? `${aggregate[0].toUpperCase()}${aggregate.slice(1)}.` : null, pensText, f.stadium ? `Played at ${f.stadium}.` : null].filter(Boolean).join(" ") || undefined,
      date: f.date,
      players: Array.from(new Set(ourStandouts.map((p) => p.name))),
      clubs: [opp],
      importance,
      externalKey: `fm:match:${f.date}:${f.home}:${f.away}`,
      match: { homeTeam: home, awayTeam: away, homeScore: f.homeGoals, awayScore: f.awayGoals, competition, ...details, ...(pens ? { penalties: pens } : {}), ...(round && !isLeague ? { round } : {}) },
    });
    // A cup final won is a trophy, with a story of its own.
    // Two-legged finals count on aggregate; a level final won on penalties counts too.
    if (f.round === "final" && !isLeague && (!tie || tie.decisive)) {
      const ourScorers = (details.ratings ?? []).filter((p) => p.side === ourSide && p.goals > 0).map((p) => `${p.name}${p.goals > 1 ? ` (${p.goals})` : ""}`);
      const won = cupWinEvent(save, competition, opp, tie?.aggUs ?? us, tie?.aggThem ?? them, f.date, ourScorers, pens === "won");
      if (won) events.push(won);
    }
  }

  events.push(...transferEvents(s, save), ...injuryEvents(s), ...rumourEvents(s, save));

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

  // League won or relegation confirmed, once it can no longer change.
  const lastLeague = events.filter((e) => e.type === "match_result" && e.match?.competition === save.league && (!s.gameDate || e.date <= s.gameDate))
    .map((e) => e.date).sort().at(-1) ?? null;
  const finish = leagueFinishEvent(save, table, lastLeague);
  if (finish) events.push(finish);

  const snapshot = snapshotEvent(s, save, table);
  if (snapshot) events.push(snapshot);
  return { events, fixtures, table, competitions: competitionsFor(s, save, names) };
}

/** "semi_final" -> "Semi-final", "group_stage_1" -> "Group stage 1". */
export function roundLabel(round: string | null | undefined): string | undefined {
  if (!round) return undefined;
  const text = round.replace(/_/g, " ").replace(/\bsemi final\b/, "semi-final").replace(/\bquarter final\b/, "quarter-final");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Every competition of this season with the names the user confirmed: league first, then by how much we play in it. */
export function competitionsFor(s: FmSaveSummary, save: SaveInput, names: CompetitionNames): SaveCompetition[] {
  const ourName = s.club?.name;
  const rename = (club: string) => (club === ourName ? save.clubName : club);
  const league = leagueKey(s);
  const used = new Map<string, number>();
  const list = (s.competitions ?? []).map((c) => {
    const key = compKey(c.competitionId);
    const isLeague = key === league;
    const base = isLeague ? save.league : names[key]?.trim() || "Cup";
    used.set(base, (used.get(base) ?? 0) + 1);
    // Rounds fmsave has no name for: number them in the order they're played.
    const rounds = new Map<number, string>();
    if (!isLeague) {
      for (const m of [...c.matches].sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""))) {
        if (m.round || m.roundCode == null || rounds.has(m.roundCode)) continue;
        rounds.set(m.roundCode, `Round ${rounds.size + 1}`);
      }
    }
    return {
      key,
      name: base,
      isLeague,
      tables: c.tables.map((t) => ({
        rows: t.rows.map((r) => ({
          position: r.position, club: r.isUs ? save.clubName : r.club, isUs: r.isUs,
          played: r.played, won: r.won, drawn: r.drawn, lost: r.lost, gf: r.gf, ga: r.ga, points: r.points,
        })),
      })),
      matches: c.matches.map((m) => ({
        date: m.date, round: roundLabel(m.round) ?? rounds.get(m.roundCode ?? -1), home: rename(m.home), away: rename(m.away),
        homeGoals: m.homeGoals, awayGoals: m.awayGoals, played: m.played, us: m.us,
      })),
    };
  });
  // Unnamed cups would all read "Cup": number them so the tabs stay apart.
  const seen = new Map<string, number>();
  for (const c of list) {
    if ((used.get(c.name) ?? 0) < 2) continue;
    const n = (seen.get(c.name) ?? 0) + 1;
    seen.set(c.name, n);
    c.name = `${c.name} ${n}`;
  }
  const ours = (c: SaveCompetition) => c.matches.filter((m) => m.us).length;
  return list.sort((a, b) => Number(b.isLeague) - Number(a.isLeague) || ours(b) - ours(a));
}

/** Scorers, ratings, player of the match and team stats, when the save still holds the match. */
function matchDetails(f: FmFixture, rename: (c: string) => string): Partial<MatchDetails> {
  const players = (f.players ?? []).filter((p) => p.minutes > 0);
  const out: Partial<MatchDetails> = {};
  if (f.kickOff) out.kickOff = f.kickOff;
  if (players.length) {
    out.ratings = players.map((p) => ({ name: p.name, side: p.side, rating: p.rating, minutes: p.minutes, goals: p.goals, assists: p.assists, on: p.on, off: p.off }));
    const best = players.find((p) => p.rating !== null);
    if (best) out.playerOfTheMatch = best.name;
    const teamName = (side: "home" | "away") => rename(side === "home" ? f.home : f.away);
    out.scorers = players.filter((p) => p.goals > 0).map((p) => `${p.name}${p.goals > 1 ? ` (${p.goals})` : ""}${p.side === (f.atHome ? "away" : "home") ? ` for ${teamName(p.side)}` : ""}`);
    const subs = players.filter((p) => p.on !== null && p.on !== undefined).map((p) => `${p.name} came on after ${p.on} minutes`);
    const assists = players.filter((p) => p.assists > 0).map((p) => `${p.name}${p.assists > 1 ? ` (${p.assists})` : ""}`);
    const key = [assists.length ? `Assists: ${assists.join(", ")}.` : null, subs.length ? `Substitutes: ${subs.slice(0, 6).join("; ")}.` : null].filter(Boolean);
    if (key.length) out.keyEvents = key.join(" ");
  }
  if (f.teamStats?.home && f.teamStats.away) out.stats = { home: f.teamStats.home, away: f.teamStats.away };
  return out;
}

const fmtValue = (n: number | null) => (n ? (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}m` : `${Math.round(n / 1000)}k`) : null);

function transferEvents(s: FmSaveSummary, save: SaveInput): SaveEventInput[] {
  return s.transfers.filter((t) => t.date).map((t) => {
    const incoming = t.kind === "in" || t.kind === "loan_in";
    const loan = t.kind === "loan_in" || t.kind === "loan_out";
    const value = fmtValue(t.value);
    return {
      type: incoming ? "signing" : "sale",
      title: incoming ? `${loan ? "Loaned" : "Signed"} ${t.player} from ${t.club}` : `${t.player} ${loan ? "loaned" : "sold"} to ${t.club}`,
      description: [
        loan ? "A loan deal." : "Fee undisclosed.",
        value ? `His estimated market value is ${value}.` : null,
        t.ability ? (incoming ? "Arrives as a first-team option." : null) : null,
      ].filter(Boolean).join(" "),
      date: t.date!,
      players: [t.player],
      clubs: [t.club],
      importance: (t.ability ?? 0) >= 130 || (t.value ?? 0) >= 5_000_000 ? 3 : 2,
      externalKey: `fm:transfer:${t.kind}:${t.player}:${t.date}`,
      transfer: {
        player: t.player, age: t.age ?? undefined, position: t.position ?? undefined,
        fromClub: incoming ? t.club : save.clubName, toClub: incoming ? save.clubName : t.club,
        contract: loan ? "Loan" : undefined, status: "Completed",
      },
    };
  });
}

const SEVERITY: Record<string, string> = { slight: "a slight", minor: "a minor", moderate: "a moderate", major: "a serious", serious: "a serious" };

function injuryEvents(s: FmSaveSummary): SaveEventInput[] {
  if (!s.gameDate) return [];
  const since = new Date(Date.parse(s.gameDate) - 45 * 86_400_000).toISOString().slice(0, 10);
  return s.injuries.filter((i) => i.date >= since && i.severity !== "slight").map((i) => ({
    type: "injury" as const,
    title: `${i.player} injured${i.cause === "in_training" ? " in training" : i.cause === "in_match" ? " during a match" : ""}`,
    description: `${i.player} has ${SEVERITY[i.severity ?? ""] ?? "an"} injury${i.type ? ` (${i.type})` : ""}.`,
    date: i.date,
    players: [i.player],
    clubs: [],
    importance: i.severity === "major" || i.severity === "serious" ? 2 : 1,
    externalKey: `fm:injury:${i.player}:${i.date}`,
  }));
}

function rumourEvents(s: FmSaveSummary, save: SaveInput): SaveEventInput[] {
  return s.offers.filter((o) => o.date).map((o) => {
    const buyer = o.incoming ? save.clubName : o.buyer ?? "A rival club";
    const seller = o.incoming ? o.seller ?? "his club" : save.clubName;
    const status = o.stage === "contract" ? "Negotiating" : "Bid";
    return {
      type: "transfer_rumour" as const,
      title: `${o.player}: ${status === "Bid" ? "bid" : "talks"} (${seller} to ${buyer})`,
      date: o.date!,
      players: [o.player],
      clubs: [o.incoming ? seller : buyer].filter((c) => c !== save.clubName),
      importance: 2 as const,
      externalKey: `fm:offer:${o.player}:${o.buyer}:${o.date}`,
      transfer: { player: o.player, fromClub: seller, toClub: buyer, fee: o.fee || undefined, status },
    };
  });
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
