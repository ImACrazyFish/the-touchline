import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`border border-line bg-panel ${className}`}>{children}</section>;
}

export function PanelHeader({ title, kicker, href, linkLabel = "View all", action }: {
  title: string; kicker?: string; href?: string; linkLabel?: string; action?: ReactNode;
}) {
  return (
    <header className="flex items-end justify-between gap-4 border-b border-line px-5 py-3.5">
      <div>
        {kicker && <p className="kicker mb-1">{kicker}</p>}
        <h2 className="text-[0.95rem] font-semibold tracking-tight text-chalk">{title}</h2>
      </div>
      {action}
      {href && (
        <Link href={href} className="group inline-flex items-center gap-1 text-xs font-medium text-fog transition-colors hover:text-chalk">
          {linkLabel}
          <ArrowUpRight className="size-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>
      )}
    </header>
  );
}

export function PageHeader({ kicker, title, description, actions }: {
  kicker?: string; title: string; description?: string; actions?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 border-b border-line pb-6 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        {kicker && <p className="kicker mb-2">{kicker}</p>}
        <h1 className="headline text-3xl font-semibold text-chalk md:text-4xl">{title}</h1>
        {description && <p className="mt-2 text-sm leading-relaxed text-fog">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-4 grid size-11 place-items-center border border-line bg-panel-2 text-pitch-300">{icon}</div>
      <h3 className="text-sm font-semibold text-chalk">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-fog">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "green" | "red" | "amber" }) {
  const tones = {
    neutral: "border-line-strong text-fog",
    green: "border-pitch-500/50 text-pitch-200 bg-pitch-800/40",
    red: "border-loss/40 text-loss bg-loss/5",
    amber: "border-draw/40 text-draw bg-draw/5",
  };
  return <span className={`inline-flex items-center gap-1 border px-1.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wider ${tones[tone]}`}>{children}</span>;
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} />;
}
