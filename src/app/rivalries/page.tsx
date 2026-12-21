"use client";
import { ArrowRight, Flame, Mic, Newspaper, PenLine, Plus, Repeat, Swords, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { useToast } from "@/components/providers/toast";
import { Button } from "@/components/ui/button";
import { ClubCrest } from "@/components/ui/club-crest";
import { Badge, EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { date, outcomeClass, shortDate } from "@/lib/format";
import { rivalryReport, type Heat, type RivalMoment, type RivalryReport } from "@/lib/rivalry";

const HEAT_COLOR: Record<Heat, string> = {
  Simmering: "bg-draw", Heated: "bg-[#d99a4e]", Boiling: "bg-[#d0735b]", Explosive: "bg-loss",
};
const MOMENT_ICON: Record<RivalMoment["kind"], typeof Flame> = { meeting: Swords, transfer: Repeat, press: Mic, story: Newspaper };

export default function RivalriesPage() {
  const { save, events, fixtures, articles, updateSave, writeRivalryFeature, canEdit } = useTouchline();
  const toast = useToast();
  const router = useRouter();
  const [adding, setAdding] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const reports = useMemo(
    () => (save ? save.rivals.map((r) => rivalryReport(save, events, r)).sort((a, b) => b.heat - a.heat) : []),
    [save, events],
  );

  // Suggest the opponents we meet most often that aren't rivals yet.
  const suggestions = useMemo(() => {
    if (!save) return [];
    const counts = new Map<string, number>();
    for (const e of events) {
      if (e.type !== "match_result" || !e.match) continue;
      const opp = e.match.homeTeam === save.clubName ? e.match.awayTeam : e.match.homeTeam;
      if (!save.rivals.includes(opp)) counts.set(opp, (counts.get(opp) ?? 0) + 1);
    }
    return [...counts.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c]) => c);
  }, [save, events]);

  if (!save) return null;

  async function setRivals(next: string[], msg: string) {
    try { await updateSave({ rivals: next }); toast("success", msg); } catch (err) { toast("error", (err as Error).message); }
  }

  async function feature(rival: string) {
    setBusy(rival);
    try {
      const a = await writeRivalryFeature(rival);
      toast("success", "Rivalry feature filed to the newsroom.");
      router.push(`/newsroom/${a.id}`);
    } catch (err) {
      toast("error", (err as Error).message);
      setBusy(null);
    }
  }

  return (
    <div className="fade-in space-y-8">
      <PageHeader
        kicker="Rivalries"
        title="Rivalries"
        description="Every derby, transfer between the clubs and word in the press room is remembered. The heat gauge shows how intense each rivalry is right now, and journalists use it when they write."
      />

      {canEdit && <Panel className="p-5">
        <form
          className="flex flex-col gap-3 md:flex-row md:items-center"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = adding.trim();
            if (!r || save.rivals.includes(r)) return;
            await setRivals([...save.rivals, r], `${r} added as a rival.`);
            setAdding("");
          }}
        >
          <p className="text-sm text-fog md:w-40">Track a rivalry</p>
          <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="Club name" list="rival-suggestions"
            className="h-9 flex-1 border border-line-strong bg-ink px-3 text-sm text-chalk placeholder:text-mist focus:border-pitch-400 focus:outline-none" />
          <datalist id="rival-suggestions">{suggestions.map((s) => <option key={s} value={s} />)}</datalist>
          <Button type="submit" variant="secondary" icon={<Plus className="size-4" />} disabled={!adding.trim()}>Add rival</Button>
        </form>
        {suggestions.length > 0 && (
          <p className="mt-3 text-xs text-mist">
            You meet these often:{" "}
            {suggestions.map((s, i) => (
              <span key={s}>{i > 0 && ", "}<button className="text-fog underline decoration-line-strong underline-offset-2 hover:text-chalk" onClick={() => setRivals([...save.rivals, s], `${s} added as a rival.`)}>{s}</button></span>
            ))}
          </p>
        )}
      </Panel>}

      {reports.length === 0 ? (
        <Panel><EmptyState icon={<Flame className="size-5" />} title="No rivals yet" body={!canEdit ? "This career has no rivals on record." : "Add a rival above. If you import an FM save, its rivals come across automatically."} /></Panel>
      ) : (
        <div className="space-y-6">
          {reports.map((r) => (
            <RivalryCard
              key={r.rival}
              r={r}
              next={fixtures.find((f) => f.opponent === r.rival && f.date >= save.currentDate)}
              features={articles.filter((a) => a.tags.includes("Rivalry") && a.tags.includes(r.rival))}
              stories={articles.filter((a) => !a.tags.includes("Rivalry") && (a.tags.includes(r.rival) || a.headline.includes(r.rival))).slice(0, 3)}
              busy={busy === r.rival}
              onFeature={canEdit ? () => feature(r.rival) : undefined}
              onRemove={() => setRivals(save.rivals.filter((x) => x !== r.rival), `${r.rival} removed from your rivals.`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function RivalryCard({ r, next, features, stories, busy, onFeature, onRemove }: {
  r: RivalryReport;
  next?: { date: string; venue: "H" | "A"; competition: string };
  features: { id: string; headline: string; publishedAt: string }[];
  stories: { id: string; headline: string }[];
  busy: boolean;
  onFeature?: () => void;
  onRemove: () => void;
}) {
  const { save, events } = useTouchline();
  const [all, setAll] = useState(false);
  if (!save) return null;
  const rec = r.record;
  const last5 = [...r.meetings].reverse().slice(0, 5);
  const moments = all ? r.moments : r.moments.slice(0, 6);
  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line px-5 py-5">
        <div className="flex items-center gap-3">
          <ClubCrest name={save.clubName} uid={save.importedFrom?.clubUid} short={save.clubShort} colors={save.clubColors} size={34} />
          <span className="text-xs font-semibold uppercase tracking-widest text-mist">vs</span>
          <ClubCrest name={r.rival} size={34} />
          <div className="ml-2">
            <h2 className="headline text-2xl font-semibold">{r.rival}</h2>
            {r.fmLevel && <p className="text-xs text-mist">Rivalry level {r.fmLevel} in FM</p>}
          </div>
        </div>
        {onFeature && <div className="flex items-center gap-2">
          <Button variant="secondary" loading={busy} onClick={onFeature} icon={<PenLine className="size-4" />}>Write rivalry feature</Button>
          <button onClick={onRemove} className="grid size-9 place-items-center text-mist hover:text-loss" aria-label={`Stop tracking ${r.rival}`} title="Stop tracking"><X className="size-4" /></button>
        </div>}
      </div>

      <div className="grid lg:grid-cols-[1.1fr_1fr]">
        <div className="space-y-6 border-line p-5 lg:border-r">
          {/* Heat */}
          <div>
            <div className="flex items-baseline justify-between">
              <p className="kicker">Heat</p>
              <p className="text-sm"><span className="font-semibold text-chalk">{r.heatLabel}</span> <span className="tabular text-mist">{r.heat}/100</span></p>
            </div>
            <div className="mt-2 h-2 w-full bg-panel-3" role="meter" aria-valuenow={r.heat} aria-valuemin={0} aria-valuemax={100} aria-label="Rivalry heat">
              <div className={`h-full ${HEAT_COLOR[r.heatLabel]} transition-[width] duration-700`} style={{ width: `${Math.max(4, r.heat)}%` }} />
            </div>
            {r.heatReasons.length > 0 && <p className="mt-2 text-xs text-fog">{r.heatReasons.join(" · ")}</p>}
          </div>

          {/* Head to head */}
          <dl className="grid grid-cols-4 border border-line text-center">
            {([["Won", rec.won, "text-win"], ["Drawn", rec.drawn, "text-draw"], ["Lost", rec.lost, "text-loss"], ["Goals", `${rec.gf}–${rec.ga}`, "text-chalk"]] as const).map(([k, v, c]) => (
              <div key={k} className="border-r border-line py-3 last:border-r-0">
                <dd className={`tabular text-2xl font-semibold ${c}`}>{v}</dd>
                <dt className="text-[0.62rem] uppercase tracking-wider text-mist">{k}</dt>
              </div>
            ))}
          </dl>

          {r.bySeason.length > 1 && (
            <div className="flex flex-wrap gap-2 text-xs">
              {r.bySeason.map((s) => <span key={s.label} className="border border-line px-2 py-1 text-fog"><span className="text-chalk">{s.label}</span> {s.won}-{s.drawn}-{s.lost}</span>)}
            </div>
          )}

          {next && <p className="text-sm"><Badge tone="red">Next meeting</Badge> <span className="ml-2 text-chalk">{date(next.date)}</span> <span className="text-fog">· {next.venue === "H" ? "home" : "away"} · {next.competition}</span></p>}

          {last5.length > 0 ? (
            <div>
              <p className="mb-2 text-xs font-medium text-fog">Last meetings{r.run ? ` · ${save.clubName.split(" ")[0]} have ${r.run}` : ""}</p>
              <ul className="space-y-1.5">
                {last5.map((m) => (
                  <li key={m.event.id} className="flex items-center gap-3 text-sm">
                    <span className={`grid size-5 place-items-center border text-[0.6rem] font-bold ${outcomeClass[m.outcome]}`}>{m.outcome}</span>
                    <span className="flex-1 text-fog">{shortDate(m.date)} · {m.venue === "H" ? "home" : "away"} · {m.competition}{m.redCards ? ` · ${m.redCards} red` : ""}</span>
                    <span className="tabular font-semibold">{m.us}–{m.them}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : <p className="text-sm text-fog">No meetings yet in this save.</p>}
        </div>

        <div className="space-y-5 p-5">
          <div>
            <p className="kicker mb-3">Rivalry timeline</p>
            {moments.length === 0 ? <p className="text-sm text-fog">Nothing yet. Meetings, transfers between the clubs and press room barbs will appear here.</p> : (
              <ol className="space-y-2.5 border-l border-line pl-4">
                {moments.map((m) => {
                  const I = MOMENT_ICON[m.kind];
                  const ev = events.find((e) => e.id === m.eventId);
                  return (
                    <li key={m.eventId + m.kind} className="relative text-sm">
                      <span className="absolute -left-[23px] top-0.5 grid size-3.5 place-items-center bg-panel"><I className="size-3 text-pitch-300" /></span>
                      <span className="text-xs text-mist">{shortDate(m.date)}</span> <span className="text-chalk/90">{ev?.title ?? m.title}</span>
                    </li>
                  );
                })}
              </ol>
            )}
            {r.moments.length > 6 && <button onClick={() => setAll(!all)} className="mt-2 text-xs text-fog hover:text-chalk">{all ? "Show less" : `Show all ${r.moments.length}`}</button>}
          </div>
          {(features.length > 0 || stories.length > 0) && (
            <div className="border-t border-line pt-4">
              <p className="kicker mb-2">In the papers</p>
              {[...features, ...stories].slice(0, 4).map((s) => (
                <Link key={s.id} href={`/newsroom/${s.id}`} className="group flex items-start gap-2 py-1.5">
                  <ArrowRight className="mt-1 size-3.5 shrink-0 text-mist group-hover:text-pitch-300" />
                  <span className="headline text-[0.98rem] text-chalk group-hover:text-pitch-100">{s.headline}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}

