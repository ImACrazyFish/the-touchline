"use client";
import { leagueKey, type CompetitionNames } from "./map";
import type { FmSaveSummary } from "./types";
import type { SaveInput } from "../types";
import { nationName } from "./fm-nations";

// FM's database section stores no league, cup or country names, only ids that are the same in
// every save. Names come from the save's own news (see touchline_reader.py), a built-in country
// list, and whatever the user typed before, remembered here by those ids.

const KEY = "touchline:fm-names";

export interface NameBook {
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

/** The name book of this browser, to keep with the account. */
export const readNameBook = load;

/** Take over names the account knows. What was typed in this browser wins. */
export function mergeNameBook(other: Partial<NameBook> | null | undefined) {
  if (!other) return;
  const mine = load();
  const book: NameBook = { nations: { ...other.nations, ...mine.nations }, competitions: { ...other.competitions, ...mine.competitions } };
  try { window.localStorage.setItem(KEY, JSON.stringify(book)); } catch { /* storage full or blocked */ }
}

const dbId = (s: FmSaveSummary, competitionKey: string | null) =>
  competitionKey ? s.names?.competitionDbIds?.[competitionKey] : undefined;

/**
 * Country, league and cup names for this save, with nothing to type: the names the save itself
 * mentions win, then what the user confirmed before, then the country of the competition.
 */
export function knownNames(s: FmSaveSummary): { country?: string; league?: string; competitions: CompetitionNames } {
  const book = load();
  const fromSave = s.names?.competitionNames ?? {};
  const nationOf = s.names?.competitionNationDbIds ?? {};
  const leagueId = dbId(s, leagueKey(s));
  const country = nationName(s.names?.nationDbId) ?? (s.names?.nationDbId != null ? book.nations[String(s.names.nationDbId)] : undefined);
  const nameFor = (id: number | undefined, isLeague: boolean): string | undefined => {
    if (id == null) return undefined;
    const named = fromSave[String(id)] ?? book.competitions[String(id)];
    if (named) return named;
    const home = nationName(nationOf[String(id)]);
    if (home) return isLeague ? `${home} league` : `${home} cup`;
    return isLeague && country ? `${country} league` : undefined;
  };
  const competitions: CompetitionNames = {};
  for (const [key, id] of Object.entries(s.names?.competitionDbIds ?? {})) {
    const name = nameFor(id, String(id) === String(leagueId));
    if (name) competitions[key] = name;
  }
  return { country, league: nameFor(leagueId, true), competitions };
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
