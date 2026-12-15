// Where a recorded set is analysed. Locally: the Python server (/api/analyse). In the static build
// (window.TAHOE_STATIC, e.g. on Netlify): a Web Worker running the same pipeline under Pyodide.
export const STATIC = !!window.TAHOE_STATIC;

let worker = null, seq = 0;
const pending = new Map();
let onStatus = () => {};
function getWorker() {
  if (worker) return worker;
  worker = new Worker("analyse_worker.js");
  worker.onmessage = (e) => {
    const m = e.data;
    if (m.type === "status") { onStatus(m.text); return; }
    if (m.type === "ready") return;
    const p = pending.get(m.id); if (!p) return;
    pending.delete(m.id);
    if (m.ok) p.resolve(m.out); else p.reject(new Error(m.error));
  };
  worker.onerror = (e) => { for (const p of pending.values()) p.reject(new Error(e.message || "worker error")); pending.clear(); worker = null; };
  return worker;
}

// Start loading Pyodide in the background (camera on, demo set) so the result comes quickly.
export function warm() { if (STATIC) getWorker().postMessage({ id: 0, payload: null }); }

export async function analyseSet(payload, status = () => {}) {
  if (!STATIC) {
    const r = await fetch("/api/analyse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const out = await r.json();
    if (!r.ok) throw new Error(out.error || `ошибка сервера ${r.status}`);
    return out;
  }
  onStatus = status;
  const id = ++seq;
  const out = await new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); getWorker().postMessage({ id, payload }); });
  if (out.error) throw new Error(out.error);
  return out;
}

// MediaPipe runtime and models: local vendor/ files, or the public CDNs in the static build.
const A = window.TAHOE_ASSETS;
export const wasmBase = () => (A ? A.wasm : "./vendor/wasm");
export const modelUrl = (name) => (A ? A.models[name] : `./vendor/models/${name}.task`);
