"use client";
import { FolderOpen, ImageIcon, Unplug } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useGraphics, useClubLogo, useIdBookRevision, useStadiumPicture } from "@/components/providers/graphics";
import { useTouchline } from "@/components/providers/touchline";
import { useToast } from "@/components/providers/toast";
import { Button } from "@/components/ui/button";
import { Badge, Panel, PanelHeader } from "@/components/ui/panel";
import { canRememberFolders, folderName, folderSummary, graphicUrl } from "@/lib/fm-graphics/folder";
import { idBook } from "@/lib/fm-graphics/ids";
import type { Save } from "@/lib/types";

/** Connect the user's FM graphics folder: club logos and stadium pictures, read on this device only. */
export function GraphicsPanel() {
  const { state, version, connect, regrant, pickFiles, disconnect } = useGraphics();
  const { save } = useTouchline();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const logo = useClubLogo(save?.clubName, save?.importedFrom?.clubUid);
  const ground = useStadiumPicture(save?.clubName, save?.importedFrom?.clubUid);
  void version;
  const found = state === "ready" ? folderSummary() : null;

  const pick = async () => {
    if (!canRememberFolders()) { input.current?.click(); return; }
    setBusy(true);
    try {
      if (await connect()) toast("success", "Graphics folder connected.");
    } catch (err) { toast("error", (err as Error).message); }
    setBusy(false);
  };

  return (
    <Panel>
      <PanelHeader kicker="Your FM graphics" title="Club logos and stadium pictures" />
      <div className="space-y-4 px-5 py-4">
        <p className="max-w-2xl text-sm text-fog">
          Point the app at your Football Manager <span className="text-chalk">graphics</span> folder (Documents › Sports Interactive › Football Manager 27 › graphics).
          Logo packs replace the plain crests, and stadium packs put your real ground behind match reports, stories and the dashboard.
          The pictures are read straight from your computer and never uploaded. Clubs show up after your next import or sync.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {state === "ready" && (
            <>
              <Badge tone="green">Connected{folderName() ? `: ${folderName()}` : ""}</Badge>
              {found && (
                <span className="text-xs text-mist">
                  {found.club ? "club logos" : "no club logos"} · {found.comp ? "competition logos" : "no competition logos"} · {found.stadium ? "stadium pictures" : "no stadium pictures"}
                </span>
              )}
            </>
          )}
          {state === "needs-permission" && <Button icon={<ImageIcon className="size-4" />} onClick={() => regrant()}>Show my logos again</Button>}
          <Button variant="secondary" icon={<FolderOpen className="size-4" />} disabled={busy} onClick={pick}>
            {state === "none" ? "Connect graphics folder" : "Pick another folder"}
          </Button>
          {state !== "none" && <Button variant="ghost" icon={<Unplug className="size-4" />} onClick={() => disconnect()}>Disconnect</Button>}
          <input
            ref={input}
            type="file"
            className="hidden"
            webkitdirectory=""
            multiple
            onChange={async (e) => { if (e.target.files?.length) { await pickFiles(e.target.files); toast("success", "Graphics loaded for this visit."); } }}
          />
        </div>
        {state === "needs-permission" && <p className="text-xs text-mist">The browser needs a click to read the folder again this visit.</p>}
        {!canRememberFolders() && <p className="text-xs text-mist">This browser can&apos;t remember folders, so you&apos;ll pick it again each visit. Chrome and Edge remember it.</p>}
        {state === "ready" && save && (logo || ground) && (
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logo && <img src={logo} alt="" className="h-14 w-14 object-contain" />}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {ground && <img src={ground} alt="" className="h-14 w-24 object-cover" />}
            <span className="text-xs text-mist">{save.clubName}</span>
          </div>
        )}
        {state === "ready" && save && <GraphicsCheck save={save} />}
      </div>
    </Panel>
  );
}

interface Check { clubs: number; unknown: string[]; missing: string[]; ground: "found" | "missing" | "unknown" }

/** Says plainly what the folder gives this club, and what is missing and why. */
function GraphicsCheck({ save }: { save: Save }) {
  const { version } = useGraphics();
  const revision = useIdBookRevision();
  const [check, setCheck] = useState<Check | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      const book = idBook();
      const names = [...new Set([save.clubName, ...(save.leagueTable ?? []).map((r) => r.club)])];
      const unknown: string[] = [], missing: string[] = [];
      for (const name of names) {
        const uid = name === save.clubName ? (save.importedFrom?.clubUid ?? book.clubs[name]?.uid) : book.clubs[name]?.uid;
        if (uid == null) unknown.push(name);
        else if (!(await graphicUrl("club", uid))) missing.push(name);
      }
      const own = book.clubs[save.clubName];
      const stadium = own && (save.importedFrom?.clubUid == null || own.uid === save.importedFrom.clubUid) ? own.stadium : undefined;
      const ground = stadium == null ? "unknown" : (await graphicUrl("stadium", stadium)) ? "found" : "missing";
      if (live) setCheck({ clubs: names.length, unknown, missing, ground });
    })();
    return () => { live = false; };
  }, [save, version, revision]);
  if (!check) return null;
  const shown = check.clubs - check.unknown.length - check.missing.length;
  return (
    <div className="space-y-1 border-t border-line pt-3 text-xs text-fog">
      <p><span className="text-chalk">{save.clubName} and its league:</span> {shown} of {check.clubs} logos found.</p>
      {check.unknown.length > 0 && <p>Not linked to FM yet, so press Sync with FM once: {list(check.unknown)}.</p>}
      {check.missing.length > 0 && <p>Your logo pack has no logo for {list(check.missing)}. Those keep the plain crest.</p>}
      <p>Stadium picture: {check.ground === "found" ? "found." : check.ground === "missing" ? "your stadium pack has no picture of this ground, so stories use a stock photo." : "the ground isn't known yet, so press Sync with FM once."}</p>
    </div>
  );
}

const list = (names: string[]) => (names.length > 6 ? `${names.slice(0, 6).join(", ")} and ${names.length - 6} more` : names.join(", "));
