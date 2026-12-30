"use client";
import { PHOTOS } from "@/components/ui/photo";
import { colorsFor, shortFor } from "@/components/ui/crest";
import { graphicUrl } from "./fm-graphics/folder";
import { idBook } from "./fm-graphics/ids";
import { date, money } from "./format";
import type { Article, MatchDetails, Save, SaveEvent, TransferDetails } from "./types";

// Draws an article as a PNG to share. Everything happens in the browser: no server, no AI, no cost,
// and the user's own logos, stadiums and pictures never leave the device.

export const CARD_STYLES = {
  poster: "Poster",
  match: "Match card",
  transfer: "Transfer card",
  paper: "Front page",
} as const;
export type CardStyle = keyof typeof CARD_STYLES;

export const CARD_SIZES = {
  square: { label: "Square", hint: "Chats and feeds", w: 1080, h: 1080 },
  portrait: { label: "Portrait", hint: "Instagram post", w: 1080, h: 1350 },
  story: { label: "Story", hint: "Full phone screen", w: 1080, h: 1920 },
  full: { label: "Whole article", hint: "Every word, as one long image", w: 1080, h: 0 },
} as const;
export type CardSize = keyof typeof CARD_SIZES;

/** The styles that suit a story: a match or transfer card only when it is about one. */
export function stylesFor(event?: SaveEvent): CardStyle[] {
  return ["poster", ...(event?.match ? ["match" as const] : []), ...(event?.transfer?.player ? ["transfer" as const] : []), "paper"];
}
/** Only the front page holds the article's text, so only it can be as long as the story. */
export const sizesFor = (style: CardStyle): CardSize[] => (style === "paper" ? ["square", "portrait", "story", "full"] : ["square", "portrait", "story"]);

export interface CardOptions { style: CardStyle; size: CardSize; picture: string | null }

const M = 72;
const C = { ink: "#0d0e0e", chalk: "#f3f2ee", fog: "#b4b9b6", line: "#3a3f3c", green: "#6fb38d", deep: "#0b261a", paper: "#f3eee2", print: "#1b1a17", faded: "#5f5a4e", rule: "#1b1a17" };

type Ctx = CanvasRenderingContext2D;
type Pic = HTMLImageElement | null;
interface Fonts { serif: string; sans: string }
interface Scene { ctx: Ctx; W: number; H: number; f: Fonts; article: Article; save: Save; event?: SaveEvent; photo: Pic; logos: Map<string, Pic> }

// ---- pictures -----------------------------------------------------------------------------------

function loadPicture(url: string): Promise<Pic> {
  return new Promise((resolve) => {
    const img = new Image();
    // Without CORS approval the canvas could not be exported, so a photo that refuses it is skipped.
    if (/^https?:/.test(url)) img.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), 6000);
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = url;
  });
}

const uidOf = (club: string, save: Save) => (club === save.clubName ? save.importedFrom?.clubUid : undefined) ?? idBook().clubs[club]?.uid;

/** The ground from the user's own stadium pack: the home side's for a match, otherwise the club's. */
export function stadiumPicture(save: Save, event?: SaveEvent): Promise<string | null> {
  return graphicUrl("stadium", idBook().clubs[event?.match?.homeTeam ?? save.clubName]?.stadium);
}

export const STOCK_PICTURES = Object.entries(PHOTOS).map(([key, url]) => ({ key, url }));

function cover(ctx: Ctx, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.width, h / img.height);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.drawImage(img, x + (w - img.width * s) / 2, y + (h - img.height * s) / 2, img.width * s, img.height * s);
  ctx.restore();
}

function pitch(ctx: Ctx, x: number, y: number, w: number, h: number, cy: number) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = C.deep; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "rgba(255,255,255,0.03)";
  for (let i = 0; i < w; i += 216) ctx.fillRect(x + i, y, 108, h);
  ctx.strokeStyle = "rgba(111,179,141,0.22)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x + w / 2, cy, 150, 0, Math.PI * 2); ctx.moveTo(x, cy); ctx.lineTo(x + w, cy); ctx.stroke();
  ctx.restore();
}

// ---- text ---------------------------------------------------------------------------------------

