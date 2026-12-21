"use client";
import { ArrowRight, CalendarDays, Newspaper, Repeat, Sparkles, Trophy } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { ButtonLink } from "@/components/ui/button";
import { Crest, colorsFor, shortFor } from "@/components/ui/crest";
import { Badge, EmptyState, Panel, PanelHeader } from "@/components/ui/panel";
import { Photo, photoForCategory } from "@/components/ui/photo";
import { date, matchOutcome, money, outcomeClass, shortDate } from "@/lib/format";
import { isChapterArticle } from "@/lib/documentary/chapters";
import { buildStoryContext, ordinal, recentForm } from "@/lib/memory";

export function Hero() {
  const { save, events, table } = useTouchline();
  if (!save) return null;
  const ours = table.find((r) => r.club === save.clubName);
  const position = table.length > 1 ? table.findIndex((r) => r.club === save.clubName) + 1 : save.leaguePosition;
  const form = recentForm(save, events, 5);

  const stats = [
    { label: "League position", value: ordinal(position), sub: `of ${save.leagueSize}` },
    { label: "Played", value: ours?.played ?? 0, sub: `${ours?.points ?? 0} pts` },
    { label: "W · D · L", value: `${ours?.won ?? 0}·${ours?.drawn ?? 0}·${ours?.lost ?? 0}`, sub: "league" },
    { label: "Goals", value: `${ours?.gf ?? 0}–${ours?.ga ?? 0}`, sub: `${(ours?.gf ?? 0) - (ours?.ga ?? 0) >= 0 ? "+" : ""}${(ours?.gf ?? 0) - (ours?.ga ?? 0)} GD` },
    { label: "Transfer budget", value: money(save.transferBudget), sub: `${money(save.wageBudget)} p/w wages` },
  ];

  return (
    <section className="relative overflow-hidden border border-line">
      <Photo name="stadium" className="absolute inset-0 size-full opacity-45" />
      <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/85 to-ink/40" />
      <div className="relative px-6 pb-6 pt-8 md:px-10 md:pt-12">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="flex items-center gap-5">
            <Crest short={save.clubShort} colors={save.clubColors} size={64} />
            <div>
              <p className="kicker mb-1.5">{save.league} · {save.season}</p>
              <h1 className="headline text-4xl font-semibold text-chalk md:text-5xl">{save.clubName}</h1>
              <p className="mt-1.5 text-sm text-fog">Manager <span className="text-chalk">{save.managerName}</span> · {save.style} · {date(save.currentDate)}</p>
            </div>
          </div>
          {form && (
            <div>
              <p className="mb-1.5 text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-mist">Form</p>
              <div className="flex gap-1">
                {form.split("").map((r, i) => (
                  <span key={i} className={`grid size-7 place-items-center border text-xs font-bold ${outcomeClass[r as "W" | "D" | "L"]}`}>{r}</span>
                ))}
              </div>
            </div>
          )}
        </div>
        <dl className="mt-8 grid grid-cols-2 border-t border-line/80 sm:grid-cols-3 lg:grid-cols-5">
          {stats.map((s) => (
            <div key={s.label} className="border-b border-line/60 py-4 pr-4 lg:border-b-0 lg:border-r lg:pl-5 lg:first:pl-0 lg:last:border-r-0">
              <dt className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-mist">{s.label}</dt>
              <dd className="tabular mt-1 text-2xl font-semibold text-chalk">{s.value}</dd>
              <dd className="text-xs text-fog">{s.sub}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function LatestNews() {
  const { articles: all, canEdit } = useTouchline();
  const [lead, ...rest] = all.filter((a) => !isChapterArticle(a));
  return (
    <Panel>
      <PanelHeader kicker="Newsroom" title="Latest stories" href="/newsroom" />
      {!lead ? (
        <EmptyState icon={<Newspaper className="size-5" />} title="No stories yet" body="Log an event and the newsroom will file its first story." action={canEdit && <ButtonLink href="/newsroom">Open the newsroom</ButtonLink>} />
      ) : (
        <div className="grid md:grid-cols-5">
          <Link href={`/newsroom/${lead.id}`} className="group relative block min-h-72 overflow-hidden border-line md:col-span-3 md:border-r">
            <Photo name={photoForCategory(lead.category, lead.headline.length)} className="absolute inset-0 size-full transition-transform duration-700 group-hover:scale-[1.03]" />
            <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/70 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6">
              <Badge tone="green">{lead.category}</Badge>
              <h3 className="headline mt-3 text-2xl font-semibold text-chalk group-hover:underline decoration-pitch-400 decoration-1 underline-offset-4 md:text-[1.7rem]">{lead.headline}</h3>
              <p className="mt-2 line-clamp-2 text-sm text-fog">{lead.subheadline}</p>
              <p className="mt-3 text-xs text-mist">{lead.journalist} · {lead.publication} · {shortDate(lead.publishedAt)} · {lead.source === "ai" ? "AI-written" : "Desk writer"}</p>
            </div>
          </Link>
          <ul className="divide-y divide-line md:col-span-2">
            {rest.slice(0, 4).map((a) => (
              <li key={a.id}>
                <Link href={`/newsroom/${a.id}`} className="group block px-5 py-4 transition-colors hover:bg-panel-2">
                  <p className="kicker !text-[0.6rem] !text-fog">{a.category} · {shortDate(a.publishedAt)} · {a.source === "ai" ? "AI" : "Desk"}</p>
                  <h4 className="headline mt-1 text-[1.05rem] font-medium leading-snug text-chalk group-hover:text-pitch-100">{a.headline}</h4>
                  <p className="mt-1 text-xs text-mist">{a.publication}</p>
                </Link>
              </li>
            ))}
            {rest.length === 0 && <li className="px-5 py-6 text-sm text-fog">More stories will appear here as your save unfolds.</li>}
          </ul>
        </div>
      )}
    </Panel>
  );
}

export function RecentResults() {
  const { save, events, canEdit } = useTouchline();
  const results = events.filter((e) => e.type === "match_result").slice(0, 6);
  if (!save) return null;
  return (
    <Panel>
      <PanelHeader kicker="Results" title="Recent matches" href="/match-reports" />
      {results.length === 0 ? (
        <EmptyState icon={<Trophy className="size-5" />} title="No results logged" body="Add a match result and it flows into reports, news and your documentary." action={canEdit && <ButtonLink href="/match-reports" variant="secondary">Log a result</ButtonLink>} />
      ) : (
        <ul className="divide-y divide-line">
          {results.map((e) => {
            const o = matchOutcome(save, e)!;
            return (
              <li key={e.id} className="flex items-center gap-3 px-5 py-3">
                <span className={`grid size-6 shrink-0 place-items-center border text-[0.65rem] font-bold ${outcomeClass[o.outcome]}`}>{o.outcome}</span>
                <Crest short={shortFor(o.opponent)} colors={colorsFor(o.opponent)} size={20} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-chalk">{o.venue === "H" ? "vs" : "at"} {o.opponent}</p>
                  <p className="text-[0.7rem] text-mist">{e.match?.competition} · {shortDate(e.date)}</p>
                </div>
                <span className="tabular text-base font-semibold text-chalk">{o.us}–{o.them}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

export function Fixtures() {
  const { save, fixtures } = useTouchline();
  const upcoming = fixtures.filter((f) => !save || f.date >= save.currentDate).slice(0, 5);
  return (
    <Panel>
      <PanelHeader kicker="Next up" title="Upcoming fixtures" />
      {upcoming.length === 0 ? (
        <EmptyState icon={<CalendarDays className="size-5" />} title="No fixtures scheduled" body="Fixtures from your save will be listed here." />
      ) : (
        <ul className="divide-y divide-line">
          {upcoming.map((f) => {
            const derby = save?.rivals.includes(f.opponent);
            return (
              <li key={f.id} className="flex items-center gap-3 px-5 py-3">
                <div className="w-12 shrink-0 text-center">
                  <p className="text-[0.6rem] font-semibold uppercase tracking-wider text-mist">{date(f.date, { month: "short" })}</p>
                  <p className="tabular text-lg font-semibold leading-none text-chalk">{date(f.date, { day: "numeric" })}</p>
                </div>
                <Crest short={shortFor(f.opponent)} colors={colorsFor(f.opponent)} size={20} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-chalk">{f.venue === "H" ? "vs" : "at"} {f.opponent}</p>
                  <p className="text-[0.7rem] text-mist">{f.competition}</p>
                </div>
                {derby && <Badge tone="red">Derby</Badge>}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

export function LeagueSnapshot() {
  const { save, table } = useTouchline();
  if (!save || table.length < 2) return null;
  const idx = table.findIndex((r) => r.club === save.clubName);
  const start = Math.max(0, Math.min(idx - 2, table.length - 6));
  const rows = table.slice(start, start + 6);
  return (
    <Panel>
      <PanelHeader kicker={save.league} title="League table" />
      <table className="tabular w-full text-sm">
        <thead>
          <tr className="text-[0.65rem] uppercase tracking-wider text-mist">
            <th className="py-2 pl-5 text-left font-semibold">#</th>
            <th className="py-2 text-left font-semibold">Club</th>
            <th className="py-2 text-right font-semibold">P</th>
            <th className="py-2 text-right font-semibold">GD</th>
            <th className="py-2 pr-5 text-right font-semibold">Pts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const us = r.club === save.clubName;
            return (
              <tr key={r.club} className={`border-t border-line ${us ? "bg-pitch-800/40" : ""}`}>
                <td className={`py-2 pl-5 ${us ? "text-pitch-200" : "text-fog"}`}>{start + i + 1}</td>
                <td className={`py-2 ${us ? "font-semibold text-chalk" : "text-chalk/90"}`}>{r.club}</td>
                <td className="py-2 text-right text-fog">{r.played}</td>
                <td className="py-2 text-right text-fog">{r.gf - r.ga > 0 ? "+" : ""}{r.gf - r.ga}</td>
                <td className="py-2 pr-5 text-right font-semibold text-chalk">{r.points}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Panel>
  );
}

export function TransferRumours() {
  const { events, articles, canEdit } = useTouchline();
  const items = useMemo(() => {
    const evs = events.filter((e) => e.transfer && e.transfer.status !== "Completed").slice(0, 3);
    const news = articles.filter((a) => a.category === "Transfer News").slice(0, 3);
    return { evs, news };
  }, [events, articles]);
  return (
    <Panel>
      <PanelHeader kicker="Transfer Insider" title="Latest rumours" href="/transfers" />
      {items.evs.length === 0 && items.news.length === 0 ? (
        <EmptyState icon={<Repeat className="size-5" />} title="The rumour mill is quiet" body="Log transfer interest or a bid to set the wheels in motion." action={canEdit && <ButtonLink href="/transfers" variant="secondary">Add a transfer story</ButtonLink>} />
      ) : (
        <ul className="divide-y divide-line">
          {items.evs.map((e) => (
            <li key={e.id} className="px-5 py-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-chalk">{e.transfer!.player}</p>
                <Badge tone="amber">{e.transfer!.status}</Badge>
              </div>
              <p className="mt-1 text-xs text-fog">{e.transfer!.fromClub} <ArrowRight className="inline size-3" /> {e.transfer!.toClub}{e.transfer!.fee ? ` · ${money(e.transfer!.fee)}` : ""}</p>
            </li>
          ))}
          {items.news.map((a) => (
            <li key={a.id}>
              <Link href={`/newsroom/${a.id}`} className="block px-5 py-3.5 hover:bg-panel-2">
                <p className="headline text-[0.98rem] leading-snug text-chalk">{a.headline}</p>
                <p className="mt-1 text-[0.7rem] text-mist">{a.publication} · {shortDate(a.publishedAt)}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function Storylines() {
  const { save, events } = useTouchline();
  const ctx = useMemo(() => (save ? buildStoryContext(save, events, { date: save.currentDate, players: [], clubs: [] }) : null), [save, events]);
  if (!save || !ctx) return null;
  return (
    <Panel>
      <PanelHeader kicker="What the press remembers" title="Running storylines" />
      {ctx.storylines.length === 0 ? (
        <p className="px-5 py-6 text-sm text-fog">As you log results and events, the storylines journalists keep coming back to will build up here.</p>
      ) : (
        <ul className="space-y-3 px-5 py-4">
          {ctx.storylines.map((s) => (
            <li key={s} className="flex gap-3 text-sm leading-relaxed text-chalk/90">
              <Sparkles className="mt-0.5 size-4 shrink-0 text-pitch-300" />
              <span>{s}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
