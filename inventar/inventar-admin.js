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

  // ------------------------------------------------------------------ balanța din Drive (INV2-24)
  function ziuaDinainte(iso) {
    const [a, l, z] = iso.split('-').map(Number);
    const d = new Date(Date.UTC(2000, l - 1, z));
    d.setUTCFullYear(a);
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }
  function ziLuna(iso) { const [a, l, z] = String(iso).split('-'); return z + '.' + l + '.' + a; }
  function eFirma(nume) { return /^\d{4}-\d{2}-\d{2}-FIRMA\.xlsx$/i.test(String(nume).trim()); }

  // fisiere = lista din Drive [{ id, name, size, modifiedTime }]; sesiune = { cod_depozit, ziua };
  // aziIso = 'AAAA-LL-ZZ' (ziua de azi, ora României); verificaNumele = InventarBalanta.verificaNumele
  // (întoarce data din nume sau aruncă). → { fisier, atentionari, refuz, altele }
  function alegeBalantaDrive(fisiere, sesiune, aziIso, verificaNumele) {
    const lista = (Array.isArray(fisiere) ? fisiere : []).filter(f => f && typeof f.name === 'string');
    const cod = String((sesiune && sesiune.cod_depozit) || '');
    const ziua = (sesiune && sesiune.ziua) || null;
    const bune = [];
    const rele = [];
    for (const f of lista) {
      let zi = null;
      try { zi = verificaNumele(f.name.trim(), cod); } catch (e) { zi = null; }
      if (zi) bune.push(Object.assign({}, f, { name: f.name.trim(), zi })); else rele.push(f);
    }
    // „pus în Drive” = createdTime (clipa urcării); modifiedTime poate fi data de pe calculator
    const t = f => String(f.createdTime || f.modifiedTime || '');
    const ziRo = iso => { try { return new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Bucharest' }); } catch (e) { return String(iso).slice(0, 10); } };
    if (bune.length === 0) {
      return { fisier: null, atentionari: [], altele: [],
        refuz: lista.length === 0 ? 'Folderul de inventar din Drive e gol.'
          : 'În folderul din Drive nu e nicio balanță cu nume bun (AAAA-LL-ZZ-FIRMA.xlsx sau cu numele magazinului).' };
    }
    bune.sort((a, b) => (b.zi.localeCompare(a.zi))
      || ((eFirma(b.name) ? 1 : 0) - (eFirma(a.name) ? 1 : 0))
      || t(b).localeCompare(t(a)));
    const ales = bune[0];
    const altele = bune.slice(1);
    const atentionari = [];
    let refuz = null;
    if (ziua) {
      const ieri = ziuaDinainte(ziua);
      if (ales.zi !== ieri && ales.zi !== ziua) {
        refuz = 'cea mai nouă balanță din Drive (' + ales.name + ') se termină pe ' + ziLuna(ales.zi)
          + '; pentru numărarea din ' + ziLuna(ziua) + ' trebuie să se termine pe ' + ziLuna(ieri);
      }
    }
    if (aziIso && (!t(ales) || ziRo(t(ales)) !== aziIso)) {
      atentionari.push('fișierul n-a fost pus în Drive azi (pus pe ' + (t(ales) ? ziLuna(ziRo(t(ales))) : 'dată necunoscută') + ')');
    }
    const maiNouRau = rele.filter(f => t(f) > t(ales)).sort((a, b) => t(b).localeCompare(t(a)))[0];
    if (maiNouRau) {
      atentionari.push('în folder e un fișier mai nou, cu nume care nu respectă regula: „' + maiNouRau.name + '” — nu l-am luat');
    }
    if (altele.some(f => f.zi === ales.zi)) {
      const firmaUnic = eFirma(ales.name) && !altele.some(f => f.zi === ales.zi && eFirma(f.name));
      atentionari.push('sunt mai multe fișiere cu data ' + ziLuna(ales.zi) + '; l-am ales pe ' + (firmaUnic ? 'cel FIRMA' : 'cel pus ultimul în Drive'));
    }
    return { fisier: ales, atentionari, refuz, altele };
  }

  // ---------------------------------------------------------------- G (decizia 21): coduri grupate pe produs
  // clar = lista din ar_inv_de_clarificat (un rând pe cod, cu `grup` = cheia grupului; fără `grup` → codul e singur).
  function grupeazaClarificari(clar) {
    const lista = Array.isArray(clar) ? clar.filter(x => x && typeof x === 'object' && typeof x.cod === 'string' && x.cod) : [];
    const timp = v => { const n = Date.parse(v); return Number.isFinite(n) ? n : 0; };
    const dupa = new Map();
    for (const x of lista) {
      const cheie = typeof x.grup === 'string' && x.grup ? x.grup : x.cod;
      if (!dupa.has(cheie)) dupa.set(cheie, []);
      dupa.get(cheie).push(x);
    }
    const grupuri = [];
    for (const [cheie, rr] of dupa) {
      const coduri = rr.slice().sort((a, b) => (timp(a.prima) - timp(b.prima)) || (a.cod < b.cod ? -1 : a.cod > b.cod ? 1 : 0));
      const cine = [];
      for (const x of coduri) for (const c of (Array.isArray(x.cine) ? x.cine : [])) if (c && !cine.includes(c)) cine.push(c);
      let prima = null, ultima = null, citiri = 0;
      for (const x of coduri) {
        if (x.prima && (prima === null || timp(x.prima) < timp(prima))) prima = x.prima;
        if (x.ultima && (ultima === null || timp(x.ultima) > timp(ultima))) ultima = x.ultima;
        citiri += Number(x.citiri) || 0;
      }
      const cu = s => coduri.filter(x => x.stare === s);
      const n = cu('nelamurit').length, l = cu('legat'), s = cu('nu_se_numara').length, g = cu('gasit_intre_timp');
      const artLegat = [...new Set(l.map(x => x.cod_art))];
      let stare;
      if (n > 0 && l.length === 0 && s === 0) stare = 'nelamurit';
      else if (n === 0 && s === 0 && l.length > 0 && artLegat.length === 1) stare = 'legat';
      else if (n === 0 && l.length === 0 && s > 0) stare = 'nu_se_numara';
      else if (n === 0 && l.length === 0 && s === 0) stare = 'gasit_intre_timp';
      else stare = 'partial';
      let cod_art = null, nume_art = null;
      if (stare === 'legat') { cod_art = l[0].cod_art; nume_art = l[0].nume_art || null; }
      else if (stare === 'gasit_intre_timp' && new Set(g.map(x => x.cod_art)).size === 1) { cod_art = g[0].cod_art || null; nume_art = g[0].nume_art || null; }
      const nota = (coduri.find(x => typeof x.nota === 'string' && x.nota.trim()) || {}).nota || null;
      grupuri.push({
        cheie, nr: 0, coduri, cine, prima, ultima, citiri,
        reguli: coduri.reduce((m, x) => Math.max(m, Number(x.reguli) || 0), 0) || 1,
        stare, deLamurit: n > 0,
        cod_art, nume_art,
        rescanat: stare === 'legat' ? l.every(x => x.rescanat === true) : false,
        nota,
      });
    }
    grupuri.slice().sort((a, b) => (timp(a.prima) - timp(b.prima)) || (a.cheie < b.cheie ? -1 : a.cheie > b.cheie ? 1 : 0))
      .forEach((x, i) => { x.nr = i + 1; });
    grupuri.sort((a, b) => (Number(b.deLamurit) - Number(a.deLamurit)) || (timp(b.ultima) - timp(a.ultima)) || (a.nr - b.nr));
    return grupuri;
  }

  // ------------------------------------------------------------------ IAS-1: căutarea în produsele scanate (S1–S5)
  function normText(s) {
    return String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[şș]/g, 's').replace(/[ţț]/g, 't').replace(/\s+/g, ' ').trim();
  }
  function textCautare(rand) {
    const x = rand || {};
    return normText([x.cod_bare, x.cod_art, x.nume_art].map(v => (v == null ? '' : String(v))).join(' '));
  }
  function cuvinteCautare(q) { return normText(q).split(' ').filter(Boolean); }
  function sePotriveste(textNormalizat, cuvinte) {
    const t = String(textNormalizat ?? '');
    return !cuvinte || cuvinte.length === 0 || cuvinte.every(c => t.includes(c));
  }
  function cautaInRanduri(randuri, q) {
    if (!Array.isArray(randuri)) return [];
    const cuv = cuvinteCautare(q);
    return randuri.filter(x => sePotriveste(textCautare(x), cuv));
  }

  // ------------------------------------------------------------------ IAS-2: împărțirea rândurilor și „Pe plus” (S7, S8, S14)
  const TOL = 0.0005;
  function imparteRanduri(randuri) {
    const scanate = [], laZero = [], nescanate = [];
    for (const x of Array.isArray(randuri) ? randuri : []) {
      if (!x) continue;
      if (x.stare === 'NESCANAT') nescanate.push(x);
      else if (x.stare === 'numarat') {
        const n = nr(x.numarat);
        (n !== null && Math.abs(n) < TOL ? laZero : scanate).push(x);
      }
    }
    return { scanate, laZero, nescanate };
  }
  function pePlus(randuri) {
    const ales = [];
    for (const x of Array.isArray(randuri) ? randuri : []) {
      if (!x || x.stare !== 'numarat') continue;
      const n = nr(x.numarat), s = nr(x.scriptic);
      if (n === null || s === null) continue;
      const d = n - s;
      if (d > TOL) ales.push({ x, d });
    }
    ales.sort((a, b) => b.d - a.d);
    const bucati = Math.round(ales.reduce((a, y) => a + y.d, 0) * 1000) / 1000;
    return { randuri: ales.map(y => y.x), produse: ales.length, bucati };
  }

  // ------------------------------------------------------------------ IAS-3: ștergerea unui rând = corectură la total 0 (S9–S13)
  function apelCorectie(o) {
    const { sesiune, cod_art, totalNou, id, moment, nota } = o || {};
    const art = String(cod_art ?? '').trim();
    if (!art) throw new Error('lipsește codul produsului');
    if (!id) throw new Error('lipsește identificatorul corecturii');
    if (typeof totalNou !== 'number' || !Number.isFinite(totalNou) || totalNou < 0 || totalNou > 99999) {
      throw new Error('totalul nou e în afara limitelor');
    }
    return {
      p_sesiune: sesiune, p_id: id, p_cod_citit: art, p_cod_art: art,
      p_cantitate: totalNou, p_fel: 'corectie',
      p_nota: String(nota ?? '').slice(0, 200), p_moment: moment,
    };
  }
  function apelStergere(o) {
    const { sesiune, cod_art, id, moment, motiv } = o || {};
    const m = String(motiv ?? '').replace(/\s+/g, ' ').trim();
    return apelCorectie({ sesiune, cod_art, totalNou: 0, id, moment, nota: m ? 'șters de admin: ' + m : 'șters de admin' });
  }
  function felAsteptat(lista) { return lista === 'alta' ? 'alta_categorie' : 'corectie'; }
  function numaratDinRand(rand, lista) {
    const v = rand ? (lista === 'alta' ? rand.cantitate : rand.numarat) : null;
    return Number(v);
  }
  function verificaStergere(raspuns, lista) {
    if (!raspuns || typeof raspuns !== 'object' || !raspuns.stare) {
      return { ok: false, mesaj: 'Nu s-a șters (răspuns neașteptat). Mai încearcă o dată.' };
    }
    if (raspuns.stare === 'sesiune inchisa') return { ok: false, mesaj: 'Sesiunea e închisă — nu s-a șters nimic.' };
    if (raspuns.stare !== 'ok') return { ok: false, mesaj: 'Nu s-a șters (răspuns neașteptat). Mai încearcă o dată.' };
    if (raspuns.fel !== felAsteptat(lista)) {
      return { ok: false, mesaj: 'Nu s-a șters: produsul și-a schimbat categoria între timp. Spune-i lui Eugen.' };
    }
    const n = nr(raspuns.numarat);
    if (n === null || Math.abs(n) >= TOL) return { ok: false, mesaj: 'Nu s-a șters: totalul nu a ajuns la 0. Reîncarcă pagina și verifică.' };
    return { ok: true };
  }
  function textConfirmareStergere(rand, lista) {
    const x = rand || {};
    const produs = [x.cod_art, x.nume_art].filter(v => v != null && String(v).trim() !== '').join(' ');
    const n = numaratDinRand(x, lista);
    return { produs, numarat: Number.isFinite(n) ? scrie(n) : '' };
  }
  function gasesteRand(st, lista, cod_art) {
    if (!st) return null;
    const l = lista === 'alta' ? st.alta_categorie : lista === 'noi_scanate' ? st.fara_familie
      : lista === 'vechi' ? st.vechi : (lista === 'plus' || lista === 'scanate') ? st.randuri : null;
    if (!Array.isArray(l)) return null;
    return l.find(x => x && String(x.cod_art) === String(cod_art)) || null;
  }

  return { PRAG_RAPORT, PRAG_DIFERENTA, PRAG_DIN_ZERO, diferenteSuspecte, alegeBalantaDrive, grupeazaClarificari,
    normText, textCautare, cuvinteCautare, sePotriveste, cautaInRanduri, imparteRanduri, pePlus,
    apelCorectie, apelStergere, felAsteptat, numaratDinRand, verificaStergere, textConfirmareStergere, gasesteRand };
}));
