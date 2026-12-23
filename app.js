/* ARAFURA Rapoarte — aplicatia JS (v2: paginare server-side + RPC-uri pentru totaluri)
   Depinde de: window.supabase (CDN) si window.ARAFURA_CONFIG (config.js).
*/

'use strict';

// ============================================================================
// CONSTANTE
// ============================================================================

const GESTIUNI = [
  { cod: '3',  nume: 'Tomis 3',            nume_full: 'Magazin Tomis 3',       tip: 'magazin' },
  { cod: '12', nume: 'Marvimex',           nume_full: 'Magazin Marvimex',      tip: 'magazin' },
  { cod: '16', nume: 'Medgidia',           nume_full: 'Magazin Medgidia',      tip: 'magazin' },
  { cod: '21', nume: 'Poarta 6',           nume_full: 'Magazin Poarta 6',      tip: 'magazin' },
  { cod: '32', nume: 'Babadag',            nume_full: 'Magazin Babadag',       tip: 'magazin' },
  { cod: '64', nume: 'Năvodari',           nume_full: 'Magazin Năvodari',      tip: 'magazin' },
  { cod: '10', nume: 'Depozit IT',         nume_full: 'Depozit Produse IT',    tip: 'depozit' },
  { cod: '40', nume: 'Showroom',           nume_full: 'Showroom',              tip: 'depozit' },
  { cod: '70', nume: 'Depozit Papetărie',  nume_full: 'Depozit Papetărie',     tip: 'depozit' },
];

const GEST_MAP = Object.fromEntries(GESTIUNI.map(g => [g.cod, g]));

const STARE_DISPLAY = {
  'lipsa':                          'Lipsă',
  'pe terminate':                   'Pe terminate',
  'stoc negativ – de verificat':    'Stoc negativ – de verificat',
};

const STARE_CLASA = {
  'lipsa':                          'lipsa',
  'pe terminate':                   'termin',
  'stoc negativ – de verificat':    'negativ',
};

const GRUPE = {
  '10': 'Produse IT',
  '20': 'Papetărie',
  '25': 'Cartele',
  '30': 'Carte',
  '45': 'Curăţenie',
  '50': 'Jucării',
};

const PAGINI = [
  { cod: 'pe-scurt',          titlu: 'Pe scurt' },
  { cod: 'lipsuri',           titlu: 'Lipsuri' },
  { cod: 'stagneaza',         titlu: 'Marfă care stagnează' },
  { cod: 'stocuri-negative',  titlu: 'Stocuri negative' },
  { cod: 'reglare-negative',  titlu: 'Reglare negative', doarReglare: true },
  { cod: 'retururi',          titlu: 'Retururi spre depozit', doarAdmin: true },
  { cod: 'stoc',              titlu: 'Stoc' },
  { cod: 'comenzi',           titlu: 'Comenzi la furnizori', doarComenzi: true },   // PLAN.md, secțiunea CM
  { cod: 'verificare-stocuri', titlu: 'Magazin vs. depozit' },
  { cod: 'inventar',          titlu: 'Inventar', doarAdmin: true },
  { cod: 'activitate',        titlu: 'Activitate', doarAdmin: true },
  { cod: 'mesaje',            titlu: 'Mesaje', doarMesaje: true },     // PLAN.md, secțiunea MS
];

// PAS 7 A: ce surse arată banda pe fiecare pagină (activitate nu are bandă).
const SURSE_PER_PAG = {
  'pe-scurt':         ['balanta', 'fisa', 'facturi', 'preturi', 'familii'],
  'lipsuri':          ['balanta', 'fisa', 'preturi'],
  'stagneaza':        ['balanta', 'fisa', 'facturi', 'preturi'],
  'stocuri-negative': ['balanta', 'fisa', 'preturi'],
  'retururi':         ['fisa'],
  'stoc':             ['balanta', 'preturi', 'facturi', 'familii'],
  'fisa':             ['balanta', 'fisa', 'facturi', 'preturi'],
};

const PAG_SIZE = 200;              // cate randuri pe pagina
const DL_BATCH = 1000;             // batch pentru download in bucla

// ============================================================================
// FORMATARE
// ============================================================================

const nfBani = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nfInt  = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 });
const nfProc = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function fmtBani(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '';
  return nfBani.format(Number(n)) + ' lei';
}
function fmtInt(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '';
  return nfInt.format(Number(n));
}
function fmtNr(n, zecimale) {
  // numere intregi fara zecimale (5, nu 5,00)
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '';
  return new Intl.NumberFormat('ro-RO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: zecimale ?? 2,
  }).format(Number(n));
}
function fmtProc(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '';
  return nfProc.format(Number(n) * 100) + '%';
}
function fmtData(d) {
  if (!d) return '';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '';
  const zz = String(date.getDate()).padStart(2, '0');
  const ll = String(date.getMonth() + 1).padStart(2, '0');
  return `${zz}.${ll}.${date.getFullYear()}`;
}
// Istoricul mișcărilor începe la 01.04.2024: o dată goală înseamnă „nicio mișcare de atunci”, nu o lipsă din program.
const FARA_INTRARE = 'fără intrare din 04.2024';
const FARA_VANZARE = 'fără vânzare din 04.2024';
function fmtDataOra(d) {
  if (!d) return '';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '';
  return fmtData(d) + ' ' + String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
}
function escapeHtml(s) {
  if (s === null || s === undefined) return '';
  return String(s).replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
}
// PAS 6 B: data scurtă zz.ll.aa (pentru coloane strâmte în tabele).
function fmtDataScurta(d) {
  if (!d) return '';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '';
  const zz = String(date.getDate()).padStart(2, '0');
  const ll = String(date.getMonth() + 1).padStart(2, '0');
  const aa = String(date.getFullYear()).slice(-2);
  return `${zz}.${ll}.${aa}`;
}
// PAS 6 D: normalizare pentru căutare — majuscule, fără diacritice, fără sedilă.
function normCautare(s) {
  if (!s) return '';
  let v = String(s).toLocaleUpperCase('ro');
  try { v = v.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch {}
  // Ş (U+015E) şi Ţ (U+0162) nu se descompun NFD — mapare manuală.
  return v.replace(/Ş/g, 'S').replace(/Ţ/g, 'T');
}
function gestiuneNume(cod) { return GEST_MAP[cod]?.nume || cod; }
function gestiuneNumeFull(cod) { return GEST_MAP[cod]?.nume_full || cod; }
function esteMagazin(cod) { return GEST_MAP[cod]?.tip === 'magazin'; }

// PAS 5 A: eticheta mica „cu TVA" / „fără TVA" (sub capul de coloană sau sub o cifră mare).
function etichetaTva(cuTva) {
  return `<small class="eticheta-tva">${cuTva ? 'cu TVA' : 'fără TVA'}</small>`;
}
// Capul de coloană în două rânduri: titlu + mică linie cu TVA. Folosit cu `thSortHtml`.
function capTva(titlu, cuTva) {
  return escapeHtml(titlu) + '<br>' + etichetaTva(cuTva);
}
// PAS 7 C: decide eticheta TVA pentru preţul de vânzare din listă.
//   scope:
//     'magazin'  → întotdeauna 'cu' (Lipsuri, Stocuri negative)
//     'depozit'  → întotdeauna 'fara'
//     'mix-pos'  → depinde de filtre.g + rânduri afişate
//   Returnează 'cu' | 'fara' | 'mix'.
function tvaScopPagina(filtre, randuri, scope) {
  if (scope === 'magazin') return 'cu';
  if (scope === 'depozit') return 'fara';
  if (filtre && filtre.g) return esteMagazin(filtre.g) ? 'cu' : 'fara';
  if (!randuri || randuri.length === 0) return 'cu';
  let areMag = false, areDep = false;
  for (const r of randuri) {
    if (esteMagazin(r.cod_depozit)) areMag = true; else areDep = true;
    if (areMag && areDep) return 'mix';
  }
  return areMag ? 'cu' : 'fara';
}
// Cap de coloană pentru „Preţ vz/buc" / „Preţ vânzare" cu eticheta corectă (fără „cu/fără TVA").
function capPretVz(titlu, filtre, randuri, scope) {
  const t = tvaScopPagina(filtre, randuri, scope);
  if (t === 'mix') return escapeHtml(titlu);  // niciun label; rândurile îşi pun singure eticheta
  return escapeHtml(titlu) + '<br>' + etichetaTva(t === 'cu');
}
// PAS 5 A / PAS 7 C: preţ de raft pentru un rând din ar_pozitii — depinde de tipul gestiunii.
//   `tvaPg` vine din capPretVz: când e 'mix', adăugăm eticheta pe fiecare rând.
function pretVzHtml(r, tvaPg) {
  const val = esteMagazin(r.cod_depozit) ? r.pret_lista : r.pret_lista_fara_tva;
  if (!val) return '';
  if (tvaPg === 'mix') return fmtBani(val) + ' ' + etichetaTva(esteMagazin(r.cod_depozit));
  return fmtBani(val);
}
function pretVzVal(r) {
  // pentru CSV (număr simplu, fără TVA suffix)
  return esteMagazin(r.cod_depozit) ? r.pret_lista : r.pret_lista_fara_tva;
}
// PAS 7 C: coloana „TVA" în CSV — „cu" la magazin, „fără" la depozit.
function pretVzTva(r) { return esteMagazin(r.cod_depozit) ? 'cu' : 'fără'; }
function stareBadge(stare) {
  if (!stare) return '';
  const cls = STARE_CLASA[stare] || '';
  const txt = STARE_DISPLAY[stare] || stare;
  return `<span class="badge ${cls}">${escapeHtml(txt)}</span>`;
}

function titluPagina(cod) {
  // Alias istoric: pagina „Căutare produse" s-a redenumit „Stoc" (PAS 4).
  if (cod === 'cautare') return 'Stoc';
  if (cod === 'fisa') return 'Fişa produsului';
  const p = PAGINI.find(x => x.cod === cod);
  return p ? p.titlu : (cod || 'pagină');
}

// PAS 7 A: banda „sursele folosite şi data lor".
//   Se cheamă pe fiecare pagină care are surse (nu pe Activitate).
//   Avertizare: sursă mai veche de 8 zile faţă de azi SAU balanţă ≠ fişă.
function bandaSurseHtml(codPag) {
  const tipuri = SURSE_PER_PAG[codPag];
  if (!tipuri || tipuri.length === 0) return '';
  const toate = stare.surse || {};
  const azi = new Date();
  azi.setHours(0, 0, 0, 0);
  const balData = toate.balanta?.data_pana_la || null;
  const fisaData = toate.fisa?.data_pana_la || null;
  const difBalFisa = (balData && fisaData && balData !== fisaData);

  const parti = tipuri.map(tip => {
    const s = toate[tip];
    if (!s) return `<span class="sursa-chip gol">${escapeHtml(tip)}: —</span>`;
    const d = s.data_pana_la ? new Date(s.data_pana_la) : null;
    const tooZileVeche = d && (azi - d) > 8 * 86400 * 1000;
    const avertBalFisa = difBalFisa && (tip === 'balanta' || tip === 'fisa');
    const avert = tooZileVeche || avertBalFisa;
    const titluTip = tip === 'balanta' ? s.eticheta : (s.eticheta || tip);
    const prefix = tip === 'balanta' ? ': ' : ': până la ';
    const titluHover = [
      s.incarcat_la ? ('încărcat ' + fmtDataOra(s.incarcat_la)) : null,
      s.fisier ? ('fișier: ' + s.fisier) : null,
      tooZileVeche ? 'sursă mai veche de 8 zile' : null,
      avertBalFisa ? 'balanţa şi fişa nu au aceeaşi dată' : null,
    ].filter(Boolean).join(' · ');
    return `<span class="sursa-chip${avert ? ' avert' : ''}"${titluHover ? ' title="'+escapeHtml(titluHover)+'"' : ''}>${escapeHtml(titluTip)}${prefix}<strong>${s.data_pana_la ? fmtData(s.data_pana_la) : '—'}</strong></span>`;
  });
  return `<div class="banda-surse" role="group" aria-label="Surse date">${parti.join('<span class="sep">·</span>')}</div>`;
}

async function incarcaSurse() {
  const { data } = await stare.client.rpc('ar_surse_lista');
  const map = {};
  for (const r of (data || [])) map[r.tip] = r;
  stare.surse = map;
}

function descriereActivitate(ev) {
  const act = ev.actiune;
  const pag = ev.pagina ? titluPagina(ev.pagina) : '';
  const det = ev.detalii || {};
  if (act === 'login') return 'a intrat';
  if (act === 'view' && pag) return 'a deschis „' + pag + '"';
  if (act === 'descarca') {
    const fis = det.fisier || 'lista';
    return 'a descărcat „' + fis + '"';
  }
  if (act === 'cautare' || det.q) return 'a căutat: ' + (det.q || '');
  if (act === 'ajutor') return 'a deschis instrucţiunile pentru „' + (pag || 'pagină') + '"';
  return act + (pag ? ' („' + pag + '")' : '');
}

// ============================================================================
// STARE GLOBALA
// ============================================================================

const stare = {
  client: null,
  utilizator: null,
  stareDatelor: null,
  surse: null,         // PAS 7 A: cache ar_surse { tip → row }
};

// PAS 6 C: cache pentru întoarcerea din fişa produsului.
//   Salvat la click pe un rând clickabil; folosit la următorul routeaza() dacă
//   hash-ul se potriveşte (venim înapoi din fişă).
const stareListe = {
  cache: null,         // { hash, continutHtml, filtreBarHtml, filtreBarDisplay, scrollY, codPlecare, reInit, ts }
  reInitLista: null,   // funcţie setată de fiecare pag* după render
};

// ============================================================================
// PAS 6 D: Dropdown cu căutare (furnizor + familie)
// ============================================================================
//   - Butonul vizibil arată valoarea curentă.
//   - Panou cu input de căutare + listă <ul>.
//   - Normalizare la potrivire (majuscule, fără diacritice).
//   - Săgeţi, Enter, Esc, click pe opţiune.
//   - Valoarea e ţinută într-un <input type=hidden> cu `name=...` — change
//     se dispatcheaza la selectie, ca filtrele-bar să se comporte identic cu
//     <select>-urile existente.

function selectCautabilHtml(name, titlu, val, optiuni) {
  // optiuni = [{val, txt}], prima opţiune e implicit „— toate —" / „— toţi —".
  const curent = optiuni.find(o => o.val === (val || '')) || optiuni[0] || { val: '', txt: '' };
  const lis = optiuni.map(o => {
    const n = normCautare(o.txt + ' ' + o.val);
    const activ = (o.val === (val || '')) ? ' activ' : '';
    return `<li role="option" data-val="${escapeHtml(o.val)}" data-norm="${escapeHtml(n)}" class="${activ.trim()}">${escapeHtml(o.txt)}</li>`;
  }).join('');
  return `<label class="filtre-cautabil"><span>${escapeHtml(titlu)}</span>
    <div class="sel-cautabil" data-name="${name}">
      <button type="button" class="sel-cautabil-trig">
        <span class="sel-cautabil-text">${escapeHtml(curent.txt)}</span>
        <span class="sage">▾</span>
      </button>
      <input type="hidden" name="${name}" value="${escapeHtml(val||'')}">
      <div class="sel-cautabil-panou" hidden>
        <input type="text" class="sel-cautabil-cauta" placeholder="caută…" autocomplete="off" />
        <ul class="sel-cautabil-lista" role="listbox">${lis}</ul>
      </div>
    </div></label>`;
}

function initSelecteCautabile(container) {
  const root = container || document;
  // Click în afara → închide toate panourile (o singură dată global).
  if (!document._selCautabilInitGlobal) {
    document._selCautabilInitGlobal = true;
    document.addEventListener('click', (ev) => {
      document.querySelectorAll('.sel-cautabil').forEach(sel => {
        const panou = sel.querySelector('.sel-cautabil-panou');
        if (panou && !panou.hidden && !sel.contains(ev.target)) panou.hidden = true;
      });
    });
  }
  root.querySelectorAll('.sel-cautabil').forEach(sel => {
    const trig   = sel.querySelector('.sel-cautabil-trig');
    const textEl = sel.querySelector('.sel-cautabil-text');
    const hidden = sel.querySelector('input[type=hidden]');
    const panou  = sel.querySelector('.sel-cautabil-panou');
    const cauta  = sel.querySelector('.sel-cautabil-cauta');
    const lista  = sel.querySelector('.sel-cautabil-lista');
    let activIdx = -1;

    const vizibile = () => [...lista.querySelectorAll('li:not([hidden])')];
    function setActiv(idx) {
      const vis = vizibile();
      vis.forEach(li => li.classList.remove('activ'));
      if (idx >= 0 && idx < vis.length) {
        vis[idx].classList.add('activ');
        vis[idx].scrollIntoView({ block: 'nearest' });
        activIdx = idx;
      } else activIdx = -1;
    }
    function filtreaza(q) {
      const qn = normCautare(q);
      lista.querySelectorAll('li').forEach(li => {
        const n = li.dataset.norm || '';
        li.hidden = qn && !n.includes(qn);
      });
      setActiv(vizibile().length > 0 ? 0 : -1);
    }
    function deschide() {
      panou.hidden = false;
      cauta.value = '';
      filtreaza('');
      setTimeout(() => cauta.focus(), 0);
    }
    function inchide() { panou.hidden = true; }
    function selecteaza(li) {
      if (!li) return;
      const v = li.dataset.val;
      const t = li.textContent;
      hidden.value = v;
      textEl.textContent = t;
      inchide();
      hidden.dispatchEvent(new Event('change', { bubbles: true }));
    }

    trig.addEventListener('click', (ev) => {
      ev.preventDefault();
      if (panou.hidden) deschide(); else inchide();
    });
    cauta.addEventListener('input', () => filtreaza(cauta.value));
    cauta.addEventListener('keydown', (ev) => {
      const vis = vizibile();
      if (ev.key === 'ArrowDown') { ev.preventDefault(); setActiv(Math.min(activIdx + 1, vis.length - 1)); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); setActiv(Math.max(activIdx - 1, 0)); }
      else if (ev.key === 'Enter')  { ev.preventDefault(); selecteaza(vis[activIdx] || vis[0]); }
      else if (ev.key === 'Escape') { ev.preventDefault(); inchide(); trig.focus(); }
    });
    lista.addEventListener('click', (ev) => {
      const li = ev.target.closest('li');
      if (li) selecteaza(li);
    });
  });
}

// PAS 6 C+D: ataşează schimbarea de rute la <select>/<input[name]> din filtre-bar.
//   Chemat din construiesteFiltreHTML (fresh render) şi din reInit (cache restore).
function atasareFiltreBarChange(barOpt) {
  const bar = barOpt || document.getElementById('filtre-bar');
  if (!bar) return;
  bar.querySelectorAll('[name]').forEach(el => {
    el.addEventListener('change', () => {
      const f = {};
      bar.querySelectorAll('[name]').forEach(x => { if (x.value) f[x.name] = x.value; });
      const ruta = location.hash.replace(/^#\//,'').split('?')[0];
      location.hash = '#/' + ruta + '?' + new URLSearchParams(f).toString();
    });
  });
}

// ============================================================================
// SUPABASE
// ============================================================================

function initClient() {
  const cfg = window.ARAFURA_CONFIG;
  if (!cfg || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY
      || cfg.SUPABASE_URL.includes('TODO') || cfg.SUPABASE_ANON_KEY.includes('TODO')) {
    document.body.innerHTML = '<div class="ecran-auth"><div class="card-login"><h1>Config lipsă</h1>' +
      '<p>Copiază <code>config.example.js</code> în <code>config.js</code> şi completează cheile din Supabase Studio.</p></div></div>';
    throw new Error('Config lipsa');
  }
  stare.client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  });
}

async function sessionCheck() {
  const { data: { session } } = await stare.client.auth.getSession();
  return session;
}

async function incarcaUtilizator() {
  const session = await sessionCheck();
  const email = session?.user?.email?.toLowerCase();
  if (!email) return null;
  const { data } = await stare.client.from('ar_utilizatori').select('*').eq('email', email).maybeSingle();
  return data;
}

async function logActivitate(pagina, actiune, detalii) {
  if (!stare.utilizator) return;
  try {
    await stare.client.from('ar_activitate').insert({
      email: stare.utilizator.email,
      pagina,
      actiune,
      detalii: detalii || null,
    });
  } catch (e) { /* non-fatal */ }
}

// ============================================================================
// AUTH / INTRARE
// ============================================================================

function afisLogin() {
  document.getElementById('ecran-auth').style.display = '';
  document.getElementById('aplicatie').style.display = 'none';
  document.getElementById('login-email').focus();
}

async function dupaLogin() {
  stare.utilizator = await incarcaUtilizator();
  if (!stare.utilizator) {
    const sess = await sessionCheck();
    const email = sess?.user?.email || '';
    document.getElementById('ecran-auth').style.display = 'none';
    document.getElementById('aplicatie').style.display = '';
    document.getElementById('continut').innerHTML =
      '<div class="mesaj danger">Nu ai acces. Vorbeşte cu Eugen.' +
      (email ? '<br><small>Autentificat ca ' + escapeHtml(email) + '</small>' : '') + '</div>';
    document.getElementById('meniu').innerHTML = '';
    return;
  }

  await Promise.all([incarcaStareDatelor(), incarcaSurse(), incarcaDreptReglare(), incarcaDreptMesaje(), incarcaLimiteImagini(), incarcaDreptComenzi()]);
  construiesteMeniu();
  puneMesajeSus();
  document.getElementById('ecran-auth').style.display = 'none';
  document.getElementById('aplicatie').style.display = '';
  document.getElementById('user-nume').textContent = stare.utilizator.nume;
  await logActivitate(null, 'login');
  routeaza();
}

// Reglare negative (PLAN.md, faza C: RN-C14): cine vede pagina — reglatorii și adminul. Fără răspuns → pagina nu apare.
async function incarcaDreptReglare() {
  try {
    const { data, error } = await stare.client.rpc('ar_rn_drept');
    stare.dreptReglare = error ? null : data;
  } catch (e) { stare.dreptReglare = null; }
}
// Comenzi la furnizori (PLAN.md, CM-8): cine vede pagina — oamenii de pe lista de comenzi și adminii. Prin acțiuni.
async function incarcaDreptComenzi() {
  try {
    const r = window.Actiuni ? await Actiuni.executa(stare.client, 'comenzi_drept') : { ok: false };
    stare.dreptComenzi = r.ok ? r.rezultat : null;
  } catch (e) { stare.dreptComenzi = null; }
}
function incarcaComenziPagina() {
  if (window.ComenziPagina) return Promise.resolve(window.ComenziPagina);
  return new Promise((ok, nu) => {
    const sc = document.createElement('script');
    sc.src = 'comenzi/comenzi.js?v=20261223d';
    sc.onload = () => window.ComenziPagina ? ok(window.ComenziPagina) : nu(new Error('comenzi.js nu s-a încărcat'));
    sc.onerror = () => { sc.remove(); nu(new Error('nu pot încărca comenzi.js (internet?)')); };
    document.head.appendChild(sc);
  });
}
async function pagComenzi(filtre) {
  const continut = document.getElementById('continut');
  if (!stare.dreptComenzi || !stare.dreptComenzi.vede) {
    continut.innerHTML = '<h2 class="titlu-pagina">Comenzi la furnizori</h2>'
      + '<div class="mesaj">Pagina de comenzi e numai pentru oamenii care fac comenzi la furnizori.</div>';
    return;
  }
  const P = await incarcaComenziPagina();
  await P.pagina(filtre);
}
function incarcaReglarePagina() {
  if (window.ReglarePagina) return Promise.resolve(window.ReglarePagina);
  return new Promise((ok, nu) => {
    const sc = document.createElement('script');
    sc.src = 'reglare/reglare.js?v=20261217h';
    sc.onload = () => window.ReglarePagina ? ok(window.ReglarePagina) : nu(new Error('reglare.js nu s-a încărcat'));
    sc.onerror = () => { sc.remove(); nu(new Error('nu pot încărca reglare.js (internet?)')); };
    document.head.appendChild(sc);
  });
}
async function pagReglareNegative(filtre) {
  const P = await incarcaReglarePagina();
  await P.pagina(filtre);
}

async function incarcaStareDatelor() {
  const { data } = await stare.client.from('ar_stare').select('*').eq('k', 1).maybeSingle();
  stare.stareDatelor = data;
}

// Pagină încuiată pentru utilizatorul curent: numai adminii (Inventar, Activitate, Retururi)
// sau numai reglatorii și adminii (Reglare negative).
function paginaBlocata(cod) {
  const p = PAGINI.find(x => x.cod === cod);
  if (!p) return false;
  if (p.doarAdmin && stare.utilizator?.rol !== 'admin') return true;
  if (p.doarReglare && !stare.dreptReglare?.vede) return true;
  return false;
}

function construiesteMeniu() {
  const meniu = document.getElementById('meniu');
  meniu.innerHTML = '';
  for (const p of PAGINI) {
    // 20.12 (Eugen): paginile încuiate rămân în bară, cu lacăt, dar nu se deschid.
    if (paginaBlocata(p.cod)) {
      const b = document.createElement('a');
      b.href = '#/' + p.cod;
      b.className = 'blocat';
      b.title = 'Nu ai acces la această pagină';
      b.textContent = '🔒 ' + p.titlu;
      b.dataset.cod = p.cod;
      meniu.appendChild(b);
      continue;
    }
    if (p.doarMesaje && !stare.mesaje?.scrie) continue;           // MS, decizia M9
    if (p.doarComenzi && !stare.dreptComenzi?.vede) continue;     // CM-8: lista de comenzi și adminii
    const a = document.createElement('a');
    a.href = '#/' + p.cod;
    const n = p.cod === 'mesaje' && window.MesajeLogica ? MesajeLogica.eticheteMeniu(stare.mesaje) : 0;
    a.textContent = n ? `${p.titlu} (${n})` : p.titlu;
    a.dataset.cod = p.cod;
    meniu.appendChild(a);
  }
}

function marcheazaMeniu(cod) {
  document.querySelectorAll('#meniu a').forEach(a => {
    a.classList.toggle('activ', a.dataset.cod === cod);
  });
}

// ============================================================================
// ROUTING
// ============================================================================

