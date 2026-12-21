import { historyBrief, saveBrief } from "../ai/prompt";
import type { StoryContext } from "../memory";
import type { RivalryReport } from "../rivalry";
import type { ArticleDraft, Save, SaveEvent } from "../types";
import type { ChapterPlan } from "./chapters";

// Writers for the Career Documentary chapters and rivalry features.

export type DocWriteRequest =
  | { kind: "chapter"; save: Save; chapter: ChapterPlan; facts: string[]; previous: { label: string; title: string; logline: string }[]; context: StoryContext; variant?: number }
  | { kind: "rivalry"; save: Save; report: RivalryReport; facts: string[]; context: StoryContext; variant?: number };

const RULES = `Hard rules:
- Every result, score, scorer, fee, date, player and club comes from the brief. Never invent a match, a goal, a quote or a player.
- Only quote words that appear in the brief (manager comments, press conference answers). Otherwise describe, don't quote.
- Do not mention Football Manager, video games or that this is fictional. British English.
- Paragraphs separated by a blank line.`;

export const CHAPTER_SYSTEM = `You write THE TOUCHLINE's Career Documentary: a cinematic, long-form football documentary about one manager's career, told chapter by chapter like a prestige sports series.
Write ONE chapter. Voice: documentary narration. Open on a scene (a moment from the turning points), then tell the chapter's arc: where the club stood, what changed, the turning points, who stood out, and how it ended. Build tension and end each chapter on a line that leads into what comes next.
Continuity matters: if earlier chapters are listed, pick up their threads (unresolved storylines, players, rivalries) and refer back to them naturally.
"headline" is the chapter's episode title (evocative, 2 to 6 words, no season label). "subheadline" is a one-sentence logline. 450 to 750 words.
${RULES}
Return JSON only: {"headline": string, "subheadline": string, "body": string, "journalist": string, "publication": "The Touchline Films", "category": "Feature", "tags": string[]}`;

export const RIVALRY_SYSTEM = `You write THE TOUCHLINE's rivalry features: a long read on the rivalry between the user's club and one rival, as it has played out in this save.
Cover the history in this save (every meeting is in the brief), the swings of momentum, the players who decided it, any transfers between the clubs and words in the press room, and how hot it is right now. End with what the next meeting means.
"headline" is punchy, "subheadline" is a one-sentence standfirst. 400 to 650 words. Category "Feature".
${RULES}
Return JSON only: {"headline": string, "subheadline": string, "body": string, "journalist": string, "publication": string, "category": "Feature", "tags": string[]}`;

export function docPrompt(r: DocWriteRequest): string {
  const date = r.kind === "chapter" ? (r.chapter.complete ? r.chapter.to : r.save.currentDate) : r.save.currentDate;
  const lines = [...saveBrief(r.save, r.context, date), ""];
  if (r.kind === "chapter") {
    if (r.previous.length) {
      lines.push("PREVIOUSLY IN THE DOCUMENTARY:");
      for (const p of r.previous.slice(-4)) lines.push(`- ${p.label}: "${p.title}". ${p.logline}`);
      lines.push("");
    }
    lines.push("THIS CHAPTER IN FACTS (do not alter):");
  } else {
    lines.push("THE RIVALRY IN FACTS (do not alter):");
  }
  lines.push(...r.facts.map((f) => `- ${f}`), "", ...historyBrief(r.context));
  if (r.variant) lines.push("", `This is alternative version #${r.variant + 1}: open on a different moment and choose a different title.`);
  return lines.join("\n");
}

// ---- Demo writers (no OpenAI key) -----------------------------------------------

function rng(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 13), 1597334677)) >>> 0) / 4294967296;
}
const monthName = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long" });
const dayMonth = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long" });

function scoreLine(save: Save, e: SaveEvent) {
  const m = e.match!;
  const home = m.homeTeam === save.clubName;
  const us = home ? m.homeScore : m.awayScore, them = home ? m.awayScore : m.homeScore;
  const opp = home ? m.awayTeam : m.homeTeam;
  return { us, them, opp, outcome: us > them ? "W" : us < them ? "L" : "D", where: home ? "at home" : "away" };
}

