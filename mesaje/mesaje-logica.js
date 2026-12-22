// Mesajele „Scrie o problemă sau o idee” (PLAN.md, secțiunea MS; deciziile M4–M10).
// Pur, fără pagină și fără rețea: merge și în browser (window.MesajeLogica), și în node (require).
(function (radacina, fabrica) {
  'use strict';
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else radacina.MesajeLogica = m;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const FELURI = { problema: 'Problemă', imbunatatire: 'Îmbunătăţire' };
  const STARI = { nou: 'Nou', ma_uit: 'Mă uit', rezolvat: 'Rezolvat', nu_facem: 'Nu facem' };
  const LUNGIME_MAX = 4000;
  const PAGINA_MAX = 200;

  class Refuz extends Error {
    constructor(mesaj) { super(mesaj); this.name = 'Refuz'; }
  }

  // Aceeași scăpare ca escapeHtml din app.js (decizia M10: textul omului nu e niciodată HTML).
  function esc(s) {
    if (s === null || s === undefined) return '';
    return String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function curataText(s) {
    const t = String(s == null ? '' : s).trim();
    if (!t) throw new Refuz('Scrie textul mesajului.');
    if (t.length > LUNGIME_MAX) throw new Refuz('Textul e prea lung (cel mult 4000 de semne).');
    return t;
  }

  // M4: ce e în adresă după „#/”, cu filtrele; „pe-scurt” când e gol; cel mult 200 de semne.
  function paginaDinHash(hash) {
    const p = String(hash == null ? '' : hash).replace(/^#?\/?/, '');
    return (p || 'pe-scurt').slice(0, PAGINA_MAX);
  }

  function titluPagina(pagina, pagini) {
    const ruta = String(pagina || '').split('?')[0].split('/')[0];
    if (ruta === 'fisa') return 'Fişa produsului';
    if (ruta === 'mesaje') return 'Mesaje';
    const p = (pagini || []).find(x => x.cod === ruta);
    return p ? p.titlu : String(pagina || '');
  }

  // M6 / M7: numărul din meniu — cele noi pentru cine vede tot, răspunsurile nevăzute pentru ceilalți.
  function eticheteMeniu(drept) {
    if (!drept) return 0;
    return Number(drept.vede_tot ? drept.noi : drept.raspunsuri_noi) || 0;
  }

  function cine(m) {
    return (m && m.cine) || (m && m.email) || '(necunoscut)';
  }

  // M8 / M10: un mesaj ca text HTML; tot ce vine din bază trece prin esc.
  function htmlMesaj(m, drept, unelte) {
    const u = unelte || {};
    const data = u.fmtDataOra ? u.fmtDataOra(m.scris_la) : String(m.scris_la || '');
    const tot = !!(drept && drept.vede_tot);
    const titlu = u.titluPagina ? u.titluPagina(m.pagina) : (m.pagina || '');
    const antet = [];
    if (tot) {
      const c = cine(m);
      antet.push(`<span class="msg-cine">${esc(c)}</span>${m.email && m.email !== c ? ` <span class="mic">${esc(m.email)}</span>` : ''}`);
    }
    antet.push(`<a href="#/${esc(m.pagina || '')}">${esc(titlu || m.pagina || '')}</a>`);
    antet.push(`<span class="mic">${esc(data)}</span>`);
    antet.push(`<span class="badge">${esc(FELURI[m.fel] || m.fel)}</span>`);
    antet.push(`<span class="badge msg-stare-${esc(m.stare)}">${esc(STARI[m.stare] || m.stare)}</span>`);
    if (m.nevazut) antet.push('<span class="badge ok">răspuns nou</span>');
    let corp = `<div class="msg-text">${esc(m.continut)}</div>` + htmlImagini(m.imagini, 'mesaj');
    const imgRasp = htmlImagini(m.imagini, 'raspuns');
    if ((m.raspuns || imgRasp) && !tot) corp += `<div class="msg-raspuns"><strong>Răspuns:</strong> ${esc(m.raspuns || '')}${imgRasp}</div>`;
    if (tot) {
      const opt = Object.keys(STARI).map(k => `<option value="${k}"${k === m.stare ? ' selected' : ''}>${STARI[k]}</option>`).join('');
      corp += `<div class="msg-unelte"><label class="mic">starea <select class="msg-stare">${opt}</select></label>
        <textarea class="msg-raspuns-text" rows="3" maxlength="4000" placeholder="răspuns (îl vede cel care a scris)">${esc(m.raspuns || '')}</textarea>
        ${u.imagini ? `<div class="msg-raspuns-imagini" data-id="${esc(m.id)}"></div><button type="button" class="btn-mic msg-adauga-img">Adaugă o imagine</button> ` : ''}<button type="button" class="btn-mic msg-salveaza">Salvează</button> <span class="mic msg-eroare"></span></div>`;
    }
    return `<article class="msg" data-id="${esc(m.id)}"><div class="msg-antet">${antet.join(' · ')}</div>${corp}</article>`;
  }

  // ------------------------------------------------------------------ MI: imagini în mesaje (PLAN, secțiunea MI)
  const IMG = { pe_mesaj: 3, octeti_tinta: 600000, octeti_max: 700000, octeti_mica_max: 80000, latura_max: 1600, latura_mica: 320, zile_pastrare: 14 };
  function limiteImg(dinBaza) {
    const r = Object.assign({}, IMG);
    if (dinBaza && typeof dinBaza === 'object') {
      for (const k of Object.keys(IMG)) {
        const v = Number(dinBaza[k]);
        if (Number.isFinite(v) && v > 0) r[k] = v;
      }
    }
    return r;
  }
  function esteImagine(tip) {
    return typeof tip === 'string' && tip.startsWith('image/') && tip !== 'image/svg+xml';
  }
  function dimensiuni(latime, inaltime, laturaMax) {
    const l = Math.max(1, Number(latime) || 1), i = Math.max(1, Number(inaltime) || 1);
    const f = Math.min(1, Number(laturaMax) / Math.max(l, i));
    return { latime: Math.max(1, Math.round(l * f)), inaltime: Math.max(1, Math.round(i * f)) };
  }
  function trepte(lim) {
    const L = (lim && lim.latura_max) || IMG.latura_max;
    return [{ latura: L, calitate: 0.8 }, { latura: L, calitate: 0.65 },
      { latura: Math.min(L, 1280), calitate: 0.7 }, { latura: Math.min(L, 1024), calitate: 0.6 }];
  }
  function cateIncap(cateSunt, fisiere, lim) {
    const max = (lim && lim.pe_mesaj) || IMG.pe_mesaj;
    const toate = Array.from(fisiere || []);
    const imagini = toate.filter(f => f && esteImagine(f.type));
    const loc = Math.max(0, max - (Number(cateSunt) || 0));
    const primite = imagini.slice(0, loc);
    const r = [];
    if (imagini.length < toate.length) r.push('Se pot pune numai imagini.');
    if (imagini.length > primite.length) r.push('Cel mult ' + max + ' imagini la un mesaj.');
    return { primite, refuz: r.join(' ') };
  }
  function b64DinOcteti(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function octetiDinB64(text) {
    const s = atob(String(text || '').replace(/\s+/g, ''));
    const u8 = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
    return u8;
  }
  function esteJpeg(u8) { return !!u8 && u8.length >= 3 && u8[0] === 0xFF && u8[1] === 0xD8 && u8[2] === 0xFF; }
  function intPoz(x) {
    if (typeof x !== 'number' && typeof x !== 'string') return null;
    if (typeof x === 'string' && !/^\d+$/.test(x.trim())) return null;
    const n = Number(x);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
  }
  function htmlImagini(lista, loc) {
    if (!Array.isArray(lista) || !lista.length) return '';
    const b = [];
    for (const x of lista) {
      if (!x || x.loc !== loc) continue;
      const id = intPoz(x.id), l = intPoz(x.latime), i = intPoz(x.inaltime);
      if (!id || !l || !i) continue;
      b.push(`<button type="button" class="msg-img" data-img="${id}" style="aspect-ratio: ${l} / ${i}" title="Clic pentru mărire" aria-label="Imagine — clic pentru mărire"></button>`);
    }
    return b.length ? `<div class="msg-imagini">${b.join('')}</div>` : '';
  }

  return { FELURI, STARI, LUNGIME_MAX, PAGINA_MAX, Refuz, esc, curataText, paginaDinHash, titluPagina, eticheteMeniu,
    cine, htmlMesaj, IMG, limiteImg, esteImagine, dimensiuni, trepte, cateIncap, b64DinOcteti, octetiDinB64, esteJpeg, htmlImagini };
}));
