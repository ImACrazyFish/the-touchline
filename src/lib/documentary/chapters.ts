import { buildYearReview, reviewDate, reviewFacts, seasonLabel, seasonYearOf, seasonsWithMatches } from "../review/year-review";
import { PAPER_NAME } from "../newspaper/edition";
import type { Article, Save, SaveEvent, SaveEventInput } from "../types";

// The Career Documentary: the save's history cut into chapters, like episodes of a
// football documentary. Each season has three acts; a prologue covers anything before
// the first ball is kicked. Chapters are pure plans over the event history; writing one
// files an article that hangs off a "documentary" event, like the Year in Review does.

export const ACTS = [
  { act: 1, name: "Act I", span: "The opening", from: "07-01", to: "10-31" },
  { act: 2, name: "Act II", span: "Winter", from: "11-01", to: "01-31" },
  { act: 3, name: "Act III", span: "The run-in", from: "02-01", to: "06-30" },
] as const;

export interface ChapterPlan {
  key: string; // externalKey of the chapter's event: doc:2027:2 or doc:prologue
  year: number | null; // season's first year, null for the prologue
  act: 0 | 1 | 2 | 3;
  label: string; // "2027/28 · Act II: Winter"
  from: string;
  to: string;
  events: SaveEvent[]; // oldest first, story events only
  record: { played: number; won: number; drawn: number; lost: number; gf: number; ga: number };
  turningPoints: SaveEvent[]; // the moments the chapter is built around
  scorers: { name: string; goals: number }[];
  started: boolean; // the save has reached this chapter
  complete: boolean; // the save has moved past it
}

/** Documentary chapters and league newspaper pieces have pages of their own: they stay out of the news feed. */
export const isChapterArticle = (a: Pick<Article, "tags" | "publication">) => a.publication === "The Touchline Films" || a.publication === PAPER_NAME || a.tags.includes("Documentary");

/** Events that are part of the story (not reviews, chapters or other write-ups). */
export const storyEvents = (events: SaveEvent[]) =>
  events.filter((e) => e.type !== "documentary" && !e.externalKey?.startsWith("review:"));

export const chapterKey = (year: number | null, act: number) => (year === null ? "doc:prologue" : `doc:${year}:${act}`);

function actRange(year: number, act: 1 | 2 | 3) {
  const a = ACTS[act - 1];
  const fromYear = act === 1 || (act === 2 && a.from >= "07") ? year : year + 1;
  const toYear = act === 1 ? year : act === 2 ? year + 1 : year + 1;
  return { from: `${fromYear}-${a.from}`, to: `${toYear}-${a.to}` };
}

function resultOf(save: Save, e: SaveEvent) {
  const m = e.match!;
  const home = m.homeTeam === save.clubName;
  const us = home ? m.homeScore : m.awayScore;
  const them = home ? m.awayScore : m.homeScore;
  return { us, them, outcome: us > them ? "W" : us < them ? "L" : "D" } as const;
}

function plan(save: Save, all: SaveEvent[], key: string, year: number | null, act: 0 | 1 | 2 | 3, label: string, from: string, to: string): ChapterPlan {
  const events = all.filter((e) => e.date >= from && e.date <= to).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const record = { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0 };
  const goals = new Map<string, number>();
  for (const e of events) {
    if (e.type !== "match_result" || !e.match) continue;
    const r = resultOf(save, e);
    record.played++; record.gf += r.us; record.ga += r.them;
    if (r.outcome === "W") record.won++; else if (r.outcome === "D") record.drawn++; else record.lost++;
    const home = e.match.homeTeam === save.clubName;
    const ours = e.match.ratings?.filter((p) => p.side === (home ? "home" : "away") && p.goals > 0);
    if (ours?.length) for (const p of ours) goals.set(p.name, (goals.get(p.name) ?? 0) + p.goals);
    else if (r.us > 0) for (const s of e.match.scorers ?? []) { const n = s.replace(/\s+\d.*$/, "").trim(); if (n) goals.set(n, (goals.get(n) ?? 0) + 1); }
  }
  // Turning points: big storylines, derbies, the widest margins.
  const weight = (e: SaveEvent) => {
    let w = e.importance * 3;
    if (e.match) {
      const r = resultOf(save, e);
      w += Math.abs(r.us - r.them) + (save.rivals.includes(e.clubs[0] ?? "") ? 4 : 0);
    }
    if (["signing", "sale", "trophy", "promotion", "relegation", "manager_sacked", "appointment", "player_unhappy"].includes(e.type)) w += 3;
    return w;
  };
  const turningPoints = [...events].sort((a, b) => weight(b) - weight(a)).slice(0, 6).sort((a, b) => a.date.localeCompare(b.date));
  return {
    key, year, act, label, from, to, events, record, turningPoints,
    scorers: [...goals.entries()].map(([name, g]) => ({ name, goals: g })).sort((a, b) => b.goals - a.goals).slice(0, 4),
    started: save.currentDate >= from && events.length > 0,
    complete: save.currentDate > to,
  };
}

