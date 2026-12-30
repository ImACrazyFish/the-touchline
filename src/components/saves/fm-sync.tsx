"use client";
import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/providers/toast";
import { useTouchline } from "@/components/providers/touchline";
import { Button } from "@/components/ui/button";
import type { Save } from "@/lib/types";
import { describeFailures, describeSync, useCareerSync } from "./use-career-sync";

/** One click: read the .fm file again, bring every manager's club in it up to date and let the newsroom write it up. */
export function SyncWithFm({ label = "Sync with FM", onDone }: {
  label?: string;
  /** Called after a sync instead of going to the newsroom. */
  onDone?: () => void;
}) {
  const { save } = useTouchline();
  const { syncCareer, canSync } = useCareerSync();
  const toast = useToast();
  const router = useRouter();
  const [progress, setProgress] = useState<string | null>(null);
  if (!save?.importedFrom || save.shared) return null;

  async function sync(s: Save) {
    if (!canSync()) return router.push("/saves/import");
    try {
      const res = await syncCareer(s, setProgress);
      if (!res) return;
      toast("success", describeSync(res));
      if (res.failed.length) toast("error", describeFailures(res));
      if (onDone) onDone();
      else if (res.review) router.push("/year-in-review");
      else if (res.stories) router.push("/newsroom");
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setProgress(null);
    }
  }

  return (
    <Button variant="secondary" loading={!!progress} icon={<RefreshCw className="size-4" />} onClick={() => sync(save)} title="Read your latest FM save and update every club in it">
      <span className="max-w-64 truncate">{progress ?? label}</span>
    </Button>
  );
}
