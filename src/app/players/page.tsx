"use client";
import { Search, UserRound } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { SyncWithFm } from "@/components/saves/fm-sync";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader, Panel, PanelHeader } from "@/components/ui/panel";
import { playerHref, playerIndex, type PlayerRow, type PlayerStatus } from "@/lib/players";

const GROUPS: { status: PlayerStatus; title: string; kicker: string }[] = [
  { status: "squad", title: "The squad", kicker: "This season" },
  { status: "left", title: "Former players", kicker: "Moved on" },
  { status: "linked", title: "Linked with the club", kicker: "Transfer talk" },
];

export default function PlayersPage() {
  const { save, events } = useTouchline();
  const [q, setQ] = useState("");
  const rows = useMemo(() => (save ? playerIndex(save, events) : []), [save, events]);
  const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();
  const shown = rows.filter((r) => plain(r.name).includes(plain(q.trim())));
  if (!save) return null;
  return (
    <div className="fade-in space-y-8">
      <PageHeader
        kicker={save.clubName}
        title="Players"
        description="Every player in your save has a profile: his career story, his ratings trend and every article that mentions him."
        actions={save.importedFrom ? <SyncWithFm /> : undefined}
      />
      {rows.length === 0 ? (
        <div className="border border-line bg-panel">
          <EmptyState icon={<UserRound className="size-5" />} title="No players yet" body="Import your .fm save and your squad appears here by itself." action={<ButtonLink href="/saves/import" variant="secondary">Import .fm save</ButtonLink>} />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="relative block w-full md:w-72">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-mist" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a player" aria-label="Find a player" className="h-9 w-full border border-line bg-panel pl-8 pr-3 text-sm text-chalk placeholder:text-mist focus:border-pitch-400 focus:outline-none" />
            </label>
            {save.importedFrom && !save.importedFrom.squad && <p className="text-sm text-fog">Sync with FM once to load your full squad.</p>}
          </div>
          {shown.length === 0 && <p className="text-sm text-fog">No player matches &quot;{q}&quot;.</p>}
          {GROUPS.map((g) => <PlayerTable key={g.status} {...g} rows={shown.filter((r) => r.status === g.status)} />)}
        </>
      )}
    </div>
  );
}

function PlayerTable({ title, kicker, rows }: { title: string; kicker: string; rows: PlayerRow[] }) {
  if (!rows.length) return null;
  return (
    <Panel>
      <PanelHeader kicker={kicker} title={title} />
      <div className="overflow-x-auto">
        <table className="tabular w-full text-sm">
          <thead>
            <tr className="text-[0.65rem] uppercase tracking-wider text-mist">
              <th className="py-2 pl-5 text-left font-semibold">Player</th>
              <th className="hidden py-2 text-left font-semibold sm:table-cell">Position</th>
              <th className="hidden py-2 text-right font-semibold sm:table-cell">Age</th>
              <th className="py-2 text-right font-semibold">Apps</th>
              <th className="py-2 pl-3 text-right font-semibold">Goals</th>
              <th className="hidden py-2 pl-3 text-right font-semibold sm:table-cell">Assists</th>
              <th className="py-2 pl-3 pr-5 text-right font-semibold">Rating</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className="group relative border-t border-line transition-colors hover:bg-panel-2">
                <td className="py-2.5 pl-5 font-medium text-chalk"><Link href={playerHref(r.name)} className="after:absolute after:inset-0 group-hover:text-pitch-100">{r.name}</Link></td>
                <td className="hidden py-2.5 text-fog sm:table-cell">{r.position ?? "–"}</td>
                <td className="hidden py-2.5 text-right text-fog sm:table-cell">{r.age ?? "–"}</td>
                <td className="py-2.5 text-right text-fog">{r.season.apps}</td>
                <td className="py-2.5 pl-3 text-right text-fog">{r.season.goals}</td>
                <td className="hidden py-2.5 pl-3 text-right text-fog sm:table-cell">{r.season.assists}</td>
                <td className="py-2.5 pl-3 pr-5 text-right font-semibold text-chalk">{r.season.rating?.toFixed(2) ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
