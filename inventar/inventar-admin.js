// Pagina adminului, inventar (PLAN.md INV2, L3, decizia 14): raportul „Diferențe suspecte”.
// Fără pagină și fără rețea: merge și în browser (window.InventarAdmin), și în node (require).
// Numai după cifre (numărat față de scriptic), nu după denumire. Se uită numai la rândurile scanate
// (stare „numarat”); NESCANATELE au lista lor.
(function (radacina, fabrica) {
  'use strict';
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else radacina.InventarAdmin = m;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const PRAG_RAPORT = 10;      // de câte ori diferă numărat / scriptic (amândouă peste 0)
  const PRAG_DIFERENTA = 5;    // ... și diferența de cel puțin atâtea bucăți
  const PRAG_DIN_ZERO = 20;    // numărat ≥ 20 cu scriptic ≤ 0, sau numărat 0 cu scriptic ≥ 20

  function nr(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
    return null;
  }
  function scrie(v) {
    return (Math.round(v * 1000) / 1000).toLocaleString('ro-RO', { maximumFractionDigits: 3 });
  }

  // randuri = ar_inv_stare().randuri → rândurile suspecte, fiecare cu `motiv`, ordonate după |diferență| descrescător
  function diferenteSuspecte(randuri) {
    const rez = [];
    for (const r of Array.isArray(randuri) ? randuri : []) {
      if (!r || typeof r !== 'object' || r.stare !== 'numarat') continue;
      const n = nr(r.numarat);
      const s = nr(r.scriptic);
      if (n === null || s === null) continue;
      const dif = n - s;
      let motiv = null;
      if (n > 0 && s > 0) {
        const raport = Math.max(n, s) / Math.min(n, s);
        if (raport >= PRAG_RAPORT && Math.abs(dif) >= PRAG_DIFERENTA) {
          const k = Math.round(raport);
          const de = (k % 100 === 0 || k % 100 >= 20) ? ' de' : '';     // „de 10 ori”, „de 100 de ori”, „de 105 ori”
          motiv = 'numărat de ' + scrie(k) + de + ' ori mai ' + (n < s ? 'puțin' : 'mult') + ' decât în program'
            + ' (' + scrie(n) + ' față de ' + scrie(s) + ')';
        }
      } else if (n >= PRAG_DIN_ZERO && s <= 0) {
        motiv = 'numărat ' + scrie(n) + ', în program ' + (s === 0 ? 'nimic' : scrie(s));
      } else if (n === 0 && s >= PRAG_DIN_ZERO) {
        motiv = 'numărat 0, în program ' + scrie(s);
      }
      if (motiv) rez.push(Object.assign({}, r, { motiv, dif_calc: dif }));
    }
    rez.sort((a, b) => Math.abs(b.dif_calc) - Math.abs(a.dif_calc));
    return rez;
  }

  return { PRAG_RAPORT, PRAG_DIFERENTA, PRAG_DIN_ZERO, diferenteSuspecte };
}));
