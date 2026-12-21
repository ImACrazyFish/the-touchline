"use client";
import { ListOrdered } from "lucide-react";
import { useMemo, useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { SyncWithFm } from "@/components/saves/fm-sync";
import { ButtonLink } from "@/components/ui/button";
import { ClubCrest, CompetitionLogo } from "@/components/ui/club-crest";
import { Badge, EmptyState, PageHeader, Panel, PanelHeader } from "@/components/ui/panel";
import { shortDate } from "@/lib/format";
import type { CompetitionMatch, SaveCompetition } from "@/lib/types";

type Show = "ours" | "all";

export default function CompetitionsPage() {
  const { save, table } = useTouchline();
  const competitions = useMemo<SaveCompetition[]>(() => {
    if (!save) return [];
    if (save.competitions?.length) return save.competitions;
    // Saves imported before competitions were read, or set up by hand: just the league.
    if (table.length < 2) return [];
    const rows = table.map((r, i) => ({ ...r, position: i + 1, isUs: r.club === save.clubName }));
    return [{ key: "league", name: save.league, isLeague: true, tables: [{ rows }], matches: [] }];
  }, [save, table]);
  const [picked, setPicked] = useState<string | null>(null);
  const [show, setShow] = useState<Show>("ours");
  if (!save) return null;
  const current = competitions.find((c) => c.key === picked) ?? competitions[0];

  return (
    <div className="fade-in space-y-8">
      <PageHeader
        kicker={save.season}
        title="Competitions"
        description="Every competition you play in this season, read from your .fm save: league tables, groups, results and fixtures."
        actions={save.importedFrom ? <SyncWithFm /> : undefined}
      />
      {!current ? (
        <div className="border border-line bg-panel">
          <EmptyState
            icon={<ListOrdered className="size-5" />}
            title="No competitions yet"
            body="Import your .fm save to see every league, cup and continental competition your club plays in."
            action={<ButtonLink href="/saves/import" variant="secondary">Import .fm save</ButtonLink>}
          />
        </div>
      ) : (
        <>
          <nav className="flex flex-wrap gap-2" aria-label="Competitions">
            {competitions.map((c) => {
              const active = c.key === current.key;
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setPicked(c.key)}
                  className={`inline-flex items-center gap-2 border px-3 py-1.5 text-sm font-medium transition-colors ${active ? "border-pitch-500 bg-pitch-800/50 text-chalk" : "border-line text-fog hover:border-line-strong hover:text-chalk"}`}
                >
                  <CompetitionLogo name={c.name} size={18} />
                  {c.name}
                </button>
              );
            })}
          </nav>
          {!save.competitions?.length && save.importedFrom && (
            <p className="text-sm text-fog">Sync with FM once to load your cups and continental competitions too.</p>
          )}
          <CompetitionView competition={current} show={show} setShow={setShow} />
        </>
      )}
    </div>
  );
}

function CompetitionView({ competition: c, show, setShow }: { competition: SaveCompetition; show: Show; setShow: (s: Show) => void }) {
  const ourMatches = c.matches.filter((m) => m.us);
  const matches = show === "ours" ? ourMatches : c.matches;
  const results = matches.filter((m) => m.played).reverse();
  const upcoming = matches.filter((m) => !m.played);
  const knockout = !c.isLeague && c.tables.length === 0;
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="space-y-6">
        {c.tables.length === 0 && (
          <Panel>
            <PanelHeader kicker={c.name} title={knockout ? "Knockout competition" : "Table"} />
            <p className="px-5 py-4 text-sm text-fog">{knockout ? "No table: this competition is played in knockout rounds. Every round is listed with its results." : "The save holds no table for this competition yet."}</p>
          </Panel>
        )}
        {c.tables.map((t, i) => (
          <StandingsTable key={i} name={c.name} title={c.tables.length > 1 ? `Group ${String.fromCharCode(65 + i)}` : c.isLeague ? "League table" : "Table"} rows={t.rows} />
        ))}
        {knockout && <Rounds matches={c.matches} />}
      </div>
      <div className="space-y-6">
        {c.matches.length > ourMatches.length && (
          <div className="flex gap-2 text-xs">
            {(["ours", "all"] as const).map((s) => (
              <button key={s} type="button" onClick={() => setShow(s)}
                className={`border px-2.5 py-1 font-semibold uppercase tracking-wider ${show === s ? "border-pitch-500 text-chalk" : "border-line text-fog hover:text-chalk"}`}>
                {s === "ours" ? "Our matches" : "All matches"}
              </button>
            ))}
          </div>
        )}
        <MatchList title="Fixtures" kicker={c.name} matches={upcoming} empty="No fixtures left in this competition." />
        <MatchList title="Results" kicker={c.name} matches={results} empty="No matches played yet." />
      </div>
    </div>
  );
}

