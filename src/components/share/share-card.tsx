"use client";
import { Copy, Download, ImageDown, ImagePlus, Loader2, Share2, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useToast } from "@/components/providers/toast";
import { useTouchline } from "@/components/providers/touchline";
import { Button } from "@/components/ui/button";
import { PHOTOS, photoForCategory } from "@/components/ui/photo";
import { CARD_SIZES, CARD_STYLES, STOCK_PICTURES, cardFileName, renderShareCard, sizesFor, stadiumPicture, stylesFor, type CardSize, type CardStyle } from "@/lib/share-card";
import type { Article, Save, SaveEvent } from "@/lib/types";

/** Turns a story into an image: pick a look, a size and a picture, then copy, save or send it. */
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
        <Button variant="ghost" icon={<ImageDown className="size-4" />} onClick={() => setOpen(true)}>Share as image</Button>
      )}
      {open && <ShareDialog article={article} save={save} event={event} onClose={() => setOpen(false)} />}
    </>
  );
}

// The last look and size are kept, so sharing a second story takes one click.
const PREF = "touchline:share-card";
function preferred(event?: SaveEvent): { style: CardStyle; size: CardSize } {
  let kept: { style?: CardStyle; size?: CardSize } = {};
  try { kept = JSON.parse(window.localStorage.getItem(PREF) ?? "{}") ?? {}; } catch { /* start fresh */ }
  const styles = stylesFor(event);
  const style = kept.style && styles.includes(kept.style) ? kept.style : styles.find((s) => s === "match" || s === "transfer") ?? "poster";
  return { style, size: kept.size && sizesFor(style).includes(kept.size) ? kept.size : "square" };
}

const chip = (on: boolean) => `border px-2.5 py-1.5 text-xs transition-colors ${on ? "border-pitch-500 bg-pitch-800/50 text-chalk" : "border-line text-fog hover:border-line-strong hover:text-chalk"}`;

