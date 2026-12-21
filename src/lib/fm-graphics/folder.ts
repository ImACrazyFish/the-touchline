"use client";

// Reads the user's own Football Manager graphics folder (logo and stadium packs) in the browser.
// Nothing is uploaded: files are read from disk and shown through object URLs. Chrome and Edge
// remember the folder between visits (File System Access); other browsers pick it once per visit.
//
// Pack layouts this understands (the community standard, e.g. FMG Standard Logos, sortitoutsi):
//   <pack>/Clubs/Normal/<club uid>_club.png        (or Clubs/<id>.png)
//   <pack>/Competitions/Normal/<db id>_comp.png
//   <pack>/Nations/Normal/<db id>_nation.png
//   <pack>/stadium_backgrounds/images/<stadium uid>.jpg

export type GraphicKind = "club" | "comp" | "nation" | "stadium";

interface DirHandle {
  kind: "directory";
  name: string;
  values(): AsyncIterable<DirHandle | FileHandle>;
  getDirectoryHandle(name: string): Promise<DirHandle>;
  getFileHandle(name: string): Promise<FileHandle>;
  queryPermission?(opts: { mode: "read" }): Promise<PermissionState>;
  requestPermission?(opts: { mode: "read" }): Promise<PermissionState>;
}
interface FileHandle { kind: "file"; name: string; getFile(): Promise<File> }

type PickerWindow = Window & { showDirectoryPicker?: (opts?: unknown) => Promise<DirHandle> };

/** Where each kind of picture lives, once the folder has been searched. */
interface Source {
  dirs: Record<GraphicKind, unknown[]>; // DirHandles (folder access) in search order
  files?: Map<string, File>; // "<kind>:<id>" -> file (picked with a plain file input)
}

export const canRememberFolders = () => typeof window !== "undefined" && "showDirectoryPicker" in window && "indexedDB" in window;

const NAMES: Record<GraphicKind, (id: number) => string[]> = {
  club: (id) => [`${id}_club.png`, `${id}.png`],
  comp: (id) => [`${id}_comp.png`, `${id}.png`],
  nation: (id) => [`${id}_nation.png`, `${id}.png`],
  stadium: (id) => [`${id}.jpg`, `${id}.png`, `${id}.jpeg`],
};

// Folders never worth walking into while looking for packs (huge, or no logos inside).
const SKIP = /^(kits?|faces|players|trophies|trophy|stadium_insides|alternatives|retro|fantasy|\..*)$/i;
const SKIP_PACK = /kits|faces|trophies|megapack.*faces/i;

const lower = (s: string) => s.toLowerCase();

async function child(dir: DirHandle, name: string): Promise<DirHandle | null> {
  for await (const e of dir.values()) if (e.kind === "directory" && lower(e.name) === lower(name)) return e as DirHandle;
  return null;
}

/** Search a picked folder (the graphics folder, one pack, or the FM folder) for logo and stadium packs. */
async function scan(root: DirHandle): Promise<Source> {
  const dirs: Source["dirs"] = { club: [], comp: [], nation: [], stadium: [] };
  const visit = async (dir: DirHandle, depth: number) => {
    const subs: DirHandle[] = [];
    for await (const e of dir.values()) if (e.kind === "directory") subs.push(e as DirHandle);
    const named = (n: string) => subs.find((d) => lower(d.name) === n);
    let found = false;
    for (const [kind, folder] of [["club", "clubs"], ["comp", "competitions"], ["nation", "nations"]] as const) {
      const d = named(folder);
      if (!d) continue;
      found = true;
      dirs[kind].push((await child(d, "Normal")) ?? d);
    }
    const stadiums = named("stadium_backgrounds");
    if (stadiums) {
      found = true;
      dirs.stadium.push((await child(stadiums, "images")) ?? stadiums);
    }
    if (lower(dir.name) === "stadium_backgrounds") {
      dirs.stadium.push((await child(dir, "images")) ?? dir);
      found = true;
    }
    if (found || depth >= 3) return;
    for (const d of subs) if (!SKIP.test(d.name) && !SKIP_PACK.test(d.name)) await visit(d, depth + 1);
  };
  await visit(root, 0);
  return { dirs };
}

