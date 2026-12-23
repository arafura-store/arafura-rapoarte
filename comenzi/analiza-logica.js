// Analiza furnizorului, SCRISĂ — logica pură a paginii (PLAN.md, pașii CM-67; deciziile K107, K113, K115, K116).
// Fără rețea și fără pagină: merge și în browser (window.AnalizaLogica), și în node (require).
// Cifrele vin din bază (acțiunea furnizor_rezumat); aici se fac numai propozițiile. O propoziție e o listă de bucăți:
// text simplu, { b: text } (îngroșat) sau { cod, text } (un produs; pagina îl face legătură spre fișă).
(function (radacina, fabrica) {
  'use strict';
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else radacina.AnalizaLogica = m;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const RE_DATA = /^\d{4}-\d{2}-\d{2}/;
  function data(t) {                     // 'AAAA-LL-ZZ…' -> 'ZZ.LL.AAAA'; altceva -> ''
    const s = t === null || t === undefined ? '' : String(t);
    return RE_DATA.test(s) ? s.slice(8, 10) + '.' + s.slice(5, 7) + '.' + s.slice(0, 4) : '';
  }
  function deZile(n) {                   // „1 zi”, „14 zile”, „28 de zile”
    n = Number(n) || 0;
    const k = Math.abs(Math.round(n)) % 100;
    if (Math.abs(n) === 1) return n + ' zi';
    return n + ((k >= 20 || (k === 0 && n !== 0)) ? ' de zile' : ' zile');
  }
  function nr(x, z) {                    // număr românesc, fără zerouri inutile
    const v = Number(x);
    if (!Number.isFinite(v)) return '0';
    return v.toLocaleString('ro-RO', { maximumFractionDigits: z === undefined ? 1 : z });
  }
  function lei(x) {
    const v = Number(x);
    return (Number.isFinite(v) ? v : 0).toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' lei';
  }
  // K115: sumele din text, rotunjite la leu („11.659 lei”)
  function leiR(x) {
    const v = Number(x);
    const r = Number.isFinite(v) ? Math.round(v) : 0;
    return (r === 0 ? 0 : r).toLocaleString('ro-RO', { maximumFractionDigits: 0 }) + ' lei';
  }
  // „1 produs”, „17 produse”, „232 de produse” (aceeași regulă ca deZile)
  function cuDe(n, unu, multe) {
    n = Math.round(Number(n) || 0);
    if (n === 1) return '1 ' + unu;
    const k = Math.abs(n) % 100;
    return n.toLocaleString('ro-RO') + ((k >= 20 || (k === 0 && n !== 0)) ? ' de ' : ' ') + multe;
  }
  // K113: partea dintr-un întreg, în cuvinte când e rotundă
  function fractie(parte, intreg) {
    const p = Number(parte), i = Number(intreg);
    if (!Number.isFinite(p) || !Number.isFinite(i) || i <= 0) return '';
    const f = p / i;
    if (f >= 0.9) return 'aproape tot';
    if (f >= 0.7) return 'cam trei sferturi';
    if (f >= 0.6) return 'cam două treimi';
    if (f >= 0.45) return 'cam jumătate';
    if (f >= 0.3) return 'cam o treime';
    if (f >= 0.22) return 'cam un sfert';
    if (f >= 0.01) return Math.round(f * 100) + '%';
    return 'sub 1%';
  }
  const lista = x => Array.isArray(x) ? x : [];
  const obj = x => (x && typeof x === 'object' && !Array.isArray(x)) ? x : {};
  const num = x => { const v = Number(x); return Number.isFinite(v) ? v : 0; };

  // ----------------------------------------------------------------- parametrii din formular / adresă
  // f = { furnizor, stg, vz, familie } (texte); citesteZile vine din ComenziLogica (aceleași mesaje ca în Comenzi)
  function parametri(f, citesteZile, lim) {
    f = f || {};
    lim = lim || { stgMin: 30, stgMax: 365, vzMin: 14, vzMax: 365 };
    const furnizor = String(f.furnizor || '').trim();
    if (!furnizor) return { eroare: 'Alege furnizorul.' };
    const zs = citesteZile(f.stg, lim.stgMin, lim.stgMax, 'stagnare');
    if (zs.eroare) return { eroare: zs.eroare };
    const zv = citesteZile(f.vz, lim.vzMin, lim.vzMax, 'vanzari');
    if (zv.eroare) return { eroare: zv.eroare };
    const p = { furnizor, zile_stagnare: zs.zile, zile_vanzari: zv.zile };
    const fam = String(f.familie || '').trim();
    if (fam) p.familie = fam;
    return p;
  }

  function numeLoc(cod, locuri) {
    const c = cod === null || cod === undefined ? '' : String(cod);
    const l = lista(locuri).find(x => String(x.loc) === c);
    return l ? String(l.nume || l.scurt || c) : c;
  }

  // „Stagnează”, propoziția a doua: cât stă blocat față de cât vindem într-o lună
  function catVindem(blocat, peLuna, zileVz) {
    const pl = num(peLuna);
    if (pl <= 0) return 'În ultimele ' + deZile(zileVz) + ' n-am vândut nimic de la acest furnizor.';
    const r = num(blocat) / pl;
    const cat = '(' + leiR(pl) + ' pe lună, la prețul de achiziție).';
    if (r < 0.75) return 'E mai puțin decât vindem într-o lună ' + cat;
    if (r <= 1.3) return 'E cam cât vindem într-o lună întreagă ' + cat;
    return 'E cât vindem în aproximativ ' + r.toLocaleString('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' luni ' + cat;
  }

  // ----------------------------------------------------------------- analiza scrisă (K113; textele din PLAN.md)
  const MAX_NUME = 70;
  function produs(cod, nume) {
    const c = cod === null || cod === undefined ? '' : String(cod);
    let t = nume === null || nume === undefined || String(nume).trim() === '' ? c : String(nume).trim();
    if (t.length > MAX_NUME) t = t.slice(0, MAX_NUME) + '…';
    return { cod: c, text: t };
  }
  // „⟦p1⟧ (X), ⟦p2⟧ (Y) și ⟦p3⟧ (Z)” — bucăți, cu despărțitorii între ele
  function enumera(elemente) {
    const out = [];
    elemente.forEach((e, i) => {
      if (i > 0) out.push(i === elemente.length - 1 ? ' și ' : ', ');
      out.push(...e);
    });
    return out;
  }
  const P = n => cuDe(n, 'produs', 'produse');
  const B = n => cuDe(Math.round(num(n)), 'bucată', 'bucăți');
  const IN_MAG = n => (Math.round(num(n)) === 1 ? 'într-un magazin' : 'în ' + cuDe(n, 'magazin', 'magazine'));   // „într-un magazin”, „în 3 magazine”

  function analizaScrisa(z) {
    z = obj(z);
    const N = num(z.zile_stagnare) || 90, V = num(z.zile_vanzari) || 60;
    const locuri = lista(z.locuri);
    const LOC = c => numeLoc(c, locuri);
    const reg = obj(z.reguli);
    const rMinVz = num(reg.min_zile_vanzare) || 3, rMinMarfa = num(reg.min_zile_marfa) || 14, rLuna = num(reg.zile_luna) || 30;
    const vz = obj(z.vanzari);
    const furnizor = String(z.furnizor === null || z.furnizor === undefined ? '' : z.furnizor);
    const titlu = (furnizor || 'Furnizorul') + (z.familie ? ', familia ' + z.familie : '') + ' — ce trebuie să știi';
    const cap = P(z.nr_produse) + '. Datele sunt la ' + data(z.data_d) + '. Vânzările sunt din ' + data(vz.de_la) + ' până la '
      + data(vz.pana_la) + ' (' + deZile(V) + '). Marfa e stagnantă după ' + deZile(N) + ' fără vânzare.';
    const nota = 'Sumele despre marfă sunt la prețul de achiziție, fără TVA (cât am plătit furnizorului). Pierderile din lipsuri sunt '
      + 'la prețul de raft, cu TVA (cât am fi încasat). Pagina doar arată situația: nu mută și nu comandă nimic.';

    const marfa = obj(z.marfa), st = obj(z.stagneaza), dm = obj(z.de_mutat), L = obj(z.lipsuri), ng = obj(z.negative), ni = obj(z.niciodata);
    const puncte = [];

    // ---- 1. Stagnează (întotdeauna)
    {
      const pr = [];
      const mv = num(marfa.valoare);
      if (mv <= 0) pr.push(['Nu avem acum marfă de la acest furnizor, nici în magazine, nici în depozit.']);
      else if (num(st.nr_produse) <= 0) pr.push(['Nicio marfă nu stă de ' + deZile(N) + ' fără vânzare. Avem marfă de ' + leiR(mv) + ', fără TVA.']);
      else {
        const fr = fractie(st.valoare, mv);
        pr.push(['Din marfa pe care o avem (' + leiR(mv) + ', fără TVA), ', { b: leiR(st.valoare) + (fr ? ' (' + fr + ')' : '') },
          ' n-au avut nicio vânzare de ' + deZile(N) + ': ' + P(st.nr_produse) + ', ' + B(st.buc) + '.']);
        pr.push([catVindem(st.valoare, marfa.vandut_cost_luna, V)]);
        const dep = obj(st.depozit);
        if (num(dep.valoare) > 0) pr.push(['Din acești bani, ' + leiR(dep.valoare) + ' stau în depozit: marfă care nu s-a vândut nicăieri în firmă.']);
        const m1 = lista(st.pe_locuri).map(obj).find(x => x.loc !== '*');
        if (m1 && num(m1.valoare) > 0) pr.push(['Dintre magazine, cel mai mult stă la ' + LOC(m1.loc) + ' (' + leiR(m1.valoare) + ').']);
        const top = lista(st.top).slice(0, 3).map(obj);
        if (top.length) pr.push(['Cele mai mari sume blocate: '].concat(enumera(top.map(t => [produs(t.cod_art, t.nume_art), ' (' + leiR(t.valoare) + ')'])), ['.']));
      }
      puncte.push({ cheie: 'stagneaza', titlu: 'Stagnează', propozitii: pr });
    }

    // ---- 2. De mutat în alt magazin (numai când are ceva)
    if (num(dm.nr_produse) > 0) {
      const pr = [[{ b: leiR(dm.valoare) }, ' din marfa blocată (' + P(dm.nr_produse) + ') se vând în alt magazin. Mută-le acolo înainte să comanzi din nou.']];
      lista(dm.top).slice(0, 2).map(obj).forEach((t, i) => {
        const spre = obj(t.spre);
        pr.push([i === 0 ? 'De exemplu: ' : 'La fel: ', produs(t.cod_art, t.nume_art),
          ' stă la ' + LOC(t.loc) + ' (' + B(t.buc) + ') și se vinde la ' + LOC(spre.loc) + '.']);
      });
      puncte.push({ cheie: 'de_mutat', titlu: 'De mutat în alt magazin', propozitii: pr });
    }

    // ---- 3. Lipsuri (întotdeauna)
    {
      const pr = [];
      const n = num(L.nr_produse), pl = num(L.pierdere_luna), pd = obj(L.pe_drum), npd = num(pd.nr_produse);
      if (n <= 0 && npd <= 0) pr.push(['Niciun produs care se vinde regulat nu lipsește acum din magazine.']);
      else {
        if (n > 0) {
          pr.push([P(n) + (n === 1 ? ' care se vinde regulat e la zero ' : ' care se vând regulat sunt la zero ') + IN_MAG(L.nr_locuri)
            + '. Pierdem aproximativ ', { b: leiR(pl) + ' pe lună' }, ' (la prețul de raft, cu TVA).']);
          const pl0 = lista(L.pe_locuri).map(obj);
          if (pl > 0 && pl0.length) {
            if (num(pl0[0].pierdere_luna) >= 0.6 * pl) pr.push(['Aproape totul e la ', { b: LOC(pl0[0].loc) }, '.']);
            else if (pl0.length >= 2) {
              pr.push(['Cel mai mult la ' + LOC(pl0[0].loc) + ' (~' + leiR(pl0[0].pierdere_luna) + ' pe lună) și la ' + LOC(pl0[1].loc)
                + ' (~' + leiR(pl0[1].pierdere_luna) + ' pe lună).']);
            }
          }
          const top = lista(L.top).map(obj).filter(t => num(t.pierdere_luna) > 0).slice(0, 3);
          if (top.length) {
            pr.push(['Cele mai mari pierderi: '].concat(enumera(top.map(t => [produs(t.cod_art, t.nume_art),
              ' la ' + LOC(t.loc) + ' (~' + leiR(t.pierdere_luna) + ' pe lună)'])), ['.']));
          }
          const ps = obj(L.pe_surse);
          const sursa = (k, unu, multe) => {
            const s = obj(ps[k]); const k_ = num(s.nr_produse);
            if (k_ > 0) pr.push([P(k_) + (k_ === 1 ? unu : multe) + ' (~' + leiR(s.pierdere_luna) + ' pe lună).']);
          };
          sursa('din_depozit', ' e în depozit: trebuie doar trimis', ' sunt în depozit: trebuie doar trimise');
          sursa('din_alt_magazin', ' stă nevândut în alt magazin: se poate muta', ' stau nevândute în alt magazin: se pot muta');
          sursa('de_comandat', ' nu mai e nicăieri: e de comandat', ' nu mai sunt nicăieri: sunt de comandat');
        }
        if (npd > 0) {
          if (n > 0) pr.push([npd === 1 ? 'Încă un produs lipsește, dar marfa e deja pe drum.' : 'Alte ' + P(npd) + ' lipsesc, dar marfa e deja pe drum.']);
          else pr.push([P(npd) + (npd === 1 ? ' lipsește' : ' lipsesc') + ', dar marfa e deja pe drum.']);
        }
      }
      const tr = obj(L.trecut);
      if (num(tr.pierdere) >= 1) {
        pr.push(['În ultimele ' + deZile(V) + ' am pierdut deja aproximativ ' + leiR(tr.pierdere) + ' (cu TVA) din zilele în care marfa a lipsit de pe raft.']);
      }
      const dp = num(obj(L.depozit).nr_produse);
      if (dp > 0) pr.push([dp === 1 ? 'În depozit lipsește un produs care se vinde en gros.' : 'În depozit lipsesc ' + P(dp) + ' care se vând en gros.']);
      const fp = num(L.fara_pret);
      if (fp > 0) pr.push([P(fp) + (fp === 1 ? ' lipsă n-are preț de raft și nu intră în sumă.' : ' lipsă n-au preț de raft și nu intră în sumă.')]);
      puncte.push({ cheie: 'lipsuri', titlu: 'Lipsuri', propozitii: pr });
    }

    // ---- 4. Negative (întotdeauna)
    {
      const pr = [];
      const n = num(ng.nr_produse);
      if (n <= 0) pr.push(['Nu sunt negative.']);
      else {
        pr.push([P(n) + (n === 1 ? ' are' : ' au') + ' stoc negativ (' + B(ng.buc) + ', ' + leiR(ng.valoare) + ' fără TVA).']);
        const pl = lista(ng.pe_locuri).map(obj);
        const numeG = x => String(x.nume || x.gestiune || '');
        if (pl.length === 1) pr.push(['Toate sunt la ' + numeG(pl[0]) + '.']);
        else if (pl.length > 1) pr.push(['Cele mai multe sunt la ' + numeG(pl[0]) + ' (' + P(pl[0].nr_produse) + ').']);
        pr.push(['Sunt greșeli de evidență. Reglează-le înainte de comandă, altfel socoteala comenzii iese greșită.']);
        const top = lista(ng.top).slice(0, 3).map(obj);
        if (top.length) pr.push(['Cele mai mari: '].concat(enumera(top.map(t => [produs(t.cod_art, t.nume_art), ' la ' + numeG(t) + ' (' + nr(t.stoc) + ' buc.)'])), ['.']));
      }
      puncte.push({ cheie: 'negative', titlu: 'Negative', propozitii: pr });
    }

    // ---- 5. Netrimise niciodată (numai când are ceva)
    if (num(ni.nr_produse) > 0) {
      const n = num(ni.nr_produse);
      const pr = [[P(n) + (n === 1 ? ' se vinde' : ' se vând') + ' în alte magazine, dar în unele magazine n-' + (n === 1 ? 'a' : 'au') + ' ajuns niciodată.']];
      const pl = lista(ni.pe_locuri).map(obj);
      if (pl.length) pr.push(['Cele mai multe lipsesc la ' + LOC(pl[0].loc) + ' (' + P(pl[0].nr_produse) + ').']);
      const t = obj(lista(ni.top)[0]);
      if (t.cod_art) {
        const unde = lista(t.lipseste_in).map(LOC);
        pr.push(['De încercat: ', produs(t.cod_art, t.nume_art), ' — vândut ' + B(t.vandut_altii) + ' ' + IN_MAG(t.nr_locuri_care_vand)
          + '; n-a fost niciodată la ' + unde.slice(0, 3).join(', ') + (unde.length > 3 ? ' și altele' : '') + '.']);
      }
      puncte.push({ cheie: 'niciodata', titlu: 'Netrimise niciodată', propozitii: pr });
    }

    // ---- 6. Ce e de făcut (întotdeauna)
    {
      const pr = [];
      const ps = obj(L.pe_surse);
      const k = s => num(obj(ps[s]).nr_produse);
      if (k('din_depozit') > 0) {
        pr.push([k('din_depozit') === 1 ? 'Trimite din depozit produsul care lipsește în magazine.'
          : 'Trimite din depozit cele ' + P(k('din_depozit')) + ' care lipsesc în magazine.']);
      }
      if (k('din_alt_magazin') > 0) {
        pr.push([k('din_alt_magazin') === 1 ? 'Mută produsul lipsă din magazinul unde stă nevândut.'
          : 'Mută cele ' + P(k('din_alt_magazin')) + ' lipsă din magazinele unde stau nevândute.']);
      }
      if (k('de_comandat') > 0) {
        const pl0 = obj(lista(L.pe_locuri)[0]);
        const maiAles = num(L.pierdere_luna) > 0 && num(pl0.pierdere_luna) >= 0.5 * num(L.pierdere_luna) ? ', mai ales pentru ' + LOC(pl0.loc) : '';
        pr.push([(k('de_comandat') === 1 ? 'Comandă produsul lipsă care nu mai e nicăieri'
          : 'Comandă cele ' + P(k('de_comandat')) + ' lipsă care nu mai sunt nicăieri') + maiAles + '.']);
      }
      const tfv = lista(st.top_fara_vanzare).slice(0, 3).map(obj);
      if (tfv.length) {
        pr.push(['Nu mai comanda '].concat(enumera(tfv.map(t => [produs(t.cod_art, t.nume_art)])),
          [' până nu se vinde ce avem: ' + (tfv.length === 1 ? 'nu s-a vândut' : 'nu s-au vândut') + ' nicăieri în ' + deZile(V) + '.']));
      }
      if (num(dm.nr_produse) > 0) pr.push(['Mută marfa blocată acolo unde se vinde (' + leiR(dm.valoare) + ').']);
      if (num(ng.nr_produse) > 0) pr.push(['Reglează negativele înainte de comandă.']);
      if (!pr.length) pr.push(['Nimic urgent la acest furnizor.']);
      puncte.push({ cheie: 'de_facut', titlu: 'Ce e de făcut', propozitii: pr });
    }

    const cum = [
      'Stagnează = magazinul are marfa de cel puțin ' + deZile(N) + ' și în aceste zile n-a vândut nimic și n-a primit marfă.',
      'Lipsă = produs vândut în cel puțin ' + deZile(rMinVz) + ' diferite din ultimele ' + deZile(V) + ', care a stat pe raft cel puțin '
        + deZile(rMinMarfa) + ' și acum e la zero, fără marfă pe drum.',
      'Pierderea pe lună = câte bucăți vindea magazinul pe zi cât a avut marfa × ' + deZile(rLuna) + ' × prețul de raft cu TVA. '
        + 'E o socoteală aproximativă.',
    ];
    return { titlu, cap, nota, puncte, cum };
  }

  // o propoziție (listă de bucăți) ca text simplu
  function textBucati(prop) {
    return lista(prop).map(b => (b && typeof b === 'object') ? String(b.b !== undefined ? b.b : b.text) : String(b)).join('');
  }
  // tot textul, fără formatare, de lipit într-un mesaj
  function textSimplu(a) {
    a = obj(a);
    const r = [a.titlu, a.cap, a.nota, ''];
    lista(a.puncte).forEach((p, i) => r.push((i + 1) + '. ' + p.titlu + '. ' + lista(p.propozitii).map(textBucati).join(' ')));
    r.push('', 'Cum s-au socotit cifrele: ' + lista(a.cum).join(' '));
    return r.join('\n');
  }

  return { parametri, numeLoc, data, deZile, nr, lei, leiR, cuDe, fractie, catVindem, analizaScrisa, textBucati, textSimplu };
}));
