import type { IdBook } from "../fm-graphics/ids";
import type { NameBook } from "../fm-import/names";
import type { Article, ArticleDraft, FanFeed, Fixture, PressConference, Save, SaveEvent, SaveEventInput, SaveInput } from "../types";

export type StoreMode = "demo" | "supabase";

/** What the database remembers besides the saves. */
export interface AccountPrefs {
  activeSaveId?: string | null;
  fmNames?: (NameBook & { ids?: IdBook }) | null; // FM database ids and the names behind them
}

export interface NewArticle extends ArticleDraft {
  eventId?: string;
  publishedAt: string;
  source: Article["source"];
}

/** One interface, two backends: browser storage (demo) and Supabase (with RLS). */
export interface DataStore {
  mode: StoreMode;
  /** Kept in the database, so another browser picks up where this one left off. Demo mode has none. */
  loadPrefs(): Promise<AccountPrefs>;
  savePrefs(patch: AccountPrefs): Promise<void>;

  /** Your own saves, and the ones shared with you through a league (`shared`). */
  listSaves(): Promise<Save[]>;
  createSave(input: SaveInput): Promise<Save>;
  updateSave(id: string, patch: Partial<SaveInput>): Promise<Save>;
  deleteSave(id: string): Promise<void>;

  listEvents(saveId: string): Promise<SaveEvent[]>;
  addEvent(saveId: string, input: SaveEventInput): Promise<SaveEvent>;
  addEvents(saveId: string, inputs: SaveEventInput[]): Promise<SaveEvent[]>;
  deleteEvent(id: string): Promise<void>;

  listArticles(saveId: string): Promise<Article[]>;
  addArticle(saveId: string, input: NewArticle): Promise<Article>;
  updateArticle(id: string, patch: Partial<Article>): Promise<Article>;
  deleteArticle(id: string): Promise<void>;

  listFixtures(saveId: string): Promise<Fixture[]>;
  /** Swap a save's upcoming fixtures for a fresh list (used by the .fm import). */
  replaceFixtures(saveId: string, fixtures: Omit<Fixture, "id" | "saveId">[]): Promise<Fixture[]>;

  listPressConferences(saveId: string): Promise<PressConference[]>;
  addPressConference(saveId: string, input: Omit<PressConference, "id" | "saveId" | "createdAt">): Promise<PressConference>;
  deletePressConference(id: string): Promise<void>;

  listFanFeeds(saveId: string): Promise<FanFeed[]>;
  addFanFeed(saveId: string, input: Omit<FanFeed, "id" | "saveId" | "createdAt">): Promise<FanFeed>;
  deleteFanFeed(id: string): Promise<void>;
}
