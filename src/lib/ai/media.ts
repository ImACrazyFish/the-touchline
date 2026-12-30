import type { StoryContext } from "../memory";
import type { FanMood, FanPersona, Save, SaveEvent } from "../types";
import { eventBrief, historyBrief, saveBrief } from "./prompt";

// Prompts for the fan feed. Same rules as articles:
// supplied facts are fixed, and the save's history is part of the brief.

export interface FanFeedRequest {
  save: Save;
  context: StoryContext;
  topic: SaveEvent;
  moods?: FanMood[];
  count?: number;
  /** When the feed sits under an article: the piece readers are reacting to. */
  article?: { headline: string; subheadline?: string; publication?: string; excerpt?: string };
}

export const PERSONAS: FanPersona[] = ["Supporter", "Rival fan", "Neutral", "Journalist", "Former player", "Pundit"];
export const MOODS: FanMood[] = ["Happy", "Angry", "Sarcastic", "Optimistic", "Worried"];

const FICTION = "This is a fictional football universe. Never mention Football Manager, video games or that it is fictional. Only use names of players and clubs that appear in the brief. You may invent what people saw, heard and felt, but never a result, a goal, an injury, a transfer or a statistic. British English.";

export const FAN_SYSTEM = `You simulate a football social media feed reacting to one event. ${FICTION}
Write short posts (max 220 characters) in the voice of each persona: Supporter (of the user's club), Rival fan, Neutral, Journalist, Former player, Pundit.
Make them varied and believable: slang, emojis sparingly, the occasional typo, in-jokes that reference earlier events in the brief. No real people, no slurs, no abuse aimed at individuals.
Usernames are fictional. "handle" has no @ and no spaces. "likes" and "reposts" are integers. "minutesAgo" is between 1 and 600.
Return JSON only: {"posts": [{"author": string, "handle": string, "persona": one of ["Supporter","Rival fan","Neutral","Journalist","Former player","Pundit"], "mood": one of ["Happy","Angry","Sarcastic","Optimistic","Worried"], "text": string, "likes": number, "reposts": number, "minutesAgo": number}]}`;

export function fanPrompt(r: FanFeedRequest): string {
  const lines = [...saveBrief(r.save, r.context, r.topic.date), "", "THE FEED IS REACTING TO:", ...eventBrief(r.topic), "", ...historyBrief(r.context), ""];
  if (r.article) {
    lines.push(`THE FEED SITS UNDER THIS ARTICLE: "${r.article.headline}"${r.article.subheadline ? ` (${r.article.subheadline})` : ""}${r.article.publication ? `, published by ${r.article.publication}` : ""}.`);
    if (r.article.excerpt) lines.push(`QUOTED IN THE ARTICLE: ${r.article.excerpt}`);
    lines.push("A few posts should react to the article itself: agree or argue with its headline, share it, or pick a fight over something said in it.");
  }
  lines.push("React to specifics: name the players, the score, what was said, and the odd STATS DESK comparison. Fans argue about people and moments more than numbers. Generic posts that could follow any match are not wanted.");
  lines.push(`Write ${r.count ?? 10} posts covering every persona at least once.`);
  if (r.moods?.length) lines.push(`Only use these moods: ${r.moods.join(", ")}.`);
  return lines.join("\n");
}
