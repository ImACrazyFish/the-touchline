"use client";

// Remembers which .fm file a save came from, so "Sync with FM" can read it again in one click.
// Uses the File System Access API (Chrome and Edge). FM writes each save to the same file, so the
// handle always points at the latest version. Other browsers fall back to picking the file again.

interface PickerHandle {
  kind: "file";
  name: string;
  getFile(): Promise<File>;
  queryPermission?(opts: { mode: "read" }): Promise<PermissionState>;
  requestPermission?(opts: { mode: "read" }): Promise<PermissionState>;
}

type PickerWindow = Window & {
  showOpenFilePicker?: (opts: unknown) => Promise<PickerHandle[]>;
};

export const canRememberFiles = () => typeof window !== "undefined" && "showOpenFilePicker" in window && "indexedDB" in window;

/** Ask for a .fm file. Returns null when the user cancels. */
export async function pickSaveFile(): Promise<{ file: File; handle: PickerHandle } | null> {
  const w = window as PickerWindow;
  try {
    const [handle] = await w.showOpenFilePicker!({
      id: "fm-saves",
      startIn: "documents",
      types: [{ description: "Football Manager save", accept: { "application/octet-stream": [".fm"] } }],
    });
    return { file: await handle.getFile(), handle };
  } catch (err) {
    if ((err as Error).name === "AbortError") return null;
    throw err;
  }
}

const DB = "touchline-files", STORE = "handles";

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

export async function rememberFile(saveId: string, handle: unknown) {
  if (!handle || !canRememberFiles()) return;
  try { await tx("readwrite", (s) => s.put(handle, saveId)); } catch { /* not fatal */ }
}

export async function hasRememberedFile(saveId: string): Promise<boolean> {
  if (!canRememberFiles()) return false;
  try { return !!(await tx<unknown>("readonly", (s) => s.get(saveId))); } catch { return false; }
}

/** Another manager's save from the same file syncs from it too. */
export async function shareRememberedFile(fromSaveId: string, toSaveId: string) {
  if (!canRememberFiles()) return;
  try { await rememberFile(toSaveId, await tx<unknown>("readonly", (s) => s.get(fromSaveId))); } catch { /* not fatal */ }
}

/** Read the remembered file again. Must run from a click: the browser may ask for permission. */
export async function readRememberedFile(saveId: string): Promise<File | null> {
  if (!canRememberFiles()) return null;
  const handle = (await tx<unknown>("readonly", (s) => s.get(saveId)).catch(() => null)) as PickerHandle | null;
  if (!handle) return null;
  const granted = (await handle.queryPermission?.({ mode: "read" })) === "granted"
    || (await handle.requestPermission?.({ mode: "read" })) === "granted";
  if (!granted) throw new Error("The browser needs your permission to read the save file again.");
  return handle.getFile();
}
