"use client";
import type { FmSaveSummary } from "./types";

// Runs public/fm-reader/worker.js. One worker is kept per page so Pyodide and fmsave load once.
let worker: Worker | null = null;

export function readFmSave(file: File, onStage: (stage: string) => void): Promise<FmSaveSummary> {
  worker ??= new Worker("/fm-reader/worker.js", { type: "module" });
  const w = worker;
  return new Promise((resolve, reject) => {
    const onMessage = ({ data }: MessageEvent) => {
      if (data.type === "stage") return onStage(data.stage);
      w.removeEventListener("message", onMessage);
      w.removeEventListener("error", onError);
      if (data.type === "done") resolve(data.summary as FmSaveSummary);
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
    w.postMessage({ type: "read", file });
  });
}
