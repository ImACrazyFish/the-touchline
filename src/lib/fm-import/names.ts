"use client";
import { leagueKey, type CompetitionNames } from "./map";
import type { FmSaveSummary } from "./types";
import type { SaveInput } from "../types";

// FM saves store no league, cup or country names, only the game database's ids, which are the
// same in every save. Whatever the user types once is remembered here by those ids, so the next
// import (of this save or any other in the same leagues) fills itself in.

const KEY = "touchline:fm-names";

interface NameBook {
  nations: Record<string, string>; // nation database id -> name
  competitions: Record<string, string>; // competition database id -> name
}

function load(): NameBook {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) return { nations: {}, competitions: {}, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return { nations: {}, competitions: {} };
}

const dbId = (s: FmSaveSummary, competitionKey: string | null) =>
  competitionKey ? s.names?.competitionDbIds?.[competitionKey] : undefined;

/** Country, league and cup names we already know for this save. */
export function knownNames(s: FmSaveSummary): { country?: string; league?: string; competitions: CompetitionNames } {
  const book = load();
  const competitions: CompetitionNames = {};
  for (const [key, id] of Object.entries(s.names?.competitionDbIds ?? {})) {
    const name = book.competitions[String(id)];
    if (name) competitions[key] = name;
  }
  const league = dbId(s, leagueKey(s));
  return {
    country: s.names?.nationDbId != null ? book.nations[String(s.names.nationDbId)] : undefined,
    league: league != null ? book.competitions[String(league)] : undefined,
    competitions,
  };
}

/** Store what the user confirmed so later imports don't ask again. */
export function rememberNames(s: FmSaveSummary, save: SaveInput, names: CompetitionNames) {
  const book = load();
  if (s.names?.nationDbId != null && save.country.trim()) book.nations[String(s.names.nationDbId)] = save.country.trim();
  const league = dbId(s, leagueKey(s));
  if (league != null && save.league.trim()) book.competitions[String(league)] = save.league.trim();
  for (const [key, name] of Object.entries(names)) {
    const id = dbId(s, key);
    if (id != null && name.trim()) book.competitions[String(id)] = name.trim();
  }
  try { window.localStorage.setItem(KEY, JSON.stringify(book)); } catch { /* storage full or blocked */ }
}

/** Whether everything a new save needs is already known, so the import can run without questions. */
export function needsNames(s: FmSaveSummary, competitionIds: string[]): boolean {
  const k = knownNames(s);
  return !k.country || !k.league || competitionIds.some((id) => !k.competitions[id]);
}
