"use client";
import { ClipboardList, Trophy } from "lucide-react";
import { useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { ArticleCard } from "@/components/newsroom/article-card";
import { StoryStudio } from "@/components/newsroom/story-studio";
import { Button } from "@/components/ui/button";
import { Crest, colorsFor, shortFor } from "@/components/ui/crest";
import { Badge, EmptyState, PageHeader, Panel, PanelHeader } from "@/components/ui/panel";
import { matchOutcome, outcomeClass, shortDate } from "@/lib/format";

export default function MatchReportsPage() {
  const { save, events, articles, canEdit } = useTouchline();
  const [open, setOpen] = useState(false);
  if (!save) return null;
  const matches = events.filter((e) => e.type === "match_result");
  const reports = articles.filter((a) => a.category === "Match Report");
  const reported = new Set(reports.map((r) => r.eventId));

  return (
    <div className="fade-in space-y-8">
      <PageHeader
        kicker="Match Reports"
        title="Match reports"
        description="Enter the facts of a match and get a full report. Scores and scorers are locked: the press can't change what happened on the pitch."
        actions={canEdit && !open && <Button icon={<ClipboardList className="size-4" />} onClick={() => setOpen(true)}>New match report</Button>}
      />
      {canEdit && <StoryStudio open={open} onClose={() => setOpen(false)} allowed={["match_result"]} angle="match_report" kicker="Match Reports" title="Enter the match" eventFilter={(e) => e.type === "match_result"} />}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <p className="kicker mb-4">Filed reports</p>
          {reports.length === 0 ? (
            <div className="border border-line bg-panel"><EmptyState icon={<Trophy className="size-5" />} title="No reports yet" body="Log a match to get your first report." /></div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">{reports.map((a) => <ArticleCard key={a.id} a={a} />)}</div>
          )}
        </div>
        <Panel className="h-fit">
          <PanelHeader kicker={save.season} title="All results" />
          {matches.length === 0 ? (
            <p className="px-5 py-6 text-sm text-fog">No matches logged yet.</p>
          ) : (
            <ul className="max-h-[640px] divide-y divide-line overflow-y-auto">
              {matches.map((e) => {
                const o = matchOutcome(save, e)!;
                return (
                  <li key={e.id} className="flex items-center gap-3 px-5 py-2.5">
                    <span className={`grid size-6 place-items-center border text-[0.65rem] font-bold ${outcomeClass[o.outcome]}`}>{o.outcome}</span>
                    <Crest short={shortFor(o.opponent)} colors={colorsFor(o.opponent)} size={18} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{o.venue === "H" ? "vs" : "at"} {o.opponent}</p>
                      <p className="text-[0.68rem] text-mist">{shortDate(e.date)} · {e.match?.competition}</p>
                    </div>
                    {reported.has(e.id) && <Badge tone="green">Report</Badge>}
                    <span className="tabular font-semibold">{o.us}–{o.them}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
