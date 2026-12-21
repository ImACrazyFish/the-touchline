import type { Article, FanFeed, FanPost, Save, SaveEvent, SaveEventInput } from "../types";

// The Year in Review: every 1 July (in-game) the season that just ended is looked back on,
// in the spirit of an end-of-season review show. Pure functions over the save's event
// history, so the page, the auto-writer and the AI brief all see the same numbers.

export type Outcome = "W" | "D" | "L";

export interface ReviewMatch {
  eventId: string;
  date: string;
  opponent: string;
  venue: "H" | "A";
  competition: string;
  us: number;
  them: number;
  outcome: Outcome;
  derby: boolean;
  playerOfTheMatch?: string;
  /** Why it made the list, e.g. "Seven-goal thriller". */
  note?: string;
}

export interface PlayerSeason {
  name: string;
  apps: number;
  minutes: number;
  goals: number;
  assists: number;
  potm: number;
  /** Average match rating, when the save holds ratings. */
  avg: number | null;
  rated: number;
}

export interface Performance {
  player: string;
  rating: number;
  goals: number;
  assists: number;
  match: ReviewMatch;
}

export interface CompetitionRecord { name: string; played: number; won: number; drawn: number; lost: number; gf: number; ga: number }
export interface MonthRecord { month: string; played: number; won: number; drawn: number; lost: number; gf: number; ga: number }

export interface YearReview {
  /** First calendar year of the season: 2027 for 2027/28. */
  year: number;
  label: string;
  start: string;
  end: string;
  /** True once the save has reached 1 July after the season. */
  complete: boolean;
  hasRatings: boolean;
  record: CompetitionRecord & { cleanSheets: number; failedToScore: number };
  competitions: CompetitionRecord[];
  months: MonthRecord[];
  finish: string | null;
  bestPlayers: PlayerSeason[];
  worstPlayers: PlayerSeason[];
  topScorers: PlayerSeason[];
  topAssists: PlayerSeason[];
  mostPotm: PlayerSeason[];
  everPresent: PlayerSeason | null;
  bestPerformance: Performance | null;
  worstPerformance: Performance | null;
  biggestWin: ReviewMatch | null;
  heaviestDefeat: ReviewMatch | null;
  highestScoring: ReviewMatch | null;
  bestMatches: ReviewMatch[];
  worstMatches: ReviewMatch[];
  derbies: ReviewMatch[];
  longestWinRun: { length: number; from: string; to: string } | null;
  longestUnbeatenRun: { length: number; from: string; to: string } | null;
  signings: { player: string; club: string; date: string; fee?: number; loan: boolean }[];
  departures: { player: string; club: string; date: string; fee?: number; loan: boolean }[];
  keyMoments: { eventId: string; date: string; title: string; type: SaveEvent["type"] }[];
}

/** The review's place in the save's history: a milestone event dated 1 July. */
export const reviewKey = (year: number) => `review:${year}`;
export const seasonLabel = (year: number) => `${year}/${String((year + 1) % 100).padStart(2, "0")}`;
export const seasonYearOf = (isoDate: string) => {
  const y = Number(isoDate.slice(0, 4)), m = Number(isoDate.slice(5, 7));
  return m >= 7 ? y : y - 1;
};
export const reviewDate = (year: number) => `${year + 1}-07-01`;

const MIN_APPS_SHARE = 0.3; // a player needs a third of the matches to make the best and worst lists

/** Seasons (by first year) that have at least one result, newest first. */
export function seasonsWithMatches(events: SaveEvent[]): number[] {
  const years = new Set(events.filter((e) => e.type === "match_result" && e.match).map((e) => seasonYearOf(e.date)));
  return [...years].sort((a, b) => b - a);
}

/** Completed seasons that still need a review written, newest first. */
export function seasonsDueForReview(save: Save, events: SaveEvent[], minMatches = 5): number[] {
  const written = new Set(events.map((e) => e.externalKey).filter(Boolean));
  return seasonsWithMatches(events).filter((y) =>
    save.currentDate >= reviewDate(y)
    && !written.has(reviewKey(y))
    && events.filter((e) => e.type === "match_result" && seasonYearOf(e.date) === y).length >= minMatches);
}

export function reviewEventFor(events: SaveEvent[], year: number) {
  return events.find((e) => e.externalKey === reviewKey(year));
}