function StandingsTable({ name, title, rows }: { name: string; title: string; rows: SaveCompetition["tables"][number]["rows"] }) {
  return (
    <Panel>
      <PanelHeader kicker={name} title={title} />
      <div className="overflow-x-auto">
        <table className="tabular w-full text-sm">
          <thead>
            <tr className="text-[0.65rem] uppercase tracking-wider text-mist">
              <th className="py-2 pl-5 text-left font-semibold">#</th>
              <th className="py-2 text-left font-semibold">Club</th>
              {["P", "W", "D", "L", "GF", "GA", "GD"].map((h) => <th key={h} className="hidden py-2 text-right font-semibold sm:table-cell">{h}</th>)}
              <th className="py-2 pr-5 text-right font-semibold">Pts</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.position}-${r.club}`} className={`border-t border-line ${r.isUs ? "bg-pitch-800/40" : ""}`}>
                <td className={`py-2 pl-5 ${r.isUs ? "text-pitch-200" : "text-fog"}`}>{r.position}</td>
                <td className={`py-2 ${r.isUs ? "font-semibold text-chalk" : "text-chalk/90"}`}><span className="flex items-center gap-2"><ClubCrest name={r.club} size={16} />{r.club}</span></td>
                {[r.played, r.won, r.drawn, r.lost, r.gf, r.ga].map((v, i) => <td key={i} className="hidden py-2 text-right text-fog sm:table-cell">{v}</td>)}
                <td className="hidden py-2 text-right text-fog sm:table-cell">{r.gf - r.ga > 0 ? "+" : ""}{r.gf - r.ga}</td>
                <td className="py-2 pr-5 text-right font-semibold text-chalk">{r.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function Rounds({ matches }: { matches: CompetitionMatch[] }) {
  const rounds = new Map<string, CompetitionMatch[]>();
  for (const m of matches) {
    const key = m.round ?? "Round";
    rounds.set(key, [...(rounds.get(key) ?? []), m]);
  }
  return (
    <>
      {[...rounds.entries()].reverse().map(([round, ms]) => (
        <Panel key={round}>
          <PanelHeader kicker={`${ms.filter((m) => m.played).length} of ${ms.length} played`} title={round} />
          <ul>{ms.map((m, i) => <MatchRow key={i} m={m} />)}</ul>
        </Panel>
      ))}
    </>
  );
}

function MatchList({ title, kicker, matches, empty }: { title: string; kicker: string; matches: CompetitionMatch[]; empty: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? matches : matches.slice(0, 12);
  return (
    <Panel>
      <PanelHeader kicker={kicker} title={title} />
      {matches.length === 0 ? <p className="px-5 py-4 text-sm text-fog">{empty}</p> : (
        <ul>{shown.map((m, i) => <MatchRow key={i} m={m} showRound />)}</ul>
      )}
      {matches.length > shown.length && (
        <button type="button" onClick={() => setAll(true)} className="w-full border-t border-line py-2.5 text-xs font-medium text-fog hover:text-chalk">
          Show all {matches.length}
        </button>
      )}
    </Panel>
  );
}

function MatchRow({ m, showRound = false }: { m: CompetitionMatch; showRound?: boolean }) {
  return (
    <li className={`grid grid-cols-[4.5rem_1fr_auto_1fr] items-center gap-3 border-t border-line px-5 py-2.5 text-sm first:border-t-0 ${m.us ? "bg-pitch-800/20" : ""}`}>
      <span className="text-xs text-mist">
        {m.date ? shortDate(m.date) : "TBC"}
        {showRound && m.round && <span className="block truncate text-[0.65rem]">{m.round}</span>}
      </span>
      <span className="truncate text-right text-chalk/90">{m.home}</span>
      {m.played && m.homeGoals !== null && m.awayGoals !== null
        ? <span className="tabular min-w-12 text-center font-semibold text-chalk">{m.homeGoals}–{m.awayGoals}</span>
        : <span className="min-w-12 text-center"><Badge>vs</Badge></span>}
      <span className="truncate text-chalk/90">{m.away}</span>
    </li>
  );
}
