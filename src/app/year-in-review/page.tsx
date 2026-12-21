"use client";
import { Award, Crown, Flame, Footprints, Goal, Handshake, Newspaper, RefreshCw, Shield, Sparkles, TrendingDown, TrendingUp, Trophy, Zap } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { useToast } from "@/components/providers/toast";
import { FanPostCard } from "@/components/fans/fan-post";
import { ArticleCard } from "@/components/newsroom/article-card";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, Panel, PanelHeader } from "@/components/ui/panel";
import { Photo } from "@/components/ui/photo";
import { date, outcomeClass, shortDate } from "@/lib/format";
import {
  buildYearReview, reviewDate, reviewEventFor, seasonCoverage, seasonLabel, seasonsWithMatches, type PlayerSeason, type ReviewMatch, type YearReview,
} from "@/lib/review/year-review";

export default function YearInReviewPage() {
  const { save, events, articles, fanFeeds, writeYearReview, canEdit } = useTouchline();
  const toast = useToast();
  const seasons = useMemo(() => seasonsWithMatches(events), [events]);
  const [picked, setPicked] = useState<number | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  // Default to the newest completed season, else the one in progress.
  const year = picked ?? (save ? seasons.find((y) => save.currentDate >= reviewDate(y)) ?? seasons[0] : undefined);
  const review = useMemo(() => (save && year !== undefined ? buildYearReview(save, events, year) : null), [save, events, year]);
  const reviewEvent = year !== undefined ? reviewEventFor(events, year) : undefined;
  const pieces = reviewEvent ? articles.filter((a) => a.eventId === reviewEvent.id) : [];
  const verdict = pieces.find((a) => a.category === "Feature") ?? pieces[0];
  const reportCard = pieces.find((a) => a !== verdict);
  const fansVerdict = reviewEvent ? fanFeeds.find((f) => f.eventId === reviewEvent.id) : undefined;
  const coverage = useMemo(() => (review ? seasonCoverage(review, events, articles, fanFeeds, reviewEvent?.id) : null), [review, events, articles, fanFeeds, reviewEvent?.id]);

  if (!save) return null;

  async function write() {
    if (year === undefined) return;
    setProgress("Reviewing the season");
    try {
      await writeYearReview(year, setProgress);
      toast("success", `The ${review?.label} Year in Review is filed.`);
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setProgress(null);
    }
  }

  if (!review || review.record.played === 0) {
    return (
      <Panel>
        <EmptyState icon={<Award className="size-5" />} title="No season to review yet"
          body="Every 1 July the newsroom looks back on the season that just ended. Sync with FM and play some matches, and the review builds itself." />
      </Panel>
    );
  }

  const r = review;
  const rec = r.record;
  const star = r.bestPlayers[0] ?? r.topScorers[0];

  return (
    <div className="fade-in space-y-10">
      {/* Hero */}
      <div className="relative overflow-hidden border border-line">
        <Photo name="floodlights" className="absolute inset-0 size-full opacity-35" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/85 to-ink/30" />
        <div className="relative px-6 py-10 md:px-10 md:py-14">
          <div className="flex flex-wrap items-center gap-2">
            <p className="kicker flex items-center gap-2"><Award className="size-3.5" /> Year in Review</p>
            {r.complete ? <Badge tone="green">Season complete</Badge> : <Badge tone="amber">Season so far · full review on {date(reviewDate(r.year))}</Badge>}
          </div>
          <h1 className="headline mt-3 max-w-3xl text-4xl font-semibold md:text-6xl">{save.clubName}<span className="block text-pitch-200">{r.label}</span></h1>
          {r.finish && <p className="mt-3 text-lg text-chalk/90">{r.finish}</p>}
          <div className="mt-8 grid max-w-3xl grid-cols-3 gap-px border border-line bg-line sm:grid-cols-6">
            <Stat label="Played" value={rec.played} />
            <Stat label="Won" value={rec.won} tone="text-win" />
            <Stat label="Drawn" value={rec.drawn} tone="text-draw" />
            <Stat label="Lost" value={rec.lost} tone="text-loss" />
            <Stat label="Goals" value={`${rec.gf}-${rec.ga}`} />
            <Stat label="Clean sheets" value={rec.cleanSheets} />
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            {seasons.length > 1 && seasons.map((y) => (
              <button key={y} onClick={() => setPicked(y)} className={`border px-3 py-1.5 text-xs ${y === r.year ? "border-pitch-400 bg-pitch-800/50 text-chalk" : "border-line text-fog hover:text-chalk"}`}>
                {seasonLabel(y)}
              </button>
            ))}
            {canEdit && r.complete && (
              <Button variant={reviewEvent ? "secondary" : "primary"} loading={!!progress} icon={reviewEvent ? <RefreshCw className="size-4" /> : <Sparkles className="size-4" />} onClick={write}>
                {progress ?? (reviewEvent ? "Rewrite the review" : "Write the Year in Review")}
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* The newsroom's verdict */}
      {(verdict || reportCard) && (
        <section>
          <SectionTitle icon={<Newspaper className="size-4" />} title="The verdict" />
          <div className="grid gap-5 md:grid-cols-2">
            {verdict && <ArticleCard a={verdict} />}
            {reportCard && <ArticleCard a={reportCard} />}
          </div>
        </section>
      )}
      {canEdit && r.complete && !reviewEvent && (
        <Panel className="px-5 py-4 text-sm text-fog">
          The season is over. The newsroom writes this review automatically the first time you sync past 1 July, or press <span className="text-chalk">Write the Year in Review</span> now.
        </Panel>
      )}

      {/* Awards */}
      <section>
        <SectionTitle icon={<Trophy className="size-4" />} title="Season awards" />
        <div className="grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {star && <AwardTile icon={<Crown />} label="Player of the season" name={star.name} detail={playerLine(star)} highlight />}
          {r.topScorers[0] && <AwardTile icon={<Goal />} label="Top scorer" name={r.topScorers[0].name} detail={`${r.topScorers[0].goals} goals`} />}
          {r.topAssists[0] && <AwardTile icon={<Handshake />} label="Assist king" name={r.topAssists[0].name} detail={`${r.topAssists[0].assists} assists`} />}
          {r.mostPotm[0] && <AwardTile icon={<Award />} label="Most player of the match awards" name={r.mostPotm[0].name} detail={`${r.mostPotm[0].potm} awards`} />}
          {r.bestPerformance && <AwardTile icon={<Zap />} label="Performance of the season" name={r.bestPerformance.player} detail={`${r.bestPerformance.rating.toFixed(1)} ${vs(r.bestPerformance.match)} (${score(r.bestPerformance.match)})`} />}
          {r.everPresent && <AwardTile icon={<Footprints />} label="Ever-present" name={r.everPresent.name} detail={`${r.everPresent.minutes.toLocaleString("en-GB")} minutes in ${r.everPresent.apps} games`} />}
          {r.worstPlayers[0] && <AwardTile icon={<TrendingDown />} label="Disappointment of the season" name={r.worstPlayers[0].name} detail={playerLine(r.worstPlayers[0])} sad />}
        </div>
      </section>

      {/* Best and worst players */}
      <section className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <PanelHeader kicker="Top of the class" title={r.hasRatings ? "Best players by average rating" : "Top scorers"} />
          <PlayerTable players={r.hasRatings ? r.bestPlayers : r.topScorers} ratings={r.hasRatings} good />
        </Panel>
        <Panel>
          <PanelHeader kicker="Must do better" title="Worst players by average rating" />
          {r.worstPlayers.length
            ? <PlayerTable players={r.worstPlayers} ratings />
            : <p className="px-5 py-6 text-sm text-fog">{r.hasRatings ? "Not enough regulars to call it yet." : "Match ratings come in with a Football Manager save import, and they decide who struggled."}</p>}
        </Panel>
      </section>

      {/* Matches */}
      <section>
        <SectionTitle icon={<Flame className="size-4" />} title="The matches" />
        <div className="grid gap-px border border-line bg-line md:grid-cols-3">
          {r.biggestWin && <MatchTile label="Biggest win" m={r.biggestWin} />}
          {r.heaviestDefeat && <MatchTile label="Heaviest defeat" m={r.heaviestDefeat} />}
          {r.highestScoring && <MatchTile label="Highest scoring" m={r.highestScoring} />}
        </div>
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <Panel>
            <PanelHeader kicker="Rewatch these" title="Best matches" />
            <MatchList matches={r.bestMatches} />
          </Panel>
          <Panel>
            <PanelHeader kicker="Delete the tapes" title="Worst matches" />
            {r.worstMatches.length ? <MatchList matches={r.worstMatches} /> : <p className="px-5 py-6 text-sm text-fog">Not a single bad day. Remarkable.</p>}
          </Panel>
        </div>
        {r.derbies.length > 0 && (
          <Panel className="mt-5">
            <PanelHeader kicker="Bragging rights" title="Derbies" />
            <MatchList matches={r.derbies} />
          </Panel>
        )}
      </section>

      {/* Month by month + runs */}
      <section className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <Panel>
          <PanelHeader kicker="Month by month" title="How the season unfolded" />
          <MonthChart review={r} />
        </Panel>
        <Panel>
          <PanelHeader kicker="Runs & records" title="Numbers that tell the story" />
          <ul className="divide-y divide-line text-sm">
            {r.longestWinRun && <Fact icon={<TrendingUp />} label="Longest winning run" value={`${r.longestWinRun.length} (${shortDate(r.longestWinRun.from)} to ${shortDate(r.longestWinRun.to)})`} />}
            {r.longestUnbeatenRun && <Fact icon={<Shield />} label="Longest unbeaten run" value={`${r.longestUnbeatenRun.length} matches`} />}
            <Fact icon={<Goal />} label="Goals per game" value={(rec.gf / rec.played).toFixed(2)} />
            <Fact icon={<Shield />} label="Conceded per game" value={(rec.ga / rec.played).toFixed(2)} />
            <Fact icon={<TrendingDown />} label="Failed to score" value={`${rec.failedToScore} ${rec.failedToScore === 1 ? "match" : "matches"}`} />
            {r.competitions.map((c) => <Fact key={c.name} icon={<Trophy />} label={c.name} value={`W${c.won} D${c.drawn} L${c.lost}`} />)}
          </ul>
        </Panel>
      </section>

      {/* Transfers + key moments */}
      {(r.signings.length > 0 || r.departures.length > 0 || r.keyMoments.length > 0) && (
        <section className="grid gap-5 lg:grid-cols-2">
          {(r.signings.length > 0 || r.departures.length > 0) && (
            <Panel>
              <PanelHeader kicker="Comings & goings" title="Transfer business" />
              <div className="grid gap-px bg-line sm:grid-cols-2">
                <TransferCol title="In" rows={r.signings} />
                <TransferCol title="Out" rows={r.departures} />
              </div>
            </Panel>
          )}
          {r.keyMoments.length > 0 && (
            <Panel>
              <PanelHeader kicker="Chapters" title="The moments that defined it" href="/documentary" linkLabel="Full timeline" />
              <ol className="divide-y divide-line">
                {r.keyMoments.map((k) => (
                  <li key={k.eventId} className="flex gap-4 px-5 py-3 text-sm">
                    <span className="w-14 shrink-0 text-xs text-mist">{shortDate(k.date)}</span>
                    <span className="text-chalk">{k.title}</span>
                  </li>
                ))}
              </ol>
            </Panel>
          )}
        </section>
      )}

      {/* Media & fans */}
      <section className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <Panel>
          <PanelHeader kicker="As it was reported" title="Headlines of the season" href="/newsroom" />
          {coverage && coverage.headlines.length ? (
            <ul className="divide-y divide-line">
              {coverage.headlines.map((a) => (
                <li key={a.id} className="px-5 py-3.5">
                  <p className="text-xs text-mist">{shortDate(a.publishedAt)} · {a.publication}</p>
                  <Link href={`/newsroom/${a.id}`} className="headline mt-1 block text-lg leading-snug text-chalk hover:text-pitch-100">{a.headline}</Link>
                </li>
              ))}
            </ul>
          ) : <p className="px-5 py-6 text-sm text-fog">No stories were filed this season.</p>}
        </Panel>
        <Panel>
          <PanelHeader kicker="The terraces" title={fansVerdict ? "The fans' verdict" : "Most-liked fan posts"} />
          {(fansVerdict?.posts ?? coverage?.posts ?? []).slice(0, 6).map((p, i) => <FanPostCard key={i} p={p} />)}
          {!fansVerdict && !coverage?.posts.length && <p className="px-5 py-6 text-sm text-fog">The fans will have their say when the review is written.</p>}
        </Panel>
      </section>
    </div>
  );
}

const score = (m: ReviewMatch) => `${m.us}-${m.them}`;
const vs = (m: ReviewMatch) => `${m.venue === "H" ? "v" : "at"} ${m.opponent}`;
const playerLine = (p: PlayerSeason) =>
  [p.avg !== null ? `${p.avg.toFixed(2)} avg` : null, p.avg !== null ? `${p.apps} apps` : null, `${p.goals} ${p.goals === 1 ? "goal" : "goals"}`, `${p.assists} ${p.assists === 1 ? "assist" : "assists"}`].filter(Boolean).join(" · ");

function Stat({ label, value, tone = "text-chalk" }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="bg-ink/80 px-4 py-3">
      <p className={`headline text-3xl font-semibold ${tone}`}>{value}</p>
      <p className="mt-1 text-[0.65rem] font-semibold uppercase tracking-wider text-mist">{label}</p>
    </div>
  );
}

function SectionTitle({ icon, title }: { icon: ReactNode; title: string }) {
  return <h2 className="headline mb-4 flex items-center gap-2 text-2xl font-semibold text-chalk"><span className="text-pitch-300">{icon}</span>{title}</h2>;
}

function AwardTile({ icon, label, name, detail, highlight, sad }: { icon: ReactNode; label: string; name: string; detail: string; highlight?: boolean; sad?: boolean }) {
  return (
    <div className={`flex gap-4 px-5 py-5 ${highlight ? "bg-pitch-900" : "bg-panel"}`}>
      <div className={`grid size-10 shrink-0 place-items-center border [&>svg]:size-5 ${sad ? "border-loss/40 text-loss" : "border-pitch-600 text-pitch-200"}`}>{icon}</div>
      <div className="min-w-0">
        <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-mist">{label}</p>
        <p className="headline mt-1 text-xl font-semibold text-chalk">{name}</p>
        <p className="mt-0.5 text-xs text-fog">{detail}</p>
      </div>
    </div>
  );
}

function PlayerTable({ players, ratings, good }: { players: PlayerSeason[]; ratings: boolean; good?: boolean }) {
  if (!players.length) return <p className="px-5 py-6 text-sm text-fog">No player data for this season yet.</p>;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-line text-left text-[0.65rem] uppercase tracking-wider text-mist">
          <th className="px-5 py-2 font-semibold">Player</th>
          {ratings && <th className="px-2 py-2 text-right font-semibold">Apps</th>}
          <th className="px-2 py-2 text-right font-semibold">G</th>
          <th className="px-2 py-2 text-right font-semibold">A</th>
          {ratings && <th className="px-2 py-2 text-right font-semibold">PotM</th>}
          {ratings && <th className="px-5 py-2 text-right font-semibold">Avg</th>}
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {players.map((p, i) => (
          <tr key={p.name}>
            <td className="px-5 py-2.5 text-chalk"><span className="mr-2 text-mist">{i + 1}</span>{p.name}</td>
            {ratings && <td className="px-2 py-2.5 text-right text-fog">{p.apps}</td>}
            <td className="px-2 py-2.5 text-right text-fog">{p.goals}</td>
            <td className="px-2 py-2.5 text-right text-fog">{p.assists}</td>
            {ratings && <td className="px-2 py-2.5 text-right text-fog">{p.potm}</td>}
            {ratings && <td className={`px-5 py-2.5 text-right font-semibold ${good ? "text-win" : "text-loss"}`}>{p.avg?.toFixed(2)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function MatchTile({ label, m }: { label: string; m: ReviewMatch }) {
  return (
    <div className="bg-panel px-5 py-5">
      <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-mist">{label}</p>
      <p className={`headline mt-2 text-4xl font-semibold ${m.outcome === "W" ? "text-win" : m.outcome === "L" ? "text-loss" : "text-draw"}`}>{score(m)}</p>
      <p className="mt-1 text-sm text-chalk">{vs(m)}</p>
      <p className="mt-0.5 text-xs text-mist">{m.competition} · {date(m.date)}{m.playerOfTheMatch ? ` · PotM ${m.playerOfTheMatch}` : ""}</p>
    </div>
  );
}

function MatchList({ matches }: { matches: ReviewMatch[] }) {
  return (
    <ul className="divide-y divide-line">
      {matches.map((m) => (
        <li key={m.eventId} className="flex items-center gap-4 px-5 py-3">
          <span className={`grid size-7 shrink-0 place-items-center border text-xs font-bold ${outcomeClass[m.outcome]}`}>{m.outcome}</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-chalk">{score(m)} {vs(m)}</p>
            <p className="text-xs text-mist">{m.note} · {m.competition} · {shortDate(m.date)}</p>
          </div>
          {m.playerOfTheMatch && <span className="hidden text-xs text-fog sm:block">PotM {m.playerOfTheMatch}</span>}
        </li>
      ))}
    </ul>
  );
}

function MonthChart({ review }: { review: YearReview }) {
  const max = Math.max(...review.months.map((m) => m.played), 1);
  return (
    <div className="flex items-end gap-2 overflow-x-auto px-5 pb-4 pt-6">
      {review.months.map((m) => {
        const pts = m.won * 3 + m.drawn;
        const ppg = m.played ? pts / m.played : 0;
        return (
          <div key={m.month} className="flex min-w-12 flex-1 flex-col items-center gap-1.5" title={`${m.won}W ${m.drawn}D ${m.lost}L, ${m.gf}-${m.ga}`}>
            <span className="text-[0.65rem] text-fog">{ppg.toFixed(1)}</span>
            <div className="flex w-full flex-col-reverse" style={{ height: 120 }}>
              <div className="bg-win/70" style={{ height: `${(m.won / max) * 100}%` }} />
              <div className="bg-draw/60" style={{ height: `${(m.drawn / max) * 100}%` }} />
              <div className="bg-loss/70" style={{ height: `${(m.lost / max) * 100}%` }} />
            </div>
            <span className="text-[0.65rem] uppercase tracking-wider text-mist">{date(`${m.month}-01`, { month: "short" })}</span>
          </div>
        );
      })}
    </div>
  );
}

function Fact({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <span className="text-pitch-300 [&>svg]:size-4">{icon}</span>
      <span className="flex-1 text-fog">{label}</span>
      <span className="font-medium text-chalk">{value}</span>
    </li>
  );
}

function TransferCol({ title, rows }: { title: string; rows: YearReview["signings"] }) {
  return (
    <div className="bg-panel px-5 py-4">
      <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-mist">{title}</p>
      {rows.length ? (
        <ul className="mt-2 space-y-2 text-sm">
          {rows.map((t) => (
            <li key={t.player + t.date}>
              <span className="text-chalk">{t.player}</span>
              <span className="block text-xs text-mist">{title === "In" ? "from" : "to"} {t.club}{t.loan ? " (loan)" : ""} · {shortDate(t.date)}</span>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm text-fog">None</p>}
    </div>
  );
}
