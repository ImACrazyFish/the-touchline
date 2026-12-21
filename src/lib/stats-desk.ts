import { matchOutcome, type Outcome } from "./format";
import type { Save, SaveEvent } from "./types";

// The stats desk: turns the save's history into the comparisons a football writer reaches for
// ("his fifth goal of the season", "their first clean sheet in six", "the biggest win of the season").
// Every line is a plain, checkable fact, so both the template writer and the AI can lean on it.
// Pure functions: they run the same in the browser and on the server.

/** One comparison: a kind the template writer can reason about, plus the sentence itself. */
export interface Fact {
  kind: string;
  text: string;
  n?: number;
  player?: string;
}

export interface UpcomingMatch {
  date: string;
  opponent: string;
  venue: "H" | "A";
  competition: string;
}

interface Played {
  e: SaveEvent;
  outcome: Outcome;
  us: number;
  them: number;
  opponent: string;
  venue: "H" | "A";
}

export interface PlayerSeason {
  apps: number;
  goals: number;
  assists: number;
  ratings: number[];
  /** Did he score in each of his matches, oldest first. */
  scored: boolean[];
}

const ORD = ["th", "st", "nd", "rd"];
export const ordinal = (n: number) => {
  const v = n % 100;
  return n + (ORD[(v - 20) % 10] || ORD[v] || ORD[0]);
};
const ORD_WORDS = ["zeroth", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
/** "fifth", or "12th" past ten. */
export const nth = (n: number) => ORD_WORDS[n] ?? ordinal(n);
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** Numbers in words up to ten, as newspapers write them. */
export const num = (n: number) => WORDS[n] ?? String(n);
const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
const PARTICLES = new Set(["de", "van", "der", "den", "da", "di", "do", "dos", "das", "du", "le", "la", "von", "ter", "ten", "del", "della", "el", "al", "bin", "mac"]);
/** What a newspaper calls a player after first mention: "Wit" is wrong, "De Wit" is right. */
export function surname(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return name.trim();
  let i = parts.length - 1;
  while (i > 1 && PARTICLES.has(parts[i - 1].toLowerCase())) i--;
  const s = parts.slice(i).join(" ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Seasons in most of Europe start in July. */
export function seasonStart(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return `${m >= 7 ? y : y - 1}-07-01`;
}

export function monthYear(iso: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

export function dayMonth(iso: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
}

/** Our matches, oldest first. */
function played(save: Save, history: SaveEvent[]): Played[] {
  return history
    .filter((e) => e.type === "match_result" && e.match)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
    .map((e) => ({ e, ...matchOutcome(save, e)! }));
}

const ourSide = (save: Save, e: SaveEvent) => (e.match?.homeTeam === save.clubName ? "home" : "away");

/** A player's season for our club, from the match ratings the save holds. */
export function playerSeason(save: Save, matches: SaveEvent[], name: string): PlayerSeason {
  const s: PlayerSeason = { apps: 0, goals: 0, assists: 0, ratings: [], scored: [] };
  for (const e of matches) {
    const line = e.match?.ratings?.find((p) => p.name === name && p.side === ourSide(save, e));
    if (!line) continue;
    s.apps++;
    s.goals += line.goals;
    s.assists += line.assists;
    if (line.rating != null) s.ratings.push(line.rating);
    s.scored.push(line.goals > 0);
  }
  return s;
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** One sentence on a player's season so far, or null when the save holds too little. */
export function playerSeasonLine(save: Save, history: SaveEvent[], name: string, upTo: string): string | null {
  const start = seasonStart(upTo);
  const matches = played(save, history).filter((p) => p.e.date >= start && p.e.date <= upTo).map((p) => p.e);
  const s = playerSeason(save, matches, name);
  if (s.apps < 2) return null;
  const did = [s.goals ? `scoring ${plural(s.goals, "goal")}` : null, s.assists ? `providing ${plural(s.assists, "assist")}` : null].filter(Boolean).join(" and ");
  const rating = s.ratings.length >= 2 ? `${did ? " and" : ","} averaging a rating of ${avg(s.ratings).toFixed(2)}` : "";
  return `${name} has made ${plural(s.apps, "appearance")} this season${did ? `, ${did}` : ""}${rating}.`;
}

function runBefore(prev: Played[], test: (p: Played) => boolean) {
  let n = 0;
  for (let i = prev.length - 1; i >= 0 && test(prev[i]); i--) n++;
  return n;
}

/** Comparisons for a match against everything that came before it. */
export function matchInsights(save: Save, history: SaveEvent[], event: SaveEvent): Fact[] {
  const o = matchOutcome(save, event);
  if (!o || !event.match) return [];
  const club = save.clubName;
  const out: Fact[] = [];
  const add = (kind: string, n: number | undefined, text: string, player?: string) => out.push({ kind, n, text, player });
  const all = played(save, history.filter((e) => e.id !== event.id && e.date <= event.date));
  const start = seasonStart(event.date);
  const season = all.filter((p) => p.e.date >= start);

  // Runs: what this result starts, extends or ends.
  const wonBefore = runBefore(all, (p) => p.outcome === "W");
  const winlessBefore = runBefore(all, (p) => p.outcome !== "W");
  const unbeatenBefore = runBefore(all, (p) => p.outcome !== "L");
  const lostBefore = runBefore(all, (p) => p.outcome === "L");
  if (o.outcome === "W") {
    if (winlessBefore >= 3) add("winless_ended", winlessBefore, `The win ended a run of ${num(winlessBefore)} matches without a victory.`);
    else if (wonBefore >= 2) add("win_streak", wonBefore + 1, `It was a ${nth(wonBefore + 1)} straight win for ${club}.`);
    else if (unbeatenBefore >= 4) add("unbeaten", unbeatenBefore + 1, `${club} are now unbeaten in ${num(unbeatenBefore + 1)} matches.`);
  } else if (o.outcome === "L") {
    if (unbeatenBefore >= 4) add("unbeaten_ended", unbeatenBefore, `The defeat ended a ${num(unbeatenBefore)}-match unbeaten run.`);
    else if (lostBefore >= 1) add("loss_streak", lostBefore + 1, `It was a ${nth(lostBefore + 1)} defeat in a row for ${club}.`);
    else if (winlessBefore >= 2) add("winless", winlessBefore + 1, `${club} have now gone ${num(winlessBefore + 1)} matches without a win.`);
  } else {
    if (unbeatenBefore >= 3) add("unbeaten", unbeatenBefore + 1, `${club} are now unbeaten in ${num(unbeatenBefore + 1)} matches.`);
    else if (winlessBefore >= 2) add("winless", winlessBefore + 1, `${club} have now gone ${num(winlessBefore + 1)} matches without a win.`);
  }

  // Season records.
  if (season.length >= 3) {
    const margin = o.us - o.them;
    const bestWin = Math.max(0, ...season.map((p) => p.us - p.them));
    const worstLoss = Math.max(0, ...season.map((p) => p.them - p.us));
    const mostScored = Math.max(0, ...season.map((p) => p.us));
    if (margin > 0 && margin > bestWin) add("biggest_win", margin, `It was ${club}'s biggest win of the season.`);
    if (margin < 0 && -margin > worstLoss) add("heaviest_defeat", -margin, `It was ${club}'s heaviest defeat of the season.`);
    if (o.us >= 3 && o.us > mostScored) add("most_goals", o.us, `${club}'s ${num(o.us)} goals were the most they have scored in a match this season.`);
  }
  if (o.them === 0) {
    const without = runBefore(all, (p) => p.them > 0);
    const sheets = season.filter((p) => p.them === 0).length + 1;
    if (without >= 5) add("clean_sheet_first", without + 1, `It was ${club}'s first clean sheet in ${num(without + 1)} matches.`);
    else if (season.length >= 3) add("clean_sheet", sheets, `It was ${club}'s ${nth(sheets)} clean sheet of the season.`);
  }
  if (o.us === 0) {
    const scoring = runBefore(all, (p) => p.us > 0);
    if (scoring >= 5) add("failed_to_score", scoring + 1, `It was the first time in ${num(scoring + 1)} matches that ${club} failed to score.`);
  }

  // Head to head.
  const meetings = all.filter((p) => p.opponent === o.opponent);
  const last = meetings.at(-1);
  if (last) {
    const how = last.outcome === "W" ? `${club} won ${last.us}-${last.them}` : last.outcome === "L" ? `${o.opponent} won ${last.them}-${last.us}` : `it finished ${last.us}-${last.them}`;
    add("h2h_last", undefined, `When the sides last met, in ${monthYear(last.e.date)}${last.e.match?.competition ? ` (${last.e.match.competition})` : ""}, ${how}.`);
    if (meetings.length >= 2) {
      const w = meetings.filter((p) => p.outcome === "W").length + (o.outcome === "W" ? 1 : 0);
      const d = meetings.filter((p) => p.outcome === "D").length + (o.outcome === "D" ? 1 : 0);
      const l = meetings.filter((p) => p.outcome === "L").length + (o.outcome === "L" ? 1 : 0);
      add("h2h_record", meetings.length + 1, `Including this one, ${club} have won ${num(w)}, drawn ${num(d)} and lost ${num(l)} of their last ${num(meetings.length + 1)} meetings with ${o.opponent}.`);
    }
    if (last.outcome === "L" && o.outcome === "W") add("revenge", undefined, `${club} avenged that defeat.`);
  }

  // Home or away record and league record this season, including this match.
  const venueGames = [...season.filter((p) => p.venue === o.venue), o];
  if (venueGames.length >= 4) {
    const w = venueGames.filter((p) => p.outcome === "W").length;
    add("venue_record", w, `${club} have won ${num(w)} of their ${num(venueGames.length)} ${o.venue === "H" ? "home" : "away"} matches this season.`);
  }
  if (event.match.competition === save.league) {
    const league = [...season.filter((p) => p.e.match?.competition === save.league), o];
    if (league.length >= 3) {
      const w = league.filter((p) => p.outcome === "W").length, d = league.filter((p) => p.outcome === "D").length, l = league.length - w - d;
      add("league_record", w * 3 + d, `${club}'s league record now reads won ${w}, drawn ${d}, lost ${l}, for ${w * 3 + d} points from ${league.length} matches.`);
    }
  }

  // Expected goals against the rest of the season.
  const stats = event.match.stats;
  if (stats?.home && stats.away) {
    const ours = o.venue === "H" ? stats.home : stats.away;
    const prevXg = season.map((p) => { const s = p.e.match?.stats; return s?.home && s.away ? (p.venue === "H" ? s.home.xg : s.away.xg) : null; }).filter((x): x is number => x != null);
    if (prevXg.length >= 3 && ours.xg > Math.max(...prevXg)) add("xg_high", undefined, `Their expected-goals figure of ${ours.xg.toFixed(2)} was their highest in a match this season.`);
  }

  // Players: season tallies, scoring runs, season-best ratings.
  const side = ourSide(save, event);
  const ours = (event.match.ratings ?? []).filter((p) => p.side === side);
  const featured = ours.filter((p) => p.goals > 0 || p.name === event.match!.playerOfTheMatch).slice(0, 3);
  const seasonEvents = [...season.map((p) => p.e), event];
  for (const p of featured) {
    const s = playerSeason(save, seasonEvents, p.name);
    const prev = playerSeason(save, season.map((x) => x.e), p.name);
    const name = surname(p.name);
    if (p.goals >= 3) add("hat_trick", p.goals, `${p.name} scored a hat-trick${p.goals > 3 ? ` (${num(p.goals)} goals)` : ""}.`, p.name);
    if (p.goals > 0) {
      if (prev.goals === 0 && s.apps >= 3) add("player_first_goal", p.goals, p.goals === 1 ? `It was ${name}'s first goal of the season.` : `They were ${name}'s first goals of the season.`, p.name);
      else if (s.goals > p.goals) add("player_tally", s.goals, `${name} now has ${plural(s.goals, "goal")} this season.`, p.name);
      let streak = 0;
      for (let i = s.scored.length - 1; i >= 0 && s.scored[i]; i--) streak++;
      if (streak >= 3) add("player_scoring_run", streak, `${name} has now scored in ${num(streak)} matches in a row.`, p.name);
    }
    if (p.rating != null && prev.ratings.length >= 3) {
      if (p.rating > Math.max(...prev.ratings)) add("player_best_rating", p.rating, `${name}'s rating of ${p.rating.toFixed(1)} was his best of the season.`, p.name);
      else add("player_average", avg([...prev.ratings, p.rating]), `${name} is averaging ${avg([...prev.ratings, p.rating]).toFixed(2)} this season across ${num(s.apps)} appearances.`, p.name);
    }
  }
  const potmTheirs = event.match.ratings?.find((p) => p.name === event.match!.playerOfTheMatch && p.side !== side);
  if (potmTheirs) add("opp_potm", undefined, `The best player on the pitch, by match rating, was ${o.opponent}'s ${potmTheirs.name}.`, potmTheirs.name);

  return out;
}

/** Comparisons for transfers, injuries and the season round-up. */
export function eventInsights(save: Save, history: SaveEvent[], event: SaveEvent): Fact[] {
  if (event.type === "match_result") return matchInsights(save, history, event);
  const club = save.clubName;
  const out: Fact[] = [];
  const add = (kind: string, n: number | undefined, text: string, player?: string) => out.push({ kind, n, text, player });
  const earlier = history.filter((e) => e.id !== event.id && e.date <= event.date);
  const start = seasonStart(event.date);
  const player = event.transfer?.player ?? event.players[0];

  if (event.type === "signing" || event.type === "sale") {
    const same = earlier.filter((e) => e.type === event.type && e.date >= start).sort((a, b) => a.date.localeCompare(b.date));
    const names = same.map((e) => e.transfer?.player ?? e.players[0]).filter(Boolean);
    if (names.length) {
      const list = names.slice(-3).join(", ").replace(/, ([^,]*)$/, " and $1");
      add(event.type === "signing" ? "arrival_count" : "departure_count", names.length + 1, event.type === "signing"
        ? `${player} is ${club}'s ${nth(names.length + 1)} arrival of the season, after ${list}.`
        : `${player} is the ${nth(names.length + 1)} player to leave ${club} this season, after ${list}.`);
    } else add(event.type === "signing" ? "arrival_count" : "departure_count", 1, event.type === "signing" ? `${player} is ${club}'s first arrival of the season.` : `${player} is the first player to leave ${club} this season.`);
  }
  if (player && (event.type === "sale" || event.type === "injury" || event.type === "transfer_rumour" || event.type === "player_unhappy" || event.type === "contract_dispute")) {
    const line = playerSeasonLine(save, earlier, player, event.date);
    if (line) add("player_season", undefined, line, player);
  }
  if (event.type === "injury") {
    const month = new Date(Date.parse(event.date) - 30 * 86_400_000).toISOString().slice(0, 10);
    const recent = earlier.filter((e) => e.type === "injury" && e.date >= month && e.players[0] !== player);
    if (recent.length) add("injury_count", recent.length + 1, `It is ${club}'s ${nth(recent.length + 1)} injury in the past month, after ${recent.map((e) => e.players[0]).filter(Boolean).slice(-3).join(", ").replace(/, ([^,]*)$/, " and $1")}.`);
  }
  if (event.type === "milestone" || event.type === "trophy" || event.type === "relegation") {
    const season = played(save, earlier.concat()).filter((p) => p.e.date >= start);
    if (season.length >= 3) {
      const w = season.filter((p) => p.outcome === "W").length, d = season.filter((p) => p.outcome === "D").length, l = season.length - w - d;
      const gf = season.reduce((a, p) => a + p.us, 0), ga = season.reduce((a, p) => a + p.them, 0);
      add("season_record", w, `Across all competitions ${club} have played ${season.length}, won ${w}, drawn ${d} and lost ${l}, scoring ${gf} and conceding ${ga}.`);
      const best = [...season].sort((a, b) => (b.us - b.them) - (a.us - a.them) || b.us - a.us)[0];
      if (best.outcome === "W") add("season_best_win", undefined, `Their biggest win so far was ${best.us}-${best.them} against ${best.opponent} in ${monthYear(best.e.date)}.`);
      const worst = [...season].sort((a, b) => (b.them - b.us) - (a.them - a.us))[0];
      if (worst.outcome === "L") add("season_worst_defeat", undefined, `Their heaviest defeat was ${worst.them}-${worst.us} against ${worst.opponent} in ${monthYear(worst.e.date)}.`);
      const home = season.filter((p) => p.venue === "H"), away = season.filter((p) => p.venue === "A");
      if (home.length >= 2 && away.length >= 2) add("season_venue", undefined, `At home they have won ${num(home.filter((p) => p.outcome === "W").length)} of ${num(home.length)}; away from home ${num(away.filter((p) => p.outcome === "W").length)} of ${num(away.length)}.`);
    }
  }
  return out;
}

/** The next match after a date, from later results in the history or the upcoming fixtures. */
export function nextMatch(save: Save, after: string, history: SaveEvent[], fixtures: UpcomingMatch[]): UpcomingMatch | null {
  const later: UpcomingMatch[] = played(save, history.filter((e) => e.date > after)).map((p) => ({
    date: p.e.date, opponent: p.opponent, venue: p.venue, competition: p.e.match?.competition ?? "",
  }));
  const all = [...later, ...fixtures.filter((f) => f.date > after)].sort((a, b) => a.date.localeCompare(b.date));
  return all[0] ?? null;
}

/** "a home game against Ajax in the Eredivisie on Saturday 14 December". */
export function describeNext(n: UpcomingMatch | null): string | null {
  if (!n) return null;
  return `${n.venue === "H" ? "a home game against" : "a trip to"} ${n.opponent}${n.competition ? ` in the ${n.competition}` : ""} on ${dayMonth(n.date)}`;
}
