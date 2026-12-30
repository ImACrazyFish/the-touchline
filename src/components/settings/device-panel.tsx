"use client";
import { Check, Copy, Link2, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { useToast } from "@/components/providers/toast";
import { useTouchline } from "@/components/providers/touchline";
import { Button } from "@/components/ui/button";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { deviceLink, hasDeviceLink } from "@/lib/supabase/device-link";

/** Your clubs on another device, without a login: a private link you open there once. */
export function DevicePanel() {
  const { session } = useTouchline();
  const toast = useToast();
  const me = session?.user.id;
  const [made, setMade] = useState(true);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!me) return;
    let stale = false;
    hasDeviceLink().then((x) => { if (!stale) setMade(x); }).catch(() => undefined);
    return () => { stale = true; };
  }, [me]);
  if (!me) return null;

  async function make(fresh: boolean) {
    setBusy(fresh ? "fresh" : "show");
    try {
      setLink(await deviceLink(fresh));
      setMade(true);
      if (fresh) toast("success", "New link made. The old one no longer works.");
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(null);
      setAsking(false);
    }
  }

  return (
    <Panel>
      <PanelHeader kicker="Other devices" title="Your private link" />
      <div className="space-y-3 px-5 py-4 text-sm">
        <p className="max-w-2xl text-fog">
          This browser remembers your clubs, so there is nothing to sign in to. To see them on your phone or another computer, open your private link there once. Keep a copy somewhere safe: it is also the way back in if this browser&apos;s data is ever cleared.
        </p>
        {link ? (
          <>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input readOnly value={link} aria-label="Private link" onFocus={(e) => e.target.select()} className="h-9 min-w-0 flex-1 border border-line-strong bg-ink px-3 text-sm text-chalk focus:border-pitch-400 focus:outline-none" />
              <Button icon={copied ? <Check className="size-4" /> : <Copy className="size-4" />} onClick={async () => {
                try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); }
                catch { toast("error", "Couldn't copy it. Select the link and copy it yourself."); }
              }}>{copied ? "Copied" : "Copy"}</Button>
            </div>
            <p className="text-draw">Anyone who has this link can read, change and delete your clubs, so don&apos;t share it.</p>
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" icon={<Link2 className="size-4" />} loading={busy === "show"} onClick={() => make(false)}>{made ? "Show my private link" : "Make my private link"}</Button>
            {!made && <span className="text-xs text-mist">Other devices that still show your clubs will need this link once.</span>}
          </div>
        )}
        {made && (asking ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-fog">The old link stops working, and your other devices need the new one.</span>
            <Button variant="danger" loading={busy === "fresh"} onClick={() => make(true)}>Make a new link</Button>
            <Button variant="ghost" onClick={() => setAsking(false)}>Cancel</Button>
          </div>
        ) : <Button variant="ghost" icon={<RefreshCw className="size-4" />} onClick={() => setAsking(true)}>Replace the link</Button>)}
      </div>
    </Panel>
  );
}