function toMatch(save: Save, e: SaveEvent): ReviewMatch | null {
  const m = e.match;
  if (!m) return null;
  const home = m.homeTeam === save.clubName;
  const us = home ? m.homeScore : m.awayScore;
  const them = home ? m.awayScore : m.homeScore;
  const opponent = home ? m.awayTeam : m.homeTeam;
  return {
    eventId: e.id, date: e.date, opponent, venue: home ? "H" : "A", competition: m.competition, us, them,
    outcome: us > them ? "W" : us < them ? "L" : "D",
    derby: save.rivals.includes(opponent),
    playerOfTheMatch: m.playerOfTheMatch,
  };
}

const emptyRecord = (name: string): CompetitionRecord => ({ name, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0 });
function add(r: CompetitionRecord | MonthRecord, m: ReviewMatch) {
  r.played++; r.gf += m.us; r.ga += m.them;
  if (m.outcome === "W") r.won++; else if (m.outcome === "D") r.drawn++; else r.lost++;
}

/** "Seven-goal thriller", "Derby win", ... a short reason a match stood out. */
function noteFor(m: ReviewMatch, ourAvg: number | null): string {
  const total = m.us + m.them, diff = m.us - m.them;
  if (m.derby && m.outcome === "W") return "Derby day bragging rights";
  if (m.derby && m.outcome === "L") return "Derby day heartbreak";
  if (total >= 6) return `${total}-goal thriller`;
  if (diff >= 4) return "Total domination";
  if (diff <= -3) return "A day to forget";
  if (m.outcome === "W" && Math.abs(diff) === 1 && total >= 3) return "Edged a classic";
  if (ourAvg !== null && ourAvg >= 7.4) return "Near-perfect team display";
  if (m.outcome === "W" && /final|semi|quarter/i.test(m.competition)) return "Cup run";
  return m.outcome === "W" ? "Statement win" : m.outcome === "D" ? "Honours even" : "Hard lesson";
}

/** Find the longest run of results that pass `ok`, in date order. */
function longestRun(matches: ReviewMatch[], ok: (m: ReviewMatch) => boolean) {
  let best: { length: number; from: string; to: string } | null = null;
  let len = 0, from = "";
  for (const m of matches) {
    if (ok(m)) {
      if (len === 0) from = m.date;
      len++;
      if (!best || len > best.length) best = { length: len, from, to: m.date };
    } else len = 0;
  }
  return best && best.length >= 2 ? best : null;
}

