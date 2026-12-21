"use client";
import type { FmClubChoice, FmSaveSummary } from "./types";

// Runs public/fm-reader/worker.js. One worker is kept per page so Pyodide and fmsave load once,
// and the last file stays open in it, so reading another club of the same save is quick.
let worker: Worker | null = null;

function ask<T>(message: Record<string, unknown>, onStage: (stage: string) => void, pick: (data: Record<string, unknown>) => T): Promise<T> {
  worker ??= new Worker("/fm-reader/worker.js", { type: "module" });
  const w = worker;
  return new Promise((resolve, reject) => {
    const onMessage = ({ data }: MessageEvent) => {
      if (data.type === "stage") return onStage(data.stage);
      w.removeEventListener("message", onMessage);
      w.removeEventListener("error", onError);
      if (data.type === "done") resolve(pick(data));
      else reject(new Error(data.text ?? "The save could not be read."));
    };
    const onError = () => {
      w.removeEventListener("message", onMessage);
      w.removeEventListener("error", onError);
      worker?.terminate();
      worker = null;
      reject(new Error("The save reader stopped unexpectedly. Reload the page and try again."));
    };
    w.addEventListener("message", onMessage);
    w.addEventListener("error", onError);
    w.postMessage(message);
  });
}

/** Read a save for one club: the given one (by uid, else by name), or the first human manager's. */
export function readFmSave(file: File, onStage: (stage: string) => void, club?: { uid?: number | null; name?: string | null }): Promise<FmSaveSummary> {
  return ask({ type: "read", file, clubUid: club?.uid ?? null, clubName: club?.name ?? null }, onStage, (d) => d.summary as FmSaveSummary);
}

/** Clubs in the save whose name contains the query. */
export function searchFmClubs(file: File, query: string): Promise<FmClubChoice[]> {
  return ask({ type: "search", file, query }, () => {}, (d) => d.clubs as FmClubChoice[]);
}
