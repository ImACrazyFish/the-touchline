"use client";
import { Crown, UsersRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ShareLeague } from "@/components/hub/share-league";
import { SyncLeague } from "@/components/hub/sync-league";
import { useToast } from "@/components/providers/toast";
import { useTouchline } from "@/components/providers/touchline";
import { ShareCardButton } from "@/components/share/share-card";
import { ButtonLink } from "@/components/ui/button";
import { Crest, colorsFor, shortFor } from "@/components/ui/crest";
import { Badge, EmptyState, PageHeader, Panel, PanelHeader, Skeleton } from "@/components/ui/panel";
import { isChapterArticle } from "@/lib/documentary/chapters";
import { date, outcomeClass, shortDate } from "@/lib/format";
import {
  headToHeads, hubFixtures, hubMatches, hubMembers, isFriendly, monthRaces, positionOf, recordFor,
  type HeadToHead, type HubMatch, type HubMember, type MemberData, type MonthRace,
} from "@/lib/league-hub";
import { ordinal } from "@/lib/stats-desk";
import type { Article } from "@/lib/types";

const monthName = (m: string) => date(`${m}-15`, { month: "long", year: "numeric" });

export default function LeagueHubPage() {
  const { save, saves, peekSave, selectSave, canEdit } = useTouchline();
  const toast = useToast();
  const router = useRouter();
  const members = useMemo(() => (save ? hubMembers(save, saves) : []), [save, saves]);
  const ids = members.filter((m) => m.save).map((m) => m.id).join(",");
  const [data, setData] = useState<Record<string, MemberData> | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let stale = false;
    const list = ids ? ids.split(",") : [];
    Promise.all(list.map(async (id) => [id, await peekSave(id)] as const))
      .then((rows) => { if (!stale) setData(Object.fromEntries(rows)); })
      .catch((err) => toast("error", `Couldn't load the other managers: ${(err as Error).message}`));
    return () => { stale = true; };
  }, [ids, version, peekSave, toast]);

  const matches = useMemo(() => (data ? hubMatches(members, data) : []), [members, data]);
  // Only imported managers have a full record; anyone else would be judged on the few matches we happen to know.
  const races = useMemo(() => { const racing = members.filter((m) => m.save); return racing.length > 1 ? monthRaces(racing, matches) : []; }, [members, matches]);
  if (!save) return null;

  const today = members.map((m) => m.save?.currentDate ?? "").sort().at(-1) ?? save.currentDate;
  const behind = members.filter((m) => m.save && m.save.currentDate < today);
  const missing = members.filter((m) => !m.save);

  async function open(member: HubMember, article?: Article) {
    if (!member.save) return;
    if (member.id !== save!.id) {
      await selectSave(member.id);
      toast("info", `You're now in ${member.managerName}'s Touchline. Switch back at the top of the menu.`);
    }
    router.push(article ? `/newsroom/${article.id}` : "/");
  }

  return (
    <div className="fade-in space-y-8">
      <PageHeader
        kicker="Multiplayer"
        title="League hub"
        description="Every human manager in your multiplayer save on one page: each other's headlines, the head-to-heads and the race for manager of the month."
        actions={<SyncLeague onDone={() => setVersion((v) => v + 1)} />}
      />
      {members.length < 2 ? (
        <div className="border border-line bg-panel">
          <EmptyState
            icon={<UsersRound className="size-5" />}
            title="Just you so far"
            body={save.importedFrom ? "Press Sync all managers. If your .fm save has more human managers, they are all added here." : "The league hub fills itself from a multiplayer .fm save. Import one to begin."}
            action={save.importedFrom ? undefined : <ButtonLink href="/saves/import">Import .fm save</ButtonLink>}
          />
        </div>
      ) : !data ? (
        <div className="space-y-6"><Skeleton className="h-40" /><Skeleton className="h-72" /></div>
      ) : (
        <>
          {(missing.length > 0 || behind.length > 0) && (
            <p className="border-l-2 border-draw pl-3 text-sm text-fog">
              {missing.length > 0 && <>{missing.map((m) => m.managerName).join(" and ")} {missing.length === 1 ? "isn't" : "aren't"} imported yet, so {missing.length === 1 ? "that manager has" : "those managers have"} no headlines here. </>}
              {behind.length > 0 && <>{behind.map((m) => m.managerName).join(" and ")} {behind.length === 1 ? "is" : "are"} behind the latest in-game date. </>}
              {canEdit && "Sync all managers to bring everyone level."}
            </p>
          )}
          <ShareLeague members={members} />
          <Managers members={members} matches={matches} onOpen={open} />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <Headlines members={members} data={data} onOpen={open} />
            <div className="space-y-6">
              <Race races={races} />
              <Duels duels={headToHeads(members, matches, hubFixtures(members, today))} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function MemberCrest({ m, size }: { m: HubMember; size: number }) {
  return <Crest short={m.save?.clubShort ?? shortFor(m.clubName)} colors={m.save?.clubColors ?? colorsFor(m.clubName)} size={size} />;
}

function Managers({ members, matches, onOpen }: { members: HubMember[]; matches: HubMatch[]; onOpen: (m: HubMember) => void }) {
  return (
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {members.map((m) => {
        const r = recordFor(m.id, matches.filter((x) => !isFriendly(x.competition)));
        const pos = positionOf(m, members);
        return (
          <li key={m.id} className="border border-line bg-panel p-5">
            <div className="flex items-center gap-4">
              <MemberCrest m={m} size={44} />
              <div className="min-w-0 flex-1">
                <p className="headline truncate text-xl font-semibold text-chalk">{m.managerName}</p>
                <p className="truncate text-sm text-fog">{m.clubName}</p>
              </div>
            </div>
            <p className="mt-4 text-sm text-chalk">{!m.save && !pos ? "Not imported yet" : pos ? `${ordinal(pos.position)} of ${pos.size}${pos.league ? ` in the ${pos.league}` : ""}` : "League position unknown"}</p>
            <p className="tabular mt-0.5 text-sm text-fog">{!m.save ? "This career isn't loaded yet." : r.played ? `Won ${r.won}, drew ${r.drawn}, lost ${r.lost} in ${r.played} competitive ${r.played === 1 ? "match" : "matches"}` : "No competitive matches on record"}</p>
            <div className="mt-4 flex items-center justify-between gap-3">
              <div className="flex gap-1">
                {m.save && r.form.slice(-5).map((f, i) => <span key={i} className={`grid size-6 place-items-center border text-[0.65rem] font-bold ${outcomeClass[f]}`}>{f}</span>)}
              </div>
              {m.save ? <button type="button" onClick={() => onOpen(m)} className="text-xs font-medium text-pitch-200 hover:text-chalk">Open dashboard</button> : <Badge>Not imported</Badge>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Headlines({ members, data, onOpen }: { members: HubMember[]; data: Record<string, MemberData>; onOpen: (m: HubMember, a: Article) => void }) {
  const [who, setWho] = useState<string | null>(null);
  const [limit, setLimit] = useState(12);
  const feed = members.filter((m) => !who || m.id === who)
    .flatMap((m) => (data[m.id]?.articles ?? []).filter((a) => !isChapterArticle(a)).map((a) => ({ m, a })))
    .sort((x, y) => y.a.publishedAt.localeCompare(x.a.publishedAt) || y.a.createdAt.localeCompare(x.a.createdAt));
  const imported = members.filter((m) => m.save);
  return (
    <Panel className="self-start">
      <PanelHeader kicker="All newsrooms" title="Headlines" />
      <div className="flex flex-wrap gap-1 border-b border-line px-5 py-3">
        {[{ id: null, label: "Everyone" }, ...imported.map((m) => ({ id: m.id, label: m.managerName }))].map((f) => (
          <button key={f.id ?? "all"} type="button" onClick={() => { setWho(f.id); setLimit(12); }} aria-pressed={who === f.id}
            className={`border px-2.5 py-1 text-xs transition-colors ${who === f.id ? "border-pitch-500 bg-pitch-800/50 text-chalk" : "border-line text-fog hover:border-line-strong hover:text-chalk"}`}>{f.label}</button>
        ))}
      </div>
      {feed.length === 0 ? <p className="px-5 py-6 text-sm text-fog">No stories filed yet.</p> : (
        <ul className="divide-y divide-line">
          {feed.slice(0, limit).map(({ m, a }) => (
            <li key={a.id} className="group relative flex gap-4 px-5 py-4 transition-colors hover:bg-panel-2">
              <MemberCrest m={m} size={28} />
              <div className="min-w-0 flex-1">
                <button type="button" onClick={() => onOpen(m, a)} className="headline text-left text-[1.1rem] font-medium leading-snug text-chalk after:absolute after:inset-0 group-hover:text-pitch-100">{a.headline}</button>
                <p className="mt-1 text-xs text-mist">{m.managerName} · {a.category} · {shortDate(a.publishedAt)}</p>
              </div>
              <ShareCardButton article={a} save={m.save} event={data[m.id]?.events.find((e) => e.id === a.eventId)} compact />
            </li>
          ))}
        </ul>
      )}
      {feed.length > limit && <button type="button" onClick={() => setLimit((l) => l + 12)} className="w-full border-t border-line py-2.5 text-xs font-medium text-fog hover:text-chalk">Show more</button>}
    </Panel>
  );
}

function Race({ races }: { races: MonthRace[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const race = races.find((r) => r.month === picked) ?? races[0];
  const wins = new Map<string, { m: HubMember; n: number }>();
  for (const r of races) if (r.finished && r.winner) wins.set(r.winner.member.id, { m: r.winner.member, n: (wins.get(r.winner.member.id)?.n ?? 0) + 1 });
  return (
    <Panel>
      <PanelHeader kicker="Manager of the month" title={race ? (race.finished ? `Winner, ${monthName(race.month)}` : `The race, ${monthName(race.month)}`) : "The race"}
        action={races.length > 1 ? (
          <select value={race.month} onChange={(e) => setPicked(e.target.value)} aria-label="Month" className="h-8 border border-line-strong bg-ink px-2 text-xs text-chalk focus:border-pitch-400 focus:outline-none">
            {races.map((r) => <option key={r.month} value={r.month}>{monthName(r.month)}</option>)}
          </select>
        ) : undefined} />
      {!race ? <p className="px-5 py-6 text-sm text-fog">The race starts once two managers are imported and have played a competitive match.</p> : (
        <ol className="divide-y divide-line">
          {race.entries.map((e, i) => (
            <li key={e.member.id} className={`flex items-center gap-3 px-5 py-3.5 ${i === 0 && e.eligible ? "bg-pitch-800/40" : ""}`}>
              <span className="tabular w-4 text-sm text-fog">{e.eligible ? i + 1 : "–"}</span>
              <MemberCrest m={e.member} size={26} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate text-sm font-medium text-chalk">{e.member.managerName}{i === 0 && e.eligible && race.finished && <Crown className="size-4 text-draw" aria-label="Winner" />}</p>
                <p className="tabular text-xs text-fog">{e.record.played ? `W${e.record.won} D${e.record.drawn} L${e.record.lost}, goals ${e.record.gf}–${e.record.ga}` : "No matches"}{!e.eligible && e.record.played > 0 ? ", too few matches" : ""}</p>
              </div>
              <div className="text-right">
                <p className="tabular text-lg font-semibold text-chalk">{e.ppg.toFixed(2)}</p>
                <p className="text-[0.7rem] text-mist">points a game</p>
              </div>
            </li>
          ))}
        </ol>
      )}
      <div className="space-y-1.5 border-t border-line px-5 py-3 text-xs text-fog">
        {wins.size > 0 && <p>Awards so far: {[...wins.values()].sort((a, b) => b.n - a.n).map((w) => `${w.m.managerName} ${w.n}`).join(", ")}.</p>}
        <p>Points per game in competitive matches, then goal difference. You need at least half as many matches as the busiest manager.</p>
      </div>
    </Panel>
  );
}

function Duels({ duels }: { duels: HeadToHead[] }) {
  return (
    <Panel>
      <PanelHeader kicker="Against each other" title="Head-to-heads" />
      <ul className="divide-y divide-line">
        {duels.map((d) => {
          const home = (id: string) => (id === d.a.id ? d.a : d.b);
          return (
            <li key={`${d.a.id}-${d.b.id}`} className="px-5 py-4">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                <p className="truncate text-sm font-medium text-chalk">{d.a.managerName}</p>
                <p className="tabular text-xl font-semibold text-chalk">{d.record.won}<span className="px-1.5 text-mist">–</span>{d.record.lost}</p>
                <p className="truncate text-right text-sm font-medium text-chalk">{d.b.managerName}</p>
              </div>
              {d.meetings.length === 0 ? <p className="mt-1.5 text-center text-xs text-fog">{d.a.save || d.b.save ? "They haven't met yet." : "Unknown until one of them is imported."}</p> : (
                <>
                  <p className="mt-1 text-center text-xs text-fog">Wins each way{d.record.drawn ? `, ${d.record.drawn} drawn` : ""}. Goals {d.record.gf}–{d.record.ga}.</p>
                  <ul className="mt-3 space-y-1">
                    {[...d.meetings].reverse().slice(0, 4).map((m) => (
                      <li key={`${m.date}-${m.home}`} className="flex items-baseline justify-between gap-3 text-xs">
                        <span className="min-w-0 truncate text-chalk/90">{m.homeName} <span className="tabular font-semibold">{m.homeGoals}–{m.awayGoals}</span> {m.awayName}</span>
                        <span className="shrink-0 text-mist">{date(m.date)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {d.next && <p className="mt-3 text-xs text-pitch-200">Next: {home(d.next.home).managerName} at home to {home(d.next.away).managerName}, {date(d.next.date)}{d.next.competition ? `, ${d.next.competition}` : ""}</p>}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
