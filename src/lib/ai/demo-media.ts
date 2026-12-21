import { matchOutcome } from "../format";
import type { FanMood, FanPersona, FanPost, PressQuestion, SaveEvent } from "../types";
import type { FanFeedRequest, PressAnswerRequest, PressQuestionsRequest } from "./media";
import { MOODS } from "./media";

// Offline writers for demo mode. They use the same inputs as the AI,
// including the save's storylines, so continuity still shows.

const REPORTERS: [string, string][] = [
  ["Ellie Marston", "The Touchline"], ["Sam Okoro", "Evening Post Sport"], ["Marco Bellini", "Transfer Desk"],
  ["Hannah Kerr", "Matchday Gazette"], ["Tomás Ferreira", "Pitchside Daily"], ["Priya Nair", "The Terrace Review"],
  ["Gareth Lowe", "Radio Northbank"],
];

function rng(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const surname = (n: string) => n.split(" ").at(-1) ?? n;
const first = (n: string) => n.split(" ")[0];

// ---- Press conference ---------------------------------------------------------

export function demoPressQuestions(r: PressQuestionsRequest): PressQuestion[] {
  const { save, context, topic, fixture } = r;
  const rand = rng(`${save.id}${r.kind}${topic?.id ?? ""}${Date.now() >> 16}`);
  const opp = fixture?.opponent ?? topic?.clubs[0] ?? "your next opponents";
  const unhappy = context.relevantEvents.find((e) => e.type === "player_unhappy" || e.type === "contract_dispute");
  const injury = context.relevantEvents.find((e) => e.type === "injury");
  const rumour = context.relevantEvents.find((e) => e.transfer && e.transfer.status !== "Completed");
  const derbyLoss = context.storylines.find((s) => s.includes("painful derby defeat"));
  const o = topic ? matchOutcome(save, topic) : null;
  const q: string[] = [];

  switch (r.kind) {
    case "pre_match":
    case "derby":
      if (r.kind === "derby" || save.rivals.includes(opp)) {
        q.push(`What does this game against ${opp} mean to you, now that you've had a taste of it?`);
        if (derbyLoss && derbyLoss.includes(opp)) q.push(`The last meeting with ${opp} ended in defeat. How much has that been on your mind?`);
        q.push(`Your supporters will settle for nothing less than a win against ${opp}. Is that fair?`);
      } else {
        q.push(`What are you expecting from ${opp}?`);
      }
      if (context.streak) q.push(`Your side are ${context.streak}. How do you keep that going?`);
      break;
    case "post_match":
      if (o) {
        q.push(o.outcome === "W" ? `${o.us}-${o.them} against ${o.opponent}. How satisfied are you?` : o.outcome === "L" ? `A ${o.them}-${o.us} defeat to ${o.opponent}. What went wrong?` : `${o.us}-${o.them} with ${o.opponent}. Two points dropped?`);
        const scorer = topic?.match?.scorers?.[0]?.replace(/\s+\d.*$/, "");
        if (scorer && o.outcome !== "L") q.push(`${scorer} was on the scoresheet again. How important has he become?`);
        if (topic?.match?.redCards?.length) q.push(`Talk us through the red card for ${topic.match.redCards[0]}.`);
        if (save.rivals.includes(o.opponent)) q.push(`What does this derby result mean for the supporters?`);
      }
      if (context.streak) q.push(`You're now ${context.streak}. Is the pressure building or easing?`);
      break;
    case "transfer":
      if (rumour?.transfer) q.push(`There are reports linking ${rumour.transfer.player} with ${rumour.transfer.toClub === save.clubName ? "a move here" : rumour.transfer.toClub}. Can you shed any light?`);
      q.push(`You have around €${Math.round(save.transferBudget / 1_000_000)}m to spend. Will you use it this window?`);
      q.push(`Which area of the squad needs strengthening most?`);
      break;
    case "crisis":
      q.push(`Results haven't been good enough. Is your job under threat?`);
      q.push(`Have you lost the dressing room?`);
      q.push(`What has the board said to you this week?`);
      break;
    case "europe":
      q.push(`What does a European night mean for a club like ${save.clubName}?`);
      q.push(`Will you rotate with league games either side, or go full strength?`);
      break;
    case "trophy":
      q.push(`How does it feel to be holding silverware with ${save.clubName}?`);
      q.push(`Who deserves the most credit for this?`);
      q.push(`Does this change your ambitions for next season?`);
      break;
  }
  if (unhappy) q.push(`${unhappy.players[0] ?? "One of your senior players"} has made his frustrations public. Where do things stand?`);
  if (injury) q.push(`Any update on ${injury.players[0] ?? "the injury situation"}?`);
  if (save.leaguePosition <= 3 && q.length < 6) q.push(`You're ${save.leaguePosition === 1 ? "top" : `${save.leaguePosition === 2 ? "second" : "third"}`} of the ${save.league}. Can you win it?`);
  q.push(`How would you describe the mood in the camp?`, `What's your message to the supporters?`);

  const pool = [...REPORTERS].sort(() => rand() - 0.5);
  return Array.from(new Set(q)).slice(0, 5).map((question, i) => ({ journalist: pool[i % pool.length][0], outlet: pool[i % pool.length][1], question }));
}

export function demoPressAnswer(r: PressAnswerRequest): string {
  const rand = rng(r.question.question + r.style);
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  const qq = r.question.question.toLowerCase();
  const about =
    /job|threat|board|sack/.test(qq) ? "my position" :
    /frustrat|unhappy|stand/.test(qq) ? "that situation" :
    /injur|update|fitness/.test(qq) ? "the injury" :
    /transfer|report|link|window|spend|budget/.test(qq) ? "transfers" :
    /derby|rival|meeting/.test(qq) ? "the derby" :
    /win it|title|top|second|third/.test(qq) ? "the title" :
    "that";
  const note = r.note?.trim() ? ` ${r.note.trim().replace(/^./, (c) => c.toUpperCase()).replace(/([^.!?])$/, "$1.")}` : "";
  const lines: Record<string, string[]> = {
    Diplomatic: [
      `I understand why you ask about ${about}, and I respect the question. What matters to me is the work we do on the training ground, and I'm happy with that work.${note}`,
      `There's a lot of noise around ${about}, which is normal at a club like this. We stay calm, we stay together, and we let the football do the talking.${note}`,
    ],
    Aggressive: [
      `With respect, I've heard this question every week. You want a headline about ${about}; I want three points. Only one of us is going to get what he wants on Saturday.${note}`,
      `Some people have been waiting for us to fail since the day I walked in. They can keep waiting. I'm not going to entertain that nonsense about ${about}.${note}`,
    ],
    Honest: [
      `I'll be straight with you: ${about} is something we've discussed internally, and it hasn't been perfect. I take responsibility for that. We'll be better.${note}`,
      `Honestly? It's been on my mind. I'd be lying if I said ${about} wasn't a factor this week. But I trust this group to handle it.${note}`,
    ],
    Humorous: [
      `If I had a pound for every question about ${about}, I'd have the transfer budget sorted by now. Look, we're fine. Nobody's panicking. Except maybe my kitman.${note}`,
      `${about === "transfers" ? "My phone's been ringing, yes. Mostly my mum." : "You've clearly been reading the same message boards as my assistant."} Seriously though, we're focused and the mood is good.${note}`,
    ],
    Defensive: [
      `I won't have my players dragged into this. Whatever is said about ${about}, it stays in the dressing room. They've given me everything.${note}`,
      `I don't accept the premise of the question. We've been consistent, and if you look at the facts rather than the gossip, you'll see that.${note}`,
    ],
  };
  return pick(lines[r.style]);
}

// ---- Fan feed ---------------------------------------------------------------

const FIRST = ["Rob", "Kez", "Danny", "Aoife", "Mo", "Jess", "Liam", "Sian", "Tariq", "Bex", "Callum", "Nia", "Fraser", "Gemma", "Jamal", "Lou"];
const LAST = ["Hughes", "Patel", "O'Neill", "Ward", "Mensah", "Doyle", "Clarke", "Shaw", "Bell", "Reilly", "Akande", "Moss"];

function vibe(save: FanFeedRequest["save"], e: SaveEvent): "good" | "bad" | "mixed" {
  const o = matchOutcome(save, e);
  if (o) return o.outcome === "W" ? "good" : o.outcome === "L" ? "bad" : "mixed";
  if (["signing", "trophy", "promotion", "milestone", "appointment"].includes(e.type)) return "good";
  if (["sale", "knocked_out", "relegation", "injury", "manager_sacked", "dressing_room", "player_unhappy", "contract_dispute"].includes(e.type)) return "bad";
  return "mixed";
}

const MOOD_BY_VIBE: Record<string, Record<FanPersona, FanMood>> = {
  good: { Supporter: "Happy", "Rival fan": "Sarcastic", Neutral: "Optimistic", Journalist: "Optimistic", "Former player": "Happy", Pundit: "Optimistic" },
  bad: { Supporter: "Angry", "Rival fan": "Happy", Neutral: "Worried", Journalist: "Worried", "Former player": "Worried", Pundit: "Angry" },
  mixed: { Supporter: "Worried", "Rival fan": "Sarcastic", Neutral: "Optimistic", Journalist: "Worried", "Former player": "Optimistic", Pundit: "Sarcastic" },
};

export function demoFanFeed(r: FanFeedRequest): FanPost[] {
  const { save, topic, context } = r;
  const rand = rng(topic.id + (r.moods?.join() ?? "") + String(Date.now() >> 14));
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  const v = vibe(save, topic);
  const club = save.clubName;
  const nick = surname(club) === "Athletic" || surname(club) === "United" || surname(club) === "City" ? first(club) : surname(club);
  const rival = save.rivals[0] ?? "the lot down the road";
  const o = matchOutcome(save, topic);
  const star = topic.players[0];
  const callback = context.relevantEvents.find((e) => e.id !== topic.id && (e.importance >= 2));
  const what = o ? `${o.us}-${o.them}` : "this news";

  const lines: Record<FanPersona, Record<FanMood, string[]>> = {
    Supporter: {
      Happy: [`WHAT A DAY. ${what} and I've lost my voice. Up the ${nick}!!`, `${star ? `${surname(star)} you absolute beauty 😍` : "Get in!!"} This team is something else.`, `Been watching this club 25 years. ${context.streak ? `${context.streak[0].toUpperCase()}${context.streak.slice(1)}.` : ""} Don't wake me up.`],
      Angry: [`${what[0].toUpperCase()}${what.slice(1)}. Embarrassing. Someone has to answer for that.`, `Same mistakes every week. ${save.managerName.split(" ").at(-1)} needs to sort it or I'm done.`, `Paid £40 for THAT?? Shocking.`],
      Sarcastic: [`Oh brilliant, ${what}. Can't wait for the "we go again" tweet 🙃`],
      Optimistic: [`Not perfect but we're building something. Trust the process.`, `Big picture: we're ${save.leaguePosition}${["th", "st", "nd", "rd"][save.leaguePosition] ?? "th"}. Let's not lose our heads.`],
      Worried: [`I don't like where this is heading tbh.`, `${callback ? `Still haven't got over ${callback.title.toLowerCase()}. ` : ""}Nervous times.`],
    },
    "Rival fan": {
      Happy: [`HAHAHA ${what}. ${nick} fans very quiet today 🤫`, `Best news I've had all week. Cheers ${club} 😂`],
      Angry: [`How are ${nick} getting away with this. Lucky lucky lucky.`],
      Sarcastic: [`${nick} win one game and suddenly they're Barcelona 🙄`, `Enjoy it while it lasts lads. See you at ours. — a ${rival} fan`],
      Optimistic: [`Fair play to ${nick}. Still bottling it by March though.`],
      Worried: [`Not gonna lie, ${nick} are starting to look decent. Don't like it.`],
    },
    Neutral: {
      Happy: [`Proper entertaining stuff from ${club}. Good for football.`],
      Angry: [`That's a poor look for ${club}, whoever's fault it is.`],
      Sarcastic: [`Every ${club} story this season is a soap opera and I'm here for it 🍿`],
      Optimistic: [`Keep an eye on ${club}. Something's happening there.`, `${save.managerName} is quietly doing a very good job.`],
      Worried: [`${club} look a bit fragile to me. Could go either way.`],
    },
    Journalist: {
      Happy: [`${club}: ${topic.title}. Mood around the club is excellent. More to follow.`],
      Angry: [`Understand there are frustrations behind the scenes at ${club} after ${what}.`],
      Sarcastic: [`Quiet week at ${club}, said nobody.`],
      Optimistic: [`${club} have the momentum. ${context.streak ? `Now ${context.streak}.` : ""} Story on site shortly.`],
      Worried: [`Concern at ${club}. ${callback ? `Echoes of "${callback.title}" earlier this season.` : "Worth watching closely."}`],
    },
    "Former player": {
      Happy: [`Proud of the boys today. This club means everything to me 💚`, `Reminds me of our side back in the day. Keep going lads!`],
      Angry: [`Not acceptable. When I wore that shirt we'd never have accepted that.`],
      Sarcastic: [`Back in my day we'd have been run out of town for that 😂`],
      Optimistic: [`Good things coming at my old club. Great to see.`],
      Worried: [`Hope the lads stick together now. That's when you find out who you are.`],
    },
    Pundit: {
      Happy: [`Tactically excellent from ${club}. The ${save.style.toLowerCase()} approach is really clicking.`],
      Angry: [`Basic errors. You can't defend like that at this level. Simple as.`],
      Sarcastic: [`I'm told ${club} are title contenders. I'll believe it in May.`],
      Optimistic: [`${save.managerName}'s ${save.style.toLowerCase()} is the real deal. They'll be in the mix.`],
      Worried: [`I've seen this before. Momentum goes quickly. ${club} need a response.`],
    },
  };

  const personas: FanPersona[] = ["Supporter", "Supporter", "Supporter", "Rival fan", "Rival fan", "Neutral", "Journalist", "Former player", "Pundit", "Supporter"];
  const allowed = r.moods?.length ? r.moods : undefined;
  const posts: FanPost[] = [];
  const used = new Set<string>();
  for (const persona of personas.slice(0, r.count ?? 10)) {
    let mood = MOOD_BY_VIBE[v][persona];
    if (rand() < 0.3) mood = pick(MOODS);
    if (allowed && !allowed.includes(mood)) mood = pick(allowed);
    // Prefer an unused line; try other allowed moods before repeating anyone.
    const moodsToTry = [mood, ...(allowed ?? MOODS).filter((m) => m !== mood)];
    const found = moodsToTry.map((m) => ({ m, opts: lines[persona][m].filter((t) => !used.has(t)) })).find((x) => x.opts.length);
    if (!found) continue;
    mood = found.m;
    const text = pick(found.opts).replace(/\s+/g, " ").trim();
    used.add(text);
    const name = persona === "Journalist" ? pick(REPORTERS)[0] : persona === "Pundit" ? `${pick(FIRST)} ${pick(LAST)}` : persona === "Former player" ? `${pick(FIRST)} ${pick(LAST)}` : `${pick(FIRST)} ${pick(LAST)}`;
    const handle =
      persona === "Supporter" ? `${nick.toLowerCase()}_${pick(["til_i_die", "ultra", "faithful", "season_ticket", "riverside"])}`
      : persona === "Rival fan" ? `${rival.split(" ")[0].toLowerCase()}_${pick(["army", "boy", "banter", "1887"])}`
      : `${first(name).toLowerCase()}${surname(name).toLowerCase().replace(/[^a-z]/g, "")}${persona === "Pundit" ? "_tv" : persona === "Former player" ? "_" + Math.floor(rand() * 30 + 2) : ""}`;
    posts.push({
      author: persona === "Former player" ? `${name}` : name,
      handle,
      persona, mood, text,
      likes: Math.floor(rand() * (persona === "Pundit" || persona === "Former player" ? 9000 : 1200)) + 3,
      reposts: Math.floor(rand() * 400),
      minutesAgo: Math.floor(rand() * 300) + 1,
    });
  }
  return posts.sort((a, b) => a.minutesAgo - b.minutesAgo);
}
