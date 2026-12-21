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
import type { Article, ArticleDraft, Fixture, LeagueRow, Save, SaveEvent, SaveEventInput, SaveInput } from "@/lib/types";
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
  selectSave(id: string): void;
  createSave(input: SaveInput): Promise<Save>;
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
    if (!id) { setEvents([]); setArticles([]); setFixtures([]); return; }
    const [e, a, f] = await Promise.all([store.listEvents(id), store.listArticles(id), store.listFixtures(id)]);
    setEvents(e); setArticles(a); setFixtures(f);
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
      const history = events.filter((e) => e.id !== event.id && e.date <= event.date);
      const context = buildStoryContext(save, history, event);
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session) headers.Authorization = `Bearer ${session.access_token}`;
      const res = await fetch("/api/articles/generate", {
        method: "POST", headers,
        body: JSON.stringify({ save, event, context, angle: opts?.angle, variant: opts?.variant ?? 0 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Generation failed");
      return data;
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
