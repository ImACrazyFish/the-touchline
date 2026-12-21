"use client";
import { PHOTOS, photoForCategory } from "@/components/ui/photo";
import { date } from "./format";
import type { Article, Save, SaveEvent } from "./types";

// Draws an article headline as a square PNG for a group chat. Everything happens in the browser.

const SIZE = 1080, M = 72;
const C = { ink: "#0d0e0e", chalk: "#f3f2ee", fog: "#b4b9b6", line: "#3a3f3c", green: "#6fb38d", deep: "#0b261a" };

function loadPhoto(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    // Without CORS approval the canvas could not be exported, so a photo that refuses it is skipped.
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), 5000);
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = url;
  });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
  }
  return line ? [...lines, line] : lines;
}

function clip(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let t = text;
  while (t && ctx.measureText(`${t}…`).width > width) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

function crest(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, save: Save) {
  const [a, b] = save.clubColors;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w / 40, w / 40);
  const shield = new Path2D("M20 1 L38 6 V22 C38 34 30 41 20 45 C10 41 2 34 2 22 V6 Z");
  ctx.fillStyle = a; ctx.fill(shield);
  ctx.strokeStyle = b; ctx.lineWidth = 1.5; ctx.stroke(shield);
  ctx.fillStyle = b; ctx.font = "700 10.5px system-ui, sans-serif"; ctx.textAlign = "center";
  ctx.fillText(save.clubShort.slice(0, 3).toUpperCase(), 20, 29);
  ctx.restore();
}

export async function renderShareCard(article: Article, save: Save, event?: SaveEvent): Promise<Blob> {
  const css = getComputedStyle(document.documentElement);
  const serif = css.getPropertyValue("--font-newsreader").trim() || "Georgia, serif";
  const sans = css.getPropertyValue("--font-inter").trim() || "system-ui, sans-serif";
  const words = `${article.headline} ${article.subheadline} ${save.clubName} ${article.publication}`;
  const [photo] = await Promise.all([
    loadPhoto(PHOTOS[photoForCategory(article.category, article.headline.length)]),
    ...[`600 80px ${serif}`, `italic 400 34px ${serif}`, `600 26px ${sans}`, `400 26px ${sans}`].map((f) => document.fonts.load(f, words).catch(() => [])),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = C.deep; ctx.fillRect(0, 0, SIZE, SIZE);
  if (photo) {
    const scale = Math.max(SIZE / photo.width, SIZE / photo.height);
    ctx.drawImage(photo, (SIZE - photo.width * scale) / 2, (SIZE - photo.height * scale) / 2, photo.width * scale, photo.height * scale);
  } else {
    ctx.fillStyle = "rgba(255,255,255,0.03)";
    for (let i = 0; i < SIZE; i += 216) ctx.fillRect(i, 0, 108, SIZE);
    ctx.strokeStyle = "rgba(111,179,141,0.22)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(SIZE / 2, 300, 150, 0, Math.PI * 2); ctx.moveTo(0, 300); ctx.lineTo(SIZE, 300); ctx.stroke();
  }
  const shade = ctx.createLinearGradient(0, 0, 0, SIZE);
  shade.addColorStop(0, "rgba(13,14,14,0.72)"); shade.addColorStop(0.22, "rgba(13,14,14,0.25)");
  shade.addColorStop(0.55, "rgba(13,14,14,0.86)"); shade.addColorStop(1, C.ink);
  ctx.fillStyle = shade; ctx.fillRect(0, 0, SIZE, SIZE);

  // Masthead: whose club, and the paper's name.
  crest(ctx, M, 60, 64, save);
  ctx.textBaseline = "alphabetic";
  ctx.font = `700 24px ${sans}`; ctx.textAlign = "right"; ctx.fillStyle = C.chalk;
  ctx.letterSpacing = "5px"; ctx.fillText("THE TOUCHLINE", SIZE - M, 106);
  const mast = ctx.measureText("THE TOUCHLINE").width;
  ctx.letterSpacing = "0px"; ctx.textAlign = "left"; ctx.font = `600 28px ${sans}`;
  ctx.fillText(clip(ctx, save.clubName, SIZE - 2 * M - 64 - 20 - mast - 40), M + 84, 106);

  // The headline takes the largest size that fits five lines; the rest is stacked up from the footer.
  let size = 92, lines: string[] = [];
  for (; size >= 48; size -= 4) {
    ctx.font = `600 ${size}px ${serif}`;
    lines = wrap(ctx, article.headline, SIZE - 2 * M);
    if (lines.length <= 5 && lines.every((l) => ctx.measureText(l).width <= SIZE - 2 * M)) break;
  }
  ctx.font = `italic 400 34px ${serif}`;
  const all = wrap(ctx, article.subheadline, SIZE - 2 * M);
  const sub = all.slice(0, 2);
  if (all.length > 2) sub[1] = clip(ctx, `${sub[1]} ${all[2]}`, SIZE - 2 * M);

  const foot = SIZE - 64;
  ctx.fillStyle = C.fog; ctx.font = `400 24px ${sans}`;
  ctx.fillText(clip(ctx, `${article.publication} · ${date(article.publishedAt)}`, 560), M, foot);
  ctx.textAlign = "right"; ctx.fillText("A Football Manager story", SIZE - M, foot); ctx.textAlign = "left";
  ctx.strokeStyle = C.line; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(M, foot - 48); ctx.lineTo(SIZE - M, foot - 48); ctx.stroke();

  let y = foot - 48 - 36 - (sub.length - 1) * 44;
  ctx.font = `italic 400 34px ${serif}`; ctx.fillStyle = C.fog;
  sub.forEach((l, i) => ctx.fillText(l, M, y + i * 44));
  const lead = size * 1.06;
  y -= (sub.length ? 66 : 0) + (lines.length - 1) * lead;
  ctx.font = `600 ${size}px ${serif}`; ctx.fillStyle = C.chalk;
  lines.forEach((l, i) => ctx.fillText(l, M, y + i * lead));
  y -= size + 10;
  ctx.font = `700 24px ${sans}`; ctx.fillStyle = C.green; ctx.letterSpacing = "3px";
  ctx.fillText(article.category.toUpperCase(), M, y);
  const kicker = ctx.measureText(article.category.toUpperCase()).width;
  ctx.letterSpacing = "0px";
  const m = event?.match;
  if (m) {
    ctx.font = `600 24px ${sans}`; ctx.fillStyle = C.chalk;
    ctx.fillText(clip(ctx, `${m.homeTeam} ${m.homeScore}–${m.awayScore} ${m.awayTeam}`, SIZE - 2 * M - kicker - 24), M + kicker + 24, y);
  }

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The image could not be made."))), "image/png"));
}

export const cardFileName = (a: Article) =>
  `${a.headline.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60).toLowerCase() || "headline"}.png`;
