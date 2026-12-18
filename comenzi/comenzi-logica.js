// Comenzi la furnizori — logica pură a paginii (PLAN.md, pasul CM-7). Fără rețea și fără pagină:
// merge și în browser (window.ComenziLogica), și în node (require). Socoteala propunerii e în bază.
(function (radacina, fabrica) {
  'use strict';
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else radacina.ComenziLogica = m;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ZI = 86400000;
  const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;

  function zi(t) {                       // 'AAAA-LL-ZZ' -> număr de zile (UTC) sau NaN
    if (typeof t !== 'string' || !RE_DATA.test(t)) return NaN;
    const [a, l, z] = t.split('-').map(Number);
    const d = Date.UTC(a, l - 1, z);
    const o = new Date(d);
    if (o.getUTCFullYear() !== a || o.getUTCMonth() !== l - 1 || o.getUTCDate() !== z) return NaN;
    return d / ZI;
  }
  function text(n) { return new Date(n * ZI).toISOString().slice(0, 10); }
  function plus(t, zile) { return text(zi(t) + zile); }
  function scurt(t) { const n = zi(t); return Number.isNaN(n) ? '' : t.slice(8, 10) + '.' + t.slice(5, 7); }
  function lung(t) { const n = zi(t); return Number.isNaN(n) ? '' : t.slice(8, 10) + '.' + t.slice(5, 7) + '.' + t.slice(0, 4); }

  // Perioada aleasă de om. Aceleași limite ca în bază (ar_cmd_perioada); baza rămâne cea care hotărăște.
  function verificaPerioada(dataD, deLa, panaLa) {
    if (!deLa || !panaLa) return { eroare: 'Alege amândouă datele: de la când și până când vrei să ajungă marfa.' };
    const d = zi(dataD), a = zi(deLa), b = zi(panaLa);
    if (Number.isNaN(a) || Number.isNaN(b)) return { eroare: 'O dată nu e bună.' };
    if (Number.isNaN(d)) return { eroare: 'Nu știu ziua datelor.' };
    if (b < a) return { eroare: '„Până la” e înainte de „de la”.' };
    if (b < d + 1) return { eroare: 'Perioada a trecut — alege o perioadă de mâine încolo.' };
    const de = Math.max(a, d + 1);
    const s = Math.round((de - (d + 1)) / 7);
    const w = Math.max(Math.round((b - de + 1) / 7), 1);
    if (w > 26) return { eroare: 'Perioada e prea lungă: cel mult 26 de săptămâni (o jumătate de an).' };
    if (s > 40 || s + w > 52) return { eroare: 'Perioada e prea departe: poate începe în cel mult 40 de săptămâni și trebuie să se termine în cel mult un an.' };
    return { perioada_de_la: deLa, perioada_pana_la: panaLa };
  }

  function scurtatura(dataD, saptamani) {
    return { deLa: plus(dataD, 1), panaLa: plus(dataD, 7 * saptamani) };
  }

  function citesteCantitate(t) {
    const s = String(t === null || t === undefined ? '' : t).trim();
    if (!/^\d{1,6}$/.test(s)) return null;
    const n = Number(s);
    return n <= 100000 ? n : null;
  }

  // Rândurile cu altă cantitate decât cea salvată. salvate / acum: { cod: cantitate } (rând lipsă din acum = scos).
  function schimbari(salvate, acum) {
    const out = [];
    for (const [cod, q] of Object.entries(acum || {})) {
      if ((salvate || {})[cod] !== q) out.push({ cod, cantitate: q });
    }
    for (const cod of Object.keys(salvate || {})) {
      if (!(cod in (acum || {}))) out.push({ cod, cantitate: 0 });
    }
    return out;
  }

  function bucati(lista, n = 200) {
    const out = [];
    for (let i = 0; i < (lista || []).length; i += n) out.push(lista.slice(i, i + n));
    return out;
  }

  function totaluri(randuri) {
    let nr = 0, buc = 0, val = 0, faraCodBare = 0;
    for (const r of randuri || []) {
      const q = Number(r.cantitate) || 0;
      nr += 1; buc += q;
      val += q * (Number(r.pret_achizitie) || 0);
      if (!r.cod_bare || !String(r.cod_bare).trim()) faraCodBare += 1;
    }
    return { nr, bucati: buc, valoare: Math.round(val * 100) / 100, faraCodBare };
  }

  function nr(x) {
    return Math.round(Number(x) || 0).toLocaleString('ro-RO');
  }

  // De ce a propus programul această cantitate, în cuvinte simple.
  // Marfa care stă nevândută în magazine, scoasă din socoteală (PLAN.md, CM-16). Rândurile vechi n-au câmpurile → nimic.
  function nevandute(r) {
    const buc = Number(r && r.stoc_nevandut) || 0;
    let lista = r ? r.nevandut_in : null;
    if (typeof lista === 'string') { try { lista = JSON.parse(lista); } catch (e) { lista = null; } }
    const magazine = (Array.isArray(lista) ? lista : []).filter(x => x && typeof x === 'object').map(x => ({
      nume: String(x.nume || x.gestiune || '').replace(/^Magazin\s+/i, '').trim() || String(x.gestiune || '?'),
      buc: Number(x.buc) || 0,
    }));
    if (buc <= 0) return { buc: 0, magazine, text: '' };
    let text;
    if (!magazine.length) text = nr(buc) + ' buc. stau nevândute în magazine';
    else if (magazine.length === 1) text = nr(buc) + ' buc. stau nevândute în ' + magazine[0].nume;
    else {
      text = nr(buc) + ' buc. stau nevândute în ' + magazine.slice(0, 3).map(m => m.nume + ' (' + nr(m.buc) + ')').join(', ')
        + (magazine.length > 3 ? ' și încă ' + (magazine.length - 3) : '');
    }
    return { buc, magazine, text };
  }

  function deCe(r, perioada) {
    const viitor = perioada && Number(perioada.s) > 0;
    const avem = (Number(r.stoc_depozit) || 0) + (Number(r.stoc_magazine) || 0) + (Number(r.pe_drum) || 0);
    const nv = nevandute(r);
    let parteaStoc;
    if (nv.buc > 0) {
      const unde = nv.magazine.length
        ? ' (' + nv.magazine.slice(0, 3).map(m => m.nume).join(', ') + (nv.magazine.length > 3 ? ' și altele' : '') + ')' : '';
      const ra = Math.round(avem), rn = Math.round(nv.buc);     // pe ecran: X − Y = Z exact
      parteaStoc = 'Avem ' + nr(ra) + ', dar ' + nr(rn) + ' stau nevândute în magazine' + unde
        + ', deci socotim cu ' + nr(Math.max(ra - rn, 0))
        + (viitor ? '; până atunci se vând cam ' + nr(r.pana_atunci) + ', rămân ' + nr(r.ramas) : '');
    } else {
      parteaStoc = viitor
        ? 'Avem ' + nr(avem) + ', până atunci se vând cam ' + nr(r.pana_atunci) + ', rămân ' + nr(r.ramas)
        : 'Avem ' + nr(avem);
    }
    if (r.fel === 'stagneaza') {
      return 'Nicio vânzare în 8 săptămâni și ' + nr(avem) + ' buc. pe stoc — nu se propune.';
    }
    if (r.fel === 'fara_vanzare') {
      return 'Nicio vânzare nici acum, nici anul trecut în aceeași perioadă — nu se propune.';
    }
    if (r.fel === 'an_trecut') {
      return 'Fără vânzare în ultimele 8 săptămâni. Anul trecut, în aceeași perioadă: ' + nr(r.at_w)
        + ' — propus după anul trecut. ' + parteaStoc + ' → propus ' + nr(r.propus) + '.';
    }
    let ritm = '';
    if (Number(r.at_8) > 0) {
      const a = Number(r.acum8) || 0, b = Number(r.at_8) || 0;
      ritm = ' Anul acesta produsul merge ' + (a > b * 1.05 ? 'mai bine' : a < b * 0.95 ? 'mai slab' : 'la fel')
        + ' (' + nr(a) + ' în 8 săptămâni, față de ' + nr(b) + ').';
    } else {
      ritm = ' Vândut în ultimele 8 săptămâni: ' + nr(r.acum8) + '.';
    }
    return 'Anul trecut, în aceeași perioadă: ' + nr(r.at_w) + ' buc.' + ritm + ' Estimare: ' + nr(Math.ceil((Number(r.estimare) || 0) - 1e-9))
      + '. ' + parteaStoc + ' → propus ' + nr(r.propus) + '.';
  }

  // Foaia pentru furnizor: cod de bare, denumire, cantitate. Textele rămân text (fără formule), cantitatea e număr.
  function foiComanda(comanda, randuri) {
    const rr = (randuri || []).slice().sort((a, b) =>
      String(a.denumire || '').localeCompare(String(b.denumire || ''), 'ro') || String(a.cod_art || '').localeCompare(String(b.cod_art || '')));
    return [{
      nume: 'Comanda',
      latimi: [18, 60, 12],
      randuri: [[{ text: 'Cod de bare', gros: true }, { text: 'Denumire', gros: true }, { text: 'Cantitate', gros: true }]]
        .concat(rr.map(r => [String(r.cod_bare || ''), String(r.denumire || ''), { n: Number(r.cantitate) || 0, fel: 'cant' }]))
    }];
  }

  function numeFisier(comanda) {
    const c = comanda || {};
    const f = String(c.furnizor || '').replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 60) || 'furnizor';
    const data = String(c.data || new Date().toISOString().slice(0, 10)).slice(0, 10);
    return 'Comanda ' + (c.id || '') + ' - ' + f + ' - ' + data + '.xlsx';
  }

  // Foaia de lucru (CSV) cu toate cifrele.
  function foaieLucru(randuri, perioada) {
    const coloane = ['Cod articol', 'Cod de bare', 'Denumire', 'Vândut 8 săpt.', 'Anul trecut, aceeași perioadă',
      'Acum 2 ani, aceeași perioadă', 'Depozit', 'Magazine',
      'Nevândut în magazine (scos din socoteală)', 'Unde stă nevândut', 'Pe drum', 'Se vinde până atunci', 'Rămâne',
      'Propus', 'Cantitate', 'De ce'];
    const rows = (randuri || []).map(r => { const nv = nevandute(r); return [r.cod_art, r.cod_bare || '', r.denumire || r.nume_art || '', r.acum8, r.at_w,
      r.at2_w === null || r.at2_w === undefined ? '' : r.at2_w, r.stoc_depozit, r.stoc_magazine,
      nv.buc > 0 ? nv.buc : '', nv.magazine.filter(m => m.buc > 0).map(m => m.nume + ' (' + nr(m.buc) + ')').join(', '), r.pe_drum,
      r.pana_atunci, r.ramas, r.propus, r.cantitate === undefined ? '' : r.cantitate, deCe(r, perioada)]; });
    return { coloane, randuri: rows };
  }

  return { verificaPerioada, scurtatura, citesteCantitate, schimbari, bucati, totaluri, deCe, nevandute, foiComanda, numeFisier,
    foaieLucru, scurt, lung, plus };
}));
