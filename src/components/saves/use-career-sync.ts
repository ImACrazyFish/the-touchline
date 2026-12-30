"use client";
import { useTouchline } from "@/components/providers/touchline";
import { EMPTY_SAVE } from "@/components/saves/save-form";
import { canRememberFiles, pickSaveFile, readRememberedFile, rememberFile, shareRememberedFile } from "@/lib/fm-import/file-handle";
import { newSaveInput, syncInput } from "@/lib/fm-import/inputs";
import { knownNames } from "@/lib/fm-import/names";
import { readFmSave } from "@/lib/fm-import/read-save";
import type { FmSaveSummary } from "@/lib/fm-import/types";
import { sameCareer } from "@/lib/league-hub";
import type { Save } from "@/lib/types";

export interface CareerSyncResult {
  events: number; // new events, over all clubs
  stories: number;
  addedClubs: string[]; // clubs that weren't in the app before
  updated: number;
  failed: { name: string; reason: string }[];
  review?: string; // the Year in Review written for the club on screen
}

/**
 * One .fm file holds the career of every human manager in it. Reading it, for the first time or
 * again, brings in all their clubs, each as a save of its own, so you can switch between them.
 */
export function useCareerSync() {
  const { saves, importFmSave, selectSave } = useTouchline();

  /** After `first` was imported from the file as `active`: bring in the other human managers' clubs. */
  async function importOthers(file: File, first: FmSaveSummary, active: Save, opts: { autoWrite?: boolean; onProgress: (text: string) => void }): Promise<CareerSyncResult> {
    const out: CareerSyncResult = { events: 0, stories: 0, addedClubs: [], updated: 0, failed: [] };
    const humans = first.humans ?? [];
    // Following a club without a human manager: that club is all there is to read.
    const others = humans.some((h) => h.clubUid === first.clubUid) ? humans.filter((h) => h.clubUid !== first.clubUid) : [];
    for (const [i, h] of others.entries()) {
      const step = (t: string) => opts.onProgress(`${h.clubName} (club ${i + 2} of ${others.length + 1}): ${t}`);
      try {
        const summary = await readFmSave(file, step, { uid: h.clubUid });
        if (!summary.club) throw new Error("no club found");
        const known = saves.filter((s) => !s.shared && s.importedFrom?.clubUid === h.clubUid && sameCareer(active, s)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
        const input = known ? syncInput(known, summary) : newSaveInput(summary, EMPTY_SAVE);
        const res = await importFmSave(summary, input, knownNames(summary).competitions, { intoSaveId: known?.id, autoWrite: opts.autoWrite, background: true, onProgress: step });
        await shareRememberedFile(active.id, res.save.id);
        out.events += res.added;
        out.stories += res.stories;
        if (known) out.updated++; else out.addedClubs.push(res.save.clubName);
      } catch (err) {
        out.failed.push({ name: h.clubName, reason: (err as Error).message });
      }
    }
    return out;
  }

  /** Read the save's .fm file again and update every club in it. Null when no file was picked. Call it from a click. */
  async function syncCareer(active: Save, onProgress: (text: string) => void): Promise<CareerSyncResult | null> {
    onProgress("Opening your save");
    let file = await readRememberedFile(active.id);
    if (!file) {
      const picked = await pickSaveFile();
      if (!picked) return null;
      file = picked.file;
      await rememberFile(active.id, picked.handle);
    }
    const uid = active.importedFrom?.clubUid;
    const first = await readFmSave(file, onProgress, { uid, name: active.clubName });
    if (!first.club || (uid != null ? first.clubUid !== uid : first.club.name !== active.clubName)) {
      throw new Error(`${active.clubName} isn't in this save file. Import the file as a new save instead.`);
    }
    const res = await importFmSave(first, syncInput(active, first), knownNames(first).competitions, { intoSaveId: active.id, background: true, onProgress });
    const rest = await importOthers(file, first, res.save, { onProgress });
    await selectSave(active.id);
    return { ...rest, events: rest.events + res.added, stories: rest.stories + res.stories, updated: rest.updated + 1, review: res.review };
  }

  return { importOthers, syncCareer, canSync: canRememberFiles };
}

const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0] ?? "");

/** What a sync did, in a sentence or two. */
export function describeSync(r: CareerSyncResult): string {
  const parts: string[] = [];
  if (r.addedClubs.length) parts.push(`${list(r.addedClubs)} added.`);
  parts.push(r.events ? `${r.events} new ${r.events === 1 ? "event" : "events"} from FM.` : "No new results in your save.");
  if (r.stories) parts.push(`The newsroom filed ${r.stories} ${r.stories === 1 ? "story" : "stories"}.`);
  if (r.review) parts.push(`Your ${r.review} Year in Review is ready.`);
  return parts.join(" ");
}

export const describeFailures = (r: CareerSyncResult) => `Couldn't bring in ${list(r.failed.map((f) => f.name))}: ${r.failed[0].reason} Sync again to retry.`;
