// Fișierul Excel al reglării negativelor, pentru TEAM (PLAN.md, faza C: deciziile 80, 81, 101, 117).
// Pur, fără pagină și fără rețea: merge și în browser (window.ReglareExcel), și în node (require).
// - foiReglare(date): JSON-ul de export (decizia 117) → foile pentru InventarTeam.construiesteXlsxFoi;
// - numeFisierReglare(date): „Reglare negative - <cod> <nume> - <AAAA-LL-ZZ>[ - refăcut K][-CIORNA].xlsx”.
(function (radacina, fabrica) {
  'use strict';
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else radacina.ReglareExcel = m;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const FOAIE_INTRARE = 'INTRARE din INV';
  const FOAIE_IESIRE = 'IEȘIRE spre INV';
  const FOAIE_PERECHI = 'Perechi';
  const RAND_CIORNA = 'CIORNĂ — neaprobată, NU se operează';
  const CAP_PRODUSE = ['Cod articol', 'Denumire', 'Cantitate', 'Cost unitar', 'Valoare'];
  // RN-P6 (cerut de Eugen): costurile, prețurile, lei pe fiecare parte, diferența, „Același furnizor”, TOTAL
  const CAP_PERECHI = ['Cod minus', 'Denumire minus', 'Bucăți stinse', 'Cost minus', 'Preț vânzare minus', 'Lei minus',
    'Cod sursă', 'Denumire sursă', 'Bucăți luate', 'Cost sursă', 'Preț vânzare sursă', 'Lei sursă', 'Diferența lei',
    'Același furnizor', 'Cine a stabilit', 'Însemnări'];
  const FELURI = { luna: 'sfârșit de lună', inventar: 'înainte de inventar' };

  function eroare(t) { return new Error('reglare Excel: ' + t); }
  function rot(n, z) {
    const p = Math.pow(10, z);
    const r = Math.round((n + (n >= 0 ? 1 : -1) * Number.EPSILON * Math.abs(n)) * p) / p;
    return Object.is(r, -0) ? 0 : r;
  }
  function numar(v, ce, rand) {
    const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
    if (!Number.isFinite(n)) throw eroare(ce + ' nu e număr la rândul ' + rand + ' („' + v + '”)');
    return n;
  }
  function text(v) { return v === null || v === undefined ? '' : String(v); }
  function zi(t) {                       // „2026-11-30” → „30.11.2026”
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(text(t));
    return m ? m[3] + '.' + m[2] + '.' + m[1] : text(t);
  }
  function ziOra(t) {                    // „2026-12-15T14:30:05+02:00” → „15.12.2026 14:30” (textual, fără fus orar)
    const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(text(t));
    return m ? m[3] + '.' + m[2] + '.' + m[1] + ' ' + m[4] + ':' + m[5] : zi(t);
  }
  function compara(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

  function verifica(date) {
    if (!date || typeof date !== 'object') throw eroare('lipsesc datele');
    const g = date.gestiune || {};
    if (!text(g.cod).trim()) throw eroare('lipsește codul gestiunii');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text(date.perioada_la))) throw eroare('perioada_la nu e o zi AAAA-LL-ZZ');
    if (!date.ciorna) {
      const i = date.inchidere || {};
      if (!(Number.isInteger(i.numar) && i.numar >= 1 && text(i.nume).trim() && text(i.la).trim()))
        throw eroare('reglarea nu e închisă (lipsește închiderea: număr, nume, la) — fișierul pentru TEAM se face numai după închidere');
    }
    if (!Array.isArray(date.randuri)) throw eroare('lipsesc rândurile');
  }

  function antet(date) {
    const g = date.gestiune;
    const r = [];
    if (date.ciorna) r.push([{ text: RAND_CIORNA, gros: true }]);
    r.push([{ text: 'Gestiunea: ' + text(g.cod) + ' ' + text(g.nume), gros: true }]);
    r.push(['Reglare ' + (FELURI[date.fel] || text(date.fel)) + ' — balanța ' + zi(date.perioada_de) + ' – ' + zi(date.perioada_la)]);
    r.push(['Fișierul balanței: ' + text(date.fisier_balanta)]);
    const rd = (date.reglat_de || []).map(x => text(x.nume) + ' (' + numar(x.perechi, 'perechi', x.nume) + ' perechi)');
    r.push(['Reglat de: ' + (rd.length ? rd.join(', ') : '—')]);
    const i = date.inchidere;
    r.push([i && i.numar ? 'Închisă de ' + text(i.nume) + ' la ' + ziOra(i.la) + ' — închiderea nr. ' + i.numar : 'Neînchisă']);
    r.push(['Versiunea regulilor: ' + text(date.versiune_reguli)]);
    return r;
  }

  function aduna(randuri, cod, nume, cant, cost, notaCost) {
    const m = new Map();
    randuri.forEach((x, k) => {
      const c = text(x[cod]).trim();
      if (!c) throw eroare('lipsește ' + cod + ' la rândul ' + (k + 1));
      const q = numar(x[cant], cant, k + 1);
      if (!(q > 0)) throw eroare(cant + ' trebuie să fie mai mare ca 0 la rândul ' + (k + 1));
      const pret = x[cost] === null || x[cost] === undefined || x[cost] === '' ? 0 : numar(x[cost], cost, k + 1);
      const e = m.get(c);
      if (!e) m.set(c, { cod: c, nume: text(x[nume]), cant: q, cost: rot(pret, 4), nota: text(x[notaCost]) });
      else {
        if (rot(pret, 4) !== e.cost) throw eroare('costuri diferite pentru codul ' + c + ' (' + e.cost + ' și ' + rot(pret, 4) + ')');
        e.cant += q;
      }
    });
    return [...m.values()].sort((a, b) => compara(a.cod, b.cod));
  }

  function foaieProduse(nume, date, produse) {
    const r = antet(date);
    r.push([]);
    r.push(CAP_PRODUSE.map(t => ({ text: t, gros: true })));
    let total = 0;
    produse.forEach(p => {
      const cant = rot(p.cant, 3);
      const val = rot(cant * p.cost, 2);
      total = rot(total + val, 2);
      r.push([p.cod, p.nume, { n: cant, fel: 'cant' }, { n: p.cost, fel: 'cost' }, { n: val, fel: 'lei' }]);
    });
    r.push([{ text: 'TOTAL', gros: true }, '', '', '', { n: total, fel: 'lei', gros: true }]);
    return { nume, randuri: r, latimi: [16, 48, 12, 12, 14] };
  }

  function cine(x) {
    if (x.origine === 'manual') return 'legat manual — ' + text(x.autor);
    return 'algoritm ' + text(x.treapta) + (text(x.autor) ? ' — acceptat de ' + text(x.autor) : '');
  }
  function nrSauGol(v, fel, z) {
    if (v === null || v === undefined || v === '') return '';
    const n = Number(v);
    return Number.isFinite(n) ? { n: rot(n, z), fel } : '';
  }
  function acelasiFurnizor(x) {       // aceleași cuvinte ca pagina (acelasiFurnizor din reglare.js)
    if (!('furnizor_minus' in x) && !('furnizor_sursa' in x)) return '';
    const a = text(x.furnizor_minus).trim(), b = text(x.furnizor_sursa).trim();
    if (!a || !b) return 'furnizor necunoscut';
    return a.toLowerCase() === b.toLowerCase() ? 'da' : 'NU — ' + b;
  }
  // RN-P6b, decizia 146: textul însemnării de depozit, același în pagină (reglare.js) și în Excel
  function TEXT_FARA_MARFA_IN_LUNA(n) {
    const v = Math.round(Number(n) * 1000) / 1000;
    return 'magazinul n-a avut marfa în lună; în depozit sunt ' + String(Number.isFinite(v) ? v : 0).replace('.', ',') + ' pe același cod';
  }
  const DEPOZIT_VECHI = /^marf[aă] [iî]n depozit pe acela[sș]i cod/i;    // venit din baza dinainte de RN-P6b
  function insemnari(x) {
    const l = [];
    // decizia 149: „fara cost” scris de bază devine „fără cost” ÎNAINTE de scoaterea dublurilor
    const ad = t => { t = text(t).trim().replace(/fara cost/g, 'fără cost'); if (t && !DEPOZIT_VECHI.test(t) && !l.includes(t)) l.push(t); };
    (Array.isArray(x.insemnari) ? x.insemnari : text(x.insemnari) ? [x.insemnari] : []).forEach(ad);
    const nc = (n, ce) => { if (text(n).trim()) ad(text(n).trim() + ' (' + ce + ')'); };
    nc(x.nota_cost_minus, 'minus');
    nc(x.nota_cost_sursa, 'sursă');
    if (x.fara_intrari === true) ad(TEXT_FARA_MARFA_IN_LUNA(x.depozit));
    return l.length ? l.join('; ') : '—';
  }

  function foiReglare(date) {
    verifica(date);
    const rr = date.randuri;
    const intrare = aduna(rr, 'cod_minus', 'nume_minus', 'buc_stinse', 'cost_minus', 'nota_cost_minus');
    const iesire = aduna(rr, 'cod_sursa', 'nume_sursa', 'buc_sursa', 'cost_sursa', 'nota_cost_sursa');
    const per = antet(date);
    per.push(['Perechi: ' + rr.length + (Number.isFinite(date.fara_cost) && date.fara_cost > 0
      ? ' — produse fără cost: ' + date.fara_cost : '')]);
    per.push([]);
    per.push(CAP_PERECHI.map(t => ({ text: t, gros: true })));
    const ord = rr.map((x, k) => ({ x, k })).sort((a, b) =>
      compara(text(a.x.cod_minus), text(b.x.cod_minus)) || compara(text(a.x.cod_sursa), text(b.x.cod_sursa)) || a.k - b.k);
    let tm = 0, ts = 0;
    ord.forEach(({ x }) => {
      const qm = rot(numar(x.buc_stinse, 'buc_stinse', '?'), 3), qs = rot(numar(x.buc_sursa, 'buc_sursa', '?'), 3);
      const cm = x.cost_minus === null || x.cost_minus === undefined || x.cost_minus === '' ? 0 : rot(numar(x.cost_minus, 'cost_minus', '?'), 4);
      const cs = x.cost_sursa === null || x.cost_sursa === undefined || x.cost_sursa === '' ? 0 : rot(numar(x.cost_sursa, 'cost_sursa', '?'), 4);
      const lm = rot(qm * cm, 2), ls = rot(qs * cs, 2);
      tm = rot(tm + lm, 2); ts = rot(ts + ls, 2);
      per.push([text(x.cod_minus), text(x.nume_minus), { n: qm, fel: 'cant' }, { n: cm, fel: 'cost' }, nrSauGol(x.pret_minus, 'lei', 2),
        { n: lm, fel: 'lei' }, text(x.cod_sursa), text(x.nume_sursa), { n: qs, fel: 'cant' }, { n: cs, fel: 'cost' },
        nrSauGol(x.pret_sursa, 'lei', 2), { n: ls, fel: 'lei' }, { n: rot(lm - ls, 2), fel: 'lei' }, acelasiFurnizor(x),
        cine(x), insemnari(x)]);
    });
    per.push([{ text: 'TOTAL', gros: true }, '', '', '', '', { n: tm, fel: 'lei', gros: true }, '', '', '', '', '',
      { n: ts, fel: 'lei', gros: true }, { n: rot(tm - ts, 2), fel: 'lei', gros: true }]);
    return [foaieProduse(FOAIE_INTRARE, date, intrare), foaieProduse(FOAIE_IESIRE, date, iesire),
      { nume: FOAIE_PERECHI, randuri: per, latimi: [14, 36, 10, 10, 10, 10, 14, 36, 10, 10, 10, 10, 11, 22, 30, 44] }];
  }

  function curata(t) {
    return text(t).replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function numeFisierReglare(date) {
    const g = (date && date.gestiune) || {};
    let n = 'Reglare negative - ' + curata(text(g.cod) + ' ' + text(g.nume)) + ' - ' + curata(text(date.perioada_la).slice(0, 10));
    const k = date.inchidere && Number.isInteger(date.inchidere.numar) ? date.inchidere.numar : 1;
    if (k >= 2) n += ' - refăcut ' + k;
    if (date.ciorna) n += '-CIORNA';
    return n + '.xlsx';
  }

  return { FOAIE_INTRARE, FOAIE_IESIRE, FOAIE_PERECHI, RAND_CIORNA, CAP_PRODUSE, CAP_PERECHI, foiReglare, numeFisierReglare,
    TEXT_FARA_MARFA_IN_LUNA, insemnari };
}));
