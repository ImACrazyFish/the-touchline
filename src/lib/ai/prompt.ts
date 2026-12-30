import type { Save, SaveEvent } from "../types";
import type { StoryContext } from "../memory";
import type { Special } from "../moments";
import type { PeriodReport } from "../period";
import { INVENTION, castBrief, storySpark } from "./story-craft";

export type ArticleAngle = "news" | "match_report" | "transfer" | "analysis" | "opinion";

export interface GenerateArticleRequest {
  save: Save;
  event: SaveEvent;
  context: StoryContext;
  angle?: ArticleAngle;
  variant?: number; // bump to ask for a different take
  /** A headline moment (big win, shock, title, relegation, cup win): write a feature, not a report. */
  special?: Special;
  /** A form analysis over the last month or three months. */
  period?: PeriodReport;
  /** A feature on one player, from his profile page. `story` is the profile's own text, for the template writer. */
  player?: { name: string; facts: string[]; story: string[] };
}

const PUBLICATIONS = [
  "The Touchline", "Transfer Desk", "Matchday Gazette", "The Terrace Review", "Pitchside Daily", "Evening Post Sport",
];

export const SYSTEM_PROMPT = `You are the newsroom of THE TOUCHLINE, a premium football journalism outlet covering one football universe week after week, like a long-running drama with a league table.
Write like the best feature writers on a national sports desk. A reader who already knows the score should still want every paragraph, because the piece is about people: what they wanted, what stood in the way, what it cost and what they said about it afterwards.

${INVENTION}

HOW A STORY IS BUILT
- Decide first what the story is about in human terms, in one sentence with a person in it. "They won 2-0" is a result. "The striker nobody wanted in August has made himself undroppable" is a story. Everything in the piece serves that sentence.
- Get the news (who, what, the score) into the first two paragraphs, but do not always open with it. Open with a scene, a line of dialogue or an image.
- Then conflict: what was at stake, who doubted whom, what had been said during the week.
- Then the turn: the moment it changed, told so the reader can see it.
- Then the aftermath: faces, words, consequences. At least two people speak, and at least one of them says something that will be remembered later.
- Leave one thread open at the end: a question, a look, a promise, a fixture on the horizon. End on an image or a quote, never on a summary.
- If EARLIER STORIES are listed, this is the next episode. Pick up one thread where it fits: a quote that has aged well or badly, a promise kept, a feud that has moved on. Never contradict them and never reuse their lines.

NUMBERS ARE SEASONING
- Besides the score, use at most three numbers in the whole piece, never two in one sentence, and only ones that sharpen the story.
- Turn the rest into prose. Not "18 shots to six and 61% possession" but "for half an hour they could not get out of their own half".
- No lists of scorers, ratings or results. Do not quote a match rating unless it is the story.

STYLE
- British English. Past tense for what happened. Vary sentence length; one short sentence for impact is fine.
- Concrete over abstract: what someone did with his hands, not that he was "emotional".
- Headline: active, 6 to 11 words, a person or the club and the drama. No question marks. Subheadline: one sentence that deepens the story instead of repeating the headline.
- Full name on first mention, surname after. For the manager use the surname or "the manager", not "he" or "she".
- No clichés: never "a game of two halves", "at the end of the day", "showed great character", "the beautiful game", "all to play for", "made a statement". No exclamation marks outside quotes. No subheadings or bullet points in the body.

HARD RULES
- Supplied facts are fixed: scores, scorers, fees, dates, clubs, player names and stats. If the brief gives the manager's or a player's own words, use those words as they are.
- Do not mention Football Manager, video games, databases, the brief, or that this is fictional.
- 500 to 750 words, eight to twelve paragraphs of different lengths separated by a blank line.
Return JSON only: {"headline": string, "subheadline": string, "body": string, "journalist": string, "publication": string, "category": one of ["Breaking News","Match Report","Transfer News","Analysis","Feature","Opinion","Injury Update","Club Statement"], "tags": string[] (the main players and clubs, by full name)}`;

const ANGLE_NOTE: Record<ArticleAngle, string> = {
  news: "a news story told through the person it happened to: the moment, the people around it, what was said, what it changes",
  match_report: "a match report that reads like a story: one central character, the moment it turned, the voices afterwards",
  transfer: "a transfer story: why this player and why now, the conversations behind it, who is thrilled and who is worried, what he has to prove",
  analysis: "a long read with a clear argument, carried by scenes and voices from inside the club, with a few well-chosen numbers as proof",
  opinion: "a signed column with a sharp opinion and a personal voice, grounded in the facts of the brief",
};