const scorerName = (s: string) => s.replace(/\s+(\d+(\+\d+)?'.*|\(\d+\).*|for .*)$/, "").trim();

export function buildYearReview(save: Save, events: SaveEvent[], year: number): YearReview {
  const start = `${year}-07-01`, end = `${year + 1}-06-30`;
  const inSeason = (e: SaveEvent) => e.date >= start && e.date <= end;
  const matchEvents = events.filter((e) => e.type === "match_result" && e.match && inSeason(e)).sort((a, b) => a.date.localeCompare(b.date));
  const matches = matchEvents.map((e) => toMatch(save, e)!).filter(Boolean);
  const hasRatings = matchEvents.some((e) => e.match!.ratings?.some((r) => r.rating !== null));

  // Results
  const record = { ...emptyRecord("All competitions"), cleanSheets: 0, failedToScore: 0 };
  const comps = new Map<string, CompetitionRecord>();
  const months = new Map<string, MonthRecord>();
  for (const m of matches) {
    add(record, m);
    if (m.them === 0) record.cleanSheets++;
    if (m.us === 0) record.failedToScore++;
    if (!comps.has(m.competition)) comps.set(m.competition, emptyRecord(m.competition));
    add(comps.get(m.competition)!, m);
    const mk = m.date.slice(0, 7);
    if (!months.has(mk)) months.set(mk, { month: mk, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0 });
    add(months.get(mk)!, m);
  }

  // Players: from match ratings when the save has them, otherwise from the scorers list.
  const players = new Map<string, PlayerSeason & { ratingSum: number }>();
  const player = (name: string) => {
    if (!players.has(name)) players.set(name, { name, apps: 0, minutes: 0, goals: 0, assists: 0, potm: 0, avg: null, rated: 0, ratingSum: 0 });
    return players.get(name)!;
  };
  const performances: Performance[] = [];
  const teamAvg = new Map<string, number | null>();
  matchEvents.forEach((e, i) => {
    const m = e.match!, rm = matches[i];
    const ourSide = m.homeTeam === save.clubName ? "home" : "away";
    const ours = (m.ratings ?? []).filter((r) => r.side === ourSide);
    if (ours.length) {
      const rated = ours.filter((r) => r.rating !== null && r.minutes >= 1);
      teamAvg.set(e.id, rated.length ? rated.reduce((s, r) => s + r.rating!, 0) / rated.length : null);
      for (const r of ours) {
        const p = player(r.name);
        p.apps++; p.minutes += r.minutes; p.goals += r.goals; p.assists += r.assists;
        if (r.rating !== null) {
          p.rated++; p.ratingSum += r.rating;
          if (r.minutes >= 30) performances.push({ player: r.name, rating: r.rating, goals: r.goals, assists: r.assists, match: rm });
        }
      }
      if (m.playerOfTheMatch && ours.some((r) => r.name === m.playerOfTheMatch)) player(m.playerOfTheMatch).potm++;
    } else {
      teamAvg.set(e.id, null);
      for (const s of m.scorers ?? []) {
        if (/ for /.test(s) || /\(og\)/i.test(s)) continue; // opposition goals
        const n = scorerName(s);
        if (!n) continue;
        const count = Number(s.match(/\((\d+)\)/)?.[1] ?? 1);
        player(n).goals += count;
      }
      for (const n of new Set((m.scorers ?? []).filter((s) => !/ for /.test(s)).map(scorerName))) if (n) player(n).apps++;
    }
  });
  const list: PlayerSeason[] = [...players.values()].map(({ ratingSum, ...p }) => ({ ...p, avg: p.rated ? Math.round((ratingSum / p.rated) * 100) / 100 : null }));
  const regulars = list.filter((p) => p.avg !== null && p.rated >= Math.max(3, Math.ceil(matches.length * MIN_APPS_SHARE)));
  const byAvg = [...regulars].sort((a, b) => b.avg! - a.avg! || b.apps - a.apps);
  const bestPlayers = byAvg.slice(0, 5);
  const worstPlayers = byAvg.slice(-3).reverse().filter((p) => !bestPlayers.includes(p));
  const top = (key: "goals" | "assists" | "potm") => [...list].filter((p) => p[key] > 0).sort((a, b) => b[key] - a[key] || (b.avg ?? 0) - (a.avg ?? 0)).slice(0, 5);
  const everPresent = hasRatings ? [...list].sort((a, b) => b.minutes - a.minutes)[0] ?? null : null;
  const perfSorted = [...performances].sort((a, b) => b.rating - a.rating || b.goals - a.goals);

  // Matches
  const annotated = matches.map((m) => ({ ...m, note: noteFor(m, teamAvg.get(m.eventId) ?? null) }));
  const margin = (m: ReviewMatch) => m.us - m.them;
  const pickBy = (arr: ReviewMatch[], score: (m: ReviewMatch) => number) => (arr.length ? [...arr].sort((a, b) => score(b) - score(a) || a.date.localeCompare(b.date))[0] : null);
  const wins = annotated.filter((m) => m.outcome === "W"), losses = annotated.filter((m) => m.outcome === "L");
  const biggestWin = pickBy(wins, (m) => margin(m) * 10 + m.us);
  const heaviestDefeat = pickBy(losses, (m) => -margin(m) * 10 + m.them);
  const highestScoring = pickBy(annotated, (m) => (m.us + m.them) * 10 + margin(m));
  // "Best" = the matches people would rewatch: goals, a close finish, a derby, a big occasion, a great team display.
  const excitement = (m: ReviewMatch) => {
    const avg = teamAvg.get(m.eventId);
    const ev = matchEvents.find((e) => e.id === m.eventId)!;
    return (m.outcome === "W" ? 4 : m.outcome === "D" ? 1 : -2) + (m.us + m.them) * 0.8 + Math.max(0, margin(m)) * 0.6
      + (m.derby ? 3 : 0) + (ev.importance - 1) * 1.5 + (avg ? (avg - 6.8) * 3 : 0);
  };
  const misery = (m: ReviewMatch) => {
    const avg = teamAvg.get(m.eventId);
    return (m.outcome === "L" ? 4 : m.outcome === "D" ? 1 : -4) - margin(m) * 1.2 + (m.derby ? 2 : 0) + (avg ? (6.8 - avg) * 3 : 0);
  };
  const bestMatches = [...wins, ...annotated.filter((m) => m.outcome === "D")].sort((a, b) => excitement(b) - excitement(a)).slice(0, 5);
  const worstMatches = annotated.filter((m) => m.outcome !== "W").sort((a, b) => misery(b) - misery(a)).slice(0, 3);

  // Finishing position: the newest "season so far" snapshot from the .fm import inside the season.
  const snap = events.filter((e) => e.externalKey?.startsWith("fm:snapshot") && inSeason(e)).sort((a, b) => b.date.localeCompare(a.date))[0];
  const snapPos = snap?.title.match(/(\d+(st|nd|rd|th)) in the (.+)$/);
  let finish: string | null = snapPos ? `${snapPos[1]} in the ${snapPos[3]}` : null;
  if (!finish && seasonYearOf(save.currentDate) === year && save.leaguePosition) finish = `${ordinal(save.leaguePosition)} in the ${save.league}`;
  // Every honour of the season, oldest first: a league title and a cup both belong in the line.
  const honours = events.filter((e) => inSeason(e) && (e.type === "trophy" || e.type === "promotion"))
    .sort((a, b) => a.date.localeCompare(b.date)).map((e) => e.title);
  if (honours.length) finish = [finish, ...honours].filter(Boolean).join(" · ");

  const transfers = (types: SaveEvent["type"][]) => events
    .filter((e) => inSeason(e) && types.includes(e.type) && e.transfer && (!e.transfer.status || e.transfer.status === "Completed"))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => {
      const t = e.transfer!;
      const incoming = e.type === "signing";
      return { player: t.player, club: incoming ? t.fromClub : t.toClub, date: e.date, fee: t.fee, loan: t.contract === "Loan" || /loan/i.test(e.title) };
    });

  const keyMoments = events
    .filter((e) => inSeason(e) && e.importance === 3 && e.type !== "match_result" && !e.externalKey?.startsWith("review:"))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => ({ eventId: e.id, date: e.date, title: e.title, type: e.type }));

  return {
    year, label: seasonLabel(year), start, end,
    complete: save.currentDate >= reviewDate(year),
    hasRatings,
    record,
    competitions: [...comps.values()].sort((a, b) => b.played - a.played),
    months: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)),
    finish,
    bestPlayers, worstPlayers,
    topScorers: top("goals"), topAssists: top("assists"), mostPotm: top("potm"),
    everPresent,
    bestPerformance: perfSorted[0] ?? null,
    worstPerformance: perfSorted.length > 3 ? perfSorted.at(-1)! : null,
    biggestWin, heaviestDefeat, highestScoring,
    bestMatches, worstMatches,
    derbies: annotated.filter((m) => m.derby),
    longestWinRun: longestRun(annotated, (m) => m.outcome === "W"),
    longestUnbeatenRun: longestRun(annotated, (m) => m.outcome !== "L"),
    signings: transfers(["signing"]),
    departures: transfers(["sale"]),
    keyMoments,
  };
}

