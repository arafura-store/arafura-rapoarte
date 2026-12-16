// Regulile paginii „Reglare negative” care nu țin de bază (PLAN.md, faza C: deciziile 61, 85, 92, 94, 109; RN-C6).
// Pur, fără pagină și fără rețea: merge și în browser (window.ReglareLogica), și în node (require).
(function (radacina, fabrica) {
  'use strict';
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else radacina.ReglareLogica = m;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Decizia 94 + răspunsul 40 al lui Eugen (15.12.2026): cele 6 magazine și gestiunea 50.
  // Aceeași listă ca MAGAZINE din scripts/reglare_pagina.py (testul 48 o păzește).
  const GESTIUNI_REGLARE = { '3': 'Tomis 3', '12': 'Marvimex', '16': 'Medgidia', '21': 'Poarta 6', '32': 'Babadag',
    '64': 'Navodari', '50': 'Magazin Servicii' };
  // Numele din fișier care se potrivesc fiecărei gestiuni (literele mari, fără diacritice, spațiile strânse).
  const NUME_IN_FISIER = { '3': ['TOMIS 3'], '12': ['MARVIMEX'], '16': ['MEDGIDIA'], '21': ['POARTA 6'], '32': ['BABADAG'],
    '64': ['NAVODARI'], '50': ['MAGAZIN SERVICII', 'SERVICII'], '40': ['SHOWROOM'], '70': ['DEPOZIT'] };
  const NUME_RE = /^(\d{4})-(\d{2})-(\d{2})-(.+)\.xlsx$/i;
  const BALANTE_CORECTURA_RE = /^\d{4}-\d{2}-BALANTE\.xlsx$/i;
  const SURSE = { 'drive-negative': 'luna', 'drive-inventar': 'inventar', 'calculator': null };
  const TOLERANTA = 0.0005;      // ca TOLERANTA din reglare_logica.py
  const STARI_PROPUSE = ['propus', 'acceptat', 'legat'];
  const STARI_SIGURE = ['acceptat', 'legat'];

  class Refuz extends Error {
    constructor(mesaj) { super(mesaj); this.name = 'Refuz'; }
  }

  function dataIso(a, l, z) {
    a = Number(a); l = Number(l); z = Number(z);
    if (!(a >= 1900 && a <= 9999 && l >= 1 && l <= 12 && z >= 1)) return null;
    const d = new Date(Date.UTC(a, l - 1, z));
    if (d.getUTCFullYear() !== a || d.getUTCMonth() !== l - 1 || d.getUTCDate() !== z) return null;
    return String(a).padStart(4, '0') + '-' + String(l).padStart(2, '0') + '-' + String(z).padStart(2, '0');
  }
  function ultimaZi(iso) {
    const [a, l] = iso.split('-').map(Number);
    return dataIso(a, l, new Date(Date.UTC(a, l, 0)).getUTCDate());
  }
  function ziLuna(iso) { const [a, l, z] = String(iso).split('-'); return z + '.' + l + '.' + a; }
  function faraDiacritice(t) {
    return String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  }
  function verificaGestiunea(g) {
    const c = String(g === null || g === undefined ? '' : g).trim();
    if (!Object.prototype.hasOwnProperty.call(GESTIUNI_REGLARE, c))
      throw new Refuz('gestiunea „' + c + '” nu se reglează aici (numai ' + Object.keys(GESTIUNI_REGLARE).join(', ') + ')');
    return c;
  }

  // Felul reglării după locul de unde vine balanța; „calculator” = alege omul (null).
  function felDupaSursa(sursa) {
    if (!Object.prototype.hasOwnProperty.call(SURSE, sursa)) throw new Refuz('sursă necunoscută a balanței: „' + sursa + '”');
    return SURSE[sursa];
  }

  // Numele fișierului: AAAA-LL-ZZ-FIRMA.xlsx sau AAAA-LL-ZZ-<GESTIUNE>.xlsx → ziua din nume (AAAA-LL-ZZ).
  function verificaNumeReglare(nume, gestiune) {
    const g = verificaGestiunea(gestiune);
    const m = NUME_RE.exec(String(nume || ''));
    if (!m) throw new Refuz('nume greșit: „' + nume + '” (așteptat AAAA-LL-ZZ-FIRMA.xlsx sau AAAA-LL-ZZ-'
      + NUME_IN_FISIER[g][0] + '.xlsx)');
    const zi = dataIso(m[1], m[2], m[3]);
    if (!zi) throw new Refuz('data din nume nu există: „' + nume + '”');
    const n = faraDiacritice(m[4]);
    if (n === 'FIRMA' || NUME_IN_FISIER[g].indexOf(n) >= 0) return zi;
    const alta = Object.keys(NUME_IN_FISIER).find(k => NUME_IN_FISIER[k].indexOf(n) >= 0);
    throw new Refuz('numele spune „' + m[4] + '”' + (alta ? ' (gestiunea ' + alta + ')' : '') + ', dar reglarea e pe '
      + g + ' ' + GESTIUNI_REGLARE[g]);
  }

  // Perioada balanței față de felul reglării (ca verifica_intrari din reglare_pagina.py) și față de numele fișierului.
  function verificaPerioadaReglare(de, la, ziNume, fel) {
    if (fel !== 'luna' && fel !== 'inventar') throw new Refuz('felul reglării „' + fel + '” nu există (luna / inventar)');
    const d = /^\d{4}-\d{2}-\d{2}$/.test(String(de)) ? de : null, l = /^\d{4}-\d{2}-\d{2}$/.test(String(la)) ? la : null;
    if (!d || !l || !dataIso(...d.split('-')) || !dataIso(...l.split('-'))) throw new Refuz('perioada balanței nu e citită');
    if (ziNume && ziNume !== l) throw new Refuz('data din nume (' + ziLuna(ziNume) + ') nu e ultima zi din balanță (' + ziLuna(l) + ')');
    if (d !== l.slice(0, 8) + '01')
      throw new Refuz('balanța trebuie să înceapă pe 1 ale lunii lui ' + ziLuna(l) + ' (începe pe ' + ziLuna(d) + ')');
    if (fel === 'luna' && l !== ultimaZi(l))
      throw new Refuz('balanța de sfârșit de lună trebuie să se termine în ultima zi a lunii (' + ziLuna(ultimaZi(l))
        + '); aceasta se termină pe ' + ziLuna(l));
    return true;
  }

  // Fișierele din cele două foldere de Drive → grupele arătate în pagină (decizia 61).
  // fisiere = [{nume, folder: 'negative' | 'inventar', ...}]; azi = AAAA-LL-ZZ (fișierele de după azi nu se propun).
  function alegeBalantaReglare(fisiere, gestiune, azi) {
    const g = verificaGestiunea(gestiune);
    const grupe = { negative: { fel: 'luna', fisiere: [], propus: null }, inventar: { fel: 'inventar', fisiere: [], propus: null },
      gresite: [] };
    (fisiere || []).forEach(f => {
      const nume = String((f && f.nume) || '');
      const folder = f && f.folder;
      if (!grupe[folder] || folder === 'gresite') return;
      if (BALANTE_CORECTURA_RE.test(nume)) return;
      let zi;
      try {
        zi = verificaNumeReglare(nume, g);
      } catch (e) {
        if (!(e instanceof Refuz)) throw e;
        if (/^numele spune/.test(e.message)) return;                // altă gestiune: nu apare
        grupe.gresite.push(Object.assign({}, f, { poateFiAles: false, motiv: 'nume greșit — nu poate fi ales (' + e.message + ')' }));
        return;
      }
      const x = Object.assign({}, f, { zi, poateFiAles: true, motiv: '' });
      if (folder === 'negative' && zi !== ultimaZi(zi)) {
        x.poateFiAles = false;
        x.motiv = 'aici stau numai balanțele de sfârșit de lună (' + ziLuna(zi) + ' nu e ultima zi a lunii)';
      } else if (azi && zi > azi) {
        x.poateFiAles = false;
        x.motiv = 'data din nume e după azi';
      }
      grupe[folder].fisiere.push(x);
    });
    ['negative', 'inventar'].forEach(k => {
      const gr = grupe[k];
      gr.fisiere.sort((a, b) => (a.zi < b.zi ? 1 : a.zi > b.zi ? -1 : (a.nume < b.nume ? -1 : a.nume > b.nume ? 1 : 0)));
      gr.propus = gr.fisiere.find(x => x.poateFiAles) || null;
      gr.mesaj = gr.fisiere.length ? '' : 'niciun fișier';
    });
    return grupe;
  }

  // Cifrele de control ale minusurilor: [{cod, minus (pozitiv), cost (null = fără cost)}].
  function cifreControl(minusuri) {
    let bucati = 0, lei = 0, faraCost = 0;
    (minusuri || []).forEach(m => {
      const q = Number(m.minus);
      if (!Number.isFinite(q)) throw new Refuz('minus greșit la codul ' + m.cod);
      bucati += q;
      if (m.cost === null || m.cost === undefined || m.cost === '' || !Number.isFinite(Number(m.cost)) || Number(m.cost) <= 0) faraCost++;
      else lei += q * Number(m.cost);
    });
    return { minusuri: (minusuri || []).length, bucati: Math.round(bucati * 1000) / 1000, lei: Math.round(lei * 100) / 100, faraCost };
  }

  // Cele două numere ale unui minus (decizia 109). randuri = rândurile LUI: [{stare, buc_stinse}].
  function restMinus(minus, randuri) {
    const q = Number(minus);
    let propuse = 0, sigure = 0;
    (randuri || []).forEach(r => {
      const b = Number(r.buc_stinse) || 0;
      if (STARI_PROPUSE.indexOf(r.stare) >= 0) propuse += b;
      if (STARI_SIGURE.indexOf(r.stare) >= 0) sigure += b;
    });
    const rot = x => { const r = Math.round(x * 1000) / 1000; return Object.is(r, -0) ? 0 : r; };
    const deStins = rot(Math.max(0, q - propuse));
    const stinsSigur = rot(sigure);
    return { deStins: deStins <= TOLERANTA ? 0 : deStins, stinsSigur, stinsIntegral: q - sigure <= TOLERANTA };
  }

  // Decizia 130: rândurile trimise la încărcare. Fișier „al firmei” = are rânduri și din X, și din 70
  // (control.alte_gestiuni_ignorate). Atunci marfa pe drum / din depozit vin din fișier (0 = nu e acolo);
  // altfel null pe TOATE rândurile, iar baza le ia din ultima balanță săptămânală. Niciodată amestecat.
  function randuriIncarcare(rez) {
    const alte = (rez && rez.control && rez.control.alte_gestiuni_ignorate) || {};
    const has = k => Object.prototype.hasOwnProperty.call(alte, k);
    const vecini = has('X') && has('70') ? 'fisier' : 'baza';
    const din = (m, cod) => (vecini === 'fisier' ? ((m && m[cod]) || 0) : null);
    const randuri = (rez.randuri || []).map(x => ({
      cod_art: x.cod_art, nume_art: x.nume_art, cod_bare: x.cod_bare, stoc: x.stoc, stoc_initial: x.stoc_initial,
      intrari: x.intrari, iesiri: x.iesiri, cost: x.cost, valoare: x.valoare,
      tranzit: din(rez.tranzit, x.cod_art), depozit: din(rez.depozit, x.cod_art),
    }));
    return { randuri, vecini };
  }

  return { GESTIUNI_REGLARE, NUME_IN_FISIER, TOLERANTA, Refuz, felDupaSursa, verificaNumeReglare, verificaPerioadaReglare,
    alegeBalantaReglare, cifreControl, restMinus, ultimaZi, randuriIncarcare };
}));