function wrap(ctx: Ctx, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/[ \t\r\n]+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
  }
  return line ? [...lines, line] : lines;
}

function clip(ctx: Ctx, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let t = text;
  while (t && ctx.measureText(`${t}…`).width > width) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

/** At most `max` lines; what doesn't fit ends in an ellipsis. */
function wrapTo(ctx: Ctx, text: string, width: number, max: number): string[] {
  const all = wrap(ctx, text, width);
  if (all.length <= max) return all;
  return max < 1 ? [] : [...all.slice(0, max - 1), clip(ctx, all.slice(max - 1).join(" "), width)];
}

/** The largest size at which the text fits the line count; sets the font. */
function fit(ctx: Ctx, text: string, font: (px: number) => string, width: number, maxLines: number, from: number, to: number) {
  for (let size = from; ; size -= 4) {
    ctx.font = font(size);
    const lines = wrap(ctx, text, width);
    if (lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= width)) return { size, lines };
    if (size - 4 < to) return { size, lines: wrapTo(ctx, text, width, maxLines).map((l) => clip(ctx, l, width)) };
  }
}

function spaced(ctx: Ctx, text: string, x: number, y: number, spacing: number) {
  ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(text, x, y);
  const w = ctx.measureText(text).width;
  ctx.letterSpacing = "0px";
  return w;
}

// ---- shared pieces ------------------------------------------------------------------------------

/** A club's logo from the user's pack, otherwise the neutral shield, centred on (cx, cy). */
function crest(s: Scene, club: string, cx: number, cy: number, w: number) {
  const { ctx, save } = s;
  const h = w * 1.15, logo = s.logos.get(club);
  if (logo) {
    const k = Math.min(w / logo.width, h / logo.height);
    ctx.drawImage(logo, cx - (logo.width * k) / 2, cy - (logo.height * k) / 2, logo.width * k, logo.height * k);
    return;
  }
  const own = club === save.clubName;
  const [a, b] = own ? save.clubColors : colorsFor(club);
  ctx.save();
  ctx.translate(cx - w / 2, cy - h / 2);
  ctx.scale(w / 40, w / 40);
  const shield = new Path2D("M20 1 L38 6 V22 C38 34 30 41 20 45 C10 41 2 34 2 22 V6 Z");
  ctx.fillStyle = a; ctx.fill(shield);
  ctx.strokeStyle = b; ctx.lineWidth = 1.5; ctx.stroke(shield);
  ctx.fillStyle = b; ctx.font = "700 10.5px system-ui, sans-serif"; ctx.textAlign = "center";
  ctx.fillText((own ? save.clubShort : shortFor(club)).slice(0, 3).toUpperCase(), 20, 27);
  ctx.restore();
}

/** Phone apps cover the top and bottom of a story with their own buttons, so text stays clear of them. */
const margins = (s: Scene) => (s.H === CARD_SIZES.story.h ? { top: 210, bottom: 230 } : { top: 60, bottom: 64 });

