"use client";
import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { useToast } from "@/components/providers/toast";
import { Button } from "@/components/ui/button";
import { canRememberFiles, readRememberedFile } from "@/lib/fm-import/file-handle";
import { knownNames } from "@/lib/fm-import/names";
import { readFmSave } from "@/lib/fm-import/read-save";
import { saveInputFrom } from "@/lib/fm-import/map";
import type { Save, SaveInput } from "@/lib/types";

/** One click: read the save's .fm file again, add what's new and let the newsroom write it up. */
export function SyncWithFm() {
  const { save, importFmSave } = useTouchline();
  const toast = useToast();
  const router = useRouter();
  const [progress, setProgress] = useState<string | null>(null);
  if (!save?.importedFrom) return null;

  async function sync(s: Save) {
    if (!canRememberFiles()) return router.push("/saves/import");
    setProgress("Opening your save");
    try {
      const file = await readRememberedFile(s.id);
      if (!file) return router.push("/saves/import");
      const summary = await readFmSave(file, setProgress, { uid: s.importedFrom?.clubUid, name: s.clubName });
      if (!summary.club) throw new Error(`${s.clubName} isn't in this save any more.`);
      if (summary.club.name !== s.clubName) throw new Error(`The save file is now ${summary.club.name}, not ${s.clubName}. Import it as a new save instead.`);
      const fresh = saveInputFrom(summary, stripMeta(s));
      const input: SaveInput = { ...stripMeta(s), season: fresh.season, currentDate: fresh.currentDate, leaguePosition: fresh.leaguePosition, leagueSize: fresh.leagueSize, wageBudget: fresh.wageBudget, transferBudget: fresh.transferBudget, style: fresh.style };
      const res = await importFmSave(summary, input, knownNames(summary).competitions, { intoSaveId: s.id, onProgress: setProgress });
      toast("success", res.added
        ? `${res.added} new ${res.added === 1 ? "event" : "events"} from FM.${res.stories ? ` The newsroom filed ${res.stories} ${res.stories === 1 ? "story" : "stories"}.` : ""}${res.review ? ` Your ${res.review} Year in Review is ready.` : ""}`
        : "Already up to date with your save.");
      if (res.review) router.push("/year-in-review");
      else if (res.stories) router.push("/newsroom");
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setProgress(null);
    }
  }

  return (
    <Button variant="secondary" loading={!!progress} icon={<RefreshCw className="size-4" />} onClick={() => sync(save)} title="Read your latest FM save and update everything">
      <span className="max-w-64 truncate">{progress ?? "Sync with FM"}</span>
    </Button>
  );
}

function stripMeta(s: Save): SaveInput {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, createdAt, updatedAt, isDemo, ...rest } = s;
  return rest;
}
