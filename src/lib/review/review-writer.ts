import type { StoryContext } from "../memory";
import type { ArticleDraft, Save } from "../types";
import { historyBrief, saveBrief } from "../ai/prompt";
import { colourFor, seasonVoice, seasonPlayerQuote, seasonQuote, seasonScene, type Mood } from "../ai/colour";
import { INVENTION, chooser, hash } from "../ai/story-craft";
import { reviewFacts, type PlayerSeason, type ReviewMatch, type YearReview } from "./year-review";

// The two Year in Review pieces: a long-form season verdict and a player report card.

export interface ReviewWriteRequest {
  save: Save;
  review: YearReview;
  context: StoryContext;
}

export const REVIEW_SYSTEM = `You are the senior writers of THE TOUCHLINE, a premium football journalism outlet covering a fictional football universe that comes from a Football Manager save.
It is 1 July and the season is over. You write the club's end-of-season Year in Review.
Hard rules:
- Do not mention Football Manager, video games or that this is fictional. British English.
- Write like the best long-form football writers: specific, vivid, fair, with a clear verdict. Tell the season as a drama with characters and turning points, not as a table read aloud. Pick the few numbers that hurt or thrill and leave the rest out.
- If EARLIER STORIES are listed, let the best quotes and feuds of the season come back.

${INVENTION}

Write two pieces:
1. "verdict": the season review. 600 to 900 words, category "Feature". Walk through the season in chapters (the start, the turning points, the run-in), name the best and worst matches, the biggest win, the stars and the ones who struggled, the transfer business, and end with what next season needs. Include at least three voices (manager, players, supporters) and two scenes from behind the scenes.
2. "reportCard": the player report card. 350 to 600 words, category "Opinion". A short graded paragraph per key player (grade like "A-" or "8/10"), praise for the best, honest criticism for the worst, each with one telling detail or moment rather than a row of numbers, and a "player of the season" and "disappointment of the season" call.
Paragraphs separated by a blank line.
Return JSON only: {"verdict": {"headline": string, "subheadline": string, "body": string, "journalist": string, "publication": string, "category": "Feature", "tags": string[]}, "reportCard": {same shape, "category": "Opinion"}}`;

export function reviewPrompt({ save, review, context }: ReviewWriteRequest): string {
  return [
    ...saveBrief(save, context, `${review.year + 1}-07-01`),
    "",
    "THE SEASON IN FACTS (do not alter):",
    ...reviewFacts(save, review).map((l) => `- ${l}`),
    review.hasRatings ? "" : "Match ratings are not available for this season: do not quote any rating.",
    "",
    ...historyBrief(context),
  ].join("\n");
}

// ---- Demo writer (no OpenAI key) ---------------------------------------------------

const venue = (m: ReviewMatch) => (m.venue === "H" ? `at home to ${m.opponent}` : `away at ${m.opponent}`);
const res = (m: ReviewMatch) => `${m.us}-${m.them}`;
const monthName = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long" });

function grade(p: PlayerSeason, best: number, worst: number) {
  if (p.avg === null) return p.goals >= 10 ? "A" : p.goals >= 5 ? "B" : "C";
  const t = best === worst ? 0.5 : (p.avg - worst) / (best - worst);
  return t > 0.85 ? "A" : t > 0.65 ? "A-" : t > 0.5 ? "B+" : t > 0.35 ? "B" : t > 0.2 ? "C+" : t > 0.1 ? "C" : "D";
}

