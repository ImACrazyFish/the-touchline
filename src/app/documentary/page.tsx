"use client";
import { Award, BookOpen, Clapperboard, Film, PenLine, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useChapters, type ChapterEntry } from "@/components/documentary/use-chapters";
import { labelFor } from "@/components/events/event-types";
import { useTouchline } from "@/components/providers/touchline";
import { useToast } from "@/components/providers/toast";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { Photo } from "@/components/ui/photo";
import { rewriteVariant, storyEvents } from "@/lib/documentary/chapters";
import { date } from "@/lib/format";
import { buildYearReview, seasonLabel } from "@/lib/review/year-review";

export default function DocumentaryPage() {
  const { save, events, writeChapter, canEdit } = useTouchline();
  const toast = useToast();
  const chapters = useChapters();
  const [majorOnly, setMajorOnly] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [batch, setBatch] = useState<string | null>(null);

  const story = useMemo(() => storyEvents(events), [events]);
  const months = useMemo(() => {
    const list = [...story].filter((e) => !majorOnly || e.importance >= 2).sort((a, b) => a.date.localeCompare(b.date));
    const map = new Map<string, typeof list>();
    for (const e of list) { const k = e.date.slice(0, 7); map.set(k, [...(map.get(k) ?? []), e]); }
    return [...map.entries()];
  }, [story, majorOnly]);

  // Group chapters by season (prologue first).
  const seasons = useMemo(() => {
    const map = new Map<string, { year: number | null; items: ChapterEntry[] }>();
    for (const c of chapters) {
      const k = c.plan.year === null ? "prologue" : String(c.plan.year);
      map.set(k, { year: c.plan.year, items: [...(map.get(k)?.items ?? []), c] });
    }
    return [...map.values()];
  }, [chapters]);

  if (!save) return null;
  const written = chapters.filter((c) => c.article).length;
  const missing = chapters.filter((c) => !c.article && c.plan.complete);

  async function write(c: ChapterEntry) {
    setBusy(c.plan.key);
    try {
      await writeChapter(c.plan, c.article ? rewriteVariant() : 0);
      toast("success", `Chapter ${c.number} is ready.`);
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function writeAll() {
    for (const [i, c] of missing.entries()) {
      setBatch(`Writing chapter ${i + 1} of ${missing.length}`);
      try { await writeChapter(c.plan); } catch (err) { toast("error", (err as Error).message); break; }
    }
    setBatch(null);
    toast("success", "The documentary is up to date.");
  }

  return (
    <div className="fade-in space-y-10">
      <div className="relative overflow-hidden border border-line">
        <Photo name="crowd" className="absolute inset-0 size-full opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/80 to-ink/30" />
        <div className="relative px-6 py-12 md:px-10 md:py-16">
          <p className="kicker mb-3 flex items-center gap-2"><Film className="size-3.5" /> Career Documentary</p>
          <h1 className="headline max-w-2xl text-4xl font-semibold md:text-6xl">{save.clubName}: The {save.managerName.split(" ").at(-1)} Years</h1>
          <p className="mt-4 max-w-xl text-sm text-fog">
            Your save, told as a documentary series. Each season has three acts, written from everything that happened, and every chapter picks up where the last one left off.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <span className="text-sm text-chalk">{written} of {chapters.length} chapters written</span>
            {canEdit && missing.length > 0 && (
              <Button onClick={writeAll} loading={!!batch} icon={<Clapperboard className="size-4" />}>{batch ?? `Write ${missing.length} missing chapter${missing.length > 1 ? "s" : ""}`}</Button>
            )}
          </div>
        </div>
      </div>

      {chapters.length === 0 ? (
        <Panel><EmptyState icon={<BookOpen className="size-5" />} title="The story hasn't started" body="Sync with FM or log events, and the chapters of your documentary will appear here." /></Panel>
      ) : (
        seasons.map(({ year, items }) => (
          <section key={year ?? "prologue"}>
            {year !== null ? <SeasonStrip year={year} /> : <h2 className="headline mb-4 text-2xl font-semibold">Before it began</h2>}
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {items.map((c) => <ChapterCard key={c.plan.key} c={c} busy={busy === c.plan.key} disabled={!!batch} onWrite={canEdit ? () => write(c) : undefined} />)}
            </div>
          </section>
        ))
      )}

      <section>
        <PageHeader
          title="Timeline"
          description={`${story.length} moments so far`}
          actions={
            <div className="flex border border-line">
              {[["All moments", false], ["Major only", true]].map(([l, v]) => (
                <button key={l as string} onClick={() => setMajorOnly(v as boolean)} className={`px-3 py-1.5 text-xs ${majorOnly === v ? "bg-panel-3 text-chalk" : "text-fog hover:text-chalk"}`}>{l as string}</button>
              ))}
            </div>
          }
        />
        {months.length > 0 && (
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
                      {e.description && <p className="mt-1 line-clamp-3 text-sm text-fog">{e.description}</p>}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

/** The season's numbers come straight from the Year in Review. */
function SeasonStrip({ year }: { year: number }) {
  const { save, events } = useTouchline();
  const r = useMemo(() => (save ? buildYearReview(save, storyEvents(events), year) : null), [save, events, year]);
  if (!r) return null;
  const rec = r.record;
  const top = r.topScorers[0];
  return (
    <div className="mb-4 flex flex-col gap-3 border-b border-line pb-4 md:flex-row md:items-end md:justify-between">
      <div>
        <p className="kicker mb-1">Season</p>
        <h2 className="headline text-3xl font-semibold">{seasonLabel(year)}</h2>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        {rec.played > 0 && (
          <>
            <span className="tabular"><span className="text-win">{rec.won}W</span> <span className="text-draw">{rec.drawn}D</span> <span className="text-loss">{rec.lost}L</span></span>
            <span className="tabular text-fog">{rec.gf}–{rec.ga}</span>
          </>
        )}
        {r.finish && <span className="text-fog">{r.finish.split(" · ")[0]}</span>}
        {top && <span className="text-fog">Top scorer <span className="text-chalk">{top.name}</span> ({top.goals})</span>}
        <Link href="/year-in-review" className="inline-flex items-center gap-1.5 text-pitch-200 hover:text-chalk"><Award className="size-4" />Year in Review</Link>
      </div>
    </div>
  );
}

function ChapterCard({ c, busy, disabled, onWrite }: { c: ChapterEntry; busy: boolean; disabled: boolean; onWrite?: () => void }) {
  const p = c.plan;
  const a = c.article;
  const rec = p.record;
  return (
    <Panel className={`flex flex-col ${a ? "border-pitch-800" : ""}`}>
      <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-3">
        <p className="kicker !text-[0.62rem]">Chapter {c.number} · {p.act === 0 ? "Prologue" : p.label.split(" · ")[1]}</p>
        {!p.complete ? <Badge tone="amber">In progress</Badge> : a ? <Badge tone="green">Written</Badge> : <Badge>Not written</Badge>}
      </div>
      <div className="flex flex-1 flex-col p-5">
        {a ? (
          <>
            <h3 className="headline text-2xl font-semibold leading-tight">
              <Link href={`/documentary/${a.id}`} className="hover:text-pitch-100">{a.headline}</Link>
            </h3>
            <p className="mt-2 line-clamp-3 text-sm italic text-fog">{a.subheadline}</p>
          </>
        ) : (
          <p className="text-sm text-fog">
            {p.turningPoints.length ? <>Built around: <span className="text-chalk">{p.turningPoints.slice(0, 3).map((e) => e.title).join(" · ")}</span></> : "Waiting for its first moments."}
          </p>
        )}
        <p className="mt-4 text-xs text-mist">
          {date(p.from, { day: "numeric", month: "short" })} – {p.complete ? date(p.to, { day: "numeric", month: "short", year: "numeric" }) : "now"}
          {rec.played > 0 && <> · <span className="tabular">{rec.won}W {rec.drawn}D {rec.lost}L</span></>}
          {` · ${p.events.length} moments`}
        </p>
        <div className="mt-auto flex flex-wrap gap-2 pt-4">
          {a && <Link href={`/documentary/${a.id}`} className="inline-flex h-9 items-center gap-2 rounded-sm bg-pitch-500 px-3.5 text-sm font-medium text-white hover:bg-pitch-400"><BookOpen className="size-4" />Watch chapter</Link>}
          {onWrite && <Button variant={a ? "ghost" : "secondary"} loading={busy} disabled={disabled} onClick={onWrite} icon={a ? <RefreshCw className="size-4" /> : <PenLine className="size-4" />}>
            {a ? "Rewrite" : p.complete ? "Write chapter" : "Write it so far"}
          </Button>}
        </div>
      </div>
    </Panel>
  );
}
