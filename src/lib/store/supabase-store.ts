"use client";
import { check, getSupabase } from "../supabase/client";
import type { Article, FanFeed, Fixture, PressConference, Save, SaveEvent, SaveEventInput, SaveInput } from "../types";
import type { DataStore } from "./types";

// Supabase backend. RLS on every table guarantees users only change their own rows, and only read
// those and the saves shared with them through a league.

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Row = Record<string, any>;

const toSave = (r: Row, me?: string): Save => ({
  id: r.id, name: r.name, clubName: r.club_name, clubShort: r.club_short, clubColors: r.club_colors,
  country: r.country, league: r.league, managerName: r.manager_name, season: r.season,
  currentDate: r.current_date_ingame, reputation: r.reputation, style: r.style, rivals: r.rivals,
  transferBudget: Number(r.transfer_budget), wageBudget: Number(r.wage_budget),
  leaguePosition: r.league_position, leagueSize: r.league_size,
  leagueTable: r.league_table ?? undefined, competitions: r.competitions ?? undefined, rivalDetails: r.rival_details ?? undefined, importedFrom: r.imported_from ?? undefined,
  leagueId: r.league_id ?? undefined, shared: me !== undefined && r.user_id !== me ? true : undefined, createdAt: r.created_at, updatedAt: r.updated_at,
});

const fromSave = (s: Partial<Save>): Row => {
  const r: Row = {};
  const map: Record<string, string> = {
    name: "name", clubName: "club_name", clubShort: "club_short", clubColors: "club_colors", country: "country",
    league: "league", managerName: "manager_name", season: "season", currentDate: "current_date_ingame",
    reputation: "reputation", style: "style", rivals: "rivals", transferBudget: "transfer_budget",
    wageBudget: "wage_budget", leaguePosition: "league_position", leagueSize: "league_size",
    leagueTable: "league_table", competitions: "competitions", rivalDetails: "rival_details", importedFrom: "imported_from",
  };
  for (const [k, col] of Object.entries(map)) if (k in s) r[col] = (s as Row)[k];
  // Whole numbers in the database, but typed in freely in the app.
  for (const col of ["transfer_budget", "wage_budget", "league_position", "league_size"]) if (typeof r[col] === "number") r[col] = Math.round(r[col]);
  return r;
};

const toEvent = (r: Row): SaveEvent => ({
  id: r.id, saveId: r.save_id, type: r.type, title: r.title, description: r.description ?? undefined,
  date: r.event_date, players: r.players, clubs: r.clubs, importance: r.importance,
  match: r.match ?? undefined, transfer: r.transfer ?? undefined, externalKey: r.external_key ?? undefined, createdAt: r.created_at,
});

const toArticle = (r: Row): Article => ({
  id: r.id, saveId: r.save_id, eventId: r.event_id ?? undefined, headline: r.headline, subheadline: r.subheadline,
  body: r.body, journalist: r.journalist, publication: r.publication, publishedAt: r.published_at,
  category: r.category, tags: r.tags, favourite: r.favourite, saved: r.saved, source: r.source,
  createdAt: r.created_at, updatedAt: r.updated_at,
});

export const fromArticle = (a: Partial<Article>): Row => {
  const r: Row = {};
  const map: Record<string, string> = {
    headline: "headline", subheadline: "subheadline", body: "body", journalist: "journalist", publication: "publication",
    publishedAt: "published_at", category: "category", tags: "tags", favourite: "favourite", saved: "saved",
    source: "source", eventId: "event_id",
  };
  for (const [k, col] of Object.entries(map)) if (k in a) r[col] = (a as Row)[k];
  return r;
};

