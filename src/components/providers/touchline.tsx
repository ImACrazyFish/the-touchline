"use client";
import { isAuthRetryableFetchError, type Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { ArticleAngle } from "@/lib/ai/prompt";
import { buildTable } from "@/lib/demo-data";
import { writeDemoArticle } from "@/lib/ai/demo-writer";
import { storyExcerpt } from "@/lib/ai/story-craft";
import { cupWinEvent, matchSpecial, shootoutKey, unsettledFinals, type Special } from "@/lib/moments";
import { buildPeriodReport } from "@/lib/period";
import { buildStoryContext } from "@/lib/memory";
import { hubMembers, sameCareer } from "@/lib/league-hub";
import { mergeNameBook, readNameBook } from "@/lib/fm-import/names";
import { localStore, resetDemoData } from "@/lib/store/local-store";
import { moveBrowserSaves } from "@/lib/store/move-browser-saves";
import { supabaseStore } from "@/lib/store/supabase-store";
import type { AccountPrefs, DataStore, NewArticle } from "@/lib/store/types";
import { getSupabase, supabaseConfigured } from "@/lib/supabase/client";
import { openDeviceLink } from "@/lib/supabase/device-link";
import { buildImportPlan, leagueKey, squadFrom, type CompetitionNames } from "@/lib/fm-import/map";
import { idBook, mergeIdBook, rememberIds } from "@/lib/fm-graphics/ids";
import type { FmSaveSummary } from "@/lib/fm-import/types";
import { chapterEventFor, chapterEventInput, chapterFacts, chapterPlans, previousChapters, type ChapterPlan } from "@/lib/documentary/chapters";
import { buildEdition, derbyFacts, editionEventInput, frontFacts, publishedEditions, type FrontPage, type PaperRequest } from "@/lib/newspaper/edition";
import { writeDemoDerby, writeDemoFront } from "@/lib/newspaper/writer";
import { buildPlayerProfile, playerFacts } from "@/lib/players";
import { rivalryFacts, rivalryReport } from "@/lib/rivalry";
import { buildYearReview, reviewEventFor, reviewEventInput, seasonLabel, seasonsDueForReview } from "@/lib/review/year-review";
import type { Article, ArticleDraft, FanFeed, FanMood, FanPost, Fixture, LeagueRow, Save, SaveEvent, SaveEventInput, SaveInput } from "@/lib/types";
import { useToast } from "./toast";

const ACTIVE_KEY = "touchline:active-save";

interface Status { ai: boolean; database: boolean; provider?: "gemini" | "openai" | null; model?: string | null }

/** Gemini's free tier allows about 15 requests a minute: keep AI calls at least this far apart. */
const GEMINI_GAP_MS = 4_500;

const READ_ONLY = "This career is shared with you to read. Only the person who imported it can change it.";

/** Everything that writes goes through here: there is a save, and it is yours. (The database checks too.) */
function assertOwn(save: Save | null): asserts save is Save {
  if (!save) throw new Error("No active save.");
  if (save.shared) throw new Error(READ_ONLY);
}

interface TouchlineState {
  ready: boolean;
  mode: DataStore["mode"];
  status: Status;
  /** What links this browser to your clubs in the database. Kept by the browser: there is no login. */
  session: Session | null;
  /** There is a database, but this browser isn't linked to it: it keeps its own saves until you open your private link. */
  unlinked: boolean;
  /** Set while this browser's own saves are being moved to the database. */
  moving: string | null;
  /** Why the last story came from the built-in writer although the AI is on. Clears when the AI writes again. */
  aiIssue: string | null;
  /** Why the saves could not be loaded or moved. Stays on screen, so an empty app never looks like lost saves. */
  loadError: string | null;
  /** False for a career someone shared with you: read along, but nothing to write, sync or edit. */
  canEdit: boolean;
  /** Load the list of saves again. */
  refreshSaves(): Promise<void>;
  saves: Save[];
  save: Save | null;
  events: SaveEvent[];
  articles: Article[];
  fixtures: Fixture[];
  table: LeagueRow[];
  fanFeeds: FanFeed[];
  /** Write and publish an analysis of the last month or three months. */
  writeFormAnalysis(months: 1 | 3): Promise<Article>;
  /** The fan reactions under an article: written once, then kept with the story. `fresh` writes a new set. */
  articleFanFeed(article: Article, opts?: { fresh?: boolean }): Promise<FanFeed>;
  /** Cup finals that went to penalties, whose shootout the save doesn't record. */
  unsettledFinals: SaveEvent[];
  /** The user tells us who won a final's shootout: a trophy (with its feature) or a final defeat. */
  settleShootout(eventId: string, won: boolean): Promise<void>;
  /** Switch to another club. The current one stays on screen until the new one's stories and events are loaded. */
  selectSave(id: string): Promise<void>;
  /** The club being switched to, while it loads. */
  switchingTo: string | null;
  /** Another save's events and articles, without switching to it. */
  peekSave(id: string): Promise<{ events: SaveEvent[]; articles: Article[] }>;
  /** Write a feature on one player from his profile, filed in the newsroom. */
  writePlayerFeature(name: string): Promise<Article>;
  createSave(input: SaveInput): Promise<Save>;
  /** Create a save from a .fm file, or bring an existing save up to date with a newer copy of it. */
  importFmSave(
    summary: FmSaveSummary, input: SaveInput, names: CompetitionNames,
    /** `background` leaves the active save as it is, for importing other managers of the same file. */
    opts?: { intoSaveId?: string; autoWrite?: boolean; background?: boolean; onProgress?: (text: string) => void },
  ): Promise<{ save: Save; added: number; fixtures: number; stories: number; review?: string }>;
  /** Write the league newspaper for the latest in-game date. False when nobody has played since the last edition. */
  publishNewspaper(onProgress?: (text: string) => void): Promise<boolean>;
  /** Write (or rewrite) the Year in Review for the season that starts in `year`. */
  writeYearReview(year: number, onProgress?: (text: string) => void): Promise<SaveEvent>;
  /** Write (or rewrite) a documentary chapter. Returns the chapter's article. */
  writeChapter(plan: ChapterPlan, variant?: number): Promise<Article>;
  /** Write a long read on one rivalry, filed in the newsroom. */
  writeRivalryFeature(rival: string): Promise<Article>;
  updateSave(patch: Partial<SaveInput>): Promise<void>;
  deleteSave(id: string): Promise<void>;
  addEvent(input: SaveEventInput): Promise<SaveEvent>;
  deleteEvent(id: string): Promise<void>;
  generateDraft(event: SaveEvent, opts?: { angle?: ArticleAngle; variant?: number }): Promise<{ draft: ArticleDraft; source: Article["source"] }>;
  publishArticle(draft: ArticleDraft, meta: { event?: SaveEvent; source: Article["source"] }): Promise<Article>;
  updateArticle(id: string, patch: Partial<Article>): Promise<void>;
  /** Can this story be rewritten by the AI from its event? (Chapters and reviews have their own writers.) */
  canRewrite(article: Article): boolean;
  /** Rewrite a story with the AI, from the same event. Resolves false when the AI wasn't available. */
  rewriteWithAI(article: Article): Promise<boolean>;
  deleteArticle(id: string): Promise<void>;
  resetDemo(): Promise<void>;
}

const Ctx = createContext<TouchlineState | null>(null);

const REWRITABLE = new Set<SaveEvent["type"]>(["match_result", "signing", "sale", "transfer_rumour", "injury", "trophy", "relegation", "milestone"]);

export function TouchlineProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [ready, setReady] = useState(false);
  const [server, setServer] = useState<Status>({ ai: false, database: supabaseConfigured });
  const [session, setSession] = useState<Session | null>(null);
  const [authChecked, setAuthChecked] = useState(!supabaseConfigured);
  const [moving, setMoving] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saves, setSaves] = useState<Save[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [switchingTo, setSwitchingTo] = useState<string | null>(null);
  const [allEvents, setEvents] = useState<SaveEvent[]>([]);
  const [allArticles, setArticles] = useState<Article[]>([]);
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [allFeeds, setFeeds] = useState<FanFeed[]>([]);
  // A story that finishes writing after you switched clubs belongs to the other club, not on this screen.
  const events = useMemo(() => allEvents.filter((e) => e.saveId === activeId), [allEvents, activeId]);
  const articles = useMemo(() => allArticles.filter((a) => a.saveId === activeId), [allArticles, activeId]);
  const fanFeeds = useMemo(() => allFeeds.filter((f) => f.saveId === activeId), [allFeeds, activeId]);

  // Server capabilities (is an OpenAI key configured?)
  useEffect(() => {
    fetch("/api/status").then((r) => r.json()).then(setServer).catch(() => {});
  }, []);

  // Is this browser linked to the database? (Only when there is one.)
  useEffect(() => {
    if (!supabaseConfigured) return;
    const sb = getSupabase();
    let cancelled = false;
    let stop = () => {};
    (async () => {
      const problem = await openDeviceLink();
      const { data, error } = await sb.auth.getSession();
      if (cancelled) return;
      if (problem) toast("error", problem);
      if (error && isAuthRetryableFetchError(error)) {
        // Offline, not unlinked: showing this browser's own saves now would look like lost clubs.
        setLoadError("Couldn't reach the database, so your clubs can't be shown right now. Nothing is lost.");
        setReady(true);
        return;
      }
      setSession(data.session);
      setAuthChecked(true);
      const sub = sb.auth.onAuthStateChange((_e, s) => setSession(s));
      stop = () => sub.data.subscription.unsubscribe();
    })();
    return () => { cancelled = true; stop(); };
  }, [toast]);

  const userId = session?.user.id ?? null;
  const unlinked = supabaseConfigured && authChecked && !session;
  const store: DataStore = userId ? supabaseStore : localStore;
  // The AI allowance is for linked browsers (the server checks): anyone else gets the built-in writer.
  const status = useMemo<Status>(() => (unlinked ? { ...server, ai: false, provider: null, model: null } : server), [server, unlinked]);

  const loadSaves = useCallback(async () => {
    // Preferences are a nicety: without them the saves still load.
    const [list, prefs] = await Promise.all([store.listSaves(), store.loadPrefs().catch(() => ({}) as AccountPrefs)]);
    mergeNameBook(prefs.fmNames);
    mergeIdBook(prefs.fmNames?.ids);
    setSaves(list);
    const stored = typeof window !== "undefined" ? window.localStorage.getItem(ACTIVE_KEY) : null;
    return (list.find((s) => s.id === stored) ?? list.find((s) => s.id === prefs.activeSaveId) ?? list[0])?.id ?? null;
  }, [store]);

  /** Put a save on screen, with everything in it at once. When you tap through clubs quickly, the last tap wins. */
  const wanted = useRef<{ id: string | null }>({ id: null });
  const showSave = useCallback(async (id: string | null) => {
    const before = wanted.current;
    const mine = (wanted.current = { id });
    try {
      const [e, a, f, fd] = id
        ? await Promise.all([store.listEvents(id), store.listArticles(id), store.listFixtures(id), store.listFanFeeds(id)])
        : [[], [], [], []];
      if (wanted.current !== mine) return;
      setActiveId(id);
      setEvents(e); setArticles(a); setFixtures(f);
      setFeeds(fd.sort((x, y) => y.createdAt.localeCompare(x.createdAt)));
    } catch (err) {
      if (wanted.current === mine) wanted.current = before;
      throw err;
    }
  }, [store]);
  /** Load a save again after writing to it, unless another club is on screen by now. */
  const reloadSave = useCallback(async (id: string) => { if (wanted.current.id === id) await showSave(id); }, [showSave]);

  // Load everything once we know where the saves are.
  useEffect(() => {
    if (!authChecked) return;
    let cancelled = false;
    (async () => {
      setReady(false); // also when a private link is opened in another tab
      try {
        if (userId) {
          const { moved, failed } = await moveBrowserSaves(userId, (t) => { if (!cancelled) setMoving(t); });
          const active = moved.find((m) => m.from === window.localStorage.getItem(ACTIVE_KEY));
          if (active) window.localStorage.setItem(ACTIVE_KEY, active.to);
          if (moved.length) {
            await store.savePrefs({ fmNames: { ...readNameBook(), ids: idBook() }, ...(active ? { activeSaveId: active.to } : {}) }).catch(() => undefined);
            toast("success", `${moved.length} ${moved.length === 1 ? "career is" : "careers are"} now with your other clubs, with every story.`);
          }
          if (failed.length && !cancelled) setLoadError(`Couldn't move ${failed.map((f) => f.name).join(" and ")} to your other clubs yet. Nothing is lost: it is still in this browser. ${failed[0].reason}`);
        }
        if (cancelled) return;
        const id = await loadSaves();
        if (!cancelled) await showSave(id);
      } catch (err) {
        if (!cancelled) setLoadError(`Couldn't load your saves. ${(err as Error).message}`);
      } finally {
        if (!cancelled) { setMoving(null); setReady(true); }
      }
    })();
    return () => { cancelled = true; };
  }, [authChecked, userId, store, loadSaves, showSave, toast]);

  const save = saves.find((s) => s.id === activeId) ?? null;
  const sortedEvents = useMemo(() => [...events].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)), [events]);
  const sortedArticles = useMemo(() => [...articles].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || b.createdAt.localeCompare(a.createdAt)), [articles]);
  const table = useMemo(() => (save ? buildTable(save, events) : []), [save, events]);

  const refreshSaves = useCallback(async () => {
    await showSave(await loadSaves());
  }, [loadSaves, showSave]);

  /** Remember the active save here and in the database, so another device opens on it too. */
  const rememberActive = useCallback((id: string) => {
    window.localStorage.setItem(ACTIVE_KEY, id);
    void store.savePrefs({ activeSaveId: id }).catch(() => undefined);
  }, [store]);

  const selectSave = useCallback(async (id: string) => {
    setSwitchingTo(id);
    try {
      await showSave(id);
      if (wanted.current.id === id) rememberActive(id);
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setSwitchingTo((x) => (x === id ? null : x));
    }
  }, [rememberActive, showSave, toast]);

  const peekSave = useCallback(async (id: string) => {
    const [e, a] = await Promise.all([store.listEvents(id), store.listArticles(id)]);
    return { events: e, articles: a };
  }, [store]);

  /** POST to one of our AI routes, with this browser's token when there is a database. */
  const lastAiCall = useRef(0);
  const [aiIssue, setAiIssue] = useState<string | null>(null);
  const aiPost = useCallback(async <T,>(path: string, body: unknown): Promise<T> => {
    // On Gemini's free tier, space the calls out so a sync of 15 stories stays inside the limit.
    if (status.provider === "gemini") {
      const wait = lastAiCall.current + GEMINI_GAP_MS - Date.now();
      lastAiCall.current = Math.max(Date.now(), lastAiCall.current + GEMINI_GAP_MS);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    }
    type Answer = { error?: string; source?: "ai" | "demo"; warning?: { code: string; message: string } };
    const send = async (renew = false): Promise<Answer> => {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (userId) {
        // Ask each time: a long sync can outlive the token it started with.
        const { auth } = getSupabase();
        const { data } = await (renew ? auth.refreshSession() : auth.getSession());
        if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;
      }
      const res = await fetch(path, { method: "POST", headers, body: JSON.stringify(body) });
      const answer = (await res.json().catch(() => ({}))) as Answer;
      if (!res.ok) throw new Error(answer.error ?? `The server didn't write the story (error ${res.status}). Please try again.`);
      return answer;
    };
    try {
      let answer = await send();
      // The server didn't recognise this browser: renew its pass, once.
      if (userId && answer.warning?.code === "not_linked") answer = await send(true);
      // The built-in writer stepped in for the AI: keep saying why until the AI writes again.
      if (answer.source === "ai") setAiIssue(null);
      else if (answer.warning && userId) setAiIssue(answer.warning.message);
      return answer as T;
    } catch (err) {
      if (status.ai) setAiIssue((err as Error).message);
      throw err;
    }
  }, [status.provider, status.ai, userId]);

  /** Written documentary chapters dated up to `date`, oldest first: the save's long-term memory. */
  const chaptersBefore = (target: Save, history: SaveEvent[], arts: Article[], date: string) =>
    previousChapters(chapterPlans(target, history), history, arts, date).filter((c) => {
      const ev = history.find((e) => e.type === "documentary" && e.title.endsWith(c.label));
      return !ev || ev.date <= date;
    });

  /** `skip` leaves out a story that is about to be replaced, and other drafts on the same event never count as earlier stories. */
  const contextFor = (incoming: Partial<SaveEvent>, skip?: string) => {
    const date = incoming.date ?? save!.currentDate;
    return buildStoryContext(save!, events.filter((e) => e.id !== incoming.id && e.date <= date), incoming, {
      upcoming: fixtures, later: events.filter((e) => e.date > date), chapters: chaptersBefore(save!, events, articles, date),
      articles: articles.filter((a) => a.id !== skip && !(incoming.id && a.eventId === incoming.id)),
    });
  };

  /**
   * The automatic newsroom: after an import, write match reports for the newest results, stories
   * for transfers, injuries and bids, a season round-up, and fan reactions to the latest match.
   */
  const writeNewsroom = async (target: Save, history: SaveEvent[], created: SaveEvent[], upcoming: Omit<Fixture, "id" | "saveId">[], onProgress?: (t: string) => void) => {
    const newest = (list: SaveEvent[], n: number) => [...list].sort((a, b) => b.date.localeCompare(a.date)).slice(0, n);
    const matches = newest(created.filter((e) => e.type === "match_result"), 5);
    const moves = newest(created.filter((e) => e.type === "signing" || e.type === "sale"), 4);
    const injuries = newest(created.filter((e) => e.type === "injury" && e.importance >= 2), 2);
    const rumours = newest(created.filter((e) => e.type === "transfer_rumour"), 3);
    const roundUp = newest(created.filter((e) => e.type === "milestone" && e.externalKey?.startsWith("fm:snapshot")), 1);
    // Headline moments get a feature on top: shock wins, big wins, titles, relegation, cup wins.
    // A final won already gets a cup-win feature: no second "big win" feature on the same match.
    const trophyDays = new Set(created.filter((e) => e.type === "trophy").map((e) => e.date));
    const specials = newest(created.filter((e) => e.type === "match_result" && !trophyDays.has(e.date)), 10)
      .map((event) => ({ event, special: matchSpecial(target, event, history) }))
      .filter((x): x is { event: SaveEvent; special: Special } => Boolean(x.special))
      .slice(0, 3);
    const moments = newest(created.filter((e) => e.type === "trophy" || e.type === "relegation"), 3).map((event) => ({
      event,
      special: { kind: event.type === "relegation" ? "relegation" : event.externalKey?.startsWith("fm:title") ? "title" : "cup_win", note: event.description ?? event.title } as Special,
    }));
    const jobs: { event: SaveEvent; angle: ArticleAngle; special?: Special }[] = [
      ...moments.map(({ event, special }) => ({ event, angle: "analysis" as const, special })),
      ...matches.map((event) => ({ event, angle: "match_report" as const })),
      ...specials.map(({ event, special }) => ({ event, angle: "analysis" as const, special })),
      ...moves.map((event) => ({ event, angle: "transfer" as const })),
      ...rumours.map((event) => ({ event, angle: "transfer" as const })),
      ...injuries.map((event) => ({ event, angle: "news" as const })),
      ...roundUp.map((event) => ({ event, angle: "analysis" as const })),
    ];
    // Oldest first, so each story can pick up what the one before it started.
    jobs.sort((a, b) => a.event.date.localeCompare(b.event.date));
    // A match counts towards its own form and streak ("now unbeaten in five").
    const arts = await store.listArticles(target.id);
    const ctx = (e: SaveEvent) => buildStoryContext(target, history.filter((h) => (h.id !== e.id || e.type === "match_result") && h.date <= e.date), e, {
      upcoming, later: history.filter((h) => h.date > e.date), chapters: chaptersBefore(target, history, arts, e.date), articles: arts,
    });
    let written = 0;
    for (const [i, { event, angle, special }] of jobs.entries()) {
      onProgress?.(`Writing story ${i + 1} of ${jobs.length}: ${special ? "feature on " : ""}${event.title}`);
      const req = { save: target, event, context: ctx(event), angle, variant: 0, special };
      let out: { draft: ArticleDraft; source: Article["source"] };
      try {
        out = await aiPost<{ draft: ArticleDraft; source: Article["source"] }>("/api/articles/generate", req);
      } catch {
        // The server didn't answer at all (offline, timed out): the desk writer runs here instead,
        // so a sync never leaves a result without its story.
        out = { draft: writeDemoArticle(req), source: "demo" };
      }
      try {
        arts.push(await store.addArticle(target.id, { ...out.draft, eventId: event.id, publishedAt: event.date, source: out.source }));
        written++;
      } catch { /* one failed save must not stop the rest */ }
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
    const ctx = buildStoryContext(target, history.filter((h) => h.date <= ev.date && h.id !== old?.id), ev, { articles: await store.listArticles(target.id) });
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

  /**
   * The league newspaper: one edition about every manager in the same career as `from`. After a sync
   * (`auto`) it waits until every manager is imported and at the same in-game day, so a front page
   * never compares fresh results with old ones, and it never prints the same day twice.
   */
  const produceNewspaper = async (from: Save, auto: boolean, onProgress?: (t: string) => void): Promise<boolean> => {
    const members = hubMembers(from, await store.listSaves());
    const own = members.flatMap((m) => (m.save && !m.save.shared ? [m.save] : []));
    const days = new Set(members.map((m) => m.save?.currentDate));
    if (members.length < 2 || !own.length || (auto && days.size > 1)) return false;
    const data = Object.fromEntries(await Promise.all(members.filter((m) => m.save).map(async (m) => [m.id, await peekSave(m.id)] as const)));
    const published = publishedEditions(data);
    const edition = buildEdition(members, data, published);
    if (!edition) return false;
    const old = published.find((p) => p.edition.date === edition.date);
    if (old && auto) return false;

    // The server not answering at all must not cost the edition: the built-in writer runs here instead.
    const write = <T,>(req: PaperRequest, fallback: () => T) =>
      aiPost<T & { source: Article["source"] }>("/api/newspaper/write", req).catch(() => ({ ...fallback(), source: "demo" as const }));
    onProgress?.("Writing the league newspaper");
    const front = await write<FrontPage>({ kind: "front", edition, facts: frontFacts(edition, data) }, () => writeDemoFront(edition));
    const pieces: NewArticle[] = [{ ...front.lead, publishedAt: edition.date, source: front.source }];
    for (const derby of edition.derbies) {
      onProgress?.(`Reporting on ${derby.match.homeName} v ${derby.match.awayName}`);
      const { report, source } = await write<{ report: ArticleDraft }>({ kind: "derby", edition, derby, facts: derbyFacts(edition, derby, data) }, () => ({ report: writeDemoDerby(edition, derby) }));
      // The page finds each report by its match, so the clubs and the day are always among the tags.
      pieces.push({ ...report, tags: Array.from(new Set([derby.match.homeName, derby.match.awayName, derby.match.date, ...report.tags])), publishedAt: edition.date, source });
    }

    // Always on the oldest club, so the archive stays together.
    const home = [...own].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))[0];
    const ev = await store.addEvent(home.id, editionEventInput({ ...edition, managers: edition.managers.map((m) => ({ ...m, line: front.lines[m.clubName] })) }));
    for (const piece of pieces) await store.addArticle(home.id, { ...piece, eventId: ev.id });
    if (old) {
      await Promise.all(old.articles.map((a) => store.deleteArticle(a.id)));
      await store.deleteEvent(old.event.id);
    }
    return true;
  };

  const value: TouchlineState = {
    ready,
    mode: store.mode,
    status,
    session,
    unlinked,
    moving,
    aiIssue,
    loadError,
    canEdit: Boolean(save && !save.shared),
    refreshSaves,
    saves,
    save,
    events: sortedEvents,
    articles: sortedArticles,
    fixtures,
    table,
    fanFeeds,
    unsettledFinals: save ? unsettledFinals(save, events) : [],
    async settleShootout(eventId, won) {
      assertOwn(save);
      const ev = events.find((e) => e.id === eventId);
      const m = ev?.match;
      if (!ev || !m) throw new Error("That match is no longer in the save.");
      const home = m.homeTeam === save.clubName;
      const opp = home ? m.awayTeam : m.homeTeam;
      const us = home ? m.homeScore : m.awayScore;
      const them = home ? m.awayScore : m.homeScore;
      if (!won) {
        const lost = await store.addEvent(save.id, {
          type: "knocked_out", title: `${save.clubName} lose the ${m.competition} final on penalties`,
          description: `${opp} won the ${m.competition} final on penalties after a ${us}-${them} draw.`,
          date: ev.date, players: [], clubs: [opp], importance: 3, externalKey: shootoutKey(m.competition, ev.date, false),
        });
        setEvents((x) => [lost, ...x]);
        return;
      }
      const side = home ? "home" : "away";
      const scorers = (m.ratings ?? []).filter((p) => p.side === side && p.goals > 0).map((p) => `${p.name}${p.goals > 1 ? ` (${p.goals})` : ""}`);
      const input = cupWinEvent(save, m.competition, opp, us, them, ev.date, scorers, true)!;
      const trophy = await store.addEvent(save.id, input);
      setEvents((x) => [trophy, ...x]);
      // The same feature a sync writes for a cup win.
      const { draft, source } = await aiPost<{ draft: ArticleDraft; source: Article["source"] }>("/api/articles/generate", {
        save, event: trophy, context: contextFor(trophy), angle: "analysis", variant: 0,
        special: { kind: "cup_win", note: trophy.description ?? trophy.title } as Special,
      });
      const a = await store.addArticle(save.id, { ...draft, eventId: trophy.id, publishedAt: trophy.date, source });
      setArticles((x) => [a, ...x]);
    },
    async writeFormAnalysis(months) {
      assertOwn(save);
      const period = buildPeriodReport(save, events, months);
      // The analysis has no event of its own: a stand-in carries the date and title.
      const event: SaveEvent = {
        id: `analysis-${months}-${save.currentDate}`, saveId: save.id, type: "milestone",
        title: `Form analysis: ${period.label}`, date: save.currentDate, players: period.players.slice(0, 3).map((p) => p.name),
        clubs: [], importance: 2, createdAt: new Date().toISOString(),
      };
      const { draft, source } = await aiPost<{ draft: ArticleDraft; source: Article["source"] }>("/api/articles/generate", {
        save, event, context: contextFor({ date: save.currentDate, players: event.players, clubs: [] }), angle: "analysis", period,
      });
      const a = await store.addArticle(save.id, { ...draft, category: "Analysis", publishedAt: save.currentDate, source });
      setArticles((x) => [a, ...x]);
      return a;
    },
    peekSave,
    async writePlayerFeature(name) {
      assertOwn(save);
      const p = buildPlayerProfile(save, events, articles, name);
      if (!p) throw new Error(`${name} isn't in this save.`);
      // Like the form analysis, a feature has no event of its own: a stand-in carries the date and title.
      const event: SaveEvent = {
        id: `player-${name}-${save.currentDate}`, saveId: save.id, type: "milestone", title: `Player feature: ${name}`,
        date: save.currentDate, players: [name], clubs: [], importance: 2, createdAt: new Date().toISOString(),
      };
      const { draft, source } = await aiPost<{ draft: ArticleDraft; source: Article["source"] }>("/api/articles/generate", {
        save, event, context: contextFor({ date: save.currentDate, players: [name], clubs: [] }), angle: "analysis",
        player: { name, facts: playerFacts(save, p), story: p.story },
      });
      const a = await store.addArticle(save.id, { ...draft, category: "Feature", tags: Array.from(new Set([name, ...draft.tags])), publishedAt: save.currentDate, source });
      setArticles((x) => [a, ...x]);
      return a;
    },
    async articleFanFeed(article, opts) {
      if (!save) throw new Error("No active save.");
      // Feeds link to events (a database reference), so a story without one is matched on its headline.
      const existing = fanFeeds.find((f) => (article.eventId ? f.eventId === article.eventId : !f.eventId && f.topic === article.headline));
      if (existing && !opts?.fresh) return existing;
      assertOwn(save);
      // A story with no event behind it: the fans react to the story itself.
      const topic: SaveEvent = events.find((e) => e.id === article.eventId) ?? {
        id: article.id, saveId: save.id, type: "milestone", title: article.headline, description: article.subheadline,
        date: article.publishedAt, players: article.tags.filter((t) => t !== save.clubName), clubs: [], importance: 2, createdAt: article.createdAt,
      };
      const { posts, source } = await aiPost<{ posts: FanPost[]; source: "ai" | "demo" }>("/api/fans/generate", {
        save, context: contextFor(topic), topic, count: 8,
        article: { headline: article.headline, subheadline: article.subheadline, publication: article.publication, excerpt: storyExcerpt(article.body) },
      });
      const feed = await store.addFanFeed(save.id, { eventId: article.eventId, topic: topic.title, posts, source });
      if (existing) await store.deleteFanFeed(existing.id).catch(() => undefined);
      setFeeds((x) => [feed, ...x.filter((f) => f.id !== existing?.id)]);
      return feed;
    },
    selectSave,
    switchingTo,
    async createSave(input) {
      const s = await store.createSave(input);
      await store.addEvent(s.id, {
        type: "appointment", title: `${s.managerName} appointed ${s.clubName} manager`, date: s.currentDate,
        players: [], clubs: [], importance: 3, description: `Takes charge ahead of the ${s.season} season.`,
      });
      setSaves((x) => [s, ...x]);
      await selectSave(s.id);
      return s;
    },
    async importFmSave(summary, input, names, opts = {}) {
      const { intoSaveId, autoWrite = true, background = false, onProgress } = opts;
      const plan = buildImportPlan(summary, input, names);
      const league = leagueKey(summary);
      rememberIds(summary, { ...names, ...(league && input.league ? { [league]: input.league } : {}) }, input.country);
      const importedFrom = { game: summary.game, build: summary.build, importedAt: new Date().toISOString(), ...(summary.clubUid != null ? { clubUid: summary.clubUid } : {}), ...(summary.club?.managerName ? { managerName: summary.club.managerName } : {}), ...(summary.club?.tactic ? { tactic: summary.club.tactic } : {}),
        ...(summary.humans?.length ? { humans: summary.humans.map((h) => ({ clubUid: h.clubUid, clubName: h.clubName, managerName: h.managerName })) } : {}), ...(summary.squad.length ? { squad: squadFrom(summary) } : {}) };
      if (saves.find((s) => s.id === intoSaveId)?.shared) throw new Error(READ_ONLY);
      let target: Save;
      let fresh = plan.events;
      void store.savePrefs({ fmNames: { ...readNameBook(), ids: idBook() } }).catch(() => undefined);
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
        stories = await writeNewsroom(target, history, created, plan.fixtures, onProgress);
        // Passing 1 July closes a season: write its Year in Review (only the newest, once).
        const due = seasonsDueForReview(target, history)[0];
        if (due !== undefined) {
          history = await store.listEvents(target.id);
          const out = await produceYearReview(target, history, due, onProgress);
          stories += out.written;
          review = seasonLabel(due);
        }
      }
      if (autoWrite) {
        try {
          if (await produceNewspaper(target, true, onProgress)) toast("success", "A new edition of the league newspaper is out.");
        } catch (err) { console.error("[newspaper] not published", err); /* the import itself went fine */ }
      }
      if (!background) {
        rememberActive(target.id);
        await showSave(target.id);
      }
      return { save: target, added: created.length, fixtures: plan.fixtures.length, stories, review };
    },
    async writeChapter(plan, variant = 0) {
      assertOwn(save);
      const history = await store.listEvents(save.id);
      const arts = await store.listArticles(save.id);
      // A rewrite replaces the earlier version, so each chapter has one telling.
      const old = chapterEventFor(history, plan.key);
      if (old) {
        await Promise.all(arts.filter((a) => a.eventId === old.id).map((a) => store.deleteArticle(a.id)));
        await store.deleteEvent(old.id);
      }
      const facts = chapterFacts(save, plan, history);
      const previous = previousChapters(chapterPlans(save, history), history, arts, plan.from);
      const date = plan.complete ? plan.to : save.currentDate;
      const context = buildStoryContext(save, history.filter((e) => e.date <= date), { date, players: plan.scorers.map((s) => s.name), clubs: [] }, { chapters: previous, articles: arts.filter((a) => !old || a.eventId !== old.id) });
      const { draft, source } = await aiPost<{ draft: ArticleDraft; source: Article["source"] }>("/api/documentary/write", {
        kind: "chapter", save, chapter: { ...plan, events: [] }, facts, previous, context, variant,
      });
      const ev = await store.addEvent(save.id, chapterEventInput(save, plan));
      const a = await store.addArticle(save.id, { ...draft, eventId: ev.id, publishedAt: ev.date, source });
      await reloadSave(save.id);
      return a;
    },
    async writeRivalryFeature(rival) {
      assertOwn(save);
      const report = rivalryReport(save, events, rival);
      const facts = rivalryFacts(save, report);
      const context = contextFor({ date: save.currentDate, players: [], clubs: [rival] });
      const { draft, source } = await aiPost<{ draft: ArticleDraft; source: Article["source"] }>("/api/documentary/write", {
        kind: "rivalry", save, report: { ...report, meetings: report.meetings.slice(-12), moments: report.moments.slice(0, 15) }, facts, context,
      });
      const ev = await store.addEvent(save.id, {
        type: "documentary", title: `Rivalry feature: ${save.clubName} v ${rival}`, description: facts[0], date: save.currentDate,
        players: [], clubs: [rival], importance: 1, externalKey: `rivalry:${rival}:${save.currentDate}:${Date.now()}`,
      });
      const a = await store.addArticle(save.id, { ...draft, eventId: ev.id, publishedAt: ev.date, source });
      setEvents((x) => [ev, ...x]);
      setArticles((x) => [a, ...x]);
      return a;
    },
    async publishNewspaper(onProgress) {
      assertOwn(save);
      const done = await produceNewspaper(save, false, onProgress);
      if (done) await reloadSave(save.id);
      return done;
    },
    async writeYearReview(year, onProgress) {
      assertOwn(save);
      const history = await store.listEvents(save.id);
      const { event } = await produceYearReview(save, history, year, onProgress);
      await reloadSave(save.id);
      return event;
    },
    async updateSave(patch) {
      assertOwn(save);
      const s = await store.updateSave(save.id, patch);
      setSaves((x) => x.map((y) => (y.id === s.id ? s : y)));
    },
    async deleteSave(id) {
      if (saves.find((s) => s.id === id)?.shared) throw new Error(READ_ONLY);
      await store.deleteSave(id);
      const rest = saves.filter((s) => s.id !== id);
      if (activeId === id) {
        // Stay in the same career if there is another club left in it.
        const gone = saves.find((s) => s.id === id)!;
        const next = (rest.find((s) => sameCareer(gone, s)) ?? rest[0])?.id;
        if (next) await selectSave(next);
        else await showSave(null);
      }
      setSaves(rest);
    },
    async addEvent(input) {
      assertOwn(save);
      const ev = await store.addEvent(save.id, input);
      setEvents((x) => [ev, ...x]);
      return ev;
    },
    async deleteEvent(id) {
      assertOwn(save);
      await store.deleteEvent(id);
      setEvents((x) => x.filter((e) => e.id !== id));
    },
    async generateDraft(event, opts) {
      assertOwn(save);
      return aiPost("/api/articles/generate", { save, event, context: contextFor(event), angle: opts?.angle, variant: opts?.variant ?? 0 });
    },
    async publishArticle(draft, meta) {
      assertOwn(save);
      const input: NewArticle = { ...draft, eventId: meta.event?.id, publishedAt: meta.event?.date ?? save.currentDate, source: meta.source };
      const a = await store.addArticle(save.id, input);
      setArticles((x) => [a, ...x]);
      return a;
    },
    async updateArticle(id, patch) {
      assertOwn(save);
      const a = await store.updateArticle(id, patch);
      setArticles((x) => x.map((y) => (y.id === id ? a : y)));
    },
    canRewrite(article) {
      const ev = events.find((e) => e.id === article.eventId);
      return Boolean(ev && REWRITABLE.has(ev.type) && !(ev.type === "milestone" && !ev.externalKey?.startsWith("fm:snapshot")));
    },
    async rewriteWithAI(article) {
      assertOwn(save);
      const event = events.find((e) => e.id === article.eventId);
      if (!event) throw new Error("This story has no event to rewrite it from.");
      const earlier = events.filter((e) => e.id !== event.id && e.date <= event.date);
      // Rebuild the same brief the sync used, so a feature stays a feature and a report stays a report.
      let angle: ArticleAngle = "analysis";
      let special: Special | null | undefined;
      if (event.type === "trophy" || event.type === "relegation") {
        special = { kind: event.type === "relegation" ? "relegation" : event.externalKey?.startsWith("fm:title") ? "title" : "cup_win", note: event.description ?? event.title } as Special;
      } else if (event.type === "match_result") {
        special = article.category === "Match Report" ? null : matchSpecial(save, event, earlier);
        angle = special ? "analysis" : "match_report";
      } else if (event.type === "signing" || event.type === "sale" || event.type === "transfer_rumour") angle = "transfer";
      else if (event.type === "injury") angle = "news";
      const { draft, source } = await aiPost<{ draft: ArticleDraft; source: Article["source"] }>("/api/articles/generate", {
        save, event, context: contextFor(event, article.id), angle, variant: article.source === "ai" ? 1 : 0, special: special ?? undefined,
      });
      if (source !== "ai") return false;
      const a = await store.updateArticle(article.id, { ...draft, source: "ai" });
      setArticles((x) => x.map((y) => (y.id === article.id ? a : y)));
      return true;
    },
    async deleteArticle(id) {
      assertOwn(save);
      await store.deleteArticle(id);
      setArticles((x) => x.filter((a) => a.id !== id));
    },
    async resetDemo() {
      resetDemoData();
      window.localStorage.removeItem(ACTIVE_KEY);
      await showSave(await loadSaves());
    },
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTouchline() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTouchline must be used inside TouchlineProvider");
  return v;
}
