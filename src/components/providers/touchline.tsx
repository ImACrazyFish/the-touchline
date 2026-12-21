"use client";
import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { ArticleAngle } from "@/lib/ai/prompt";
import { buildTable } from "@/lib/demo-data";
import { buildStoryContext } from "@/lib/memory";
import { localStore, resetDemoData } from "@/lib/store/local-store";
import { supabaseStore } from "@/lib/store/supabase-store";
import type { DataStore, NewArticle } from "@/lib/store/types";
import { getSupabase, supabaseConfigured } from "@/lib/supabase/client";
import { PRESS_KIND_LABEL } from "@/lib/ai/media";
import { buildImportPlan, type CompetitionNames } from "@/lib/fm-import/map";
import type { FmSaveSummary } from "@/lib/fm-import/types";
import { buildYearReview, reviewEventFor, reviewEventInput, seasonLabel, seasonsDueForReview } from "@/lib/review/year-review";
import type { Article, ArticleDraft, FanFeed, FanMood, FanPost, Fixture, LeagueRow, PressConference, PressExchange, PressKind, PressQuestion, ResponseStyle, Save, SaveEvent, SaveEventInput, SaveInput } from "@/lib/types";
import { useToast } from "./toast";

const ACTIVE_KEY = "touchline:active-save";

interface Status { ai: boolean; database: boolean }

interface TouchlineState {
  ready: boolean;
  mode: DataStore["mode"];
  status: Status;
  session: Session | null;
  needsAuth: boolean;
  saves: Save[];
  save: Save | null;
  events: SaveEvent[];
  articles: Article[];
  fixtures: Fixture[];
  table: LeagueRow[];
  pressConferences: PressConference[];
  fanFeeds: FanFeed[];
  askPressQuestions(kind: PressKind, opts: { topic?: SaveEvent; fixture?: Fixture }): Promise<{ questions: PressQuestion[]; source: "ai" | "demo" }>;
  answerPressQuestion(kind: PressKind, q: PressQuestion, style: ResponseStyle, note: string, previous: PressExchange[]): Promise<string>;
  savePressConference(kind: PressKind, exchanges: PressExchange[], topic?: SaveEvent): Promise<PressConference>;
  deletePressConference(id: string): Promise<void>;
  generateFanFeed(topic: SaveEvent, moods: FanMood[]): Promise<{ posts: FanPost[]; source: "ai" | "demo" }>;
  saveFanFeed(topic: SaveEvent, posts: FanPost[], source: "ai" | "demo"): Promise<FanFeed>;
  deleteFanFeed(id: string): Promise<void>;
  selectSave(id: string): void;
  createSave(input: SaveInput): Promise<Save>;
  /** Create a save from a .fm file, or bring an existing save up to date with a newer copy of it. */
  importFmSave(
    summary: FmSaveSummary, input: SaveInput, names: CompetitionNames,
    opts?: { intoSaveId?: string; autoWrite?: boolean; onProgress?: (text: string) => void },
  ): Promise<{ save: Save; added: number; fixtures: number; stories: number; review?: string }>;
  /** Write (or rewrite) the Year in Review for the season that starts in `year`. */
  writeYearReview(year: number, onProgress?: (text: string) => void): Promise<SaveEvent>;
  updateSave(patch: Partial<SaveInput>): Promise<void>;
  deleteSave(id: string): Promise<void>;
  addEvent(input: SaveEventInput): Promise<SaveEvent>;
  deleteEvent(id: string): Promise<void>;
  generateDraft(event: SaveEvent, opts?: { angle?: ArticleAngle; variant?: number }): Promise<{ draft: ArticleDraft; source: Article["source"] }>;
  publishArticle(draft: ArticleDraft, meta: { event?: SaveEvent; source: Article["source"] }): Promise<Article>;
  updateArticle(id: string, patch: Partial<Article>): Promise<void>;
  deleteArticle(id: string): Promise<void>;
  resetDemo(): Promise<void>;
  signOut(): Promise<void>;
}

const Ctx = createContext<TouchlineState | null>(null);

