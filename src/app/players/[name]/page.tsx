"use client";
import { ArrowLeft, Bandage, CalendarDays, Goal, Newspaper, PenLine, Repeat, Trophy, UserPlus, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useMemo, useState } from "react";
import { ArticleCard } from "@/components/newsroom/article-card";
import { RatingsChart } from "@/components/players/ratings-chart";
import { useToast } from "@/components/providers/toast";
import { useTouchline } from "@/components/providers/touchline";
import { Button, ButtonLink } from "@/components/ui/button";
import { Badge, EmptyState, Panel, PanelHeader } from "@/components/ui/panel";
import { date, money, outcomeClass, shortDate } from "@/lib/format";
import { buildPlayerProfile, type PlayerMatch, type PlayerMoment } from "@/lib/players";

const ICON: Record<PlayerMoment["kind"], typeof Trophy> = { join: UserPlus, match: CalendarDays, goal: Goal, injury: Bandage, transfer: Repeat, news: Newspaper, trophy: Trophy };

function decode(s: string) {
  try { return decodeURIComponent(s); } catch { return s; }
}

export default function PlayerPage({ params }: { params: Promise<{ name: string }> }) {
  const name = decode(use(params).name);
  const { save, events, articles, writePlayerFeature, canEdit } = useTouchline();
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const p = useMemo(() => (save ? buildPlayerProfile(save, events, articles, name) : null), [save, events, articles, name]);
  if (!save) return null;
  if (!p) {
    return (
      <div className="border border-line bg-panel">
        <EmptyState icon={<UserRound className="size-5" />} title="Player not found" body={`${name} isn't in this save. He may belong to another one.`} action={<ButtonLink href="/players" variant="secondary">All players</ButtonLink>} />
      </div>
    );
  }

  async function write() {
    setBusy(true);
    try {
      const a = await writePlayerFeature(name);
      toast("success", "Player feature filed to the newsroom.");
      router.push(`/newsroom/${a.id}`);
    } catch (err) {
      toast("error", (err as Error).message);
      setBusy(false);
    }
  }

  const s = p.season;
  const tiles = [
    { label: "Appearances", value: s.apps }, { label: "Goals", value: s.goals }, { label: "Assists", value: s.assists },
    { label: "Average rating", value: s.rating?.toFixed(2) ?? "–" }, { label: "Player of the match", value: s.potm },
  ];
  const facts = [p.position, p.age ? `${p.age} years old` : null, p.squad?.value ? `valued at ${money(p.squad.value)}` : null, p.squad?.loanFrom ? `on loan from ${p.squad.loanFrom}` : null].filter(Boolean);

  return (
    <div className="fade-in space-y-6">
      <Link href="/players" className="inline-flex items-center gap-1.5 text-sm text-fog hover:text-chalk"><ArrowLeft className="size-4" /> Players</Link>
      <section className="pitch-texture border border-line px-6 pb-6 pt-8 md:px-10">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="kicker mb-2">{save.clubName}</p>
            <h1 className="headline text-4xl font-semibold text-chalk md:text-5xl">{p.name}</h1>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-fog">
              {p.status !== "squad" && <Badge tone="amber">{p.status === "left" ? "Former player" : "Linked"}</Badge>}
              {facts.join(" · ")}
            </p>
          </div>
          {canEdit && <Button loading={busy} icon={<PenLine className="size-4" />} onClick={write}>Write his feature</Button>}
        </div>
        <dl className="mt-8 grid grid-cols-2 gap-y-4 border-t border-line-strong/60 pt-4 sm:grid-cols-5">
          {tiles.map((t) => (
            <div key={t.label}>
              <dt className="text-xs text-fog">{t.label}</dt>
              <dd className="tabular mt-0.5 text-2xl font-semibold text-chalk">{t.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel>
            <PanelHeader kicker="Ratings" title="Ratings trend" />
            <RatingsChart matches={p.matches} />
          </Panel>
          <Panel>
            <PanelHeader kicker="Career" title="His story so far" />
            <div className="space-y-4 px-5 py-5 font-serif text-[1.05rem] leading-relaxed text-chalk/90">
              {p.story.map((x) => <p key={x}>{x}</p>)}
            </div>
          </Panel>
          {p.matches.length > 0 && <MatchLog matches={p.matches} />}
        </div>
        <Panel className="self-start">
          <PanelHeader kicker="Timeline" title="Turning points" />
          {p.moments.length === 0 ? <p className="px-5 py-5 text-sm text-fog">Nothing on record yet.</p> : (
            <ol className="divide-y divide-line">
              {[...p.moments].reverse().map((m) => {
                const Icon = ICON[m.kind];
                return (
                  <li key={`${m.date}-${m.title}`} className="flex gap-3 px-5 py-3.5">
                    <Icon className="mt-0.5 size-4 shrink-0 text-pitch-300" />
                    <div className="min-w-0">
                      <p className="text-sm text-chalk">{m.title}</p>
                      {m.detail && <p className="mt-0.5 text-xs text-fog">{m.detail}</p>}
                      <p className="mt-0.5 text-xs text-mist">{date(m.date)}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Panel>
      </div>

      <section>
        <h2 className="headline mb-4 mt-4 text-2xl font-semibold text-chalk">In the news <span className="text-fog">({p.articles.length})</span></h2>
        {p.articles.length === 0 ? <p className="text-sm text-fog">No story mentions him yet.{canEdit && " The press will get to him, or write his feature yourself."}</p> : (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{p.articles.map((a) => <ArticleCard key={a.id} a={a} showImage={false} />)}</div>
        )}
      </section>
    </div>
  );
}

function MatchLog({ matches }: { matches: PlayerMatch[] }) {
  const [all, setAll] = useState(false);
  const rows = [...matches].reverse().slice(0, all ? undefined : 10);
  return (
    <Panel>
      <PanelHeader kicker="Match by match" title="Matches on record" />
      <ul className="divide-y divide-line">
        {rows.map((m) => (
          <li key={m.event.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
            <span className="w-12 shrink-0 text-xs text-mist">{shortDate(m.date)}</span>
            <span className={`grid size-6 shrink-0 place-items-center border text-[0.65rem] font-bold ${outcomeClass[m.outcome]}`}>{m.outcome}</span>
            <span className="min-w-0 flex-1 truncate text-chalk">{m.venue === "H" ? "vs" : "at"} {m.opponent} <span className="tabular text-fog">{m.us}–{m.them}</span></span>
            <span className="hidden shrink-0 text-xs text-fog sm:inline">{[m.goals ? `${m.goals} ${m.goals === 1 ? "goal" : "goals"}` : null, m.assists ? `${m.assists} ${m.assists === 1 ? "assist" : "assists"}` : null, m.minutes != null ? `${m.minutes} min` : null].filter(Boolean).join(" · ")}</span>
            <span className="tabular w-8 shrink-0 text-right font-semibold text-chalk">{m.rating?.toFixed(1) ?? "–"}</span>
          </li>
        ))}
      </ul>
      {matches.length > rows.length && <button type="button" onClick={() => setAll(true)} className="w-full border-t border-line py-2.5 text-xs font-medium text-fog hover:text-chalk">Show all {matches.length}</button>}
    </Panel>
  );
}
