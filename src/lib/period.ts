import { matchOutcome } from "./format";
import { ordinal } from "./stats-desk";
import type { Save, SaveEvent } from "./types";

// Form analysis over a window (the last month, the last three months): the record, the goals,
// who delivered, how it compares with the window before, and what changed in the squad.
// Pure, so the button and the server writer agree on every number.

export interface PeriodPlayer { name: string; apps: number; goals: number; assists: number; avg: number | null }

export interface PeriodReport {
  months: 1 | 3;
  label: string; // "the last month"
  from: string;
  to: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  cleanSheets: number;
  points: number; // three for a win, all competitions
  form: string; // oldest first, e.g. "WWDLW"
  best?: string; // "4-0 v Ajax (H), 12 October"
  worst?: string;
  previous?: { played: number; won: number; drawn: number; lost: number; gf: number; ga: number; points: number };
  players: PeriodPlayer[]; // ours, most goals and best average first
  signings: string[];
  departures: string[];
  injuries: string[];
  position?: string; // "2nd of 18, 3 points behind Ajax"
  /** Every number above as plain sentences, for the AI brief. */
  lines: string[];
}

const dayMonth = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long" });

function minusMonths(iso: string, months: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString().slice(0, 10);
}

function record(save: Save, matches: SaveEvent[]) {
  const os = matches.map((e) => matchOutcome(save, e)!).filter(Boolean);
  const won = os.filter((o) => o.outcome === "W").length, drawn = os.filter((o) => o.outcome === "D").length;
  return {
    played: os.length, won, drawn, lost: os.length - won - drawn,
    gf: os.reduce((a, o) => a + o.us, 0), ga: os.reduce((a, o) => a + o.them, 0), points: won * 3 + drawn,
  };
}

const ppg = (r: { points: number; played: number }) => (r.played ? r.points / r.played : 0);

