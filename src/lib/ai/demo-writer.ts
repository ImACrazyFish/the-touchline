import type { Fact } from "../stats-desk";
import { nth, num, surname } from "../stats-desk";
import type { ArticleCategory, ArticleDraft, MatchDetails, PlayerMatchLine, SaveEvent } from "../types";
import {
  arrivalStory, colourFor, departureStory, derbyLine, goalScene, goalless, injuryColour, localVoice, managerQuote, matchScene, opponentVoice,
  playerColour, playerQuote, rumourStory, seasonPlayerQuote, seasonQuote, seasonScene, seasonVoice, type Mood,
} from "./colour";
import type { GenerateArticleRequest } from "./prompt";
import { chooser, hash, type Picker } from "./story-craft";

// Template-based writer used when the AI isn't available. The facts come from the save, the life
// around them (scenes, quotes, the bar across the road) from colour.ts. A story opens with the news,
// then goes behind the scenes; the stats desk only supplies the one or two comparisons that matter.

const JOURNALISTS = ["Ellie Marston", "Sam Okoro", "Marco Bellini", "Hannah Kerr", "Tomás Ferreira", "Priya Nair"];
const PUBS = ["The Touchline", "Matchday Gazette", "Pitchside Daily", "The Terrace Review"];

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const listing = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const fmtFee = (n?: number) => (n ? `€${(n / 1_000_000).toFixed(n % 1_000_000 ? 1 : 0)}m` : null);
const rating = (r: number | null | undefined) => (r == null ? "" : r.toFixed(1));
const count = (n: number, one: string, many = `${one}s`) => `${n <= 10 ? num(n) : n} ${n === 1 ? one : many}`;

interface Scorer { name: string; goals: number; ours: boolean; sub: boolean; line?: PlayerMatchLine }

