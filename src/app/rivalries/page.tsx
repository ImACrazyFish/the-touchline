"use client";
import { Flame } from "lucide-react";
import Link from "next/link";
import { useTouchline } from "@/components/providers/touchline";
import { ButtonLink } from "@/components/ui/button";
import { Crest, colorsFor, shortFor } from "@/components/ui/crest";
import { Badge, EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { date, matchOutcome, outcomeClass, shortDate } from "@/lib/format";

export default function RivalriesPage() {
  const { save, events, fixtures, articles } = useTouchline();
  if (!save) return null;
  return (
    <div className="fade-in space-y-8">
      <PageHeader kicker="Rivalries" title="Rivalries" description="Every derby result is remembered. Head-to-head records build up automatically from the matches you log." />
      {save.rivals.length === 0 ? (
        <div className="border border-line bg-panel">
          <EmptyState icon={<Flame className="size-5" />} title="No rivals set" body="Add rival clubs in your save settings to track derbies." action={<ButtonLink href="/settings" variant="secondary">Open save settings</ButtonLink>} />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {save.rivals.map((rival) => {
            const games = events.filter((e) => e.type === "match_result" && e.clubs.includes(rival));
            const res = games.map((g) => matchOutcome(save, g)!);
            const w = res.filter((r) => r.outcome === "W").length, d = res.filter((r) => r.outcome === "D").length, l = res.filter((r) => r.outcome === "L").length;
            const next = fixtures.find((f) => f.opponent === rival && f.date >= save.currentDate);
            const stories = articles.filter((a) => a.tags.includes(rival) || a.headline.includes(rival)).slice(0, 3);
            return (
              <Panel key={rival}>
                <div className="flex items-center justify-between border-b border-line px-5 py-5">
                  <div className="flex items-center gap-3">
                    <Crest short={save.clubShort} colors={save.clubColors} size={34} />
                    <span className="text-xs font-semibold uppercase tracking-widest text-mist">vs</span>
                    <Crest short={shortFor(rival)} colors={colorsFor(rival)} size={34} />
                    <h2 className="headline ml-2 text-2xl font-semibold">{rival}</h2>
                  </div>
                  <Flame className="size-5 text-loss" />
                </div>
                <dl className="grid grid-cols-3 border-b border-line text-center">
                  {[["Won", w, "text-win"], ["Drawn", d, "text-draw"], ["Lost", l, "text-loss"]].map(([k, v, c]) => (
                    <div key={k as string} className="border-r border-line py-4 last:border-r-0">
                      <dd className={`tabular text-3xl font-semibold ${c}`}>{v as number}</dd>
                      <dt className="text-[0.65rem] uppercase tracking-wider text-mist">{k as string}</dt>
                    </div>
                  ))}
                </dl>
                <div className="space-y-4 px-5 py-4">
                  {next && <p className="text-sm"><Badge tone="red">Next derby</Badge> <span className="ml-2 text-chalk">{date(next.date)}</span> <span className="text-fog">· {next.venue === "H" ? "home" : "away"} · {next.competition}</span></p>}
                  {games.length > 0 ? (
                    <ul className="space-y-1.5">
                      {games.slice(0, 5).map((g, i) => (
                        <li key={g.id} className="flex items-center gap-3 text-sm">
                          <span className={`grid size-5 place-items-center border text-[0.6rem] font-bold ${outcomeClass[res[i].outcome]}`}>{res[i].outcome}</span>
                          <span className="flex-1 text-fog">{shortDate(g.date)} · {g.match?.competition}</span>
                          <span className="tabular font-semibold">{res[i].us}–{res[i].them}</span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="text-sm text-fog">No meetings logged yet this save.</p>}
                  {stories.length > 0 && (
                    <div className="border-t border-line pt-3">
                      {stories.map((s) => <Link key={s.id} href={`/newsroom/${s.id}`} className="headline block py-1 text-[0.98rem] text-chalk hover:text-pitch-100">{s.headline}</Link>)}
                    </div>
                  )}
                </div>
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
}
