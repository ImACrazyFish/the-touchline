"use client";
import { Copy, Download, ImageDown, Loader2, Share2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/providers/toast";
import { useTouchline } from "@/components/providers/touchline";
import { Button } from "@/components/ui/button";
import { cardFileName, renderShareCard } from "@/lib/share-card";
import type { Article, Save, SaveEvent } from "@/lib/types";

/** One click turns the headline into an image, ready to copy, save or send. */
export function ShareCardButton({ article, save: of, event: about, compact = false }: { article: Article; save?: Save; event?: SaveEvent; compact?: boolean }) {
  const { save: active, events } = useTouchline();
  const [open, setOpen] = useState(false);
  const save = of ?? active;
  if (!save) return null;
  const event = about ?? events.find((e) => e.id === article.eventId);
  return (
    <>
      {compact ? (
        <button type="button" onClick={() => setOpen(true)} className="relative z-10 text-mist transition-colors hover:text-chalk" aria-label={`Share "${article.headline}" as an image`} title="Share as an image">
          <ImageDown className="size-4" />
        </button>
      ) : (
        <Button variant="ghost" icon={<ImageDown className="size-4" />} onClick={() => setOpen(true)}>Share card</Button>
      )}
      {open && <ShareDialog article={article} save={save} event={event} onClose={() => setOpen(false)} />}
    </>
  );
}

function ShareDialog({ article, save, event, onClose }: { article: Article; save: Save; event?: SaveEvent; onClose: () => void }) {
  const toast = useToast();
  const ref = useRef<HTMLDialogElement>(null);
  const [card, setCard] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { ref.current?.showModal(); }, []);
  useEffect(() => {
    let url: string | null = null, stale = false;
    renderShareCard(article, save, event).then((blob) => {
      if (stale) return;
      url = URL.createObjectURL(blob);
      setCard({ blob, url });
    }).catch((err) => { if (!stale) setError((err as Error).message); });
    return () => { stale = true; if (url) URL.revokeObjectURL(url); };
    // The card is drawn once, for the story it was opened from.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [article.id]);

  const file = card && new File([card.blob], cardFileName(article), { type: "image/png" });
  const canShare = Boolean(file && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] }));

  async function copy() {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": card!.blob })]);
      toast("success", "Image copied. Paste it in your chat.");
      onClose();
    } catch {
      toast("error", "This browser can't copy images. Download it instead.");
    }
  }
  async function share() {
    try {
      await navigator.share({ files: [file!], title: article.headline });
      onClose();
    } catch (err) {
      if ((err as Error).name !== "AbortError") toast("error", "Sharing didn't work. Download the image instead.");
    }
  }

  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} aria-label="Share this headline"
      className="m-auto w-[min(30rem,calc(100vw-2rem))] border border-line-strong bg-panel p-0 text-chalk backdrop:bg-black/70">
      <div className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Share this headline</h2>
          <button type="button" onClick={onClose} className="text-fog hover:text-chalk" aria-label="Close"><X className="size-5" /></button>
        </div>
        <div className="grid aspect-square place-items-center bg-ink">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {card ? <img src={card.url} alt={article.headline} className="size-full" /> : error ? <p className="px-6 text-sm text-loss">{error}</p> : <Loader2 className="size-6 animate-spin text-pitch-300" />}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button disabled={!card} icon={<Copy className="size-4" />} onClick={copy}>Copy image</Button>
          {canShare && <Button variant="secondary" icon={<Share2 className="size-4" />} onClick={share}>Share</Button>}
          {card && <a href={card.url} download={cardFileName(article)} className="inline-flex h-9 items-center gap-2 rounded-sm border border-line-strong bg-panel-2 px-3.5 text-sm font-medium hover:bg-panel-3"><Download className="size-4" /> Download</a>}
        </div>
      </div>
    </dialog>
  );
}
