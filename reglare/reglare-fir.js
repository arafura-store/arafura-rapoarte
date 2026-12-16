// Firul de calcul al reglării (PLAN.md, faza C: RN-C13; deciziile 87, 90, 113). Folosit de reglare-worker.js în
// browser și de testul din node. Pornește Pyodide, aduce copiile .py, le verifică amprenta (pe OCTEȚI), rulează cazul
// de control; numai dacă totul iese la fel, răspunde la „propune”.
export class RefuzFir extends Error {
  constructor(m) { super(m); this.name = 'RefuzFir'; }
}

async function sha256(octeti) {
  const h = await crypto.subtle.digest('SHA-256', octeti);
  return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2, '0')).join('');
}

const PY_PORNIRE = `
import sys, json
if '/home/pyodide/reglare' not in sys.path:
    sys.path.insert(0, '/home/pyodide/reglare')
import reglare_pagina as RP

def _rotund(o):
    return json.loads(json.dumps(o, ensure_ascii=False))

def control(text):
    c = json.loads(text)
    rez = RP.propune_gestiune(c["intrari"])
    sug = RP.sugestii_gestiune(c["intrari"], rez)
    dif = [k for k, a, b in (("rezultat", _rotund(rez), c["rezultat"]), ("sugestii", _rotund(sug), c["sugestii"])) if a != b]
    return ", ".join(dif)

def propune(text):
    intr = json.loads(text)
    try:
        rez = RP.propune_gestiune(intr)
        sug = RP.sugestii_gestiune(intr, rez)
    except RP.EroareReglare as e:
        return json.dumps({"refuz": str(e)}, ensure_ascii=False)
    return json.dumps({"rezultat": rez, "sugestii": sug}, ensure_ascii=False)
`;

// citeste(cale) → Uint8Array (cale relativă la folderul web/reglare). loadPyodide = funcția din pyodide.mjs.
export async function pornesteFir({ loadPyodide, citeste, indexURL }) {
  const t0 = Date.now();
  const py = await loadPyodide(indexURL ? { indexURL } : {});
  const amprente = JSON.parse(new TextDecoder().decode(await citeste('amprente.json')));
  const nume = Object.keys(amprente).sort();
  if (nume.join(',') !== 'reglare_logica.py,reglare_pagina.py') throw new RefuzFir('amprente.json nu are cele două fișiere');
  try { py.FS.mkdir('/home/pyodide/reglare'); } catch (e) { /* există */ }
  for (const f of nume) {
    const oct = await citeste('py/' + f);
    const h = await sha256(oct);
    if (h !== amprente[f]) {
      throw new RefuzFir('fișierul de calcul ' + f + ' nu e cel păzit (amprenta ' + h.slice(0, 12) + '… în loc de '
        + amprente[f].slice(0, 12) + '…). Calculul NU pornește; spune-i lui Eugen.');
    }
    py.FS.writeFile('/home/pyodide/reglare/' + f, oct);
  }
  py.runPython(PY_PORNIRE);
  const control = py.globals.get('control');
  const caz = new TextDecoder().decode(await citeste('caz-control.json'));
  let dif;
  try { dif = control(caz); } finally { control.destroy(); }
  if (dif) throw new RefuzFir('cazul de control nu iese la fel (' + dif + '). Calculul NU pornește; spune-i lui Eugen.');
  const fPropune = py.globals.get('propune');
  return {
    versiune: py.version,
    secundePornire: (Date.now() - t0) / 1000,
    propune(intrari) {
      const t = Date.now();
      const r = JSON.parse(fPropune(JSON.stringify(intrari)));
      r.secunde = (Date.now() - t) / 1000;
      return r;
    },
  };
}
