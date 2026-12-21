import { Heart, Repeat2 } from "lucide-react";
import type { FanMood, FanPersona, FanPost } from "@/lib/types";

const PERSONA_COLOR: Record<FanPersona, string> = {
  Supporter: "bg-pitch-600 text-white",
  "Rival fan": "bg-[#7a1f2b] text-[#f1e6d8]",
  Neutral: "bg-panel-3 text-fog",
  Journalist: "bg-[#1d3b6e] text-[#e9eef7]",
  "Former player": "bg-[#8a6d1f] text-[#fbf3dc]",
  Pundit: "bg-[#5a2a6e] text-[#efe7f3]",
};

export const MOOD_TONE: Record<FanMood, string> = {
  Happy: "text-win", Angry: "text-loss", Sarcastic: "text-[#c9a2e0]", Optimistic: "text-pitch-200", Worried: "text-draw",
};

function ago(m: number) {
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.floor(m / 60)}h`;
  return `${Math.floor(m / 1440)}d`;
}

const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(n));

export function FanPostCard({ p }: { p: FanPost }) {
  const initials = p.author.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <article className="flex gap-3 border-b border-line px-5 py-4 transition-colors hover:bg-panel-2/50">
      <div className={`grid size-10 shrink-0 place-items-center rounded-full text-xs font-bold ${PERSONA_COLOR[p.persona]}`} aria-hidden>{initials}</div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
          <span className="font-semibold text-chalk">{p.author}</span>
          <span className="text-mist">@{p.handle}</span>
          <span className="text-mist">· {ago(p.minutesAgo)}</span>
        </div>
        <p className="mt-1 whitespace-pre-line text-[0.95rem] leading-relaxed text-chalk/90">{p.text}</p>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-mist">
          <span className="inline-flex items-center gap-1.5"><Repeat2 className="size-3.5" />{compact(p.reposts)}</span>
          <span className="inline-flex items-center gap-1.5"><Heart className="size-3.5" />{compact(p.likes)}</span>
          <span>{p.persona}</span>
          <span className={MOOD_TONE[p.mood]}>{p.mood}</span>
        </div>
      </div>
    </article>
  );
}
