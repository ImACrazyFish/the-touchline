"use client";
import { Trophy } from "lucide-react";
import { useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { useToast } from "@/components/providers/toast";
import { Button } from "@/components/ui/button";
import { shortDate } from "@/lib/format";

/** FM saves don't record shootouts, so a cup final that went to penalties asks who won. */
export function ShootoutCheck() {
  const { save, unsettledFinals, settleShootout } = useTouchline();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  if (!save || unsettledFinals.length === 0) return null;

  return (
    <div className="space-y-3">
      {unsettledFinals.map((e) => {
        const m = e.match!;
        const opp = m.homeTeam === save.clubName ? m.awayTeam : m.homeTeam;
        const answer = async (won: boolean) => {
          setBusy(`${e.id}:${won}`);
          try {
            await settleShootout(e.id, won);
            toast("success", won ? `Trophy added. The ${m.competition} win has its own feature in the newsroom.` : "Noted. The final defeat is in your timeline.");
          } catch (err) { toast("error", (err as Error).message); } finally { setBusy(null); }
        };
        return (
          <div key={e.id} className="flex flex-col gap-3 border border-draw/40 bg-draw/5 p-4 md:flex-row md:items-center md:justify-between">
            <div className="flex gap-3">
              <Trophy className="mt-0.5 size-5 shrink-0 text-draw" />
              <div className="text-sm">
                <p className="font-medium text-chalk">Who won the {m.competition} final shootout?</p>
                <p className="mt-0.5 text-fog">
                  The final against {opp} on {shortDate(e.date)} finished {m.homeScore}-{m.awayScore} and went to penalties. FM saves don&apos;t record the shootout, so tell us and the trophy, Year in Review and documentary will follow.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button loading={busy === `${e.id}:true`} disabled={Boolean(busy)} onClick={() => answer(true)}>We won</Button>
              <Button variant="secondary" loading={busy === `${e.id}:false`} disabled={Boolean(busy)} onClick={() => answer(false)}>We lost</Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
