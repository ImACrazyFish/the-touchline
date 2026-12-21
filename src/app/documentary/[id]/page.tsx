"use client";
import { ArrowLeft, ArrowRight, Film, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useState } from "react";
import { useChapters } from "@/components/documentary/use-chapters";
import { WriterBadge } from "@/components/ui/writer-badge";
import { useTouchline } from "@/components/providers/touchline";
import { useToast } from "@/components/providers/toast";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/panel";
import { Photo, type PhotoKey } from "@/components/ui/photo";
import { rewriteVariant } from "@/lib/documentary/chapters";
import { date } from "@/lib/format";

const PHOTOS: PhotoKey[] = ["crowd", "floodlights", "stadium", "pitch"];

export default function ChapterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { save, writeChapter, canEdit } = useTouchline();
  const toast = useToast();
  const router = useRouter();
  const chapters = useChapters();
  const [busy, setBusy] = useState(false);
  const i = chapters.findIndex((c) => c.article?.id === id);
  const c = chapters[i];

  if (!save || !c?.article) {
    return (
      <div className="border border-line bg-panel">
        <EmptyState icon={<Film className="size-5" />} title="Chapter not found" body="It may have been rewritten. Head back to the documentary to find it." action={<ButtonLink href="/documentary" variant="secondary">Back to the documentary</ButtonLink>} />
      </div>
    );
  }
  const a = c.article;
  const prev = chapters.slice(0, i).reverse().find((x) => x.article);
  const next = chapters.slice(i + 1).find((x) => x.article);

  return (
    <div className="fade-in">
      <Link href="/documentary" className="mb-6 inline-flex items-center gap-1.5 text-sm text-fog hover:text-chalk"><ArrowLeft className="size-4" /> Career Documentary</Link>

      <div className="relative mb-12 overflow-hidden border border-line">
        <Photo name={PHOTOS[c.number % PHOTOS.length]} className="absolute inset-0 size-full opacity-50" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/70 to-ink/20" />
        <div className="relative mx-auto max-w-3xl px-6 pb-12 pt-28 text-center md:pt-40">
          <p className="kicker">Chapter {c.number} · {c.plan.label}</p>
          <h1 className="headline mt-4 text-5xl font-semibold md:text-7xl">{a.headline}</h1>
          <p className="headline mx-auto mt-5 max-w-2xl text-xl italic text-fog">{a.subheadline}</p>
        </div>
      </div>

      <article className="mx-auto max-w-2xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3 border-y border-line py-3 text-xs text-mist">
          <span>Written by <span className="text-chalk">{a.journalist}</span> · {a.publication} · {date(a.publishedAt)}{!c.plan.complete && " · this chapter is still being written"}</span>
          <span className="flex items-center gap-2">
            <WriterBadge source={a.source} />
            {canEdit && <Button variant="ghost" loading={busy} icon={<RefreshCw className="size-4" />} onClick={async () => {
              setBusy(true);
              try {
                const fresh = await writeChapter(c.plan, rewriteVariant());
                toast("success", "Chapter rewritten.");
                router.replace(`/documentary/${fresh.id}`);
              } catch (err) { toast("error", (err as Error).message); setBusy(false); }
            }}>Rewrite</Button>}
          </span>
        </div>
        <div className="space-y-6 font-serif text-[1.2rem] leading-[1.8] text-chalk/90 first-letter:float-left first-letter:mr-3 first-letter:font-serif first-letter:text-7xl first-letter:font-semibold first-letter:leading-[0.8] first-letter:text-pitch-300">
          {a.body.split(/\n{2,}/).map((para, k) => <p key={k}>{para}</p>)}
        </div>
      </article>

      <nav className="mx-auto mt-16 grid max-w-4xl gap-4 border-t border-line pt-8 md:grid-cols-2">
        {prev?.article ? (
          <Link href={`/documentary/${prev.article.id}`} className="group border border-line p-5 hover:border-line-strong">
            <p className="flex items-center gap-1.5 text-xs text-mist"><ArrowLeft className="size-3.5" /> Chapter {prev.number}</p>
            <p className="headline mt-1 text-xl group-hover:text-pitch-100">{prev.article.headline}</p>
          </Link>
        ) : <span />}
        {next?.article && (
          <Link href={`/documentary/${next.article.id}`} className="group border border-line p-5 text-right hover:border-line-strong">
            <p className="flex items-center justify-end gap-1.5 text-xs text-mist">Chapter {next.number} <ArrowRight className="size-3.5" /></p>
            <p className="headline mt-1 text-xl group-hover:text-pitch-100">{next.article.headline}</p>
          </Link>
        )}
      </nav>
    </div>
  );
}
