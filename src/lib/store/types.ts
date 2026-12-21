import type { Article, ArticleDraft, Fixture, Save, SaveEvent, SaveEventInput, SaveInput } from "../types";

export type StoreMode = "demo" | "supabase";

export interface NewArticle extends ArticleDraft {
  eventId?: string;
  publishedAt: string;
  source: Article["source"];
}

/** One interface, two backends: browser storage (demo) and Supabase (with RLS). */
export interface DataStore {
  mode: StoreMode;
  listSaves(): Promise<Save[]>;
  createSave(input: SaveInput): Promise<Save>;
  updateSave(id: string, patch: Partial<SaveInput>): Promise<Save>;
  deleteSave(id: string): Promise<void>;

  listEvents(saveId: string): Promise<SaveEvent[]>;
  addEvent(saveId: string, input: SaveEventInput): Promise<SaveEvent>;
  deleteEvent(id: string): Promise<void>;

  listArticles(saveId: string): Promise<Article[]>;
  addArticle(saveId: string, input: NewArticle): Promise<Article>;
  updateArticle(id: string, patch: Partial<Article>): Promise<Article>;
  deleteArticle(id: string): Promise<void>;

  listFixtures(saveId: string): Promise<Fixture[]>;
}
