"use client";
import { useEffect, useRef, useState } from "react";
import { date } from "@/lib/format";
import type { PlayerMatch } from "@/lib/players";

const H = 240, PAD = { top: 16, right: 16, bottom: 28, left: 32 };

/** Match ratings in order: a dot per match, and a line for the average of the last five. */
export function RatingsChart({ matches }: { matches: PlayerMatch[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(260, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pts = matches.filter((m): m is PlayerMatch & { rating: number } => m.rating != null);
  if (pts.length < 2) return <p className="px-5 py-6 text-sm text-fog">The trend appears once the save holds ratings for at least two of his matches.</p>;

  const lo = Math.min(6, Math.floor(Math.min(...pts.map((p) => p.rating)))), hi = Math.max(8, Math.ceil(Math.max(...pts.map((p) => p.rating))));
  const inner = width - PAD.left - PAD.right;
  const x = (i: number) => PAD.left + (inner * (i + 0.5)) / pts.length;
  const y = (r: number) => PAD.top + ((hi - r) / (hi - lo)) * (H - PAD.top - PAD.bottom);
  const rolling = pts.map((_, i) => { const w = pts.slice(Math.max(0, i - 4), i + 1); return w.reduce((a, p) => a + p.rating, 0) / w.length; });
  const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  // One label per month, skipping any that would run into the previous one.
  const months: { i: number; text: string }[] = [];
  pts.forEach((p, i) => {
    if (i > 0 && pts[i - 1].date.slice(0, 7) === p.date.slice(0, 7)) return;
    if (months.length && x(i) - x(months.at(-1)!.i) < 34) return;
    months.push({ i, text: date(p.date, { month: "short" }) });
  });
  const a = active != null ? pts[active] : null;

  return (
    <div className="px-5 py-4">
      <div className="mb-2 flex gap-5 text-xs text-fog" aria-hidden>
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-fog" /> Match rating</span>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-pitch-300" /> Average of the last five</span>
      </div>
      <div ref={box} className="relative">
        <svg
          width={width} height={H} role="img" className="block max-w-full touch-pan-y"
          aria-label={`Ratings over ${pts.length} matches, from ${pts[0].rating.toFixed(1)} to ${pts.at(-1)!.rating.toFixed(1)}. The match list below has every value.`}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setActive(Math.max(0, Math.min(pts.length - 1, Math.floor(((e.clientX - r.left - PAD.left) / inner) * pts.length))));
          }}
          onPointerLeave={() => setActive(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} className="stroke-line" />
              <text x={PAD.left - 10} y={y(t) + 4} textAnchor="end" className="tabular fill-mist text-[11px]">{t}</text>
            </g>
          ))}
          {months.map((m) => <text key={m.i} x={x(m.i)} y={H - 8} textAnchor="middle" className="fill-mist text-[11px]">{m.text}</text>)}
          {active != null && <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={H - PAD.bottom} className="stroke-line-strong" />}
          <polyline points={rolling.map((r, i) => `${x(i)},${y(r)}`).join(" ")} fill="none" strokeWidth={2} strokeLinejoin="round" className="stroke-pitch-300" />
          {pts.map((p, i) => <circle key={p.event.id} cx={x(i)} cy={y(p.rating)} r={active === i ? 6 : 4} strokeWidth={2} className={`stroke-panel ${active === i ? "fill-chalk" : "fill-fog"}`} />)}
        </svg>
        {a && active != null && (
          <div
            className="pointer-events-none absolute top-0 z-10 w-48 border border-line-strong bg-panel-2 px-3 py-2 text-xs shadow-xl shadow-black/40"
            style={x(active) > width / 2 ? { right: width - x(active) + 12 } : { left: x(active) + 12 }}
          >
            <p className="tabular text-base font-semibold text-chalk">{a.rating.toFixed(1)}</p>
            <p className="text-chalk">{a.venue === "H" ? "vs" : "at"} {a.opponent} {a.us}–{a.them}</p>
            <p className="text-fog">{date(a.date)}</p>
            <p className="text-fog">{[a.goals ? `${a.goals} ${a.goals === 1 ? "goal" : "goals"}` : null, a.assists ? `${a.assists} ${a.assists === 1 ? "assist" : "assists"}` : null, `last five ${rolling[active].toFixed(2)}`].filter(Boolean).join(" · ")}</p>
          </div>
        )}
      </div>
    </div>
  );
}
