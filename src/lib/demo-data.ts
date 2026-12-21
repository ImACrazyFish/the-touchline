import type { Article, Fixture, LeagueRow, Save, SaveEvent, SaveSnapshot } from "./types";

// Entirely fictional universe. No real clubs, players or publications.

export const DEMO_SAVE_ID = "demo-kingsbridge";
const T = "2027-12-14T09:00:00.000Z";

export const demoSave: Save = {
  id: DEMO_SAVE_ID,
  name: "The Kingsbridge Project",
  clubName: "Kingsbridge Athletic",
  clubShort: "KBA",
  clubColors: ["#1f5c3f", "#e8e4d8"],
  country: "England",
  league: "Premier Division",
  managerName: "Youri Hart",
  season: "2027/28",
  currentDate: "2027-12-14",
  reputation: "National",
  style: "Gegenpress",
  rivals: ["Calder Rovers", "Northgate United"],
  transferBudget: 38_500_000,
  wageBudget: 1_150_000,
  leaguePosition: 2,
  leagueSize: 20,
  createdAt: T,
  updatedAt: T,
  isDemo: true,
};

type Res = [date: string, opp: string, venue: "H" | "A", us: number, them: number, scorers: string[], note?: string];

// 17 league matches so far this season
const LEAGUE: Res[] = [
  ["2027-08-14", "Westmoor Town", "H", 2, 0, ["Varga 23'", "Mensah-Doyle 71'"]],
  ["2027-08-21", "Port Ellis", "A", 1, 1, ["Seixas 55'"]],
  ["2027-08-28", "Hallam City", "H", 3, 1, ["Varga 12'", "Varga 40'", "Reid 88'"]],
  ["2027-09-04", "Ravenscourt", "A", 0, 2, []],
  ["2027-09-18", "Calder Rovers", "A", 1, 2, ["Seixas 64'"], "Derby defeat. Lindqvist error for the winner."],
  ["2027-09-25", "Ashworth Wanderers", "H", 2, 2, ["Mensah-Doyle 30'", "Okafor 90+2'"]],
  ["2027-10-02", "Brennan Park", "A", 3, 0, ["Seixas 9'", "Seixas 51'", "Mensah-Doyle 77'"]],
  ["2027-10-16", "St. Aldric", "H", 1, 0, ["Reid 66'"]],
  ["2027-10-23", "Northgate United", "H", 2, 1, ["Seixas 34'", "Mensah-Doyle 82'"]],
  ["2027-10-30", "Fenwick Albion", "A", 1, 1, ["Okafor 58'"]],
  ["2027-11-06", "Lowther Forest", "H", 4, 1, ["Varga 19'", "Seixas 33'", "Seixas 47'", "Mensah-Doyle 80'"]],
  ["2027-11-20", "Corby Vale", "A", 2, 0, ["Seixas 41'", "Reid 73'"]],
  ["2027-11-27", "Marlow Heath", "H", 3, 2, ["Mensah-Doyle 15'", "Seixas 60'", "Varga 89'"]],
  ["2027-12-01", "Thornbury", "A", 1, 0, ["Seixas 77'"]],
  ["2027-12-04", "Eastgate Rangers", "H", 2, 0, ["Okafor 22'", "Mensah-Doyle 54'"]],
  ["2027-12-08", "Holloway Dock", "A", 0, 0, []],
  ["2027-12-11", "Saltmarsh United", "H", 3, 1, ["Seixas 10'", "Reid 44'", "Mensah-Doyle 68'"]],
];