/** Index files picked with <input webkitdirectory> (browsers without folder access). */
function indexFiles(list: FileList): Source {
  const files = new Map<string, File>();
  const pattern: [GraphicKind, RegExp][] = [
    ["club", /\/clubs\/(?:normal\/)?(\d+)(?:_club)?\.png$/i],
    ["comp", /\/competitions\/(?:normal\/)?(\d+)(?:_comp)?\.png$/i],
    ["nation", /\/nations\/(?:normal\/)?(\d+)(?:_nation)?\.png$/i],
    ["stadium", /\/stadium_backgrounds\/(?:images\/)?(\d+)\.(?:jpe?g|png)$/i],
  ];
  for (const f of Array.from(list)) {
    const path = "/" + ((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name);
    for (const [kind, re] of pattern) {
      const m = re.exec(path);
      if (m && !files.has(`${kind}:${m[1]}`)) files.set(`${kind}:${m[1]}`, f);
    }
  }
  return { dirs: { club: [], comp: [], nation: [], stadium: [] }, files };
}

// ---- remembering the folder ---------------------------------------------------------------------

const DB = "touchline-graphics", STORE = "handles", ROOT = "root";

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const req = fn(d.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// ---- the open folder ----------------------------------------------------------------------------

export type FolderState = "none" | "needs-permission" | "ready";

let source: Source | null = null;
let rootName: string | null = null;
const urls = new Map<string, Promise<string | null>>();

function reset(next: Source | null, name: string | null) {
  for (const p of urls.values()) p.then((u) => u && URL.revokeObjectURL(u));
  urls.clear();
  source = next;
  rootName = name;
}

export const folderName = () => rootName;

/** What the folder holds: how many pack folders of each kind were found. */
export function folderSummary(): Record<GraphicKind, number> | null {
  if (!source) return null;
  if (source.files) {
    const out = { club: 0, comp: 0, nation: 0, stadium: 0 };
    for (const k of source.files.keys()) out[k.split(":")[0] as GraphicKind]++;
    return out;
  }
  return { club: source.dirs.club.length, comp: source.dirs.comp.length, nation: source.dirs.nation.length, stadium: source.dirs.stadium.length };
}

/** On app start: reopen the remembered folder if the browser still allows it. */
export async function restoreFolder(): Promise<FolderState> {
  if (!canRememberFolders()) return "none";
  const handle = (await tx<unknown>("readonly", (s) => s.get(ROOT)).catch(() => null)) as DirHandle | null;
  if (!handle) return "none";
  if ((await handle.queryPermission?.({ mode: "read" }).catch(() => "prompt")) !== "granted") return "needs-permission";
  reset(await scan(handle), handle.name);
  return "ready";
}

/** After a click: ask the browser again for the remembered folder. */
export async function regrantFolder(): Promise<FolderState> {
  const handle = (await tx<unknown>("readonly", (s) => s.get(ROOT)).catch(() => null)) as DirHandle | null;
  if (!handle) return "none";
  if ((await handle.requestPermission?.({ mode: "read" })) !== "granted") return "needs-permission";
  reset(await scan(handle), handle.name);
  return "ready";
}

/** After a click: pick the graphics folder. Returns false when the user cancels. */
export async function pickFolder(): Promise<boolean> {
  try {
    const handle = await (window as PickerWindow).showDirectoryPicker!({ id: "fm-graphics", startIn: "documents", mode: "read" });
    const found = await scan(handle);
    reset(found, handle.name);
    await tx("readwrite", (s) => s.put(handle, ROOT)).catch(() => undefined);
    return true;
  } catch (err) {
    if ((err as Error).name === "AbortError") return false;
    throw err;
  }
}

/** Browsers without folder access: use the files of an <input webkitdirectory>. */
export function loadPickedFiles(list: FileList) {
  const first = list[0] as (File & { webkitRelativePath?: string }) | undefined;
  reset(indexFiles(list), first?.webkitRelativePath?.split("/")[0] ?? "graphics");
}

export async function forgetFolder() {
  reset(null, null);
  if (canRememberFolders()) await tx("readwrite", (s) => s.delete(ROOT)).catch(() => undefined);
}

async function find(kind: GraphicKind, id: number): Promise<File | null> {
  if (!source) return null;
  if (source.files) return source.files.get(`${kind}:${id}`) ?? null;
  for (const dir of source.dirs[kind] as DirHandle[]) {
    for (const name of NAMES[kind](id)) {
      try { return await (await dir.getFileHandle(name)).getFile(); } catch { /* not in this pack */ }
    }
  }
  return null;
}

/** An object URL for one picture, or null when no pack has it. Cached per folder. */
export function graphicUrl(kind: GraphicKind, id: number | undefined | null): Promise<string | null> {
  if (!source || id == null) return Promise.resolve(null);
  const key = `${kind}:${id}`;
  let p = urls.get(key);
  if (!p) {
    p = find(kind, id).then((f) => (f ? URL.createObjectURL(f) : null)).catch(() => null);
    urls.set(key, p);
  }
  return p;
}
