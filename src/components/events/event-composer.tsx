"use client";
import { useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import type { EventType, Save, SaveEventInput, TransferDetails } from "@/lib/types";
import { EVENT_TYPES, TRANSFER_TYPES } from "./event-types";

const list = (s: string) => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
const STATUSES: NonNullable<TransferDetails["status"]>[] = ["Interest", "Bid", "Rejected", "Negotiating", "Medical", "Completed", "Wants out"];

export interface ComposerPreset {
  type?: EventType;
  transfer?: Partial<TransferDetails>;
}

/**
 * One form for every kind of event. What it creates goes into the save's
 * shared history, so every other section (news, reports, documentary) sees it.
 */
export function EventComposer({
  allowed, preset, submitLabel = "Log event and write story", onSubmit,
}: {
  allowed?: EventType[];
  preset?: ComposerPreset;
  submitLabel?: string;
  onSubmit: (input: SaveEventInput) => Promise<void>;
}) {
  const { save } = useTouchline();
  const types = EVENT_TYPES.filter((t) => !allowed || allowed.includes(t.type));
  const [type, setType] = useState<EventType>(preset?.type ?? types[0].type);
  const [f, setF] = useState<Record<string, string>>(() => initialFields(save, preset));
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  if (!save) return null;

  const isMatch = type === "match_result";
  const isTransfer = TRANSFER_TYPES.includes(type);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!save) return;
    setBusy(true);
    try {
      await onSubmit(toEventInput(save, type, f));
      setF(initialFields(save, { type }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="What happened?" className="sm:col-span-2">
          <Select value={type} onChange={(e) => {
            const t = e.target.value as EventType;
            setType(t);
            if (t === "signing") setF((x) => ({ ...x, toClub: save.clubName, fromClub: x.fromClub === save.clubName ? "" : x.fromClub, status: "Completed" }));
            if (t === "sale") setF((x) => ({ ...x, fromClub: save.clubName, toClub: x.toClub === save.clubName ? "" : x.toClub, status: "Completed" }));
          }}>
            {types.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}
          </Select>
        </Field>
        <Field label="In-game date"><Input type="date" required value={f.date} onChange={set("date")} /></Field>
      </div>

      {isMatch && (
        <>
          <div className="grid items-end gap-3 sm:grid-cols-[1fr_4.5rem_4.5rem_1fr]">
            <Field label="Home team"><Input required value={f.homeTeam} onChange={set("homeTeam")} /></Field>
            <Field label="Home"><Input type="number" min={0} required value={f.homeScore} onChange={set("homeScore")} className="text-center" /></Field>
            <Field label="Away"><Input type="number" min={0} required value={f.awayScore} onChange={set("awayScore")} className="text-center" /></Field>
            <Field label="Away team"><Input required value={f.awayTeam} onChange={set("awayTeam")} /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Competition"><Input required value={f.competition} onChange={set("competition")} /></Field>
            <Field label="Goal scorers" hint="Comma separated, e.g. Seixas 23', Reid 71'"><Input value={f.scorers} onChange={set("scorers")} /></Field>
            <Field label="Red cards"><Input value={f.redCards} onChange={set("redCards")} placeholder="Optional" /></Field>
            <Field label="Injuries"><Input value={f.injuries} onChange={set("injuries")} placeholder="Optional" /></Field>
          </div>
          <Field label="Important match events"><Textarea value={f.keyEvents} onChange={set("keyEvents")} placeholder="Penalty saved on the hour, late VAR drama..." /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tactical context"><Textarea value={f.tacticalContext} onChange={set("tacticalContext")} placeholder="Switched to a back three at half-time..." /></Field>
            <Field label="Manager comments"><Textarea value={f.managerComments} onChange={set("managerComments")} placeholder="What did you say afterwards?" /></Field>
          </div>
        </>
      )}

      {isTransfer && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Player name"><Input required value={f.player} onChange={set("player")} /></Field>
          <Field label="Age"><Input type="number" min={14} max={45} value={f.age} onChange={set("age")} /></Field>
          <Field label="Position"><Input value={f.position} onChange={set("position")} placeholder="ST, CM, GK..." /></Field>
          <Field label="Current club"><Input required value={f.fromClub} onChange={set("fromClub")} /></Field>
          <Field label="Interested / new club"><Input required value={f.toClub} onChange={set("toClub")} /></Field>
          <Field label="Fee (€m)"><Input type="number" min={0} step={0.1} value={f.fee} onChange={set("fee")} /></Field>
          <Field label="Contract situation"><Input value={f.contract} onChange={set("contract")} placeholder="18 months left" /></Field>
          <Field label="Transfer status">
            <Select value={f.status} onChange={set("status")}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</Select>
          </Field>
        </div>
      )}

      {!isMatch && !isTransfer && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Headline summary" className="sm:col-span-2"><Input required value={f.title} onChange={set("title")} placeholder="e.g. Callum Reid ruled out for six weeks" /></Field>
          <Field label="Players involved" hint="Comma separated"><Input value={f.players} onChange={set("players")} /></Field>
          <Field label="Other clubs involved" hint="Comma separated"><Input value={f.clubs} onChange={set("clubs")} /></Field>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={isMatch || isTransfer ? "Extra details for journalists" : "What happened, in your words"} className="sm:col-span-2">
          <Textarea value={f.description} onChange={set("description")} placeholder="Any context the press should know." />
        </Field>
        <Field label="How big is this story?">
          <Select value={f.importance} onChange={set("importance")}>
            <option value="1">Minor</option>
            <option value="2">Significant</option>
            <option value="3">Major storyline</option>
          </Select>
        </Field>
      </div>

      <Button type="submit" loading={busy}>{submitLabel}</Button>
    </form>
  );
}

function initialFields(save: Save | null, preset?: ComposerPreset): Record<string, string> {
  const t = preset?.transfer ?? {};
  return {
    date: save?.currentDate ?? new Date().toISOString().slice(0, 10),
    homeTeam: save?.clubName ?? "", awayTeam: "", homeScore: "0", awayScore: "0",
    competition: save?.league ?? "", scorers: "", redCards: "", injuries: "", keyEvents: "", tacticalContext: "", managerComments: "",
    player: t.player ?? "", age: t.age ? String(t.age) : "", position: t.position ?? "",
    fromClub: t.fromClub ?? "", toClub: t.toClub ?? save?.clubName ?? "", fee: t.fee ? String(t.fee / 1_000_000) : "",
    contract: t.contract ?? "", status: t.status ?? "Interest",
    title: "", players: "", clubs: "", description: "", importance: "2",
  };
}

function toEventInput(save: Save, type: EventType, f: Record<string, string>): SaveEventInput {
  const base = { type, date: f.date, description: f.description || undefined, importance: Number(f.importance) as 1 | 2 | 3 };
  if (type === "match_result") {
    const hs = Number(f.homeScore), as = Number(f.awayScore);
    const home = f.homeTeam === save.clubName;
    const opp = home ? f.awayTeam : f.homeTeam;
    const us = home ? hs : as, them = home ? as : hs;
    const verb = us > them ? "Beat" : us < them ? "Lost to" : "Drew with";
    const scorers = list(f.scorers);
    return {
      ...base,
      title: `${verb} ${opp} ${us}-${them}${home ? "" : " (away)"}`,
      players: Array.from(new Set(scorers.map((s) => s.replace(/\s+\d.*$/, "")))),
      clubs: [opp],
      importance: save.rivals.includes(opp) ? 3 : base.importance,
      match: {
        homeTeam: f.homeTeam, awayTeam: f.awayTeam, homeScore: hs, awayScore: as, competition: f.competition, scorers,
        redCards: list(f.redCards), injuries: list(f.injuries), keyEvents: f.keyEvents || undefined,
        tacticalContext: f.tacticalContext || undefined, managerComments: f.managerComments || undefined,
      },
    };
  }
  if (TRANSFER_TYPES.includes(type)) {
    const status = f.status as TransferDetails["status"];
    const fee = f.fee ? Math.round(Number(f.fee) * 1_000_000) : undefined;
    const title =
      type === "signing" ? `Signed ${f.player} from ${f.fromClub}`
      : type === "sale" ? `Sold ${f.player} to ${f.toClub}`
      : `${f.player}: ${status?.toLowerCase()} (${f.fromClub} to ${f.toClub})`;
    return {
      ...base, title,
      players: [f.player],
      clubs: [f.fromClub, f.toClub].filter((c) => c && c !== save.clubName),
      transfer: { player: f.player, age: f.age ? Number(f.age) : undefined, position: f.position || undefined, fromClub: f.fromClub, toClub: f.toClub, fee, contract: f.contract || undefined, status },
    };
  }
  return { ...base, title: f.title, players: list(f.players), clubs: list(f.clubs) };
}
