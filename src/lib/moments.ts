import { matchOutcome } from "./format";
import { num, ordinal } from "./stats-desk";
import type { LeagueRow, Save, SaveEvent, SaveEventInput } from "./types";

// Headline moments: the results and season outcomes that deserve more than a match report.
// Titles, relegation and cup wins become their own events (so the Year in Review and the
// documentary see them too); big wins and shock wins get an extra feature on the match itself.
// Pure functions, run the same in the browser and on the server.

export type SpecialKind = "big_win" | "upset" | "title" | "relegation" | "cup_win";

export interface Special {
  kind: SpecialKind;
  /** One or two plain sentences of fact for the writer. */
  note: string;
}

/** Matches a double round-robin league plays, unless the table shows more already. */
function seasonLength(table: LeagueRow[]) {
  return Math.max(2 * (table.length - 1), ...table.map((r) => r.played));
}

const sortTable = (t: LeagueRow[]) => [...t].sort((a, b) => b.points - a.points || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf);

export interface LeagueFinish {
  kind: "title" | "relegation";
  /** Mathematically certain with games to spare, or the season is over. */
  remaining: number;
  description: string;
}

/** Has the league been won, or relegation confirmed? Only when it can no longer change. */
export function leagueFinish(save: Pick<Save, "clubName" | "league">, table: LeagueRow[]): LeagueFinish | null {
  if (table.length < 6) return null;
  const rows = sortTable(table);
  const games = seasonLength(rows);
  const left = (r: LeagueRow) => Math.max(0, games - r.played);
  const pos = rows.findIndex((r) => r.club === save.clubName);
  if (pos < 0) return null;
  const us = rows[pos];
  const record = `They won ${us.won}, drew ${us.drawn} and lost ${us.lost} of their ${us.played} matches for ${us.points} points, scoring ${us.gf} and conceding ${us.ga}.`;
  const remaining = left(us);

  if (pos === 0 && rows.slice(1).every((r) => r.points + 3 * left(r) < us.points)) {
    const second = rows[1];
    const gap = us.points - second.points;
    return {
      kind: "title",
      remaining,
      description: `${save.clubName} are ${save.league} champions${remaining ? ` with ${num(remaining)} ${remaining === 1 ? "match" : "matches"} to spare` : ""}. ${record} ${remaining ? "They are" : "They finished"} ${num(gap)} ${gap === 1 ? "point" : "points"} clear of ${second.club}.`,
    };
  }

  const spots = rows.length >= 20 ? 3 : 2;
  const safe = rows[rows.length - spots - 1]; // the lowest place that stays up
  if (pos >= rows.length - spots && us.points + 3 * remaining < safe.points) {
    return {
      kind: "relegation",
      remaining,
      description: `${save.clubName} have been relegated from the ${save.league}${remaining ? ` with ${num(remaining)} ${remaining === 1 ? "match" : "matches"} still to play` : ""}. They are ${ordinal(pos + 1)} of ${rows.length}. ${record} ${safe.club}, in the last safe place, have ${safe.points} points.`,
    };
  }
  return null;
}

/** Title or relegation as an event, dated at our last league match before the game date. */
export function leagueFinishEvent(save: Pick<Save, "clubName" | "league" | "season">, table: LeagueRow[], lastLeagueMatch: string | null): SaveEventInput | null {
  const f = leagueFinish(save, table);
  if (!f || !lastLeagueMatch) return null;
  return f.kind === "title"
    ? {
      type: "trophy", title: `${save.clubName} crowned ${save.league} champions`, description: f.description,
      date: lastLeagueMatch, players: [], clubs: [], importance: 3, externalKey: `fm:title:${save.season}:${save.league}`,
    }
    : {
      type: "relegation", title: `${save.clubName} relegated from the ${save.league}`, description: f.description,
      date: lastLeagueMatch, players: [], clubs: [], importance: 3, externalKey: `fm:relegated:${save.season}:${save.league}`,
    };
}

/** The event key that records a final's shootout: a trophy, or a final lost on penalties. */
export function shootoutKey(competition: string, date: string, won: boolean) {
  return won ? `fm:cup:${competition}:${date}` : `fm:cup-final-lost:${competition}:${date}`;
}