function Choice({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className="kicker mb-2">{label}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function ShareDialog({ article, save, event, onClose }: { article: Article; save: Save; event?: SaveEvent; onClose: () => void }) {
  const toast = useToast();
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [{ style, size }, setLook] = useState(() => preferred(event));
  const [stadium, setStadium] = useState<string | null | undefined>(undefined); // undefined while looking
  const [own, setOwn] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null | undefined>(undefined); // undefined = the story's own picture, null = none
  const [card, setCard] = useState<{ blob: Blob; url: string; key: string } | null>(null);
  const [error, setError] = useState<{ key: string; message: string } | null>(null);

  const picture = picked !== undefined ? picked : stadium ?? PHOTOS[photoForCategory(article.category, article.headline.length)];
  const key = `${style}|${size}|${picture}`;
  const ready = card?.key === key ? card : null;

  useEffect(() => { ref.current?.showModal(); }, []);
  useEffect(() => {
    let live = true;
    stadiumPicture(save, event).then((u) => { if (live) setStadium(u); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [article.id]);
  useEffect(() => {
    if (stadium === undefined) return;
    let stale = false;
    renderShareCard(article, save, event, { style, size, picture }).then((blob) => {
      if (!stale) setCard({ blob, url: URL.createObjectURL(blob), key });
    }).catch((err) => { if (!stale) setError({ key, message: (err as Error).message }); });
    return () => { stale = true; };
    // Drawn again when the look, size or picture changes, not when the save refreshes behind the dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [article.id, key, stadium === undefined]);
  useEffect(() => () => { if (card) URL.revokeObjectURL(card.url); }, [card]);
  useEffect(() => () => { if (own) URL.revokeObjectURL(own); }, [own]);

  function look(next: Partial<{ style: CardStyle; size: CardSize }>) {
    const to = { style, size, ...next };
    if (!sizesFor(to.style).includes(to.size)) to.size = "portrait";
    setLook(to);
    try { window.localStorage.setItem(PREF, JSON.stringify(to)); } catch { /* private window */ }
  }
  function takePicture(f: File | null | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/")) { toast("error", "That file isn't a picture."); return; }
    const url = URL.createObjectURL(f);
    const probe = new Image();
    probe.onload = () => { setOwn(url); setPicked(url); };
    probe.onerror = () => { URL.revokeObjectURL(url); toast("error", "This browser can't open that picture. Try a JPG or PNG."); };
    probe.src = url;
  }

  const name = cardFileName(article, style, size);
  const file = ready && new File([ready.blob], name, { type: "image/png" });
  const canShare = Boolean(file && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] }));

  async function copy() {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": ready!.blob })]);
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

  const thumbs = [
    ...(own ? [{ key: "your picture", url: own }] : []),
    ...(stadium ? [{ key: "the stadium", url: stadium }] : []),
    ...STOCK_PICTURES,
  ];

  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} aria-label="Share this story"
      onPaste={(e) => takePicture(Array.from(e.clipboardData.files).find((f) => f.type.startsWith("image/")))}
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[min(56rem,calc(100vw-1.5rem))] overflow-y-auto border border-line-strong bg-panel p-0 text-chalk backdrop:bg-black/70">
      <div className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Share this story</h2>
          <button type="button" onClick={onClose} className="text-fog hover:text-chalk" aria-label="Close"><X className="size-5" /></button>
        </div>
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="grid h-[45dvh] place-items-center overflow-y-auto bg-ink md:h-[min(34rem,70dvh)]" aria-busy={!ready}>
            {ready ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={ready.url} alt={article.headline} className={size === "full" ? "w-full self-start" : "max-h-[45dvh] max-w-full object-contain md:max-h-[min(34rem,70dvh)]"} />
            ) : error?.key === key ? <p className="px-6 text-sm text-loss">{error.message}</p> : <Loader2 className="size-6 animate-spin text-pitch-300" />}
          </div>
          <div className="flex flex-col gap-5">
            <Choice label="Style">
              {stylesFor(event).map((s) => <button key={s} type="button" aria-pressed={s === style} onClick={() => look({ style: s })} className={chip(s === style)}>{CARD_STYLES[s]}</button>)}
            </Choice>
            <Choice label="Size">
              {sizesFor(style).map((s) => <button key={s} type="button" aria-pressed={s === size} title={CARD_SIZES[s].hint} onClick={() => look({ size: s })} className={chip(s === size)}>{CARD_SIZES[s].label}</button>)}
              <p className="w-full text-xs text-mist">{CARD_SIZES[size].hint}</p>
            </Choice>
            <Choice label="Picture">
              {thumbs.map((t) => (
                <button key={t.key} type="button" aria-pressed={t.url === picture} aria-label={`Use ${t.key}`} title={t.key} onClick={() => setPicked(t.url)}
                  className={`h-11 w-16 overflow-hidden border-2 bg-panel-3 ${t.url === picture ? "border-pitch-300" : "border-transparent hover:border-line-strong"}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={t.url.replace(/w=\d+/, "w=160")} alt="" className="size-full object-cover" />
                </button>
              ))}
              <button type="button" aria-pressed={picture === null} onClick={() => setPicked(null)} className={`h-11 ${chip(picture === null)}`}>No photo</button>
              <button type="button" onClick={() => input.current?.click()} className={`inline-flex h-11 items-center gap-1.5 ${chip(false)}`}><ImagePlus className="size-4" /> Your own</button>
              <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { takePicture(e.target.files?.[0]); e.target.value = ""; }} />
              <p className="w-full text-xs text-mist">Paste a screenshot with Ctrl+V to use it. Pictures stay on this device.</p>
            </Choice>
            <div className="sticky bottom-0 -mx-5 -mb-5 mt-auto flex flex-wrap gap-2 border-t border-line bg-panel px-5 py-3 md:static md:m-0 md:mt-auto md:border-0 md:p-0">
              <Button disabled={!ready} icon={<Copy className="size-4" />} onClick={copy}>Copy image</Button>
              {canShare && <Button variant="secondary" icon={<Share2 className="size-4" />} onClick={share}>Share</Button>}
              {ready && <a href={ready.url} download={name} className="inline-flex h-9 items-center gap-2 rounded-sm border border-line-strong bg-panel-2 px-3.5 text-sm font-medium hover:bg-panel-3"><Download className="size-4" /> Download</a>}
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
