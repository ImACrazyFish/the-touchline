"use client";
import { Check, PenLine, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTouchline } from "@/components/providers/touchline";
import { useToast } from "@/components/providers/toast";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Badge } from "@/components/ui/panel";
import type { ArticleAngle } from "@/lib/ai/prompt";
import { date } from "@/lib/format";
import type { Article, ArticleCategory, ArticleDraft, SaveEvent } from "@/lib/types";

const CATEGORIES: ArticleCategory[] = ["Breaking News", "Match Report", "Transfer News", "Analysis", "Feature", "Opinion", "Injury Update", "Club Statement"];

export interface DeskState {
  event: SaveEvent;
  draft: ArticleDraft;
  source: Article["source"];
  variant: number;
  angle?: ArticleAngle;
}

/** Shows a freshly generated draft: regenerate, edit, publish or discard. */
export function DraftDesk({ state, onChange, onDone }: { state: DeskState; onChange: (s: DeskState) => void; onDone: () => void }) {
  const { generateDraft, publishArticle } = useTouchline();
  const toast = useToast();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<"regen" | "publish" | null>(null);
  const d = state.draft;
  const setD = (patch: Partial<ArticleDraft>) => onChange({ ...state, draft: { ...d, ...patch } });

  async function regenerate() {
    setBusy("regen");
    try {
      const variant = state.variant + 1;
      const res = await generateDraft(state.event, { variant, angle: state.angle });
      onChange({ ...state, draft: res.draft, source: res.source, variant });
      setEditing(false);
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function publish() {
    setBusy("publish");
    try {
      const a = await publishArticle(d, { event: state.event, source: state.source });
      toast("success", "Story filed to the archive.");
      onDone();
      router.push(`/newsroom/${a.id}`);
    } catch (err) {
      toast("error", (err as Error).message);
      setBusy(null);
    }
  }

  return (
    <div className="fade-in border border-pitch-700/70 bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-pitch-900/40 px-5 py-3">
        <div className="flex items-center gap-2 text-xs text-pitch-100">
          <Sparkles className="size-4 text-pitch-300" />
          Draft {state.variant + 1} · {state.source === "ai" ? "written by AI" : "demo writer"} · based on <span className="font-medium">{state.event.title}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" icon={<RefreshCw className="size-4" />} loading={busy === "regen"} onClick={regenerate}>Another version</Button>
          <Button variant="ghost" icon={<PenLine className="size-4" />} onClick={() => setEditing((e) => !e)}>{editing ? "Preview" : "Edit"}</Button>
          <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => { onDone(); toast("info", "Draft discarded. The event stays in your save's history."); }}>Discard</Button>
          <Button icon={<Check className="size-4" />} loading={busy === "publish"} onClick={publish}>Save to archive</Button>
        </div>
      </div>

      {editing ? (
        <div className="space-y-4 p-5">
          <Field label="Headline"><Input value={d.headline} onChange={(e) => setD({ headline: e.target.value })} /></Field>
          <Field label="Subheadline"><Input value={d.subheadline} onChange={(e) => setD({ subheadline: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Journalist"><Input value={d.journalist} onChange={(e) => setD({ journalist: e.target.value })} /></Field>
            <Field label="Publication"><Input value={d.publication} onChange={(e) => setD({ publication: e.target.value })} /></Field>
            <Field label="Category"><Select value={d.category} onChange={(e) => setD({ category: e.target.value as ArticleCategory })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
          </div>
          <Field label="Article"><Textarea value={d.body} onChange={(e) => setD({ body: e.target.value })} className="min-h-80 font-serif text-base leading-relaxed" /></Field>
        </div>
      ) : (
        <article className="mx-auto max-w-2xl px-5 py-8">
          <Badge tone="green">{d.category}</Badge>
          <h2 className="headline mt-3 text-3xl font-semibold text-chalk">{d.headline}</h2>
          <p className="headline mt-2 text-lg italic text-fog">{d.subheadline}</p>
          <p className="mt-4 border-y border-line py-2 text-xs text-mist">By <span className="text-chalk">{d.journalist}</span> · {d.publication} · {date(state.event.date)}</p>
          <div className="mt-6 space-y-4 font-serif text-[1.05rem] leading-relaxed text-chalk/90">
            {d.body.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
          </div>
        </article>
      )}
    </div>
  );
}
