"use client";
import { WriterBadge } from "@/components/ui/writer-badge";
import { MessagesSquare, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/panel";
import type { Article, FanFeed } from "@/lib/types";
import { FanPostCard } from "./fan-post";

const SHOWN = 5;

/** The fan reactions under a story. Written the first time someone opens it, then kept with it. */
export function ArticleReactions({ article }: { article: Article }) {
  const { articleFanFeed, fanFeeds, canEdit } = useTouchline();
  const [feed, setFeed] = useState<FanFeed | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const started = useRef<string | null>(null);

  // The saved feed for this story, if there is one already.
  const saved = fanFeeds.find((f) => (article.eventId ? f.eventId === article.eventId : !f.eventId && f.topic === article.headline)) ?? null;
  const shown = feed ?? saved;

  useEffect(() => {
    if (saved || !canEdit || started.current === article.id) return;
    started.current = article.id;
    setBusy(true);
    articleFanFeed(article)
      .then(setFeed)
      .catch((err: Error) => setError(err.message))
      .finally(() => setBusy(false));
  }, [article, saved, canEdit, articleFanFeed]);

  async function refresh() {
    setBusy(true);
    setError(null);
    try {
      setFeed(await articleFanFeed(article, { fresh: true }));
      setAll(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const posts = shown?.posts ?? [];
  const visible = all ? posts : posts.slice(0, SHOWN);

  return (
    <section className="mx-auto mt-14 max-w-3xl" aria-labelledby="fan-reactions-heading">
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <p className="kicker">Fan reactions</p>
          <h2 id="fan-reactions-heading" className="headline mt-1 flex items-center gap-2 text-2xl font-semibold text-chalk">What the terraces are saying {shown && <WriterBadge source={shown.source} />}</h2>
        </div>
        {shown && canEdit && (
          <Button variant="ghost" icon={<RefreshCw className="size-4" />} loading={busy} onClick={refresh}>New reactions</Button>
        )}
      </div>
      <div className="border border-line bg-panel">
        {busy && !shown ? (
          <div className="space-y-4 p-5" aria-busy="true" aria-live="polite">
            <p className="text-sm text-fog">Gathering reactions from supporters, rivals and pundits...</p>
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex gap-3">
                <Skeleton className="size-10 rounded-full" />
                <div className="flex-1 space-y-2"><Skeleton className="h-3 w-40" /><Skeleton className="h-3 w-full" /></div>
              </div>
            ))}
          </div>
        ) : error && !shown ? (
          <div className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm">
            <p className="text-fog">Couldn&apos;t load the fan reactions: {error}</p>
            <Button variant="secondary" icon={<RefreshCw className="size-4" />} onClick={refresh}>Try again</Button>
          </div>
        ) : posts.length ? (
          <>
            {visible.map((p, i) => <FanPostCard key={`${p.handle}-${i}`} p={p} />)}
            {posts.length > SHOWN && (
              <button type="button" onClick={() => setAll((x) => !x)} className="flex w-full items-center justify-center gap-2 px-5 py-3 text-sm text-fog hover:bg-panel-2/50 hover:text-chalk">
                <MessagesSquare className="size-4" />
                {all ? "Show fewer" : `Show all ${posts.length} reactions`}
              </button>
            )}
          </>
        ) : canEdit ? null : <p className="p-5 text-sm text-fog">No reactions yet. They are written when the owner of this career opens the story.</p>}
      </div>
      <p className="mt-2 text-xs text-mist">Simulated reactions. Every account and post is fictional.</p>
    </section>
  );
}
