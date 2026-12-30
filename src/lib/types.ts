// Core domain model for THE TOUCHLINE.
// Every feature reads from and writes to the same per-save event history.

export type ID = string;

export type FootballStyle =
  | "Possession"
  | "Gegenpress"
  | "Counter-attacking"
  | "Direct"
  | "Wing play"
  | "Defensive solidity";

export type ClubReputation = "Local" | "Regional" | "National" | "Continental" | "World-class";

export interface Save {
  id: ID;
  name: string;
  clubName: string;
  clubShort: string; // 3-letter code used on crests and tables
  clubColors: [string, string]; // primary, secondary (hex)
  country: string;
  league: string;
  managerName: string;
  season: string; // e.g. "2027/28"
  currentDate: string; // in-game date, ISO yyyy-mm-dd
  reputation: ClubReputation;
  style: FootballStyle;
  rivals: string[];
  transferBudget: number; // in euros
  wageBudget: number; // per week, euros
  leaguePosition: number;
  leagueSize: number;
  /** FM's rivalry levels for the rivals list, from the .fm import (strongest first). */
  rivalDetails?: { name: string; level: number; intensity: number }[];
  leagueTable?: LeagueRow[]; // the real table, when the save was imported from a .fm file
  competitions?: SaveCompetition[]; // every competition of the current season, from the .fm import
  importedFrom?: { game: string; build: string; importedAt: string; clubUid?: number; managerName?: string; tactic?: { name: string; style: string; mentality: string | null }; humans?: { clubUid: number; clubName: string; managerName?: string | null }[]; squad?: SquadPlayer[] }; // last .fm import: humans = every manager in a multiplayer file
  createdAt: string;
  updatedAt: string;
  isDemo?: boolean;
  leagueId?: string; // people who once joined this league can read it (database only)
  shared?: boolean; // someone else's save, shared with you: read only
}

/** A player in the squad at the last .fm import, with the game's own totals for the season. */
export interface SquadPlayer {
  name: string;
  age?: number;
  position?: string;
  value?: number;
  joined?: string;
  loanFrom?: string;
  season?: { apps: number; goals: number; assists: number; rating: number | null; potm: number };
}

export type SaveInput = Omit<Save, "id" | "createdAt" | "updatedAt" | "leagueId" | "shared">;

// ---- Events -----------------------------------------------------------------

export type EventType =
  | "match_result"
  | "signing"
  | "sale"
  | "manager_sacked"
  | "trophy"
  | "knocked_out"
  | "injury"
  | "dressing_room"
  | "contract_dispute"
  | "promotion"
  | "relegation"
  | "transfer_rumour"
  | "player_unhappy"
  | "milestone"
  | "appointment"
  | "press_conference"
  | "documentary"; // a written documentary chapter or rivalry feature; anchors its article

export interface MatchDetails {
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  competition: string;
  scorers?: string[]; // "Player 23'" free text
  redCards?: string[];
  injuries?: string[];
  keyEvents?: string;
  tacticalContext?: string;
  managerComments?: string;
  // From an imported .fm save:
  kickOff?: string;
  playerOfTheMatch?: string;
  ratings?: PlayerMatchLine[];
  stats?: { home?: TeamMatchStats; away?: TeamMatchStats };
  /** A knockout round ("final", "semi-final"), when known. */
  round?: string;
  /** A level knockout tie settled by a shootout, from the save's point of view. */
  penalties?: "won" | "lost" | "unknown";
}

export interface PlayerMatchLine {
  name: string;
  side: "home" | "away";
  rating: number | null;
  minutes: number;
  goals: number;
  assists: number;
  on?: number | null;
  off?: number | null;
}

export interface TeamMatchStats {
  shots: number; onTarget: number; xg: number; possession: number; corners: number; fouls: number;
  yellow: number; red: number; clearCut: number; woodwork: number; passes: number; passesCompleted: number;
}

export interface TransferDetails {
  player: string;
  age?: number;
  position?: string;
  fromClub: string;
  toClub: string;
  fee?: number; // euros
  contract?: string;
  status?: "Interest" | "Bid" | "Rejected" | "Negotiating" | "Medical" | "Completed" | "Wants out";
}

