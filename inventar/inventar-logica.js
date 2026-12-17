// Logica paginii de numărare (INVENTAR, prima versiune — PLAN.md, pasul INS-2).
// Fără pagină și fără rețea: merge și în browser (window.InventarLogica), și în node (require).
// - curataCod: textul citit de cititor, fără spații și caractere nevăzute;
// - interpreteazaCantitate: ce înseamnă textul din câmpul de cantitate (decizia 153);
// - creeazaCoada: rândurile netrimise, ținute pe laptop (decizia 162).
(function (radacina, fabrica) {
  'use strict';
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else radacina.InventarLogica = m;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CANTITATE_CONFIRMARE = 100; // peste: cere confirmare
  const CANTITATE_MAXIMA = 999;     // peste: refuzată
  const LUNGIME_COD = 7;            // de la atâtea caractere, textul e un cod, nu o cantitate

  // Spații de orice fel, Enter, Tab, caractere de control și caractere nevăzute
  // (zero-width, BOM, NBSP). Restul codului rămâne exact cum a venit.
  const NEVAZUTE = /[\s\u0000-\u001F\u007F-\u009F\u00A0\u00AD\u200B-\u200F\u2028-\u202F\u2060\uFEFF]/g;

  function curataCod(text) {
    if (text === null || text === undefined) return '';
    return String(text).replace(NEVAZUTE, '');
  }

  // Un text din câmpul de cantitate e „cod scanat" dacă are 7+ caractere,
  // sau are și litere, și cifre (de exemplu un cod intern ca „30X1234").
  // Un cuvânt scurt fără cifre („abc") e doar o cantitate greșită.
  function pareCod(t) {
    if (t.length >= LUNGIME_COD) return true;
    return /[A-Za-z]/.test(t) && /[0-9]/.test(t) && t.length >= 4;
  }

  // Întoarce unul din:
  //   { fel: 'cantitate', valoare: <număr>, confirmare: <true dacă > 100> }
  //   { fel: 'cod_nou', cod }   — produsul dinainte se trece cu 1, codul nou se caută
  //   { fel: 'refuz', motiv }
  function interpreteazaCantitate(text) {
    const t = curataCod(text);
    if (t === '') return { fel: 'cantitate', valoare: 1, confirmare: false };
    if (pareCod(t)) return { fel: 'cod_nou', cod: t };
    if (!/^[0-9]+([.,][0-9]+)?$/.test(t)) {
      return { fel: 'refuz', motiv: 'Scrie un număr de bucăți (de exemplu 1, 5, 12).' };
    }
    const valoare = Number(t.replace(',', '.'));
    if (!(valoare > 0)) return { fel: 'refuz', motiv: 'Cantitatea trebuie să fie mai mare decât 0.' };
    if (valoare > CANTITATE_MAXIMA) {
      return { fel: 'refuz', motiv: 'Prea mult: cel mult ' + CANTITATE_MAXIMA + ' bucăți la o scanare.' };
    }
    return { fel: 'cantitate', valoare: valoare, confirmare: valoare > CANTITATE_CONFIRMARE };
  }

  // Identificator unic, făcut pe laptop: același rând trimis de două ori se ia o singură dată.
  function genereazaId() {
    const c = (typeof crypto !== 'undefined') ? crypto : null;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID();
    const b = new Uint8Array(16);
    if (c && typeof c.getRandomValues === 'function') c.getRandomValues(b);
    else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  // Coada de netrimise. Fiecare rând are `id`; restul câmpurilor sunt ale paginii.
  // textSalvat = ce a dat serializeaza() data trecută (din localStorage); stricat → coadă goală.
  function creeazaCoada(textSalvat) {
    let randuri = [];
    if (textSalvat) {
      try {
        const v = JSON.parse(textSalvat);
        if (Array.isArray(v)) randuri = v.filter(r => r && typeof r.id === 'string' && r.id);
      } catch (e) { randuri = []; }
    }
    const gaseste = id => randuri.findIndex(r => r.id === id);

    return {
      // false dacă rândul nu are id sau e deja în coadă
      adauga(rand) {
        if (!rand || typeof rand.id !== 'string' || !rand.id) return false;
        if (gaseste(rand.id) >= 0) return false;
        randuri.push(Object.assign({}, rand, { incercari: 0 }));
        return true;
      },
      // trimis cu bine → scos din coadă
      confirma(id) {
        const i = gaseste(id);
        if (i < 0) return false;
        randuri.splice(i, 1);
        return true;
      },
      // trimiterea a eșuat → rămâne, cu o încercare în plus
      esuat(id) {
        const i = gaseste(id);
        if (i < 0) return false;
        randuri[i].incercari += 1;
        return true;
      },
      // ce trebuie retrimis, în ordinea scanării (copii, ca pagina să nu strice coada)
      deTrimis() { return randuri.map(r => Object.assign({}, r)); },
      numar() { return randuri.length; },
      serializeaza() { return JSON.stringify(randuri); },
    };
  }

  // ------------------------------------------------------------------ ecranul produsului (INV2-6)
  // Data din bază (AAAA-LL-ZZ...) → ZZ.LL.AAAA; gol → null.
  function dataRo(d) {
    if (!d) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d));
    return m ? m[3] + '.' + m[2] + '.' + m[1] : String(d);
  }

  function pretRo(x) {
    const n = Number(x);
    if (x === null || x === undefined || x === '' || !Number.isFinite(n)) return null;
    return n.toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  // Unitatea de măsură din TEAM, scrisă pe înțeles (măsurătoarea INV2-1 (3)).
  const UM = {
    BUC: 'BUCATĂ', SET: 'SET', COALA: 'COALĂ', CUT: 'CUTIE', CUTIE: 'CUTIE', TOP: 'TOP',
    PAC: 'PACHET', PACH: 'PACHET', ML: 'METRU LINIAR', PUNGA: 'PUNGĂ', ROLA: 'ROLĂ', BAX: 'BAX', BOR: 'BOR',
  };
  function etichetaUm(um) {
    const t = curataCod(um).toUpperCase().replace(/\.$/, '');
    if (!t) return null;
    return UM[t] || t;
  }

  // Rândurile tabelului de sub denumire: [[eticheta, text], ...].
  // Regula prețului (PLAN INV2, decizia 19): numele listei vine din bază (pret_lista = lista GESTIUNII).
  // Fără listă (Showroom azi, depozitele mereu) rândul de preț lipsește: aici prețul nu se arată.
  function liniiInfo(p) {
    p = p || {};
    const lista = typeof p.pret_lista === 'string' ? p.pret_lista.trim() : '';
    let textFurnizor;
    if (p.furnizor && p.furnizor_data) textFurnizor = p.furnizor + ' — factura din ' + dataRo(p.furnizor_data);
    else if (p.furnizor) textFurnizor = p.furnizor + ' (fără achiziție din 04.2024)';
    else textFurnizor = 'necunoscut (fără achiziție din 04.2024)';
    const r = [
      ['Ultimul furnizor (pe firmă)', textFurnizor],
      ['Ultima intrare în gestiunea asta', dataRo(p.ultima_intrare) || 'fără intrare din 04.2024'],
      ['Ultima vânzare în gestiunea asta', dataRo(p.ultima_vanzare) || 'fără vânzare din 04.2024'],
      ['Ultima vânzare pe firmă', dataRo(p.ultima_vanzare_firma) || 'fără vânzare din 04.2024'],
    ];
    if (lista) {
      const pret = pretRo(p.pret);
      const textPret = pret === null ? 'nu e în lista de prețuri'
        : pret + ' lei' + (p.pret_la ? ' — lista din ' + dataRo(p.pret_la) : '');
      r.unshift(['Preț de vânzare (lista ' + lista + ')', textPret]);
    }
    return r;
  }

  // Banda portocalie la un produs din altă categorie. La „Tot fără X” produsul E X; altfel textul de până acum.
  function mesajAltaCategorie(categorie) {
    const c = String(categorie === null || categorie === undefined ? '' : categorie).trim();
    const m = /^tot fără (.+)$/i.exec(c);
    const cap = m ? 'E ' + m[1] : 'Nu e ' + c;
    return cap + ' — nu se numără azi. Pune-l deoparte (dacă tastezi bucăți, se notează separat).';
  }

  // Banda galbenă pentru produsul găsit numai în istoricul firmei.
  function mesajVechi(p) {
    p = p || {};
    const cap = 'Produs vechi: ' + (p.cod_art || '') + (p.nume_art ? ' ' + p.nume_art : '');
    const d = dataRo(p.ultima_miscare);
    return cap + (d ? ', ultima mișcare ' + d : ', fără mișcare din 04.2024') + '. Se numără normal.';
  }

  // ------------------------------------------------------------------ blocarea la cod necunoscut (INV2-13, decizia 10)
  // Starea se poate salva (localStorage), ca F5 să nu scape de blocare.
  // laTasta(key): cât e blocat, orice tastă e „înghițită"; Enter după alte taste = o citire ratată → alarmă.
  // incearcaDeblocare(detaliuClick): numai un click adevărat de mouse (event.detail >= 1) deblochează.
  // INV2 R (decizia 20): la un cod necunoscut operatorul poate încerca până la 3 coduri de pe același produs.
  //   faza 'incercari' — ecran roșu CU butonul; codurile stau numai aici (nimic în coadă);
  //   'asteapta'       — după click pe buton: o singură citire (nesalvată; după F5 revine la 'incercari');
  //   'protocol'       — codurile au intrat în coadă; ecranul roșu de azi.
  // Un cod bun (gasit) șterge tot: codurile greșite se uită. incearcaDeblocare refuză cât sunt coduri nenotate.
  const INCERCARI_MAXIME = 3;
  const ASTEPTARE_COD_MS = 30000;
  const LIMITA_INCERCARI_MS = 600000;
  function creeazaBlocaj(textSalvat) {
    const gol = () => ({ blocat: false, cod: '', ratate: 0, faza: 'protocol', coduri: [], grup: '' });
    let st = gol();
    if (textSalvat) {
      try {
        const v = JSON.parse(textSalvat);
        if (v && v.blocat === true && typeof v.cod === 'string') {
          const coduri = Array.isArray(v.coduri)
            ? v.coduri.filter(c => c && typeof c.id === 'string' && c.id && typeof c.cod === 'string' && c.cod)
              .map(c => ({ id: c.id, cod: c.cod, moment: typeof c.moment === 'string' ? c.moment : '', notat: c.notat === true }))
            : [];
          st = {
            blocat: true, cod: v.cod,
            ratate: Number.isFinite(v.ratate) && v.ratate >= 0 ? v.ratate : 0,
            faza: Array.isArray(v.coduri) && v.faza === 'incercari' && coduri.length ? 'incercari' : 'protocol',
            coduri,
            // G (decizia 21 a): grupul = id-ul primului cod; starea salvată de pagina R nu-l are → coduri[0].id
            grup: typeof v.grup === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.grup) ? v.grup : (coduri.length ? coduri[0].id : ''),
          };
        }
      } catch (e) { /* stricat → neblocat */ }
    }
    let adunat = '';
    let asteapta = false;
    const nenotate = () => st.coduri.filter(c => !c.notat);
    return {
      blocheaza(cod) { st = { blocat: true, cod: curataCod(cod), ratate: 0, faza: 'protocol', coduri: [], grup: '' }; adunat = ''; asteapta = false; },
      eBlocat() { return st.blocat; },
      cod() { return st.cod; },
      citiriRatate() { return st.ratate; },
      faza() { return !st.blocat ? 'liber' : (asteapta ? 'asteapta' : st.faza); },
      incercare() { return st.coduri.length; },
      grup() { return st.grup || (st.coduri.length ? st.coduri[0].id : ''); },
      coduri() { return st.coduri.map(c => c.cod); },
      areCod(cod) { const c = curataCod(cod).trim(); return st.coduri.some(x => x.cod === c); },
      poateAltCod() { return st.blocat && st.faza === 'incercari' && st.coduri.length < INCERCARI_MAXIME; },
      noteazaNecunoscut(cod, id, moment) {
        const c = curataCod(cod).trim();
        asteapta = false; adunat = '';
        if (st.blocat && st.faza === 'protocol') return { fel: 'protocol' };
        if (st.blocat && st.coduri.some(x => x.cod === c)) return { fel: 'acelasi' };
        if (!st.blocat) st = { blocat: true, cod: c, ratate: 0, faza: 'incercari', coduri: [], grup: String(id) };
        st.cod = c;
        st.coduri.push({ id: String(id), cod: c, moment: String(moment || ''), notat: false });
        if (st.coduri.length >= INCERCARI_MAXIME) return { fel: 'protocol' };
        return { fel: 'incercare', numar: st.coduri.length };
      },
      armeaza(detaliuClick) {
        if (!(Number(detaliuClick) >= 1) || !this.poateAltCod()) return false;
        asteapta = true; adunat = '';
        return true;
      },
      dezarmeaza() { asteapta = false; adunat = ''; },
      laTasta(key) {
        if (!st.blocat) return { alarma: false };
        if (asteapta) {
          if (key === 'Escape') { asteapta = false; adunat = ''; return { alarma: false }; }
          if (key === 'Enter') {
            const c = curataCod(adunat).trim();
            adunat = '';
            if (!c) return { alarma: false };
            asteapta = false;
            return { alarma: false, citire: c };
          }
          if (typeof key === 'string' && key.length === 1) adunat += key;
          return { alarma: false };
        }
        if (key === 'Enter') {
          const avea = adunat.length > 0;
          adunat = '';
          if (avea) { st.ratate += 1; return { alarma: true }; }
          return { alarma: false };
        }
        if (typeof key === 'string' && key.length === 1) adunat += key;
        return { alarma: false };
      },
      gasit() {
        if (!st.blocat || st.faza !== 'incercari') return false;
        st = gol(); adunat = ''; asteapta = false;
        return true;
      },
      deNotat() { const g = st.grup || ''; return nenotate().map(c => ({ id: c.id, cod: c.cod, moment: c.moment, grup: g || c.id })); },
      marcheazaNotate() {
        st.coduri.forEach(c => { c.notat = true; });
        if (st.blocat) st.faza = 'protocol';
        asteapta = false; adunat = '';
      },
      expirat(acumMs) {
        if (!st.blocat || st.faza !== 'incercari' || !st.coduri.length) return false;
        const t = Date.parse(st.coduri[st.coduri.length - 1].moment);
        if (!Number.isFinite(t)) return true;
        return Number(acumMs) - t > LIMITA_INCERCARI_MS;
      },
      incearcaDeblocare(detaliuClick) {
        if (!st.blocat || !(Number(detaliuClick) >= 1)) return false;
        if (nenotate().length) return false;
        st = gol(); adunat = ''; asteapta = false;
        return true;
      },
      serializeaza() {
        if (!st.blocat) return JSON.stringify({ blocat: false, cod: '', ratate: 0 });
        return JSON.stringify(st);
      },
    };
  }

  // Rândurile de coadă pentru codurile unui produs nelămurit (id-urile sunt cele de la citire → fără dubluri).
  function randuriNecunoscute(coduri, sesiune) {
    return (coduri || []).map(c => ({ id: c.id, tip: 'necunoscut', sesiune, cod: c.cod, moment: c.moment, grup: c.grup || c.id }));
  }

  // Alarma: 3 bâzâituri (secunde de la pornire, durată, frecvență Hz).
  function planAlarma() {
    return [0, 0.5, 1].map(p => ({ pornire: p, durata: 0.35, frecventa: 130 }));
  }

  // „Caută produs” (INV2-20): ce facem cu textul din câmpul de căutare.
  // 8+ cifre = un cod de bare scanat acolo din greșeală → se caută ca la scanare; sub 3 caractere → prea scurt.
  function interpreteazaCautare(text) {
    const t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (/^[0-9]{8,}$/.test(t)) return { fel: 'cod_scanat', cod: t };
    if (t.length < 3) return { fel: 'prea_scurt' };
    return { fel: 'cauta', text: t };
  }

  return {
    CANTITATE_CONFIRMARE, CANTITATE_MAXIMA, LUNGIME_COD,
    curataCod, interpreteazaCantitate, genereazaId, creeazaCoada,
    dataRo, pretRo, etichetaUm, liniiInfo, mesajVechi, mesajAltaCategorie,
    creeazaBlocaj, planAlarma, interpreteazaCautare,
    INCERCARI_MAXIME, ASTEPTARE_COD_MS, LIMITA_INCERCARI_MS, randuriNecunoscute,
  };
}));
