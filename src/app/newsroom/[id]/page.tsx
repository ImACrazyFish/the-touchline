"use client";
import { ArrowLeft, Check, Link2, PenLine, Sparkles, Star, Trash2 } from "lucide-react";
import Link from "next/link";
import { use, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useTouchline } from "@/components/providers/touchline";
import { useToast } from "@/components/providers/toast";
import { ArticleReactions } from "@/components/fans/article-reactions";
import { ArticleCard } from "@/components/newsroom/article-card";
import { ShareCardButton } from "@/components/share/share-card";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Badge, EmptyState } from "@/components/ui/panel";
import { WriterBadge } from "@/components/ui/writer-badge";
import { ArticlePhoto } from "@/components/ui/photo";
import { date, readingTime } from "@/lib/format";
import { playerHref, playerIndex } from "@/lib/players";

export default function ArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { save, articles, events, updateArticle, deleteArticle, canRewrite, rewriteWithAI, canEdit, status } = useTouchline();
  const toast = useToast();
  const router = useRouter();
  const a = articles.find((x) => x.id === id);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ headline: "", subheadline: "", body: "" });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [rewriting, setRewriting] = useState(false);

  const players = useMemo(() => new Set(save ? playerIndex(save, events).map((p) => p.name) : []), [save, events]);

  if (!a) {
    return (
      <div className="border border-line bg-panel">
        <EmptyState icon={<Link2 className="size-5" />} title="Story not found" body="It may have been deleted, or it belongs to another save." action={<ButtonLink href="/newsroom" variant="secondary">Back to the newsroom</ButtonLink>} />
      </div>
    );
  }

  const event = events.find((e) => e.id === a.eventId);
  const related = articles.filter((x) => x.id !== a.id && x.tags.some((t) => a.tags.includes(t))).slice(0, 3);

  return (
    <div className="fade-in">
      <Link href="/newsroom" className="mb-6 inline-flex items-center gap-1.5 text-sm text-fog hover:text-chalk"><ArrowLeft className="size-4" /> Newsroom</Link>

      <div className="relative mb-10 h-64 overflow-hidden border border-line md:h-96">
        <ArticlePhoto article={a} className="absolute inset-0 size-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-transparent" />
      </div>

      <div className="mx-auto max-w-3xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Badge tone="green">{a.category}</Badge>
          <div className="flex flex-wrap gap-1">
            {canEdit && <Button variant="ghost" icon={<Star className="size-4" fill={a.favourite ? "currentColor" : "none"} />} onClick={() => updateArticle(a.id, { favourite: !a.favourite })} className={a.favourite ? "!text-draw" : ""}>
              {a.favourite ? "Favourite" : "Mark favourite"}
            </Button>}
            {!editing && <ShareCardButton article={a} />}
            {canEdit && (a.source === "demo" || status.ai) && !editing && canRewrite(a) && (
              <Button variant="ghost" loading={rewriting} icon={<Sparkles className="size-4" />} onClick={async () => {
                setRewriting(true);
                try {
                  if (await rewriteWithAI(a)) toast("success", "Rewritten by the AI.");
                } catch (err) { toast("error", (err as Error).message); } finally { setRewriting(false); }
              }}>{a.source === "ai" ? "Write a new version" : "Rewrite with AI"}</Button>
            )}
            {!canEdit ? null : editing ? (
              <Button icon={<Check className="size-4" />} onClick={async () => {
                try { await updateArticle(a.id, draft); setEditing(false); toast("success", "Changes saved."); } catch (err) { toast("error", (err as Error).message); }
              }}>Save changes</Button>
            ) : (
              <Button variant="ghost" icon={<PenLine className="size-4" />} onClick={() => { setDraft({ headline: a.headline, subheadline: a.subheadline, body: a.body }); setEditing(true); }}>Edit</Button>
            )}
            {!canEdit ? null : confirmDelete ? (
              <>
                <Button variant="danger" onClick={async () => { await deleteArticle(a.id); toast("success", "Story deleted."); router.push("/newsroom"); }}>Delete for good</Button>
                <Button variant="ghost" onClick={() => setConfirmDelete(false)}>Cancel</Button>
              </>
            ) : (
              <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete(true)}>Delete</Button>
            )}
          </div>
        </div>

        {editing ? (
          <div className="mt-6 space-y-4">
            <Field label="Headline"><Input value={draft.headline} onChange={(e) => setDraft({ ...draft, headline: e.target.value })} /></Field>
            <Field label="Subheadline"><Input value={draft.subheadline} onChange={(e) => setDraft({ ...draft, subheadline: e.target.value })} /></Field>
            <Field label="Article"><Textarea value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} className="min-h-96 font-serif text-base leading-relaxed" /></Field>
            <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        ) : (
          <article>
            <h1 className="headline mt-4 text-4xl font-semibold text-chalk md:text-5xl">{a.headline}</h1>
            <p className="headline mt-3 text-xl italic text-fog">{a.subheadline}</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-line py-3 text-xs text-mist">
              <span>By <span className="font-medium text-chalk">{a.journalist}</span></span>
              <span>{a.publication}</span>
              <span>{date(a.publishedAt)}</span>
              <span>{readingTime(a.body)} min read</span>
              <WriterBadge source={a.source} />
            </div>
            <div className="mt-8 space-y-5 font-serif text-[1.13rem] leading-[1.75] text-chalk/90 first-letter:float-left first-letter:mr-2 first-letter:font-serif first-letter:text-6xl first-letter:font-semibold first-letter:leading-[0.85] first-letter:text-pitch-300">
              {a.body.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
            </div>
            {(event || a.tags.length > 0) && (
              <footer className="mt-10 space-y-3 border-t border-line pt-5 text-sm">
                {event && <p className="text-fog">Based on: <span className="text-chalk">{event.title}</span> ({date(event.date)})</p>}
                {a.tags.length > 0 && <div className="flex flex-wrap gap-1.5">{a.tags.map((t) => (players.has(t) ? <Link key={t} href={playerHref(t)} className="hover:brightness-125"><Badge tone="green">{t}</Badge></Link> : <Badge key={t}>{t}</Badge>))}</div>}
              </footer>
            )}
          </article>
        )}
      </div>

      {!editing && <ArticleReactions article={a} />}

      {related.length > 0 && (
        <section className="mx-auto mt-16 max-w-6xl">
          <p className="kicker mb-4">Previous stories on this</p>
          <div className="grid gap-5 md:grid-cols-3">{related.map((r) => <ArticleCard key={r.id} a={r} showImage={false} />)}</div>
        </section>
      )}
    </div>
  );
}