export function writeDemoChapter(r: Extract<DocWriteRequest, { kind: "chapter" }>): ArticleDraft {
  const { save, chapter: c } = r;
  const rand = rng(c.key + (r.variant ?? 0));
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  const club = save.clubName, mgr = save.managerName, surname = mgr.split(" ").at(-1);
  const rec = c.record;
  const tp = c.turningPoints;
  const opening = tp.find((e) => e.match) ?? tp[0];
  const paras: string[] = [];

  // Title from the chapter's character.
  const winRate = rec.played ? rec.won / rec.played : 0;
  const titles = c.act === 0 ? ["The Arrival", "Day One", "A New Name on the Door"]
    : winRate >= 0.65 ? ["The Charge", "Momentum", "Nobody Saw It Coming", "Lift-off"]
    : winRate >= 0.45 ? ["Finding a Way", "Building Something", "Small Margins"]
    : winRate >= 0.25 ? ["Growing Pains", "Under the Lights", "Holding On"]
    : ["The Storm", "Into the Dark", "Breaking Point"];
  const headline = pick(titles);

  // Cold open
  if (opening?.match) {
    const s = scoreLine(save, opening);
    paras.push(`${dayMonth(opening.date)}. ${s.where === "at home" ? `${club}'s ground` : `${s.opp}'s ground`}. ${s.outcome === "W" ? `The final whistle goes and ${club} have beaten ${s.opp} ${s.us}-${s.them}.` : s.outcome === "L" ? `The final whistle goes and ${club} have lost ${s.them}-${s.us} to ${s.opp}.` : `It finishes ${s.us}-${s.them} against ${s.opp}.`} ${pick(["It is the image this chapter keeps returning to.", "Everything in this chapter leads to, or away from, this moment.", "Hold that picture. We will come back to it."])}`);
  } else if (opening) {
    paras.push(`${dayMonth(opening.date)}. ${opening.title}. ${opening.description ?? ""} ${pick(["This is where the chapter begins.", "Nobody knew it yet, but the story had started."])}`.trim());
  }

  // Previously on
  const prev = r.previous.at(-1);
  if (prev) paras.push(`When we left ${club}, it was "${prev.title}": ${prev.logline.replace(/\.$/, "")}. ${pick(["The question was whether that could last.", "Those threads were still hanging when this chapter began.", "That was the backdrop."])}`);

  // The arc
  if (rec.played) {
    paras.push(`Between ${monthName(c.from)} and ${monthName(c.complete ? c.to : save.currentDate)}, ${club} played ${rec.played} matches: ${rec.won} won, ${rec.drawn} drawn, ${rec.lost} lost, ${rec.gf} scored and ${rec.ga} conceded. ${winRate >= 0.6 ? `For ${surname}, the numbers told the story of a team that had found its identity.` : winRate >= 0.4 ? `Progress, but not without its scares.` : `For ${surname}, it was a test of nerve as much as tactics.`}`);
  } else {
    paras.push(`Before a ball was kicked, the shape of the story was already forming.`);
  }

  // Turning points
  const beats = tp.filter((e) => e !== opening).slice(0, 4).map((e) => {
    if (e.match) {
      const s = scoreLine(save, e);
      const derby = save.rivals.includes(s.opp);
      return `In ${monthName(e.date)}, ${s.outcome === "W" ? `a ${s.us}-${s.them} win ${s.where} against ${s.opp}` : s.outcome === "L" ? `a ${s.them}-${s.us} defeat ${s.where} to ${s.opp}` : `a ${s.us}-${s.them} draw with ${s.opp}`}${derby ? ", a derby that meant more than three points" : ""}.`;
    }
    return `In ${monthName(e.date)}: ${e.title.replace(/\.$/, "")}.${e.description ? ` ${e.description.split(/(?<=\.)\s/)[0]}` : ""}`;
  });
  if (beats.length) paras.push(`${pick(["The turning points came quickly.", "Then came the moments that defined it.", "Looking back, the chapter turned on a handful of moments."])} ${beats.join(" ")}`);

  if (c.scorers.length) {
    const [top, ...rest] = c.scorers;
    paras.push(`${top.name} was the name on everyone's lips, with ${top.goals} goal${top.goals > 1 ? "s" : ""} in this stretch${rest.length ? `, while ${rest.map((s) => s.name).join(" and ")} chipped in` : ""}.`);
  }

  const quote = c.events.find((e) => e.match?.managerComments)?.match?.managerComments;
  if (quote) paras.push(`"${quote.replace(/[.!?]$/, "")}," ${surname} said at the time. It summed up the mood.`);

  paras.push(c.complete
    ? pick([`And so the chapter closed. What came next would test everything ${club} had built.`, `The page turned. The hardest part, as ever, was still to come.`])
    : pick([`This chapter is still being written. Every result from here adds another line.`, `The story is live. The ending of this chapter has not been decided yet.`]));

  return {
    headline,
    subheadline: rec.played ? `${club} go ${rec.won}-${rec.drawn}-${rec.lost} as ${tp[0] ? tp[0].title.charAt(0).toLowerCase() + tp[0].title.slice(1).replace(/\.$/, "") : "the story builds"}` : `${mgr} takes charge, and the story begins`,
    body: paras.join("\n\n"),
    journalist: pick(["Ellie Marston", "Tomás Ferreira", "Hannah Kerr"]),
    publication: "The Touchline Films",
    category: "Feature",
    tags: ["Documentary", ...c.scorers.slice(0, 2).map((s) => s.name)],
  };
}