/** Level cup finals whose shootout winner nobody has recorded yet (the save doesn't store it). */
export function unsettledFinals(save: Pick<Save, "clubName" | "league">, events: SaveEvent[]): SaveEvent[] {
  const keys = new Set(events.map((e) => e.externalKey).filter(Boolean));
  return events.filter((e) => {
    const m = e.match;
    if (e.type !== "match_result" || !m || m.homeScore !== m.awayScore || m.competition === save.league) return false;
    if (m.penalties === "won" || m.penalties === "lost") return false;
    // Older imports carry the round only in the description ("Welsh Cup final.").
    const isFinal = m.round === "final" || /(?<!semi-|quarter-)final\./.test(e.description ?? "");
    if (!isFinal) return false;
    // A two-legged final's level first leg isn't a shootout: the later leg decides.
    const later = events.some((x) => x.id !== e.id && x.type === "match_result" && x.match?.competition === m.competition && x.date > e.date && x.date <= addDays(e.date, 30));
    return !later && !keys.has(shootoutKey(m.competition, e.date, true)) && !keys.has(shootoutKey(m.competition, e.date, false));
  });
}

function addDays(iso: string, n: number) {
  return new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);
}

/** A cup final we won, as a trophy event. */
export function cupWinEvent(save: Pick<Save, "clubName">, competition: string, opponent: string, us: number, them: number, date: string, scorers: string[], onPenalties = false): SaveEventInput | null {
  if (onPenalties ? us !== them : us <= them) return null;
  return {
    type: "trophy",
    title: `${save.clubName} win the ${competition}`,
    description: onPenalties
      ? `${save.clubName} beat ${opponent} on penalties after a ${us}-${them} draw in the ${competition} final.${scorers.length ? ` Scorers: ${scorers.join(", ")}.` : ""}`
      : `${save.clubName} beat ${opponent} ${us}-${them} in the ${competition} final.${scorers.length ? ` Scorers: ${scorers.join(", ")}.` : ""}`,
    date, players: scorers.map((s) => s.replace(/\s*\(\d+\)$/, "")), clubs: [opponent], importance: 3,
    externalKey: shootoutKey(competition, date, true),
  };
}

/** Does this result deserve a feature on top of the match report? Biggest first. */
export function matchSpecial(save: Save, e: SaveEvent, earlier: SaveEvent[]): Special | null {
  const o = matchOutcome(save, e);
  if (!o || o.outcome !== "W") return null;
  const margin = o.us - o.them;

  // A shock: the opponent sits far above us in the league table.
  const table = sortTable(save.leagueTable ?? []);
  const ourPos = table.findIndex((r) => r.club === save.clubName);
  const theirPos = table.findIndex((r) => r.club === o.opponent);
  if (ourPos >= 0 && theirPos >= 0 && theirPos + 1 <= Math.max(4, Math.ceil(table.length / 4)) && ourPos - theirPos >= Math.max(6, Math.round(table.length / 3))) {
    return {
      kind: "upset",
      note: `A shock result: ${save.clubName} are ${ordinal(ourPos + 1)} in the ${save.league} table and ${o.opponent} are ${ordinal(theirPos + 1)}, ${table[theirPos].points - table[ourPos].points} points better off.`,
    };
  }

  // A big win: a wide margin, or the biggest of the season so far.
  const seasonStart = `${Number(e.date.slice(0, 4)) - (Number(e.date.slice(5, 7)) >= 7 ? 0 : 1)}-07-01`;
  const before = earlier.filter((x) => x.id !== e.id && x.date >= seasonStart && x.date <= e.date).map((x) => matchOutcome(save, x)).filter(Boolean);
  const bestBefore = Math.max(0, ...before.map((x) => x!.us - x!.them));
  if (margin >= 4 || (margin >= 3 && (margin > bestBefore || o.us >= 4))) {
    return {
      kind: "big_win",
      note: `A big win: ${save.clubName} beat ${o.opponent} ${o.us}-${o.them}${margin > bestBefore && before.length >= 3 ? ", their biggest winning margin of the season" : ""}.`,
    };
  }
  return null;
}