export function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

const score = (m: ReviewMatch) => `${m.venue === "H" ? "" : "away at "}${m.opponent} ${m.us}-${m.them} (${m.competition}, ${m.date})`;
const pl = (p: PlayerSeason) => `${p.name}${p.avg !== null ? ` avg ${p.avg.toFixed(2)}` : ""}, ${p.apps} apps, ${p.goals}G ${p.assists}A${p.potm ? `, ${p.potm}x player of the match` : ""}`;

/** The review as plain facts: the description of the review event and the core of the AI brief. */
export function reviewFacts(save: Save, r: YearReview): string[] {
  const rec = r.record;
  const lines = [
    `SEASON ${r.label} for ${save.clubName} under ${save.managerName}: played ${rec.played}, won ${rec.won}, drew ${rec.drawn}, lost ${rec.lost}, scored ${rec.gf}, conceded ${rec.ga}, ${rec.cleanSheets} clean sheets.`,
    r.finish ? `Finish: ${r.finish}.` : null,
    r.competitions.length > 1 ? `By competition: ${r.competitions.map((c) => `${c.name} W${c.won} D${c.drawn} L${c.lost}`).join("; ")}.` : null,
    r.bestPlayers.length ? `Best players (average rating): ${r.bestPlayers.map(pl).join("; ")}.` : null,
    r.worstPlayers.length ? `Struggled (lowest average among regulars): ${r.worstPlayers.map(pl).join("; ")}.` : null,
    r.topScorers.length ? `Top scorers: ${r.topScorers.map((p) => `${p.name} ${p.goals}`).join(", ")}.` : null,
    r.topAssists.length ? `Most assists: ${r.topAssists.map((p) => `${p.name} ${p.assists}`).join(", ")}.` : null,
    r.mostPotm.length ? `Most player of the match awards: ${r.mostPotm.map((p) => `${p.name} ${p.potm}`).join(", ")}.` : null,
    r.bestPerformance ? `Best individual performance: ${r.bestPerformance.player}, ${r.bestPerformance.rating.toFixed(1)} against ${score(r.bestPerformance.match)}.` : null,
    r.biggestWin ? `Biggest win: ${score(r.biggestWin)}.` : null,
    r.heaviestDefeat ? `Heaviest defeat: ${score(r.heaviestDefeat)}.` : null,
    r.bestMatches.length ? `Best matches: ${r.bestMatches.slice(0, 3).map((m) => `${score(m)}, ${m.note}`).join("; ")}.` : null,
    r.worstMatches.length ? `Worst matches: ${r.worstMatches.map((m) => `${score(m)}, ${m.note}`).join("; ")}.` : null,
    r.derbies.length ? `Derbies: ${r.derbies.map(score).join("; ")}.` : null,
    r.longestWinRun ? `Longest winning run: ${r.longestWinRun.length} (${r.longestWinRun.from} to ${r.longestWinRun.to}).` : null,
    r.longestUnbeatenRun ? `Longest unbeaten run: ${r.longestUnbeatenRun.length}.` : null,
    r.signings.length ? `Arrivals: ${r.signings.map((t) => `${t.player} from ${t.club}${t.loan ? " (loan)" : ""}`).join(", ")}.` : null,
    r.departures.length ? `Departures: ${r.departures.map((t) => `${t.player} to ${t.club}${t.loan ? " (loan)" : ""}`).join(", ")}.` : null,
    r.keyMoments.length ? `Key moments: ${r.keyMoments.map((k) => `${k.date} ${k.title}`).join("; ")}.` : null,
  ];
  return lines.filter((l): l is string => Boolean(l));
}

