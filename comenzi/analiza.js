// Pagina „Analiza furnizorului”, SCRISĂ (PLAN.md, pasul CM-68; deciziile K105–K116). O vedere a rutei #/comenzi?analiza=1…,
// încărcată de comenzi.js numai la deschidere. O singură cerere (acțiunea furnizor_rezumat); textul îl face analiza-logica.js.
// Folosește ajutoarele din app.js: escapeHtml, initSelecteCautabile.
(function () {
  'use strict';
  const A = () => window.AnalizaLogica;
  const C = () => window.ComenziLogica;
  const h = s => escapeHtml(s);
  const by = id => document.getElementById(id);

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

  // ----------------------------------------------------------------- o propoziție: text, { b } îngroșat, { cod, text } legătură spre fișă
  function bucati(prop) {
    return (Array.isArray(prop) ? prop : []).map(b => {
      if (b && typeof b === 'object') {
        if (b.cod !== undefined) return `<a href="#/fisa/${encodeURIComponent(b.cod)}">${h(b.text)}</a>`;
        return `<strong>${h(b.b)}</strong>`;
      }
      return h(b);
    }).join('');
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
      <div class="an-zile"><label>Stagnează dacă nu s-a vândut nimic în ultimele
          <input type="text" inputmode="numeric" id="an-stg" size="4" value="${h(stg0)}"> de zile.</label>
        Poți scrie între 30 și 365 de zile. Marfa sosită în magazin în aceste zile nu se socotește stagnantă,
        pentru că n-a avut încă timp să se vândă.</div>
      <div class="an-zile"><label>Vânzările și lipsurile se socotesc pe ultimele
          <input type="text" inputmode="numeric" id="an-vz" size="4" value="${h(vz0)}"> de zile.</label>
        Poți scrie între 14 și 365 de zile.</div>
      <div class="cmd-form"><button type="button" id="an-arata">Arată analiza</button></div>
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
    try { z = await u.act('furnizor_rezumat', p); } catch (e) {
      if (u.esteActual()) { rez.innerHTML = ''; u.mesaj('an-msg', e.message); btn.disabled = false; }
      return;
    }
    if (!u.esteActual()) return;
    btn.disabled = false;
    const a = A().analizaScrisa(z);
    rez.innerHTML = `<div class="an-text">
      <h3>${h(a.titlu)}</h3>
      <p class="cmd-perioada">${h(a.cap)}</p>
      ${z.magazine_in_urma ? '<p class="cmd-nota">Vânzările pe magazine sunt de la socoteala dinainte; se împrospătează în câteva minute.</p>' : ''}
      <p class="cmd-nota">${h(a.nota)}</p>
      <ol>${a.puncte.map(pt => `<li><strong>${h(pt.titlu)}.</strong> ${pt.propozitii.map(bucati).join(' ')}</li>`).join('')}</ol>
      <p class="cmd-nota an-cum">Cum s-au socotit cifrele: ${h(a.cum.join(' '))}</p>
      <div class="cmd-bara"><button type="button" id="an-copiaza" class="btn-secundar">Copiază textul</button></div>
      <div id="an-msg2"></div>
    </div>`;
    by('an-copiaza').onclick = async () => {
      const nu = 'Nu am putut copia. Selectează textul cu mouse-ul și copiază-l.';
      try {
        if (!navigator.clipboard || !navigator.clipboard.writeText) return u.mesaj('an-msg2', nu);
        await navigator.clipboard.writeText(A().textSimplu(a));
        u.mesaj('an-msg2', 'Textul a fost copiat.', 'info');
      } catch (e) { u.mesaj('an-msg2', nu); }
    };
  }

  window.ComenziAnaliza = { pagina };
}());
