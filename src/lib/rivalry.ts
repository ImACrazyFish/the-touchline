import { seasonLabel, seasonYearOf } from "./review/year-review";
import type { Save, SaveEvent } from "./types";

// Rivalry tracking: everything the save's history says about one rival, and a "heat"
// score for how intense the rivalry is right now. Pure functions, like memory.ts.

export interface RivalMeeting {
  event: SaveEvent;
  date: string;
  competition: string;
  venue: "H" | "A";
  us: number;
  them: number;
  outcome: "W" | "D" | "L";
  redCards: number;
}

export interface RivalMoment {
  date: string;
  kind: "meeting" | "transfer" | "press" | "story";
  title: string;
  eventId: string;
}

export type Heat = "Simmering" | "Heated" | "Boiling" | "Explosive";

export interface RivalryReport {
  rival: string;
  /** FM's rivalry level (1-5ish), when the save was imported. */
  fmLevel: number | null;
  meetings: RivalMeeting[]; // oldest first
  record: { played: number; won: number; drawn: number; lost: number; gf: number; ga: number };
  bySeason: { label: string; won: number; drawn: number; lost: number }[];
  last: RivalMeeting | null;
  run: string | null; // e.g. "won the last 3 meetings"
  biggestWin: RivalMeeting | null;
  heaviestDefeat: RivalMeeting | null;
  transfers: SaveEvent[];
  moments: RivalMoment[]; // newest first
  heat: number; // 0-100
  heatLabel: Heat;
  heatReasons: string[];
}

const norm = (s: string) => s.trim().toLowerCase();

