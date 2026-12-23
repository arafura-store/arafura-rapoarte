// Pagina „Analiza furnizorului” (PLAN.md, pasul CM-60; deciziile K96–K101). O vedere a rutei #/comenzi?analiza=1…,
// încărcată de comenzi.js numai la deschidere. O singură cerere (acțiunea furnizor_analiza); Excelul ia și restul rândurilor.
// Folosește ajutoarele din app.js: escapeHtml, stare, descarcaFisier, incarcaInventarTeam, initSelecteCautabile.
(function () {
  'use strict';
  const A = () => window.AnalizaLogica;
  const C = () => window.ComenziLogica;
  const h = s => escapeHtml(s);
  const by = id => document.getElementById(id);
  const PE_ECRAN = 200;                      // K101

  const citit = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const tine = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e) { /* nimic */ } };
  function zileVzTinute() {
    const z = C().citesteZile(citit('cmd-zile-vanzari'), C().ZILE_VZ_MIN, C().ZILE_VZ_MAX, 'vanzari');
    return z.zile || C().ZILE_VZ_IMPLICIT;
  }
  const limite = () => ({ stgMin: C().ZILE_STG_MIN, stgMax: C().ZILE_STG_MAX, vzMin: C().ZILE_VZ_MIN, vzMax: C().ZILE_VZ_MAX });

  function adresa(p) {
    const q = new URLSearchParams({ analiza: '1', furnizor: p.furnizor, stg: String(p.zile_stagnare), vz: String(p.zile_vanzari) });
    if (p.familie) q.set('familie', p.familie);
    return '#/comenzi?' + q;
  }

  // ----------------------------------------------------------------- tabelele
  function tabel(sec, randuri, locuri) {
    const col = sec.coloane(locuri);
    const cap = col.map(c => `<th${c.fel === 'cant' || c.fel === 'lei' ? ' class="num"' : ''}>${h(c.titlu)}</th>`).join('');
    const rand = r => '<tr>' + col.map(c => {
      const t = A().textCelula(c, r);
      if (c.titlu === 'Denumire' && r.cod_art) return `<td><a href="#/fisa/${encodeURIComponent(r.cod_art)}">${h(t || r.cod_art)}</a></td>`;
      return `<td${c.fel === 'cant' || c.fel === 'lei' ? ' class="num"' : ''}>${h(t)}</td>`;
    }).join('') + '</tr>';
    return `<div class="tabel-wrap"><table class="tabel an-tabel"><thead><tr>${cap}</tr></thead><tbody>${randuri.map(rand).join('')}</tbody></table></div>`;
  }
  function tabelPeLocuri(st, locuri) {
    const pl = Array.isArray(st.pe_locuri) ? st.pe_locuri : [];
    if (!pl.length) return '';
    return `<table class="tabel an-mic"><thead><tr><th>Unde</th><th class="num">Produse</th><th class="num">Bucăți</th><th class="num">Valoare la cost</th></tr></thead>
      <tbody>${pl.map(p => `<tr><td>${h(A().numeLoc(p.loc, locuri))}</td><td class="num">${h(A().nr(p.nr))}</td><td class="num">${h(A().nr(p.buc))}</td>
        <td class="num">${h(A().lei(p.valoare))}</td></tr>`).join('')}
        <tr class="an-total"><td>Total</td><td class="num">${h(A().nr(st.nr))}</td><td class="num">${h(A().nr(st.buc))}</td><td class="num">${h(A().lei(st.valoare))}</td></tr></tbody></table>`;
  }

  // ----------------------------------------------------------------- pagina
  async function pagina(filtre, u) {
    const continut = by('continut');
    continut.innerHTML = '<h2 class="titlu-pagina">Analiza furnizorului</h2><p class="cmd-nota">Se încarcă furnizorii…</p>';
    let furn;
    try { furn = await u.totiFurnizorii(); } catch (e) {
      if (u.esteActual()) continut.innerHTML = `<h2 class="titlu-pagina">Analiza furnizorului</h2><div class="mesaj danger">${h(e.message)}</div>`;
      return;
    }
    if (!u.esteActual()) return;
    const stg0 = filtre.stg || String(u.zileStgTinute());
    const vz0 = filtre.vz || String(zileVzTinute());
    continut.innerHTML = `<h2 class="titlu-pagina">Analiza furnizorului</h2>
      <p class="cmd-nota"><a href="#/comenzi">← înapoi la comenzi</a></p>
      <div class="cmd-form">
        <label>Furnizorul<br><select id="an-furn" class="select-cautabil"><option value="">— alege —</option>
          ${furn.map(f => `<option${filtre.furnizor === f ? ' selected' : ''}>${h(f)}</option>`).join('')}</select></label>
        <label>Familia (opțional)<br><input type="text" id="an-fam" size="8" value="${h(filtre.familie || '')}"></label>
      </div>
      <div class="cmd-form">
        <div class="cmd-zile"><label>Stagnează dacă nu s-a vândut nimic în ultimele
          <input type="text" inputmode="numeric" id="an-stg" size="4" value="${h(stg0)}"> zile</label>
          <div class="cmd-nota">minim 30; marfa sosită în aceste zile nu e socotită stagnantă</div></div>
        <div class="cmd-zile"><label>Vânzări și lipsuri: mă uit la ultimele
          <input type="text" inputmode="numeric" id="an-vz" size="4" value="${h(vz0)}"> zile</label>
          <div class="cmd-nota">minim 14, maxim 365</div></div>
        <div><button type="button" id="an-arata">Arată analiza</button></div>
      </div>
      <div id="an-msg"></div><div id="an-rez"></div>`;
    if (typeof initSelecteCautabile === 'function') initSelecteCautabile(continut);
    by('an-arata').onclick = () => {
      const p = A().parametri({ furnizor: by('an-furn').value, stg: by('an-stg').value, vz: by('an-vz').value, familie: by('an-fam').value },
        C().citesteZile, limite());
      if (p.eroare) return u.mesaj('an-msg', p.eroare);
      u.tineZileStg(p.zile_stagnare); tine('cmd-zile-vanzari', p.zile_vanzari);
      u.mergiLa(adresa(p));
    };
    if (!filtre.furnizor) return;
    const p = A().parametri({ furnizor: filtre.furnizor, stg: stg0, vz: vz0, familie: filtre.familie }, C().citesteZile, limite());
    if (p.eroare) return u.mesaj('an-msg', p.eroare);
    await arata(p, u);
  }

  async function arata(p, u) {
    const rez = by('an-rez'), btn = by('an-arata');
    rez.innerHTML = '<p class="cmd-nota">Se socotește…</p>';
    btn.disabled = true;
    let z;
    try { z = await u.act('furnizor_analiza', Object.assign({}, p, { limita: PE_ECRAN })); } catch (e) {
      if (u.esteActual()) { rez.innerHTML = ''; u.mesaj('an-msg', e.message); btn.disabled = false; }
      return;
    }
    if (!u.esteActual()) return;
    btn.disabled = false;
    const locuri = z.locuri || [], s = z.sumar || {}, secs = z.sectiuni || {};
    const vz = z.vanzari || {};
    const carduri = A().carduri(s);
    rez.innerHTML = `
      <p class="cmd-perioada">${h(z.furnizor || p.furnizor)}${z.familie ? ' · familia ' + h(z.familie) : ''} · Date la ${h(A().data(z.data_d))}
        · vânzări din ${h(A().data(vz.de_la))} – ${h(A().data(vz.pana_la))} (${h(A().deZile(z.zile_vanzari))})
        · stagnează = ${h(A().deZile(z.zile_stagnare))} · ${h(A().nr(s.nr_produse))} produse</p>
      ${z.magazine_in_urma ? '<p class="cmd-nota">Vânzările pe magazine sunt de la socoteala dinainte; se împrospătează în câteva minute.</p>' : ''}
      <p class="cmd-nota">Sumele sunt la costul de achiziție. Analiza e numai informație: nu mută și nu comandă nimic.</p>
      <div class="cmd-carduri an-carduri">${carduri.map(c => `<div class="clickabil" data-sari="${h(c.cheie)}">${h(c.text)}</div>`).join('')}</div>
      <div class="cmd-bara"><button type="button" id="an-xlsx" class="btn-secundar">Descarcă în Excel</button></div>
      <div id="an-msg2"></div>
      ${A().SECTIUNI.map(sec => {
        const x = secs[sec.cheie] || { total: 0, randuri: [] };
        const rr = Array.isArray(x.randuri) ? x.randuri : [];
        return `<section class="an-sectiune" id="an-s-${sec.cheie}">
          <h3>${h(sec.titlu)} <span class="cmd-nota">(${h(A().nr(x.total))})</span></h3>
          <p class="cmd-nota">${h(sec.lamurire(z.zile_stagnare, z.zile_vanzari))}</p>
          ${sec.cheie === 'stagneaza' ? tabelPeLocuri(s.stagneaza || {}, locuri) : ''}
          ${rr.length ? tabel(sec, rr, locuri) : '<p class="cmd-nota">Nimic de arătat.</p>'}
          ${Number(x.total) > rr.length ? `<p class="cmd-nota">Se văd primele ${rr.length} din ${h(A().nr(x.total))} — toate sunt în Excel.</p>` : ''}
        </section>`;
      }).join('')}`;
    rez.querySelectorAll('[data-sari]').forEach(d => {
      d.onclick = () => { const t = by('an-s-' + d.dataset.sari); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    });
    by('an-xlsx').onclick = async () => {
      const b = by('an-xlsx'); b.disabled = true;
      try {
        const toate = {};
        for (const sec of A().SECTIUNI) {
          const x = secs[sec.cheie] || { total: 0, randuri: [] };
          const rr = (Array.isArray(x.randuri) ? x.randuri : []).slice();
          // rândurile care nu încap pe ecran: cereri una după alta, din 200 în 200
          while (rr.length < Number(x.total)) {
            u.mesaj('an-msg2', `Se încarcă „${sec.titlu}”: ${rr.length} din ${x.total}…`, 'info');
            const y = await u.act('furnizor_analiza', Object.assign({}, p, { sectiune: sec.cheie, limita: PE_ECRAN, de_la: rr.length }));
            if (!u.esteActual()) return;
            const noi = Array.isArray(y.randuri) ? y.randuri : [];
            if (!noi.length) break;
            rr.push(...noi);
          }
          toate[sec.cheie] = rr;
        }
        const T = await incarcaInventarTeam();
        const cap = { furnizor: z.furnizor || p.furnizor, familie: z.familie, data_d: z.data_d, zile_stagnare: z.zile_stagnare,
          zile_vanzari: z.zile_vanzari, vanzari: vz };
        const oct = T.construiesteXlsxFoi(A().foiAnaliza(cap, s, toate, locuri));
        descarcaFisier(A().numeFisierAnaliza(cap), new Blob([oct], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
        u.mesaj('an-msg2', '');
      } catch (e) { if (u.esteActual()) u.mesaj('an-msg2', e.message); }
      b.disabled = false;
    };
  }

  window.ComenziAnaliza = { pagina };
}());
