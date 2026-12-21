"use client";
import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/providers/toast";
import { useTouchline } from "@/components/providers/touchline";
import { EMPTY_SAVE } from "@/components/saves/save-form";
import { Button } from "@/components/ui/button";
import { canRememberFiles, pickSaveFile, readRememberedFile, rememberFile, shareRememberedFile } from "@/lib/fm-import/file-handle";
import { newSaveInput, syncInput } from "@/lib/fm-import/inputs";
import { knownNames } from "@/lib/fm-import/names";
import { readFmSave } from "@/lib/fm-import/read-save";
import { sameCareer } from "@/lib/league-hub";
import type { Save } from "@/lib/types";

/** Read the .fm file once and bring every human manager in it up to date, adding the ones that are missing. */
export function SyncLeague({ onDone }: { onDone: () => void }) {
  const { save, saves, importFmSave, selectSave } = useTouchline();
  const toast = useToast();
  const router = useRouter();
  const [progress, setProgress] = useState<string | null>(null);
  if (!save?.importedFrom || save.shared) return null;

  async function sync(active: Save) {
    if (!canRememberFiles()) return router.push("/saves/import");
    setProgress("Opening your save");
    const failed: { name: string; reason: string }[] = [];
    let stories = 0, added = 0, updated = 0;
    try {
      let file = await readRememberedFile(active.id);
      if (!file) {
        const picked = await pickSaveFile();
        if (!picked) return;
        file = picked.file;
        await rememberFile(active.id, picked.handle);
      }
      const first = await readFmSave(file, setProgress, { uid: active.importedFrom?.clubUid, name: active.clubName });
      const humans = first.humans ?? [];
      if (!humans.some((h) => h.clubUid === first.clubUid)) throw new Error(`${active.clubName} has no human manager in this file. Pick the save your league plays in.`);
      if (active.importedFrom?.clubUid != null && first.clubUid !== active.importedFrom.clubUid) throw new Error(`${active.clubName} isn't in this save any more.`);
      for (const [i, h] of humans.entries()) {
        const step = (t: string) => setProgress(`${h.managerName ?? h.clubName} (${i + 1}/${humans.length}): ${t}`);
        try {
          const summary = h.clubUid === first.clubUid ? first : await readFmSave(file, step, { uid: h.clubUid });
          if (!summary.club) throw new Error("no club");
          const known = h.clubUid === first.clubUid ? active
            : saves.filter((s) => !s.shared && s.importedFrom?.clubUid === h.clubUid && sameCareer(active, s)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
          const input = known ? syncInput(known, summary) : newSaveInput(summary, EMPTY_SAVE);
          const res = await importFmSave(summary, input, knownNames(summary).competitions, { intoSaveId: known?.id, background: true, onProgress: step });
          if (!known) added++; else updated++;
          if (res.save.id !== active.id) await shareRememberedFile(active.id, res.save.id);
          stories += res.stories;
        } catch (err) {
          failed.push({ name: h.managerName ?? h.clubName, reason: (err as Error).message });
        }
      }
      if (failed.length) toast("error", `Couldn't bring in ${failed.map((f) => f.name).join(" and ")}: ${failed[0].reason}. Try again, or import them one by one.`);
      if (added + updated) {
        toast("success", humans.length === 1
          ? "This save has one human manager, so the league hub has nobody to compare you with yet."
          : `${added ? `${added} ${added === 1 ? "manager" : "managers"} added. ` : ""}${updated ? `${updated} up to date. ` : ""}The newsrooms filed ${stories} ${stories === 1 ? "story" : "stories"}.`);
      }
      await selectSave(active.id);
      onDone();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setProgress(null);
    }
  }

  return (
    <Button loading={!!progress} icon={<RefreshCw className="size-4" />} onClick={() => sync(save)} title="Read your .fm file and update every human manager in it">
      <span className="max-w-72 truncate">{progress ?? "Sync all managers"}</span>
    </Button>
  );
}
