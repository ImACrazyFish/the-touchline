"use client";
import { PenLine, X } from "lucide-react";
import { useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { useToast } from "@/components/providers/toast";
import { EventComposer, type ComposerPreset } from "@/components/events/event-composer";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form";
import { Panel, PanelHeader } from "@/components/ui/panel";
import type { ArticleAngle } from "@/lib/ai/prompt";
import { shortDate } from "@/lib/format";
import type { EventType, SaveEvent } from "@/lib/types";
import { DraftDesk, type DeskState } from "./draft-desk";

/**
 * Log a new event (or pick one from history), then generate and refine a story.
 * Used by Newsroom, Match Reports and Transfer Insider with different filters.
 */
export function StoryStudio({
  title = "File a new story", kicker = "Newsroom", allowed, angle, preset, open, onClose, eventFilter,
}: {
  title?: string; kicker?: string; allowed?: EventType[]; angle?: ArticleAngle; preset?: ComposerPreset;
  open: boolean; onClose: () => void; eventFilter?: (e: SaveEvent) => boolean;
}) {
  const { addEvent, generateDraft, events } = useTouchline();
  const toast = useToast();
  const [desk, setDesk] = useState<DeskState | null>(null);
  const [tab, setTab] = useState<"new" | "existing">("new");
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const pool = events.filter(eventFilter ?? (() => true));

  async function write(event: SaveEvent) {
    const res = await generateDraft(event, { angle });
    setDesk({ event, draft: res.draft, source: res.source, variant: 0, angle });
  }

  if (desk) return <DraftDesk state={desk} onChange={setDesk} onDone={() => { setDesk(null); onClose(); }} />;
  if (!open) return null;

  return (
    <Panel className="fade-in">
      <PanelHeader
        kicker={kicker}
        title={title}
        action={<button onClick={onClose} className="text-mist hover:text-chalk" aria-label="Close"><X className="size-4" /></button>}
      />
      <div className="flex gap-1 border-b border-line px-5 pt-3">
        {(["new", "existing"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`-mb-px border-b-2 px-3 pb-2.5 text-sm transition-colors ${tab === t ? "border-pitch-400 text-chalk" : "border-transparent text-fog hover:text-chalk"}`}>
            {t === "new" ? "Log a new event" : "Write about a logged event"}
          </button>
        ))}
      </div>
      <div className="p-5">
        {tab === "new" ? (
          <EventComposer
            allowed={allowed}
            preset={preset}
            onSubmit={async (input) => {
              try {
                const ev = await addEvent(input);
                toast("success", "Event added to your save's history.");
                await write(ev);
              } catch (err) {
                toast("error", (err as Error).message);
              }
            }}
          />
        ) : pool.length === 0 ? (
          <p className="text-sm text-fog">No matching events logged yet.</p>
        ) : (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <Field label="Event" className="flex-1">
              <Select value={pick} onChange={(e) => setPick(e.target.value)}>
                <option value="">Choose an event…</option>
                {pool.map((e) => <option key={e.id} value={e.id}>{shortDate(e.date)} · {e.title}</option>)}
              </Select>
            </Field>
            <Button
              icon={<PenLine className="size-4" />}
              disabled={!pick}
              loading={busy}
              onClick={async () => {
                const ev = pool.find((e) => e.id === pick);
                if (!ev) return;
                setBusy(true);
                try { await write(ev); } catch (err) { toast("error", (err as Error).message); } finally { setBusy(false); }
              }}
            >
              Write story
            </Button>
          </div>
        )}
      </div>
    </Panel>
  );
}
