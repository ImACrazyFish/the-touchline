"use client";
import { Link2Off, UsersRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { useToast } from "@/components/providers/toast";
import { useTouchline } from "@/components/providers/touchline";
import { Button, ButtonLink } from "@/components/ui/button";
import { ClubCrest } from "@/components/ui/club-crest";
import { Field, Input } from "@/components/ui/form";
import { EmptyState, PageHeader, Panel, Skeleton } from "@/components/ui/panel";
import { claimClub, joinLeague, loadLeague, previewLeague, type League } from "@/lib/league-share";
import type { Save } from "@/lib/types";

type Invite = { id: string; name: string; invitedBy: string };

/** An invite link: join the league, then say which manager you are. (Signing in comes first, see AppShell.) */
export default function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const { saves, mode, session, refreshSaves, selectSave } = useTouchline();
  const toast = useToast();
  const router = useRouter();
  const [invite, setInvite] = useState<Invite | null | undefined>(undefined);
  const [league, setLeague] = useState<League | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (mode === "demo") return;
    let stale = false;
    previewLeague(code)
      .then(async (found) => [found, found ? await loadLeague(found.id) : null] as const) // already a member? straight to the clubs
      .then(([found, joined]) => { if (!stale) { setInvite(found); setLeague(joined); } })
      .catch((err: Error) => { if (!stale) { setInvite(null); toast("error", err.message); } });
    return () => { stale = true; };
  }, [code, mode, toast]);

  if (mode === "demo" || invite === null) {
    return (
      <Panel>
        <EmptyState icon={<Link2Off className="size-5" />} title="This invite link doesn't work"
          body={mode === "demo" ? "Accounts aren't switched on for this address, so there are no leagues to join." : "It may have been replaced by a newer one. Ask the person who sent it for a new link."}
          action={<ButtonLink href="/" variant="secondary">To the dashboard</ButtonLink>} />
      </Panel>
    );
  }
  if (!invite) return <div className="space-y-6"><Skeleton className="h-20" /><Skeleton className="h-48" /></div>;

  const display = name ?? session?.user.email?.split("@")[0] ?? "";
  const clubs = saves.filter((s) => s.leagueId === invite.id);
  // Managers in the .fm file whose career isn't in the league yet.
  const absent = new Map(clubs.flatMap((s) => s.importedFrom?.humans ?? []).filter((h) => !clubs.some((s) => s.importedFrom?.clubUid === h.clubUid)).map((h) => [h.clubUid, h]));
  const takenBy = (s: Save) => league?.people.find((p) => !p.isMe && p.clubUid != null && p.clubUid === s.importedFrom?.clubUid)?.name;

  async function join(e: React.FormEvent) {
    e.preventDefault();
    setBusy("join");
    try {
      const id = await joinLeague(code, display);
      await refreshSaves();
      setLeague(await loadLeague(id));
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function pick(s: Save) {
    setBusy(s.id);
    try {
      await claimClub(invite!.id, s.importedFrom?.clubUid ?? null);
      await selectSave(s.id);
      router.push("/league-hub");
    } catch (err) {
      toast("error", (err as Error).message);
      setBusy(null);
    }
  }

  return (
    <div className="fade-in mx-auto max-w-2xl">
      <PageHeader kicker="League invite" title={invite.name}
        description={league ? "You're in. Which manager are you? THE TOUCHLINE opens on your club from now on." : `${invite.invitedBy} invited you to read along with every career in this league: the headlines, results, head-to-heads and the race for manager of the month.`} />
      {!league ? (
        <Panel className="p-5">
          <form onSubmit={join} className="space-y-4">
            <Field label="Your name" hint="The other managers see this."><Input required maxLength={60} value={display} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
            <Button type="submit" loading={busy === "join"} disabled={!display.trim()} icon={<UsersRound className="size-4" />}>Join the league</Button>
          </form>
        </Panel>
      ) : (
        <Panel>
          <ul className="divide-y divide-line">
            {clubs.map((s) => (
              <li key={s.id} className="flex items-center gap-4 px-5 py-4">
                <ClubCrest name={s.clubName} uid={s.importedFrom?.clubUid} short={s.clubShort} colors={s.clubColors} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-chalk">{s.managerName}</p>
                  <p className="truncate text-xs text-fog">{s.clubName}</p>
                </div>
                {takenBy(s) ? <span className="text-xs text-mist">{takenBy(s)}</span> : <Button variant="secondary" loading={busy === s.id} disabled={!!busy} onClick={() => pick(s)}>That&apos;s me</Button>}
              </li>
            ))}
          </ul>
          {absent.size > 0 && (
            <p className="border-t border-line px-5 py-3 text-sm text-draw">
              Not here yet: {[...absent.values()].map((h) => `${h.managerName ?? "a manager"} (${h.clubName})`).join(" and ")}. Ask {invite.invitedBy} to press Sync all managers on the League hub, then open this link again.
            </p>
          )}
          <div className="border-t border-line px-5 py-3">
            <Button variant="ghost" onClick={async () => { if (clubs[0]) await selectSave(clubs[0].id); router.push("/league-hub"); }}>I&apos;m only here to read</Button>
          </div>
        </Panel>
      )}
    </div>
  );
}