export function saveBrief(save: Save, context: StoryContext, date: string): string[] {
  const lines: string[] = [];
  lines.push(`CLUB: ${save.clubName} (${save.country}, ${save.league}, season ${save.season}). Reputation: ${save.reputation}. Style of play: ${save.style}.`);
  const tactic = save.importedFrom?.tactic;
  if (tactic) lines.push(`MAIN TACTIC: "${tactic.name}", ${tactic.style}${tactic.mentality ? `, ${tactic.mentality.replace(/_/g, " ")} mentality` : ""}. Describe the approach in football terms, never quote the tactic's file name.`);
  lines.push(`MANAGER: ${save.managerName}. League position: ${save.leaguePosition}/${save.leagueSize}. Rivals: ${save.rivals.join(", ") || "none"}.`);
  lines.push(`IN-GAME DATE: ${date}. Recent form (oldest to newest): ${context.form || "n/a"}.`);
  lines.push(castBrief(save));
  return lines;
}

export function historyBrief(context: StoryContext): string[] {
  const lines: string[] = [];
  if (context.storylines.length) {
    lines.push("ONGOING STORYLINES:");
    for (const s of context.storylines) lines.push(`- ${s}`);
  }
  if (context.relevantEvents.length) {
    lines.push("RELEVANT EARLIER EVENTS IN THIS SAVE:");
    for (const e of [...context.relevantEvents].sort((a, b) => a.date.localeCompare(b.date))) lines.push(`- ${e.date}: ${e.title}${e.description ? `. ${e.description}` : ""}`);
  }
  if (context.insights?.length) {
    lines.push("STATS DESK (verified background; use one or two at most, and only if they raise the stakes of the story):");
    for (const s of context.insights) lines.push(`- ${s}`);
  }
  if (context.threads?.length) {
    lines.push("EARLIER STORIES (already published, so readers remember them; pick up a thread, stay consistent, never repeat a line):");
    for (const t of context.threads) lines.push(`- ${t}`);
  }
  if (context.next) lines.push(`NEXT MATCH: ${context.next}.`);
  return lines;
}

export function eventBrief(event: SaveEvent): string[] {
  const lines: string[] = [];
  lines.push(`EVENT (${event.type}): ${event.title}`);
  if (event.description) lines.push(`Details: ${event.description}`);
  if (event.players.length) lines.push(`Players: ${event.players.join(", ")}`);
  if (event.clubs.length) lines.push(`Other clubs: ${event.clubs.join(", ")}`);
  if (event.match) {
    const m = event.match;
    lines.push(`MATCH (facts, do not alter): ${m.homeTeam} ${m.homeScore}-${m.awayScore} ${m.awayTeam}, ${m.competition}.`);
    if (m.round) lines.push(`Round: ${m.round}.`);
    if (m.penalties === "won") lines.push(`SHOOTOUT: the tie finished level and our club WON ON PENALTIES. Make the shootout part of the story. The shootout score is not known: do not invent it or name penalty takers.`);
    else if (m.penalties === "lost") lines.push(`SHOOTOUT: the tie finished level and our club LOST ON PENALTIES (${event.clubs[0] ?? "the opponents"} went through). The shootout score is not known: do not invent it or name penalty takers.`);
    else if (m.penalties === "unknown") lines.push("SHOOTOUT: the tie finished level and went to penalties; the result of the shootout is not known. Write it as a level match that went to a shootout without saying who won.");
    if (m.scorers?.length) lines.push(`Scorers: ${m.scorers.join(", ")}`);
    else lines.push("Scorers: none listed. Do not name any goalscorer.");
    if (m.redCards?.length) lines.push(`Red cards: ${m.redCards.join(", ")}`);
    if (m.injuries?.length) lines.push(`Injuries: ${m.injuries.join(", ")}`);
    if (m.keyEvents) lines.push(`Key moments: ${m.keyEvents}`);
    if (m.tacticalContext) lines.push(`Tactical context: ${m.tacticalContext}`);
    if (m.managerComments) lines.push(`Manager said: "${m.managerComments}"`);
    if (m.kickOff) lines.push(`Kick-off: ${m.kickOff}.`);
    if (m.playerOfTheMatch) lines.push(`Player of the match (highest rating): ${m.playerOfTheMatch}.`);
    if (m.ratings?.length) {
      // The people who made the story, not the whole team sheet: scorers, creators, the best two and the worst.
      const cast = (s: "home" | "away") => {
        const team = m.ratings!.filter((p) => p.side === s);
        const rated = team.filter((p) => p.rating != null).sort((a, b) => b.rating! - a.rating!);
        const key = new Set([...rated.slice(0, 2), ...rated.slice(2).slice(-1)]);
        return team.filter((p) => p.goals > 0 || p.assists > 0 || key.has(p));
      };
      const side = (s: "home" | "away") => cast(s)
        .map((p) => `${p.name} ${p.rating?.toFixed(1) ?? "-"}${p.goals ? `, ${p.goals}G` : ""}${p.assists ? `, ${p.assists}A` : ""}${p.on != null ? `, on ${p.on}'` : ""}${p.off != null ? `, off ${p.off}'` : ""}`)
        .join("; ");
      lines.push(`Key players and how well they played, out of 10 (${m.homeTeam}): ${side("home") || "n/a"}`);
      lines.push(`Key players and how well they played, out of 10 (${m.awayTeam}): ${side("away") || "n/a"}`);
      lines.push("Goal minutes are not known: do not invent the minute of a goal.");
    }
    if (m.stats?.home && m.stats.away) {
      const h = m.stats.home, a = m.stats.away;
      lines.push(`Match stats, for your understanding of how it went; turn them into prose (${m.homeTeam} v ${m.awayTeam}): possession ${h.possession}%-${a.possession}%, shots ${h.shots}-${a.shots}, on target ${h.onTarget}-${a.onTarget}, xG ${h.xg}-${a.xg}, clear-cut chances ${h.clearCut}-${a.clearCut}, corners ${h.corners}-${a.corners}, woodwork ${h.woodwork}-${a.woodwork}, fouls ${h.fouls}-${a.fouls}, yellow cards ${h.yellow}-${a.yellow}, red cards ${h.red}-${a.red}.`);
    }
  }
  if (event.transfer) {
    const t = event.transfer;
    lines.push(`TRANSFER (facts): ${t.player}${t.age ? `, ${t.age}` : ""}${t.position ? `, ${t.position}` : ""}. ${t.fromClub} -> ${t.toClub}. Status: ${t.status ?? "n/a"}.${t.fee ? ` Fee: EUR ${t.fee.toLocaleString("en-GB")}.` : ""}${t.contract ? ` Contract: ${t.contract}.` : ""}`);
  }
  return lines;
}