export function meetingsWith(save: Save, events: SaveEvent[], rival: string): RivalMeeting[] {
  const r = norm(rival);
  return events
    .filter((e) => e.type === "match_result" && e.match && (norm(e.match.homeTeam) === r || norm(e.match.awayTeam) === r))
    .map((e) => {
      const m = e.match!;
      const home = m.homeTeam === save.clubName;
      const us = home ? m.homeScore : m.awayScore;
      const them = home ? m.awayScore : m.homeScore;
      const reds = (m.redCards?.length ?? 0) + (m.stats ? (m.stats.home?.red ?? 0) + (m.stats.away?.red ?? 0) : 0);
      return {
        event: e, date: e.date, competition: m.competition, venue: home ? "H" : "A", us, them,
        outcome: us > them ? "W" : us < them ? "L" : "D", redCards: reds,
      } as RivalMeeting;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

function runText(ms: RivalMeeting[]): string | null {
  if (ms.length < 2) return null;
  const rev = [...ms].reverse();
  const count = (pred: (m: RivalMeeting) => boolean) => { let n = 0; for (const m of rev) { if (pred(m)) n++; else break; } return n; };
  const w = count((m) => m.outcome === "W"); if (w >= 2) return `won the last ${w} meetings`;
  const l = count((m) => m.outcome === "L"); if (l >= 2) return `lost the last ${l} meetings`;
  const u = count((m) => m.outcome !== "L"); if (u >= 3) return `unbeaten in the last ${u} meetings`;
  const wl = count((m) => m.outcome !== "W"); if (wl >= 3) return `without a win in the last ${wl} meetings`;
  return null;
}

export function rivalryReport(save: Save, events: SaveEvent[], rival: string, today = save.currentDate): RivalryReport {
  const r = norm(rival);
  const meetings = meetingsWith(save, events, rival);
  const record = { played: meetings.length, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0 };
  const seasons = new Map<number, { won: number; drawn: number; lost: number }>();
  for (const m of meetings) {
    record.gf += m.us; record.ga += m.them;
    const k = m.outcome === "W" ? "won" : m.outcome === "D" ? "drawn" : "lost";
    record[k]++;
    const y = seasonYearOf(m.date);
    const s = seasons.get(y) ?? { won: 0, drawn: 0, lost: 0 };
    s[k]++; seasons.set(y, s);
  }
  const byMargin = [...meetings].sort((a, b) => (b.us - b.them) - (a.us - a.them));
  const biggestWin = byMargin[0] && byMargin[0].outcome === "W" ? byMargin[0] : null;
  const worst = byMargin.at(-1);
  const heaviestDefeat = worst && worst.outcome === "L" ? worst : null;

  const transfers = events.filter((e) => e.transfer && (norm(e.transfer.fromClub) === r || norm(e.transfer.toClub) === r));
  const press = events.filter((e) => e.type === "press_conference" && `${e.title} ${e.description ?? ""}`.toLowerCase().includes(r));
  const stories = events.filter((e) => e.type !== "match_result" && !e.transfer && e.type !== "press_conference" && e.type !== "documentary" && e.clubs.some((c) => norm(c) === r));

  const moments: RivalMoment[] = [
    ...meetings.map((m) => ({ date: m.date, kind: "meeting" as const, title: m.event.title, eventId: m.event.id })),
    ...transfers.map((e) => ({ date: e.date, kind: "transfer" as const, title: e.title, eventId: e.id })),
    ...press.map((e) => ({ date: e.date, kind: "press" as const, title: e.title, eventId: e.id })),
    ...stories.map((e) => ({ date: e.date, kind: "story" as const, title: e.title, eventId: e.id })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  // Heat: FM's level sets the baseline, recent history turns it up.
  const fm = save.rivalDetails?.find((d) => norm(d.name) === r);
  const fmLevel = fm ? fm.level || fm.intensity || null : null;
  const reasons: string[] = [];
  let heat = fmLevel ? Math.min(40, fmLevel * 8) : 20;
  if (fmLevel) reasons.push(`FM rates this rivalry ${fmLevel >= 4 ? "fierce" : fmLevel >= 3 ? "strong" : "modest"}`);
  const daysAgo = (d: string) => (Date.parse(today) - Date.parse(d)) / 86_400_000;
  const recent = meetings.filter((m) => daysAgo(m.date) <= 365);
  if (recent.length) { heat += Math.min(24, recent.length * 8); reasons.push(`${recent.length} meeting${recent.length > 1 ? "s" : ""} in the last year`); }
  const close = recent.filter((m) => Math.abs(m.us - m.them) <= 1).length;
  if (close) { heat += close * 4; reasons.push(`${close} decided by a goal or less`); }
  const reds = meetings.reduce((n, m) => n + m.redCards, 0);
  if (reds) { heat += Math.min(18, reds * 6); reasons.push(`${reds} red card${reds > 1 ? "s" : ""} in derbies`); }
  if (transfers.length) { heat += Math.min(16, transfers.length * 8); reasons.push(`${transfers.length} transfer story${transfers.length > 1 ? "s" : ""} between the clubs`); }
  if (press.length) { heat += Math.min(10, press.length * 5); reasons.push("words exchanged in the press room"); }
  const last = meetings.at(-1) ?? null;
  if (last && last.outcome === "L" && daysAgo(last.date) <= 200) { heat += 10; reasons.push("the last meeting still hurts"); }
  heat = Math.max(0, Math.min(100, Math.round(heat)));
  const heatLabel: Heat = heat >= 80 ? "Explosive" : heat >= 55 ? "Boiling" : heat >= 30 ? "Heated" : "Simmering";

  return {
    rival, fmLevel, meetings, record,
    bySeason: [...seasons.entries()].sort((a, b) => a[0] - b[0]).map(([y, s]) => ({ label: seasonLabel(y), ...s })),
    last, run: runText(meetings), biggestWin, heaviestDefeat, transfers, moments, heat, heatLabel, heatReasons: reasons,
  };
}

const score = (m: RivalMeeting) => `${m.us}-${m.them} ${m.venue === "H" ? "at home" : "away"} (${m.competition}, ${m.date})`;

/** The rivalry as plain facts, for the AI brief and the template writer. */
export function rivalryFacts(save: Save, r: RivalryReport): string[] {
  const rec = r.record;
  return [
    `RIVALRY: ${save.clubName} vs ${r.rival}. Heat right now: ${r.heatLabel} (${r.heat}/100)${r.heatReasons.length ? `, because of ${r.heatReasons.join(", ")}` : ""}.`,
    rec.played ? `Head to head in this save: played ${rec.played}, ${save.clubName} won ${rec.won}, drew ${rec.drawn}, lost ${rec.lost}, goals ${rec.gf}-${rec.ga}.` : `The clubs have not met yet in this save.`,
    r.run ? `${save.clubName} have ${r.run}.` : null,
    r.last ? `Last meeting: ${score(r.last)}${r.last.event.match?.scorers?.length ? `, scorers ${r.last.event.match.scorers.join(", ")}` : ""}.` : null,
    r.biggestWin ? `Biggest win over them: ${score(r.biggestWin)}.` : null,
    r.heaviestDefeat ? `Heaviest defeat to them: ${score(r.heaviestDefeat)}.` : null,
    r.bySeason.length > 1 ? `By season: ${r.bySeason.map((s) => `${s.label} W${s.won} D${s.drawn} L${s.lost}`).join("; ")}.` : null,
    r.transfers.length ? `Transfers between the clubs: ${r.transfers.map((t) => `${t.date} ${t.title}`).join("; ")}.` : null,
    ...r.moments.filter((m) => m.kind === "press").slice(0, 2).map((m) => `Press room: ${m.title} (${m.date}).`),
  ].filter((l): l is string => Boolean(l));
}

/** A one-line storyline for memory.ts when an event involves a rival. */
export function rivalryStoryline(save: Save, history: SaveEvent[], rival: string, date: string): string | null {
  const r = rivalryReport(save, history, rival, date);
  if (!r.record.played && !r.transfers.length) return null;
  const rec = r.record;
  return `The rivalry with ${rival} is ${r.heatLabel.toLowerCase()}: ${rec.played ? `${rec.won}W ${rec.drawn}D ${rec.lost}L in ${rec.played} meeting${rec.played > 1 ? "s" : ""}` : "no meetings yet"}${r.run ? `, ${save.clubName} have ${r.run}` : ""}${r.transfers.length ? `, ${r.transfers.length} transfer story${r.transfers.length > 1 ? "s" : ""} between the clubs` : ""}.`;
}
