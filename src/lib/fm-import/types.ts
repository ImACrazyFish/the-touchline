// What public/fm-reader/touchline_reader.py hands back after reading a .fm save.

export interface FmFixture {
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
  } | null;
  fixtures: FmFixture[];
  table: { competitionId: number | null; competitionName: string | null; rows: FmTableRow[] } | null;
  squad: FmPlayer[];
  stats: FmPlayerStats[];
  warnings: string[];
}
