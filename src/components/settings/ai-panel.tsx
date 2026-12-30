"use client";
import { PlugZap } from "lucide-react";
import { useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { Button } from "@/components/ui/button";
import { getSupabase } from "@/lib/supabase/client";
import { Badge, Panel, PanelHeader } from "@/components/ui/panel";

interface Check { ok: boolean; code?: string; message?: string; theirs?: boolean }

/** Which AI writes the stories, and a one-click test that the key really works. */
export function AiPanel() {
  const { status, session, unlinked } = useTouchline();
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<Check | null>(null);
  const name = status.provider === "gemini" ? "Google Gemini" : status.provider === "openai" ? "OpenAI" : null;

  async function test() {
    setBusy(true);
    setCheck(null);
    try {
      const { data: now } = session ? await getSupabase().auth.getSession() : { data: { session: null } };
      const res = await fetch("/api/status?check=1", { headers: now.session ? { Authorization: `Bearer ${now.session.access_token}` } : {} });
      const data = await res.json();
      setCheck(data.check ?? { ok: false, message: data.error ?? "No answer from the server." });
    } catch (err) {
      setCheck({ ok: false, message: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel>
      <PanelHeader kicker="AI writing" title={name ? `Stories are written by ${name}` : "Stories use the built-in writer"} />
      <div className="space-y-3 px-5 py-4 text-sm">
        {name ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-xl text-fog">Model: <span className="text-chalk">{status.model}</span>. If the AI fails, the built-in writer steps in so no story goes missing.</p>
            <Button variant="secondary" icon={<PlugZap className="size-4" />} loading={busy} onClick={test}>Test connection</Button>
          </div>
        ) : unlinked ? (
          <p className="max-w-2xl text-fog">
            This browser isn&apos;t linked to your clubs, and the AI only writes for browsers that are. Open your private link here once and the AI takes over again. Your AI key has nothing to do with this.
          </p>
        ) : (
          <p className="max-w-2xl text-fog">
            For free AI stories, create a key at aistudio.google.com/apikey and add it in Vercel as <code className="text-chalk">GEMINI_API_KEY</code>, then redeploy.
            An <code className="text-chalk">OPENAI_API_KEY</code> works too, but needs credit on the OpenAI account.
          </p>
        )}
        {check && (
          <p className={check.ok ? "text-win" : "text-loss"}>
            {check.ok ? <><Badge tone="green">Working</Badge> The key works and the model answered.</> : <><Badge tone="red">Not working</Badge> {check.message}</>}
          </p>
        )}
      </div>
    </Panel>
  );
}
