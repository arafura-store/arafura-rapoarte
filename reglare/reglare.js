// Pagina „Reglare negative” (PLAN.md, faza C: RN-C14; deciziile 60, 61, 92, 106, 109, 115, 119, 122).
// Încărcată de app.js abia la deschiderea paginii. Folosește ajutoarele din app.js (stare, escapeHtml, fmt…, logActivitate,
// incarcaInventarBalanta) și ReglareLogica (reglare-logica-pagina.js). Fără Drive (RN-C15) și fără hotărârile pe rânduri
// (RN-C16 / RN-C17): aici sunt tabelul lunilor, reglarea nouă de pe calculator, calculul și capul reglării.
(function () {
  'use strict';
  const RL = () => window.ReglareLogica;
  const COLOANE_EXTRA = ['Stoc Initial', 'Total Intrari', 'Total Iesiri', 'Valoare Stoc in Cost', 'Cost'];
  const ORDINE = ['3', '12', '16', '21', '32', '64', '50'];
  const NUME = { '3': 'Tomis 3', '12': 'Marvimex', '16': 'Medgidia', '21': 'Poarta 6', '32': 'Babadag', '64': 'Năvodari',
    '50': 'Magazin Servicii' };
  const FEL = {
    luna: { titlu: 'Sfârșit de lună', explica: 'balanța de la 1 până în ultima zi a lunii, scoasă ÎNAINTE de reglare; stă în folderul ARAFURA-CORECTII-NEGATIVE' },
    inventar: { titlu: 'Înainte de inventar', explica: 'balanța de la 1 ale lunii până ieri, cea scoasă pentru inventar; stă în folderul ARAFURA-INVENTAR' },
  };
  const STARE = { incarcata: 'încărcată — fără propunere', in_lucru: 'în lucru', inchisa: 'închisă', operata: 'operată în TEAM',
    anulata: 'anulată' };
  const MINUTE_OPRIRE = 3;

  let generatie = 0;            // o pagină nouă oprește tot ce făcea cea veche
  let fir = null;               // firul de calcul (Web Worker), pornit o singură dată și ținut între reglări
  let firGata = null;

  const rpc = async (nume, arg) => {
    const { data, error } = await stare.client.rpc(nume, arg || {});
    if (error) throw error;
    return data;
  };
  const mesajBaza = e => {
    const t = String((e && e.message) || e || '').replace(/^reglare:\s*/, '');
    if (e && e.code === '57014') return 'baza n-a terminat la timp; nu s-a schimbat nimic. Încearcă din nou peste un minut.';
    if (/nu ai drept/.test(t)) return 'nu ai drept să reglezi (numai oamenii din lista de reglatori).';
    if (/exista deja o reglare activa/.test(t)) return t + ' — o găsești în tabelul de mai jos.';
    return t || 'eroare necunoscută';
  };
  const eRetea = e => !!e && (e.retea || (!e.code && /fetch|network|abort|timeout|load failed/i.test(e.message || '')));
  const lei = n => fmtNr(n, 2) + ' lei';
  // Mergi la o adresă; dacă e chiar cea de acum, desenează din nou (hashchange nu vine).
  const mergiLa = h => { if (location.hash === h) routeaza(); else location.hash = h; };
  const asteapta = ms => new Promise(rez => setTimeout(rez, ms));
  // Încărcarea în bucăți (decizia 126): câte o bucată pe chemare, până la „gata”. Baza ține minte ce s-a făcut,
  // deci o bucată oprită de limită (57014) sau fără răspuns se reîncearcă singură de cel mult 2 ori.
  async function continuaIncarcarea(rid, total, laPas, viu) {
    let n = 0;
    for (;;) {
      let x, incercari = 0;
      for (;;) {
        try { x = await rpc('ar_rn_incarca_pas', { p_reglare: rid }); break; }
        catch (e) {
          if (!(e && (e.code === '57014' || eRetea(e) || !e.code)) || ++incercari > 2) throw e;
          await asteapta(2000);
          if (!viu()) return null;
        }
      }
      if (!viu()) return null;
      if (x.gata) return x;
      n++;
      laPas(n, Math.max(total || 0, n + (x.ramase || 0)));
    }
  }
  const zi = iso => fmtData(iso);
  const luna = iso => { const [a, l] = String(iso).split('-'); return l + '.' + a; };

  // ------------------------------------------------------------------ încărcarea modulelor
  function incarcaScript(src, global) {
    if (window[global]) return Promise.resolve(window[global]);
    return new Promise((ok, nu) => {
      const sc = document.createElement('script');
      sc.src = src;
      sc.onload = () => (window[global] ? ok(window[global]) : nu(new Error(src + ' nu s-a încărcat')));
      sc.onerror = () => { sc.remove(); nu(new Error('nu pot încărca ' + src + ' (internet?)')); };
      document.head.appendChild(sc);
    });
  }
  const incarcaLogica = () => incarcaScript('reglare/reglare-logica-pagina.js?v=20261217h', 'ReglareLogica');
  const incarcaExcel = () => incarcaScript('reglare/reglare-excel.js?v=20261217a', 'ReglareExcel');

  // Firul de calcul: Pyodide + cele două fișiere păzite + cazul de control (RN-C13).
  function pornesteFir() {
    if (firGata) return firGata;
    firGata = new Promise((ok, nu) => {
      let w;
      try { w = new Worker('reglare/reglare-worker.js?v=20261215a', { type: 'module' }); }
      catch (e) { nu(new Error('browserul nu poate porni calculul (fire de tip module). Folosește Chrome la zi.')); return; }
      w.onmessage = ev => {
        const m = ev.data || {};
        if (m.ce === 'gata') { fir = w; ok(m); }
        else if (m.ce === 'refuz' && m.id === undefined) { w.terminate(); nu(new Error(m.mesaj)); }
      };
      w.onerror = ev => { w.terminate(); nu(new Error('calculul nu pornește: ' + (ev.message || 'eroare în fir'))); };
    });
    firGata.catch(() => { firGata = null; fir = null; });
    return firGata;
  }
  function opresteFir() {
    if (fir) fir.terminate();
    fir = null; firGata = null;
  }
  // RN-C23: intrările și rezultatul ultimului calcul din fila asta (numai pentru proba adminului; nu se salvează nicăieri)
  let ultimCalcul = null;

  async function calculeaza(intrari) {
    await pornesteFir();
    const w = fir;
    const id = Math.random().toString(36).slice(2);
    return new Promise((ok, nu) => {
      const asculta = ev => {
        const m = ev.data || {};
        if (m.id !== id) return;
        w.removeEventListener('message', asculta);
        if (m.ce === 'rezultat') ok(m); else nu(new Error(m.mesaj || 'calculul a refuzat'));
      };
      w.addEventListener('message', asculta);
      w.postMessage({ ce: 'propune', id, intrari });
    });
  }

  // ------------------------------------------------------------------ pagina
  async function pagina(filtre) {
    const gen = ++generatie;
    const continut = document.getElementById('continut');
    let drept;
    try { drept = await rpc('ar_rn_drept'); }
    catch (e) {
      if (eDeconectat(e)) { continut.innerHTML = '<h2 class="titlu-pagina">Reglare negative</h2>' + htmlDeconectat(); legaReintra(); return; }
      throw e;
    }
    if (gen !== generatie) return;
    stare.dreptReglare = drept;
    if (!drept || !drept.vede) {
      continut.innerHTML = '<h2 class="titlu-pagina">Reglare negative</h2><div class="mesaj danger">Pagina e numai pentru reglatori și administrator.</div>';
      return;
    }
    await incarcaLogica();
    await incarcaExcel();          // RN-P6b: textul însemnării de depozit stă în reglare-excel.js (decizia 146)
    if (gen !== generatie) return;
    if (filtre.r) return paginaReglare(Number(filtre.r), drept, gen);
    if (filtre.nou !== undefined) return paginaNoua(filtre, drept, gen);
    return paginaLuni(drept, gen);
  }

  // ---- tabelul lunilor (decizia 119)
  async function paginaLuni(drept, gen) {
    const continut = document.getElementById('continut');
    const L = await rpc('ar_rn_lista_luni');
    if (gen !== generatie) return;
    const azi = new Date();
    const lunaTrecuta = RL().ultimaZi(new Date(Date.UTC(azi.getFullYear(), azi.getMonth() - 1, 1)).toISOString().slice(0, 10));
    const luni = (L.luni || []).slice();
    if (!luni.some(x => x.luna === lunaTrecuta)) luni.push({ luna: lunaTrecuta, reglari: {} });
    luni.sort((a, b) => (a.luna < b.luna ? 1 : -1));
    const casuta = (r, g, l) => {
      if (!r) {
        return drept.regleaza
          ? `<a class="rn-incarca" href="#/reglare-negative?nou=1&g=${g}&fel=luna">Încarcă balanța</a>`
          : '<span class="mic">neîncepută</span>';
      }
      const st = r.neterminata ? 'încărcare neterminată' : r.stare === 'in_lucru' ? (r.nestinse > 0 ? 'în lucru — mai sunt ' + fmtInt(r.nestinse) : 'în lucru — toate stinse')
        : STARE[r.stare] || r.stare;
      const cine = [];
      if ((r.lucrat_de || []).length) cine.push('lucrat: ' + r.lucrat_de.map(escapeHtml).join(', '));
      if (r.inchisa_de) cine.push('închisă de ' + escapeHtml(r.inchisa_de) + ', ' + fmtDataOra(r.inchisa_la));
      if (r.operata_de && r.stare === 'operata') cine.push('operată de ' + escapeHtml(r.operata_de) + ', ' + fmtDataOra(r.operata_la));
      return `<a class="rn-casuta rn-${escapeHtml(r.stare)}" href="#/reglare-negative?r=${Number(r.id)}">
        <b>${escapeHtml(st)}</b><br><span class="mic">${cine.join('<br>') || 'încărcată de ' + escapeHtml(r.incarcata_de || '')}</span></a>`;
    };
    const lista = (titlu, rr) => !rr || !rr.length ? '' : `
      <h3>${titlu}</h3>
      <div class="tabel-wrap"><table><thead><tr><th>Nr.</th><th>Gestiunea</th><th>Ziua</th><th>Felul</th><th>Starea</th><th>Încărcată de</th></tr></thead>
      <tbody>${rr.map(r => `<tr class="clickabil" data-r="${Number(r.id)}"><td>${Number(r.id)}</td><td>${escapeHtml(r.cod_depozit + ' ' + (NUME[r.cod_depozit] || ''))}</td>
        <td>${zi(r.perioada_la)}</td><td>${escapeHtml(FEL[r.fel] ? FEL[r.fel].titlu : r.fel)}</td>
        <td>${escapeHtml(r.neterminata && r.stare === 'incarcata' ? 'încărcare neterminată' : STARE[r.stare] || r.stare)}${r.anulata_motiv ? ' <span class="mic">(' + escapeHtml(r.anulata_motiv) + ')</span>' : ''}</td>
        <td class="mic">${escapeHtml(r.incarcata_de || '')} ${fmtDataOra(r.incarcata_la)}</td></tr>`).join('')}</tbody></table></div>`;
    continut.innerHTML = `
      <h2 class="titlu-pagina">Reglare negative</h2>
      <p class="mic">Ești ${escapeHtml(drept.nume || '')} — ${drept.regleaza ? 'reglator' : 'numai vezi (nu ești în lista reglatorilor)'}.</p>
      ${drept.regleaza ? '<p><a class="buton" href="#/reglare-negative?nou=1">Reglare nouă</a></p>' : ''}
      <h3>Sfârșit de lună</h3>
      <div class="tabel-wrap"><table class="rn-luni"><thead><tr><th>Luna</th>${ORDINE.map(g => `<th>${escapeHtml(g + ' ' + NUME[g])}</th>`).join('')}</tr></thead>
      <tbody>${luni.map(l => `<tr><td><b>${luna(l.luna)}</b></td>${ORDINE.map(g => `<td>${casuta(l.reglari[g], g, l.luna)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      ${lista('Înainte de inventar', L.inventar)}
      ${lista('De probă (le vede numai administratorul)', L.proba)}
      ${lista('Anulate (le vede numai administratorul)', L.anulate)}`;
    continut.querySelectorAll('tr[data-r]').forEach(tr => tr.addEventListener('click', () => { location.hash = '#/reglare-negative?r=' + tr.dataset.r; }));
  }

  // ---- reglarea nouă, de pe calculator (RN-C14)
  function paginaNoua(filtre, drept, gen) {
    const continut = document.getElementById('continut');
    if (!drept.regleaza) {
      continut.innerHTML = '<h2 class="titlu-pagina">Reglare negative</h2><div class="mesaj danger">Nu ești în lista reglatorilor.</div>';
      return;
    }
    const s = { g: ORDINE.indexOf(filtre.g) >= 0 ? filtre.g : '', fel: FEL[filtre.fel] ? filtre.fel : '', faza: 'alege', proba: false, pas: 0 };
    const viu = () => gen === generatie;

    const deseneaza = () => {
      if (!viu()) return;
      const b = s.balanta;
      continut.innerHTML = `
        <h2 class="titlu-pagina">Reglare nouă</h2>
        <p class="mic"><a href="#/reglare-negative">← înapoi la tabelul lunilor</a></p>
        <div class="rn-pas"><b>1. Gestiunea</b><div class="rn-alege">${ORDINE.map(g => `<button type="button" class="rn-g${s.g === g ? ' activ' : ''}" data-g="${g}"${s.faza !== 'alege' ? ' disabled' : ''}>${escapeHtml(g + ' ' + NUME[g])}</button>`).join('')}</div></div>
        <div class="rn-pas"><b>2. Felul reglării</b><div class="rn-alege">${Object.keys(FEL).map(f => `<button type="button" class="rn-fel${s.fel === f ? ' activ' : ''}" data-fel="${f}"${s.faza !== 'alege' ? ' disabled' : ''}>${FEL[f].titlu}<br><span class="mic">${escapeHtml(FEL[f].explica)}</span></button>`).join('')}</div></div>
        <div class="rn-pas"><b>3. Balanța</b><br>
          <label class="buton${s.g && s.fel && s.faza === 'alege' ? '' : ' dezactivat'}">Încarcă balanța de pe calculator
            <input type="file" id="rn-fisier" accept=".xlsx" hidden${s.g && s.fel && s.faza === 'alege' ? '' : ' disabled'}></label>
          <span class="mic">numele: AAAA-LL-ZZ-FIRMA.xlsx sau AAAA-LL-ZZ-${s.g ? escapeHtml(RL().NUME_IN_FISIER[s.g][0]) : 'MAGAZIN'}.xlsx</span>
        </div>
        <div id="rn-stare">${htmlStare()}</div>`;
      continut.querySelectorAll('.rn-g').forEach(x => x.addEventListener('click', () => { s.g = x.dataset.g; deseneaza(); }));
      continut.querySelectorAll('.rn-fel').forEach(x => x.addEventListener('click', () => { s.fel = x.dataset.fel; deseneaza(); }));
      const inp = document.getElementById('rn-fisier');
      if (inp) inp.addEventListener('change', () => { if (inp.files && inp.files[0]) citeste(inp.files[0]); });
      legaButoane();
    };

    const htmlStare = () => {
      const b = s.balanta;
      if (s.faza === 'alege') return s.refuz ? `<div class="mesaj danger">${escapeHtml(s.refuz)}</div>` : '';
      if (s.faza === 'citeste') return `<div class="mesaj" id="rn-progres">${escapeHtml(s.text)}</div>`;
      if (s.faza === 'rezumat' || s.faza === 'trimite') {
        const c = b.cifre;
        return `<div class="rn-rezumat">
          <div class="rn-fel-mare">${escapeHtml(FEL[s.fel].titlu.toUpperCase())}</div>
          <table class="rn-cifre">
            <tr><td>Gestiunea</td><td><b>${escapeHtml(s.g + ' ' + NUME[s.g])}</b></td></tr>
            <tr><td>Fișierul</td><td>${escapeHtml(b.fisier)} <span class="mic">(de pe calculator)</span></td></tr>
            <tr><td>Perioada</td><td>${zi(b.de)} – ${zi(b.la)}</td></tr>
            <tr><td>Articole ale gestiunii</td><td>${fmtInt(b.randuri.length)}</td></tr>
            <tr><td>Produse pe minus</td><td><b>${fmtInt(c.minusuri)}</b> (${fmtNr(c.bucati, 3)} buc.; ${lei(c.lei)})</td></tr>
            ${c.faraCost ? `<tr><td></td><td class="rosu">${fmtInt(c.faraCost)} produse pe minus fără cost în balanță</td></tr>` : ''}
            <tr><td>Marfa pe drum și marfa din depozit</td><td>${b.vecini === 'fisier' ? 'din acest fișier (la ziua balanței)' : '<b>din ultima balanță săptămânală din bază</b> (fișierul nu are și marfa pe drum, și depozitul)'}</td></tr>
            ${b.extraNecitit ? `<tr><td></td><td class="rosu">${fmtInt(b.extraNecitit)} celule cu numere necitite (Stoc Initial / Intrări / Ieșiri / Valoare / Cost)</td></tr>` : ''}
          </table>
          <label class="inv-bifa"><input type="checkbox" id="rn-proba"${s.proba ? ' checked' : ''}${s.faza === 'trimite' ? ' disabled' : ''}> de probă (se poate șterge; nu intră în tabelul lunilor)</label>
          ${s.avertRetea ? `<div class="mesaj warn">${escapeHtml(s.avertRetea)}</div>` : ''}
          ${s.faza === 'trimite' && s.textPas ? `<div class="mesaj">${escapeHtml(s.textPas)}</div>` : ''}
          <div class="inv-butoane">
            <button type="button" id="rn-confirma"${s.faza === 'trimite' ? ' disabled' : ''}>${s.faza === 'trimite' ? 'Se încarcă în bază…' : 'Confirmă'}</button>
            <button type="button" id="rn-renunta" class="secundar"${s.faza === 'trimite' ? ' disabled' : ''}>Renunță</button>
          </div></div>`;
      }
      if (s.faza === 'atentionari') {
        return `<div class="mesaj danger"><b>Atenție:</b><ul>${s.atentionari.map(a => `<li>${escapeHtml(a)}</li>`).join('')}</ul>
          Reglarea nr. ${Number(s.reglare)} e încărcată, dar fără propunere.
          <div class="inv-butoane"><button type="button" id="rn-am-vazut">Am văzut, merg mai departe</button>
          <button type="button" id="rn-anuleaza" class="secundar">Anulează reglarea</button></div></div>`;
      }
      if (s.faza === 'refuz') return `<div class="mesaj danger">${escapeHtml(s.text)}</div><p><button type="button" id="rn-din-nou">Alege alt fișier</button></p>`;
      return '';
    };

    const legaButoane = () => {
      const by = id => document.getElementById(id);
      if (by('rn-proba')) by('rn-proba').addEventListener('change', ev => { s.proba = ev.target.checked; });
      if (by('rn-confirma')) by('rn-confirma').addEventListener('click', trimite);
      if (by('rn-renunta')) by('rn-renunta').addEventListener('click', () => { s.faza = 'alege'; s.balanta = null; s.refuz = ''; deseneaza(); });
      if (by('rn-din-nou')) by('rn-din-nou').addEventListener('click', () => { s.faza = 'alege'; s.refuz = ''; deseneaza(); });
      if (by('rn-am-vazut')) by('rn-am-vazut').addEventListener('click', () => { location.hash = '#/reglare-negative?r=' + s.reglare + '&calcul=1'; });
      if (by('rn-anuleaza')) by('rn-anuleaza').addEventListener('click', async () => {
        try { await rpc('ar_rn_anuleaza', { p_reglare: s.reglare, p_motiv: 'atenționări la încărcare: ' + s.atentionari.join('; ') }); }
        catch (e) { s.faza = 'refuz'; s.text = 'nu s-a anulat: ' + mesajBaza(e); deseneaza(); return; }
        logActivitate('reglare-negative', 'anuleaza', { id: s.reglare });
        location.hash = '#/reglare-negative';
      });
    };

    const citeste = async fisier => {
      const pas = ++s.pas;
      const inca = () => viu() && pas === s.pas;
      const refuz = t => { if (!inca()) return; s.faza = 'alege'; s.refuz = t; deseneaza(); };
      pornesteFir().catch(() => { /* se vede la calcul */ });          // Pyodide se încarcă în timp ce citim
      let ziNume;
      try { ziNume = RL().verificaNumeReglare(fisier.name, s.g); }
      catch (e) { return refuz(e.message); }
      if (s.fel === 'luna' && ziNume !== RL().ultimaZi(ziNume))
        return refuz('balanța de sfârșit de lună trebuie să fie pe ultima zi a lunii (' + zi(RL().ultimaZi(ziNume)) + '); numele spune ' + zi(ziNume) + '.');
      if (fisier.size > 50 * 1024 * 1024) return refuz('fișierul e prea mare (peste 50 MB) pentru o balanță.');
      s.faza = 'citeste'; s.text = 'Citesc fișierul… (poate dura până la un minut)'; s.refuz = '';
      deseneaza();
      try {
        const B = await incarcaInventarBalanta();
        const octeti = new Uint8Array(await fisier.arrayBuffer());
        if (!inca()) return;
        const rez = await B.citesteXlsx(octeti, s.g, {
          coloaneExtra: COLOANE_EXTRA, cuVecini: true,
          laProgres: nr => { const el = document.getElementById('rn-progres'); if (el && inca()) el.textContent = 'Citesc fișierul… ' + fmtInt(nr) + ' rânduri'; },
        });
        if (!inca()) return;
        RL().verificaPerioadaReglare(rez.de, rez.la, ziNume, s.fel);
        const { randuri, vecini } = RL().randuriIncarcare(rez);   // decizia 130
        if (randuri.some(x => !Number.isFinite(Number(x.stoc))))
          return refuz('o celulă cu eroare în coloana «Stoc Final» (de ex. #N/A) — repar-o în Excel sau scoate din nou balanța.');
        if (randuri.some(x => [x.stoc_initial, x.intrari, x.iesiri, x.valoare, x.cost].some(v => typeof v === 'number' && Number.isNaN(v))))
          return refuz('o celulă cu eroare într-una din coloanele Stoc Initial / Total Intrari / Total Iesiri / Valoare / Cost — repar-o în Excel sau scoate din nou balanța.');
        const minusuri = randuri.filter(x => x.stoc < -0.0005).map(x => ({ cod: x.cod_art, minus: -x.stoc, cost: x.cost }));
        const h = new Uint8Array(await crypto.subtle.digest('SHA-256', octeti));
        if (!inca()) return;
        s.balanta = {
          fisier: fisier.name, de: rez.de, la: rez.la, randuri, vecini, control: rez.control, cifre: RL().cifreControl(minusuri),
          extraNecitit: rez.control.extra_necitit || 0,
          amprenta: 'sha256:' + Array.from(h, x => x.toString(16).padStart(2, '0')).join(''),
        };
        s.faza = 'rezumat';
        deseneaza();
      } catch (e) {
        if (e && e.name === 'Refuz') return refuz(e.message);
        console.error(e);
        refuz('nu pot citi fișierul — închide-l în Excel (dacă e deschis) și încearcă din nou. Dacă tot nu merge, scoate din nou balanța din backoffice.');
      }
    };

    const trimite = async () => {
      if (s.faza !== 'rezumat') return;                     // două click-uri repezi = un singur apel
      const b = s.balanta;
      s.faza = 'trimite'; s.avertRetea = ''; s.textPas = 'Încarc balanța în bază…';
      deseneaza();
      let x;
      try {
        x = await rpc('ar_rn_incarca_inceput', {
          p_cod_depozit: s.g, p_fel: s.fel, p_sursa: 'calculator', p_fisier: b.fisier, p_amprenta: b.amprenta,
          p_de: b.de, p_la: b.la, p_randuri: b.randuri, p_control: Object.assign({}, b.control, { cifre: b.cifre }), p_proba: s.proba,
        });
      } catch (e) {
        if (!viu()) return;
        if (eRetea(e) || !e.code) {
          s.faza = 'rezumat';
          s.avertRetea = 'Nu am primit răspuns de la bază. Verifică internetul și apasă din nou „Confirmă”. Dacă între timp s-a încărcat, '
            + 'baza spune „există deja o reglare activă” — atunci e în regulă: o găsești în tabelul lunilor.';
        } else { s.faza = 'refuz'; s.text = mesajBaza(e); }
        deseneaza();
        return;
      }
      if (!viu()) return;
      s.reglare = x.reglare;
      const total = x.ramase;
      const textPas = (n, m) => { s.textPas = `Pregătesc datele reglării… (pasul ${n} din ${m})`; deseneaza(); };
      textPas(0, total);
      try {
        x = await continuaIncarcarea(s.reglare, total, textPas, viu);
      } catch (e) {
        console.error(e);
        if (viu()) mergiLa('#/reglare-negative?r=' + s.reglare);   // acolo se vede „Continuă încărcarea”
        return;
      }
      if (!x) return;
      logActivitate('reglare-negative', 'incarca', { id: x.reglare, gestiune: s.g, fel: s.fel, proba: s.proba });
      if ((x.atentionari || []).length) { s.atentionari = x.atentionari; s.faza = 'atentionari'; deseneaza(); return; }
      location.hash = '#/reglare-negative?r=' + x.reglare + '&calcul=1';
    };

    deseneaza();
  }

  // ---- o reglare: capul, cifrele, calculul (RN-C14; listele vin la RN-C16)
  async function paginaReglare(id, drept, gen) {
    const continut = document.getElementById('continut');
    const viu = () => gen === generatie;
    let st;
    try { st = await rpc('ar_rn_stare', { p_reglare: id }); }
    catch (e) { continut.innerHTML = `<h2 class="titlu-pagina">Reglare negative</h2><div class="mesaj danger">${escapeHtml(mesajBaza(e))}</div>`; return; }
    if (!viu()) return;
    let r = st.reglare, c = st.cifre || {};
    const calc = { faza: 'nimic' };
    // listele (RN-C16): fila, filtrul, ce se face acum, istoricul (citit la cerere)
    const ui = { fila: 'stins', text: '', stare: '', ocupat: false, mesaj: '', info: '', sigurTot: false, istoric: null, panou: null, dezleg: null };
    const pePagina = () => r.stare === 'in_lucru' || r.stare === 'inchisa' || r.stare === 'operata';
    const poateHotari = () => drept.regleaza && r.stare === 'in_lucru';
    const reincarca = async () => {
      const nou = await rpc('ar_rn_stare', { p_reglare: id });
      if (!viu()) return;
      st = nou; r = st.reglare; c = st.cifre || {}; ui.istoric = null;
      deseneaza();
      if (ui.fila === 'istoric') await incarcaIstoric();
    };
    const neterminata = () => r.stare === 'incarcata' && r.inghetare != null;      // decizia 126
    const poateCalcula = () => drept.regleaza && r.stare === 'incarcata' && !neterminata();

    const deseneaza = () => {
      if (!viu()) return;
      const varsta = r.stoc_azi_la ? Math.round((Date.now() - new Date(r.stoc_azi_la + 'T00:00:00').getTime()) / 864e5) : null;
      continut.innerHTML = `
        <h2 class="titlu-pagina">Reglare negative — ${escapeHtml(r.cod_depozit + ' ' + (NUME[r.cod_depozit] || ''))}, ${zi(r.perioada_la)}</h2>
        <p class="mic"><a href="#/reglare-negative">← înapoi la tabelul lunilor</a></p>
        <div class="rn-cap">
          <div class="rn-fel-mare">${escapeHtml(FEL[r.fel] ? FEL[r.fel].titlu.toUpperCase() : r.fel)}${r.de_proba ? ' <span class="badge">probă</span>' : ''}</div>
          <table class="rn-cifre">
            <tr><td>Nr.</td><td>${Number(r.id)} — <b>${escapeHtml(STARE[r.stare] || r.stare)}</b></td></tr>
            <tr><td>Perioada</td><td>${zi(r.perioada_de)} – ${zi(r.perioada_la)}</td></tr>
            <tr><td>Fișierul</td><td>${escapeHtml(r.fisier)} <span class="mic">(${r.sursa === 'calculator' ? 'de pe calculator' : 'din Drive'}; încărcat de ${escapeHtml(r.incarcata_de)}, ${fmtDataOra(r.incarcata_la)})</span></td></tr>
            <tr><td>Stocul de azi</td><td>din ${zi(r.stoc_azi_la)}${varsta !== null && varsta > 3 && r.fel === 'inventar' ? ' <span class="rosu">(' + varsta + ' zile)</span>' : ''}</td></tr>
            ${r.versiune_reguli ? `<tr><td>Calculul</td><td>reguli v${escapeHtml(r.versiune_reguli)}, ${fmtNr(r.secunde_calcul, 1)} s; ${escapeHtml(r.calculata_de || '')}, ${fmtDataOra(r.calculata_la)}</td></tr>` : ''}
            <tr><td>Minusuri</td><td><b>${fmtInt(c.minusuri)}</b> (${fmtNr(c.bucati, 3)} buc.; ${lei(c.lei)})${pePagina() ? ` — stinse sigur: ${fmtInt((c.minusuri || 0) - (c.nestinse || 0))}` : ''}</td></tr>
            ${pePagina() ? `<tr><td>Lei</td><td>intră din INV ${lei(sumeLei().intrat)}, ies spre INV ${lei(sumeLei().iesit)} <span class="mic">(rândurile acceptate și legate)</span></td></tr>` : ''}
            ${(r.atentionari_incarcare || []).length ? `<tr><td></td><td class="rosu">${r.atentionari_incarcare.map(escapeHtml).join('<br>')}</td></tr>` : ''}
            ${r.stare === 'anulata' ? `<tr><td></td><td class="rosu">anulată de ${escapeHtml(r.anulata_de)}, ${fmtDataOra(r.anulata_la)}: ${escapeHtml(r.anulata_motiv || '')}</td></tr>` : ''}
            ${(st.lucreaza || []).length ? `<tr><td>Lucrează și</td><td>${st.lucreaza.map(escapeHtml).join(', ')}</td></tr>` : ''}
          </table>
        </div>
        ${pePagina() ? `<div class="rn-numaratoare ${c.nestinse > 0 ? 'rosu' : 'verde'}">${c.nestinse > 0
          ? `Mai sunt ${fmtInt(c.nestinse)} ${c.nestinse === 1 ? 'minus nestins' : 'minusuri nestinse'}`
          : `Toate cele ${fmtInt(c.minusuri)} minusuri sunt stinse`}</div>` : ''}
        ${pePagina() ? htmlInchidere() : ''}
        <div id="rn-calcul">${htmlCalcul()}</div>
        ${pePagina() ? htmlLucru() : ''}
        ${drept.regleaza && (r.stare === 'incarcata' || r.stare === 'in_lucru') ? `
          <details class="rn-anulare"><summary>Anulează reglarea</summary>
            <p class="mic">Reglarea rămâne în bază, marcată anulată, cu tot istoricul. După anulare se poate încărca din nou aceeași gestiune și zi.</p>
            <input type="text" id="rn-motiv" placeholder="motivul (obligatoriu)" size="50"> <button type="button" id="rn-anuleaza">Anulează</button>
            <span id="rn-anulare-mesaj" class="mic"></span></details>` : ''}
        ${drept.regleaza && r.de_proba ? `<p><button type="button" id="rn-sterge" class="secundar">Șterge reglarea de probă</button> <span id="rn-sterge-mesaj" class="mic"></span></p>` : ''}
        ${drept.e_admin && ultimCalcul && ultimCalcul.id === id ? `<p class="mic">Proba de echivalență (numai administratorul; fișierele NU se pun în git):
          <button type="button" id="rn-json-intrari" class="secundar">Descarcă intrările</button>
          <button type="button" id="rn-json-randuri" class="secundar">Descarcă rândurile</button></p>` : ''}`;
      legaButoane();
    };

    const htmlCalcul = () => {
      if (r.stare !== 'incarcata') return '';
      if (neterminata()) {
        if (!drept.regleaza) return '<div class="mesaj warn">Încărcarea balanței nu s-a terminat.</div>';
        if (calc.faza === 'incarca') return `<div class="mesaj">${escapeHtml(calc.text)}</div>`;
        return `${calc.refuz ? `<div class="mesaj danger">${escapeHtml(calc.refuz)}</div>` : ''}
          <div class="mesaj warn">Încărcarea balanței nu s-a terminat. <button type="button" id="rn-continua">Continuă încărcarea</button></div>`;
      }
      if (!poateCalcula()) return '<div class="mesaj warn">Reglarea e încărcată, dar propunerea nu e calculată încă. Numai un reglator o poate calcula.</div>';
      if (calc.faza === 'merge') {
        return `<div class="mesaj">${escapeHtml(calc.text)} <b id="rn-secunde">${calc.secunde} s</b>
          ${calc.secunde >= MINUTE_OPRIRE * 60 ? `<br>Durează neobișnuit de mult. <button type="button" id="rn-opreste">Oprește calculul</button>
            <span class="mic">reglarea rămâne „încărcată”; se poate calcula și din linia de comandă (scripts/reglare_negative.py --mod gestiune).</span>` : ''}</div>`;
      }
      return `${calc.refuz ? `<div class="mesaj danger">${escapeHtml(calc.refuz)}</div>` : ''}
        <div class="mesaj warn">Propunerea nu e calculată încă. <button type="button" id="rn-calculeaza">Calculează propunerea</button></div>`;
    };
    // ---- listele reglării (RN-C16; deciziile 108, 109, 112, 113, 116)
    const TREPTE = ['T1', 'T2', 'T3a', 'T3b'];
    const STARE_RAND = { propus: 'propus', acceptat: 'acceptat', respins: 'respins', legat: 'legat', dezlegat: 'dezlegat' };
    const FAPTA = { incarcare: 'a încărcat balanța', calcul: 'a calculat propunerea', accepta: 'a acceptat', respinge: 'a respins',
      pune_la_loc: 'a pus la loc', accepta_multe: 'a acceptat mai multe', leaga: 'a legat de mână', dezleaga: 'a dezlegat',
      inchide: 'a închis reglarea', cerere_drive: 'a cerut fișierul din Drive', redeschide: 'a redeschis reglarea', descarca: 'a descărcat fișierul', operat: 'a marcat „Operat în TEAM”',
      scoate_operat: 'a scos „Operat în TEAM”', anulare: 'a anulat reglarea', nota: 'a scris o notă' };
    const minusDupaCod = () => Object.fromEntries((st.minusuri || []).map(m => [m.cod, m]));
    const randuri = () => st.randuri || [];
    // baza scrie numerele cu punct („1.000 buc.”); în pagină: „1 buc.”, „0,25 buc.”
    const nrBaza = t => String(t || '').replace(/(-?\d+\.\d+)(?=\s*buc)/g, x => fmtNr(Number(x), 3));
    const nr3 = x => fmtNr(Number(x), 3);
    const sumeLei = () => {
      let intrat = 0, iesit = 0;
      for (const y of randuri()) {
        if (y.stare !== 'acceptat' && y.stare !== 'legat') continue;
        intrat += Number(y.buc_stinse) * Number(y.cost_minus || 0);
        iesit += Number(y.buc_sursa) * Number(y.cost_sursa || 0);
      }
      return { intrat: Math.round(intrat * 100) / 100, iesit: Math.round(iesit * 100) / 100 };
    };
    // motivul algoritmului în cuvinte simple; „marfă în depozit” se vede la semnale
    const motivSimplu = t => String(t || '').split(/;\s*/).filter(x => x && !/^marfa in depozit pe acelasi cod/.test(x)
      && !/^magazinul n-a avut marfa in luna/.test(x) && !/^in depozit exista pe acelasi cod/.test(x)).map(x => x
      .replace(/^nicio sursa potrivita$/, 'algoritmul n-a găsit o sursă potrivită')
      .replace(/^factor necunoscut \(set-bucata\)$/, 'nu se știe câte bucăți are setul (set–bucată)')
      .replace(/^set fara stoc$/, 'setul nu are stoc')
      .replace(/^acoperit partial \(maximum de surse\)$/, 'acoperit parțial (algoritmul ia cel mult 3 surse)')
      .replace(/^acoperit partial$/, 'acoperit parțial')
      .replace(/^marfa pe drum \(receptie nefacuta\)$/, 'marfă pe drum (recepție nefăcută)')
      .replace(/^acelasi fel exista, dar la alt pret: (\S+) \(([\d.]+)\)$/, (_, cod, p) => `există același fel, dar la alt preț: ${cod} (${p.replace('.', ',')} lei)`)
      .replace(/^acelasi fel exista, dar in alta grupa: (\S+) \((.*)\)$/, 'există același fel, dar în altă grupă: $1 ($2)')).join('; ');
    const semnale = m => {
      if (!m) return [];
      const s = [];
      if (m.semnal_din_urma) s.push('fără mișcare în lună');
      if (Number(m.tranzit) > 0) s.push('marfă pe drum: ' + nr3(m.tranzit) + ' buc');
      // RN-P6b, decizia 146: numai informativ, numai când magazinul n-a avut marfa în lună
      if (m.fara_intrari === true && Number(m.depozit) > 0) s.push(window.ReglareExcel.TEXT_FARA_MARFA_IN_LUNA(m.depozit));
      return s;
    };
    // RN-P6b (deciziile 144, 147–149): „fără cost” o singură dată; sugestiile în trei părți; „în stoc” și „se vinde repede”
    const faraCost = l => { const o = []; (l || []).forEach(t => { t = String(t).replace(/fara cost/g, 'fără cost'); if (!o.includes(t)) o.push(t); }); return o; };
    const sugestiiOrdonate = m => RL().ordoneazaSugestii(m.sugestii || [], randuri());
    const avertRepede = rez => '⚠ se vinde repede' + (rez != null && Number(rez) > 0 ? ': ' + nr3(rez) + ' în ultimele 4 săptămâni' : '')
      + ' — dacă iei din el, poate rămâne fără marfă';
    const iauDin = (deSt, factor, inStoc) => Math.max(0, Math.min(factor ? deSt / factor : deSt, inStoc));
    // „același furnizor” (decizia 27: familia e furnizorul; T3a / T3b): da / nu / necunoscut
    const acelasiFurnizor = (fm, fs) => {
      const a = String(fm || '').trim().toLowerCase(), b = String(fs || '').trim().toLowerCase();
      if (!a || !b) return { k: 'necunoscut', t: 'furnizor necunoscut' };
      return a === b ? { k: 'da', t: 'da' } : { k: 'nu', t: 'NU — ' + String(fs).trim() };
    };
    const celulaFurnizor = (fm, fs, are) => {
      if (!are) return '<td class="mic">—</td>';
      const f = acelasiFurnizor(fm, fs);
      return `<td class="mic rn-furn-${f.k}" title="minus: ${escapeHtml(fm || '—')}; sursă: ${escapeHtml(fs || '—')}">${escapeHtml(f.t)}</td>`;
    };
    const areFurnizor = y => 'furnizor_sursa' in y;
    const potrivit = (...campuri) => {
      const t = ui.text.trim().toLowerCase();
      return !t || campuri.some(x => String(x || '').toLowerCase().includes(t));
    };
    const deStins = () => (st.minusuri || []).filter(m => Number(m.de_stins) > 0.0005)
      .filter(m => potrivit(m.cod, m.nume, m.motiv));
    const dinAlgoritm = () => randuri().filter(y => y.origine === 'algoritm')
      .filter(y => !ui.stare || y.stare === ui.stare)
      .filter(y => potrivit(y.cod_minus, y.nume_minus, y.cod_sursa, y.nume_sursa, y.motiv));
    const deMana = () => randuri().filter(y => y.origine === 'manual')
      .filter(y => !ui.stare || y.stare === ui.stare)
      .filter(y => potrivit(y.cod_minus, y.nume_minus, y.cod_sursa, y.nume_sursa, y.nota));
    const nrPropuse = t => randuri().filter(y => y.origine === 'algoritm' && y.stare === 'propus' && (!t || y.treapta === t)).length;
    const cineCand = (de, la) => de ? `${escapeHtml(de)}<br><span class="mic">${fmtDataOra(la)}</span>` : '';

    const htmlLucru = () => {
      const file = [['stins', 'De stins de mână', (st.minusuri || []).filter(m => Number(m.de_stins) > 0.0005).length],
        ['propunere', 'Propunerea', randuri().filter(y => y.origine === 'algoritm').length],
        ['legate', 'Legate de mână', randuri().filter(y => y.origine === 'manual').length],
        ['istoric', 'Istoric', null]];
      const stari = ui.fila === 'propunere' ? ['propus', 'acceptat', 'respins'] : ui.fila === 'legate' ? ['legat', 'dezlegat'] : [];
      return `<div id="rn-lucru">
        ${ui.info ? `<div class="mesaj">${escapeHtml(ui.info)}</div>` : ''}
        ${ui.mesaj ? `<div class="mesaj danger">${escapeHtml(ui.mesaj)}</div>` : ''}
        ${htmlPanou()}
        <div class="rn-file">${file.map(([k, t, n]) => `<button type="button" data-fila="${k}" class="${ui.fila === k ? 'activ' : ''}">${t}${n !== null ? ' (' + fmtInt(n) + ')' : ''}</button>`).join('')}</div>
        ${ui.fila === 'istoric' ? '' : `<div class="rn-filtru">
          <input type="search" autocomplete="off" id="rn-text" placeholder="caută cod, denumire, motiv…" value="${escapeHtml(ui.text)}" size="32">
          ${stari.length ? `<select id="rn-stare-filtru"><option value="">toate stările</option>${stari.map(x => `<option value="${x}"${ui.stare === x ? ' selected' : ''}>${STARE_RAND[x]}</option>`).join('')}</select>` : ''}
          <button type="button" id="rn-csv" class="secundar">Descarcă lista</button></div>`}
        <div id="rn-lista">${htmlLista()}</div></div>`;
    };
    const htmlLista = () => {
      if (ui.fila === 'stins') return htmlDeStins();
      if (ui.fila === 'propunere') return htmlPropunere();
      if (ui.fila === 'legate') return htmlLegate();
      return htmlIstoric();
    };
    const htmlDeStins = () => {
      const mm = deStins();
      if (!mm.length) return `<p class="mic">${ui.text ? 'Nimic nu se potrivește cu căutarea.' : 'Niciun minus nu mai are nevoie de sursă.'}</p>`;
      return `<div class="tabel-wrap"><table class="rn-lista"><thead><tr><th>Minus</th><th class="nr">Minus</th><th class="nr">De stins</th>
        <th class="nr">Stins sigur</th><th>De ce a rămas</th><th>Sugestii</th></tr></thead><tbody>
        ${mm.map(m => `<tr><td><b>${escapeHtml(m.cod)}</b><br>${escapeHtml(m.nume || '')}
          <br><span class="mic">cost ${m.cost != null ? fmtNr(m.cost, 4) : '—'}${'pret' in m ? '; preț ' + (m.pret != null ? fmtNr(m.pret, 2) : '—') : ''}</span></td>
          <td class="nr">${nr3(m.minus)}</td><td class="nr"><b>${nr3(m.de_stins)}</b></td><td class="nr">${nr3(m.stins_sigur)}</td>
          <td class="mic">${escapeHtml(motivSimplu(m.motiv)) || '—'}${semnale(m).map(x => `<br><span class="rn-semnal">${escapeHtml(x)}</span>`).join('')}</td>
          <td class="mic">${(m.sugestii || []).length ? sugestiiOrdonate(m).map(g => {
              const areSt = g.in_stoc_acum != null;
              const inSt = Math.max(0, Number(areSt ? g.in_stoc_acum : (g.stoc_liber_acum ?? g.stoc_liber)) || 0);
              const f = RL().factorSet(m.cod, g.cod, g.nume, undefined, undefined, g.factor, { costMinus: m.cost, costSursa: g.cost }).factor;
              const cpr = g.factor && !g.faraStoc ? RL().cantitatiPropuse({ deStins: Number(m.de_stins), inStoc: inSt, factor: g.factor }) : null;
              const avert = !g.faraStoc && (areSt && g.rezerva != null
                ? RL().stareSursa({ inStoc: inSt, rezerva: g.rezerva, iau: iauDin(Number(m.de_stins), f, inSt) }).avert : !!g.repede);
              return `<div class="rn-sugestie${g.faraStoc ? ' rn-sugestie-gri' : ''}">${escapeHtml(g.cod)} ${escapeHtml(g.nume || '')}
              <br><span class="mic">${escapeHtml(g.eticheta || '')}; ${areSt ? 'în stoc' : 'liber acum'} ${escapeHtml(RL().textStoc(inSt, f))}; cost ${g.cost ? fmtNr(g.cost, 4) : '—'}</span>${cpr ? `<br><span class="mic">propus: ${escapeHtml(scrieNr(cpr.stinse))} din minus = ${escapeHtml(scrieNr(cpr.din))} din sursă</span>` : ''}${g.faraStoc ? `<br><span class="mic">${escapeHtml(g.motiv)}</span>` : ''}${avert ? `<br><span class="mic rn-furn-nu">${escapeHtml(avertRepede(g.rezerva))}</span>` : ''}${'furnizor' in g && 'furnizor' in m ? (() => {
                const k = acelasiFurnizor(m.furnizor, g.furnizor).k;
                return `<br><span class="mic rn-furn-${k}">${k === 'da' ? 'același furnizor' : k === 'nu' ? 'ALT furnizor (' + escapeHtml(String(g.furnizor).trim()) + ')' : 'furnizor necunoscut'}</span>`;
              })() : ''}
              ${poateHotari() && !g.faraStoc ? ` <button type="button" class="rn-mic" data-leaga="${escapeHtml(m.cod)}" data-sursa="${escapeHtml(g.cod)}">Leagă de acesta</button>` : ''}</div>`; }).join('')
            : '<span class="mic">fără sugestii</span>'}
            ${poateHotari() ? `<div><button type="button" class="rn-mic secundar" data-cauta="${escapeHtml(m.cod)}">Caută o sursă</button></div>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
    };
    const butoaneRand = y => {
      if (!poateHotari()) return '';
      const b = (st0, t, cls) => `<button type="button" class="rn-mic ${cls || ''}" data-rand="${Number(y.id)}" data-hotarare="${st0}">${t}</button>`;
      if (y.stare === 'propus') return b('acceptat', 'Acceptă') + b('respins', 'Respinge', 'secundar');
      return b('propus', 'pune la loc', 'secundar');
    };
    const htmlPropunere = () => {
      const toate = dinAlgoritm();
      const m = minusDupaCod();
      const propuse = nrPropuse();
      const sus = poateHotari() && propuse ? `<p><button type="button" id="rn-accepta-tot">${ui.sigurTot
        ? `Sigur? Acceptă toate cele ${fmtInt(propuse)} rânduri propuse (apasă din nou)` : `Acceptă tot ce a rămas propus (${fmtInt(propuse)})`}</button></p>` : '';
      if (!toate.length) return sus + `<p class="mic">${ui.text || ui.stare ? 'Nimic nu se potrivește cu căutarea.' : 'Algoritmul n-a propus niciun rând.'}</p>`;
      return sus + TREPTE.filter(t => toate.some(y => y.treapta === t)).map(t => {
        const rr = toate.filter(y => y.treapta === t), np = nrPropuse(t);
        return `<h3>Treapta ${t} <span class="mic">— ${rr.length === 1 ? '1 rând' : fmtInt(rr.length) + ' rânduri'}${np ? ', ' + (np === 1 ? '1 propus' : fmtInt(np) + ' propuse') : ''}</span>
          ${poateHotari() && np ? `<button type="button" class="rn-mic" data-treapta="${t}">Acceptă toate rândurile propuse din ${t} (${fmtInt(np)})</button>` : ''}</h3>
          <div class="tabel-wrap"><table class="rn-lista"><thead><tr><th>Minus</th><th class="nr">Buc. stinse</th><th>Sursa</th><th class="nr">Buc. luate</th>
          <th class="nr">Cost minus</th><th class="nr">Cost sursă</th><th class="nr">Diferența lei</th><th>Același furnizor</th><th>Însemnări</th><th>Starea</th><th></th></tr></thead><tbody>
          ${rr.map(y => {
            const dif0 = Math.round((Number(y.buc_stinse) * Number(y.cost_minus || 0) - Number(y.buc_sursa) * Number(y.cost_sursa || 0)) * 100) / 100;
            const dif = Math.abs(dif0) < 0.005 ? 0 : dif0;
            const ins = [...faraCost(y.insemnari), ...(y.pereche ? [y.pereche] : []), ...semnale(m[y.cod_minus]), ...(y.motiv ? [motivSimplu(y.motiv)] : [])];
            return `<tr class="rn-${escapeHtml(y.stare)}"><td><b>${escapeHtml(y.cod_minus)}</b><br>${escapeHtml(y.nume_minus || '')}</td>
              <td class="nr">${nr3(y.buc_stinse)}</td><td><b>${escapeHtml(y.cod_sursa)}</b><br>${escapeHtml(y.nume_sursa || '')}</td>
              <td class="nr">${nr3(y.buc_sursa)}</td><td class="nr">${y.cost_minus != null ? fmtNr(y.cost_minus, 4) : '—'}</td>
              <td class="nr">${y.cost_sursa != null ? fmtNr(y.cost_sursa, 4) : '—'}</td><td class="nr">${fmtNr(dif, 2)}</td>
              ${celulaFurnizor(y.furnizor_minus, y.furnizor_sursa, areFurnizor(y))}
              <td class="mic">${ins.map(escapeHtml).join('<br>')}</td>
              <td>${escapeHtml(STARE_RAND[y.stare] || y.stare)}${y.hotarat_de ? '<br><span class="mic">' + cineCand(y.hotarat_de, y.hotarat_la) + '</span>' : ''}</td>
              <td class="rn-butoane">${butoaneRand(y)}</td></tr>`;
          }).join('')}</tbody></table></div>`;
      }).join('');
    };
    const htmlLegate = () => {
      const rr = deMana();
      if (!rr.length) return `<p class="mic">${ui.text || ui.stare ? 'Nimic nu se potrivește cu căutarea.' : 'Niciun rând legat de mână încă.'}</p>`;
      return `<div class="tabel-wrap"><table class="rn-lista"><thead><tr><th>Minus</th><th class="nr">Buc. stinse</th><th>Sursa</th><th class="nr">Buc. luate</th>
        <th>Același furnizor</th><th>Însemnări</th><th>Legat de</th><th>Starea</th></tr></thead><tbody>
        ${rr.map(y => `<tr class="rn-${escapeHtml(y.stare)}"><td><b>${escapeHtml(y.cod_minus)}</b><br>${escapeHtml(y.nume_minus || '')}</td>
          <td class="nr">${nr3(y.buc_stinse)}</td><td><b>${escapeHtml(y.cod_sursa)}</b><br>${escapeHtml(y.nume_sursa || '')}</td><td class="nr">${nr3(y.buc_sursa)}</td>
          ${celulaFurnizor(y.furnizor_minus, y.furnizor_sursa, areFurnizor(y))}
          <td class="mic">${[...faraCost(y.insemnari), ...(y.atentionari_vazute || []).map(a => 'văzut: ' + nrBaza(a)), ...(y.nota ? [y.nota] : [])].map(escapeHtml).join('<br>')}</td>
          <td class="mic">${cineCand(y.creat_de, y.creat_la)}</td>
          <td>${escapeHtml(STARE_RAND[y.stare] || y.stare)}${y.stare === 'dezlegat' ? '<br><span class="mic">' + cineCand(y.hotarat_de, y.hotarat_la) + '</span>' : ''}
            ${poateHotari() && y.stare === 'legat' ? (ui.dezleg === Number(y.id)
              ? `<div class="rn-dezleg"><input type="text" id="rn-dezleg-motiv" placeholder="motiv scurt (poate rămâne gol)" size="24">
                 <button type="button" class="rn-mic" data-dezleaga-sigur="${Number(y.id)}">Dezleagă</button>
                 <button type="button" class="rn-mic secundar" data-dezleaga-renunta="1">Renunță</button></div>`
              : `<div><button type="button" class="rn-mic secundar" data-dezleaga="${Number(y.id)}">Dezleagă</button></div>`) : ''}</td></tr>`).join('')}
        </tbody></table></div>`;
    };
    const descrieFapta = j => {
      const y = j.dupa && j.dupa.cod_minus ? j.dupa : j.inainte && j.inainte.cod_minus ? j.inainte : null;
      const parti = [];
      if (y) parti.push(`${y.cod_minus} ← ${y.cod_sursa} (${nr3(y.buc_stinse)} buc.)`);
      if (j.fapta === 'accepta_multe' && j.dupa) parti.push(`${j.dupa.treapta === 'toate' ? 'toate rândurile propuse' : 'treapta ' + j.dupa.treapta}: ${(j.dupa.randuri || []).length} rânduri`);
      if (j.motiv) parti.push('„' + j.motiv + '”');
      return parti.join(' — ');
    };
    // ---- fila „Istoric” (decizia 119): Jurnalul și Perechile, cu filtru după om și text, fiecare cu „Descarcă lista”
    const ist = { lista: 'jurnal', om: '', text: '' };
    const incarcaIstoric = async () => {
      try { ui.istoric = await rpc('ar_rn_istoric', { p_reglare: id }); }
      catch (e) { ui.istoric = { jurnal: [], perechi: [] }; ui.mesaj = 'nu pot citi istoricul: ' + mesajBaza(e); }
      if (viu() && ui.fila === 'istoric') deseneaza();
    };
    // motivul ultimei fapte pe rând (respingere, dezlegare), din jurnal
    const motivRand = () => {
      const m = {};
      for (const j of (ui.istoric && ui.istoric.jurnal) || []) if (j.rand && j.motiv) m[j.rand] = { motiv: j.motiv, fapta: j.fapta };
      return m;
    };
    const oameniIstoric = () => {
      const o = new Set();
      for (const j of ui.istoric.jurnal || []) if (j.nume) o.add(j.nume);
      for (const y of ui.istoric.perechi || []) { if (y.creat_de) o.add(y.creat_de); if (y.hotarat_de) o.add(y.hotarat_de); }
      return [...o].sort((x, z) => x.localeCompare(z, 'ro'));
    };
    const istJurnal = () => (ui.istoric.jurnal || []).slice().reverse()
      .filter(j => !ist.om || j.nume === ist.om)
      .filter(j => { const t = ist.text.trim().toLowerCase(); return !t || [FAPTA[j.fapta] || j.fapta, descrieFapta(j), j.nume].join(' ').toLowerCase().includes(t); });
    const istPerechi = () => (ui.istoric.perechi || [])
      .filter(y => !ist.om || y.creat_de === ist.om || y.hotarat_de === ist.om)
      .filter(y => { const t = ist.text.trim().toLowerCase(); return !t || [y.cod_minus, y.nume_minus, y.cod_sursa, y.nume_sursa, y.nota, ...(y.insemnari || [])].join(' ').toLowerCase().includes(t); });
    const cineAPus = y => y.origine === 'manual' ? 'legat manual — ' + (y.creat_de || '') : 'algoritm ' + (y.treapta || '');
    const htmlIstoric = () => {
      if (!ui.istoric) return '<p class="mic">Citesc istoricul…</p>';
      const oo = oameniIstoric();
      return `<div class="rn-filtru">
          <button type="button" class="rn-mic ${ist.lista === 'jurnal' ? '' : 'secundar'}" data-ist-lista="jurnal">Jurnalul (${fmtInt((ui.istoric.jurnal || []).length)})</button>
          <button type="button" class="rn-mic ${ist.lista === 'perechi' ? '' : 'secundar'}" data-ist-lista="perechi">Perechile (${fmtInt((ui.istoric.perechi || []).length)})</button>
          <select id="rn-ist-om"><option value="">toți oamenii</option>${oo.map(x => `<option value="${escapeHtml(x)}"${ist.om === x ? ' selected' : ''}>${escapeHtml(x)}</option>`).join('')}</select>
          <input type="search" autocomplete="off" id="rn-ist-text" placeholder="caută…" value="${escapeHtml(ist.text)}" size="26">
          <button type="button" class="secundar" id="rn-ist-csv">Descarcă lista</button></div>
        <div id="rn-ist-lista">${htmlIstLista()}</div>`;
    };
    const htmlIstLista = () => {
      if (ist.lista === 'jurnal') {
        const jj = istJurnal();
        if (!jj.length) return '<p class="mic">Nimic.</p>';
        return `<div class="tabel-wrap"><table class="rn-lista"><thead><tr><th>Când</th><th>Cine</th><th>Ce</th><th>Amănunte</th></tr></thead><tbody>
          ${jj.map(j => `<tr><td class="mic">${fmtDataOra(j.moment)}</td><td>${escapeHtml(j.nume || '')}</td>
            <td>${escapeHtml(FAPTA[j.fapta] || j.fapta)}</td><td class="mic">${escapeHtml(descrieFapta(j))}</td></tr>`).join('')}</tbody></table></div>`;
      }
      const yy = istPerechi(), mr = motivRand();
      if (!yy.length) return '<p class="mic">Nimic.</p>';
      return `<div class="tabel-wrap"><table class="rn-lista"><thead><tr><th>Minus</th><th>Sursa</th><th class="nr">Buc. stinse</th><th class="nr">Buc. luate</th>
        <th class="nr">Lei minus</th><th class="nr">Lei sursă</th><th>Același furnizor</th><th>Cine a pus-o</th><th>Starea</th><th>Însemnări</th></tr></thead><tbody>
        ${yy.map(y => {
          const taiat = y.stare === 'respins' || y.stare === 'dezlegat';
          const mo = mr[y.id];
          return `<tr class="rn-${escapeHtml(y.stare)}${taiat ? ' rn-taiat' : ''}"><td><b>${escapeHtml(y.cod_minus)}</b><br>${escapeHtml(y.nume_minus || '')}</td>
            <td><b>${escapeHtml(y.cod_sursa)}</b><br>${escapeHtml(y.nume_sursa || '')}</td>
            <td class="nr">${nr3(y.buc_stinse)}</td><td class="nr">${nr3(y.buc_sursa)}</td>
            <td class="nr">${fmtNr(Number(y.buc_stinse) * Number(y.cost_minus || 0), 2)}</td><td class="nr">${fmtNr(Number(y.buc_sursa) * Number(y.cost_sursa || 0), 2)}</td>
            ${celulaFurnizor(y.furnizor_minus, y.furnizor_sursa, areFurnizor(y))}
            <td class="mic">${escapeHtml(cineAPus(y))}<br>${fmtDataOra(y.creat_la)}</td>
            <td class="mic"><b>${escapeHtml(STARE_RAND[y.stare] || y.stare)}</b>${y.hotarat_de ? '<br>' + escapeHtml(y.hotarat_de) + ', ' + fmtDataOra(y.hotarat_la) : ''}${mo ? '<br>„' + escapeHtml(mo.motiv) + '”' : ''}</td>
            <td class="mic">${[...faraCost(y.insemnari), ...(y.nota ? [y.nota] : [])].map(escapeHtml).join('<br>')}</td></tr>`;
        }).join('')}</tbody></table></div>`;
    };
    const deseneazaIstLista = () => { const el = document.getElementById('rn-ist-lista'); if (el) el.innerHTML = htmlIstLista(); };
    const descarcaIstoric = () => {
      const g = r.cod_depozit, z = r.perioada_la;
      if (ist.lista === 'jurnal') {
        return descarcaCsv(`reglare-${g}-${z}-jurnal.csv`, [
          { titlu: 'când', val: j => fmtDataOra(j.moment) }, { titlu: 'cine', val: 'nume' },
          { titlu: 'ce', val: j => FAPTA[j.fapta] || j.fapta }, { titlu: 'amănunte', val: j => descrieFapta(j) }], istJurnal());
      }
      const mr = motivRand();
      return descarcaCsv(`reglare-${g}-${z}-perechi.csv`, [
        { titlu: 'cod minus', val: 'cod_minus' }, { titlu: 'denumire minus', val: 'nume_minus' },
        { titlu: 'cod sursă', val: 'cod_sursa' }, { titlu: 'denumire sursă', val: 'nume_sursa' },
        { titlu: 'buc stinse', val: y => Number(y.buc_stinse) }, { titlu: 'buc luate', val: y => Number(y.buc_sursa) },
        { titlu: 'cost minus', val: y => y.cost_minus == null ? null : Number(y.cost_minus) },
        { titlu: 'cost sursă', val: y => y.cost_sursa == null ? null : Number(y.cost_sursa) },
        { titlu: 'lei minus', val: y => Math.round(Number(y.buc_stinse) * Number(y.cost_minus || 0) * 100) / 100 },
        { titlu: 'lei sursă', val: y => Math.round(Number(y.buc_sursa) * Number(y.cost_sursa || 0) * 100) / 100 },
        { titlu: 'același furnizor', val: y => areFurnizor(y) ? acelasiFurnizor(y.furnizor_minus, y.furnizor_sursa).k : '' },
        { titlu: 'furnizor minus', val: y => y.furnizor_minus || '' }, { titlu: 'furnizor sursă', val: y => y.furnizor_sursa || '' },
        { titlu: 'cine a pus-o', val: cineAPus }, { titlu: 'pusă la', val: y => fmtDataOra(y.creat_la) },
        { titlu: 'starea', val: 'stare' }, { titlu: 'hotărât de', val: y => y.hotarat_de || '' },
        { titlu: 'hotărât la', val: y => y.hotarat_la ? fmtDataOra(y.hotarat_la) : '' },
        { titlu: 'motiv', val: y => (mr[y.id] && mr[y.id].motiv) || '' },
        { titlu: 'însemnări', val: y => faraCost(y.insemnari).join('; ') }, { titlu: 'notă', val: y => y.nota || '' }], istPerechi());
    };
    const deseneazaLista = () => { const el = document.getElementById('rn-lista'); if (el) el.innerHTML = htmlLista(); };

    const descarcaLista = () => {
      const g = r.cod_depozit, z = r.perioada_la;
      const m = minusDupaCod();
      if (ui.fila === 'stins') {
        return descarcaCsv(`reglare-${g}-${z}-de-stins.csv`, [
          { titlu: 'cod minus', val: 'cod' }, { titlu: 'denumire', val: 'nume' }, { titlu: 'minus', val: x => Number(x.minus) },
          { titlu: 'de stins', val: x => Number(x.de_stins) }, { titlu: 'stins sigur', val: x => Number(x.stins_sigur) },
          { titlu: 'de ce a rămas', val: x => motivSimplu(x.motiv) }, { titlu: 'semnale', val: x => semnale(x).join('; ') },
          { titlu: 'sugestii', val: x => sugestiiOrdonate(x).map(s0 => s0.cod + ' ' + (s0.nume || '') + (s0.repede ? ' (se vinde repede)' : '')
            + (s0.faraStoc ? ' (' + s0.motiv + ')' : '')).join(' | ') }], deStins());
      }
      const lista = ui.fila === 'propunere' ? dinAlgoritm() : deMana();
      return descarcaCsv(`reglare-${g}-${z}-${ui.fila === 'propunere' ? 'propunerea' : 'legate-de-mana'}.csv`, [
        { titlu: 'treapta', val: x => x.treapta || 'de mână' }, { titlu: 'cod minus', val: 'cod_minus' }, { titlu: 'denumire minus', val: 'nume_minus' },
        { titlu: 'buc stinse', val: x => Number(x.buc_stinse) }, { titlu: 'cod sursă', val: 'cod_sursa' }, { titlu: 'denumire sursă', val: 'nume_sursa' },
        { titlu: 'buc luate', val: x => Number(x.buc_sursa) }, { titlu: 'cost minus', val: x => x.cost_minus == null ? null : Number(x.cost_minus) },
        { titlu: 'cost sursă', val: x => x.cost_sursa == null ? null : Number(x.cost_sursa) },
        { titlu: 'același furnizor', val: x => areFurnizor(x) ? acelasiFurnizor(x.furnizor_minus, x.furnizor_sursa).k : '' },
        { titlu: 'furnizor minus', val: x => x.furnizor_minus || '' }, { titlu: 'furnizor sursă', val: x => x.furnizor_sursa || '' },
        { titlu: 'însemnări', val: x => [...faraCost(x.insemnari), ...semnale(m[x.cod_minus])].join('; ') },
        { titlu: 'starea', val: 'stare' }, { titlu: 'cine', val: x => x.hotarat_de || x.creat_de || '' }], lista);
    };

    const fa = async (ce, fn) => {
      if (ui.ocupat) return;
      ui.ocupat = true; ui.mesaj = ''; ui.info = '';
      document.querySelectorAll('#rn-lucru button').forEach(b => { b.disabled = true; });
      try { await fn(); logActivitate('reglare-negative', ce, { id }); }
      catch (e) { console.error(e); ui.mesaj = 'nu s-a făcut: ' + mesajBaza(e); }
      ui.ocupat = false;
      try { await reincarca(); } catch (e) { if (viu()) { ui.mesaj = 'nu pot reciti reglarea: ' + mesajBaza(e); deseneaza(); } }
    };
    const legaLucru = el => {
      el.querySelectorAll('[data-fila]').forEach(b => b.addEventListener('click', async () => {
        ui.fila = b.dataset.fila; ui.stare = ''; ui.sigurTot = false; ui.mesaj = '';
        deseneaza();
        if (ui.fila === 'istoric' && !ui.istoric) await incarcaIstoric();
      }));
      if (ui.panou) legaPanou();
      const io0 = el.querySelector('#rn-ist-om');
      if (io0) io0.addEventListener('change', () => { ist.om = io0.value; deseneazaIstLista(); });
      const it0 = el.querySelector('#rn-ist-text');
      if (it0) it0.addEventListener('input', () => { ist.text = it0.value; deseneazaIstLista(); });
      const ic0 = el.querySelector('#rn-ist-csv');
      if (ic0) ic0.addEventListener('click', descarcaIstoric);
      const t = el.querySelector('#rn-text');
      if (t) t.addEventListener('input', () => { ui.text = t.value; deseneazaLista(); });
      const sf = el.querySelector('#rn-stare-filtru');
      if (sf) sf.addEventListener('change', () => { ui.stare = sf.value; deseneazaLista(); });
      const csv = el.querySelector('#rn-csv');
      if (csv) csv.addEventListener('click', descarcaLista);
      // butoanele din listă se leagă o singură dată, pe tot blocul (lista se redesenează la filtru)
      el.addEventListener('click', ev => {
        const b = ev.target.closest('button');
        if (!b || b.disabled) return;
        if (b.dataset.istLista) { ist.lista = b.dataset.istLista; deseneaza(); return; }
        if (b.dataset.hotarare) {
          fa(b.dataset.hotarare === 'acceptat' ? 'accepta' : b.dataset.hotarare === 'respins' ? 'respinge' : 'pune-la-loc',
            () => rpc('ar_rn_hotaraste', { p_rand: Number(b.dataset.rand), p_stare: b.dataset.hotarare, p_nota: null }));
        } else if (b.dataset.treapta) {
          fa('accepta-treapta', () => rpc('ar_rn_accepta_multe', { p_reglare: id, p_treapta: b.dataset.treapta }));
        } else if (b.id === 'rn-accepta-tot') {
          if (!ui.sigurTot) { ui.sigurTot = true; deseneazaLista(); return; }
          ui.sigurTot = false;
          fa('accepta-tot', () => rpc('ar_rn_accepta_multe', { p_reglare: id, p_treapta: '' }));
        } else if (b.dataset.leaga) {
          deschidePanou(b.dataset.leaga, b.dataset.sursa);
        } else if (b.dataset.cauta) {
          deschidePanou(b.dataset.cauta, null);
        } else if (b.dataset.dezleaga) {
          ui.dezleg = Number(b.dataset.dezleaga); deseneazaLista();
          const t0 = document.getElementById('rn-dezleg-motiv'); if (t0) t0.focus();
        } else if (b.dataset.dezleagaRenunta) {
          ui.dezleg = null; deseneazaLista();
        } else if (b.dataset.dezleagaSigur) {
          const motiv = (document.getElementById('rn-dezleg-motiv') || {}).value || '';
          const rid = Number(b.dataset.dezleagaSigur);
          ui.dezleg = null;
          fa('dezleaga', () => rpc('ar_rn_dezleaga', { p_rand: rid, p_motiv: motiv.trim() || null }));
        }
      });
    };

    // ---- panoul „Caută o sursă” și legarea de mână (RN-C17; deciziile 75, 111, 113, 114)
    const citesteNr = t => {
      const s0 = String(t == null ? '' : t).trim().replace(/\s/g, '').replace(',', '.');
      if (!/^\d+(\.\d{1,3})?$/.test(s0)) return null;
      const n = Number(s0);
      return n > 0 ? n : null;
    };
    const r3 = n => Math.round(n * 1000) / 1000;
    const scrieNr = n => (n == null ? '' : typeof n === 'number' && Number.isFinite(n) ? String(r3(n)).replace('.', ',') : String(n));
    const deschidePanou = async (cod, sursa) => {
      const m = minusDupaCod()[cod];
      if (!m) return;
      ui.panou = { minus: cod, nume: m.nume, furnizor: m.furnizor, areFurnizor: 'furnizor' in m, de_stins: Number(m.de_stins),
        cost: m.cost, pret: m.pret, arePret: 'pret' in m, text: '', rezultate: null, factorDT: null, ales: null,
        atentionari: null, insemnari: null, mesaj: '', trimite: false, vreaSursa: sursa || null };
      ui.mesaj = ''; ui.info = '';
      deseneaza();
      const el = document.getElementById('rn-panou');
      if (el) el.scrollIntoView({ block: 'nearest' });
      await cautaPanou('');
    };
    const inchidePanou = () => { ui.panou = null; deseneaza(); };
    let cautareNr = 0;
    const cautaPanou = async text => {
      const p = ui.panou;
      if (!p) return;
      const nr = ++cautareNr;
      p.text = text;
      if (text && text.trim().length < 3) { p.rezultate = null; p.mesaj = 'scrie cel puțin 3 caractere'; deseneazaPanou(); return; }
      p.rezultate = null; p.mesaj = 'caut…'; deseneazaPanou();
      let x;
      try { x = await rpc('ar_rn_cauta', { p_reglare: id, p_cod_minus: p.minus, p_text: text || '' }); }
      catch (e) { if (nr === cautareNr && ui.panou === p) { p.mesaj = mesajBaza(e); deseneazaPanou(); } return; }
      if (nr !== cautareNr || ui.panou !== p) return;
      p.rezultate = x.rezultate || []; p.factorDT = x.factor_data_trecuta; p.mesaj = '';
      if (p.vreaSursa) {             // „Leagă de acesta”: sursa e deja aleasă
        const g = p.rezultate.find(z => z.cod === p.vreaSursa);
        p.vreaSursa = null;
        if (g) { alegeSursa(g); return; }
      }
      deseneazaPanou();
    };
    // decizia 160 (v7): factorul pe care l-a găsit programul pentru această sursă, dacă e printre sugestiile minusului
    const factorSugestie = (codMinus, codSursa) => {
      const s0 = ((minusDupaCod()[codMinus] || {}).sugestii || []).find(x => x.cod === codSursa);
      return s0 && Number(s0.factor) > 0 ? Number(s0.factor) : undefined;
    };
    const alegeSursa = g => {
      const p = ui.panou;
      // RN-P6b, decizia 144: „în stoc” (fără rezervă) când baza îl dă; altfel „liber”, ca înainte
      const areInStoc = g.in_stoc != null;
      const liber = Math.max(0, Number(areInStoc ? g.in_stoc : g.liber) || 0);
      // decizia 147: setul — perechea de data trecută, apoi minusul de data trecută (numai dacă îl confirmă costul),
      // apoi denumirea sursei (numai BUC ← set și numai dacă o confirmă costul)
      const fs = RL().factorSet(p.minus, g.cod, g.nume, g.factor, p.factorDT, factorSugestie(p.minus, g.cod), { costMinus: p.cost, costSursa: g.cost });
      const set = fs.factor;
      const { stinse, din } = RL().cantitatiPropuse({ deStins: p.de_stins, inStoc: liber, factor: set });
      p.ales = { ...g, stinse, din, set, deUnde: fs.deUnde, dtRespins: fs.dtRespins || null, liberNr: liber, areInStoc };
      p.atentionari = null; p.insemnari = null; p.mesaj = '';
      deseneazaPanou();
    };
    const htmlPanou = () => {
      const p = ui.panou;
      if (!p) return '';
      return `<div id="rn-panou" class="rn-panou">
        <div class="rn-panou-cap"><div><b>Caută o sursă pentru ${escapeHtml(p.minus)}</b> ${escapeHtml(p.nume || '')} — de stins: <b>${nr3(p.de_stins)}</b> buc.
          <br><span class="mic">cost de achiziție ${p.cost != null ? fmtNr(p.cost, 4) + ' lei' : '—'}${p.arePret ? '; preț de vânzare ' + (p.pret != null ? fmtNr(p.pret, 2) + ' lei' : '—') : ''}${p.areFurnizor ? '; furnizor ' + escapeHtml(p.furnizor || '—') : ''}</span></div>
          <button type="button" class="rn-mic secundar" id="rn-panou-inchide">Închide</button></div>
        <div id="rn-panou-corp">${htmlPanouCorp()}</div></div>`;
    };
    // sub sursa aleasă: peste stoc, și (decizia 144) avertismentul roșu „se vinde repede”, recalculat la fiecare tastă
    const avertAles = (g, x) => {
      const parti = [];
      if (x && x > g.liberNr + 0.0005) parti.push(`sursa mai are ${g.areInStoc ? 'în stoc' : 'liber'} numai ${nr3(g.liberNr)}`);
      if (g.areInStoc && g.rezerva != null && RL().stareSursa({ inStoc: g.liberNr, rezerva: g.rezerva, iau: x || 0 }).avert) parti.push(avertRepede(g.rezerva));
      return parti.map(t => `<span class="rn-furn-nu">${escapeHtml(t)}</span>`).join('<br>');
    };
    const htmlPanouCorp = () => {
      const p = ui.panou;
      if (p.ales) {
        const g = p.ales;
        const fa0 = p.areFurnizor ? acelasiFurnizor(p.furnizor, g.furnizor).k : '';
        return `<div class="rn-ales"><p>Sursa: <b>${escapeHtml(g.cod)}</b> ${escapeHtml(g.nume || '')} <span class="mic">— ${g.areInStoc ? 'în stoc' : 'liber'} ${escapeHtml(RL().textStoc(g.liberNr, g.set))} (în balanța lunii ${nr3(g.stoc)}); cost ${g.cost ? fmtNr(g.cost, 4) : '—'}</span>
            ${fa0 ? `<span class="rn-furn-${fa0}">${fa0 === 'da' ? 'același furnizor' : fa0 === 'nu' ? 'ALT furnizor (' + escapeHtml(g.furnizor) + ')' : 'furnizor necunoscut'}</span>` : ''}
            <button type="button" class="rn-mic secundar" id="rn-panou-alta">Altă sursă</button></p>
          ${(g.insemnari || []).length ? `<p class="mic">Însemnări pe rând: ${faraCost(g.insemnari).map(escapeHtml).join(', ')}</p>` : ''}
          <div class="rn-cantitati">
            <label>bucăți stinse din minus <input type="text" id="rn-buc-stinse" value="${escapeHtml(scrieNr(g.stinse))}" size="8"></label>
            <label>bucăți luate din sursă <input type="text" id="rn-buc-sursa" value="${escapeHtml(scrieNr(g.din))}" size="8"></label>
            <label class="mic">câte bucăți are un set (ajutor) <input type="text" id="rn-set" value="${g.set ? escapeHtml(scrieNr(g.set)) : ''}" size="6"></label>
            ${g.set && g.deUnde ? `<span class="mic" id="rn-set-deunde">${g.deUnde === 'sugestie' ? 'propus de program — verifică; ' + escapeHtml(RL().textFactor(g.set)) : g.deUnde === 'denumire' ? 'citit din denumire — verifică' : 'data trecută: ' + scrieNr(g.set) + ' bucăți la set'}</span>`
              : !g.set && g.dtRespins ? `<span class="mic" id="rn-set-deunde">data trecută: ${escapeHtml(scrieNr(g.dtRespins))} bucăți la set — costurile de acum nu arată la fel, nu l-am completat; scrie-l tu dacă e cazul</span>` : ''}
          </div>
          <p class="mic rn-furn-nu" id="rn-nr-avert"></p>
          <p class="mic" id="rn-liber-avert">${avertAles(g, Number(g.din))}</p>
          <p><input type="text" id="rn-nota" placeholder="notă (nu e obligatorie)" size="40"></p>
          ${p.atentionari ? `<div class="mesaj warn"><b>Atenție:</b><ul>${p.atentionari.map(a => `<li>${escapeHtml(nrBaza(a))}</li>`).join('')}</ul></div>` : ''}
          ${p.mesaj ? `<div class="mesaj danger">${escapeHtml(p.mesaj)}</div>` : ''}
          <button type="button" id="rn-leaga"${p.trimite ? ' disabled' : ''}>${p.atentionari ? 'Leagă totuși' : 'Leagă'}</button></div>`;
      }
      return `<div class="rn-filtru"><input type="search" autocomplete="off" id="rn-panou-text" placeholder="caută în magazin: cod, denumire, furnizor, cod de bare" value="${escapeHtml(p.text)}" size="44">
          <span class="mic">Fără căutare: alegerile de altă dată și sugestiile programului.</span></div>
        <div id="rn-panou-rez">${htmlPanouRezultate()}</div>`;
    };
    // rezultatele căutării se redesenează singure, fără câmpul de căutare (altfel câmpul pierde cursorul la fiecare literă)
    const htmlPanouRezultate = () => {
      const p = ui.panou, rr = p.rezultate;
      return `${p.mesaj ? `<p class="mic">${escapeHtml(p.mesaj)}</p>` : ''}
        ${rr === null ? '' : !rr.length ? `<p class="mic">${p.text ? 'Niciun produs cu stoc nu se potrivește.' : 'Nicio sugestie — caută în magazin.'}</p>` : `
        <div class="tabel-wrap"><table class="rn-lista"><thead><tr><th>Produs</th><th class="nr">${rr.some(g => g.in_stoc != null) ? 'În stoc' : 'Liber'}</th><th class="nr">Cost</th><th class="nr">Preț</th>
          <th>Furnizor / grupa</th><th>Însemnări</th><th></th></tr></thead><tbody>
          ${rr.map((g, i) => `<tr><td><b>${escapeHtml(g.cod)}</b><br>${escapeHtml(g.nume || '')}${g.semn ? `<br><span class="rn-semn">${escapeHtml(g.semn)}</span>` : ''}</td>
            ${(() => {
              const areSt = g.in_stoc != null, v = Math.max(0, Number(areSt ? g.in_stoc : g.liber) || 0);
              const f = RL().factorSet(p.minus, g.cod, g.nume, g.factor, p.factorDT, factorSugestie(p.minus, g.cod), { costMinus: p.cost, costSursa: g.cost }).factor;
              const av = areSt && g.rezerva != null && v > 0.0005 && RL().stareSursa({ inStoc: v, rezerva: g.rezerva, iau: iauDin(p.de_stins, f, v) }).avert;
              return `<td class="nr">${v > 0.0005 ? escapeHtml(RL().textStoc(v, f)) : `<span class="rosu">${nr3(v)}</span>`}${av ? `<br><span class="mic rn-furn-nu">${escapeHtml(avertRepede(g.rezerva))}</span>` : ''}</td>`;
            })()}
            <td class="nr">${g.cost ? fmtNr(g.cost, 4) : '—'}</td><td class="nr">${g.pret ? fmtNr(g.pret, 2) : '—'}</td>
            <td class="mic">${escapeHtml(g.furnizor || '')}${p.areFurnizor ? `<br><span class="rn-furn-${acelasiFurnizor(p.furnizor, g.furnizor).k}">${acelasiFurnizor(p.furnizor, g.furnizor).k === 'da' ? 'același furnizor' : acelasiFurnizor(p.furnizor, g.furnizor).k === 'nu' ? 'ALT furnizor' : 'furnizor necunoscut'}</span>` : ''}<br>${escapeHtml(g.grupa || '')}</td>
            <td class="mic">${faraCost(g.insemnari).map(escapeHtml).join('<br>')}</td>
            <td><button type="button" class="rn-mic" data-alege="${i}">Alege</button></td></tr>`).join('')}</tbody></table></div>`}`;
    };
    const deseneazaPanou = () => {
      const el = document.getElementById('rn-panou-corp');
      if (!el || !ui.panou) return;
      const rez = document.getElementById('rn-panou-rez');
      if (!ui.panou.ales && rez && document.getElementById('rn-panou-text')) { rez.innerHTML = htmlPanouRezultate(); legaPanou(); return; }
      el.innerHTML = htmlPanouCorp();
      legaPanou();
    };
    let ceasCautare = null;
    const legaPanou = () => {
      const by = x => document.getElementById(x);
      const p = ui.panou;
      if (by('rn-panou-inchide')) by('rn-panou-inchide').onclick = inchidePanou;
      const t = by('rn-panou-text');
      if (t) t.oninput = () => { clearTimeout(ceasCautare); const v = t.value; ceasCautare = setTimeout(() => cautaPanou(v.trim()), 350); };
      document.querySelectorAll('#rn-panou-corp [data-alege]').forEach(b => { b.onclick = () => alegeSursa(p.rezultate[Number(b.dataset.alege)]); });
      if (by('rn-panou-alta')) by('rn-panou-alta').onclick = () => { p.ales = null; p.atentionari = null; p.mesaj = ''; deseneazaPanou(); };
      const st0 = by('rn-buc-stinse'), sr = by('rn-buc-sursa'), set = by('rn-set');
      const avert = () => { const el = by('rn-liber-avert'), x = citesteNr(sr && sr.value); if (el && p.ales) el.innerHTML = avertAles(p.ales, x); };
      const dinSet = () => { const a = citesteNr(st0.value), k = RL().setDinCamp(citesteNr(set.value), p.ales && p.ales.set); if (a && k) sr.value = scrieNr(r3(a / k)); avert(); };
      if (set) set.oninput = dinSet;
      if (st0) st0.oninput = () => { p.atentionari = null; if (set.value.trim()) dinSet(); else { const a = citesteNr(st0.value); if (a) sr.value = scrieNr(a); avert(); } const b = by('rn-leaga'); if (b) b.textContent = 'Leagă'; };
      if (sr) sr.oninput = () => { p.atentionari = null; avert(); const b = by('rn-leaga'); if (b) b.textContent = 'Leagă'; };
      // 13: o cantitate care nu e număr — butonul stins și un rând de ajutor, niciodată „NaN”
      const verificaNr = () => {
        const bun = [st0, sr].every(x => !x || citesteNr(x.value) !== null) && (!set || !set.value.trim() || citesteNr(set.value) !== null);
        const el = by('rn-nr-avert'), b = by('rn-leaga');
        if (el) el.textContent = bun ? '' : 'scrie un număr (de ex. 3 sau 0,25)';
        if (b) b.disabled = !bun || !!p.trimite;
      };
      [st0, sr, set].forEach(x => { if (x) x.addEventListener('input', verificaNr); });
      verificaNr();
      if (by('rn-leaga')) by('rn-leaga').onclick = leaga;
    };
    const leaga = async () => {
      const p = ui.panou, by = x => document.getElementById(x);
      if (!p || !p.ales || p.trimite) return;
      const a = citesteNr(by('rn-buc-stinse').value), b = citesteNr(by('rn-buc-sursa').value);
      p.ales.stinse = a ?? by('rn-buc-stinse').value; p.ales.din = b ?? by('rn-buc-sursa').value;
      const set0 = p.ales.set;
      p.ales.set = RL().setDinCamp(citesteNr(by('rn-set').value), set0);
      if (p.ales.set !== set0) p.ales.deUnde = null;      // numărul scris de om nu mai e „data trecută” / „din denumire”
      const nota = by('rn-nota').value;
      if (a === null || b === null) { p.mesaj = 'cantitățile: numere mai mari ca zero, cu cel mult 3 zecimale (virgulă sau punct)'; deseneazaPanou(); return; }
      p.trimite = true; p.mesaj = '';
      deseneazaPanou();
      let x;
      try {
        x = await rpc('ar_rn_leaga', { p_reglare: id, p_cod_minus: p.minus, p_cod_sursa: p.ales.cod, p_buc_stinse: a, p_buc_sursa: b,
          p_nota: nota || null, p_am_vazut: !!p.atentionari });
      } catch (e) { p.trimite = false; p.mesaj = mesajBaza(e); if (ui.panou === p) deseneazaPanou(); return; }
      p.trimite = false;
      if (ui.panou !== p) return;
      if (!x.scris) {                // atenționările de marfă: o singură apăsare în plus
        p.atentionari = x.atentionari || [];
        deseneazaPanou();
        const el = by('rn-nota'); if (el) el.value = nota;
        return;
      }
      logActivitate('reglare-negative', 'leaga', { id, minus: p.minus, sursa: p.ales.cod });
      ui.panou = null;
      ui.info = `Legat: ${p.minus} ← ${p.ales.cod} (${scrieNr(a)} buc. stinse, ${scrieNr(b)} luate).`;
      try { await reincarca(); } catch (e) { ui.mesaj = 'nu pot reciti reglarea: ' + mesajBaza(e); deseneaza(); }
    };

    // ---- închiderea, Excelul pentru TEAM, „Operat în TEAM” (RN-P3; deciziile 116–118, 120)
    const inc = { faza: 'nimic', v: null, mesaj: '', redeschide: false, operat: false, sigurOperat: false, scoate: false, lucreaza: false };
    const nrPropuseToate = () => randuri().filter(y => y.stare === 'propus').length;
    const descarcatAcum = () => r.descarcat_de && r.descarcat_inchiderea === r.inchideri;
    const htmlInchidere = () => {
      const p = nrPropuseToate();
      const parti = [];
      if (inc.mesaj) parti.push(`<div class="mesaj danger">${escapeHtml(inc.mesaj)}</div>`);
      if (r.stare === 'in_lucru') {
        if (descarcatAcum()) parti.push(`<div class="mesaj danger rn-banner"><b>Fișierul descărcat de ${escapeHtml(r.descarcat_de)} la ${fmtDataOra(r.descarcat_la)} NU mai e bun.</b>
          Spune-i celui care operează în TEAM să aștepte fișierul nou.</div>`);
        if (p) parti.push(`<p class="rn-propuse">Rânduri încă propuse: <b>${fmtInt(p)}</b></p>`);
        if (drept.regleaza) {
          const motive = [];
          if (c.nestinse > 0) motive.push(`mai sunt ${fmtInt(c.nestinse)} ${c.nestinse === 1 ? 'minus nestins' : 'minusuri nestinse'}`);
          if (p) motive.push(`mai sunt ${fmtInt(p)} ${p === 1 ? 'rând propus' : 'rânduri propuse'} (acceptă-le sau respinge-le)`);
          parti.push(`<p><button type="button" id="rn-inchide"${motive.length || inc.lucreaza ? ' disabled' : ''}>Închide reglarea</button>
            ${motive.length ? `<br><span class="mic">Nu se poate închide încă: ${escapeHtml(motive.join('; '))}.</span>` : ''}</p>`);
          if (inc.faza === 'rezumat' && inc.v) parti.push(htmlRezumatInchidere());
        }
      } else if (r.stare === 'inchisa' || r.stare === 'operata') {
        parti.push(`<p>Închisă de <b>${escapeHtml(r.inchisa_de || '')}</b> la ${fmtDataOra(r.inchisa_la)} — închiderea nr. ${fmtInt(r.inchideri)}.</p>`);
        if (r.stare === 'operata') parti.push(`<p class="verde"><b>Operată în TEAM</b> de ${escapeHtml(r.operata_de || '')} la ${fmtDataOra(r.operata_la)}${r.operata_nota ? ' — „' + escapeHtml(r.operata_nota) + '”' : ''}. De aici nu se mai schimbă nimic; o greșeală se îndreaptă în TEAM.</p>`);
        if (drept.regleaza) parti.push(`<p><button type="button" id="rn-excel"${inc.lucreaza ? ' disabled' : ''}>Descarcă fișierul pentru TEAM</button>
          ${descarcatAcum() ? `<span class="mic">Descărcat de ${escapeHtml(r.descarcat_de)} la ${fmtDataOra(r.descarcat_la)}.</span>` : '<span class="mic">Încă nedescărcat.</span>'}</p>`);
        if (r.stare === 'inchisa' && drept.regleaza) {
          parti.push(`<div class="rn-butoane-inchisa">
            <div><button type="button" id="rn-operat"${descarcatAcum() && !inc.lucreaza ? '' : ' disabled'}>Operat în TEAM</button>
              ${descarcatAcum() ? '' : '<span class="mic">se poate după descărcarea fișierului acestei închideri</span>'}
              ${inc.operat ? `<div class="rn-dezleg"><input type="text" id="rn-operat-nota" placeholder="notă (de ex. datele documentelor; poate rămâne goală)" size="44">
                <button type="button" id="rn-operat-da">${inc.sigurOperat ? 'Sigur? Apasă din nou' : 'Marchează operat'}</button>
                <button type="button" class="secundar" id="rn-operat-nu">Renunță</button>
                <br><span class="mic rosu">După asta reglarea nu se mai poate schimba.</span></div>` : ''}</div>
            <div><button type="button" id="rn-redeschide" class="secundar">Redeschide reglarea</button>
              ${inc.redeschide ? `<div class="rn-dezleg"><input type="text" id="rn-redeschide-motiv" placeholder="motivul (obligatoriu)" size="40">
                <button type="button" id="rn-redeschide-da">Redeschide</button> <button type="button" class="secundar" id="rn-redeschide-nu">Renunță</button></div>` : ''}</div>
          </div>`);
        }
        if (r.stare === 'operata' && drept.e_admin) {
          parti.push(`<p><button type="button" id="rn-scoate" class="secundar">Scoate marcajul Operat</button>
            ${inc.scoate ? `<span class="rn-dezleg"><input type="text" id="rn-scoate-motiv" placeholder="motivul (obligatoriu)" size="36">
              <button type="button" id="rn-scoate-da">Scoate marcajul</button> <button type="button" class="secundar" id="rn-scoate-nu">Renunță</button></span>` : ''}</p>`);
        }
      }
      return parti.length ? `<div id="rn-inchidere" class="rn-inchidere">${parti.join('')}</div>` : '';
    };
    const htmlRezumatInchidere = () => {
      const v = inc.v, rr = randuri().filter(y => y.stare === 'acceptat' || y.stare === 'legat');
      const lei0 = sumeLei();
      const aten = [];
      (v.surse_peste_stocul_de_acum || []).forEach(s0 => aten.push(`sursa ${s0.cod}: se iau ${nr3(s0.luat)} buc., dar balanța săptămânală din ${zi(s0.la)} are ${nr3(s0.stoc_acum)}`));
      if (Number(v.fara_cost) > 0) aten.push(`${fmtInt(v.fara_cost)} ${Number(v.fara_cost) === 1 ? 'produs fără cost' : 'produse fără cost'} în balanță`);
      const cuAten = aten.length > 0;
      return `<div class="rn-panou">
        <b>Înainte de închidere</b>
        <table class="rn-cifre">
          <tr><td>Minusuri</td><td>${fmtInt(c.minusuri)} (${fmtNr(c.bucati, 3)} buc.; ${lei(c.lei)})</td></tr>
          <tr><td>Perechi</td><td>${fmtInt(rr.filter(y => y.origine === 'algoritm').length)} de la algoritm, ${fmtInt(rr.filter(y => y.origine === 'manual').length)} legate de mână</td></tr>
          <tr><td>Lei</td><td>intră din INV ${lei(lei0.intrat)}, ies spre INV ${lei(lei0.iesit)}</td></tr>
          <tr><td>Vârsta datelor</td><td>${v.varsta_zile == null ? '—' : fmtInt(v.varsta_zile) + (Number(v.varsta_zile) === 1 ? ' zi' : ' zile') + ' de la „stocul de azi”'}</td></tr>
        </table>
        ${cuAten ? `<div class="mesaj warn"><b>Atenție:</b><ul>${aten.map(a => `<li>${escapeHtml(a)}</li>`).join('')}</ul></div>` : ''}
        <div class="inv-butoane"><button type="button" id="rn-inchide-da"${inc.lucreaza ? ' disabled' : ''}>${cuAten ? 'Închide totuși' : 'Închide'}</button>
          <button type="button" class="secundar" id="rn-inchide-nu">Renunță</button></div></div>`;
    };
    const incarcaReglareExcel = () => window.ReglareExcel ? Promise.resolve(window.ReglareExcel) : new Promise((ok, nu) => {
      const sc = document.createElement('script');
      sc.src = 'reglare/reglare-excel.js?v=20261217a';
      sc.onload = () => window.ReglareExcel ? ok(window.ReglareExcel) : nu(new Error('reglare-excel.js nu s-a încărcat'));
      sc.onerror = () => { sc.remove(); nu(new Error('nu pot încărca reglare-excel.js (internet?)')); };
      document.head.appendChild(sc);
    });
    // o faptă de închidere: butoanele stinse cât durează, apoi reglarea recitită
    const faInchidere = async (ce, fn) => {
      if (inc.lucreaza) return;
      inc.lucreaza = true; inc.mesaj = ''; ui.info = '';
      deseneaza();
      let ok = true;
      try { await fn(); if (ce) logActivitate('reglare-negative', ce, { id }); }
      catch (e) { console.error(e); ok = false; inc.mesaj = mesajBaza(e); }
      inc.lucreaza = false;
      try { await reincarca(); } catch (e) { if (viu()) { inc.mesaj = 'nu pot reciti reglarea: ' + mesajBaza(e); deseneaza(); } }
      return ok;
    };
    const legaInchidere = () => {
      const by = x => document.getElementById(x);
      if (by('rn-inchide')) by('rn-inchide').onclick = async () => {
        inc.mesaj = '';
        try { inc.v = await rpc('ar_rn_verifica_inchiderea', { p_reglare: id }); }
        catch (e) { inc.mesaj = mesajBaza(e); deseneaza(); return; }
        if (!viu()) return;
        if (inc.v.revizie !== r.revizie) {        // altcineva a schimbat ceva între timp: recitim întâi
          await reincarca();
          inc.mesaj = 'Între timp s-a schimbat ceva — uită-te din nou, apoi apasă iar „Închide reglarea”.';
          inc.faza = 'nimic'; deseneaza(); return;
        }
        inc.faza = 'rezumat'; deseneaza();
      };
      if (by('rn-inchide-nu')) by('rn-inchide-nu').onclick = () => { inc.faza = 'nimic'; inc.v = null; deseneaza(); };
      if (by('rn-inchide-da')) by('rn-inchide-da').onclick = async () => {
        const v = inc.v;
        const cuAten = (v.surse_peste_stocul_de_acum || []).length > 0 || Number(v.fara_cost) > 0;
        inc.faza = 'nimic'; inc.v = null;
        await faInchidere('inchide', () => rpc('ar_rn_inchide', { p_reglare: id, p_revizie: v.revizie, p_am_vazut: cuAten }));
      };
      if (by('rn-excel')) by('rn-excel').onclick = () => faInchidere('descarca', async () => {
        const [T, X] = await Promise.all([incarcaInventarTeam(), incarcaReglareExcel()]);
        const date = await rpc('ar_rn_export', { p_reglare: id });
        const octeti = T.construiesteXlsxFoi(X.foiReglare(date));
        descarcaFisier(X.numeFisierReglare(date), new Blob([octeti], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      });
      if (by('rn-redeschide')) by('rn-redeschide').onclick = () => { inc.redeschide = !inc.redeschide; deseneaza(); if (by('rn-redeschide-motiv')) by('rn-redeschide-motiv').focus(); };
      if (by('rn-redeschide-nu')) by('rn-redeschide-nu').onclick = () => { inc.redeschide = false; deseneaza(); };
      if (by('rn-redeschide-da')) by('rn-redeschide-da').onclick = async () => {
        const motiv = by('rn-redeschide-motiv').value.trim();
        if (motiv.length < 3) { inc.mesaj = 'scrie motivul redeschiderii'; deseneaza(); return; }
        inc.redeschide = false;
        await faInchidere('redeschide', () => rpc('ar_rn_redeschide', { p_reglare: id, p_motiv: motiv }));
      };
      if (by('rn-operat')) by('rn-operat').onclick = () => { inc.operat = !inc.operat; inc.sigurOperat = false; deseneaza(); };
      if (by('rn-operat-nu')) by('rn-operat-nu').onclick = () => { inc.operat = false; inc.sigurOperat = false; deseneaza(); };
      if (by('rn-operat-da')) by('rn-operat-da').onclick = async () => {
        const nota = by('rn-operat-nota').value;
        if (!inc.sigurOperat) { inc.sigurOperat = true; deseneaza(); by('rn-operat-nota').value = nota; return; }
        inc.operat = false; inc.sigurOperat = false;
        await faInchidere('operat', () => rpc('ar_rn_marcheaza_operat', { p_reglare: id, p_nota: nota.trim() || null }));
      };
      if (by('rn-scoate')) by('rn-scoate').onclick = () => { inc.scoate = !inc.scoate; deseneaza(); };
      if (by('rn-scoate-nu')) by('rn-scoate-nu').onclick = () => { inc.scoate = false; deseneaza(); };
      if (by('rn-scoate-da')) by('rn-scoate-da').onclick = async () => {
        const motiv = by('rn-scoate-motiv').value.trim();
        if (motiv.length < 3) { inc.mesaj = 'scrie motivul'; deseneaza(); return; }
        inc.scoate = false;
        await faInchidere('scoate-operat', () => rpc('ar_rn_scoate_operat', { p_reglare: id, p_motiv: motiv }));
      };
    };

    // pagina se ține la zi (decizia 116): la 20 de secunde, numai cât fila e la vedere
    const pornestePuls = () => {
      const ceas = setInterval(async () => {
        if (!viu()) { clearInterval(ceas); return; }
        if (document.hidden || ui.ocupat || ui.panou || inc.lucreaza || r.stare === 'operata' || r.stare === 'anulata') return;
        let p;
        try { p = await rpc('ar_rn_puls', { p_reglare: id }); } catch (e) { return; }
        if (!viu() || ui.ocupat || !p || p.revizie === r.revizie && p.stare === r.stare) return;
        const cine = p.ultima_fapta && p.ultima_fapta.nume;
        try { await reincarca(); } catch (e) { return; }
        ui.info = (cine || 'Cineva') + ' a schimbat ceva acum.';
        deseneaza();
      }, 20000);
    };

    const legaButoane = () => {
      const by = x => document.getElementById(x);
      if (by('rn-calculeaza')) by('rn-calculeaza').addEventListener('click', porneste);
      if (by('rn-continua')) by('rn-continua').addEventListener('click', continua);
      if (by('rn-lucru')) legaLucru(by('rn-lucru'));
      if (by('rn-inchidere')) legaInchidere();
      if (by('rn-opreste')) by('rn-opreste').addEventListener('click', () => {
        opresteFir(); calc.faza = 'nimic'; calc.refuz = 'Calculul a fost oprit. Reglarea a rămas „încărcată”.'; clearInterval(calc.ceas); deseneaza();
      });
      if (by('rn-anuleaza')) by('rn-anuleaza').addEventListener('click', async () => {
        const motiv = by('rn-motiv').value.trim();
        if (motiv.length < 3) { by('rn-anulare-mesaj').textContent = 'scrie motivul'; return; }
        try { await rpc('ar_rn_anuleaza', { p_reglare: id, p_motiv: motiv }); }
        catch (e) { by('rn-anulare-mesaj').textContent = 'nu s-a anulat: ' + mesajBaza(e); return; }
        logActivitate('reglare-negative', 'anuleaza', { id });
        location.hash = '#/reglare-negative';
      });
      const json = (nume, x) => descarcaFisier(nume, new Blob([JSON.stringify(x)], { type: 'application/json' }));
      if (by('rn-json-intrari')) by('rn-json-intrari').addEventListener('click', () => json(`reglare-${id}-intrari.json`, ultimCalcul.intrari));
      if (by('rn-json-randuri')) by('rn-json-randuri').addEventListener('click', () => json(`reglare-${id}-randuri.json`, ultimCalcul.rezultat));
      if (by('rn-sterge')) by('rn-sterge').addEventListener('click', async () => {
        const b = by('rn-sterge');
        if (b.dataset.sigur !== '1') { b.dataset.sigur = '1'; b.textContent = 'Sigur? Apasă din nou ca s-o ștergi de tot'; return; }
        try { await rpc('ar_rn_sterge_proba', { p_reglare: id }); }
        catch (e) { by('rn-sterge-mesaj').textContent = mesajBaza(e); return; }
        logActivitate('reglare-negative', 'sterge-proba', { id });
        location.hash = '#/reglare-negative';
      });
    };

    const continua = async () => {
      if (calc.faza === 'incarca') return;
      calc.faza = 'incarca'; calc.refuz = ''; calc.text = 'Pregătesc datele reglării…';
      deseneaza();
      let x;
      try {
        x = await continuaIncarcarea(id, 0, (n, m) => { calc.text = `Pregătesc datele reglării… (pasul ${n} din ${m})`; deseneaza(); }, viu);
      } catch (e) {
        console.error(e);
        calc.faza = 'nimic';
        const t = mesajBaza(e);
        calc.refuz = 'încărcarea nu s-a terminat: ' + t + (/prea mult/.test(t)
          ? (r.de_proba ? ' (folosește „Șterge reglarea de probă” de mai jos)' : ' (folosește „Anulează reglarea” de mai jos)') : '');
        if (viu()) deseneaza();
        return;
      }
      if (!x) return;
      logActivitate('reglare-negative', 'incarca', { id, continuata: true });
      if (viu()) mergiLa('#/reglare-negative?r=' + id);
    };

    const porneste = async () => {
      if (calc.faza === 'merge') return;
      calc.faza = 'merge'; calc.refuz = ''; calc.secunde = 0;
      calc.text = 'Pornesc calculul în browser…';
      const t0 = Date.now();
      calc.ceas = setInterval(() => {
        if (!viu()) { clearInterval(calc.ceas); return; }
        calc.secunde = Math.round((Date.now() - t0) / 1000);
        const el = document.getElementById('rn-secunde');
        if (el) el.textContent = calc.secunde + ' s';
        if (calc.secunde === MINUTE_OPRIRE * 60) deseneaza();
      }, 1000);
      deseneaza();
      const gata = t => { clearInterval(calc.ceas); calc.faza = 'nimic'; calc.refuz = t; if (viu()) deseneaza(); };
      try {
        const [intrari, amprente] = await Promise.all([
          rpc('ar_rn_intrari', { p_reglare: id }),
          fetch('reglare/amprente.json', { cache: 'no-store' }).then(x => x.json()),
          pornesteFir(),
        ]);
        if (!viu() || calc.faza !== 'merge') return;
        calc.text = 'Calculez propunerea… de obicei sub 20 de secunde; la gestiunile mari, până la un minut.';
        deseneaza();
        const m = await calculeaza(intrari);
        if (!viu() || calc.faza !== 'merge') return;
        const rez = m.rezultat;
        if (drept.e_admin) ultimCalcul = { id, intrari, rezultat: Object.assign({}, rez, { sugestii: m.sugestii || {} }) };
        calc.text = 'Salvez propunerea în bază…';
        deseneaza();
        await rpc('ar_rn_salveaza_propunere', {
          p_reglare: id, p_minusuri: rez.minusuri, p_randuri: rez.randuri, p_sugestii: m.sugestii || {},
          p_meta: { versiune: rez.versiune, parametri: rez.parametri, control: rez.control, secunde: m.secunde, amprente },
        });
        clearInterval(calc.ceas);
        logActivitate('reglare-negative', 'calcul', { id, secunde: m.secunde, randuri: rez.randuri.length });
        if (viu()) mergiLa('#/reglare-negative?r=' + id);
      } catch (e) {
        console.error(e);
        gata(e && e.code ? 'propunerea nu s-a salvat: ' + mesajBaza(e) : 'calculul n-a mers: ' + String(e && e.message || e));
      }
    };

    deseneaza();
    if (poateCalcula() && /[?&]calcul=1/.test(location.hash)) porneste();
    if (pePagina()) pornestePuls();
  }

  window.ReglarePagina = { pagina, opreste: () => { generatie++; } };
}());
