// Fișierul Excel pentru programul TEAM (INVENTAR — PLAN.md, pașii INT-3 și INT-4; deciziile 164–171).
// Fără pagină și fără rețea: merge și în browser (window.InventarTeam), și în node (require).
// - CAP_DOCUMENT / CAP_LINIE: capetele din modelul primit de la TEAM (foaia Sheet2, rândurile 1 și 3);
// - randuriTeam: rândurile fișierului din răspunsul lui ar_inv_export_team;
// - numeFisierTeam: numele fișierului descărcat;
// - construiesteXlsx: octeții unui .xlsx (arhivă zip necomprimată), fără bibliotecă.
(function (radacina, fabrica) {
  'use strict';
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else radacina.InventarTeam = m;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const FOI = ["Sheet2", "Sheet1"];
  const CAP_DOCUMENT = ["Data Document", "Cont", "Nume Cont", "Detalii", "Nr Intern", "Referinta Interna", "Referinta Externa", "Detalii furnizor in document", "Agent", "Nume Agent", "Depozit", "Nume Depozit", "Locatie", "Nume Locatie", "Filiala", "Nume Filiala", "Status", "Status Name", "Tiparit", "Total Lei", "Moneda", "Nume Moneda", "Curs", "Sofer", "Nume Sofer", "Tip Tranzactie", "Nume Tip Tranzactie", "Delegat", "Transport", "Masina", "BI/CI", "Numar", "Emis de", "Creat de", "Nume Utilizator Creare", "Data Creare", "Actualizat de", "Nume Utilizator Modificare", "Data actualizare"];
  const CAP_LINIE = ["Cod Articol", "Nume Articol", "Cantitate Scriptica in UM Aprov", "Cantitate Inventariata in UM Aprov", "Diferenta in UM Aprov ", "Cost Unitar LEI pt. Plus de Inventar", "Cont Descarcare de Gestiune", "Stare Articol", "Nume Stare Articol", "UM Aprov", "Cantitate Scriptica in UM Vz", "Cantitate Inventariata in UM Vz", "UM Vz", "Diferenta in UM Vz", "Moneda", "Depozit", "Nume Depozit", "Locatie", "Nume Locatie", "Cost Total LEI", "Partener", "Nume Part", "Cod Operatie", "Nume Operatie", "Nume Cont Descarcare de Gestiune", "Centru Cost/Profit 1", "Nume CC1", "Centru Cost/Profit 2", "Nume CC 2", "Centru Cost/Profit 3", "Nume CC 3", "Detalii", "Creat de", "Nume Utilizator Creare", "Data Creare", "Actualizat de", "Nume Utilizator Modificare", "Data actualizare", "Nume Articol 2"];

  // ------------------------------------------------------------------ rândurile
  function numar(v, ce, cod) {
    if (v === null || v === undefined || String(v).trim() === '') throw new Error('inventar TEAM: lipsește ' + ce + ' la codul ' + cod);
    const t = String(v).trim();
    if (typeof v !== 'number' && !/^-?\d+(\.\d+)?$/.test(t)) throw new Error('inventar TEAM: ' + ce + ' nu e număr la codul ' + cod + ' („' + v + '”)');
    const n = typeof v === 'number' ? v : Number(t);
    if (!Number.isFinite(n)) throw new Error('inventar TEAM: ' + ce + ' nu e număr la codul ' + cod + ' („' + v + '”)');
    return n;
  }
  function rotunjeste(n) {
    const r = Math.round(n * 1000) / 1000;
    return Object.is(r, -0) ? 0 : r;
  }

  // Răspunsul lui ar_inv_export_team → [{cod, nume, scriptic, inventariat, diferenta}].
  // Refuză tot fișierul (nu sare rânduri) la cod gol, cantitate care nu e număr, cod dublat.
  function randuriTeam(raspuns) {
    if (!raspuns || !Array.isArray(raspuns.randuri)) throw new Error('inventar TEAM: răspunsul bazei nu are rânduri');
    const vazute = new Set();
    return raspuns.randuri.map(x => {
      const cod = x && x.cod_art !== null && x.cod_art !== undefined ? String(x.cod_art) : '';
      if (cod.trim() === '') throw new Error('inventar TEAM: un rând nu are cod de articol');
      if (vazute.has(cod)) throw new Error('inventar TEAM: codul ' + cod + ' apare de două ori');
      vazute.add(cod);
      const scriptic = rotunjeste(numar(x.scriptic, 'stocul scriptic', cod));
      const inventariat = rotunjeste(numar(x.numarat, 'cantitatea numărată', cod));
      return { cod, nume: x.nume_art === null || x.nume_art === undefined ? '' : String(x.nume_art),
               scriptic, inventariat, diferenta: rotunjeste(inventariat - scriptic) };
    });
  }

  function curataNume(t) {
    return String(t === null || t === undefined ? '' : t).trim().replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '_');
  }
  // inventar-TEAM-<Magazin>-<Categorie>-<AAAA-LL-ZZ>[-PROVIZORIU][-PROBA].xlsx
  function numeFisierTeam(sesiune, numeMagazin) {
    const zi = String(sesiune.ziua || '').slice(0, 10);
    let n = 'inventar-TEAM-' + curataNume(numeMagazin) + '-' + curataNume(sesiune.categorie) + '-' + zi;
    if (sesiune.stare !== 'inchisa') n += '-PROVIZORIU';
    if (sesiune.proba) n += '-PROBA';
    return n + '.xlsx';
  }

  // ------------------------------------------------------------------ XML
  function faraControl(t) {
    let r = '';
    for (const ch of String(t)) {
      const c = ch.codePointAt(0);
      if ((c < 32 && c !== 9) || c === 0xFFFE || c === 0xFFFF) continue;
      r += ch;
    }
    return r;
  }
  function xml(t) {
    // _xHHHH_ ar fi citit de Excel ca escape: se scrie _x005F_xHHHH_.
    return faraControl(t).replace(/_(x[0-9A-Fa-f]{4}_)/g, '_x005F_$1').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function textNumar(n) {
    const r = rotunjeste(n);
    if (Number.isInteger(r)) return String(r);
    return r.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
  }
  function coloana(i) {             // 0 → A, 25 → Z, 26 → AA
    let s = '';
    for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s;
    return s;
  }

  const ANTET = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const STIL_TEXT = 1, STIL_NUMAR = 2;

  function partiXlsx(randuri) {
    const texte = [], index = new Map();
    const s = t => {
      const k = faraControl(t);
      if (!index.has(k)) { index.set(k, texte.length); texte.push(k); }
      return index.get(k);
    };
    const celText = (ref, t) => '<c r="' + ref + '" s="' + STIL_TEXT + '" t="s"><v>' + s(t) + '</v></c>';
    const celNr = (ref, n) => '<c r="' + ref + '" s="' + STIL_NUMAR + '"><v>' + textNumar(n) + '</v></c>';
    const rand = (nr, celule) => '<row r="' + nr + '">' + celule.join('') + '</row>';

    const r = [];
    r.push(rand(1, CAP_DOCUMENT.map((t, i) => celText(coloana(i) + 1, t))));
    r.push('<row r="2"/>');
    r.push(rand(3, CAP_LINIE.map((t, i) => celText(coloana(i) + 3, t))));
    randuri.forEach((x, k) => {
      const nr = k + 4;
      r.push(rand(nr, [celText('A' + nr, x.cod), celText('B' + nr, x.nume),
                       celNr('C' + nr, x.scriptic), celNr('D' + nr, x.inventariat), celNr('E' + nr, x.diferenta)]));
    });
    const foaieDate = ANTET + '<worksheet xmlns="' + NS + '"><sheetData>' + r.join('') + '</sheetData></worksheet>';
    const foaieGoala = ANTET + '<worksheet xmlns="' + NS + '"><sheetData/></worksheet>';

    const sst = ANTET + '<sst xmlns="' + NS + '" count="' + texte.length + '" uniqueCount="' + texte.length + '">'
      + texte.map(t => '<si><t' + (/^\s|\s$/.test(t) ? ' xml:space="preserve"' : '') + '>' + xml(t) + '</t></si>').join('')
      + '</sst>';

    const stiluri = ANTET + '<styleSheet xmlns="' + NS + '">'
      + '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.0000"/></numFmts>'
      + '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>'
      + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
      + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      + '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
      + '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
      + '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>'
      + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
      + '</styleSheet>';

    const workbook = ANTET + '<workbook xmlns="' + NS + '" xmlns:r="' + NS_R + '"><sheets>'
      + FOI.map((n, i) => '<sheet name="' + xml(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('')
      + '</sheets></workbook>';
    const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
    const wbRels = ANTET + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + FOI.map((n, i) => '<Relationship Id="rId' + (i + 1) + '" Type="' + REL + 'worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('')
      + '<Relationship Id="rId' + (FOI.length + 1) + '" Type="' + REL + 'styles" Target="styles.xml"/>'
      + '<Relationship Id="rId' + (FOI.length + 2) + '" Type="' + REL + 'sharedStrings" Target="sharedStrings.xml"/>'
      + '</Relationships>';
    const rels = ANTET + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="' + REL + 'officeDocument" Target="xl/workbook.xml"/></Relationships>';
    const CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    const tipuri = ANTET + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="' + CT + 'sheet.main+xml"/>'
      + FOI.map((n, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + CT + 'worksheet+xml"/>').join('')
      + '<Override PartName="/xl/styles.xml" ContentType="' + CT + 'styles+xml"/>'
      + '<Override PartName="/xl/sharedStrings.xml" ContentType="' + CT + 'sharedStrings+xml"/>'
      + '</Types>';

    const parti = [
      ['[Content_Types].xml', tipuri], ['_rels/.rels', rels], ['xl/workbook.xml', workbook],
      ['xl/_rels/workbook.xml.rels', wbRels], ['xl/styles.xml', stiluri], ['xl/sharedStrings.xml', sst],
    ];
    // Datele în prima foaie (Sheet2), restul goale (ca în model).
    FOI.forEach((n, i) => parti.push(['xl/worksheets/sheet' + (i + 1) + '.xml', i === 0 ? foaieDate : foaieGoala]));
    return parti;
  }

  // ------------------------------------------------------------------ zip (metoda „stored”, fără comprimare)
  const TABEL_CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(b) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < b.length; i++) c = TABEL_CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function zip(fisiere) {           // [[nume, Uint8Array]]
    const enc = new TextEncoder();
    const bucati = [], central = [];
    let pozitie = 0;
    const u16 = (v, o, x) => { v.setUint16(o, x, true); };
    const u32 = (v, o, x) => { v.setUint32(o, x >>> 0, true); };
    for (const [nume, date] of fisiere) {
      const n = enc.encode(nume), crc = crc32(date);
      const loc = new Uint8Array(30 + n.length), v = new DataView(loc.buffer);
      u32(v, 0, 0x04034b50); u16(v, 4, 20); u16(v, 6, 0); u16(v, 8, 0);
      u16(v, 10, 0); u16(v, 12, 0x21);                   // ora 00:00, data 01.01.1980
      u32(v, 14, crc); u32(v, 18, date.length); u32(v, 22, date.length);
      u16(v, 26, n.length); u16(v, 28, 0); loc.set(n, 30);
      const cen = new Uint8Array(46 + n.length), w = new DataView(cen.buffer);
      u32(w, 0, 0x02014b50); u16(w, 4, 20); u16(w, 6, 20); u16(w, 8, 0); u16(w, 10, 0);
      u16(w, 12, 0); u16(w, 14, 0x21);
      u32(w, 16, crc); u32(w, 20, date.length); u32(w, 24, date.length);
      u16(w, 28, n.length); u16(w, 30, 0); u16(w, 32, 0); u16(w, 34, 0); u16(w, 36, 0);
      u32(w, 38, 0); u32(w, 42, pozitie); cen.set(n, 46);
      bucati.push(loc, date); central.push(cen);
      pozitie += loc.length + date.length;
    }
    const marimeCentral = central.reduce((a, b) => a + b.length, 0);
    const sf = new Uint8Array(22), z = new DataView(sf.buffer);
    u32(z, 0, 0x06054b50); u16(z, 4, 0); u16(z, 6, 0);
    u16(z, 8, fisiere.length); u16(z, 10, fisiere.length);
    u32(z, 12, marimeCentral); u32(z, 16, pozitie); u16(z, 20, 0);
    const tot = new Uint8Array(pozitie + marimeCentral + 22);
    let o = 0;
    for (const b of bucati.concat(central, [sf])) { tot.set(b, o); o += b.length; }
    return tot;
  }

  // randuri = ieșirea lui randuriTeam → octeții fișierului .xlsx
  function construiesteXlsx(randuri) {
    const enc = new TextEncoder();
    return zip(partiXlsx(randuri || []).map(([n, t]) => [n, enc.encode(t)]));
  }

  // ------------------------------------------------------------------ fișier cu mai multe foi (REGLARE NEGATIVE — decizia 81)
  // foi = [{nume, randuri: [[celula]], latimi?: [număr]}]; celula: text (string), {text, gros}, {n, fel, gros}
  // (fel: 'cant' = cel mult 3 zecimale, 'cost' = 4 zecimale, 'lei' = 2 zecimale) sau goală (null / undefined / '').
  // Nu atinge construiesteXlsx (fișierul TEAM al inventarului rămâne octet cu octet același).
  const FEL_NUMAR = { cant: [3, 2], cost: [4, 3], lei: [2, 4] };   // [zecimale, stil]; stilul gros = stil + 4
  function textZecimale(n, z) {
    const p = Math.pow(10, z);
    let r = Math.round(n * p) / p;
    if (Object.is(r, -0)) r = 0;
    if (Number.isInteger(r)) return String(r);
    return r.toFixed(z).replace(/0+$/, '').replace(/\.$/, '');
  }
  function partiXlsxFoi(foi) {
    if (!Array.isArray(foi) || foi.length === 0) throw new Error('Excel: lista de foi e goală');
    const vazute = new Set();
    foi.forEach(f => {
      const n = f && typeof f.nume === 'string' ? f.nume : '';
      if (!n.trim()) throw new Error('Excel: o foaie nu are nume');
      if ([...n].length > 31) throw new Error('Excel: numele foii „' + n + '” are peste 31 de caractere');
      if (/[\\/:*?\[\]]/.test(n)) throw new Error('Excel: numele foii „' + n + '” are semne nepermise');
      if (vazute.has(n.toLowerCase())) throw new Error('Excel: foaia „' + n + '” apare de două ori');
      vazute.add(n.toLowerCase());
    });
    const texte = [], index = new Map();
    const s = t => {
      const k = faraControl(t);
      if (!index.has(k)) { index.set(k, texte.length); texte.push(k); }
      return index.get(k);
    };
    // Stiluri în plus (19.12, foaia „Comandă” a comenzilor): 9 = cap (gros, centrat, linie groasă dedesubt),
    // 10 = text centrat, 11 = număr („cant”) centrat. Intră în styles.xml NUMAI dacă o foaie le folosește,
    // ca fișierele de până acum (inventar, reglare) să rămână octet cu octet la fel.
    let stiluriNoi = false, formule = false;
    const celula = (ref, c) => {
      if (c === null || c === undefined || c === '') return '';
      if (typeof c === 'string') return '<c r="' + ref + '" s="1" t="s"><v>' + s(c) + '</v></c>';
      if (typeof c === 'object' && typeof c.f === 'string') {        // formulă scrisă de program (nu din date)
        stiluriNoi = true; formule = true;
        return '<c r="' + ref + '" s="' + (c.centru ? 11 : 0) + '"><f>' + xml(c.f) + '</f></c>';
      }
      if (typeof c === 'object' && typeof c.text === 'string') {
        if (c.text === '') return '';
        if (c.cap || c.centru) stiluriNoi = true;
        return '<c r="' + ref + '" s="' + (c.cap ? 9 : c.centru ? 10 : c.gros ? 5 : 1) + '" t="s"><v>' + s(c.text) + '</v></c>';
      }
      if (typeof c === 'object' && typeof c.n === 'number') {
        if (!Number.isFinite(c.n)) throw new Error('Excel: număr greșit în celula ' + ref);
        const f = FEL_NUMAR[c.fel || 'cant'];
        if (!f) throw new Error('Excel: fel de număr necunoscut „' + c.fel + '” în celula ' + ref);
        if (c.centru && (c.fel || 'cant') !== 'cant') throw new Error('Excel: „centru” merge numai pe cantități, în celula ' + ref);
        if (c.centru) { stiluriNoi = true; return '<c r="' + ref + '" s="11"><v>' + textZecimale(c.n, f[0]) + '</v></c>'; }
        return '<c r="' + ref + '" s="' + (c.gros ? f[1] + 4 : f[1]) + '"><v>' + textZecimale(c.n, f[0]) + '</v></c>';
      }
      throw new Error('Excel: celulă necunoscută în ' + ref);
    };
    const foiXml = foi.map(f => {
      const r = (f.randuri || []).map((rr, k) => {
        const nr = k + 1;
        const cc = (rr || []).map((c, i) => celula(coloana(i) + nr, c)).join('');
        return cc ? '<row r="' + nr + '">' + cc + '</row>' : '';
      }).join('');
      const ascunse = new Set(Array.isArray(f.ascunse) ? f.ascunse : []);
      const latimi = Array.isArray(f.latimi) && f.latimi.length
        ? '<cols>' + f.latimi.map((l, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + l + '" customWidth="1"'
          + (ascunse.has(i) ? ' hidden="1"' : '') + '/>').join('') + '</cols>'
        : '';
      // „ingheata”: primele N rânduri rămân sus la derulare
      const ing = Number.isInteger(f.ingheata) && f.ingheata > 0
        ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="' + f.ingheata + '" topLeftCell="A' + (f.ingheata + 1)
          + '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
        : '';
      // „unite”: celule unite, ex. ['D5:E5'] (capul pe două rânduri)
      const unite = Array.isArray(f.unite) && f.unite.length
        ? '<mergeCells count="' + f.unite.length + '">' + f.unite.map(u => '<mergeCell ref="' + xml(String(u)) + '"/>').join('') + '</mergeCells>'
        : '';
      return ANTET + '<worksheet xmlns="' + NS + '">' + ing + latimi + (r ? '<sheetData>' + r + '</sheetData>' : '<sheetData/>') + unite + '</worksheet>';
    });
    const sst = ANTET + '<sst xmlns="' + NS + '" count="' + texte.length + '" uniqueCount="' + texte.length + '">'
      + texte.map(t => '<si><t' + (/^\s|\s$/.test(t) ? ' xml:space="preserve"' : '') + '>' + xml(t) + '</t></si>').join('')
      + '</sst>';
    const xf = (fmt, font) => '<xf numFmtId="' + fmt + '" fontId="' + font + '" fillId="0" borderId="0" xfId="0"'
      + (fmt ? ' applyNumberFormat="1"' : '') + (font ? ' applyFont="1"' : '') + '/>';
    const stiluri = ANTET + '<styleSheet xmlns="' + NS + '">'
      + '<numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.0000"/><numFmt numFmtId="165" formatCode="#,##0.00"/>'
      + '<numFmt numFmtId="166" formatCode="#,##0.###"/></numFmts>'
      + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
      + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
      + (stiluriNoi
        ? '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>'
          + '<border><left/><right/><top/><bottom style="medium"><color auto="1"/></bottom><diagonal/></border></borders>'
        : '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>')
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      + '<cellXfs count="' + (stiluriNoi ? 12 : 9) + '">' + xf(0, 0) + xf(49, 0) + xf(0, 0) + xf(164, 0) + xf(165, 0)
      + xf(49, 1) + xf(0, 1) + xf(164, 1) + xf(165, 1)
      + (stiluriNoi
        ? '<xf numFmtId="49" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1">'
          + '<alignment horizontal="center" vertical="center" wrapText="1"/></xf>'
          + '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="center"/></xf>'
          + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center"/></xf>'
        : '') + '</cellXfs>'
      + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
      + '</styleSheet>';
    const workbook = ANTET + '<workbook xmlns="' + NS + '" xmlns:r="' + NS_R + '"><sheets>'
      + foi.map((f, i) => '<sheet name="' + xml(f.nume) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('')
      + '</sheets>' + (formule ? '<calcPr calcId="191029" fullCalcOnLoad="1"/>' : '') + '</workbook>';
    const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
    const wbRels = ANTET + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + foi.map((f, i) => '<Relationship Id="rId' + (i + 1) + '" Type="' + REL + 'worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('')
      + '<Relationship Id="rId' + (foi.length + 1) + '" Type="' + REL + 'styles" Target="styles.xml"/>'
      + '<Relationship Id="rId' + (foi.length + 2) + '" Type="' + REL + 'sharedStrings" Target="sharedStrings.xml"/>'
      + '</Relationships>';
    const rels = ANTET + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="' + REL + 'officeDocument" Target="xl/workbook.xml"/></Relationships>';
    const CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    const tipuri = ANTET + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="' + CT + 'sheet.main+xml"/>'
      + foi.map((f, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + CT + 'worksheet+xml"/>').join('')
      + '<Override PartName="/xl/styles.xml" ContentType="' + CT + 'styles+xml"/>'
      + '<Override PartName="/xl/sharedStrings.xml" ContentType="' + CT + 'sharedStrings+xml"/>'
      + '</Types>';
    const parti = [
      ['[Content_Types].xml', tipuri], ['_rels/.rels', rels], ['xl/workbook.xml', workbook],
      ['xl/_rels/workbook.xml.rels', wbRels], ['xl/styles.xml', stiluri], ['xl/sharedStrings.xml', sst],
    ];
    foiXml.forEach((x, i) => parti.push(['xl/worksheets/sheet' + (i + 1) + '.xml', x]));
    return parti;
  }
  function construiesteXlsxFoi(foi) {
    const enc = new TextEncoder();
    return zip(partiXlsxFoi(foi).map(([n, t]) => [n, enc.encode(t)]));
  }

  return { FOI, CAP_DOCUMENT, CAP_LINIE, randuriTeam, numeFisierTeam, construiesteXlsx, crc32, construiesteXlsxFoi };
}));
