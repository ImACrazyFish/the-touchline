"use client";
import { Check, Copy, Link2, LogOut, RefreshCw, UserMinus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/providers/toast";
import { useTouchline } from "@/components/providers/touchline";
import { Button } from "@/components/ui/button";
import { Badge, Panel, PanelHeader } from "@/components/ui/panel";
import type { HubMember } from "@/lib/league-hub";
import { createLeague, leaveLeague, loadLeague, removePerson, renewInvite, shareSave, stopSharing, type League } from "@/lib/league-share";

/** Invite the other managers of a multiplayer save, and see who reads along. */
export function ShareLeague({ members }: { members: HubMember[] }) {
  const { save, mode, refreshSaves } = useTouchline();
  const toast = useToast();
  const leagueId = save?.leagueId ?? members.find((m) => m.save?.leagueId)?.save?.leagueId;
  const [league, setLeague] = useState<League | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLeague(leagueId ? await loadLeague(leagueId) : null);
  }, [leagueId]);
  useEffect(() => {
    if (!leagueId) return;
    let stale = false;
    loadLeague(leagueId).then((l) => { if (!stale) setLeague(l); }).catch((err: Error) => { if (!stale) toast("error", err.message); });
    return () => { stale = true; };
  }, [leagueId, toast]);

  if (!save || mode === "demo") return null;
  const own = members.filter((m) => m.save && !m.save.shared);
  const clubOf = (uid: number | null) => members.find((m) => m.clubUid != null && m.clubUid === uid)?.clubName;

  async function run(key: string, fn: () => Promise<unknown>, done?: string) {
    setBusy(key);
    try {
      await fn();
      if (done) toast("success", done);
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(null);
      setAsking(null);
    }
  }

  if (!leagueId) {
    if (own.length < 1) return null;
    const active = own.find((m) => m.id === save.id) ?? own[0];
    return (
      <Panel>
        <div className="flex flex-col gap-4 px-5 py-4 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl text-sm">
            <p className="font-medium text-chalk">Let the other managers read along</p>
            <p className="mt-1 text-fog">
              You get a link to send them. Anyone who joins with it can read everything in these careers on their own phone or computer, including budgets and transfer bids: {own.map((m) => m.clubName).join(", ")}. They can&apos;t change anything.
            </p>
          </div>
          <Button icon={<Link2 className="size-4" />} loading={busy === "share"} onClick={() => run("share", async () => {
            await createLeague({ name: `${active.managerName}'s league`, displayName: active.managerName || "League owner", clubUid: active.clubUid ?? null, saveIds: own.map((m) => m.id) });
            await refreshSaves();
          }, "Your league is shared. Send the link to the other managers.")}>Share this league</Button>
        </div>
      </Panel>
    );
  }
  if (!league || league.id !== leagueId) return null;

  // What the others can't see or pick yet: careers not imported, and careers of yours left out of the league.
  const absent = league.mine ? members.filter((m) => !m.save) : [];
  const unshared = league.mine ? own.filter((m) => !m.save!.leagueId) : [];
  const link = league.code ? `${window.location.origin}/join/${league.code}` : null;
  return (
    <Panel>
      <PanelHeader kicker="Shared league" title={league.name} action={league.mine ? (
        asking === "stop" ? (
          <span className="flex items-center gap-2">
            <Button variant="danger" loading={busy === "stop"} onClick={() => run("stop", async () => { await stopSharing(league.id); setLeague(null); await refreshSaves(); }, "Sharing stopped. Your careers are private again.")}>Stop for everyone</Button>
            <Button variant="ghost" onClick={() => setAsking(null)}>Cancel</Button>
          </span>
        ) : <Button variant="ghost" onClick={() => setAsking("stop")}>Stop sharing</Button>
      ) : (
        asking === "leave" ? (
          <span className="flex items-center gap-2">
            <Button variant="danger" loading={busy === "leave"} onClick={() => run("leave", async () => { await leaveLeague(league.id); setLeague(null); await refreshSaves(); }, "You left the league.")}>Leave league</Button>
            <Button variant="ghost" onClick={() => setAsking(null)}>Cancel</Button>
          </span>
        ) : <Button variant="ghost" icon={<LogOut className="size-4" />} onClick={() => setAsking("leave")}>Leave</Button>
      )} />
      {link && (
        <div className="space-y-2 border-b border-line px-5 py-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input readOnly value={link} aria-label="Invite link" onFocus={(e) => e.target.select()} className="h-9 min-w-0 flex-1 border border-line-strong bg-ink px-3 text-sm text-chalk focus:border-pitch-400 focus:outline-none" />
            <Button icon={copied ? <Check className="size-4" /> : <Copy className="size-4" />} onClick={async () => {
              try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); }
              catch { toast("error", "Couldn't copy it. Select the link and copy it yourself."); }
            }}>{copied ? "Copied" : "Copy invite link"}</Button>
            <Button variant="secondary" icon={<RefreshCw className="size-4" />} loading={busy === "renew"} onClick={() => run("renew", async () => { await renewInvite(league.id); await load(); }, "New link made. The old one no longer works.")}>New link</Button>
          </div>
          <p className="text-xs text-fog">Only send this to people you want in. Everyone who joins can read all shared careers, and nobody but you can change them.</p>
        </div>
      )}
      {absent.length > 0 && (
        <p className="border-b border-line px-5 py-3 text-sm text-draw">{absent.map((m) => `${m.managerName} (${m.clubName})`).join(" and ")} can&apos;t be picked by anyone who joins yet, because {absent.length === 1 ? "that career isn't" : "those careers aren't"} imported. Press Sync all managers to add {absent.length === 1 ? "it" : "them"}.</p>
      )}
      {unshared.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3 text-sm">
          <p className="text-draw">{unshared.map((m) => m.clubName).join(" and ")} {unshared.length === 1 ? "isn't" : "aren't"} shared with the league yet.</p>
          <Button variant="secondary" loading={busy === "add"} onClick={() => run("add", async () => { for (const m of unshared) await shareSave(m.id, league.id); await refreshSaves(); }, "Shared. The others see it when they reload.")}>Share {unshared.length === 1 ? "it" : "them"} too</Button>
        </div>
      )}
      <ul className="divide-y divide-line">
        {league.people.map((p) => (
          <li key={p.userId} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
            <span className="min-w-0 flex-1 truncate text-chalk">{p.name}{clubOf(p.clubUid) && <span className="text-fog"> · {clubOf(p.clubUid)}</span>}</span>
            {p.isMe && <Badge tone="green">You</Badge>}
            {p.isOwner && <Badge>Owner</Badge>}
            {league.mine && !p.isMe && (asking === p.userId ? (
              <span className="flex gap-2">
                <Button variant="danger" loading={busy === p.userId} onClick={() => run(p.userId, async () => { await removePerson(league.id, p.userId); await load(); }, `${p.name} no longer has access. The invite link changed too.`)}>Remove</Button>
                <Button variant="ghost" onClick={() => setAsking(null)}>Cancel</Button>
              </span>
            ) : <Button variant="ghost" icon={<UserMinus className="size-4" />} onClick={() => setAsking(p.userId)} aria-label={`Remove ${p.name}`}>Remove</Button>)}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
