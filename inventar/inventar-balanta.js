// Balanța de referință a unei sesiuni de inventar, citită ÎN BROWSER (PLAN.md, INVENTAR — butonul
// «Încarcă balanța», pașii INB-3 și INB-4; deciziile 179–183).
// Fără pagină, fără rețea, fără Supabase: merge și în browser (window.InventarBalanta), și în node (require).
// Regulile sunt cele ale programului arafura-erp-v2/inventar_referinta.py (aceleași nume de fișier,
// aceleași refuzuri, aceleași atenționări, aceleași cifre de control); cazurile comune din
// test_balanta_cazuri.json sunt rulate de ambele programe. Orice regulă nouă: întâi cazul, apoi ambele.
// Citirea .xlsx imită pandas + openpyxl (cum le folosește etl_v2.citeste_fisier): vezi decizia 180.
(function (radacina, fabrica) {
  'use strict';
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else radacina.InventarBalanta = m;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Gestiunile la care se poate face inventar (ca MAGAZINE din inventar_referinta.py; testul AR-1 le păzește).
  const MAGAZINE = { 'TOMIS 3': '3', 'MARVIMEX': '12', 'MEDGIDIA': '16', 'POARTA 6': '21', 'BABADAG': '32', 'NAVODARI': '64', 'SHOWROOM': '40' };
  const NUME_MAGAZIN = {};
  Object.keys(MAGAZINE).forEach(k => { NUME_MAGAZIN[MAGAZINE[k]] = k; });
  const COLOANE = ['Cod Depozit', 'Cod Articol', 'Nume Articol', 'Stoc Final', 'Cod de Bare'];
  const NUME_RE = /^(\d{4})-(\d{2})-(\d{2})-(.+)\.xlsx$/i;
  // REGLARE NEGATIVE (PLAN.md, faza C: deciziile 85, 92, 93, 98): opțiuni oprite implicit.
  // coloaneExtra: numerele se adună pe articol, „Cost” = cel mai mare dintre rândurile care îl au (gol → null);
  // cuVecini: pentru codurile gestiunii, `tranzit` (gestiunea X, locația DC-<gestiune>) și `depozit` (70 + 10).
  const CHEIE_EXTRA = { 'Stoc Initial': 'stoc_initial', 'Total Intrari': 'intrari', 'Total Iesiri': 'iesiri',
    'Valoare Stoc in Cost': 'valoare', 'Cost': 'cost' };
  const DEPOZITE_VECINE = ['70', '10'];
  function optiuniReglare(o) {
    const extra = o && Array.isArray(o.coloaneExtra) ? o.coloaneExtra.slice() : [];
    const vecini = !!(o && o.cuVecini);
    return { extra, vecini, toate: extra.concat(vecini ? ['Cod Locatie'] : []) };
  }

  const MAX_FISIER = 50 * 1024 * 1024;        // 50 MB
  const MAX_DESFACUT = 400 * 1024 * 1024;     // 400 MB pe o parte a arhivei („bombă” zip)
  const NU_E_XLSX = 'Nu e un fișier Excel .xlsx — salvează-l din Excel ca «Registru de lucru Excel (.xlsx)»';

  class Refuz extends Error {
    constructor(mesaj) { super(mesaj); this.name = 'Refuz'; }
  }

  // ------------------------------------------------------------------ text și numere (ca în Python)
  // str.strip() din Python (spațiile Unicode ale lui str.isspace; fără \ufeff, pe care trim() l-ar scoate)
  const SP = '\\t\\n\\x0b\\x0c\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000';
  const STRIP_RE = new RegExp('^[' + SP + ']+|[' + SP + ']+$', 'g');
  function pyStrip(s) { return s.replace(STRIP_RE, ''); }

  function pyStr(v) {
    if (typeof v === 'number') return pyRepr(v);
    return String(v);
  }

  // etl_v2.norm_text
  function normText(v) {
    if (v === null || v === undefined) return null;
    const s = pyStrip(pyStr(v));
    if (!s) return null;
    const l = s.toLowerCase();
    if (l === 'nan' || l === 'none' || l === 'null') return null;
    return s;
  }

  // float() din Python, pe un text deja curățat de spații: cifre (cu „_” între ele), punct, exponent, inf, nan.
  const FLOAT_RE = /^[+-]?(?:\d(?:_?\d)*(?:\.(?:\d(?:_?\d)*)?)?|\.\d(?:_?\d)*)(?:[eE][+-]?\d(?:_?\d)*)?$/;
  function pyFloat(s) {
    s = pyStrip(s);
    if (FLOAT_RE.test(s)) return Number(s.replace(/_/g, ''));
    const l = s.toLowerCase();
    if (/^[+-]?(inf|infinity)$/.test(l)) return l[0] === '-' ? -Infinity : Infinity;
    if (/^[+-]?nan$/.test(l)) return NaN;
    return null;
  }

  // etl_v2.norm_number: text/număr → număr; primește și virgulă zecimală; null = nu e număr
  function normNumber(v) {
    if (v === null || v === undefined) return null;
    if (typeof v === 'number') return v;
    let s = pyStrip(String(v));
    const l = s.toLowerCase();
    if (!s || l === 'nan' || l === 'none' || l === 'null') return null;
    if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) {
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.split('.').join('').split(',').join('.');
      else s = s.split(',').join('');
    } else if (s.indexOf(',') >= 0) {
      s = s.split(',').join('.');
    }
    return pyFloat(s);
  }

  // repr(float) din Python (cel mai scurt text care redă numărul; exponent sub 1e-4 și de la 1e16)
  function pyRepr(x) {
    if (Number.isNaN(x)) return 'nan';
    if (x === Infinity) return 'inf';
    if (x === -Infinity) return '-inf';
    if (x === 0) return Object.is(x, -0) ? '-0.0' : '0.0';
    let [mant, exp] = x.toExponential().split('e');
    exp = Number(exp);
    const neg = mant[0] === '-';
    if (neg) mant = mant.slice(1);
    const cifre = mant.replace('.', '');
    let t;
    if (exp >= -4 && exp < 16) {
      if (exp >= 0) {
        t = cifre.length <= exp + 1 ? cifre + '0'.repeat(exp + 1 - cifre.length) + '.0'
          : cifre.slice(0, exp + 1) + '.' + cifre.slice(exp + 1);
      } else {
        t = '0.' + '0'.repeat(-exp - 1) + cifre;
      }
    } else {
      t = cifre[0] + (cifre.length > 1 ? '.' + cifre.slice(1) : '') + 'e' + (exp < 0 ? '-' : '+')
        + String(Math.abs(exp)).padStart(2, '0');
    }
    return (neg ? '-' : '') + t;
  }

  // round(x, 3) din Python (rotunjire corectă; la egalitate exactă — numai la fracții de 1/16 — spre par)
  function round3(x) {
    if (!Number.isFinite(x)) return x;
    let r;
    if (Number.isInteger(x * 16) && !Number.isInteger(x * 1000)) {
      const jos = Math.floor(x * 1000);
      r = (jos % 2 === 0 ? jos : jos + 1) / 1000;
    } else {
      r = Number(x.toFixed(3));
    }
    return r === 0 ? 0 : r;
  }

  // inventar_referinta._cod_depozit: „12.0” → „12”; codul de ARTICOL nu trece pe aici
  function codDepozit(v) {
    const t = normText(v);
    if (t === null) return null;
    return /^\d+\.0+$/.test(t) ? t.split('.')[0] : t;
  }

  // ------------------------------------------------------------------ date (texte AAAA-LL-ZZ, socotite în UTC)
  function dataIso(a, l, z) {
    a = Number(a); l = Number(l); z = Number(z);
    if (!(a >= 1 && a <= 9999 && l >= 1 && l <= 12 && z >= 1)) return null;
    const d = new Date(Date.UTC(2000, l - 1, z));
    d.setUTCFullYear(a);
    if (d.getUTCMonth() !== l - 1 || d.getUTCDate() !== z) return null;
    return String(a).padStart(4, '0') + '-' + String(l).padStart(2, '0') + '-' + String(z).padStart(2, '0');
  }
  function ziuaDinainte(iso) {
    const [a, l, z] = iso.split('-').map(Number);
    const d = new Date(Date.UTC(2000, l - 1, z));
    d.setUTCFullYear(a);
    d.setUTCDate(d.getUTCDate() - 1);
    return String(d.getUTCFullYear()).padStart(4, '0') + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-'
      + String(d.getUTCDate()).padStart(2, '0');
  }
  function ziLuna(iso) { const [a, l, z] = iso.split('-'); return z + '.' + l + '.' + a; }

  // etl_v2.parse_date_eu (numai forma ZZ/LL/AAAA, cea din rândul 2)
  function dataEu(s) {
    const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/.exec(s);
    return m ? dataIso(m[3], m[2], m[1]) : null;
  }
  // etl_v2.perioada_din_param → [de, la] sau [null, null]
  function perioadaDinParam(txt) {
    if (!txt) return [null, null];
    let m = /De la(?:\s+data)?\s*=\s*(\d{1,2}[./-]\d{1,2}[./-]\d{4}).*?(?:La data|Pana la)\s*=\s*(\d{1,2}[./-]\d{1,2}[./-]\d{4})/i.exec(txt);
    if (m) return [dataEu(m[1]), dataEu(m[2])];
    m = /\bData\s*=\s*(\d{1,2}[./-]\d{1,2}[./-]\d{4})/i.exec(txt);
    if (m) { const d = dataEu(m[1]); return [d, d]; }
    return [null, null];
  }

  // ------------------------------------------------------------------ regulile balanței (decizia 181)
  // Data din nume (AAAA-LL-ZZ) sau Refuz; ca verifica_numele din Python.
  function verificaNumele(nume, cod) {
    const m = NUME_RE.exec(nume);
    if (!m) {
      throw new Refuz('nume greșit: „' + nume + '" (așteptat AAAA-LL-ZZ-FIRMA.xlsx sau AAAA-LL-ZZ-'
        + (NUME_MAGAZIN[cod] || 'MAGAZIN') + '.xlsx)');
    }
    const zi = dataIso(m[1], m[2], m[3]);
    if (!zi) throw new Refuz('data din nume nu există: „' + nume + '"');
    const magazin = pyStrip(m[4]).toUpperCase();
    const eDepozit = DEPOZITE_VECINE.indexOf(cod) >= 0;   // depozitele 70 și 10: numai balanța pe FIRMA (21.12.2026)
    if (!eDepozit && !Object.prototype.hasOwnProperty.call(NUME_MAGAZIN, cod)) {
      throw new Refuz('gestiunea ' + cod + ' nu e permisă la inventar (numai cele 6 magazine, Showroom 40 și depozitele 70, 10)');
    }
    if (magazin === 'FIRMA') return zi;
    if (!Object.prototype.hasOwnProperty.call(MAGAZINE, magazin) || MAGAZINE[magazin] !== cod) {
      throw new Refuz('numele spune „' + m[4] + '", dar sesiunea e pe ' + (NUME_MAGAZIN[cod] || cod));
    }
    return zi;
  }

  // Adună rândurile unei foi, unul câte unul (ca bucla din citeste din Python).
  // .cap(coloane, rand2) — Refuz la coloane lipsă sau fără perioadă; .rand({coloană: valoare}); .gata().
  function Adunator(cod, optiuni) {
    if (!(this instanceof Adunator)) return new Adunator(cod, optiuni);
    this.cod = cod;
    this.opt = optiuniReglare(optiuni);
    this.extraNecitit = 0;
    this.tranzit = new Map();
    this.depozit = new Map();
    this.peArt = new Map();
    this.alte = new Map();
    this.randuriDep = 0;
    this.necitit = 0;
    this.faraArt = 0;
    this.randuriFisier = 0;
    this.de = null;
    this.la = null;
  }
  Adunator.prototype.cap = function (coloane, rand2) {
    const lipsa = COLOANE.concat(this.opt.toate).filter(c => coloane.indexOf(c) < 0);
    if (lipsa.length) {
      throw new Refuz('lipsesc coloanele: ' + lipsa.join(', ') + ' (trebuie balanța din backoffice, în forma de luni)');
    }
    const [de, la] = perioadaDinParam(rand2);
    if (de === null || la === null) throw new Refuz('nu găsesc perioada în rândul 2 („De la data = …, La data = …")');
    this.de = de; this.la = la;
  };
  Adunator.prototype.rand = function (r) {
    this.randuriFisier++;
    const dep = codDepozit(r['Cod Depozit']);
    const art = normText(r['Cod Articol']);
    if (!art) { this.faraArt++; return; }
    if (dep !== this.cod && this.opt.vecini) {
      const loc = normText(r['Cod Locatie']);
      const tinta = dep === 'X' && loc === 'DC-' + this.cod ? this.tranzit
        : DEPOZITE_VECINE.indexOf(dep) >= 0 ? this.depozit : null;
      if (tinta) {
        const v = normNumber(r['Stoc Final']);
        tinta.set(art, (tinta.get(art) || 0) + ((v === null || v === 0) ? 0 : v));
      }
    }
    if (dep !== this.cod) { this.alte.set(dep, (this.alte.get(dep) || 0) + 1); return; }
    this.randuriDep++;
    let x = this.peArt.get(art);
    if (!x) { x = { cod_art: art, nume_art: null, cod_bare: null, stoc: 0 }; this.peArt.set(art, x); }
    const v = normNumber(r['Stoc Final']);
    if (v === null && normText(r['Stoc Final']) !== null) this.necitit++;
    x.stoc += (v === null || v === 0) ? 0 : v;    // ca „v or 0.0”: NaN rămâne NaN
    x.nume_art = x.nume_art || normText(r['Nume Articol']);
    x.cod_bare = x.cod_bare || normText(r['Cod de Bare']);
    this.opt.extra.forEach(c => {
      const k = CHEIE_EXTRA[c] || c;
      const eroare = typeof r[c] === 'number' && Number.isNaN(r[c]);        // celulă cu eroare (#N/A …)
      const t = eroare ? '#' : normText(r[c]);
      const n = eroare ? NaN : normNumber(r[c]);
      if (t !== null && (n === null || Number.isNaN(n))) this.extraNecitit++;
      if (c === 'Cost') {
        if (!(k in x)) x[k] = null;
        if (t !== null) {
          if (n === null || Number.isNaN(n)) x[k] = NaN;                 // se vede: nu devine 0 pe tăcute
          else if (x[k] === null) x[k] = n;
          else if (!Number.isNaN(x[k])) x[k] = Math.max(x[k], n);
        }
      } else {
        x[k] = (x[k] || 0) + (t === null ? 0 : (n === null ? NaN : n));
      }
    });
  };
  Adunator.prototype.gata = function () {
    if (this.peArt.size === 0) throw new Refuz('fișierul nu are niciun rând pentru gestiunea ' + this.cod);
    const randuri = Array.from(this.peArt.values()).sort((a, b) => (a.cod_art < b.cod_art ? -1 : a.cod_art > b.cod_art ? 1 : 0));
    randuri.forEach(x => { x.stoc = round3(x.stoc); });
    const perechi = Array.from(this.alte.entries()).map(([k, v]) => [k === null ? '?' : k, v])
      .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]));
    const alte = {};
    let ignorate = 0;
    perechi.forEach(([k, v]) => { alte[k] = v; });
    this.alte.forEach(v => { ignorate += v; });
    let bucati = 0;
    randuri.forEach(x => { bucati += x.stoc; });
    const control = {
      randuri_magazin: this.randuriDep,
      articole: randuri.length,
      pe_mai_multe_randuri: this.randuriDep - randuri.length,
      bucati: round3(bucati),
      stoc_zero: randuri.filter(x => x.stoc === 0).length,
      negative: randuri.filter(x => x.stoc < 0).length,
      fara_cod_bare: randuri.filter(x => !x.cod_bare).length,
      stoc_necitit: this.necitit,
      alte_gestiuni_ignorate: alte,
      randuri_fisier: this.randuriFisier,
      randuri_ignorate: ignorate,
      gestiuni_ignorate: this.alte.size,
      fara_cod_articol: this.faraArt,
    };
    const rez = { de: this.de, la: this.la, randuri, control };
    if (this.opt.extra.length) {
      control.extra_necitit = this.extraNecitit;
      randuri.forEach(x => this.opt.extra.forEach(c => {
        const k = CHEIE_EXTRA[c] || c;
        if (!(k in x)) x[k] = c === 'Cost' ? null : 0;
        else if (c !== 'Cost' && Number.isFinite(x[k])) x[k] = Math.round(x[k] * 1e6) / 1e6;
      }));
    }
    if (this.opt.vecini) {
      const filtru = m => {
        const o = {};
        randuri.forEach(x => { const v = m.get(x.cod_art); if (v) o[x.cod_art] = round3(v); });
        return o;
      };
      rez.tranzit = filtru(this.tranzit);
      rez.depozit = filtru(this.depozit);
    }
    return rez;
  };

  // Lista de atenționări sau Refuz (verifica_perioada din Python). Datele sunt texte AAAA-LL-ZZ; ziua poate lipsi.
  function verificaPerioada(de, la, ziua, ziNume) {
    const atentionari = [];
    if (ziNume !== la) throw new Refuz('data din nume (' + ziLuna(ziNume) + ') nu e ultima zi din balanță (' + ziLuna(la) + ')');
    if (de > la) throw new Refuz('perioada din rândul 2 e întoarsă');
    if (ziua) {
      const ieri = ziuaDinainte(ziua);
      if (la === ieri) {
        // bine
      } else if (la === ziua) {
        atentionari.push('balanța merge până în ZIUA numărării (nu până ieri): verifică să nu se fi '
          + 'vândut sau operat nimic din categorie în ziua aceea');
      } else {
        throw new Refuz('balanța se termină pe ' + ziLuna(la) + '; pentru numărarea din ' + ziLuna(ziua)
          + ' trebuie să se termine pe ' + ziLuna(ieri));
      }
    }
    return atentionari;
  }

  // Atenționarea de după citire (ca în ruleaza din Python).
  function atentionareFirma(nume, cod, control) {
    const m = NUME_RE.exec(nume);
    if (m && pyStrip(m[4]).toUpperCase() === 'FIRMA' && control.randuri_ignorate === 0) {
      return 'numele spune FIRMA, dar fișierul are numai gestiunea ' + cod;
    }
    return null;
  }

  // ------------------------------------------------------------------ arhiva zip (decizia 179)
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }

  // Directorul central → { nume: {metoda, comprimat, desfacut, date: Uint8Array} }
  function citesteArhiva(b) {
    if (b.length > MAX_FISIER) throw new Refuz('fișierul e prea mare (peste 50 MB) pentru o balanță');
    if (b.length < 22 || u32(b, 0) !== 0x04034b50) throw new Refuz(NU_E_XLSX);
    let eocd = -1;
    for (let o = b.length - 22; o >= Math.max(0, b.length - 22 - 65535); o--) {
      if (u32(b, o) === 0x06054b50) { eocd = o; break; }
    }
    if (eocd < 0) throw new Refuz('fișierul e tăiat sau stricat (arhiva nu are sfârșit) — scoate-l din nou din backoffice');
    const n = u16(b, eocd + 10), cdMar = u32(b, eocd + 12), cdOff = u32(b, eocd + 16);
    if (n === 0xffff || cdOff === 0xffffffff || cdMar === 0xffffffff) throw new Refuz('arhiva are o formă necunoscută (ZIP64) — salvează fișierul din Excel ca .xlsx');
    if (cdOff + cdMar > eocd) throw new Refuz('fișierul e tăiat sau stricat — scoate-l din nou din backoffice');
    const parti = {}, ordine = [];
    let o = cdOff;
    const dec = new TextDecoder('utf-8');
    for (let i = 0; i < n; i++) {
      if (o + 46 > b.length || u32(b, o) !== 0x02014b50) throw new Refuz('fișierul e stricat (directorul arhivei) — scoate-l din nou din backoffice');
      const fl = u16(b, o + 8), metoda = u16(b, o + 10), comprimat = u32(b, o + 20), desfacut = u32(b, o + 24);
      const ln = u16(b, o + 28), le = u16(b, o + 30), lc = u16(b, o + 32), local = u32(b, o + 42);
      const nume = dec.decode(b.subarray(o + 46, o + 46 + ln));
      o += 46 + ln + le + lc;
      if (comprimat === 0xffffffff || desfacut === 0xffffffff || local === 0xffffffff) throw new Refuz('arhiva are o formă necunoscută (ZIP64) — salvează fișierul din Excel ca .xlsx');
      if (fl & 1) throw new Refuz('fișierul are parolă — salvează-l fără parolă');
      if (local + 30 > b.length || u32(b, local) !== 0x04034b50) throw new Refuz('fișierul e stricat — scoate-l din nou din backoffice');
      const start = local + 30 + u16(b, local + 26) + u16(b, local + 28);
      if (start + comprimat > b.length) throw new Refuz('fișierul e tăiat — scoate-l din nou din backoffice');
      parti[nume] = { metoda, comprimat, desfacut, date: b.subarray(start, start + comprimat) };
      ordine.push(nume);
    }
    return { parti, ordine };
  }

  // Bucățile desfăcute ale unei părți (async iterabil de Uint8Array).
  async function* desface(parte, optiuni) {
    if (parte.desfacut > MAX_DESFACUT) throw new Refuz('fișierul are o parte prea mare (peste 400 MB desfăcută) — nu pare o balanță');
    if (parte.metoda === 0) {
      for (let i = 0; i < parte.date.length; i += 1 << 20) yield parte.date.subarray(i, Math.min(parte.date.length, i + (1 << 20)));
      return;
    }
    if (parte.metoda !== 8) throw new Refuz('arhiva folosește o comprimare necunoscută (' + parte.metoda + ') — salvează fișierul din Excel ca .xlsx');
    let total = 0;
    if (optiuni && optiuni.dezarhiveaza) {
      for await (const b of optiuni.dezarhiveaza(parte.date)) {
        total += b.length;
        if (total > MAX_DESFACUT) throw new Refuz('fișierul are o parte prea mare (peste 400 MB desfăcută) — nu pare o balanță');
        yield b;
      }
      return;
    }
    if (typeof DecompressionStream === 'undefined') throw new Refuz('Browserul e prea vechi pentru citirea fișierului — actualizează Chrome sau Edge');
    const ds = new DecompressionStream('deflate-raw');
    const scrie = ds.writable.getWriter();
    const gataScris = (async () => {
      for (let i = 0; i < parte.date.length; i += 1 << 16) await scrie.write(parte.date.subarray(i, Math.min(parte.date.length, i + (1 << 16))));
      await scrie.close();
    })().catch(() => {});
    const cit = ds.readable.getReader();
    let terminat = false;
    try {
      for (;;) {
        let r;
        try { r = await cit.read(); } catch (e) { throw new Refuz('fișierul e stricat (nu se poate desface) — scoate-l din nou din backoffice'); }
        if (r.done) { terminat = true; break; }
        total += r.value.length;
        if (total > MAX_DESFACUT) throw new Refuz('fișierul are o parte prea mare (peste 400 MB desfăcută) — nu pare o balanță');
        yield r.value;
      }
    } finally {
      // oprit înainte de sfârșit (refuz, eroare): oprim și desfacerea, ca scrierea să nu aștepte la nesfârșit
      if (!terminat) { try { await cit.cancel(); } catch (e) { /* nimic */ } }
      await gataScris;
    }
  }

  // Textele XML ale unei părți, tăiate la închiderea elementului `tag` (cu sau fără prefix):
  // cheamă laElement(textulElementului) pentru fiecare, în ordine.
  async function pePerElemente(parte, tag, laElement, optiuni) {
    const re = new RegExp('<(?:[\\w.-]+:)?' + tag + '(?=[\\s/>])(?:[^>]*?\\/>|[^>]*>[\\s\\S]*?<\\/(?:[\\w.-]+:)?' + tag + '\\s*>)', 'g');
    const dec = new TextDecoder('utf-8');
    let rest = '';
    const proceseaza = () => {
      re.lastIndex = 0;
      let m, ultim = 0;
      while ((m = re.exec(rest)) !== null) { laElement(m[0]); ultim = re.lastIndex; }
      rest = rest.slice(ultim);      // ce n-a fost închis încă rămâne pentru bucata următoare
    };
    for await (const b of desface(parte, optiuni)) {
      rest += dec.decode(b, { stream: true });
      if (rest.length > 1 << 16) proceseaza();
    }
    rest += dec.decode();
    proceseaza();
  }

  // ------------------------------------------------------------------ XML (texte, celule)
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  function textXml(s) {
    return s.replace(/\r\n?/g, '\n').replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (t, e) => {
      if (e[0] === '#') {
        const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        if (!(cp >= 0 && cp <= 0x10FFFF)) throw new Refuz('fișierul e stricat (un caracter nevalid în foaie) — scoate din nou balanța din backoffice');
        return String.fromCodePoint(cp);
      }
      return ENT[e];
    });
  }
  // Text.content din openpyxl: toate <t> ale elementului (și cele din <r>), fără cele fonetice (<rPh>)
  function textBogat(xml) {
    const fara = xml.replace(/<(?:[\w.-]+:)?rPh\b[\s\S]*?<\/(?:[\w.-]+:)?rPh\s*>/g, '');
    let t = '';
    const re = /<(?:[\w.-]+:)?t(?=[\s/>])(?:[^>]*?\/>|[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?t\s*>)/g;
    let m;
    while ((m = re.exec(fara)) !== null) t += textXml(m[1] || '');
    return t;
  }
  function atribut(atr, nume) {
    const m = new RegExp('(?:^|\\s)' + nume + '\\s*=\\s*("([^"]*)"|\'([^\']*)\')').exec(atr);
    return m ? (m[2] !== undefined ? m[2] : m[3]) : null;
  }
  function coloanaDinRef(ref) {
    const m = /^([A-Za-z]+)/.exec(ref || '');
    if (!m) return null;
    let c = 0;
    for (const ch of m[1].toUpperCase()) c = c * 26 + (ch.charCodeAt(0) - 64);
    return c;
  }
  function randDinRef(ref) { const m = /(\d+)$/.exec(ref || ''); return m ? Number(m[1]) : null; }

  // Valoarea unei celule, cum o vede pandas (dtype=str): text; '' = gol; NaN = celulă cu eroare.
  function valoareCelula(atr, interior, comune) {
    const t = atribut(atr, 't') || 'n';
    if (t === 'inlineStr') {
      const m = /<(?:[\w.-]+:)?is\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?is\s*>/.exec(interior);
      return m ? textBogat(m[1]) : '';
    }
    const mv = /<(?:[\w.-]+:)?v\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?v\s*>/.exec(interior);
    const v = mv ? textXml(mv[1]) : '';
    if (v === '') return '';
    if (t === 'n') return textNumar(v);
    if (t === 's') {
      const i = Number(v);
      if (!Number.isInteger(i) || i < 0 || i >= comune.length) throw new Refuz('fișierul e stricat (text comun lipsă) — scoate-l din nou din backoffice');
      return comune[i];
    }
    if (t === 'b') return Number(v) ? 'True' : 'False';
    if (t === 'e') return NaN;
    return v;                       // 'str' (rezultat de formulă text), 'd'
  }
  // openpyxl _cast_number + pandas _convert_cell + str(): „12” → „12”; „1E-9” → „1e-09”; „1.5E3” → „1500”
  function textNumar(v) {
    if (/[.eE]/.test(v)) {
      const x = pyFloat(v);
      if (x === null) return v;
      if (Number.isFinite(x) && Number.isInteger(x)) return BigInt(x).toString();
      return pyRepr(x);
    }
    try { return BigInt(pyStrip(v)).toString(); } catch (e) { return v; }
  }

  // ------------------------------------------------------------------ foile
  // O foaie, citită rând cu rând: rândurile 2 și 3 (rândul 2 lipit, capul), apoi datele spre un Adunator.
  // Rândurile goale dintre date se numără (ca la pandas); cele de la sfârșit, nu.
  function Foaie(cod, optiuni) {
    this.ad = new Adunator(cod, optiuni);
    this.coloane = COLOANE.concat(this.ad.opt.toate);
    this.refuz = null;
    this.r2 = [];
    this.cap = null;
    this.index = null;
    this.ultimPlin = 0;
    this.goaleInAsteptare = 0;
    this.randAnterior = 0;
  }
  Foaie.prototype.pregatesteCapul = function () {
    if (this.cap) return;
    const capete = this.r3 || [];
    const nume = capete.map((v, i) => {
      const s = (v === '' || v === undefined) ? 'Unnamed: ' + i : pyStr(v);
      return pyStrip(pyStrip(s).replace(/\.+$/, ''));
    });
    this.cap = nume;
    this.index = {};
    this.coloane.forEach(c => { const i = nume.indexOf(c); if (i >= 0) this.index[c] = i; });
    const rand2 = (this.r2 || []).map(v => pyStr(v)).filter(s => pyStrip(s)).join(' ');
    this.rand2 = rand2;
    try { this.ad.cap(nume, rand2); } catch (e) { if (e instanceof Refuz) this.refuz = e; else throw e; }
  };
  Foaie.prototype.randDate = function (valori) {
    if (this.refuz) return;
    const o = {};
    this.coloane.forEach(c => { const i = this.index[c]; o[c] = (i === undefined || valori[i] === undefined) ? '' : valori[i]; });
    this.ad.rand(o);
  };
  Foaie.prototype.rand = function (nr, valori) {
    const plin = valori.some(v => v !== '' && v !== undefined);
    if (nr === 2) this.r2 = valori;
    if (nr === 3) this.r3 = valori;
    if (nr >= 4) {
      this.pregatesteCapul();
      if (plin) {
        for (; this.goaleInAsteptare > 0; this.goaleInAsteptare--) this.randDate([]);
        this.randDate(valori);
      } else {
        this.goaleInAsteptare++;
      }
    }
    if (plin) this.ultimPlin = Math.max(this.ultimPlin, nr);
  };
  Foaie.prototype.randuriDate = function () { return Math.max(0, this.ultimPlin - 3); };
  Foaie.prototype.gata = function () {
    this.pregatesteCapul();
    if (this.refuz) throw this.refuz;
    return this.ad.gata();
  };

  async function citesteFoaia(parte, cod, comune, optiuni, progres) {
    const f = new Foaie(cod, optiuni);
    let nr = 0;
    await pePerElemente(parte, 'row', xml => {
      const capat = xml.indexOf('>');
      const atr = xml.slice(xml.indexOf('row') + 3, xml[capat - 1] === '/' ? capat - 1 : capat);
      const r = randDinRef(atribut(atr, 'r'));
      const nou = r !== null ? r : nr + 1;
      // rânduri lipsă (fără atributul r sau sărite) = rânduri goale
      for (let k = nr + 1; k < nou; k++) f.rand(k, []);
      nr = Math.max(nr, nou);
      const valori = [];
      if (xml[capat - 1] !== '/') {
        const interior = xml.slice(capat + 1);
        const re = /<(?:[\w.-]+:)?c(?=[\s/>])([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[\w.-]+:)?c\s*>)/g;
        let m, col = 0;
        while ((m = re.exec(interior)) !== null) {
          const c = coloanaDinRef(atribut(m[1], 'r'));
          col = c !== null ? c : col + 1;
          const v = m[2] === undefined ? '' : valoareCelula(m[1], m[2], comune);
          while (valori.length < col - 1) valori.push('');
          valori[col - 1] = v;
        }
      }
      f.rand(nou, valori);
      progres.randuri++;
      if (progres.laProgres && progres.randuri % 5000 === 0) progres.laProgres(progres.randuri);
    }, optiuni);
    return f;
  }

  async function citesteTexteComune(parte, optiuni) {
    const comune = [];
    if (!parte) return comune;
    await pePerElemente(parte, 'si', xml => {
      comune.push(textBogat(xml).split('x005F_').join(''));   // ca read_string_table din openpyxl
    }, optiuni);
    return comune;
  }

  // Foile, în ordinea din registru (ca pandas cu sheet_name=None); altfel în ordinea din arhivă.
  async function ordineaFoilor(arh, optiuni) {
    const foi = arh.ordine.filter(n => /^xl\/worksheets\/[^/]+\.xml$/i.test(n));
    try {
      const text = async n => { let t = ''; const d = new TextDecoder('utf-8'); for await (const b of desface(arh.parti[n], optiuni)) t += d.decode(b, { stream: true }); return t + d.decode(); };
      if (!arh.parti['xl/workbook.xml'] || !arh.parti['xl/_rels/workbook.xml.rels']) return foi;
      const wb = await text('xl/workbook.xml'), rels = await text('xl/_rels/workbook.xml.rels');
      const tinta = {};
      rels.replace(/<(?:[\w.-]+:)?Relationship\b([^>]*)>/g, (t, a) => { tinta[atribut(a, 'Id')] = atribut(a, 'Target'); return t; });
      const rez = [];
      wb.replace(/<(?:[\w.-]+:)?sheet\b([^>]*)>/g, (t, a) => {
        const id = atribut(a, 'r:id') || atribut(a, '[\\w.-]+:id');
        let p = tinta[id];
        if (p) {
          p = p.replace(/^\//, '');
          if (!/^xl\//.test(p)) p = 'xl/' + p;
          const gasit = foi.find(f => f.toLowerCase() === p.toLowerCase());
          if (gasit && rez.indexOf(gasit) < 0) rez.push(gasit);
        }
        return t;
      });
      foi.forEach(f => { if (rez.indexOf(f) < 0) rez.push(f); });
      return rez;
    } catch (e) {
      if (e instanceof Refuz) throw e;
      return foi;
    }
  }

  // Citirea fișierului .xlsx: foaia cu cele mai multe rânduri de date → {de, la, randuri, control}.
  async function citesteXlsx(octeti, cod, optiuni) {
    const b = octeti instanceof Uint8Array ? octeti : new Uint8Array(octeti);
    const arh = citesteArhiva(b);
    const foi = await ordineaFoilor(arh, optiuni);
    if (!foi.length) throw new Refuz('fișierul nu are nicio foaie de calcul — scoate-l din nou din backoffice');
    const comune = await citesteTexteComune(arh.parti['xl/sharedStrings.xml'], optiuni);
    const progres = { randuri: 0, laProgres: optiuni && optiuni.laProgres };
    let cea = null;
    for (const n of foi) {
      const f = await citesteFoaia(arh.parti[n], cod, comune, optiuni, progres);
      if (!cea || f.randuriDate() > cea.randuriDate()) cea = f;
    }
    return cea.gata();
  }

  // Tot drumul, ca ruleaza din Python: nume → citire → perioadă → atenționarea „FIRMA”.
  // sesiune = {cod_depozit, ziua (AAAA-LL-ZZ sau nimic)}; optiuni = {laProgres(n), dezarhiveaza(octeti)}.
  async function citesteBalanta(octeti, numeFisier, sesiune, optiuni) {
    const cod = String(sesiune.cod_depozit);
    const ziua = sesiune.ziua ? String(sesiune.ziua).slice(0, 10) : null;
    const ziNume = verificaNumele(numeFisier, cod);
    const { de, la, randuri, control } = await citesteXlsx(octeti, cod, optiuni);
    const atentionari = verificaPerioada(de, la, ziua, ziNume);
    const a = atentionareFirma(numeFisier, cod, control);
    if (a) atentionari.push(a);
    return { fisier: numeFisier, de, la, codDepozit: cod, numeMagazin: NUME_MAGAZIN[cod] || null, ziua, randuri, control, atentionari };
  }

  return {
    MAGAZINE, NUME_MAGAZIN, COLOANE, Refuz,
    verificaNumele, Adunator, verificaPerioada, atentionareFirma, citesteBalanta, citesteXlsx,
    // ajutoare (pentru teste)
    normText, normNumber, pyFloat, pyRepr, round3, codDepozit, perioadaDinParam, ziuaDinainte, textNumar, textXml, textBogat,
  };
}));
