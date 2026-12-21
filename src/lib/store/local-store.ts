"use client";
import { demoArticles, demoEvents, demoFanFeeds, demoFixtures, demoPressConferences, demoSave } from "../demo-data";
import { nowIso, uid } from "../ids";
import type { Article, FanFeed, Fixture, PressConference, Save, SaveEvent } from "../types";
import type { DataStore } from "./types";

// Demo mode backend: everything lives in this browser's localStorage.
const KEY = "touchline:v1";

export interface BrowserDb {
  saves: Save[];
  events: SaveEvent[];
  articles: Article[];
  fixtures: Fixture[];
  pressConferences: PressConference[];
  fanFeeds: FanFeed[];
}

type DB = BrowserDb;

function seed(): DB {
  return {
    saves: [demoSave], events: demoEvents, articles: demoArticles, fixtures: demoFixtures,
    pressConferences: demoPressConferences, fanFeeds: demoFanFeeds,
  };
}

function read(): DB {
  if (typeof window === "undefined") return seed();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const db = JSON.parse(raw) as DB;
      db.pressConferences ??= []; // data saved before Phase 3
      db.fanFeeds ??= [];
      return db;
    }
  } catch {
    /* corrupted storage falls back to seed */
  }
  const db = seed();
  write(db);
  return db;
}

function write(db: DB) {
  window.localStorage.setItem(KEY, JSON.stringify(db));
}

function mutate<T>(fn: (db: DB) => T): T {
  const db = read();
  const out = fn(db);
  write(db);
  return out;
}

/** What this browser holds from before accounts were switched on, or null. Never seeds the sample save. */
export function readBrowserDb(): BrowserDb | null {
  return typeof window !== "undefined" && window.localStorage.getItem(KEY) ? read() : null;
}

export function resetDemoData() {
  write(seed());
}

export const localStore: DataStore = {
  mode: "demo",
  async loadPrefs() {
    return {};
  },
  async savePrefs() {},
  async listSaves() {
    return read().saves;
  },
  async createSave(input) {
    const save: Save = { ...input, id: uid("save-"), createdAt: nowIso(), updatedAt: nowIso() };
    mutate((db) => db.saves.push(save));
    return save;
  },
  async updateSave(id, patch) {
    return mutate((db) => {
      const i = db.saves.findIndex((s) => s.id === id);
      if (i < 0) throw new Error("Save not found");
      db.saves[i] = { ...db.saves[i], ...patch, updatedAt: nowIso() };
      return db.saves[i];
    });
  },
  async deleteSave(id) {
    mutate((db) => {
      db.saves = db.saves.filter((s) => s.id !== id);
      db.events = db.events.filter((e) => e.saveId !== id);
      db.articles = db.articles.filter((a) => a.saveId !== id);
      db.fixtures = db.fixtures.filter((f) => f.saveId !== id);
      db.pressConferences = db.pressConferences.filter((p) => p.saveId !== id);
      db.fanFeeds = db.fanFeeds.filter((f) => f.saveId !== id);
    });
  },
  async listEvents(saveId) {
    return read().events.filter((e) => e.saveId === saveId);
  },
  async addEvent(saveId, input) {
    const ev: SaveEvent = { ...input, id: uid("ev-"), saveId, createdAt: nowIso() };
    mutate((db) => db.events.push(ev));
    return ev;
  },
  async addEvents(saveId, inputs) {
    const evs: SaveEvent[] = inputs.map((input) => ({ ...input, id: uid("ev-"), saveId, createdAt: nowIso() }));
    mutate((db) => db.events.push(...evs));
    return evs;
  },
  async deleteEvent(id) {
    mutate((db) => {
      db.events = db.events.filter((e) => e.id !== id);
    });
  },
  async listArticles(saveId) {
    return read().articles.filter((a) => a.saveId === saveId);
  },
  async addArticle(saveId, input) {
    const a: Article = {
      ...input, id: uid("art-"), saveId, favourite: false, saved: true, createdAt: nowIso(), updatedAt: nowIso(),
    };
    mutate((db) => db.articles.push(a));
    return a;
  },
  async updateArticle(id, patch) {
    return mutate((db) => {
      const i = db.articles.findIndex((a) => a.id === id);
      if (i < 0) throw new Error("Article not found");
      db.articles[i] = { ...db.articles[i], ...patch, updatedAt: nowIso() };
      return db.articles[i];
    });
  },
  async deleteArticle(id) {
    mutate((db) => {
      db.articles = db.articles.filter((a) => a.id !== id);
    });
  },
  async listFixtures(saveId) {
    return read().fixtures.filter((f) => f.saveId === saveId);
  },
  async replaceFixtures(saveId, fixtures) {
    const rows: Fixture[] = fixtures.map((f) => ({ ...f, id: uid("fx-"), saveId }));
    mutate((db) => {
      db.fixtures = [...db.fixtures.filter((f) => f.saveId !== saveId), ...rows];
    });
    return rows;
  },
  async listPressConferences(saveId) {
    return read().pressConferences.filter((p) => p.saveId === saveId);
  },
  async addPressConference(saveId, input) {
    const pc: PressConference = { ...input, id: uid("pc-"), saveId, createdAt: nowIso() };
    mutate((db) => db.pressConferences.push(pc));
    return pc;
  },
  async deletePressConference(id) {
    mutate((db) => {
      db.pressConferences = db.pressConferences.filter((p) => p.id !== id);
    });
  },
  async listFanFeeds(saveId) {
    return read().fanFeeds.filter((f) => f.saveId === saveId);
  },
  async addFanFeed(saveId, input) {
    const feed: FanFeed = { ...input, id: uid("feed-"), saveId, createdAt: nowIso() };
    mutate((db) => db.fanFeeds.push(feed));
    return feed;
  },
  async deleteFanFeed(id) {
    mutate((db) => {
      db.fanFeeds = db.fanFeeds.filter((f) => f.id !== id);
    });
  },
};