function matchEvent([date, opp, venue, us, them, scorers, note]: Res, i: number): SaveEvent {
  const home = venue === "H" ? demoSave.clubName : opp;
  const away = venue === "H" ? opp : demoSave.clubName;
  const outcome = us > them ? "Beat" : us < them ? "Lost to" : "Drew with";
  const players = Array.from(new Set(scorers.map((s) => s.replace(/\s+\d.*$/, ""))));
  const isRival = demoSave.rivals.includes(opp);
  return {
    id: `demo-m${i + 1}`,
    saveId: DEMO_SAVE_ID,
    type: "match_result",
    title: `${outcome} ${opp} ${us}-${them}${venue === "A" ? " (away)" : ""}`,
    description: note,
    date,
    players,
    clubs: [opp],
    importance: isRival ? 3 : 1,
    match: {
      homeTeam: home,
      awayTeam: away,
      homeScore: venue === "H" ? us : them,
      awayScore: venue === "H" ? them : us,
      competition: demoSave.league,
      scorers,
    },
    createdAt: T,
  };
}

const storyEvents: SaveEvent[] = [
  {
    id: "demo-e1", saveId: DEMO_SAVE_ID, type: "appointment", date: "2027-06-02",
    title: "Youri Hart appointed Kingsbridge Athletic manager",
    description: "Arrives on a three-year deal with a brief to return the club to Europe.",
    players: [], clubs: [], importance: 3, createdAt: T,
  },
  {
    id: "demo-e2", saveId: DEMO_SAVE_ID, type: "signing", date: "2027-07-09",
    title: "Signed Rui Seixas from Estrela do Sul",
    description: "Club-record fee for the 24-year-old forward.",
    players: ["Rui Seixas"], clubs: ["Estrela do Sul"], importance: 3, createdAt: T,
    transfer: { player: "Rui Seixas", age: 24, position: "ST", fromClub: "Estrela do Sul", toClub: "Kingsbridge Athletic", fee: 27_000_000, contract: "5 years", status: "Completed" },
  },
  {
    id: "demo-e3", saveId: DEMO_SAVE_ID, type: "sale", date: "2027-08-30",
    title: "Sold Danny Whitlock to Ravenscourt",
    description: "Academy graduate and fan favourite departs on deadline day.",
    players: ["Danny Whitlock"], clubs: ["Ravenscourt"], importance: 2, createdAt: T,
    transfer: { player: "Danny Whitlock", age: 27, position: "CM", fromClub: "Kingsbridge Athletic", toClub: "Ravenscourt", fee: 18_000_000, status: "Completed" },
  },
  {
    id: "demo-e4", saveId: DEMO_SAVE_ID, type: "player_unhappy", date: "2027-10-05",
    title: "Mateo Varga unhappy with playing time",
    description: "Striker tells reporters he 'did not come here to sit on the bench' after losing his place to Seixas.",
    players: ["Mateo Varga", "Rui Seixas"], clubs: [], importance: 3, createdAt: T,
  },
  {
    id: "demo-e5", saveId: DEMO_SAVE_ID, type: "injury", date: "2027-11-21",
    title: "Callum Reid suffers hamstring strain",
    description: "Captain expected to miss two to three weeks.",
    players: ["Callum Reid"], clubs: [], importance: 2, createdAt: T,
  },
  {
    id: "demo-e6", saveId: DEMO_SAVE_ID, type: "transfer_rumour", date: "2027-12-12",
    title: "Northgate United monitoring Mateo Varga",
    description: "Rivals considering a January move for the unsettled striker.",
    players: ["Mateo Varga"], clubs: ["Northgate United"], importance: 2, createdAt: T,
    transfer: { player: "Mateo Varga", age: 29, position: "ST", fromClub: "Kingsbridge Athletic", toClub: "Northgate United", fee: 14_000_000, status: "Interest" },
  },
];

export const demoEvents: SaveEvent[] = [...storyEvents, ...LEAGUE.map(matchEvent)].sort((a, b) =>
  b.date.localeCompare(a.date),
);

