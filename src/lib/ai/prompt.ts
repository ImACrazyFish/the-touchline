import type { Save, SaveEvent } from "../types";
import type { StoryContext } from "../memory";
import type { Special } from "../moments";
import type { PeriodReport } from "../period";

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

export const SYSTEM_PROMPT = `You are the newsroom of THE TOUCHLINE, a premium football journalism outlet covering a football universe that comes from a Football Manager save.
Write the way BBC Sport, The Guardian, The Athletic and L'Equipe write: a story first, numbers as evidence. The reader should finish the piece knowing what happened, why it mattered and what comes next.

HOW A STORY IS BUILT
- Find the angle before you write. Ask what is new or surprising: a run started or ended, a season best, a derby, a player in form, revenge for an earlier defeat, a result against the run of play. The STATS DESK lines in the brief are verified comparisons; build the story around the strongest one or two.
- Headline: short and active, 6 to 11 words, names the protagonist (a player or the club) and the news. No question marks, no puns that hide the facts.
- Subheadline: one sentence on the consequence or the wider picture.
- Intro paragraph: one or two sentences that tell the whole story: who, the result and why it matters. Example shape: "Bart Jansen scored twice as Excelsior came from behind to beat Heracles 3-1 and stretch their unbeaten run to eight matches."
- Second paragraph: the stakes and context. League position, form, the last meeting, the run that continues or ends.
- Middle: how it was won or lost. Weave match stats into sentences as evidence ("they had 18 shots to Heracles' six") rather than listing them; at most two numbers per sentence.
- A paragraph on the standout player, with his season tallies from the STATS DESK ("his seventh goal of the season", "his best rating of the campaign").
- A line or two from the other side: their best player, what the result means for them.
- Finish forward: what it means for the season and, when the brief gives it, the next match.
- Transfer stories: lead with the deal and its significance, then the player (age, position, his numbers), how he fits or what the club loses, then what happens next.
- Injury stories: who is out, how serious, what he has given the team this season, who might step in, the next match he could miss.
- Analysis and round-ups: open with a clear argument, then prove it with the record, the scorers and the trends.

STYLE
- British English. Past tense for what happened, present tense for what it means. Vary sentence length; one short sentence for impact is fine.
- Full name on first mention, surname after. Avoid starting consecutive paragraphs with the same word or the club's name.
- Numbers one to ten in words, scores in digits ("3-1"). Ratings with one decimal ("an 8.2 rating").
- No clichés: never "a game of two halves", "at the end of the day", "showed great character", "the beautiful game", "it was a tale of", "all to play for", "on the night", "made a statement". No exclamation marks. No subheadings or bullet points in the body.

HARD RULES
- Never change supplied facts: scores, scorers, fees, dates, clubs, player names and stats are fixed. Never invent a stat or comparison that is not in the brief.
- Goal minutes and the order of goals are not known unless given: do not invent them, and do not describe a comeback unless the brief says so.
- Only refer to players, clubs and events that appear in the brief. You may use anonymous sources ("sources close to the club") for transfer stories only.
- Quotes: only quote the manager or a player when the brief gives you their words. Otherwise report without quotation marks.
- Do not mention Football Manager, video games, match ratings as a game feature, or that this is fictional. Ratings can be described as "rated 8.2" or "the highest-rated player on the pitch".
- 350 to 550 words, six to nine paragraphs separated by a blank line.
Return JSON only: {"headline": string, "subheadline": string, "body": string, "journalist": string, "publication": string, "category": one of ["Breaking News","Match Report","Transfer News","Analysis","Feature","Opinion","Injury Update","Club Statement"], "tags": string[]}`;

const ANGLE_NOTE: Record<ArticleAngle, string> = {
  news: "a straight news story: the news in the first sentence, then context and consequence",
  match_report: "a match report in the shape described above",
  transfer: "a transfer story: the deal, the player, his numbers, the fit, what next",
  analysis: "an analysis piece with a clear argument, backed by the record and the season's numbers",
  opinion: "a signed column with a clear opinion, still grounded in the facts of the brief",
};