export function buildPeriodReport(save: Save, events: SaveEvent[], months: 1 | 3, to = save.currentDate): PeriodReport {
  const from = minusMonths(to, months);
  const prevFrom = minusMonths(from, months);
  const inRange = (e: SaveEvent, a: string, b: string) => e.date > a && e.date <= b;
  const matches = events.filter((e) => e.type === "match_result" && e.match && inRange(e, from, to)).sort((a, b) => a.date.localeCompare(b.date));
  const prevMatches = events.filter((e) => e.type === "match_result" && e.match && inRange(e, prevFrom, from));
  const r = record(save, matches);
  const label = months === 1 ? "the last month" : "the last three months";

  const scored = matches.map((e) => ({ e, o: matchOutcome(save, e)! }));
  const byMargin = [...scored].sort((a, b) => (b.o.us - b.o.them) - (a.o.us - a.o.them) || b.o.us - a.o.us);
  const describe = (x: (typeof scored)[number]) => `${x.o.outcome === "L" ? `${x.o.them}-${x.o.us}` : `${x.o.us}-${x.o.them}`} ${x.o.outcome === "W" ? "win" : x.o.outcome === "L" ? "defeat" : "draw"} ${x.o.venue === "H" ? "at home to" : "away at"} ${x.o.opponent} on ${dayMonth(x.e.date)}`;
  const best = byMargin[0] && byMargin[0].o.outcome === "W" ? describe(byMargin[0]) : undefined;
  const worstX = byMargin.at(-1);
  const worst = worstX && worstX.o.outcome === "L" ? describe(worstX) : undefined;

  // Our players across the window.
  const map = new Map<string, { apps: number; goals: number; assists: number; ratings: number[] }>();
  for (const e of matches) {
    const side = e.match!.homeTeam === save.clubName ? "home" : "away";
    for (const p of e.match!.ratings ?? []) {
      if (p.side !== side) continue;
      const s = map.get(p.name) ?? { apps: 0, goals: 0, assists: 0, ratings: [] };
      s.apps++; s.goals += p.goals; s.assists += p.assists;
      if (p.rating != null) s.ratings.push(p.rating);
      map.set(p.name, s);
    }
  }
  const players: PeriodPlayer[] = [...map.entries()].map(([name, s]) => ({
    name, apps: s.apps, goals: s.goals, assists: s.assists,
    avg: s.ratings.length ? s.ratings.reduce((a, b) => a + b, 0) / s.ratings.length : null,
  })).sort((a, b) => b.goals - a.goals || (b.avg ?? 0) - (a.avg ?? 0));

  const window = events.filter((e) => inRange(e, from, to));
  const signings = window.filter((e) => e.type === "signing").map((e) => e.transfer?.player ?? e.players[0]).filter(Boolean);
  const departures = window.filter((e) => e.type === "sale").map((e) => e.transfer?.player ?? e.players[0]).filter(Boolean);
  const injuries = window.filter((e) => e.type === "injury").map((e) => e.players[0]).filter(Boolean);

  let position: string | undefined;
  const table = [...(save.leagueTable ?? [])].sort((a, b) => b.points - a.points || (b.gf - b.ga) - (a.gf - a.ga));
  const pos = table.findIndex((t) => t.club === save.clubName);
  if (pos >= 0) {
    const us = table[pos];
    const gap = pos === 0 ? (table[1] ? `${us.points - table[1].points} points clear of ${table[1].club}` : "")
      : `${table[0].points - us.points} points behind leaders ${table[0].club}`;
    position = `${ordinal(pos + 1)} of ${table.length} in the ${save.league}${gap ? `, ${gap}` : ""}`;
  } else if (save.leaguePosition && save.leagueSize) {
    position = `${ordinal(save.leaguePosition)} of ${save.leagueSize} in the ${save.league}`;
  }

  const prev = prevMatches.length ? record(save, prevMatches) : undefined;
  const lines: string[] = [];
  lines.push(`Period: ${label}, ${dayMonth(from)} to ${dayMonth(to)}.`);
  if (r.played) {
    lines.push(`Record in all competitions: played ${r.played}, won ${r.won}, drawn ${r.drawn}, lost ${r.lost}; scored ${r.gf}, conceded ${r.ga}; ${r.points} points from a possible ${r.played * 3} (${ppg(r).toFixed(2)} per game).`);
    lines.push(`Results in order: ${scored.map((x) => `${x.o.outcome} ${x.o.us}-${x.o.them} v ${x.o.opponent} (${x.o.venue})`).join(", ")}.`);
    const sheets = scored.filter((x) => x.o.them === 0).length;
    lines.push(`Clean sheets: ${sheets}.`);
    if (best) lines.push(`Best result: ${best}.`);
    if (worst) lines.push(`Worst result: ${worst}.`);
  } else lines.push("No matches were played in this period.");
  if (prev) lines.push(`The ${months === 1 ? "month" : "three months"} before: played ${prev.played}, won ${prev.won}, drawn ${prev.drawn}, lost ${prev.lost}, scored ${prev.gf}, conceded ${prev.ga} (${ppg(prev).toFixed(2)} points per game).`);
  const scorers = players.filter((p) => p.goals > 0).slice(0, 4);
  if (scorers.length) lines.push(`Goals: ${scorers.map((p) => `${p.name} ${p.goals}`).join(", ")}.`);
  const creators = [...players].filter((p) => p.assists > 0).sort((a, b) => b.assists - a.assists).slice(0, 3);
  if (creators.length) lines.push(`Assists: ${creators.map((p) => `${p.name} ${p.assists}`).join(", ")}.`);
  const rated = players.filter((p) => p.avg != null && p.apps >= Math.min(2, r.played)).sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0));
  if (rated.length) lines.push(`Best average ratings (min. ${Math.min(2, r.played)} games): ${rated.slice(0, 3).map((p) => `${p.name} ${p.avg!.toFixed(2)} in ${p.apps}`).join(", ")}. Lowest: ${rated.slice(-2).reverse().map((p) => `${p.name} ${p.avg!.toFixed(2)}`).join(", ")}.`);
  if (signings.length) lines.push(`Arrivals: ${signings.join(", ")}.`);
  if (departures.length) lines.push(`Departures: ${departures.join(", ")}.`);
  if (injuries.length) lines.push(`Injuries: ${injuries.join(", ")}.`);
  if (position) lines.push(`League position now: ${position}.`);

  return {
    months, label, from, to, ...r,
    cleanSheets: scored.filter((x) => x.o.them === 0).length,
    form: scored.map((x) => x.o.outcome).join(""),
    best, worst, previous: prev, players, signings, departures, injuries, position, lines,
  };
}

