"use client";
import { useEffect, useState } from "react";
import { useToast } from "@/components/providers/toast";
import { useTouchline } from "@/components/providers/touchline";
import { Button } from "@/components/ui/button";
import { readersOf, stopSharing } from "@/lib/league-share";

/** People who joined through an invite link, back when there were accounts, can still read along. You can end that here. */
export function Readers() {
  const { save, session, refreshSaves } = useTouchline();
  const toast = useToast();
  const leagueId = save?.leagueId;
  const me = session?.user.id;
  const [readers, setReaders] = useState<string[]>([]);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!leagueId || !me) return;
    let stale = false;
    readersOf(leagueId, me).then((r) => { if (!stale) setReaders(r); }).catch(() => undefined);
    return () => { stale = true; };
  }, [leagueId, me]);

  if (!leagueId || !readers.length) return null;
  async function stop() {
    setBusy(true);
    try {
      await stopSharing(leagueId!);
      setReaders([]);
      await refreshSaves();
      toast("success", "Only your own devices can see these clubs now.");
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(false);
      setAsking(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border border-line bg-panel px-5 py-3 text-sm">
      <p className="text-fog">{readers.join(" and ")} joined with your old invite link and can still read these clubs, not change them.</p>
      {asking ? (
        <span className="flex gap-2">
          <Button variant="danger" loading={busy} onClick={stop}>Stop for good</Button>
          <Button variant="ghost" onClick={() => setAsking(false)}>Cancel</Button>
        </span>
      ) : <Button variant="ghost" onClick={() => setAsking(true)}>Stop sharing</Button>}
    </div>
  );
}