/** Every chapter the save has reached, oldest first. */
export function chapterPlans(save: Save, events: SaveEvent[]): ChapterPlan[] {
  const all = storyEvents(events);
  if (!all.length) return [];
  const years = new Set<number>([...seasonsWithMatches(all), ...all.map((e) => seasonYearOf(e.date))]);
  const sorted = [...years].sort((a, b) => a - b);
  const plans: ChapterPlan[] = [];
  const firstMatch = all.filter((e) => e.type === "match_result").map((e) => e.date).sort()[0];
  if (firstMatch) {
    const before = all.filter((e) => e.date < firstMatch);
    if (before.length) {
      const from = before.map((e) => e.date).sort()[0];
      const p = plan(save, all, chapterKey(null, 0), null, 0, "Prologue: The arrival", from, firstMatch);
      p.events = p.events.filter((e) => e.date < firstMatch);
      p.record = { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0 };
      p.turningPoints = p.turningPoints.filter((e) => e.date < firstMatch);
      p.scorers = [];
      plans.push(p);
    }
  }
  for (const y of sorted) {
    for (const a of ACTS) {
      const { from, to } = actRange(y, a.act);
      // Everything before the first match belongs to the prologue.
      const start = firstMatch && plans[0]?.act === 0 && firstMatch > from ? firstMatch : from;
      if (start > to) continue;
      const p = plan(save, all, chapterKey(y, a.act), y, a.act, `${seasonLabel(y)} · ${a.name}: ${a.span}`, start, to);
      if (p.events.length) plans.push(p);
    }
  }
  return plans;
}

export function chapterEventFor(events: SaveEvent[], key: string) {
  return events.find((e) => e.type === "documentary" && e.externalKey === key);
}

/** The written chapter (article) for a plan, if any. */
export function chapterArticle(events: SaveEvent[], articles: Article[], key: string) {
  const ev = chapterEventFor(events, key);
  return ev ? articles.find((a) => a.eventId === ev.id) : undefined;
}

const line = (save: Save, e: SaveEvent) => {
  if (e.match) {
    const r = resultOf(save, e);
    return `${e.date}: ${e.title} (${e.match.competition})${e.match.scorers?.length && r.us ? `, scorers ${e.match.scorers.join(", ")}` : ""}${e.match.playerOfTheMatch ? `, player of the match ${e.match.playerOfTheMatch}` : ""}`;
  }
  return `${e.date}: ${e.title}${e.description ? `. ${e.description.slice(0, 280)}` : ""}`;
};

/** The chapter as plain facts: the AI brief and the description of its event. */
export function chapterFacts(save: Save, p: ChapterPlan, events: SaveEvent[]): string[] {
  const rec = p.record;
  const lines = [
    `CHAPTER: ${p.label} (${p.from} to ${p.complete ? p.to : save.currentDate}). Club: ${save.clubName}, manager ${save.managerName}.`,
    rec.played ? `Results in this chapter: played ${rec.played}, won ${rec.won}, drew ${rec.drawn}, lost ${rec.lost}, scored ${rec.gf}, conceded ${rec.ga}.` : "No matches in this chapter.",
    p.scorers.length ? `Goals in this chapter: ${p.scorers.map((s) => `${s.name} ${s.goals}`).join(", ")}.` : "",
    `TURNING POINTS: ${p.turningPoints.map((e) => line(save, e)).join(" | ")}`,
    `EVERYTHING THAT HAPPENED (oldest first): ${p.events.slice(0, 60).map((e) => line(save, e)).join(" | ")}`,
  ];
  // Reuse the Year in Review for the season's final chapter.
  if (p.act === 3 && p.year !== null && save.currentDate >= reviewDate(p.year)) {
    const review = buildYearReview(save, storyEvents(events), p.year);
    if (review.record.played) lines.push(`HOW THE SEASON ENDED (Year in Review): ${reviewFacts(save, review).slice(0, 8).join(" ")}`);
  }
  return lines.filter(Boolean);
}

export function chapterEventInput(save: Save, p: ChapterPlan): SaveEventInput {
  const rec = p.record;
  return {
    type: "documentary",
    title: `Documentary · ${p.label}`,
    description: rec.played ? `${rec.won}W ${rec.drawn}D ${rec.lost}L, ${rec.gf}-${rec.ga}` : undefined,
    date: p.complete ? p.to : save.currentDate,
    players: p.scorers.map((s) => s.name),
    clubs: [],
    importance: 1,
    externalKey: p.key,
  };
}

/** Earlier written chapters, oldest first, for continuity ("previously on..."). */
export function previousChapters(plans: ChapterPlan[], events: SaveEvent[], articles: Article[], before: string) {
  return plans
    .filter((p) => p.from < before)
    .map((p) => ({ label: p.label, a: chapterArticle(events, articles, p.key) }))
    .filter((x): x is { label: string; a: Article } => Boolean(x.a))
    .map((x) => ({ label: x.label, title: x.a.headline, logline: x.a.subheadline }));
}

/** A different take each time a chapter is rewritten. */
export const rewriteVariant = () => 1 + Math.floor(Math.random() * 7);
