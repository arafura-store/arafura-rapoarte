// ARAFURA — pagina de numărare (INVENTAR, prima versiune — PLAN.md, pasul INS-6; deciziile 149–155, 162–163).
// Numărătorul NU vede stocul scriptic și costul: funcțiile din bază nu le întorc.
// Din 11.12.2026 (PLAN.md INV2, decizia 11, cu aprobarea lui Eugen) vede prețul din lista MAGAZINE, ultimul furnizor,
// datele de intrare / vânzare și unitatea de măsură; produsul găsit numai în istoricul firmei apare galben.
// Toate textele din bază se pun în pagină numai prin textContent (fără innerHTML cu date).
'use strict';

(function () {
  const L = window.InventarLogica;
  const MAGAZINE = {
    '3': 'Tomis 3', '12': 'Marvimex', '16': 'Medgidia', '21': 'Poarta 6', '32': 'Babadag',
    '64': 'Năvodari', '10': 'Depozit IT', '40': 'Showroom', '70': 'Depozit Papetărie',
  };
  const RETRIMITERE_MS = 15000;

  const $ = id => document.getElementById(id);
  const st = {
    client: null,
    email: '',
    laZi: null,
    sesiune: null,          // { id, cod_depozit, categorie, ziua, proba }
    coada: null,
    curent: null,           // produsul de pe ecran
    alegeri: [],            // produsele dintre care se alege
    confirmare: null,       // cantitatea mare care așteaptă al doilea Enter
    ultima: null,           // ultima scanare salvată (pentru „Șterge ultima scanare")
    stergeArmat: false,
    trimite: false,
    timer: null,
    caut: 0,                // numărul căutării în curs (0 = nicio căutare)
    ordine: 0,              // ultima căutare pornită; răspunsurile mai vechi se aruncă
  };

  // ------------------------------------------------------------------ ajutoare
  function nume(cod) { return MAGAZINE[cod] || ('gestiunea ' + cod); }
  function data(d) {
    if (!d) return '—';
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d));
    return m ? m[3] + '.' + m[2] + '.' + m[1] : String(d);
  }
  function ora(t) {
    const d = new Date(t);
    return isNaN(d) ? '' : d.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }
  function buc(x) {
    const n = Number(x);
    return Number.isFinite(n) ? n.toLocaleString('ro-RO', { maximumFractionDigits: 3 }) : '';
  }
  function arata(ecran) {
    for (const id of ['ecran-intrare', 'ecran-sesiuni', 'ecran-scanare']) $(id).hidden = (id !== ecran);
  }
  function banda(text, fel) {
    const b = $('banda');
    if (!text) { b.hidden = true; return; }
    b.textContent = text;
    b.className = 'banda ' + (fel || 'verde');
    b.hidden = false;
  }
  function eRetea(err) {
    if (!err) return false;
    if (err.code) return false;
    return /fetch|network|timeout|timed out|abort|load failed/i.test(String(err.message || err));
  }
  // Refuz SIGUR al bazei (verificările din funcțiile ar_inv_*): rândul nu se mai trimite.
  // Orice altă eroare (rețea, 5xx, timp depășit, sesiune de intrare expirată) e trecătoare: rândul rămâne.
  function eRefuzSigur(err) {
    return !!err && err.code === 'P0001' && /^inventar:/.test(String(err.message || ''));
  }
  function avertizare(text) {
    const el = $('avertizari');
    const p = document.createElement('p');
    p.textContent = new Date().toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' }) + ' — ' + text;
    el.prepend(p);
    el.hidden = false;
  }
  function textEroare(err) {
    const m = String((err && err.message) || err || 'eroare');
    return m.replace(/^inventar:\s*/, '');
  }

  let audio = null;
  function sunet(bun) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = bun ? 1200 : 220;
      o.type = bun ? 'sine' : 'square';
      g.gain.value = 0.08;
      o.connect(g); g.connect(audio.destination);
      o.start();
      o.stop(audio.currentTime + (bun ? 0.08 : 0.45));
    } catch (e) { /* fără sunet */ }
  }

  async function rpc(nume, params) {
    try {
      const q = st.client.rpc(nume, params || {});
      return await (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? q.abortSignal(AbortSignal.timeout(10000)) : q);
    } catch (e) {
      return { data: null, error: { message: String(e && e.message || e), code: '' } };
    }
  }

  // ------------------------------------------------------------------ coada de netrimise
  function cheieCoada() { return 'arafura-inventar-coada:' + st.email; }
  function incarcaCoada() {
    let text = null;
    try { text = localStorage.getItem(cheieCoada()); } catch (e) { /* */ }
    st.coada = L.creeazaCoada(text);
  }
  function salveazaCoada() {
    try { localStorage.setItem(cheieCoada(), st.coada.serializeaza()); } catch (e) { /* */ }
    const n = st.coada.numar();
    const el = $('netrimise');
    el.hidden = n === 0;
    el.textContent = n === 1 ? '1 netrimisă' : n + ' netrimise';
  }

  function pune(rand) {
    st.coada.adauga(rand);
    salveazaCoada();
    deseneazaUltimele(null);
    trimite();
  }

  async function trimite() {
    if (st.trimite || !st.coada || st.coada.numar() === 0) return;
    st.trimite = true;
    let inchisa = 0;
    try {
      let oprit = false;
      // Se reia cât timp mai sunt rânduri noi (puse între timp) și n-a fost o eroare trecătoare.
      while (!oprit && st.coada.numar() > inchisa) {
        const deTrimis = st.coada.deTrimis().slice(inchisa);
        for (const r of deTrimis) {
          const { data: rez, error } = await rpc('ar_inv_salveaza', {
            p_sesiune: r.sesiune, p_id: r.id, p_cod_citit: r.cod_citit, p_cod_art: r.cod_art,
            p_cantitate: r.cantitate, p_fel: r.fel, p_nota: r.nota || null, p_moment: r.moment,
          });
          if (error && eRefuzSigur(error)) {
            st.coada.confirma(r.id); salveazaCoada();
            avertizare('Scanarea pentru ' + (r.nume || r.cod_citit) + ' (' + buc(r.cantitate) + ' buc.) NU s-a luat: ' + textEroare(error));
            sunet(false);
            continue;
          }
          if (error) {
            st.coada.esuat(r.id); salveazaCoada(); oprit = true;
            if (!eRetea(error) && (r.incercari || 0) + 1 === 3) {
              avertizare('Scanările nu pleacă (încercat de 3 ori): ' + textEroare(error) + '. Nu închide pagina; spune-i lui Eugen.');
            }
            break;
          }
          if (rez && rez.stare === 'sesiune inchisa') {
            // Rămâne pe laptop: pleacă singur dacă Eugen redeschide numărarea.
            st.coada.esuat(r.id); salveazaCoada();
            inchisa += 1;
            continue;
          }
          st.coada.confirma(r.id); salveazaCoada();
          if (r.fel === 'corectie') {
            st.ultima = null;
          } else {
            st.ultima = { cod_citit: r.cod_citit, cod_art: r.cod_art, cantitate: r.cantitate,
                          numarat: rez ? rez.numarat : null, nume: r.nume, sesiune: r.sesiune };
          }
          if (st.curent && rez && rez.numarat !== null && rez.numarat !== undefined
              && (st.curent.cod_art || null) === (r.cod_art || null)
              && st.curent.cod_citit_grup === (r.cod_art || r.cod_citit)) {
            st.curent.numarat = Number(rez.numarat);
            scrieNumarat();
          }
        }
        if (inchisa > 0) break;
      }
    } finally {
      st.trimite = false;
    }
    if (inchisa > 0) {
      banda('Numărarea e închisă de Eugen — ' + inchisa + (inchisa === 1 ? ' scanare așteaptă' : ' scanări așteaptă')
            + ' pe laptop până o redeschide. Nu închide pagina.', 'rosu');
      if (!st.anuntInchisa) { sunet(false); st.anuntInchisa = true; }
    } else {
      st.anuntInchisa = false;
    }
    await reimprospateazaUltimele();
  }

  // ------------------------------------------------------------------ intrare / sesiuni
  async function laPornire() {
    const cfg = window.ARAFURA_CONFIG;
    if (!cfg || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY || !window.supabase || !L) {
      document.body.textContent = 'Pagina nu s-a putut încărca (fără internet sau configurare lipsă). Reîncarcă pagina (F5).';
      return;
    }
    st.client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false,
              storageKey: 'arafura-inventar-auth' },
    });
    const { data: { session } } = await st.client.auth.getSession();
    if (session && session.user && session.user.email) {
      st.email = session.user.email.toLowerCase();
      incarcaCoada(); salveazaCoada();
      await incarcaSesiuni();
    } else {
      arata('ecran-intrare');
      $('intrare-email').focus();
    }
  }

  async function intra(ev) {
    ev.preventDefault();
    $('intrare-eroare').textContent = '';
    const email = $('intrare-email').value.trim().toLowerCase();
    const parola = $('intrare-parola').value;
    const { error } = await st.client.auth.signInWithPassword({ email, password: parola });
    $('intrare-parola').value = '';
    if (error) {
      $('intrare-eroare').textContent = eRetea(error) ? 'Fără internet. Încearcă din nou.' : 'E-mail sau parolă greșită.';
      return;
    }
    st.email = email;
    incarcaCoada(); salveazaCoada();
    await incarcaSesiuni();
  }

  async function incarcaSesiuni() {
    arata('ecran-sesiuni');
    $('sesiuni-eroare').textContent = '';
    $('sesiuni-cine').textContent = 'Ai intrat ca ' + st.email + '.';
    const lista = $('sesiuni-lista');
    lista.textContent = 'Se încarcă…';
    const { data: rez, error } = await rpc('ar_inv_sesiunile_mele');
    lista.textContent = '';
    if (error) {
      $('sesiuni-eroare').textContent = eRetea(error)
        ? 'Fără internet. Apasă „Reîncearcă" când revine legătura.'
        : (/numarare/.test(error.message || '')
            ? 'Contul acesta nu este cont de numărare. Vorbește cu Eugen.'
            : textEroare(error));
      return;
    }
    st.laZi = rez.laZi || rez.la_zi || null;
    const ses = rez.sesiuni || [];
    if (ses.length === 0) {
      $('sesiuni-eroare').textContent = 'Niciun inventar deschis acum. După ce Eugen îl deschide, apasă „Reîncearcă".';
      return;
    }
    for (const s of ses) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'buton-sesiune';
      b.textContent = nume(s.cod_depozit) + ' — ' + s.categorie + ' — ' + data(s.ziua) + (s.proba ? ' (probă)' : '');
      b.addEventListener('click', () => incepe(s));
      lista.appendChild(b);
    }
  }

  function incepe(s) {
    st.sesiune = s;
    st.curent = null; st.ultima = null; st.alegeri = [];
    $('bara-titlu').textContent = nume(s.cod_depozit) + ' — ' + s.categorie + (s.proba ? ' (probă)' : '');
    $('bara-detalii').textContent = 'Ziua ' + data(s.ziua) + ' · ' + st.email
      + (st.laZi ? ' · date la zi până la ' + data(st.laZi) : '');
    ascundePanouri();
    banda(null);
    arata('ecran-scanare');
    $('camp-scanare').value = '';
    $('camp-scanare').focus();
    reimprospateazaUltimele();
    trimite();
  }

  async function iesi() {
    if (st.coada && st.coada.numar() > 0) {
      const t = 'Mai sunt ' + st.coada.numar() + ' scanări netrimise. Nu ieși până nu pleacă (verifică internetul).';
      if ($('ecran-scanare').hidden) $('sesiuni-eroare').textContent = t; else banda(t, 'rosu');
      refocus();
      return;
    }
    await st.client.auth.signOut();
    st.email = ''; st.sesiune = null; st.coada = null;
    arata('ecran-intrare');
    $('intrare-email').focus();
  }

  // ------------------------------------------------------------------ scanare
  function ascundePanouri() {
    $('produs').hidden = true;
    $('alegere').hidden = true;
    $('corectie').hidden = true;
    st.confirmare = null;
    st.alegeri = [];
  }
  // Focusul se întoarce totdeauna într-un câmp, ca Enter-ul cititorului să nu apese un buton.
  function refocus() {
    if (!$('ecran-scanare').hidden) {
      if (!$('alegere').hidden) $('camp-alegere').focus();
      else if (!$('corectie').hidden) $('camp-corectie').focus();
      else if (!$('produs').hidden) $('camp-cantitate').focus();
      else $('camp-scanare').focus();
    }
  }

  async function laScanare() {
    const cod = L.curataCod($('camp-scanare').value);
    $('camp-scanare').value = '';
    if (!cod) return;
    if (st.caut) {
      sunet(false);
      banda('Așteaptă — încă caut codul de dinainte. Scanează ' + cod + ' din nou.', 'rosu');
      return;
    }
    await cauta(cod);
  }

  async function cauta(cod) {
    ascundePanouri();
    st.curent = null;
    banda('Caut ' + cod + '…', 'gri');
    const nr = ++st.ordine;
    st.caut = nr;
    let rez, error;
    try {
      ({ data: rez, error } = await rpc('ar_inv_cauta', { p_sesiune: st.sesiune.id, p_cod: cod }));
    } finally {
      if (st.caut === nr) st.caut = 0;
    }
    if (nr !== st.ordine) return;            // a pornit între timp altă căutare
    $('camp-scanare').focus();
    if (error) {
      sunet(false);
      if (eRetea(error)) banda('FĂRĂ INTERNET — scanarea NU s-a luat. Scanează ' + cod + ' din nou când revine legătura.', 'rosu');
      else banda(textEroare(error), 'rosu');
      $('camp-scanare').focus();
      return;
    }
    banda(null);
    if (rez.stare === 'necunoscut') {
      sunet(false);
      banda('Cod necunoscut: ' + rez.cod + '. Scrie două vorbe (titlu, preț) dacă vrei, apoi bucățile și Enter.', 'rosu');
      arataProdus({ cod_citit: rez.cod, cod_art: null, necunoscut: true, nume_art: 'COD NECUNOSCUT',
                    cod_bare: rez.cod, numarat: 0 });
      return;
    }
    const produse = rez.produse || [];
    if (produse.length > 1) {
      arataAlegere(rez.cod, produse);
      return;
    }
    alege(rez.cod, produse[0]);
  }

  function arataAlegere(cod, produse) {
    st.alegeri = produse.map(p => Object.assign({ cod_citit: cod }, p));
    const lista = $('alegere-lista');
    lista.textContent = '';
    st.alegeri.slice(0, 10).forEach((p, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'buton-sesiune';
      b.textContent = (i + 1) + '. ' + (p.nume_art || p.cod_art) + ' — cod intern ' + p.cod_art + (p.vechi ? ' — vechi' : '');
      b.tabIndex = -1;
      b.addEventListener('click', () => alege(cod, p));
      lista.appendChild(b);
    });
    $('alegere').hidden = false;
    $('camp-alegere').value = '';
    sunet(true);
    $('camp-alegere').focus();
  }

  function laAlegere() {
    const t = L.curataCod($('camp-alegere').value);
    $('camp-alegere').value = '';
    const i = Number(t) - 1;
    if (!/^[0-9]{1,2}$/.test(t) || i < 0 || i >= st.alegeri.length) {
      sunet(false);
      banda('Alege întâi produsul: scrie numărul lui din listă (1–' + st.alegeri.length + ') și Enter, sau dă click pe el.', 'rosu');
      return;
    }
    banda(null);
    alege(st.alegeri[i].cod_citit, st.alegeri[i]);
  }

  function alege(cod, p) {
    $('alegere').hidden = true;
    st.alegeri = [];
    if (p.alta_categorie) {
      sunet(false);
      banda('Nu e ' + st.sesiune.categorie + ' — nu se numără azi. Pune-l deoparte (dacă tastezi bucăți, se notează separat).', 'portocaliu');
    } else if (p.vechi) {
      sunet(true);
      banda(L.mesajVechi(p), 'galben');
    } else {
      sunet(true);
    }
    arataProdus(Object.assign({ cod_citit: cod, necunoscut: false }, p));
  }

  function arataProdus(p) {
    st.curent = Object.assign({}, p, { numarat: Number(p.numarat) || 0,
                                       cod_citit_grup: p.cod_art || p.cod_citit });
    $('produs-nume').textContent = p.nume_art || p.cod_art || '';
    $('produs-bare').textContent = p.cod_bare || '—';
    $('produs-cod').textContent = p.cod_art || '—';
    const info = $('produs-info');
    info.textContent = '';
    if (!p.necunoscut) {
      for (const [eticheta, text] of L.liniiInfo(p)) {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        const td = document.createElement('td');
        th.textContent = eticheta;
        td.textContent = text;
        tr.append(th, td);
        info.appendChild(tr);
      }
    }
    const um = p.necunoscut ? null : L.etichetaUm(p.um);
    const eUm = $('produs-um');
    eUm.hidden = !!p.necunoscut;
    eUm.textContent = 'SE NUMĂRĂ LA: ' + (um || 'necunoscut — întreabă la birou');
    eUm.classList.toggle('produs-um-alta', um !== 'BUCATĂ');
    const nota = $('produs-nota-bare');
    nota.hidden = !p.cod_bare_vechi;
    nota.textContent = p.cod_bare_vechi ? 'Codul de bare de pe etichetă e unul vechi (' + (p.cod_citit || '') +
      '); produsul are acum codul ' + (p.cod_bare || '—') + '. Se numără normal; eticheta merită refăcută.' : '';
    $('eticheta-nota').hidden = !p.necunoscut;
    $('camp-nota').value = '';
    $('produs').classList.toggle('produs-rosu', !!p.necunoscut);
    $('produs').classList.toggle('produs-portocaliu', !!p.alta_categorie);
    $('produs').classList.toggle('produs-galben', !!p.vechi && !p.alta_categorie && !p.necunoscut);
    scrieNumarat();
    $('cantitate-mesaj').textContent = '';
    st.confirmare = null;
    $('produs').hidden = false;
    const c = $('camp-cantitate');
    c.value = '1';
    c.focus(); c.select();
  }

  function scrieNumarat() {
    if (!st.curent) return;
    const n = st.curent.numarat;
    if (st.curent.necunoscut || st.curent.alta_categorie) { $('produs-numarat').textContent = ''; return; }
    $('produs-numarat').textContent = n ? 'Ai mai numărat: ' + buc(n) : 'Nenumărat până acum.';
  }

  function randNou(prod, cantitate, fel) {
    return {
      id: L.genereazaId(),
      sesiune: st.sesiune.id,
      cod_citit: prod.cod_citit || prod.cod_art,
      cod_art: prod.cod_art || null,
      cantitate: cantitate,
      fel: fel,
      nota: prod.necunoscut ? ($('camp-nota').value.trim() || null) : null,
      moment: new Date().toISOString(),
      nume: prod.necunoscut ? 'cod ' + prod.cod_citit : (prod.nume_art || prod.cod_art),
    };
  }

  function salveazaScanare(prod, cantitate) {
    const fel = prod.necunoscut ? 'necunoscut' : 'scan';
    const total = (Number(prod.numarat) || 0) + cantitate;
    pune(randNou(prod, cantitate, fel));
    if (prod.alta_categorie) banda('Notat separat (altă categorie): ' + buc(cantitate) + ' buc.', 'portocaliu');
    else if (prod.necunoscut) banda('Cod necunoscut păstrat: ' + buc(cantitate) + ' buc.', 'rosu');
    else if (prod.numarat) banda('Ai mai numărat: ' + buc(prod.numarat) + '. Cu acestea: ' + buc(total) + '.', 'galben');
    else banda('Salvat: ' + buc(cantitate) + ' buc.', 'verde');
  }

  async function laCantitate() {
    const prod = st.curent;
    if (!prod) return;
    const r = L.interpreteazaCantitate($('camp-cantitate').value);
    if (r.fel === 'refuz') {
      sunet(false);
      $('cantitate-mesaj').textContent = r.motiv;
      $('camp-cantitate').select();
      return;
    }
    if (r.fel === 'cod_nou') {
      salveazaScanare(prod, 1);
      ascundePanouri();
      await cauta(r.cod);
      return;
    }
    if (r.confirmare && st.confirmare !== r.valoare) {
      st.confirmare = r.valoare;
      $('cantitate-mesaj').textContent = 'Ai scris ' + buc(r.valoare) + ' bucăți. Apasă Enter încă o dată ca să confirmi.';
      $('camp-cantitate').select();
      return;
    }
    salveazaScanare(prod, r.valoare);
    ascundePanouri();
    st.curent = null;
    $('camp-scanare').focus();
  }

  // ------------------------------------------------------------------ corecții
  function deschideCorectie() {
    if (!st.curent) return;
    $('produs').hidden = true;
    $('corectie-nume').textContent = st.curent.necunoscut ? 'codul ' + st.curent.cod_citit : (st.curent.nume_art || st.curent.cod_art);
    $('corectie-mesaj').textContent = '';
    $('corectie').hidden = false;
    const c = $('camp-corectie');
    // La cod necunoscut / altă categorie totalul de pe ecran nu e sigur: se scrie de mână.
    c.value = (st.curent.necunoscut || st.curent.alta_categorie) ? '' : (st.curent.numarat ? String(st.curent.numarat) : '0');
    c.focus(); c.select();
  }

  function salveazaCorectie() {
    const prod = st.curent;
    if (!prod) return;
    const t = L.curataCod($('camp-corectie').value).replace(',', '.');
    const total = Number(t);
    if (!/^[0-9]+(\.[0-9]+)?$/.test(t) || !(total >= 0) || total > 99999) {
      $('corectie-mesaj').textContent = 'Scrie totalul corect (0 sau mai mult).';
      return;
    }
    pune(randNou(prod, total, 'corectie'));
    banda('Total corectat: ' + (prod.necunoscut ? 'codul ' + prod.cod_citit : (prod.nume_art || prod.cod_art)) + ' = ' + buc(total) + ' buc.', 'galben');
    ascundePanouri();
    st.curent = null;
    $('camp-scanare').focus();
  }

  function stergeUltima(ev) {
    const b = $('btn-sterge-ultima');
    if (ev && ev.detail === 0) { refocus(); return; }        // numai click de maus, nu Enter de la cititor
    if (st.coada && st.coada.numar() > 0) {
      banda('Așteaptă să plece scanările netrimise, apoi încearcă din nou.', 'rosu');
      refocus();
      return;
    }
    const u = st.ultima;
    if (!u || u.numarat === null || u.numarat === undefined || u.sesiune !== st.sesiune.id) {
      banda('Nu am ce șterge (ultima scanare a fost deja ștearsă sau corectată).', 'gri');
      refocus();
      return;
    }
    if (!st.stergeArmat) {
      st.stergeArmat = true;
      b.textContent = 'Sigur? Apasă din nou';
      clearTimeout(st.stergeTimer);
      st.stergeTimer = setTimeout(() => { st.stergeArmat = false; b.textContent = 'Șterge ultima scanare'; }, 5000);
      refocus();
      return;
    }
    st.stergeArmat = false;
    clearTimeout(st.stergeTimer);
    b.textContent = 'Șterge ultima scanare';
    const total = Math.max(0, Number(u.numarat) - Number(u.cantitate));
    st.ultima = null;
    pune({ id: L.genereazaId(), sesiune: u.sesiune, cod_citit: u.cod_citit, cod_art: u.cod_art,
           cantitate: total, fel: 'corectie', nota: null, moment: new Date().toISOString(), nume: u.nume });
    banda('Ștearsă ultima scanare: ' + (u.nume || u.cod_citit) + ' (' + buc(u.cantitate) + ' buc.). Total acum: ' + buc(total) + '.', 'galben');
    ascundePanouri();
    st.curent = null;
    $('camp-scanare').focus();
  }

  // ------------------------------------------------------------------ ultimele scanări
  let ultimeleServer = [];
  async function reimprospateazaUltimele() {
    if (!st.sesiune) return;
    const { data: rez, error } = await rpc('ar_inv_ultimele', { p_sesiune: st.sesiune.id });
    if (!error && Array.isArray(rez)) ultimeleServer = rez;
    deseneazaUltimele();
  }

  function deseneazaUltimele() {
    const tb = $('ultimele-lista');
    tb.textContent = '';
    const randuri = [];
    if (st.coada && st.sesiune) {
      for (const r of st.coada.deTrimis().reverse()) {
        if (r.sesiune !== st.sesiune.id) continue;
        randuri.push({ ora: r.moment, cod: r.cod_citit, nume: r.nume, cant: r.cantitate, fel: r.fel, netrimis: true });
      }
    }
    for (const r of ultimeleServer) {
      randuri.push({ ora: r.primit_la, cod: r.cod_citit, nume: r.nume_art || (r.cod_art ? r.cod_art : '—'),
                     cant: r.cantitate, fel: r.fel, nota: r.nota, netrimis: false });
    }
    const titlu = $('titlu-ultimele');
    if (titlu) titlu.textContent = 'Scanările mele (' + randuri.length + (randuri.length >= 1000 ? '+' : '') + ')';
    for (const r of randuri.slice(0, 1000)) {
      const tr = document.createElement('tr');
      if (r.netrimis) tr.className = 'netrimis';
      const fel = r.netrimis ? 'netrimisă' : ({ scan: '', corectie: 'corecție (total nou)', necunoscut: 'necunoscut',
                                                 alta_categorie: 'altă categorie' })[r.fel] || r.fel;
      for (const v of [ora(r.ora), r.cod, r.nume + (r.nota ? ' — ' + r.nota : ''), buc(r.cant), fel]) {
        const td = document.createElement('td');
        td.textContent = v == null ? '' : String(v);
        tr.appendChild(td);
      }
      tb.appendChild(tr);
    }
  }

  // ------------------------------------------------------------------ legături
  function leaga() {
    $('form-intrare').addEventListener('submit', intra);
    $('btn-reincearca').addEventListener('click', incarcaSesiuni);
    $('btn-iesire-1').addEventListener('click', iesi);
    $('btn-iesire-2').addEventListener('click', iesi);
    $('btn-ajutor').addEventListener('click', () => $('fereastra-ajutor').showModal());
    $('fereastra-ajutor').addEventListener('close', refocus);

    $('camp-scanare').addEventListener('keydown', ev => {
      if (ev.key === 'Enter') { ev.preventDefault(); laScanare(); }
    });
    $('camp-cantitate').addEventListener('keydown', ev => {
      if (ev.key === 'Enter') { ev.preventDefault(); laCantitate(); }
      else if (ev.key === 'Escape') { ascundePanouri(); st.curent = null; $('camp-scanare').focus(); }
    });
    $('camp-cantitate').addEventListener('input', () => { st.confirmare = null; $('cantitate-mesaj').textContent = ''; });
    $('camp-nota').addEventListener('keydown', ev => {
      if (ev.key === 'Enter') { ev.preventDefault(); $('camp-cantitate').focus(); $('camp-cantitate').select(); }
    });
    $('btn-renunta').addEventListener('click', () => { ascundePanouri(); st.curent = null; banda(null); $('camp-scanare').focus(); });
    $('btn-corecteaza').addEventListener('click', deschideCorectie);
    $('btn-corectie-ok').addEventListener('click', salveazaCorectie);
    $('btn-corectie-renunta').addEventListener('click', () => { $('corectie').hidden = true; $('produs').hidden = !st.curent; $('camp-cantitate').focus(); });
    $('camp-corectie').addEventListener('keydown', ev => {
      if (ev.key === 'Enter') { ev.preventDefault(); salveazaCorectie(); }
    });
    $('btn-sterge-ultima').addEventListener('click', stergeUltima);

    $('camp-alegere').addEventListener('keydown', ev => {
      if (ev.key === 'Enter') { ev.preventDefault(); laAlegere(); }
    });
    // Butoanele din ecranul de numărare nu se apasă din tastatură (Enter-ul cititorului);
    // după click, focusul se întoarce în câmp.
    $('ecran-scanare').querySelectorAll('button').forEach(b => {
      b.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); refocus(); } });
      b.addEventListener('click', () => setTimeout(refocus, 0));
    });
    // Dacă nu e nimic selectat și vine o tastă (de la cititor), ea merge în câmpul de scanare.
    document.addEventListener('keydown', ev => {
      if ($('ecran-scanare').hidden || $('fereastra-ajutor').open) return;
      const a = document.activeElement;
      if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
      refocus();
    });

    window.addEventListener('online', trimite);
    window.addEventListener('beforeunload', ev => {
      if (st.coada && st.coada.numar() > 0) { ev.preventDefault(); ev.returnValue = ''; }
    });
    st.timer = setInterval(trimite, RETRIMITERE_MS);
  }

  leaga();
  laPornire();
}());
