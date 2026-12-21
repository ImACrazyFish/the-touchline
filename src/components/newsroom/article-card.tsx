"use client";
import { Star } from "lucide-react";
import Link from "next/link";
import { ShareCardButton } from "@/components/share/share-card";
import { Badge } from "@/components/ui/panel";
import { WriterBadge } from "@/components/ui/writer-badge";
import { Photo, photoForCategory } from "@/components/ui/photo";
import { readingTime, shortDate } from "@/lib/format";
import type { Article } from "@/lib/types";

export function ArticleCard({ a, onFavourite, showImage = true }: { a: Article; onFavourite?: () => void; showImage?: boolean }) {
  return (
    <div className="group relative flex flex-col border border-line bg-panel transition-colors hover:border-line-strong">
      {showImage && (
        <div className="relative aspect-[16/9] overflow-hidden">
          <Photo name={photoForCategory(a.category, a.headline.length)} className="size-full transition-transform duration-700 group-hover:scale-[1.04]" />
          <div className="absolute inset-0 bg-gradient-to-t from-panel to-transparent" />
        </div>
      )}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <Badge tone={a.category === "Match Report" ? "green" : a.category === "Transfer News" ? "amber" : "neutral"}>{a.category}</Badge>
            <WriterBadge source={a.source} />
          </span>
          <span className="flex items-center gap-2.5">
            <ShareCardButton article={a} compact />
            {onFavourite && (
              <button onClick={onFavourite} className={`relative z-10 transition-colors ${a.favourite ? "text-draw" : "text-mist hover:text-chalk"}`} aria-label={a.favourite ? "Remove from favourites" : "Mark as favourite"}>
                <Star className="size-4" fill={a.favourite ? "currentColor" : "none"} />
              </button>
            )}
          </span>
        </div>
        <h3 className="headline mt-3 text-xl font-semibold leading-snug text-chalk">
          <Link href={`/newsroom/${a.id}`} className="after:absolute after:inset-0 group-hover:text-pitch-100">{a.headline}</Link>
        </h3>
        <p className="mt-2 line-clamp-2 text-sm text-fog">{a.subheadline}</p>
        <p className="mt-auto pt-4 text-xs text-mist">{a.journalist} · {a.publication} · {shortDate(a.publishedAt)} · {readingTime(a.body)} min</p>
      </div>
    </div>
  );
}
