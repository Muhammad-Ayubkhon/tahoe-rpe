// Static hosting (e.g. Netlify) has no Python server, so the set is analysed here, in the browser:
// Pyodide runs the project's own pipeline (src/rpe) and the four models exported to JSON.
// Loaded only in the static build; the landmarks never leave the device.
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/";
importScripts(PYODIDE + "pyodide.js");

let ready = null;
async function init() {
  postMessage({ type: "status", text: "Загружаю Python в браузер (один раз, ~15 МБ)…" });
  const py = await loadPyodide({ indexURL: PYODIDE });
  await py.loadPackage(["numpy", "scipy"]);
  const files = await (await fetch("py/manifest.json")).json();
  py.FS.mkdirTree("/home/pyodide/web/rpe");
  await Promise.all(files.map(async (f) => py.FS.writeFile(`/home/pyodide/web/${f}`, await (await fetch(`py/${f}`)).text())));
  py.runPython("import sys; sys.path.insert(0, '/home/pyodide/web')");
  const run = py.pyimport("web_entry").run;
  postMessage({ type: "ready" });
  return run;
}

onmessage = async (e) => {
  const { id, payload } = e.data;
  try {
    ready = ready || init();
    const run = await ready;
    if (payload == null) return;                       // warm-up only
    postMessage({ type: "status", text: "Считаю признаки и модели…" });
    postMessage({ id, ok: true, out: JSON.parse(run(JSON.stringify(payload))) });
  } catch (err) {
    ready = null;
    postMessage({ id, ok: false, error: String(err.message || err) });
  }
};
