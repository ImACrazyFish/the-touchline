import type { Save, SaveEvent } from "./types";

export function money(n: number) {
  if (n >= 1_000_000) return `€${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}m`;
  if (n >= 1_000) return `€${Math.round(n / 1_000)}k`;
  return `€${n}`;
}

export function date(iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", opts);
}

export function shortDate(iso: string) {
  return date(iso, { day: "numeric", month: "short" });
}

export type Outcome = "W" | "D" | "L";

export function matchOutcome(save: Save, e: SaveEvent): { outcome: Outcome; us: number; them: number; opponent: string; venue: "H" | "A" } | null {
  if (!e.match) return null;
  const home = e.match.homeTeam === save.clubName;
  const us = home ? e.match.homeScore : e.match.awayScore;
  const them = home ? e.match.awayScore : e.match.homeScore;
  return {
    outcome: us > them ? "W" : us < them ? "L" : "D",
    us, them,
    opponent: home ? e.match.awayTeam : e.match.homeTeam,
    venue: home ? "H" : "A",
  };
}

export const outcomeClass: Record<Outcome, string> = {
  W: "bg-win/15 text-win border-win/40",
  D: "bg-draw/10 text-draw border-draw/40",
  L: "bg-loss/10 text-loss border-loss/40",
};

export function readingTime(body: string) {
  return Math.max(1, Math.round(body.split(/\s+/).length / 220));
}
