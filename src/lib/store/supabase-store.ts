"use client";
import { getSupabase } from "../supabase/client";
import type { Article, FanFeed, Fixture, PressConference, Save, SaveEvent } from "../types";
import type { DataStore } from "./types";

// Supabase backend. RLS on every table guarantees users only touch their own rows.

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const toSave = (r: Row): Save => ({
  id: r.id, name: r.name, clubName: r.club_name, clubShort: r.club_short, clubColors: r.club_colors,
  country: r.country, league: r.league, managerName: r.manager_name, season: r.season,
  currentDate: r.current_date_ingame, reputation: r.reputation, style: r.style, rivals: r.rivals,
  transferBudget: Number(r.transfer_budget), wageBudget: Number(r.wage_budget),
  leaguePosition: r.league_position, leagueSize: r.league_size,
  leagueTable: r.league_table ?? undefined, competitions: r.competitions ?? undefined, rivalDetails: r.rival_details ?? undefined, importedFrom: r.imported_from ?? undefined, createdAt: r.created_at, updatedAt: r.updated_at,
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

const fromArticle = (a: Partial<Article>): Row => {
  const r: Row = {};
  const map: Record<string, string> = {
    headline: "headline", subheadline: "subheadline", body: "body", journalist: "journalist", publication: "publication",
    publishedAt: "published_at", category: "category", tags: "tags", favourite: "favourite", saved: "saved",
    source: "source", eventId: "event_id",
  };
  for (const [k, col] of Object.entries(map)) if (k in a) r[col] = (a as Row)[k];
  return r;
};

function check(res: { data: unknown; error: { message: string } | null }): any {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

export const supabaseStore: DataStore = {
  mode: "supabase",
  async listSaves() {
    const rows = check(await getSupabase().from("saves").select("*").order("updated_at", { ascending: false }));
    return (rows as Row[]).map(toSave);
  },
  async createSave(input) {
    const row = check(await getSupabase().from("saves").insert(fromSave(input)).select().single());
    const save = toSave(row as Row);
    // Seed the club, manager, rivalries and the appointment event so the save has a history from day one.
    const sb = getSupabase();
    await sb.from("clubs").insert({ save_id: save.id, name: save.clubName, short_name: save.clubShort, country: save.country, league: save.league, is_user_club: true });
    await sb.from("managers").insert({ save_id: save.id, name: save.managerName, is_user_manager: true, appointed_on: save.currentDate });
    if (save.rivals.length) await sb.from("rivalries").insert(save.rivals.map((r) => ({ save_id: save.id, rival_club: r })));
    return save;
  },
  async updateSave(id, patch) {
    const row = check(await getSupabase().from("saves").update({ ...fromSave(patch), updated_at: new Date().toISOString() }).eq("id", id).select().single());
    return toSave(row as Row);
  },
  async deleteSave(id) {
    check(await getSupabase().from("saves").delete().eq("id", id));
  },
  async listEvents(saveId) {
    const rows = check(await getSupabase().from("events").select("*").eq("save_id", saveId).order("event_date", { ascending: false }));
    return (rows as Row[]).map(toEvent);
  },
  async addEvent(saveId, e) {
    const [ev] = await supabaseStore.addEvents(saveId, [e]);
    return ev;
  },
  async addEvents(saveId, inputs) {
    if (!inputs.length) return [];
    const sb = getSupabase();
    const rows = check(
      await sb.from("events").insert(inputs.map((e) => ({
        save_id: saveId, type: e.type, title: e.title, description: e.description ?? null, event_date: e.date,
        players: e.players, clubs: e.clubs, importance: e.importance, match: e.match ?? null, transfer: e.transfer ?? null,
        external_key: e.externalKey ?? null,
      }))).select(),
    ) as Row[];
    // Rows come back in insert order.
    const matches = inputs.flatMap((e, i) => (e.match ? [{ e, m: e.match, id: rows[i].id }] : []));
    if (matches.length) {
      check(await sb.from("matches").insert(matches.map(({ e, m, id }) => ({
        save_id: saveId, event_id: id, match_date: e.date, home_team: m.homeTeam, away_team: m.awayTeam,
        home_score: m.homeScore, away_score: m.awayScore, competition: m.competition, scorers: m.scorers ?? [],
        red_cards: m.redCards ?? [], injuries: m.injuries ?? [], key_events: m.keyEvents ?? null,
        tactical_context: m.tacticalContext ?? null, manager_comments: m.managerComments ?? null,
      }))));
    }
    const transfers = inputs.flatMap((e, i) => (e.transfer ? [{ t: e.transfer, id: rows[i].id }] : []));
    if (transfers.length) {
      check(await sb.from("transfers").insert(transfers.map(({ t, id }) => ({
        save_id: saveId, event_id: id, player: t.player, age: t.age ?? null, position: t.position ?? null,
        from_club: t.fromClub, to_club: t.toClub, fee: t.fee ?? null, contract: t.contract ?? null, status: t.status ?? null,
      }))));
    }
    return rows.map(toEvent);
  },
  async deleteEvent(id) {
    check(await getSupabase().from("events").delete().eq("id", id));
  },
  async listArticles(saveId) {
    const rows = check(await getSupabase().from("articles").select("*").eq("save_id", saveId).order("published_at", { ascending: false }));
    return (rows as Row[]).map(toArticle);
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
    const rows = check(await getSupabase().from("press_conferences").select("*").eq("save_id", saveId).order("held_on", { ascending: false }));
    return (rows as Row[]).map(toPress);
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
    const rows = check(await getSupabase().from("fan_feeds").select("*").eq("save_id", saveId).order("created_at", { ascending: false }));
    return (rows as Row[]).map(toFeed);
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
