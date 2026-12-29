// File de tâches vers un petit groupe de workers.
const pool = [], wait = new Map(); let id = 0, next = 0;
for (let i = 0; i < Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 4) - 2)); i++) {
  const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  w.onmessage = e => { const f = wait.get(e.data.id); wait.delete(e.data.id); f?.ok(e.data); };
  w.onerror = e => { for (const f of wait.values()) f.ko(new Error('worker : ' + (e.message || 'chargement impossible'))); wait.clear(); };
  pool.push(w);
}
export const pending = () => wait.size;
export const run = (type, args) => new Promise((ok, ko) => { const i = ++id; wait.set(i, { ok, ko }); pool[next++ % pool.length].postMessage({ ...args, type, id: i }); });
