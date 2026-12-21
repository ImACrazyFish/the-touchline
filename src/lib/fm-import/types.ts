// What public/fm-reader/touchline_reader.py hands back after reading a .fm save.

export interface FmMatchPlayer {
  name: string;
  side: "home" | "away";
  rating: number | null;
  minutes: number;
  goals: number;
  assists: number;
  on: number | null; // minute he came on
  off: number | null; // minute he went off
}

export interface FmTeamStats {
  shots: number; onTarget: number; xg: number; possession: number; corners: number; fouls: number;
  yellow: number; red: number; clearCut: number; woodwork: number; passes: number; passesCompleted: number;
}

export interface FmFixture {
  homeTeamId: number;
  awayTeamId: number;
  kickOff: string | null;
  players?: FmMatchPlayer[]; // both sides, best rated first, when the save still holds the match
  teamStats?: { home?: FmTeamStats; away?: FmTeamStats } | null;
  date: string | null;
  competitionId: number | null;
  competitionName: string | null;
  round: string | null; // e.g. "final", "semi_final" when fmsave knows it
  home: string;
  away: string;
  homeShort: string | null;
  awayShort: string | null;
  atHome: boolean;
  homeGoals: number | null;
  awayGoals: number | null;
  played: boolean;
  stadium: string | null;
  stadiumUid?: number | null; // FM's ground id, how stadium picture packs name their files
  season?: number | null; // FM's season start year
}

/** A competition the first team plays in this season: every table (groups too) and every match. */
export interface FmCompetition {
  competitionId: number | null;
  tables: { rows: FmTableRow[] }[];
  matches: { date: string | null; round: string | null; roundCode?: number | null; home: string; away: string; homeGoals: number | null; awayGoals: number | null; played: boolean; us: boolean }[];
}

export interface FmTableRow {
  position: number;
  club: string;
  short: string | null;
  isUs: boolean;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
}

export interface FmPlayer {
  name: string;
  age: number | null;
  positions: string[];
  ability: number | null;
  potential: number | null;
  value: number | null;
  joined: string | null;
  onLoan: boolean;
  loanFrom: string | null;
}

export interface FmPlayerStats {
  name: string;
  apps: number;
  goals: number;
  assists: number;
  rating: number | null;
  potm: number;
  yellow: number;
  red: number;
}

export interface FmTransfer {
  kind: "in" | "out" | "loan_in" | "loan_out";
  player: string;
  age: number | null;
  position: string | null;
  club: string; // the other club
  date: string | null;
  value: number | null;
  ability: number | null;
}

export interface FmOffer {
  player: string;
  buyer: string | null;
  seller: string | null;
  fee: number;
  date: string | null;
  stage: string | null;
  incoming: boolean;
}

export interface FmInjury {
  player: string;
  date: string;
  type: string | null;
  severity: string | null; // slight, minor, major...
  cause: string | null; // in_match, in_training...
}

export interface FmSaveSummary {
  game: string; // "FM26" | "FM27"
  build: string;
  knownBuild: boolean;
  fmsave: string;
  saveName: string;
  gameDate: string | null;
  club: {
    name: string;
    shortName: string;
    managerName: string | null;
    balance: number | null;
    reputation: number | null;
    lastLeaguePosition: number | null;
    wageBill?: number | null;
    tactic?: { name: string; style: string; mentality: string | null } | null;
    /** Rivals from FM's Club Info, strongest first. */
    rivals?: { name: string; level: number; intensity: number }[];
    localRivals?: string[];
    isHuman?: boolean;
    finances?: { month: string; balance: number; wageBudget: number; wagePayroll: number; transferBudget: number } | null;
  } | null;
  /** Every human manager and their club, the first human first. */
  humans?: FmClubChoice[];
  /** The club this summary is about. */
  clubUid?: number | null;
  fixtures: FmFixture[];
  table: { competitionId: number | null; competitionName: string | null; rows: FmTableRow[] } | null;
  squad: FmPlayer[];
  stats: FmPlayerStats[];
  transfers: FmTransfer[];
  offers: FmOffer[];
  injuries: FmInjury[];
  competitions?: FmCompetition[];
  /** FM ids of every club the app shows, for the user's own logo and stadium packs. */
  clubBook?: { uid: number; name: string; short: string | null; stadiumUid: number | null }[];
  names: {
    nationDbId: number | null;
    competitionDbIds: Record<string, number>;
    /** Names the save itself mentions (news), keyed by competition database id, in the game's language. */
    competitionNames?: Record<string, string>;
    /** The country of each competition, keyed by competition database id, when known. */
    competitionNationDbIds?: Record<string, number>;
  };
  warnings: string[];
}

export interface FmClubChoice {
  clubUid: number;
  clubName: string;
  shortName: string;
  managerName?: string | null;
}
