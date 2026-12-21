"use client";
import { FileUp, HardDrive, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { useToast } from "@/components/providers/toast";
import { EMPTY_SAVE, SaveForm } from "@/components/saves/save-form";
import { Button } from "@/components/ui/button";
import { Crest, colorsFor, shortFor } from "@/components/ui/crest";
import { Field, Input, Select } from "@/components/ui/form";
import { Badge, Panel, PanelHeader, PageHeader } from "@/components/ui/panel";
import { canRememberFiles, pickSaveFile, rememberFile } from "@/lib/fm-import/file-handle";
import { competitionsIn, saveInputFrom, type CompetitionNames } from "@/lib/fm-import/map";
import { knownNames, rememberNames } from "@/lib/fm-import/names";
import { readFmSave } from "@/lib/fm-import/read-save";
import type { FmSaveSummary } from "@/lib/fm-import/types";
import type { SaveInput } from "@/lib/types";

const ROUND: Record<string, string> = { third_round: "3rd round", fourth_round: "4th round", quarter_final: "QF", semi_final: "SF", final: "Final" };

export default function ImportSavePage() {
  const { saves, importFmSave } = useTouchline();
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

  async function read(file: File | undefined) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".fm")) { setError("Pick a Football Manager save: a file ending in .fm."); return; }
    setError(null); setSummary(null); setStage("Starting the save reader");
    try {
      const s = await readFmSave(file, setStage);
      if (!s.club) throw new Error("This save has no club under your management right now, so there is nothing to import. Load a save where you have a job.");
      setSummary(s);
      setNames(knownNames(s).competitions);
      const match = saves.find((x) => !x.isDemo && x.clubName === s.club!.name);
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
    const s = saveInputFrom(summary, EMPTY_SAVE);
    const known = knownNames(summary);
    return { ...s, country: known.country ?? "", league: known.league ?? "", clubShort: shortFor(s.clubName), clubColors: colorsFor(s.clubName) };
  }, [summary]);
  const targetSave = saves.find((s) => s.id === target);

  async function run(inputForSave: SaveInput, into?: string) {
    if (!summary) return;
    setBusy(true);
    try {
      rememberNames(summary, inputForSave, names);
      const res = await importFmSave(summary, inputForSave, names, { intoSaveId: into, autoWrite, onProgress: setProgress });
      await rememberFile(res.save.id, handle.current);
      const stories = res.stories ? ` The newsroom filed ${res.stories} ${res.stories === 1 ? "story" : "stories"}.${res.review ? ` Your ${res.review} Year in Review is ready.` : ""}` : "";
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
        description="Pick a .fm save from FM26 or FM27. Your club, results, fixtures, league table and top performers come straight into the newsroom."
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

          {comps.some((c) => !c.isLeague) && (
            <Panel>
              <PanelHeader kicker="Competitions" title="Name your competitions" />
              <p className="px-5 pt-4 text-sm text-fog">FM saves don&apos;t store competition names. League matches use the league name you set below. Name the others once and every later import remembers them.</p>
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
                  {saves.filter((s) => !s.isDemo).map((s) => <option key={s.id} value={s.id}>Update {s.name}</option>)}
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
              <p className="kicker">Check the details. FM saves don&apos;t store country or league names; what you type here is remembered for next time.</p>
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