export function writeDemoReview({ save, review: r, context }: ReviewWriteRequest): { verdict: ArticleDraft; reportCard: ArticleDraft } {
  const club = save.clubName, mgr = save.managerName, surname = mgr.split(" ").at(-1);
  const rec = r.record;
  const winRate = rec.played ? rec.won / rec.played : 0;
  const tone = winRate >= 0.6 ? "triumph" : winRate >= 0.45 ? "progress" : winRate >= 0.3 ? "frustration" : "struggle";
  const star = r.bestPlayers[0] ?? r.topScorers[0];
  const flop = r.worstPlayers[0];
  const first = r.months[0], last = r.months.at(-1);

  const colour = colourFor(save, chooser(hash(`${save.id}${r.year}`), context.recent));
  const mood: Mood = winRate >= 0.45 ? "good" : winRate >= 0.3 ? "mixed" : "bad";

  const v: string[] = [];
  v.push(`When ${club} look back on ${r.label}, they will remember a season of ${tone}. ${rec.played} matches, ${rec.won} wins, ${rec.drawn} draws and ${rec.lost} defeats; ${rec.gf} goals scored and ${rec.ga} conceded.${r.finish ? ` The final word: ${r.finish}.` : ""}`);
  if (first) v.push(`It began in ${monthName(`${first.month}-01`)} with ${first.won} ${first.won === 1 ? "win" : "wins"} from ${first.played}, and ${mgr}'s ideas took shape from there.${r.signings.length ? ` The summer business, ${r.signings.slice(0, 3).map((s) => s.player).join(", ")} among the arrivals, set the tone.` : ""}`);
  v.push(seasonScene(colour, mood));
  if (r.longestWinRun) v.push(`The high point was a run of ${r.longestWinRun.length} straight wins between ${monthName(r.longestWinRun.from)} and ${monthName(r.longestWinRun.to)}${r.longestUnbeatenRun && r.longestUnbeatenRun.length > r.longestWinRun.length ? `, part of a ${r.longestUnbeatenRun.length}-match unbeaten stretch` : ""}.`);
  if (r.biggestWin) v.push(`Nothing summed up ${club} at their best like the ${res(r.biggestWin)} win ${venue(r.biggestWin)} in ${monthName(r.biggestWin.date)}.${r.biggestWin.playerOfTheMatch ? ` ${r.biggestWin.playerOfTheMatch} was the man of the match.` : ""}`);
  if (r.bestMatches.length > 1) v.push(`The matches supporters will replay: ${r.bestMatches.slice(0, 3).map((m) => `${res(m)} ${venue(m)} (${m.note?.toLowerCase()})`).join(", ")}.`);
  if (r.heaviestDefeat) v.push(`There were dark days too. The ${r.heaviestDefeat.them}-${r.heaviestDefeat.us} defeat ${venue(r.heaviestDefeat)} in ${monthName(r.heaviestDefeat.date)} was the low point${r.worstMatches.length > 1 ? `, with ${r.worstMatches.filter((m) => m !== r.heaviestDefeat).slice(0, 2).map((m) => `${res(m)} ${venue(m)}`).join(" and ")} not far behind` : ""}.`);
  if (r.derbies.length) v.push(`In the derbies: ${r.derbies.map((m) => `${m.outcome === "W" ? "won" : m.outcome === "D" ? "drew" : "lost"} ${res(m)} ${venue(m)}`).join(", ")}.`);
  if (star) v.push(`${star.name} was the player of the season${star.avg !== null ? `, averaging ${star.avg.toFixed(2)}` : ""} with ${star.goals} ${star.goals === 1 ? "goal" : "goals"} and ${star.assists} ${star.assists === 1 ? "assist" : "assists"}.${r.topScorers[0] && r.topScorers[0].name !== star.name ? ` ${r.topScorers[0].name} led the scoring charts with ${r.topScorers[0].goals}.` : ""}`);
  if (star) v.push(seasonPlayerQuote(colour, star.name, mood));
  if (flop) v.push(`Not everyone will look back fondly. ${flop.name}${flop.avg !== null ? `, averaging ${flop.avg.toFixed(2)} over ${flop.apps} appearances,` : ""} never found his level, and ${surname} has decisions to make.`);
  if (r.departures.length) v.push(`Leaving along the way: ${r.departures.map((d) => `${d.player} (${d.club})`).join(", ")}.`);
  v.push(seasonQuote(colour, mood), seasonVoice(colour, mood));
  if (last) v.push(`The season closed in ${monthName(`${last.month}-01`)} with ${last.won}W ${last.drawn}D ${last.lost}L. For next season, the brief is clear: keep the spine that delivered, fix the soft spots that cost points, and build on ${tone === "triumph" ? "a year to treasure" : "the lessons of a long year"}.`);

  const card: string[] = [];
  const graded = r.bestPlayers.length ? [...r.bestPlayers, ...r.worstPlayers] : r.topScorers;
  const hi = r.bestPlayers[0]?.avg ?? 0, lo = r.worstPlayers.at(-1)?.avg ?? r.bestPlayers.at(-1)?.avg ?? 0;
  card.push(`Every season ends with a reckoning. Here is how ${mgr}'s squad graded out in ${r.label}.`);
  for (const p of graded) {
    const g = grade(p, hi, Math.min(lo, r.worstPlayers[0]?.avg ?? lo));
    card.push(`${p.name}: ${g}. ${p.apps} appearances, ${p.goals} ${p.goals === 1 ? "goal" : "goals"}, ${p.assists} ${p.assists === 1 ? "assist" : "assists"}${p.avg !== null ? `, average rating ${p.avg.toFixed(2)}` : ""}${p.potm ? `, ${p.potm} player of the match ${p.potm === 1 ? "award" : "awards"}` : ""}. ${g.startsWith("A") ? "A cornerstone of the season." : g.startsWith("B") ? "Reliable, with room to grow." : "Must do better next season."}`);
  }
  if (r.bestPerformance) card.push(`Performance of the season: ${r.bestPerformance.player}'s ${r.bestPerformance.rating.toFixed(1)} ${venue(r.bestPerformance.match)}.`);
  if (star) card.push(`Player of the season: ${star.name}.${flop ? ` Disappointment of the season: ${flop.name}.` : ""}`);

  return {
    verdict: {
      headline: `${r.label} in review: ${tone === "triumph" ? `the year ${club} came alive` : tone === "progress" ? `${club} take a step forward` : tone === "frustration" ? `a season of what-ifs for ${club}` : `the season ${club} would rather forget`}`,
      subheadline: `${rec.won} wins, ${rec.gf} goals${star ? ` and a breakout year for ${star.name}` : ""}: the full story of ${surname}'s season`,
      body: v.join("\n\n"),
      journalist: "Hannah Kerr",
      publication: "The Touchline",
      category: "Feature",
      tags: ["Year in Review", r.label, ...(star ? [star.name] : [])],
    },
    reportCard: {
      headline: `${club} player ratings: the ${r.label} report card`,
      subheadline: star ? `${star.name} tops the class${flop ? ` while ${flop.name} has work to do` : ""}` : `Grading every key player`,
      body: card.join("\n\n"),
      journalist: "Sam Okoro",
      publication: "The Terrace Review",
      category: "Opinion",
      tags: ["Year in Review", "Player ratings", r.label],
    },
  };
}