const SPECIAL_NOTE: Record<Special["kind"], string> = {
  big_win: "A FEATURE ON A BIG WIN, published alongside the match report: not a second match report. Open with what the scale of the win says about this team, then go behind the scenes: the plan during the week, the players who were outstanding, the beaten side, and what the dressing room now believes it can do.",
  upset: "A FEATURE ON A SHOCK RESULT, published alongside the match report. Open with the size of the upset (the gap in the table is in the brief), then how the underdog did it, the hero, the reaction, and whether it can be a turning point.",
  title: "A CHAMPIONS FEATURE: the club has won the league. Celebratory but grounded: the record, the decisive spells, the players who made it happen, the manager's work, and the place of this title in the club's story. Take the reader into the night itself: the dressing room, the streets, the people who waited for this. Use the season record and storylines in the brief.",
  relegation: "A RELEGATION FEATURE: the club has gone down. Sober and analytical: the record, where it went wrong, the players and decisions that defined it, and the questions for next season. Show the people it hurts, on the pitch and in the town. No mockery.",
  cup_win: "A CUP-WIN FEATURE: the club has won a cup final. The final itself (score and scorers are in the brief), the road to the final from earlier results, the heroes, the scenes after the whistle, and what the trophy means.",
};

export function buildUserPrompt({ save, event, context, angle, variant, special, period, player }: GenerateArticleRequest): string {
  if (player) {
    const lines = [...saveBrief(save, context, event.date), "", `PLAYER FILE ON ${player.name} (verified facts):`, ...player.facts.map((l) => `- ${l}`), "", ...historyBrief(context), ""];
    lines.push(`ANGLE: a player feature on ${player.name}. Open with the one thing that defines his time at the club so far, then tell his story in order: how he arrived, the matches that shaped him, his numbers and whether he is rising or fading, and what comes next. Let him speak, let a team-mate or coach speak about him, and give him the small human details that make him a character. Keep the focus on him, not on the team. Category: Feature.`);
    lines.push(`Suggested publications: ${PUBLICATIONS.join(", ")}.`);
    return lines.join("\n");
  }
  if (period) {
    const lines = [...saveBrief(save, context, period.to), "", "FORM ANALYSIS BRIEF (verified numbers):", ...period.lines.map((l) => `- ${l}`), "", ...historyBrief(context), ""];
    lines.push(`ANGLE: an analysis piece on ${save.clubName}'s ${period.label}. Open with a clear verdict (improving, stalling, in crisis, flying), then tell the period as a story with a beginning, a turn and an open end: what the mood was, what changed it, who carried the team and who has gone quiet, what is said inside the club. This piece may use up to six numbers as proof. End with what has to change or continue. Category: Analysis.`, storySpark(event, variant));
    lines.push(`Suggested publications: ${PUBLICATIONS.join(", ")}.`);
    if (variant && variant > 0) lines.push(`This is alternative version #${variant + 1}: choose a different headline and argument.`);
    return lines.join("\n");
  }
  const lines: string[] = [...saveBrief(save, context, event.date), "", ...eventBrief(event), "", ...historyBrief(context), ""];
  if (special) lines.push(`SPECIAL: ${special.note}`, `WRITE ${SPECIAL_NOTE[special.kind]} Category: Feature.`, "");
  lines.push(`ANGLE: ${ANGLE_NOTE[angle ?? (event.match ? "match_report" : event.transfer ? "transfer" : "news")]}. Suggested publications: ${PUBLICATIONS.join(", ")}.`);
  lines.push(storySpark(event, variant, Boolean(special)));
  if (variant && variant > 0) lines.push(`This is alternative version #${variant + 1}: choose a clearly different headline, structure and angle from a standard write-up.`);
  return lines.join("\n");
}
