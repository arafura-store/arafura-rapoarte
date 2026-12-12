// ARAFURA — pagina de numărare (INVENTAR, prima versiune — PLAN.md, pasul INS-6; deciziile 149–155, 162–163).
// Numărătorul NU vede stocul scriptic și costul: funcțiile din bază nu le întorc.
// Din 11.12.2026 (PLAN.md INV2, decizia 11, cu aprobarea lui Eugen) vede prețul din lista gestiunii (decizia 19: numai la
// magazine, lista MAGAZINE; la Showroom până vine lista lui și la depozite, nu), ultimul furnizor,
// datele de intrare / vânzare și unitatea de măsură; produsul găsit numai în istoricul firmei apare galben.
// Din 12.12.2026 (L2): codul care nu există nicăieri NU se numără — alarmă, ecran roșu, blocare până la click de mouse.
// Din 12.12.2026 (R, decizia 20): pe ecranul roșu, „SCANEAZĂ ALT COD AL PRODUSULUI” — până la 3 coduri; un cod bun
// numără produsul și codurile greșite se uită; după 3 coduri greșite (sau „Nu are alt cod”) — protocolul de mai sus.
// Din 12.12.2026 (G, decizia 21): codurile aceluiași produs pleacă cu același grup (p_grup = id-ul primului cod).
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
    blocaj: null,           // blocarea la cod necunoscut (L.creeazaBlocaj), pe e-mail + sesiune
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
  function eDeconectat(err) {
    const m = String((err && err.message) || err || '');
    return /permission denied for function|jwt expired|invalid jwt|not authenticated/i.test(m + ' ' + ((err && err.code) || ''));
  }
  function textEroare(err) {
    const m = String((err && err.message) || err || 'eroare');
    if (eDeconectat(err)) {
      st.deconectat = true;
      return 'Ai fost deconectat (intrarea în cont a expirat). Apasă „Ieșire” și intră din nou în cont — scanările salvate nu se pierd.';
    }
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

  // Alarma de cod necunoscut: 3 bâzâituri grave, mult mai tari decât bipul (decizia 10).
  function alarma() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended' && audio.resume) audio.resume();
      const t0 = audio.currentTime + 0.02;
      for (const b of L.planAlarma()) {
        const o = audio.createOscillator();
        const g = audio.createGain();
        o.type = 'sawtooth';
        o.frequency.value = b.frecventa;
        g.gain.value = 0.4;
        o.connect(g); g.connect(audio.destination);
        o.start(t0 + b.pornire);
        o.stop(t0 + b.pornire + b.durata);
      }
    } catch (e) { /* fără sunet */ }
  }

  // ------------------------------------------------------------------ blocarea la cod necunoscut
  function cheieBlocaj() { return 'arafura-inventar-blocaj:' + st.email + ':' + (st.sesiune ? st.sesiune.id : ''); }
  function salveazaBlocaj() {
    try { localStorage.setItem(cheieBlocaj(), st.blocaj.serializeaza()); } catch (e) { /* */ }
  }
  function eBlocat() { return !!(st.blocaj && st.blocaj.eBlocat()); }
  let ceasAltCod = null;
  function opresteCeasAltCod() { clearTimeout(ceasAltCod); ceasAltCod = null; }
  function mesajBlocaj(text) {
    $('blocaj-mesaj').textContent = text || '';
    $('blocaj-mesaj').hidden = !text;
  }
  function arataBlocaj() {
    const blocat = eBlocat();
    $('blocaj').hidden = !blocat;
    if (!blocat) { opresteCeasAltCod(); mesajBlocaj(''); return; }
    const b = st.blocaj;
    const faza = b.faza();
    const fazaVeche = $('blocaj').dataset.faza;
    if (fazaVeche && fazaVeche !== faza && faza !== 'incercari') mesajBlocaj('');
    $('blocaj').dataset.faza = faza;
    $('blocaj').classList.toggle('blocaj-asteapta', faza === 'asteapta');
    $('blocaj').classList.toggle('blocaj-protocol', faza === 'protocol');
    const coduri = b.coduri().length ? b.coduri() : [b.cod()];
    $('blocaj-cod').textContent = coduri.join(', ');
    $('blocaj-eticheta').textContent = coduri.length > 1 ? (faza === 'protocol' ? 'Codurile citite:' : 'Coduri citite:') : 'Codul citit:';
    const n = b.citiriRatate();
    if (faza === 'asteapta') {
      $('blocaj-titlu').textContent = 'SCANEAZĂ ACUM ALT COD';
      $('blocaj-sub').textContent = 'de pe ACELAȘI produs — o singură citire, în 30 de secunde';
      $('blocaj-incercare').hidden = true;
      $('blocaj-text').hidden = true;
      $('blocaj-ratate').hidden = true;
      $('btn-alt-cod').hidden = true;
      $('btn-alt-renunta').hidden = false;
      $('btn-deblocare').hidden = true;
      $('blocaj-nota').textContent = 'Scanează acum. „Renunță” merge numai cu mouse-ul.';
    } else if (faza === 'incercari') {
      $('blocaj-titlu').textContent = 'COD NECUNOSCUT';
      $('blocaj-sub').textContent = 'CAUTĂ ALT COD DE BARE PE PRODUS';
      $('blocaj-incercare').hidden = false;
      $('blocaj-incercare').textContent = 'Încercarea ' + b.incercare() + ' din ' + L.INCERCARI_MAXIME;
      $('blocaj-text').hidden = true;
      $('blocaj-ratate').hidden = n === 0;
      $('blocaj-ratate').textContent = 'Scanarea NU s-a luat (' + n + (n === 1 ? ' citire' : ' citiri')
        + ' fără buton apăsat). Apasă întâi „SCANEAZĂ ALT COD AL PRODUSULUI”.';
      $('btn-alt-cod').hidden = !b.poateAltCod();
      $('btn-alt-renunta').hidden = true;
      $('btn-deblocare').hidden = false;
      $('btn-deblocare').textContent = 'Nu are alt cod — am pus deoparte';
      $('blocaj-nota').textContent = 'Butoanele merg numai cu mouse-ul. Fără buton apăsat, scanarea nu se ia.';
    } else {
      $('blocaj-titlu').textContent = 'COD NECUNOSCUT';
      $('blocaj-sub').textContent = 'PUNE PRODUSUL DEOPARTE';
      $('blocaj-incercare').hidden = true;
      $('blocaj-text').hidden = false;
      $('blocaj-ratate').hidden = n === 0;
      $('blocaj-ratate').textContent = 'Scanarea NU s-a luat (' + n + (n === 1 ? ' citire' : ' citiri')
        + ' în timpul blocării). Apasă întâi „Am pus deoparte”.';
      $('btn-alt-cod').hidden = true;
      $('btn-alt-renunta').hidden = true;
      $('btn-deblocare').hidden = false;
      $('btn-deblocare').textContent = 'Am pus deoparte';
      $('blocaj-nota').textContent = 'Butonul merge numai cu mouse-ul.';
    }
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  function bandaBlocaj() {
    if (!eBlocat()) return;
    if (st.blocaj.faza() === 'protocol') banda('COD NECUNOSCUT: ' + st.blocaj.cod() + ' — NU s-a numărat. Pune produsul deoparte.', 'rosu');
    else banda('COD NECUNOSCUT: ' + st.blocaj.cod() + ' — caută alt cod pe produs.', 'rosu');
  }
  // Codurile produsului nelămurit intră în coadă ÎNAINTEA oricărei deblocări (ordinea e obligatorie, decizia 20 b).
  function pornesteProtocol(blocaj, sesiuneId, cheie) {
    for (const r of L.randuriNecunoscute(blocaj.deNotat(), sesiuneId)) st.coada.adauga(r);
    salveazaCoada();
    blocaj.marcheazaNotate();
    try { localStorage.setItem(cheie || cheieBlocaj(), blocaj.serializeaza()); } catch (e) { /* */ }
    trimite();
  }
  function laNecunoscut(cod) {
    opresteCeasAltCod();
    const r = st.blocaj.noteazaNecunoscut(cod, L.genereazaId(), new Date().toISOString());
    if (r.fel === 'protocol') pornesteProtocol(st.blocaj, st.sesiune.id);
    else salveazaBlocaj();
    if ($('fereastra-ajutor').open) $('fereastra-ajutor').close();
    ascundePanouri();
    st.curent = null;
    bandaBlocaj();
    arataBlocaj();
    if (r.fel === 'acelasi') {
      sunet(false);
      mesajBlocaj('Ai scanat același cod. Caută ALT cod pe produs și apasă din nou butonul.');
    } else {
      mesajBlocaj('');
      alarma();
    }
  }
  function armeazaAltCod(ev) {
    if (!eBlocat()) return;
    if (st.caut) { sunet(false); refocus(); return; }
    if (st.blocaj.expirat(Date.now())) { expiraIncercari(); return; }
    if (!st.blocaj.armeaza(ev ? ev.detail : 0)) return;
    armatLa = Date.now();
    mesajBlocaj('');
    sunet(true);
    arataBlocaj();
    opresteCeasAltCod();
    ceasAltCod = setTimeout(() => {
      ceasAltCod = null;
      if (!eBlocat() || st.blocaj.faza() !== 'asteapta') return;
      st.blocaj.dezarmeaza();
      arataBlocaj();
      sunet(false);
      mesajBlocaj('Nu ai scanat nimic în 30 de secunde. Apasă din nou butonul.');
    }, L.ASTEPTARE_COD_MS);
  }
  let armatLa = 0;
  function renuntaAltCod(ev) {
    if (!eBlocat() || !(ev && ev.detail >= 1)) return;
    if (Date.now() - armatLa < 400) return;    // al doilea click al unui dublu-click pe butonul mare
    st.blocaj.dezarmeaza();
    opresteCeasAltCod();
    arataBlocaj();
  }
  function expiraIncercari() {
    pornesteProtocol(st.blocaj, st.sesiune.id);
    bandaBlocaj();
    arataBlocaj();
    mesajBlocaj('Au trecut 10 minute. Codurile au plecat la birou. Pune produsul deoparte.');
  }
  async function cautaAltCod(cod) {
    if (st.blocaj.areCod(cod)) { laNecunoscut(cod); return; }
    mesajBlocaj('Caut ' + cod + '…');
    const nr = ++st.ordine;
    st.caut = nr;
    let rez, error;
    try {
      ({ data: rez, error } = await rpc('ar_inv_cauta', { p_sesiune: st.sesiune.id, p_cod: cod }));
    } finally {
      if (st.caut === nr) st.caut = 0;
    }
    if (nr !== st.ordine || !eBlocat()) return;
    if (error) {
      sunet(false);
      arataBlocaj();
      mesajBlocaj(eRetea(error) ? 'FĂRĂ INTERNET — codul nu s-a putut verifica. Apasă din nou butonul și scanează încă o dată.'
        : textEroare(error));
      return;
    }
    if (rez.stare === 'necunoscut' && !rez.nu_se_numara) { laNecunoscut(rez.cod); return; }
    if (!st.blocaj.gasit()) { arataBlocaj(); return; }   // cod cunoscut: codurile greșite se uită (decizia 20)
    salveazaBlocaj();
    arataBlocaj();
    banda(null);
    $('camp-scanare').value = '';
    $('camp-cantitate').value = '';
    arataRezultat(rez);
  }
  function deblocheaza(ev) {
    if (!st.blocaj || !eBlocat() || !(ev && ev.detail >= 1)) return;
    if (st.caut) { sunet(false); return; }     // o căutare a altui cod e în drum
    if (st.blocaj.deNotat().length) pornesteProtocol(st.blocaj, st.sesiune.id);
    if (!st.blocaj.incearcaDeblocare(ev.detail)) return;
    salveazaBlocaj();
    arataBlocaj();
    $('camp-scanare').value = '';
    $('camp-cantitate').value = '';
    banda('Deblocat. Produsul cu codul necunoscut stă deoparte; continuă scanarea.', 'gri');
    $('camp-scanare').focus();
  }
  // Cât e blocat, orice tastă e oprită aici (în captură), înaintea oricărui câmp sau buton. F5 trece:
  // după reîncărcare blocarea revine din localStorage.
  function laTastaBlocaj(ev) {
    if (!eBlocat() || $('ecran-scanare').hidden) return;
    if (ev.key === 'F5') return;
    ev.preventDefault();
    ev.stopPropagation();
    const astepta = st.blocaj.faza() === 'asteapta';
    const r = st.blocaj.laTasta(ev.key);
    if (r.citire) {
      opresteCeasAltCod();
      arataBlocaj();
      cautaAltCod(r.citire);
      return;
    }
    if (r.alarma) {
      salveazaBlocaj();
      arataBlocaj();
      alarma();
      return;
    }
    if (astepta && st.blocaj.faza() !== 'asteapta') { opresteCeasAltCod(); arataBlocaj(); }
  }
  // INV2 R: încercările rămase pe laptop de la o sesiune părăsită pleacă la birou (decizia 20 b4).
  // idSesiune = sesiunea de sărit (null = niciuna); doarExpirate = numai cele lăsate peste 10 minute.
  function maturaBlocajeVechi(idSesiune, doarExpirate) {
    const prefix = 'arafura-inventar-blocaj:' + st.email + ':';
    let chei = [];
    try { for (let i = 0; i < localStorage.length; i++) chei.push(localStorage.key(i)); } catch (e) { chei = []; }
    for (const k of chei) {
      if (!k || k.indexOf(prefix) !== 0) continue;
      const rest = k.slice(prefix.length);
      if (!/^[0-9]+$/.test(rest) || Number(rest) === idSesiune) continue;
      let v = null;
      try { v = localStorage.getItem(k); } catch (e) { /* */ }
      const b = L.creeazaBlocaj(v);
      if (doarExpirate && !b.expirat(Date.now())) continue;
      if (b.deNotat().length) pornesteProtocol(b, Number(rest), k);
    }
  }

  async function rpc(nume, params) {
    try {
      const q = st.client.rpc(nume, params || {});
      const rez = await (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? q.abortSignal(AbortSignal.timeout(10000)) : q);
      if (rez && !rez.error) st.deconectat = false;      // intrarea și-a revenit: paza de la „Ieșire” se întoarce
      return rez;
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
          if (r.tip === 'necunoscut') {
            // Evidența unei citiri blocate (fără cantitate). Refuz sigur / sesiune închisă → se renunță fără avertizare.
            const { data: rn, error: en } = await rpc('ar_inv_noteaza_necunoscut', {
              p_sesiune: r.sesiune, p_id: r.id, p_cod: r.cod, p_moment: r.moment, p_grup: r.grup || null });
            if (en && !eRefuzSigur(en)) {
              st.coada.esuat(r.id); salveazaCoada(); oprit = true;
              if (eDeconectat(en)) banda(textEroare(en), 'rosu');
              break;
            }
            st.coada.confirma(r.id); salveazaCoada();
            void rn;
            continue;
          }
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
            if (eDeconectat(error)) { banda(textEroare(error), 'rosu'); break; }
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
    maturaBlocajeVechi(s.id);
    let salvat = null;
    try { salvat = localStorage.getItem(cheieBlocaj()); } catch (e) { /* */ }
    st.blocaj = L.creeazaBlocaj(salvat);
    opresteCeasAltCod();
    mesajBlocaj('');
    if (eBlocat()) {
      if (st.blocaj.expirat(Date.now())) pornesteProtocol(st.blocaj, s.id);
      bandaBlocaj();
      arataBlocaj();
      alarma();
    } else {
      $('blocaj').hidden = true;
      // Proba de sunet (click = gest al omului, deci browserul lasă sunetul să pornească).
      alarma();
      banda('Proba de sunet: ai auzit alarma? Ea sună la un COD NECUNOSCUT. Dacă nu s-a auzit, dă volumul mai tare.', 'gri');
      $('camp-scanare').focus();
    }
    reimprospateazaUltimele();
    trimite();
  }

  async function iesi() {
    // R: niciun cod nenotat nu rămâne pe laptop la ieșire — intră în coadă, iar paza „netrimise” de mai jos îl prinde.
    if (st.email && st.coada) {
      if (st.sesiune && st.blocaj && st.blocaj.deNotat().length) {
        pornesteProtocol(st.blocaj, st.sesiune.id);
        bandaBlocaj();
        arataBlocaj();
      }
      maturaBlocajeVechi(st.sesiune ? st.sesiune.id : null);
    }
    // Deconectat: se poate ieși; netrimisele rămân pe laptop (pe e-mail) și pleacă după reintrare cu același cont.
    if (st.coada && st.coada.numar() > 0 && !st.deconectat) {
      const t = 'Mai sunt ' + st.coada.numar() + ' scanări netrimise. Nu ieși până nu pleacă (verifică internetul).';
      if ($('ecran-scanare').hidden) $('sesiuni-eroare').textContent = t; else banda(t, 'rosu');
      refocus();
      return;
    }
    inchideCautarea();
    st.deconectat = false;
    await st.client.auth.signOut();
    st.email = ''; st.sesiune = null; st.coada = null;
    arata('ecran-intrare');
    $('intrare-email').focus();
  }

  // ------------------------------------------------------------------ scanare
  function ascundePanouri() {
    $('produs').hidden = true;
    inchideCautarea();
    $('alegere').hidden = true;
    $('corectie').hidden = true;
    st.confirmare = null;
    st.alegeri = [];
  }
  // Focusul se întoarce totdeauna într-un câmp, ca Enter-ul cititorului să nu apese un buton.
  function refocus() {
    if (eBlocat()) return;
    if (!$('ecran-scanare').hidden) {
      if (!$('cautare').hidden) $('camp-cautare').focus();
      else if (!$('alegere').hidden) $('camp-alegere').focus();
      else if (!$('corectie').hidden) $('camp-corectie').focus();
      else if (!$('produs').hidden) $('camp-cantitate').focus();
      else $('camp-scanare').focus();
    }
  }

  async function laScanare() {
    const cod = L.curataCod($('camp-scanare').value);
    $('camp-scanare').value = '';
    if (!cod || eBlocat()) return;
    if (st.caut) {
      sunet(false);
      banda('Așteaptă — încă caut codul de dinainte. Scanează ' + cod + ' din nou.', 'rosu');
      return;
    }
    await cauta(cod);
  }

  // asteptat = codul intern al produsului ales din „Caută produs”: se primește numai produsul acela;
  // altfel mesaj, fără blocare și fără rând de cod necunoscut (produsul din listă există, doar nu se poate scana așa).
  async function cauta(cod, asteptat) {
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
    if (asteptat) {
      const p = (rez.produse || []).find(x => x.cod_art === asteptat);
      if (!p) {
        sunet(false);
        banda('Produsul ' + asteptat + ' nu poate fi ales din listă — întreabă la birou.', 'rosu');
        return;
      }
      alege(asteptat, p);
      return;
    }
    if (rez.stare === 'necunoscut') {
      if (rez.nu_se_numara) { arataRezultat(rez); return; }
      // Codul nu există nicăieri: ecran roșu cu „Scanează alt cod” (R); în coadă intră numai la protocol.
      laNecunoscut(rez.cod);
      return;
    }
    arataRezultat(rez);
  }

  // Ce urmează după un cod cunoscut — același drum pentru scanarea obișnuită și pentru „alt cod” (R).
  function arataRezultat(rez) {
    if (rez.stare === 'necunoscut') {          // aici ajunge numai „nu se numără”
      sunet(false);
      banda('Codul ' + rez.cod + ': NU se numără (hotărât la birou). Pune produsul deoparte.', 'portocaliu');
      $('camp-scanare').focus();
      return;
    }
    const produse = rez.produse || [];
    if (produse.length > 1) {
      arataAlegere(rez.cod, produse);
      return;
    }
    alege(rez.cod, produse[0]);
  }

  // ------------------------------------------------------------------ „Caută produs” (INV2-20)
  let cautareOrdine = 0;
  let cautareTimer = null;
  function inchideCautarea() {
    clearTimeout(cautareTimer);
    cautareOrdine++;                          // un răspuns întârziat nu mai desenează
    $('cautare').hidden = true;
    $('cautare-lista').textContent = '';
    $('cautare-mesaj').textContent = '';
    $('camp-cautare').value = '';
  }
  function deschideCautarea(ev) {
    if (eBlocat() || (ev && ev.detail === 0)) { refocus(); return; }   // numai click de mouse
    if (st.caut) { banda('Așteaptă — încă caut codul scanat. Apoi deschide căutarea.', 'gri'); refocus(); return; }
    ascundePanouri();
    st.curent = null;
    banda(null);
    $('cautare').hidden = false;
    $('camp-cautare').focus();
  }
  async function cautaText(imediat, laEnter) {
    clearTimeout(cautareTimer);
    const c = L.interpreteazaCautare($('camp-cautare').value);
    if (c.fel === 'cod_scanat') {
      if (!imediat) return;
      if (st.caut) { $('cautare-mesaj').textContent = 'Așteaptă — încă caut codul de dinainte.'; return; }
      inchideCautarea(); await cauta(c.cod); return;
    }
    if (c.fel === 'prea_scurt') {
      $('cautare-lista').textContent = '';
      $('cautare-mesaj').textContent = imediat ? 'Scrie cel puțin 3 caractere.' : '';
      return;
    }
    if (!imediat) { cautareTimer = setTimeout(() => cautaText(true), 400); return; }
    if (!st.sesiune || $('cautare').hidden) return;
    const nr = ++cautareOrdine;
    $('cautare-mesaj').textContent = 'Caut…';
    const { data: rez, error } = await rpc('ar_inv_cauta_text', { p_sesiune: st.sesiune.id, p_text: c.text });
    if (nr !== cautareOrdine || $('cautare').hidden) return;   // a pornit altă căutare sau s-a închis panoul
    const lista = $('cautare-lista');
    lista.textContent = '';
    if (error) {
      $('cautare-mesaj').textContent = eRetea(error) ? 'FĂRĂ INTERNET — încearcă din nou.' : textEroare(error);
      return;
    }
    const prod = Array.isArray(rez) ? rez : [];
    if (prod.length === 0 && laEnter) sunet(false);
    $('cautare-mesaj').textContent = prod.length === 0 ? 'Nimic găsit. (Dacă ai scanat un cod, închide căutarea și scanează-l în câmpul de scanare.)'
      : (prod.length >= 30 ? 'Primele 30 — scrie mai mult ca să restrângi.' : prod.length + (prod.length === 1 ? ' produs' : ' produse'));
    for (const p of prod) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'buton-sesiune';
      b.tabIndex = -1;
      const um = L.etichetaUm(p.um);
      const pret = p.pret != null ? L.pretRo(p.pret) : null;
      b.textContent = (p.nume_art || p.cod_art) + ' — cod intern ' + p.cod_art
        + (pret ? ' — ' + pret + ' lei' : '') + (um ? ' — ' + um : '') + (p.vechi ? ' — vechi' : '');
      // Produsul ales se caută ca un cod scanat (după codul intern): vin toate informațiile și totalul numărat,
      // iar scanarea se salvează cu cod_citit = cod_art.
      b.addEventListener('click', ev => { if (ev.detail === 0) return; inchideCautarea(); cauta(p.cod_art, p.cod_art); });
      lista.appendChild(b);
    }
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
    if (st.curent.alta_categorie) { $('produs-numarat').textContent = ''; return; }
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
      nota: null,
      moment: new Date().toISOString(),
      nume: prod.nume_art || prod.cod_art,
    };
  }

  function salveazaScanare(prod, cantitate) {
    const total = (Number(prod.numarat) || 0) + cantitate;
    pune(randNou(prod, cantitate, 'scan'));
    if (prod.alta_categorie) banda('Notat separat (altă categorie): ' + buc(cantitate) + ' buc.', 'portocaliu');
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
    $('corectie-nume').textContent = st.curent.nume_art || st.curent.cod_art;
    $('corectie-mesaj').textContent = '';
    $('corectie').hidden = false;
    const c = $('camp-corectie');
    // La altă categorie totalul de pe ecran nu e sigur: se scrie de mână.
    c.value = st.curent.alta_categorie ? '' : (st.curent.numarat ? String(st.curent.numarat) : '0');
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
    banda('Total corectat: ' + (prod.nume_art || prod.cod_art) + ' = ' + buc(total) + ' buc.', 'galben');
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
        if (r.sesiune !== st.sesiune.id || r.tip === 'necunoscut') continue;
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
    $('btn-renunta').addEventListener('click', () => { ascundePanouri(); st.curent = null; banda(null); $('camp-scanare').focus(); });
    $('btn-corecteaza').addEventListener('click', deschideCorectie);
    $('btn-corectie-ok').addEventListener('click', salveazaCorectie);
    $('btn-corectie-renunta').addEventListener('click', () => { $('corectie').hidden = true; $('produs').hidden = !st.curent; $('camp-cantitate').focus(); });
    $('camp-corectie').addEventListener('keydown', ev => {
      if (ev.key === 'Enter') { ev.preventDefault(); salveazaCorectie(); }
    });
    $('btn-sterge-ultima').addEventListener('click', stergeUltima);
    $('btn-cauta-produs').addEventListener('click', deschideCautarea);
    $('btn-cautare-inchide').addEventListener('click', ev => {
      if (ev.detail === 0) return;
      inchideCautarea(); $('camp-scanare').focus();
    });
    $('camp-cautare').addEventListener('input', () => cautaText(false));
    $('camp-cautare').addEventListener('keydown', ev => {
      if (ev.key === 'Enter') { ev.preventDefault(); cautaText(true, true); }
      else if (ev.key === 'Escape') { ev.preventDefault(); inchideCautarea(); $('camp-scanare').focus(); }
    });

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

    // Blocarea: ascultătorul în captură oprește orice tastă; butonul deblochează numai la click de mouse.
    document.addEventListener('keydown', laTastaBlocaj, true);
    $('btn-deblocare').addEventListener('click', deblocheaza);
    $('btn-deblocare').addEventListener('keydown', ev => { ev.preventDefault(); });
    $('btn-alt-cod').addEventListener('click', armeazaAltCod);
    $('btn-alt-cod').addEventListener('keydown', ev => { ev.preventDefault(); });
    $('btn-alt-renunta').addEventListener('click', renuntaAltCod);
    $('btn-alt-renunta').addEventListener('keydown', ev => { ev.preventDefault(); });
    window.addEventListener('online', trimite);
    window.addEventListener('beforeunload', ev => {
      const nenotate = st.blocaj && st.blocaj.deNotat().length > 0;
      if ((st.coada && st.coada.numar() > 0) || nenotate) { ev.preventDefault(); ev.returnValue = ''; }
    });
    st.timer = setInterval(() => {
      // R: produs lăsat nelămurit pe ecranul roșu peste 10 minute → codurile pleacă la birou.
      if (st.sesiune && eBlocat() && !st.caut && st.blocaj.faza() === 'incercari' && st.blocaj.expirat(Date.now())) expiraIncercari();
      else if (!st.sesiune && st.email && st.coada) maturaBlocajeVechi(null, true);   // pe lista de sesiuni (după F5)
      trimite();
    }, RETRIMITERE_MS);
  }

  leaga();
  laPornire();
}());
