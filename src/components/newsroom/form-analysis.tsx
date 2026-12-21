"use client";
import { LineChart } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { useToast } from "@/components/providers/toast";
import { Button } from "@/components/ui/button";

/** One click for an analysis piece on the last month or the last three months. */
export function FormAnalysis() {
  const { writeFormAnalysis, events } = useTouchline();
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState<1 | 3 | null>(null);
  const hasMatches = events.some((e) => e.type === "match_result");

  async function run(months: 1 | 3) {
    setBusy(months);
    try {
      const a = await writeFormAnalysis(months);
      toast("success", "Analysis filed.");
      router.push(`/newsroom/${a.id}`);
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex items-center gap-px" role="group" aria-label="Write a form analysis">
      <Button variant="secondary" icon={<LineChart className="size-4" />} loading={busy === 1} disabled={!hasMatches || busy !== null} onClick={() => run(1)} title="An analysis of the last month">
        Analyse last month
      </Button>
      <Button variant="secondary" loading={busy === 3} disabled={!hasMatches || busy !== null} onClick={() => run(3)} title="An analysis of the last three months">
        3 months
      </Button>
    </div>
  );
}
