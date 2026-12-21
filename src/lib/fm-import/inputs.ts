"use client";
import { colorsFor, shortFor } from "@/components/ui/crest";
import type { Save, SaveInput } from "../types";
import { saveInputFrom } from "./map";
import { knownNames } from "./names";
import type { FmSaveSummary } from "./types";

/** A new save filled in from the file: club, manager, dates, country, league and crest. */
export function newSaveInput(summary: FmSaveSummary, base: SaveInput): SaveInput {
  const s = saveInputFrom(summary, base);
  const known = knownNames(summary);
  return { ...s, country: known.country ?? "", league: known.league ?? "", clubShort: shortFor(s.clubName), clubColors: colorsFor(s.clubName) };
}

/** An existing save brought up to date: only what the game moves on. The rest stays as the user set it. */
export function syncInput(save: Save, summary: FmSaveSummary): SaveInput {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, createdAt, updatedAt, isDemo, ...current } = save;
  const fresh = saveInputFrom(summary, current);
  return {
    ...current, season: fresh.season, currentDate: fresh.currentDate, leaguePosition: fresh.leaguePosition, leagueSize: fresh.leagueSize,
    wageBudget: fresh.wageBudget, transferBudget: fresh.transferBudget, style: fresh.style,
  };
}
