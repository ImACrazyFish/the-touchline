// Reads a Football Manager 26/27 save inside this module worker, with Pyodide and fmsave
// (https://github.com/rhiever/fmsave, MIT). The picked File is mounted read-only with WORKERFS,
// so its bytes are read straight from disk and never leave the computer. The only network
// requests fetch Pyodide (jsDelivr), fmsave (PyPI) and touchline_reader.py (this site).

const PYODIDE_VERSION = "314.0.7";
const FMSAVE_VERSION = "0.21.0";

let ready = null;
let pyodide = null;
let reader = null;

async function boot() {
  const indexURL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
  postMessage({ type: "stage", stage: "Loading the save reader" });
  const { loadPyodide } = await import(indexURL + "pyodide.mjs");
  pyodide = await loadPyodide({ indexURL });
  // The game saving over the file mid-read would kill Pyodide; give Python an I/O error instead.
  const ops = pyodide.FS.filesystems.WORKERFS.stream_ops;
  const read = ops.read;
  ops.read = function (...args) {
    try {
      return read.apply(this, args);
    } catch (error) {
      if (error instanceof pyodide.FS.ErrnoError) throw error;
      throw new pyodide.FS.ErrnoError(29);
    }
  };
  await pyodide.loadPackage("micropip");
  await pyodide.pyimport("micropip").install(`fmsave==${FMSAVE_VERSION}`);
  const source = await (await fetch(new URL("./touchline_reader.py", import.meta.url))).text();
  pyodide.FS.writeFile("/home/pyodide/touchline_reader.py", source);
  reader = pyodide.pyimport("touchline_reader");
}

let mounted = null; // the File now mounted at /save, kept so another club of it reads quickly

function unmount() {
  try { reader?.forget(); } catch { /* nothing open */ }
  try { pyodide.FS.unmount("/save"); } catch { /* nothing mounted */ }
  mounted = null;
}

const sameFile = (a, b) => a && b && a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

function mount(file) {
  if (sameFile(mounted, file)) return;
  unmount();
  pyodide.FS.mkdirTree("/save");
  pyodide.FS.mount(pyodide.FS.filesystems.WORKERFS, { files: [file] }, "/save");
  mounted = file;
}

onmessage = async ({ data }) => {
  if (data.type !== "read" && data.type !== "search") return;
  try {
    ready ??= boot();
    await ready;
  } catch {
    ready = null;
    postMessage({ type: "error", text: "The save reader could not load. Check your internet connection and try again." });
    return;
  }
  const file = data.file;
  try {
    mount(file);
    const path = "/save/" + file.name;
    if (data.type === "search") {
      const answer = JSON.parse(reader.search(path, data.query ?? ""));
      if (answer.error) postMessage({ type: "error", text: answer.error });
      else postMessage({ type: "done", clubs: answer.ok });
      return;
    }
    postMessage({ type: "stage", stage: data.clubName || data.clubUid != null ? "Reading this club's season" : "Reading your save" });
    const answer = JSON.parse(reader.call(path, data.clubUid ?? undefined, data.clubName ?? undefined));
    if (answer.error) {
      unmount();
      postMessage({ type: "error", text: answer.error });
    } else postMessage({ type: "done", summary: answer.ok });
  } catch {
    unmount();
    postMessage({ type: "error", text: "Something went wrong reading this save. Reload the page and try again." });
  }
};