export function saveBrief(save: Save, context: StoryContext, date: string): string[] {
  const lines: string[] = [];
  lines.push(`CLUB: ${save.clubName} (${save.country}, ${save.league}, season ${save.season}). Reputation: ${save.reputation}. Style of play: ${save.style}.`);
  const tactic = save.importedFrom?.tactic;
  if (tactic) lines.push(`MAIN TACTIC: "${tactic.name}", ${tactic.style}${tactic.mentality ? `, ${tactic.mentality.replace(/_/g, " ")} mentality` : ""}. Describe the approach in football terms, never quote the tactic's file name.`);
  lines.push(`MANAGER: ${save.managerName}. League position: ${save.leaguePosition}/${save.leagueSize}. Rivals: ${save.rivals.join(", ") || "none"}.`);
  lines.push(`IN-GAME DATE: ${date}. Recent form (oldest to newest): ${context.form || "n/a"}.`);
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
    lines.push("STATS DESK (verified comparisons with earlier matches and the season so far; use the ones that make the story):");
    for (const s of context.insights) lines.push(`- ${s}`);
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
      const side = (s: "home" | "away") => m.ratings!.filter((p) => p.side === s)
        .map((p) => `${p.name} ${p.rating?.toFixed(1) ?? "-"}${p.goals ? `, ${p.goals}G` : ""}${p.assists ? `, ${p.assists}A` : ""}${p.on != null ? `, on ${p.on}'` : ""}${p.off != null ? `, off ${p.off}'` : ""}`)
        .join("; ");
      lines.push(`Player ratings out of 10 (${m.homeTeam}): ${side("home") || "n/a"}`);
      lines.push(`Player ratings out of 10 (${m.awayTeam}): ${side("away") || "n/a"}`);
      lines.push("Goal minutes are not known: do not invent the minute of a goal.");
    }
    if (m.stats?.home && m.stats.away) {
      const h = m.stats.home, a = m.stats.away;
      lines.push(`Match stats (${m.homeTeam} v ${m.awayTeam}): possession ${h.possession}%-${a.possession}%, shots ${h.shots}-${a.shots}, on target ${h.onTarget}-${a.onTarget}, xG ${h.xg}-${a.xg}, clear-cut chances ${h.clearCut}-${a.clearCut}, corners ${h.corners}-${a.corners}, woodwork ${h.woodwork}-${a.woodwork}, fouls ${h.fouls}-${a.fouls}, yellow cards ${h.yellow}-${a.yellow}, red cards ${h.red}-${a.red}.`);
    }
  }
  if (event.transfer) {
    const t = event.transfer;
    lines.push(`TRANSFER (facts): ${t.player}${t.age ? `, ${t.age}` : ""}${t.position ? `, ${t.position}` : ""}. ${t.fromClub} -> ${t.toClub}. Status: ${t.status ?? "n/a"}.${t.fee ? ` Fee: EUR ${t.fee.toLocaleString("en-GB")}.` : ""}${t.contract ? ` Contract: ${t.contract}.` : ""}`);
  }
  return lines;
}

const SPECIAL_NOTE: Record<Special["kind"], string> = {
  big_win: "A FEATURE ON A BIG WIN, published alongside the match report: not a second match report. Open with what the scale of the win says about this team, then the evidence (numbers, the players who were outstanding, how it compares with the rest of the season), then what it means for the season.",
  upset: "A FEATURE ON A SHOCK RESULT, published alongside the match report. Open with the size of the upset (the gap in the table is in the brief), then how the underdog did it, the hero, the reaction, and whether it can be a turning point.",
  title: "A CHAMPIONS FEATURE: the club has won the league. Celebratory but grounded: the record, the decisive spells, the players who made it happen, the manager's work, and the place of this title in the club's story. Use the season record and storylines in the brief.",
  relegation: "A RELEGATION FEATURE: the club has gone down. Sober and analytical: the record, where it went wrong, the players and decisions that defined it, and the questions for next season. No mockery.",
  cup_win: "A CUP-WIN FEATURE: the club has won a cup final. The final itself (score and scorers are in the brief), the road to the final from earlier results, the heroes, and what the trophy means.",
};

export function buildUserPrompt({ save, event, context, angle, variant, special, period, player }: GenerateArticleRequest): string {
  if (player) {
    const lines = [...saveBrief(save, context, event.date), "", `PLAYER FILE ON ${player.name} (verified facts):`, ...player.facts.map((l) => `- ${l}`), "", ...historyBrief(context), ""];
    lines.push(`ANGLE: a player feature on ${player.name}. Open with the one thing that defines his time at the club so far, then tell his story in order: how he arrived, the matches that shaped him, his numbers and whether he is rising or fading, and what comes next. Keep the focus on him, not on the team. Category: Feature.`);
    lines.push(`Suggested publications: ${PUBLICATIONS.join(", ")}.`);
    return lines.join("\n");
  }
  if (period) {
    const lines = [...saveBrief(save, context, period.to), "", "FORM ANALYSIS BRIEF (verified numbers):", ...period.lines.map((l) => `- ${l}`), "", ...historyBrief(context), ""];
    lines.push(`ANGLE: an analysis piece on ${save.clubName}'s ${period.label}. Open with a clear verdict (improving, stalling, in crisis, flying), then prove it: the record and points per game, the comparison with the period before, who has carried the team and who has dipped, squad changes and injuries, and the league position. End with what has to change or continue. Category: Analysis.`);
    lines.push(`Suggested publications: ${PUBLICATIONS.join(", ")}.`);
    if (variant && variant > 0) lines.push(`This is alternative version #${variant + 1}: choose a different headline and argument.`);
    return lines.join("\n");
  }
  const lines: string[] = [...saveBrief(save, context, event.date), "", ...eventBrief(event), "", ...historyBrief(context), ""];
  if (special) lines.push(`SPECIAL: ${special.note}`, `WRITE ${SPECIAL_NOTE[special.kind]} Category: Feature.`, "");
  lines.push(`ANGLE: ${ANGLE_NOTE[angle ?? (event.match ? "match_report" : event.transfer ? "transfer" : "news")]}. Suggested publications: ${PUBLICATIONS.join(", ")}.`);
  if (variant && variant > 0) lines.push(`This is alternative version #${variant + 1}: choose a clearly different headline, structure and angle from a standard write-up.`);
  return lines.join("\n");
}
