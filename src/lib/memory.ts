import { rivalryStoryline } from "./rivalry";
import { recentText, storyThreads } from "./ai/story-craft";
import { describeNext, eventInsights, nextMatch, type Fact, type UpcomingMatch } from "./stats-desk";
import type { Article, Save, SaveEvent } from "./types";

// The "memory" of a save: picks the earlier events that matter for a new story,
// and detects storylines (form, streaks, derby results, unresolved player issues).
// Pure functions so they run the same in the browser (demo mode) and on the server.

export interface StoryContext {
  form: string; // e.g. "WWDWW"
  streak: string | null; // human readable, e.g. "unbeaten in 10 league matches"
  storylines: string[];
  relevantEvents: SaveEvent[];
  /** Stats-desk comparisons with earlier matches and the season so far. */
  insights?: string[];
  /** The same comparisons with their kind, for the template writer. */
  facts?: Fact[];
  /** The next match after this event, e.g. "a trip to Ajax in the Eredivisie on Saturday 14 December". */
  next?: string | null;
  /** What earlier stories invented (quotes, scenes), so new ones can continue it. */
  threads?: string[];
  /** The text of the latest stories, for the built-in writer: lines it should not repeat. */
  recent?: string;
}

export interface ContextExtras {
  /** Upcoming fixtures, for the "what's next" line. */
  upcoming?: UpcomingMatch[];
  /** Events dated after the incoming one (later results), also for "what's next". */
  later?: SaveEvent[];
  /** Written documentary chapters, oldest first: the long-term memory of the save. */
  chapters?: { label: string; title: string; logline: string }[];
  /** Stories already published, to pick up quotes and threads from. */
  articles?: Article[];
}

function resultFor(save: Save, e: SaveEvent): "W" | "D" | "L" | null {
  if (!e.match) return null;
  const home = e.match.homeTeam === save.clubName;
  const us = home ? e.match.homeScore : e.match.awayScore;
  const them = home ? e.match.awayScore : e.match.homeScore;
  return us > them ? "W" : us < them ? "L" : "D";
}

export function recentForm(save: Save, events: SaveEvent[], n = 5): string {
  return byDateDesc(events)
    .filter((e) => e.type === "match_result")
    .slice(0, n)
    .map((e) => resultFor(save, e) ?? "")
    .reverse()
    .join("");
}

function byDateDesc(events: SaveEvent[]) {
  return [...events].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

export function currentStreak(save: Save, events: SaveEvent[]): string | null {
  const results = byDateDesc(events)
    .filter((e) => e.type === "match_result")
    .map((e) => resultFor(save, e));
  if (results.length < 3) return null;
  let wins = 0;
  for (const r of results) { if (r === "W") wins++; else break; }
  if (wins >= 3) return `${wins} wins in a row`;
  let unbeaten = 0;
  for (const r of results) { if (r !== "L") unbeaten++; else break; }
  if (unbeaten >= 5) return `unbeaten in ${unbeaten} matches`;
  let losses = 0;
  for (const r of results) { if (r === "L") losses++; else break; }
  if (losses >= 2) return `${losses} defeats in a row`;
  let winless = 0;
  for (const r of results) { if (r !== "W") winless++; else break; }
  if (winless >= 4) return `without a win in ${winless} matches`;
  return null;
}

/**
 * Score every earlier event for relevance to the new one and return the best.
 * Signals: shared players, shared clubs (incl. rivals), importance, recency,
 * and "open storylines" like an unhappy player or an injury.
 * Returned most relevant first.
 */
export function relevantEvents(save: Save, history: SaveEvent[], incoming: Partial<SaveEvent>, limit = 8): SaveEvent[] {
  // Match on full name or surname, so "Varga 67'" in a match links to "Mateo Varga" elsewhere.
  const surname = (p: string) => p.trim().toLowerCase().split(/\s+/).at(-1) ?? "";
  const players = new Set((incoming.players ?? []).map(surname));
  const clubs = new Set((incoming.clubs ?? []).map((c) => c.toLowerCase()));
  const now = incoming.date ? Date.parse(incoming.date) : Date.now();

  const scored = history
    .filter((e) => e.id !== incoming.id)
    .map((e) => {
      let score = e.importance * 2;
      for (const p of e.players) if (players.has(surname(p))) score += 6;
      for (const c of e.clubs) {
        if (clubs.has(c.toLowerCase())) score += 5;
        if (save.rivals.includes(c)) score += 1;
      }
      if (e.type === "player_unhappy" || e.type === "contract_dispute" || e.type === "dressing_room") score += 2;
      if (incoming.type === e.type) score += 1;
      const days = Math.max(0, (now - Date.parse(e.date)) / 86_400_000);
      score += Math.max(0, 4 - days / 30); // fresher events score higher
      return { e, score };
    })
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map((s) => s.e); // most relevant first
}

export function buildStoryContext(save: Save, rawHistory: SaveEvent[], incoming: Partial<SaveEvent>, extras: ContextExtras = {}): StoryContext {
  // Documentary chapters are write-ups, not things that happened.
  const history = rawHistory.filter((e) => e.type !== "documentary");
  const storylines: string[] = [];
  const chapter = extras.chapters?.at(-1);
  if (chapter) storylines.push(`Previously in the documentary (${chapter.label}): "${chapter.title}". ${chapter.logline}`);
  const form = recentForm(save, history);
  const streak = currentStreak(save, history);
  if (streak) storylines.push(`${save.clubName} ${/^\d/.test(streak) ? "have" : "are"} ${streak}.`);

  for (const rival of save.rivals) {
    const last = byDateDesc(history).find((e) => e.type === "match_result" && e.clubs.includes(rival));
    if (last) {
      const r = resultFor(save, last);
      storylines.push(
        `Previous meeting with rivals ${rival}: ${last.title}${r === "L" ? ", a painful derby defeat supporters have not forgotten" : r === "W" ? ", bragging rights secured" : ""}.`,
      );
    }
  }

  const unhappy = history.filter((e) => e.type === "player_unhappy" || e.type === "contract_dispute");
  // A rival involved in this event: how heated is it, all told?
  const date = incoming.date ?? save.currentDate;
  for (const rival of save.rivals.filter((r) => (incoming.clubs ?? []).some((c) => c.toLowerCase() === r.toLowerCase()))) {
    const line = rivalryStoryline(save, history, rival, date);
    if (line) storylines.push(line);
  }

  for (const u of unhappy) storylines.push(`Unresolved since ${monthName(u.date)}: ${u.title}.`);

  const played = history.some((e) => e.type === "match_result");
  // No table talk before a ball is kicked.
  if (played && save.leaguePosition <= 3) storylines.push(`Currently ${ordinal(save.leaguePosition)} in the ${save.league}, title talk is growing.`);
  else if (played && save.leaguePosition >= save.leagueSize - 2) storylines.push(`Currently ${ordinal(save.leaguePosition)}, in the relegation zone.`);

  const full = incoming.type && incoming.date ? (incoming as SaveEvent) : null;
  const facts = full ? eventInsights(save, history, { ...full, players: full.players ?? [], clubs: full.clubs ?? [], createdAt: full.createdAt ?? "" }) : [];
  const insights = facts.map((f) => f.text);
  const next = incoming.date ? describeNext(nextMatch(save, incoming.date, extras.later ?? [], extras.upcoming ?? [])) : null;
  const threads = storyThreads(save, extras.articles ?? [], incoming);
  return { form, streak, storylines, relevantEvents: relevantEvents(save, history, incoming), insights, facts, next, threads, recent: recentText(extras.articles ?? [], incoming.date) };
}

export function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function monthName(iso: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long" });
}
