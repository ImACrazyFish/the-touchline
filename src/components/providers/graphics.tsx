"use client";
import { createContext, useContext, useMemo, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { forgetFolder, graphicUrl, loadPickedFiles, pickFolder, regrantFolder, restoreFolder, type FolderState, type GraphicKind } from "@/lib/fm-graphics/folder";
import { idBook, idBookRevision, onIdBookChange } from "@/lib/fm-graphics/ids";

// The user's own FM graphics folder (logos, stadium pictures), read locally in the browser.

interface GraphicsCtx {
  state: FolderState;
  version: number; // bumps whenever the folder changes, so pictures load again
  connect(): Promise<boolean>;
  regrant(): Promise<void>;
  pickFiles(files: FileList): Promise<void>;
  disconnect(): Promise<void>;
}

const Ctx = createContext<GraphicsCtx | null>(null);

export function GraphicsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<FolderState>("none");
  const [version, setVersion] = useState(0);
  const changed = (s: FolderState) => { setState(s); setVersion((v) => v + 1); };

  useEffect(() => {
    restoreFolder().then(changed).catch(() => setState("none"));
  }, []);

  const value: GraphicsCtx = {
    state,
    version,
    async connect() {
      const ok = await pickFolder();
      if (ok) changed("ready");
      return ok;
    },
    async regrant() { changed(await regrantFolder()); },
    async pickFiles(files) { await loadPickedFiles(files); changed("ready"); },
    async disconnect() { await forgetFolder(); changed("none"); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useGraphics() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useGraphics must be used inside GraphicsProvider");
  return ctx;
}

/** An object URL for one picture from the user's packs, or null (none, or still loading). */
export function useGraphic(kind: GraphicKind, id: number | undefined | null): string | null {
  const ctx = useContext(Ctx);
  const version = ctx?.version ?? 0;
  const ready = ctx?.state === "ready";
  const [url, setUrl] = useState<{ key: string; url: string | null }>({ key: "", url: null });
  const key = `${version}:${kind}:${id}`;
  useEffect(() => {
    if (!ready || id == null) return;
    let live = true;
    graphicUrl(kind, id).then((u) => { if (live) setUrl({ key, url: u }); });
    return () => { live = false; };
  }, [ready, kind, id, key]);
  return ready && url.key === key ? url.url : null;
}

/** FM ids for a club shown by name, from earlier imports on this device. */
export function useClubIds(name: string | undefined | null, uid?: number | null) {
  const revision = useIdBookRevision();
  return useMemo(() => {
    void revision; // re-read after an import, or when ids arrive from the database
    const known = name ? idBook().clubs[name] : undefined;
    return uid != null ? { uid, stadium: known?.uid === uid ? known.stadium : undefined } : known;
  }, [name, uid, revision]);
}

/** Changes whenever the name-to-FM-id book does. */
export const useIdBookRevision = () => useSyncExternalStore(onIdBookChange, idBookRevision, () => 0);

export const useClubLogo = (name: string | undefined | null, uid?: number | null) => useGraphic("club", useClubIds(name, uid)?.uid);
export const useStadiumPicture = (club: string | undefined | null, uid?: number | null) => useGraphic("stadium", useClubIds(club, uid)?.stadium);
export function useCompetitionLogo(name: string | undefined | null) {
  useIdBookRevision();
  return useGraphic("comp", name ? idBook().competitions[name] : undefined);
}