export function TouchlineProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const store: DataStore = supabaseConfigured ? supabaseStore : localStore;
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<Status>({ ai: false, database: supabaseConfigured });
  const [session, setSession] = useState<Session | null>(null);
  const [authChecked, setAuthChecked] = useState(!supabaseConfigured);
  const [saves, setSaves] = useState<Save[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [events, setEvents] = useState<SaveEvent[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [pressConferences, setPress] = useState<PressConference[]>([]);
  const [fanFeeds, setFeeds] = useState<FanFeed[]>([]);

  // Server capabilities (is an OpenAI key configured?)
  useEffect(() => {
    fetch("/api/status").then((r) => r.json()).then(setStatus).catch(() => {});
  }, []);

  // Auth (Supabase mode only)
  useEffect(() => {
    if (!supabaseConfigured) return;
    const sb = getSupabase();
    sb.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthChecked(true);
    });
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const needsAuth = supabaseConfigured && authChecked && !session;

  const loadSaves = useCallback(async () => {
    const list = await store.listSaves();
    setSaves(list);
    const stored = typeof window !== "undefined" ? window.localStorage.getItem(ACTIVE_KEY) : null;
    const next = list.find((s) => s.id === stored)?.id ?? list[0]?.id ?? null;
    setActiveId(next);
    return next;
  }, [store]);

  const loadSaveData = useCallback(async (id: string | null) => {
    if (!id) { setEvents([]); setArticles([]); setFixtures([]); setPress([]); setFeeds([]); return; }
    const [e, a, f, p, fd] = await Promise.all([
      store.listEvents(id), store.listArticles(id), store.listFixtures(id), store.listPressConferences(id), store.listFanFeeds(id),
    ]);
    setEvents(e); setArticles(a); setFixtures(f);
    setPress(p.sort((x, y) => y.heldOn.localeCompare(x.heldOn) || y.createdAt.localeCompare(x.createdAt)));
    setFeeds(fd.sort((x, y) => y.createdAt.localeCompare(x.createdAt)));
  }, [store]);

  useEffect(() => {
    if (!authChecked || needsAuth) return;
    let cancelled = false;
    (async () => {
      try {
        const id = await loadSaves();
        if (!cancelled) await loadSaveData(id);
      } catch (err) {
        toast("error", `Couldn't load your saves: ${(err as Error).message}`);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, [authChecked, needsAuth, loadSaves, loadSaveData, toast]);

  const save = saves.find((s) => s.id === activeId) ?? null;
  const sortedEvents = useMemo(() => [...events].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)), [events]);
  const sortedArticles = useMemo(() => [...articles].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || b.createdAt.localeCompare(a.createdAt)), [articles]);
  const table = useMemo(() => (save ? buildTable(save, events) : []), [save, events]);

  const selectSave = useCallback((id: string) => {
    window.localStorage.setItem(ACTIVE_KEY, id);
    setActiveId(id);
    loadSaveData(id).catch((err) => toast("error", (err as Error).message));
  }, [loadSaveData, toast]);

  /** POST to one of our AI routes, with the user's token when accounts are on. */
  const aiPost = useCallback(async <T,>(path: string, body: unknown): Promise<T> => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (session) headers.Authorization = `Bearer ${session.access_token}`;
    const res = await fetch(path, { method: "POST", headers, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? "Something went wrong. Please try again.");
    return data as T;
  }, [session]);

  const contextFor = (incoming: Partial<SaveEvent>) => {
    const date = incoming.date ?? save!.currentDate;
    return buildStoryContext(save!, events.filter((e) => e.id !== incoming.id && e.date <= date), incoming);
  };

  /**
   * The automatic newsroom: after an import, write match reports for the newest results, stories
   * for transfers, injuries and bids, a season round-up, and fan reactions to the latest match.
   */
  const writeNewsroom = async (target: Save, history: SaveEvent[], created: SaveEvent[], onProgress?: (t: string) => void) => {
    const newest = (list: SaveEvent[], n: number) => [...list].sort((a, b) => b.date.localeCompare(a.date)).slice(0, n);
    const matches = newest(created.filter((e) => e.type === "match_result"), 5);
    const moves = newest(created.filter((e) => e.type === "signing" || e.type === "sale"), 4);
    const injuries = newest(created.filter((e) => e.type === "injury" && e.importance >= 2), 2);
    const rumours = newest(created.filter((e) => e.type === "transfer_rumour"), 3);
    const roundUp = newest(created.filter((e) => e.type === "milestone" && e.externalKey?.startsWith("fm:snapshot")), 1);
    const jobs: { event: SaveEvent; angle: ArticleAngle }[] = [
      ...matches.map((event) => ({ event, angle: "match_report" as const })),
      ...moves.map((event) => ({ event, angle: "transfer" as const })),
      ...rumours.map((event) => ({ event, angle: "transfer" as const })),
      ...injuries.map((event) => ({ event, angle: "news" as const })),
      ...roundUp.map((event) => ({ event, angle: "analysis" as const })),
    ];
    // A match counts towards its own form and streak ("now unbeaten in five").
    const ctx = (e: SaveEvent) => buildStoryContext(target, history.filter((h) => (h.id !== e.id || e.type === "match_result") && h.date <= e.date), e);
    let written = 0;
    for (const [i, { event, angle }] of jobs.entries()) {
      onProgress?.(`Writing story ${i + 1} of ${jobs.length}: ${event.title}`);
      try {
        const { draft, source } = await aiPost<{ draft: ArticleDraft; source: Article["source"] }>("/api/articles/generate", { save: target, event, context: ctx(event), angle, variant: 0 });
        await store.addArticle(target.id, { ...draft, eventId: event.id, publishedAt: event.date, source });
        written++;
      } catch { /* one failed story must not stop the rest */ }
    }
    const latest = matches[0];
    if (latest?.match) {
      onProgress?.("Gathering fan reactions to the latest match");
      const m = latest.match;
      const home = m.homeTeam === target.clubName;
      const diff = (home ? m.homeScore - m.awayScore : m.awayScore - m.homeScore);
      const moods: FanMood[] = diff > 0 ? ["Happy", "Optimistic", "Sarcastic"] : diff < 0 ? ["Angry", "Worried", "Sarcastic"] : ["Worried", "Sarcastic", "Optimistic"];
      try {
        const { posts, source } = await aiPost<{ posts: FanPost[]; source: "ai" | "demo" }>("/api/fans/generate", { save: target, context: ctx(latest), topic: latest, moods, count: 10 });
        await store.addFanFeed(target.id, { eventId: latest.id, topic: latest.title, posts, source });
      } catch { /* fans can wait */ }
    }
    return written;
  };

  /**
   * Year in Review: anchor the season in the history with one milestone event dated 1 July,
   * then file the long-form verdict, the player report card and the fans' end-of-season feed.
   */
  const produceYearReview = async (target: Save, history: SaveEvent[], year: number, onProgress?: (t: string) => void) => {
    const review = buildYearReview(target, history, year);
    const input = reviewEventInput(target, review);
    const old = reviewEventFor(history, year);
    if (old) {
      // A rewrite replaces the earlier pieces, so the review never shows two verdicts.
      const [oldArticles, oldFeeds] = await Promise.all([store.listArticles(target.id), store.listFanFeeds(target.id)]);
      await Promise.all([
        ...oldArticles.filter((a) => a.eventId === old.id).map((a) => store.deleteArticle(a.id)),
        ...oldFeeds.filter((f) => f.eventId === old.id).map((f) => store.deleteFanFeed(f.id)),
        store.deleteEvent(old.id),
      ]);
    }
    const ev = await store.addEvent(target.id, input);
    const ctx = buildStoryContext(target, history.filter((h) => h.date <= ev.date && h.id !== old?.id), ev);
    onProgress?.(`Writing the ${review.label} Year in Review`);
    let written = 0;
    try {
      const out = await aiPost<{ verdict: ArticleDraft; reportCard: ArticleDraft; source: Article["source"] }>("/api/review/write", { save: target, review, context: ctx });
      for (const draft of [out.verdict, out.reportCard]) {
        await store.addArticle(target.id, { ...draft, eventId: ev.id, publishedAt: ev.date, source: out.source });
        written++;
      }
    } catch { /* the page still shows the numbers */ }
    onProgress?.("Gathering the fans' verdict on the season");
    try {
      const rec = review.record;
      const moods: FanMood[] = rec.won / Math.max(1, rec.played) >= 0.5 ? ["Happy", "Optimistic", "Sarcastic", "Worried"] : ["Angry", "Worried", "Sarcastic", "Optimistic"];
      const { posts, source } = await aiPost<{ posts: FanPost[]; source: "ai" | "demo" }>("/api/fans/generate", { save: target, context: ctx, topic: ev, moods, count: 12 });
      await store.addFanFeed(target.id, { eventId: ev.id, topic: `The ${review.label} season`, posts, source });
    } catch { /* fans can wait */ }
    return { event: ev, written };
  };

  const value: TouchlineState = {
    ready: ready || needsAuth,
    mode: store.mode,
    status,
    session,
    needsAuth,
    saves,
    save,
    events: sortedEvents,
    articles: sortedArticles,
    fixtures,
    table,
    pressConferences,
    fanFeeds,
    async askPressQuestions(kind, { topic, fixture }) {
      if (!save) throw new Error("No active save.");
      // Include the topic itself: after a match, the streak should count that match.
      const context = contextFor({ date: topic?.date ?? save.currentDate, players: topic?.players ?? [], clubs: topic?.clubs ?? (fixture ? [fixture.opponent] : []) });
      return aiPost("/api/press/questions", { save, kind, context, topic, fixture });
    },
    async answerPressQuestion(kind, question, style, note, previous) {
      if (!save) throw new Error("No active save.");
      const context = contextFor({ date: save.currentDate, players: [], clubs: [] });
      const res = await aiPost<{ answer: string }>("/api/press/answer", {
        save, kind, context, question, style, note, previous: previous.map((p) => ({ question: p.question, answer: p.answer })),
      });
      return res.answer;
    },
    async savePressConference(kind, exchanges, topic) {
      if (!save) throw new Error("No active save.");
      const heldOn = topic?.date ?? save.currentDate;
      const boldest = exchanges.find((x) => x.style === "Aggressive" || x.style === "Honest") ?? exchanges[0];
      // The presser becomes part of the save's history, so later stories can quote it.
      const ev = await store.addEvent(save.id, {
        type: "press_conference",
        title: `${PRESS_KIND_LABEL[kind]} press conference${topic ? ` after ${topic.title}` : ""}`,
        description: boldest ? `${save.managerName} (${boldest.style.toLowerCase()}) on "${boldest.question}": "${boldest.answer}"` : undefined,
        date: heldOn,
        players: topic?.players ?? [],
        clubs: topic?.clubs ?? [],
        importance: exchanges.some((x) => x.style === "Aggressive") ? 2 : 1,
      });
      setEvents((x) => [ev, ...x]);
      const pc = await store.addPressConference(save.id, { kind, heldOn, exchanges, eventId: ev.id, topicEventId: topic?.id });
      setPress((x) => [pc, ...x]);
      return pc;
    },
    async deletePressConference(id) {
      const pc = pressConferences.find((p) => p.id === id);
      await store.deletePressConference(id);
      if (pc?.eventId) { await store.deleteEvent(pc.eventId); setEvents((x) => x.filter((e) => e.id !== pc.eventId)); }
      setPress((x) => x.filter((p) => p.id !== id));
    },
    async generateFanFeed(topic, moods) {
      if (!save) throw new Error("No active save.");
      return aiPost("/api/fans/generate", { save, context: contextFor(topic), topic, moods, count: 10 });
    },
    async saveFanFeed(topic, posts, source) {
      if (!save) throw new Error("No active save.");
      const feed = await store.addFanFeed(save.id, { eventId: topic.id, topic: topic.title, posts, source });
      setFeeds((x) => [feed, ...x]);
      return feed;
    },
    async deleteFanFeed(id) {
      await store.deleteFanFeed(id);
      setFeeds((x) => x.filter((f) => f.id !== id));
    },
    selectSave,
    async createSave(input) {
      const s = await store.createSave(input);
      await store.addEvent(s.id, {
        type: "appointment", title: `${s.managerName} appointed ${s.clubName} manager`, date: s.currentDate,
        players: [], clubs: [], importance: 3, description: `Takes charge ahead of the ${s.season} season.`,
      });
      setSaves((x) => [s, ...x]);
      selectSave(s.id);
      return s;
    },
    async importFmSave(summary, input, names, opts = {}) {
      const { intoSaveId, autoWrite = true, onProgress } = opts;
      const plan = buildImportPlan(summary, input, names);
      const importedFrom = { game: summary.game, build: summary.build, importedAt: new Date().toISOString(), ...(summary.club?.tactic ? { tactic: summary.club.tactic } : {}) };
      let target: Save;
      let fresh = plan.events;
      onProgress?.("Saving your career");
      if (intoSaveId) {
        target = await store.updateSave(intoSaveId, {
          currentDate: input.currentDate, season: input.season, leaguePosition: input.leaguePosition,
          leagueSize: input.leagueSize, leagueTable: plan.table, competitions: plan.competitions, importedFrom, style: input.style,
          ...(summary.club?.rivals?.length ? { rivals: input.rivals } : {}),
          ...(summary.club?.finances || summary.club?.wageBill ? { wageBudget: input.wageBudget, transferBudget: input.transferBudget } : {}),
        });
        const known = new Set((await store.listEvents(intoSaveId)).map((e) => e.externalKey).filter(Boolean));
        fresh = plan.events.filter((e) => !e.externalKey || !known.has(e.externalKey));
        setSaves((x) => x.map((y) => (y.id === target.id ? target : y)));
      } else {
        target = await store.createSave({ ...input, leagueTable: plan.table, competitions: plan.competitions, importedFrom });
        setSaves((x) => [target, ...x]);
      }
      const created = await store.addEvents(target.id, fresh);
      await store.replaceFixtures(target.id, plan.fixtures);
      let stories = 0;
      let review: string | undefined;
      if (autoWrite && created.length) {
        let history = await store.listEvents(target.id);
        stories = await writeNewsroom(target, history, created, onProgress);
        // Passing 1 July closes a season: write its Year in Review (only the newest, once).
        const due = seasonsDueForReview(target, history)[0];
        if (due !== undefined) {
          history = await store.listEvents(target.id);
          const out = await produceYearReview(target, history, due, onProgress);
          stories += out.written;
          review = seasonLabel(due);
        }
      }
      window.localStorage.setItem(ACTIVE_KEY, target.id);
      setActiveId(target.id);
      await loadSaveData(target.id);
      return { save: target, added: created.length, fixtures: plan.fixtures.length, stories, review };
    },
    async writeYearReview(year, onProgress) {
      if (!save) throw new Error("No active save.");
      const history = await store.listEvents(save.id);
      const { event } = await produceYearReview(save, history, year, onProgress);
      await loadSaveData(save.id);
      return event;
    },
    async updateSave(patch) {
      if (!save) return;
      const s = await store.updateSave(save.id, patch);
      setSaves((x) => x.map((y) => (y.id === s.id ? s : y)));
    },
    async deleteSave(id) {
      await store.deleteSave(id);
      const rest = saves.filter((s) => s.id !== id);
      setSaves(rest);
      if (activeId === id) {
        const next = rest[0]?.id ?? null;
        if (next) selectSave(next);
        else { setActiveId(null); await loadSaveData(null); }
      }
    },
    async addEvent(input) {
      if (!save) throw new Error("Create or select a save first.");
      const ev = await store.addEvent(save.id, input);
      setEvents((x) => [ev, ...x]);
      return ev;
    },
    async deleteEvent(id) {
      await store.deleteEvent(id);
      setEvents((x) => x.filter((e) => e.id !== id));
    },
    async generateDraft(event, opts) {
      if (!save) throw new Error("No active save.");
      return aiPost("/api/articles/generate", { save, event, context: contextFor(event), angle: opts?.angle, variant: opts?.variant ?? 0 });
    },
    async publishArticle(draft, meta) {
      if (!save) throw new Error("No active save.");
      const input: NewArticle = { ...draft, eventId: meta.event?.id, publishedAt: meta.event?.date ?? save.currentDate, source: meta.source };
      const a = await store.addArticle(save.id, input);
      setArticles((x) => [a, ...x]);
      return a;
    },
    async updateArticle(id, patch) {
      const a = await store.updateArticle(id, patch);
      setArticles((x) => x.map((y) => (y.id === id ? a : y)));
    },
    async deleteArticle(id) {
      await store.deleteArticle(id);
      setArticles((x) => x.filter((a) => a.id !== id));
    },
    async resetDemo() {
      resetDemoData();
      window.localStorage.removeItem(ACTIVE_KEY);
      const id = await loadSaves();
      await loadSaveData(id);
    },
    async signOut() {
      if (supabaseConfigured) await getSupabase().auth.signOut();
    },
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTouchline() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTouchline must be used inside TouchlineProvider");
  return v;
}
