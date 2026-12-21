import type { ArticleCategory, ArticleDraft } from "../types";
import type { GenerateArticleRequest } from "./prompt";

// Template-based writer used in demo mode (no OpenAI key). It uses the same
// inputs as the AI, including the save's memory, so continuity still shows.

const JOURNALISTS = ["Ellie Marston", "Sam Okoro", "Marco Bellini", "Hannah Kerr", "Tomás Ferreira", "Priya Nair"];
const PUBS = ["The Touchline", "Matchday Gazette", "Pitchside Daily", "The Terrace Review"];

function pick<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

const fmtFee = (n?: number) => (n ? `€${(n / 1_000_000).toFixed(n % 1_000_000 ? 1 : 0)}m` : "an undisclosed fee");

export function writeDemoArticle(req: GenerateArticleRequest): ArticleDraft {
  const { save, event, context } = req;
  const seed = hash(event.id + event.title) + (req.variant ?? 0) * 7;
  const club = save.clubName;
  const paras: string[] = [];
  let headline = event.title;
  let subheadline = "";
  let category: ArticleCategory = "Breaking News";

  if (event.match) {
    const m = event.match;
    const home = m.homeTeam === club;
    const us = home ? m.homeScore : m.awayScore;
    const them = home ? m.awayScore : m.homeScore;
    const opp = home ? m.awayTeam : m.homeTeam;
    // Ratings come best first, so the first of ours is our standout player.
    const lead = m.ratings?.find((p) => p.side === (home ? "home" : "away"))?.name ?? m.scorers?.[0]?.replace(/\s+(\d|\().*$/, "");
    category = "Match Report";
    if (us > them) {
      headline = pick([
        `${lead ?? club} inspires ${club} to ${us}-${them} win over ${opp}`,
        `${club} see off ${opp} to keep momentum rolling`,
        `Clinical ${club} too strong for ${opp}`,
      ], seed);
      subheadline = context.streak ? `${save.managerName}'s side are now ${context.streak}` : `${save.managerName} hails a complete performance`;
    } else if (us < them) {
      headline = pick([`${club} fall to ${us}-${them} defeat against ${opp}`, `Questions for ${save.managerName} after ${opp} setback`], seed);
      subheadline = `A frustrating afternoon raises fresh doubts about ${club}'s direction`;
    } else {
      headline = pick([`${club} held ${us}-${them} by stubborn ${opp}`, `Honours even as ${club} and ${opp} share the points`], seed);
      subheadline = `Two points dropped or one gained? ${save.managerName} weighs it up`;
    }
    paras.push(
      `${m.homeTeam} ${m.homeScore}-${m.awayScore} ${m.awayTeam} was the final score in the ${m.competition}${m.scorers?.length ? `, with goals from ${m.scorers.join(", ")}` : ""}.`,
    );
    if (m.playerOfTheMatch) {
      const potm = m.ratings?.find((p) => p.name === m.playerOfTheMatch);
      paras.push(`${m.playerOfTheMatch} was the standout performer${potm?.rating ? `, earning a match rating of ${potm.rating.toFixed(1)}` : ""}${potm?.goals ? ` and scoring ${potm.goals > 1 ? `${potm.goals} goals` : "once"}` : ""}${potm?.assists ? `${potm.goals ? " while also providing" : " and providing"} ${potm.assists > 1 ? `${potm.assists} assists` : "an assist"}` : ""}.`);
    }
    if (m.stats?.home && m.stats.away) {
      const ours = home ? m.stats.home : m.stats.away, theirs = home ? m.stats.away : m.stats.home;
      paras.push(`${club} had ${ours.possession}% of the ball and ${ours.shots} shots (${ours.onTarget} on target) to ${opp}'s ${theirs.shots}, with an expected-goals tally of ${ours.xg.toFixed(2)} against ${theirs.xg.toFixed(2)}.${ours.woodwork ? ` They also hit the woodwork ${ours.woodwork === 1 ? "once" : `${ours.woodwork} times`}.` : ""}`);
    }
    if (m.keyEvents) paras.push(m.keyEvents);
    if (m.tacticalContext) paras.push(`Tactically, ${m.tacticalContext.charAt(0).toLowerCase()}${m.tacticalContext.slice(1)}`);
    if (m.redCards?.length) paras.push(`The game turned on a red card for ${m.redCards.join(" and ")}.`);
    if (m.managerComments) paras.push(`"${m.managerComments.trim().replace(/[.!?]+$/, "")}," said ${save.managerName} afterwards.`);
  } else if (event.transfer) {
    const t = event.transfer;
    category = "Transfer News";
    const map: Record<string, string> = {
      Interest: `${t.toClub} keeping tabs on ${t.player}`,
      Bid: `${t.toClub} lodge ${fmtFee(t.fee)} bid for ${t.player}`,
      Rejected: `${t.fromClub} reject ${t.toClub} offer for ${t.player}`,
      Negotiating: `${t.toClub} in talks over ${t.player} deal`,
      Medical: `${t.player} undergoes ${t.toClub} medical`,
      Completed: t.contract === "Loan" ? `${t.player} joins ${t.toClub} on loan` : `${t.player} completes ${fmtFee(t.fee)} move to ${t.toClub}`,
      "Wants out": `${t.player} wants out of ${t.fromClub}`,
    };
    headline = map[t.status ?? "Interest"] ?? event.title;
    subheadline = `${t.age ? `The ${t.age}-year-old${t.position ? ` ${t.position}` : ""}` : t.player} ${t.status === "Completed" ? "seals his move" : "could be on the move"}${t.fee ? `, with ${fmtFee(t.fee)} the figure involved` : ""}`;
    paras.push(pick([
      `${t.player} is at the centre of a developing story involving ${t.fromClub} and ${t.toClub}, The Touchline understands.`,
      `The saga surrounding ${t.player} has taken another turn, with ${t.toClub} now firmly in the picture.`,
      `Sources close to ${t.fromClub} have confirmed the latest development in the ${t.player} story.`,
    ], seed));
    if (event.description) paras.push(event.description);
    if (t.status === "Completed") {
      const arriving = t.toClub === club;
      paras.push(arriving
        ? `${t.player}${t.position ? `, a ${t.position},` : ""} now has to prove he can make an impact under ${save.managerName}, who has been keen to strengthen the squad.`
        : `${club} will now have to cope without ${t.player}, and ${save.managerName} faces questions over how the gap will be filled.`);
    }
  } else if (event.type === "press_conference") {
    // description: `${manager} (style) on "question": "answer"`
    const m = event.description?.match(/\((\w+)\) on "([\s\S]*?)": "([\s\S]*)"$/);
    const surnameMgr = save.managerName.split(" ").at(-1);
    category = "Breaking News";
    if (m) {
      const [, style, question, answer] = m;
      const firstLine = answer.split(/(?<=[.!?])\s/)[0].replace(/[.!?]$/, "");
      const verb: Record<string, string> = {
        aggressive: "hits back", honest: "opens up", humorous: "laughs off the pressure", defensive: "defends his squad", diplomatic: "keeps his counsel",
      };
      headline = `${surnameMgr} ${verb[style] ?? "speaks"}: "${firstLine.length > 70 ? firstLine.slice(0, 67) + "..." : firstLine}"`;
      subheadline = `${club} manager faces the media${event.title.includes(" after ") ? ` ${event.title.slice(event.title.indexOf(" after "))}` : ""}`;
      paras.push(`${style === "diplomatic" ? `${save.managerName} chose his words carefully` : style === "humorous" ? `${save.managerName} was in a playful mood` : `${save.managerName} did not hold back`} when asked: "${question}"`);
      paras.push(`"${answer}" he told reporters.`);
    } else {
      subheadline = `${club} manager faces the media`;
      paras.push(`${event.title}.`);
    }
  } else {
    category = event.type === "injury" ? "Injury Update" : event.type === "trophy" || event.type === "promotion" ? "Feature" : event.type === "milestone" ? "Analysis" : "Breaking News";
    subheadline = event.description?.split(/(?<=[.!?])\s/)[0] ?? `The latest from ${club}`;
    paras.push(`${event.title}. ${event.description ?? ""}`.trim());
  }

  const callbacks = context.relevantEvents.filter((e) => e.id !== event.id).slice(0, 3).sort((a, b) => a.date.localeCompare(b.date));
  if (callbacks.length) {
    const lines = callbacks.map((e) => {
      const month = new Date(`${e.date}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long" });
      return `In ${month} the story was "${e.title}".${e.description ? ` ${e.description}` : ""}`;
    });
    paras.push(`${pick(["Context matters here.", "None of this happens in isolation.", "The backstory is hard to ignore."], seed)} ${lines.join(" ")}`);
  }
  if (context.storylines.length) paras.push(context.storylines.slice(0, 2).join(" "));
  paras.push(pick([
    `For ${save.managerName}, the next few weeks will say a great deal about where this ${save.season} campaign is heading.`,
    `Inside the club, the mood is one of quiet determination. Outside it, supporters will draw their own conclusions.`,
    `What happens next will shape the narrative around ${club} for the rest of the season.`,
  ], seed));

  return {
    headline,
    subheadline,
    body: paras.join("\n\n"),
    journalist: pick(JOURNALISTS, seed),
    publication: pick(PUBS, seed >> 2),
    category,
    tags: Array.from(new Set([...event.players, ...event.clubs])).slice(0, 5),
  };
}
