import { date } from "../format";
import { isFriendly } from "../league-hub";
import { num, ordinal } from "../stats-desk";
import type { ArticleDraft } from "../types";
import { PAPER_NAME, recordWords, scoreline, type Edition, type EditionDerby, type EditionManager, type FrontPage, type PaperRequest } from "./edition";

// What the AI is told for the league newspaper, and the built-in writer that steps in without it.

const RULES = `You write for ${PAPER_NAME}, the newspaper of a small league of rival managers whose clubs share one football universe.
The readers are the managers themselves: they want to know who is on top, who slipped, and who has the bragging rights. Be fair to all of them; a little mischief at a manager's expense is welcome, cruelty is not.
HARD RULES
- Every score, position, player and number comes from the brief. Never invent a result, scorer, goal minute, quote or comparison.
- Do not describe a comeback or the order of goals. Do not mention Football Manager, video games or that this is fictional.
- Use "they" for a manager unless the brief gives a pronoun; prefer the surname or the club.
- British English. Full name on first mention, surname after. Numbers one to ten in words, scores in digits. No clichés, exclamation marks, subheadings or bullet points.
- Paragraphs separated by a blank line.`;

export const FRONT_SYSTEM = `${RULES}
Write the front page:
1. "lead": 300 to 450 words. Open with the biggest result and why it matters, then bring in every other manager: who gained ground, who lost it, and how the manager of the month race stands. End with what comes next. The headline is short and active, 6 to 11 words.
2. "lines": for every manager in the brief, one sharp sentence of at most 20 words on their period, keyed by the exact club name.
Return JSON only: {"lead": {"headline": string, "subheadline": string, "body": string, "journalist": string, "tags": string[]}, "lines": {"<club name>": string}}`;

export const DERBY_SYSTEM = `${RULES}
Two of the managers met. Write the special report, 250 to 400 words: the result and what it does to the rivalry between the two, how it was won using the match stats and ratings in the brief, the best player on each side, and the head-to-head record.
Return JSON only: {"headline": string, "subheadline": string, "body": string, "journalist": string, "tags": string[]}`;

export const paperPrompt = (req: PaperRequest) => ["THE BRIEF (facts, do not alter):", ...req.facts].join("\n");

// ---- Built-in writer --------------------------------------------------------------------

const winner = (m: Edition["lead"], pens?: string) => (m.homeGoals > m.awayGoals ? m.homeName : m.awayGoals > m.homeGoals ? m.awayName : pens ?? null);
const loser = (m: Edition["lead"], win: string) => (win === m.homeName ? m.awayName : m.homeName);
/** The winner's goals first, as reports write it. */
const result = (m: Edition["lead"]) => `${Math.max(m.homeGoals, m.awayGoals)}-${Math.min(m.homeGoals, m.awayGoals)}`;
const where = (m: Edition["lead"]) => (m.competition ? ` in the ${m.competition}` : "");
const month = (iso: string) => date(`${iso}-15`, { month: "long" });

export function managerLine(m: EditionManager): string {
  const r = m.record;
  if (!r.played) return "No competitive matches this time, so nothing gained and nothing lost.";
  const move = m.was && m.position && m.was !== m.position ? ` ${m.was > m.position ? "Up" : "Down"} from ${ordinal(m.was)} to ${ordinal(m.position)}.` : "";
  const form = r.won === r.played ? (r.played === 1 ? "Played one, won one." : `A perfect run: ${recordWords(r)}.`)
    : r.won === 0 ? `No wins from ${num(r.played)}, and ${num(r.ga)} conceded.`
      : `${recordWords(r).replace(/^./, (c) => c.toUpperCase())}, ${num(r.gf)} scored and ${num(r.ga)} conceded.`;
  return form + move;
}

