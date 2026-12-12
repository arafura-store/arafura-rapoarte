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

  return { PRAG_RAPORT, PRAG_DIFERENTA, PRAG_DIN_ZERO, diferenteSuspecte, alegeBalantaDrive };
}));
