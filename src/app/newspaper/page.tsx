"use client";
import { ArrowDown, ArrowUp, Crown, Newspaper, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { SyncLeague } from "@/components/hub/sync-league";
import { useToast } from "@/components/providers/toast";
import { useTouchline } from "@/components/providers/touchline";
import { ShareCardButton } from "@/components/share/share-card";
import { Button, ButtonLink } from "@/components/ui/button";
import { ClubCrest } from "@/components/ui/club-crest";
import { EmptyState, PageHeader, Skeleton } from "@/components/ui/panel";
import { StadiumPhoto } from "@/components/ui/photo";
import { WriterBadge } from "@/components/ui/writer-badge";
import { date, shortDate } from "@/lib/format";
import { hubMembers, type HubMember, type MemberData } from "@/lib/league-hub";
import { matchEvent, PAPER_NAME, publishedEditions, sameMatch, type Edition, type EditionManager, type EditionRace, type PublishedEdition } from "@/lib/newspaper/edition";
import { ordinal } from "@/lib/stats-desk";
import type { Article, Save } from "@/lib/types";

const monthName = (m: string) => date(`${m}-15`, { month: "long", year: "numeric" });

export default function NewspaperPage() {
  const { save, saves, peekSave, publishNewspaper, canEdit } = useTouchline();
  const toast = useToast();
  const members = useMemo(() => (save ? hubMembers(save, saves) : []), [save, saves]);
  const ids = members.filter((m) => m.save).map((m) => m.id).join(",");
  const [data, setData] = useState<Record<string, MemberData> | null>(null);
  const [version, setVersion] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);

  useEffect(() => {
    let stale = false;
    Promise.all((ids ? ids.split(",") : []).map(async (id) => [id, await peekSave(id)] as const))
      .then((rows) => { if (!stale) setData(Object.fromEntries(rows)); })
      .catch((err) => toast("error", `Couldn't load the newspaper: ${(err as Error).message}`));
    return () => { stale = true; };
  }, [ids, version, peekSave, toast]);

  const editions = useMemo(() => (data ? publishedEditions(data) : []), [data]);
  if (!save) return null;
  const imported = members.filter((m) => m.save);
  const today = imported.map((m) => m.save!.currentDate).sort().at(-1);
  const shown = editions.find((e) => e.event.id === picked) ?? editions[0];
  const current = editions[0]?.edition.date === today;

  async function publish() {
    setProgress("Setting the front page");
    try {
      const done = await publishNewspaper(setProgress);
      if (done) { setPicked(null); setVersion((v) => v + 1); toast("success", "The new edition is out."); }
      else toast("info", "Nobody has played since the last edition. Sync a newer FM save first.");
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="fade-in">
      <PageHeader
        kicker="Multiplayer"
        title="League newspaper"
        description="One front page about every manager in your save. A new edition comes out by itself after a sync."
        actions={canEdit && <>
          {imported.length > 1 && (!current || shown === editions[0]) && (
            <Button variant="secondary" loading={!!progress} icon={<RefreshCw className="size-4" />} onClick={publish}>{progress ?? (current ? "Rewrite this edition" : "Publish an edition now")}</Button>
          )}
          <SyncLeague onDone={() => { setPicked(null); setVersion((v) => v + 1); }} />
        </>}
      />
      {!data ? <div className="space-y-6"><Skeleton className="h-24" /><Skeleton className="h-96" /></div> : !shown ? (
        <div className="border border-line bg-panel">
          <EmptyState icon={<Newspaper className="size-5" />} title="No edition yet"
            body={imported.length > 1 ? "Publish the first edition now, or let the next sync do it." : "The newspaper needs a multiplayer save with at least two managers. Import one, then sync all managers."}
            action={save.importedFrom ? undefined : <ButtonLink href="/saves/import">Import .fm save</ButtonLink>} />
        </div>
      ) : (
        <>
          {editions.length > 1 && (
            <label className="mb-4 flex items-center justify-end gap-2 text-xs text-fog">Edition
              <select value={shown.event.id} onChange={(e) => setPicked(e.target.value)} className="h-8 border border-line-strong bg-ink px-2 text-xs text-chalk focus:border-pitch-400 focus:outline-none">
                {editions.map((e) => <option key={e.event.id} value={e.event.id}>No. {e.edition.number}, {date(e.edition.date)}</option>)}
              </select>
            </label>
          )}
          <FrontPage key={shown.event.id} paper={shown} members={members} data={data} />
        </>
      )}
    </div>
  );
}

function FrontPage({ paper, members, data }: { paper: PublishedEdition; members: HubMember[]; data: Record<string, MemberData> }) {
  const { edition: ed, articles } = paper;
  const lead = articles.find((a) => a.category === "Feature");
  // Each report carries its match in its tags (see produceNewspaper).
  const reports = ed.derbies.map((d) => ({ d, a: articles.find((a) => a !== lead && a.tags.includes(d.match.homeName) && a.tags.includes(d.match.awayName) && a.tags.includes(d.match.date)) })).filter((x) => x.a);
  const save = members.find((m) => m.id === ed.lead.home || m.id === ed.lead.away)?.save ?? members.find((m) => m.id === paper.saveId)?.save;
  return (
    <div className="border border-line bg-panel px-5 py-6 md:px-8">
      <header className="border-b-4 border-double border-line-strong pb-4 text-center">
        <p className="headline text-4xl font-semibold text-chalk md:text-6xl">{PAPER_NAME}</p>
        <p className="mt-3 text-xs text-fog">No. {ed.number} · {date(ed.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
      </header>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          {lead && (
            <article>
              <h2 className="headline text-3xl font-semibold text-chalk md:text-5xl">{lead.headline}</h2>
              <p className="headline mt-3 text-lg italic text-fog">{lead.subheadline}</p>
              <Byline a={lead}><ShareCardButton article={lead} save={save} event={matchEvent(ed.lead, data)?.event} compact /></Byline>
              <div className="relative mt-5 aspect-[21/9] overflow-hidden">
                <StadiumPhoto club={ed.lead.homeName} uid={members.find((m) => m.id === ed.lead.home)?.clubUid} name="stadium" className="absolute inset-0 size-full" />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/90 to-transparent" />
                <Score m={ed.lead} members={members} />
              </div>
              <Body text={lead.body} columns />
            </article>
          )}
          {reports.map(({ d, a }) => (
            <article key={a!.id} className="mt-10 border-t border-line-strong pt-6">
              <p className="kicker">Manager against manager</p>
              <h2 className="headline mt-2 text-2xl font-semibold text-chalk md:text-3xl">{a!.headline}</h2>
              <p className="headline mt-2 text-base italic text-fog">{a!.subheadline}</p>
              <Byline a={a!}><ShareCardButton article={a!} save={members.find((m) => m.id === d.match.home)?.save ?? save} event={matchEvent(d.match, data)?.event} compact /></Byline>
              <p className="tabular mt-4 text-sm text-chalk">{d.match.homeName} {d.match.homeGoals}–{d.match.awayGoals} {d.match.awayName}<span className="text-fog"> · {date(d.match.date)}{d.match.competition ? ` · ${d.match.competition}` : ""}</span></p>
              <Body text={a!.body} columns />
            </article>
          ))}
        </div>

        <aside className="min-w-0 space-y-8 lg:border-l lg:border-line lg:pl-8">
          <section>
            <SideTitle>The managers</SideTitle>
            <ul className="divide-y divide-line">{[...ed.managers].sort((a, b) => perGame(b) - perGame(a)).map((m) => <ManagerRow key={m.id} m={m} save={members.find((x) => x.id === m.id)?.save} />)}</ul>
          </section>
          {ed.award && <Race race={ed.award} title={`Manager of the month, ${monthName(ed.award.month)}`} />}
          {ed.race && ed.race.entries.some((e) => e.played) && <Race race={ed.race} title={`The race, ${monthName(ed.race.month)}`} />}
          <Results ed={ed} />
          {ed.next && (
            <section>
              <SideTitle>Next meeting</SideTitle>
              <p className="pt-3 text-sm text-chalk">{ed.next.home} v {ed.next.away}</p>
              <p className="mt-0.5 text-xs text-fog">{date(ed.next.date)}{ed.next.competition ? `, ${ed.next.competition}` : ""}</p>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

const perGame = (m: EditionManager) => (m.record.played ? m.record.points / m.record.played : -1);

const SideTitle = ({ children }: { children: string }) => <h3 className="border-b border-line-strong pb-2 text-sm font-semibold text-chalk">{children}</h3>;

function Byline({ a, children }: { a: Article; children: React.ReactNode }) {
  return <div className="mt-4 flex items-center gap-3 border-y border-line py-2 text-xs text-fog"><span>By <span className="font-medium text-chalk">{a.journalist}</span></span><WriterBadge source={a.source} /><span className="ml-auto flex">{children}</span></div>;
}

function Body({ text, columns = false }: { text: string; columns?: boolean }) {
  return <div className={`mt-5 space-y-4 font-serif text-[1.05rem] leading-[1.65] text-chalk/90 ${columns ? "gap-8 md:columns-2" : ""}`}>{text.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>;
}

function Score({ m, members }: { m: Edition["lead"]; members: HubMember[] }) {
  const crest = (id: string, name: string) => { const x = members.find((y) => y.id === id); return <ClubCrest name={name} uid={x?.clubUid} short={x?.save?.clubShort} colors={x?.save?.clubColors} size={34} />; };
  return (
    <div className="absolute inset-x-0 bottom-0 grid grid-cols-[1fr_auto_1fr] items-center gap-3 p-4 text-sm font-medium text-chalk">
      <span className="flex min-w-0 items-center justify-end gap-2.5 text-right"><span className="min-w-0">{m.homeName}</span>{crest(m.home, m.homeName)}</span>
      <span className="tabular text-2xl font-semibold">{m.homeGoals}–{m.awayGoals}</span>
      <span className="flex min-w-0 items-center gap-2.5">{crest(m.away, m.awayName)}<span className="min-w-0">{m.awayName}</span></span>
    </div>
  );
}

function ManagerRow({ m, save }: { m: EditionManager; save?: Save }) {
  const moved = m.was && m.position ? m.was - m.position : 0;
  return (
    <li className="flex gap-3 py-3.5">
      <ClubCrest name={m.clubName} uid={m.clubUid} short={save?.clubShort} colors={save?.clubColors} size={28} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-chalk">{m.managerName}</p>
        <p className="text-xs text-fog">{m.clubName}{m.position ? `, ${ordinal(m.position)} of ${m.size}` : ""}
          {moved !== 0 && <span className={`ml-1.5 inline-flex items-center ${moved > 0 ? "text-win" : "text-loss"}`}>{moved > 0 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}<span className="sr-only">{moved > 0 ? "up" : "down"} </span>{Math.abs(moved)}</span>}
        </p>
        {m.line && <p className="mt-1.5 font-serif text-[0.95rem] leading-snug text-chalk/90">{m.line}</p>}
      </div>
      <p className="tabular shrink-0 text-xs text-fog">W{m.record.won} D{m.record.drawn} L{m.record.lost}</p>
    </li>
  );
}

function Race({ race, title }: { race: EditionRace; title: string }) {
  return (
    <section>
      <SideTitle>{title}</SideTitle>
      <ol className="divide-y divide-line">
        {race.entries.map((e, i) => (
          <li key={e.id} className="flex items-center gap-2 py-2.5 text-sm">
            <span className="min-w-0 flex-1 truncate text-chalk">{e.managerName}</span>
            {race.finished && i === 0 && e.eligible && <Crown className="size-4 text-draw" aria-label="Winner" />}
            <span className="tabular text-xs text-fog">{!e.played ? "No matches" : e.eligible ? `${e.ppg.toFixed(2)} a game` : "Too few matches"}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Results({ ed }: { ed: Edition }) {
  const [all, setAll] = useState(false);
  const list = all ? ed.results : ed.results.slice(0, 10);
  return (
    <section>
      <SideTitle>Results</SideTitle>
      <ul className="divide-y divide-line">
        {list.map((m) => (
          <li key={`${m.date}-${m.home}-${m.away}`} className="flex items-baseline gap-3 py-2 text-xs">
            <span className={`min-w-0 flex-1 ${sameMatch(m, ed.lead) ? "font-semibold text-chalk" : "text-chalk/90"}`}>{m.homeName} <span className="tabular font-semibold">{m.homeGoals}–{m.awayGoals}</span> {m.awayName}</span>
            <span className="shrink-0 text-mist">{shortDate(m.date)}</span>
          </li>
        ))}
      </ul>
      {ed.results.length > list.length && <button type="button" onClick={() => setAll(true)} className="pt-2 text-xs font-medium text-pitch-200 hover:text-chalk">Show all {ed.results.length}</button>}
    </section>
  );
}