export function writeDemoFront(ed: Edition): FrontPage {
  const m = ed.lead;
  const pens = ed.derbies.find((d) => d.match.date === m.date && d.match.home === m.home)?.shootoutWinner;
  const win = winner(m, pens);
  const level = m.homeGoals === m.awayGoals;
  const body: string[] = [];
  body.push(win
    ? `${win} ${level ? `went through on penalties against ${loser(m, win)} after a ${result(m)} draw` : `beat ${loser(m, win)} ${result(m)}`}${where(m)} on ${date(m.date, { day: "numeric", month: "long" })}, the result that stands out from everything the league's managers have done since ${date(ed.after, { day: "numeric", month: "long" })}.`
    : `${m.homeName} and ${m.awayName} drew ${result(m)}${where(m)} on ${date(m.date, { day: "numeric", month: "long" })}, the pick of the results since ${date(ed.after, { day: "numeric", month: "long" })}.`);

  const active = ed.managers.filter((x) => x.record.played).sort((a, b) => b.record.points / b.record.played - a.record.points / a.record.played);
  for (const [i, x] of active.entries()) {
    const r = x.record;
    const place = x.position ? ` ${x.clubName} are ${ordinal(x.position)} of ${x.size} in the ${x.league}${x.was && x.was !== x.position ? `, ${x.was > x.position ? "up" : "down"} from ${ordinal(x.was)}` : ""}.` : "";
    body.push(`${i === 0 ? "The best return belongs to" : i === active.length - 1 && active.length > 1 ? "Bringing up the rear is" : "Next comes"} ${x.managerName}: ${recordWords(r)}${r.drawn ? `, with ${num(r.drawn)} drawn` : ""}, and a goal record of ${r.gf}-${r.ga}.${place}`);
  }
  const idle = ed.managers.filter((x) => !x.record.played);
  if (idle.length) body.push(`${idle.map((x) => x.managerName).join(" and ")} had no competitive matches in this period.`);
  if (ed.award) body.push(`The manager of the month award for ${month(ed.award.month)} goes to ${ed.award.entries[0].managerName}, on ${ed.award.entries[0].ppg.toFixed(2)} points a game.`);
  const front = ed.race?.entries.filter((e) => e.eligible && e.played) ?? [];
  if (front.length) body.push(`In the race for ${month(ed.race!.month)}, ${front[0].managerName} leads on ${front[0].ppg.toFixed(2)} points a game${front[1] ? `, ahead of ${front[1].managerName} on ${front[1].ppg.toFixed(2)}` : ""}.`);
  if (ed.next) body.push(`The next meeting between two of these managers is ${ed.next.home} against ${ed.next.away} on ${date(ed.next.date, { day: "numeric", month: "long" })}.`);

  return {
    lead: {
      headline: win ? (level ? `${win} edge ${loser(m, win)} on penalties` : `${win} take the headlines with ${result(m)} win over ${loser(m, win)}`) : `${m.homeName} and ${m.awayName} share a ${result(m)} draw`,
      subheadline: active[0] ? `${active[0].managerName} has the best return of the league's managers, with ${recordWords(active[0].record)}` : "",
      body: body.join("\n\n"),
      journalist: "Marta Lindqvist", publication: PAPER_NAME, category: "Feature", tags: ed.managers.map((x) => x.clubName),
    },
    lines: Object.fromEntries(ed.managers.map((x) => [x.clubName, managerLine(x)])),
  };
}

export function writeDemoDerby(ed: Edition, d: EditionDerby): ArticleDraft {
  const m = d.match;
  const mgr = (id: string, fallback: string) => ed.managers.find((x) => x.id === id)?.managerName ?? fallback;
  const home = mgr(m.home, m.homeName), away = mgr(m.away, m.awayName);
  const win = winner(m, d.shootoutWinner);
  const [w, l] = win === m.homeName ? [home, away] : [away, home];
  const level = m.homeGoals === m.awayGoals;
  const total = d.homeWins + d.awayWins + d.draws;
  const body = [
    win
      ? `${w} has the bragging rights. ${win} ${level ? `beat ${loser(m, win)} on penalties after a ${result(m)} draw` : `beat ${loser(m, win)} ${result(m)}`}${where(m)} on ${date(m.date, { day: "numeric", month: "long" })}, and ${l} will hear about it until the next one.`
      : `Nobody gets to gloat. ${m.homeName} and ${m.awayName} finished ${result(m)}${where(m)} on ${date(m.date, { day: "numeric", month: "long" })}, leaving ${home} and ${away} to argue about who deserved more.`,
    total === 1 ? "It was the first meeting on record between the two managers."
      : `They have now met ${num(total)} times: ${num(d.homeWins)} for ${home}, ${num(d.awayWins)} for ${away}${d.draws ? ` and ${num(d.draws)} drawn` : ""}.`,
    ...(isFriendly(m.competition) ? ["It was only a friendly, so there were no points at stake."] : []),
    ed.managers.filter((x) => (x.id === m.home || x.id === m.away) && x.position).map((x) => `${x.clubName} are ${ordinal(x.position!)} of ${x.size} in the ${x.league}.`).join(" "),
  ].filter(Boolean);
  return {
    headline: win ? `${w} gets the better of ${l}` : `${home} and ${away} cannot be separated`,
    subheadline: `${scoreline(m)}${level && win ? `, ${win} win on penalties` : ""}`,
    body: body.join("\n\n"),
    journalist: "Owen Farrow", publication: PAPER_NAME, category: "Match Report", tags: [m.homeName, m.awayName],
  };
}
