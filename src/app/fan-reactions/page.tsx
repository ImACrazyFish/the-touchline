"use client";
import { Check, Info, MessagesSquare, RefreshCw, Trash2, Zap } from "lucide-react";
import { useMemo, useState } from "react";
import { FanPostCard, MOOD_TONE } from "@/components/fans/fan-post";
import { useTouchline } from "@/components/providers/touchline";
import { useToast } from "@/components/providers/toast";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form";
import { EmptyState, PageHeader, Panel, PanelHeader } from "@/components/ui/panel";
import { MOODS, PERSONAS } from "@/lib/ai/media";
import { shortDate } from "@/lib/format";
import type { FanMood, FanPersona, FanPost, SaveEvent } from "@/lib/types";

interface Live { topic: SaveEvent; posts: FanPost[]; source: "ai" | "demo"; savedId?: string }

export default function FanReactionsPage() {
  const { events, fanFeeds, generateFanFeed, saveFanFeed, deleteFanFeed } = useTouchline();
  const toast = useToast();
  const topics = events.filter((e) => e.type !== "press_conference" || e.importance >= 2);
  const [topicId, setTopicId] = useState("");
  const [moods, setMoods] = useState<FanMood[]>([]);
  const [persona, setPersona] = useState<FanPersona | "All">("All");
  const [live, setLive] = useState<Live | null>(null);
  const [viewId, setViewId] = useState<string | null>(null);
  const [busy, setBusy] = useState<"gen" | "save" | null>(null);

  // What the feed shows: a fresh generation, a saved feed you picked, or the latest saved one.
  const viewing = live ?? (() => {
    const f = fanFeeds.find((x) => x.id === viewId) ?? fanFeeds[0];
    if (!f) return null;
    const topic = events.find((e) => e.id === f.eventId) ?? ({ id: f.eventId ?? f.id, title: f.topic } as SaveEvent);
    return { topic, posts: f.posts, source: f.source, savedId: f.id } as Live;
  })();

  const posts = useMemo(() => (viewing?.posts ?? []).filter((p) => persona === "All" || p.persona === persona), [viewing, persona]);

  async function generate() {
    const topic = topics.find((e) => e.id === (topicId || topics[0]?.id));
    if (!topic) return;
    setBusy("gen");
    try {
      const res = await generateFanFeed(topic, moods);
      setLive({ topic, posts: res.posts, source: res.source });
      setPersona("All");
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    if (!live) return;
    setBusy("save");
    try {
      const f = await saveFanFeed(live.topic, live.posts, live.source);
      setLive(null);
      setViewId(f.id);
      toast("success", "Feed saved.");
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="fade-in space-y-8">
      <PageHeader kicker="Fan Reactions" title="Fan reactions" description="See how supporters, rivals, pundits and the press react to anything that happens in your save." />

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <div className="space-y-6">
          <Panel>
            <PanelHeader kicker="Generate" title="What are they reacting to?" />
            <div className="space-y-5 p-5">
              <Field label="Event">
                <Select value={topicId || topics[0]?.id || ""} onChange={(e) => setTopicId(e.target.value)} disabled={!topics.length}>
                  {topics.length ? topics.map((e) => <option key={e.id} value={e.id}>{shortDate(e.date)} · {e.title}</option>) : <option>Log an event first</option>}
                </Select>
              </Field>
              <div>
                <p className="mb-2 text-xs font-medium text-fog">Moods <span className="text-mist">(none selected = natural mix)</span></p>
                <div className="flex flex-wrap gap-1.5">
                  {MOODS.map((m) => {
                    const on = moods.includes(m);
                    return (
                      <button key={m} onClick={() => setMoods(on ? moods.filter((x) => x !== m) : [...moods, m])} aria-pressed={on}
                        className={`border px-2.5 py-1 text-xs transition-colors ${on ? `border-current ${MOOD_TONE[m]} bg-panel-3` : "border-line text-fog hover:text-chalk"}`}>{m}</button>
                    );
                  })}
                </div>
              </div>
              <Button onClick={generate} loading={busy === "gen"} disabled={!topics.length} icon={<Zap className="size-4" />} className="w-full">Generate reactions</Button>
            </div>
          </Panel>

          {fanFeeds.length > 0 && (
            <Panel>
              <PanelHeader kicker="Saved" title="Previous feeds" />
              <ul className="divide-y divide-line">
                {fanFeeds.map((f) => (
                  <li key={f.id} className={`flex items-center gap-2 px-5 py-3 ${!live && viewing?.savedId === f.id ? "bg-panel-2" : ""}`}>
                    <button onClick={() => { setLive(null); setViewId(f.id); }} className="min-w-0 flex-1 text-left">
                      <span className="block truncate text-sm text-chalk">{f.topic}</span>
                      <span className="text-xs text-mist">{f.posts.length} posts</span>
                    </button>
                    <button onClick={async () => { await deleteFanFeed(f.id); toast("success", "Feed deleted."); }} className="text-mist hover:text-loss" aria-label="Delete feed"><Trash2 className="size-4" /></button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        <Panel className="h-fit">
          <div className="flex items-start gap-2 border-b border-line bg-panel-2 px-5 py-2.5 text-xs text-fog">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            <span>Fictional reactions generated by THE TOUCHLINE for your save. These are not real social media posts or real people.</span>
          </div>
          {!viewing ? (
            <EmptyState icon={<MessagesSquare className="size-5" />} title="The timeline is quiet" body="Pick an event and generate reactions to see the feed come alive." />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
                <div>
                  <p className="kicker !text-[0.6rem]">Reacting to</p>
                  <p className="text-sm font-medium">{viewing.topic.title}</p>
                </div>
                {live && (
                  <div className="flex gap-2">
                    <Button variant="ghost" onClick={generate} loading={busy === "gen"} icon={<RefreshCw className="size-4" />}>Regenerate</Button>
                    <Button onClick={save} loading={busy === "save"} icon={<Check className="size-4" />}>Save feed</Button>
                  </div>
                )}
              </div>
              <div className="flex gap-1 overflow-x-auto border-b border-line px-5 pt-2">
                {(["All", ...PERSONAS] as const).map((p) => (
                  <button key={p} onClick={() => setPersona(p)} className={`-mb-px shrink-0 border-b-2 px-2.5 pb-2 text-xs transition-colors ${persona === p ? "border-pitch-400 text-chalk" : "border-transparent text-fog hover:text-chalk"}`}>{p}</button>
                ))}
              </div>
              {posts.length ? posts.map((p, i) => <FanPostCard key={i} p={p} />) : <p className="px-5 py-8 text-center text-sm text-fog">No posts from this group in this feed.</p>}
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
