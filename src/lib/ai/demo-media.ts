import { matchOutcome } from "../format";
import type { FanMood, FanPersona, FanPost, SaveEvent } from "../types";
import type { FanFeedRequest } from "./media";
import { MOODS } from "./media";
import { num } from "../stats-desk";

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

import { surname } from "../stats-desk";
const first = (n: string) => n.split(" ")[0];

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
      Sarcastic: v === "good" ? [`Act casual, everyone. Act like we do this every week 😎`] : [`Oh brilliant, ${what}. Can't wait for the "we go again" tweet 🙃`],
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

  // Lines built from the match data and the stats desk, so the feed talks about this game, not any game.
  const specific = new Set<string>();
  const add = (persona: FanPersona, mood: FanMood, text: string) => { lines[persona][mood].unshift(text); specific.add(text); };
  const m = topic.match;
  const facts = context.facts ?? [];
  if (m && o) {
    const side = m.homeTeam === club ? "home" : "away";
    const potm = m.ratings?.find((p) => p.name === m.playerOfTheMatch);
    const ourScorer = m.ratings?.filter((p) => p.side === side && p.goals > 0).sort((a, b) => b.goals - a.goals)[0];
    const ours = m.stats ? (side === "home" ? m.stats.home : m.stats.away) : undefined;
    const theirs = m.stats ? (side === "home" ? m.stats.away : m.stats.home) : undefined;
    if (potm && potm.side === side && potm.rating != null) {
      add("Supporter", "Happy", `${surname(potm.name)} was on another planet today. ${potm.rating.toFixed(1)} and it should've been higher 🔥`);
      add("Former player", "Optimistic", `${potm.name} is the real deal. Reminds me of how we used to play. Keep him away from the vultures.`);
    }
    if (potm && potm.side !== side) add("Rival fan", "Happy", `${surname(potm.name)} ran the show against ${nick}. Easiest afternoon of his life 😂`);
    if (ourScorer?.goals && ourScorer.goals >= 2) add("Supporter", "Happy", `${ourScorer.goals >= 3 ? "HAT-TRICK" : "TWO"} for ${surname(ourScorer.name)}!! Somebody give that man a new contract`);
    if (ours && theirs) {
      if (o.outcome === "L" && ours.xg > theirs.xg) add("Supporter", "Angry", `${ours.shots} shots, ${ours.xg.toFixed(1)} xG and we lose ${o.them}-${o.us}. Can't finish a sentence, never mind a chance.`);
      if (o.outcome === "W" && ours.xg < theirs.xg) add("Rival fan", "Angry", `${nick} had ${ours.xg.toFixed(1)} xG to ${theirs.xg.toFixed(1)} and still won. Luckiest club in the country.`);
      add("Pundit", o.outcome === "W" ? "Optimistic" : o.outcome === "L" ? "Angry" : "Sarcastic", `${club} ${ours.shots} shots, ${ours.onTarget} on target, ${ours.xg.toFixed(2)} xG. ${o.opponent} ${theirs.shots}, ${theirs.onTarget}, ${theirs.xg.toFixed(2)}. ${o.outcome === "W" ? (ours.xg >= theirs.xg ? "Deserved." : "They'll take it.") : o.outcome === "L" ? (ours.xg > theirs.xg ? "Football can be cruel." : "No complaints.") : "About right."}`);
    }
  }
  for (const f of facts) {
    if (f.kind === "win_streak") add("Supporter", "Happy", `${num(f.n!).replace(/^./, (c) => c.toUpperCase())} wins on the bounce. Don't wake me up 💚`);
    if (f.kind === "unbeaten_ended") add("Rival fan", "Happy", `${num(f.n!)}-match unbeaten run, gone. Normal service resumed for ${nick} 😂`);
    if (f.kind === "loss_streak") add("Supporter", "Angry", `That's ${num(f.n!)} defeats in a row. ${save.managerName.split(" ").at(-1)} has to find answers, fast.`);
    if (f.kind === "player_scoring_run" && f.player) add("Neutral", "Optimistic", `${f.player} has scored in ${num(f.n!)} straight games. Somebody big is going to come calling.`);
    if (f.kind === "biggest_win") add("Former player", "Happy", `Biggest win of the season. The lads were magnificent 💪`);
    if (f.kind === "heaviest_defeat") add("Pundit", "Angry", `Worst defeat of ${club}'s season and it wasn't a fluke. Structurally a mess.`);
    if (f.kind === "revenge") add("Supporter", "Happy", `Remember last time against ${o?.opponent ?? "them"}? Debt paid. 😤`);
    if (f.kind === "player_season" && f.player && topic.type === "injury") add("Supporter", "Worried", `Losing ${surname(f.player)} now is a disaster. ${f.text}`);
  }
  const t = topic.transfer;
  if (t && t.status === "Completed") {
    const sur = surname(t.player);
    const season = facts.find((f) => f.kind === "player_season")?.text.replace(" has made ", " made ");
    if (t.fromClub === club) {
      add("Supporter", "Angry", `Selling ${sur} to ${t.toClub}. ${season ? `${season} ` : ""}Make it make sense.`);
      add("Supporter", "Worried", `Who replaces ${sur}? Genuinely asking.`);
      add("Rival fan", "Happy", `${nick} selling ${sur} to ${t.toClub}? Cheers for that 😂`);
      add("Former player", "Worried", `Sad to see ${sur} go. Hope the club has a plan.`);
    } else {
      add("Supporter", "Happy", `${sur} is ours! Welcome to ${nick} 💚`);
      add("Rival fan", "Sarcastic", `${nick} sign ${sur} from ${t.fromClub}. Who? 😂`);
      add("Neutral", "Optimistic", `Smart bit of business by ${club} getting ${sur} in.`);
    }
  }
  if (t && t.status !== "Completed") {
    const ours = t.fromClub === club;
    const sur = surname(t.player);
    if (ours) {
      add("Supporter", "Worried", `If ${sur} goes to ${t.toClub} I'm handing my season ticket back. Not even joking.`);
      add("Supporter", "Angry", `Sell ${sur} to ${t.toClub}?? Over my dead body. Board better not bottle this.`);
      add("Rival fan", "Sarcastic", `${sur} wants out of ${nick}? Can't think why 🤔`);
      add("Neutral", "Optimistic", `${sur} to ${t.toClub} makes sense for everyone if the price is right.`);
    } else {
      add("Supporter", "Happy", `${sur} in a ${nick} shirt? Get it done 🙏`);
      add("Supporter", "Optimistic", `Watched a few clips of ${sur}. Would be a proper statement signing.`);
      add("Rival fan", "Sarcastic", `${nick} linked with ${sur}. Every window, same story 🙄`);
    }
  }
  if (r.article) {
    for (const mood of MOODS) { lines.Journalist[mood] = [`NEW: ${r.article.headline} ✍️`]; specific.add(lines.Journalist[mood][0]); }
    add("Neutral", "Sarcastic", `"${r.article.headline}" ... the headline writers are having fun with ${nick} this season 😅`);
  }

  const personas: FanPersona[] = ["Supporter", "Supporter", "Supporter", "Rival fan", "Rival fan", "Neutral", "Journalist", "Former player", "Pundit", "Supporter"];
  const allowed = r.moods?.length ? r.moods : undefined;
  const posts: FanPost[] = [];
  const used = new Set<string>();
  for (const persona of personas.slice(0, r.count ?? 10)) {
    let mood = MOOD_BY_VIBE[v][persona];
    // Some variety, but never a mood that contradicts the result (no angry home fans after a 4-1 win).
    const rivalSide = persona === "Rival fan";
    const fits: FanMood[] = v === "good" ? (rivalSide ? ["Sarcastic", "Angry", "Worried"] : ["Happy", "Optimistic", "Sarcastic"])
      : v === "bad" ? (rivalSide ? ["Happy", "Sarcastic"] : ["Angry", "Worried", "Sarcastic"])
      : MOODS;
    if (topic.match && rand() < 0.3) mood = pick(fits);
    if (allowed && !allowed.includes(mood)) mood = pick(allowed);
    // Prefer an unused line; try other allowed moods before repeating anyone.
    const moodsToTry = [mood, ...(allowed ?? MOODS).filter((m) => m !== mood)];
    const found = moodsToTry.map((m) => ({ m, opts: lines[persona][m].filter((t) => !used.has(t)) })).find((x) => x.opts.length);
    if (!found) continue;
    mood = found.m;
    // Posts about this exact event beat ones that could follow any event.
    const best = found.opts.filter((t) => specific.has(t));
    const text = pick(best.length ? best : found.opts).replace(/\s+/g, " ").trim();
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
