// Pagina „Comenzi la furnizori” (PLAN.md, secțiunea CM, pașii CM-8 … CM-10).
// Încărcată de app.js abia la deschiderea paginii. Toate cererile trec prin acțiuni (window.Actiuni.executa),
// niciodată direct la tabele. Folosește ajutoarele din app.js: stare, escapeHtml, fmtNr, fmtDataOra, routeaza,
// descarcaFisier, descarcaCsv, incarcaInventarTeam, initSelecteCautabile.
(function () {
  'use strict';
  const L = () => window.ComenziLogica;
  const STARE = { ciorna: 'ciornă', finala: 'finală', trimisa: 'trimisă', anulata: 'anulată' };
  const STARE_EMAIL = { ciorna: 'e-mail pregătit, așteaptă aprobarea', aprobat: 'e-mail aprobat', in_trimitere: 'e-mail în trimitere',
    trimis: 'e-mail trimis', eroare: 'e-mail cu eroare', anulat: 'e-mail anulat' };
  const FEL = { ritm: '', an_trecut: 'după anul trecut', stagneaza: 'stagnează', fara_vanzare: 'fără vânzare' };

  let generatie = 0;
  let lucru = null;            // comanda deschisă: { id, revizie, salvate: {cod: q}, acum: {cod: q}, editabila }
  let furnizoriCache = null;

  const h = s => escapeHtml(s);
  const n0 = x => (x === null || x === undefined || x === '') ? '—' : fmtNr(Number(x), 0);
  const lei = x => fmtNr(Number(x) || 0, 2) + ' lei';
  const by = id => document.getElementById(id);
  // CM-22: semnul „N buc. stau nevândute în …” sub denumire
  const semnNv = r => { const t = L().nevandute(r).text; return t ? ` <span class="cmd-semn cmd-semn-nevandut">${h(t)}</span>` : ''; };
  const mergiLa = x => { if (location.hash === x) routeaza(); else location.hash = x; };

  function incarcaScript(src, glob) {
    if (window[glob]) return Promise.resolve(window[glob]);
    return new Promise((ok, nu) => {
      const sc = document.createElement('script');
      sc.src = src;
      sc.onload = () => window[glob] ? ok(window[glob]) : nu(new Error(src + ' nu s-a încărcat'));
      sc.onerror = () => { sc.remove(); nu(new Error('nu pot încărca ' + src + ' (internet?)')); };
      document.head.appendChild(sc);
    });
  }

  async function act(nume, par) {
    const r = await window.Actiuni.executa(stare.client, nume, par || {});
    if (!r.ok) {
      const e = new Error(String(r.mesaj || 'eroare').replace(/^(comenzi|email|actiuni|furnizori): /, ''));
      e.refuzat = r.refuzat;
      throw e;
    }
    return r.rezultat;
  }

  function mesaj(id, text, fel) {
    const el = by(id);
    if (el) el.innerHTML = text ? `<div class="mesaj ${fel || 'danger'}">${h(text)}</div>` : '';
  }

  // ----------------------------------------------------------------- intrarea
  async function pagina(filtre) {
    const g = ++generatie;
    const continut = by('continut');
    if (!stare.dreptComenzi || !stare.dreptComenzi.vede) {
      continut.innerHTML = '<h2 class="titlu-pagina">Comenzi la furnizori</h2>'
        + '<div class="mesaj">Pagina de comenzi e numai pentru oamenii care fac comenzi la furnizori.</div>';
      return;
    }
    await incarcaScript('comenzi/comenzi-logica.js?v=20261218e', 'ComenziLogica');
    if (g !== generatie) return;
    if (filtre.id) return vedereComanda(g, filtre.id);
    if (filtre.nou) return vedereNoua(g, filtre);
    return vedereLista(g, filtre);
  }

  // Întoarce promisiunea salvării (butonul „Ieșire” o așteaptă înainte de a închide sesiunea).
  function opreste() {
    generatie++;
    window.removeEventListener('beforeunload', laInchidere);
    return salveazaLaPlecare();
  }

  function nesalvate() {
    return !!(lucru && lucru.editabila && L() && L().schimbari(lucru.salvate, lucru.acum).length);
  }
  function laInchidere(e) {
    if (nesalvate()) { e.preventDefault(); e.returnValue = ''; }
  }
  // Plecarea de pe comandă cu schimbări nesalvate: le salvăm singuri. Dacă nu se poate, omul află (banda de jos).
  function salveazaLaPlecare() {
    if (!nesalvate()) { lucru = null; return Promise.resolve(); }
    const l = lucru; lucru = null;
    return salveaza(l).catch(e => {
      console.error('[comenzi] salvarea la plecare', e);
      bandaNesalvat(l.id, e.message || String(e));
    });
  }
  function bandaNesalvat(id, motiv) {
    let b = document.getElementById('cmd-banda-nesalvat');
    if (!b) {
      b = document.createElement('div');
      b.id = 'cmd-banda-nesalvat';
      b.className = 'mesaj danger cmd-banda-nesalvat';
      document.body.appendChild(b);
    }
    b.innerHTML = `Schimbările de la comanda nr. ${h(id)} NU s-au salvat: ${h(motiv)}. Deschide comanda și fă-le din nou.
      <a href="#/comenzi?id=${encodeURIComponent(id)}">Deschide comanda</a> <button type="button" class="btn-mic">Închide</button>`;
    b.querySelector('button').onclick = () => b.remove();
    b.querySelector('a').onclick = () => b.remove();
  }

  // ----------------------------------------------------------------- lista
  async function vedereLista(g, filtre) {
    const continut = by('continut');
    const par = { limita: 200 };
    if (filtre.stare) par.stare = filtre.stare;
    if (filtre.mele === '1') par.ale_mele = true;
    continut.innerHTML = '<h2 class="titlu-pagina">Comenzi la furnizori</h2><p class="cmd-nota">Se încarcă…</p>';
    const z = await act('comenzi_lista', par);
    if (g !== generatie) return;
    const rows = z.randuri.map(c => `<tr class="clickabil" data-id="${c.id}">
        <td>${c.id}</td><td>${h(c.furnizor)}</td><td>${h(L().lung(c.cerut_de_la))} – ${h(L().lung(c.cerut_pana_la))}</td>
        <td><span class="cmd-stare cmd-stare-${h(c.stare)}">${h(STARE[c.stare] || c.stare)}</span></td>
        <td>${h(c.creat_de_nume)}${c.a_mea ? ' (eu)' : ''}</td><td>${h(fmtDataOra(c.creat_la))}</td>
        <td class="num">${n0(c.nr_randuri)}</td><td class="num">${n0(c.bucati)}</td><td class="num">${lei(c.valoare)}</td></tr>`).join('');
    continut.innerHTML = `<h2 class="titlu-pagina">Comenzi la furnizori</h2>
      <div class="cmd-bara">
        <button type="button" id="cmd-nou">Comandă nouă</button>
        <label>Starea: <select id="cmd-f-stare"><option value="">toate</option>
          ${Object.entries(STARE).map(([k, v]) => `<option value="${k}"${filtre.stare === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        <label><input type="checkbox" id="cmd-f-mele"${filtre.mele === '1' ? ' checked' : ''}> numai ale mele</label>
      </div>
      ${z.total ? `<div class="tabel-wrap"><table class="tabel"><thead><tr><th>Nr.</th><th>Furnizor</th><th>Perioada</th><th>Stare</th>
        <th>Cine</th><th>Când</th><th class="num">Rânduri</th><th class="num">Bucăți</th><th class="num">Valoare</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
        ${z.total > z.randuri.length ? `<p class="cmd-nota">Se văd ultimele ${z.randuri.length} din ${z.total}.</p>` : ''}`
        : '<p class="cmd-nota">Nicio comandă încă. Apasă „Comandă nouă”.</p>'}`;
    by('cmd-nou').onclick = () => mergiLa('#/comenzi?nou=1');
    const filtru = () => {
      const q = new URLSearchParams();
      if (by('cmd-f-stare').value) q.set('stare', by('cmd-f-stare').value);
      if (by('cmd-f-mele').checked) q.set('mele', '1');
      mergiLa('#/comenzi' + (q.toString() ? '?' + q : ''));
    };
    by('cmd-f-stare').onchange = filtru; by('cmd-f-mele').onchange = filtru;
    continut.querySelectorAll('tr[data-id]').forEach(tr => { tr.onclick = () => mergiLa('#/comenzi?id=' + tr.dataset.id); });
  }

  // ----------------------------------------------------------------- comandă nouă (propunerea)
  async function totiFurnizorii() {
    if (furnizoriCache) return furnizoriCache;
    const toti = [];
    for (let de = 0; ; de += 200) {
      const z = await act('furnizori_lista', { limita: 200, de_la: de });
      toti.push(...z.randuri);
      if (!z.randuri.length || toti.length >= z.total) break;
    }
    furnizoriCache = toti.map(f => f.nume).filter(Boolean).sort((a, b) => a.localeCompare(b, 'ro'));
    return furnizoriCache;
  }

  async function vedereNoua(g, filtre) {
    const continut = by('continut');
    const dataD = stare.stareDatelor && stare.stareDatelor.data_d;
    continut.innerHTML = '<h2 class="titlu-pagina">Comandă nouă</h2><p class="cmd-nota">Se încarcă furnizorii…</p>';
    const furn = await totiFurnizorii();
    if (g !== generatie) return;
    const doar = filtre.doar || 'propuse';
    continut.innerHTML = `<h2 class="titlu-pagina">Comandă nouă</h2>
      <p class="cmd-nota"><a href="#/comenzi">← înapoi la comenzi</a> · Date la ${h(L().lung(dataD))}</p>
      <div class="cmd-form">
        <label>Furnizorul<br><select id="cmd-furn" class="select-cautabil"><option value="">— alege —</option>
          ${furn.map(f => `<option${filtre.furnizor === f ? ' selected' : ''}>${h(f)}</option>`).join('')}</select></label>
        <label>Marfa să ajungă de la<br><input type="date" id="cmd-de" value="${h(filtre.de || '')}"></label>
        <label>până la<br><input type="date" id="cmd-pana" value="${h(filtre.pana || '')}"></label>
        <label>Familia (opțional)<br><input type="text" id="cmd-fam" size="8" value="${h(filtre.familie || '')}"></label>
        <button type="button" id="cmd-arata">Arată propunerea</button>
      </div>
      <p class="cmd-scurtaturi">Repede, de azi: ${[2, 4, 6, 8, 12].map(s => `<button type="button" class="btn-mic" data-sapt="${s}">${s} săpt.</button>`).join(' ')}</p>
      <div id="cmd-msg"></div><div id="cmd-rez"></div>`;
    if (typeof initSelecteCautabile === 'function') initSelecteCautabile(continut);
    continut.querySelectorAll('[data-sapt]').forEach(b => {
      b.onclick = () => { const s = L().scurtatura(dataD, Number(b.dataset.sapt)); by('cmd-de').value = s.deLa; by('cmd-pana').value = s.panaLa; };
    });
    const citeste = () => ({ furnizor: by('cmd-furn').value, de: by('cmd-de').value, pana: by('cmd-pana').value,
      familie: by('cmd-fam').value.trim() });
    by('cmd-arata').onclick = () => {
      const f = citeste();
      if (!f.furnizor) return mesaj('cmd-msg', 'Alege furnizorul.');
      const v = L().verificaPerioada(dataD, f.de, f.pana);
      if (v.eroare) return mesaj('cmd-msg', v.eroare);
      const q = new URLSearchParams({ nou: '1', furnizor: f.furnizor, de: f.de, pana: f.pana });
      if (f.familie) q.set('familie', f.familie);
      mergiLa('#/comenzi?' + q);
    };
    if (!filtre.furnizor || !filtre.de || !filtre.pana) return;
    await arataPropunerea(g, filtre, doar, dataD);
  }

  function parPropunere(filtre) {
    const p = { furnizor: filtre.furnizor, perioada_de_la: filtre.de, perioada_pana_la: filtre.pana };
    if (filtre.familie) p.familie = filtre.familie;
    return p;
  }

  async function arataPropunerea(g, filtre, doar, dataD) {
    const rez = by('cmd-rez');
    const btn = by('cmd-arata');
    rez.innerHTML = '<p class="cmd-nota">Se socotește…</p>';
    btn.disabled = true;
    const deLa = Number(filtre.de_la || 0);
    let z;
    try {
      const par = Object.assign(parPropunere(filtre), { doar, limita: 200, de_la: deLa });
      if (filtre.text) par.text = filtre.text;
      z = await act('comanda_propunere', par);
    } catch (e) {
      if (g === generatie) { rez.innerHTML = ''; mesaj('cmd-msg', e.message); btn.disabled = false; }
      return;
    }
    if (g !== generatie) return;
    btn.disabled = false;
    const p = z.perioada, s = z.sumar, viitor = p.s > 0;
    const ritm = Math.round(Number(z.mers) * 100);
    const deschise = z.comenzi_deschise.length
      ? `<div class="mesaj">Ai deja comenzi deschise la acest furnizor: ${z.comenzi_deschise.map(c =>
          `<a href="#/comenzi?id=${c.id}">nr. ${c.id}</a> (${h(STARE[c.stare] || c.stare)}, ${h(L().scurt(c.cerut_de_la))}–${h(L().scurt(c.cerut_pana_la))}, ${n0(c.nr_randuri)} rânduri)`).join('; ')}</div>` : '';
    const cap = `<tr><th>Cod de bare</th><th>Denumire</th><th class="num">Anul trecut<br>aceeași perioadă</th><th class="num">Acum 2 ani</th>
      <th class="num" title="Toată firma: bonuri, facturi și avize, pe toate gestiunile. Pagina „Stoc” arată numai bonurile din magazine.">Vândut 8 săpt.*</th><th class="num">Depozit</th><th class="num" title="Tot stocul din magazine, și cel care stă nevândut.">Magazine</th><th class="num">Pe drum</th>
      <th class="num">Lipsă în<br>magazine</th>${viitor ? '<th class="num">Se vinde până atunci</th><th class="num">Rămâne</th>' : ''}
      <th class="num">Propus</th><th>De ce</th></tr>`;
    const rows = z.randuri.map(r => `<tr class="cmd-fel-${h(r.fel)}">
      <td>${h(r.cod_bare || '')}</td><td><a href="#/fisa/${encodeURIComponent(r.cod_art)}">${h(r.nume_art || r.cod_art)}</a>
        ${FEL[r.fel] ? ` <span class="cmd-semn">${h(FEL[r.fel])}</span>` : ''}${semnNv(r)}</td>
      <td class="num">${n0(r.at_w)}</td><td class="num">${n0(r.at2_w)}</td><td class="num">${n0(r.acum8)}</td>
      <td class="num">${n0(r.stoc_depozit)}</td><td class="num">${n0(r.stoc_magazine)}</td><td class="num">${n0(r.pe_drum)}</td>
      <td class="num">${n0(r.nr_lipsa)}</td>${viitor ? `<td class="num">${n0(r.pana_atunci)}</td><td class="num">${n0(r.ramas)}</td>` : ''}
      <td class="num"><strong>${n0(r.propus)}</strong></td><td class="cmd-dece">${h(L().deCe(r, p))}</td></tr>`).join('');
    rez.innerHTML = `
      <p class="cmd-perioada">Ai cerut ${h(L().lung(p.cerut_de_la))} – ${h(L().lung(p.cerut_pana_la))}. Socotit pe
        ${h(L().lung(p.de_la))} – ${h(L().lung(p.pana_la))} (${p.w} săptămâni întregi).
        Anul trecut: ${h(L().lung(p.an_trecut.de_la))} – ${h(L().lung(p.an_trecut.pana_la))}.
        ${p.acum_2_ani ? `Acum doi ani: ${h(L().lung(p.acum_2_ani.de_la))} – ${h(L().lung(p.acum_2_ani.pana_la))}.` : 'Acum doi ani: istoricul nu ajunge.'}</p>
      <p class="cmd-nota">Furnizorul merge acum la ${ritm}% față de anul trecut.${viitor
        ? ` Perioada începe peste ${p.s} săptămâni: din stocul de acum am scăzut ce se va vinde până atunci.` : ''}
        ${z.are_email ? '' : ' Furnizorul nu are încă adresă de e-mail pusă.'}</p>
      ${Number(s.buc_nevandute) > 0 ? '<p class="cmd-nota cmd-semn-nevandut">Marfa care stă nevândută într-un magazin nu a fost scăzută din necesar. Înainte să comanzi, vezi dacă poate fi mutată.</p>' : ''}
      <div class="cmd-carduri">
        <div><b>${n0(s.nr_propuse)}</b> propuse din ${n0(s.nr_produse)}</div>
        <div><b>${n0(s.buc_propuse)}</b> bucăți propuse</div>
        <div><b>${lei(s.valoare_propusa)}</b> la cost</div>
        <div><b>${n0(s.vandut_an_trecut)}</b> vândut anul trecut în perioadă</div>
        <div><b>${n0(s.vandut_acum_2_ani)}</b> acum doi ani</div>
        <div><b>${n0(s.nr_stagneaza)}</b> stagnează (nu se propun)</div>
        <div><b>${n0(s.nr_an_trecut)}</b> după anul trecut</div>
        ${Number(s.buc_nevandute) > 0 ? `<div><b>${n0(s.buc_nevandute)}</b> buc. stau nevândute în magazine, la ${n0(s.nr_nevandute)} produse (scoase din socoteală)</div>` : ''}
      </div>
      ${deschise}
      <div class="cmd-bara">
        <button type="button" id="cmd-creeaza">Fă comanda din propunere</button>
        <button type="button" id="cmd-goala" class="btn-secundar">Comandă goală</button>
        <label>Arată: <select id="cmd-doar">
          ${[['propuse', 'Propuse'], ['toate', 'Toate'], ['stagneaza', 'Stagnează'], ['an_trecut', 'După anul trecut'],
            ['nevandute', 'Cu marfă nevândută în magazine']].map(([k, v]) =>
            `<option value="${k}"${doar === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Caută: <input type="text" id="cmd-text" size="16" value="${h(filtre.text || '')}"></label>
      </div>
      <div id="cmd-msg2"></div>
      ${z.total ? `<div class="tabel-wrap"><table class="tabel cmd-tabel"><thead>${cap}</thead><tbody>${rows}</tbody></table></div>
        <p class="cmd-nota">${deLa + 1}–${deLa + z.randuri.length} din ${z.total}
          ${deLa > 0 ? '<button type="button" class="btn-mic" id="cmd-inapoi">← Înapoi</button>' : ''}
          ${deLa + z.randuri.length < z.total ? '<button type="button" class="btn-mic" id="cmd-inainte">Înainte →</button>' : ''}</p>`
        : '<p class="cmd-nota">Niciun produs de arătat.</p>'}`;
    const cu = (schimb) => {
      const q = new URLSearchParams(Object.assign({}, filtre, schimb));
      for (const [k, v] of [...q]) if (v === '' || v === undefined) q.delete(k);
      mergiLa('#/comenzi?' + q);
    };
    by('cmd-doar').onchange = () => cu({ doar: by('cmd-doar').value, de_la: '' });
    by('cmd-text').onchange = () => cu({ text: by('cmd-text').value.trim(), de_la: '' });
    if (by('cmd-inainte')) by('cmd-inainte').onclick = () => cu({ de_la: String(deLa + 200) });
    if (by('cmd-inapoi')) by('cmd-inapoi').onclick = () => cu({ de_la: String(Math.max(deLa - 200, 0)) });
    const fa = async (goala) => {
      by('cmd-creeaza').disabled = true; by('cmd-goala').disabled = true;
      mesaj('cmd-msg2', 'Se face comanda…', 'info');
      try {
        const r = await act('comanda_creeaza', Object.assign(parPropunere(filtre), goala ? { goala: true } : {}));
        mergiLa('#/comenzi?id=' + r.id);
      } catch (e) {
        mesaj('cmd-msg2', e.message);
        by('cmd-creeaza').disabled = false; by('cmd-goala').disabled = false;
      }
    };
    by('cmd-creeaza').onclick = () => fa(false);
    by('cmd-goala').onclick = () => fa(true);
  }

  // ----------------------------------------------------------------- lucrul pe comandă
  async function citesteTot(id) {
    let z = null; const randuri = [];
    for (let de = 0; ; de += 200) {
      const x = await act('comanda_citeste', { id: Number(id), limita: 200, de_la: de });
      z = z || x;
      randuri.push(...x.randuri);
      if (!x.randuri.length || randuri.length >= x.total) break;
    }
    z.randuri = randuri;
    return z;
  }

  async function salveaza(l) {
    const trimise = Object.assign({}, l.acum);      // ce se tastează cât durează salvarea rămâne nesalvat
    const sch = L().schimbari(l.salvate, trimise);
    for (const b of L().bucati(sch, 200)) {
      const r = await act('comanda_schimba', { id: l.id, revizie: l.revizie, randuri: b });
      l.revizie = r.revizie;
    }
    l.salvate = trimise;
    return l.revizie;
  }

  async function vedereComanda(g, id, mesajSus) {
    const continut = by('continut');
    continut.innerHTML = '<h2 class="titlu-pagina">Comanda nr. ' + h(id) + '</h2><p class="cmd-nota">Se încarcă…</p>';
    let z;
    try { z = await citesteTot(id); } catch (e) {
      if (g === generatie) continut.innerHTML = `<h2 class="titlu-pagina">Comanda nr. ${h(id)}</h2><div class="mesaj danger">${h(e.message)}</div>
        <p><a href="#/comenzi">← înapoi la comenzi</a></p>`;
      return;
    }
    if (g !== generatie) return;
    const c = z.comanda, p = c.perioada;
    const aMea = c.a_mea || stare.dreptComenzi.admin;
    const editabila = c.stare === 'ciorna' && aMea;
    const salvate = {};
    z.randuri.forEach(r => { salvate[r.cod_art] = r.cantitate; });
    lucru = { id: c.id, revizie: c.revizie, salvate, acum: Object.assign({}, salvate), editabila, randuri: z.randuri };
    window.addEventListener('beforeunload', laInchidere);
    const viitor = p.incepe_peste > 0;
    const perioada = { s: p.incepe_peste, w: p.saptamani };
    const unRand = r => `<tr data-cod="${h(r.cod_art)}">
      <td>${h(r.cod_bare || '')}</td><td><span class="cmd-nume" title="Stocul pe gestiuni">${h(r.denumire || r.cod_art)}</span>
        ${r.de_mana ? ' <span class="cmd-semn">adăugat de mână</span>' : ''}${r.alt_furnizor ? ' <span class="cmd-semn">alt furnizor</span>' : ''}
        ${r.fel === 'an_trecut' ? ' <span class="cmd-semn">după anul trecut</span>' : ''}${semnNv(r)}</td>
      <td class="num">${n0(r.at_w)}</td><td class="num">${n0(r.at2_w)}</td><td class="num">${n0(r.acum8)}</td>
      <td class="num">${n0(r.stoc_depozit)}</td><td class="num">${n0(r.stoc_magazine)}</td><td class="num">${n0(r.pe_drum)}</td>
      ${viitor ? `<td class="num">${n0(r.pana_atunci)}</td><td class="num">${n0(r.ramas)}</td>` : ''}
      <td class="num">${n0(r.propus)}</td>
      <td class="num">${editabila ? `<input type="text" inputmode="numeric" class="cmd-cant${lucru.acum[r.cod_art] !== r.propus ? ' cmd-schimbat' : ''}" size="6" value="${h(lucru.acum[r.cod_art])}">` : n0(r.cantitate)}</td>
      <td class="cmd-dece">${h(L().deCe(r, perioada))}</td></tr>`;
    const em = c.email ? ` · ${h(STARE_EMAIL[c.email.stare] || c.email.stare)}` : '';
    const btn = (id2, t, sec) => `<button type="button" id="${id2}"${sec ? ' class="btn-secundar"' : ''}>${t}</button>`;
    let butoane = '';
    if (aMea && c.stare === 'ciorna') butoane = btn('cmd-salveaza', 'Salvează') + ' <span id="cmd-nesalvat" class="cmd-semn" style="display:none">schimbări nesalvate</span> '
      + btn('cmd-finalizeaza', 'Finalizează') + btn('cmd-anuleaza', 'Renunță la comandă', true);
    if (c.stare === 'finala' || c.stare === 'trimisa') butoane += btn('cmd-xlsx', 'Descarcă Excel pentru furnizor');
    butoane += btn('cmd-csv', 'Descarcă foaia de lucru', true);
    if (aMea && c.stare === 'finala') butoane += btn('cmd-email', 'Pregătește e-mailul', true) + btn('cmd-trimisa', 'Am trimis-o')
      + btn('cmd-redeschide', 'Redeschide', true) + btn('cmd-anuleaza', 'Renunță', true);
    continut.innerHTML = `<h2 class="titlu-pagina">Comanda nr. ${c.id} — ${h(c.furnizor)}</h2>
      <p class="cmd-nota"><a href="#/comenzi">← înapoi la comenzi</a></p>
      <div class="cmd-cap">
        <div><span class="cmd-stare cmd-stare-${h(c.stare)}">${h(STARE[c.stare] || c.stare)}</span>${em}</div>
        <div>Perioada cerută: ${h(L().lung(p.cerut_de_la))} – ${h(L().lung(p.cerut_pana_la))}; socotit pe ${h(L().lung(p.de_la))} – ${h(L().lung(p.pana_la))}</div>
        <div>Făcută de ${h(c.creat_de_nume)}${c.a_mea ? ' (eu)' : ''}, ${h(fmtDataOra(c.creat_la))}${c.prin === 'agent' ? ' (prin agent)' : ''}
          ${c.trimis_la ? ` · trimisă ${h(fmtDataOra(c.trimis_la))}` : ''} · date la ${h(L().lung(c.data_d))}</div>
        <div>${c.are_email ? 'Furnizorul are adresă de e-mail.' : 'Furnizorul nu are încă adresă de e-mail.'}</div>
        ${c.nota ? `<div>Notă: ${h(c.nota)}</div>` : ''}
      </div>
      <div id="cmd-tot" class="cmd-carduri"></div>
      <div class="cmd-bara">${butoane}</div>
      <div id="cmd-intreb"></div><div id="cmd-msg">${mesajSus ? `<div class="mesaj info">${h(mesajSus)}</div>` : ''}</div>
      ${editabila ? `<div class="cmd-bara"><label>Adaugă un produs: <input type="text" id="cmd-adauga" size="22" placeholder="cod, cod de bare sau nume"></label>
        <button type="button" id="cmd-cauta" class="btn-mic">Caută</button></div><div id="cmd-gasite"></div>` : ''}
      <div class="cmd-bara"><label>Caută în rânduri: <input type="text" id="cmd-filtru" size="18"></label></div>
      <div class="tabel-wrap"><table class="tabel cmd-tabel"><thead><tr><th>Cod de bare</th><th>Denumire</th>
        <th class="num">Anul trecut<br>aceeași perioadă</th><th class="num">Acum 2 ani</th><th class="num" title="Toată firma: bonuri, facturi și avize, pe toate gestiunile. Pagina „Stoc” arată numai bonurile din magazine.">Vândut 8 săpt.*</th>
        <th class="num">Depozit</th><th class="num" title="Tot stocul din magazine, și cel care stă nevândut.">Magazine</th><th class="num">Pe drum</th>
        ${viitor ? '<th class="num">Se vinde până atunci</th><th class="num">Rămâne</th>' : ''}
        <th class="num">Propus</th><th class="num">Cantitate</th><th>De ce</th></tr></thead>
        <tbody id="cmd-rows">${z.randuri.map(unRand).join('')}</tbody></table></div>`;

    const totaluri = () => {
      const rr = lucru ? lucru.randuri.filter(r => (lucru.acum[r.cod_art] || 0) > 0).map(r => Object.assign({}, r, { cantitate: lucru.acum[r.cod_art] })) : z.randuri;
      const t = L().totaluri(rr);
      by('cmd-tot').innerHTML = `<div><b>${n0(t.nr)}</b> ${Number(t.nr) === 1 ? 'rând' : 'rânduri'}</div><div><b>${n0(t.bucati)}</b> bucăți</div>
        <div><b>${lei(t.valoare)}</b> la cost</div>${t.faraCodBare ? `<div><b>${t.faraCodBare}</b> ${t.faraCodBare === 1 ? 'rând' : 'rânduri'} fără cod de bare</div>` : ''}`;
      if (by('cmd-nesalvat')) by('cmd-nesalvat').style.display = nesalvate() ? '' : 'none';
    };
    totaluri();

    // Clic pe denumire: stocul pe gestiuni, chiar sub rând (fără să plecăm de pe comandă).
    by('cmd-rows').addEventListener('click', async e => {
      const el = e.target.closest('.cmd-nume'); if (!el) return;
      const tr = el.closest('tr');
      const urm = tr.nextElementSibling;
      if (urm && urm.classList.contains('cmd-gest')) { urm.remove(); return; }
      const rand = document.createElement('tr');
      rand.className = 'cmd-gest';
      rand.innerHTML = `<td colspan="${tr.children.length}">Se încarcă…</td>`;
      tr.after(rand);
      try {
        const x = await act('stoc_produs', { cod: tr.dataset.cod });
        const pr = x.gasit && x.produse.find(q => q.cod_art === tr.dataset.cod);
        const gs = pr ? pr.gestiuni.filter(q => Number(q.stoc) || Number(q.pe_drum) || Number(q.v_total_8w)) : [];
        rand.firstElementChild.innerHTML = gs.length ? gs.map(q => `<span class="cmd-g">${h(q.nume_depozit || q.cod_depozit)}: <b>${n0(q.stoc)}</b>`
          + `${Number(q.pe_drum) ? ` (+${n0(q.pe_drum)} pe drum)` : ''}, vândut 8 săpt. ${n0(q.v_total_8w)}</span>`).join(' · ')
          : 'Nicio gestiune nu are stoc sau vânzări.';
      } catch (er) { rand.firstElementChild.textContent = er.message; }
    });
    by('cmd-filtru').oninput = () => {
      const t = by('cmd-filtru').value.trim().toLowerCase();
      by('cmd-rows').querySelectorAll('tr.cmd-gest').forEach(tr => tr.remove());
      by('cmd-rows').querySelectorAll('tr').forEach(tr => { tr.style.display = !t || tr.textContent.toLowerCase().includes(t) ? '' : 'none'; });
    };
    if (editabila) {
      by('cmd-rows').addEventListener('input', e => {
        const inp = e.target.closest('.cmd-cant'); if (!inp) return;
        const cod = inp.closest('tr').dataset.cod;
        const q = L().citesteCantitate(inp.value);
        inp.classList.toggle('cmd-gresit', q === null);
        if (q === null) return;
        if (q === 0) delete lucru.acum[cod]; else lucru.acum[cod] = q;
        inp.classList.toggle('cmd-schimbat', q !== (lucru.randuri.find(r => r.cod_art === cod) || {}).propus);
        totaluri();
      });
      by('cmd-cauta').onclick = async () => {
        const t = by('cmd-adauga').value.trim();
        if (t.length < 2) return mesaj('cmd-msg', 'Scrie cel puțin 2 semne.');
        try {
          const x = await act('comanda_propunere', { furnizor: c.furnizor, perioada_de_la: p.cerut_de_la, perioada_pana_la: p.cerut_pana_la,
            text: t, doar: 'toate', limita: 20 });
          const deja = new Set(lucru.randuri.map(r => r.cod_art));
          by('cmd-gasite').innerHTML = x.randuri.length ? `<table class="tabel"><thead><tr><th>Cod de bare</th><th>Denumire</th>
            <th class="num">Anul trecut</th><th class="num" title="Toată firma: bonuri, facturi și avize, pe toate gestiunile. Pagina „Stoc” arată numai bonurile din magazine.">Vândut 8 săpt.*</th><th class="num">Depozit</th><th class="num" title="Tot stocul din magazine, și cel care stă nevândut.">Magazine</th>
            <th class="num">Propus</th><th></th></tr></thead><tbody>${x.randuri.map(r => `<tr>
            <td>${h(r.cod_bare || '')}</td><td>${h(r.nume_art)}${deja.has(r.cod_art) ? ' <span class="cmd-semn">e deja în comandă</span>' : ''}${semnNv(r)}</td>
            <td class="num">${n0(r.at_w)}</td><td class="num">${n0(r.acum8)}</td><td class="num">${n0(r.stoc_depozit)}</td>
            <td class="num">${n0(r.stoc_magazine)}</td><td class="num">${n0(r.propus)}</td>
            <td><input type="text" inputmode="numeric" size="5" class="cmd-q-nou" placeholder="buc."> <button type="button" class="btn-mic cmd-pune" data-cod="${h(r.cod_art)}">Pune</button></td></tr>`).join('')}</tbody></table>`
            : '<p class="cmd-nota">Nu am găsit nimic.</p>';
        } catch (e) { mesaj('cmd-msg', e.message); }
      };
      by('cmd-gasite').addEventListener('click', async e => {
        const b = e.target.closest('.cmd-pune'); if (!b) return;
        const q = L().citesteCantitate(b.closest('tr').querySelector('.cmd-q-nou').value);
        if (!q) return mesaj('cmd-msg', 'Scrie cantitatea (un număr întreg mai mare ca 0).');
        b.disabled = true;
        try {
          await salveaza(lucru);
          const r = await act('comanda_schimba', { id: lucru.id, revizie: lucru.revizie, randuri: [{ cod: b.dataset.cod, cantitate: q }] });
          lucru.revizie = r.revizie; lucru = null;
          if (g === generatie) vedereComanda(++generatie, id, 'Produs adăugat.');
        } catch (er) { mesaj('cmd-msg', er.message); b.disabled = false; }
      });
    }

    const intreaba = (text, laDa) => {
      by('cmd-intreb').innerHTML = `<div class="mesaj">${h(text)} <button type="button" id="cmd-da" class="btn-mic">Da</button>
        <button type="button" id="cmd-nu" class="btn-mic">Nu</button></div>`;
      by('cmd-nu').onclick = () => { by('cmd-intreb').innerHTML = ''; };
      by('cmd-da').onclick = async () => { by('cmd-intreb').innerHTML = ''; await laDa(); };
    };
    const faSi = async (fn, mesajOk) => {
      continut.querySelectorAll('.cmd-bara button, .cmd-cant').forEach(b => { b.disabled = true; });   // cât se salvează nu se tastează
      try {
        await fn();
        lucru = null;
        if (g === generatie) vedereComanda(++generatie, id, mesajOk);
      } catch (e) {
        mesaj('cmd-msg', /schimbata intre timp/.test(e.message) ? 'Comanda a fost schimbată între timp de altcineva — o încarc din nou.' : e.message);
        continut.querySelectorAll('.cmd-bara button, .cmd-cant').forEach(b => { b.disabled = false; });
        if (/schimbata intre timp/.test(e.message)) { lucru = null; setTimeout(() => { if (g === generatie) vedereComanda(++generatie, id); }, 1500); }
      }
    };
    const stareNoua = (s) => act('comanda_stare_pune', { id: c.id, revizie: lucru.revizie, stare: s });
    if (by('cmd-salveaza')) by('cmd-salveaza').onclick = () => faSi(() => salveaza(lucru), 'Salvat.');
    if (by('cmd-finalizeaza')) by('cmd-finalizeaza').onclick = () => {
      const fara = L().totaluri(lucru.randuri.filter(r => lucru.acum[r.cod_art] > 0)).faraCodBare;
      const fa = () => faSi(async () => { await salveaza(lucru); await stareNoua('finala'); }, 'Comanda e finală. Descarcă Excelul pentru furnizor.');
      if (fara) intreaba(`${fara === 1 ? 'Un rând nu are' : fara + ' rânduri nu au'} cod de bare. Finalizezi totuși?`, fa); else fa();
    };
    if (by('cmd-anuleaza')) by('cmd-anuleaza').onclick = () => intreaba('Renunți la comandă? Nu se mai poate folosi după aceea.',
      () => faSi(() => act('comanda_anuleaza', { id: c.id, revizie: lucru.revizie }), 'Comanda a fost anulată.'));
    if (by('cmd-redeschide')) by('cmd-redeschide').onclick = () => faSi(() => stareNoua('ciorna'), 'Comanda e din nou ciornă.');
    if (by('cmd-trimisa')) by('cmd-trimisa').onclick = () => intreaba('Ai trimis comanda furnizorului?',
      () => faSi(() => stareNoua('trimisa'), 'Comanda e trimisă.'));
    if (by('cmd-email')) by('cmd-email').onclick = async () => {
      try { await act('comanda_email_pregateste', { id: c.id }); lucru = null; if (g === generatie) vedereComanda(++generatie, id, 'E-mailul e pregătit; așteaptă aprobarea unui administrator.'); }
      catch (e) { mesaj('cmd-msg', e.message, /adresa/.test(e.message) ? 'info' : 'danger'); }
    };
    if (by('cmd-xlsx')) by('cmd-xlsx').onclick = async () => {
      try {
        const T = await incarcaInventarTeam();
        const oct = T.construiesteXlsxFoi(L().foiComanda(c, z.randuri));
        descarcaFisier(L().numeFisier({ id: c.id, furnizor: c.furnizor, data: (c.finalizat_la || c.creat_la || '').slice(0, 10) }),
          new Blob([oct], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      } catch (e) { mesaj('cmd-msg', e.message); }
    };
    by('cmd-csv').onclick = () => {
      const f = L().foaieLucru(z.randuri, perioada);
      descarcaCsv('Comanda ' + c.id + ' - foaie de lucru', f.coloane.map((t, i) => ({ titlu: t, val: r => r[i] })), f.randuri);
    };
  }

  window.ComenziPagina = { pagina, opreste };
})();
