"use client";
import { ChevronDown, Mic, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { useToast } from "@/components/providers/toast";
import { PressRoom } from "@/components/press/press-room";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form";
import { Badge, EmptyState, PageHeader, Panel, PanelHeader } from "@/components/ui/panel";
import { PRESS_KIND_LABEL } from "@/lib/ai/media";
import { date, shortDate } from "@/lib/format";
import type { PressKind, PressQuestion, SaveEvent } from "@/lib/types";

const KINDS: { kind: PressKind; blurb: string }[] = [
  { kind: "pre_match", blurb: "Facing the press before the next game" },
  { kind: "post_match", blurb: "Straight after the final whistle" },
  { kind: "derby", blurb: "The build-up to a rivalry game" },
  { kind: "transfer", blurb: "Window rumours and budget questions" },
  { kind: "crisis", blurb: "When results go wrong" },
  { kind: "europe", blurb: "A continental night" },
  { kind: "trophy", blurb: "Celebrating silverware" },
];

export default function PressConferencesPage() {
  const { save, events, fixtures, pressConferences, askPressQuestions, deletePressConference } = useTouchline();
  const toast = useToast();
  const [kind, setKind] = useState<PressKind>("post_match");
  const [topicId, setTopicId] = useState("");
  const [fixtureId, setFixtureId] = useState("");
  const [room, setRoom] = useState<{ questions: PressQuestion[]; topic?: SaveEvent; kind: PressKind } | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const matches = events.filter((e) => e.type === "match_result");
  const upcoming = useMemo(
    () => fixtures.filter((f) => save && f.date >= save.currentDate && (kind !== "derby" || save.rivals.includes(f.opponent))),
    [fixtures, save, kind],
  );
  const needsMatch = kind === "post_match";
  const needsFixture = kind === "pre_match" || kind === "derby";
  const otherTopics = events.filter((e) => e.type !== "press_conference");
  if (!save) return null;

  async function enter() {
    setBusy(true);
    try {
      const topic = needsMatch ? matches.find((m) => m.id === (topicId || matches[0]?.id))
        : !needsFixture && topicId ? events.find((e) => e.id === topicId) : undefined;
      const fixture = needsFixture ? upcoming.find((f) => f.id === (fixtureId || upcoming[0]?.id)) : undefined;
      const res = await askPressQuestions(kind, { topic, fixture });
      setRoom({ questions: res.questions, topic, kind });
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (room) {
    return (
      <div className="space-y-6">
        <PageHeader kicker="Press Conferences" title="The media room" />
        <PressRoom kind={room.kind} topic={room.topic} questions={room.questions} onExit={() => setRoom(null)} />
      </div>
    );
  }

  return (
    <div className="fade-in space-y-8">
      <PageHeader kicker="Press Conferences" title="Press conferences" description="Step into the media room. The journalists know your save's history, and you decide how your manager answers each question." />

      <Panel>
        <PanelHeader kicker="New press conference" title="What is it about?" />
        <div className="space-y-6 p-5">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {KINDS.map((k) => (
              <button key={k.kind} onClick={() => { setKind(k.kind); setTopicId(""); setFixtureId(""); }}
                className={`border px-4 py-3 text-left transition-colors ${kind === k.kind ? "border-pitch-400 bg-pitch-800/40" : "border-line hover:border-line-strong"}`}>
                <p className="text-sm font-medium">{PRESS_KIND_LABEL[k.kind]}</p>
                <p className="mt-0.5 text-xs text-mist">{k.blurb}</p>
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            {needsMatch && (
              <Field label="Which match?" className="flex-1">
                <Select value={topicId || matches[0]?.id || ""} onChange={(e) => setTopicId(e.target.value)} disabled={!matches.length}>
                  {matches.length ? matches.map((m) => <option key={m.id} value={m.id}>{shortDate(m.date)} · {m.title}</option>) : <option>Log a match result first</option>}
                </Select>
              </Field>
            )}
            {needsFixture && (
              <Field label={kind === "derby" ? "Which derby?" : "Which game?"} className="flex-1">
                <Select value={fixtureId || upcoming[0]?.id || ""} onChange={(e) => setFixtureId(e.target.value)}>
                  {upcoming.length ? upcoming.map((f) => <option key={f.id} value={f.id}>{shortDate(f.date)} · {f.venue === "H" ? "vs" : "at"} {f.opponent} ({f.competition})</option>) : <option value="">No upcoming fixture listed, questions will be general</option>}
                </Select>
              </Field>
            )}
            {!needsMatch && !needsFixture && (
              <Field label="Linked to an event (optional)" className="flex-1">
                <Select value={topicId} onChange={(e) => setTopicId(e.target.value)}>
                  <option value="">General questions</option>
                  {otherTopics.map((e) => <option key={e.id} value={e.id}>{shortDate(e.date)} · {e.title}</option>)}
                </Select>
              </Field>
            )}
            <Button onClick={enter} loading={busy} disabled={needsMatch && !matches.length} icon={<Mic className="size-4" />}>Enter the media room</Button>
          </div>
        </div>
      </Panel>

      <section>
        <p className="kicker mb-4">Previous press conferences</p>
        {pressConferences.length === 0 ? (
          <Panel><EmptyState icon={<Mic className="size-5" />} title="No press conferences yet" body="Your transcripts will be kept here." /></Panel>
        ) : (
          <div className="space-y-3">
            {pressConferences.map((pc) => {
              const topic = events.find((e) => e.id === pc.topicEventId);
              const isOpen = open === pc.id;
              return (
                <Panel key={pc.id}>
                  <div className="flex flex-wrap items-center gap-3 px-5 py-4">
                    <button onClick={() => setOpen(isOpen ? null : pc.id)} className="flex flex-1 items-center gap-3 text-left">
                      <ChevronDown className={`size-4 text-mist transition-transform ${isOpen ? "rotate-180" : ""}`} />
                      <span>
                        <span className="block text-sm font-medium">{PRESS_KIND_LABEL[pc.kind]} press conference{topic ? ` · ${topic.title}` : ""}</span>
                        <span className="block text-xs text-mist">{date(pc.heldOn)} · {pc.exchanges.length} questions</span>
                      </span>
                    </button>
                    <div className="flex gap-1">{Array.from(new Set(pc.exchanges.map((x) => x.style))).map((s) => <Badge key={s}>{s}</Badge>)}</div>
                    <Button variant="ghost" aria-label="Delete press conference" icon={<Trash2 className="size-4" />} onClick={async () => { await deletePressConference(pc.id); toast("success", "Press conference deleted."); }} />
                  </div>
                  {isOpen && (
                    <div className="space-y-4 border-t border-line px-5 py-5">
                      {pc.exchanges.map((x, i) => (
                        <div key={i}>
                          <p className="text-xs text-mist">{x.journalist}, {x.outlet}</p>
                          <p className="headline text-lg">{x.question}</p>
                          <p className="mt-1.5 border-l-2 border-pitch-500 pl-3 text-sm leading-relaxed text-chalk/90">&ldquo;{x.answer}&rdquo; <span className="text-mist">({x.style.toLowerCase()})</span></p>
                        </div>
                      ))}
                    </div>
                  )}
                </Panel>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