/** Every row of a query: the API hands out at most 1000 at a time, and a long career has more events. */
const PAGE = 1000;
async function all(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const rows = check(await page(from, from + PAGE - 1)) as Row[];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

async function currentUserId(): Promise<string> {
  const { data } = await getSupabase().auth.getSession();
  if (!data.session) throw new Error("This browser isn't linked to your clubs any more. Reload the page.");
  return data.session.user.id;
}

/** Insert in portions: match events carry every player's rating, so a career is a few megabytes. */
const CHUNK = 100;
export async function insertRows(table: string, rows: Row[]) {
  for (let i = 0; i < rows.length; i += CHUNK) check(await getSupabase().from(table).insert(rows.slice(i, i + CHUNK)));
}

/** A save's row plus its club, manager and rivals. */
export async function insertSave(input: SaveInput, extra: Row = {}): Promise<Save> {
  const sb = getSupabase();
  const save = toSave(check(await sb.from("saves").insert({ ...fromSave(input), ...extra }).select().single()) as Row);
  await sb.from("clubs").insert({ save_id: save.id, name: save.clubName, short_name: save.clubShort, country: save.country, league: save.league, is_user_club: true });
  await sb.from("managers").insert({ save_id: save.id, name: save.managerName, is_user_manager: true, appointed_on: save.currentDate });
  if (save.rivals.length) await sb.from("rivalries").insert(save.rivals.map((r) => ({ save_id: save.id, rival_club: r })));
  return save;
}

/** The rows for events, and their copies in the matches and transfers tables. Ids are chosen here. */
export function eventRows(saveId: string, items: { id: string; e: SaveEventInput; createdAt?: string }[]) {
  const at = (createdAt?: string) => (createdAt ? { created_at: createdAt } : {});
  return {
    events: items.map(({ id, e, createdAt }): Row => ({
      id, save_id: saveId, type: e.type, title: e.title, description: e.description ?? null, event_date: e.date,
      players: e.players, clubs: e.clubs, importance: e.importance, match: e.match ?? null, transfer: e.transfer ?? null,
      external_key: e.externalKey ?? null, ...at(createdAt),
    })),
    matches: items.flatMap(({ id, e }): Row[] => (e.match ? [{
      save_id: saveId, event_id: id, match_date: e.date, home_team: e.match.homeTeam, away_team: e.match.awayTeam,
      home_score: e.match.homeScore, away_score: e.match.awayScore, competition: e.match.competition, scorers: e.match.scorers ?? [],
      red_cards: e.match.redCards ?? [], injuries: e.match.injuries ?? [], key_events: e.match.keyEvents ?? null,
      tactical_context: e.match.tacticalContext ?? null, manager_comments: e.match.managerComments ?? null,
    }] : [])),
    transfers: items.flatMap(({ id, e }): Row[] => (e.transfer ? [{
      save_id: saveId, event_id: id, player: e.transfer.player, age: e.transfer.age ?? null, position: e.transfer.position ?? null,
      from_club: e.transfer.fromClub, to_club: e.transfer.toClub, fee: e.transfer.fee == null ? null : Math.round(e.transfer.fee),
      contract: e.transfer.contract ?? null, status: e.transfer.status ?? null,
    }] : [])),
  };
}


export const supabaseStore: DataStore = {
  mode: "supabase",
  async loadPrefs() {
    const row = check(await getSupabase().from("profiles").select("active_save_id, fm_names").eq("id", await currentUserId()).maybeSingle()) as Row | null;
    return { activeSaveId: row?.active_save_id, fmNames: row?.fm_names };
  },
  async savePrefs(patch) {
    const row: Row = { id: await currentUserId() };
    if ("activeSaveId" in patch) row.active_save_id = patch.activeSaveId;
    if ("fmNames" in patch) row.fm_names = patch.fmNames;
    check(await getSupabase().from("profiles").upsert(row));
  },
  async listSaves() {
    const me = await currentUserId();
    const rows = await all((a, b) => getSupabase().from("saves").select("*").order("updated_at", { ascending: false }).order("id").range(a, b));
    // Your own saves first, then the ones shared with you.
    return rows.map((r) => toSave(r, me)).sort((x, y) => Number(x.shared ?? false) - Number(y.shared ?? false));
  },
  createSave: (input) => insertSave(input),
  async updateSave(id, patch) {
    const row = check(await getSupabase().from("saves").update({ ...fromSave(patch), updated_at: new Date().toISOString() }).eq("id", id).select().single());
    return toSave(row as Row);
  },
  async deleteSave(id) {
    check(await getSupabase().from("saves").delete().eq("id", id));
  },
  async listEvents(saveId) {
    const rows = await all((a, b) => getSupabase().from("events").select("*").eq("save_id", saveId).order("event_date", { ascending: false }).order("id").range(a, b));
    return rows.map(toEvent);
  },
  async addEvent(saveId, e) {
    const [ev] = await supabaseStore.addEvents(saveId, [e]);
    return ev;
  },
  async addEvents(saveId, inputs) {
    const createdAt = new Date().toISOString();
    const items = inputs.map((e) => ({ id: crypto.randomUUID(), e, createdAt }));
    const rows = eventRows(saveId, items);
    await insertRows("events", rows.events);
    await insertRows("matches", rows.matches);
    await insertRows("transfers", rows.transfers);
    return rows.events.map(toEvent);
  },
  async deleteEvent(id) {
    check(await getSupabase().from("events").delete().eq("id", id));
  },
  async listArticles(saveId) {
    const rows = await all((a, b) => getSupabase().from("articles").select("*").eq("save_id", saveId).order("published_at", { ascending: false }).order("id").range(a, b));
    return rows.map(toArticle);
  },
  async addArticle(saveId, input) {
    const row = check(await getSupabase().from("articles").insert({ ...fromArticle(input), save_id: saveId }).select().single());
    return toArticle(row as Row);
  },
  async updateArticle(id, patch) {
    const row = check(await getSupabase().from("articles").update({ ...fromArticle(patch), updated_at: new Date().toISOString() }).eq("id", id).select().single());
    const a = toArticle(row as Row);
    if ("favourite" in patch) {
      const sb = getSupabase();
      if (patch.favourite) await sb.from("saved_stories").upsert({ save_id: a.saveId, article_id: a.id, collection: "Favourites" }, { onConflict: "article_id,collection" });
      else await sb.from("saved_stories").delete().eq("article_id", a.id).eq("collection", "Favourites");
    }
    return a;
  },
  async deleteArticle(id) {
    check(await getSupabase().from("articles").delete().eq("id", id));
  },
  async listFixtures(saveId) {
    const rows = check(await getSupabase().from("fixtures").select("*").eq("save_id", saveId).order("fixture_date"));
    return (rows as Row[]).map((r): Fixture => ({ id: r.id, saveId: r.save_id, date: r.fixture_date, opponent: r.opponent, venue: r.venue, competition: r.competition }));
  },
  async replaceFixtures(saveId, fixtures) {
    const sb = getSupabase();
    check(await sb.from("fixtures").delete().eq("save_id", saveId));
    if (!fixtures.length) return [];
    const rows = check(await sb.from("fixtures").insert(fixtures.map((f) => ({
      save_id: saveId, fixture_date: f.date, opponent: f.opponent, venue: f.venue, competition: f.competition,
    }))).select()) as Row[];
    return rows.map((r): Fixture => ({ id: r.id, saveId: r.save_id, date: r.fixture_date, opponent: r.opponent, venue: r.venue, competition: r.competition }));
  },
  async listPressConferences(saveId) {
    const rows = await all((a, b) => getSupabase().from("press_conferences").select("*").eq("save_id", saveId).order("held_on", { ascending: false }).order("id").range(a, b));
    return rows.map(toPress);
  },
  async addPressConference(saveId, p) {
    const row = check(await getSupabase().from("press_conferences").insert({
      save_id: saveId, event_id: p.eventId ?? null, topic_event_id: p.topicEventId ?? null, kind: p.kind,
      response_style: p.exchanges.at(-1)?.style ?? null, transcript: p.exchanges, held_on: p.heldOn,
    }).select().single());
    return toPress(row as Row);
  },
  async deletePressConference(id) {
    check(await getSupabase().from("press_conferences").delete().eq("id", id));
  },
  async listFanFeeds(saveId) {
    const rows = await all((a, b) => getSupabase().from("fan_feeds").select("*").eq("save_id", saveId).order("created_at", { ascending: false }).order("id").range(a, b));
    return rows.map(toFeed);
  },
  async addFanFeed(saveId, f) {
    const row = check(await getSupabase().from("fan_feeds").insert({
      save_id: saveId, event_id: f.eventId ?? null, topic: f.topic, posts: f.posts, source: f.source,
    }).select().single());
    return toFeed(row as Row);
  },
  async deleteFanFeed(id) {
    check(await getSupabase().from("fan_feeds").delete().eq("id", id));
  },
};

function toPress(r: Row): PressConference {
  return {
    id: r.id, saveId: r.save_id, eventId: r.event_id ?? undefined, topicEventId: r.topic_event_id ?? undefined,
    kind: r.kind, heldOn: r.held_on, exchanges: r.transcript ?? [], createdAt: r.created_at,
  };
}

function toFeed(r: Row): FanFeed {
  return { id: r.id, saveId: r.save_id, eventId: r.event_id ?? undefined, topic: r.topic, posts: r.posts ?? [], source: r.source, createdAt: r.created_at };
}
