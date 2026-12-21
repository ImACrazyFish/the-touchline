import type { Save, SaveEvent } from "../types";
import type { StoryContext } from "../memory";

export type ArticleAngle = "news" | "match_report" | "transfer" | "analysis" | "opinion";

export interface GenerateArticleRequest {
  save: Save;
  event: SaveEvent;
  context: StoryContext;
  angle?: ArticleAngle;
  variant?: number; // bump to ask for a different take
}

const PUBLICATIONS = [
  "The Touchline", "Transfer Desk", "Matchday Gazette", "The Terrace Review", "Pitchside Daily", "Evening Post Sport",
];

export const SYSTEM_PROMPT = `You are the newsroom of THE TOUCHLINE, a premium football journalism outlet covering a fictional football universe that comes from a Football Manager save.
Write like experienced football journalists at top sports outlets: specific, vivid, measured, never cheesy. Vary sentence rhythm and structure.
Hard rules:
- Never change facts supplied by the user: scores, scorers, fees, dates, clubs and player names are fixed.
- Only refer to players, clubs and events that appear in the brief. You may invent anonymous sources ("sources close to the club") and a journalist byline.
- Reference earlier events from the save's history when they are relevant, so the story feels continuous.
- Do not mention Football Manager, video games or that this is fictional.
- British English. 250 to 450 words. Paragraphs separated by a blank line.
Return JSON only: {"headline": string, "subheadline": string, "body": string, "journalist": string, "publication": string, "category": one of ["Breaking News","Match Report","Transfer News","Analysis","Feature","Opinion","Injury Update","Club Statement"], "tags": string[]}`;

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

export function buildUserPrompt({ save, event, context, angle, variant }: GenerateArticleRequest): string {
  const lines: string[] = [...saveBrief(save, context, event.date), "", ...eventBrief(event), "", ...historyBrief(context), ""];
  lines.push(`ANGLE: ${angle ?? "news"}. Suggested publications: ${PUBLICATIONS.join(", ")}.`);
  if (variant && variant > 0) lines.push(`This is alternative version #${variant + 1}: choose a clearly different headline, structure and angle from a standard write-up.`);
  return lines.join("\n");
}
