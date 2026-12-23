// Pagina „Comenzi la furnizori” (PLAN.md, secțiunea CM, pașii CM-8 … CM-10, CM-32 … CM-33).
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
    await incarcaScript('comenzi/comenzi-logica.js?v=20261223a', 'ComenziLogica');
    if (g !== generatie) return;
    // CM-58 (K100): analiza furnizorului = o vedere a acestei rute, cu fișierele ei, încărcate numai acum
    if (filtre.analiza) {
      await incarcaScript('comenzi/analiza-logica.js?v=20261223a', 'AnalizaLogica');
      await incarcaScript('comenzi/analiza.js?v=20261223a', 'ComenziAnaliza');
      if (g !== generatie) return;
      return window.ComenziAnaliza.pagina(filtre, { act, totiFurnizorii, mesaj, mergiLa, esteActual: () => g === generatie,
        zileStgTinute, tineZileStg });
    }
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
        <td>${h(c.creat_de_nume)}</td><td>${h(fmtDataOra(c.creat_la))}</td>
        <td class="num">${n0(c.nr_randuri)}</td><td class="num">${n0(c.bucati)}</td><td class="num">${lei(c.valoare)}</td></tr>`).join('');
    continut.innerHTML = `<h2 class="titlu-pagina">Comenzi la furnizori</h2>
      <div class="cmd-bara">
        <button type="button" id="cmd-nou">Comandă nouă</button>
        <button type="button" id="cmd-analiza" class="btn-secundar cmd-analiza-btn">Analiza unui furnizor</button>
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
    by('cmd-analiza').onclick = () => mergiLa('#/comenzi?analiza=1');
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

  // ----------------------------------------------------------------- tabelul pe magazine (CM-32, CM-33, CM-45)
  // randuri: din comanda_propunere (socoteala 2) sau din poza rândurilor unei comenzi noi.
  // opt = { cuComand, cuMagazine, zileA, zileB, trecut: {de_la, pana_la}, editabila, acum: {cod: q}, nuIn: Set de coduri care nu sunt în comandă }
  // K79: STOC ACUM și VÂNDUT ÎN PERIOADĂ au aceleași 8 coloane (Depozit, Showroom, cele 6 magazine); cu magazinele ascunse rămân cele două „Depozit”.
  // Eugen, 20.12: în pagină numele întregi ale locurilor (nu prescurtările) — vin din bază (ar_cmd_locuri_nume)
  const cuNume = locuri => (locuri || []).map(l => Object.assign({}, l, { scurt: l.nume || l.scurt }));
  function tabelMagazine(randuri, locuri, opt) {
    const loc = cuNume(locuri);
    const mg = !!opt.cuMagazine;
    const nl = mg ? loc.length : 0;
    const tr = opt.trecut || {};
    const perTxt = tr.de_la && tr.pana_la ? ` (${h(L().scurt(tr.de_la))} – ${h(L().scurt(tr.pana_la))})` : '';
    const cap = `<tr><th rowspan="2" class="cmd-c-cod">Cod</th><th rowspan="2" class="cmd-c-den">Denumire</th>`
      + `<th colspan="${nl + 1}" class="cmd-grup">${mg ? 'STOC ACUM' : 'STOC'}</th><th colspan="${nl + 1}" class="cmd-grup">${mg ? 'VÂNDUT ÎN PERIOADĂ' + perTxt : 'VÂNDUT'}</th>`
      + `<th rowspan="2" class="cmd-grup">Pe drum</th><th rowspan="2">Propus</th>${opt.cuComand ? `<th rowspan="2">Comand</th>` : ''}</tr>`
      + `<tr><th class="cmd-grup cmd-dep">Depozit</th>${mg ? loc.map(l => `<th>${h(l.scurt)}</th>`).join('') : ''}`
      + `<th class="cmd-grup cmd-dep">Depozit</th>${mg ? loc.map(l => `<th>${h(l.scurt)}</th>`).join('') : ''}</tr>`;
    const subSemn = z => [z.semn, z.sub].filter(Boolean).join(' ');
    // Eugen, 20.12: pe stocul roșu și galben — și data ultimei vânzări din acel loc
    // depozitul: vânzarea en gros și ultima ieșire spre magazine (Eugen, 20.12)
    const ultimaVzDep = r => !('ultima_vz_depozit' in r) ? ''
      : (r.ultima_vz_depozit ? ' · ultima vânzare en gros ' + L().lung(String(r.ultima_vz_depozit).slice(0, 10)) : ' · nicio vânzare en gros (din aprilie 2024)')
        + (r.ultima_iesire_depozit ? ' · ultimul transfer din depozit ' + L().lung(String(r.ultima_iesire_depozit).slice(0, 10))
          : ('ultima_iesire_depozit' in r ? ' · niciun transfer din depozit (din aprilie 2024)' : ''));
    // Eugen, 20.12 seara: la marfa care stagnează — ultima intrare în magazin și ultima vânzare (regula: de la ultima intrare, nimic vândut)
    // (comenzile salvate înainte de regula nouă n-au cheia ultima_intrare: atunci nu scriem nimic despre intrare)
    // 23.12 (CM-50): textul stă în logică (testat); cu marfa_din = regula cu zilele alese (opt.zileStg)
    const textStagnare = (scurt, m, u, are) => L().textStagnare(scurt, m, opt.zileStg, u, are);
    const ultimaVz = (d, are) => are === false ? '' : d ? ' · ultima vânzare ' + L().lung(String(d).slice(0, 10)) : ' · n-a vândut niciodată produsul (din aprilie 2024)';

    const unRand = r => {
      const mag = Array.isArray(r.magazine) ? r.magazine : [];
      const dep = r.depozit && typeof r.depozit === 'object' ? r.depozit : null;
      const pe = cod => mag.find(m => String(m.loc) === String(cod)) || {};
      const stoc = l => {
        const m = pe(l.loc), s = Number(m.stoc) || 0;
        // n-a avut niciodată produsul (și nu are stoc): „—” pe albastru, ca să nu semene cu „are stoc”
        if (m.date === 'nu_tine' && s === 0) return `<td class="cmd-nicio" title="${h(l.scurt + ' n-a avut niciodată produsul (din aprilie 2024)')}">—</td>`;
        // comenzile salvate înainte de regula nouă (20.12 seara) au „stagnează” după regula veche și n-au ultima_intrare: nu le colorăm
        const stg = m.stagneaza && 'ultima_intrare' in m;
        const cls = [s <= 0 && m.date && m.date !== 'nu_tine' ? 'cmd-rosu' : '', stg ? 'cmd-galben' : ''].filter(Boolean).join(' ');
        const uv = r.ultima_vz_loc && r.ultima_vz_loc[String(l.loc)];
        const t = stg ? textStagnare(l.scurt, m, uv, !!r.ultima_vz_loc)
          : cls ? `${l.scurt} nu are stoc` + ultimaVz(uv, !!r.ultima_vz_loc) : '';
        return `<td${cls ? ` class="${cls}"` : ''}${t ? ` title="${h(t)}"` : ''}>${n0(s)}</td>`;
      };
      const vandut = l => {
        const m = pe(l.loc);
        const z = L().semnZile(Object.assign({ scurt: l.scurt }, m), opt.zileA, loc);
        if (m.date === 'nu_tine') return `<td title="${h(z.titlu)}"><span class="cmd-zf">niciodată</span></td>`;
        return `<td title="${h(z.titlu)}">${n0(m.vandut)}<div class="cmd-zf">${h(subSemn(z))}</div></td>`;
      };
      // K79, K86: vânzarea depozitului (facturi și avize), cu „!” la factura mare
      const vandutDep = () => {
        if (!dep) return '<td class="cmd-grup cmd-dep"></td>';
        const z = L().semnZile(Object.assign({ scurt: 'Depozitul' }, dep), opt.zileA, loc);
        if (dep.date === 'nu_tine') return `<td class="cmd-grup cmd-dep" title="${h(z.titlu)}"><span class="cmd-zf">niciodată</span></td>`;
        // fără vânzări en gros, propoziția spune deja tot (Eugen, 20.12)
        let titlu = z.titlu;
        const mare = !!dep.factura_mare;
        if (mare) {
          titlu = `Comandă en gros mare: ${n0(dep.zi_mare)} din ${n0(dep.vandut)} buc. s-au vândut într-o singură zi. `
            + (dep.zi_mare_inclusa === false ? `NU e în propus. Dacă clientul comandă din nou, propus ar fi ${n0(dep.propus_altfel)}.` : `E în propus. Dacă nu se repetă, propus ar fi ${n0(dep.propus_altfel)}.`);
        }
        return `<td class="cmd-grup cmd-dep${mare ? ' cmd-mare' : ''}" title="${h(titlu)}">${n0(dep.vandut)}${mare ? ' <b>!</b>' : ''}<div class="cmd-zf">${h(subSemn(z))}</div></td>`;
      };
      const fd = Number(r.fara_date) || 0;
      // Eugen, 20.12: fără coloana Necesar; „?” și locurile fără marfă / care n-au avut niciodată produsul stau pe Propus
      const info = L().infoPropus(r, loc, opt.zileA).join('\n');
      const nuIn = opt.nuIn && opt.nuIn.has(r.cod_art);
      const q = opt.acum ? opt.acum[r.cod_art] : r.cantitate;
      const semne = (r.de_mana ? ' <span class="cmd-semn">adăugat de mână</span>' : '')
        + (r.alt_furnizor ? ' <span class="cmd-semn">alt furnizor</span>' : '')
        + (nuIn ? ' <span class="cmd-semn">nu e în comandă</span>' : '')
        + L().mesajeRand(r, loc).map(t => `<div class="cmd-semn cmd-semn-rand">${h(t)}</div>`).join('');
      return `<tr class="cmd-rand" data-cod="${h(r.cod_art)}">
        <td class="cmd-c-cod" title="cod intern ${h(r.cod_art)}">${h(r.cod_bare || r.cod_art)}</td>
        <td class="cmd-c-den"><a href="#/fisa/${encodeURIComponent(r.cod_art)}">${h(r.nume_art || r.denumire || r.cod_art)}</a>${semne}</td>
        ${(Number(r.stoc_depozit) || 0) <= 0 && r.depozit && r.depozit.date === 'nu_tine'
            ? '<td class="cmd-grup cmd-dep cmd-nicio" title="Depozitul n-a avut niciodată produsul (din aprilie 2024)">—</td>'
            : `<td class="cmd-grup cmd-dep${(Number(r.stoc_depozit) || 0) <= 0 ? ' cmd-rosu" title="Depozitul nu are stoc' + h(ultimaVzDep(r)) : ''}">${n0(r.stoc_depozit)}</td>`}${mg ? loc.map(stoc).join('') : ''}
        ${vandutDep()}${mg ? loc.map(vandut).join('') : ''}
        <td class="cmd-grup">${n0(r.pe_drum)}</td><td${info ? ` title="${h(info)}"` : ''}><strong>${n0(r.propus)}</strong>${fd ? ' ?' : ''}</td>
        ${opt.cuComand ? `<td>${opt.editabila
          ? `<input type="text" inputmode="numeric" class="cmd-cant${(q || 0) !== (nuIn ? 0 : r.propus) ? ' cmd-schimbat' : ''}" size="6" value="${q ? h(q) : ''}">`
          : n0(q)}</td>` : ''}</tr>`;
    };
    // K49: oglinda formulei; pe ecran rămân cifrele bazei
    let dif = 0;
    randuri.forEach(r => {
      if (!Array.isArray(r.magazine) || !r.magazine.length || !(opt.zileA >= 7)) return;
      try {
        const d = r.depozit && typeof r.depozit === 'object' ? r.depozit : null;
        const x = L().socoteste(r.magazine.map(m => ({ loc: m.loc, stoc: m.stoc, pe_drum: m.pe_drum, vandut: m.vandut, zile: m.zile,
          tine: m.date === 'putine' })), opt.zileA, opt.zileB, r.stoc_depozit, r.pe_drum,
          d ? { vandut: d.vandut, zile: d.zile, tine: d.date !== 'nu_tine', zi_mare: d.zi_mare, zile_vanzare: d.zile_vanzare,
            zi_mare_inclusa: d.zi_mare_inclusa } : null);
        if (x.propus !== Number(r.propus)) dif++;
      } catch (e) { dif++; }
    });
    if (dif) console.error('[comenzi] K49: la ' + dif + ' rânduri socoteala paginii diferă de a bazei');
    return `<div class="cmd-mag-wrap"><table class="cmd-mag${mg ? '' : ' cmd-mag-scurt'}"><thead>${cap}</thead>
      <tbody class="cmd-rows">${randuri.map(unRand).join('')}</tbody></table></div>
      ${dif ? `<p class="cmd-nota cmd-semn-nevandut">La ${dif} ${dif === 1 ? 'rând' : 'rânduri'} socoteala paginii diferă de a bazei — spune unui administrator.</p>` : ''}`;
  }

  // Click pe rând (nu pe legătură / căsuță): explicația magazin cu magazin, chiar dedesubt; al doilea click o închide.
  function legaExplicatii(tbody, dupaCod, locuri, zileA, zileB) {
    tbody.addEventListener('click', e => {
      if (e.target.closest('a, input, button')) return;
      const tr = e.target.closest('tr.cmd-rand'); if (!tr) return;
      const urm = tr.nextElementSibling;
      if (urm && urm.classList.contains('cmd-explica')) { urm.remove(); return; }
      const r = dupaCod.get(tr.dataset.cod); if (!r) return;
      const rand = document.createElement('tr');
      rand.className = 'cmd-explica';
      const td = document.createElement('td');
      td.colSpan = tr.children.length;
      const ul = document.createElement('ul');
      const linii = L().explicaRand(r, cuNume(locuri), zileA, zileB);
      (linii.length ? linii : ['Nu am cifrele pe magazine pentru acest rând.']).forEach(t => {
        const li = document.createElement('li'); li.textContent = t; ul.appendChild(li);
      });
      td.appendChild(ul); rand.appendChild(td); tr.after(rand);
    });
  }

  const magazineVizibile = () => { try { return localStorage.getItem('cmd-magazine') !== '0'; } catch (e) { return true; } };
  const tineMagazine = v => { try { localStorage.setItem('cmd-magazine', v ? '1' : '0'); } catch (e) { /* nimic */ } };
  // CM-58 (K94): zilele pentru „stagnează” se țin minte pe calculatorul omului
  const zileStgTinute = () => {
    let v = null; try { v = localStorage.getItem('cmd-zile-stagnare'); } catch (e) { /* nimic */ }
    const z = L().citesteZile(v, L().ZILE_STG_MIN, L().ZILE_STG_MAX, 'stagnare');
    return z.zile || L().ZILE_STG_IMPLICIT;
  };
  const tineZileStg = n => { try { localStorage.setItem('cmd-zile-stagnare', String(n)); } catch (e) { /* nimic */ } };
  const zileStgDin = filtre => {
    const z = filtre && filtre.stg ? L().citesteZile(filtre.stg, L().ZILE_STG_MIN, L().ZILE_STG_MAX, 'stagnare') : {};
    return z.zile || zileStgTinute();
  };
  const adresaAnaliza = (furnizor, stg) => {
    const q = new URLSearchParams({ analiza: '1' });
    if (furnizor) q.set('furnizor', furnizor);
    if (stg) q.set('stg', String(stg));
    return '#/comenzi?' + q;
  };

  async function descarcaNecesar(cap, randuri, locuri) {
    const T = await incarcaInventarTeam();
    const oct = T.construiesteXlsxFoi(L().foaieNecesar(cap, randuri, locuri));
    descarcaFisier(L().numeFisierNecesar(cap), new Blob([oct], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  }

  // ----------------------------------------------------------------- comandă nouă (necesarul pe magazine, CM-32)
  async function vedereNoua(g, filtre) {
    const continut = by('continut');
    const dataD = stare.stareDatelor && stare.stareDatelor.data_d;
    continut.innerHTML = '<h2 class="titlu-pagina">Comandă nouă</h2><p class="cmd-nota">Se încarcă furnizorii…</p>';
    const furn = await totiFurnizorii();
    if (g !== generatie) return;
    continut.innerHTML = `<h2 class="titlu-pagina">Comandă nouă</h2>
      <p class="cmd-nota"><a href="#/comenzi">← înapoi la comenzi</a> · Date la ${h(L().lung(dataD))}</p>
      <div class="cmd-form">
        <label>Furnizorul<br><select id="cmd-furn" class="select-cautabil"><option value="">— alege —</option>
          ${furn.map(f => `<option${filtre.furnizor === f ? ' selected' : ''}>${h(f)}</option>`).join('')}</select></label>
        <label>Familia (opțional)<br><input type="text" id="cmd-fam" size="8" value="${h(filtre.familie || '')}"></label>
        <div><br><button type="button" id="cmd-analiza" class="btn-secundar cmd-analiza-btn">Analiza furnizorului</button></div>
      </div>
      <div class="cmd-perioade">
        <fieldset class="cmd-per"><legend>Mă uit la vânzările din</legend>
          <label>de la<br><input type="date" id="cmd-ade" value="${h(filtre.ade || '')}"></label>
          <label>până la<br><input type="date" id="cmd-apana" value="${h(filtre.apana || '')}"></label>
          <div class="cmd-scurtaturi">${[2, 4, 8, 12].map(s => `<button type="button" class="btn-mic" data-trecut="${s}">${s} săpt.</button>`).join(' ')}
            <button type="button" class="btn-mic" id="cmd-an-trecut">Aceeași perioadă anul trecut</button></div>
        </fieldset>
        <fieldset class="cmd-per"><legend>Comand pentru</legend>
          <label>de la<br><input type="date" id="cmd-de" value="${h(filtre.de || '')}"></label>
          <label>până la<br><input type="date" id="cmd-pana" value="${h(filtre.pana || '')}"></label>
          <div class="cmd-scurtaturi">${[2, 4, 6, 8, 12].map(s => `<button type="button" class="btn-mic" data-sapt="${s}">${s} săpt.</button>`).join(' ')} de azi</div>
        </fieldset>
        <div class="cmd-zile"><label>Stagnează dacă nu s-a vândut nimic în ultimele
          <input type="text" inputmode="numeric" id="cmd-stg" size="4" value="${h(String(zileStgDin(filtre)))}"> zile</label>
          <div class="cmd-nota">minim 30; marfa sosită în aceste zile nu e socotită stagnantă</div></div>
        <div><button type="button" id="cmd-arata">Arată propunerea</button></div>
      </div>
      <div id="cmd-msg"></div><div id="cmd-rez"></div>`;
    if (typeof initSelecteCautabile === 'function') initSelecteCautabile(continut);
    continut.querySelectorAll('[data-sapt]').forEach(b => {
      b.onclick = () => { const s = L().scurtatura(dataD, Number(b.dataset.sapt)); by('cmd-de').value = s.deLa; by('cmd-pana').value = s.panaLa; };
    });
    continut.querySelectorAll('[data-trecut]').forEach(b => {
      b.onclick = () => { const s = L().scurtaturaTrecut(dataD, Number(b.dataset.trecut)); by('cmd-ade').value = s.deLa; by('cmd-apana').value = s.panaLa; };
    });
    by('cmd-an-trecut').onclick = () => {
      if (!by('cmd-de').value || !by('cmd-pana').value) return mesaj('cmd-msg', 'Alege întâi perioada pentru care comanzi.');
      mesaj('cmd-msg', '');
      const s = L().anulTrecut(by('cmd-de').value, by('cmd-pana').value);
      by('cmd-ade').value = s.deLa; by('cmd-apana').value = s.panaLa;
    };
    by('cmd-analiza').onclick = () => {
      if (!by('cmd-furn').value) return mesaj('cmd-msg', 'Alege furnizorul.');
      const zs = L().citesteZile(by('cmd-stg').value, L().ZILE_STG_MIN, L().ZILE_STG_MAX, 'stagnare');
      mergiLa(adresaAnaliza(by('cmd-furn').value, zs.zile || ''));
    };
    by('cmd-arata').onclick = () => {
      const f = { furnizor: by('cmd-furn').value, ade: by('cmd-ade').value, apana: by('cmd-apana').value,
        de: by('cmd-de').value, pana: by('cmd-pana').value, familie: by('cmd-fam').value.trim() };
      if (!f.furnizor) return mesaj('cmd-msg', 'Alege furnizorul.');
      const v = L().verificaPerioade(dataD, f.ade, f.apana, f.de, f.pana);
      if (v.eroare) return mesaj('cmd-msg', v.eroare);
      const zs = L().citesteZile(by('cmd-stg').value, L().ZILE_STG_MIN, L().ZILE_STG_MAX, 'stagnare');
      if (zs.eroare) return mesaj('cmd-msg', zs.eroare);
      tineZileStg(zs.zile);
      const q = new URLSearchParams({ nou: '1', furnizor: f.furnizor, ade: f.ade, apana: f.apana, de: f.de, pana: f.pana, stg: String(zs.zile) });
      if (f.familie) q.set('familie', f.familie);
      mergiLa('#/comenzi?' + q);
    };
    if (!filtre.furnizor || !filtre.ade || !filtre.apana || !filtre.de || !filtre.pana) return;
    await arataPropunerea(g, filtre);
  }

  function parPropunere(filtre) {
    const p = { furnizor: filtre.furnizor, trecut_de_la: filtre.ade, trecut_pana_la: filtre.apana,
      perioada_de_la: filtre.de, perioada_pana_la: filtre.pana, zile_stagnare: zileStgDin(filtre) };
    if (filtre.familie) p.familie = filtre.familie;
    return p;
  }

  async function arataPropunerea(g, filtre) {
    const rez = by('cmd-rez');
    const btn = by('cmd-arata');
    const doar = filtre.doar || 'propuse', ordine = filtre.ordine || 'propus';
    rez.innerHTML = '<p class="cmd-nota">Se socotește…</p>';
    btn.disabled = true;
    const deLa = Number(filtre.de_la || 0);
    const parCu = (extra) => {
      const par = Object.assign(parPropunere(filtre), { doar, ordine, limita: 200 }, extra);
      if (filtre.text) par.text = filtre.text;
      return par;
    };
    let z;
    try {
      z = await act('comanda_propunere', parCu({ de_la: deLa }));
    } catch (e) {
      if (g === generatie) { rez.innerHTML = ''; mesaj('cmd-msg', e.message); btn.disabled = false; }
      return;
    }
    if (g !== generatie) return;
    btn.disabled = false;
    const t = z.trecut, p = z.perioada, s = z.sumar, locuri = z.locuri || [];
    const deschise = z.comenzi_deschise.length
      ? `<div class="mesaj">Ai deja comenzi deschise la acest furnizor: ${z.comenzi_deschise.map(c =>
          `<a href="#/comenzi?id=${c.id}">nr. ${c.id}</a> (${h(STARE[c.stare] || c.stare)}, ${h(L().scurt(c.cerut_de_la))}–${h(L().scurt(c.cerut_pana_la))}, ${n0(c.nr_randuri)} rânduri)`).join('; ')}</div>` : '';
    const note = [];
    if (Number(p.incepe_peste_zile) > 7) note.push(`Perioada începe peste ${p.incepe_peste_zile} zile. Programul socotește numai lungimea ei (${L().deZile(p.zile)}); ce se vinde până atunci NU se scade din stoc. Dacă vrei să-ți ajungă marfa și până atunci, alege perioada de azi până la capăt.`);
    if (z.magazine_in_urma) note.push('Vânzările pe magazine sunt de la socoteala dinainte; se împrospătează în câteva minute.');
    if (z.zile_stagnare) note.push(L().notaStagnare(z.zile_stagnare));
    else if (z.regula_stagnare === '90_zile') note.push('„Stagnează” = de la ultima intrare în magazin au trecut cel puțin 90 de zile și nu s-a vândut nimic.');
    if (!z.are_email) note.push('Furnizorul nu are încă adresă de e-mail pusă.');
    let cuMag = magazineVizibile();
    const opt = () => ({ cuMagazine: cuMag, zileA: t.zile, zileB: p.zile, trecut: t, zileStg: z.zile_stagnare });
    const dupaCod = new Map(z.randuri.map(r => [r.cod_art, r]));
    rez.innerHTML = `
      <p class="cmd-perioada">Vânzări din ${h(L().lung(t.de_la))} – ${h(L().lung(t.pana_la))} (${h(L().deZile(t.zile))})
        · Comand pentru ${h(L().lung(p.cerut_de_la))} – ${h(L().lung(p.cerut_pana_la))} (${h(L().deZile(p.zile))})
        · Date la ${h(L().lung(z.data_d))}</p>
      ${note.map(x => `<p class="cmd-nota">${h(x)}</p>`).join('')}
      <div class="cmd-carduri">
        <div><b>${n0(s.nr_propuse)}</b> propuse din ${n0(s.nr_produse)}</div>
        <div><b>${n0(s.buc_propuse)}</b> bucăți propuse</div>
        <div><b>${lei(s.valoare_propusa)}</b> la cost</div>
        <div><b>${n0(s.nr_fara_date)}</b> cu locuri fără marfă în perioadă (?)</div>
        <div><b>${n0(s.buc_de_mutat)}</b> buc. se pot muta între magazine</div>
        ${s.buc_stagneaza !== undefined
          ? `<div><b>${n0(s.buc_stagneaza)}</b> buc. stagnează în magazine (${n0(s.nr_stagneaza)} produse, ${lei(s.valoare_stagneaza)} la cost)</div>`
          : `<div><b>${n0(s.nr_stagneaza)}</b> cu marfă care stagnează</div>`}
        <div title="O singură zi face cel puțin jumătate din vânzarea depozitului din perioadă"><b>${n0(s.nr_factura_mare)}</b> cu o comandă en gros mare, făcută o dată (!)</div>
      </div>
      ${deschise}
      <div class="cmd-bara">
        <button type="button" id="cmd-creeaza">Fă comanda din propunere</button>
        <button type="button" id="cmd-goala" class="btn-secundar">Comandă goală</button>
        <button type="button" id="cmd-xlsx-nec" class="btn-secundar">Descarcă în Excel</button>
        <button type="button" id="cmd-mag-btn" class="btn-secundar"></button>
      </div>
      <div class="cmd-bara">
        <label>Arată: <select id="cmd-doar">
          ${[['propuse', 'Propuse'], ['toate', 'Toate'], ['fara_date', 'Cu locuri fără marfă în perioadă'], ['de_mutat', 'Cu marfă de mutat'],
            ['stagneaza', 'Cu marfă care stagnează'], ['factura_mare', 'Cu o comandă en gros mare (o singură zi)']].map(([k, v]) => `<option value="${k}"${doar === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Ordonează: <select id="cmd-ordine">
          ${[['propus', 'după propus'], ['nume', 'după denumire']].map(([k, v]) => `<option value="${k}"${ordine === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Caută: <input type="text" id="cmd-text" size="16" value="${h(filtre.text || '')}"></label>
      </div>
      <div id="cmd-msg2"></div>
      <div id="cmd-tabel"></div>
      ${z.total ? `<p class="cmd-nota">${deLa + 1}–${deLa + z.randuri.length} din ${z.total}
          ${deLa > 0 ? '<button type="button" class="btn-mic" id="cmd-inapoi">← Înapoi</button>' : ''}
          ${deLa + z.randuri.length < z.total ? '<button type="button" class="btn-mic" id="cmd-inainte">Înainte →</button>' : ''}
          · click pe un rând = explicația, magazin cu magazin</p>` : ''}`;
    const deseneaza = () => {
      by('cmd-mag-btn').textContent = cuMag ? 'Ascunde magazinele' : 'Arată magazinele';
      by('cmd-tabel').innerHTML = z.total ? tabelMagazine(z.randuri, locuri, opt()) : '<p class="cmd-nota">Niciun produs de arătat.</p>';
      const tb = by('cmd-tabel').querySelector('.cmd-rows');
      if (tb) legaExplicatii(tb, dupaCod, locuri, t.zile, p.zile);
    };
    deseneaza();
    by('cmd-mag-btn').onclick = () => { cuMag = !cuMag; tineMagazine(cuMag); deseneaza(); };
    const cu = (schimb) => {
      const q = new URLSearchParams(Object.assign({}, filtre, schimb));
      for (const [k, v] of [...q]) if (v === '' || v === undefined) q.delete(k);
      mergiLa('#/comenzi?' + q);
    };
    by('cmd-doar').onchange = () => cu({ doar: by('cmd-doar').value, de_la: '' });
    by('cmd-ordine').onchange = () => cu({ ordine: by('cmd-ordine').value, de_la: '' });
    by('cmd-text').onchange = () => cu({ text: by('cmd-text').value.trim(), de_la: '' });
    if (by('cmd-inainte')) by('cmd-inainte').onclick = () => cu({ de_la: String(deLa + 200) });
    if (by('cmd-inapoi')) by('cmd-inapoi').onclick = () => cu({ de_la: String(Math.max(deLa - 200, 0)) });
    by('cmd-xlsx-nec').onclick = async () => {
      const b = by('cmd-xlsx-nec'); b.disabled = true;
      try {
        const toate = [];
        for (let de = 0; ; de += 200) {
          mesaj('cmd-msg2', `Se încarcă ${toate.length} din ${z.total}…`, 'info');
          const x = await act('comanda_propunere', parCu({ de_la: de }));
          if (g !== generatie) return;
          toate.push(...x.randuri);
          if (!x.randuri.length || toate.length >= x.total) break;
        }
        await descarcaNecesar({ furnizor: z.furnizor, trecut: t, perioada: p, data_d: z.data_d }, toate, locuri);
        mesaj('cmd-msg2', '');
      } catch (e) { mesaj('cmd-msg2', e.message); }
      b.disabled = false;
    };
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
    lucru = { id: c.id, revizie: c.revizie, salvate, acum: Object.assign({}, salvate), editabila, randuri: z.randuri.slice() };
    window.addEventListener('beforeunload', laInchidere);
    const nou = c.algoritm === 2;                    // CM-33: comanda făcută cu socoteala pe magazine
    const viitor = !nou && p.incepe_peste > 0;
    const perioada = { s: p.incepe_peste, w: p.saptamani };
    const locuri = c.locuri || [];
    const zileA = c.trecut ? c.trecut.zile : null, zileB = c.zile_b;
    const nuIn = new Set();
    const dupaCod = new Map(z.randuri.map(r => [r.cod_art, r]));
    let cuMag = magazineVizibile();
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
    if (nou) {
      butoane += btn('cmd-xlsx-nec', 'Descarcă în Excel', true) + btn('cmd-mag-btn', cuMag ? 'Ascunde magazinele' : 'Arată magazinele', true);
      if (editabila) butoane += btn('cmd-toate', 'Arată și produsele care nu sunt în comandă', true);
    } else butoane += btn('cmd-csv', 'Descarcă foaia de lucru', true);
    if (aMea && c.stare === 'finala') butoane += btn('cmd-email', 'Pregătește e-mailul', true) + btn('cmd-trimisa', 'Am trimis-o')
      + btn('cmd-redeschide', 'Redeschide', true) + btn('cmd-anuleaza', 'Renunță', true);
    continut.innerHTML = `<h2 class="titlu-pagina">Comanda nr. ${c.id} — ${h(c.furnizor)}</h2>
      <p class="cmd-nota"><a href="#/comenzi">← înapoi la comenzi</a>
        · <a href="${h(adresaAnaliza(c.furnizor, c.zile_stagnare || ''))}">Analiza furnizorului</a></p>
      <div class="cmd-cap">
        <div><span class="cmd-stare cmd-stare-${h(c.stare)}">${h(STARE[c.stare] || c.stare)}</span>${em}</div>
        ${nou ? `<div>Vânzări din ${h(L().lung(c.trecut.de_la))} – ${h(L().lung(c.trecut.pana_la))} (${h(L().deZile(zileA))})
            · Comand pentru ${h(L().lung(p.cerut_de_la))} – ${h(L().lung(p.cerut_pana_la))} (${h(L().deZile(zileB))})</div>
          ${c.zile_stagnare ? `<div>Stagnează = ${h(L().deZile(Number(c.zile_stagnare)))} (la facerea comenzii)</div>` : ''}`
          : `<div>Perioada cerută: ${h(L().lung(p.cerut_de_la))} – ${h(L().lung(p.cerut_pana_la))}; socotit pe ${h(L().lung(p.de_la))} – ${h(L().lung(p.pana_la))}</div>
        <div class="cmd-semn-nevandut">Comandă făcută cu socoteala veche: cifrele sunt cele de atunci.</div>`}
        <div>Făcută de ${h(c.creat_de_nume)}, ${h(fmtDataOra(c.creat_la))}${c.prin === 'agent' ? ' (prin agent)' : ''}
          ${c.trimis_la ? ` · trimisă ${h(fmtDataOra(c.trimis_la))}` : ''} · date la ${h(L().lung(c.data_d))}</div>
        <div>${c.are_email ? 'Furnizorul are adresă de e-mail.' : 'Furnizorul nu are încă adresă de e-mail.'}</div>
        ${c.nota ? `<div>Notă: ${h(c.nota)}</div>` : ''}
      </div>
      <div id="cmd-tot" class="cmd-carduri"></div>
      <div class="cmd-bara">${butoane}</div>
      <div id="cmd-intreb"></div><div id="cmd-msg">${mesajSus ? `<div class="mesaj info">${h(mesajSus)}</div>` : ''}</div>
      ${editabila && !nou ? `<div class="cmd-bara"><label>Adaugă un produs: <input type="text" id="cmd-adauga" size="22" placeholder="cod, cod de bare sau nume"></label>
        <button type="button" id="cmd-cauta" class="btn-mic">Caută</button></div><div id="cmd-gasite"></div>` : ''}
      <div class="cmd-bara"><label>Caută în rânduri: <input type="text" id="cmd-filtru" size="18"></label></div>
      ${nou ? '<div id="cmd-tabel"></div><p class="cmd-nota">Click pe un rând = explicația, magazin cu magazin (cifrele de la facerea comenzii).</p>' : `<div class="tabel-wrap"><table class="tabel cmd-tabel"><thead><tr><th>Cod de bare</th><th>Denumire</th>
        <th class="num">Anul trecut<br>aceeași perioadă</th><th class="num">Acum 2 ani</th><th class="num" title="Toată firma: bonuri, facturi și avize, pe toate gestiunile. Pagina „Stoc” arată numai bonurile din magazine.">Vândut 8 săpt.*</th>
        <th class="num">Depozit</th><th class="num" title="Tot stocul din magazine, și cel care stă nevândut.">Magazine</th><th class="num">Pe drum</th>
        ${viitor ? '<th class="num">Se vinde până atunci</th><th class="num">Rămâne</th>' : ''}
        <th class="num">Propus</th><th class="num">Cantitate</th><th>De ce</th></tr></thead>
        <tbody id="cmd-rows">${z.randuri.map(unRand).join('')}</tbody></table></div>`}`;
    const deseneaza = () => {
      if (!nou) return;
      by('cmd-tabel').innerHTML = tabelMagazine(lucru ? lucru.randuri : z.randuri, locuri,
        { cuComand: true, cuMagazine: cuMag, zileA, zileB, trecut: c.trecut, editabila, acum: editabila && lucru ? lucru.acum : null, nuIn,
          zileStg: c.zile_stagnare });
      legaExplicatii(by('cmd-tabel').querySelector('.cmd-rows'), dupaCod, locuri, zileA, zileB);
    };
    deseneaza();
    const corp = () => nou ? by('cmd-tabel') : by('cmd-rows');

    const totaluri = () => {
      const rr = lucru ? lucru.randuri.filter(r => (lucru.acum[r.cod_art] || 0) > 0).map(r => Object.assign({}, r, { cantitate: lucru.acum[r.cod_art] })) : z.randuri;
      const t = L().totaluri(rr);
      by('cmd-tot').innerHTML = `<div><b>${n0(t.nr)}</b> ${Number(t.nr) === 1 ? 'rând' : 'rânduri'}</div><div><b>${n0(t.bucati)}</b> bucăți</div>
        <div><b>${lei(t.valoare)}</b> la cost</div>${t.faraCodBare ? `<div><b>${t.faraCodBare}</b> ${t.faraCodBare === 1 ? 'rând' : 'rânduri'} fără cod de bare</div>` : ''}`;
      if (by('cmd-nesalvat')) by('cmd-nesalvat').style.display = nesalvate() ? '' : 'none';
    };
    totaluri();

    // Clic pe denumire: stocul pe gestiuni, chiar sub rând (fără să plecăm de pe comandă). Numai la comenzile vechi.
    if (!nou) by('cmd-rows').addEventListener('click', async e => {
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
      corp().querySelectorAll('tr.cmd-gest, tr.cmd-explica').forEach(tr => tr.remove());
      corp().querySelectorAll('tbody tr').forEach(tr => { tr.style.display = !t || tr.textContent.toLowerCase().includes(t) ? '' : 'none'; });
    };
    if (editabila) {
      // Eugen, 20.12: după ce scrii cantitatea, Enter / ↓ / Page Down te duce la căsuța de dedesubt (↑ / Page Up — deasupra)
      corp().addEventListener('keydown', e => {
        const inp = e.target.closest('.cmd-cant'); if (!inp) return;
        const jos = ['Enter', 'ArrowDown', 'PageDown'].includes(e.key), sus = ['ArrowUp', 'PageUp'].includes(e.key);
        if (!jos && !sus) return;
        const toate = [...corp().querySelectorAll('.cmd-cant')].filter(x => !x.disabled && x.offsetParent !== null);
        const urm = toate[toate.indexOf(inp) + (jos ? 1 : -1)];
        e.preventDefault();
        if (urm) { urm.focus(); urm.select(); }
      });
      corp().addEventListener('input', e => {
        const inp = e.target.closest('.cmd-cant'); if (!inp) return;
        const cod = inp.closest('tr').dataset.cod;
        // în vederea nouă căsuța golită = 0 (scoate cantitatea; altfel ar rămâne ultima cifră scrisă)
        const q = nou && inp.value.trim() === '' ? 0 : L().citesteCantitate(inp.value);
        inp.classList.toggle('cmd-gresit', q === null);
        if (q === null) return;
        if (q === 0) delete lucru.acum[cod]; else lucru.acum[cod] = q;
        inp.classList.toggle('cmd-schimbat', q !== (nuIn.has(cod) ? 0 : (lucru.randuri.find(r => r.cod_art === cod) || {}).propus));
        totaluri();
      });
      if (by('cmd-cauta')) by('cmd-cauta').onclick = async () => {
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
      if (by('cmd-gasite')) by('cmd-gasite').addEventListener('click', async e => {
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
    if (by('cmd-mag-btn')) by('cmd-mag-btn').onclick = () => {
      cuMag = !cuMag; tineMagazine(cuMag); by('cmd-mag-btn').textContent = cuMag ? 'Ascunde magazinele' : 'Arată magazinele';
      deseneaza(); by('cmd-filtru').oninput();
    };
    if (by('cmd-toate')) by('cmd-toate').onclick = async () => {
      const b = by('cmd-toate'); b.disabled = true;
      try {
        // K69: aceeași perioadă din trecut, aceeași lungime, de mâine (ca poza pe care o pune „Salvează”)
        const dataAcum = stare.stareDatelor && stare.stareDatelor.data_d;
        const pb = L().perioadaAdusa(dataAcum || c.data_d, zileB);
        const par = { furnizor: c.furnizor, trecut_de_la: c.trecut.de_la, trecut_pana_la: c.trecut.pana_la,
          perioada_de_la: pb.deLa, perioada_pana_la: pb.panaLa, doar: 'toate', ordine: 'nume', limita: 200 };
        if (c.familie) par.familie = c.familie;
        if (c.zile_stagnare) par.zile_stagnare = Number(c.zile_stagnare);      // K95: cu N-ul comenzii
        const toate = [];
        for (let de = 0; ; de += 200) {
          mesaj('cmd-msg', `Se încarcă ${toate.length} produse…`, 'info');
          const x = await act('comanda_propunere', Object.assign({}, par, { de_la: de }));
          if (g !== generatie || !lucru) return;
          toate.push(...x.randuri);
          if (!x.randuri.length || toate.length >= x.total) break;
        }
        toate.filter(r => !dupaCod.has(r.cod_art)).forEach(r => { nuIn.add(r.cod_art); dupaCod.set(r.cod_art, r); lucru.randuri.push(r); });
        const alta = dataAcum && dataAcum !== c.data_d
          ? ` Produsele aduse acum sunt socotite cu stocul de la ${L().lung(dataAcum)} și pe aceeași lungime a perioadei (${L().deZile(zileB)}); rândurile deja din comandă au cifrele din ziua în care au intrat.` : '';
        mesaj('cmd-msg', nuIn.size ? `Am adăugat ${nuIn.size} produse care nu sunt în comandă (căsuța goală). Ce primește cantitate intră în comandă la „Salvează”.${alta}`
          : 'Toate produsele furnizorului sunt deja în comandă.', 'info');
        b.remove();
        deseneaza(); by('cmd-filtru').oninput();
      } catch (e) { mesaj('cmd-msg', e.message); b.disabled = false; }
    };
    if (by('cmd-xlsx-nec')) by('cmd-xlsx-nec').onclick = async () => {
      try {
        const rr = (lucru ? lucru.randuri : z.randuri)
          .map(r => Object.assign({}, r, { cantitate: lucru && editabila ? lucru.acum[r.cod_art] : r.cantitate }))
          .filter(r => !nuIn.has(r.cod_art) || r.cantitate > 0);
        await descarcaNecesar({ furnizor: c.furnizor, trecut: c.trecut, data_d: c.data_d, data: (c.creat_la || '').slice(0, 10),
          perioada: { cerut_de_la: p.cerut_de_la, cerut_pana_la: p.cerut_pana_la, zile: zileB } }, rr, locuri);
      } catch (e) { mesaj('cmd-msg', e.message); }
    };
    if (by('cmd-csv')) by('cmd-csv').onclick = () => {
      const f = L().foaieLucru(z.randuri, perioada);
      descarcaCsv('Comanda ' + c.id + ' - foaie de lucru', f.coloane.map((t, i) => ({ titlu: t, val: r => r[i] })), f.randuri);
    };
  }

  window.ComenziPagina = { pagina, opreste };
})();
