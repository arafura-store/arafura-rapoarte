// Analiza furnizorului — logica pură a paginii (PLAN.md, pasul CM-59). Fără rețea și fără pagină:
// merge și în browser (window.AnalizaLogica), și în node (require). Cifrele vin din bază (acțiunea furnizor_analiza).
// Aceeași definiție a coloanelor desenează tabelul din pagină și foaia din Excel.
(function (radacina, fabrica) {
  'use strict';
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else radacina.AnalizaLogica = m;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const RE_DATA = /^\d{4}-\d{2}-\d{2}/;
  function data(t) {                     // 'AAAA-LL-ZZ…' -> 'ZZ.LL.AAAA'; altceva -> ''
    const s = t === null || t === undefined ? '' : String(t);
    return RE_DATA.test(s) ? s.slice(8, 10) + '.' + s.slice(5, 7) + '.' + s.slice(0, 4) : '';
  }
  function deZile(n) {                   // „1 zi”, „14 zile”, „28 de zile”
    n = Number(n) || 0;
    const k = Math.abs(Math.round(n)) % 100;
    if (Math.abs(n) === 1) return n + ' zi';
    return n + ((k >= 20 || (k === 0 && n !== 0)) ? ' de zile' : ' zile');
  }
  function nr(x, z) {                    // număr românesc, fără zerouri inutile
    const v = Number(x);
    if (!Number.isFinite(v)) return '0';
    return v.toLocaleString('ro-RO', { maximumFractionDigits: z === undefined ? 1 : z });
  }
  function lei(x) {
    const v = Number(x);
    return (Number.isFinite(v) ? v : 0).toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' lei';
  }
  const lista = x => Array.isArray(x) ? x : [];

  // ----------------------------------------------------------------- parametrii din formular / adresă
  // f = { furnizor, stg, vz, familie } (texte); citesteZile vine din ComenziLogica (aceleași mesaje ca în Comenzi)
  function parametri(f, citesteZile, lim) {
    f = f || {};
    lim = lim || { stgMin: 30, stgMax: 365, vzMin: 14, vzMax: 365 };
    const furnizor = String(f.furnizor || '').trim();
    if (!furnizor) return { eroare: 'Alege furnizorul.' };
    const zs = citesteZile(f.stg, lim.stgMin, lim.stgMax, 'stagnare');
    if (zs.eroare) return { eroare: zs.eroare };
    const zv = citesteZile(f.vz, lim.vzMin, lim.vzMax, 'vanzari');
    if (zv.eroare) return { eroare: zv.eroare };
    const p = { furnizor, zile_stagnare: zs.zile, zile_vanzari: zv.zile };
    const fam = String(f.familie || '').trim();
    if (fam) p.familie = fam;
    return p;
  }

  // ----------------------------------------------------------------- locuri și texte
  function numeLoc(cod, locuri) {
    const c = cod === null || cod === undefined ? '' : String(cod);
    const l = lista(locuri).find(x => String(x.loc) === c);
    return l ? String(l.nume || l.scurt || c) : c;
  }
  const SURSA = { pe_drum: 'pe drum', din_depozit: 'din depozit', din_alt_magazin: 'din alt magazin', de_comandat: 'de comandat' };
  function textSursa(r, locuri) {
    r = r || {};
    if (r.sursa === 'din_alt_magazin') {
      const alte = lista(r.alte_locuri);
      if (!alte.length) return SURSA.din_alt_magazin;
      return SURSA.din_alt_magazin + ': ' + alte.map(a => numeLoc(a.loc, locuri) + ' (' + nr(a.stoc) + (a.stagneaza ? ', stagnează acolo' : '') + ')').join(', ');
    }
    return SURSA[r.sursa] || '';
  }
  function textVand(r, locuri) {
    return lista((r || {}).vand).map(v => numeLoc(v.loc, locuri) + ': vândut ' + nr(v.vandut) + ', stoc ' + nr(v.stoc)).join('; ');
  }
  function textAlte(r, locuri) {
    return lista((r || {}).alte_locuri).map(a => numeLoc(a.loc, locuri) + ': ' + nr(a.stoc) + (a.stagneaza ? ' (stagnează)' : '')).join('; ');
  }
  function textCelMaiBun(r, locuri) {
    const b = (r || {}).cel_mai_bun;
    return b && typeof b === 'object' ? numeLoc(b.loc, locuri) + ' (' + nr(b.vandut) + ')' : '';
  }

  // ----------------------------------------------------------------- cele cinci secțiuni (K99)
  // coloane(locuri) = [{ titlu, val(r), fel }]; fel: text, cant, lei, data
  const COD = [
    { titlu: 'Cod articol', val: r => r.cod_art || '', fel: 'text' },
    { titlu: 'Cod de bare', val: r => r.cod_bare || '', fel: 'text' },
    { titlu: 'Denumire', val: r => r.nume_art || '', fel: 'text' },
  ];
  const LOC = locuri => ({ titlu: 'Unde', val: r => numeLoc(r.loc, locuri), fel: 'text' });
  const SECTIUNI = [
    { cheie: 'negative', titlu: 'Stocuri negative', foaie: 'Negative',
      lamurire: () => 'Gestiunile unde stocul produsului e pe minus (greșeli de evidență de reglat). Valoarea = bucățile pe minus × costul de achiziție.',
      coloane: () => COD.concat([
        { titlu: 'Gestiunea', val: r => r.nume || r.gestiune || '', fel: 'text' },
        { titlu: 'Stoc', val: r => r.stoc, fel: 'cant' },
        { titlu: 'Valoare la cost', val: r => r.valoare, fel: 'lei' }]) },
    { cheie: 'stagneaza', titlu: 'Stagnează', foaie: 'Stagnează',
      lamurire: (zs) => 'Locul are marfa de cel puțin ' + deZile(zs) + ' și în ultimele ' + deZile(zs) + ' n-a vândut nimic și n-a primit marfă. '
        + 'La Depozit: produsul nu s-a vândut nicăieri în firmă în aceste zile. Valoarea = stocul × costul de achiziție (bani blocați).',
      coloane: locuri => COD.concat([LOC(locuri),
        { titlu: 'Bucăți', val: r => r.buc, fel: 'cant' },
        { titlu: 'Cost', val: r => r.pret_achizitie, fel: 'lei' },
        { titlu: 'Valoare la cost', val: r => r.valoare, fel: 'lei' },
        { titlu: 'În magazin din', val: r => r.marfa_din, fel: 'data' },
        { titlu: 'Ultima intrare', val: r => r.ultima_intrare, fel: 'data' },
        { titlu: 'Ultima vânzare', val: r => r.ultima_vanzare, fel: 'data' }]) },
    { cheie: 'de_mutat', titlu: 'Stagnează aici, se vinde în altă parte', foaie: 'Se vinde în altă parte',
      lamurire: (zs, zv) => 'Marfa care stagnează într-un magazin, dar alt magazin a vândut produsul în ultimele ' + deZile(zv) + '. '
        + 'Întâi cele unde magazinul care vinde n-are stoc. Numai informație: nu se mută nimic.',
      coloane: locuri => COD.concat([LOC(locuri),
        { titlu: 'Bucăți', val: r => r.buc, fel: 'cant' },
        { titlu: 'Valoare la cost', val: r => r.valoare, fel: 'lei' },
        { titlu: 'Vândut în alte magazine', val: r => r.vandut_altii, fel: 'cant' },
        { titlu: 'Unde se vinde', val: r => textVand(r, locuri), fel: 'text' },
        { titlu: 'Vândut en gros (depozit)', val: r => r.vandut_engros, fel: 'cant' }]) },
    { cheie: 'lipsuri', titlu: 'Lipsuri', foaie: 'Lipsuri',
      lamurire: (zs, zv) => 'Locul n-are stoc (0 sau minus), dar a vândut produsul în ultimele ' + deZile(zv) + '. '
        + 'De unde se poate lua: pe drum, din depozit, din alt magazin sau de comandat.',
      coloane: locuri => COD.concat([LOC(locuri),
        { titlu: 'Stoc', val: r => r.stoc, fel: 'cant' },
        { titlu: 'Vândut în perioadă', val: r => r.vandut, fel: 'cant' },
        { titlu: 'Ultima vânzare', val: r => r.ultima_vanzare, fel: 'data' },
        { titlu: 'Pe drum', val: r => r.pe_drum, fel: 'cant' },
        { titlu: 'Stoc depozit', val: r => r.stoc_depozit, fel: 'cant' },
        { titlu: 'De unde se poate lua', val: r => textSursa(r, locuri), fel: 'text' },
        { titlu: 'Alte locuri cu stoc', val: r => textAlte(r, locuri), fel: 'text' }]) },
    { cheie: 'niciodata', titlu: 'Niciodată trimise', foaie: 'Niciodată trimise',
      lamurire: (zs, zv) => 'Magazinul n-a avut niciodată produsul (din aprilie 2024), dar alte magazine l-au vândut în ultimele ' + deZile(zv) + '. '
        + 'Ordonate după cât au vândut celelalte.',
      coloane: locuri => COD.concat([LOC(locuri),
        { titlu: 'Vândut în alte magazine', val: r => r.vandut_altii, fel: 'cant' },
        { titlu: 'În câte magazine', val: r => r.nr_locuri_care_vand, fel: 'cant' },
        { titlu: 'Cel mai bun', val: r => textCelMaiBun(r, locuri), fel: 'text' },
        { titlu: 'Stoc depozit', val: r => r.stoc_depozit, fel: 'cant' }]) },
  ];

  // valoarea unei coloane ca text, pentru pagină
  function textCelula(c, r) {
    let v;
    try { v = c.val(r || {}); } catch (e) { v = ''; }
    if (v === null || v === undefined || v === '') return '';
    if (c.fel === 'cant') return nr(v);
    if (c.fel === 'lei') return lei(v);
    if (c.fel === 'data') return data(v);
    return String(v);
  }
  // … și ca celulă Excel (construiesteXlsxFoi): numerele rămân numere
  function celulaXlsx(c, r) {
    let v;
    try { v = c.val(r || {}); } catch (e) { v = ''; }
    if (v === null || v === undefined || v === '') return '';
    if (c.fel === 'cant' || c.fel === 'lei') {
      const n = Number(v);
      return Number.isFinite(n) ? { n, fel: c.fel === 'lei' ? 'lei' : 'cant' } : '';
    }
    if (c.fel === 'data') return data(v);
    return String(v);
  }

  // ----------------------------------------------------------------- cartelele de sus
  function carduri(sumar) {
    const s = sumar || {};
    const g = k => s[k] || {};
    return [
      { cheie: 'negative', text: nr(g('negative').nr) + ' stocuri negative (' + lei(g('negative').valoare) + ' la cost)' },
      { cheie: 'stagneaza', text: nr(g('stagneaza').buc) + ' buc. stagnează (' + nr(g('stagneaza').nr_produse) + ' produse, ' + lei(g('stagneaza').valoare) + ' la cost)' },
      { cheie: 'de_mutat', text: nr(g('de_mutat').nr) + ' stagnează aici, dar se vând în altă parte' },
      { cheie: 'lipsuri', text: nr(g('lipsuri').nr) + ' lipsuri (' + nr(g('lipsuri').nr_produse) + ' produse)' },
      { cheie: 'niciodata', text: nr(g('niciodata').nr) + ' niciodată trimise (' + nr(g('niciodata').nr_produse) + ' produse)' },
    ];
  }

  // ----------------------------------------------------------------- Excelul: „Sumar” + câte o foaie pe secțiune
  // cap = { furnizor, familie, data_d, zile_stagnare, zile_vanzari, vanzari: {de_la, pana_la} }; sectiuni = { cheie: [rânduri] }
  function foiAnaliza(cap, sumar, sectiuni, locuri) {
    cap = cap || {}; const s = sumar || {}; sectiuni = sectiuni || {};
    const gros = t => ({ text: t, gros: true });
    const n = (x, fel) => { const v = Number(x); return Number.isFinite(v) ? { n: v, fel: fel || 'cant' } : ''; };
    const vz = cap.vanzari || {};
    const g = k => s[k] || {};
    const sumarR = [
      [gros('Analiza furnizorului')],
      ['Furnizor', String(cap.furnizor || '')],
    ];
    if (cap.familie) sumarR.push(['Familia', String(cap.familie)]);
    sumarR.push(
      ['Date la', data(cap.data_d)],
      ['Stagnează după', deZile(cap.zile_stagnare)],
      ['Vânzări și lipsuri', data(vz.de_la) + ' – ' + data(vz.pana_la) + ' (' + deZile(cap.zile_vanzari) + ')'],
      [],
      [gros('Secțiunea'), gros('Rânduri'), gros('Bucăți'), gros('Valoare la cost')],
      ['Stocuri negative', n(g('negative').nr), n(g('negative').buc), n(g('negative').valoare, 'lei')],
      ['Stagnează', n(g('stagneaza').nr), n(g('stagneaza').buc), n(g('stagneaza').valoare, 'lei')],
      ['Stagnează aici, se vinde în altă parte', n(g('de_mutat').nr), n(g('de_mutat').buc), n(g('de_mutat').valoare, 'lei')],
      ['Lipsuri', n(g('lipsuri').nr), '', ''],
      ['Niciodată trimise', n(g('niciodata').nr), '', ''],
      [],
      [gros('Stagnează pe locuri'), gros('Produse'), gros('Bucăți'), gros('Valoare la cost')]);
    lista(g('stagneaza').pe_locuri).forEach(p => sumarR.push([numeLoc(p.loc, locuri), n(p.nr), n(p.buc), n(p.valoare, 'lei')]));
    const foi = [{ nume: 'Sumar', latimi: [40, 14, 12, 16], randuri: sumarR }];
    SECTIUNI.forEach(sec => {
      const col = sec.coloane(locuri);
      const randuri = [col.map(c => gros(c.titlu))].concat(lista(sectiuni[sec.cheie]).map(r => col.map(c => celulaXlsx(c, r))));
      foi.push({ nume: sec.foaie, ingheata: 1,
        latimi: col.map(c => c.titlu === 'Denumire' ? 45 : c.fel === 'text' && /Unde se vinde|Alte locuri|De unde/.test(c.titlu) ? 40 : c.fel === 'text' ? 16 : 12),
        randuri });
    });
    return foi;
  }
  function numeFisierAnaliza(cap) {
    const c = cap || {};
    const f = String(c.furnizor || '').replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 60) || 'furnizor';
    const d = String(c.data || c.data_d || new Date().toISOString().slice(0, 10)).slice(0, 10);
    return 'Analiza - ' + f + ' - ' + d + '.xlsx';
  }

  return { parametri, SECTIUNI, numeLoc, textSursa, textVand, textAlte, textCelMaiBun, textCelula, celulaXlsx, carduri,
    foiAnaliza, numeFisierAnaliza, data, deZile, nr, lei };
}));
