"use client";
import { BookOpen, Film } from "lucide-react";
import { useMemo, useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { labelFor } from "@/components/events/event-types";
import { Badge, EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { Photo } from "@/components/ui/photo";
import { date } from "@/lib/format";

export default function DocumentaryPage() {
  const { save, events } = useTouchline();
  const [majorOnly, setMajorOnly] = useState(false);
  const months = useMemo(() => {
    const list = [...events].filter((e) => !majorOnly || e.importance >= 2).sort((a, b) => a.date.localeCompare(b.date));
    const map = new Map<string, typeof list>();
    for (const e of list) { const k = e.date.slice(0, 7); map.set(k, [...(map.get(k) ?? []), e]); }
    return [...map.entries()];
  }, [events, majorOnly]);
  if (!save) return null;

  return (
    <div className="fade-in space-y-8">
      <div className="relative overflow-hidden border border-line">
        <Photo name="crowd" className="absolute inset-0 size-full opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/80 to-ink/30" />
        <div className="relative px-6 py-12 md:px-10 md:py-16">
          <p className="kicker mb-3 flex items-center gap-2"><Film className="size-3.5" /> Career Documentary</p>
          <h1 className="headline max-w-2xl text-4xl font-semibold md:text-5xl">{save.clubName}: The {save.managerName.split(" ").at(-1)} Years</h1>
          <p className="mt-3 max-w-xl text-sm text-fog">Every event you log becomes part of this timeline. Cinematic chapters and season summaries are written from it in a later phase.</p>
        </div>
      </div>

      <PageHeader
        title="Timeline"
        description={`${events.length} moments so far`}
        actions={
          <div className="flex border border-line">
            {[["All moments", false], ["Major only", true]].map(([l, v]) => (
              <button key={l as string} onClick={() => setMajorOnly(v as boolean)} className={`px-3 py-1.5 text-xs ${majorOnly === v ? "bg-panel-3 text-chalk" : "text-fog hover:text-chalk"}`}>{l as string}</button>
            ))}
          </div>
        }
      />

      {months.length === 0 ? (
        <Panel><EmptyState icon={<BookOpen className="size-5" />} title="The story hasn't started" body="Log events in the newsroom and they will appear here in order." /></Panel>
      ) : (
        <ol className="relative space-y-10 border-l border-line pl-6 md:pl-10">
          {months.map(([month, evs]) => (
            <li key={month}>
              <span className="absolute -left-[5px] mt-1.5 size-2.5 rounded-full border-2 border-ink bg-pitch-400" />
              <h2 className="headline text-xl font-semibold">{date(`${month}-01`, { month: "long", year: "numeric" })}</h2>
              <ul className="mt-4 space-y-3">
                {evs.map((e) => (
                  <li key={e.id} className={`border bg-panel px-5 py-4 ${e.importance === 3 ? "border-pitch-700" : "border-line"}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-mist">{date(e.date, { day: "numeric", month: "short" })}</span>
                      <Badge tone={e.importance === 3 ? "green" : "neutral"}>{labelFor(e.type)}</Badge>
                    </div>
                    <p className={`mt-1.5 ${e.importance === 3 ? "headline text-lg font-semibold" : "text-sm"} text-chalk`}>{e.title}</p>
                    {e.description && <p className="mt-1 text-sm text-fog">{e.description}</p>}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
