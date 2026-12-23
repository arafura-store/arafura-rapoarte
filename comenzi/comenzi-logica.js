// Comenzi la furnizori — logica pură a paginii (PLAN.md, pașii CM-7 și CM-25). Fără rețea și fără pagină:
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

  // ================================================================ CM-25: necesarul pe magazine (socoteala 2)
  // Pragurile — aceleași ca în bază (ar_cmd_mag_propune, K41).
  const MIN_ZILE = 7;          // sub atâtea zile cu marfă un loc nu se socotește
  // „stagnează” cu zilele alese de om (Eugen, 23.12; K89, K90) — aceleași limite ca în bază (ar_cmd_zile)
  const ZILE_STG_IMPLICIT = 90, ZILE_STG_MIN = 30, ZILE_STG_MAX = 365;
  const ZILE_VZ_IMPLICIT = 60, ZILE_VZ_MIN = 14, ZILE_VZ_MAX = 365;    // analiza: vânzări și lipsuri
  const PARTE_MARE = 0.5;      // K83: „factură mare” = o singură zi face cel puțin jumătate din vânzarea depozitului
  const MIN_EFECT = 10;        // … și partea ei din nevoie e de cel puțin atâtea bucăți

  function rotunjit(x, z) { const p = Math.pow(10, z); return Math.round((Number(x) || 0) * p) / p; }
  // ca numeric din Postgres: 23/40×14 = 8,05 exact → 8,1 (virgula mobilă dă 8,0499999…)
  function rotunjitZecimal(x, z) { const p = Math.pow(10, z), v = (Number(x) || 0) * p; return Math.sign(v) * Math.round(Math.abs(v) + 1e-7) / p; }
  // Număr cu virgulă românească, fără zerouri inutile: 0,43 / 1 / 23,3
  function nz(x, z) {
    const v = rotunjit(x, z === undefined ? 1 : z);
    return v.toLocaleString('ro-RO', { maximumFractionDigits: z === undefined ? 1 : z });
  }
  function deZile(n) {                   // „1 zi”, „14 zile”, „28 de zile”
    const k = Math.abs(Math.round(n)) % 100;
    if (Math.abs(n) === 1) return n + ' zi';
    return n + ((k >= 20 || (k === 0 && n !== 0)) ? ' de zile' : ' zile');
  }
  // CM-50: numărul de zile scris de om → { zile } sau { eroare }. Numai cifre (spațiile de la capete nu contează).
  const MESAJ_ZILE = {
    stagnare: 'Numărul de zile pentru „stagnează” trebuie să fie un număr întreg între 30 și 365. Sub 30 de zile marfa abia a ajuns în magazin.',
    vanzari: 'Numărul de zile pentru vânzări și lipsuri trebuie să fie un număr întreg între 14 și 365.',
  };
  function citesteZile(text, minim, maxim, ce) {
    const eroare = MESAJ_ZILE[ce] || ('Numărul de zile trebuie să fie un număr întreg între ' + minim + ' și ' + maxim + '.');
    const t = text === null || text === undefined ? '' : String(text).trim();
    if (!/^[0-9]{1,4}$/.test(t)) return { eroare };
    const n = Number(t);
    if (n < minim || n > maxim) return { eroare };
    return { zile: n };
  }
  // textul din celula galbenă: m = locul din rând; zile = N-ul cu care s-a socotit (lipsă = fără „în ultimele N zile”);
  // ultimaVz / areVz = ultima vânzare în loc (areVz false = nu știm, nu scriem nimic despre vânzare)
  function textStagnare(nume, m, zile, ultimaVz, areVz) {
    m = m || {};
    const uv = areVz === false ? '' : ultimaVz ? ' · ultima vânzare ' + lung(String(ultimaVz).slice(0, 10)) : ' · n-a vândut niciodată (din aprilie 2024)';
    if (m.marfa_din) {                    // regula nouă (K89)
      return nume + ': marfa stagnează aici' + (zile ? ' — nicio vânzare în ultimele ' + deZile(Number(zile)) : '')
        + ' · în magazin din ' + lung(String(m.marfa_din).slice(0, 10))
        + (m.ultima_intrare ? ' · ultima intrare ' + lung(String(m.ultima_intrare).slice(0, 10)) : ' · nicio intrare (din aprilie 2024)')
        + uv;
    }
    // poză veche (comenzile făcute înainte de 23.12): textul de dinainte, literă cu literă
    return nume + ': marfa stagnează aici'
      + (!('ultima_intrare' in m) ? '' : m.ultima_intrare ? ' · ultima intrare ' + lung(String(m.ultima_intrare).slice(0, 10)) : ' · nicio intrare (din aprilie 2024)')
      + uv;
  }
  function notaStagnare(zile) {
    const n = deZile(Number(zile));
    return '„Stagnează” = magazinul are marfa de cel puțin ' + n + ' și în ultimele ' + n + ' n-a vândut nimic și n-a primit marfă.';
  }
  function lista(x) {
    if (typeof x === 'string') { try { x = JSON.parse(x); } catch (e) { return []; } }
    return Array.isArray(x) ? x.filter(e => e && typeof e === 'object') : [];
  }
  function obiect(x) {
    if (typeof x === 'string') { try { x = JSON.parse(x); } catch (e) { return null; } }
    return x && typeof x === 'object' && !Array.isArray(x) ? x : null;
  }
  function numeLoc(cod, locuri) {
    const l = (locuri || []).find(x => x && String(x.loc) === String(cod));
    return l && l.scurt ? String(l.scurt) : String(cod === undefined || cod === null ? '?' : cod);
  }

  function verificaPerioade(dataD, aDe, aPana, bDe, bPana, istoricDin) {
    if (!aDe || !aPana || !bDe || !bPana) return { eroare: 'Alege toate cele patru date: perioada din trecut și perioada pentru care comanzi.' };
    const d = zi(dataD), a1 = zi(aDe), a2 = zi(aPana), b2 = zi(bPana);
    let b1 = zi(bDe);
    if ([a1, a2, b1, b2].some(Number.isNaN)) return { eroare: 'O dată nu e bună.' };
    if (Number.isNaN(d)) return { eroare: 'Nu știu ziua datelor.' };
    if (a2 < a1) return { eroare: 'Perioada din trecut: „până la” e înainte de „de la”.' };
    if (a2 > d) return { eroare: 'Perioada din trecut trebuie să se termine cel târziu la ziua datelor (' + lung(dataD) + ').' };
    const zileA = a2 - a1 + 1;
    if (zileA < MIN_ZILE) return { eroare: 'Perioada din trecut trebuie să aibă cel puțin 7 zile.' };
    if (zileA > 366) return { eroare: 'Perioada din trecut poate avea cel mult un an.' };
    const ist = zi(istoricDin);
    if (!Number.isNaN(ist) && a1 < ist) return { eroare: 'Nu avem date mai vechi de ' + lung(istoricDin) + '.' };
    if (b2 < b1) return { eroare: 'Perioada pentru care comanzi: „până la” e înainte de „de la”.' };
    if (b2 < d + 1) return { eroare: 'Perioada pentru care comanzi a trecut — alege o perioadă de mâine încolo.' };
    if (b1 < d + 1) b1 = d + 1;
    const zileB = b2 - b1 + 1;
    if (zileB > 182) return { eroare: 'Perioada pentru care comanzi e prea lungă: cel mult 26 de săptămâni.' };
    if (b2 > d + 364) return { eroare: 'Perioada pentru care comanzi e prea departe: cel mult un an de azi.' };
    return { trecut_de_la: aDe, trecut_pana_la: aPana, perioada_de_la: text(b1), perioada_pana_la: bPana,
      zileA, zileB, incepePeste: b1 - (d + 1) };
  }

  function scurtaturaTrecut(dataD, saptamani) {
    return { deLa: plus(dataD, -7 * saptamani + 1), panaLa: dataD };
  }
  // K69: produsele aduse într-o comandă: aceeași lungime a perioadei, de mâine (ziua datelor de acum + 1)
  function perioadaAdusa(dataD, bZile) {
    return { deLa: plus(dataD, 1), panaLa: plus(dataD, Number(bZile)) };
  }
  function anulTrecut(bDe, bPana) {
    return { deLa: plus(bDe, -364), panaLa: plus(bPana, -364) };
  }

  // Oglinda formulei din bază (K41, K74, K83, K84), fără „de_mutat”.
  // magazine = [{loc, stoc, pe_drum, vandut, zile, tine, stg, marfa_din, ultima_intrare, ultima_vanzare}]
  // stg = semnul „stagnează” socotit în bază (ar_cmd_stagneaza, cu zilele alese — K89)
  // dep = {vandut, zile, tine, zi_mare, zile_vanzare, zi_mare_inclusa} — vânzarea DEPOZITULUI (facturi și avize); lipsă = fără vânzări
  function socoteste(magazine, zileA, zileB, stocDepozit, peDrum, dep) {
    zileA = Number(zileA); zileB = Number(zileB);
    if (!(zileA >= 7 && zileA <= 366)) throw new Error('socoteste: perioada din trecut în afara 7…366 zile');
    if (!(zileB >= 1 && zileB <= 182)) throw new Error('socoteste: perioada de comandat în afara 1…182 zile');
    const d = dep || {};
    const dv = Math.max(Number(d.vandut) || 0, 0);
    const mm = (magazine || []).map(m => ({ m, v: Math.max(Number(m.vandut) || 0, 0) }));
    const totalV = mm.reduce((s, x) => s + x.v, 0) + dv;           // K76: vânzarea depozitului se numără la „alții au vândut”
    let lipsa = 0, faraDate = 0;
    const iesire = mm.map(({ m, v }) => {
      const s = Math.max(Number(m.stoc) || 0, 0);
      const zile = Math.min(Math.max(Number(m.zile) || 0, 0), zileA);
      const date = zile >= MIN_ZILE ? 'da' : (m.tine || (Number(m.pe_drum) || 0) > 0 ? 'putine' : 'nu_tine');
      const o = { loc: m.loc, date, pe_zi: null, nevoie: null, lipsa: null, surplus: null, stagneaza: false };
      if (date === 'da') {
        const peZi = v / zile, nevoie = v * zileB / zile;
        o.pe_zi = rotunjit(peZi, 4); o.nevoie = rotunjit(nevoie, 1);
        o.lipsa = rotunjit(Math.max(nevoie - s, 0), 1); o.surplus = rotunjit(Math.max(s - nevoie, 0), 1);
        lipsa += Math.max(nevoie - s, 0);
      } else if (date === 'putine') faraDate++;
      o.stagneaza = s > 0 && m.stg === true;
      o.ultima_intrare = m.ultima_intrare || null;
      o.marfa_din = m.marfa_din || null;
      return o;
    });
    // depozitul (K74): stocul lui se scade o singură dată, din „nevoia depozitului + lipsurile magazinelor”
    const sd = Number(stocDepozit) || 0, drum = Number(peDrum) || 0;
    const dz = Math.min(Math.max(Number(d.zile) || 0, 0), zileA);
    const dDate = dz >= MIN_ZILE ? 'da' : dv > 0 ? 'putine' : (d.tine ? 'fara_marfa' : 'nu_tine');
    if (dDate === 'putine') faraDate++;
    const zm = Math.min(Math.max(Number(d.zi_mare) || 0, 0), dv);
    const inclusa = d.zi_mare_inclusa !== false;
    let nevCu = 0, nevFara = 0, mare = false;
    if (dDate === 'da') {
      nevCu = dv * zileB / dz;
      mare = dv > 0 && zm >= PARTE_MARE * dv && zm * zileB >= MIN_EFECT * dz;      // K83
      nevFara = mare ? (dv - zm) * zileB / dz : nevCu;
    }
    const nev = mare && !inclusa ? nevFara : nevCu;
    const lipsaR = rotunjitZecimal(lipsa, 1);
    const prop = n => Math.max(Math.ceil(rotunjit(rotunjit(lipsaR + rotunjitZecimal(n, 1), 1) - sd - drum, 3)), 0);
    const necesar = rotunjit(lipsaR + rotunjitZecimal(nev, 1), 1);
    const propus = prop(nev);
    const da = dDate === 'da';
    const depozit = {
      stoc: sd, vandut: Number(d.vandut) || 0, zile: dz, date: dDate,
      pe_zi: da ? rotunjitZecimal(nev / zileB, 4) : null, nevoie: da ? rotunjitZecimal(nev, 1) : null,
      lipsa: da ? rotunjitZecimal(Math.max(nev - Math.max(sd, 0), 0), 1) : null, ramas: da ? rotunjitZecimal(Math.max(Math.max(sd, 0) - nev, 0), 1) : null,
      zi_mare: zm, zile_vanzare: Number(d.zile_vanzare) || 0, factura_mare: mare, zi_mare_inclusa: inclusa,
      propus_altfel: mare ? prop(inclusa ? nevFara : nevCu) : null,
    };
    return { magazine: iesire, lipsa: lipsaR, fara_date: faraDate, propus, necesar, depozit };
  }

  // Semnul de sub cifra „vândut” a unui loc (K79: scurt, ca să nu lățească coloana; propoziția întreagă e în titlu).
  // m = un loc din r.magazine sau r.depozit (cu date, zile, scurt/loc). Pentru depozit: scurt = 'Depozitul'.
  function faraMarfa(n, k, zileA) { return n + ' fără marfă ' + k + ' din ' + deZile(zileA) + ' selectate'; }
  function semnZile(m, zileA, locuri) {
    const n = m && (m.scurt || numeLoc(m.loc, locuri)) || '?';
    const zile = Math.min(Number(m && m.zile) || 0, zileA);
    const date = m && m.date;
    // Texte scurte, la fel peste tot (Eugen, 20.12): „<loc> fără marfă 3 din 14 zile selectate”
    if (date === 'nu_tine') return { semn: 'niciodată', sub: '', titlu: n + ' n-a avut niciodată produsul' };
    // Eugen, 20.12: sub semn tot zilele FĂRĂ marfă, ca la ceilalți (înainte scria zilele cu marfă — se bătea cap în cap)
    if (date === 'putine' || date === 'fara_marfa') return { semn: '⛔', sub: (zileA - zile) + ' z fără', titlu: faraMarfa(n, zileA - zile, zileA) };
    if (zile >= zileA) return { semn: '–', sub: '', titlu: n + ' cu marfă toate cele ' + deZile(zileA) + ' selectate' };
    const k = zileA - zile;
    return { semn: '', sub: k + ' z fără', titlu: faraMarfa(n, k, zileA) };
  }

  function textMutare(p, locuri) {
    const b = Math.round(Number(p.buc) || 0);
    return b + ' buc. ' + (b === 1 ? 'se poate muta ' : 'se pot muta ') + numeLoc(p.din, locuri) + ' → ' + numeLoc(p.la, locuri);
  }

  function mesajeRand(r, locuri) {
    if (!r) return [];
    const out = [];
    // Eugen, 20.12: nici mutările nu se mai scriu sub denumire — vor avea pagina lor.
    // Eugen, 20.12: locurile fără marfă NU se mai scriu sub denumire — se văd în coloane și pe „?” de la Propus.
    return out;
  }

  // Locurile care NU au avut marfă destule zile în perioadă (sub 7) — nu intră în necesar, hotărăște omul („?”).
  // Eugen, 20.12: nu „fără date”, ci spus pe nume ce s-a întâmplat: n-au avut marfă.
  function locuriFaraMarfa(r, locuri) {
    const out = lista(r && r.magazine).filter(m => m.date === 'putine')
      .map(m => ({ nume: numeLoc(m.loc, locuri), zile: Math.max(Number(m.zile) || 0, 0) }));
    const dep = obiect(r && r.depozit);
    if (dep && dep.date === 'putine') out.push({ nume: 'Depozitul', zile: Math.max(Number(dep.zile) || 0, 0) });
    return out;
  }
  // Depozitul a avut produsul, dar n-a avut marfă (sub 7 zile) și n-a vândut en gros: nevoia lui se socotește zero.
  // Eugen, 20.12: politica e să fie marfă și în depozit — spunem asta pe rând.
  function depozitFaraMarfa(r) {
    const dep = obiect(r && r.depozit);
    return dep && dep.date === 'fara_marfa' ? Math.max(Number(dep.zile) || 0, 0) : null;
  }
  // Rândurile scurte de pe „Propus” (Eugen, 20.12: „?” mutat la Propus; locurile fără marfă + cele care n-au avut niciodată
  // produsul). Fără zileA (rânduri vechi) → doar numărul.
  function infoPropus(r, locuri, zileA) {
    const za = Number(zileA) || 0;
    const out = [];
    const fara = locuriFaraMarfa(r, locuri);
    const dz = depozitFaraMarfa(r);
    if (dz !== null) fara.push({ nume: 'Depozitul', zile: dz });
    fara.forEach(x => out.push(za ? faraMarfa(x.nume, Math.max(za - x.zile, 0), za) : x.nume + ' fără marfă'));
    const fd = Number(r && r.fara_date) || 0;
    if (!fara.length && fd) out.push(fd === 1 ? 'un loc fără marfă' : fd + ' locuri fără marfă');
    const nic = lista(r && r.magazine).filter(m => m.date === 'nu_tine').map(m => numeLoc(m.loc, locuri));
    const dep = obiect(r && r.depozit);
    if (dep && dep.date === 'nu_tine') nic.unshift('Depozitul');
    if (nic.length) out.push((nic.length === 1 ? 'n-a avut niciodată produsul: ' : 'n-au avut niciodată produsul: ') + nic.join(', '));
    if (fd) out.push('? = hotărăști tu cât trimiți acolo');
    return out;
  }
  // în Excel, coloana „Atenție”: numai locurile fără marfă
  function textFaraMarfa(r, locuri, zileA) {
    return infoPropus(r, locuri, zileA).filter(t => / fără marfă/.test(t)).join('; ');
  }


  // Rândul depozitului din explicație (K79, K86). Fără `depozit` → nimic.
  function explicaDepozit(dp, zileA, zileB) {
    const v = Math.max(Number(dp.vandut) || 0, 0), stoc = Number(dp.stoc) || 0;
    const zile = Math.min(Number(dp.zile) || 0, zileA);
    const out = [];
    if (dp.date === 'nu_tine') out.push('Depozit: nu a avut niciodată produsul');
    else if (dp.date === 'putine') out.push('Depozit: marfă numai ' + zile + ' zile din ' + zileA + ' (sub 7) — nu se poate socoti; a vândut '
      + nz(v) + ' cu factură sau aviz, are ' + nz(stoc));
    else if (dp.date === 'fara_marfa') out.push('Depozit: ' + (zile > 0 ? 'marfă numai ' + zile + ' zile din ' + zileA : 'fără marfă în perioadă')
      + ' și nimic vândut cu factură sau aviz — socotit zero; are ' + nz(stoc));
    else if (dp.date === 'da') {
      const mare = !!dp.factura_mare, inclusa = dp.zi_mare_inclusa !== false, zm = Number(dp.zi_mare) || 0;
      let t;
      if (v === 0) t = 'Depozit (facturi și avize): nimic vândut în ' + deZile(zile) + ' cu marfă; are ' + nz(stoc);
      else {
        t = 'Depozit (facturi și avize): ' + nz(v) + ' buc. în ' + deZile(zile) + ' cu marfă'
          + (mare && !inclusa ? '; fără ziua mare: ' + nz(v - zm) + ' buc.' : '')
          + ' = ' + nz(dp.pe_zi, 2) + '/zi × ' + zileB + ' zile = ' + nz(dp.nevoie) + '; are ' + nz(stoc);
        const lp = Number(dp.lipsa) || 0;
        if (Math.ceil(rotunjit(lp, 3)) >= 1) t += ' → lipsă ' + nz(lp);
        else { t += ' → ajunge'; const rm = Math.floor(Number(dp.ramas) || 0); if (rm >= 1) t += '; rămân ' + rm + ' pentru magazine'; }
      }
      out.push(t);
      if (mare) {
        const cap = 'Atenție, comandă en gros mare: ' + nz(zm) + ' din cele ' + nz(v) + ' buc. s-au vândut într-o singură zi (vânzare în '
          + (Number(dp.zile_vanzare) || 0) + ' zile din ' + zileA + '). ';
        out.push(cap + (inclusa
          ? 'Dacă nu se repetă, fără ea propus ar fi ' + nz(dp.propus_altfel, 0) + '.'
          : 'Nu e în propus; dacă acel client comandă din nou, cu ea propus ar fi ' + nz(dp.propus_altfel, 0) + '.'));
      }
    }
    return out;
  }

  function explicaRand(r, locuri, zileA, zileB) {
    const mag = lista(r && r.magazine);
    if (!mag.length) return [];
    const dp = obiect(r.depozit);
    const out = mag.map(m => {
      const n = m.scurt || numeLoc(m.loc, locuri);
      const v = Math.max(Number(m.vandut) || 0, 0), stoc = Number(m.stoc) || 0;
      const zile = Math.min(Number(m.zile) || 0, zileA);
      let t;
      if (m.date === 'nu_tine') t = n + ': nu a avut niciodată produsul';
      else if (m.date === 'putine') t = n + ': marfă numai ' + zile + ' zile din ' + zileA + ' (sub 7) — nu se poate socoti; a vândut ' + nz(v) + ', are ' + nz(stoc);
      else if (v === 0) {
        const pl = Math.floor(Number(m.surplus) || 0);
        t = n + ': nimic vândut în ' + deZile(zile) + ' cu marfă; are ' + nz(stoc) + (pl >= 1 ? ' → ' + pl + ' se pot muta' : '');
      } else {
        t = n + ': ' + nz(v) + ' buc. în ' + deZile(zile) + ' cu marfă = ' + nz(m.pe_zi, 2) + '/zi × ' + zileB + ' zile = ' + nz(m.nevoie)
          + '; are ' + nz(stoc);
        const lp = Number(m.lipsa) || 0;
        if (Math.ceil(rotunjit(lp, 3)) >= 1) t += ' → lipsă ' + nz(lp);
        else { t += ' → ajunge'; const pl = Math.floor(Number(m.surplus) || 0); if (pl >= 1) t += '; ' + pl + ' în plus'; }
      }
      if (m.stagneaza && m.date === 'da') t += ' (stagnează)';
      const pd = Number(m.pe_drum) || 0;
      if (pd > 0) t += '; ' + nz(pd) + ' pe drum';
      return t;
    });
    const lipsa = Number(r.lipsa) || 0, dep = Number(r.stoc_depozit) || 0, drum = Number(r.pe_drum) || 0;
    const q = (Number(r.fara_date) || 0) > 0 ? ' ?' : '';
    if (dp) {
      const nd = dp.date === 'da' ? Number(dp.nevoie) || 0 : 0;
      const nec = r.necesar === undefined || r.necesar === null ? lipsa + nd : Number(r.necesar) || 0;
      return explicaDepozit(dp, zileA, zileB).concat(out, ['Necesar: depozit ' + nz(nd) + ' + magazine ' + nz(lipsa) + ' = ' + nz(nec) + q
        + '; − stoc depozit ' + nz(dep) + ' − pe drum ' + nz(drum) + ' = ' + nz(nec - dep - drum) + ' → propus ' + nz(r.propus, 0)]);
    }
    out.push('Lipsă în magazine ' + nz(lipsa) + q + ' − depozit ' + nz(dep)
      + ' − pe drum ' + nz(drum) + ' = ' + nz(lipsa - dep - drum) + ' → propus ' + nz(r.propus, 0));
    return out;
  }

  // Foaia Excel „Necesar” (37 de coloane, K81 + K86). cap = {furnizor, trecut:{de_la,pana_la,zile}, perioada:{cerut_de_la,cerut_pana_la,zile}, data_d}
  function foaieNecesar(cap, randuri, locuri) {
    cap = cap || {};
    const L = (locuri || []).map(l => ({ loc: String(l.loc), scurt: String(l.scurt || l.loc), nume: String(l.nume || l.scurt || l.loc) }));
    const tr = cap.trecut || {}, pe = cap.perioada || {};
    const gros = t => ({ text: t, gros: true });
    const deps = (randuri || []).map(r => obiect(r.depozit)).filter(Boolean);
    const inclusa = deps.length ? deps[0].zi_mare_inclusa !== false : true;
    const capTabel = ['Cod articol', 'Cod de bare', 'Denumire', 'Stoc Depozit']
      .concat(L.map(l => 'Stoc ' + l.scurt), ['Vândut Depozit'], L.map(l => 'Vândut ' + l.scurt),
        ['Zile fără marfă Depozit'], L.map(l => 'Zile fără marfă ' + l.scurt),
        ['Nevoie depozit', 'Cea mai mare zi Depozit', inclusa ? 'Propus fără ziua mare' : 'Propus cu ziua mare',
          'Lipsă în mag.', 'Necesar', 'Locuri fără marfă', 'Pe drum', 'Propus', 'Comand', 'Se pot muta']).map(gros);
    const num = x => (x === null || x === undefined || x === '' || Number.isNaN(Number(x))) ? '' : { n: Number(x), fel: 'cant' };
    const zileA = Number(tr.zile) || 0;
    const zf = m => {
      if (!m || m.date === undefined) return '';
      if (m.date === 'nu_tine') return 'niciodată';        // K54
      if (m.date === 'putine' || m.date === 'fara_marfa') return 'sub 7 z';
      return { n: Math.max(zileA - Math.min(Number(m.zile) || 0, zileA), 0), fel: 'cant' };
    };
    const rows = (randuri || []).map(r => {
      const mag = lista(r.magazine);
      const dp = obiect(r.depozit);
      const pe1 = cod => mag.find(m => String(m.loc) === cod) || {};
      const mare = !!(dp && dp.factura_mare);
      return [String(r.cod_art || ''), String(r.cod_bare || ''), String(r.denumire || r.nume_art || ''), num(r.stoc_depozit)]
        .concat(L.map(l => num(pe1(l.loc).stoc)), [dp ? num(dp.vandut) : ''], L.map(l => num(pe1(l.loc).vandut)),
          [zf(dp)], L.map(l => zf(pe1(l.loc))),
          [dp && dp.date === 'da' ? num(dp.nevoie) : '', mare ? num(dp.zi_mare) : '', mare ? num(dp.propus_altfel) : '',
            num(r.lipsa), num(r.necesar), num(r.fara_date), num(r.pe_drum), num(r.propus),
            r.cantitate === undefined || r.cantitate === null ? '' : num(r.cantitate),
            lista(r.de_mutat).map(p => Math.round(Number(p.buc) || 0) + ' ' + numeLoc(p.din, L) + ' → ' + numeLoc(p.la, L)).join('; ')]);
    });
    const randuriFoaie = [
      ['Furnizor: ' + String(cap.furnizor || '')],
      ['Vânzări din: ' + lung(tr.de_la) + ' – ' + lung(tr.pana_la) + ' (' + deZile(Number(tr.zile) || 0) + ')'],
      ['Comand pentru: ' + lung(pe.cerut_de_la) + ' – ' + lung(pe.cerut_pana_la) + ' (' + deZile(Number(pe.zile) || 0) + ')'],
      ['Date la ' + lung(cap.data_d)],
      [],
      capTabel,
    ].concat(rows);
    // Foaia 1 „Comandă” (cerută de Eugen 19.12): forma simplă pentru cine trimite comanda — numai rândurile cu propus
    // sau cu cantitate, după propus; cu ultima achiziție și ultima vânzare pe firmă. Foaia 2 = toate detaliile pe magazine.
    const cant = r => (r.cantitate === undefined || r.cantitate === null) ? null : Number(r.cantitate);
    // urmează alegerea din pagină („Arată”, „Ordonează”): aceleași rânduri, în aceeași ordine (Eugen, 19.12)
    const simple = randuri || [];
    const atentie = r => {
      const dp = obiect(r.depozit), out = [];
      const fm = textFaraMarfa(r, locuri, Number(tr.zile) || 0);
      if (fm) out.push(fm);
      if (dp && dp.factura_mare) {
        out.push(dp.zi_mare_inclusa === false
          ? 'comandă en gros mare — dacă clientul comandă din nou: ' + nz(dp.propus_altfel, 0)
          : 'comandă en gros mare — dacă nu se repetă: ' + nz(dp.propus_altfel, 0));
      }
      return out.join('; ');
    };
    const data = d => (d ? lung(String(d).slice(0, 10)) : '');
    // Foaia „Comandă” după modelul lui Eugen (19.12): capul pe două rânduri („Ultima”, „STOC”), numele întregi ale
    // locurilor, totul centrat, capul rămâne sus. „Total” = depozit + locuri + pe drum; minusurile contează 0.
    const C = { cap: true };
    const cen = x => (x === '' || x === null || x === undefined) ? '' : (typeof x === 'string' ? { text: x, centru: true } : Object.assign({}, x, { centru: true }));
    const nrLoc = L.length;
    const capGrup = ['', '', '', Object.assign({ text: 'Ultima' }, C), '', Object.assign({ text: 'STOC' }, C)];
    const capSimplu = ['Cod articol', 'Cod de bare', 'Denumire', 'achiziție', 'vânzare', 'Depozit']
      .concat(L.map(l => l.nume), ['Total', 'Pe drum', 'Propus', 'Comand', 'Atenție']).map(t => Object.assign({ text: t }, C));
    const randSimplu = simple.map(r => {
      const mag = lista(r.magazine);
      const st = cod => { const m = mag.find(x => String(x.loc) === cod); return m ? m.stoc : ''; };
      const total = [r.stoc_depozit, r.pe_drum].concat(L.map(l => st(l.loc))).reduce((a, x) => a + Math.max(Number(x) || 0, 0), 0);
      return [String(r.cod_art || ''), String(r.cod_bare || ''), String(r.denumire || r.nume_art || ''),
        cen(data(r.ultima_achizitie)), cen(data(r.ultima_vanzare)), cen(num(r.stoc_depozit))]
        .concat(L.map(l => cen(num(st(l.loc)))), [cen(num(total)), cen(num(r.pe_drum)), cen(num(r.propus)),
          cant(r) === null ? '' : cen(num(cant(r))), atentie(r)]);
    });
    const litera = i => { let s_ = ''; i += 1; while (i > 0) { const m = (i - 1) % 26; s_ = String.fromCharCode(65 + m) + s_; i = Math.floor((i - 1) / 26); } return s_; };
    const iStocUltim = 6 + nrLoc;                        // coloana „Total”
    const iComand = capSimplu.findIndex(c => c.text === 'Comand');
    const foaieSimpla = { nume: 'Comandă', ingheata: 6, unite: ['D5:E5', 'F5:' + litera(iStocUltim) + '5'],
      latimi: [11, 15, 50, 11, 11, 9].concat(L.map(() => 10), [9, 9, 8, 9, 50]),
      randuri: randuriFoaie.slice(0, 4).concat([capGrup, capSimplu], randSimplu) };
    // Foaia „FINAL” (Eugen, 19.12): numai produsele cu cantitate la „Comand”, se umple singură din foaia „Comandă”
    // prin formule care merg în orice Excel din 2010 încoace (AGGREGATE, fără formule „dinamice”). Coloana D (ascunsă) = rândul din „Comandă”.
    const n = randSimplu.length, ultim = 6 + Math.max(n, 1);
    const colC = "'Comandă'!$" + litera(iComand) + '$7:$' + litera(iComand) + '$' + ultim;
    const randFinal = [];
    for (let k = 0; k < n; k++) {
      const rr = 7 + k;
      randFinal.push([
        { f: 'IF($D' + rr + '="","",INDEX(\'Comandă\'!$B:$B,$D' + rr + ')&"")' },     // &"" — celulă goală = gol, nu 0
        { f: 'IF($D' + rr + '="","",INDEX(\'Comandă\'!$C:$C,$D' + rr + ')&"")' },
        { f: 'IF($D' + rr + '="","",INDEX(\'Comandă\'!$' + litera(iComand) + ':$' + litera(iComand) + ',$D' + rr + '))', centru: true },
        { f: 'IFERROR(_xlfn.AGGREGATE(15,6,ROW(' + colC + ')/(' + colC + '>0),ROWS($D$7:$D' + rr + ')),"")' },
      ]);
    }
    const foaieFinal = { nume: 'FINAL', ingheata: 6, ascunse: [3], latimi: [16, 60, 10, 8],
      randuri: randuriFoaie.slice(0, 4).concat([[], [{ text: 'Cod de bare', cap: true }, { text: 'Denumire', cap: true }, { text: 'Comand', cap: true }]], randFinal) };
    return [foaieSimpla, foaieFinal, { nume: 'Detalii pe magazine', ingheata: 6,
      latimi: [12, 16, 45, 9].concat(L.map(() => 8), [9], L.map(() => 8), [9], L.map(() => 9),
      [9, 9, 10, 9, 9, 9, 8, 8, 8, 24]), randuri: randuriFoaie }];
  }

  function numeFisierNecesar(cap) {
    const c = cap || {};
    const f = String(c.furnizor || '').replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 60) || 'furnizor';
    const data = String(c.data || c.data_d || new Date().toISOString().slice(0, 10)).slice(0, 10);
    return 'Necesar - ' + f + ' - ' + data + '.xlsx';
  }

  return { verificaPerioada, scurtatura, citesteCantitate, schimbari, bucati, totaluri, deCe, nevandute, foiComanda, numeFisier,
    foaieLucru, scurt, lung, plus,
    verificaPerioade, scurtaturaTrecut, anulTrecut, perioadaAdusa, socoteste, semnZile, mesajeRand, textFaraMarfa, infoPropus, explicaRand, foaieNecesar, numeFisierNecesar,
    deZile, MIN_ZILE, PARTE_MARE, MIN_EFECT,
    citesteZile, textStagnare, notaStagnare,
    ZILE_STG_IMPLICIT, ZILE_STG_MIN, ZILE_STG_MAX, ZILE_VZ_IMPLICIT, ZILE_VZ_MIN, ZILE_VZ_MAX };
}));