async function routeaza() {
  inchideInstructiuni();          // „Înapoi" al browserului cu fereastra de instrucţiuni deschisă
  document.title = document.title.replace(/^\(\d+\)\s*/, '');   // „(N)” de la codurile de clarificat
  opresteInventarTimer();         // pagina Inventar îşi cere singură datele la 10 s; la plecare se opreşte
  if (window.ReglarePagina) window.ReglarePagina.opreste();   // reglarea: ce făcea pagina veche nu mai desenează
  if (window.ComenziPagina) window.ComenziPagina.opreste();   // comenzile: salvează ce era nesalvat, nu mai desenează
  const h = location.hash || '#/pe-scurt';
  const fara = h.replace(/^#\//, '');
  const [rutaBruta, qs] = fara.split('?');
  let [ruta, param] = rutaBruta.split('/');
  // Alias istoric: #/cautare → #/stoc (PAS 4). Pastreaza parametrii.
  if (ruta === 'cautare') {
    location.replace('#/stoc' + (qs ? '?' + qs : ''));
    return;
  }

  // PAS 6 C: cache hit — venim înapoi din fişă pe aceeaşi listă.
  // Restaurăm HTML-ul salvat, reataşăm listenerii, repoziţionăm scroll-ul
  // şi marcăm scurt rândul din care s-a plecat. NU re-cerem datele.
  if (stareListe.cache && stareListe.cache.hash === h
      && (Date.now() - stareListe.cache.ts) < 30 * 60 * 1000) {
    const c = stareListe.cache;
    stareListe.cache = null;
    const continut = document.getElementById('continut');
    const bar = document.getElementById('filtre-bar');
    continut.innerHTML = c.continutHtml;
    bar.innerHTML = c.filtreBarHtml;
    bar.style.display = c.filtreBarDisplay;
    marcheazaMeniu(ruta);
    // Logul e „fire-and-forget" aici — un await pe insert-ul Supabase ar întârzia
    // restaurarea scroll-ului cu sute de ms.
    logActivitate(ruta, 'view', Object.assign({ cache: 1 }, Object.fromEntries(new URLSearchParams(qs || ''))));
    // Filtre-bar: re-ataşăm dropdown-urile cu căutare şi listener-ul de schimbare
    // rută pe DOM-ul proaspăt din innerHTML (listenerii originali s-au pierdut).
    initSelecteCautabile(bar);
    atasareFiltreBarChange(bar);
    // sortarea pe coloane: marcajul „deja legat" a venit odată cu HTML-ul, dar ascultătorii nu
    continut.querySelectorAll('table[data-sort-init]').forEach(tb => delete tb.dataset.sortInit);
    if (typeof c.reInit === 'function') {
      try { c.reInit(); } catch (e) { console.error('[reInit lista]', e); }
    }
    requestAnimationFrame(() => {
      // Scroll-ul ferestrei.
      window.scrollTo(0, c.scrollY);
      // Scroll-ul fiecărui .tabel-wrap (vertical + orizontal — Stoc – Pe produs).
      const wraps = [...continut.querySelectorAll('.tabel-wrap')];
      wraps.forEach((w, i) => {
        const s = c.scrollWraps?.[i];
        if (s) {
          if (typeof s.scrollTop  === 'number') w.scrollTop  = s.scrollTop;
          if (typeof s.scrollLeft === 'number') w.scrollLeft = s.scrollLeft;
        }
      });
      // Rândul de plecare — adăugăm clasa imediat (în acelaşi rAF),
      // iar visibility-check-ul se face pe baza măsurătorilor DE DUPĂ
      // setarea scroll-urilor, pentru că browserul a terminat aplicarea lor
      // până la momentul `getBoundingClientRect()`.
      if (c.codPlecare) {
        const row = continut.querySelector('tr.clickabil[data-cod="' + CSS.escape(c.codPlecare) + '"]');
        if (row) {
          row.classList.add('rand-plecare');
          // Verificăm doar vizibilitatea VERTICALĂ: rândul în Stoc – Pe produs
          // e mai lat decât fereastra (primele coloane sunt sticky, scroll
          // lateral e păstrat separat), deci nu are sens să cerem rect.right ≤ vw.
          const rr = row.getBoundingClientRect();
          const vh = window.innerHeight || document.documentElement.clientHeight;
          const vizibilVertical = rr.top >= 0 && rr.bottom <= vh;
          if (!vizibilVertical) row.scrollIntoView({ block: 'center' });
          setTimeout(() => row.classList.remove('rand-plecare'), 2500);
        }
      }
    });
    return;
  }
  // Navigare efectivă. NU ştergem cache-ul când intrăm într-o fişă, altfel la
  // „Înapoi" nu mai avem ce restaura. La orice altă rută (altă listă, Pe scurt,
  // Activitate…) cache-ul listei precedente devine irelevant → îl eliberăm.
  if (ruta !== 'fisa') {
    stareListe.cache = null;
  }

  const filtre = Object.fromEntries(new URLSearchParams(qs || ''));
  marcheazaMeniu(ruta);
  document.getElementById('filtre-bar').style.display = 'none';
  document.getElementById('continut').innerHTML = '<div class="incarca">Se încarcă…</div>';

  await logActivitate(ruta, 'view', filtre);

  if (paginaBlocata(ruta)) {
    document.getElementById('continut').innerHTML =
      '<div class="mesaj">🔒 Nu ai acces la această pagină. Vorbeşte cu Eugen.</div>';
    return;
  }

  try {
    switch (ruta) {
      case 'pe-scurt':         await pagPeScurt(); break;
      case 'lipsuri':          await pagLipsuri(filtre); break;
      case 'stagneaza':        await pagStagneaza(filtre); break;
      case 'stocuri-negative': await pagStocuriNegative(filtre); break;
      case 'retururi':         await pagRetururi(filtre); break;
      case 'stoc':             await pagStoc(filtre); break;
      case 'fisa':             await pagFisa(param, filtre); break;
      case 'verificare-stocuri': await pagVerificareStocuri(filtre); break;
      case 'inventar':         await pagInventar(filtre); break;
      case 'reglare-negative': await pagReglareNegative(filtre); break;
      case 'comenzi':          await pagComenzi(filtre); break;
      case 'activitate':       await pagActivitate(filtre); break;
      case 'mesaje':           await pagMesaje(); break;
      default:                 await pagPeScurt(); break;
    }
    // Instrucţiuni (PLAN.md, decizia 103): butonul „? Cum se foloseşte" lângă titlu, pus o singură dată aici.
    puneButonInstructiuni(PAGINI.some(p => p.cod === ruta) || ruta === 'fisa' ? ruta : 'pe-scurt');
    puneMesajeSus();
    // PAS 7 A: sub titlul paginii, inject banda cu sursele folosite.
    if (SURSE_PER_PAG[ruta]) {
      const continut = document.getElementById('continut');
      // Pe pagina „Fişa produsului", punem banda SUB blocul fisa-antet (nu între
      // h2 şi meta) ca să rămână „titlu + meta" compact, iar banda e separată.
      const target = (ruta === 'fisa')
        ? continut.querySelector('.fisa-antet')
        : continut.querySelector('h2.titlu-pagina');
      if (target && !continut.querySelector('.banda-surse')) {
        target.insertAdjacentHTML('afterend', bandaSurseHtml(ruta));
      }
    }
  } catch (e) {
    console.error(e);
    document.getElementById('continut').innerHTML = '<div class="mesaj danger">Eroare la încărcarea paginii:<br>' + escapeHtml(e.message || String(e)) + '</div>';
  }
}

window.addEventListener('hashchange', routeaza);

// ============================================================================
// INSTRUCŢIUNI DE FOLOSIRE (PLAN.md, deciziile 100–110). Textele: instructiuni.js.
// ============================================================================

function instructiuniPentru(cod) {
  const I = window.ARAFURA_INSTRUCTIUNI;
  if (!I || !I.pagini || !Object.prototype.hasOwnProperty.call(I.pagini, cod)) return null;
  const t = I.pagini[cod];
  return (I.sectiuni || []).some(s => t[s.cheie] && String(t[s.cheie]).trim()) ? t : null;
}

function puneButonInstructiuni(cod) {
  if (!instructiuniPentru(cod)) return;
  if (typeof HTMLDialogElement === 'undefined' || !('showModal' in HTMLDialogElement.prototype)) return;
  const continut = document.getElementById('continut');
  const titlu = cod === 'fisa' ? continut.querySelector('.fisa-antet h2') : continut.querySelector('h2.titlu-pagina');
  if (!titlu || titlu.querySelector('.btn-ajutor')) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn-ajutor';
  b.dataset.ajutor = cod;
  b.textContent = '? Cum se foloseşte';
  titlu.appendChild(b);
}

function fereastraInstructiuni() {
  let d = document.getElementById('fereastra-ajutor');
  if (d) return d;
  d = document.createElement('dialog');
  d.id = 'fereastra-ajutor';
  d.className = 'fereastra-ajutor';
  d.setAttribute('aria-labelledby', 'ajutor-titlu');
  d.innerHTML = `
    <div class="ajutor-panou">
      <div class="ajutor-antet">
        <h2 id="ajutor-titlu"></h2>
        <button type="button" class="ajutor-x" aria-label="Închide">×</button>
      </div>
      <div class="ajutor-corp"></div>
      <div class="ajutor-subsol"><button type="button" class="btn-mic ajutor-inchide">Închide</button></div>
    </div>`;
  d.querySelector('.ajutor-x').addEventListener('click', () => d.close());
  d.querySelector('.ajutor-inchide').addEventListener('click', () => d.close());
  // fundal = apăsare ŞI ridicare pe <dialog> însuşi (nu pe panou), ca selectarea textului să nu închidă fereastra
  let jos = null;
  d.addEventListener('mousedown', e => { jos = e.target; });
  d.addEventListener('click', e => { if (e.target === d && jos === d) d.close(); jos = null; });
  d.addEventListener('close', () => document.documentElement.classList.remove('ajutor-deschis'));
  document.body.appendChild(d);
  return d;
}

function deschideInstructiuni(cod) {
  const t = instructiuniPentru(cod);
  if (!t) return;
  const I = window.ARAFURA_INSTRUCTIUNI;
  const d = fereastraInstructiuni();
  d.querySelector('#ajutor-titlu').textContent = 'Cum se foloseşte: ' + (t.titlu || titluPagina(cod));
  const parti = (I.sectiuni || []).filter(s => t[s.cheie] && String(t[s.cheie]).trim())
    .map(s => '<section><h3></h3>' + t[s.cheie] + '</section>');
  if (I.comun) parti.push('<section class="ajutor-comun"><h3></h3>' + I.comun + '</section>');
  const corp = d.querySelector('.ajutor-corp');
  corp.innerHTML = parti.join('');           // textele vin numai din instructiuni.js, scrise de noi
  const titluri = (I.sectiuni || []).filter(s => t[s.cheie] && String(t[s.cheie]).trim()).map(s => s.titlu);
  if (I.comun) titluri.push('Valabil pe toate paginile');
  corp.querySelectorAll('section > h3').forEach((h, i) => { h.textContent = titluri[i] || ''; });
  corp.scrollTop = 0;
  document.documentElement.classList.add('ajutor-deschis');
  d.showModal();
  logActivitate(cod, 'ajutor');
}

function inchideInstructiuni() {
  const d = document.getElementById('fereastra-ajutor');
  if (d && d.open) d.close();
}

// ============================================================================
// MESAJE — „Scrie o problemă sau o idee” (PLAN.md, secțiunea MS; deciziile M1–M15)
// ============================================================================

async function incarcaDreptMesaje() {
  try {
    const { data, error } = await stare.client.rpc('ar_msg_drept');
    stare.mesaje = error ? null : data;
  } catch (e) { stare.mesaje = null; }
}

function poateDialog() {
  return typeof HTMLDialogElement !== 'undefined' && 'showModal' in HTMLDialogElement.prototype;
}

// ---------------------------------------------------------------- MI: imagini în mesaje (PLAN.md, secțiunea MI)
// stare.mesajeImagini = limitele din bază; null = funcția nu e în bază → nimic despre imagini pe ecran (I15).
async function incarcaLimiteImagini() {
  try {
    const { data, error } = await stare.client.rpc('ar_msg_img_limite');
    stare.mesajeImagini = error || !data || !window.MesajeLogica ? null : MesajeLogica.limiteImg(data);
  } catch (e) { stare.mesajeImagini = null; }
}

const textEroareMesaj = e => String((e && e.message) || e || '').replace(/^mesaje: /, '');
const NU_POT_CITI = 'Nu pot citi imaginea asta. Fă o captură de ecran sau salveaz-o ca JPG ori PNG.';

async function citesteImagine(fisier) {
  if (typeof createImageBitmap === 'function') {
    try {
      const b = await createImageBitmap(fisier, { imageOrientation: 'from-image' });
      return { sursa: b, l: b.width, i: b.height, inchide: () => { if (b.close) b.close(); } };
    } catch (e) { /* încercăm cu <img> */ }
  }
  const url = URL.createObjectURL(fisier);
  try {
    const im = await new Promise((ok, rau) => { const x = new Image(); x.onload = () => ok(x); x.onerror = rau; x.src = url; });
    return { sursa: im, l: im.naturalWidth, i: im.naturalHeight, inchide: () => URL.revokeObjectURL(url) };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw new MesajeLogica.Refuz(NU_POT_CITI);
  }
}

function jpegDin(sursa, l, i, calitate) {
  const c = document.createElement('canvas');
  c.width = l; c.height = i;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';                       // fond alb sub transparență
  g.fillRect(0, 0, l, i);
  g.drawImage(sursa, 0, 0, l, i);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', calitate));
}

// MI-6: imaginea micșorată (JPEG) + miniatura, gata de urcat
async function pregatesteImagine(fisier) {
  const lim = stare.mesajeImagini || MesajeLogica.IMG;
  const r = await citesteImagine(fisier);
  try {
    if (!(r.l > 0 && r.i > 0)) throw new MesajeLogica.Refuz(NU_POT_CITI);
    let mare = null, dim = null;
    for (const t of MesajeLogica.trepte(lim)) {
      dim = MesajeLogica.dimensiuni(r.l, r.i, t.latura);
      const b = await jpegDin(r.sursa, dim.latime, dim.inaltime, t.calitate);
      if (!b || b.type !== 'image/jpeg') throw new MesajeLogica.Refuz(NU_POT_CITI);
      if (b.size <= lim.octeti_tinta) { mare = b; break; }
    }
    if (!mare) throw new MesajeLogica.Refuz('Imaginea e prea mare. Taie din ea sau fă o captură mai mică.');
    const dm = MesajeLogica.dimensiuni(r.l, r.i, lim.latura_mica);
    let mica = await jpegDin(r.sursa, dm.latime, dm.inaltime, 0.7);
    if (mica && mica.size > lim.octeti_mica_max) mica = await jpegDin(r.sursa, dm.latime, dm.inaltime, 0.5);
    if (!mica || mica.type !== 'image/jpeg' || mica.size > lim.octeti_mica_max) throw new MesajeLogica.Refuz(NU_POT_CITI);
    return { mare, mica, latime: dim.latime, inaltime: dim.inaltime };
  } finally { r.inchide(); }
}

async function urcaImagine(p) {
  const b64 = async b => MesajeLogica.b64DinOcteti(new Uint8Array(await b.arrayBuffer()));
  const { data, error } = await stare.client.rpc('ar_msg_imagine_pune',
    { p_mare: await b64(p.mare), p_mica: await b64(p.mica), p_latime: p.latime, p_inaltime: p.inaltime });
  if (error) throw new Error(textEroareMesaj(error));
  return data;
}

// adresa blob: a unei imagini din bază (mica = miniatura); ținută într-un Map cât e deschisă pagina
function adresaImagine(id, mica) {
  if (!stare.mesajeImgAdrese) stare.mesajeImgAdrese = new Map();
  const harta = stare.mesajeImgAdrese, k = id + (mica ? 'm' : 'M');
  let p = harta.get(k);
  if (!p) {
    p = (async () => {
      const { data, error } = await stare.client.rpc('ar_msg_imagine', { p_id: Number(id), p_mica: !!mica });
      if (error) throw new Error(textEroareMesaj(error));
      const u8 = MesajeLogica.octetiDinB64(data);
      if (!MesajeLogica.esteJpeg(u8)) throw new Error('imaginea nu e bună');
      return URL.createObjectURL(new Blob([u8], { type: 'image/jpeg' }));
    })();
    harta.set(k, p);
    p.catch(() => { if (harta.get(k) === p) harta.delete(k); });   // se poate reîncerca
  }
  return p;
}

// fișierele-imagine din Ctrl+V; dacă în clipboard e și text (de ex. o celulă din Excel), se lipește textul
function imaginiDinClipboard(cd) {
  if (!cd) return [];
  if (Array.from(cd.types || []).includes('text/plain')) return [];
  let f = Array.from(cd.files || []);
  if (!f.length) f = Array.from(cd.items || []).filter(x => x.kind === 'file').map(x => x.getAsFile()).filter(Boolean);
  return f.some(x => MesajeLogica.esteImagine(x.type)) ? f : [];
}

// ciorna de imagini: [{ cheie, mare, mica, latime, inaltime, adresa (blob: al miniaturii), idBaza }]
// (cele păstrate din răspuns au numai idBaza și pastrata: true)
function deseneazaCiorna(cont, lista, scoate) {
  cont.textContent = '';
  for (const x of lista) {
    const s = document.createElement('span');
    s.className = 'mesaj-img';
    const im = document.createElement('img');
    im.alt = 'Imagine ataşată';
    if (x.adresa) im.src = x.adresa;
    else if (x.idBaza) adresaImagine(x.idBaza, true).then(a => { im.src = a; }, () => { s.classList.add('msg-img-rau'); });
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mesaj-img-x';
    b.title = 'Scoate imaginea';
    b.setAttribute('aria-label', 'Scoate imaginea');
    b.textContent = '×';
    b.addEventListener('click', () => scoate(x));
    s.append(im, b);
    cont.appendChild(s);
  }
}

function scoateDinCiorna(lista, x) {
  const k = lista.indexOf(x);
  if (k >= 0) lista.splice(k, 1);
  if (x.adresa) URL.revokeObjectURL(x.adresa);
}

// pregătește fișierele pe rând și le pune în ciornă; scrie(text, reusit) arată starea;
// ocupat(+1) / ocupat(-1): câte pregătiri sunt pe drum (pot fi mai multe lipiri una după alta)
async function adaugaInCiorna(lista, fisiere, scrie, redeseneaza, ocupat) {
  const lim = stare.mesajeImagini;
  if (!lim) return;
  const { primite, refuz } = MesajeLogica.cateIncap(lista.length, fisiere, lim);
  if (!primite.length) { scrie(refuz, false); return; }
  ocupat(1);
  let rau = '';
  try {
    for (const f of primite) {
      scrie('Pregătesc imaginea…', true);
      try {
        const p = await pregatesteImagine(f);
        if (lista.length >= lim.pe_mesaj) { rau = 'Cel mult ' + lim.pe_mesaj + ' imagini la un mesaj.'; break; }
        p.cheie = Date.now() + Math.random();
        p.adresa = URL.createObjectURL(p.mica);
        p.idBaza = null;
        lista.push(p);
        redeseneaza();
      } catch (e) { rau = e instanceof MesajeLogica.Refuz ? e.message : NU_POT_CITI; }
    }
  } finally { ocupat(-1); }
  scrie([rau, refuz].filter(Boolean).join(' '), false);
}

// urcă ce nu e încă în bază, pe rând; întoarce lista de id-uri
async function urcaCiorna(lista, scrie) {
  for (let k = 0; k < lista.length; k++) {
    const x = lista[k];
    if (x.idBaza) continue;
    scrie(`Trimit imaginea ${k + 1} din ${lista.length}…`, true);
    x.idBaza = await urcaImagine(x);
  }
  return lista.map(x => x.idBaza);
}

function golesteCiorna(lista) {
  for (const x of lista.splice(0)) if (x.adresa) URL.revokeObjectURL(x.adresa);
}

// MI-8: miniaturile se cer numai când ajung pe ecran
function incarcaMiniaturi(cont) {
  if (stare.mesajeObs) { stare.mesajeObs.disconnect(); stare.mesajeObs = null; }
  if (!cont) return;
  const butoane = Array.from(cont.querySelectorAll('.msg-img[data-img]'));
  if (!butoane.length) return;
  const pune = b => adresaImagine(b.dataset.img, true).then(a => {
    const im = document.createElement('img');
    im.alt = 'Imagine din mesaj';
    im.loading = 'lazy';
    im.src = a;
    b.textContent = '';
    b.appendChild(im);
  }, () => { b.classList.add('msg-img-rau'); b.textContent = 'nu s-a încărcat'; });
  if (typeof IntersectionObserver === 'undefined') {
    butoane.reduce((p, b) => p.then(() => pune(b)), Promise.resolve());
    return;
  }
  const obs = new IntersectionObserver(intrari => intrari.forEach(x => {
    if (x.isIntersecting) { obs.unobserve(x.target); pune(x.target); }
  }), { rootMargin: '200px' });
  butoane.forEach(b => obs.observe(b));
  stare.mesajeObs = obs;
}

// MI-8: imaginea mare, într-o fereastră
function arataImagine(id) {
  if (!poateDialog()) return;
  let d = document.getElementById('fereastra-imagine');
  if (!d) {
    d = document.createElement('dialog');
    d.id = 'fereastra-imagine';
    d.className = 'fereastra-ajutor fereastra-imagine';
    d.setAttribute('aria-label', 'Imagine');
    d.innerHTML = `
      <div class="ajutor-panou">
        <div class="ajutor-antet"><h2>Imagine</h2><button type="button" class="ajutor-x" aria-label="Închide">×</button></div>
        <div class="ajutor-corp"><img class="imagine-mare" alt="Imagine din mesaj"><p class="mic imagine-eroare"></p></div>
        <div class="ajutor-subsol"><button type="button" class="btn-mic imagine-inchide">Închide</button></div>
      </div>`;
    d.querySelector('.ajutor-x').addEventListener('click', () => d.close());
    d.querySelector('.imagine-inchide').addEventListener('click', () => d.close());
    let jos = null;
    d.addEventListener('mousedown', e => { jos = e.target; });
    d.addEventListener('click', e => { if (e.target === d && jos === d) d.close(); jos = null; });
    document.body.appendChild(d);
  }
  const im = d.querySelector('.imagine-mare'), er = d.querySelector('.imagine-eroare');
  const tok = {};
  d._tok = tok;
  let gata = false;
  er.textContent = '';
  im.removeAttribute('src');
  adresaImagine(id, true).then(a => { if (d._tok === tok && !gata) im.src = a; }, () => {});
  adresaImagine(id, false).then(a => { if (d._tok === tok) { gata = true; im.src = a; } },
    () => { if (d._tok === tok) er.textContent = 'Imaginea nu s-a încărcat. Încearcă din nou.'; });
  if (!d.open) d.showModal();
}

// la „Ieşire”: nimic din imagini nu rămâne pentru omul următor
function golesteImaginiMesaje() {
  if (stare.mesajeObs) { stare.mesajeObs.disconnect(); stare.mesajeObs = null; }
  if (stare.mesajeImgAdrese) {
    stare.mesajeImgAdrese.forEach(p => p.then(a => URL.revokeObjectURL(a), () => {}));
    stare.mesajeImgAdrese = null;
  }
  if (stare.mesajImagini) golesteCiorna(stare.mesajImagini);
  stare.mesajImagini = [];                             // tablou nou: o pregătire rămasă pe drum nu ajunge la omul următor
  stare.mesajImgPregatesc = 0;
  stare.mesajImgTrimit = false;
  for (const k of Object.keys(stare.mesajeRaspunsImg || {})) golesteCiorna(stare.mesajeRaspunsImg[k].lista);
  stare.mesajeRaspunsImg = {};
  stare.mesajeImagini = null;
  const d = document.getElementById('fereastra-imagine');
  if (d && d.open) d.close();
}

// butonul de sus (M9) și banda „Ai N răspunsuri” (M6)
function puneMesajeSus() {
  const b = document.getElementById('btn-mesaj'), banda = document.getElementById('banda-mesaje');
  const are = !!(stare.utilizator && stare.mesaje?.scrie && window.MesajeLogica);
  if (b) b.style.display = are && poateDialog() ? '' : 'none';
  if (!banda) return;
  const n = are ? Number(stare.mesaje.raspunsuri_noi) || 0 : 0;
  const peMesaje = (location.hash || '').startsWith('#/mesaje');
  if (n > 0 && !peMesaje) {
    banda.innerHTML = `Ai ${n} ${n === 1 ? 'răspuns' : 'răspunsuri'} la mesajele tale — <a href="#/mesaje">vezi</a>`;
    banda.style.display = '';
  } else {
    banda.style.display = 'none';
    banda.innerHTML = '';
  }
}

function fereastraMesaj() {
  let d = document.getElementById('fereastra-mesaj');
  if (d) return d;
  d = document.createElement('dialog');
  d.id = 'fereastra-mesaj';
  d.className = 'fereastra-ajutor';
  d.setAttribute('aria-labelledby', 'mesaj-titlu');
  d.innerHTML = `
    <div class="ajutor-panou">
      <div class="ajutor-antet">
        <h2 id="mesaj-titlu">Scrie o problemă sau o idee</h2>
        <button type="button" class="ajutor-x" aria-label="Închide">×</button>
      </div>
      <div class="ajutor-corp">
        <p class="mic">Pagina: <span class="mesaj-pagina"></span></p>
        <p><label><input type="radio" name="mesaj-fel" value="problema" checked> Problemă</label>
           <label><input type="radio" name="mesaj-fel" value="imbunatatire"> Îmbunătăţire</label></p>
        <textarea class="mesaj-text" maxlength="4000" rows="7" placeholder="Ce nu merge sau ce ai vrea altfel?"></textarea>
        <div class="mesaj-imagini-zona" hidden>
          <div class="mesaj-imagini"></div>
          <button type="button" class="btn-mic mesaj-adauga-img">Adaugă o imagine</button>
          <input type="file" class="mesaj-fisier" accept="image/*" multiple hidden>
          <p class="mic mesaj-img-sfat"></p>
        </div>
        <p class="eroare mesaj-eroare"></p>
      </div>
      <div class="ajutor-subsol">
        <button type="button" class="btn-mic mesaj-trimite">Trimite</button>
        <button type="button" class="btn-mic mesaj-renunta">Renunţă</button>
      </div>
    </div>`;
  d.querySelector('.ajutor-x').addEventListener('click', () => d.close());
  d.querySelector('.mesaj-renunta').addEventListener('click', () => d.close());   // M13: textul rămâne
  let jos = null;
  d.addEventListener('mousedown', e => { jos = e.target; });
  d.addEventListener('click', e => { if (e.target === d && jos === d) d.close(); jos = null; });
  d.querySelector('.mesaj-trimite').addEventListener('click', () => trimiteMesaj(d));
  // MI-7: imagini lipite, trase sau alese
  const zona = d.querySelector('.mesaj-imagini-zona'), fis = d.querySelector('.mesaj-fisier');
  const adauga = f => {
    if (stare.mesajImgTrimit) return;                  // cât se trimite nu se mai primesc imagini
    return adaugaInCiorna(stare.mesajImagini, f, (t, ok) => scrieInMesaj(d, t, ok), () => deseneazaCiornaMesaj(d),
      n => { stare.mesajImgPregatesc = Math.max(0, (stare.mesajImgPregatesc || 0) + n); butoaneMesaj(d); });
  };
  d.addEventListener('paste', e => {
    if (!stare.mesajeImagini) return;
    const f = imaginiDinClipboard(e.clipboardData);
    if (!f.length) return;
    e.preventDefault();
    adauga(f);
  });
  d.querySelector('.mesaj-adauga-img').addEventListener('click', () => fis.click());
  fis.addEventListener('change', () => { const f = Array.from(fis.files || []); fis.value = ''; if (stare.mesajeImagini) adauga(f); });
  d.addEventListener('dragover', e => { e.preventDefault(); if (stare.mesajeImagini) zona.classList.add('trage'); });
  d.addEventListener('dragleave', e => { if (e.target === zona || e.target === d) zona.classList.remove('trage'); });
  d.addEventListener('drop', e => {
    e.preventDefault();                       // browserul să nu deschidă fișierul în locul paginii
    zona.classList.remove('trage');
    if (stare.mesajeImagini && e.dataTransfer) adauga(Array.from(e.dataTransfer.files || []));
  });
  document.body.appendChild(d);
  return d;
}

function scrieInMesaj(d, text, reusit) {
  const er = d.querySelector('.mesaj-eroare');
  er.classList.toggle('reusit', !!reusit && !!text);
  er.textContent = text || '';
}

function butoaneMesaj(d) {
  const lim = stare.mesajeImagini;
  d.querySelector('.mesaj-trimite').disabled = !!stare.mesajImgTrimit || (stare.mesajImgPregatesc || 0) > 0;
  d.querySelector('.mesaj-adauga-img').disabled = !lim || !!stare.mesajImgTrimit || (stare.mesajImagini || []).length >= lim.pe_mesaj;
}

function deseneazaCiornaMesaj(d) {
  if (!stare.mesajImagini) stare.mesajImagini = [];
  deseneazaCiorna(d.querySelector('.mesaj-imagini'), stare.mesajImagini, x => {
    if (stare.mesajImgTrimit) return;
    scoateDinCiorna(stare.mesajImagini, x);
    deseneazaCiornaMesaj(d);
  });
  butoaneMesaj(d);
}

function deschideMesaj() {
  const d = fereastraMesaj();
  const pag = MesajeLogica.paginaDinHash(location.hash);
  d.dataset.pagina = pag;
  d.querySelector('.mesaj-pagina').textContent = MesajeLogica.titluPagina(pag, PAGINI);
  clearTimeout(stare.mesajCeas);
  d.querySelector('.mesaj-eroare').textContent = '';
  d.querySelector('.mesaj-eroare').classList.remove('reusit');
  const lim = stare.mesajeImagini;
  d.querySelector('.mesaj-imagini-zona').hidden = !lim;
  if (lim) d.querySelector('.mesaj-img-sfat').textContent =
    `Poţi lipi o captură de ecran cu Ctrl+V sau poţi trage aici o imagine. Cel mult ${lim.pe_mesaj}. Imaginile se şterg singure după ${lim.zile_pastrare} zile.`;
  deseneazaCiornaMesaj(d);
  d.showModal();
  d.querySelector('.mesaj-text').focus();
}

async function trimiteMesaj(d) {
  const er = d.querySelector('.mesaj-eroare'), bt = d.querySelector('.mesaj-trimite'), ta = d.querySelector('.mesaj-text');
  er.textContent = '';
  let text;
  try { text = MesajeLogica.curataText(ta.value); } catch (e) { er.textContent = e.message; return; }
  const fel = d.querySelector('input[name="mesaj-fel"]:checked')?.value || 'problema';
  if (stare.mesajImgTrimit || (stare.mesajImgPregatesc || 0) > 0) return;
  const imgs = stare.mesajeImagini && stare.mesajImagini ? stare.mesajImagini.slice() : [];   // copia: numai acestea pleacă
  const pagina = d.dataset.pagina || MesajeLogica.paginaDinHash(location.hash);
  stare.mesajImgTrimit = true;
  bt.disabled = true;
  if (stare.mesajeImagini) butoaneMesaj(d);
  let data, error;
  if (!imgs.length) {
    try {
      ({ data, error } = await stare.client.rpc('ar_msg_scrie', { p_fel: fel, p_continut: text, p_pagina: pagina }));
    } catch (e) { error = e; }
  } else {
    try {
      const ids = await urcaCiorna(imgs, (t, ok) => scrieInMesaj(d, t, ok));
      ({ data, error } = await stare.client.rpc('ar_msg_scrie_img', { p_fel: fel, p_continut: text, p_pagina: pagina, p_imagini: ids }));
    } catch (e) { error = e; }
    if (error && /imaginile nu mai sunt/.test(textEroareMesaj(error))) imgs.forEach(x => { x.idBaza = null; });
  }
  stare.mesajImgTrimit = false;
  if (error) {
    scrieInMesaj(d, imgs.length ? textEroareMesaj(error) : (error.message || String(error)), false);
    if (stare.mesajeImagini) butoaneMesaj(d); else bt.disabled = false;
    return;
  }
  ta.value = '';
  const nImg = imgs.length;
  for (const x of imgs) scoateDinCiorna(stare.mesajImagini || [], x);
  if (stare.mesajeImagini) deseneazaCiornaMesaj(d);
  bt.disabled = true;
  er.classList.add('reusit');
  er.textContent = 'Mesajul a fost trimis. Îl găseşti la «Mesaje».';
  logActivitate('mesaje', 'scrie', { id: data, fel, imagini: nImg });
  await incarcaDreptMesaje();
  construiesteMeniu();
  marcheazaMeniu((location.hash || '#/pe-scurt').replace(/^#\//, '').split(/[?/]/)[0]);
  stare.mesajCeas = setTimeout(() => { if (d.open) d.close(); er.textContent = ''; er.classList.remove('reusit'); bt.disabled = false; }, 1500);
  if ((location.hash || '').startsWith('#/mesaje')) { try { await redeseneazaMesaje(); } catch (e) { /* lista se reface la următoarea intrare */ } }
}

// Redesenează „Mesaje” numai dacă omul e încă acolo, fără să piardă răspunsurile începute și nesalvate.
async function redeseneazaMesaje(salvat) {
  if (salvat != null && stare.mesajeRaspunsImg && stare.mesajeRaspunsImg[salvat]) {
    golesteCiorna(stare.mesajeRaspunsImg[salvat].lista);
    delete stare.mesajeRaspunsImg[salvat];
  }
  if (!(location.hash || '').startsWith('#/mesaje')) return;
  const ciorne = {};
  document.querySelectorAll('#msg-lista .msg').forEach(a => {
    if (String(a.dataset.id) === String(salvat)) return;
    const t = a.querySelector('.msg-raspuns-text'), st = a.querySelector('.msg-stare');
    if (t && t.value !== t.defaultValue || st && st.value !== (st.querySelector('option[selected]') || {}).value)
      ciorne[a.dataset.id] = { t: t && t.value, st: st && st.value };
  });
  await pagMesaje();
  puneButonInstructiuni('mesaje');
  document.querySelectorAll('#msg-lista .msg').forEach(a => {
    const c = ciorne[a.dataset.id];
    if (!c) return;
    const t = a.querySelector('.msg-raspuns-text'), st = a.querySelector('.msg-stare');
    if (t && c.t != null) t.value = c.t;
    if (st && c.st != null) st.value = c.st;
  });
}

// MI-9: imaginile din răspuns (numai cine vede tot); starea trăiește în stare.mesajeRaspunsImg[id]
function puneImaginiRaspuns(msgLista, lista) {
  if (!stare.mesajeRaspunsImg) stare.mesajeRaspunsImg = {};
  const dupaId = id => lista.find(m => String(m.id) === String(id));
  const stareDe = id => {
    let r = stare.mesajeRaspunsImg[id];
    if (!r || (!r.atins && !r.pregatesc && !r.trimit)) {
      const m = dupaId(id);
      r = { lista: (m && m.imagini || []).filter(x => x.loc === 'raspuns').map(x => ({ cheie: 'b' + x.id, idBaza: x.id, pastrata: true })),
        atins: false, pregatesc: 0, trimit: false };
      stare.mesajeRaspunsImg[id] = r;
    }
    return r;
  };
  const deseneaza = art => {
    const z = art.querySelector('.msg-raspuns-imagini');
    if (!z) return;
    const r = stareDe(art.dataset.id);
    deseneazaCiorna(z, r.lista, x => {
      if (r.trimit) return;
      scoateDinCiorna(r.lista, x);
      r.atins = true;
      deseneaza(art);
    });
    const ba = art.querySelector('.msg-adauga-img');
    if (ba) ba.disabled = r.trimit || r.lista.length >= stare.mesajeImagini.pe_mesaj;
    const bs = art.querySelector('.msg-salveaza');
    if (bs) bs.disabled = r.trimit || r.pregatesc > 0;
  };
  const adauga = (art, f) => {
    const r = stareDe(art.dataset.id), er = art.querySelector('.msg-eroare');
    if (r.trimit) return;
    r.atins = true;                                    // starea nu se mai reface din bază cât se lucrează pe ea
    return adaugaInCiorna(r.lista, f, t => { er.textContent = t || ''; }, () => deseneaza(art),
      n => { r.pregatesc = Math.max(0, r.pregatesc + n); deseneaza(art); });
  };
  msgLista.querySelectorAll('.msg').forEach(deseneaza);
  stare.mesajeRaspunsDeseneaza = deseneaza;
  let fis = document.getElementById('msg-fisier');
  if (!fis) {
    fis = document.createElement('input');
    fis.type = 'file'; fis.id = 'msg-fisier'; fis.accept = 'image/*'; fis.multiple = true; fis.hidden = true;
    document.body.appendChild(fis);
  }
  let tinta = null;
  fis.onchange = () => {
    const f = Array.from(fis.files || []);
    fis.value = '';
    if (tinta && tinta.isConnected && stare.mesajeImagini) adauga(tinta, f);
  };
  msgLista.addEventListener('click', e => {
    const b = e.target.closest('.msg-adauga-img');
    if (!b) return;
    tinta = b.closest('.msg');
    fis.click();
  });
  msgLista.addEventListener('paste', e => {
    const t = e.target.closest && e.target.closest('.msg-raspuns-text');
    if (!t || !stare.mesajeImagini) return;
    const f = imaginiDinClipboard(e.clipboardData);
    if (!f.length) return;
    e.preventDefault();
    adauga(t.closest('.msg'), f);
  });
  msgLista.addEventListener('dragover', e => { if (e.target.closest && e.target.closest('.msg-unelte')) e.preventDefault(); });
  msgLista.addEventListener('drop', e => {
    const u = e.target.closest && e.target.closest('.msg-unelte');
    if (!u) return;
    e.preventDefault();
    if (stare.mesajeImagini && e.dataTransfer) adauga(u.closest('.msg'), Array.from(e.dataTransfer.files || []));
  });
}

async function pagMesaje() {
  const continut = document.getElementById('continut');
  const tot = !!stare.mesaje?.vede_tot;
  const cuImg = !!stare.mesajeImagini;
  const [{ data, error }, rImg] = await Promise.all([stare.client.rpc('ar_msg_lista'),
    cuImg ? Promise.resolve(stare.client.rpc('ar_msg_imagini_lista')).catch(() => ({ data: [] })) : Promise.resolve({ data: [] })]);
  if (error) throw new Error(error.message || String(error));
  if (!(location.hash || '').startsWith('#/mesaje')) return;     // omul a plecat între timp
  const lista = Array.isArray(data) ? data : [];
  if (cuImg) {
    const pe = {};
    (rImg && !rImg.error && Array.isArray(rImg.data) ? rImg.data : []).forEach(x => { (pe[x.mesaj_id] = pe[x.mesaj_id] || []).push(x); });
    lista.forEach(m => { m.imagini = pe[m.id] || []; });
  }
  const unelte = { fmtDataOra, titluPagina: pag => MesajeLogica.titluPagina(pag, PAGINI), imagini: cuImg };
  const ascunde = !!stare.mesajeAscundeInchise;
  continut.innerHTML = `<h2 class="titlu-pagina">${tot ? 'Mesaje' : 'Mesajele mele'}</h2>
    ${lista.length ? `<p class="msg-nota"><label><input type="checkbox" id="msg-ascunde"${ascunde ? ' checked' : ''}> Ascunde-le pe cele închise (rezolvat / nu facem)</label></p>` : ''}
    <div id="msg-lista">${lista.length ? lista.map(m => MesajeLogica.htmlMesaj(m, stare.mesaje, unelte)).join('')
      : '<p class="msg-nota">Niciun mesaj încă. Butonul «Scrie o problemă sau o idee» e sus, pe orice pagină.</p>'}</div>`;
  const aplicaAscunde = () => {
    continut.querySelectorAll('.msg').forEach(el => {
      const m = lista.find(x => String(x.id) === el.dataset.id);
      el.style.display = stare.mesajeAscundeInchise && m && (m.stare === 'rezolvat' || m.stare === 'nu_facem') ? 'none' : '';
    });
  };
  aplicaAscunde();
  const cb = document.getElementById('msg-ascunde');
  if (cb) cb.addEventListener('change', () => { stare.mesajeAscundeInchise = cb.checked; aplicaAscunde(); incarcaMiniaturi(document.getElementById('msg-lista')); });
  const msgLista = document.getElementById('msg-lista');
  incarcaMiniaturi(msgLista);
  msgLista.addEventListener('click', e => {                         // MI-8: clic pe miniatură = mare
    const bi = e.target.closest('.msg-img[data-img]');
    if (bi) arataImagine(bi.dataset.img);
  });
  if (tot && cuImg) puneImaginiRaspuns(msgLista, lista);
  if (tot) {
    msgLista.addEventListener('click', async e => {
      const b = e.target.closest('.msg-salveaza');
      if (!b) return;
      const art = b.closest('.msg'), er = art.querySelector('.msg-eroare');
      const ri = stare.mesajeRaspunsImg && stare.mesajeRaspunsImg[art.dataset.id];
      if (ri && (ri.trimit || ri.pregatesc > 0)) return;
      er.textContent = '';
      b.disabled = true;
      const p = { p_id: Number(art.dataset.id), p_stare: art.querySelector('.msg-stare').value,
        p_raspuns: art.querySelector('.msg-raspuns-text').value };
      let e2;
      if (ri && ri.atins && stare.mesajeImagini) {                // MI-9: răspuns cu imagini
        ri.trimit = true;
        try {
          const ids = await urcaCiorna(ri.lista, t => { er.textContent = t; });
          ({ error: e2 } = await stare.client.rpc('ar_msg_raspunde_img', { ...p, p_imagini: ids }));
        } catch (x) { e2 = x; }
        ri.trimit = false;
        if (e2) {
          if (/imaginile nu mai sunt/.test(textEroareMesaj(e2))) {   // o imagine păstrată a dispărut (14 zile): o scoatem
            for (const x of ri.lista.filter(y => y.pastrata)) scoateDinCiorna(ri.lista, x);
            ri.lista.forEach(x => { x.idBaza = null; });
            if (stare.mesajeRaspunsDeseneaza) stare.mesajeRaspunsDeseneaza(art);
          }
          er.textContent = textEroareMesaj(e2); b.disabled = false; return;
        }
      } else {
        if (ri) ri.trimit = true;
        try { ({ error: e2 } = await stare.client.rpc('ar_msg_raspunde', p)); } catch (x) { e2 = x; }
        if (ri) ri.trimit = false;
      }
      if (e2) { er.textContent = e2.message || String(e2); b.disabled = false; return; }
      await incarcaDreptMesaje();
      construiesteMeniu();
      marcheazaMeniu((location.hash || '#/pe-scurt').replace(/^#\//, '').split(/[?/]/)[0]);
      try { await redeseneazaMesaje(art.dataset.id); }
      catch (e3) { er.textContent = e3.message || String(e3); b.disabled = false; }
    });
  }
  if (Number(stare.mesaje?.raspunsuri_noi) > 0 || lista.some(m => m.nevazut)) {      // M6: le-a văzut
    await stare.client.rpc('ar_msg_am_vazut');
    await incarcaDreptMesaje();
    construiesteMeniu();
    marcheazaMeniu('mesaje');
    puneMesajeSus();
  }
}

// ============================================================================
// FILTRE COMUNE
// ============================================================================

function construiesteFiltreHTML(filtre, optiuni, listeExtra) {
  const partsHtml = [];
  if (optiuni.perioada) {
    const val = filtre.p || '8';
    partsHtml.push(`<label>Perioadă<select name="p">
      <option value="8" ${val==='8'?'selected':''}>Ultimele 8 săpt.</option>
      <option value="4" ${val==='4'?'selected':''}>Ultimele 4 săpt.</option>
      <option value="2" ${val==='2'?'selected':''}>Ultimele 2 săpt.</option>
      <option value="1" ${val==='1'?'selected':''}>Ultima săpt.</option>
    </select></label>`);
  }
  if (optiuni.gestiune) {
    const val = filtre.g || '';
    const opt_gest = GESTIUNI.filter(g => optiuni.gestiune === 'all' || g.tip === optiuni.gestiune);
    partsHtml.push(`<label>${optiuni.gestiune==='magazin'?'Magazin':'Gestiune'}<select name="g">
      <option value="">— toate —</option>
      ${opt_gest.map(g => `<option value="${g.cod}" ${val===g.cod?'selected':''}>${escapeHtml(g.nume)}</option>`).join('')}
    </select></label>`);
  }
  if (optiuni.furnizor && (listeExtra?.furnizori?.length)) {
    // PAS 6 D: dropdown cu căutare. Rămân şi „— toţi —" şi (opţional) „(fără furnizor)".
    const val = filtre.f || '';
    const opts = [{ val: '', txt: '— toţi —' }];
    listeExtra.furnizori.forEach(f => opts.push({ val: f, txt: f }));
    if (optiuni.extraFurnizor) opts.push({ val: '(fără furnizor)', txt: '(fără furnizor)' });
    partsHtml.push(selectCautabilHtml('f', 'Furnizor', val, opts));
  }
  if (optiuni.familie && (listeExtra?.familii?.length)) {
    // PAS 4: familii poate fi array de string-uri (cod) sau array de {cod, nume}.
    //        Se afiseaza „cod – nume" cand nume e prezent.
    // PAS 6 D: dropdown cu căutare (potrivire oriunde în cod sau nume).
    const val = filtre.fam || '';
    const opts = [{ val: '', txt: '— toate —' }];
    listeExtra.familii.forEach(f => {
      const cod  = (typeof f === 'object') ? f.cod  : f;
      const nume = (typeof f === 'object') ? (f.nume || '') : '';
      const label = cod + (nume ? ' – ' + nume : '');
      opts.push({ val: cod, txt: label });
    });
    partsHtml.push(selectCautabilHtml('fam', 'Familie', val, opts));
  }
  if (optiuni.grupa) {
    const val = filtre.gr || '';
    const extra = optiuni.extraGrupa
      ? `<option value="(none)" ${val==='(none)'?'selected':''}>(fără grupă)</option>`
      : '';
    partsHtml.push(`<label>Grupă<select name="gr">
      <option value="">— toate —</option>
      ${Object.entries(GRUPE).map(([k,v]) => `<option value="${k}" ${val===k?'selected':''}>${escapeHtml(v)}</option>`).join('')}
      ${extra}
    </select></label>`);
  }
  if (optiuni.stoc && optiuni.stoc.length > 0) {
    const val = filtre.st || (optiuni.stocDefault || 'in');
    const opts = optiuni.stoc.map(v => `<option value="${v.val}" ${val===v.val?'selected':''}>${escapeHtml(v.txt)}</option>`).join('');
    partsHtml.push(`<label>Stoc<select name="st">${opts}</select></label>`);
  }
  if (optiuni.mod && optiuni.mod.length > 0) {
    const val = filtre.mod || (optiuni.modDefault || 'pe-gestiuni');
    const opts = optiuni.mod.map(v => `<option value="${v.val}" ${val===v.val?'selected':''}>${escapeHtml(v.txt)}</option>`).join('');
    partsHtml.push(`<label>Afişare<select name="mod">${opts}</select></label>`);
  }
  if (optiuni.cautare) {
    const val = filtre.q || '';
    partsHtml.push(`<label>Cod intern / cod de bare / denumire<input name="q" value="${escapeHtml(val)}" placeholder="caută…"></label>`);
  }
  if (optiuni.vedere && optiuni.vedere.length > 0) {
    const val = filtre.v || (optiuni.vedereDefault || '');
    const opts = optiuni.vedere.map(v => `<option value="${v.val}" ${val===v.val?'selected':''}>${escapeHtml(v.txt)}</option>`).join('');
    const eticheta = optiuni.vedereLabel || 'Vedere';
    partsHtml.push(`<label>${escapeHtml(eticheta)}<select name="v">${opts}</select></label>`);
  }
  // PAS 6 A: mod pe pagina „Marfă care stagnează" — Stagnează / Marfă nouă.
  if (optiuni.modStagn) {
    const val = filtre.m || 'stagn';
    partsHtml.push(`<label>Mod<select name="m">
      <option value="stagn" ${val==='stagn'?'selected':''}>Stagnează (fără vânzare)</option>
      <option value="noua"  ${val==='noua'?'selected':''}>Marfă nouă (primită în perioadă)</option>
    </select></label>`);
  }
  if (optiuni.sursa && optiuni.sursa.length > 0) {
    const val = filtre.s || '';
    const opts = optiuni.sursa.map(v => `<option value="${escapeHtml(v.val)}" ${val===v.val?'selected':''}>${escapeHtml(v.txt)}</option>`).join('');
    partsHtml.push(`<label>De unde se aduce<select name="s">${opts}</select></label>`);
  }
  partsHtml.push('<div class="separator"></div>');
  if (optiuni.descarca) {
    partsHtml.push('<button type="button" class="btn-descarca" id="btn-descarca">Descarcă lista</button>');
  }
  const bar = document.getElementById('filtre-bar');
  bar.style.display = '';
  bar.innerHTML = partsHtml.join('');
  // PAS 6 D: ataşează dropdown-urile cu căutare (furnizor + familie).
  initSelecteCautabile(bar);
  // PAS 6 C: listener de schimbare rută (extras, ca să poată fi re-apelat la cache restore).
  atasareFiltreBarChange(bar);
}

// ============================================================================
// PAGINARE / COUNT (PostgREST: range + Prefer: count=exact)
// ============================================================================

function aplicaFiltreQuery(builder) {
  // utility — folosit de constructorul de query in fiecare pagina
  return builder;
}

async function fetchPagina(constrQuery, pag) {
  // constrQuery = functie care intoarce un query builder NOU la fiecare apel
  // pag = numarul paginii (1-based)
  const from = (pag - 1) * PAG_SIZE;
  const to   = from + PAG_SIZE - 1;
  const q = constrQuery().range(from, to);
  const { data, count, error } = await q;
  if (error) throw error;
  return { randuri: data || [], total: count || 0, from: from + 1, to: Math.min(to + 1, count || 0) };
}

async function fetchTot(constrQuery, totalEstimat) {
  // bucla pentru download: aduce toate randurile
  const randuri = [];
  let offset = 0;
  while (true) {
    const q = constrQuery().range(offset, offset + DL_BATCH - 1);
    const { data, error } = await q;
    if (error) throw error;
    if (!data || data.length === 0) break;
    randuri.push(...data);
    if (data.length < DL_BATCH) break;
    offset += DL_BATCH;
    if (totalEstimat && offset >= totalEstimat) break;
  }
  return randuri;
}

function renderPaginareHTML(from, to, total, pag) {
  const totalPag = Math.max(1, Math.ceil(total / PAG_SIZE));
  return `<div class="paginare">
    <span class="info">${total > 0 ? `${fmtInt(from)}–${fmtInt(to)} din ${fmtInt(total)}` : 'niciun rând'}</span>
    <div class="butoane">
      <button type="button" class="btn-mic" ${pag <= 1 ? 'disabled' : ''} data-pag="${pag-1}">← Înapoi</button>
      <span class="info">Pagina ${pag}/${totalPag}</span>
      <button type="button" class="btn-mic" ${pag >= totalPag ? 'disabled' : ''} data-pag="${pag+1}">Înainte →</button>
    </div>
  </div>`;
}

function activeazaPaginare() {
  document.querySelectorAll('.paginare button[data-pag]').forEach(b => {
    b.addEventListener('click', () => {
      const ruta = location.hash.replace(/^#\//,'').split('?')[0];
      const qs = new URLSearchParams(location.hash.split('?')[1] || '');
      qs.set('pag', b.dataset.pag);
      location.hash = '#/' + ruta + '?' + qs.toString();
    });
  });
}

// Helper pentru header sortabil
function thSort(col, label, cls, filtre, implicit) {
  // filtre.sort + filtre.dir vin din URL
  const curentCol = filtre.sort || implicit?.col || '';
  const curentDir = filtre.dir  || implicit?.dir || 'desc';
  const activ = curentCol === col;
  const sageata = activ ? (curentDir === 'asc' ? '▲' : '▼') : '⇅';
  return `<th class="${cls||''} sortabil ${activ?'activ':''}" data-sort="${col}">${escapeHtml(label)} <span class="sage">${sageata}</span></th>`;
}
// Variantă cu label HTML (pt. cap pe două rânduri: titlu + „cu/fără TVA").
function thSortHtml(col, labelHtml, cls, filtre, implicit) {
  const curentCol = filtre.sort || implicit?.col || '';
  const curentDir = filtre.dir  || implicit?.dir || 'desc';
  const activ = curentCol === col;
  const sageata = activ ? (curentDir === 'asc' ? '▲' : '▼') : '⇅';
  return `<th class="${cls||''} sortabil ${activ?'activ':''}" data-sort="${col}">${labelHtml} <span class="sage">${sageata}</span></th>`;
}

// PAS 5 B.3: sortare client pe tabele sumar, fără hash.
// Convenţie:
//   - <table class="sort-client">
//   - <th class="sort-sk" data-sk-type="nr|text">...</th>
//   - <td data-sv="valoare brută pentru sort">afișat</td> (dacă lipseşte data-sv, se foloseşte textContent)
//   - <tfoot> NU se mută la sort (rândul de total rămâne jos).
function initSortClient(container) {
  const root = container || document;
  root.querySelectorAll('table.sort-client').forEach(tbl => {
    if (tbl.dataset.sortInit === '1') return;
    tbl.dataset.sortInit = '1';
    const headerCells = [...tbl.querySelectorAll('thead th')];
    headerCells.forEach((th, idx) => {
      if (!th.classList.contains('sort-sk')) return;
      th.classList.add('sortabil');
      if (!th.querySelector('.sage')) th.insertAdjacentHTML('beforeend', ' <span class="sage">⇅</span>');
      th.style.cursor = 'pointer';
      th.addEventListener('click', () => {
        const prev = th.dataset.skDir || '';
        const newDir = prev === 'asc' ? 'desc' : 'asc';
        headerCells.forEach(h => {
          if (!h.classList.contains('sort-sk')) return;
          h.dataset.skDir = '';
          h.classList.remove('activ');
          const s = h.querySelector('.sage'); if (s) s.textContent = '⇅';
        });
        th.dataset.skDir = newDir;
        th.classList.add('activ');
        const s = th.querySelector('.sage'); if (s) s.textContent = newDir === 'asc' ? '▲' : '▼';
        const type = th.dataset.skType || 'text';
        const tbody = tbl.querySelector('tbody'); if (!tbody) return;
        const rows = [...tbody.querySelectorAll(':scope > tr')];
        rows.sort((a, b) => {
          const ca = a.children[idx], cb = b.children[idx];
          const va = ca?.dataset.sv ?? ca?.textContent ?? '';
          const vb = cb?.dataset.sv ?? cb?.textContent ?? '';
          if (type === 'nr') {
            const na = Number(va) || 0, nb = Number(vb) || 0;
            return newDir === 'asc' ? na - nb : nb - na;
          }
          return newDir === 'asc'
            ? String(va).localeCompare(String(vb), 'ro')
            : String(vb).localeCompare(String(va), 'ro');
        });
        rows.forEach(r => tbody.appendChild(r));
      });
    });
  });
}
function activeazaSortare(filtre, implicit) {
  document.querySelectorAll('th.sortabil[data-sort]').forEach(th => {
    th.addEventListener('click', () => {
      const col = th.dataset.sort;
      const curentCol = filtre.sort || implicit?.col || '';
      const curentDir = filtre.dir  || implicit?.dir || 'desc';
      let newDir;
      if (curentCol === col) {
        newDir = curentDir === 'asc' ? 'desc' : 'asc';
      } else {
        newDir = 'asc';
      }
      const ruta = location.hash.replace(/^#\//,'').split('?')[0];
      const qs = new URLSearchParams(location.hash.split('?')[1] || '');
      qs.set('sort', col);
      qs.set('dir', newDir);
      qs.delete('pag');  // revine la pag 1
      location.hash = '#/' + ruta + '?' + qs.toString();
    });
  });
}
function aplicaSortare(q, filtre, implicit) {
  const col = filtre.sort || implicit?.col;
  const dir = filtre.dir  || implicit?.dir || 'desc';
  if (col) return q.order(col, { ascending: dir === 'asc' });
  return q;
}

// ============================================================================
// INVENTAR (PLAN.md, INVENTAR simplu, pasul INS-7; deciziile 147, 156, 159–161). Numai admin.
// Lista sesiunilor (#/inventar) şi sesiunea în mers (#/inventar?s=ID), reîmprospătată la 10 secunde.
// ============================================================================

// Intrarea în cont a expirat (de ex. laptop adormit ore întregi): baza vede un vizitator și răspunde
// „permission denied for function …” / JWT expirat. Se încearcă o reînnoire; dacă nu merge, mesaj clar.
function eDeconectat(e) {
  const t = String((e && e.message) || '') + ' ' + String((e && e.code) || '');
  return /permission denied for function|jwt expired|invalid jwt|not authenticated|PGRST30[0-9]/i.test(t);
}
function htmlDeconectat() {
  return '<div class="mesaj danger"><b>Ai fost deconectat</b> (intrarea în cont a expirat). Intră din nou în cont; nu s-a pierdut nimic.'
    + '<div class="inv-butoane"><button id="btn-reintra">Intră din nou</button></div></div>';
}
function legaReintra() {
  const b = document.getElementById('btn-reintra');
  if (b) b.addEventListener('click', () => { const x = document.getElementById('btn-iesire'); if (x) x.click(); else location.reload(); });
}
let inventarTimer = null;
function opresteInventarTimer() {
  if (inventarTimer) { clearInterval(inventarTimer); inventarTimer = null; }
}

const INV_CATEGORII = [
  { eticheta: 'Carte (30X)',           categorie: 'Carte',          prefix: '30X' },
  { eticheta: 'Tot, fără carte (30X)', categorie: 'Tot fără carte', prefix: '!30X' },
  { eticheta: 'Tot magazinul',         categorie: 'Tot magazinul',  prefix: '' },
];

function numeGestiune(cod) { return GEST_MAP[cod]?.nume || ('gestiunea ' + cod); }
function invText(s) { return '="' + String(s ?? '').replaceAll('"', '') + '"'; }   // cod scris ca text în Excel
// text liber (denumire, notă) care ar începe cu = + - @ ar fi citit de Excel ca formulă
function invSigur(s) { const t = String(s ?? ''); return /^[=+\-@]/.test(t) ? "'" + t : t; }
let inventarGeneratie = 0;
// Fișierul pentru TEAM (INT-7): inventar-team.js se încarcă abia la primul click.
function incarcaInventarTeam() {
  if (window.InventarTeam) return Promise.resolve(window.InventarTeam);
  return new Promise((ok, nu) => {
    const sc = document.createElement('script');
    sc.src = 'inventar/inventar-team.js?v=20261220n';   // ?v= — foaia „Comandă” cere cap, îngheț, formule
    sc.onload = () => window.InventarTeam ? ok(window.InventarTeam) : nu(new Error('inventar-team.js nu s-a încărcat'));
    sc.onerror = () => { sc.remove(); nu(new Error('nu pot încărca inventar-team.js (internet?)')); };
    document.head.appendChild(sc);
  });
}
// Diferențe suspecte (INV2-19): inventar-admin.js se încarcă la prima desenare a sesiunii.
function incarcaInventarAdmin() {
  if (window.InventarAdmin) return Promise.resolve(window.InventarAdmin);
  return new Promise((ok, nu) => {
    const sc = document.createElement('script');
    sc.src = 'inventar/inventar-admin.js?v=20261222a';
    sc.onload = () => { if (window.InventarAdmin) ok(window.InventarAdmin); else { sc.remove(); nu(new Error('inventar-admin.js nu s-a încărcat')); } };
    sc.onerror = () => { sc.remove(); nu(new Error('nu pot încărca inventar-admin.js (internet?)')); };
    document.head.appendChild(sc);
  });
}
// Balanța de referință din pagină (INB-7, decizia 183): inventar-balanta.js se încarcă abia la primul click.
function incarcaInventarBalanta() {
  if (window.InventarBalanta) return Promise.resolve(window.InventarBalanta);
  return new Promise((ok, nu) => {
    const sc = document.createElement('script');
    sc.src = 'inventar/inventar-balanta.js?v=20261221a';
    sc.onload = () => window.InventarBalanta ? ok(window.InventarBalanta) : nu(new Error('inventar-balanta.js nu s-a încărcat'));
    sc.onerror = () => { sc.remove(); nu(new Error('nu pot încărca inventar-balanta.js (internet?)')); };
    document.head.appendChild(sc);
  });
}
// Refuzurile bazei la încărcarea balanței, spuse limpede (INB-7).
function invMesajBalanta(err) {
  const m = String((err && err.message) || err || '');
  const t = m.replace(/^(inventar|ar_inv_incarca_referinta):\s*/, '');
  if (err && err.code === '57014') return 'baza n-a terminat la timp; nu s-a încărcat nimic. Încearcă din nou peste un minut.';
  if (/numai adminul/.test(t)) return 'numai un administrator poate încărca balanța. Ieși din cont și intră din nou.';
  if (/e inchisa/.test(t)) return 'sesiunea e închisă — întâi apasă „Redeschide sesiunea”.';
  if (/are deja balanta/.test(t)) return 'între timp s-a încărcat deja o balanță pe sesiunea asta. Alege din nou fișierul, cu „Înlocuiește balanța”.';
  if (/fara cod de articol sau cu stoc necitit|fara cod_art sau fara stoc/.test(t)) return 'fișierul are rânduri fără cod de articol sau cu stocul necitit (o celulă cu eroare în „Stoc Final”). Scoate din nou balanța din backoffice.';
  if (/coduri de articol repetate|duplicate key/.test(t)) return 'fișierul are același cod de articol de mai multe ori. Scoate din nou balanța din backoffice.';
  if (/prea mare|prea multe randuri|randuri - balanta unui magazin/.test(t)) return 'balanța e prea mare pentru o singură gestiune — e fișierul potrivit?';
  return t || 'eroare necunoscută';
}
function descarcaFisier(nume, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nume;
  document.body.appendChild(a); a.click();
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 100);
}

async function pagInventar(filtre, dupaReinnoire) {
  const continut = document.getElementById('continut');
  if (stare.utilizator.rol !== 'admin') {
    continut.innerHTML = '<div class="mesaj danger">Doar administratorul.</div>';
    return;
  }
  if (filtre.s) return pagInventarSesiune(Number(filtre.s));

  const { data: ses, error } = await stare.client.rpc('ar_inv_sesiuni_admin');
  if (error && eDeconectat(error) && !dupaReinnoire) {
    const { data: rs, error: re } = await stare.client.auth.refreshSession();
    if (!re && rs && rs.session) return pagInventar(filtre, true);     // reînnoit: încă o dată (o singură dată)
    continut.innerHTML = '<h2 class="titlu-pagina">Inventar</h2>' + htmlDeconectat(); legaReintra(); return;
  }
  if (error) throw error;
  const azi = new Date();
  const aziIso = azi.getFullYear() + '-' + String(azi.getMonth() + 1).padStart(2, '0') + '-' + String(azi.getDate()).padStart(2, '0');
  const adresaNumarare = new URL('inventar/', location.href.split('#')[0]).href;

  continut.innerHTML = `
    <h2 class="titlu-pagina">Inventar</h2>
    <p class="mic">Pagina de numărare (pe laptopul din magazin): <a href="${escapeHtml(adresaNumarare)}" target="_blank" rel="noopener">${escapeHtml(adresaNumarare)}</a></p>

    <h3>Sesiune nouă</h3>
    <form id="inv-nou" class="inv-form">
      <label>Magazin
        <select id="inv-mag">${GESTIUNI.map(g => `<option value="${escapeHtml(g.cod)}"${g.cod === '12' ? ' selected' : ''}>${escapeHtml(g.nume)}</option>`).join('')}</select>
      </label>
      <label>Ce se numără
        <select id="inv-cat">${INV_CATEGORII.map((c, i) => `<option value="${i}">${escapeHtml(c.eticheta)}</option>`).join('')}</select>
      </label>
      <label>Ziua <input type="date" id="inv-zi" value="${aziIso}" required></label>
      <label class="inv-bifa"><input type="checkbox" id="inv-proba"> de probă (se poate şterge)</label>
      <button type="submit">Deschide sesiunea</button>
      <span id="inv-nou-mesaj" class="mic"></span>
    </form>

    <h3>Sesiuni</h3>
    ${(ses || []).length === 0 ? '<p class="mic">Nicio sesiune încă.</p>' : `
    <div class="tabel-wrap">
      <table>
        <thead><tr><th>Nr.</th><th>Magazin</th><th>Ce se numără</th><th>Ziua</th><th>Stare</th>
          <th>Fişa de referinţă</th><th class="nr">Scanări</th><th>Deschisă la</th></tr></thead>
        <tbody>${ses.map(s => `
          <tr class="clickabil" data-s="${Number(s.id)}">
            <td>${Number(s.id)}</td>
            <td>${escapeHtml(numeGestiune(s.cod_depozit))}</td>
            <td>${escapeHtml(s.categorie)}${s.proba ? ' <span class="badge">probă</span>' : ''}</td>
            <td>${fmtData(s.ziua)}</td>
            <td><span class="badge ${s.stare === 'deschisa' ? 'ok' : ''}">${s.stare === 'deschisa' ? 'deschisă' : 'închisă'}</span></td>
            <td class="mic">${s.ref_fisier ? escapeHtml(s.ref_fisier) + ' (' + fmtInt(s.ref_pozitii) + ' poz.)' : 'neîncărcată'}</td>
            <td class="nr">${fmtInt(s.scanari)}</td>
            <td class="mic">${fmtDataOra(s.creata_la)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`}`;

  continut.querySelectorAll('tr[data-s]').forEach(tr =>
    tr.addEventListener('click', () => { location.hash = '#/inventar?s=' + tr.dataset.s; }));
  document.getElementById('inv-nou').addEventListener('submit', async ev => {
    ev.preventDefault();
    const c = INV_CATEGORII[Number(document.getElementById('inv-cat').value)] || INV_CATEGORII[0];
    const msg = document.getElementById('inv-nou-mesaj');
    msg.textContent = 'Se deschide…';
    const { data: id, error: e } = await stare.client.rpc('ar_inv_creeaza_sesiune', {
      p_cod_depozit: document.getElementById('inv-mag').value,
      p_categorie: c.categorie, p_prefix: c.prefix,
      p_ziua: document.getElementById('inv-zi').value,
      p_proba: document.getElementById('inv-proba').checked,
    });
    if (e) { msg.textContent = 'Nu s-a deschis: ' + (e.message || e).replace(/^inventar:\s*/, ''); return; }
    logActivitate('inventar', 'sesiune-noua', { id });
    location.hash = '#/inventar?s=' + id;
  });
}

async function pagInventarSesiune(id) {
  const continut = document.getElementById('continut');
  continut.innerHTML = `
    <h2 class="titlu-pagina">Inventar</h2>
    <p><a href="#/inventar">← toate sesiunile</a></p>
    <div id="inv-sesiune"><div class="incarca">Se încarcă…</div></div>`;

  let ultim = null;
  let armat = null;
  let mesajTeam = null;        // mesajul de control al fișierului TEAM; rămâne peste reîmprospătare
  let teamInCurs = false;
  // Încărcarea balanței din pagină (decizia 188): liber → citeste → rezumat → trimite → gata / refuz.
  // Cât e în citeste / rezumat / trimite pagina NU se redesenează la 10 secunde.
  let balanta = { faza: 'liber' };
  let balantaPas = 0;          // un fișier ales din nou sau „Renunță” opresc citirea începută
  const balantaLucreaza = () => ['citeste', 'rezumat', 'trimite', 'drive', 'drive_ales'].includes(balanta.faza);
  const generatie = ++inventarGeneratie;     // un răspuns întârziat nu desenează peste altă sesiune
  // Coduri de clarificat (L2): panoul de legare / „nu se numără” oprește redesenarea cât e deschis.
  let clar = [];
  let clarPanou = null;        // { cod, faza: 'cauta' | 'confirma' | 'nsn', art, rezultate }
  let clarVazute = null;       // codurile nelămurite deja văzute (pentru bipul de cod nou)
  // IAS (căutare, „Pe plus”, „Șterge”): textul căutării rămâne peste reîmprospătare; panoul de ștergere oprește redesenarea.
  let cautText = '';
  let stergePanou = null;      // { lista, cod_art, produs, numarat, nrBrut, motiv, mesaj, lucreaza }
  let reinnoitDeja = false;    // reînnoirea intrării în cont s-a încercat deja (eDeconectat)
  let reinnoireInCurs = false;
  let adminAClicat = false;    // browserul lasă sunet numai după un click în pagină
  const titluBaza = document.title.replace(/^\(\d+\)\s*/, '');

  const deseneaza = async () => {
    let loc = document.getElementById('inv-sesiune');
    if (!loc || generatie !== inventarGeneratie) { return; }
    const [{ data: d, error }, rc, IA] = await Promise.all([
      stare.client.rpc('ar_inv_stare', { p_sesiune: id }),
      stare.client.rpc('ar_inv_de_clarificat', { p_sesiune: id }),
      incarcaInventarAdmin().catch(() => null)]);
    loc = document.getElementById('inv-sesiune');
    if (!loc || generatie !== inventarGeneratie) return;      // am plecat între timp
    if (clarPanou) {                                          // panoul se reface după redesenare: păstrăm ce s-a tastat
      const ct = document.getElementById('inv-clar-text'); if (ct) clarPanou.text = ct.value;
      const cn = document.getElementById('inv-clar-nota'); if (cn) clarPanou.nota = cn.value;
    }
    if (!rc.error && Array.isArray(rc.data)) clar = rc.data;
    if (error) {
      if (eDeconectat(error)) {
        if (reinnoireInCurs) return;             // o bătaie a timerului în timpul reînnoirii: nu desenăm
        if (!reinnoitDeja) {                     // o singură încercare de reînnoire, apoi mesaj
          reinnoitDeja = true;
          reinnoireInCurs = true;
          let rs = null, re = null;
          try { ({ data: rs, error: re } = await stare.client.auth.refreshSession()); } finally { reinnoireInCurs = false; }
          if (!re && rs && rs.session) { reinnoitDeja = 'reinnoit'; return deseneaza(); }
        }
        if (reinnoitDeja !== 'reinnoit') {       // reînnoirea a eșuat: chiar e deconectat
          opresteInventarTimer();
          loc.innerHTML = htmlDeconectat();
          legaReintra();
          return;
        }
        // reînnoit și tot refuzat: nu e o deconectare — se arată eroarea așa cum e (mai jos)
      }
      stergePanou = null;                        // altfel timerul ar rămâne oprit pe mesajul de eroare
      loc.innerHTML = '<div class="mesaj danger">' + escapeHtml((error.message || '').replace(/^inventar:\s*/, '')) + '</div>';
      return;
    }
    reinnoitDeja = false;
    ultim = d;
    const s = d.sesiune;
    const r = d.randuri || [];
    const cuIAS = !!(IA && IA.imparteRanduri && IA.pePlus && IA.textCautare);
    const impartit = cuIAS ? IA.imparteRanduri(r)
      : { scanate: r.filter(x => x.stare === 'numarat'), laZero: [], nescanate: r.filter(x => x.stare === 'NESCANAT') };
    const { scanate, laZero, nescanate } = impartit;
    const plus = cuIAS ? IA.pePlus(r) : null;
    const bucNum = scanate.reduce((a, x) => a + Number(x.numarat || 0), 0);
    const cuDif = r.filter(x => x.stare === 'numarat' && Number(x.diferenta) !== 0).length;
    const deschisa = s.stare === 'deschisa';
    if (!deschisa) stergePanou = null;
    const poateSterge = deschisa && cuIAS && !!IA.apelStergere;
    const scrollY = window.scrollY;
    // G (decizia 21): codurile aceluiași produs sunt un grup; fără inventar-admin.js fiecare cod e grupul lui.
    const grupuri = IA && IA.grupeazaClarificari ? IA.grupeazaClarificari(clar) : clar.map((x, i) => ({
      cheie: x.cod, nr: i + 1, coduri: [x], cine: x.cine || [], prima: x.prima, ultima: x.ultima, citiri: x.citiri,
      reguli: x.reguli, stare: x.stare, deLamurit: x.stare === 'nelamurit', cod_art: x.cod_art, nume_art: x.nume_art,
      rescanat: !!x.rescanat, nota: x.nota }));
    const nelamurite = grupuri.filter(g => g.deLamurit);
    const coduriNelamurite = clar.filter(x => x.stare === 'nelamurit');
    const legateNerescanate = grupuri.filter(g => g.stare === 'legat' && !g.rescanat);
    const nCoduri = n => fmtInt(n) + (n === 1 ? ' cod' : ' coduri');
    const suspecte = IA ? IA.diferenteSuspecte(r) : [];
    // Titlul filei: (N) coduri de clarificat; bip scurt la un cod nou (după primul click al adminului).
    document.title = (nelamurite.length ? '(' + nelamurite.length + ') ' : '') + titluBaza;
    const coduriNoi = coduriNelamurite.filter(x => clarVazute && !clarVazute.has(x.cod));
    clarVazute = new Set(coduriNelamurite.map(x => x.cod));
    if (coduriNoi.length && adminAClicat) bipAdmin();
    const STARE_CLAR = { nelamurit: 'DE CLARIFICAT', legat: 'legat', nu_se_numara: 'nu se numără', gasit_intre_timp: 'găsit între timp',
      partial: 'LĂMURIT PARȚIAL — apasă «Anulează» și ia-o de la capăt' };

    // Eticheta „intră / nu intră în TEAM” de lângă titlul fiecărei liste (cerința lui Eugen, 22.12).
    const ET_TEAM = {
      da:   ['inv-team-da',   '✔ intră în TEAM cu cât s-a numărat'],
      zero: ['inv-team-zero', '⚠ intră în TEAM cu 0 — stocul lor devine 0'],
      nu:   ['inv-team-nu',   '✘ NU intră în TEAM'],
      clar: ['inv-team-nu',   '✘ NU intră în TEAM până nu le lămurești'],
      vechi:['inv-team-nu',   '✘ NU intră în TEAM — în TEAM rămân cu stocul vechi'],
    };
    const etTeam = k => `<span class="inv-et ${ET_TEAM[k][0]}">${ET_TEAM[k][1]}</span>`;
    const cat = escapeHtml(s.categorie || '');

    // Capul de tabel pe două rânduri (cerința lui Eugen, 22.12): titlurile din mai multe cuvinte se rup, ca pagina să fie mai îngustă.
    const CAP_RUPT = { 'Cod de bare': 'Cod<br>de bare', 'De ce e suspect': 'De ce<br>e suspect', 'Cod citit': 'Cod<br>citit' };
    const titluCap = t => CAP_RUPT[t] || (/^\S+ \S+$/.test(t) ? t.replace(' ', '<br>') : t);
    // Eugen 22.12: textele lungi se rup pe rânduri, ca tabelul (cu „Şterge”) să încapă în pagină
    const COL_LUNGA = { 'Denumire': 'inv-lung', 'Familie': 'inv-mediu', 'Furnizor': 'inv-mediu' };
    const tabel = (randuri, coloane, gol, cheie, atrRand) => randuri.length === 0 ? `<p class="mic">${gol}</p>` : `
      <div class="tabel-wrap"><table class="sort-client" data-inv="${cheie}">
        <thead><tr>${coloane.map(c => c.faraSort ? '<th></th>' : `<th class="sort-sk${c.nr ? ' nr' : ''}" data-sk-type="${c.nr ? 'nr' : 'text'}">${titluCap(c.t)}</th>`).join('')}</tr></thead>
        <tbody>${randuri.map(x => `<tr${atrRand ? ' ' + atrRand(x) : ''}>${coloane.map(c => {
          const v = c.v(x);
          const sv = c.nr ? Number(v ?? 0) : escapeHtml(v ?? '');
          const af = c.f ? c.f(v, x) : escapeHtml(v ?? '');
          return `<td class="${c.nr ? 'nr' : ''}${COL_LUNGA[c.t] ? ' ' + COL_LUNGA[c.t] : ''}${c.cls ? ' ' + c.cls(x) : ''}" data-sv="${sv}">${af}</td>`;
        }).join('')}</tr>`).join('')}</tbody>
      </table></div>`;

    const colProduse = [
      { t: 'Cod de bare', v: x => x.cod_bare },
      { t: 'Cod intern', v: x => x.cod_art },
      { t: 'Denumire', v: x => x.nume_art },
      { t: 'Familie', v: x => x.familie },
      { t: 'Furnizor', v: x => x.furnizor },
      { t: 'Numărat', v: x => x.numarat, nr: true, f: v => fmtNr(v, 3) },
      { t: 'Stoc scriptic', v: x => x.scriptic, nr: true, f: v => fmtNr(v, 3) },
      { t: 'Diferenţa', v: x => x.diferenta, nr: true, f: v => (Number(v) > 0 ? '+' : '') + fmtNr(v, 3),
        cls: x => Number(x.diferenta) < 0 ? 'inv-minus' : (Number(x.diferenta) > 0 ? 'inv-plus' : '') },
      { t: 'Ultima scanare', v: x => x.ultima_scanare, f: v => fmtDataOra(v) },
    ];

    // IAS-6: butonul „Șterge” — ultima coloană (nu mută indexul coloanelor sortate), numai cât sesiunea e deschisă.
    const cuSterge = (coloane, lista) => poateSterge ? coloane.concat([{ t: '', faraSort: true, v: () => '',
      f: (v, x) => `<button class="btn-secundar btn-inv-mic" data-sterge="${escapeHtml(x.cod_art)}" data-lista="${lista}">Șterge</button>` }]) : coloane;
    const atrCaut = cuIAS ? (x => 'data-caut="' + escapeHtml(IA.textCautare(x)) + '"') : undefined;

    // Produsele din balanţă necunoscute la noi (decizia 175): scanate intră în fişierul TEAM, nescanate nu.
    const noiScanate = (d.fara_familie || []).filter(x => Number(x.numarat) > 0);
    const noiNescanate = (d.fara_familie || []).filter(x => !(Number(x.numarat) > 0) && Number(x.scriptic) !== 0);
    const colNoi = [
      { t: 'Cod de bare', v: x => x.cod_bare }, { t: 'Cod intern', v: x => x.cod_art },
      { t: 'Denumire', v: x => x.nume_art },
      { t: 'Numărat', v: x => x.numarat, nr: true, f: v => fmtNr(v, 3) },
      { t: 'Stoc scriptic', v: x => x.scriptic, nr: true, f: v => fmtNr(v, 3) }];
    // Ordinea aleasă pe coloane și derularea din tabele se păstrează la reîmprospătare.
    const pastrat = {};
    loc.querySelectorAll('table[data-inv]').forEach(tb => {
      const ths = [...tb.querySelectorAll('thead th')];
      const i = ths.findIndex(h => h.dataset.skDir);
      const w = tb.closest('.tabel-wrap');
      pastrat[tb.dataset.inv] = { col: i, dir: i >= 0 ? ths[i].dataset.skDir : '',
                                  sus: w ? w.scrollTop : 0, stanga: w ? w.scrollLeft : 0 };
    });
    const ciVechi = document.getElementById('inv-caut');
    let cautFocus = null;
    if (ciVechi) { cautText = ciVechi.value; if (document.activeElement === ciVechi) cautFocus = [ciVechi.selectionStart, ciVechi.selectionEnd]; }
    if (stergePanou) { const sm = document.getElementById('inv-sterge-motiv'); if (sm) stergePanou.motiv = sm.value; }
    loc.innerHTML = `
      <div class="inv-antet">
        <div><b>${escapeHtml(numeGestiune(s.cod_depozit))} — ${escapeHtml(s.categorie)}</b> · ziua ${fmtData(s.ziua)}
          · sesiunea nr. ${Number(s.id)} ${s.proba ? '<span class="badge">probă</span>' : ''}
          · <span class="badge ${deschisa ? 'ok' : ''}">${deschisa ? 'deschisă' : 'închisă'}</span></div>
        <div class="mic">Actualizat ${fmtDataOra(d.calculat_la)}${deschisa ? ' · se reîmprospătează singur la 10 secunde' : ''}</div>
      </div>
      ${d.orientativ
        ? `<div class="mesaj warn"><b>ORIENTATIV:</b> fişa de referinţă nu e încărcată; stocul scriptic e cel din balanţa de luni (date la ${fmtData(d.la_zi)}). Diferenţele sunt provizorii.
             ${deschisa ? '<div class="inv-balanta-btn"><button id="inv-balanta-drive">Încarcă ultima balanță din Drive</button> <button id="inv-balanta-alege" class="btn-secundar">Încarcă balanța de pe calculator</button></div>' : ''}</div>`
        : `<div class="mesaj">Stocul scriptic: din fişa <b>${escapeHtml(s.ref_fisier)}</b> (${fmtInt(s.ref_pozitii)} poziţii, încărcată ${fmtDataOra(s.ref_incarcat_la)}).
             ${deschisa ? '<button id="inv-balanta-drive" class="btn-secundar btn-inv-mic">Înlocuiește cu ultima din Drive</button> <button id="inv-balanta-alege" class="btn-secundar btn-inv-mic">Înlocuiește balanța (de pe calculator)</button>' : ''}</div>`}
      <div id="inv-balanta"></div>
      <div class="inv-cifre">
        <div><span>Produse numărate</span><b>${fmtInt(scanate.length)}</b></div>
        <div><span>Bucăţi numărate</span><b>${fmtNr(bucNum, 3)}</b></div>
        <div><span>Cu diferenţă</span><b>${fmtInt(cuDif)}</b></div>
        ${plus ? `<div><span>Pe plus</span><b>${fmtInt(plus.produse)}</b></div>` : ''}
        <div><span>Nescanate cu stoc</span><b>${fmtInt(nescanate.length)}</b></div>
        <div class="${nelamurite.length ? 'inv-cifra-rosie' : ''}"><span>De clarificat</span><b>${fmtInt(nelamurite.length)}</b></div>
        ${(d.necunoscute || []).length ? `<div><span>Coduri necunoscute (numărate, regula veche)</span><b>${fmtInt(d.necunoscute.length)}</b></div>` : ''}
      </div>
      <div class="inv-butoane">
        <button id="inv-descarca">Descarcă lista (Excel)</button>
        <button id="inv-descarca-2" class="btn-secundar">Descarcă necunoscute + altă categorie</button>
        <button id="inv-descarca-team" class="btn-secundar"${d.orientativ ? ' disabled title="Întâi se încarcă balanța de referință"' : (teamInCurs ? ' disabled' : '')}>Descarcă pentru TEAM</button>
        ${deschisa ? '<button id="inv-inchide" class="btn-secundar">Închide sesiunea</button>'
                   : '<button id="inv-redeschide" class="btn-secundar">Redeschide sesiunea</button>'}
        ${s.proba ? '<button id="inv-sterge" class="btn-secundar">Şterge proba</button>' : ''}
        <span id="inv-mesaj" class="mic"></span>
      </div>
      ${d.orientativ ? '<p class="mic">Fișierul pentru TEAM: întâi se încarcă balanța de referință.</p>' : ''}
      <div id="inv-mesaj-team" class="mesaj inv-team" hidden></div>
      <p class="mic inv-legenda">Lângă titlul fiecărei liste scrie ce se întâmplă cu ea în fișierul pentru TEAM:
        ${etTeam('da')} ${etTeam('zero')} ${etTeam('nu')}</p>

      ${clar.length ? `
        <h3 class="${nelamurite.length ? 'inv-titlu-rosu' : ''}">Coduri de clarificat (${fmtInt(nelamurite.length)} ${nelamurite.length === 1 ? 'produs' : 'produse'} de lămurit din ${fmtInt(grupuri.length)}; ${nCoduri(clar.length)}) ${etTeam('clar')}</h3>
        <p class="mic">Produse ale căror coduri nu există nicăieri (operatorul a încercat până la 3 coduri de pe produs). NU s-au numărat; produsul stă deoparte. Butoanele lucrează pe <b>toate codurile produsului</b>: „Leagă de un produs” = codurile devin produsul ales, la toate inventarele de acum încolo; apoi numărătorul îl scanează din nou. „Nu se numără” = numai la inventarul acesta. Sesiunea nu se poate închide cât e ceva „DE CLARIFICAT”.</p>
        <div class="tabel-wrap"><table class="inv-clar">
          <thead><tr><th>Produs necunoscut</th><th>Cine</th><th>Prima</th><th>Ultima</th><th class="nr">Citiri</th><th>Stare</th><th></th></tr></thead>
          <tbody>${grupuri.map((g, i) => `<tr class="${g.deLamurit ? 'inv-clar-rosu' : ''}">
            <td><b>nr. ${fmtInt(g.nr)}</b> — ${nCoduri(g.coduri.length)}:<br>${g.coduri.map(x => `<span class="mono">${escapeHtml(x.cod)}</span>${g.stare === 'partial' ? ' <span class="mic">(' + escapeHtml(STARE_CLAR[x.stare] || x.stare) + (x.cod_art ? ' ' + escapeHtml(x.cod_art) : '') + ')</span>' : ''}`).join('<br>')}</td>
            <td>${escapeHtml((g.cine || []).join(', '))}</td>
            <td>${fmtDataOra(g.prima)}</td><td>${fmtDataOra(g.ultima)}</td>
            <td class="nr">${fmtInt(g.citiri)}</td>
            <td><b>${escapeHtml(STARE_CLAR[g.stare] || g.stare)}</b>${g.cod_art ? ' — ' + escapeHtml(g.cod_art) + ' ' + escapeHtml(g.nume_art || '') : ''}${g.stare === 'legat' ? (g.rescanat ? ' (rescanat)' : ' — <b>ÎNCĂ NERESCANAT</b>') : ''}${g.nota ? ' — ' + escapeHtml(g.nota) : ''}</td>
            <td class="inv-clar-btn">${deschisa && IA && IA.grupeazaClarificari ? (g.stare === 'nelamurit'
                ? `<button class="btn-secundar btn-inv-mic" data-clar="leaga" data-i="${i}">Leagă de un produs</button> <button class="btn-secundar btn-inv-mic" data-clar="nsn" data-i="${i}">Nu se numără</button>`
                : (['legat', 'nu_se_numara', 'partial'].includes(g.stare) ? `<button id="inv-clar-anul-${i}" class="btn-secundar btn-inv-mic">Anulează</button>` : '')) : ''}</td>
          </tr>`).join('')}</tbody>
        </table></div>
        <div id="inv-clar-panou"></div>` : ''}

      ${suspecte.length ? `
        <h3 class="inv-titlu-rosu">Diferențe mari — verifică-le la raft înainte de închidere (${fmtInt(suspecte.length)}) ${etTeam('da')}</h3>
        <p class="mic">Produse la care numărătoarea diferă foarte mult de program: de 10 ori sau mai mult (și cu cel puțin 5 bucăți), ori 20+ numărate fără stoc în program, ori numărat 0 la 20+ în program. Des e o confuzie de unitate (top / set / cutie numărate ca bucăți sau invers).${d.orientativ ? ' <b>Provizoriu, fără balanță:</b> scripticul e din balanța de luni.' : ''}</p>
        ${tabel(suspecte, [
          { t: 'Cod de bare', v: x => x.cod_bare },
          { t: 'Cod intern', v: x => x.cod_art },
          { t: 'Denumire', v: x => x.nume_art },
          { t: 'UM', v: x => x.um },
          { t: 'Numărat', v: x => x.numarat, nr: true, f: v => fmtNr(v, 3) },
          { t: 'Stoc scriptic', v: x => x.scriptic, nr: true, f: v => fmtNr(v, 3) },
          { t: 'De ce e suspect', v: x => x.motiv },
        ], '', 'suspecte')}` : (IA ? '' : '<p class="mic">Raportul „Diferențe suspecte” nu s-a putut încărca (internet?).</p>')}

      ${cuIAS ? `
        <div class="inv-caut">
          <label>Caută în produsele scanate <input id="inv-caut" maxlength="100" placeholder="cod de bare, cod intern sau o bucată din denumire" autocomplete="off" value="${escapeHtml(cautText)}"></label>
          <button id="inv-caut-goleste" class="btn-secundar btn-inv-mic">Golește</button>
          <p id="inv-caut-rezumat" class="mic"></p>
          <div id="inv-sterge-panou"></div>
        </div>
        <h3>Pe plus — s-a numărat mai mult decât scrie în program (${fmtInt(plus.produse)} ${plus.produse === 1 ? 'produs' : 'produse'}, +${fmtNr(plus.bucati, 3)} bucăți)<span id="inv-caut-n-plus"></span> ${etTeam('da')}</h3>
        <p class="mic">Produsele de aici sunt și în lista „Scanate”. Produsele noi și cele vechi scanate au listele lor, mai jos.${d.orientativ ? ' <b>Provizoriu, fără balanță.</b>' : ''}</p>
        ${tabel(plus.randuri, cuSterge(colProduse, 'plus'), 'Niciun produs pe plus.', 'plus', atrCaut)}`
        : '<p class="mic">Căutarea și ștergerea nu s-au putut încărca (internet?).</p>'}
      <h3>Numărate — toate produsele scanate (${fmtInt(scanate.length)})<span id="inv-caut-n-scanate"></span> ${etTeam('da')}</h3>
      ${tabel(scanate, cuSterge(colProduse, 'scanate'), 'Nimic scanat încă.', 'scanate', atrCaut)}
      <h3>NEnumărate — au stoc în program, dar nu s-au scanat (${fmtInt(nescanate.length)}) ${etTeam('zero')}</h3>
      <p class="mic">Dacă le găsești pe raft, numărătorul să le scaneze înainte de închidere; altfel în TEAM ies cu 0.</p>
      ${tabel(nescanate, colProduse.slice(0, 8), 'Toate produsele cu stoc au fost scanate.', 'nescanate')}
      ${laZero.length ? `
        <h3>Aduse la 0 — scanate, apoi șterse sau corectate la zero (${fmtInt(laZero.length)}) ${etTeam('zero')}</h3>
        <p class="mic">În fișierul pentru TEAM ies cu 0, la fel ca nescanatele. Dacă produsul e pe raft, numărătorul îl scanează din nou.</p>
        ${tabel(laZero, colProduse, '', 'la_zero')}` : ''}
      <h3>Coduri necunoscute (regula veche) (${fmtInt((d.necunoscute || []).length)}) ${etTeam('nu')}</h3>
      ${tabel(d.necunoscute || [], [
        { t: 'Cod citit', v: x => x.cod_citit },
        { t: 'Bucăţi', v: x => x.cantitate, nr: true, f: v => fmtNr(v, 3) },
        { t: 'Notă', v: x => x.note },
        { t: 'Ultima scanare', v: x => x.ultima_scanare, f: v => fmtDataOra(v) }], 'Niciun cod necunoscut.', 'necunoscute')}
      <h3>Scanate, dar nu sunt „${cat}” — din altă categorie (${fmtInt((d.alta_categorie || []).length)}) ${etTeam('nu')}</h3>
      <p class="mic">Nu fac parte din ce se numără azi; nu schimbă stocul lor. Se numără la inventarul categoriei lor.</p>
      ${tabel(d.alta_categorie || [], cuSterge([
        { t: 'Cod de bare', v: x => x.cod_bare }, { t: 'Cod intern', v: x => x.cod_art },
        { t: 'Denumire', v: x => x.nume_art }, { t: 'Familie', v: x => x.familie },
        { t: 'Bucăţi', v: x => x.cantitate, nr: true, f: v => fmtNr(v, 3) }], 'alta'), 'Nimic.', 'alta')}
      ${noiScanate.length ? `
        <h3>Numărate, produse noi — sunt în balanță, dar lipsesc din lista noastră (${fmtInt(noiScanate.length)}) ${etTeam('da')}</h3>
        ${tabel(noiScanate, cuSterge(colNoi, 'noi_scanate'), '', 'noi_scanate')}` : ''}
      ${(d.vechi || []).length ? `
        <h3>Numărate, produse vechi — din istoricul firmei, în program au 0 (${fmtInt(d.vechi.length)}) ${etTeam('da')}</h3>
        <p class="mic">Produse care nu mai sunt în lista curentă, găsite în istoricul firmei (din 04.2024). Intră în fişierul TEAM cu stoc scriptic 0.</p>
        ${tabel(d.vechi, cuSterge([
          { t: 'Cod de bare', v: x => x.cod_bare }, { t: 'Cod intern', v: x => x.cod_art },
          { t: 'Denumire', v: x => x.nume_art }, { t: 'UM', v: x => x.um },
          { t: 'Numărat', v: x => x.numarat, nr: true, f: v => fmtNr(v, 3) },
          { t: 'Ultima mişcare', v: x => x.ultima_miscare, f: v => v ? fmtData(v) : 'fără mişcare din 04.2024' }], 'vechi'), '', 'vechi')}` : ''}
      ${noiNescanate.length ? `
        <h3>NEnumărate, produse noi — sunt în balanță, dar lipsesc din lista noastră (${fmtInt(noiNescanate.length)}) ${etTeam('vechi')}</h3>
        <p class="mic">Produse din balanţă pe care baza noastră nu le cunoaşte încă. Dacă s-a respectat regula (nimic trimis la magazin din lunea săptămânii inventarului), lista e goală.</p>
        ${tabel(noiNescanate, colNoi, '', 'noi_nescanate')}` : ''}`;

    initSortClient(loc);
    loc.querySelectorAll('table[data-inv]').forEach(tb => {
      const p = pastrat[tb.dataset.inv];
      if (!p) return;
      if (p.col >= 0) {
        const th = tb.querySelectorAll('thead th')[p.col];
        if (th) { th.dataset.skDir = p.dir === 'asc' ? 'desc' : 'asc'; th.click(); }   // click-ul întoarce sensul
      }
      const w = tb.closest('.tabel-wrap');
      if (w) { w.scrollTop = p.sus; w.scrollLeft = p.stanga; }
    });
    window.scrollTo(0, scrollY);

    // IAS-5: căutarea — filtrează pe loc „Pe plus” și „Scanate”; rezumatul spune unde se mai găsește produsul.
    const aplicaCautare = () => {
      if (!cuIAS) return;
      const cuv = IA.cuvinteCautare(cautText);
      const nGasit = {};
      for (const cheie of ['plus', 'scanate']) {
        let k = 0;
        loc.querySelectorAll(`table[data-inv="${cheie}"] tbody tr[data-caut]`).forEach(tr => {
          const da = IA.sePotriveste(tr.dataset.caut, cuv); tr.hidden = !da; if (da) k++;
        });
        nGasit[cheie] = k;
        const sp = document.getElementById('inv-caut-n-' + cheie);
        if (sp) sp.textContent = cuv.length ? ' — găsite ' + fmtInt(k) : '';
      }
      const rez = document.getElementById('inv-caut-rezumat');
      if (!rez) return;
      if (!cuv.length) { rez.textContent = ''; return; }
      const alte = [['Nescanate', nescanate], ['Aduse la 0', laZero], ['Din altă categorie', d.alta_categorie || []],
        ['Produse noi', noiScanate.concat(noiNescanate)], ['Produse vechi', d.vechi || []]]
        .map(([t, l]) => [t, IA.cautaInRanduri(l, cautText).length]).filter(([, n]) => n > 0);
      rez.textContent = (nGasit.scanate === 0 ? 'Niciun produs scanat nu se potrivește. ' : '')
        + (alte.length ? 'Se mai găsește în: ' + alte.map(([t, n]) => t + ' (' + fmtInt(n) + ')').join(', ') + '.' : '');
    };
    aplicaCautare();
    const ci = document.getElementById('inv-caut');
    if (ci) {
      ci.addEventListener('input', () => { cautText = ci.value; aplicaCautare(); });
      ci.addEventListener('keydown', ev => { if (ev.key === 'Enter') ev.preventDefault(); });
      if (cautFocus) { ci.focus({ preventScroll: true }); try { ci.setSelectionRange(cautFocus[0], cautFocus[1]); } catch (e) { /* nimic */ } }
    }
    const cg = document.getElementById('inv-caut-goleste');
    if (cg) cg.addEventListener('click', () => { cautText = ''; if (ci) { ci.value = ''; ci.focus(); } aplicaCautare(); });
    if (stergePanou) deseneazaSterge();

    const mesaj = t => { const m = document.getElementById('inv-mesaj'); if (m) m.textContent = t; };
    const cuArmare = (btnId, text, fn, inainte) => {
      const b = document.getElementById(btnId);
      if (!b) return;
      if (armat === btnId) { b.textContent = 'Sigur? Apasă din nou'; }
      b.addEventListener('click', async () => {
        if (armat !== btnId) {
          if (inainte && inainte() === false) return;
          armat = btnId; b.textContent = 'Sigur? Apasă din nou';
          setTimeout(() => { if (armat === btnId) { armat = null; const bb = document.getElementById(btnId); if (bb) bb.textContent = text; } }, 6000);
          return;
        }
        armat = null;
        await fn();
      });
    };
    const schimbaStare = async st => {
      const { error: e } = await stare.client.rpc('ar_inv_seteaza_stare', { p_sesiune: id, p_stare: st });
      if (e) { mesaj((e.message || '').replace(/^inventar:\s*/, '')); return; }
      logActivitate('inventar', st === 'inchisa' ? 'inchide' : 'redeschide', { id });
      await deseneaza();
      porneste();
    };
    cuArmare('inv-inchide', 'Închide sesiunea', () => schimbaStare('inchisa'), () => {
      if (nelamurite.length && Number(nelamurite[0].reguli || 1) >= 2) {   // sesiunile vechi (reguli 1) nu au regula asta
        const m = nelamurite.reduce((s, g) => s + g.coduri.filter(x => x.stare === 'nelamurit').length, 0);
        mesaj('Mai sunt ' + nelamurite.length + (nelamurite.length === 1 ? ' produs necunoscut nelămurit (' : ' produse necunoscute nelămurite (') + nCoduri(m) + ') — leagă-le sau marchează-le «nu se numără» (vezi „Coduri de clarificat”).');
        return false;
      }
      const atentie = [];
      if (legateNerescanate.length) atentie.push(legateNerescanate.length + (legateNerescanate.length === 1 ? ' produs legat nu a fost încă scanat din nou — NU e numărat' : ' produse legate nu au fost încă scanate din nou — NU sunt numărate'));
      if (suspecte.length) atentie.push(suspecte.length + ' diferențe suspecte (vezi lista) — verifică-le la raft');
      if (atentie.length) mesaj('Atenție: ' + atentie.join('; ') + '. Poți închide totuși.');
      return true;
    });

    // ---- coduri de clarificat (L2)
    const clarActiune = async (fel, fn) => {
      const r = await fn();
      if (r.error) { const t = (r.error.message || '').replace(/^inventar:\s*/, ''); mesaj(t); return t; }
      logActivitate('inventar', fel, { id, rezultat: r.data });
      mesaj(String(r.data || ''));
      return true;
    };
    grupuri.forEach((g, i) => cuArmare('inv-clar-anul-' + i, 'Anulează', async () => {
      if (await clarActiune('clar-anuleaza', () => stare.client.rpc('ar_inv_anuleaza_grup', { p_sesiune: id, p_cod: g.cheie })) === true) await deseneaza();
    }));
    const panou = document.getElementById('inv-clar-panou');
    const inchidePanou = async () => { clarPanou = null; await deseneaza(); };
    // prețul (lista MAGAZINE) numai la inventarul din magazine; la Showroom și depozite nu (Eugen, 12.12.2026)
    const cuPret = (GEST_MAP[s.cod_depozit] || {}).tip === 'magazin';
    const numeGest = (GEST_MAP[s.cod_depozit] || {}).nume || s.cod_depozit;   // stocul din gestiunea sesiunii (19l, numai admin)
    // INV2-G9: înainte de confirmare se recitește grupul; dacă între timp a primit alt cod, se cere încă o confirmare.
    const grupulEAcelasi = async c => {
      const r2 = await stare.client.rpc('ar_inv_de_clarificat', { p_sesiune: id });
      if (r2.error || !Array.isArray(r2.data) || !(IA && IA.grupeazaClarificari)) return true;   // nu putem verifica: baza oricum leagă grupul
      const g = IA.grupeazaClarificari(r2.data).find(x => x.coduri.some(y => c.coduri.includes(y.cod) || y.cod === c.cod));
      if (!g) return true;
      const noi = g.coduri.filter(x => x.stare !== 'gasit_intre_timp').map(x => x.cod);
      const cun = g.coduri.filter(x => x.stare === 'gasit_intre_timp').map(x => 'Codul ' + x.cod + ' (articolul ' + (x.cod_art || '?') + ')');
      const la = a => a.slice().sort().join('|');
      if (la(noi) === la(c.coduri) && la(cun) === la(c.cunoscute)) return true;
      if (clarPanou !== c) return false;
      if (!noi.length) { mesaj('Între timp toate codurile acestui produs au devenit cunoscute — nu mai e nimic de lămurit.'); await inchidePanou(); return false; }
      c.coduri = noi; c.cunoscute = cun; c.cod = g.cheie;
      c.schimbat = true;
      deseneazaPanou();
      return false;
    };
    const deseneazaPanou = () => {
      if (!panou || !clarPanou) return;
      const c = clarPanou;
      if (c.faza === 'nsn') {
        panou.innerHTML = `<div class="mesaj warn">${c.schimbat ? '<b>ATENȚIE: între timp s-au schimbat codurile acestui produs — verifică lista din nou.</b><br>' : ''}<b>${c.coduri.length === 1 ? 'Codul' : 'Codurile'} ${escapeHtml(c.coduri.join(', '))} nu se numără</b> la inventarul acesta.${c.cunoscute.length ? ' ' + escapeHtml(c.cunoscute.join('; ')) + ' — deja cunoscut, rămâne așa.' : ''}
          <div class="inv-clar-rand"><input id="inv-clar-nota" maxlength="200" value="${escapeHtml(c.nota || '')}" placeholder="De ce? (de ex. etichetă de pe cutie, pliant) — nu e obligatoriu">
          <button id="inv-clar-nsn-ok">Confirmă</button> <button id="inv-clar-renunta" class="btn-secundar">Renunță</button></div></div>`;
        document.getElementById('inv-clar-nsn-ok').addEventListener('click', async () => {
          const nota = document.getElementById('inv-clar-nota').value;
          c.nota = nota;
          if (c.lucreaza) return;
          c.lucreaza = true;
          try {
            if (!(await grupulEAcelasi(c)) || clarPanou !== c) return;
            await new Promise(r => setTimeout(r, 0));
          } finally { setTimeout(() => { c.lucreaza = false; }, 1500); }
          if (await clarActiune('clar-nu-se-numara', () => stare.client.rpc('ar_inv_grup_nu_se_numara', { p_sesiune: id, p_cod: c.cod, p_nota: nota })) === true) await inchidePanou();
        });
      } else if (c.faza === 'confirma') {
        panou.innerHTML = `<div class="mesaj warn">${c.schimbat ? '<b>ATENȚIE: între timp s-au schimbat codurile acestui produs — verifică lista din nou.</b><br>' : ''}${c.coduri.length === 1 ? 'Codul' : 'Codurile'} <b>${escapeHtml(c.coduri.join(', '))}</b> ${c.coduri.length === 1 ? 'va fi' : 'vor fi'} de acum, <b>la toate inventarele</b>, produsul
          <b>${escapeHtml(c.art.cod_art)} ${escapeHtml(c.art.nume_art || '')}</b>${c.art.vechi ? ' (produs vechi)' : ''}.${c.cunoscute.length ? ' ' + escapeHtml(c.cunoscute.join('; ')) + ' — deja cunoscut, rămâne așa.' : ''}
          <div class="inv-clar-rand"><button id="inv-clar-leaga-ok">${c.inlocuieste ? 'Înlocuiește legătura veche' : 'Da, leagă'}</button> <button id="inv-clar-inapoi" class="btn-secundar">Alt produs</button> <button id="inv-clar-renunta" class="btn-secundar">Renunță</button></div></div>`;
        document.getElementById('inv-clar-leaga-ok').addEventListener('click', async () => {
          // al doilea click după „e deja legat de alt articol” = înlocuiește legătura veche
          const inloc = !!c.inlocuieste;
          if (c.lucreaza) return;
          c.lucreaza = true;
          try {
            if (!(await grupulEAcelasi(c)) || clarPanou !== c) return;
            await new Promise(r => setTimeout(r, 0));
          } finally { setTimeout(() => { c.lucreaza = false; }, 1500); }
          const rez = await clarActiune('clar-leaga', () => stare.client.rpc('ar_inv_leaga_grup', { p_sesiune: id, p_cod: c.cod, p_cod_art: c.art.cod_art, p_inlocuieste: inloc }));
          if (rez === true) { await inchidePanou(); return; }
          if (!inloc && /deja legat/.test(rez)) { c.inlocuieste = true; deseneazaPanou(); }
        });
        document.getElementById('inv-clar-inapoi').addEventListener('click', () => { c.faza = 'cauta'; c.inlocuieste = false; deseneazaPanou(); });
      } else {
        panou.innerHTML = `<div class="mesaj">Leagă ${c.coduri.length === 1 ? 'codul' : 'codurile'} <b>${escapeHtml(c.coduri.join(', '))}</b> de un produs. Caută după o bucată de denumire, de cod intern sau de cod de bare (cel puțin 3 caractere). Produsele cu stoc în gestiune apar primele:
          <div class="inv-clar-rand"><input id="inv-clar-text" maxlength="100" value="${escapeHtml(c.text || '')}"> <button id="inv-clar-cauta">Caută</button> <button id="inv-clar-renunta" class="btn-secundar">Renunță</button></div>
          <div id="inv-clar-rez">${(c.rezultate || []).length ? c.rezultate.map((a, j) => `<button class="btn-secundar inv-clar-art" data-j="${j}">${a.cod_bare ? escapeHtml(a.cod_bare) + ' — ' : ''}${escapeHtml(a.cod_art)} — ${escapeHtml(a.nume_art || '')}${cuPret && a.pret != null ? ' — ' + fmtNr(a.pret, 2) + ' lei' : ''}${a.stoc != null ? ' — <b>stoc ' + escapeHtml(numeGest) + ': ' + fmtNr(Number(a.stoc), Number.isInteger(Number(a.stoc)) ? 0 : 2) + '</b>' : ''}${a.vechi ? ' — vechi' : ''}</button>`).join('') : (c.rezultate ? '<p class="mic">Nimic găsit.</p>' : '')}</div></div>`;
        const cauta = async () => {
          c.text = document.getElementById('inv-clar-text').value;
          const { data: rz, error: ez } = await stare.client.rpc('ar_inv_cauta_text', { p_sesiune: id, p_text: c.text });
          if (ez) { mesaj((ez.message || '').replace(/^inventar:\s*/, '')); return; }
          c.rezultate = rz || [];
          deseneazaPanou();
        };
        document.getElementById('inv-clar-cauta').addEventListener('click', cauta);
        const ct = document.getElementById('inv-clar-text');
        ct.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); cauta(); } });
        ct.focus();
        panou.querySelectorAll('.inv-clar-art').forEach(b => b.addEventListener('click', () => {
          c.art = c.rezultate[Number(b.dataset.j)]; c.faza = 'confirma'; c.inlocuieste = false; deseneazaPanou();
        }));
      }
      const rn = document.getElementById('inv-clar-renunta');
      if (rn) rn.addEventListener('click', inchidePanou);
    };
    loc.querySelectorAll('button[data-clar]').forEach(b => b.addEventListener('click', () => {
      const g = grupuri[Number(b.dataset.i)];
      if (!g) return;
      clarPanou = { cod: g.cheie, coduri: g.coduri.filter(x => x.stare !== 'gasit_intre_timp').map(x => x.cod),
                    cunoscute: g.coduri.filter(x => x.stare === 'gasit_intre_timp').map(x => 'Codul ' + x.cod + ' (articolul ' + (x.cod_art || '?') + ')'),
                    faza: b.dataset.clar === 'nsn' ? 'nsn' : 'cauta', rezultate: null, text: '' };
      deseneazaPanou();
      if (panou) panou.scrollIntoView({ block: 'nearest' });
    }));
    if (clarPanou) deseneazaPanou();
    cuArmare('inv-redeschide', 'Redeschide sesiunea', () => schimbaStare('deschisa'));
    cuArmare('inv-sterge', 'Şterge proba', async () => {
      const { data: t, error: e } = await stare.client.rpc('ar_inv_sterge_proba', { p_sesiune: id });
      if (e) { mesaj((e.message || '').replace(/^inventar:\s*/, '')); return; }
      logActivitate('inventar', 'sterge-proba', { id, rezultat: t });
      opresteInventarTimer();
      location.hash = '#/inventar';
    });

    const numeFisier = 'inventar-' + numeGestiune(s.cod_depozit) + '-' + s.categorie + '-' + s.ziua + (d.orientativ ? '-ORIENTATIV' : '');
    document.getElementById('inv-descarca').addEventListener('click', () => {
      descarcaCsv(numeFisier, [
        { titlu: 'Magazin', val: () => numeGestiune(s.cod_depozit) },
        { titlu: 'Ziua', val: () => fmtData(s.ziua) },
        { titlu: 'Cod intern', val: x => invText(x.cod_art) },
        { titlu: 'Cod de bare', val: x => invText(x.cod_bare) },
        { titlu: 'Denumire', val: x => invSigur(x.nume_art) },
        { titlu: 'UM', val: x => invSigur(x.um) },
        { titlu: 'Familie', val: x => invSigur(x.familie) },
        { titlu: 'Furnizor', val: x => invSigur(x.furnizor) },
        { titlu: 'Stoc scriptic', val: x => Number(x.scriptic) },
        { titlu: 'Numarat', val: x => Number(x.numarat) },
        { titlu: 'Diferenta', val: x => Number(x.diferenta) },
        { titlu: 'Stare', val: x => x.stare === 'NESCANAT' ? 'NESCANAT' : 'numarat' },
        // istoricul mișcărilor începe la 01.04.2024: gol = nicio mișcare de atunci (marfă veche), nu o lipsă din program
        { titlu: 'Ultima intrare', val: x => x.ultima_intrare ? fmtData(x.ultima_intrare) : FARA_INTRARE },
        { titlu: 'Ultima vanzare', val: x => x.ultima_vanzare ? fmtData(x.ultima_vanzare) : FARA_VANZARE },
      ], ultim.randuri || []);
    });
    document.getElementById('inv-descarca-2').addEventListener('click', () => {
      const nrGrup = new Map();
      for (const g of grupuri) for (const x of g.coduri) nrGrup.set(x.cod, g.nr + ' (' + g.coduri.length + (g.coduri.length === 1 ? ' cod)' : ' coduri)'));
      const rows = [
        ...(ultim.necunoscute || []).map(x => ({ fel: 'cod necunoscut', cod: x.cod_citit, art: '', nume: x.note || '', fam: '', cant: Number(x.cantitate), scr: null })),
        ...(ultim.alta_categorie || []).map(x => ({ fel: 'alta categorie', cod: x.cod_bare, art: x.cod_art, nume: x.nume_art, fam: x.familie, cant: Number(x.cantitate), scr: null })),
        ...(ultim.fara_familie || []).map(x => ({ fel: Number(x.numarat) > 0 ? 'produs nou, scanat (intra in fisierul TEAM)' : 'produs nou, NESCANAT', cod: x.cod_bare, art: x.cod_art, nume: x.nume_art, fam: '', cant: Number(x.numarat), scr: Number(x.scriptic) })),
        ...(ultim.vechi || []).map(x => ({ fel: 'produs vechi, scanat (intra in fisierul TEAM)', cod: x.cod_bare, art: x.cod_art, nume: x.nume_art, fam: '', cant: Number(x.numarat), scr: 0 })),
        ...clar.map(x => ({ grup: nrGrup.get(x.cod) || '', fel: 'cod de clarificat: ' + ({ nelamurit: 'NELAMURIT', legat: 'legat', nu_se_numara: 'nu se numara', gasit_intre_timp: 'gasit intre timp' }[x.stare] || x.stare),
                            cod: x.cod, art: x.cod_art || '', nume: (x.nume_art || x.nota || '') + ' | citiri: ' + x.citiri + ', ' + (x.cine || []).join(', ') + ', ultima ' + fmtDataOra(x.ultima),
                            fam: '', cant: 0, scr: null })),
      ];
      descarcaCsv(numeFisier + '-necunoscute', [
        { titlu: 'Ce e', val: 'fel' },
        { titlu: 'Cod de bare / cod citit', val: x => invText(x.cod) },
        { titlu: 'Cod intern', val: x => x.art ? invText(x.art) : '' },
        { titlu: 'Denumire / nota', val: x => invSigur(x.nume) },
        { titlu: 'Familie', val: x => invSigur(x.fam) },
        { titlu: 'Bucati numarate', val: 'cant' },
        { titlu: 'Stoc scriptic', val: x => x.scr === null ? '' : x.scr },
        { titlu: 'Diferenta', val: x => x.scr === null ? '' : Math.round((x.cant - x.scr) * 1000) / 1000 },
        { titlu: 'Produs necunoscut nr.', val: x => x.grup || '' },
      ], rows);
    });

    // Balanța de referință încărcată din pagină (INB-7; deciziile 185, 187, 188).
    const arataBalanta = () => {
      const el = document.getElementById('inv-balanta');
      if (!el) return;
      const b = balanta;
      const alegeBtn = document.getElementById('inv-balanta-alege');
      const ocupat = ['citeste', 'trimite', 'drive'].includes(b.faza);
      if (alegeBtn) alegeBtn.disabled = ocupat;
      const driveBtn = document.getElementById('inv-balanta-drive');
      if (driveBtn) driveBtn.disabled = ocupat;
      if (b.faza === 'liber') { el.innerHTML = ''; return; }
      if (b.faza === 'drive') {
        el.innerHTML = `<div class="mesaj inv-balanta">${escapeHtml(b.text || 'Caut în Drive…')}</div>`;
        return;
      }
      if (b.faza === 'drive_ales') {
        const a = b.alegere, f = a.fisier;
        el.innerHTML = `<div class="mesaj ${a.refuz ? 'danger ' : ''}inv-balanta">
          ${f ? `<div><b>Cea mai nouă balanță din Drive:</b> ${escapeHtml(f.name)}</div>
          <div class="mic">data din nume ${fmtData(f.zi)} · pusă în Drive ${(f.createdTime || f.modifiedTime) ? fmtDataOra(f.createdTime || f.modifiedTime) : '?'} · ${fmtNr(Number(f.size || 0) / 1048576, 1)} MB</div>` : ''}
          ${a.refuz ? `<div><b>Nu se poate folosi:</b> ${escapeHtml(a.refuz)}. Pune balanța bună în folderul ARAFURA-INVENTAR din Drive sau încarcă fișierul de pe calculator.</div>` : ''}
          ${(a.atentionari || []).map(x => `<div class="inv-balanta-atentie">ATENȚIE: ${escapeHtml(x)}</div>`).join('')}
          <div class="inv-butoane">
            ${a.refuz ? '' : '<button id="inv-drive-foloseste">Folosește acest fișier</button>'}
            <button id="inv-drive-renunta" class="btn-secundar">Renunță</button>
          </div></div>`;
        const fo = document.getElementById('inv-drive-foloseste');
        if (fo) fo.addEventListener('click', () => descarcaDinDrive(f));
        document.getElementById('inv-drive-renunta').addEventListener('click', () => { balantaPas++; balanta = { faza: 'liber' }; arataBalanta(); });
        return;
      }
      if (b.faza === 'citeste') {
        el.innerHTML = `<div class="mesaj inv-balanta">${escapeHtml(b.text || 'Citesc fișierul…')}</div>`;
        return;
      }
      if (b.faza === 'refuz') {
        el.innerHTML = `<div class="mesaj danger inv-balanta"><b>Fișierul NU se încarcă:</b> ${escapeHtml(b.text)}
          <div class="mic">Fișierul trebuie să fie balanța din backoffice, în forma de luni, de la 1 ale lunii până ieri, cu numele AAAA-LL-ZZ-FIRMA.xlsx (data de ieri). Dacă numele are „(1)” la sfârșit, redenumește fișierul.</div>
          <div class="inv-butoane"><button id="inv-balanta-inchide" class="btn-secundar">Închide mesajul</button></div></div>`;
      } else if (b.faza === 'gata') {
        el.innerHTML = `<div class="mesaj inv-balanta inv-balanta-ok">${escapeHtml(b.text)}
          <div class="inv-butoane"><button id="inv-balanta-inchide" class="btn-secundar">Închide mesajul</button></div></div>`;
      } else if (b.faza === 'retea') {
        el.innerHTML = `<div class="mesaj danger inv-balanta">${escapeHtml(b.text)}
          <div class="inv-butoane"><button id="inv-balanta-inchide" class="btn-secundar">Închide mesajul</button></div></div>`;
      } else {                                   // rezumat / trimite
        const r = b.rez, c = r.control || {}, n = v => fmtInt(Number(v || 0));
        const alte = Object.keys(c.alte_gestiuni_ignorate || {}).length;
        el.innerHTML = `<div class="mesaj inv-balanta">
          ${b.avertRetea && b.faza === 'rezumat' ? `<div class="inv-balanta-atentie"><b>${escapeHtml(b.avertRetea)}</b></div>` : ''}
          <div><b>Rezumatul balanței — verifică înainte de „Confirmă”:</b></div>
          <div>Fișier <b>${escapeHtml(r.fisier)}</b> · perioada ${fmtData(r.de)} – ${fmtData(r.la)} · gestiunea ${escapeHtml(r.codDepozit)} (${escapeHtml(numeGestiune(r.codDepozit))}) · numărarea din ${fmtData(r.ziua)}</div>
          <div>În fișier: ${n(c.randuri_fisier)} rânduri; ale altor gestiuni (ignorate): ${n(c.randuri_ignorate)} din ${n(c.gestiuni_ignorate || alte)} gestiuni; fără cod de articol: ${n(c.fara_cod_articol)}</div>
          <div>Ale magazinului: ${n(c.randuri_magazin)} rânduri; produse: <b>${n(c.articole)}</b> (pe mai multe rânduri: ${n(c.pe_mai_multe_randuri)})</div>
          <div>Bucăți: <b>${fmtNr(c.bucati, 3)}</b>; cu stoc zero: ${n(c.stoc_zero)}; negative: ${n(c.negative)}; fără cod de bare: ${n(c.fara_cod_bare)}; stoc necitit (socotit 0): ${Number(c.stoc_necitit) > 0 ? '<b>' + n(c.stoc_necitit) + '</b>' : '0'}</div>
          ${(r.atentionari || []).map(a => `<div class="inv-balanta-atentie">ATENȚIE: ${escapeHtml(a)}</div>`).join('')}
          ${b.inlocuieste ? `<div class="inv-balanta-atentie"><b>ÎNLOCUIEȘTE balanța de acum: ${escapeHtml(b.vechi.fisier || '?')} (${n(b.vechi.pozitii)} poziții, încărcată la ${fmtDataOra(b.vechi.la)}). Scanările făcute rămân.</b></div>` : ''}
          <div class="inv-butoane">
            <button id="inv-balanta-confirma"${b.faza === 'trimite' ? ' disabled' : ''}>${b.faza === 'trimite' ? 'Se încarcă…' : 'Confirmă — încarcă balanța'}</button>
            <button id="inv-balanta-renunta" class="btn-secundar"${b.faza === 'trimite' ? ' disabled' : ''}>Renunță</button>
          </div></div>`;
      }
      const inchide = document.getElementById('inv-balanta-inchide');
      if (inchide) inchide.addEventListener('click', () => { balanta = { faza: 'liber' }; arataBalanta(); });
      const renunta = document.getElementById('inv-balanta-renunta');
      if (renunta) renunta.addEventListener('click', () => {
        if (balanta.faza !== 'rezumat') return;
        balantaPas++; balanta = { faza: 'liber' }; arataBalanta();       // rândurile citite se aruncă
      });
      const confirma = document.getElementById('inv-balanta-confirma');
      if (confirma) confirma.addEventListener('click', trimiteBalanta);
    };

    const citesteFisierBalanta = async (fisier) => {
      const pas = ++balantaPas;
      const inca = () => pas === balantaPas && generatie === inventarGeneratie;
      const refuz = t => { if (!inca()) return; balanta = { faza: 'refuz', text: t }; arataBalanta(); };
      balanta = { faza: 'citeste', text: 'Verific sesiunea și numele fișierului…' };
      arataBalanta();
      try {
        // starea proaspătă a sesiunii (gestiunea, ziua, are deja balanță?)
        const { data: st, error: e } = await stare.client.rpc('ar_inv_stare', { p_sesiune: id });
        if (!inca()) return;
        if (e) return refuz(invMesajBalanta(e));
        if (!st || !st.sesiune) return refuz('nu găsesc sesiunea — reîncarcă pagina și încearcă din nou.');
        const ses = st.sesiune;
        if (ses.stare !== 'deschisa') return refuz('sesiunea e închisă — întâi apasă „Redeschide sesiunea”.');
        const B = await incarcaInventarBalanta();
        if (!inca()) return;
        try { B.verificaNumele(fisier.name, String(ses.cod_depozit)); }       // refuz pe loc, fără citire
        catch (x) { return refuz(x && x.message ? x.message : String(x)); }
        balanta = { faza: 'citeste', text: 'Citesc fișierul… (poate dura până la un minut)' };
        arataBalanta();
        if (fisier.size > 50 * 1024 * 1024) return refuz('fișierul e prea mare (peste 50 MB) pentru o balanță.');
        const octeti = new Uint8Array(await fisier.arrayBuffer());
        if (!inca()) return;
        const rez = await B.citesteBalanta(octeti, fisier.name, { cod_depozit: ses.cod_depozit, ziua: ses.ziua }, {
          laProgres: nr => {
            if (!inca()) return;
            const el = document.querySelector('#inv-balanta .inv-balanta');
            if (el) el.textContent = 'Citesc fișierul… ' + fmtInt(nr) + ' rânduri (poate dura până la un minut)';
          },
        });
        if (!inca()) return;
        if ((rez.randuri || []).some(r => !Number.isFinite(Number(r.stoc))))
          return refuz('o celulă cu eroare în coloana «Stoc Final» (de ex. #N/A) — repar-o în Excel sau scoate din nou balanța.');
        let amprenta = null;                                   // decizia 187: SHA-256, nu MD5
        try {
          if (window.crypto && crypto.subtle) {
            const h = new Uint8Array(await crypto.subtle.digest('SHA-256', octeti));
            amprenta = 'sha256:' + Array.from(h, x => x.toString(16).padStart(2, '0')).join('');
          }
        } catch (x) { amprenta = null; }
        if (!inca()) return;
        balanta = {
          faza: 'rezumat', rez, amprenta,
          inlocuieste: !!ses.ref_incarcat_la,
          vechi: { fisier: ses.ref_fisier, pozitii: ses.ref_pozitii, la: ses.ref_incarcat_la },
        };
        arataBalanta();
      } catch (x) {
        if (x && x.name === 'Refuz') refuz(x.message);
        else refuz('nu pot citi fișierul — închide-l în Excel (dacă e deschis) și încearcă din nou. Dacă tot nu merge, cere fișierul din nou din backoffice.');
      }
    };

    const trimiteBalanta = async () => {
      if (balanta.faza !== 'rezumat') return;                  // două click-uri repezi = un singur apel
      const b = balanta;
      balanta = Object.assign({}, b, { faza: 'trimite' });
      arataBalanta();
      const pas = balantaPas;
      const control = Object.assign({}, b.rez.control, { atentionari: b.rez.atentionari || [] });
      let rasp;
      try {
        rasp = await stare.client.rpc('ar_inv_incarca_balanta', {
          p_sesiune: id, p_fisier: b.rez.fisier, p_amprenta: b.amprenta, p_la: b.rez.la,
          p_randuri: b.rez.randuri, p_control: control, p_inlocuieste: !!b.inlocuieste,
        });
      } catch (x) {
        rasp = { error: { message: String(x && x.message || x), retea: true } };
      }
      if (pas !== balantaPas || generatie !== inventarGeneratie) return;
      const e = rasp.error;
      if (e) {
        const retea = e.retea || (!e.code && /fetch|network|abort|timeout|load failed/i.test(e.message || '')) || !e.code;
        const definitiv = e.code === 'P0001' || e.code === '57014' || /^(inventar|ar_inv_incarca_referinta):/.test(e.message || '');
        if (retea && !definitiv) {
          // decizia 188 / AT-8: rezumatul rămâne; „Confirmă” din nou e sigur (dacă se încărcase, serverul refuză cu „are deja balanța”)
          balanta = Object.assign({}, b, { faza: 'rezumat', avertRetea: 'Nu am primit răspuns de la bază. Verifică internetul și apasă din nou „Confirmă”. Dacă între timp s-a încărcat, vei vedea mesajul „sesiunea are deja balanța” — atunci e în regulă.' });
        } else {
          balanta = { faza: 'refuz', text: invMesajBalanta(e) };
        }
        await deseneaza();
        return;
      }
      const x = rasp.data || {};
      const m = /(\d+) pozitii, (\d+) in categorie, (\d+) fara familie/.exec(x.mesaj || '');
      const text = m
        ? 'Balanța s-a încărcat: ' + fmtInt(Number(m[1])) + ' poziții, ' + fmtInt(Number(m[2])) + ' în categorie, ' + fmtInt(Number(m[3])) + ' produse noi.'
        : 'Balanța s-a încărcat: ' + fmtInt(Number(x.pozitii || 0)) + ' poziții.';
      balanta = { faza: 'gata', text: text + (x.inlocuit ? ' (a înlocuit balanța de dinainte; scanările au rămas)' : '') };
      logActivitate('inventar', 'incarca-balanta', { id, fisier: b.rez.fisier, pozitii: x.pozitii, inlocuit: !!x.inlocuit });
      await deseneaza();
    };

    // ---- balanța din Drive (INV2-29): Edge Function inv-drive; fișierul descărcat merge pe ACELAȘI drum
    // ca un fișier ales de pe calculator (citesteFisierBalanta → rezumat → „Confirmă”).
    const cereDrive = async (corp) => {
      const cfg = window.ARAFURA_CONFIG || {};
      const { data: { session } } = await stare.client.auth.getSession();
      if (!session) throw new Error('Ai fost deconectat — intră din nou în cont.');
      let r;
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const ceas = ctl ? setTimeout(() => ctl.abort(), 90000) : null;
      try {
        r = await fetch(cfg.SUPABASE_URL + '/functions/v1/inv-drive', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + session.access_token, apikey: cfg.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify(Object.assign({ sesiune: id }, corp)),
          signal: ctl ? ctl.signal : undefined,
        });
      } catch (x) {
        clearTimeout(ceas);
        throw new Error('fără internet, timp depășit sau funcția din Supabase nu răspunde — încearcă din nou sau încarcă fișierul de pe calculator.');
      }
      if (!r.ok) {
        clearTimeout(ceas);
        let j = null;
        try { j = await r.json(); } catch (x) { /* */ }
        if (j && j.eroare) throw new Error(j.eroare + ' — poți încărca fișierul de pe calculator.');   // de la funcția noastră
        if (r.status === 404) throw new Error('funcția „inv-drive” nu e instalată în Supabase — încarcă fișierul de pe calculator.');
        throw new Error('eroare ' + r.status + ((j && j.message) ? ': ' + j.message : '') + ' — poți încărca fișierul de pe calculator.');
      }
      r.ceas = ceas;                         // se oprește după ce s-a citit tot corpul
      return r;
    };
    const cautaInDrive = async () => {
      if (['citeste', 'trimite', 'drive'].includes(balanta.faza)) return;
      const pas = ++balantaPas;
      const inca = () => pas === balantaPas && generatie === inventarGeneratie;
      balanta = { faza: 'drive', text: 'Caut în Drive…' };
      arataBalanta();
      try {
        const [B, IA2] = await Promise.all([incarcaInventarBalanta(), incarcaInventarAdmin()]);
        const r = await cereDrive({ actiune: 'lista' });
        let j;
        try { j = await r.json(); } finally { clearTimeout(r.ceas); }
        if (!inca()) return;
        const ses = (ultim && ultim.sesiune) || {};
        const azi = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Bucharest' });
        const alegere = IA2.alegeBalantaDrive(j.fisiere || [], { cod_depozit: ses.cod_depozit, ziua: ses.ziua }, azi, B.verificaNumele);
        balanta = { faza: 'drive_ales', alegere };
      } catch (x) {
        if (!inca()) return;
        balanta = { faza: 'retea', text: 'Nu pot lua balanța din Drive: ' + (x && x.name === 'AbortError' ? 'timp depășit — încearcă din nou' : (x && x.message ? x.message : String(x))) };
      }
      arataBalanta();
    };
    const descarcaDinDrive = async (f) => {
      if (balanta.faza !== 'drive_ales' || !f) return;
      const pas = ++balantaPas;
      const inca = () => pas === balantaPas && generatie === inventarGeneratie;
      balanta = { faza: 'drive', text: 'Descarc ' + f.name + ' din Drive…' };
      arataBalanta();
      try {
        const r = await cereDrive({ actiune: 'descarca', fisier: f.id });
        let buf;
        try { buf = await r.arrayBuffer(); } finally { clearTimeout(r.ceas); }
        if (!inca()) return;
        if (Number(f.size) > 0 && buf.byteLength !== Number(f.size)) {
          throw new Error('fișierul a venit incomplet (' + fmtInt(buf.byteLength) + ' din ' + fmtInt(Number(f.size)) + ' octeți) — încearcă din nou.');
        }
        logActivitate('inventar', 'balanta-drive', { id, fisier: f.name, octeti: buf.byteLength });
        balanta = { faza: 'liber' };
        // același drum ca fișierul de pe calculator
        await citesteFisierBalanta({ name: f.name, size: buf.byteLength, arrayBuffer: async () => buf });
      } catch (x) {
        if (!inca()) return;
        balanta = { faza: 'retea', text: 'Nu pot lua balanța din Drive: ' + (x && x.name === 'AbortError' ? 'timp depășit — încearcă din nou' : (x && x.message ? x.message : String(x))) };
        arataBalanta();
      }
    };
    const driveBtn = document.getElementById('inv-balanta-drive');
    if (driveBtn) driveBtn.addEventListener('click', cautaInDrive);

    const alege = document.getElementById('inv-balanta-alege');
    if (alege) alege.addEventListener('click', () => {
      if (balanta.faza === 'citeste' || balanta.faza === 'trimite') return;
      const inp = document.createElement('input');             // câmpul de fișier stă în afara blocului redesenat
      inp.type = 'file'; inp.accept = '.xlsx';
      inp.addEventListener('change', () => { if (inp.files && inp.files[0]) citesteFisierBalanta(inp.files[0]); });
      inp.click();
    });
    arataBalanta();

    // Fişierul pentru programul TEAM (deciziile 164–172).
    const arataTeam = () => {
      const el = document.getElementById('inv-mesaj-team');
      if (!el) return;
      el.hidden = !mesajTeam;
      el.className = 'mesaj inv-team' + (mesajTeam && mesajTeam.rau ? ' warn' : '');
      el.textContent = mesajTeam ? mesajTeam.text : '';
    };
    arataTeam();
    const descarcaTeam = async () => {
      if (teamInCurs) return;
      teamInCurs = true;
      const b = document.getElementById('inv-descarca-team');
      if (b) b.disabled = true;
      try {
        const T = await incarcaInventarTeam();
        const { data: x, error: e } = await stare.client.rpc('ar_inv_export_team', { p_sesiune: id });
        if (e) throw new Error((e.message || '').replace(/^inventar:\s*/, ''));
        const randuri = T.randuriTeam(x);
        const c = x.control || {};
        if (!randuri.length) { mesajTeam = { text: 'Fişierul TEAM nu are niciun rând (nimic în balanţă pentru categoria sesiunii).', rau: true }; return; }
        const nume = T.numeFisierTeam(x.sesiune, numeGestiune(x.sesiune.cod_depozit));
        descarcaFisier(nume, new Blob([T.construiesteXlsx(randuri)],
          { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
        logActivitate('inventar', 'descarca-team', { id, fisier: nume, randuri: randuri.length });
        const n = v => fmtInt(Number(v || 0));
        let t = 'Fişier TEAM (' + nume + '): ' + n(randuri.length) + ' rânduri — ' + n(c.scanate) + ' scanate, '
          + n(c.nescanate) + ' nescanate (cu 0), ' + n(c.in_plus) + ' în plus faţă de balanţă, '
          + n(c.noi_scanate) + ' produse noi scanate, ' + n(c.vechi) + ' produse vechi (din istoricul firmei). NU au intrat: ' + n(c.necunoscute) + ' coduri necunoscute, '
          + n(c.alta_categorie) + ' din altă categorie, ' + n(c.noi_nescanate)
          + ' produse noi NESCANATE — vezi listele de jos şi al doilea fişier.';
        if (Number(c.noi_nescanate)) t += '\nATENŢIE: ' + n(c.noi_nescanate) + ' produse noi nu au fost scanate; în TEAM rămân cu stocul vechi. Verifică-le la raft înainte de import.';
        if (Number(c.scanate_in_afara)) t += '\nATENŢIE: ' + n(c.scanate_in_afara) + ' produse scanate nu au intrat în niciun rând (familie schimbată sau balanţă reîncărcată?). Nu importa fişierul până nu se lămureşte.';
        const provizoriu = x.sesiune.stare !== 'inchisa';
        if (provizoriu) t = 'PROVIZORIU — sesiunea e DESCHISĂ; ce nu s-a scanat încă iese cu 0.\n' + t;
        mesajTeam = { text: t, rau: provizoriu || Number(c.noi_nescanate) > 0 || Number(c.scanate_in_afara) > 0 };
      } catch (err) {
        mesajTeam = { text: 'Fişierul TEAM nu s-a făcut: ' + (err && err.message ? err.message : err), rau: true };
      } finally {
        teamInCurs = false;
        const bb = document.getElementById('inv-descarca-team');
        if (bb) { bb.disabled = !!(ultim && ultim.orientativ); bb.textContent = 'Descarcă pentru TEAM'; }
        arataTeam();
      }
    };
    if (!d.orientativ) {
      if (deschisa) {
        // Avertizarea apare la PRIMUL click (decizia 167); al doilea click descarcă.
        document.getElementById('inv-descarca-team').addEventListener('click', () => {
          if (armat !== 'inv-descarca-team' && !teamInCurs) {
            mesajTeam = { text: 'Sesiunea e DESCHISĂ — numărarea nu e gata; ce nu s-a scanat încă iese cu 0. Fişierul primeşte -PROVIZORIU în nume. Apasă din nou ca să descarci.', rau: true };
            arataTeam();
          }
        });
        cuArmare('inv-descarca-team', 'Descarcă pentru TEAM', async () => {
          await descarcaTeam();
        });
      } else {
        document.getElementById('inv-descarca-team').addEventListener('click', descarcaTeam);
      }
    }
  };

  const porneste = () => {
    opresteInventarTimer();
    if (ultim && ultim.sesiune && ultim.sesiune.stare === 'deschisa') {
      inventarTimer = setInterval(() => {
        if (!document.getElementById('inv-sesiune') || document.hidden) return;
        if (armat) return;                         // nu redesenăm cât aşteaptă al doilea click
        if (balantaLucreaza()) return;             // nici cât se citeşte / se arată / se trimite balanţa (decizia 188)
        if (clarPanou) return;                     // nici cât e deschis panoul de clarificare (L2)
        if (stergePanou) return;                   // nici cât e deschis panoul „Șterge” (IAS-6)
        deseneaza();
      }, 10000);
    }
  };

  function bipAdmin() {
    try {
      const a = new (window.AudioContext || window.webkitAudioContext)();
      const o = a.createOscillator(); const g = a.createGain();
      o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(a.destination);
      o.start(); o.stop(a.currentTime + 0.25);
      setTimeout(() => a.close && a.close(), 600);
    } catch (e) { /* fără sunet */ }
  }
  document.getElementById('inv-sesiune').addEventListener('click', () => { adminAClicat = true; });

  // IAS-6: „Șterge” pe un rând = corectură la total 0 (ar_inv_salveaza, fel 'corectie'), după confirmare în panou.
  function deseneazaSterge() {
    const el = document.getElementById('inv-sterge-panou');
    if (!el) return;
    if (!stergePanou) { el.innerHTML = ''; return; }
    const p = stergePanou;
    el.innerHTML = `<div class="mesaj warn">
        ${p.mesaj ? `<p><b>${escapeHtml(p.mesaj)}</b></p>` : ''}
        <p><b>Ștergi din numărătoare produsul ${escapeHtml(p.produs)}?</b> Numărat acum: <b>${escapeHtml(p.numarat)}</b> → va fi <b>0</b>.
        Scanările rămân în istoric; se scrie o corectură pe numele tău. Dacă produsul e totuși pe raft, numărătorul îl scanează din nou.</p>
        <input id="inv-sterge-motiv" maxlength="150" placeholder="De ce? (nu e obligatoriu)" value="${escapeHtml(p.motiv || '')}">
        <button id="inv-sterge-da"${p.lucreaza ? ' disabled' : ''}>Da, șterge</button>
        <button id="inv-sterge-renunta" class="btn-secundar"${p.lucreaza ? ' disabled' : ''}>Renunță</button>
      </div>`;
    document.getElementById('inv-sterge-renunta').addEventListener('click', () => { stergePanou = null; deseneazaSterge(); });
    document.getElementById('inv-sterge-da').addEventListener('click', stergeConfirmat);
  }
  async function stergeConfirmat() {
    const p = stergePanou;
    if (!p || p.lucreaza) return;
    const IA = window.InventarAdmin;
    const motivEl = document.getElementById('inv-sterge-motiv');
    if (motivEl) p.motiv = motivEl.value;
    const panou = msg => {
      if (stergePanou !== p) return;
      const me = document.getElementById('inv-sterge-motiv'); if (me) p.motiv = me.value;
      p.lucreaza = false; p.mesaj = msg; deseneazaSterge();
    };
    const anunta = t => { const m = document.getElementById('inv-mesaj'); if (m) m.textContent = t; };
    p.lucreaza = true; p.mesaj = ''; deseneazaSterge();
    try {
      const { data: st, error: e1 } = await stare.client.rpc('ar_inv_stare', { p_sesiune: id });
      if (stergePanou !== p) return;           // panoul a fost închis între timp: nu se șterge nimic
      if (e1) { panou((e1.message || 'Eroare').replace(/^inventar:\s*/, '')); return; }
      const rand = IA.gasesteRand(st, p.lista, p.cod_art);
      const nAcum = rand ? IA.numaratDinRand(rand, p.lista) : 0;
      if (!rand || !(Math.abs(nAcum) >= 0.0005)) {
        if (stergePanou === p) stergePanou = null;
        deseneazaSterge(); await deseneaza(); anunta('Produsul e deja la 0.'); return;
      }
      if (Math.abs(nAcum - p.nrBrut) >= 0.0005) {
        const t = IA.textConfirmareStergere(rand, p.lista);
        p.numarat = t.numarat; p.nrBrut = nAcum;
        panou('Între timp s-a mai scanat: acum sunt ' + t.numarat + '. Apasă din nou „Da, șterge” dacă tot vrei să-l ștergi.');
        return;
      }
      const apel = IA.apelStergere({ sesiune: id, cod_art: p.cod_art, id: crypto.randomUUID(), moment: new Date().toISOString(), motiv: p.motiv });
      const { data, error } = await stare.client.rpc('ar_inv_salveaza', apel);
      if (error) { panou((error.message || 'Eroare').replace(/^inventar:\s*/, '')); return; }
      const v = IA.verificaStergere(data, p.lista);
      if (!v.ok) { panou(v.mesaj); return; }
      logActivitate('inventar', 'sterge-rand', { id, cod_art: p.cod_art, de_la: p.nrBrut, lista: p.lista });
      if (stergePanou === p) stergePanou = null;
      await deseneaza();
      anunta('Șters: ' + p.produs + ' (era ' + p.numarat + ').');
    } catch (e) {
      panou('Nu s-a șters: ' + ((e && e.message) || 'eroare') + '. Mai încearcă o dată.');
    }
  }
  document.getElementById('inv-sesiune').addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('button[data-sterge]');
    if (!b || !ultim || !window.InventarAdmin) return;
    const IA = window.InventarAdmin;
    const lista = b.dataset.lista, cod_art = b.dataset.sterge;
    const rand = IA.gasesteRand(ultim, lista, cod_art);
    if (!rand) return;
    stergePanou = { lista, cod_art, ...IA.textConfirmareStergere(rand, lista), nrBrut: IA.numaratDinRand(rand, lista), motiv: '', mesaj: '', lucreaza: false };
    deseneazaSterge();
    const el = document.getElementById('inv-sterge-panou');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  });

  await deseneaza();
  porneste();
}

// ============================================================================
// EXPORT CSV
// ============================================================================

function descarcaCsv(nume, coloane, randuri) {
  const lines = [];
  lines.push(coloane.map(c => '"' + String(c.titlu).replaceAll('"','""') + '"').join(';'));
  for (const r of randuri) {
    const cells = coloane.map(c => {
      const val = typeof c.val === 'function' ? c.val(r) : r[c.val];
      if (val === null || val === undefined) return '';
      if (typeof val === 'number') return String(val).replace('.', ',');
      return '"' + String(val).replaceAll('"','""') + '"';
    });
    lines.push(cells.join(';'));
  }
  const bom = '﻿';
  const blob = new Blob([bom + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nume + '.csv';
  document.body.appendChild(a); a.click();
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 100);
  logActivitate(location.hash, 'descarca', { fisier: nume + '.csv', randuri: randuri.length });
}

async function descarcaCuBucla(nume, coloane, constrQuery, total) {
  // afis temporar: butonul devine „se descarcă…"
  const btn = document.getElementById('btn-descarca');
  const txtInitial = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Se descarcă…'; }
  try {
    const randuri = await fetchTot(constrQuery, total);
    descarcaCsv(nume, coloane, randuri);
  } catch (e) {
    alert('Eroare la descărcare: ' + (e.message || e));
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = txtInitial; }
  }
}

// ============================================================================
// PAGINA 1 — PE SCURT (RPC-uri, fara calcul in browser)
// ============================================================================

async function pagPeScurt() {
  // Timing fiecare RPC in paralel (pentru masurare in consola)
  const rpcTimed = async (nume, params) => {
    const t0 = performance.now();
    const r = await (params ? stare.client.rpc(nume, params) : stare.client.rpc(nume));
    const dt = Math.round(performance.now() - t0);
    console.log(`[rpc] ${nume}: ${dt}ms`, r.error ? `EROARE: ${r.error.message || JSON.stringify(r.error)}` : `${(r.data?.length ?? (r.data ? 1 : 0))} rânduri`);
    return { ...r, dt, nume };
  };

  const tTotal = performance.now();
  const [sumar, peGest, peFurn, vzMag] = await Promise.all([
    rpcTimed('ar_sumar'),
    rpcTimed('ar_sumar_pe_gestiuni'),
    rpcTimed('ar_sumar_pe_furnizori', { lim: 10 }),
    rpcTimed('ar_vanzari_mag_sapt'),
  ]);
  const dtTotal = Math.round(performance.now() - tTotal);
  console.log(`[rpc] TOTAL „Pe scurt": ${dtTotal}ms`);

  if (sumar.error) throw sumar.error;
  const s = (sumar.data && sumar.data[0]) || {};
  const gest = peGest.data || [];
  const furn = peFurn.data || [];
  const vz   = vzMag.data || [];

  const gestList = GESTIUNI.map(g => {
    const row = gest.find(x => x.cod_depozit === g.cod);
    return { cod: g.cod, nume: g.nume_full, valoare: Number(row?.stoc_fara_vz || 0) };
  });

  // Vanzari pe saptamani per magazin (lei) — pivot
  const magazineOrder = ['3','12','16','21','32','64'];
  const saptSet = new Set();
  const matr = {};  // matr[sapt][mag] = lei
  for (const r of vz) {
    const z  = r.prima_zi ? String(r.prima_zi).slice(0, 10) : null;
    const cm = r.cod_depozit != null ? String(r.cod_depozit) : null;
    const vp = Number(r.valoare_pret ?? 0);
    if (!z || !cm || !Number.isFinite(vp)) continue;
    saptSet.add(z);
    matr[z] = matr[z] || {};
    matr[z][cm] = vp;
  }
  const saptOrdered = [...saptSet].sort();
  if (vz.length === 0 && vzMag.error) {
    console.error('[pagPeScurt] ar_vanzari_mag_sapt a eşuat:', vzMag.error);
  } else if (vz.length === 0) {
    console.warn('[pagPeScurt] ar_vanzari_mag_sapt a întors 0 rânduri.');
  } else if (saptOrdered.length === 0) {
    console.warn('[pagPeScurt] ar_vanzari_mag_sapt a întors rânduri, dar niciunul valid. Primul rând:', vz[0]);
  }
  const totalPerMag = Object.fromEntries(magazineOrder.map(m => [m, 0]));
  for (const z of saptOrdered) {
    for (const m of magazineOrder) {
      totalPerMag[m] += (matr[z]?.[m] || 0);
    }
  }
  const mediaTotal = Object.values(totalPerMag).reduce((a,b)=>a+b, 0) / 8;

  const html = `
    <h2 class="titlu-pagina">Pe scurt</h2>
    <p class="mic" style="color:var(--text-dim);margin:0 0 12px;">
      Date la <strong>${fmtData(s.data_d)}</strong> &nbsp;·&nbsp;
      Recalculat ${fmtDataOra(s.recalculat_la)} &nbsp;·&nbsp;
      ${fmtInt(s.rand_pozitii)} poziţii în total
    </p>
    <div class="cartele">
      <a class="cartela cartela-link" data-ruta="stagneaza"><div class="eticheta">Stoc total (la cost)</div><div class="valoare">${fmtBani(s.stoc_total)} ${etichetaTva(false)}</div></a>
      <div class="cartela"><div class="eticheta">Stoc preţ vânzare – magazine</div><div class="valoare">${fmtBani(s.stoc_pret_mag_cu_tva)} ${etichetaTva(true)}</div></div>
      <div class="cartela"><div class="eticheta">Stoc preţ vânzare – depozite</div><div class="valoare">${fmtBani(s.stoc_pret_dep_fara_tva)} ${etichetaTva(false)}</div></div>
      <div class="cartela"><div class="eticheta">Vânzări 8 săpt. (magazine)</div><div class="valoare">${fmtBani(s.vanzari_8w_lei)} ${etichetaTva(true)}</div></div>
      <a class="cartela danger cartela-link" data-ruta="lipsuri" data-v="lipsa"><div class="eticheta">Lipsă</div><div class="valoare">${fmtInt(s.nr_lipsa)}</div></a>
      <a class="cartela warn cartela-link"   data-ruta="lipsuri" data-v="termin"><div class="eticheta">Pe terminate</div><div class="valoare">${fmtInt(s.nr_termin)}</div></a>
      <a class="cartela cartela-link"        data-ruta="stocuri-negative"><div class="eticheta">Stoc negativ total (magazine)</div><div class="valoare">${fmtInt(s.nr_stoc_negativ_mag_total)}</div></a>
      <a class="cartela cartela-link"        data-ruta="stagneaza"><div class="eticheta">Stoc fără vânzare (la cost)</div><div class="valoare">${fmtBani(s.stoc_fara_vz_total)} ${etichetaTva(false)}</div><div class="sub-cartela">marfă nouă, nenumărată: ${fmtBani(s.marfa_noua_total)}</div></a>
      <div class="cartela warn"><div class="eticheta">Pierdere pe săptămână (lipsă)</div><div class="valoare">${fmtBani(s.pierdere_sapt_total)} ${etichetaTva(true)}</div></div>
    </div>

    <h3>Vânzări pe săptămână, pe magazin (lei cu TVA)</h3>
    ${saptOrdered.length === 0 ? `<div class="mesaj danger" style="margin-bottom:12px;">
      Nu s-au încărcat date de vânzări pe săptămână.
      ${vzMag.error ? `Eroare RPC: <code>${escapeHtml(vzMag.error.message || JSON.stringify(vzMag.error))}</code>` : 'Verifică consola (F12).'}
    </div>` : ''}
    <div class="tabel-wrap">
      <table class="sort-client">
        <thead><tr>
          <th class="sort-sk" data-sk-type="text">Săpt.</th>
          ${magazineOrder.map(m => `<th class="nr sort-sk" data-sk-type="nr">${escapeHtml(gestiuneNume(m))}</th>`).join('')}
          <th class="nr sort-sk" data-sk-type="nr">Total</th>
        </tr></thead>
        <tbody>${saptOrdered.map(z => {
          let totalSapt = 0;
          const cells = magazineOrder.map(m => {
            const v = matr[z]?.[m] || 0;
            totalSapt += v;
            return `<td class="nr" data-sv="${v}">${fmtBani(v)}</td>`;
          });
          return `<tr><td class="mic" data-sv="${z}">${fmtData(z)}</td>${cells.join('')}<td class="nr" data-sv="${totalSapt}"><strong>${fmtBani(totalSapt)}</strong></td></tr>`;
        }).join('')}
        </tbody>
        <tfoot>
          <tr class="rand-total">
            <td><strong>Total 8 săpt.</strong></td>
            ${magazineOrder.map(m => `<td class="nr"><strong>${fmtBani(totalPerMag[m])}</strong></td>`).join('')}
            <td class="nr"><strong>${fmtBani(mediaTotal * 8)}</strong></td>
          </tr>
          <tr class="rand-total">
            <td class="mic">Medie / săpt.</td>
            ${magazineOrder.map(m => `<td class="nr mic">${fmtBani(totalPerMag[m]/8)}</td>`).join('')}
            <td class="nr mic">${fmtBani(mediaTotal)}</td>
          </tr>
        </tfoot>
      </table>
    </div>

    <div class="tabele-paralele" style="margin-top:16px;">
      <div class="tabel-wrap">
        <table class="sort-client">
          <thead><tr>
            <th class="sort-sk" data-sk-type="text">Gestiune</th>
            <th class="nr sort-sk" data-sk-type="nr">Stoc fără vânzare<br>${etichetaTva(false)}</th>
          </tr></thead>
          <tbody>${gestList.sort((a,b) => b.valoare - a.valoare).map(g => `
            <tr class="clickabil" data-ruta="stagneaza" data-g="${escapeHtml(g.cod)}">
              <td data-sv="${escapeHtml(g.nume)}">${escapeHtml(g.nume)}</td>
              <td class="nr" data-sv="${g.valoare}">${fmtBani(g.valoare)}</td></tr>`).join('')}
          </tbody>
          <tfoot>
            <tr class="rand-total">
              <td><strong>Total</strong></td>
              <td class="nr"><strong>${fmtBani(s.stoc_fara_vz_total)}</strong></td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div class="tabel-wrap">
        <table class="sort-client">
          <thead><tr>
            <th class="sort-sk" data-sk-type="text">Furnizor (primii 10 după valoare)</th>
            <th class="nr sort-sk" data-sk-type="nr">Stoc fără vânzare<br>${etichetaTva(false)}</th>
          </tr></thead>
          <tbody>${furn.map(f => `
            <tr class="clickabil" data-ruta="stagneaza" data-f="${escapeHtml(f.furnizor)}">
              <td data-sv="${escapeHtml(f.furnizor)}">${escapeHtml(f.furnizor)}</td>
              <td class="nr" data-sv="${f.stoc_fara_vz}">${fmtBani(f.stoc_fara_vz)}</td></tr>`).join('')}
          </tbody>
          <tfoot>
            <tr class="rand-total">
              <td><strong>Total (toţi furnizorii)</strong></td>
              <td class="nr"><strong>${fmtBani(s.stoc_fara_vz_total)}</strong></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  `;
  initSortClient();
  document.getElementById('continut').innerHTML = html;

  // click handlers pentru cartele + randuri cu data-ruta
  document.querySelectorAll('[data-ruta]').forEach(el => {
    el.style.cursor = 'pointer';
    el.addEventListener('click', () => {
      const r = el.dataset.ruta;
      const qs = new URLSearchParams();
      if (el.dataset.v) qs.set('v', el.dataset.v);
      if (el.dataset.g) qs.set('g', el.dataset.g);
      if (el.dataset.f) qs.set('f', el.dataset.f);
      const s = qs.toString();
      location.hash = '#/' + r + (s ? '?' + s : '');
    });
  });
}

// ============================================================================
// Builder generic: ar_pozitii cu filtre
// ============================================================================

function queryPozitii(filtre, scop) {
  // scop poate adauga conditii specifice paginii
  let q = stare.client.from('ar_pozitii').select('*', { count: 'exact' }).eq('e_marfa', true);
  if (scop === 'magazine')    q = q.eq('tip_gestiune', 'magazin');
  if (scop === 'lipsuri')     q = q.eq('tip_gestiune', 'magazin').not('stare', 'is', null);
  if (scop === 'stagneaza')   q = q.eq('stagneaza', true);
  if (scop === 'negative')    q = q.lt('stoc', 0);

  if (filtre.g)   q = q.eq('cod_depozit', filtre.g);
  if (filtre.f)   q = q.eq('furnizor', filtre.f);
  if (filtre.fam) q = q.eq('cod_familie', filtre.fam);
  if (filtre.gr)  q = q.like('cod_familie', filtre.gr + '%');

  if (filtre.v === 'lipsa')    q = q.eq('stare', 'lipsa');
  if (filtre.v === 'termin')   q = q.eq('stare', 'pe terminate');
  if (filtre.v === 'negativ')  q = q.eq('stare', 'stoc negativ – de verificat');
  if (filtre.v === 'stagn')    q = q.eq('stagneaza', true);
  if (filtre.v === 'sub-cost') q = q.eq('stoc_sub_cost', true);
  if (filtre.v === 'fara-bar') q = q.or('cod_bare.is.null,cod_bare.eq.');

  if (filtre.q) {
    const t = filtre.q.trim();
    q = q.or(`cod_art.ilike.%${t}%,nume_art.ilike.%${t}%,cod_bare.ilike.%${t}%`);
  }
  return q;
}

// ============================================================================
// PAGINA 2 — LIPSURI
// ============================================================================

async function pagLipsuri(filtre) {
  // Listele pt dropdown-uri
  const { data: furnData } = await stare.client.rpc('ar_sumar_pe_furnizori', { lim: 1000 });
  const furnizori = (furnData || []).map(x => x.furnizor).filter(x => x !== '(fără furnizor)').sort((a,b) => a.localeCompare(b, 'ro'));
  const { data: famData }  = await stare.client.rpc('ar_sumar_pe_familii',   { lim: 500 });
  // PAS 4: enrich cu nume_familie (afisare „cod – nume" in dropdown)
  const { data: famListaData } = await stare.client.rpc('ar_lista_familii');
  const famMap = new Map((famListaData || []).map(x => [x.cod_familie, x.nume_familie]));
  const familii = (famData || []).map(x => x.cod_familie).filter(x => x !== '(fără familie)').sort()
    .map(cod => ({ cod, nume: famMap.get(cod) || '' }));

  construiesteFiltreHTML(filtre, {
    gestiune: 'magazin', furnizor: true, familie: true, grupa: true, cautare: true, descarca: true,
    vedere: [
      { val: 'toate',   txt: 'Toate (lipsă + pe terminate + stoc negativ rulaj)' },
      { val: 'lipsa',   txt: 'Doar lipsă' },
      { val: 'termin',  txt: 'Doar pe terminate' },
      { val: 'negativ', txt: 'Stoc negativ (rulaj)' },
    ],
    vedereDefault: 'toate',
    sursa: [
      { val: '',                txt: '— orice sursă —' },
      { val: 'din depozit',     txt: 'Din depozit' },
      { val: 'din alt magazin', txt: 'Din alt magazin' },
      { val: 'de comandat',     txt: 'De comandat' },
    ],
  }, { furnizori, familii });

  // Sumar sus (RPC cu filtre)
  const { data: sumar } = await stare.client.rpc('ar_lipsuri_sumar', {
    p_mag:       filtre.g       || null,
    p_furnizor:  filtre.f       || null,
    p_familie:   filtre.fam     || null,
    p_grupa:     filtre.gr      || null,
    p_sursa:     filtre.s       || null,
    p_q:         filtre.q       || null,
  });
  const ss = sumar || [];
  const totalPierdere = ss.reduce((a,x) => a + Number(x.pierdere_total || 0), 0);

  const pag = Number(filtre.pag) || 1;
  const implicitSort = { col: 'pierdere_sapt', dir: 'desc' };
  const constr = () => {
    let q = queryPozitii(filtre, 'lipsuri');
    if (filtre.s) q = q.eq('sursa', filtre.s);
    return aplicaSortare(q, filtre, implicitSort);
  };
  const { randuri, total, from, to } = await fetchPagina(constr, pag);

  document.getElementById('continut').innerHTML = `
    <h2 class="titlu-pagina">Lipsuri</h2>

    <h3>Sumar pe magazine</h3>
    <div class="tabel-wrap">
      <table class="sort-client">
        <thead><tr>
          <th class="sort-sk" data-sk-type="text">Magazin</th>
          <th class="nr sort-sk" data-sk-type="nr">Lipsă</th>
          <th class="nr sort-sk" data-sk-type="nr">Pe terminate</th>
          <th class="nr sort-sk" data-sk-type="nr">Stoc negativ</th>
          <th class="nr sort-sk" data-sk-type="nr">Din depozit</th>
          <th class="nr sort-sk" data-sk-type="nr">Din alt magazin</th>
          <th class="nr sort-sk" data-sk-type="nr">De comandat</th>
          <th class="nr sort-sk" data-sk-type="nr">Pierdere/săpt.<br>${etichetaTva(true)}</th>
        </tr></thead>
        <tbody>${ss.sort((a,b) => Number(b.pierdere_total) - Number(a.pierdere_total)).map(r => `
          <tr>
            <td data-sv="${escapeHtml(gestiuneNumeFull(r.cod_depozit))}">${escapeHtml(gestiuneNumeFull(r.cod_depozit))}</td>
            <td class="nr" data-sv="${Number(r.nr_lipsa||0)}">${fmtInt(r.nr_lipsa)}</td>
            <td class="nr" data-sv="${Number(r.nr_termin||0)}">${fmtInt(r.nr_termin)}</td>
            <td class="nr" data-sv="${Number(r.nr_negativ||0)}">${fmtInt(r.nr_negativ)}</td>
            <td class="nr" data-sv="${Number(r.nr_din_dep||0)}">${fmtInt(r.nr_din_dep)}</td>
            <td class="nr" data-sv="${Number(r.nr_alt_mag||0)}">${fmtInt(r.nr_alt_mag)}</td>
            <td class="nr" data-sv="${Number(r.nr_comandat||0)}">${fmtInt(r.nr_comandat)}</td>
            <td class="nr" data-sv="${Number(r.pierdere_total||0)}">${fmtBani(r.pierdere_total)}</td>
          </tr>`).join('')}
        </tbody>
        <tfoot>
          <tr class="rand-total">
            <td><strong>Total</strong></td>
            <td class="nr"><strong>${fmtInt(ss.reduce((a,x)=>a+Number(x.nr_lipsa||0),0))}</strong></td>
            <td class="nr"><strong>${fmtInt(ss.reduce((a,x)=>a+Number(x.nr_termin||0),0))}</strong></td>
            <td class="nr"><strong>${fmtInt(ss.reduce((a,x)=>a+Number(x.nr_negativ||0),0))}</strong></td>
            <td class="nr"><strong>${fmtInt(ss.reduce((a,x)=>a+Number(x.nr_din_dep||0),0))}</strong></td>
            <td class="nr"><strong>${fmtInt(ss.reduce((a,x)=>a+Number(x.nr_alt_mag||0),0))}</strong></td>
            <td class="nr"><strong>${fmtInt(ss.reduce((a,x)=>a+Number(x.nr_comandat||0),0))}</strong></td>
            <td class="nr"><strong>${fmtBani(totalPierdere)}</strong></td>
          </tr>
        </tfoot>
      </table>
    </div>

    <h3>Lista produselor</h3>
    ${renderPaginareHTML(from, to, total, pag)}
    <div class="tabel-wrap tabel-cu-sticky">
      <table>
        <thead><tr>
          ${thSort('cod_depozit', 'Magazin', '', filtre, implicitSort)}
          ${thSort('cod_art', 'Cod', '', filtre, implicitSort)}
          ${thSort('cod_bare', 'Cod de bare', 'col-cod-bare', filtre, implicitSort)}
          ${thSort('nume_art', 'Denumire', 'col-denumire', filtre, implicitSort)}
          ${thSort('furnizor', 'Furnizor', 'col-furnizor', filtre, implicitSort)}
          ${thSort('stoc', 'Stoc', 'nr', filtre, implicitSort)}
          ${thSort('pe_drum', 'Pe drum', 'nr', filtre, implicitSort)}
          ${thSort('ritm', 'Ritm/săpt.', 'nr', filtre, implicitSort)}
          ${thSort('acoperire', 'Acoperire', 'nr', filtre, implicitSort)}
          ${thSort('stare', 'Stare', '', filtre, implicitSort)}
          ${thSort('sursa', 'Sursă', '', filtre, implicitSort)}
          ${thSortHtml('pierdere_sapt', 'Pierdere/săpt.<br>' + etichetaTva(true), 'nr', filtre, implicitSort)}
          ${thSortHtml('pret_lista', capPretVz('Preţ vz/buc', filtre, randuri, 'magazin'), 'nr', filtre, implicitSort)}
        </tr></thead>
        <tbody>
        ${randuri.map(r => `
          <tr class="clickabil" data-cod="${escapeHtml(r.cod_art)}">
            <td>${escapeHtml(gestiuneNume(r.cod_depozit))}</td>
            <td><code>${escapeHtml(r.cod_art)}</code></td>
            <td class="col-cod-bare mic">${escapeHtml(r.cod_bare || '')}</td>
            <td class="col-denumire">${escapeHtml(r.nume_art || '')}</td>
            <td class="col-furnizor mic">${escapeHtml(r.furnizor || '')}</td>
            <td class="nr">${fmtNr(r.stoc)}</td>
            <td class="nr">${fmtNr(r.pe_drum)}</td>
            <td class="nr">${fmtNr(r.ritm, 2)}</td>
            <td class="nr">${r.acoperire != null ? fmtNr(r.acoperire, 1) : '∞'}</td>
            <td>${stareBadge(r.stare)}</td>
            <td class="mic">${escapeHtml(r.sursa || '')}</td>
            <td class="nr">${Number(r.pierdere_sapt) > 0 ? fmtBani(r.pierdere_sapt) : ''}</td>
            <td class="nr">${pretVzHtml(r, 'cu')}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
    ${renderPaginareHTML(from, to, total, pag)}
  `;
  // PAS 6 C: tot ce reataşează listenerii — poate fi apelat şi la restore din cache.
  const reInit = () => {
    activeazaFisaLink();
    activeazaPaginare();
    activeazaSortare(filtre, implicitSort);
    initSortClient();
    const btn = document.getElementById('btn-descarca');
    if (btn) btn.addEventListener('click', () => descarcaCuBucla('lipsuri', coloaneCsvLipsuri(), constr, total));
  };
  reInit();
  stareListe.reInitLista = reInit;
}

function coloaneCsvLipsuri() {
  // PAS 5 C: ordine comună — gestiune, cod, cod bare, denumire, furnizor, cifre, preţ vz.
  return [
    { titlu: 'Magazin',    val: r => gestiuneNumeFull(r.cod_depozit) },
    { titlu: 'Cod',        val: 'cod_art' },
    { titlu: 'Cod de bare',val: 'cod_bare' },
    { titlu: 'Denumire',   val: 'nume_art' },
    { titlu: 'Furnizor',   val: 'furnizor' },
    { titlu: 'Familie',    val: 'cod_familie' },
    { titlu: 'Stoc',       val: 'stoc' },
    { titlu: 'Pe drum',    val: 'pe_drum' },
    { titlu: 'Ritm',       val: 'ritm' },
    { titlu: 'Acoperire',  val: 'acoperire' },
    { titlu: 'Stare',      val: r => STARE_DISPLAY[r.stare] || r.stare },
    { titlu: 'Sursă',      val: 'sursa' },
    { titlu: 'Pierdere/săpt (cu TVA)', val: 'pierdere_sapt' },
    { titlu: 'Preţ achiziţie (fără TVA)', val: 'pret_achizitie' },
    { titlu: 'Preţ vânzare/buc',  val: pretVzVal },
    { titlu: 'TVA',               val: pretVzTva },
  ];
}

// ============================================================================
// PAGINA 3 — MARFĂ CARE STAGNEAZĂ
// ============================================================================

async function pagStagneaza(filtre) {
  // Listele pentru filtre — doar la prima incarcare, cu limita micsorata pentru performanta
  const [furnRes, famRes, famListaRes] = await Promise.all([
    stare.client.rpc('ar_sumar_pe_furnizori', { lim: 500 }),
    stare.client.rpc('ar_sumar_pe_familii',   { lim: 500 }),
    stare.client.rpc('ar_lista_familii'),
  ]);
  const furnizori = (furnRes.data || []).map(x => x.furnizor).filter(x => x !== '(fără furnizor)').sort((a,b) => a.localeCompare(b, 'ro'));
  // PAS 4: enrich cu nume_familie (afisare „cod – nume" in dropdown)
  const famMap = new Map((famListaRes.data || []).map(x => [x.cod_familie, x.nume_familie]));
  const familii   = (famRes.data  || []).map(x => x.cod_familie).filter(x => x !== '(fără familie)').sort()
    .map(cod => ({ cod, nume: famMap.get(cod) || '' }));

  construiesteFiltreHTML(filtre, {
    gestiune: 'all', furnizor: true, familie: true, grupa: true, cautare: true, descarca: true,
    vedere: [
      { val: '8',     txt: '8 săpt.' },
      { val: '4',     txt: '4 săpt.' },
      { val: '2',     txt: '2 săpt.' },
      { val: '1',     txt: '1 săpt.' },
      { val: '6luni', txt: 'Peste 6 luni (sau niciodată)' },
    ],
    vedereDefault: '8',
    vedereLabel: 'Perioadă',
    // PAS 6 A: mod nou — comută între „Stagnează" şi „Marfă nouă" pe aceeaşi perioadă.
    modStagn: true,
  }, { furnizori, familii });

  const perioada = filtre.v || '8';
  // PAS 6 A: m = 'stagn' (implicit) sau 'noua'.
  const modStagn = (filtre.m === 'noua') ? 'noua' : 'stagn';
  const campStagn = (modStagn === 'noua')
    ? ({
        '1':     'noua_1w',
        '2':     'noua_2w',
        '4':     'noua_4w',
        '8':     'noua_8w',
        '6luni': 'noua_6luni',
      })[perioada]
    : ({
        '1':     'stagneaza_1w',
        '2':     'stagneaza_2w',
        '4':     'stagneaza_4w',
        '8':     'stagneaza',
        '6luni': 'stagneaza_6luni',
      })[perioada];

  // Sumar RPC cu filtre — întoarce şi contorii „marfă nouă" pentru aceeaşi perioadă.
  const { data: sumar } = await stare.client.rpc('ar_stagn_sumar', {
    p_perioada: perioada,
    p_mag:      filtre.g   || null,
    p_furnizor: filtre.f   || null,
    p_familie:  filtre.fam || null,
    p_grupa:    filtre.gr  || null,
    p_q:        filtre.q   || null,
  });
  const ss = (sumar && sumar[0]) || { nr_pozitii: 0, valoare_total: 0, nr_noua: 0, valoare_noua: 0 };

  const pag = Number(filtre.pag) || 1;
  const implicitSort = { col: 'valoare_cost', dir: 'desc' };
  const constr = () => {
    let q = stare.client.from('ar_pozitii').select('*', { count: 'exact' })
      .eq('e_marfa', true).eq(campStagn, true);
    if (filtre.g)   q = q.eq('cod_depozit', filtre.g);
    if (filtre.f)   q = q.eq('furnizor', filtre.f);
    if (filtre.fam) q = q.eq('cod_familie', filtre.fam);
    if (filtre.gr)  q = q.like('cod_familie', filtre.gr + '%');
    if (filtre.q) {
      const t = filtre.q.trim();
      q = q.or(`cod_art.ilike.%${t}%,nume_art.ilike.%${t}%,cod_bare.ilike.%${t}%`);
    }
    return aplicaSortare(q, filtre, implicitSort);
  };
  const { randuri, total, from, to } = await fetchPagina(constr, pag);

  document.getElementById('continut').innerHTML = `
    <h2 class="titlu-pagina">Marfă care stagnează</h2>
    <p class="mic" style="color:var(--text-dim);margin:0 0 10px;">
      Pentru selecţia curentă:
      <strong>Stagnează: ${fmtInt(ss.nr_pozitii)} poziţii – ${fmtBani(ss.valoare_total)}</strong> la cost ${etichetaTva(false)}
      &nbsp;·&nbsp;
      <strong>Marfă nouă, nenumărată: ${fmtInt(ss.nr_noua)} poziţii – ${fmtBani(ss.valoare_noua)}</strong>
    </p>
    ${renderPaginareHTML(from, to, total, pag)}
    <div class="tabel-wrap tabel-cu-sticky tabel-compact">
      <table>
        <thead><tr>
          ${thSort('cod_depozit', 'Gestiune', '', filtre, implicitSort)}
          ${thSort('cod_art', 'Cod', '', filtre, implicitSort)}
          ${thSort('cod_bare', 'Cod de bare', 'col-cod-bare', filtre, implicitSort)}
          ${thSort('nume_art', 'Denumire', 'col-denumire', filtre, implicitSort)}
          ${thSort('furnizor', 'Furnizor', 'col-furnizor', filtre, implicitSort)}
          ${thSort('cod_familie', 'Familie', '', filtre, implicitSort)}
          ${thSort('stoc', 'Stoc', 'nr', filtre, implicitSort)}
          ${thSortHtml('pret_achizitie', 'Preţ achiziţie<br>' + etichetaTva(false), 'nr', filtre, implicitSort)}
          ${thSort('factura_data', 'Ultima factură', '', filtre, implicitSort)}
          ${thSort('ultima_intrare', 'Ultima intrare', '', filtre, implicitSort)}
          ${thSortHtml('pret_lista', capPretVz('Preţ vânzare', filtre, randuri, 'mix-pos'), 'nr', filtre, implicitSort)}
          ${thSortHtml('valoare_cost', 'Val. cost<br>' + etichetaTva(false), 'nr', filtre, implicitSort)}
          ${thSort('ultima_vz_gestiune', 'Ult. vz. gest.', '', filtre, implicitSort)}
          ${thSort('ultima_vz_firma', 'Ult. vz. firmă', '', filtre, implicitSort)}
        </tr></thead>
        <tbody>
        ${(() => { const tvaPg = tvaScopPagina(filtre, randuri, 'mix-pos'); return randuri.map(r => {
          const titleFactura = r.factura_furnizor
            ? ` title="${escapeHtml(r.factura_furnizor)}"`
            : '';
          return `
          <tr class="clickabil" data-cod="${escapeHtml(r.cod_art)}">
            <td>${escapeHtml(gestiuneNume(r.cod_depozit))}</td>
            <td><code>${escapeHtml(r.cod_art)}</code></td>
            <td class="col-cod-bare mic">${escapeHtml(r.cod_bare || '')}</td>
            <td class="col-denumire">${escapeHtml(r.nume_art || '')}</td>
            <td class="col-furnizor mic">${escapeHtml(r.furnizor || '')}</td>
            <td class="mic">${escapeHtml(r.cod_familie || '')}</td>
            <td class="nr">${fmtNr(r.stoc)}</td>
            <td class="nr">${r.pret_achizitie ? fmtBani(r.pret_achizitie) : ''}</td>
            <td class="mic"${titleFactura}>${fmtDataScurta(r.factura_data)}</td>
            <td class="mic">${r.ultima_intrare ? fmtDataScurta(r.ultima_intrare) : FARA_INTRARE}</td>
            <td class="nr">${pretVzHtml(r, tvaPg)}</td>
            <td class="nr">${fmtBani(r.valoare_cost)}</td>
            <td class="mic">${r.ultima_vz_gestiune ? fmtDataScurta(r.ultima_vz_gestiune) : FARA_VANZARE}</td>
            <td class="mic">${r.ultima_vz_firma ? fmtDataScurta(r.ultima_vz_firma) : FARA_VANZARE}</td>
          </tr>`;
        }).join(''); })()}
        </tbody>
      </table>
    </div>
    <p class="mic" style="color:var(--text-dim);margin-top:6px;">
      Marfă nouă = are stoc acum, dar nu avea stoc în această gestiune la începutul perioadei.
    </p>
    ${renderPaginareHTML(from, to, total, pag)}
  `;
  const reInit = () => {
    activeazaFisaLink();
    activeazaPaginare();
    activeazaSortare(filtre, implicitSort);
    const btn = document.getElementById('btn-descarca');
    if (btn) btn.addEventListener('click', () => {
      descarcaCuBucla('stagneaza', [
        { titlu: 'Gestiune',   val: r => gestiuneNumeFull(r.cod_depozit) },
        { titlu: 'Cod',        val: 'cod_art' },
        { titlu: 'Cod de bare',val: 'cod_bare' },
        { titlu: 'Denumire',   val: 'nume_art' },
        { titlu: 'Furnizor',   val: 'furnizor' },
        { titlu: 'Familie',    val: 'cod_familie' },
        { titlu: 'Stoc',       val: 'stoc' },
        { titlu: 'Preţ achiziţie/buc (fără TVA)', val: 'pret_achizitie' },
        { titlu: 'Ultima factură (data)',    val: r => fmtData(r.factura_data) },
        { titlu: 'Ultima factură (furnizor)',val: 'factura_furnizor' },
        { titlu: 'Ultima intrare în gestiune', val: r => r.ultima_intrare ? fmtData(r.ultima_intrare) : FARA_INTRARE },
        { titlu: 'Preţ vânzare/buc',  val: pretVzVal },
        { titlu: 'TVA',               val: pretVzTva },
        { titlu: 'Valoare cost (fără TVA)', val: 'valoare_cost' },
        { titlu: 'Ultima vânz. gestiune',   val: r => r.ultima_vz_gestiune ? fmtData(r.ultima_vz_gestiune) : FARA_VANZARE },
        { titlu: 'Ultima vânz. firmă',      val: r => r.ultima_vz_firma ? fmtData(r.ultima_vz_firma) : FARA_VANZARE },
      ], constr, total);
    });
  };
  reInit();
  stareListe.reInitLista = reInit;
}

// ============================================================================
// PAGINA 4 — STOCURI NEGATIVE
// ============================================================================

const CAUZE_DISPLAY = {
  'set-bucata':       'Set/bucată (BUC)',
  'marfa in depozit': 'Marfă în depozit',
  'fara intrare':     'Fără intrare',
  'necunoscuta':      'Necunoscută',
};

async function pagStocuriNegative(filtre) {
  // Listele pentru filtre
  const [furnRes, famRes, famListaRes] = await Promise.all([
    stare.client.rpc('ar_sumar_pe_furnizori', { lim: 500 }),
    stare.client.rpc('ar_sumar_pe_familii',   { lim: 500 }),
    stare.client.rpc('ar_lista_familii'),
  ]);
  const furnizori = (furnRes.data || []).map(x => x.furnizor).filter(x => x !== '(fără furnizor)').sort((a,b) => a.localeCompare(b, 'ro'));
  const famMap = new Map((famListaRes.data || []).map(x => [x.cod_familie, x.nume_familie]));
  const familii = (famRes.data || []).map(x => x.cod_familie).filter(x => x !== '(fără familie)').sort()
    .map(cod => ({ cod, nume: famMap.get(cod) || '' }));

  construiesteFiltreHTML(filtre, {
    // PAS 7 (corectură): include şi depozitele (pot fi stocuri negative acolo).
    gestiune: 'all', furnizor: true, familie: true, grupa: true,
    cautare: true, descarca: true,
    vedere: [
      { val: '',                 txt: '— orice cauză —' },
      { val: 'set-bucata',       txt: 'Set/bucată (BUC)' },
      { val: 'marfa in depozit', txt: 'Marfă în depozit' },
      { val: 'fara intrare',     txt: 'Fără intrare' },
      { val: 'necunoscuta',      txt: 'Necunoscută' },
    ],
    vedereLabel: 'Cauză probabilă', vedereDefault: '',
    mod: [
      { val: 'bucati',    txt: 'Top: după bucăţi lipsă' },
      { val: 'valoare',   txt: 'Top: după valoare' },
      { val: 'recurenta', txt: 'Top: după recurenţă' },
    ],
    modDefault: 'bucati',
  }, { furnizori, familii });

  const pag = Number(filtre.pag) || 1;
  const modTop = (['bucati','valoare','recurenta'].includes(filtre.mod)) ? filtre.mod : 'bucati';
  const implicitSort = { col: 'valoare_cost', dir: 'asc' };
  // Filtrele de pagină pentru RPC-uri (6 parametri).
  const rpcArgs = {
    p_g:     filtre.g       || null,
    p_f:     filtre.f       || null,
    p_fam:   filtre.fam     || null,
    p_gr:    filtre.gr      || null,
    p_q:     filtre.q       || null,
    p_cauza: filtre.v       || null,
  };

  const constr = () => {
    // PAS 7 (corectură): include şi depozitele cu stoc < 0 (păstrăm doar e_marfa).
    let q = stare.client.from('ar_pozitii').select('*', { count: 'exact' })
      .eq('e_marfa', true).lt('stoc', 0);
    if (filtre.g)   q = q.eq('cod_depozit', filtre.g);
    if (filtre.f) {
      if (filtre.f === '(fără furnizor)') q = q.or('furnizor.is.null,furnizor.eq.');
      else                                q = q.eq('furnizor', filtre.f);
    }
    if (filtre.fam) q = q.eq('cod_familie', filtre.fam);
    if (filtre.gr)  q = q.like('cod_familie', filtre.gr + '%');
    if (filtre.v)   q = q.eq('neg_cauza', filtre.v);
    if (filtre.q) {
      const t = filtre.q.trim();
      q = q.or(`cod_art.ilike.%${t}%,nume_art.ilike.%${t}%,cod_bare.ilike.%${t}%`);
    }
    return aplicaSortare(q, filtre, implicitSort);
  };

  const [listaRes, sumarRes, topRes, serieRes, reglariRes] = await Promise.all([
    fetchPagina(constr, pag),
    stare.client.rpc('ar_negative_sumar',   rpcArgs),
    stare.client.rpc('ar_negative_top',     Object.assign({ p_mod: modTop, p_lim: 50 }, rpcArgs)),
    stare.client.rpc('ar_neg_serie_sapt',   rpcArgs),
    stare.client.rpc('ar_reglari_lunar',    rpcArgs),
  ]);
  const { randuri, total, from, to } = listaRes;

  // Sumar pe gestiuni
  const ss = sumarRes.data || [];
  const totalPoz = ss.reduce((a,s)=>a+Number(s.nr_pozitii||0), 0);
  const totalBuc = ss.reduce((a,s)=>a+Number(s.bucati||0), 0);
  const totalVal = ss.reduce((a,s)=>a+Number(s.valoare||0), 0);
  // Pentru sumarul de cauze (totalul pe pagina)
  const totCauze = {
    setbuc:       ss.reduce((a,s)=>a+Number(s.c_setbuc||0), 0),
    marfa_dep:    ss.reduce((a,s)=>a+Number(s.c_marfa_dep||0), 0),
    fara_intrare: ss.reduce((a,s)=>a+Number(s.c_fara_intrare||0), 0),
    necunoscuta:  ss.reduce((a,s)=>a+Number(s.c_necunoscuta||0), 0),
  };
  const sumarList = ss.slice().sort((a,b) => Number(a.valoare)-Number(b.valoare));

  // Top produse — PAS 8 C: desfăşurare pe rând/magazin, păstrând ordinea DB a produselor.
  //   Pentru fiecare produs: un rând pentru fiecare magazin cu stoc < 0,
  //   ordonat după „cele mai multe bucăţi sub zero" (buc ascendent, fiindcă e negativ).
  const top = topRes.data || [];
  const topRows = [];
  for (const t of top) {
    const gest = t.gestiuni_json || {};
    const magaz = Object.entries(gest)
      .map(([cod, buc]) => ({ cod, buc: Number(buc) }))
      .sort((a, b) => a.buc - b.buc);
    for (const m of magaz) {
      topRows.push({
        ord: topRows.length,
        cod_art: t.cod_art,
        cod_bare: t.cod_bare || '',
        nume_art: t.nume_art || '',
        furnizor: t.furnizor || '',
        cod_familie: t.cod_familie || '',
        mag_cod: m.cod,
        mag_nume: gestiuneNume(m.cod),
        buc_mag: m.buc,
        total_buc: Number(t.total_buc || 0),
        valoare_cost: Number(t.valoare_cost || 0),
        nr_sapt_neg: Number(t.nr_sapt_neg || 0),
        stoc_dep: Number(t.stoc_dep || 0),
        neg_cauza: t.neg_cauza || '',
      });
    }
  }
  // Totaluri pe cele 50 de produse (din răspunsul DB, nu din rândurile expandate).
  const topTotBuc = top.reduce((a, t) => a + Number(t.total_buc || 0), 0);
  const topTotVal = top.reduce((a, t) => a + Number(t.valoare_cost || 0), 0);

  // Grafic 1: nivel saptamanal (nr poziţii) pe total.
  // PAS 7 (corectură): seria vine cu LEFT JOIN de la ar_balante_date, deci săptămânile
  // fără minusuri apar cu r.cod_depozit = NULL şi nr_pozitii = 0. Creem intrarea sapt[k]
  // din rândul NULL ca punctul 0 să apară; rândurile cu cod_depozit adaugă la total şi la mag.
  const serie = serieRes.data || [];
  const sapt = {};
  for (const r of serie) {
    const k = String(r.perioada_la).slice(0,10);
    sapt[k] = sapt[k] || { total: 0, buc: 0, mag: {} };
    if (r.cod_depozit) {
      const np = Number(r.nr_pozitii || 0);
      sapt[k].total += np;
      sapt[k].buc   += Number(r.bucati || 0);
      sapt[k].mag[r.cod_depozit] = np;
    }
  }
  const saptKeys = Object.keys(sapt).sort();

  // Grafic 2: reglari lunare
  const reglari = reglariRes.data || [];

  document.getElementById('continut').innerHTML = `
    <h2 class="titlu-pagina">Stocuri negative</h2>

    <h3>Pe gestiuni</h3>
    <div class="tabel-wrap">
      <table class="sort-client">
        <thead><tr>
          <th class="sort-sk" data-sk-type="text">Gestiune</th>
          <th class="nr sort-sk" data-sk-type="nr">Nr. produse</th>
          <th class="nr sort-sk" data-sk-type="nr">Bucăţi</th>
          <th class="nr sort-sk" data-sk-type="nr">Valoare la cost<br>${etichetaTva(false)}</th>
        </tr></thead>
        <tbody>${sumarList.map(s => `
          <tr>
            <td data-sv="${escapeHtml(gestiuneNumeFull(s.cod_depozit))}">${escapeHtml(gestiuneNumeFull(s.cod_depozit))}</td>
            <td class="nr" data-sv="${Number(s.nr_pozitii||0)}">${fmtInt(s.nr_pozitii)}</td>
            <td class="nr" data-sv="${Number(s.bucati||0)}">${fmtNr(s.bucati, 2)}</td>
            <td class="nr" data-sv="${Number(s.valoare||0)}">${fmtBani(s.valoare)}</td>
          </tr>`).join('')}
        </tbody>
        <tfoot>
          <tr class="rand-total">
            <td><strong>Total</strong></td>
            <td class="nr"><strong>${fmtInt(totalPoz)}</strong></td>
            <td class="nr"><strong>${fmtNr(totalBuc, 2)}</strong></td>
            <td class="nr"><strong>${fmtBani(totalVal)}</strong></td>
          </tr>
        </tfoot>
      </table>
    </div>

    <h3>Cauze probabile</h3>
    <div class="tabel-wrap">
      <table class="sort-client">
        <thead><tr>
          <th class="sort-sk" data-sk-type="text">Cauză</th>
          <th class="nr sort-sk" data-sk-type="nr">Număr poziţii</th>
        </tr></thead>
        <tbody>
          <tr><td data-sv="Set/bucată (BUC)">Set/bucată (BUC)</td>          <td class="nr" data-sv="${totCauze.setbuc}">${fmtInt(totCauze.setbuc)}</td></tr>
          <tr><td data-sv="Marfă în depozit">Marfă în depozit</td>          <td class="nr" data-sv="${totCauze.marfa_dep}">${fmtInt(totCauze.marfa_dep)}</td></tr>
          <tr><td data-sv="Fără intrare">Fără intrare</td>                  <td class="nr" data-sv="${totCauze.fara_intrare}">${fmtInt(totCauze.fara_intrare)}</td></tr>
          <tr><td data-sv="Necunoscută">Necunoscută</td>                    <td class="nr" data-sv="${totCauze.necunoscuta}">${fmtInt(totCauze.necunoscuta)}</td></tr>
        </tbody>
      </table>
    </div>
    <p class="mic" style="color:var(--text-dim);margin-top:4px;">Cauza este o presupunere a programului, de verificat la raft.</p>

    <h3>Top produse cu stoc negativ (primele 50)</h3>
    <p class="mic" style="color:var(--text-dim);margin:-6px 0 6px;">Un rând pentru fiecare magazin în care produsul este pe minus acum. Rândurile aceluiaşi produs stau împreună, cu o linie subţire între produse.</p>
    <div class="tabel-wrap tabel-compact tabel-top-neg">
      <table>
        <thead><tr>
          <th class="sort-top" data-key="cod_art"      data-sk-type="text" data-prod-level="1">Cod <span class="sage">⇅</span></th>
          <th class="sort-top" data-key="cod_bare"     data-sk-type="text" data-prod-level="1">Cod de bare <span class="sage">⇅</span></th>
          <th class="col-denumire sort-top" data-key="nume_art" data-sk-type="text" data-prod-level="1">Denumire <span class="sage">⇅</span></th>
          <th class="col-furnizor sort-top" data-key="furnizor" data-sk-type="text" data-prod-level="1">Furnizor <span class="sage">⇅</span></th>
          <th class="sort-top" data-key="cod_familie"  data-sk-type="text" data-prod-level="1">Familie <span class="sage">⇅</span></th>
          <th class="sort-top" data-key="mag_nume"     data-sk-type="text" data-prod-level="0">Magazin <span class="sage">⇅</span></th>
          <th class="nr sort-top" data-key="buc_mag"       data-sk-type="nr" data-prod-level="0">Buc. sub zero<br>în magazin <span class="sage">⇅</span></th>
          <th class="nr sort-top" data-key="total_buc"     data-sk-type="nr" data-prod-level="1">Total produs<br>(buc) <span class="sage">⇅</span></th>
          <th class="nr sort-top" data-key="valoare_cost"  data-sk-type="nr" data-prod-level="1">Valoare produs<br>la cost ${etichetaTva(false)} <span class="sage">⇅</span></th>
          <th class="nr sort-top" data-key="nr_sapt_neg"   data-sk-type="nr" data-prod-level="1">Negativ în<br>N/12 săpt. <span class="sage">⇅</span></th>
          <th class="nr sort-top" data-key="stoc_dep"      data-sk-type="nr" data-prod-level="1">Stoc în<br>depozit <span class="sage">⇅</span></th>
          <th class="sort-top" data-key="neg_cauza"    data-sk-type="text" data-prod-level="1">Cauză probabilă <span class="sage">⇅</span></th>
        </tr></thead>
        <tbody>
        ${topRows.map(r => `
          <tr class="clickabil" data-cod="${escapeHtml(r.cod_art)}"
              data-ord="${r.ord}"
              data-cod_art="${escapeHtml(r.cod_art)}"
              data-cod_bare="${escapeHtml(r.cod_bare)}"
              data-nume_art="${escapeHtml(r.nume_art)}"
              data-furnizor="${escapeHtml(r.furnizor)}"
              data-cod_familie="${escapeHtml(r.cod_familie)}"
              data-mag_nume="${escapeHtml(r.mag_nume)}"
              data-buc_mag="${r.buc_mag}"
              data-total_buc="${r.total_buc}"
              data-valoare_cost="${r.valoare_cost}"
              data-nr_sapt_neg="${r.nr_sapt_neg}"
              data-stoc_dep="${r.stoc_dep}"
              data-neg_cauza="${escapeHtml(r.neg_cauza)}">
            <td><code>${escapeHtml(r.cod_art)}</code></td>
            <td class="col-cod-bare mic">${escapeHtml(r.cod_bare)}</td>
            <td class="col-denumire">${escapeHtml(r.nume_art)}</td>
            <td class="col-furnizor mic">${escapeHtml(r.furnizor)}</td>
            <td class="mic">${escapeHtml(r.cod_familie)}</td>
            <td>${escapeHtml(r.mag_nume)}</td>
            <td class="nr neg">${fmtNr(r.buc_mag, 0)}</td>
            <td class="nr neg">${fmtNr(r.total_buc, 2)}</td>
            <td class="nr neg">${fmtBani(r.valoare_cost)}</td>
            <td class="nr">${fmtInt(r.nr_sapt_neg)}</td>
            <td class="nr">${fmtNr(r.stoc_dep, 0)}</td>
            <td class="mic">${escapeHtml(CAUZE_DISPLAY[r.neg_cauza] || r.neg_cauza)}</td>
          </tr>`).join('')}
        </tbody>
        <tfoot>
          <tr class="rand-total">
            <td colspan="6"><strong>Total pe cele ${top.length} de produse (din baza de date)</strong></td>
            <td class="nr"></td>
            <td class="nr"><strong>${fmtNr(topTotBuc, 2)}</strong></td>
            <td class="nr"><strong>${fmtBani(topTotVal)}</strong></td>
            <td class="nr"></td>
            <td class="nr"></td>
            <td></td>
          </tr>
        </tfoot>
      </table>
    </div>

    <h3>Nivelul săptămânal (din 31.03.2026)</h3>
    <div class="tabel-wrap grafic-wrap">
      ${renderGraficBareSapt(saptKeys, sapt)}
    </div>
    <p class="mic" style="color:var(--text-dim);margin-top:4px;">
      Balanţele lunare dinainte de martie 2026 nu au stocuri negative (sunt scoase după reglare).
      Istoria problemei se vede mai jos, în reglările lunare.
    </p>

    <h3>Reglări lunare (inventariere)</h3>
    <div class="tabel-wrap grafic-wrap">
      ${renderGraficReglari(reglari)}
    </div>
    <div class="tabel-wrap" style="margin-top:8px;">
      <table class="sort-client">
        <thead><tr>
          <th class="sort-sk" data-sk-type="text">Luna</th>
          <th class="nr sort-sk" data-sk-type="nr">Rânduri intrate</th>
          <th class="nr sort-sk" data-sk-type="nr">Rânduri ieşite</th>
          <th class="nr sort-sk" data-sk-type="nr">Bucăţi intrate</th>
          <th class="nr sort-sk" data-sk-type="nr">Bucăţi ieşite</th>
        </tr></thead>
        <tbody>${reglari.map(r => `
          <tr>
            <td class="mic" data-sv="${r.luna || ''}">${fmtData(r.luna)}</td>
            <td class="nr" data-sv="${Number(r.rand_intr||0)}">${fmtInt(r.rand_intr)}</td>
            <td class="nr" data-sv="${Number(r.rand_ies||0)}">${fmtInt(r.rand_ies)}</td>
            <td class="nr" data-sv="${Number(r.buc_intr||0)}">${fmtNr(r.buc_intr, 2)}</td>
            <td class="nr" data-sv="${Number(r.buc_ies||0)}">${fmtNr(r.buc_ies, 2)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>

    <h3>Lista produselor</h3>
    ${renderPaginareHTML(from, to, total, pag)}
    <div class="tabel-wrap tabel-cu-sticky tabel-compact">
      <table>
        <thead><tr>
          ${thSort('cod_depozit', 'Gestiune', '', filtre, implicitSort)}
          ${thSort('cod_art', 'Cod', '', filtre, implicitSort)}
          ${thSort('cod_bare', 'Cod de bare', 'col-cod-bare', filtre, implicitSort)}
          ${thSort('nume_art', 'Denumire', 'col-denumire', filtre, implicitSort)}
          ${thSort('furnizor', 'Furnizor', 'col-furnizor', filtre, implicitSort)}
          ${thSort('stoc', 'Stoc', 'nr', filtre, implicitSort)}
          ${thSortHtml('valoare_cost', 'Val. cost<br>' + etichetaTva(false), 'nr', filtre, implicitSort)}
          ${thSort('ritm', 'Ritm/săpt.', 'nr', filtre, implicitSort)}
          ${thSortHtml('pret_lista', capPretVz('Preţ vz/buc', filtre, randuri, 'mix-pos'), 'nr', filtre, implicitSort)}
          ${thSort('neg_cauza', 'Cauză probabilă', '', filtre, implicitSort)}
          ${thSort('neg_din',   'Negativ din', '', filtre, implicitSort)}
          ${thSort('neg_sapt',  'Săpt. la rând', 'nr', filtre, implicitSort)}
        </tr></thead>
        <tbody>
        ${(() => { const tvaPg = tvaScopPagina(filtre, randuri, 'mix-pos'); return randuri.map(r => `
          <tr class="clickabil" data-cod="${escapeHtml(r.cod_art)}">
            <td>${escapeHtml(gestiuneNume(r.cod_depozit))}</td>
            <td><code>${escapeHtml(r.cod_art)}</code></td>
            <td class="col-cod-bare mic">${escapeHtml(r.cod_bare || '')}</td>
            <td class="col-denumire">${escapeHtml(r.nume_art || '')}</td>
            <td class="col-furnizor mic">${escapeHtml(r.furnizor || '')}</td>
            <td class="nr neg">${fmtNr(r.stoc, 2)}</td>
            <td class="nr">${fmtBani(r.valoare_cost)}</td>
            <td class="nr">${fmtNr(r.ritm, 2)}</td>
            <td class="nr">${pretVzHtml(r, tvaPg)}</td>
            <td class="mic">${escapeHtml(CAUZE_DISPLAY[r.neg_cauza] || r.neg_cauza || '')}</td>
            <td class="mic">${fmtDataScurta(r.neg_din)}</td>
            <td class="nr">${fmtInt(r.neg_sapt)}</td>
          </tr>`).join(''); })()}
        </tbody>
      </table>
    </div>
    <p class="mic" style="color:var(--text-dim);margin-top:6px;">
      Cauza este o presupunere a programului, de verificat la raft.
      „Negativ din" e prima balanţă săptămânală dintr-un şir neîntrerupt în care poziţia a fost negativă.
    </p>
    ${renderPaginareHTML(from, to, total, pag)}
  `;
  const reInit = () => {
    activeazaFisaLink();
    activeazaPaginare();
    activeazaSortare(filtre, implicitSort);
    initSortClient();
    initSortTopNeg();
    const btn = document.getElementById('btn-descarca');
    if (btn) btn.addEventListener('click', () => {
      descarcaCuBucla('stocuri-negative', [
        { titlu: 'Gestiune',   val: r => gestiuneNumeFull(r.cod_depozit) },
        { titlu: 'Cod',        val: 'cod_art' },
        { titlu: 'Cod de bare',val: 'cod_bare' },
        { titlu: 'Denumire',   val: 'nume_art' },
        { titlu: 'Furnizor',   val: 'furnizor' },
        { titlu: 'Familie',    val: 'cod_familie' },
        { titlu: 'Stoc',       val: 'stoc' },
        { titlu: 'Valoare cost (fără TVA)', val: 'valoare_cost' },
        { titlu: 'Ritm',       val: 'ritm' },
        { titlu: 'Preţ vânzare/buc',  val: pretVzVal },
        { titlu: 'TVA',               val: pretVzTva },
        { titlu: 'Cauză probabilă',   val: r => CAUZE_DISPLAY[r.neg_cauza] || r.neg_cauza || '' },
        { titlu: 'Negativ din',       val: r => fmtData(r.neg_din) },
        { titlu: 'Săpt. la rând',     val: 'neg_sapt' },
      ], constr, total);
    });
  };
  reInit();
  stareListe.reInitLista = reInit;
}

// PAS 8 A (+ corecție telefon): grafic bar săptămânal — nr. poziţii negative.
//   • Ecran lat (≥ 1100 px): viewBox 1200×280 + width=100% (scalare uniformă). La 1366+
//     nu se schimbă nimic faţă de implementarea de dinainte; font 12 (= .mic din pagină).
//   • Ecran îngust (< 1100 px, telefon, tabletă): px reali, înălţime 240 px, font 11 px
//     ABSOLUT (nu scalat), lăţime = cât încape chenarul SAU, dacă barele nu încap la
//     lăţimea minimă (22 px/bară), mai lat şi se derulează lateral în chenar.
function renderGraficBareSapt(saptKeys, sapt) {
  if (saptKeys.length === 0) return '<div class="grafic-gol">Fără date.</div>';
  const n = saptKeys.length;
  const maxVal = Math.max(1, ...saptKeys.map(k => sapt[k].total));
  const scaleMax = maxVal * 1.15;
  const vp = window.innerWidth || 1366;

  // --- MOD LARG (≥ 1100 px) — neschimbat ---
  if (vp >= 1100) {
    const vbW = 1200, vbH = 280;
    const padL = 16, padR = 16, padTop = 28, padBot = 90;
    const areaW = vbW - padL - padR;
    const areaH = vbH - padTop - padBot;
    const slot = areaW / n;
    const latBar = Math.min(40, slot * 0.8);
    const bars = saptKeys.map((k, i) => {
      const v = sapt[k].total;
      const h = Math.round((v / scaleMax) * areaH);
      const xC = padL + i * slot + slot / 2;
      const x = xC - latBar / 2;
      const y = padTop + areaH - h;
      const perMag = Object.entries(sapt[k].mag).map(([cod, nr]) => `${gestiuneNume(cod)}: ${nr}`).join(' · ');
      const lblY = padTop + areaH + 16;
      return `<g>
        <title>${escapeHtml(fmtData(k))}: ${v} poziţii (${v > 0 ? escapeHtml(perMag) : 'zero'})</title>
        <rect x="${x}" y="${y}" width="${latBar}" height="${Math.max(h, 1)}" fill="var(--accent)" rx="2"></rect>
        <text x="${xC}" y="${y - 5}" text-anchor="middle" font-size="12" fill="var(--text)">${v > 0 ? v : ''}</text>
        <text x="${xC}" y="${lblY}" text-anchor="end" font-size="12" fill="var(--text-dim)" transform="rotate(-50 ${xC} ${lblY})">${fmtDataScurta(k)}</text>
      </g>`;
    }).join('');
    return `<svg class="grafic-svg" viewBox="0 0 ${vbW} ${vbH}" width="100%" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
      <line x1="${padL}" y1="${padTop + areaH}" x2="${padL + areaW}" y2="${padTop + areaH}" stroke="var(--border)" stroke-width="1"></line>
      ${bars}
    </svg>`;
  }

  // --- MOD ÎNGUST (< 1100 px) — pixel-real, font 11 absolut, scroll la nevoie ---
  const H = 240;
  const padL = 12, padR = 12, padTop = 24, padBot = 94;
  const slotMin = 22;
  const contW = Math.max(vp - 40, 320);
  const naturalW = Math.max(contW, n * slotMin + padL + padR);
  const areaW = naturalW - padL - padR;
  const areaH = H - padTop - padBot;
  const slot = areaW / n;
  const latBar = Math.min(28, slot * 0.8);
  const bars = saptKeys.map((k, i) => {
    const v = sapt[k].total;
    const h = Math.round((v / scaleMax) * areaH);
    const xC = padL + i * slot + slot / 2;
    const x = xC - latBar / 2;
    const y = padTop + areaH - h;
    const perMag = Object.entries(sapt[k].mag).map(([cod, nr]) => `${gestiuneNume(cod)}: ${nr}`).join(' · ');
    const lblY = padTop + areaH + 14;
    return `<g>
      <title>${escapeHtml(fmtData(k))}: ${v} poziţii (${v > 0 ? escapeHtml(perMag) : 'zero'})</title>
      <rect x="${x}" y="${y}" width="${latBar}" height="${Math.max(h, 1)}" fill="var(--accent)" rx="2"></rect>
      <text x="${xC}" y="${y - 4}" text-anchor="middle" font-size="11" fill="var(--text)">${v > 0 ? v : ''}</text>
      <text x="${xC}" y="${lblY}" text-anchor="end" font-size="11" fill="var(--text-dim)" transform="rotate(-50 ${xC} ${lblY})">${fmtDataScurta(k)}</text>
    </g>`;
  }).join('');
  return `<svg class="grafic-svg" style="width:${naturalW}px;height:${H}px" viewBox="0 0 ${naturalW} ${H}" width="${naturalW}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <line x1="${padL}" y1="${padTop + areaH}" x2="${padL + areaW}" y2="${padTop + areaH}" stroke="var(--border)" stroke-width="1"></line>
    ${bars}
  </svg>`;
}

// PAS 8 A (+ corecție telefon): grafic bar pe reglări lunare — intrate/ieşite per lună.
//   Aceeaşi strategie: ecran lat neschimbat; ecran îngust pixel-real cu scroll la nevoie.
function renderGraficReglari(reglari) {
  if (!reglari || reglari.length === 0) return '<div class="grafic-gol">Fără reglări.</div>';
  const n = reglari.length;
  const maxVal = Math.max(1, ...reglari.map(r => Math.max(Number(r.rand_intr||0), Number(r.rand_ies||0))));
  const scaleMax = maxVal * 1.15;
  const vp = window.innerWidth || 1366;

  // --- MOD LARG (≥ 1100 px) — neschimbat ---
  if (vp >= 1100) {
    const vbW = 1200, vbH = 240;
    const legendH = 22;
    const padL = 16, padR = 16, padTop = legendH + 18, padBot = 40;
    const areaW = vbW - padL - padR;
    const areaH = vbH - padTop - padBot;
    const slot = areaW / n;
    const latBar = Math.min(40, (slot - 10) / 2);
    const bars = reglari.map((r, i) => {
      const vi = Number(r.rand_intr || 0);
      const ve = Number(r.rand_ies  || 0);
      const hi = Math.round((vi / scaleMax) * areaH);
      const he = Math.round((ve / scaleMax) * areaH);
      const xC = padL + i * slot + slot / 2;
      const xi = xC - latBar - 2;
      const xe = xC + 2;
      const yi = padTop + areaH - hi;
      const ye = padTop + areaH - he;
      const luna = r.luna ? new Date(r.luna) : null;
      const lunaS = luna ? String(luna.getMonth()+1).padStart(2,'0') + '.' + String(luna.getFullYear()).slice(-2) : '';
      return `<g>
        <title>${escapeHtml(fmtData(r.luna))} — intrate: ${vi}, ieşite: ${ve}</title>
        <rect x="${xi}" y="${yi}" width="${latBar}" height="${Math.max(hi, 1)}" fill="var(--accent)" rx="2"></rect>
        <rect x="${xe}" y="${ye}" width="${latBar}" height="${Math.max(he, 1)}" fill="var(--warn)" rx="2"></rect>
        <text x="${xi + latBar/2}" y="${yi - 5}" text-anchor="middle" font-size="12" fill="var(--text)">${vi > 0 ? vi : ''}</text>
        <text x="${xe + latBar/2}" y="${ye - 5}" text-anchor="middle" font-size="12" fill="var(--text)">${ve > 0 ? ve : ''}</text>
        <text x="${xC}" y="${padTop + areaH + 22}" text-anchor="middle" font-size="12" fill="var(--text-dim)">${lunaS}</text>
      </g>`;
    }).join('');
    return `<svg class="grafic-svg" viewBox="0 0 ${vbW} ${vbH}" width="100%" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
      <g transform="translate(${padL}, 4)">
        <rect x="0"  y="0" width="12" height="12" fill="var(--accent)"></rect>
        <text x="18" y="10" font-size="12" fill="var(--text-dim)">intrate</text>
        <rect x="86" y="0" width="12" height="12" fill="var(--warn)"></rect>
        <text x="104" y="10" font-size="12" fill="var(--text-dim)">ieşite</text>
      </g>
      <line x1="${padL}" y1="${padTop + areaH}" x2="${padL + areaW}" y2="${padTop + areaH}" stroke="var(--border)" stroke-width="1"></line>
      ${bars}
    </svg>`;
  }

  // --- MOD ÎNGUST (< 1100 px) ---
  const H = 240;
  const legendH = 22;
  const padL = 12, padR = 12, padTop = legendH + 16, padBot = 36;
  const slotMin = 68;   // două bare 28 + gap ≈ 12 pentru lizibilitate
  const contW = Math.max(vp - 40, 320);
  const naturalW = Math.max(contW, n * slotMin + padL + padR);
  const areaW = naturalW - padL - padR;
  const areaH = H - padTop - padBot;
  const slot = areaW / n;
  const latBar = Math.min(28, (slot - 10) / 2);
  const bars = reglari.map((r, i) => {
    const vi = Number(r.rand_intr || 0);
    const ve = Number(r.rand_ies  || 0);
    const hi = Math.round((vi / scaleMax) * areaH);
    const he = Math.round((ve / scaleMax) * areaH);
    const xC = padL + i * slot + slot / 2;
    const xi = xC - latBar - 2;
    const xe = xC + 2;
    const yi = padTop + areaH - hi;
    const ye = padTop + areaH - he;
    const luna = r.luna ? new Date(r.luna) : null;
    const lunaS = luna ? String(luna.getMonth()+1).padStart(2,'0') + '.' + String(luna.getFullYear()).slice(-2) : '';
    return `<g>
      <title>${escapeHtml(fmtData(r.luna))} — intrate: ${vi}, ieşite: ${ve}</title>
      <rect x="${xi}" y="${yi}" width="${latBar}" height="${Math.max(hi, 1)}" fill="var(--accent)" rx="2"></rect>
      <rect x="${xe}" y="${ye}" width="${latBar}" height="${Math.max(he, 1)}" fill="var(--warn)" rx="2"></rect>
      <text x="${xi + latBar/2}" y="${yi - 4}" text-anchor="middle" font-size="11" fill="var(--text)">${vi > 0 ? vi : ''}</text>
      <text x="${xe + latBar/2}" y="${ye - 4}" text-anchor="middle" font-size="11" fill="var(--text)">${ve > 0 ? ve : ''}</text>
      <text x="${xC}" y="${padTop + areaH + 20}" text-anchor="middle" font-size="11" fill="var(--text-dim)">${lunaS}</text>
    </g>`;
  }).join('');
  return `<svg class="grafic-svg" style="width:${naturalW}px;height:${H}px" viewBox="0 0 ${naturalW} ${H}" width="${naturalW}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <g transform="translate(${padL}, 4)">
      <rect x="0"  y="0" width="11" height="11" fill="var(--accent)"></rect>
      <text x="16" y="9" font-size="11" fill="var(--text-dim)">intrate</text>
      <rect x="76" y="0" width="11" height="11" fill="var(--warn)"></rect>
      <text x="92" y="9" font-size="11" fill="var(--text-dim)">ieşite</text>
    </g>
    <line x1="${padL}" y1="${padTop + areaH}" x2="${padL + areaW}" y2="${padTop + areaH}" stroke="var(--border)" stroke-width="1"></line>
    ${bars}
  </svg>`;
}

// PAS 8 C: sortare pentru tabelul „Top produse cu stoc negativ" (rând pe magazin).
//   Pe coloane de produs (data-prod-level="1"), tie-break pe ordinea iniţială (data-ord)
//   ca rândurile aceluiaşi produs să rămână împreună, în ordinea „magazin cu cele mai
//   multe bucăţi sub zero primul". Pe coloane de magazin, rândurile se ordonează
//   independent, fiecare în parte.
function initSortTopNeg() {
  const table = document.querySelector('.tabel-top-neg table');
  if (!table || table.dataset.sortTopInit === '1') { if (table) remarkProdStart(table.querySelector('tbody')); return; }
  table.dataset.sortTopInit = '1';
  const ths = [...table.querySelectorAll('thead th.sort-top')];
  ths.forEach(th => {
    th.classList.add('sortabil');
    th.style.cursor = 'pointer';
    th.addEventListener('click', () => {
      const prevDir = th.dataset.dir || '';
      const dir = prevDir === 'asc' ? 'desc' : 'asc';
      ths.forEach(h => {
        h.dataset.dir = '';
        h.classList.remove('activ');
        const s = h.querySelector('.sage'); if (s) s.textContent = '⇅';
      });
      th.dataset.dir = dir;
      th.classList.add('activ');
      const s = th.querySelector('.sage'); if (s) s.textContent = dir === 'asc' ? '▲' : '▼';

      const key = th.dataset.key;
      const type = th.dataset.skType || 'text';
      const prodLevel = th.dataset.prodLevel === '1';
      const tbody = table.querySelector('tbody');
      if (!tbody) return;
      const rows = [...tbody.querySelectorAll(':scope > tr')];
      rows.sort((a, b) => {
        const va = a.dataset[key] ?? '';
        const vb = b.dataset[key] ?? '';
        let cmp;
        if (type === 'nr') cmp = (Number(va) || 0) - (Number(vb) || 0);
        else               cmp = String(va).localeCompare(String(vb), 'ro');
        if (cmp !== 0) return dir === 'asc' ? cmp : -cmp;
        if (prodLevel) {
          // păstrează rândurile aceluiaşi produs împreună, în ordinea iniţială
          return (Number(a.dataset.ord) || 0) - (Number(b.dataset.ord) || 0);
        }
        return 0;
      });
      rows.forEach(r => tbody.appendChild(r));
      remarkProdStart(tbody);
    });
  });
  remarkProdStart(table.querySelector('tbody'));
}

function remarkProdStart(tbody) {
  if (!tbody) return;
  let prev = null;
  tbody.querySelectorAll(':scope > tr').forEach(tr => {
    const changed = prev !== null && prev !== tr.dataset.cod;
    tr.classList.toggle('prod-start', changed);
    prev = tr.dataset.cod;
  });
}

// ============================================================================
// PAGINA 5 — RETURURI SPRE DEPOZIT
// ============================================================================

async function pagRetururi(filtre) {
  // Lista magazine + furnizori — din ar_retururi, distincti via bucla
  const toatefurn = await fetchTot(() => stare.client.from('ar_retururi').select('furnizor', { count: 'exact' }));
  const fSet = new Set(toatefurn.map(x => x.furnizor).filter(Boolean));
  const furnizori = [...fSet].sort((a,b) => a.localeCompare(b, 'ro'));

  construiesteFiltreHTML(filtre, {
    perioada: true, gestiune: 'magazin', furnizor: true, descarca: true,
  }, { furnizori });

  // Sumar pe magazine prin RPC
  const { data: sumar } = await stare.client.rpc('ar_retururi_sumar');
  const sumarSorted = (sumar || []).sort((a,b) => Number(b.retur) - Number(a.retur));
  const totalRetur = sumarSorted.reduce((s,r) => s + Number(r.retur||0), 0);

  // detaliat — paginare pe ar_retururi; perioada aplicata ca filtru data
  const pag = Number(filtre.pag) || 1;
  const d = new Date(stare.stareDatelor?.data_d);
  const zile = { '1':7, '2':14, '4':28, '8':56 }[filtre.p || '8'] || 56;
  const prag = new Date(d); prag.setDate(prag.getDate() - zile + 1);
  const pragStr = prag.toISOString().slice(0, 10);

  const implicitSort = { col: 'valoare_cost', dir: 'desc' };
  const constr = () => {
    let q = stare.client.from('ar_retururi').select('*', { count: 'exact' })
      .gte('prima_zi', pragStr);
    if (filtre.g) q = q.eq('cod_depozit', filtre.g);
    if (filtre.f) q = q.eq('furnizor', filtre.f);
    return aplicaSortare(q, filtre, implicitSort);
  };
  const { randuri, total, from, to } = await fetchPagina(constr, pag);

  document.getElementById('continut').innerHTML = `
    <h2 class="titlu-pagina">Retururi spre depozit</h2>

    <h3>Sumar pe magazine — 8 săptămâni</h3>
    <div class="tabel-wrap">
      <table class="sort-client">
        <thead><tr>
          <th class="sort-sk" data-sk-type="text">Magazin</th>
          <th class="nr sort-sk" data-sk-type="nr">Valoare retur<br>${etichetaTva(false)}</th>
          <th class="nr sort-sk" data-sk-type="nr">Marfă primită<br>${etichetaTva(false)}</th>
          <th class="nr sort-sk" data-sk-type="nr">% din primită</th>
        </tr></thead>
        <tbody>${sumarSorted.map(r => `
          <tr>
            <td data-sv="${escapeHtml(gestiuneNumeFull(r.cod_depozit))}">${escapeHtml(gestiuneNumeFull(r.cod_depozit))}</td>
            <td class="nr" data-sv="${Number(r.retur||0)}">${fmtBani(r.retur)}</td>
            <td class="nr" data-sv="${Number(r.primita||0)}">${fmtBani(r.primita)}</td>
            <td class="nr" data-sv="${Number(r.procent||0)}">${r.procent != null ? fmtProc(r.procent) : ''}</td>
          </tr>`).join('')}
        </tbody>
        <tfoot>
          <tr class="rand-total">
            <td><strong>Total</strong></td>
            <td class="nr"><strong>${fmtBani(totalRetur)}</strong></td>
            <td class="nr"><strong>${fmtBani(sumarSorted.reduce((a,x)=>a+Number(x.primita||0),0))}</strong></td>
            <td class="nr"></td>
          </tr>
        </tfoot>
      </table>
    </div>

    <h3>Detaliu ${filtre.p ? 'ultimele ' + filtre.p + ' săpt.' : 'ultimele 8 săpt.'}</h3>
    ${renderPaginareHTML(from, to, total, pag)}
    <div class="tabel-wrap">
      <table>
        <thead><tr>
          ${thSort('prima_zi', 'Săpt.', '', filtre, implicitSort)}
          ${thSort('cod_depozit', 'Magazin', '', filtre, implicitSort)}
          ${thSort('cod_art', 'Cod', '', filtre, implicitSort)}
          ${thSort('cod_bare', 'Cod de bare', 'col-cod-bare', filtre, implicitSort)}
          ${thSort('nume_art', 'Denumire', 'col-denumire', filtre, implicitSort)}
          ${thSort('furnizor', 'Furnizor', 'col-furnizor', filtre, implicitSort)}
          ${thSort('cantitate', 'Cantitate', 'nr', filtre, implicitSort)}
          ${thSortHtml('valoare_cost', 'Valoare cost<br>' + etichetaTva(false), 'nr', filtre, implicitSort)}
        </tr></thead>
        <tbody>
        ${randuri.map(r => `
          <tr class="clickabil" data-cod="${escapeHtml(r.cod_art)}">
            <td class="mic">${fmtData(r.prima_zi)}</td>
            <td>${escapeHtml(gestiuneNume(r.cod_depozit))}</td>
            <td><code>${escapeHtml(r.cod_art)}</code></td>
            <td class="col-cod-bare mic">${escapeHtml(r.cod_bare || '')}</td>
            <td class="col-denumire">${escapeHtml(r.nume_art || '')}</td>
            <td class="col-furnizor mic">${escapeHtml(r.furnizor || '')}</td>
            <td class="nr">${fmtNr(r.cantitate, 2)}</td>
            <td class="nr">${fmtBani(r.valoare_cost)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
    ${renderPaginareHTML(from, to, total, pag)}
  `;
  const reInit = () => {
    activeazaFisaLink();
    activeazaPaginare();
    activeazaSortare(filtre, implicitSort);
    initSortClient();
    const btn = document.getElementById('btn-descarca');
    if (btn) btn.addEventListener('click', () => {
      descarcaCuBucla('retururi', [
        { titlu: 'Săptămâna (prima zi)', val: r => fmtData(r.prima_zi) },
        { titlu: 'Magazin',    val: r => gestiuneNumeFull(r.cod_depozit) },
        { titlu: 'Cod',        val: 'cod_art' },
        { titlu: 'Cod de bare',val: 'cod_bare' },
        { titlu: 'Denumire',   val: 'nume_art' },
        { titlu: 'Furnizor',   val: 'furnizor' },
        { titlu: 'Cantitate',  val: 'cantitate' },
        { titlu: 'Valoare cost (fără TVA)', val: 'valoare_cost' },
      ], constr, total);
    });
  };
  reInit();
  stareListe.reInitLista = reInit;
}

// ============================================================================
// VERIFICARE STOCURI (PLAN.md, VS-6): fişele magazinelor comparate cu fişa backoffice, pe lună
// Citeşte ar_vs_luni, ar_vs_transferuri, ar_vs_bonuri, ar_vs_documente (numai citire); totul se filtrează şi se sortează în pagină.
// ============================================================================

// Textele pentru fiecare fel de diferenta la transferuri (PLAN.md, VS-23); un fel necunoscut se arata ca atare.
const VS_FEL = {
  primit_fara_plecare:     'primit mai mult decât a plecat',
  receptie_lipsa_magazin:  'scos din tranzit, neintrat în magazin',
  receptie_fara_tranzit:   'intrat în magazin fără ieşire din tranzit',
  receptie_alta_cantitate: 'altă cantitate la recepţie',
  tranzit_fara_plecare:    'intrat în tranzit fără plecare din depozit',
  plecare_alta_cantitate:  'altă cantitate între depozit şi tranzit',
  alt_document_tranzit:    'alt document în tranzit',
  retur_neprimit:          'retur neprimit în depozit',
  retur_fara_plecare:      'retur primit, fără ieşire din magazin',
  retur_alta_cantitate:    'retur cu altă cantitate',
  retur_alta_data:         'retur primit în altă zi',
};
const VS_BON = { lipsa_backoffice: 'lipsă în backoffice', lipsa_magazin: 'lipsă în magazin', diferit: 'diferit' };

async function pagVerificareStocuri(filtre) {
  const continut = document.getElementById('continut');
  const titlu = '<h2 class="titlu-pagina">Magazin vs. depozit</h2>' +
    '<p class="vs-nota">Verifică, pe documente, după fişele lunare: dacă marfa plecată din depozit a intrat în magazin ' +
    '(şi retururile înapoi), dacă bonurile de casă din magazin sunt aceleaşi cu cele din backoffice şi ce alte ' +
    'documente nu se potrivesc. Nu este inventar fizic.</p>';
  const { data: luni, error: eroareLuni } = await stare.client.from('ar_vs_luni').select('*');
  if (eroareLuni) throw eroareLuni;
  if (!luni || !luni.length) {
    continut.innerHTML = titlu + `<p class="mesaj">Nicio lună comparată încă. Compararea se face după ce fişele
      magazinelor pentru o lună închisă sunt puse în Drive (ARAFURA-FISE-MAGAZINE).</p>`;
    return;
  }
  const listaLuni = [...new Set(luni.map(r => r.luna))].sort().reverse();
  const luna = listaLuni.includes(filtre.luna) ? filtre.luna : listaLuni[0];
  const sumar = luni.filter(r => r.luna === luna).sort((a, b) => Number(a.cod_depozit) - Number(b.cod_depozit));
  const g = sumar.some(r => r.cod_depozit === filtre.g) ? filtre.g : '';
  // atentionarile care incep cu numele unui magazin („TOMIS 3: ...") tin de el; celelalte sunt pentru toata luna
  // aceleasi nume ca MAGAZINE din arafura-erp-v2/etl_verificare.py
  const NUME_VS = { '3': 'TOMIS 3', '12': 'MARVIMEX', '16': 'MEDGIDIA', '21': 'POARTA 6', '32': 'BABADAG', '64': 'NAVODARI' };
  const alMagazinului = a => (Object.entries(NUME_VS).find(([, n]) => String(a).toUpperCase().startsWith(n + ':')) || [])[0];
  const aten = [...new Set(sumar.flatMap(r => r.atentionari || []))]
    .filter(a => { const c = alMagazinului(a); return !g || !c || c === g; });
  const r0 = sumar[0];
  const peLa = v => { const t = fmtDataOra(v); if (!t) return '(necunoscut)'; const i = t.indexOf(' '); return i < 0 ? t : 'pe ' + t.slice(0, i) + ', la ' + t.slice(i + 1); };
  // perioada documentelor din fișe = luna întreagă (etl_verificare.py refuză fișele care nu spun exact luna)
  const perZi = new Date(luna + 'T00:00:00');
  const perDe = fmtData(luna + 'T00:00:00');
  const perLa = fmtData(new Date(perZi.getFullYear(), perZi.getMonth() + 1, 0));
  const rMag = g ? sumar.find(r => r.cod_depozit === g) : null;
  const numeLuna = d => new Date(d + 'T00:00:00').toLocaleDateString('ro-RO', { month: 'long', year: 'numeric' });
  const sus = `
    ${titlu}
    <p class="vs-nota">Verificarea a rulat ${peLa(r0.comparat_la)}. A folosit:<br>
      • fişa backoffice${r0.fisier_backoffice ? ' (' + escapeHtml(r0.fisier_backoffice) + ')' : ''}, cu documentele <b>de la ${perDe} până la ${perLa}</b>, scoasă ${peLa(r0.export_backoffice)};<br>
      ${rMag
        ? `• fişa magazinului${rMag.fisier_magazin ? ' (' + escapeHtml(rMag.fisier_magazin) + ')' : ''}, cu documentele <b>de la ${perDe} până la ${perLa}</b>, scoasă ${peLa(rMag.export_magazin)}.<br>`
        : `• fişele magazinelor, cu documentele <b>de la ${perDe} până la ${perLa}</b>:<br>
      ${sumar.map(r => `&nbsp;&nbsp;– ${escapeHtml(gestiuneNumeFull(r.cod_depozit))}${r.fisier_magazin ? ' (' + escapeHtml(r.fisier_magazin) + ')' : ''} — scoasă ${peLa(r.export_magazin)};<br>`).join('')}`}
      Ce s-a întâmplat după aceste momente nu apare aici; pentru date noi trebuie scoase fişe noi.</p>
    ${aten.length ? `<div class="mesaj danger">${aten.map(a => 'Atenţie: ' + escapeHtml(a) + '.').join('<br>')}</div>` : ''}
    <div class="filtre-vs">
      <label>Luna <select id="vs-luna">${listaLuni.map(l =>
        `<option value="${escapeHtml(l)}"${l === luna ? ' selected' : ''}>${escapeHtml(numeLuna(l))}</option>`).join('')}</select></label>
      <label>Magazin <select id="vs-mag"><option value="">— toate —</option>${sumar.map(r =>
        `<option value="${escapeHtml(r.cod_depozit)}"${r.cod_depozit === g ? ' selected' : ''}>${escapeHtml(gestiuneNumeFull(r.cod_depozit))}</option>`).join('')}</select></label>
    </div>`;
  const mergi = (l, m) => {
    const qs = new URLSearchParams({ luna: l });
    if (m) qs.set('g', m);
    location.hash = '#/verificare-stocuri?' + qs.toString();
  };
  const leaga = () => {
    document.getElementById('vs-luna').addEventListener('change', e => mergi(e.target.value, ''));
    document.getElementById('vs-mag').addEventListener('change', e => mergi(luna, e.target.value));
  };
  if (sumar.some(r => r.versiune == null)) {
    continut.innerHTML = sus + '<p class="mesaj">Luna aceasta a fost comparată după regula veche; se recompară la următoarea rulare.</p>';
    leaga();
    stareListe.reInitLista = leaga;
    return;
  }

  const [trAll, bonAll, docAll] = await Promise.all([
    fetchTot(() => stare.client.from('ar_vs_transferuri').select('*', { count: 'exact' }).eq('luna', luna).order('id')),
    fetchTot(() => stare.client.from('ar_vs_bonuri').select('*', { count: 'exact' }).eq('luna', luna).order('id')),
    fetchTot(() => stare.client.from('ar_vs_documente').select('*', { count: 'exact' }).eq('luna', luna).eq('bloc', 'alt').order('id')),
  ]);
  const peMag = r => !g || r.cod_depozit === g;
  const vizSumar = sumar.filter(peMag);
  const drum = trAll.filter(r => r.grupa === 'pe_drum' && peMag(r)).sort((a, b) =>
    (Number(b.intarziat) - Number(a.intarziat)) ||
    ((a.data_plecare ? 1 : 0) - (b.data_plecare ? 1 : 0)) ||
    (Number(b.zile || 0) - Number(a.zile || 0)) ||
    String(a.cod_depozit).localeCompare(String(b.cod_depozit)) || String(a.cod_art).localeCompare(String(b.cod_art)));
  const difTr = trAll.filter(r => r.grupa === 'diferenta' && peMag(r));
  const bonuri = bonAll.filter(peMag);
  const alte = docAll.filter(peMag);
  const suma = k => vizSumar.reduce((s, r) => s + Number(r[k] || 0), 0);
  const nume = cod => escapeHtml(gestiuneNumeFull(cod));
  const plecatLa = r => r.data_plecare ? fmtData(r.data_plecare) : 'dinainte de ' + fmtData(r.inainte_de);
  const zileTxt = r => r.data_plecare ? fmtInt(r.zile) : 'peste ' + fmtInt(r.zile);
  const fel = f => VS_FEL[f] || f || '';
  const bonNepot = r => Number(r.bon_total) - Number(r.bon_potrivite);
  let numaiRosii = false;

  const randMag = r => `
          <tr>
            <td data-sv="${nume(r.cod_depozit)}">${nume(r.cod_depozit)}</td>
            <td class="nr" data-sv="${Number(r.tranzit_initial_buc)}">${fmtNr(r.tranzit_initial_buc, 2)}</td>
            <td class="nr" data-sv="${Number(r.tr_trimis_linii)}">${fmtInt(r.tr_trimis_linii)}</td>
            <td class="nr" data-sv="${Number(r.tr_trimis_buc)}">${fmtNr(r.tr_trimis_buc, 2)}</td>
            <td class="nr" data-sv="${Number(r.tr_primit_linii)}">${fmtInt(r.tr_primit_linii)}</td>
            <td class="nr" data-sv="${Number(r.tr_primit_buc)}">${fmtNr(r.tr_primit_buc, 2)}</td>
            <td class="nr" data-sv="${Number(r.tr_pe_drum)}">${fmtInt(r.tr_pe_drum)}</td>
            <td class="nr" data-sv="${Number(r.tr_pe_drum_buc)}"><strong>${fmtNr(r.tr_pe_drum_buc, 2)}</strong></td>
            <td class="nr${Number(r.tr_pe_drum_intarziate) ? ' neg' : ''}" data-sv="${Number(r.tr_pe_drum_intarziate_buc)}">${fmtInt(r.tr_pe_drum_intarziate)} / ${fmtNr(r.tr_pe_drum_intarziate_buc, 2)}</td>
            <td class="nr" data-sv="${Number(r.tr_diferente)}">${fmtInt(r.tr_diferente)}</td>
            <td class="nr" data-sv="${Number(r.ret_linii)}">${fmtInt(r.ret_linii)}</td>
            <td class="nr" data-sv="${Number(r.ret_potrivite)}">${fmtInt(r.ret_potrivite)}</td>
            <td class="nr" data-sv="${Number(r.ret_diferente)}">${fmtInt(r.ret_diferente)}</td>
          </tr>`;

  // toate randurile se pun o singura data; comutatorul „numai cele rosii" ascunde restul (fara legari noi)
  const listaDrum = () => {
    const rows = drum;
    if (!rows.length) return '<p class="mesaj">Nimic pe drum.</p>';
    return `
    <div class="tabel-wrap">
      <table class="sort-client">
        <thead><tr>
          <th class="sort-sk" data-sk-type="text">Magazin</th>
          <th class="sort-sk" data-sk-type="text">Document de plecare</th>
          <th class="sort-sk" data-sk-type="text">Plecat la</th>
          <th class="nr sort-sk" data-sk-type="nr">Zile</th>
          <th class="sort-sk" data-sk-type="text">Cod</th>
          <th class="sort-sk col-cod-bare" data-sk-type="text">Cod de bare</th>
          <th class="sort-sk col-denumire" data-sk-type="text">Denumire</th>
          <th class="nr sort-sk" data-sk-type="nr">Pe drum</th>
          <th class="nr sort-sk" data-sk-type="nr">Valoare<br><small>la costul de acum</small></th>
        </tr></thead>
        <tbody>${rows.map(r => `
          <tr class="clickabil${r.intarziat ? ' vs-rosu' : ' vs-nerosu'}" data-cod="${escapeHtml(r.cod_art)}">
            <td data-sv="${nume(r.cod_depozit)}">${nume(r.cod_depozit)}</td>
            <td>${escapeHtml(r.nr_doc || '—')}</td>
            <td data-sv="${escapeHtml(r.data_plecare || r.inainte_de || '')}">${escapeHtml(plecatLa(r))}</td>
            <td class="nr" data-sv="${Number(r.zile || 0)}">${escapeHtml(zileTxt(r))}</td>
            <td><code>${escapeHtml(r.cod_art)}</code></td>
            <td class="col-cod-bare mic">${escapeHtml(r.cod_bare || '')}</td>
            <td class="col-denumire">${escapeHtml(r.nume_art || '')}</td>
            <td class="nr" data-sv="${Number(r.dif)}"><strong>${fmtNr(r.dif, 2)}</strong></td>
            <td class="nr" data-sv="${Number(r.valoare || 0)}">${r.cost == null ? '<span class="vs-nota">fără cost</span>' : fmtBani(r.valoare)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
  };

  continut.innerHTML = `
    ${sus}

    <h3>1. Transferuri depozit ↔ magazin — ${escapeHtml(numeLuna(luna))}</h3>
    <div class="tabel-wrap">
      <table class="sort-client vs-tabel-sus">
        <thead><tr>
          <th class="sort-sk" data-sk-type="text">Magazin</th>
          <th class="nr sort-sk" data-sk-type="nr">Pe drum la<br>începutul lunii<br><small>buc</small></th>
          <th class="nr sort-sk" data-sk-type="nr">Plecat din<br>depozit<br><small>rânduri</small></th>
          <th class="nr sort-sk" data-sk-type="nr">Plecat din<br>depozit<br><small>buc</small></th>
          <th class="nr sort-sk" data-sk-type="nr">Primit în<br>magazin<br><small>rânduri</small></th>
          <th class="nr sort-sk" data-sk-type="nr">Primit în<br>magazin<br><small>buc</small></th>
          <th class="nr sort-sk" data-sk-type="nr">Pe drum la<br>sfârşitul lunii<br><small>rânduri</small></th>
          <th class="nr sort-sk" data-sk-type="nr">Pe drum la<br>sfârşitul lunii<br><small>buc</small></th>
          <th class="nr sort-sk" data-sk-type="nr">Din care roşii<br><small>rânduri / buc</small></th>
          <th class="nr sort-sk" data-sk-type="nr">Diferenţe</th>
          <th class="nr sort-sk" data-sk-type="nr">Retururi<br>trimise</th>
          <th class="nr sort-sk" data-sk-type="nr">Retururi<br>primite la fel</th>
          <th class="nr sort-sk" data-sk-type="nr">Retururi<br>nepotrivite</th>
        </tr></thead>
        <tbody>${vizSumar.map(randMag).join('')}</tbody>
        <tfoot><tr class="rand-total">
          <td><strong>Total</strong></td>
          <td class="nr"><strong>${fmtNr(suma('tranzit_initial_buc'), 2)}</strong></td>
          <td class="nr"><strong>${fmtInt(suma('tr_trimis_linii'))}</strong></td>
          <td class="nr"><strong>${fmtNr(suma('tr_trimis_buc'), 2)}</strong></td>
          <td class="nr"><strong>${fmtInt(suma('tr_primit_linii'))}</strong></td>
          <td class="nr"><strong>${fmtNr(suma('tr_primit_buc'), 2)}</strong></td>
          <td class="nr"><strong>${fmtInt(suma('tr_pe_drum'))}</strong></td>
          <td class="nr"><strong>${fmtNr(suma('tr_pe_drum_buc'), 2)}</strong></td>
          <td class="nr${suma('tr_pe_drum_intarziate') ? ' neg' : ''}"><strong>${fmtInt(suma('tr_pe_drum_intarziate'))} / ${fmtNr(suma('tr_pe_drum_intarziate_buc'), 2)}</strong></td>
          <td class="nr"><strong>${fmtInt(suma('tr_diferente'))}</strong></td>
          <td class="nr"><strong>${fmtInt(suma('ret_linii'))}</strong></td>
          <td class="nr"><strong>${fmtInt(suma('ret_potrivite'))}</strong></td>
          <td class="nr"><strong>${fmtInt(suma('ret_diferente'))}</strong></td>
        </tr></tfoot>
      </table>
    </div>

    <h3>Pe drum la sfârşitul lunii${g ? ' — ' + nume(g) : ''} (<span id="vs-nr-drum">${fmtInt(drum.length)}</span>)</h3>
    <div class="filtre-vs">
      <label><input type="checkbox" id="vs-rosii"> numai cele roşii</label>
      <button type="button" id="vs-descarca-drum" class="btn-mic">Descarcă lista</button>
    </div>
    <div id="vs-lista-drum">${listaDrum()}</div>
    <p class="vs-nota">Zilele se numără până în ultima zi a lunii; ce a plecat în ultimele 3 zile nu e roşu şi se vede la luna următoare.</p>
    <p class="vs-nota">Cantitatea pe drum pe fiecare produs e exactă. Documentul şi data plecării sunt socotite după regula «ce a plecat primul s-a primit primul», pentru că recepţia nu păstrează numărul plecării.</p>

    <h3>Diferenţe la transferuri${g ? ' — ' + nume(g) : ''} (${fmtInt(difTr.length)})</h3>
    ${difTr.length ? `
    <div class="filtre-vs"><button type="button" id="vs-descarca-dif" class="btn-mic">Descarcă lista</button></div>
    <div class="tabel-wrap">
      <table class="sort-client">
        <thead><tr>
          <th class="sort-sk" data-sk-type="text">Magazin</th>
          <th class="sort-sk" data-sk-type="text">Sens</th>
          <th class="sort-sk" data-sk-type="text">Document</th>
          <th class="sort-sk" data-sk-type="text">Dată</th>
          <th class="sort-sk" data-sk-type="text">Cod</th>
          <th class="sort-sk col-denumire" data-sk-type="text">Denumire</th>
          <th class="nr sort-sk" data-sk-type="nr">Plecat</th>
          <th class="nr sort-sk" data-sk-type="nr">Primit</th>
          <th class="nr sort-sk" data-sk-type="nr">Diferenţă</th>
          <th class="sort-sk" data-sk-type="text">Ce fel</th>
        </tr></thead>
        <tbody>${difTr.map(r => `
          <tr class="clickabil" data-cod="${escapeHtml(r.cod_art)}">
            <td data-sv="${nume(r.cod_depozit)}">${nume(r.cod_depozit)}</td>
            <td>${r.sens === 'retur' ? 'retur' : 'spre magazin'}</td>
            <td>${escapeHtml(r.nr_doc || '')}</td>
            <td data-sv="${escapeHtml(r.data_primire || r.data_plecare || '')}">${fmtData(r.data_primire || r.data_plecare)}</td>
            <td><code>${escapeHtml(r.cod_art)}</code></td>
            <td class="col-denumire">${escapeHtml(r.nume_art || '')}</td>
            <td class="nr" data-sv="${Number(r.cant_trimisa)}">${fmtNr(r.cant_trimisa, 2)}</td>
            <td class="nr" data-sv="${Number(r.cant_primita)}">${fmtNr(r.cant_primita, 2)}</td>
            <td class="nr" data-sv="${Number(r.dif)}"><strong>${fmtNr(r.dif, 2)}</strong></td>
            <td class="mic">${escapeHtml(fel(r.fel))}${r.detaliu ? ' <small>(' + escapeHtml(r.detaliu) + ')</small>' : ''}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>` : '<p class="mesaj">Nicio diferenţă la transferuri.</p>'}

    <h3>2. Bonuri de casă${g ? ' — ' + nume(g) : ''}</h3>
    <p>Bonuri comparate: <strong>${fmtInt(suma('bon_total'))}</strong> · potrivite: <strong>${fmtInt(suma('bon_potrivite'))}</strong>
      · nepotrivite: <strong class="${vizSumar.some(r => bonNepot(r)) ? 'vs-neg' : ''}">${fmtInt(vizSumar.reduce((s, r) => s + bonNepot(r), 0))}</strong></p>
    ${bonuri.length ? `
    <div class="filtre-vs"><button type="button" id="vs-descarca-bon" class="btn-mic">Descarcă lista</button></div>
    <div class="tabel-wrap">
      <table class="sort-client">
        <thead><tr>
          <th class="sort-sk" data-sk-type="text">Magazin</th>
          <th class="sort-sk" data-sk-type="text">Nr. bon</th>
          <th class="sort-sk" data-sk-type="text">Dată</th>
          <th class="sort-sk" data-sk-type="text">Cod</th>
          <th class="sort-sk col-denumire" data-sk-type="text">Denumire</th>
          <th class="nr sort-sk" data-sk-type="nr">Cantitate magazin</th>
          <th class="nr sort-sk" data-sk-type="nr">Cantitate birou</th>
          <th class="sort-sk" data-sk-type="text">Ce fel</th>
        </tr></thead>
        <tbody>${bonuri.map(r => `
          <tr class="clickabil" data-cod="${escapeHtml(r.cod_art)}">
            <td data-sv="${nume(r.cod_depozit)}">${nume(r.cod_depozit)}</td>
            <td>${escapeHtml(r.nr_bon)}</td>
            <td data-sv="${escapeHtml(r.data || '')}">${fmtData(r.data)}</td>
            <td><code>${escapeHtml(r.cod_art)}</code></td>
            <td class="col-denumire">${escapeHtml(r.nume_art || '')}</td>
            <td class="nr" data-sv="${Number(r.cant_magazin)}">${fmtNr(r.cant_magazin, 2)}</td>
            <td class="nr" data-sv="${Number(r.cant_backoffice)}">${fmtNr(r.cant_backoffice, 2)}</td>
            <td class="mic">${escapeHtml(VS_BON[r.fel] || r.fel)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>` : '<p class="mesaj">Toate bonurile se potrivesc.</p>'}

    <h3>3. Alte documente care nu se potrivesc${g ? ' — ' + nume(g) : ''} (${fmtInt(alte.length)})</h3>
    ${alte.length ? `
    <div class="filtre-vs"><button type="button" id="vs-descarca-alt" class="btn-mic">Descarcă lista</button></div>
    <div class="tabel-wrap">
      <table class="sort-client">
        <thead><tr>
          <th class="sort-sk" data-sk-type="text">Magazin</th>
          <th class="sort-sk" data-sk-type="text">Dată</th>
          <th class="sort-sk" data-sk-type="text">Document</th>
          <th class="sort-sk" data-sk-type="text">Nr.</th>
          <th class="sort-sk" data-sk-type="text">Partener</th>
          <th class="sort-sk" data-sk-type="text">Cod</th>
          <th class="nr sort-sk" data-sk-type="nr">Intrări</th>
          <th class="nr sort-sk" data-sk-type="nr">Ieşiri</th>
          <th class="sort-sk" data-sk-type="text">Unde apare</th>
        </tr></thead>
        <tbody>${alte.map(r => `
          <tr class="clickabil" data-cod="${escapeHtml(r.cod_art)}">
            <td data-sv="${nume(r.cod_depozit)}">${nume(r.cod_depozit)}</td>
            <td data-sv="${escapeHtml(r.data || '')}">${fmtData(r.data)}</td>
            <td>${escapeHtml(r.tip_doc || '')}</td>
            <td>${escapeHtml(r.nr_intern || '')}</td>
            <td>${escapeHtml(r.partener || '')}</td>
            <td><code>${escapeHtml(r.cod_art)}</code></td>
            <td class="nr" data-sv="${Number(r.intrari)}">${fmtNr(r.intrari, 2)}</td>
            <td class="nr" data-sv="${Number(r.iesiri)}">${fmtNr(r.iesiri, 2)}</td>
            <td class="mic">${r.parte === 'magazin' ? 'numai în magazin' : 'numai în backoffice'}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>` : '<p class="mesaj">Niciun alt document nepotrivit.</p>'}
    <p class="vs-nota">Compensările lui Lucian: ${fmtInt(suma('compensari'))} rânduri, net ${fmtNr(suma('compensari_net'), 2)} buc — nu sunt diferenţe.</p>
  `;

  // PAS 6 C: aceiaşi ascultători şi după întoarcerea din fişă (HTML-ul se repune din cache)
  const reInit = () => {
    leaga();
    // bifa „numai cele roşii": după repunere, starea se ia din clasa listei
    const lista = document.getElementById('vs-lista-drum');
    const bifa = document.getElementById('vs-rosii');
    if (lista && bifa) { numaiRosii = lista.classList.contains('vs-numai-rosii'); bifa.checked = numaiRosii; }
    const fis = parte => 'magazin-vs-depozit-' + parte + '-' + luna.slice(0, 7) + (g ? '-' + gestiuneNume(g) : '');
    document.getElementById('vs-rosii').addEventListener('change', e => {
      numaiRosii = e.target.checked;
      document.getElementById('vs-lista-drum').classList.toggle('vs-numai-rosii', numaiRosii);
      document.getElementById('vs-nr-drum').textContent = fmtInt(numaiRosii ? drum.filter(r => r.intarziat).length : drum.length);
    });
    document.getElementById('vs-descarca-drum').addEventListener('click', () => {
      descarcaCsv(fis('pe-drum') + (numaiRosii ? '-rosii' : ''), [
        { titlu: 'Magazin',            val: r => gestiuneNumeFull(r.cod_depozit) },
        { titlu: 'Document de plecare', val: r => r.nr_doc || '' },
        { titlu: 'Plecat la',          val: r => plecatLa(r) },
        { titlu: 'Zile',               val: r => zileTxt(r) },
        { titlu: 'Cod',                val: 'cod_art' },
        { titlu: 'Cod de bare',        val: 'cod_bare' },
        { titlu: 'Denumire',           val: 'nume_art' },
        { titlu: 'Pe drum (buc)',      val: r => Number(r.dif) },
        { titlu: 'Cost (de acum)',     val: r => r.cost == null ? null : Number(r.cost) },
        { titlu: 'Valoare',            val: r => r.valoare == null ? null : Number(r.valoare) },
        { titlu: 'Roşu',               val: r => r.intarziat ? 'da' : '' },
      ], numaiRosii ? drum.filter(r => r.intarziat) : drum);
    });
    document.getElementById('vs-descarca-dif')?.addEventListener('click', () => {
      descarcaCsv(fis('diferente-transferuri'), [
        { titlu: 'Magazin',    val: r => gestiuneNumeFull(r.cod_depozit) },
        { titlu: 'Sens',       val: r => r.sens === 'retur' ? 'retur' : 'spre magazin' },
        { titlu: 'Document',   val: r => r.nr_doc || '' },
        { titlu: 'Dată',       val: r => fmtData(r.data_primire || r.data_plecare) },
        { titlu: 'Cod',        val: 'cod_art' },
        { titlu: 'Denumire',   val: 'nume_art' },
        { titlu: 'Plecat',     val: r => Number(r.cant_trimisa) },
        { titlu: 'Primit',     val: r => Number(r.cant_primita) },
        { titlu: 'Diferenţă',  val: r => Number(r.dif) },
        { titlu: 'Ce fel',     val: r => fel(r.fel) },
        { titlu: 'Detaliu',    val: r => r.detaliu || '' },
      ], difTr);
    });
    document.getElementById('vs-descarca-bon')?.addEventListener('click', () => {
      descarcaCsv(fis('bonuri'), [
        { titlu: 'Magazin',           val: r => gestiuneNumeFull(r.cod_depozit) },
        { titlu: 'Nr. bon',           val: 'nr_bon' },
        { titlu: 'Dată',              val: r => fmtData(r.data) },
        { titlu: 'Cod',               val: 'cod_art' },
        { titlu: 'Denumire',          val: 'nume_art' },
        { titlu: 'Cantitate magazin', val: r => Number(r.cant_magazin) },
        { titlu: 'Cantitate birou',   val: r => Number(r.cant_backoffice) },
        { titlu: 'Ce fel',            val: r => VS_BON[r.fel] || r.fel },
      ], bonuri);
    });
    document.getElementById('vs-descarca-alt')?.addEventListener('click', () => {
      descarcaCsv(fis('alte-documente'), [
        { titlu: 'Magazin',    val: r => gestiuneNumeFull(r.cod_depozit) },
        { titlu: 'Dată',       val: r => fmtData(r.data) },
        { titlu: 'Document',   val: 'tip_doc' },
        { titlu: 'Nr.',        val: 'nr_intern' },
        { titlu: 'Partener',   val: 'partener' },
        { titlu: 'Cod',        val: 'cod_art' },
        { titlu: 'Intrări',    val: r => Number(r.intrari) },
        { titlu: 'Ieşiri',     val: r => Number(r.iesiri) },
        { titlu: 'Unde apare', val: r => r.parte === 'magazin' ? 'numai în magazin' : 'numai în backoffice' },
      ], alte);
    });
    activeazaFisaLink();
    initSortClient();
  };
  reInit();
  stareListe.reInitLista = reInit;
}

// ============================================================================
// PAGINA 6 — STOC (fostă „Căutare produse"; PAS 4: 5 schimbări + comutator Pe gestiuni/Pe produs)
// ============================================================================

const VEDERI_STOC = [
  { val: '',               txt: '— tot —' },
  { val: 'stagn',          txt: 'Stagnează (stoc, fără vânzare 8 săpt.)' },
  { val: 'lipsa',          txt: 'Lipsă' },
  { val: 'termin',         txt: 'Pe terminate' },
  { val: 'negativ',        txt: 'Stoc negativ (marfă de rulaj)' },
  { val: 'neg-toate',      txt: 'Stoc negativ (toate)' },
  { val: 'sub-cost',       txt: 'Preţ sub preţul ultimei facturi' },
  { val: 'sub-cost-mediu', txt: 'Preţ sub costul mediu' },
  { val: 'fara-bar',       txt: 'Fără cod de bare' },
  { val: 'fara-fam',       txt: 'Fără familie' },
];

// Aplica filtrele „Stoc" pe un query de ar_pozitii (vedere „Pe gestiuni")
function aplicaFiltreStocPoz(q, filtre) {
  if (filtre.g)   q = q.eq('cod_depozit', filtre.g);
  if (filtre.f) {
    if (filtre.f === '(fără furnizor)') q = q.or('furnizor.is.null,furnizor.eq.');
    else                                q = q.eq('furnizor', filtre.f);
  }
  if (filtre.fam) q = q.eq('cod_familie', filtre.fam);
  if (filtre.gr) {
    if (filtre.gr === '(none)') q = q.or('cod_familie.is.null,cod_familie.eq.');
    else                         q = q.like('cod_familie', filtre.gr + '%');
  }
  if (filtre.q) {
    const t = filtre.q.trim();
    q = q.or(`cod_art.ilike.%${t}%,nume_art.ilike.%${t}%,cod_bare.ilike.%${t}%`);
  }
  // Vedere (probleme)
  switch (filtre.v) {
    case 'stagn':          q = q.eq('stagneaza', true); break;
    case 'lipsa':          q = q.eq('stare', 'lipsa'); break;
    case 'termin':         q = q.eq('stare', 'pe terminate'); break;
    case 'negativ':        q = q.eq('stare', 'stoc negativ – de verificat'); break;
    case 'neg-toate':      q = q.lt('stoc', 0); break;
    case 'sub-cost':       q = q.eq('stoc_sub_cost', true); break;
    case 'sub-cost-mediu': q = q.eq('pret_sub_cost_mediu', true); break;
    case 'fara-bar':       q = q.or('cod_bare.is.null,cod_bare.eq.'); break;
    case 'fara-fam':       q = q.or('cod_familie.is.null,cod_familie.eq.'); break;
  }
  // Selector stoc
  const st = filtre.st || 'in';
  if      (st === 'in')   q = q.gt('stoc', 0);
  else if (st === 'fara') q = q.eq('stoc', 0);
  // 'toate' → fara conditie
  return q;
}

// Aplica filtrele „Stoc" pe un query de ar_produse (vedere „Pe produs")
function aplicaFiltreStocProd(q, filtre) {
  if (filtre.g) {
    // „are stoc in gestiunea X" — exprimat ca stoc_<g> > 0
    const col = 'stoc_' + filtre.g;
    q = q.gt(col, 0);
  }
  if (filtre.f) {
    if (filtre.f === '(fără furnizor)') q = q.or('furnizor.is.null,furnizor.eq.');
    else                                q = q.eq('furnizor', filtre.f);
  }
  if (filtre.fam) q = q.eq('cod_familie', filtre.fam);
  if (filtre.gr) {
    if (filtre.gr === '(none)') q = q.or('cod_familie.is.null,cod_familie.eq.');
    else                         q = q.like('cod_familie', filtre.gr + '%');
  }
  if (filtre.q) {
    const t = filtre.q.trim();
    q = q.or(`cod_art.ilike.%${t}%,nume_art.ilike.%${t}%,cod_bare.ilike.%${t}%`);
  }
  // Vedere (probleme)
  switch (filtre.v) {
    case 'stagn':          q = q.eq('stagneaza_prod', true); break;
    case 'lipsa':          q = q.eq('are_lipsa', true); break;
    case 'termin':         q = q.eq('are_termin', true); break;
    case 'negativ':        q = q.eq('are_neg_rulaj', true); break;
    case 'neg-toate':      q = q.eq('are_neg_toate', true); break;
    case 'sub-cost':       q = q.eq('are_sub_cost', true); break;
    case 'sub-cost-mediu': q = q.eq('are_sub_cost_mediu', true); break;
    case 'fara-bar':       q = q.or('cod_bare.is.null,cod_bare.eq.'); break;
    case 'fara-fam':       q = q.or('cod_familie.is.null,cod_familie.eq.'); break;
  }
  // PAS 5 E: Selector stoc pe produs — „in stoc" = stoc pozitiv in CEL PUTIN o gestiune sau marfa pe drum.
  const st = filtre.st || 'in';
  if      (st === 'in')   q = q.or('are_stoc_poz.eq.true,pe_drum.gt.0');
  else if (st === 'fara') q = q.eq('are_stoc_poz', false).eq('pe_drum', 0);
  // 'toate' → fara conditie
  return q;
}

async function pagStoc(filtre) {
  const mod = filtre.mod || 'pe-gestiuni';

  // Listele complete pentru dropdown-uri (nu doar stagneaza, ca pe alte pagini)
  const [furnRes, famRes] = await Promise.all([
    stare.client.rpc('ar_lista_furnizori'),
    stare.client.rpc('ar_lista_familii'),
  ]);
  const furnizori = (furnRes.data || []).map(x => x.furnizor).filter(x => x !== '(fără furnizor)').sort((a,b) => a.localeCompare(b, 'ro'));
  const familii = (famRes.data || []).map(x => ({ cod: x.cod_familie, nume: x.nume_familie || '' }));

  construiesteFiltreHTML(filtre, {
    gestiune: 'all',
    furnizor: true, extraFurnizor: true,
    familie: true,
    grupa: true, extraGrupa: true,
    cautare: true, descarca: true,
    vedere: VEDERI_STOC, vedereDefault: '',
    stoc: [
      { val: 'in',    txt: 'În stoc' },
      { val: 'fara',  txt: 'Fără stoc' },
      { val: 'toate', txt: 'Toate' },
    ],
    stocDefault: 'in',
    mod: [
      { val: 'pe-gestiuni', txt: 'Pe gestiuni' },
      { val: 'pe-produs',   txt: 'Pe produs' },
    ],
    modDefault: 'pe-gestiuni',
  }, { furnizori, familii });

  // Total selectie (sus) — RPC in paralel cu lista
  const paramsTotal = {
    p_g:   filtre.g   || null,
    p_f:   filtre.f   || null,
    p_fam: filtre.fam || null,
    p_gr:  filtre.gr  || null,
    p_q:   filtre.q   || null,
    p_v:   filtre.v   || null,
    p_st:  filtre.st  || 'in',
  };
  const totalRpc = mod === 'pe-produs' ? 'ar_stoc_total_prod' : 'ar_stoc_total_poz';
  const totalPromise = stare.client.rpc(totalRpc, paramsTotal);

  if (mod === 'pe-produs') {
    await pagStocPeProdus(filtre, totalPromise);
  } else {
    await pagStocPeGestiuni(filtre, totalPromise);
  }
}

function renderTotalSelectieHTML(t, modProd) {
  if (!t) t = {};
  const nrPoz  = Number(t.nr_pozitii || 0);
  const nrProd = Number(t.nr_produse || 0);
  const buc    = Number(t.bucati || 0);
  const vc     = Number(t.valoare_cost || 0);
  // PAS 5 A: două valori la preţ vz — magazine CU TVA + depozite FĂRĂ TVA.
  const vpMag  = Number(t.valoare_pret_mag_cu_tva   || 0);
  const vpDep  = Number(t.valoare_pret_dep_fara_tva || 0);
  const etLinie = modProd
    ? `<strong>${fmtInt(nrProd)}</strong> produse`
    : `<strong>${fmtInt(nrPoz)}</strong> poziţii &nbsp;·&nbsp; <strong>${fmtInt(nrProd)}</strong> produse diferite`;
  return `
    <div class="cartele" style="grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); margin-bottom: 12px;">
      <div class="cartela"><div class="eticheta">Selecţie</div><div class="valoare" style="font-size:16px;">${etLinie}</div></div>
      <div class="cartela"><div class="eticheta">Bucăţi</div><div class="valoare">${fmtNr(buc, 2)}</div></div>
      <div class="cartela"><div class="eticheta">Valoare la cost</div><div class="valoare">${fmtBani(vc)} ${etichetaTva(false)}</div></div>
      <div class="cartela"><div class="eticheta">Preţ vz – magazine</div><div class="valoare">${fmtBani(vpMag)} ${etichetaTva(true)}</div></div>
      <div class="cartela"><div class="eticheta">Preţ vz – depozite</div><div class="valoare">${fmtBani(vpDep)} ${etichetaTva(false)}</div></div>
    </div>
    ${!modProd ? '<p class="mic" style="color:var(--text-dim);margin:4px 0 12px;">O poziţie = un produs într-o gestiune.</p>' : ''}`;
}

// ============================================================================
// Stoc — vederea „Pe gestiuni"
// ============================================================================

async function pagStocPeGestiuni(filtre, totalPromise) {
  const pag = Number(filtre.pag) || 1;
  const implicitSort = { col: 'valoare_cost', dir: 'desc' };
  const constr = () => {
    let q = stare.client.from('ar_pozitii').select('*', { count: 'exact' }).eq('e_marfa', true);
    q = aplicaFiltreStocPoz(q, filtre);
    return aplicaSortare(q, filtre, implicitSort);
  };
  const [listaRes, totalRes] = await Promise.all([ fetchPagina(constr, pag), totalPromise ]);
  const { randuri, total, from, to } = listaRes;
  const t = (totalRes.data && totalRes.data[0]) || {};

  document.getElementById('continut').innerHTML = `
    <h2 class="titlu-pagina">Stoc</h2>
    ${renderTotalSelectieHTML(t, false)}
    ${renderPaginareHTML(from, to, total, pag)}
    <div class="tabel-wrap tabel-cu-sticky">
      <table>
        <thead><tr>
          ${thSort('cod_depozit', 'Gestiune', '', filtre, implicitSort)}
          ${thSort('cod_art', 'Cod', '', filtre, implicitSort)}
          ${thSortHtml('cod_bare', escapeHtml('Cod de bare'), 'col-cod-bare', filtre, implicitSort)}
          ${thSort('nume_art', 'Denumire', 'col-denumire', filtre, implicitSort)}
          ${thSort('furnizor', 'Furnizor', 'col-furnizor', filtre, implicitSort)}
          ${thSort('cod_familie', 'Familie', '', filtre, implicitSort)}
          ${thSort('stoc', 'Stoc', 'nr', filtre, implicitSort)}
          ${thSort('pe_drum', 'Pe drum', 'nr', filtre, implicitSort)}
          ${thSortHtml('valoare_cost', capTva('Val. cost', false), 'nr', filtre, implicitSort)}
          ${thSortHtml('pret_achizitie', capTva('Preţ achiziţie', false), 'nr', filtre, implicitSort)}
          ${thSortHtml('pret_lista', capPretVz('Preţ vânzare', filtre, randuri, 'mix-pos'), 'nr', filtre, implicitSort)}
          ${thSort('adaos', 'Adaos', 'nr', filtre, implicitSort)}
          ${thSort('stare', 'Stare', '', filtre, implicitSort)}
        </tr></thead>
        <tbody>
        ${(() => { const tvaPg = tvaScopPagina(filtre, randuri, 'mix-pos'); return randuri.map(r => {
          const tooltip = (r.factura_furnizor || r.factura_data)
            ? ` title="${escapeHtml((r.factura_furnizor || '—') + (r.factura_data ? ', ' + fmtData(r.factura_data) : ''))}"` : '';
          return `
          <tr class="clickabil" data-cod="${escapeHtml(r.cod_art)}">
            <td>${escapeHtml(gestiuneNume(r.cod_depozit))}</td>
            <td><code>${escapeHtml(r.cod_art)}</code></td>
            <td class="col-cod-bare mic">${escapeHtml(r.cod_bare || '')}</td>
            <td class="col-denumire">${escapeHtml(r.nume_art || '')}</td>
            <td class="col-furnizor mic">${escapeHtml(r.furnizor || '')}</td>
            <td class="mic">${escapeHtml(r.cod_familie || '')}</td>
            <td class="nr ${Number(r.stoc) < 0 ? 'neg' : ''}">${fmtNr(r.stoc, 2)}</td>
            <td class="nr">${fmtNr(r.pe_drum, 2)}</td>
            <td class="nr">${fmtBani(r.valoare_cost)}</td>
            <td class="nr"${tooltip}>${r.pret_achizitie ? fmtBani(r.pret_achizitie) : ''}</td>
            <td class="nr">${pretVzHtml(r, tvaPg)}</td>
            <td class="nr">${r.adaos != null ? fmtProc(r.adaos) : ''}</td>
            <td>${stareBadge(r.stare)}</td>
          </tr>`;
        }).join(''); })()}
        </tbody>
      </table>
    </div>
    <p class="mic" style="color:var(--text-dim);margin-top:6px;">Adaosul este calculat pe valori fără TVA.</p>
    ${renderPaginareHTML(from, to, total, pag)}
  `;
  const reInit = () => {
    activeazaFisaLink();
    activeazaPaginare();
    activeazaSortare(filtre, implicitSort);
    const btn = document.getElementById('btn-descarca');
    if (btn) btn.addEventListener('click', () => descarcaCuBucla('stoc-pe-gestiuni', [
      { titlu: 'Gestiune',    val: r => gestiuneNumeFull(r.cod_depozit) },
      { titlu: 'Cod',         val: 'cod_art' },
      { titlu: 'Cod de bare', val: 'cod_bare' },
      { titlu: 'Denumire',    val: 'nume_art' },
      { titlu: 'Furnizor',    val: 'furnizor' },
      { titlu: 'Familie',     val: 'cod_familie' },
      { titlu: 'Stoc',        val: 'stoc' },
      { titlu: 'Pe drum',     val: 'pe_drum' },
      { titlu: 'Valoare cost', val: 'valoare_cost' },
      { titlu: 'Preţ achiziţie', val: 'pret_achizitie' },
      { titlu: 'Furnizor factură', val: 'factura_furnizor' },
      { titlu: 'Data factură', val: r => fmtData(r.factura_data) },
      { titlu: 'Preţ vânzare', val: pretVzVal },
      { titlu: 'TVA',          val: pretVzTva },
      { titlu: 'Adaos',       val: 'adaos' },
      { titlu: 'Stare',       val: r => STARE_DISPLAY[r.stare] || r.stare || '' },
    ], constr, total));
  };
  reInit();
  stareListe.reInitLista = reInit;
}

// ============================================================================
// Stoc — vederea „Pe produs"
// ============================================================================

const GEST_PE_PRODUS = [
  { cod: '70', col: 'stoc_70', nume: 'Depozit Papetărie' },
  { cod: '10', col: 'stoc_10', nume: 'Depozit IT' },
  { cod: '40', col: 'stoc_40', nume: 'Showroom' },
  { cod: '3',  col: 'stoc_3',  nume: 'Tomis 3' },
  { cod: '16', col: 'stoc_16', nume: 'Medgidia' },
  { cod: '64', col: 'stoc_64', nume: 'Năvodari' },
  { cod: '32', col: 'stoc_32', nume: 'Babadag' },
  { cod: '21', col: 'stoc_21', nume: 'Poarta 6' },
  { cod: '12', col: 'stoc_12', nume: 'Marvimex' },
];

async function pagStocPeProdus(filtre, totalPromise) {
  const pag = Number(filtre.pag) || 1;
  const implicitSort = { col: 'valoare_cost', dir: 'desc' };
  const constr = () => {
    let q = stare.client.from('ar_produse').select('*', { count: 'exact' }).eq('e_marfa', true);
    q = aplicaFiltreStocProd(q, filtre);
    return aplicaSortare(q, filtre, implicitSort);
  };
  const [listaRes, totalRes] = await Promise.all([ fetchPagina(constr, pag), totalPromise ]);
  const { randuri, total, from, to } = listaRes;
  const t = (totalRes.data && totalRes.data[0]) || {};

  const celStoc = (n, extraCls) => {
    const v = Number(n || 0);
    const cls = 'nr' + (extraCls ? ' ' + extraCls : '') + (v < 0 ? ' neg' : '');
    const txt = v === 0 ? '' : fmtNr(v, 2);
    return `<td class="${cls}">${txt}</td>`;
  };

  document.getElementById('continut').innerHTML = `
    <h2 class="titlu-pagina">Stoc</h2>
    ${renderTotalSelectieHTML(t, true)}
    ${renderPaginareHTML(from, to, total, pag)}
    <div class="tabel-wrap tabel-cu-sticky tabel-pe-produs">
      <table>
        <thead><tr>
          ${thSort('cod_art',       'Cod',             '', filtre, implicitSort)}
          ${thSort('cod_bare',      'Cod de bare',     'col-cod-bare', filtre, implicitSort)}
          ${thSort('nume_art',      'Denumire',        'col-denumire', filtre, implicitSort)}
          ${thSort('cod_familie',   'Familie',         'col-opt', filtre, implicitSort)}
          ${thSort('furnizor',      'Furnizor',        'col-opt', filtre, implicitSort)}
          ${thSortHtml('pret_achizitie',       capTva('Preţ achiziţie', false),      'nr col-opt', filtre, implicitSort)}
          ${thSortHtml('pret_lista',           capTva('Preţ vz magazin', true),      'nr', filtre, implicitSort)}
          ${thSortHtml('pret_lista_fara_tva',  capTva('Preţ vz depozit', false),     'nr', filtre, implicitSort)}
          ${thSort('adaos',         'Adaos',           'nr col-opt', filtre, implicitSort)}
          ${GEST_PE_PRODUS.map(g => thSort(g.col, g.nume, 'nr col-opt', filtre, implicitSort)).join('')}
          ${thSort('pe_drum',       'Pe drum',         'nr col-opt', filtre, implicitSort)}
          ${thSort('stoc_total',    'Total stoc',      'nr', filtre, implicitSort)}
          ${thSortHtml('valoare_cost',  capTva('Valoare cost', false),  'nr col-opt', filtre, implicitSort)}
        </tr></thead>
        <tbody>
        ${randuri.map(r => {
          const tooltip = (r.factura_furnizor || r.factura_data)
            ? ` title="${escapeHtml((r.factura_furnizor || '—') + (r.factura_data ? ', ' + fmtData(r.factura_data) : ''))}"` : '';
          return `
          <tr class="clickabil" data-cod="${escapeHtml(r.cod_art)}">
            <td><code>${escapeHtml(r.cod_art)}</code></td>
            <td class="col-cod-bare mic">${escapeHtml(r.cod_bare || '')}</td>
            <td class="col-denumire">${escapeHtml(r.nume_art || '')}</td>
            <td class="col-opt mic">${escapeHtml(r.cod_familie || '')}</td>
            <td class="col-opt mic">${escapeHtml(r.furnizor || '')}</td>
            <td class="nr col-opt"${tooltip}>${r.pret_achizitie ? fmtBani(r.pret_achizitie) : ''}</td>
            <td class="nr">${r.pret_lista ? fmtBani(r.pret_lista) : ''}</td>
            <td class="nr">${r.pret_lista_fara_tva ? fmtBani(r.pret_lista_fara_tva) : ''}</td>
            <td class="nr col-opt">${r.adaos != null ? fmtProc(r.adaos) : ''}</td>
            ${GEST_PE_PRODUS.map(g => celStoc(r[g.col], 'col-opt')).join('')}
            <td class="nr col-opt">${Number(r.pe_drum || 0) === 0 ? '' : fmtNr(r.pe_drum, 2)}</td>
            <td class="nr ${Number(r.stoc_total) < 0 ? 'neg' : ''}">${fmtNr(r.stoc_total, 2)}</td>
            <td class="nr col-opt">${fmtBani(r.valoare_cost)}</td>
          </tr>`;
        }).join('')}
        </tbody>
      </table>
    </div>
    <p class="mic" style="color:var(--text-dim);margin-top:6px;">Adaosul este calculat pe valori fără TVA. Preţul de raft la depozite este fără TVA (nu avem listă de preţuri en gros).</p>
    ${renderPaginareHTML(from, to, total, pag)}
  `;
  const reInit = () => {
    activeazaFisaLink();
    activeazaPaginare();
    activeazaSortare(filtre, implicitSort);
    const btn = document.getElementById('btn-descarca');
    if (btn) btn.addEventListener('click', () => descarcaCuBucla('stoc-pe-produs', [
      { titlu: 'Cod',          val: 'cod_art' },
      { titlu: 'Cod de bare',  val: 'cod_bare' },
      { titlu: 'Denumire',     val: 'nume_art' },
      { titlu: 'Familie',      val: 'cod_familie' },
      { titlu: 'Furnizor',     val: 'furnizor' },
      { titlu: 'Preţ achiziţie (fără TVA)', val: 'pret_achizitie' },
      { titlu: 'Furnizor factură', val: 'factura_furnizor' },
      { titlu: 'Data factură', val: r => fmtData(r.factura_data) },
      { titlu: 'Preţ vz magazin (cu TVA)',  val: 'pret_lista' },
      { titlu: 'Preţ vz depozit (fără TVA)', val: 'pret_lista_fara_tva' },
      { titlu: 'Adaos',        val: 'adaos' },
      ...GEST_PE_PRODUS.map(g => ({ titlu: g.nume, val: g.col })),
      { titlu: 'Pe drum',      val: 'pe_drum' },
      { titlu: 'Total stoc',   val: 'stoc_total' },
      { titlu: 'Valoare cost (fără TVA)', val: 'valoare_cost' },
      { titlu: 'Valoare preţ – magazine (cu TVA)',  val: 'valoare_pret_mag_cu_tva' },
      { titlu: 'Valoare preţ – depozite (fără TVA)', val: 'valoare_pret_dep_fara_tva' },
    ], constr, total));
  };
  reInit();
  stareListe.reInitLista = reInit;
}

// ============================================================================
// PAGINA 7 — FIŞA PRODUSULUI
// ============================================================================

async function pagFisa(cod) {
  if (!cod) {
    document.getElementById('continut').innerHTML = '<div class="mesaj">Alege un produs din listă.</div>';
    return;
  }
  const { data: pozitii } = await stare.client.from('ar_pozitii').select('*').eq('cod_art', cod);
  if (!pozitii || pozitii.length === 0) {
    document.getElementById('continut').innerHTML = '<div class="mesaj">Produsul nu există.</div>';
    return;
  }
  const p0 = pozitii[0];
  const { data: istoric } = await stare.client.from('ar_vanzari_sapt').select('*')
    .eq('cod_art', cod).order('prima_zi', { ascending: false }).limit(20);

  const stocTotal   = pozitii.reduce((s,p) => s + Number(p.stoc || 0), 0);
  const peDrumTotal = pozitii.reduce((s,p) => s + Number(p.pe_drum || 0), 0);

  document.getElementById('continut').innerHTML = `
    <div class="fisa-antet">
      <h2>${escapeHtml(p0.nume_art || cod)}</h2>
      <div class="meta">
        Cod: <code>${escapeHtml(cod)}</code> &nbsp;·&nbsp;
        Cod de bare: <code>${escapeHtml(p0.cod_bare || '—')}</code> &nbsp;·&nbsp;
        Familie: <code>${escapeHtml(p0.cod_familie || '—')}</code> &nbsp;·&nbsp;
        Grupă: ${escapeHtml(p0.grupa_nume || '—')} &nbsp;·&nbsp;
        Furnizor: <strong>${escapeHtml(p0.furnizor || '—')}</strong>
      </div>
      <div class="meta" style="margin-top:8px;">
        Stoc total: <strong>${fmtNr(stocTotal, 2)}</strong> &nbsp;·&nbsp;
        Pe drum: <strong>${fmtNr(peDrumTotal, 2)}</strong> &nbsp;·&nbsp;
        Cost mediu: ${p0.cost_mediu ? fmtBani(p0.cost_mediu) : '—'} ${etichetaTva(false)} &nbsp;·&nbsp;
        Preţ vz magazin: ${p0.pret_lista ? fmtBani(p0.pret_lista) : '—'} ${etichetaTva(true)} &nbsp;·&nbsp;
        Preţ vz depozit: ${p0.pret_lista_fara_tva ? fmtBani(p0.pret_lista_fara_tva) : '—'} ${etichetaTva(false)} &nbsp;·&nbsp;
        Preţ achiziţie: ${p0.pret_achizitie ? fmtBani(p0.pret_achizitie) : '—'} ${etichetaTva(false)}
        ${p0.factura_furnizor ? ' (de la ' + escapeHtml(p0.factura_furnizor) + ', ' + fmtData(p0.factura_data) + ')' : ''}
        &nbsp;·&nbsp; Adaos: ${p0.adaos != null ? fmtProc(p0.adaos) : '—'} <small class="eticheta-tva">pe valori fără TVA</small>
      </div>
    </div>

    <h3>Stoc pe gestiune</h3>
    <div class="tabel-wrap tabel-compact">
      <table class="sort-client">
        <thead><tr>
          <th class="sort-sk" data-sk-type="text">Gestiune</th>
          <th class="nr sort-sk" data-sk-type="nr">Stoc</th>
          <th class="nr sort-sk" data-sk-type="nr">Pe drum</th>
          <th class="nr sort-sk" data-sk-type="nr">Val. cost<br>${etichetaTva(false)}</th>
          <th class="nr sort-sk" data-sk-type="nr">Vânz. 8 săpt. (bon)</th>
          <th class="nr sort-sk" data-sk-type="nr">Săpt. act.</th>
          <th class="nr sort-sk" data-sk-type="nr">Acoperire</th>
          <th class="sort-sk" data-sk-type="text">Stare</th>
          <th class="sort-sk" data-sk-type="text">Sursă</th>
          <th class="mic sort-sk" data-sk-type="text">Ult. factură</th>
          <th class="mic sort-sk" data-sk-type="text">Ult. intrare</th>
          <th class="mic sort-sk" data-sk-type="text">Ult. vz. gest.</th>
          <th class="mic sort-sk" data-sk-type="text">Ult. vz. firmă</th>
        </tr></thead>
        <tbody>${pozitii
          .sort((a,b) => GESTIUNI.findIndex(g => g.cod === a.cod_depozit) - GESTIUNI.findIndex(g => g.cod === b.cod_depozit))
          .map(p => {
            const bon = Number(p.v_s1||0)+Number(p.v_s2||0)+Number(p.v_s3||0)+Number(p.v_s4||0)
                      +Number(p.v_s5||0)+Number(p.v_s6||0)+Number(p.v_s7||0)+Number(p.v_s8||0);
            const titleFactura = p.factura_furnizor
              ? ` title="${escapeHtml(p.factura_furnizor)}"` : '';
            return `
            <tr>
              <td data-sv="${escapeHtml(gestiuneNumeFull(p.cod_depozit))}">${escapeHtml(gestiuneNumeFull(p.cod_depozit))}</td>
              <td class="nr" data-sv="${Number(p.stoc||0)}">${fmtNr(p.stoc, 2)}</td>
              <td class="nr" data-sv="${Number(p.pe_drum||0)}">${fmtNr(p.pe_drum, 2)}</td>
              <td class="nr" data-sv="${Number(p.valoare_cost||0)}">${fmtBani(p.valoare_cost)}</td>
              <td class="nr" data-sv="${bon}">${fmtNr(bon, 2)}</td>
              <td class="nr" data-sv="${Number(p.nr_sapt_vz||0)}">${fmtInt(p.nr_sapt_vz)}</td>
              <td class="nr" data-sv="${p.acoperire != null ? Number(p.acoperire) : 999999}">${p.acoperire != null ? fmtNr(p.acoperire, 1) : ''}</td>
              <td data-sv="${escapeHtml(p.stare || '')}">${stareBadge(p.stare)}</td>
              <td class="mic" data-sv="${escapeHtml(p.sursa || '')}">${escapeHtml(p.sursa || '')}</td>
              <td class="mic" data-sv="${p.factura_data || ''}"${titleFactura}>${fmtDataScurta(p.factura_data)}</td>
              <td class="mic" data-sv="${p.ultima_intrare || ''}">${p.ultima_intrare ? fmtDataScurta(p.ultima_intrare) : FARA_INTRARE}</td>
              <td class="mic" data-sv="${p.ultima_vz_gestiune || ''}">${p.ultima_vz_gestiune ? fmtDataScurta(p.ultima_vz_gestiune) : FARA_VANZARE}</td>
              <td class="mic" data-sv="${p.ultima_vz_firma || ''}">${p.ultima_vz_firma ? fmtDataScurta(p.ultima_vz_firma) : FARA_VANZARE}</td>
            </tr>`;
        }).join('')}
        </tbody>
      </table>
    </div>

    <h3>Vânzări pe săptămână (toate gestiunile, ultimele 20)</h3>
    <div class="tabel-wrap">
      <table class="sort-client">
        <thead><tr>
          <th class="sort-sk" data-sk-type="text">Săpt.</th>
          <th class="sort-sk" data-sk-type="text">Gestiune</th>
          <th class="nr sort-sk" data-sk-type="nr">Bon</th>
          <th class="nr sort-sk" data-sk-type="nr">Factură</th>
          <th class="nr sort-sk" data-sk-type="nr">Aviz</th>
          <th class="nr sort-sk" data-sk-type="nr">Val. cost<br>${etichetaTva(false)}</th>
        </tr></thead>
        <tbody>${(istoric || []).map(v => `
          <tr>
            <td class="mic" data-sv="${v.prima_zi || ''}">${fmtData(v.prima_zi)}</td>
            <td data-sv="${escapeHtml(gestiuneNume(v.cod_depozit))}">${escapeHtml(gestiuneNume(v.cod_depozit))}</td>
            <td class="nr" data-sv="${Number(v.cant_bon||0)}">${fmtNr(v.cant_bon, 2)}</td>
            <td class="nr" data-sv="${Number(v.cant_factura||0)}">${fmtNr(v.cant_factura, 2)}</td>
            <td class="nr" data-sv="${Number(v.cant_aviz||0)}">${fmtNr(v.cant_aviz, 2)}</td>
            <td class="nr" data-sv="${Number(v.valoare_cost||0)}">${fmtBani(v.valoare_cost)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
  `;
  initSortClient();
}

function activeazaFisaLink() {
  document.querySelectorAll('tr.clickabil[data-cod]').forEach(tr => {
    tr.addEventListener('click', () => {
      // PAS 6 C: salvăm starea listei înainte de a pleca în fişă, ca întoarcerea
      // prin „Înapoi" să repună lista exact unde era (fără re-fetch).
      // Pe lângă scroll-ul ferestrei, salvăm scrollTop/scrollLeft al fiecărui
      // .tabel-wrap (acestea au propriul scroll — max-height + overflow auto;
      // la Stoc – Pe produs e şi scroll orizontal).
      const bar = document.getElementById('filtre-bar');
      const continut = document.getElementById('continut');
      const scrollWraps = [...continut.querySelectorAll('.tabel-wrap')].map(w => ({
        scrollTop: w.scrollTop,
        scrollLeft: w.scrollLeft,
      }));
      stareListe.cache = {
        hash: location.hash,
        continutHtml: continut.innerHTML,
        filtreBarHtml: bar ? bar.innerHTML : '',
        filtreBarDisplay: bar ? bar.style.display : '',
        scrollY: window.scrollY,
        scrollWraps,
        codPlecare: tr.dataset.cod,
        reInit: stareListe.reInitLista,
        ts: Date.now(),
      };
      location.hash = '#/fisa/' + encodeURIComponent(tr.dataset.cod);
    });
  });
}

// ============================================================================
// PAGINA 8 — ACTIVITATE (doar admin, paginata)
// ============================================================================

async function pagActivitate(filtre) {
  if (stare.utilizator.rol !== 'admin') {
    document.getElementById('continut').innerHTML = '<div class="mesaj danger">Doar administratorul.</div>';
    return;
  }

  const { data: statsUser } = await stare.client.rpc('ar_activitate_utilizatori');

  const pag = Number(filtre.pag) || 1;
  const implicitSort = { col: 'moment', dir: 'desc' };
  const constr = () => aplicaSortare(
      stare.client.from('ar_activitate').select('*', { count: 'exact' }),
      filtre, implicitSort);
  const { randuri, total, from, to } = await fetchPagina(constr, pag);

  document.getElementById('continut').innerHTML = `
    <h2 class="titlu-pagina">Activitate</h2>

    <h3>Utilizatori</h3>
    <div class="tabel-wrap">
      <table class="sort-client">
        <thead><tr>
          <th class="sort-sk" data-sk-type="text">Nume</th>
          <th class="sort-sk" data-sk-type="text">Email</th>
          <th class="sort-sk" data-sk-type="text">Rol</th>
          <th class="sort-sk" data-sk-type="text">Activ</th>
          <th class="sort-sk" data-sk-type="text">Ultima intrare</th>
          <th class="nr sort-sk" data-sk-type="nr">Zile active (30 zile)</th>
          <th class="nr sort-sk" data-sk-type="nr">Pagini deschise (7 zile)</th>
        </tr></thead>
        <tbody>${(statsUser || []).map(u => `
          <tr>
            <td data-sv="${escapeHtml(u.nume)}">${escapeHtml(u.nume)}</td>
            <td class="mic" data-sv="${escapeHtml(u.email)}">${escapeHtml(u.email)}</td>
            <td data-sv="${u.rol}"><span class="badge ${u.rol==='admin'?'ok':''}">${u.rol}</span></td>
            <td data-sv="${u.activ ? '1' : '0'}">${u.activ ? 'da' : 'nu'}</td>
            <td class="mic" data-sv="${u.ultima_intrare || ''}">${fmtDataOra(u.ultima_intrare)}</td>
            <td class="nr" data-sv="${Number(u.zile_active_30||0)}">${fmtInt(u.zile_active_30)}</td>
            <td class="nr" data-sv="${Number(u.pagini_7||0)}">${fmtInt(u.pagini_7)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>

    <h3>Evenimente</h3>
    ${renderPaginareHTML(from, to, total, pag)}
    <div class="tabel-wrap">
      <table>
        <thead><tr>
          ${thSort('moment', 'Moment', '', filtre, implicitSort)}
          ${thSort('email', 'Utilizator', '', filtre, implicitSort)}
          ${thSort('actiune', 'Ce a făcut', '', filtre, implicitSort)}
        </tr></thead>
        <tbody>${randuri.map(e => `
          <tr>
            <td class="mic">${fmtDataOra(e.moment)}</td>
            <td class="mic">${escapeHtml(e.email)}</td>
            <td>${escapeHtml(descriereActivitate(e))}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
    ${renderPaginareHTML(from, to, total, pag)}
  `;
  activeazaPaginare();
  activeazaSortare(filtre, implicitSort);
  initSortClient();
}

// ============================================================================
// INIT
// ============================================================================

async function init() {
  initClient();

  // un singur ascultător pentru butoanele „? Cum se foloseşte" (merge şi după întoarcerea din fişă)
  document.getElementById('continut').addEventListener('click', ev => {
    const b = ev.target.closest('.btn-ajutor');
    if (b) deschideInstructiuni(b.dataset.ajutor);
  });

  document.getElementById('form-login').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const email = document.getElementById('login-email').value.trim().toLowerCase();
    const parola = document.getElementById('login-parola').value;
    const eroare = document.getElementById('login-eroare');
    eroare.textContent = '';
    const { error } = await stare.client.auth.signInWithPassword({ email, password: parola });
    if (error) { eroare.textContent = 'Autentificare eşuată: ' + error.message; return; }
    await dupaLogin();
  });

  const btnMesaj = document.getElementById('btn-mesaj');
  if (btnMesaj) btnMesaj.addEventListener('click', () => { if (window.MesajeLogica && poateDialog()) deschideMesaj(); });

  document.getElementById('btn-iesire').addEventListener('click', async () => {
    inchideInstructiuni();
    { const d = document.getElementById('fereastra-mesaj');     // revizorul: ciorna nu rămâne pentru omul următor
      if (d) { if (d.open) d.close(); d.querySelector('.mesaj-text').value = ''; d.querySelector('.mesaj-eroare').textContent = '';
        d.querySelector('input[value="problema"]').checked = true; } }
    golesteImaginiMesaje();
    stare.mesajeAscundeInchise = false;
    clearTimeout(stare.mesajCeas);
    stare.mesaje = null;
    puneMesajeSus();
    if (window.ComenziPagina) await window.ComenziPagina.opreste();   // comenzi: salvează ce era nesalvat cu sesiunea omului care pleacă
    stare.dreptComenzi = null;
    await stare.client.auth.signOut();
    stare.utilizator = null;
    document.getElementById('aplicatie').style.display = 'none';
    afisLogin();
  });

  const session = await sessionCheck();
  if (session) {
    await dupaLogin();
  } else {
    afisLogin();
  }
}

window.addEventListener('DOMContentLoaded', init);
