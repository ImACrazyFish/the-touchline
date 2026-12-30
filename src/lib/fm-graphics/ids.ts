"use client";
import type { FmSaveSummary } from "../fm-import/types";

// Graphics packs (logos, stadium pictures) name their files by FM database ids, which are the
// same in every save. The app shows clubs and competitions by name, so each import remembers the
// ids behind the names it shows. They are kept in the database too; the pictures stay on this device.

const KEY = "touchline:fm-ids";

export interface IdBook {
  clubs: Record<string, { uid: number; stadium?: number }>; // club name -> FM ids
  competitions: Record<string, number>; // competition name -> database id
  nations: Record<string, number>; // country name -> database id
}

let cache: IdBook | null = null;

// Pictures re-render when the book changes (an import, or ids arriving from the database).
let revision = 0;
const listeners = new Set<() => void>();
function changed() {
  revision++;
  for (const l of listeners) l();
}
export const idBookRevision = () => revision;
export function onIdBookChange(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function idBook(): IdBook {
  if (cache) return cache;
  const empty: IdBook = { clubs: {}, competitions: {}, nations: {} };
  if (typeof window === "undefined") return empty;
  try {
    const raw = window.localStorage.getItem(KEY);
    cache = raw ? { ...empty, ...JSON.parse(raw) } : empty;
  } catch {
    cache = empty;
  }
  return cache!;
}

/** Take over ids the database knows. What this browser imported itself wins. */
export function mergeIdBook(other: Partial<IdBook> | null | undefined) {
  if (!other) return;
  const mine = idBook();
  cache = {
    clubs: { ...other.clubs, ...mine.clubs }, competitions: { ...other.competitions, ...mine.competitions }, nations: { ...other.nations, ...mine.nations },
  };
  try { window.localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* storage full or blocked */ }
  changed();
}

/**
 * Remember the FM ids of the clubs, competitions and country of one import.
 * `competitionNames` maps the save's competition keys to the names the app shows them under.
 */
export function rememberIds(s: FmSaveSummary, competitionNames: Record<string, string>, country?: string) {
  const book = idBook();
  for (const c of s.clubBook ?? []) {
    const entry = { uid: c.uid, ...(c.stadiumUid != null ? { stadium: c.stadiumUid } : {}) };
    book.clubs[c.name] = entry;
    if (c.short && !book.clubs[c.short]) book.clubs[c.short] = entry;
  }
  for (const [key, name] of Object.entries(competitionNames)) {
    const id = s.names?.competitionDbIds?.[key];
    if (id != null && name.trim()) book.competitions[name.trim()] = id;
  }
  if (country?.trim() && s.names?.nationDbId != null) book.nations[country.trim()] = s.names.nationDbId;
  cache = book;
  try { window.localStorage.setItem(KEY, JSON.stringify(book)); } catch { /* storage full or blocked */ }
  changed();
}
