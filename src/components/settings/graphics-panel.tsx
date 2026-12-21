"use client";
import { FolderOpen, ImageIcon, Unplug } from "lucide-react";
import { useRef, useState } from "react";
import { useGraphics, useClubLogo, useStadiumPicture } from "@/components/providers/graphics";
import { useTouchline } from "@/components/providers/touchline";
import { useToast } from "@/components/providers/toast";
import { Button } from "@/components/ui/button";
import { Badge, Panel, PanelHeader } from "@/components/ui/panel";
import { canRememberFolders, folderName, folderSummary } from "@/lib/fm-graphics/folder";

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
            onChange={(e) => { if (e.target.files?.length) { pickFiles(e.target.files); toast("success", "Graphics loaded for this visit."); } }}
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
      </div>
    </Panel>
  );
}
