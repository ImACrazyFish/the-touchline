import { matchOutcome, type Outcome } from "./format";
import { isFriendly } from "./league-hub";
import { dayMonth, monthYear, num, seasonStart, surname } from "./stats-desk";
import type { Article, Save, SaveEvent, SquadPlayer } from "./types";

// Player profiles: everything the save's history says about one player. The match-by-match ratings,
// the turning points, a short career story, and the articles he appears in. Pure functions.

export interface PlayerMatch {
  event: SaveEvent;
  date: string;
  opponent: string;
  venue: "H" | "A";
  competition: string;
  us: number;
  them: number;
  outcome: Outcome;
  rating: number | null;
  minutes: number | null;
  goals: number;
  assists: number;
  potm: boolean;
}

export interface PlayerMoment { date: string; kind: "join" | "match" | "goal" | "injury" | "transfer" | "news" | "trophy"; title: string; detail?: string }

export interface PlayerTotals { apps: number; goals: number; assists: number; potm: number; rating: number | null }

export type PlayerStatus = "squad" | "left" | "linked";

export interface PlayerProfile {
  name: string;
  status: PlayerStatus;
  squad?: SquadPlayer;
  age?: number;
  position?: string;
  matches: PlayerMatch[]; // competitive matches, oldest first
  season: PlayerTotals; // this season
  career: PlayerTotals; // everything on record
  moments: PlayerMoment[]; // oldest first
  story: string[]; // paragraphs
  articles: Article[];
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const count = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const goalName = (s: string) => s.replace(/\s+\(?\d.*$/, "").trim();

/**
 * Hand-logged events can use a bare surname ("Varga 23'") for a player who is named in full elsewhere.
 * Names from match ratings or the squad list are always complete, so those are never merged.
 */
function aliases(save: Save, events: SaveEvent[]): Map<string, string> {
  const exact = new Set((save.importedFrom?.squad ?? []).map((p) => p.name));
  const all = new Set(exact);
  for (const e of events) {
    for (const r of e.match?.ratings ?? []) exact.add(r.name);
    for (const p of e.players) all.add(p);
    if (e.transfer) all.add(e.transfer.player);
  }
  const map = new Map<string, string>();
  for (const short of all) {
    if (short.includes(" ") || exact.has(short)) continue;
    const full = [...all].filter((n) => n.includes(" ") && surname(n) === short);
    if (full.length === 1) map.set(short, full[0]);
  }
  return map;
}

const ourSide = (save: Save, e: SaveEvent) => (e.match?.homeTeam === save.clubName ? "home" : "away");

function matchesByPlayer(save: Save, events: SaveEvent[], alias: Map<string, string>): Map<string, PlayerMatch[]> {
  const out = new Map<string, PlayerMatch[]>();
  const push = (name: string, m: PlayerMatch) => out.set(name, [...(out.get(name) ?? []), m]);
  for (const event of [...events].sort((a, b) => a.date.localeCompare(b.date))) {
    if (event.type !== "match_result" || !event.match) continue;
    const o = matchOutcome(save, event)!;
    const base = { event, date: event.date, competition: event.match.competition, opponent: o.opponent, venue: o.venue, us: o.us, them: o.them, outcome: o.outcome };
    const side = ourSide(save, event);
    if (event.match.ratings?.length) {
      for (const r of event.match.ratings) {
        if (r.side === side) push(r.name, { ...base, rating: r.rating, minutes: r.minutes, goals: r.goals, assists: r.assists, potm: r.name === event.match.playerOfTheMatch });
      }
      continue;
    }
    // Logged by hand: only our goalscorers are known.
    const scorers = (event.match.scorers ?? []).map(goalName);
    for (const p of new Set(event.players)) {
      push(alias.get(p) ?? p, { ...base, rating: null, minutes: null, goals: scorers.filter((s) => s === p).length, assists: 0, potm: p === event.match.playerOfTheMatch });
    }
  }
  // Friendlies only count for a player who has nothing else.
  for (const [name, ms] of out) {
    const competitive = ms.filter((m) => !isFriendly(m.competition));
    if (competitive.length) out.set(name, competitive);
  }
  return out;
}

function totals(ms: PlayerMatch[]): PlayerTotals {
  return {
    apps: ms.length, goals: ms.reduce((a, m) => a + m.goals, 0), assists: ms.reduce((a, m) => a + m.assists, 0),
    potm: ms.filter((m) => m.potm).length, rating: mean(ms.map((m) => m.rating).filter((r): r is number => r != null)),
  };
}

export interface PlayerRow { name: string; status: PlayerStatus; position?: string; age?: number; season: PlayerTotals }

const seasonTotals = (save: Save, ms: PlayerMatch[], squad?: SquadPlayer): PlayerTotals =>
  // The game's own season totals are complete; the save only keeps details of the recent matches.
  squad?.season ? { ...squad.season } : totals(ms.filter((m) => m.date >= seasonStart(save.currentDate)));

function statusOf(save: Save, name: string, events: SaveEvent[], hasPlayed: boolean): PlayerStatus {
  const squad = save.importedFrom?.squad;
  if (squad) return squad.some((p) => p.name === name) ? "squad" : hasPlayed || events.some((e) => (e.type === "signing" || e.type === "sale") && e.transfer?.player === name) ? "left" : "linked";
  const moves = events.filter((e) => (e.type === "signing" || e.type === "sale") && e.transfer?.player === name).sort((a, b) => a.date.localeCompare(b.date));
  if (moves.length) return moves.at(-1)!.type === "sale" ? "left" : "squad";
  const rumour = events.find((e) => e.type === "transfer_rumour" && e.transfer?.player === name);
  return !hasPlayed && rumour?.transfer && rumour.transfer.fromClub !== save.clubName ? "linked" : "squad";
}

/** Everyone the save knows: the squad first by minutes on record, then players who left or were linked. */
export function playerIndex(save: Save, events: SaveEvent[]): PlayerRow[] {
  const alias = aliases(save, events);
  const played = matchesByPlayer(save, events, alias);
  const squad = new Map((save.importedFrom?.squad ?? []).map((p) => [p.name, p]));
  const names = new Set<string>([...squad.keys(), ...played.keys()]);
  const transfers = new Map<string, NonNullable<SaveEvent["transfer"]>>();
  for (const e of events) {
    if (e.type === "match_result" || e.type === "documentary") continue;
    if (e.transfer) { names.add(e.transfer.player); transfers.set(e.transfer.player, e.transfer); }
    else for (const p of e.players) names.add(alias.get(p) ?? p);
  }
  const order: Record<PlayerStatus, number> = { squad: 0, left: 1, linked: 2 };
  return [...names].filter(Boolean).map((name) => {
    const s = squad.get(name), t = transfers.get(name);
    return {
      name, status: statusOf(save, name, events, played.has(name)), age: s?.age ?? t?.age, position: s?.position ?? t?.position,
      season: seasonTotals(save, played.get(name) ?? [], s),
    };
  }).sort((a, b) => order[a.status] - order[b.status] || b.season.apps - a.season.apps || b.season.goals - a.season.goals || a.name.localeCompare(b.name));
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Stories about him: tagged with his name, or naming him in the text. */
export function articlesFor(name: string, events: SaveEvent[], articles: Article[], alias = new Map<string, string>()): Article[] {
  const names = [name, ...[...alias].filter(([, full]) => full === name).map(([short]) => short)];
  const byId = new Map(events.map((e) => [e.id, e]));
  const inText = (text: string, n: string) => new RegExp(`(?<![\\p{L}\\p{N}-])${escape(n)}(?![\\p{L}\\p{N}-])`, "u").test(text);
  return articles.filter((a) => {
    if (a.tags.some((t) => names.includes(t))) return true;
    const text = `${a.headline}\n${a.subheadline}\n${a.body}`;
    if (name.includes(" ") && inText(text, name)) return true;
    // One-word names ("Pedro") are ambiguous: the story's event has to involve him too.
    const e = a.eventId ? byId.get(a.eventId) : undefined;
    const involved = e && (e.players.some((p) => names.includes(p)) || e.match?.ratings?.some((r) => names.includes(r.name)));
    return Boolean(involved && names.some((n) => !n.includes(" ") && inText(text, n)));
  });
}

// A defeat reads winner first, as in the papers: "a 2-1 defeat".
const vs = (m: PlayerMatch) => `${m.outcome === "L" ? `${m.them}-${m.us}` : `${m.us}-${m.them}`} ${m.outcome === "W" ? "win" : m.outcome === "D" ? "draw" : "defeat"} ${m.venue === "H" ? "at home to" : "away at"} ${m.opponent}`;

function buildMoments(save: Save, events: SaveEvent[], name: string, ms: PlayerMatch[], squad: SquadPlayer | undefined, alias: Map<string, string>): PlayerMoment[] {
  const out: PlayerMoment[] = [];
  const mine = events.filter((e) => e.type !== "match_result" && e.type !== "documentary"
    && (e.transfer ? e.transfer.player === name : (alias.get(e.players[0]) ?? e.players[0]) === name)); // the first name is who it's about
  const signing = mine.find((e) => e.type === "signing");
  if (!signing && squad?.joined) out.push({ date: squad.joined, kind: "join", title: `Joins ${save.clubName}` });
  for (const e of mine) {
    if (e.type === "milestone") continue; // round-ups list half the squad
    const kind = e.type === "signing" ? "join" : e.transfer ? "transfer" : e.type === "injury" ? "injury" : "news";
    out.push({ date: e.date, kind, title: e.title, detail: e.description });
  }
  const rated = ms.filter((m) => m.rating != null);
  if (rated[0]) out.push({ date: rated[0].date, kind: "match", title: `First match on record: ${vs(rated[0])}`, detail: `Rated ${rated[0].rating!.toFixed(1)}.` });
  const goal = ms.find((m) => m.goals > 0);
  if (goal) out.push({ date: goal.date, kind: "goal", title: `First goal on record, in the ${vs(goal)}` });
  for (const m of ms) if (m.goals >= 3) out.push({ date: m.date, kind: "goal", title: `${m.goals === 3 ? "Hat-trick" : `${m.goals} goals`} in the ${vs(m)}` });
  if (rated.length >= 3) {
    const best = rated.reduce((a, b) => (b.rating! > a.rating! ? b : a));
    out.push({ date: best.date, kind: "match", title: `Best rating: ${best.rating!.toFixed(1)} in the ${vs(best)}`, detail: best.potm ? "Player of the match." : undefined });
  }
  // Trophies won in a season he played in.
  for (const e of events) {
    if (e.type === "trophy" && ms.some((m) => m.date <= e.date && m.date >= seasonStart(e.date))) out.push({ date: e.date, kind: "trophy", title: e.title });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** The last five ratings against the ones before: a player rising, dipping or holding his level. */
export function ratingTrend(ms: PlayerMatch[]): { recent: number; before: number; direction: "up" | "down" | "level" } | null {
  const rated = ms.map((m) => m.rating).filter((r): r is number => r != null);
  if (rated.length < 8) return null;
  const recent = mean(rated.slice(-5))!, before = mean(rated.slice(0, -5))!;
  return { recent, before, direction: recent - before >= 0.15 ? "up" : before - recent >= 0.15 ? "down" : "level" };
}

/** FM's position codes in words, from his first position: "AMR/STC" is an attacking midfielder. */
function roleOf(position?: string): string | null {
  const code = position?.split("/")[0].toUpperCase() ?? "";
  if (/^GK/.test(code)) return "goalkeeper";
  if (/^WB/.test(code)) return "wing-back";
  if (/^DM/.test(code)) return "defensive midfielder";
  if (/^AM/.test(code)) return "attacking midfielder";
  if (/^(ST|FC|CF)/.test(code)) return "striker";
  if (/^(CB|LB|RB|D)/.test(code)) return "defender";
  if (/^(CM|LM|RM|M)/.test(code)) return "midfielder";
  return null;
}

function writeStory(save: Save, p: Omit<PlayerProfile, "story" | "articles">, events: SaveEvent[]): string[] {
  const club = save.clubName, sur = surname(p.name);
  const paras: string[] = [];
  const signing = events.filter((e) => e.type === "signing" && e.transfer?.player === p.name).at(-1);
  const sale = events.filter((e) => e.type === "sale" && e.transfer?.player === p.name).at(-1);
  const intro: string[] = [];
  if (signing) intro.push(`${p.name} ${/loan/i.test(signing.transfer?.contract ?? "") ? "came to" : "signed for"} ${club} from ${signing.transfer!.fromClub} in ${monthYear(signing.date)}${/loan/i.test(signing.transfer?.contract ?? "") ? " on loan" : ""}.`);
  else if (p.squad?.joined) intro.push(`${p.name} has been at ${club} since ${monthYear(p.squad.joined)}.`);
  else if (p.status === "linked") intro.push(`${p.name} has been linked with ${club}, but has not played for them.`);
  else intro.push(`${p.name} ${p.status === "left" ? "played" : "plays"} for ${club}.`);
  const role = roleOf(p.position);
  if (p.age || role) intro.push(`He is ${p.age ? `a ${p.age}-year-old ${role ?? "player"}` : `a${/^a/.test(role!) ? "n" : ""} ${role}`}.`);
  if (sale) intro.push(`He left for ${sale.transfer!.toClub} in ${monthYear(sale.date)}.`);
  paras.push(intro.join(" "));

  const s = p.season;
  if (s.apps) {
    const did = [s.goals ? count(s.goals, "goal") : null, s.assists ? count(s.assists, "assist") : null].filter((x): x is string => Boolean(x));
    paras.push(`${p.status === "left" ? "In his last season on record he" : "This season he"} has made ${count(s.apps, "appearance")}${did.length ? `, with ${list(did)}` : ""}.${s.rating != null ? ` His average rating is ${s.rating.toFixed(2)}.` : ""}${s.potm ? ` He has been player of the match ${s.potm === 1 ? "once" : s.potm === 2 ? "twice" : `${num(s.potm)} times`}.` : ""}`);
  }
  const rated = p.matches.filter((m) => m.rating != null);
  if (rated.length >= 3) {
    const best = rated.reduce((a, b) => (b.rating! > a.rating! ? b : a));
    const worst = rated.reduce((a, b) => (b.rating! < a.rating! ? b : a));
    const g = best.goals ? `, when he scored ${count(best.goals, "goal")}` : "";
    paras.push(`The high point so far: a rating of ${best.rating!.toFixed(1)} in the ${vs(best)} on ${dayMonth(best.date)}${g}. The low point was a ${worst.rating!.toFixed(1)} in the ${vs(worst)}.`);
  }
  const t = ratingTrend(p.matches);
  if (t) paras.push(t.direction === "up" ? `${sur} is on the rise. His last five matches average ${t.recent.toFixed(2)}, up from ${t.before.toFixed(2)} before that.`
    : t.direction === "down" ? `His level has dropped. The last five matches average ${t.recent.toFixed(2)}, down from ${t.before.toFixed(2)} before that.`
    : `${sur} is a model of consistency: ${t.recent.toFixed(2)} over the last five matches, ${t.before.toFixed(2)} before that.`);
  const injuries = p.moments.filter((m) => m.kind === "injury");
  const rumour = p.moments.filter((m) => m.kind === "transfer" && m.title !== sale?.title).at(-1);
  const news = p.moments.filter((m) => m.kind === "news").at(-1);
  const off = [
    injuries.length ? `He has had ${count(injuries.length, "injury", "injuries")} on record, the last in ${monthYear(injuries.at(-1)!.date)}.` : null,
    news ? `${news.title}, ${monthYear(news.date)}.` : null,
    rumour ? `On the transfer front: ${rumour.title} (${monthYear(rumour.date)}).` : null,
  ].filter(Boolean);
  if (off.length) paras.push(off.join(" "));
  const trophies = p.moments.filter((m) => m.kind === "trophy");
  if (trophies.length) paras.push(`Honours: ${list(trophies.map((m) => `${m.title} (${monthYear(m.date)})`))}.`);
  return paras;
}

export function buildPlayerProfile(save: Save, events: SaveEvent[], articles: Article[], name: string): PlayerProfile | null {
  const row = playerIndex(save, events).find((r) => r.name === name);
  if (!row) return null;
  const alias = aliases(save, events);
  const matches = matchesByPlayer(save, events, alias).get(name) ?? [];
  const squad = save.importedFrom?.squad?.find((p) => p.name === name);
  const base = {
    name, status: row.status, squad, age: row.age, position: row.position, matches,
    season: row.season, career: totals(matches), moments: buildMoments(save, events, name, matches, squad, alias),
  };
  return { ...base, story: writeStory(save, base, events), articles: articlesFor(name, events, articles, alias) };
}

/** The profile as plain facts, for the AI brief of a player feature. */
export function playerFacts(save: Save, p: PlayerProfile): string[] {
  return [
    `Player: ${p.name}${p.age ? `, ${p.age}` : ""}${p.position ? `, ${p.position}` : ""}. Club: ${save.clubName}. Status: ${p.status === "squad" ? "in the squad" : p.status === "left" ? "has left the club" : "linked with the club"}.`,
    ...p.story,
    ...p.moments.slice(-12).map((m) => `${m.date}: ${m.title}${m.detail ? `. ${m.detail}` : ""}`),
    ...p.matches.slice(-8).map((m) => `${m.date}, ${m.competition}: ${vs(m)}${m.rating != null ? `, rated ${m.rating.toFixed(1)}` : ""}${m.goals ? `, ${count(m.goals, "goal")}` : ""}${m.assists ? `, ${count(m.assists, "assist")}` : ""}.`),
  ].map((l) => l.slice(0, 900));
}

export const playerHref = (name: string) => `/players/${encodeURIComponent(name)}`;
