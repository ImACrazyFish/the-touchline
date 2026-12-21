"use client";
import { Check, FileText, Mic, SkipForward, Smile, Shield, Swords, Handshake, MessageCircleQuestion, Sparkles } from "lucide-react";
import { useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { useToast } from "@/components/providers/toast";
import { DraftDesk, type DeskState } from "@/components/newsroom/draft-desk";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Badge, Panel } from "@/components/ui/panel";
import { PRESS_KIND_LABEL } from "@/lib/ai/media";
import type { PressExchange, PressKind, PressQuestion, ResponseStyle, SaveEvent } from "@/lib/types";

export const STYLE_META: Record<ResponseStyle, { icon: typeof Mic; blurb: string }> = {
  Diplomatic: { icon: Handshake, blurb: "Calm, respectful, gives little away" },
  Aggressive: { icon: Swords, blurb: "Push back hard at the question" },
  Honest: { icon: MessageCircleQuestion, blurb: "Candid, reveals a little more" },
  Humorous: { icon: Smile, blurb: "Deflect with a joke" },
  Defensive: { icon: Shield, blurb: "Protect your players and decisions" },
};

const initials = (n: string) => n.split(" ").map((w) => w[0]).join("").slice(0, 2);

/** The live media room: one question at a time, the user picks how the manager answers. */
export function PressRoom({ kind, topic, questions, onExit }: { kind: PressKind; topic?: SaveEvent; questions: PressQuestion[]; onExit: () => void }) {
  const { save, answerPressQuestion, savePressConference, generateDraft, events } = useTouchline();
  const toast = useToast();
  const [done, setDone] = useState<PressExchange[]>([]);
  const [idx, setIdx] = useState(0);
  const [style, setStyle] = useState<ResponseStyle>("Diplomatic");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"answer" | "save" | "story" | null>(null);
  const [savedEventId, setSavedEventId] = useState<string | null>(null);
  const saved = savedEventId !== null;
  const [desk, setDesk] = useState<DeskState | null>(null);
  const current = questions[idx];
  const finished = idx >= questions.length;

  async function answer() {
    setBusy("answer");
    try {
      const a = await answerPressQuestion(kind, current, style, note, done);
      setDone((d) => [...d, { ...current, style, answer: a }]);
      setNote("");
      setIdx((i) => i + 1);
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function save_() {
    setBusy("save");
    try {
      const pc = await savePressConference(kind, done, topic);
      setSavedEventId(pc.eventId ?? "");
      toast("success", "Press conference saved to your save's history.");
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function writeStory() {
    const ev = events.find((e) => e.id === savedEventId);
    if (!ev) return;
    setBusy("story");
    try {
      const res = await generateDraft(ev, { angle: "news" });
      setDesk({ event: ev, draft: res.draft, source: res.source, variant: 0, angle: "news" });
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (desk) return <DraftDesk state={desk} onChange={setDesk} onDone={onExit} />;

  return (
    <div className="fade-in grid gap-6 lg:grid-cols-[1fr_320px]">
      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-pitch-900/40 px-5 py-3">
          <div className="flex items-center gap-2 text-sm">
            <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-loss opacity-60" /><span className="relative inline-flex size-2 rounded-full bg-loss" /></span>
            <span className="font-semibold uppercase tracking-wider text-chalk">Live</span>
            <span className="text-fog">· {PRESS_KIND_LABEL[kind]} press conference{topic ? ` · ${topic.title}` : ""}</span>
          </div>
          <span className="text-xs text-mist">{Math.min(idx + 1, questions.length)} / {questions.length}</span>
        </div>

        {/* Transcript */}
        <div className="space-y-5 px-5 py-6">
          {done.map((x, i) => (
            <div key={i} className="space-y-3">
              <Question q={x} />
              <Answer name={save?.managerName ?? "Manager"} text={x.answer} style={x.style} />
            </div>
          ))}
          {!finished && <Question q={current} live />}
          {busy === "answer" && <div className="ml-12 h-16 max-w-xl skeleton" />}
        </div>

        {/* Controls */}
        {!finished ? (
          <div className="border-t border-line bg-panel-2/60 p-5">
            <p className="mb-3 text-xs font-medium text-fog">How does {save?.managerName.split(" ")[0]} answer?</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {(Object.keys(STYLE_META) as ResponseStyle[]).map((s) => {
                const I = STYLE_META[s].icon;
                return (
                  <button key={s} onClick={() => setStyle(s)} title={STYLE_META[s].blurb}
                    className={`flex flex-col items-start gap-1 border px-3 py-2.5 text-left transition-colors ${style === s ? "border-pitch-400 bg-pitch-800/50" : "border-line hover:border-line-strong"}`}>
                    <I className={`size-4 ${style === s ? "text-pitch-200" : "text-mist"}`} />
                    <span className="text-sm font-medium">{s}</span>
                    <span className="hidden text-[0.68rem] leading-snug text-mist sm:block">{STYLE_META[s].blurb}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional: a point you want to get across" onKeyDown={(e) => { if (e.key === "Enter" && !busy) answer(); }} />
              <div className="flex gap-2">
                <Button onClick={answer} loading={busy === "answer"} icon={<Mic className="size-4" />}>Answer</Button>
                <Button variant="ghost" onClick={() => setIdx((i) => i + 1)} icon={<SkipForward className="size-4" />} disabled={busy !== null}>Skip</Button>
              </div>
            </div>
            {done.length > 0 && (
              <button onClick={() => setIdx(questions.length)} className="mt-3 text-xs text-fog hover:text-chalk">That&apos;s enough questions, end the press conference</button>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-panel-2/60 p-5">
            <p className="text-sm text-fog">{done.length ? "The press conference is over." : "You didn't answer any questions."}</p>
            <div className="flex flex-wrap gap-2">
              {!saved && <Button variant="ghost" onClick={onExit}>Discard</Button>}
              {done.length > 0 && !saved && <Button loading={busy === "save"} onClick={save_} icon={<Check className="size-4" />}>Save to history</Button>}
              {saved && <Button variant="secondary" onClick={onExit}>Back to press conferences</Button>}
              {saved && <Button loading={busy === "story"} onClick={writeStory} icon={<FileText className="size-4" />}>Write the story</Button>}
            </div>
          </div>
        )}
      </Panel>

      <aside className="space-y-4">
        <Panel className="p-5">
          <p className="kicker mb-3">In the room</p>
          <ul className="space-y-3">
            {questions.map((q, i) => (
              <li key={i} className={`flex items-center gap-3 text-sm ${i === idx ? "text-chalk" : "text-fog"}`}>
                <span className={`grid size-8 shrink-0 place-items-center text-[0.65rem] font-bold ${i < idx ? "bg-panel-3 text-mist" : i === idx ? "bg-pitch-600 text-white" : "bg-panel-2 text-fog"}`}>{initials(q.journalist)}</span>
                <span className="min-w-0"><span className="block truncate">{q.journalist}</span><span className="block truncate text-[0.7rem] text-mist">{q.outlet}</span></span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel className="p-5 text-sm text-fog">
          <p className="mb-2 flex items-center gap-2 text-chalk"><Sparkles className="size-4 text-pitch-300" />Why it matters</p>
          Saved press conferences go into your save&apos;s history. Bold answers can turn up in future headlines and fan reactions.
        </Panel>
      </aside>
    </div>
  );
}

function Question({ q, live }: { q: PressQuestion; live?: boolean }) {
  return (
    <div className="flex gap-3">
      <span className="grid size-9 shrink-0 place-items-center bg-panel-3 text-[0.65rem] font-bold text-fog">{initials(q.journalist)}</span>
      <div className={`max-w-2xl border px-4 py-3 ${live ? "border-line-strong bg-panel-2" : "border-line bg-panel"}`}>
        <p className="text-[0.7rem] text-mist">{q.journalist} · {q.outlet}</p>
        <p className="headline mt-1 text-lg leading-snug text-chalk">{q.question}</p>
      </div>
    </div>
  );
}

function Answer({ name, text, style }: { name: string; text: string; style: ResponseStyle }) {
  return (
    <div className="flex flex-row-reverse gap-3">
      <span className="grid size-9 shrink-0 place-items-center bg-pitch-600 text-[0.65rem] font-bold text-white">{initials(name)}</span>
      <div className="max-w-2xl border border-pitch-700/60 bg-pitch-900/40 px-4 py-3">
        <p className="flex items-center gap-2 text-[0.7rem] text-pitch-200">{name} <Badge tone="green">{style}</Badge></p>
        <p className="mt-1.5 text-[0.95rem] leading-relaxed text-chalk">&ldquo;{text}&rdquo;</p>
      </div>
    </div>
  );
}