function backdrop(s: Scene, shades: [number, number][]) {
  const { ctx, W, H, photo } = s;
  if (photo) cover(ctx, photo, 0, 0, W, H); else pitch(ctx, 0, 0, W, H, H * 0.28);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  for (const [at, alpha] of shades) g.addColorStop(at, `rgba(13,14,14,${alpha})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = s.save.clubColors[0]; ctx.fillRect(0, H - 16, W, 16);
  ctx.fillStyle = s.save.clubColors[1]; ctx.fillRect(0, H - 20, W, 4);
}

function masthead(s: Scene) {
  const { ctx, W, f, save } = s, y = margins(s).top;
  crest(s, save.clubName, M + 32, y + 37, 64);
  ctx.textAlign = "right"; ctx.fillStyle = C.chalk; ctx.font = `700 24px ${f.sans}`;
  const mast = spaced(ctx, "THE TOUCHLINE", W - M, y + 46, 5);
  ctx.textAlign = "left"; ctx.font = `600 28px ${f.sans}`;
  ctx.fillText(clip(ctx, save.clubName, W - 2 * M - 84 - mast - 40), M + 84, y + 46);
}

/** Returns the y of the rule above it. The Football Manager line stays on every image: these are not real news. */
function footer(s: Scene, color: string = C.fog, rule: string = C.line) {
  const { ctx, W, H, f, article } = s, y = H - margins(s).bottom;
  ctx.fillStyle = color; ctx.font = `400 24px ${f.sans}`; ctx.textAlign = "left";
  ctx.fillText(clip(ctx, `${article.publication} · ${date(article.publishedAt)}`, 560), M, y);
  ctx.textAlign = "right"; ctx.fillText("A Football Manager story", W - M, y); ctx.textAlign = "left";
  ctx.strokeStyle = rule; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(M, y - 48); ctx.lineTo(W - M, y - 48); ctx.stroke();
  return y - 48;
}

/** Headline and subheadline, stacked up from `bottom`. Returns the y above the headline. */
function headlineUp(s: Scene, bottom: number, from: number, maxLines: number, subLines: number) {
  const { ctx, W, f, article } = s, width = W - 2 * M;
  ctx.textAlign = "left";
  ctx.font = `italic 400 34px ${f.serif}`; ctx.fillStyle = C.fog;
  const sub = wrapTo(ctx, article.subheadline, width, subLines);
  let y = bottom - 36 - Math.max(0, sub.length - 1) * 44;
  sub.forEach((l, i) => ctx.fillText(l, M, y + i * 44));
  const { size, lines } = fit(ctx, article.headline, (px) => `600 ${px}px ${f.serif}`, width, maxLines, from, 44);
  const lead = size * 1.06;
  y -= (sub.length ? 66 : 0) + (lines.length - 1) * lead;
  ctx.fillStyle = C.chalk;
  lines.forEach((l, i) => ctx.fillText(l, M, y + i * lead));
  return y - size;
}

// ---- styles -------------------------------------------------------------------------------------

function poster(s: Scene) {
  const { ctx, W, H, f, article, event } = s;
  backdrop(s, [[0, 0.72], [0.22, 0.2], [0.55, H > 1080 ? 0.6 : 0.8], [0.8, 0.95], [1, 1]]);
  masthead(s);
  const y = headlineUp(s, footer(s), H > 1080 ? 104 : 92, 5, H > 1080 ? 3 : 2) - 10;
  ctx.font = `700 24px ${f.sans}`; ctx.fillStyle = C.green;
  const kicker = spaced(ctx, article.category.toUpperCase(), M, y, 3);
  const m = event?.match;
  if (m) {
    ctx.font = `600 24px ${f.sans}`; ctx.fillStyle = C.chalk;
    ctx.fillText(clip(ctx, `${m.homeTeam} ${m.homeScore}–${m.awayScore} ${m.awayTeam}`, W - 2 * M - kicker - 24), M + kicker + 24, y);
  }
}

/** Goalscorers per side. Without ratings, the typed list holds the user's own scorers unless it says "for" the other club. */
function scorers(m: MatchDetails, save: Save): { home: string[]; away: string[] } {
  if (m.ratings?.length) {
    const side = (which: "home" | "away") => m.ratings!.filter((r) => r.side === which && r.goals > 0).map((r) => (r.goals > 1 ? `${r.name} (${r.goals})` : r.name));
    return { home: side("home"), away: side("away") };
  }
  const other = m.homeTeam === save.clubName ? m.awayTeam : m.homeTeam;
  const ours: string[] = [], theirs: string[] = [];
  for (const raw of m.scorers ?? []) (raw.endsWith(` for ${other}`) ? theirs : ours).push(raw.replace(/ for .+$/, ""));
  return m.awayTeam === save.clubName ? { home: theirs, away: ours } : { home: ours, away: theirs };
}

function clubColumn(s: Scene, club: string, cx: number, top: number, size: number, width: number) {
  const { ctx, f } = s;
  crest(s, club, cx, top + size * 0.575, size);
  ctx.textAlign = "center"; ctx.fillStyle = C.chalk;
  const { size: px, lines } = fit(ctx, club, (n) => `600 ${n}px ${f.sans}`, width, 2, 34, 24);
  lines.forEach((l, i) => ctx.fillText(l, cx, top + size * 1.15 + 54 + i * px * 1.2));
}

function matchCard(s: Scene) {
  const { ctx, W, H, f, event, save } = s;
  const m = event!.match!;
  backdrop(s, [[0, 0.82], [0.5, 0.74], [0.75, 0.94], [1, 1]]);
  masthead(s);
  const tall = H - 1080;
  const bottom = headlineUp(s, footer(s), tall ? 80 : 60, tall ? 4 : 3, tall ? 2 : 1);

  // The scoreboard sits in the middle of the room between masthead and headline.
  const goals = scorers(m, save), size = tall ? 200 : 160;
  const max = tall ? 6 : 4;
  const shown = (xs: string[]) => (xs.length > max ? [...xs.slice(0, max - 1), `and ${xs.length - max + 1} more`] : xs);
  const [home, away] = [shown(goals.home), shown(goals.away)];
  const rows = Math.max(home.length, away.length);
  const top0 = margins(s).top + 110;
  const height = 60 + size * 1.15 + 110 + rows * 36;
  let y = top0 + Math.max(0, (bottom - 20 - top0 - height) / 2);

  ctx.textAlign = "center"; ctx.fillStyle = C.green; ctx.font = `700 24px ${f.sans}`;
  const round = m.round ? ` · ${m.round}` : "";
  ctx.letterSpacing = "3px"; ctx.fillText(clip(ctx, `${m.competition}${round}`.toUpperCase(), W - 2 * M), W / 2, y + 24); ctx.letterSpacing = "0px";
  y += 60;
  const col = 300, left = M + col / 2, right = W - M - col / 2;
  clubColumn(s, m.homeTeam, left, y, size, col);
  clubColumn(s, m.awayTeam, right, y, size, col);
  const mid = y + size * 0.575;
  ctx.fillStyle = C.chalk;
  const score = `${m.homeScore}–${m.awayScore}`;
  fit(ctx, score, (px) => `600 ${px}px ${f.serif}`, W - 2 * M - 2 * col, 1, 168, 80);
  ctx.textBaseline = "middle"; ctx.fillText(score, W / 2, mid); ctx.textBaseline = "alphabetic";
  if (m.penalties === "won" || m.penalties === "lost") {
    const other = m.homeTeam === save.clubName ? m.awayTeam : m.homeTeam;
    ctx.font = `600 24px ${f.sans}`; ctx.fillStyle = C.fog;
    wrapTo(ctx, `${m.penalties === "won" ? save.clubName : other} win on penalties`, W - 2 * M - 2 * col - 10, 3).forEach((l, i) => ctx.fillText(l, W / 2, mid + 116 + i * 32));
  }
  y += size * 1.15 + 54 + 40 + 52;
  ctx.font = `400 26px ${f.sans}`; ctx.fillStyle = C.fog;
  home.forEach((n, i) => ctx.fillText(clip(ctx, n, col + 60), left, y + i * 36));
  away.forEach((n, i) => ctx.fillText(clip(ctx, n, col + 60), right, y + i * 36));
  ctx.textAlign = "left";
}

const STATUS: Record<NonNullable<TransferDetails["status"]>, string> = {
  Interest: "Transfer interest", Bid: "Bid made", Rejected: "Bid rejected", Negotiating: "In talks", Medical: "Medical booked", Completed: "Done deal", "Wants out": "Wants out",
};

function transferCard(s: Scene) {
  const { ctx, W, H, f, event } = s;
  const t = event!.transfer!;
  backdrop(s, [[0, 0.8], [0.5, 0.7], [0.75, 0.94], [1, 1]]);
  masthead(s);
  const tall = H - 1080;
  const bottom = headlineUp(s, footer(s), tall ? 72 : 52, 3, tall ? 2 : 1);
  const size = tall ? 180 : 140, top0 = margins(s).top + 110;
  const name = fit(ctx, t.player, (px) => `600 ${px}px ${f.serif}`, W - 2 * M, 1, tall ? 124 : 104, 52);
  const height = 40 + name.size + 60 + 60 + size * 1.15 + 110;
  let y = top0 + Math.max(0, (bottom - 20 - top0 - height) / 2);

  ctx.textAlign = "center"; ctx.fillStyle = C.green; ctx.font = `700 26px ${f.sans}`;
  spaced(ctx, (t.status ? STATUS[t.status] : event!.type === "transfer_rumour" ? "Transfer rumour" : "Transfer").toUpperCase(), W / 2, y + 24, 4);
  y += 40 + name.size;
  ctx.font = `600 ${name.size}px ${f.serif}`; ctx.fillStyle = C.chalk;
  ctx.fillText(name.lines[0] ?? "", W / 2, y);
  y += 60;
  const facts = [t.position, t.age ? `${t.age} years old` : null, t.fee ? money(t.fee) : null, t.contract].filter(Boolean).join("  ·  ");
  ctx.font = `600 30px ${f.sans}`; ctx.fillStyle = C.fog;
  ctx.fillText(clip(ctx, facts, W - 2 * M), W / 2, y);
  y += 60;
  const known = [t.fromClub, t.toClub].filter(Boolean), col = 340, left = M + col / 2 + 40, right = W - left;
  if (known.length === 2) {
    clubColumn(s, t.fromClub, left, y, size, col);
    clubColumn(s, t.toClub, right, y, size, col);
    const mid = y + size * 0.575;
    ctx.strokeStyle = C.green; ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(W / 2 - 60, mid); ctx.lineTo(W / 2 + 60, mid); ctx.moveTo(W / 2 + 32, mid - 28); ctx.lineTo(W / 2 + 60, mid); ctx.lineTo(W / 2 + 32, mid + 28); ctx.stroke();
  } else if (known[0]) clubColumn(s, known[0], W / 2, y, size, 600);
  ctx.textAlign = "left";
}

const paragraphs = (a: Article) => a.body.split(/\n+/).map((p) => p.trim()).filter(Boolean);

/** A printed page: nameplate, headline, picture and the story itself. Returns the height it used. */
function frontPage(s: Scene, full: boolean): number {
  const { ctx, W, H, f, article, save, photo } = s, width = W - 2 * M;
  const { top, bottom } = margins(s);
  const rule = (y: number, w: number) => { ctx.fillStyle = C.rule; ctx.fillRect(M, y, width, w); };
  ctx.fillStyle = C.paper; ctx.fillRect(0, 0, W, H);

  let y = top + 62;
  ctx.fillStyle = C.print; ctx.textAlign = "center"; ctx.font = `600 84px ${f.serif}`;
  ctx.fillText("The Touchline", W / 2, y);
  y += 28; rule(y, 5); rule(y + 9, 1.5); y += 9;
  ctx.font = `600 22px ${f.sans}`; ctx.fillStyle = C.print; ctx.textAlign = "left";
  const day = date(article.publishedAt, { day: "numeric", month: "long", year: "numeric" });
  ctx.textAlign = "right"; ctx.fillText(day, W - M, y + 37); const dw = ctx.measureText(day).width;
  ctx.textAlign = "left"; crest(s, save.clubName, M + 15, y + 29, 30);
  ctx.fillText(clip(ctx, save.clubName, width - dw - 80), M + 44, y + 37);
  y += 56; rule(y, 1.5);

  const square = !full && H <= CARD_SIZES.square.h;
  const head = fit(ctx, article.headline, (px) => `600 ${px}px ${f.serif}`, width, square ? 3 : 4, square ? 76 : 92, 44);
  y += 18 + head.size * 0.9;
  ctx.fillStyle = C.print;
  head.lines.forEach((l, i) => ctx.fillText(l, M, y + i * head.size * 1.02));
  y += (head.lines.length - 1) * head.size * 1.02 + 56;
  ctx.font = `italic 400 32px ${f.serif}`; ctx.fillStyle = C.faded;
  const sub = wrapTo(ctx, article.subheadline, width, full ? 4 : square ? 1 : 2);
  sub.forEach((l, i) => ctx.fillText(l, M, y + i * 40));
  y += sub.length ? (sub.length - 1) * 40 + 30 : -26;

  // On a fixed page the picture gives way until six lines of the story fit.
  const room = H - bottom - 68 - y - 86 - 5 * 38;
  const ph = full ? 540 : Math.max(150, Math.min(room, H > 1400 ? 560 : 400));
  if (photo) cover(ctx, photo, M, y, width, ph); else pitch(ctx, M, y, width, ph, y + ph / 2);
  y += ph + 38;
  ctx.font = `600 22px ${f.sans}`; ctx.fillStyle = C.faded;
  ctx.fillText(clip(ctx, `By ${article.journalist}, ${article.publication}`, width), M, y);
  y += 48;

  const paras = paragraphs(article);
  if (full) {
    ctx.font = `400 34px ${f.serif}`; ctx.fillStyle = C.print;
    for (const p of paras) {
      for (const l of wrap(ctx, p, width)) { ctx.fillText(l, M, y); y += 49; }
      y += 22;
    }
    y += 6;
  } else {
    // Two columns of print; the last line trails off when the story is longer than the page.
    const gap = 44, col = (width - gap) / 2, lead = 38, end = H - bottom - 48 - 20;
    ctx.font = `400 27px ${f.serif}`; ctx.fillStyle = C.print;
    const lines = paras.flatMap((p) => wrap(ctx, `\u00a0\u00a0\u00a0${p}`, col));
    const fits = Math.max(0, Math.floor((end - y) / lead) + 1);
    // A short story is shared evenly over the columns.
    const per = Math.min(fits, Math.ceil(lines.length / 2));
    if (per && lines.length > per * 2 && !lines[per * 2].startsWith("\u00a0")) lines[per * 2 - 1] = clip(ctx, `${lines[per * 2 - 1]} ${lines[per * 2]}`, col);
    lines.slice(0, per * 2).forEach((l, i) => ctx.fillText(l, M + (i < per ? 0 : col + gap), y + (i % per) * lead));
    if (per) { ctx.fillStyle = "rgba(27,26,23,0.35)"; ctx.fillRect(M + col + gap / 2, y - 24, 1.5, per * lead - 6); }
  }
  if (full) y += 48 + bottom;
  footer(s, C.faded, C.rule);
  return y;
}

// ---- the image ----------------------------------------------------------------------------------

export async function renderShareCard(article: Article, save: Save, event: SaveEvent | undefined, { style, size, picture }: CardOptions): Promise<Blob> {
  const css = getComputedStyle(document.documentElement);
  const f: Fonts = {
    serif: css.getPropertyValue("--font-newsreader").trim() || "Georgia, serif",
    sans: css.getPropertyValue("--font-inter").trim() || "system-ui, sans-serif",
  };
  const m = event?.match, t = event?.transfer;
  const clubs = Array.from(new Set([save.clubName, ...(style === "match" && m ? [m.homeTeam, m.awayTeam] : []), ...(style === "transfer" && t ? [t.fromClub, t.toClub] : [])].filter(Boolean)));
  const words = [article.headline, article.subheadline, article.body, article.publication, article.journalist, ...clubs, t?.player, ...(m?.scorers ?? []), ...(m?.ratings ?? []).map((r) => r.name)].join(" ");
  const logos = new Map<string, Pic>();
  const [photo] = await Promise.all([
    picture ? loadPicture(picture) : null,
    ...clubs.map(async (club) => {
      const url = await graphicUrl("club", uidOf(club, save));
      logos.set(club, url ? await loadPicture(url) : null);
    }),
    ...[`600 80px ${f.serif}`, `400 34px ${f.serif}`, `italic 400 34px ${f.serif}`, `600 26px ${f.sans}`, `400 26px ${f.sans}`].map((font) => document.fonts.load(font, words).catch(() => [])),
  ]);

  const canvas = document.createElement("canvas");
  const draw = (w: number, h: number) => {
    canvas.width = w; canvas.height = h;
    const s: Scene = { ctx: canvas.getContext("2d")!, W: w, H: h, f, article, save, event, photo, logos };
    if (style === "match" && m) matchCard(s);
    else if (style === "transfer" && t) transferCard(s);
    else if (style === "paper") return frontPage(s, size === "full");
    else poster(s);
    return h;
  };
  const { w, h } = CARD_SIZES[size];
  // The whole article is measured first, then drawn at the height it needs.
  if (h) draw(w, h); else draw(w, Math.ceil(draw(w, 100)));

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The image could not be made."))), "image/png"));
}

export const cardFileName = (a: Article, style: CardStyle, size: CardSize) =>
  `${a.headline.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60).toLowerCase() || "headline"}-${style}-${size}.png`;