/** Our scorers and theirs, from the ratings when the save holds them, otherwise from the scorer list. */
function scorersOf(m: MatchDetails, club: string): Scorer[] {
  const ourSide = m.homeTeam === club ? "home" : "away";
  if (m.ratings?.length) {
    return m.ratings.filter((p) => p.goals > 0)
      .map((p) => ({ name: p.name, goals: p.goals, ours: p.side === ourSide, sub: p.on != null, line: p }))
      .sort((a, b) => b.goals - a.goals);
  }
  const list = (m.scorers ?? []).map((raw) => {
    const forOther = / for (.+)$/.exec(raw);
    const goals = Number(/\((\d+)\)/.exec(raw)?.[1] ?? (raw.match(/\d+'/g)?.length || 1));
    const name = raw.replace(/ for .+$/, "").replace(/\s*\(\d+\)/, "").replace(/\s+\d+(?:\+\d+)?'.*$/, "").trim();
    return { name, goals, ours: !forOther || forOther[1] === club, sub: false };
  });
  // "Seixas 33'" and "Seixas 47'" are one man with two goals.
  const byName = new Map<string, Scorer>();
  for (const x of list) {
    const key = `${x.name}|${x.ours}`;
    const seen = byName.get(key);
    if (seen) seen.goals += x.goals; else byName.set(key, x);
  }
  return [...byName.values()].sort((a, b) => b.goals - a.goals);
}

function stadiumOf(e: SaveEvent) {
  return /Played at ([^.]+)\./.exec(e.description ?? "")?.[1] ?? null;
}

function roundOf(e: SaveEvent) {
  return /(third round|fourth round|quarter-final|semi-final|final)\./.exec(e.description ?? "")?.[1] ?? null;
}

/** Later sentences of a paragraph read better with "they" than the club's name again. */
function deClub(text: string, club: string) {
  if (text.startsWith(`${club}'s `)) return `Their ${text.slice(club.length + 3)}`;
  if (text.startsWith(`${club} `)) return `They ${text.slice(club.length + 1)}`;
  return text;
}

/** Same for a player who has just been named: "He has now scored in..." */
function pronoun(text: string, name: string) {
  const sur = surname(name);
  for (const n of [name, sur]) {
    if (text.startsWith(`${n}'s `)) return `His ${text.slice(n.length + 3)}`;
    if (text.startsWith(`${n} `)) return `He ${text.slice(n.length + 1)}`;
  }
  return text;
}

const has = (facts: Fact[], kind: string) => facts.find((f) => f.kind === kind);
const forPlayer = (facts: Fact[], name: string) => facts.filter((f) => f.player === name);

// ---- Match reports ------------------------------------------------------------

function matchReport(req: GenerateArticleRequest, pick: Picker): Omit<ArticleDraft, "journalist" | "publication"> {
  const { save, event, context } = req;
  const m = event.match!;
  const club = save.clubName;
  const facts = context.facts ?? [];
  const home = m.homeTeam === club;
  const us = home ? m.homeScore : m.awayScore;
  const them = home ? m.awayScore : m.homeScore;
  const opp = home ? m.awayTeam : m.homeTeam;
  const result = us > them ? "W" : us < them ? "L" : "D";
  const side = home ? "home" : "away";
  const ours = (m.ratings ?? []).filter((p) => p.side === side);
  const theirs = (m.ratings ?? []).filter((p) => p.side !== side);
  const scorers = scorersOf(m, club);
  const ourScorers = scorers.filter((s) => s.ours);
  const theirScorers = scorers.filter((s) => !s.ours);
  const potm = m.ratings?.find((p) => p.name === m.playerOfTheMatch);
  const ourBest = ours.find((p) => p.rating != null);
  const theirBest = theirs.find((p) => p.rating != null);
  const stadium = home ? stadiumOf(event) : null;
  const round = roundOf(event);
  const isLeague = m.competition === save.league;
  const derby = save.rivals.includes(opp);
  const mgr = save.managerName;
  const mgrSurname = surname(mgr);
  const ourStats = m.stats ? (home ? m.stats.home : m.stats.away) : undefined;
  const theirStats = m.stats ? (home ? m.stats.away : m.stats.home) : undefined;

  // The protagonist: the man who decided it, or the best of ours on a bad day.
  const hero = result !== "L" ? ourScorers[0] : undefined;
  const heroName = hero?.name ?? (result !== "L" && potm?.side === side ? potm.name : undefined);

  // ---- The result in one clause.
  const score = result === "L" ? `${them}-${us}` : `${us}-${them}`;
  const comp = !isLeague && m.competition ? ` in the ${m.competition}${round ? ` ${round}` : ""}` : "";
  const resultClause =
    result === "W" ? (home ? `${club} beat ${opp} ${score}${stadium ? ` at ${stadium}` : ""}` : `${club} won ${score} at ${opp}`)
    : result === "L" ? (home ? `${club} lost ${score} at home to ${opp}` : `${club} were beaten ${score} at ${opp}`)
    : home ? `${club} were held to a ${score} draw by ${opp}${stadium ? ` at ${stadium}` : ""}` : `${club} drew ${score} at ${opp}`;

  // ---- What it means, in a trailing clause.
  const streak = has(facts, "win_streak"), ended = has(facts, "winless_ended"), unbeaten = has(facts, "unbeaten");
  const lossRun = has(facts, "loss_streak"), runOver = has(facts, "unbeaten_ended"), winless = has(facts, "winless");
  const biggest = has(facts, "biggest_win"), heaviest = has(facts, "heaviest_defeat"), revenge = has(facts, "revenge");
  const core =
    streak ? `make it ${num(streak.n!)} wins in a row`
    : ended ? `end a run of ${num(ended.n!)} matches without a win`
    : unbeaten && result !== "L" ? `stretch their unbeaten run to ${num(unbeaten.n!)} matches`
    : biggest ? `record their biggest win of the season`
    : derby && result === "W" ? `claim the derby bragging rights`
    : revenge ? `avenge their defeat in the last meeting`
    : "";
  const meaning = core ? ` to ${core}` : "";
  const lossMeaning =
    runOver ? `, ending their ${num(runOver.n!)}-match unbeaten run`
    : lossRun ? `, a ${nth(lossRun.n!)} straight defeat`
    : heaviest ? `, their heaviest defeat of the season`
    : winless ? `, extending their winless run to ${num(winless.n!)} matches`
    : "";

  // ---- Headline and intro.
  let headline: string;
  let intro: string;
  const heroSur = heroName ? surname(heroName) : null;
  if (result === "W" && !m.penalties) {
    if (hero && hero.goals >= 3) {
      headline = pick([`${heroSur} hat-trick sinks ${opp}`, `${heroSur} hits a hat-trick as ${club} beat ${opp}`]);
      intro = `${hero.name} scored a hat-trick as ${resultClause}${comp}${meaning}.`;
    } else if (hero && hero.goals === 2) {
      headline = pick([`${heroSur} double gives ${club} win over ${opp}`, `${heroSur} scores twice as ${club} beat ${opp}`, `Two-goal ${heroSur} inspires ${club}`]);
      intro = `${hero.name} scored twice as ${resultClause}${comp}${meaning}.`;
    } else if (hero && us === 1) {
      headline = pick([`${heroSur} goal enough for ${club} against ${opp}`, `${heroSur} strike earns ${club} narrow win`]);
      intro = `${hero.name}'s goal was enough for ${club} to beat ${opp} 1-0${!home ? " away from home" : stadium ? ` at ${stadium}` : ""}${comp}${core ? ` and ${core}` : ""}.`;
    } else if (streak) {
      headline = pick([`${club} make it ${num(streak.n!)} in a row against ${opp}`, `${club} win again to extend winning run to ${num(streak.n!)}`]);
      intro = `${hero ? `${hero.name} was on target as ` : ""}${resultClause}${comp}${meaning}.`;
    } else if (biggest || us - them >= 3) {
      headline = pick([`Rampant ${club} put ${num(us)} past ${opp}`, `${club} run riot against ${opp}`]);
      intro = `${hero ? `${hero.name} was among the scorers as ` : ""}${resultClause}${comp}${meaning}.`;
    } else if (derby) {
      headline = pick([`${club} take derby honours against ${opp}`, `Derby delight for ${club} as ${opp} are beaten`]);
      intro = `${hero ? `${hero.name} was on target as ` : ""}${resultClause}${comp}${meaning}.`;
    } else {
      headline = heroSur ? pick([`${heroSur} on target as ${club} beat ${opp}`, `${heroSur} leads ${club} past ${opp}`]) : `${club} see off ${opp}`;
      intro = `${hero ? `${hero.name} was on target as ` : heroName ? `${heroName} starred as ` : ""}${resultClause}${comp}${meaning}.`;
    }
  } else if (result === "L" && !m.penalties) {
    const villain = theirScorers[0];
    headline = derby ? pick([`Derby defeat for ${club} as ${opp} win ${score}`, `${opp} take derby honours against ${club}`])
      : runOver ? `${club}'s unbeaten run ends ${home ? "against" : "at"} ${opp}`
      : lossRun ? pick([`${club} slump to another defeat against ${opp}`, `Pressure grows on ${mgrSurname} after ${opp} defeat`])
      : villain && villain.goals >= 3 ? `${surname(villain.name)} hat-trick sinks ${club}`
      : villain && villain.goals >= 2 ? `${surname(villain.name)} double sinks ${club}`
      : pick([`${club} beaten by ${opp}`, `${opp} too strong for ${club}`]);
    intro = `${villain ? `${villain.name} ${villain.goals >= 3 ? "scored a hat-trick" : villain.goals === 2 ? "scored twice" : "was on target"} as ` : ""}${resultClause}${comp}${lossMeaning}.`;
  } else if (m.penalties) {
    // A level knockout tie, settled from the spot.
    const agg = /(\d+-\d+) on aggregate/.exec(event.description ?? "")?.[1];
    const level = agg ? `${agg} on aggregate (${us}-${them} on the night)` : us === 0 ? "a goalless draw" : `a ${us}-${them} draw`;
    const stage = round ? `${m.competition} ${round}` : m.competition;
    if (m.penalties === "won") {
      headline = round === "final" ? pick([`${club} win the ${m.competition} on penalties`, `Shootout glory for ${club} in the ${m.competition} final`])
        : pick([`${club} edge past ${opp} on penalties`, `${club} hold their nerve to beat ${opp} in shootout`]);
      intro = `${club} beat ${opp} on penalties after ${level} in the ${stage}${ourScorers[0] ? `, ${ourScorers[0].name} having scored in normal time` : ""}.`;
    } else if (m.penalties === "lost") {
      headline = pick([`${club} out on penalties to ${opp}`, `Shootout heartbreak for ${club} against ${opp}`]);
      intro = `${club} went out of the ${m.competition}${round ? ` at the ${round} stage` : ""}, beaten on penalties by ${opp} after ${level}.`;
    } else {
      headline = pick([`${club} and ${opp} go to penalties in the ${stage}`, `${opp} tie goes all the way to a shootout`]);
      intro = `${club} and ${opp} could not be separated in the ${stage}, ${level} taking the tie to penalties.`;
    }
  } else {
    headline = us === 0 ? pick([`${club} and ${opp} play out goalless draw`, `Stalemate between ${club} and ${opp}`])
      : derby ? `Honours even in ${club} and ${opp} derby`
      : pick([`${club} held by ${opp}`, `${club} and ${opp} share the points`]);
    const both = ourScorers[0] && theirScorers[0] ? `${ourScorers[0].name} and ${theirScorers[0].name} were on target as ` : ourScorers[0] ? `${ourScorers[0].name} scored as ` : "";
    intro = `${both}${resultClause}${comp}${unbeaten ? `, a result that keeps their unbeaten run going at ${num(unbeaten.n!)} matches` : winless ? `, leaving them without a win in ${num(winless.n!)}` : ""}.`;
  }

  const colour = colourFor(save, pick);
  const mood: Mood = m.penalties === "won" ? "good" : m.penalties === "lost" ? "bad" : m.penalties ? "mixed" : result === "W" ? "good" : result === "L" ? "bad" : "mixed";
  const lead = heroName ?? ourBest?.name ?? ourScorers[0]?.name;
  const paras: string[] = [cap(intro), matchScene(colour, mood, opp, lead)];

  // ---- Context: the season, the run, the last meeting.
  const ctx: string[] = [];
  const league = has(facts, "league_record");
  const h2h = has(facts, "h2h_last");
  if (derby) ctx.push(derbyLine(colour, opp, mood));
  if (h2h) ctx.push(revenge ? h2h.text.replace(/\.$/, `, so this was a measure of revenge.`) : h2h.text);
  else if (isLeague && league && !core && !lossMeaning) ctx.push(league.text);
  const story = context.storylines.find((s) => s.includes("title talk") || s.includes("relegation zone"));
  if (story && event.date >= (save.currentDate ?? "")) ctx.push(story.replace(/^Currently/, `${club} are currently`));
  if (ctx.length) paras.push(ctx.map((t, i) => (i ? deClub(t, club) : t)).join(" "));

  // ---- The goals, as somebody in the ground would tell them.
  const told = [ourScorers[0], theirScorers[0]].filter(Boolean).sort((a, b) => (mood === "bad" ? Number(a.ours) - Number(b.ours) : Number(b.ours) - Number(a.ours)));
  if (told.length) paras.push(told.map((x) => goalScene(colour, x.name, x.goals, x.ours)).join(" "));
  else if (us + them === 0) paras.push(goalless(colour, opp));

  // ---- How it was won or lost: one line of evidence, no more.
  if (ourStats && theirStats) {
    const dominant = ourStats.shots >= theirStats.shots + 5;
    const outplayed = theirStats.shots >= ourStats.shots + 5;
    const xgEdge = ourStats.xg - theirStats.xg;
    let s = "";
    if (result === "W" && xgEdge < -0.4) s = `It was not a victory built on control. ${opp} created the better chances, ${theirStats.xg.toFixed(1)} expected goals to ${ourStats.xg.toFixed(1)}, and ${club} had to be clinical with what came their way.`;
    else if (result === "L" && xgEdge > 0.4) s = `The scoreline was harsh on ${club}, who created chances worth ${ourStats.xg.toFixed(1)} expected goals to ${opp}'s ${theirStats.xg.toFixed(1)} but could not make them count.`;
    else if (result === "D" && Math.abs(xgEdge) > 0.6) s = xgEdge > 0 ? `${club} will feel this was two points dropped: they had ${ourStats.shots} shots to ${theirStats.shots} and an expected-goals edge of ${ourStats.xg.toFixed(1)} to ${theirStats.xg.toFixed(1)}.` : `${club} may be the happier side. ${opp} had the better of the chances, ${theirStats.xg.toFixed(1)} expected goals to ${ourStats.xg.toFixed(1)}.`;
    else if (dominant) s = `${club} were on top for long spells, out-shooting ${opp} ${ourStats.shots} to ${theirStats.shots} with ${ourStats.possession}% of the ball.`;
    else if (outplayed) s = `${opp} had the better of the play, with ${theirStats.shots} shots to ${club}'s ${ourStats.shots}${theirStats.possession > 55 ? ` and ${theirStats.possession}% possession` : ""}.`;
    else s = `It was an even contest for much of the match. ${club} had ${ourStats.possession}% of the ball and ${ourStats.shots} shots, ${num(ourStats.onTarget)} of them on target, against ${theirStats.shots} for ${opp}.`;
    paras.push(s);
  } else if (m.keyEvents && !m.ratings?.length) {
    paras.push(m.keyEvents);
  }
  if (m.tacticalContext) paras.push(`Tactically, ${m.tacticalContext.charAt(0).toLowerCase()}${m.tacticalContext.slice(1)}`);

  // ---- The standout player, with his season.
  const star = lead;
  if (star) {
    const line = ours.find((p) => p.name === star);
    const pf = forPlayer(facts, star);
    const bits: string[] = [];
    const goalBit = line?.goals ? (line.goals >= 3 ? "a hat-trick" : line.goals === 2 ? "two goals" : us === 1 && result === "W" ? "the only goal" : "a goal") : null;
    const assistBit = line?.assists ? (line.assists === 1 ? "an assist" : `${num(line.assists)} assists`) : null;
    const contribution = [goalBit, assistBit].filter(Boolean).join(" and ");
    const isPotm = m.playerOfTheMatch === star;
    const isBest = isPotm || ourBest?.name === star;
    if (line?.rating != null && !isBest && contribution) {
      bits.push(`${star} led the way with ${contribution}, and was rated ${rating(line.rating)}.`);
    } else if (line?.rating != null) {
      bits.push(isPotm
        ? `${star} was the outstanding player on the pitch, rated ${rating(line.rating)}${contribution ? `, and finished with ${contribution}` : ""}.`
        : `${star} was ${club}'s best performer, rated ${rating(line.rating)}${contribution ? `, and finished with ${contribution}` : ""}.`);
    } else if (contribution) bits.push(`${star} finished with ${contribution}.`);
    for (const f of pf.filter((f) => f.kind !== "hat_trick" && f.kind !== "player_average").slice(0, 1)) bits.push(pronoun(f.text, star));
    if (line?.on != null) bits.push(`He had come off the bench after ${line.on} minutes.`);
    if (bits.length) paras.push(bits.join(" "));
    paras.push(playerQuote(colour, star, mood));
  }
  const starPara = paras.length - (star ? 2 : 1); // before his quote

  // ---- The supporting cast.
  const others: string[] = [];
  const potmOurs = potm && potm.side === side && potm.name !== star && potm.rating != null ? potm : null;
  if (potmOurs) {
    const best = facts.find((f) => f.player === potmOurs.name && f.kind === "player_best_rating");
    const did = potmOurs.assists ? ` set up ${potmOurs.assists === 1 ? "a goal" : `${num(potmOurs.assists)} goals`} and` : "";
    others.push(`${potmOurs.name}${did} was the highest-rated player on the pitch at ${rating(potmOurs.rating)}${best ? ", his best of the season" : ""}.`);
  }
  const otherScorers = ourScorers.filter((s) => s.name !== star);
  if (otherScorers.length) others.push(`${listing(otherScorers.map((s) => `${s.name}${s.goals > 1 ? ` (${num(s.goals)})` : ""}`))} also scored for ${club}${otherScorers.some((s) => s.sub) ? `, ${otherScorers.filter((s) => s.sub).map((s) => s.name).join(" and ")} after coming on as a substitute` : ""}.`);
  const creators = ours.filter((p) => p.assists > 0 && p.name !== star && p.name !== potmOurs?.name);
  if (creators.length) others.push(`${listing(creators.map((p) => p.name))} ${creators.length === 1 ? `provided ${creators[0].assists > 1 ? `${num(creators[0].assists)} assists` : "an assist"}` : "chipped in with assists"}.`);
  if (m.redCards?.length) others.push(`${listing(m.redCards)} ${m.redCards.length === 1 ? "was" : "were"} sent off.`);
  if (m.injuries?.length) others.push(`There was a worry for ${club} as ${listing(m.injuries)} picked up ${m.injuries.length === 1 ? "an injury" : "injuries"}.`);
  // A short supporting-cast note reads better as the end of the star's paragraph.
  if (others.length) {
    const text = others.join(" ");
    if (star && text.length + paras[starPara].length < 420) paras[starPara] += ` ${text}`;
    else paras.push(text);
  }

  // ---- The other side.
  const oppBits: string[] = [];
  const unnamed = theirScorers.filter((x) => !intro.includes(x.name) && !told.includes(x));
  if (result !== "L" && unnamed.length) oppBits.push(`${listing(unnamed.map((s) => s.name))} scored for ${opp}.`);
  const oppPotm = has(facts, "opp_potm");
  if (oppPotm) oppBits.push(oppPotm.text);
  else if (theirBest && theirBest.rating != null && theirBest.rating >= 7) oppBits.push(`${theirBest.name} was the pick of the ${opp} side.`);
  oppBits.push(opponentVoice(colour, opp, mood, theirBest?.name ?? theirScorers[0]?.name));
  paras.push(oppBits.join(" "));

  // ---- The manager, the town, and whatever was already simmering.
  if (m.managerComments) paras.push(`"${m.managerComments.trim().replace(/[.!?]+$/, "")}," said ${mgr} afterwards.`);
  else paras.push(managerQuote(colour, mood, opp));
  const open = context.storylines.find((x) => x.startsWith("Unresolved since"));
  const unrest = open && /^Unresolved since (\w+): (.+?)\.?$/.exec(open);
  if (unrest && !context.recent?.includes("One matter did not go away")) paras.push(`One matter did not go away with the final whistle. It has been hanging over the club since ${unrest[1]}: ${unrest[2]}. ${mgrSurname} was asked about it again, and moved on to the next question.`);
  paras.push(localVoice(colour, mood));

  // ---- What next.
  const close =
    result === "W" ? pick([`The challenge for ${mgr} now is to keep the momentum going.`, `It was the kind of performance ${mgrSurname} will want to bottle.`, `${club} will hope this is the platform for a strong run.`])
    : result === "L" ? pick([`${mgr} will want a quick response.`, `The inquest will be short, because there is no time to dwell on it.`, `How ${club} respond will say a lot about this group.`])
    : pick([`A point apiece, and plenty for ${mgrSurname} to think about.`, `${club} will take the point and move on.`]);
  paras.push(context.next ? `${close} Next up is ${context.next}.` : close);

  const subheadline =
    streak ? `${mgr}'s side make it ${num(streak.n!)} wins in a row`
    : ended ? `A first win in ${num(ended.n! + 1)} matches lifts the mood`
    : unbeaten && result !== "L" ? `The unbeaten run now stands at ${num(unbeaten.n!)} matches`
    : runOver ? `A ${runOver.n}-match unbeaten run comes to an end`
    : lossRun ? `${num(lossRun.n!).replace(/^./, (c) => c.toUpperCase())} defeats in a row and questions for ${mgrSurname}`
    : derby ? (result === "W" ? "Bragging rights stay with the home supporters" : result === "L" ? "A painful afternoon for the travelling and home faithful alike" : "Neither side can claim the bragging rights")
    : result === "W" ? `${mgrSurname}'s side get the job done against ${opp}`
    : result === "L" ? `${opp} leave ${club} with plenty to think about`
    : `A point apiece, and questions on both sides`;

  return { headline, subheadline, body: paras.join("\n\n"), category: "Match Report", tags: Array.from(new Set([...(star ? [star] : []), ...event.players, opp])).slice(0, 5) };
}

// ---- Transfers ----------------------------------------------------------------

function transferStory(req: GenerateArticleRequest, pick: Picker): Omit<ArticleDraft, "journalist" | "publication"> {
  const { save, event, context } = req;
  const t = event.transfer!;
  const club = save.clubName;
  const facts = context.facts ?? [];
  const arriving = t.toClub === club;
  const loan = t.contract === "Loan";
  const fee = fmtFee(t.fee);
  const who = [t.age ? `${t.age}-year-old` : null, t.position ?? null].filter(Boolean).join(" ");
  const value = /market value is (.+?)\.(?:\s|$)/.exec(event.description ?? "")?.[1];
  const sur = surname(t.player);
  const colour = colourFor(save, pick);
  const paras: string[] = [];
  let headline: string, subheadline: string;

  if (t.status === "Completed") {
    if (arriving) {
      headline = loan ? `${club} bring in ${t.player} on loan from ${t.fromClub}` : fee ? `${club} sign ${t.player} from ${t.fromClub} for ${fee}` : pick([`${club} complete signing of ${t.player}`, `${t.player} joins ${club} from ${t.fromClub}`]);
      subheadline = `${who ? `The ${who}` : sur} is ${save.managerName}'s latest addition`;
      paras.push(`${club} have ${loan ? "signed" : "completed the signing of"} ${who ? `${who} ` : ""}${t.player} from ${t.fromClub}${loan ? " on loan" : fee ? ` for ${fee}` : " for an undisclosed fee"}.`);
    } else {
      headline = loan ? `${t.player} leaves ${club} on loan to ${t.toClub}` : fee ? `${t.player} completes ${fee} move to ${t.toClub}` : pick([`${t.player} leaves ${club} for ${t.toClub}`, `${club} sell ${t.player} to ${t.toClub}`]);
      subheadline = loan ? `${sur} heads out for regular football` : `${save.managerName} has a gap to fill`;
      paras.push(`${t.player} has left ${club} to join ${t.toClub}${loan ? " on loan" : fee ? ` in a deal worth ${fee}` : ", with the fee undisclosed"}.`);
    }
    const [scene, quote, tail] = arriving ? arrivalStory(colour, t.player, t.fromClub, loan) : departureStory(colour, t.player, t.toClub, loan);
    paras.push(scene, quote);
    const profile: string[] = [];
    if (value) profile.push(`${sur} is valued at around €${value}${arriving ? ", which gives an idea of the level the club are now shopping at" : ""}.`);
    const count = has(facts, arriving ? "arrival_count" : "departure_count");
    if (count) profile.push(count.text);
    if (profile.length) paras.push(profile.map((x, i) => (i ? pronoun(x, t.player) : x)).join(" "));
    const season = has(facts, "player_season");
    if (arriving) {
      paras.push(`${t.position ? `As a ${t.position}, ${sur}` : sur} gives ${save.managerName} another option in a squad that ${save.style ? `plays ${save.style.toLowerCase()} football` : "is still being shaped"}.`);
    } else if (season) {
      paras.push(`${pronoun(season.text, t.player).replace(" has made ", " made ")} ${club} will have to replace that contribution.`);
    } else {
      paras.push(`${club} will now have to cope without him, and ${save.managerName} faces questions over how the gap is filled.`);
    }
    paras.push(tail);
  } else {
    // Bids, talks, interest.
    const buyer = t.toClub, seller = t.fromClub;
    const ours = seller === club;
    headline = t.status === "Bid" ? `${buyer} make ${fee ? `${fee} ` : ""}bid for ${t.player}` : t.status === "Negotiating" ? `${buyer} in talks over ${t.player}` : t.status === "Rejected" ? `${seller} reject ${buyer} offer for ${t.player}` : `${buyer} monitoring ${t.player}`;
    subheadline = ours ? `${club} face a fight to keep ${sur}` : `${club} move for ${sur}`;
    paras.push(pick([
      `${buyer} have ${t.status === "Bid" ? `made a ${fee ? `${fee} ` : ""}bid for` : t.status === "Negotiating" ? "opened talks over" : "registered an interest in"} ${seller}'s ${t.player}, The Touchline understands.`,
      `${t.player} is the subject of ${t.status === "Bid" ? `a ${fee ? `${fee} ` : ""}bid` : "serious interest"} from ${buyer}, sources close to ${seller} have confirmed.`,
    ]));
    const [scene, voice, tail] = rumourStory(colour, t.player, buyer, seller, ours);
    paras.push(scene);
    const season = has(facts, "player_season");
    if (season) paras.push(`${season.text} ${ours ? `Losing him would leave a hole in ${save.managerName}'s plans.` : "That is the kind of output that has caught the eye."}`);
    else if (event.description) paras.push(event.description);
    paras.push(voice, tail);
    paras.push(ours ? `Whether ${club} are willing to sell, and at what price, will decide how quickly this moves.` : `Whether ${seller} are willing to do business is the next question.`);
  }

  if (event.description && t.status === "Completed" && !/Fee undisclosed|market value/.test(event.description)) paras.push(event.description);
  const callback = context.relevantEvents.find((e) => e.id !== event.id && e.players.includes(t.player));
  if (callback) paras.push(`It is not the first time ${sur} has been in the headlines: in ${new Date(`${callback.date}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long" })} the headline was "${callback.title}".`);
  if (context.next) paras.push(`${club}'s next match is ${context.next}.`);
  return { headline, subheadline, body: paras.join("\n\n"), category: "Transfer News", tags: [t.player, t.fromClub, t.toClub].filter((x, i, a) => a.indexOf(x) === i) };
}

// ---- Injuries -------------------------------------------------------------------

function injuryStory(req: GenerateArticleRequest, pick: Picker): Omit<ArticleDraft, "journalist" | "publication"> {
  const { save, event, context } = req;
  const facts = context.facts ?? [];
  const player = event.players[0] ?? "A first-team player";
  const sur = surname(player);
  const club = save.clubName;
  const severity = /has (a slight|a minor|a moderate|a serious|an) injury/.exec(event.description ?? "")?.[1]?.replace(/^an?\s?/, "") || "";
  const kind = /\(([^)]+)\)/.exec(event.description ?? "")?.[1];
  const where = /in training/.test(event.title) ? " in training" : /during a match/.test(event.title) ? " during a match" : "";
  const serious = severity === "serious";
  const headline = serious ? pick([`Blow for ${club} as ${sur} suffers serious injury`, `${club} sweat on ${sur} after serious injury`]) : pick([`${club} without ${sur} after ${kind ?? "injury"}`, `Injury setback for ${club}'s ${sur}`]);
  const subheadline = serious ? `${save.managerName} faces a spell without one of his players` : `${sur} is set for a spell on the sidelines`;
  const paras = [`${club} will be without ${player} after he suffered ${kind ? `a ${kind}${/strain|tear|torn|fracture|break|sprain|injur|bruis|knock|rupture|damage/i.test(kind) ? "" : " injury"}` : "an injury"}${where}${severity ? `, an injury described as ${severity}` : ""}.`];
  const [scene, quote, tail] = injuryColour(colourFor(save, pick), player, serious);
  paras.push(scene, quote);
  const season = has(facts, "player_season");
  if (season) paras.push(`${pronoun(season.text, player)} ${serious ? "His absence will be felt." : "The hope is that he is back sooner rather than later."}`);
  const count = has(facts, "injury_count");
  if (count) paras.push(`${count.text} ${save.managerName}'s squad is being tested.`);
  paras.push(tail);
  if (context.next) paras.push(`Next up for ${club} is ${context.next}${serious ? `, and ${sur} will play no part` : `, which may come too soon for ${sur}`}.`);
  return { headline, subheadline, body: paras.join("\n\n"), category: "Injury Update", tags: [player, club] };
}

// ---- Season round-up --------------------------------------------------------------

function roundUp(req: GenerateArticleRequest, pick: Picker): Omit<ArticleDraft, "journalist" | "publication"> {
  const { save, event, context } = req;
  const facts = context.facts ?? [];
  const club = save.clubName;
  const d = event.description ?? "";
  const position = /are (\d+\w\w) of (\d+) in the ([^.]+?) with (\d+) points? from (\d+) match/.exec(d);
  const scorers = /Top scorers: ([^.]+)\./.exec(d)?.[1];
  const creators = /Most assists: ([^.]+)\./.exec(d)?.[1];
  const top = scorers?.split(", ")[0];
  const paras: string[] = [];
  const pos = position ? Number(position[1].replace(/\D/g, "")) : save.leaguePosition;
  const verdict = pos <= 2 ? "a title challenge" : pos <= Math.ceil(save.leagueSize / 3) ? "a season of real promise" : pos >= save.leagueSize - 2 ? "a fight for survival" : "a season still searching for direction";
  paras.push(position
    ? `${club} are ${position[1]} in the ${position[3]} after ${position[5]} matches, with ${position[4]} points, and under ${save.managerName} this is shaping up as ${verdict}.`
    : `${club}'s season under ${save.managerName} is shaping up as ${verdict}.`);
  const colour = colourFor(save, pick);
  const mood: Mood = pos <= Math.ceil(save.leagueSize / 3) ? "good" : pos >= save.leagueSize - 2 ? "bad" : "mixed";
  paras.push(seasonScene(colour, mood));
  const rec = has(facts, "season_record");
  const recBits = [rec?.text, has(facts, "season_venue")?.text].filter(Boolean);
  if (recBits.length) paras.push(recBits.join(" "));
  const best = [has(facts, "season_best_win")?.text, has(facts, "season_worst_defeat")?.text].filter(Boolean);
  if (best.length) paras.push(best.join(" "));
  if (scorers) paras.push(`The goals have come mainly from ${top?.replace(/ (\d+)$/, " ($1)")}${scorers.split(", ").length > 1 ? `, with ${listing(scorers.split(", ").slice(1).map((s) => s.replace(/ (\d+)$/, " ($1)")))} behind him` : ""}.${creators ? ` The chief creators: ${listing(creators.split(", ").map((s) => s.replace(/ (\d+)$/, " ($1)")))}.` : ""}`);
  if (top) paras.push(seasonPlayerQuote(colour, top.replace(/ \d+$/, ""), mood));
  paras.push(seasonQuote(colour, mood));
  for (const s of context.storylines.slice(0, 1)) paras.push(s);
  paras.push(seasonVoice(colour, mood));
  if (context.next) paras.push(`Next up is ${context.next}.`);
  return {
    headline: pos <= 2 ? `${club} in the hunt: the season so far` : pos >= save.leagueSize - 2 ? `${club} in a fight: the season so far` : `${club}'s season so far: ${position?.[1] ?? "a work in progress"}`,
    subheadline: `Where ${save.managerName}'s side stand, who is delivering and what is being said behind closed doors`,
    body: paras.join("\n\n"),
    category: "Analysis",
    tags: [club, ...(top ? [top.replace(/ \d+$/, "")] : [])],
  };
}

// ---- Everything else ----------------------------------------------------------------

function pressStory(req: GenerateArticleRequest): Omit<ArticleDraft, "journalist" | "publication"> {
  const { save, event } = req;
  const club = save.clubName;
  // description: `${manager} (style) on "question": "answer"`
  const m = event.description?.match(/\((\w+)\) on "([\s\S]*?)": "([\s\S]*)"$/);
  const mgrSur = surname(save.managerName);
  if (!m) return { headline: event.title, subheadline: `${club} manager faces the media`, body: `${event.title}.`, category: "Breaking News", tags: [club] };
  const [, style, question, answer] = m;
  const firstLine = answer.split(/(?<=[.!?])\s/)[0].replace(/[.!?]$/, "");
  const verb: Record<string, string> = { aggressive: "hits back", honest: "opens up", humorous: "laughs off the pressure", defensive: "defends his squad", diplomatic: "keeps his counsel" };
  return {
    headline: `${mgrSur} ${verb[style] ?? "speaks"}: "${firstLine.length > 70 ? firstLine.slice(0, 67) + "..." : firstLine}"`,
    subheadline: `${club} manager faces the media`,
    body: [`${save.managerName} was asked: "${question}"`, `"${answer}" he told reporters.`].join("\n\n"),
    category: "Breaking News",
    tags: [club, ...event.players],
  };
}

function genericStory(req: GenerateArticleRequest, pick: Picker): Omit<ArticleDraft, "journalist" | "publication"> {
  const { save, event, context } = req;
  const category: ArticleCategory = event.type === "trophy" || event.type === "promotion" ? "Feature" : event.type === "milestone" ? "Analysis" : event.type === "appointment" ? "Club Statement" : "Breaking News";
  const paras = [`${event.title}.${event.description ? ` ${event.description}` : ""}`];
  const colour = colourFor(save, pick);
  const mood: Mood = ["trophy", "promotion", "milestone", "appointment", "signing"].includes(event.type) ? "good"
    : ["knocked_out", "relegation", "injury", "manager_sacked", "dressing_room", "player_unhappy", "contract_dispute", "sale"].includes(event.type) ? "bad" : "mixed";
  if (event.type !== "appointment" && event.type !== "manager_sacked") paras.push(seasonScene(colour, mood));
  const facts = (context.facts ?? []).map((f) => f.text);
  if (facts.length) paras.push(facts.slice(0, 2).join(" "));
  if (event.type !== "manager_sacked") paras.push(event.type === "appointment" ? `"I didn't come here for the view," said ${save.managerName}. "I came because people told me it couldn't be done."` : seasonQuote(colour, mood));
  const line = context.storylines.find((x) => !/^(Previous meeting|Previously|Unresolved)|title talk/.test(x));
  if (line) paras.push(line);
  paras.push(event.type === "appointment" ? seasonVoice(colour, "mixed") : seasonVoice(colour, mood));
  if (context.next) paras.push(`Next up for ${save.clubName} is ${context.next}.`);
  return { headline: event.title, subheadline: event.description?.split(/(?<=[.!?])\s/)[0] ?? `The latest from ${save.clubName}`, body: paras.join("\n\n"), category, tags: Array.from(new Set([...event.players, ...event.clubs])).slice(0, 5) };
}

// ---- Features on headline moments ------------------------------------------------------

type Draft = Omit<ArticleDraft, "journalist" | "publication">;

function matchFeature(req: GenerateArticleRequest, pick: Picker): Draft {
  const { save, event, context, special } = req;
  const m = event.match!;
  const club = save.clubName;
  const facts = context.facts ?? [];
  const home = m.homeTeam === club;
  const us = home ? m.homeScore : m.awayScore;
  const them = home ? m.awayScore : m.homeScore;
  const opp = home ? m.awayTeam : m.homeTeam;
  const side = home ? "home" : "away";
  const mgr = save.managerName, mgrSur = surname(mgr);
  const ours = (m.ratings ?? []).filter((p) => p.side === side && p.rating != null);
  const scorers = scorersOf(m, club).filter((s) => s.ours);
  const hero = scorers[0]?.name ?? ours[0]?.name;
  const ourStats = m.stats ? (home ? m.stats.home : m.stats.away) : undefined;
  const theirStats = m.stats ? (home ? m.stats.away : m.stats.home) : undefined;
  const upset = special?.kind === "upset";
  const colour = colourFor(save, pick);
  const paras: string[] = [];

  let headline: string, subheadline: string;
  if (upset) {
    headline = pick([`Giant-killers: ${club} stun ${opp}`, `${club} pull off the shock of the season against ${opp}`, `Nobody saw this coming: ${club} topple ${opp}`]);
    subheadline = `How ${mgrSur}'s side beat the odds, and why it might matter for more than three points`;
    paras.push(`On paper, it should not have happened. ${special!.note.replace(/^A shock result: /, "")}`);
    paras.push(`${club} won ${us}-${them}${home ? " in front of their own supporters" : ` away at ${opp}`}, and the manner of it will travel.${hero ? ` ${hero} was the man who made it happen.` : ""}`);
  } else {
    headline = pick([`How ${club} took ${opp} apart`, `Ruthless ${club} show their teeth in ${us}-${them} rout`, `Inside ${club}'s ${us}-${them} demolition of ${opp}`]);
    subheadline = `A ${us}-${them} scoreline that says something about where ${mgrSur}'s side are heading`;
    const biggest = has(facts, "biggest_win");
    paras.push(`Some wins are about three points. ${club}'s ${us}-${them} victory over ${opp} felt like a statement.${biggest ? ` It was their biggest win of the season.` : ""}`);
  }

  if (ourStats && theirStats) {
    if (upset && ourStats.possession < 45) paras.push(`They did it without the ball. ${opp} had ${theirStats.possession}% of possession, but ${club} were sharper where it mattered, with ${ourStats.onTarget} shots on target to ${theirStats.onTarget} and ${ourStats.xg.toFixed(1)} expected goals to ${theirStats.xg.toFixed(1)}.`);
    else if (upset) paras.push(`Nor was it a smash-and-grab. ${club} had ${ourStats.possession}% of the ball and ${ourStats.shots} shots to ${theirStats.shots}, and the expected-goals count, ${ourStats.xg.toFixed(1)} to ${theirStats.xg.toFixed(1)}, backs up the scoreline.`);
    else paras.push(`The numbers tell the story of a one-sided afternoon: ${ourStats.shots} shots to ${theirStats.shots}, ${num(ourStats.clearCut)} clear-cut chances and ${ourStats.xg.toFixed(1)} expected goals against ${theirStats.xg.toFixed(1)}.${ourStats.possession >= 55 ? ` ${club} also had ${ourStats.possession}% of the ball.` : ""}`);
  }

  paras.push(seasonScene(colour, "good"));
  if (scorers[0]) paras.push(goalScene(colour, scorers[0].name, scorers[0].goals, true));
  if (hero) paras.push(playerQuote(colour, hero, "good"));

  const bits: string[] = [];
  if (scorers.length) bits.push(`${us === 1 ? "The goal" : "The goals"} came from ${listing(scorers.map((s) => `${s.name}${s.goals > 1 ? ` (${num(s.goals)})` : ""}`))}.`);
  for (const f of facts.filter((f) => f.player && (f.kind === "player_tally" || f.kind === "player_scoring_run" || f.kind === "hat_trick")).slice(0, 1)) bits.push(f.text);
  if (bits.length) paras.push(bits.join(" "));

  const season = ["win_streak", "winless_ended", "unbeaten", "most_goals", "clean_sheet_first", "league_record", "h2h_record"].map((k) => has(facts, k)?.text).filter(Boolean) as string[];
  if (season.length) paras.push(season.slice(0, 1).map((t, i) => (i ? deClub(t, club) : t)).join(" "));

  paras.push(opponentVoice(colour, opp, "good"), managerQuote(colour, "good", opp), localVoice(colour, "good"));
  paras.push(upset
    ? `The question now is whether this is a one-off or a turning point. ${mgr} will want his players to carry this belief into what comes next.`
    : `Big wins can flatter, and ${mgr} will know the real test is backing it up. For now, ${club} can enjoy it.`);
  if (context.next) paras.push(`Next up is ${context.next}.`);
  return { headline, subheadline, body: paras.join("\n\n"), category: "Feature", tags: Array.from(new Set([opp, ...(hero ? [hero] : []), ...event.players])).slice(0, 5) };
}

/** Top scorers from the latest "season so far" round-up in the history, if there is one. */
function seasonScorers(context: GenerateArticleRequest["context"]) {
  const snap = [...context.relevantEvents].filter((e) => e.title.startsWith("Season so far")).sort((a, b) => b.date.localeCompare(a.date))[0];
  return /Top scorers: ([^.]+)\./.exec(snap?.description ?? "")?.[1]?.split(", ").map((s) => s.replace(/ (\d+)$/, " ($1)"));
}

function seasonFeature(req: GenerateArticleRequest, pick: Picker): Draft {
  const { save, event, context } = req;
  const club = save.clubName, mgr = save.managerName;
  const facts = context.facts ?? [];
  const title = event.type === "trophy" && /champions/.test(event.title);
  const cup = event.type === "trophy" && !title;
  const down = event.type === "relegation";
  const comp = cup ? event.title.replace(`${club} win the `, "") : save.league;
  const scorers = seasonScorers(context);
  const colour = colourFor(save, pick);
  const mood: Mood = down ? "bad" : "good";
  const paras: string[] = [];
  let headline: string, subheadline: string;

  if (title) {
    headline = pick([`Champions: ${club} are kings of the ${save.league}`, `${club} crowned ${save.league} champions`, `The title is ${club}'s`]);
    subheadline = `${mgr}'s side have done it, and they have earned every point`;
    paras.push(event.description ?? `${club} are champions.`);
  } else if (down) {
    headline = pick([`${club} relegated from the ${save.league}`, `The drop is confirmed for ${club}`]);
    subheadline = `A hard season ends in the worst way, and the questions start now`;
    paras.push(`It is confirmed: ${club} are going down. ${event.description ?? ""}`.trim());
  } else {
    headline = pick([`Cup glory: ${club} win the ${comp}`, `${club} lift the ${comp}`]);
    subheadline = `Silverware for ${mgr} and a day the supporters will not forget`;
    paras.push(`${club} have won the ${comp}. ${event.description?.replace(/ Scorers: .*$/, "") ?? ""}`.trim());
    const goals = /Scorers: (.+)\.$/.exec(event.description ?? "")?.[1];
    if (goals) paras.push(`The goals in the final came from ${listing(goals.split(", "))}${event.players[0] ? `, and ${surname(event.players[0])} will be the name on every supporter's lips` : ""}.`);
    const road = context.relevantEvents.filter((e) => e.match?.competition === comp && e.id !== event.id).sort((a, b) => a.date.localeCompare(b.date));
    if (road.length) paras.push(`The road to the final: ${road.map((e) => e.title.replace(/^Beat /, "beat ").replace(/^Drew with /, "drew with ").replace(/^Lost to /, "lost to ")).join(", ")}.`);
  }

  paras.push(localVoice(colour, mood), seasonQuote(colour, mood), seasonScene(colour, mood));
  const record = [has(facts, "season_record")?.text].filter(Boolean) as string[];
  if (record.length) paras.push(record.join(" "));
  const extremes = [has(facts, "season_best_win")?.text, has(facts, "season_worst_defeat")?.text].filter(Boolean) as string[];
  if (extremes.length) paras.push(extremes.join(" "));
  if (scorers?.length) paras.push(down
    ? `${scorers[0]} was the leading scorer, but there was too little support around him${scorers.length > 1 ? `: ${listing(scorers.slice(1))} were next` : ""}.`
    : `The goals came above all from ${scorers[0]}${scorers.length > 1 ? `, with ${listing(scorers.slice(1))} behind him` : ""}.`);
  if (event.players[0]) paras.push(seasonPlayerQuote(colour, event.players[0], mood));
  const story = context.storylines.find((s) => !/title talk|relegation zone|in a row|unbeaten|without a win|Previous meeting|Unresolved/.test(s));
  if (story) paras.push(story);
  paras.push(title
    ? `For ${mgr}, this is the high point so far. The challenge now is to build on it rather than live on it.`
    : down ? `For ${mgr}, the summer will be about rebuilding trust as much as rebuilding the squad.`
    : `Cups make memories. This one will be part of ${club}'s story for a long time.`);
  return { headline, subheadline, body: paras.join("\n\n"), category: "Feature", tags: [club, ...(cup ? [comp] : [save.league]), ...event.players].slice(0, 5) };
}

// ---- Form analysis over a period ---------------------------------------------------------

function periodAnalysis(req: GenerateArticleRequest, pick: Picker): Draft {
  const { save, period: p } = req;
  const r = p!;
  const club = save.clubName, mgrSur = surname(save.managerName);
  const ppg = r.played ? r.points / r.played : 0;
  const prevPpg = r.previous?.played ? r.previous.points / r.previous.played : null;
  const span = r.months === 1 ? "month" : "three months";
  const paras: string[] = [];

  if (!r.played) {
    return {
      headline: `${club}: a quiet ${span}`,
      subheadline: "No matches to judge, but plenty happening off the pitch",
      body: [`${club} have not played a match in ${r.label}.`, r.signings.length ? `Arrivals: ${listing(r.signings)}.` : "", r.departures.length ? `Departures: ${listing(r.departures)}.` : ""].filter(Boolean).join("\n\n"),
      category: "Analysis", tags: [club],
    };
  }

  const verdict = ppg >= 2.3 ? "flying" : ppg >= 1.7 ? "in good shape" : ppg >= 1.1 ? "stuck in neutral" : "in trouble";
  const trend = prevPpg == null ? null : ppg - prevPpg >= 0.4 ? "up" : prevPpg - ppg >= 0.4 ? "down" : "flat";
  const headline = trend === "up" ? pick([`${club} are ${verdict}, and the trend is upwards`, `The ${span} that changed ${club}'s season`])
    : trend === "down" ? pick([`${club}'s form has dipped: what has gone wrong?`, `Warning signs for ${club} after a poor ${span}`])
    : pick([`${club} over the last ${span}: ${verdict}`, `Form guide: ${club} are ${verdict}`]);
  const subheadline = `${cap(count(r.won, "win"))}, ${count(r.drawn, "draw")} and ${count(r.lost, "defeat")} from ${r.played} matches: what the numbers say about ${mgrSur}'s side`;

  paras.push(`${club} are ${verdict}. Across ${r.label} they have taken ${r.points} points from a possible ${r.played * 3}, ${ppg.toFixed(2)} a game, with ${count(r.won, "win")}, ${count(r.drawn, "draw")} and ${count(r.lost, "defeat")}.`);
  if (r.previous && prevPpg != null) {
    paras.push(trend === "up"
      ? `That is a clear step up. In the ${span} before, they managed ${prevPpg.toFixed(2)} points a game, scoring ${r.previous.gf} and conceding ${r.previous.ga}, against ${r.gf} and ${r.ga} now.`
      : trend === "down"
        ? `That is a drop. In the ${span} before, they were collecting ${prevPpg.toFixed(2)} points a game, scoring ${r.previous.gf} and conceding ${r.previous.ga}; now it is ${r.gf} scored and ${r.ga} conceded.`
        : `That is roughly where they were in the ${span} before (${prevPpg.toFixed(2)} points a game), so this is a team holding its level rather than changing it.`);
  }
  const colour = colourFor(save, pick);
  const mood: Mood = ppg >= 1.7 ? "good" : ppg >= 1.1 ? "mixed" : "bad";
  paras.push(seasonScene(colour, mood));
  const goalsPer = r.gf / r.played, againstPer = r.ga / r.played;
  paras.push(`${goalsPer >= 2 ? "The attack has been the engine" : goalsPer < 1 ? "Goals have been the problem" : "The attack has been steady rather than spectacular"}: ${r.gf} in ${r.played} matches. ${againstPer <= 0.8 ? `At the back they have been mean, conceding ${r.ga} and keeping ${num(r.cleanSheets)} clean ${r.cleanSheets === 1 ? "sheet" : "sheets"}.` : againstPer >= 1.6 ? `The defence has leaked, with ${r.ga} conceded and only ${num(r.cleanSheets)} clean ${r.cleanSheets === 1 ? "sheet" : "sheets"}.` : `They have conceded ${r.ga}, with ${num(r.cleanSheets)} clean ${r.cleanSheets === 1 ? "sheet" : "sheets"}.`}`);
  const highs = [r.best ? `The high point was a ${r.best}.` : "", r.worst ? `The low point, a ${r.worst}.` : ""].filter(Boolean);
  if (highs.length) paras.push(highs.join(" "));

  const scorers = r.players.filter((x) => x.goals > 0).slice(0, 3);
  const rated = r.players.filter((x) => x.avg != null && x.apps >= Math.min(2, r.played)).sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0));
  const people: string[] = [];
  if (scorers.length) people.push(`${scorers[0].name} has led the way with ${scorers[0].goals} ${scorers[0].goals === 1 ? "goal" : "goals"}${scorers.length > 1 ? `, ahead of ${listing(scorers.slice(1).map((x) => `${x.name} (${x.goals})`))}` : ""}.`);
  if (rated[0]) people.push(`On consistency, ${rated[0].name} stands out with an average rating of ${rated[0].avg!.toFixed(2)} across ${num(rated[0].apps)} ${rated[0].apps === 1 ? "game" : "games"}.`);
  if (rated.length >= 4) people.push(`At the other end, ${rated.at(-1)!.name} (${rated.at(-1)!.avg!.toFixed(2)}) has struggled to reach his usual level.`);
  if (people.length) paras.push(people.join(" "));
  if (scorers[0]) paras.push(seasonPlayerQuote(colour, scorers[0].name, mood));

  const squad: string[] = [];
  if (r.signings.length) squad.push(`${listing(r.signings)} ${r.signings.length === 1 ? "has" : "have"} arrived`);
  if (r.departures.length) squad.push(`${listing(r.departures)} ${r.departures.length === 1 ? "has" : "have"} left`);
  if (r.injuries.length) squad.push(`${listing(r.injuries)} ${r.injuries.length === 1 ? "has" : "have"} been injured`);
  if (squad.length) paras.push(`The squad has not stood still: ${squad.join(", ")}.`);
  paras.push(seasonQuote(colour, mood), seasonVoice(colour, mood));
  if (r.position) paras.push(`Where does that leave them? ${cap(r.position)}.`);
  paras.push(ppg >= 1.7
    ? `The task for ${mgrSur} is to keep this going. Form like this wins things if it lasts.`
    : `The task for ${mgrSur} is to find a response, and quickly. ${r.form ? `The last results read ${r.form.split("").join("-")}.` : ""}`.trim());
  return { headline, subheadline, body: paras.join("\n\n"), category: "Analysis", tags: [club, ...scorers.slice(0, 2).map((x) => x.name)] };
}

// ---- Player features ----------------------------------------------------------------------

function playerFeature(req: GenerateArticleRequest, pick: Picker): Draft {
  const { save, player, context } = req;
  const p = player!;
  const sur = surname(p.name);
  const [detail, manager, own] = playerColour(colourFor(save, pick), p.name);
  // His story in facts, with the man himself in between.
  const half = Math.ceil(p.story.length / 2);
  const body = [...p.story.slice(0, 1), detail, ...p.story.slice(1, half), manager, ...p.story.slice(Math.max(1, half)), own, ...(context.next ? [`Next up for ${save.clubName} is ${context.next}.`] : [])];
  return {
    headline: pick([`${p.name}: the story so far at ${save.clubName}`, `Inside ${sur}'s time at ${save.clubName}`, `${sur} in focus: the matches that shaped him`]),
    subheadline: `The turning points and the stubborn streak behind ${sur}'s career under ${save.managerName}`,
    body: body.join("\n\n"),
    category: "Feature",
    tags: [p.name, save.clubName],
  };
}

export function writeDemoArticle(req: GenerateArticleRequest): ArticleDraft {
  const { event } = req;
  const seed = hash(event.id + event.title) + (req.variant ?? 0) * 7919;
  // Quotes that earlier stories already used are passed over.
  const pick = chooser(seed, req.context.recent);
  const draft =
    req.player ? playerFeature(req, pick)
    : req.period ? periodAnalysis(req, pick)
    : req.special && event.match && (req.special.kind === "big_win" || req.special.kind === "upset") ? matchFeature(req, pick)
    : event.type === "trophy" || event.type === "relegation" ? seasonFeature(req, pick)
    : event.match ? matchReport(req, pick)
    : event.transfer ? transferStory(req, pick)
    : event.type === "injury" ? injuryStory(req, pick)
    : event.type === "milestone" && event.title.startsWith("Season so far") ? roundUp(req, pick)
    : event.type === "press_conference" ? pressStory(req)
    : genericStory(req, pick);
  return { ...draft, journalist: pick(JOURNALISTS), publication: pick(PUBS) };
}

