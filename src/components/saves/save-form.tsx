"use client";
import { X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Crest, shortFor } from "@/components/ui/crest";
import { Field, Input, Select } from "@/components/ui/form";
import type { ClubReputation, FootballStyle, SaveInput } from "@/lib/types";

const STYLES: FootballStyle[] = ["Possession", "Gegenpress", "Counter-attacking", "Direct", "Wing play", "Defensive solidity"];
const REPS: ClubReputation[] = ["Local", "Regional", "National", "Continental", "World-class"];

export const EMPTY_SAVE: SaveInput = {
  name: "", clubName: "", clubShort: "", clubColors: ["#1f5c3f", "#e8e4d8"], country: "", league: "", managerName: "",
  season: "2027/28", currentDate: "2027-07-01", reputation: "National", style: "Possession", rivals: [],
  transferBudget: 10_000_000, wageBudget: 250_000, leaguePosition: 1, leagueSize: 20,
};

export function SaveForm({ initial, submitLabel, onSubmit }: { initial: SaveInput; submitLabel: string; onSubmit: (s: SaveInput) => Promise<void> }) {
  const [s, setS] = useState<SaveInput>(initial);
  const [rival, setRival] = useState("");
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof SaveInput>(k: K, v: SaveInput[K]) => setS((x) => ({ ...x, [k]: v }));

  function addRival() {
    const r = rival.trim();
    if (r && !s.rivals.includes(r)) set("rivals", [...s.rivals, r]);
    setRival("");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await onSubmit({ ...s, clubShort: s.clubShort || shortFor(s.clubName), name: s.name || `${s.clubName} career` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-8 lg:grid-cols-3">
      <div className="space-y-8 lg:col-span-2">
        <fieldset className="space-y-4">
          <legend className="kicker mb-3">The club</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Club name"><Input required value={s.clubName} onChange={(e) => set("clubName", e.target.value)} placeholder="e.g. Kingsbridge Athletic" /></Field>
            <Field label="Short code" hint="Used on crests. Leave empty to generate."><Input maxLength={3} value={s.clubShort} onChange={(e) => set("clubShort", e.target.value.toUpperCase())} placeholder={s.clubName ? shortFor(s.clubName) : "KBA"} /></Field>
            <Field label="Country"><Input required value={s.country} onChange={(e) => set("country", e.target.value)} placeholder="e.g. England" /></Field>
            <Field label="League"><Input required value={s.league} onChange={(e) => set("league", e.target.value)} placeholder="e.g. Premier Division" /></Field>
            <Field label="Club reputation">
              <Select value={s.reputation} onChange={(e) => set("reputation", e.target.value as ClubReputation)}>{REPS.map((r) => <option key={r}>{r}</option>)}</Select>
            </Field>
            <Field label="Club colours">
              <div className="flex h-9 items-center gap-2">
                <input type="color" aria-label="Primary colour" value={s.clubColors[0]} onChange={(e) => set("clubColors", [e.target.value, s.clubColors[1]])} className="h-9 w-12 cursor-pointer border border-line-strong bg-ink" />
                <input type="color" aria-label="Secondary colour" value={s.clubColors[1]} onChange={(e) => set("clubColors", [s.clubColors[0], e.target.value])} className="h-9 w-12 cursor-pointer border border-line-strong bg-ink" />
              </div>
            </Field>
          </div>
          <Field label="Rival clubs" hint="Press Enter to add. Derbies get extra coverage.">
            <div className="flex flex-wrap items-center gap-1.5 border border-line-strong bg-ink p-1.5">
              {s.rivals.map((r) => (
                <span key={r} className="inline-flex items-center gap-1 bg-panel-3 px-2 py-1 text-xs text-chalk">
                  {r}
                  <button type="button" aria-label={`Remove ${r}`} onClick={() => set("rivals", s.rivals.filter((x) => x !== r))} className="text-mist hover:text-chalk"><X className="size-3" /></button>
                </span>
              ))}
              <input
                value={rival}
                onChange={(e) => setRival(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addRival(); } }}
                onBlur={addRival}
                placeholder={s.rivals.length ? "" : "e.g. Calder Rovers"}
                className="min-w-32 flex-1 bg-transparent px-1.5 py-1 text-sm text-chalk placeholder:text-mist focus:outline-none"
              />
            </div>
          </Field>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="kicker mb-3">The career</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Save name"><Input value={s.name} onChange={(e) => set("name", e.target.value)} placeholder={s.clubName ? `${s.clubName} career` : "e.g. The Kingsbridge Project"} /></Field>
            <Field label="Manager name"><Input required value={s.managerName} onChange={(e) => set("managerName", e.target.value)} /></Field>
            <Field label="Current season"><Input required value={s.season} onChange={(e) => set("season", e.target.value)} placeholder="2027/28" /></Field>
            <Field label="In-game date"><Input type="date" required value={s.currentDate} onChange={(e) => set("currentDate", e.target.value)} /></Field>
            <Field label="Preferred football style">
              <Select value={s.style} onChange={(e) => set("style", e.target.value as FootballStyle)}>{STYLES.map((r) => <option key={r}>{r}</option>)}</Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="League position"><Input type="number" min={1} value={s.leaguePosition} onChange={(e) => set("leaguePosition", Number(e.target.value))} /></Field>
              <Field label="Teams in league"><Input type="number" min={2} value={s.leagueSize} onChange={(e) => set("leagueSize", Number(e.target.value))} /></Field>
            </div>
            <Field label="Transfer budget (€m)"><Input type="number" min={0} step="any" value={s.transferBudget / 1_000_000} onChange={(e) => set("transferBudget", Math.round(Number(e.target.value) * 1_000_000))} /></Field>
            <Field label="Wage budget (€k per week)"><Input type="number" min={0} step="any" value={s.wageBudget / 1_000} onChange={(e) => set("wageBudget", Math.round(Number(e.target.value) * 1_000))} /></Field>
          </div>
        </fieldset>
        <Button type="submit" loading={busy}>{submitLabel}</Button>
      </div>

      <aside className="h-fit border border-line bg-panel p-5 lg:sticky lg:top-8">
        <p className="kicker mb-4">Preview</p>
        <div className="flex items-center gap-4">
          <Crest short={s.clubShort || shortFor(s.clubName || "New Club")} colors={s.clubColors} size={52} />
          <div className="min-w-0">
            <p className="headline truncate text-xl font-semibold">{s.clubName || "Your club"}</p>
            <p className="truncate text-xs text-fog">{s.league || "League"} · {s.season}</p>
          </div>
        </div>
        <dl className="mt-5 space-y-2 border-t border-line pt-4 text-sm">
          <div className="flex justify-between"><dt className="text-fog">Manager</dt><dd>{s.managerName || "–"}</dd></div>
          <div className="flex justify-between"><dt className="text-fog">Style</dt><dd>{s.style}</dd></div>
          <div className="flex justify-between"><dt className="text-fog">Reputation</dt><dd>{s.reputation}</dd></div>
          <div className="flex justify-between"><dt className="text-fog">Rivals</dt><dd className="truncate pl-4 text-right">{s.rivals.join(", ") || "–"}</dd></div>
        </dl>
      </aside>
    </form>
  );
}
