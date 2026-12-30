"use client";
import { FileUp, HardDrive, Loader2, RefreshCw, Search, ShieldCheck, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { useToast } from "@/components/providers/toast";
import { EMPTY_SAVE, SaveForm } from "@/components/saves/save-form";
import { describeFailures, useCareerSync } from "@/components/saves/use-career-sync";
import { Button } from "@/components/ui/button";
import { Crest } from "@/components/ui/crest";
import { ClubCrest } from "@/components/ui/club-crest";
import { Field, Input, Select } from "@/components/ui/form";
import { Badge, Panel, PanelHeader, PageHeader } from "@/components/ui/panel";
import { canRememberFiles, pickSaveFile, rememberFile } from "@/lib/fm-import/file-handle";
import { newSaveInput } from "@/lib/fm-import/inputs";
import { competitionsIn, type CompetitionNames } from "@/lib/fm-import/map";
import { knownNames, rememberNames } from "@/lib/fm-import/names";
import { readFmSave, searchFmClubs } from "@/lib/fm-import/read-save";
import type { FmClubChoice, FmSaveSummary } from "@/lib/fm-import/types";
import type { SaveInput } from "@/lib/types";

const ROUND: Record<string, string> = { third_round: "3rd round", fourth_round: "4th round", quarter_final: "QF", semi_final: "SF", final: "Final" };

export default function ImportSavePage() {
  const { saves, importFmSave } = useTouchline();
  const { importOthers } = useCareerSync();
  const toast = useToast();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [summary, setSummary] = useState<FmSaveSummary | null>(null);
  const [names, setNames] = useState<CompetitionNames>({});
  const [target, setTarget] = useState<string>("new");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [autoWrite, setAutoWrite] = useState(true);
  const handle = useRef<unknown>(null);
  const file = useRef<File | null>(null);

  async function choose() {
    if (!canRememberFiles()) return input.current?.click();
    try {
      const picked = await pickSaveFile();
      if (!picked) return;
      handle.current = picked.handle;
      read(picked.file);
    } catch {
      input.current?.click();
    }
  }

  async function read(picked: File | undefined, club?: FmClubChoice) {
    if (!picked) return;
    if (!picked.name.toLowerCase().endsWith(".fm")) { setError("Pick a Football Manager save: a file ending in .fm."); return; }
    file.current = picked;
    setError(null); setSummary(null); setStage(club ? `Reading ${club.clubName}` : "Starting the save reader");
    try {
      const s = await readFmSave(picked, setStage, club ? { uid: club.clubUid } : undefined);
      if (!s.club) throw new Error("This save has no club under your management right now, so there is nothing to import. Load a save where you have a job.");
      setSummary(s);
      setNames(knownNames(s).competitions);
      const match = saves.find((x) => !x.isDemo && !x.shared && x.clubName === s.club!.name);
      setTarget(match?.id ?? "new");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setStage(null);
    }
  }

  const comps = useMemo(() => (summary ? competitionsIn(summary) : []), [summary]);
  const initial = useMemo<SaveInput | null>(() => {
    if (!summary) return null;
    return newSaveInput(summary, EMPTY_SAVE);
  }, [summary]);
  const targetSave = saves.find((s) => s.id === target);

  async function run(inputForSave: SaveInput, into?: string) {
    if (!summary) return;
    setBusy(true);
    try {
      rememberNames(summary, inputForSave, names);
      const res = await importFmSave(summary, inputForSave, names, { intoSaveId: into, autoWrite, onProgress: setProgress });
      await rememberFile(res.save.id, handle.current);
      // The other managers in the file come along, so you can switch between their clubs.
      const rest = file.current ? await importOthers(file.current, summary, res.save, { autoWrite, onProgress: setProgress }) : null;
      if (rest?.failed.length) toast("error", describeFailures(rest));
      const others = (rest?.addedClubs.length ?? 0) + (rest?.updated ?? 0);
      const written = res.stories + (rest?.stories ?? 0);
      const extra = others ? ` ${others} other ${others === 1 ? "club" : "clubs"} in this save came along: switch at the top of the page.` : "";
      const stories = extra + (written ? ` The newsroom filed ${written} ${written === 1 ? "story" : "stories"}.${res.review ? ` Your ${res.review} Year in Review is ready.` : ""}` : "");
      toast("success", into
        ? `${res.save.name} is up to date: ${res.added} new ${res.added === 1 ? "event" : "events"}.${stories}`
        : `${res.save.clubName} imported with ${res.added} events and ${res.fixtures} upcoming fixtures.${stories}`);
      router.push(res.review ? "/year-in-review" : res.stories ? "/newsroom" : "/");
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  const played = summary?.fixtures.filter((f) => f.played && f.homeGoals !== null).length ?? 0;
  const upcoming = summary?.fixtures.filter((f) => !f.played).length ?? 0;
  const us = summary?.table?.rows.find((r) => r.isUs);

  return (
    <div className="fade-in space-y-8">
      <PageHeader
        kicker="Import"
        title="Import a Football Manager save"
        description="Pick a .fm save from FM26 or FM27. Every manager's club, results, fixtures, league table and top performers come straight into the newsroom."
      />

      <Panel>
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); handle.current = null; read(e.dataTransfer.files[0]); }}
          className={`flex flex-col items-center gap-4 px-6 py-12 text-center transition-colors ${dragging ? "bg-pitch-500/10" : ""}`}
        >
          {stage ? <Loader2 className="size-8 animate-spin text-pitch-300" /> : <FileUp className="size-8 text-pitch-300" />}
          <div>
            <p className="headline text-xl font-semibold">{stage ?? (summary ? "Pick another save" : "Drop your .fm save here")}</p>
            <p className="mt-1 text-sm text-fog">
              {stage
                ? "The first read downloads the save reader (about 30 MB). Reading a save takes a minute or two, longer for big ones."
                : "Saves live in Documents › Sports Interactive › Football Manager 27 (or 26) › games."}
            </p>
          </div>
          <input ref={input} type="file" accept=".fm" className="hidden" onChange={(e) => { handle.current = null; read(e.target.files?.[0]); e.target.value = ""; }} />
          <Button variant="secondary" disabled={!!stage || busy} icon={<HardDrive className="size-4" />} onClick={choose}>Choose a save file</Button>
          <p className="flex items-center gap-1.5 text-xs text-mist"><ShieldCheck className="size-3.5" /> Your save is read in this browser and never uploaded.</p>
          {error && <p className="max-w-xl text-sm text-loss">{error}</p>}
        </div>
      </Panel>

      {summary && initial && (
        <>
          <Panel>
            <PanelHeader kicker={`${summary.game} · build ${summary.build}`} title="What we found" />
            <div className="grid gap-6 p-5 md:grid-cols-[1fr_1fr]">
              <div className="flex items-center gap-4">
                <Crest short={initial.clubShort} colors={initial.clubColors} size={52} />
                <div>
                  <p className="headline text-xl font-semibold">{summary.club!.name}</p>
                  <p className="text-sm text-fog">{summary.club!.managerName ?? "Manager unknown"} · in-game date {summary.gameDate ?? "unknown"}</p>
                </div>
              </div>
              <dl className="grid grid-cols-3 gap-3 text-sm">
                <Stat label="Results" value={played} />
                <Stat label="Upcoming" value={upcoming} />
                <Stat label="League" value={us ? `${us.position}/${summary.table!.rows.length}` : "–"} />
              </dl>
            </div>
            {!summary.knownBuild && (
              <p className="border-t border-line px-5 py-3 text-xs text-draw">This FM build hasn&apos;t been verified by the save reader yet. Check the results below look right.</p>
            )}
            {summary.warnings.length > 0 && (
              <p className="border-t border-line px-5 py-3 text-xs text-fog">Some parts could not be read and were skipped: {summary.warnings.join(", ")}.</p>
            )}
          </Panel>

          {file.current && (
            <WhoseCareer summary={summary} file={file.current} busy={!!stage || busy} onPick={(c) => read(file.current!, c)} />
          )}

          {comps.some((c) => !c.isLeague) && (
            <Panel>
              <PanelHeader kicker="Competitions" title="Competitions" />
              <p className="px-5 pt-4 text-sm text-fog">Names are filled in from your save. League matches use the league name below. Change any name you like and later imports remember it.</p>
              <ul className="grid gap-3 p-5 sm:grid-cols-2">
                {comps.filter((c) => !c.isLeague).map((c) => (
                  <li key={c.id}>
                    <Field label={`${c.matches} ${c.matches === 1 ? "match" : "matches"} · ${c.example}${c.rounds.length ? ` · ${c.rounds.map((r) => ROUND[r] ?? r).join(", ")}` : ""}`}>
                      <Input value={names[c.id] ?? ""} placeholder="e.g. FA Cup, Champions League, Friendly" onChange={(e) => setNames((n) => ({ ...n, [c.id]: e.target.value }))} />
                    </Field>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {progress && (
            <Panel className="flex items-center gap-3 px-5 py-4">
              <Loader2 className="size-5 animate-spin text-pitch-300" />
              <p className="text-sm text-chalk">{progress}</p>
            </Panel>
          )}

          <label className="flex items-start gap-3 text-sm text-chalk">
            <input type="checkbox" checked={autoWrite} onChange={(e) => setAutoWrite(e.target.checked)} className="mt-0.5 size-4 accent-pitch-500" />
            <span>Write the news automatically<span className="block text-xs text-fog">Match reports for the newest results, transfer and injury stories, a season round-up and fan reactions to your latest match.</span></span>
          </label>

          <Panel>
            <PanelHeader kicker="Destination" title="Where should it go?" />
            <div className="flex flex-wrap items-end gap-4 p-5">
              <Field label="Import into" className="min-w-72">
                <Select value={target} onChange={(e) => setTarget(e.target.value)}>
                  <option value="new">A new save</option>
                  {saves.filter((s) => !s.isDemo && !s.shared).map((s) => <option key={s.id} value={s.id}>Update {s.name}</option>)}
                </Select>
              </Field>
              {targetSave && (
                <Button loading={busy} icon={<RefreshCw className="size-4" />} onClick={() => run({ ...stripMeta(targetSave), ...pickProgress(initial) }, targetSave.id)}>
                  Update {targetSave.clubName}
                </Button>
              )}
            </div>
            {targetSave && (
              <p className="px-5 pb-5 text-sm text-fog">
                Adds results you don&apos;t have yet, refreshes the table and upcoming fixtures, and moves the in-game date to {summary.gameDate}. Your articles and own events stay as they are.
                {targetSave.clubName !== summary.club!.name && <> <Badge tone="amber">Different club</Badge> This save is {targetSave.clubName}, the file is {summary.club!.name}.</>}
              </p>
            )}
          </Panel>

          {target === "new" && (
            <section className="space-y-3">
              <p className="kicker">Check the details. Everything is filled in from your save; anything you change is remembered for next time.</p>
              <SaveForm key={summary.saveName + summary.gameDate} initial={initial} submitLabel={busy ? "Importing…" : "Import save"} onSubmit={(s) => run(s)} />
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="border border-line bg-panel-2 px-3 py-2">
      <dt className="text-xs text-fog">{label}</dt>
      <dd className="headline text-lg font-semibold">{value}</dd>
    </div>
  );
}

function stripMeta(s: SaveInput & { id?: string; createdAt?: string; updatedAt?: string }): SaveInput {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, createdAt, updatedAt, ...rest } = s;
  return rest;
}

/** What changes between two reads of the same career. Everything else stays as the user set it. */
function pickProgress(s: SaveInput): Partial<SaveInput> {
  return { season: s.season, currentDate: s.currentDate, leaguePosition: s.leaguePosition, leagueSize: s.leagueSize, wageBudget: s.wageBudget, transferBudget: s.transferBudget, style: s.style };
}

/** Pick whose career this import is: one of the save's human managers, or any club in it. */
function WhoseCareer({ summary, file, busy, onPick }: { summary: FmSaveSummary; file: File; busy: boolean; onPick: (c: FmClubChoice) => void }) {
  const humans = summary.humans ?? [];
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<FmClubChoice[] | null>(null);
  const [searching, setSearching] = useState(false);
  const current = summary.clubUid;
  async function search() {
    setSearching(true);
    try { setFound(await searchFmClubs(file, query)); } catch { setFound([]); } finally { setSearching(false); }
  }
  const choice = (c: FmClubChoice, sub: string) => {
    const active = c.clubUid === current;
    return (
      <button key={c.clubUid} type="button" disabled={busy || active} onClick={() => onPick(c)}
        className={`flex items-center gap-3 border px-3 py-2.5 text-left transition-colors ${active ? "border-pitch-500 bg-pitch-800/40" : "border-line hover:border-line-strong disabled:opacity-60"}`}>
        <ClubCrest name={c.clubName} uid={c.clubUid} size={30} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-chalk">{c.clubName}</span>
          <span className="block truncate text-xs text-fog">{sub}</span>
        </span>
        {active && <span className="ml-auto"><Badge tone="green">{humans.length > 1 ? "Opens first" : "Importing"}</Badge></span>}
      </button>
    );
  };
  return (
    <Panel>
      <PanelHeader kicker={humans.length > 1 ? `${humans.length} human managers` : "Career"} title={humans.length > 1 ? "Clubs in this save" : "Whose career is this?"} />
      <div className="space-y-4 p-5">
        {humans.length > 1 && (
          <p className="text-sm text-fog">This is a multiplayer save. All {humans.length} clubs are imported in one go, each with its own news, and you switch between them at the top of the page. Pick the one to open first.</p>
        )}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {humans.map((h) => choice(h, h.managerName ?? "Human manager"))}
        </div>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); search(); }}>
          <Field label="Or follow another club in this save" className="min-w-64 flex-1">
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Club name" />
          </Field>
          <Button type="submit" variant="secondary" loading={searching} disabled={busy || query.trim().length < 2} icon={<Search className="size-4" />}>Find</Button>
        </form>
        {found && (found.length === 0
          ? <p className="text-sm text-fog">No club in this save matches &quot;{query}&quot;.</p>
          : <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{found.map((c) => choice(c, humans.find((h) => h.clubUid === c.clubUid)?.managerName ?? "AI-managed club"))}</div>)}
        {summary.club && !summary.club.isHuman && (
          <p className="flex items-center gap-1.5 text-xs text-draw"><UserRound className="size-3.5" /> {summary.club.name} isn&apos;t run by a human manager, so fill in the manager&apos;s name below.</p>
        )}
      </div>
    </Panel>
  );
}