export const demoFixtures: Fixture[] = [
  { id: "demo-f1", saveId: DEMO_SAVE_ID, date: "2027-12-18", opponent: "Ravenscourt", venue: "H", competition: "Premier Division" },
  { id: "demo-f2", saveId: DEMO_SAVE_ID, date: "2027-12-22", opponent: "Hallam City", venue: "A", competition: "League Cup QF" },
  { id: "demo-f3", saveId: DEMO_SAVE_ID, date: "2027-12-26", opponent: "Calder Rovers", venue: "H", competition: "Premier Division" },
  { id: "demo-f4", saveId: DEMO_SAVE_ID, date: "2027-12-29", opponent: "Port Ellis", venue: "H", competition: "Premier Division" },
  { id: "demo-f5", saveId: DEMO_SAVE_ID, date: "2028-01-02", opponent: "Westmoor Town", venue: "A", competition: "Premier Division" },
];

const OTHERS: [string, number, number, number, number, number][] = [
  // club, W, D, L, GF, GA  (17 played each)
  ["Ravenscourt", 12, 3, 2, 35, 14],
  ["Calder Rovers", 11, 4, 2, 31, 15],
  ["Northgate United", 10, 3, 4, 29, 19],
  ["Ashworth Wanderers", 9, 4, 4, 27, 20],
  ["Hallam City", 8, 5, 4, 26, 21],
  ["Port Ellis", 7, 6, 4, 22, 18],
  ["St. Aldric", 7, 4, 6, 21, 21],
  ["Fenwick Albion", 6, 6, 5, 23, 22],
  ["Marlow Heath", 6, 4, 7, 24, 26],
  ["Lowther Forest", 5, 6, 6, 19, 23],
  ["Eastgate Rangers", 5, 5, 7, 18, 22],
  ["Corby Vale", 5, 4, 8, 17, 24],
  ["Westmoor Town", 4, 6, 7, 16, 22],
  ["Thornbury", 4, 5, 8, 15, 23],
  ["Holloway Dock", 3, 7, 7, 14, 21],
  ["Brennan Park", 3, 5, 9, 13, 27],
  ["Saltmarsh United", 2, 6, 9, 14, 28],
  ["Westbrook Rovers", 2, 4, 11, 12, 31],
  ["Hollins Common", 1, 5, 11, 11, 33],
];

