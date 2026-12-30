"use client";
import { shareRememberedFile } from "../fm-import/file-handle";
import { check, getSupabase } from "../supabase/client";
import type { Save } from "../types";
import { readBrowserDb, type BrowserDb } from "./local-store";
import { eventRows, fromArticle, insertRows, insertSave, type Row } from "./supabase-store";

// The first time a browser that already holds careers is linked to your clubs in the database, those
// careers move there too, stories and all. The browser's copy stays where it is as a backup. What moved is
// noted in this browser, so nothing is moved twice; a move that broke off starts that save again.

const MOVED = "touchline:moved-saves";
type Moved = Record<string, { id: string; userId: string; done: boolean }>;

const readMoved = (): Moved => {
  try { return JSON.parse(window.localStorage.getItem(MOVED) ?? "{}") as Moved; } catch { return {}; }
};
function note(localId: string, entry: Moved[string]) {
  window.localStorage.setItem(MOVED, JSON.stringify({ ...readMoved(), [localId]: entry }));
}

export interface MoveResult { moved: { from: string; to: string }[]; failed: { name: string; reason: string }[] }

export async function moveBrowserSaves(userId: string, onProgress: (text: string) => void): Promise<MoveResult> {
  const run = () => move(userId, onProgress);
  // Two tabs open at once must not both do it.
  return navigator.locks ? navigator.locks.request("touchline-move-saves", run) : run();
}

async function move(userId: string, onProgress: (text: string) => void): Promise<MoveResult> {
  const result: MoveResult = { moved: [], failed: [] };
  const db = readBrowserDb();
  if (!db) return result;
  // The first private link opened in this browser gets its saves; a different one after that starts clean.
  const known = readMoved();
  const todo = db.saves.filter((s) => !s.isDemo && !known[s.id]?.done && (!known[s.id] || known[s.id].userId === userId));
  if (Object.values(known).some((k) => k.userId !== userId)) return result;
  // A club synced while this browser wasn't linked may be in the database already. Moving it would show it
  // twice, so it stays behind here; the next sync brings the one in the database up to date.
  const there = todo.length ? (check(await getSupabase().from("saves").select("manager_name, imported_from").eq("user_id", userId)) as Row[]) : [];
  const twin = (s: Save) => s.importedFrom?.clubUid != null && there.some((r) => r.imported_from?.game === s.importedFrom!.game && r.imported_from?.clubUid === s.importedFrom!.clubUid && r.manager_name === s.managerName);
  for (const [i, save] of todo.entries()) {
    if (!known[save.id] && twin(save)) continue;
    onProgress(`Moving ${save.clubName} to your other clubs${todo.length > 1 ? ` (${i + 1} of ${todo.length})` : ""}`);
    const started = known[save.id]?.id;
    const id = crypto.randomUUID();
    try {
      // What an earlier attempt left behind. Its events and stories go with it.
      if (started) {
        const { error } = await getSupabase().from("saves").delete().eq("id", started);
        if (error) throw new Error(error.message);
      }
      note(save.id, { id, userId, done: false });
      await copySave(db, save, id);
      note(save.id, { id, userId, done: true });
      await shareRememberedFile(save.id, id); // "Sync with FM" keeps working without picking the file again
      result.moved.push({ from: save.id, to: id });
    } catch (err) {
      result.failed.push({ name: save.clubName, reason: (err as Error).message });
    }
  }
  return result;
}

/** One whole career, with new ids that keep stories, fan reactions and events linked. */
async function copySave(db: BrowserDb, save: Save, id: string) {
  await insertSave(save, { id, created_at: save.createdAt });
  const mine = <T extends { saveId: string }>(rows: T[]) => rows.filter((r) => r.saveId === save.id);

  const eventId = new Map<string, string>();
  const byKey = new Map<string, string>();
  const items: Parameters<typeof eventRows>[1] = [];
  for (const e of mine(db.events)) {
    // The database keeps one event per key from the .fm file; a double points at the first.
    const twin = e.externalKey ? byKey.get(e.externalKey) : undefined;
    if (twin) { eventId.set(e.id, twin); continue; }
    const fresh = crypto.randomUUID();
    eventId.set(e.id, fresh);
    if (e.externalKey) byKey.set(e.externalKey, fresh);
    items.push({ id: fresh, e, createdAt: e.createdAt });
  }
  const link = (old?: string) => (old ? eventId.get(old) ?? null : null);
  const rows = eventRows(id, items);

  const articles: Row[] = [];
  const favourites: Row[] = [];
  for (const a of mine(db.articles)) {
    const fresh = crypto.randomUUID();
    articles.push({ ...fromArticle(a), id: fresh, save_id: id, event_id: link(a.eventId), created_at: a.createdAt, updated_at: a.updatedAt });
    if (a.favourite) favourites.push({ save_id: id, article_id: fresh, collection: "Favourites" });
  }

  await insertRows("events", rows.events);
  await Promise.all([
    insertRows("matches", rows.matches),
    insertRows("transfers", rows.transfers),
    insertRows("articles", articles).then(() => insertRows("saved_stories", favourites)),
    insertRows("fixtures", mine(db.fixtures).map((f) => ({ save_id: id, fixture_date: f.date, opponent: f.opponent, venue: f.venue, competition: f.competition }))),
    insertRows("fan_feeds", mine(db.fanFeeds).map((f) => ({ save_id: id, event_id: link(f.eventId), topic: f.topic, posts: f.posts, source: f.source, created_at: f.createdAt }))),
    insertRows("press_conferences", mine(db.pressConferences).map((p) => ({
      save_id: id, event_id: link(p.eventId), topic_event_id: link(p.topicEventId), kind: p.kind,
      response_style: p.exchanges.at(-1)?.style ?? null, transcript: p.exchanges, held_on: p.heldOn, created_at: p.createdAt,
    }))),
  ]);
}
