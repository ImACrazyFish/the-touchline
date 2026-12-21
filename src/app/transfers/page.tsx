"use client";
import { ArrowRight, Repeat, TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import type { ComposerPreset } from "@/components/events/event-composer";
import { TRANSFER_TYPES } from "@/components/events/event-types";
import { ArticleCard } from "@/components/newsroom/article-card";
import { StoryStudio } from "@/components/newsroom/story-studio";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader, Panel, PanelHeader } from "@/components/ui/panel";
import { money, shortDate } from "@/lib/format";
import type { SaveEvent, TransferDetails } from "@/lib/types";

const NEXT: Record<string, TransferDetails["status"]> = {
  Interest: "Bid", "Wants out": "Bid", Bid: "Negotiating", Rejected: "Bid", Negotiating: "Medical", Medical: "Completed",
};

function nextType(next: TransferDetails["status"], t: TransferDetails, club?: string) {
  if (next !== "Completed") return "transfer_rumour" as const;
  if (t.toClub === club) return "signing" as const;
  if (t.fromClub === club) return "sale" as const;
  return "transfer_rumour" as const;
}

export default function TransfersPage() {
  const { events, articles, save, canEdit } = useTouchline();
  const [studio, setStudio] = useState<{ open: boolean; preset?: ComposerPreset; key: number }>({ open: false, key: 0 });

  // Group transfer events by player into developing storylines
  const storylines = useMemo(() => {
    const map = new Map<string, SaveEvent[]>();
    for (const e of events) if (e.transfer) map.set(e.transfer.player, [...(map.get(e.transfer.player) ?? []), e]);
    return [...map.entries()].map(([player, evs]) => ({ player, evs: evs.sort((a, b) => a.date.localeCompare(b.date)) }))
      .sort((a, b) => b.evs.at(-1)!.date.localeCompare(a.evs.at(-1)!.date));
  }, [events]);
  const news = articles.filter((a) => a.category === "Transfer News");

  const openStudio = (preset?: ComposerPreset) => setStudio((s) => ({ open: true, preset, key: s.key + 1 }));

  return (
    <div className="fade-in space-y-8">
      <PageHeader
        kicker="Transfer Insider"
        title="Transfer Insider"
        description="From first whispers to the official announcement. Log each step of a deal and the story develops over several articles."
        actions={canEdit && !studio.open && <Button icon={<Repeat className="size-4" />} onClick={() => openStudio({ type: "transfer_rumour" })}>New transfer story</Button>}
      />
      {canEdit && <StoryStudio key={studio.key} open={studio.open} preset={studio.preset} onClose={() => setStudio((s) => ({ ...s, open: false }))} allowed={TRANSFER_TYPES} angle="transfer" kicker="Transfer Insider" title="Transfer development" eventFilter={(e) => Boolean(e.transfer)} />}

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel className="h-fit">
          <PanelHeader kicker="Live" title="Deal tracker" />
          {storylines.length === 0 ? (
            <EmptyState icon={<TrendingUp className="size-5" />} title="No deals in progress" body="Start with a rumour and build it up step by step." />
          ) : (
            <ul className="divide-y divide-line">
              {storylines.map(({ player, evs }) => {
                const last = evs.at(-1)!.transfer!;
                const next = last.status ? NEXT[last.status] : undefined;
                return (
                  <li key={player} className="px-5 py-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-medium text-chalk">{player}</p>
                      <Badge tone={last.status === "Completed" ? "green" : last.status === "Rejected" ? "red" : "amber"}>{last.status}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-fog">{last.fromClub} <ArrowRight className="inline size-3" /> {last.toClub}{last.fee ? ` · ${money(last.fee)}` : ""}</p>
                    <ol className="mt-3 space-y-1.5 border-l border-line pl-3">
                      {evs.map((e) => (
                        <li key={e.id} className="relative text-xs text-fog before:absolute before:-left-[15.5px] before:top-1.5 before:size-1.5 before:rounded-full before:bg-pitch-400">
                          <span className="text-mist">{shortDate(e.date)}</span> · {e.transfer!.status}
                        </li>
                      ))}
                    </ol>
                    {canEdit && next && (
                      <Button variant="secondary" className="mt-3 !h-8 text-xs" onClick={() => openStudio({ type: nextType(next, last, save?.clubName), transfer: { ...last, status: next } })}>
                        Next development: {next}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
        <div className="xl:col-span-2">
          <p className="kicker mb-4">Transfer news</p>
          {news.length === 0 ? (
            <div className="border border-line bg-panel"><EmptyState icon={<Repeat className="size-5" />} title="No transfer stories yet" body="File a transfer development to get the first story." /></div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">{news.map((a) => <ArticleCard key={a.id} a={a} />)}</div>
          )}
        </div>
      </div>
    </div>
  );
}
