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

  // ---------------------------------------------------------------- RN-P6b (deciziile 144, 147, 148)
  // Decizia 147: ca e_buc din reglare_logica.py — se termină în BUC și are ceva înainte.
  function eBuc(cod) {
    const c = String(cod == null ? '' : cod).trim().toUpperCase();
    return c.length > 3 && c.endsWith('BUC');
  }
  // Decizia 147: același tipar ca _RE_FACTOR_NUME / factor_din_nume din reglare_logica.py (testele 99 și 107).
  function factorDinNume(nume) {
    if (!nume) return null;
    // sfârșitul de cuvânt ca \b din Python (Unicode): „3 bucăți” nu e „3 buc”
    const re = /(\d+)\s*(?:buc|bucati|coli|file|foi)(?![\p{L}\p{N}_])|(?:\/|amb\.?\s*)(\d+)\s*(?:buc|bucati)?(?![\p{L}\p{N}_])/giu;
    let m, max = null;
    while ((m = re.exec(String(nume))) !== null) {
      const v = m[1] || m[2];
      const n = v ? parseInt(v, 10) : 0;
      if (n > 1 && n <= 10000 && (max === null || n > max)) max = n;
    }
    return max;
  }
  // Decizia 147 (+ RN-P6c: al 6-lea argument, opțional): de unde vine „câte bucăți are un set”.
  // Din denumire numai la BUC ← set și numai dacă o confirmă costurile (al 7-lea argument, {costMinus, costSursa}):
  // r = costSursa ÷ costMinus, cu 0,5·f ≤ r ≤ 2·f și r ≥ 1,5 (schimbat la 17.12.2026, după proba 167).
  // Data trecută (m3): numai dacă 0,5·f ≤ r ≤ 2·f și r e mai aproape de f decât de 1 (r² ≥ f la f > 1, r² ≤ f la f < 1); altfel dtRespins.
  function factorSet(codMinus, codSursa, numeSursa, factorPereche, factorDataTrecuta, factorSugestie, costuri) {
    const bun = f => { const n = Number(f); return f != null && f !== '' && n > 0 && n !== 1 ? n : null; };
    if (bun(factorPereche)) return { factor: bun(factorPereche), deUnde: 'pereche' };
    if (factorSugestie !== undefined && bun(factorSugestie)) return { factor: bun(factorSugestie), deUnde: 'sugestie' };
    const cm = Number(costuri && costuri.costMinus), cs = Number(costuri && costuri.costSursa);
    const fdt = bun(factorDataTrecuta);
    let dtRespins = null;
    if (fdt) {
      const r = cm > 0 && cs > 0 ? cs / cm : null;
      if (r !== null && r >= 0.5 * fdt && r <= 2 * fdt && (fdt > 1 ? r * r >= fdt : r * r <= fdt)) return { factor: fdt, deUnde: 'data trecută' };
      dtRespins = fdt;
    }
    const cu = o => (dtRespins ? { ...o, dtRespins } : o);
    if (eBuc(codMinus) && !eBuc(codSursa)) {
      const f = factorDinNume(numeSursa);
      if (f && cm > 0 && cs > 0) {
        const r = cs / cm;
        if (r >= 0.5 * f && r <= 2 * f && r >= 1.5) return cu({ factor: f, deUnde: 'denumire' });
      }
    }
    return cu({ factor: null, deUnde: null });
  }
  function nr(x) {
    const r = Math.round(Number(x) * 10000) / 10000;
    return String(Object.is(r, -0) ? 0 : r).replace('.', ',');
  }
  // Decizia 147: „buc.” numai lângă o cantitate întreagă sau cu factorul cunoscut.
  function textStoc(cantitate, factor) {
    const q = Number(cantitate) || 0;
    const f = Number(factor);
    // v7: un factor sub 1 (minusul e pachetul, sursa e la bucată) nu face din sursă „seturi”
    if (factor != null && f > 1) return nr(q) + ' seturi × ' + nr(f) + ' = ' + nr(q * f) + ' buc.';
    if (Math.abs(q - Math.round(q)) <= TOLERANTA) return nr(Math.round(q)) + ' buc.';
    return nr(q) + ' (set sau pachet — nu bucăți)';
  }
  // Decizia 160 (v7): cantitățile propuse cu factorul (al sugestiei sau oricare altul); tăiate la cât are sursa în stoc.
  function cantitatiPropuse({ deStins, inStoc, factor }) {
    const r3 = n => Math.round(n * 1000) / 1000;
    const d = Number(deStins) || 0, st = Math.max(0, Number(inStoc) || 0);
    const f = Number(factor) > 0 ? Number(factor) : 1;
    const tot = { stinse: d, din: r3(d / f), taiat: false };
    if (d / f <= st + TOLERANTA) return tot;
    const cat = st * f + 1e-9;
    const stinse = Math.abs(d - Math.round(d)) <= 1e-9 ? Math.floor(cat) : Math.floor(cat * 1000) / 1000;
    if (stinse <= 0) return tot;
    return { stinse, din: r3(stinse / f), taiat: true };
  }
  // Câmpul setului arată factorul cu 3 zecimale (ex. 1/12 → „0,083”); cât timp omul nu l-a schimbat, socoteala
  // folosește factorul exact, ca 2 stinse dintr-un pachet de 12 să dea 24, nu 24,096 (revizorul, RN-P6c).
  function setDinCamp(citit, factorExact) {
    const f = Number(factorExact);
    if (citit === null || citit === undefined) return citit;
    return f > 0 && Math.abs(Number(citit) - Math.round(f * 1000) / 1000) < 1e-9 ? f : citit;
  }
  function textFactor(factor) {
    const f = Number(factor);
    return f >= 1 ? '1 din sursă = ' + nr(f) + ' din minus' : '1 din minus = ' + nr(Math.round(1000 / f) / 1000) + ' din sursă';
  }
  // Decizia 144: avertismentul roșu „se vinde repede” când vânzările pe 4 săptămâni > ce rămâne după ce iei.
  function stareSursa({ inStoc, rezerva, iau }) {
    const s = Math.max(0, Number(inStoc) || 0), r = Number(rezerva) || 0, i = Number(iau) || 0;
    const ramane = Math.max(0, s - i);
    return { inStoc: s, ramane, avert: r > 0 && r > s - i + TOLERANTA };
  }
  // Decizia 148: trei părți, fiecare în ordinea venită — cu stoc liber; se vând repede; fără stoc (gri, cu motiv);
  // decizia 158a (v7): între a doua și a treia, cele „stinse recent” cu stoc.
  function ordoneazaSugestii(sugestii, randuri) {
    const luatLa = {};
    (randuri || []).forEach(r => {
      if (STARI_PROPUSE.indexOf(r.stare) < 0 || !r.cod_sursa) return;
      const l = luatLa[r.cod_sursa] || (luatLa[r.cod_sursa] = []);
      if (l.indexOf(r.cod_minus) < 0) l.push(r.cod_minus);
    });
    const libere = [], repezi = [], recente = [], fara = [];
    (sugestii || []).forEach(s => {
      const inStoc = Number(s.in_stoc_acum != null ? s.in_stoc_acum : s.stoc_liber_acum) || 0;
      if (inStoc <= TOLERANTA) {
        const l = luatLa[s.cod] || [];
        const motiv = l.length ? 'luat deja la ' + l.slice(0, 3).join(', ') + (l.length > 3 ? ', …' : '') : 'nu mai are stoc';
        fara.push(Object.assign({}, s, { faraStoc: true, motiv }));
        return;
      }
      // decizia 158a (v7): cele stinse recent, după cele care se vând repede
      if (s.stins_recent) { recente.push(Object.assign({}, s, { stinsRecent: true })); return; }
      const repede = s.rezerva != null ? (Number(s.rezerva) > 0 && inStoc - Number(s.rezerva) <= TOLERANTA)
        : !!s.se_vinde_repede;
      if (repede) repezi.push(Object.assign({}, s, { repede: true }));
      else libere.push(Object.assign({}, s));
    });
    return libere.concat(repezi, recente, fara);
  }

  return { GESTIUNI_REGLARE, NUME_IN_FISIER, TOLERANTA, Refuz, felDupaSursa, verificaNumeReglare, verificaPerioadaReglare,
    alegeBalantaReglare, cifreControl, restMinus, ultimaZi, randuriIncarcare,
    eBuc, factorDinNume, factorSet, textStoc, stareSursa, ordoneazaSugestii, cantitatiPropuse, textFactor, setDinCamp };
}));
