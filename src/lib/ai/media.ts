import type { StoryContext } from "../memory";
import type { FanMood, FanPersona, Fixture, PressKind, PressQuestion, ResponseStyle, Save, SaveEvent } from "../types";
import { eventBrief, historyBrief, saveBrief } from "./prompt";

// Prompts for press conferences and the fan feed. Same rules as articles:
// supplied facts are fixed, and the save's history is part of the brief.

export const PRESS_KIND_LABEL: Record<PressKind, string> = {
  pre_match: "Pre-match", post_match: "Post-match", transfer: "Transfer window", crisis: "Club crisis",
  derby: "Derby build-up", europe: "European night", trophy: "Trophy celebration",
};

export interface PressQuestionsRequest {
  save: Save;
  kind: PressKind;
  context: StoryContext;
  topic?: SaveEvent; // e.g. the match for a post-match presser
  fixture?: Fixture; // the next game for pre-match / derby
}

export interface PressAnswerRequest {
  save: Save;
  kind: PressKind;
  context: StoryContext;
  question: PressQuestion;
  style: ResponseStyle;
  note?: string; // what the user wants the manager to get across
  previous: { question: string; answer: string }[];
}

export interface FanFeedRequest {
  save: Save;
  context: StoryContext;
  topic: SaveEvent;
  moods?: FanMood[];
  count?: number;
}

export const PERSONAS: FanPersona[] = ["Supporter", "Rival fan", "Neutral", "Journalist", "Former player", "Pundit"];
export const MOODS: FanMood[] = ["Happy", "Angry", "Sarcastic", "Optimistic", "Worried"];
export const STYLES: ResponseStyle[] = ["Diplomatic", "Aggressive", "Honest", "Humorous", "Defensive"];

const FICTION = "This is a fictional football universe. Never mention Football Manager, video games or that it is fictional. Only use names of players and clubs that appear in the brief. British English.";

export const PRESS_QUESTIONS_SYSTEM = `You write the questions football journalists ask a manager at a press conference. ${FICTION}
Questions must be sharp, specific and grounded in the brief: recent results, streaks, unresolved storylines, injuries, rivals, transfer talk. Mix friendly and awkward questions. Each journalist has a name and a fictional outlet.
Return JSON only: {"questions": [{"journalist": string, "outlet": string, "question": string}]} with exactly 5 questions.`;

export function pressQuestionsPrompt(r: PressQuestionsRequest): string {
  const lines = [...saveBrief(r.save, r.context, r.topic?.date ?? r.save.currentDate), ""];
  lines.push(`PRESS CONFERENCE TYPE: ${PRESS_KIND_LABEL[r.kind]}.`);
  if (r.fixture) lines.push(`NEXT MATCH: ${r.fixture.venue === "H" ? "home to" : "away at"} ${r.fixture.opponent}, ${r.fixture.competition}, ${r.fixture.date}.${r.save.rivals.includes(r.fixture.opponent) ? " This is a derby." : ""}`);
  if (r.topic) lines.push("", "THE PRESSER IS ABOUT:", ...eventBrief(r.topic));
  lines.push("", ...historyBrief(r.context));
  return lines.join("\n");
}

export const PRESS_ANSWER_SYSTEM = `You voice a football manager answering one question at a press conference. ${FICTION}
Answer in the first person, as spoken words: 2 to 5 sentences, natural and quotable. Match the requested response style exactly:
- Diplomatic: calm, respectful, gives little away.
- Aggressive: combative, pushes back at the journalist or critics, but no slurs or threats.
- Honest: candid, admits problems, reveals a little more than usual.
- Humorous: dry wit, deflects with a joke, still answers.
- Defensive: protective of players and decisions, bristles at the premise.
Stay consistent with earlier answers in this press conference. Never contradict facts in the brief.
Return JSON only: {"answer": string}`;

export function pressAnswerPrompt(r: PressAnswerRequest): string {
  const lines = [...saveBrief(r.save, r.context, r.save.currentDate), "", ...historyBrief(r.context), ""];
  lines.push(`PRESS CONFERENCE TYPE: ${PRESS_KIND_LABEL[r.kind]}.`);
  if (r.previous.length) {
    lines.push("EARLIER IN THIS PRESS CONFERENCE:");
    for (const p of r.previous) lines.push(`Q: ${p.question}`, `A: ${p.answer}`);
  }
  lines.push("", `QUESTION from ${r.question.journalist} (${r.question.outlet}): ${r.question.question}`);
  lines.push(`RESPONSE STYLE: ${r.style}.`);
  if (r.note) lines.push(`THE MANAGER WANTS TO GET ACROSS: ${r.note}`);
  return lines.join("\n");
}

export const FAN_SYSTEM = `You simulate a football social media feed reacting to one event. ${FICTION}
Write short posts (max 220 characters) in the voice of each persona: Supporter (of the user's club), Rival fan, Neutral, Journalist, Former player, Pundit.
Make them varied and believable: slang, emojis sparingly, the occasional typo, in-jokes that reference earlier events in the brief. No real people, no slurs, no abuse aimed at individuals.
Usernames are fictional. "handle" has no @ and no spaces. "likes" and "reposts" are integers. "minutesAgo" is between 1 and 600.
Return JSON only: {"posts": [{"author": string, "handle": string, "persona": one of ["Supporter","Rival fan","Neutral","Journalist","Former player","Pundit"], "mood": one of ["Happy","Angry","Sarcastic","Optimistic","Worried"], "text": string, "likes": number, "reposts": number, "minutesAgo": number}]}`;

export function fanPrompt(r: FanFeedRequest): string {
  const lines = [...saveBrief(r.save, r.context, r.topic.date), "", "THE FEED IS REACTING TO:", ...eventBrief(r.topic), "", ...historyBrief(r.context), ""];
  lines.push(`Write ${r.count ?? 10} posts covering every persona at least once.`);
  if (r.moods?.length) lines.push(`Only use these moods: ${r.moods.join(", ")}.`);
  return lines.join("\n");
}