export interface SaveEvent {
  id: ID;
  saveId: ID;
  type: EventType;
  title: string; // short human summary, e.g. "Beat Calder Rovers 2-1"
  description?: string;
  date: string; // in-game date ISO
  players: string[]; // player names involved, used by memory retrieval
  clubs: string[]; // clubs involved
  importance: 1 | 2 | 3; // 3 = major storyline
  match?: MatchDetails;
  transfer?: TransferDetails;
  externalKey?: string; // set on events imported from a .fm save, so a re-import skips them
  createdAt: string;
}

export type SaveEventInput = Omit<SaveEvent, "id" | "saveId" | "createdAt">;

// ---- Articles ---------------------------------------------------------------

export type ArticleCategory =
  | "Breaking News"
  | "Match Report"
  | "Transfer News"
  | "Analysis"
  | "Feature"
  | "Opinion"
  | "Injury Update"
  | "Club Statement";

export interface Article {
  id: ID;
  saveId: ID;
  eventId?: ID;
  headline: string;
  subheadline: string;
  body: string; // paragraphs separated by blank lines
  journalist: string;
  publication: string;
  publishedAt: string; // in-game date
  category: ArticleCategory;
  tags: string[];
  favourite: boolean;
  saved: boolean;
  source: "ai" | "demo";
  createdAt: string;
  updatedAt: string;
}

export type ArticleDraft = Pick<
  Article,
  "headline" | "subheadline" | "body" | "journalist" | "publication" | "category" | "tags"
>;

// ---- Fixtures (lightweight, mostly for the dashboard) -----------------------

export interface Fixture {
  id: ID;
  saveId: ID;
  date: string;
  opponent: string;
  venue: "H" | "A";
  competition: string;
}

export interface LeagueRow {
  club: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
}

/** A competition read from the .fm save: its tables (one per group) and all of this season's matches. */
export interface SaveCompetition {
  key: string; // the save's competition id
  name: string;
  isLeague: boolean;
  tables: { rows: (LeagueRow & { position: number; isUs: boolean })[] }[];
  matches: CompetitionMatch[];
}

export interface CompetitionMatch {
  date: string | null;
  round?: string; // "Quarter-final", "Final"...
  home: string;
  away: string;
  homeGoals: number | null;
  awayGoals: number | null;
  played: boolean;
  us: boolean; // our first team plays in it
}

export interface SaveSnapshot {
  save: Save;
  events: SaveEvent[];
  articles: Article[];
  fixtures: Fixture[];
  table: LeagueRow[];
}

// ---- Press conferences --------------------------------------------------------

export type PressKind = "pre_match" | "post_match" | "transfer" | "crisis" | "derby" | "europe" | "trophy";
export type ResponseStyle = "Diplomatic" | "Aggressive" | "Honest" | "Humorous" | "Defensive";

export interface PressQuestion {
  journalist: string;
  outlet: string;
  question: string;
}

export interface PressExchange extends PressQuestion {
  style: ResponseStyle;
  answer: string;
}

export interface PressConference {
  id: ID;
  saveId: ID;
  eventId?: ID; // the press_conference event in the history
  topicEventId?: ID; // the event it was about, e.g. a match
  kind: PressKind;
  heldOn: string;
  exchanges: PressExchange[];
  createdAt: string;
}

// ---- Fan reactions -------------------------------------------------------------

export type FanPersona = "Supporter" | "Rival fan" | "Neutral" | "Journalist" | "Former player" | "Pundit";
export type FanMood = "Happy" | "Angry" | "Sarcastic" | "Optimistic" | "Worried";

export interface FanPost {
  author: string;
  handle: string;
  persona: FanPersona;
  mood: FanMood;
  text: string;
  likes: number;
  reposts: number;
  minutesAgo: number;
}

export interface FanFeed {
  id: ID;
  saveId: ID;
  eventId?: ID;
  topic: string;
  posts: FanPost[];
  source: "ai" | "demo";
  createdAt: string;
}
