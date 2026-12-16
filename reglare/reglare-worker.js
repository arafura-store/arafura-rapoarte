// Firul (Web Worker de tip module) al paginii „Reglare negative” (PLAN.md, faza C: RN-C13).
//   new Worker('reglare/reglare-worker.js', { type: 'module' })
// Mesaje: ← {ce: 'gata', versiune, secundePornire} | {ce: 'refuz', mesaj}
//         → {ce: 'propune', id, intrari}  ← {ce: 'rezultat', id, rezultat, sugestii, secunde} | {ce: 'refuz', id, mesaj}
import { loadPyodide } from './pyodide/pyodide.mjs';
import { pornesteFir } from './reglare-fir.js';

const baza = new URL('./', import.meta.url);
async function citeste(cale) {
  const r = await fetch(new URL(cale, baza), { cache: 'no-store' });
  if (!r.ok) throw new Error('nu pot citi ' + cale + ' (' + r.status + ')');
  return new Uint8Array(await r.arrayBuffer());
}

const fir = pornesteFir({ loadPyodide, citeste, indexURL: new URL('./pyodide/', baza).href });
fir.then(f => postMessage({ ce: 'gata', versiune: f.versiune, secundePornire: f.secundePornire }),
  e => postMessage({ ce: 'refuz', mesaj: String(e && e.message || e) }));

onmessage = async ev => {
  const m = ev.data || {};
  if (m.ce !== 'propune') return;
  try {
    const f = await fir;
    const r = f.propune(m.intrari);
    if (r.refuz) postMessage({ ce: 'refuz', id: m.id, mesaj: r.refuz });
    else postMessage({ ce: 'rezultat', id: m.id, rezultat: r.rezultat, sugestii: r.sugestii, secunde: r.secunde });
  } catch (e) {
    postMessage({ ce: 'refuz', id: m.id, mesaj: String(e && e.message || e) });
  }
};