export function buildTable(save: Save, events: SaveEvent[]): LeagueRow[] {
  const ours: LeagueRow = { club: save.clubName, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 };
  for (const e of events) {
    if (e.type !== "match_result" || !e.match || e.match.competition !== save.league) continue;
    const home = e.match.homeTeam === save.clubName;
    const us = home ? e.match.homeScore : e.match.awayScore;
    const them = home ? e.match.awayScore : e.match.homeScore;
    ours.played++;
    ours.gf += us;
    ours.ga += them;
    if (us > them) ours.won++;
    else if (us === them) ours.drawn++;
    else ours.lost++;
  }
  ours.points = ours.won * 3 + ours.drawn;
  if (!save.isDemo) return [ours]; // only the demo universe ships with a full fictional league
  const rows: LeagueRow[] = OTHERS.map(([club, w, d, l, gf, ga]) => ({
    club, played: w + d + l, won: w, drawn: d, lost: l, gf, ga, points: w * 3 + d,
  }));
  return [ours, ...rows].sort((a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf);
}

export const demoArticles: Article[] = [
  {
    id: "demo-a1", saveId: DEMO_SAVE_ID, eventId: "demo-m17",
    headline: "Seixas strikes again as Kingsbridge stretch unbeaten run to twelve",
    subheadline: "Hart's pressing machine brushes aside Saltmarsh to keep pace with the leaders",
    body: [
      "Rui Seixas needed only ten minutes to remind everyone why Kingsbridge Athletic broke their transfer record for him in July. His near-post finish, his twelfth league goal of the season, set the tone for a 3-1 win over Saltmarsh United that extends Youri Hart's unbeaten league run to twelve matches.",
      "Callum Reid, back from the hamstring strain that kept him out for a fortnight, headed in a second before half-time. Kofi Mensah-Doyle added the third with a curling effort that drew a standing ovation from the Riverside End.",
      "The performance was another illustration of how quickly Hart's side have absorbed his demands. Kingsbridge won the ball back in the opposition half 14 times, their highest figure of the campaign, and Saltmarsh rarely escaped their own third.",
      "There was one sour note. Mateo Varga again started on the bench and was not introduced until the 85th minute, a decision that will do little to quieten talk of a January exit.",
    ].join("\n\n"),
    journalist: "Ellie Marston", publication: "The Touchline", publishedAt: "2027-12-11",
    category: "Match Report", tags: ["Rui Seixas", "Callum Reid", "Saltmarsh United"],
    favourite: true, saved: true, source: "demo", createdAt: T, updatedAt: T,
  },
  {
    id: "demo-a2", saveId: DEMO_SAVE_ID, eventId: "demo-e6",
    headline: "Northgate weigh up January raid for unsettled Varga",
    subheadline: "Rivals sense an opportunity as Kingsbridge striker's frustration grows",
    body: [
      "Northgate United are monitoring Mateo Varga's situation at Kingsbridge Athletic and could test their rivals' resolve with an approach in January, The Touchline understands.",
      "Varga, 29, has started only four league matches since Rui Seixas's arrival and made his feelings clear in October, telling reporters he 'did not come here to sit on the bench'. Sources close to the player say that frustration has not eased.",
      "Kingsbridge value the Argentine-born forward at around €14m. A sale to a direct rival would be a sensitive matter for supporters who still remember Danny Whitlock's deadline-day departure to Ravenscourt.",
    ].join("\n\n"),
    journalist: "Marco Bellini", publication: "Transfer Desk", publishedAt: "2027-12-12",
    category: "Transfer News", tags: ["Mateo Varga", "Northgate United", "January window"],
    favourite: false, saved: true, source: "demo", createdAt: T, updatedAt: T,
  },
  {
    id: "demo-a3", saveId: DEMO_SAVE_ID,
    headline: "From derby despair to title contenders: how Hart rebuilt Kingsbridge's belief",
    subheadline: "Three months after defeat at Calder, the numbers behind a remarkable turnaround",
    body: [
      "When Jonas Lindqvist let a tame shot squirm through his grasp at Calder Park in September, Kingsbridge Athletic had won two of their first five league games and the knives were being sharpened.",
      "Since then Youri Hart's side have lost only once in twelve matches across all competitions. The difference, according to those inside the club, was a meeting the following Monday in which Hart asked his senior players to own the pressing structure rather than simply follow it.",
      "The return fixture against Calder Rovers on Boxing Day now looms as the clearest measure yet of how far this team has come.",
    ].join("\n\n"),
    journalist: "Ellie Marston", publication: "The Touchline", publishedAt: "2027-12-09",
    category: "Analysis", tags: ["Calder Rovers", "Youri Hart", "Derby"],
    favourite: false, saved: true, source: "demo", createdAt: T, updatedAt: T,
  },
  {
    id: "demo-a4", saveId: DEMO_SAVE_ID, eventId: "demo-e5",
    headline: "Reid blow for Kingsbridge as captain limps off with hamstring strain",
    subheadline: "Skipper set for up to three weeks out during busy festive run",
    body: [
      "Kingsbridge Athletic captain Callum Reid will miss up to three weeks with a hamstring strain sustained in the 2-0 win at Corby Vale.",
      "Reid, who scored the second goal before pulling up, is the heartbeat of Hart's midfield and his absence leaves the manager short of experience heading into December.",
    ].join("\n\n"),
    journalist: "Sam Okoro", publication: "Kingsbridge Evening Post", publishedAt: "2027-11-21",
    category: "Injury Update", tags: ["Callum Reid", "Injury"],
    favourite: false, saved: true, source: "demo", createdAt: T, updatedAt: T,
  },
];

export function demoSnapshot(): SaveSnapshot {
  return {
    save: demoSave,
    events: demoEvents,
    articles: demoArticles,
    fixtures: demoFixtures,
    table: buildTable(demoSave, demoEvents),
  };
}