export function writeDemoRivalry(r: Extract<DocWriteRequest, { kind: "rivalry" }>): ArticleDraft {
  const { save, report: x } = r;
  const rand = rng(x.rival + (r.variant ?? 0) + x.record.played);
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  const club = save.clubName, rec = x.record;
  const paras: string[] = [];
  const last = x.last;
  const lastText = (m: NonNullable<typeof last>) => `${m.outcome === "W" ? `won ${m.us}-${m.them}` : m.outcome === "L" ? `lost ${m.them}-${m.us}` : `drew ${m.us}-${m.them}`} ${m.venue === "H" ? "at home" : "away"} in ${monthName(m.date)}`;

  paras.push(rec.played
    ? `${rec.played} meeting${rec.played > 1 ? "s" : ""}. ${rec.won} win${rec.won === 1 ? "" : "s"} for ${club}, ${rec.drawn} draw${rec.drawn === 1 ? "" : "s"}, ${rec.lost} for ${x.rival}. ${rec.gf} goals to ${rec.ga}. Numbers rarely capture a rivalry, but these ones come close.`
    : `${club} and ${x.rival} have not shared a pitch yet in this era, but nobody on either side needs reminding what the fixture means.`);
  if (x.heatReasons.length) paras.push(`Right now the temperature is ${x.heatLabel.toLowerCase()}. ${x.heatReasons.map((h) => h.charAt(0).toUpperCase() + h.slice(1)).join(". ")}.`);
  if (last) paras.push(`The last time they met, ${club} ${lastText(last)}${last.event.match?.scorers?.length ? `, with ${last.event.match.scorers.join(", ")} on the scoresheet` : ""}. ${last.outcome === "L" ? "It still stings." : last.outcome === "W" ? "The bragging rights are still being enjoyed." : "Nobody was satisfied."}`);
  if (x.biggestWin) paras.push(`The high point: a ${x.biggestWin.us}-${x.biggestWin.them} win in ${monthName(x.biggestWin.date)} that supporters will be retelling for years.`);
  if (x.heaviestDefeat) paras.push(`The low point: a ${x.heaviestDefeat.them}-${x.heaviestDefeat.us} defeat in ${monthName(x.heaviestDefeat.date)}.`);
  if (x.run) paras.push(`${club} have ${x.run}. ${pick(["Streaks in derbies end, though. Usually when you least expect it.", "That kind of run becomes part of the fixture's folklore."])}`);
  if (x.transfers.length) paras.push(`The rivalry has spilled into the transfer market too: ${x.transfers.map((t) => t.title.replace(/\.$/, "")).join("; ")}.`);
  paras.push(pick([`Whatever happens next, the next meeting will not be just another fixture.`, `Circle the date. The next chapter of this rivalry is coming.`]));

  return {
    headline: rec.played ? pick([`${club} v ${x.rival}: inside a rivalry that is ${x.heatLabel.toLowerCase()}`, `Bad blood: how ${x.rival} became the fixture that matters most`]) : `${club} v ${x.rival}: the rivalry waiting to happen`,
    subheadline: rec.played ? `${rec.won}-${rec.drawn}-${rec.lost} in ${rec.played} meetings, and the story is far from over` : `No meetings yet, but the history runs deep`,
    body: paras.join("\n\n"),
    journalist: pick(["Sam Okoro", "Priya Nair", "Gareth Lowe"]),
    publication: "The Touchline",
    category: "Feature",
    tags: ["Rivalry", x.rival],
  };
}