/** The event that anchors the review in the save's history (articles and fans hang off it). */
export function reviewEventInput(save: Save, r: YearReview): SaveEventInput {
  const rec = r.record;
  return {
    type: "milestone",
    title: `${r.label} Year in Review: ${rec.won}W ${rec.drawn}D ${rec.lost}L${r.finish ? `, ${r.finish.split(" · ")[0]}` : ""}`,
    description: reviewFacts(save, r).join(" "),
    date: reviewDate(r.year),
    players: Array.from(new Set([...r.bestPlayers, ...r.topScorers.slice(0, 2), ...r.worstPlayers].map((p) => p.name))).slice(0, 8),
    clubs: Array.from(new Set(r.derbies.map((m) => m.opponent))),
    importance: 3,
    externalKey: reviewKey(r.year),
  };
}

/** Headlines and fan posts from during the season, to replay on the review page. */
export function seasonCoverage(r: YearReview, events: SaveEvent[], articles: Article[], feeds: FanFeed[], reviewEventId?: string) {
  const byId = new Map(events.map((e) => [e.id, e]));
  const inSeason = (d: string) => d >= r.start && d <= r.end;
  const weight = (a: Article) => (a.eventId ? byId.get(a.eventId)?.importance ?? 1 : 1) + (a.favourite ? 2 : 0);
  const headlines = articles
    .filter((a) => a.eventId !== reviewEventId && inSeason(a.publishedAt) && a.publication !== "The Touchline Films" && !a.tags.includes("Documentary"))
    .sort((a, b) => weight(b) - weight(a) || b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, 6);
  const posts: (FanPost & { topic: string })[] = feeds
    .filter((f) => f.eventId !== reviewEventId && f.eventId && byId.has(f.eventId) && inSeason(byId.get(f.eventId)!.date))
    .flatMap((f) => f.posts.map((p) => ({ ...p, topic: f.topic })))
    .sort((a, b) => b.likes - a.likes)
    .slice(0, 6);
  return { headlines, posts };
}
