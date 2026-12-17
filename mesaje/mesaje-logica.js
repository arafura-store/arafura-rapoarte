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
    let corp = `<div class="msg-text">${esc(m.continut)}</div>`;
    if (m.raspuns && !tot) corp += `<div class="msg-raspuns"><strong>Răspuns:</strong> ${esc(m.raspuns)}</div>`;
    if (tot) {
      const opt = Object.keys(STARI).map(k => `<option value="${k}"${k === m.stare ? ' selected' : ''}>${STARI[k]}</option>`).join('');
      corp += `<div class="msg-unelte"><label class="mic">starea <select class="msg-stare">${opt}</select></label>
        <textarea class="msg-raspuns-text" rows="3" maxlength="4000" placeholder="răspuns (îl vede cel care a scris)">${esc(m.raspuns || '')}</textarea>
        <button type="button" class="btn-mic msg-salveaza">Salvează</button> <span class="mic msg-eroare"></span></div>`;
    }
    return `<article class="msg" data-id="${esc(m.id)}"><div class="msg-antet">${antet.join(' · ')}</div>${corp}</article>`;
  }

  return { FELURI, STARI, LUNGIME_MAX, PAGINA_MAX, Refuz, esc, curataText, paginaDinHash, titluPagina, eticheteMeniu,
    cine, htmlMesaj };
}));
