"use client";
import { Newspaper, PenLine, Search } from "lucide-react";
import { isChapterArticle } from "@/lib/documentary/chapters";
import { useMemo, useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { ArticleCard } from "@/components/newsroom/article-card";
import { FormAnalysis } from "@/components/newsroom/form-analysis";
import { ShootoutCheck } from "@/components/newsroom/shootout-check";
import { StoryStudio } from "@/components/newsroom/story-studio";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/panel";
import { SyncWithFm } from "@/components/saves/fm-sync";

const FILTERS = ["All", "Favourites", "AI-written", "Desk-written", "Breaking News", "Match Report", "Transfer News", "Analysis", "Injury Update", "Feature", "Opinion"];

export default function NewsroomPage() {
  const { articles: all, updateArticle, canEdit } = useTouchline();
  const articles = useMemo(() => all.filter((a) => !isChapterArticle(a)), [all]);
  // Children only render client-side (after the save loads), so reading the URL here is safe.
  const [open, setOpen] = useState(() => typeof window !== "undefined" && Boolean(new URLSearchParams(window.location.search).get("new")));
  const [filter, setFilter] = useState("All");
  const [q, setQ] = useState("");

  const shown = useMemo(() => articles.filter((a) => {
    if (filter === "Favourites" && !a.favourite) return false;
    if (filter === "AI-written" && a.source !== "ai") return false;
    if (filter === "Desk-written" && a.source !== "demo") return false;
    if (!["All", "Favourites", "AI-written", "Desk-written"].includes(filter) && a.category !== filter) return false;
    if (q && !`${a.headline} ${a.subheadline} ${a.body} ${a.tags.join(" ")}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  }), [articles, filter, q]);

  return (
    <div className="fade-in space-y-8">
      <PageHeader
        kicker="AI Newsroom"
        title="The newsroom"
        description="Sync with your FM save and the press writes up every new result, transfer and injury by itself. Every story draws on your save's history, so storylines carry on from week to week."
        actions={canEdit && !open && <div className="flex flex-wrap gap-2"><SyncWithFm /><FormAnalysis /><Button variant="secondary" icon={<PenLine className="size-4" />} onClick={() => setOpen(true)}>New story</Button></div>}
      />

      {canEdit && <ShootoutCheck />}

      {canEdit && <StoryStudio open={open} onClose={() => setOpen(false)} />}

      <section>
        {articles.length > 0 && (
          <p className="mb-3 text-xs text-mist">
            {articles.filter((a) => a.source === "ai").length} of {articles.length} stories written by the AI. The rest came from the built-in desk writer, which steps in when the AI isn&apos;t available.
          </p>
        )}
        <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap gap-1">
            {FILTERS.map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={`border px-2.5 py-1 text-xs transition-colors ${filter === f ? "border-pitch-500 bg-pitch-800/50 text-chalk" : "border-line text-fog hover:border-line-strong hover:text-chalk"}`}>{f}</button>
            ))}
          </div>
          <label className="relative block md:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-mist" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the archive" className="h-9 w-full border border-line bg-panel pl-8 pr-3 text-sm text-chalk placeholder:text-mist focus:border-pitch-400 focus:outline-none" />
          </label>
        </div>
        {shown.length === 0 ? (
          <div className="border border-line bg-panel">
            <EmptyState
              icon={<Newspaper className="size-5" />}
              title={articles.length ? "Nothing matches that filter" : "The archive is empty"}
              body={articles.length ? "Try another category or search term." : canEdit ? "File your first story to start the archive." : "Nothing has been written for this career yet."}
              action={canEdit && !articles.length ? <Button onClick={() => setOpen(true)}>New story</Button> : undefined}
            />
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((a) => <ArticleCard key={a.id} a={a} onFavourite={canEdit ? () => updateArticle(a.id, { favourite: !a.favourite }) : undefined} />)}
          </div>
        )}
      </section>
    </div>
  );
}
