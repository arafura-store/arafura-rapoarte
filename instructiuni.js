// ARAFURA — instrucţiuni de folosire, câte una pe fiecare pagină (PLAN.md, deciziile 100–110).
// Se schimbă NUMAI textele de aici; logica e în app.js. Fiecare text e HTML simplu, scris de noi:
// numai p, ul, ol, li, dl, dt, dd, strong, em, code, br, span (atribut permis: class).
// Fără telefoane, e-mailuri, cifre reale sau nume de furnizori (depozitul paginii e public).
window.ARAFURA_INSTRUCTIUNI = {
  sectiuni: [
    { cheie: 'laCe',      titlu: 'La ce foloseşte pagina' },
    { cheie: 'pasCuPas',  titlu: 'Pas cu pas: ce faci tu şi ce face pagina' },
    { cheie: 'rationament', titlu: 'Cum gândeşte programul (raţionamentul)' },
    { cheie: 'cifre',     titlu: 'Ce înseamnă fiecare coloană / cifră' },
    { cheie: 'filtre',    titlu: 'Cum se filtrează şi se descarcă' },
    { cheie: 'atentie',   titlu: 'Ce faci când vezi roşu / o atenţionare' },
    { cheie: 'intrebari', titlu: 'Întrebări frecvente' },
  ],

  // pagini lăsate cu bună ştiinţă fără instrucţiuni (o vede numai administratorul)
  faraText: ['activitate'],

  comun: `
    <ul>
      <li>Banda de sub titlu arată din ce date e făcută pagina şi până la ce zi. O sursă marcată cu altă culoare înseamnă date mai vechi de 8 zile sau date de zile diferite: cifrele pot fi rămase în urmă.</li>
      <li>Click pe capul unei coloane sortează lista; al doilea click întoarce ordinea.</li>
      <li>Click pe rândul unui produs deschide fişa lui; butonul „Înapoi" al browserului te aduce în acelaşi loc din listă.</li>
      <li>Listele lungi au câte 200 de rânduri pe pagină („Înainte →").</li>
      <li>„Descarcă lista" ia toate rândurile alese cu filtrele, nu numai pe cele de pe ecran, într-un fişier care se deschide în Excel.</li>
      <li>Filtrele rămân în adresa paginii: adresa se poate păstra sau trimite unui coleg.</li>
      <li>În magazine preţul de raft e cu TVA, în depozite fără TVA; costul e totdeauna fără TVA.</li>
      <li>Când ceva nu e limpede, vorbeşte cu Eugen.</li>
      <li>Butonul „Scrie o problemă sau o idee”, sus pe orice pagină: scrii ce nu merge sau ce ai vrea altfel; pagina de pe care scrii se reţine singură.</li>
    </ul>`,

  pagini: {
    'pe-scurt': {
      laCe: `
        <p>Privirea de ansamblu asupra firmei: stoc, vânzări, lipsuri, stocuri negative şi marfă care nu se vinde. De aici sari în celelalte pagini.</p>`,
      cifre: `
        <p>Sus: „Date la …" = ziua din care sunt cifrele; „Recalculat …" = când s-au socotit.</p>
        <dl>
          <dt>Stoc total (la cost)</dt><dd>toată marfa din magazine şi depozite, la preţul de achiziţie, fără TVA.</dd>
          <dt>Stoc preţ vânzare – magazine / – depozite</dt><dd>aceeaşi marfă la preţul de vânzare: în magazine cu TVA, în depozite fără TVA. De aceea nu se adună cu „Stoc total".</dd>
          <dt>Vânzări 8 săpt. (magazine)</dt><dd>ce s-a vândut în cele 6 magazine (bon, factură, aviz) în ultimele 8 săptămâni, socotit la preţul de raft de acum, cu TVA.</dd>
          <dt>Lipsă / Pe terminate</dt><dd>câte produse care se vând constant lipsesc sau se termină în magazine (vezi pagina „Lipsuri").</dd>
          <dt>Stoc negativ total (magazine)</dt><dd>câte poziţii au stoc sub zero în magazine (vezi „Stocuri negative").</dd>
          <dt>Stoc fără vânzare (la cost)</dt><dd>marfa care stă pe stoc fără să se vândă; rândul mic „marfă nouă, nenumărată" = marfa care nu avea stoc la începutul celor 8 săptămâni, deci nu se socoteşte la stagnare. Click pe cartelă sau pe „Stoc total" deschide „Marfă care stagnează".</dd>
          <dt>Pierdere pe săptămână (lipsă)</dt><dd>cât se estimează că nu se vinde pe săptămână din cauza produselor care lipsesc, la preţul de raft cu TVA.</dd>
        </dl>
        <p><strong>Vânzări pe săptămână, pe magazin</strong> — câte un rând pe săptămână (prima zi a săptămânii), cu totalul pe 8 săptămâni şi media pe săptămână.</p>
        <p><strong>Stoc fără vânzare</strong> — pe gestiuni şi pe primii 10 furnizori.</p>`,
      filtre: `
        <ul>
          <li>Pagina nu are filtre şi nici descărcare.</li>
          <li>Cartelele şi rândurile sunt scurtături: click pe „Lipsă" deschide „Lipsuri" numai cu lipsurile; click pe o gestiune sau pe un furnizor deschide „Marfă care stagnează" filtrată pe ea.</li>
        </ul>`,
      atentie: `
        <ul>
          <li>Cartela <span class="aj-rosu">roşie</span> şi cele <span class="aj-portocaliu">portocalii</span> nu sunt greşeli: sunt lucruri de urmărit. Click pe „Lipsă" sau „Pe terminate" şi vezi lista.</li>
          <li>Mesajul roşu „Nu s-au încărcat date de vânzări pe săptămână": reîncarcă pagina (Ctrl+F5); dacă rămâne, spune-i lui Eugen.</li>
        </ul>`,
      intrebari: `
        <dl>
          <dt>De ce cifrele nu sunt de azi?</dt><dd>Se socotesc din fişele scoase din program şi încărcate automat; „Date la …" arată ziua lor, „Recalculat …" când s-au socotit.</dd>
          <dt>De ce „Stoc total" nu e suma celor două cartele de vânzare?</dt><dd>„Stoc total" e la cost, celelalte la preţ de vânzare (magazinele chiar cu TVA).</dd>
        </dl>`,
    },

    'lipsuri': {
      laCe: `
        <p>Produsele care se vând constant într-un magazin şi care lipsesc sau se termină, împreună cu locul de unde se pot aduce.</p>`,
      cifre: `
        <p>Intră în listă numai <strong>marfa de rulaj</strong>: vândută în acel magazin în cel puţin 4 din ultimele 8 săptămâni şi cu marfă (stoc + pe drum) pentru mai puţin de 2 săptămâni. De aceea un produs fără stoc care se vinde rar <em>nu</em> apare.</p>
        <dl>
          <dt>Pe drum</dt><dd>marfa plecată din depozit spre acel magazin şi încă neintrată.</dd>
          <dt>Ritm/săpt.</dt><dd>vânzarea din ultimele 8 săptămâni împărţită la 8.</dd>
          <dt>Acoperire</dt><dd>pentru câte săptămâni ajunge marfa (stoc + pe drum) la ritmul de vânzare.</dd>
          <dt>Stare</dt><dd><span class="badge lipsa">Lipsă</span> = nu mai e nimic, nici pe drum; <span class="badge termin">Pe terminate</span> = ajunge pentru mai puţin de 2 săptămâni; <span class="badge negativ">Stoc negativ – de verificat</span> = programul arată stoc sub zero.</dd>
          <dt>Sursă</dt><dd>„Din depozit" = depozitul are destul; „Din alt magazin" = alt magazin are în plus; „De comandat" = nu e nicăieri, trebuie comandat la furnizor.</dd>
          <dt>Pierdere/săpt.</dt><dd>numai la „Lipsă": vânzarea pierdută pe săptămână, la preţul de raft cu TVA.</dd>
        </dl>
        <p><strong>Sumar pe magazine</strong> — câte produse sunt pe fiecare stare şi sursă, plus pierderea.</p>`,
      filtre: `
        <ul>
          <li><strong>Magazin</strong>, <strong>Furnizor</strong>, <strong>Familie</strong> (cu căutare în listă), <strong>Grupă</strong>, căutarea după cod, cod de bare sau denumire.</li>
          <li><strong>Vedere</strong>: toate, doar lipsă, doar pe terminate sau stoc negativ. <strong>De unde se aduce</strong>: din depozit, din alt magazin sau de comandat.</li>
          <li>Sumarul de sus ţine cont de filtre, în afară de „Vedere".</li>
          <li>Lista porneşte cu pierderea cea mai mare sus.</li>
        </ul>`,
      atentie: `
        <ul>
          <li><span class="badge lipsa">Lipsă</span> „Din depozit": cere marfa la depozit. „Din alt magazin": cere-o de la magazinul care are în plus. „De comandat": spune-i celui care face comenzile.</li>
          <li><span class="badge termin">Pe terminate</span>: pune produsul pe lista de comandă, înainte să se termine.</li>
          <li><span class="badge negativ">Stoc negativ – de verificat</span>: numără produsul la raft şi spune-i lui Eugen (vezi pagina „Stocuri negative").</li>
        </ul>`,
      intrebari: `
        <dl>
          <dt>Un produs nu e pe raft, dar nu apare în listă. De ce?</dt><dd>Nu se vinde constant (mai puţin de 4 din 8 săptămâni) sau e pe drum destul.</dd>
          <dt>Ce diferenţă e faţă de pagina „Stocuri negative"?</dt><dd>Aici apar numai produsele de rulaj; acolo apar toate produsele cu stoc sub zero.</dd>
        </dl>`,
    },

    'stagneaza': {
      laCe: `
        <p>Marfa care stă pe stoc fără să se vândă: bani blocaţi şi raft ocupat.</p>`,
      cifre: `
        <p>Un produs <strong>stagnează</strong> când are stoc, nu s-a vândut nimic în perioada aleasă şi avea stoc şi la începutul perioadei. În magazin se uită la vânzarea magazinului; în depozit, la vânzarea pe toată firma.</p>
        <p>Câteva familii care nu sunt marfă de vânzare (de exemplu producţia) nu se socotesc deloc la stagnare.</p>
        <p><strong>Marfă nouă</strong> = are stoc acum, dar nu avea la începutul perioadei; de aceea nu se numără la stagnare. Rândul de sub titlu arată câte poziţii şi ce valoare sunt în fiecare.</p>
        <dl>
          <dt>Preţ achiziţie</dt><dd>preţul ultimei facturi, fără TVA.</dd>
          <dt>Ultima factură</dt><dd>data ultimei facturi; furnizorul apare când ţii mouse-ul pe dată.</dd>
          <dt>Ultima intrare</dt><dd>când a intrat ultima dată marfa în gestiune (corecţiile de inventar nu se socotesc intrare).</dd>
          <dt>Val. cost</dt><dd>stocul la cost, fără TVA.</dd>
          <dt>Ult. vz. gest. / Ult. vz. firmă</dt><dd>ultima vânzare în această gestiune / oriunde în firmă.</dd>
        </dl>`,
      filtre: `
        <ul>
          <li><strong>Gestiune</strong>, <strong>Furnizor</strong>, <strong>Familie</strong>, <strong>Grupă</strong>, căutare.</li>
          <li><strong>Perioadă</strong>: 8, 4, 2 sau 1 săptămână, sau „Peste 6 luni (sau niciodată)".</li>
          <li><strong>Mod</strong>: „Stagnează" sau „Marfă nouă".</li>
          <li>Lista porneşte cu valoarea cea mai mare sus.</li>
        </ul>`,
      atentie: `
        <ul>
          <li>Pagina nu are roşu. Începe cu produsele din capul listei (valoarea cea mai mare): verifică dacă sunt la vedere pe raft, cu preţ pus, şi spune-i lui Eugen ce propui (mutare în alt magazin, reducere, retur la furnizor).</li>
        </ul>`,
      intrebari: `
        <dl>
          <dt>Ce e „Marfă nouă, nenumărată" de sub titlu?</dt><dd>Marfă care nu avea stoc la începutul perioadei, deci nu se socoteşte la stagnare. O vezi cu „Mod: Marfă nouă".</dd>
          <dt>De ce nu apare un produs primit săptămâna trecută?</dt><dd>E marfă nouă: alege „Mod: Marfă nouă".</dd>
          <dt>De ce acelaşi produs apare de mai multe ori?</dt><dd>Câte un rând pentru fiecare gestiune în care stă.</dd>
          <dt>De ce suma de aici e alta decât pe „Pe scurt"?</dt><dd>Pe „Pe scurt" e totul pe 8 săptămâni; aici se aplică filtrele şi perioada alese.</dd>
        </dl>`,
    },

    'stocuri-negative': {
      laCe: `
        <p>Produsele cu stoc sub zero în program: s-a vândut ceva ce programul nu ştia că e pe raft. Sunt de lămurit, nu de ignorat.</p>`,
      cifre: `
        <dl>
          <dt>Pe gestiuni</dt><dd>câte poziţii şi câte bucăţi sunt sub zero în fiecare gestiune.</dd>
          <dt>Cauze probabile</dt><dd>o presupunere a programului, de verificat la raft: „Set/bucată (BUC)" = produs vândut la bucată dintr-un set; „Marfă în depozit" = produsul e în depozit, probabil nu s-a făcut transferul; „Fără intrare" = produsul n-a intrat niciodată în gestiune; „Necunoscută".</dd>
          <dt>Top produse cu stoc negativ</dt><dd>primele 50 de produse, câte un rând pe magazin: bucăţile sub zero, totalul produsului, valoarea la cost, în câte din ultimele 12 săptămâni a fost pe minus şi cât stoc e în depozit.</dd>
          <dt>Nivelul săptămânal</dt><dd>graficul arată cum a crescut sau a scăzut stocul negativ de la o săptămână la alta.</dd>
          <dt>Reglări lunare (inventariere)</dt><dd>corecţiile de inventar pe lună: ce s-a adăugat la stoc (intrate) şi ce s-a scăzut (ieşite).</dd>
          <dt>Lista produselor</dt><dd>toate poziţiile pe minus; „Negativ din" = de când e pe minus, „Săpt. la rând" = de câte săptămâni.</dd>
        </dl>`,
      filtre: `
        <ul>
          <li><strong>Gestiune</strong> (şi depozitele), <strong>Furnizor</strong>, <strong>Familie</strong>, <strong>Grupă</strong>, căutare, <strong>Cauză probabilă</strong>.</li>
          <li><strong>Afişare</strong>: topul ordonat după bucăţi lipsă, după valoare sau după recurenţă (de câte ori a fost pe minus).</li>
          <li>„Descarcă lista" ia lista de jos, nu topul.</li>
        </ul>`,
      atentie: `
        <ul>
          <li>Cifrele <span class="aj-rosu">roşii</span> sunt cantităţi sub zero.</li>
          <li>„Set/bucată": verifică dacă setul a fost desfăcut în program înainte de vânzare.</li>
          <li>„Marfă în depozit": verifică dacă marfa a ajuns în magazin fără transfer şi cere transferul.</li>
          <li>„Fără intrare" sau „Necunoscută": numără produsul la raft şi spune-i lui Eugen.</li>
        </ul>`,
      intrebari: `
        <dl>
          <dt>De ce topul are mai mult de 50 de rânduri?</dt><dd>Un produs negativ în mai multe magazine are câte un rând pe magazin.</dd>
          <dt>De ce graficul începe la 31.03.2026?</dt><dd>Balanţele lunare dinainte de martie 2026 nu au stocuri negative (sunt scoase după reglare). Istoria problemei se vede în reglările lunare.</dd>
          <dt>Am reglat produsul luna trecută. De ce e iar pe minus?</dt><dd>Cauza n-a dispărut (de exemplu, se vinde iar înainte de transfer). Caută cauza, nu doar regla.</dd>
        </dl>`,
    },

    'retururi': {
      laCe: `
        <p>Ce marfă au trimis magazinele înapoi la depozit şi cât înseamnă asta din marfa primită.</p>`,
      cifre: `
        <dl>
          <dt>Valoare retur</dt><dd>valoarea la cost, fără TVA, a mărfii returnate de magazin.</dd>
          <dt>Marfă primită</dt><dd>valoarea mărfii primite de magazin în aceeaşi perioadă (fără corecţiile de inventar).</dd>
          <dt>% din primită</dt><dd>cât din marfa primită s-a întors la depozit.</dd>
        </dl>
        <p><strong>Detaliu</strong> — câte un rând pe produs şi săptămână („Săpt." = prima zi a săptămânii), cu cantitatea şi valoarea la cost.</p>`,
      filtre: `
        <ul>
          <li><strong>Perioadă</strong>, <strong>Magazin</strong> şi <strong>Furnizor</strong> schimbă numai lista de jos („Detaliu").</li>
          <li>Sumarul de sus rămâne totdeauna pe ultimele 8 săptămâni şi pe toate magazinele.</li>
        </ul>`,
      atentie: `
        <ul>
          <li>Pagina nu are roşu. Un procent mare la un magazin înseamnă că primeşte marfă pe care nu o vinde: spune-i lui Eugen.</li>
        </ul>`,
      intrebari: `
        <dl>
          <dt>De ce sumarul nu se schimbă când aleg un magazin?</dt><dd>Sumarul e mereu pe toate magazinele, ca să le poţi compara.</dd>
          <dt>Ce legătură are cu „Magazin vs. depozit"?</dt><dd>Acolo se verifică dacă returul a intrat în depozit; aici se vede cât s-a returnat.</dd>
        </dl>`,
    },

    'stoc': {
      laCe: `
        <p>Cauţi orice produs şi vezi stocul lui: pe gestiuni (un rând pe produs şi gestiune) sau pe produs (un rând pe produs, cu toate gestiunile pe coloane).</p>`,
      cifre: `
        <p>Sus: „Selecţie" (câte poziţii; o poziţie = un produs într-o gestiune), „Bucăţi", „Valoare la cost", preţul de vânzare în magazine (cu TVA) şi în depozite (fără TVA).</p>
        <p><strong>Pe gestiuni:</strong></p>
        <dl>
          <dt>Stoc</dt><dd>bucăţile din gestiune; <span class="aj-rosu">roşu</span> = sub zero.</dd>
          <dt>Pe drum</dt><dd>marfa plecată din depozit spre magazin şi încă neintrată.</dd>
          <dt>Preţ achiziţie</dt><dd>preţul ultimei facturi, fără TVA (furnizorul şi data apar când ţii mouse-ul pe el).</dd>
          <dt>Adaos</dt><dd>cât e preţul de vânzare peste preţul de achiziţie, socotit fără TVA.</dd>
          <dt>Stare</dt><dd>lipsă / pe terminate / stoc negativ, ca în pagina „Lipsuri".</dd>
        </dl>
        <p><strong>Pe produs:</strong> câte o coloană de stoc pentru fiecare gestiune, „Total stoc" şi cele două preţuri de vânzare.</p>`,
      filtre: `
        <ul>
          <li><strong>Afişare</strong>: „Pe gestiuni" sau „Pe produs".</li>
          <li><strong>Gestiune</strong> (la „Pe produs" înseamnă: are stoc în gestiunea aceea), <strong>Furnizor</strong> şi <strong>Grupă</strong> (au şi „(fără …)"), <strong>Familie</strong>, căutare după cod, cod de bare sau o parte din denumire.</li>
          <li><strong>Stoc</strong>: „În stoc" (implicit), „Fără stoc" sau „Toate". La „Pe produs", „În stoc" = are stoc în cel puţin o gestiune sau marfă pe drum.</li>
          <li><strong>Vedere</strong>: liste gata făcute — stagnează, lipsă, pe terminate, stoc negativ (numai marfa de rulaj sau toate produsele), preţ sub preţul ultimei facturi, preţ sub costul mediu, fără cod de bare, fără familie.</li>
          <li>Fişierul descărcat are coloanele afişării alese.</li>
        </ul>`,
      atentie: `
        <ul>
          <li>Stoc <span class="aj-rosu">roşu</span> = sub zero: vezi pagina „Stocuri negative".</li>
          <li>Vederile „Preţ sub …", „Fără cod de bare" şi „Fără familie" sunt liste de corectat în program: spune-i lui Eugen ce ai găsit.</li>
        </ul>`,
      intrebari: `
        <dl>
          <dt>Nu găsesc un produs. De ce?</dt><dd>Filtrul „Stoc" stă pe „În stoc": pune „Toate".</dd>
          <dt>Pot căuta după o parte din denumire?</dt><dd>Da, şi după o parte din cod sau din codul de bare.</dd>
          <dt>Pe telefon lipsesc coloane la „Pe produs".</dt><dd>Pe ecran mic se ascund câteva coloane; foloseşte calculatorul.</dd>
        </dl>`,
    },

    'fisa': {
      titlu: 'Fişa produsului',
      laCe: `
        <p>Tot ce se ştie despre un produs, în toate gestiunile. Ajungi aici dând click pe un rând de produs; pleci cu butonul „Înapoi" al browserului.</p>`,
      cifre: `
        <p>Sus: stocul total, pe drum, costul mediu, preţurile de vânzare, preţul de achiziţie (cu furnizorul şi data facturii) şi adaosul.</p>
        <dl>
          <dt>Stoc pe gestiune</dt><dd>câte un rând pe gestiune: stoc, pe drum, „Vânz. 8 săpt. (bon)", „Săpt. act." (în câte din ultimele 8 săptămâni s-a vândut; de la 4 în sus e marfă de rulaj), „Acoperire" (pentru câte săptămâni ajunge), „Stare" şi „Sursă" (ca în „Lipsuri"), ultima factură, ultima intrare şi ultimele vânzări.</dd>
          <dt>Vânzări pe săptămână</dt><dd>ultimele 20 de rânduri (un rând = o săptămână într-o gestiune): pe bon, pe factură şi pe aviz.</dd>
        </dl>`,
      filtre: `
        <p>Fişa nu are filtre şi nici descărcare.</p>`,
      atentie: `
        <p>Etichetele de stare (lipsă, pe terminate, stoc negativ) se tratează ca în pagina „Lipsuri".</p>`,
      intrebari: `
        <dl>
          <dt>De ce „Stare" e goală la unele gestiuni?</dt><dd>Starea se pune numai la marfa de rulaj din magazine, şi numai când ajunge pentru mai puţin de 2 săptămâni.</dd>
          <dt>De ce văd atât de puţine săptămâni?</dt><dd>Fişa arată ultimele 20 de rânduri, iar fiecare gestiune are rândul ei pentru fiecare săptămână: un produs vândut în 6 magazine acoperă doar 3–4 săptămâni.</dd>
        </dl>`,
    },
    'reglare-negative': {
      laCe: `
        <p>Aici se reglează, o dată pe lună, stocurile negative din magazine: fiecare produs cu stoc sub zero („minusul”) se stinge dintr-un produs al aceluiaşi magazin care are stoc (de obicei marfă vândută pe codul greşit). La sfârşit pagina face fişierul Excel pe care îl operează în TEAM cel care face transferurile prin gestiunea INV.</p>
        <ul>
          <li><strong>Reglează un singur om:</strong> o reglare o face cap-coadă un singur reglator (dintre cei din listă), fără să aştepte pe altcineva; dacă e nevoie, pot lucra şi doi deodată, pagina se ţine la zi singură. Nu există „aprobare”: cine închide reglarea răspunde de ea, iar istoricul arată cine ce a făcut.</li>
          <li><strong>Când se face: imediat după sfârşitul lunii, cât mai repede.</strong> Cu cât se aşteaptă, cu atât se vinde mai mult din surse (şi reglarea poate face un minus nou în luna următoare), iar minusurile se adună. Ordinea, în fiecare lună:
            <ol>
              <li><strong>pe 1</strong> (prima zi lucrătoare): se scoate balanţa lunii, pe toată firma, şi se pune în <code>ARAFURA-CORECTII-NEGATIVE</code>; tot atunci se pune şi balanţa săptămânală, ca „Stocul de azi” să fie proaspăt;</li>
              <li><strong>pe 1–2</strong>: reglatorii fac reglarea pe toate magazinele, din această pagină, şi descarcă fişierele pentru TEAM;</li>
              <li><strong>pe 2–3</strong>: cel care operează în TEAM face transferurile, apoi se apasă „Operat în TEAM”;</li>
              <li>abia apoi se închide luna în contabilitate.</li>
            </ol>
            Uită-te la „Stocul de azi: din …”: dacă ziua e veche de mai multe zile, cere întâi balanţa săptămânală nouă.</li>
          <li><strong>De unde iei balanţa</strong> (regula celor două foldere):
            <ul>
              <li>balanţa de <strong>sfârşit de lună</strong>, scoasă din backoffice înainte de reglare, pe toată firma, de la 1 la ultima zi a lunii, cu numele <code>AAAA-LL-ZZ-FIRMA.xlsx</code> (ziua = ultima zi a lunii) → se pune în folderul <code>ARAFURA-CORECTII-NEGATIVE</code> din Drive;</li>
              <li>balanţa <strong>de inventar</strong> (cea scoasă în dimineaţa numărării) → stă în folderul <code>ARAFURA-INVENTAR</code>;</li>
              <li>balanţele din <code>ARAFURA-CORECTII\\BALANTE</code> NU sunt pentru reglare (sunt pentru corectura lunară).</li>
            </ul>
            Deocamdată fişierul se încarcă <strong>de pe calculator</strong>: îl iei din folderul potrivit şi îl alegi cu „Încarcă balanța de pe calculator”.</li>
          <li><strong>Paşii</strong> şi <strong>regulile</strong> programului sunt mai jos, în secţiunile „Pas cu pas” şi „Cum gândeşte programul”.</li>
          <li><strong>Unde se vede istoricul:</strong> pagina de început („Reglare negative”) e tabelul lunilor, cu fiecare magazin; în fiecare reglare, fila „Istoric” are Jurnalul (toate faptele, cu cine şi când) şi Perechile (toate rândurile, şi cele respinse sau dezlegate, tăiate).</li>
        </ul>`,
      pasCuPas: `
        <ol>
          <li><strong>Alegi magazinul şi luna.</strong> Pe pagina de început („Reglare negative”) e tabelul lunilor: un rând pe lună, o căsuţă pe magazin. Apeşi „Încarcă balanța” în căsuţa magazinului (sau „Reglare nouă” şi alegi magazinul şi felul „Sfârșit de lună”).</li>
          <li><strong>Încarci balanţa</strong> (fişierul <code>AAAA-LL-ZZ-FIRMA.xlsx</code>). Pagina citeşte din fişier numai rândurile magazinului ales: stocul de început, intrările, ieşirile, stocul final, valoarea şi costul fiecărui produs. Verifică singură că fişierul e de la 1 la ultima zi a lunii, că are coloanele cunoscute şi că se potriveşte cu magazinul.</li>
          <li><strong>Citeşti rezumatul</strong> de dinainte de „Confirmă”: câte produse, câte minusuri, câţi lei, câte produse pe minus nu au cost, de unde se ia marfa pe drum şi marfa din depozit. Dacă vrei doar să încerci, bifezi <strong>„de probă”</strong>. Apoi „Confirmă”.</li>
          <li><strong>Pagina pregăteşte datele</strong> („pasul N din M”), cu ce mai trebuie din bază, pentru fiecare produs al magazinului:
            <ul>
              <li><strong>stocul de azi</strong> — din cea mai nouă balanţă săptămânală (arată dacă marfa mai există azi);</li>
              <li><strong>rezerva</strong> — cât s-a vândut din produs (bonuri fiscale şi facturi) în ultimele 4 săptămâni până la ziua stocului de azi; atâta marfă nu se ia, ca să rămână de vânzare;</li>
              <li><strong>stinse recent</strong> — produsele care în ultimele 3 luni au fost ele însele stinse (la o reglare sau un inventar); programul nu le ia singur ca sursă (pot apărea doar la coada sugestiilor);</li>
              <li><strong>marfa pe drum şi marfa din depozit</strong> pe acelaşi cod;</li>
              <li><strong>denumirea, furnizorul, grupa, preţul de raft</strong> şi dacă produsul e marfă (nu obiect de inventar, servicii etc.);</li>
              <li><strong>costul de azi</strong> — folosit numai pentru produsele fără cost în balanţă;</li>
              <li><strong>perechile ştiute</strong> — set şi bucata lui (cu câte bucăţi are setul), perechi găsite în reglările făcute până acum.</li>
            </ul>
            Dacă se întrerupe, apeşi „Continuă încărcarea”: bucăţile făcute nu se pierd.</li>
          <li><strong>Calculul propunerii</strong> porneşte singur, în calculatorul tău (sub 20 de secunde; la magazinele mari până la un minut). Regulile sunt cele din secţiunea următoare. Rezultatul se scrie în bază: rândurile propuse şi, pentru minusurile rămase, până la 5 sugestii (plus cel mult 3 care se vând repede şi cel mult 2 stinse recent).</li>
          <li><strong>Fila „Propunerea”</strong>: fiecare rând = un minus stins dintr-o sursă, cu treapta (T1–T3b), bucăţile, costurile, „Același furnizor” şi însemnările. Accepţi sau respingi pe rând, pe toată treapta sau tot. Un rând respins îl pui la loc cu „pune la loc”.</li>
          <li><strong>Fila „De stins de mână”</strong>: minusurile pe care programul nu le-a putut stinge (cu motivul) şi cele ale căror rânduri le-ai respins. Pentru fiecare alegi o sursă: din sugestii sau cu „Caută o sursă” (orice produs al magazinului cu stoc). Scrii bucăţile şi „Leagă”. Lângă fiecare sursă vezi cât are <strong>în stoc</strong>. Dacă produsul se vinde repede, pagina scrie cu roşu câte s-au vândut în ultimele 4 săptămâni; hotărăşti tu.</li>
          <li><strong>Închizi reglarea</strong> când sus scrie cu verde „Toate cele N minusuri sunt stinse” şi niciun rând nu mai e „propus”. La închidere pagina mai verifică o dată sursele faţă de cea mai nouă balanţă săptămânală.</li>
          <li><strong>Descarci fişierul pentru TEAM</strong> şi îl dai celui care operează. După operare: „Operat în TEAM” — reglarea nu se mai schimbă.</li>
        </ol>`,
      rationament: `
        <p><strong>Ideea:</strong> un produs ajunge pe minus aproape mereu pentru că s-a vândut pe codul lui marfă care era de fapt pe alt cod (alt set, altă culoare, alt cod al aceluiaşi produs). Reglarea mută bucăţile înapoi: <strong>intră</strong> pe minus (din gestiunea INV) şi <strong>ies</strong> din produsul care are în plus (spre INV). Programul caută, pentru fiecare minus, produsul cel mai probabil „vinovat”, din <strong>acelaşi magazin</strong>.</p>
        <p><strong>Ce e un minus:</strong> un produs cu stocul final sub zero în balanţa încărcată. Se stinge întreg: luna nu se închide cu minusuri.</p>
        <p><strong>Ce produs poate fi sursă</strong> (toate condiţiile deodată):</p>
        <ul>
          <li>are stoc peste zero şi la sfârşitul lunii, şi azi;</li>
          <li>nu e el însuşi pe minus, nu a fost stins în ultimele 3 luni şi e marfă;</li>
          <li>are <strong>stoc liber</strong>: cel mai mic dintre stocul de la sfârşitul lunii şi stocul de azi, minus rezerva (vânzarea pe 4 săptămâni), minus ce au luat deja din el alte minusuri din aceeaşi propunere. Exemplu: 20 la sfârşitul lunii, 15 azi, s-au vândut 6 în 4 săptămâni → liber 15 − 6 = 9. La set–bucată (treapta T1) rezerva nu se scade — vezi mai jos.</li>
        </ul>
        <p><strong>Stocul de azi şi balanţa săptămânală.</strong> Pe lângă balanţa lunii încărcată de tine, programul se uită şi la <strong>cea mai nouă balanţă săptămânală</strong> din bază (cea pusă în Drive în luna următoare). Ziua ei se vede în pagină la „Stocul de azi”. Ea se foloseşte de trei ori:</p>
        <ol>
          <li><strong>stocul sursei</strong> = cel mai mic dintre stocul de la sfârşitul lunii şi cel din balanţa săptămânală: dacă între timp s-a vândut din sursă, programul nu ia marfă care nu mai există;</li>
          <li><strong>rezerva</strong> = vânzările (bonuri fiscale şi facturi) din cele 4 săptămâni de dinaintea zilei balanţei săptămânale, nu din luna reglată;</li>
          <li><strong>la închidere</strong> pagina verifică încă o dată sursele faţă de cea mai nouă balanţă săptămânală (dacă între timp a venit una nouă, se ia aceea).</li>
        </ol>
        <p>Deci din sursă se scad şi vânzările de după sfârşitul lunii (prin stocul de azi), şi încă 4 săptămâni de vânzare (prin rezervă). Singura excepţie: setul din care se stinge bucata lui (T1). Dacă minusul a crescut de la sfârşitul lunii până azi, înseamnă că se vinde în continuare pe codul greşit.</p>
        <p><strong>Treptele</strong>, în ordinea în care le încearcă programul; trece la treapta următoare numai pentru ce a rămas nestins:</p>
        <dl>
          <dt>T1 — setul şi bucata lui</dt><dd>minusul e o bucată (cod terminat în BUC sau pereche set–bucată ştiută), iar setul ei are stoc. Programul stinge numai <strong>bucăţi întregi</strong>; din set ia exact câte seturi fac acele bucăţi: bucăţi ÷ câte bucăţi are setul. Virgula apare numai la set (ex. 41 de bucăţi dintr-un set de 3 = 13,667 seturi; 6 bucăţi = 2 seturi). <strong>La set–bucată nu se scade rezerva</strong>: bucata vândută pe codul BUC a ieşit dintr-un set desfăcut, deci setul are în program exact atâtea seturi în plus faţă de raft — nu e marfă de păstrat pentru vânzare. Limita e cel mai mic dintre stocul setului de la sfârşitul lunii şi cel de azi, minus ce au luat deja alte rânduri. Câte bucăţi are setul se ia, în ordine: din tabelul completat de om; din reglările făcute până acum; din denumire („3 buc/set”). Dacă nu se ştie, minusul rămâne de mână („factor necunoscut”).</dd>
          <dt>T2 — fraţii</dt><dd>acelaşi produs pe alt cod: <strong>aceeaşi rădăcină de cod</strong> (codul fără „BUC”, fără „S”/„S1” la sfârşit şi fără ce e după punct: 12345.1 şi 12345.2 sunt fraţi) <strong>şi acelaşi preţ de raft</strong> — sau o pereche „frate” ştiută. Bucată la bucată. Întâi fratele cu cel mai mult stoc liber.</dd>
          <dt>T3a / T3b — acelaşi fel de produs</dt><dd>alt produs, dar de acelaşi fel, cu toate trei condiţiile:
            <ul>
              <li><strong>acelaşi fel</strong> = primul cuvânt care spune ceva din denumire (fără cifre, fără cuvinte ca „de”, „cu”, „buc”); la cuvintele largi („set”, „hârtie”, „bloc”, „mapă”, „burete”…) se ia şi cuvântul următor; la baterii contează şi mărimea (AA, AAA, CR2032…);</li>
              <li><strong>preţ de raft apropiat</strong>: cel mult 20% mai mare sau mai mic decât al minusului;</li>
              <li><strong>aceeaşi grupă</strong> de produse.</li>
            </ul>
            <strong>T3a</strong> = de la <strong>acelaşi furnizor</strong> (sau o pereche confirmată de om); <strong>T3b</strong> = de la alt furnizor. Ordinea: perechea confirmată de om, apoi T3a înaintea T3b, apoi perechile din reglările de până acum, apoi denumirea cea mai asemănătoare, apoi cel mai mult stoc liber. Bucată la bucată. Prescurtările ştiute din denumiri se citesc ca şi cuvântul întreg (ex. „prot.” = „protecţie”). Versiunea 7 propune la fel ca versiunea 6; s-au schimbat numai sugestiile.</dd>
          <dt>Cel mult 3 surse</dt><dd>un minus se stinge din cel mult 3 produse; ce rămâne ajunge la „De stins de mână” („acoperit parțial”).</dd>
          <dt>Bucăţi întregi</dt><dd>la toate treptele programul stinge numai bucăţi întregi, rotunjit în jos: o sursă cu 5,43 libere dă cel mult 5, iar una cu mai puţin de o bucată liberă nu e folosită. Ce nu ajunge pentru o bucată întreagă rămâne la „De stins de mână”. Numai un minus care e el însuşi cu virgulă (ex. −0,33) se stinge cu virgulă.</dd>
          <dt>Ordinea minusurilor</dt><dd>minusurile se iau în ordinea codului; o sursă folosită de un minus are mai puţin liber pentru următoarele.</dd>
        </dl>
        <p><strong>Când programul NU propune nimic</strong> (minusul ajunge la „De stins de mână”, cu motivul):</p>
        <ul>
          <li><em>marfă pe drum (recepție nefăcută)</em> — pe acelaşi cod e marfă trimisă spre magazin, cel puţin cât minusul: probabil minusul dispare la recepţie;</li>
          <li><em>set fără stoc</em> / <em>factor necunoscut</em> — bucata are set, dar setul nu mai are destul stoc (la lună sau azi), nu poate fi sursă (stins recent, pe minus, nu e marfă) sau nu se ştie câte bucăţi are;</li>
          <li><em>același fel există, dar la alt preț: COD</em> sau <em>în altă grupă: COD</em> — există un produs de acelaşi fel, dar nu trece de preţ sau de grupă; apare printre sugestii, îl poţi lega tu;</li>
          <li><em>fără denumire</em>, <em>nicio sursă potrivită</em>, <em>acoperit parțial</em>;</li>
          <li><em>magazinul n-a avut marfa în lună; în depozit există pe același cod</em> — se adaugă la motiv numai când depozitul are produsul, iar magazinul nu l-a avut în stoc la începutul lunii şi nu a primit nimic în lună. E doar o informaţie: minusul se reglează din magazin, ca toate celelalte.</li>
        </ul>
        <p><strong>Sugestiile</strong> (cel mult 5 pe minus, plus cel mult 3 care se vând repede), în ordinea: setul bucăţii; <strong>acelaşi produs în altă ambalare</strong> (set sau top faţă de bucată, ori pachete de mărimi diferite — programul citeşte mărimea din denumire şi o verifică cu preţul); produsele de acelaşi fel — întâi cele de la acelaşi furnizor, apoi cele care seamănă cel mai mult la denumire; <strong>aceeaşi marcă sau serie</strong>; aceeaşi rădăcină de cod; acelaşi furnizor. Lângă fiecare scrie de ce a fost aleasă. Când programul ştie câte bucăţi înseamnă (ex. 1 top = 100 de bucăţi), la „Leagă de acesta” cantităţile sunt deja completate — verifică-le. Sugestiile nu se leagă niciodată singure. Dacă nimic nu seamănă, scrie „fără sugestii” şi cauţi tu. La baterii, dacă mărimea potrivită nu are stoc, pot apărea cel mult 2 baterii de altă mărime, cu „baterie de ALTĂ mărime” scris lângă ele. Ultimele în listă pot apărea cel mult 2 produse de acelaşi fel care au fost ele însele pe minus în ultimele 3 luni — scrie lângă ele; verifică-le stocul înainte să iei din ele. Cele care se vând repede vin după primele 5, cu avertismentul roşu. O sugestie din care s-a luat între timp tot stocul trece la sfârşit, cu gri, şi scrie la ce minus a fost luată.</p>
        <p><strong>Costul</strong> fiecărui produs vine din balanţa încărcată: valoarea ÷ stocul, când stocul e peste zero; altfel coloana „Cost”; dacă lipseşte sau e zero, <em>costul de azi</em> (însemnat pe rând); dacă nici acesta nu există, <em>fără cost</em> (0). <strong>Lei</strong> = bucăţi × cost. „Diferenţa lei” dintre minus şi sursă vine numai din costuri diferite; stocurile ies corecte oricum.</p>
        <p><strong>De ce omul are ultimul cuvânt:</strong> programul ştie numai coduri, denumiri, preţuri şi stocuri. Respingi un rând când ştii că produsele nu au legătură (alt produs, alt furnizor cu marfă diferită, altă mărime). „Același furnizor” e cel mai bun semn: marfa de la acelaşi furnizor se încurcă cel mai des. „Altă grupă”, „alt preț”, „ALT furnizor” sunt informaţii, nu opresc nimic.</p>
        <p><strong>Ce iese în fişierul pentru TEAM</strong> (numai rândurile acceptate şi legate):</p>
        <ul>
          <li>„INTRARE din INV” — minusurile: fiecare cod o dată, cu bucăţile stinse, costul minusului şi valoarea, plus TOTAL;</li>
          <li>„IEȘIRE spre INV” — sursele: fiecare cod o dată, cu bucăţile luate, costul sursei şi valoarea, plus TOTAL;</li>
          <li>„Perechi” — controlul: ce minus din ce sursă, costuri, preţuri de vânzare, lei pe fiecare parte, diferenţa, „Același furnizor”, cine a stabilit, însemnări şi TOTAL (egal cu TOTAL-urile celorlalte două foi).</li>
        </ul>
        <p>În antet: magazinul, perioada balanţei, cine a închis şi versiunea regulilor.</p>`,
      cifre: `
        <dl>
          <dt>Minusuri</dt><dd>produsele magazinului cu stoc sub zero în balanţă: câte sunt, câte bucăţi, câţi lei la cost.</dd>
          <dt>Mai sunt N minusuri nestinse / Toate cele N minusuri sunt stinse</dt><dd>un minus e stins când rândurile acceptate şi legate îl acoperă întreg. Rândurile încă „propuse” nu se socotesc.</dd>
          <dt>Lei: intră din INV / ies spre INV</dt><dd>valoarea la cost a bucăţilor care intră pe minusuri şi a celor care ies din surse (numai rândurile acceptate şi legate). Diferenţa vine din costuri diferite.</dd>
          <dt>Treptele propunerii</dt><dd><strong>T1</strong> = setul şi bucata lui (ex. un set de 3 pentru 3 bucăţi); <strong>T2</strong> = „fraţii” (acelaşi produs, altă culoare sau variantă); <strong>T3a</strong> = acelaşi fel de produs, acelaşi furnizor, preţ apropiat (±20%); <strong>T3b</strong> = acelaşi fel, alt furnizor, preţ apropiat.</dd>
          <dt>Același furnizor</dt><dd>„da” / „NU — furnizorul sursei” / „furnizor necunoscut”: dacă sursa e de la acelaşi furnizor ca minusul.</dd>
          <dt>Însemnări</dt><dd>„altă grupă”, „alt preț” (preţ de raft cu peste 20% diferit), „fără cost” — sunt informaţii, nu opresc nimic. Fiecare apare o singură dată.</dd>
          <dt>Semnalele</dt><dd><strong>fără mișcare în lună</strong> = minusul nu are nicio intrare sau ieşire în luna reglată (vine din urmă); <strong>marfă pe drum: N buc</strong> = pe acelaşi cod e marfă trimisă spre magazin, încă nerecepţionată; <strong>magazinul n-a avut marfa în lună; în depozit sunt N pe același cod</strong> = depozitul are produsul, iar magazinul nu l-a avut la începutul lunii şi nu a primit nimic în lună. E o informaţie; minusul se reglează ca de obicei. Marfa pe drum e pentru ochiul omului: poate minusul se rezolvă altfel decât din alt produs.</dd>
          <dt>În stoc</dt><dd>cât are sursa: cel mai mic dintre stocul de la sfârşitul lunii şi cel de azi, minus ce iau deja alte rânduri. La legarea de mână rezerva nu se scade; programul, când propune singur, o scade (în afară de set–bucată). La un set scrie seturile şi câte bucăţi înseamnă (ex. 0,5 seturi × 10 = 5 buc.).</dd>
          <dt>Stocul de azi</dt><dd>ziua celei mai noi balanţe săptămânale din bază, la încărcare; arată dacă sursa mai are marfă azi.</dd>
        </dl>`,
      filtre: `
        <ul>
          <li>Pe fiecare filă: „caută cod, denumire, motiv…” şi filtrul de stare (propus / acceptat / respins; legat / dezlegat). „Descarcă lista” ia rândurile alese, într-un fişier care se deschide în Excel.</li>
          <li>„Caută o sursă” (la un minus de stins): fără nimic scris arată sursele alese altă dată („ai ales-o data trecută”) şi sugestiile programului; cu cel puţin 3 litere caută în tot magazinul (cod, denumire, furnizor, cod de bare), orice produs cu stoc — fără nicio condiţie de fel, grupă sau preţ. Căutarea nu ţine seama de diacritice şi cunoaşte prescurtările ştiute. Când legi o bucată (cod terminat în BUC) de un set sau top, câmpul „câte bucăţi are un set” se completează singur din denumirea sursei, dar numai dacă şi costul arată acelaşi lucru (setul costă cam de atâtea ori cât bucata) — verifică-l. Dacă sursa se ţine tot la bucată (în denumire scrie doar ambalajul, ex. „amb. 100”), câmpul rămâne gol. La fel şi numărul folosit data trecută la acelaşi minus: se pune singur numai dacă şi costurile de acum arată acelaşi lucru; altfel pagina ţi-l arată lângă câmp, dar nu-l completează.</li>
          <li>După ce alegi sursa: „bucăți stinse din minus” şi „bucăți luate din sursă” (virgulă sau punct, cel mult 3 zecimale). Câmpul „câte bucăți are un set” calculează singur bucăţile luate (ex. 25 de bucăţi dintr-un top de 100 → 0,25). Când programul ştie deja câte bucăţi înseamnă (sugestia de altă ambalare, perechea de data trecută sau denumirea), câmpurile vin completate, cu „propus de program — verifică” sau de unde a luat numărul; dacă sursa nu are destul stoc, cantitatea propusă e cât are sursa. Poţi schimba orice înainte de „Leagă”.</li>
          <li>Istoricul: filtru după om şi după text, „Descarcă lista” pe Jurnal şi pe Perechi.</li>
        </ul>`,
      atentie: `
        <ul>
          <li><strong>„Leagă totuși”</strong>: la legare, pagina te avertizează când produsul se vinde repede şi ar putea rămâne fără marfă, când sursa nu mai are destul stoc azi, când sursa a fost ea însăşi stinsă recent, nu e marfă sau nu are cost. Citeşte şi hotărăşte; nu e o interdicţie. Când legi o bucată de setul ei, această avertizare se poate trece: nici programul nu ţine rezerva la set–bucată.</li>
          <li><strong>„Închide reglarea” stins</strong>: sub buton scrie de ce (minusuri nestinse sau rânduri încă propuse).</li>
          <li><strong>„Închide totuși”</strong>: la închidere pagina mai verifică o dată sursele faţă de cea mai nouă balanţă săptămânală şi produsele fără cost. Fişierul e datat în ultima zi a lunii; dacă marfa trebuie să existe şi azi hotărăşte cel care operează în TEAM.</li>
          <li><strong>„X a schimbat ceva acum”</strong>: altcineva lucrează pe aceeaşi reglare; listele s-au recitit singure. Dacă vrei să închizi şi între timp s-a schimbat ceva, închiderea e refuzată: uită-te din nou.</li>
          <li><strong>Banner roşu „Fișierul descărcat … NU mai e bun”</strong>: reglarea a fost redeschisă după descărcare. Spune-i celui care operează în TEAM să aştepte fişierul nou; după următoarea închidere fişierul se numeşte „… - refăcut 2” (3, …).</li>
          <li><strong>„Redeschide reglarea”</strong> (cu motiv): numai înainte de „Operat în TEAM”; reglarea se întoarce „în lucru”.</li>
          <li><strong>„Operat în TEAM”</strong>: se poate numai după ce fişierul închiderii de acum a fost descărcat. După asta reglarea nu se mai schimbă şi nu se mai redeschide; o greşeală găsită după operare se îndreaptă în TEAM. Un marcaj pus din greşeală îl poate scoate numai administratorul (cu motiv).</li>
          <li>O reglare <strong>de probă</strong> (bifa „de probă” la încărcare) nu apare în tabelul lunilor şi se poate şterge; legările făcute pe ea <strong>nu</strong> se ţin minte pentru „data trecută”.</li>
        </ul>`,
      intrebari: `
        <dl>
          <dt>Fişierul pentru TEAM nu apare.</dt><dd>Apare numai după „Închide reglarea”, iar reglarea se închide numai când toate minusurile magazinului sunt stinse şi niciun rând nu mai e „propus”.</dd>
          <dt>Pot stinge un minus din orice produs?</dt><dd>Da: orice produs al aceluiaşi magazin cu stoc. Pagina scrie lângă el „altă grupă”, „alt preț”, „ALT furnizor”, ca să vezi ce alegi.</dd>
          <dt>Ce e „ai ales-o data trecută”?</dt><dd>o pereche legată de mână într-o reglare mai veche a aceluiaşi magazin; apare prima, dar nu se pune singură — tot omul o leagă.</dd>
          <dt>Am respins din greşeală un rând.</dt><dd>„pune la loc” îl face iar „propus”. Un rând legat de mână se desface cu „Dezleagă”. Nimic nu se şterge: totul rămâne în istoric.</dd>
          <dt>Am încărcat fişierul greşit.</dt><dd>„Anulează reglarea” (cu motiv), apoi încarci din nou aceeaşi lună şi acelaşi magazin.</dd>
          <dt>Cine vede pagina?</dt><dd>reglatorii şi administratorul. Ceilalţi nu o au în meniu.</dd>
        </dl>`,
    },
    'inventar': {
      laCe: `
        <p>Aici deschizi o numărare (sesiune), vezi în timp ce se numără ce s-a scanat şi la sfârşit descarci lista de diferenţe pentru reglare. Numărătorul lucrează pe pagina de numărare (adresa e scrisă sus), cu contul lui de numărare; el nu vede stocul şi costul. Vede, la fiecare produs scanat: preţul numai la inventarul din magazine (lista MAGAZINE; la Showroom apare după ce vine lista Showroom, la depozite niciodată), ultimul furnizor cu data facturii, ultima intrare şi ultima vânzare în gestiune, ultima vânzare pe firmă şi unitatea de măsură („SE NUMĂRĂ LA", mare, pe fond portocaliu când nu e bucată). Când codul nu se citește, folosește „Caută produs" (după nume sau cod).</p>
        <p><strong>Ce se numără — trei alegeri:</strong> „Carte (30X)" = numai cartea (familiile care încep cu 30X); „Tot, fără carte (30X)" = toată marfa gestiunii în afară de carte (aici intră şi produsele fără familie); „Tot magazinul" = tot. „Carte" şi „Tot, fără carte" se completează: făcute amândouă (în zile diferite), acoperă toată gestiunea, fără niciun produs numărat de două ori. Merge la fel la depozite şi la magazine.</p>
        <p><strong>Regula de lucru la magazine</strong> (Tomis 3, Marvimex, Medgidia, Poarta 6, Babadag, Năvodari):</p>
        <p><em>De ştiut:</em> marfa trimisă din depozit trece prin gestiunea X („pe drum") şi intră în stocul magazinului abia când magazinul face recepţia. Retururile magazinului spre depozit nu trec prin X: ies din magazin în aceeaşi zi. Balanţa arată numai ce e în program — ce e în X NU e în stocul magazinului şi nici nu se numără.</p>
        <ol>
          <li><strong>Cu o săptămână înainte:</strong> se hotărăsc magazinul, categoria şi ziua; se anunţă magazinul.</li>
          <li><strong>Până în ziua dinaintea numărării (inclusiv):</strong> se lucrează normal, depozitul poate trimite marfă. Tot ce ajunge fizic în magazin în aceste zile se <strong>recepţionează în aceeaşi zi</strong>; retururile spre depozit se fac cu document, iar marfa lor pleacă fizic.</li>
          <li><strong>În ziua numărării, dimineaţa:</strong> se scoate din backoffice balanţa pe TOATĂ firma, de la 1 ale lunii până ieri inclusiv, cu numele <code>AAAA-LL-ZZ-FIRMA.xlsx</code> (data de ieri), şi se pune în folderul ARAFURA-INVENTAR din Drive. „Sesiune nouă" — magazinul, ce se numără, ziua — FĂRĂ bifa „de probă". În sesiune: „Încarcă ultima balanță din Drive" → „Folosește acest fișier" → citeşti rezumatul → „Confirmă" (de rezervă: „Încarcă balanța de pe calculator"). Până atunci stocul e „ORIENTATIV".</li>
          <li><strong>În ziua numărării, până la sfârşit:</strong> nu se vinde din categoria numărată (la „Tot magazinul" — nimic; la „Tot, fără carte" — se vinde numai carte) şi nu se face niciun document pentru ea (recepţie, transfer, retur). Marfa care ajunge în ziua numărării rămâne <strong>în cutii închise, deoparte, NESCANATĂ</strong>. Numărătorul scanează; tu vezi aici, la fiecare 10 secunde, ce a numărat.</li>
          <li><strong>La sfârşit:</strong> „Închide sesiunea", apoi „Descarcă pentru TEAM"; fişierul se importă de mână în TEAM. <strong>Abia după import</strong> se recepţionează marfa sosită în ziua numărării (dacă s-ar recepţiona înainte, importul pune stocul egal cu ce s-a numărat şi recepţia s-ar pierde).</li>
        </ol>
        <p><strong>În timpul numărării — ce urmăreşti pe pagina sesiunii</strong> (se reîmprospătează singură la 10 secunde):</p>
        <ol>
          <li><strong>„Coduri de clarificat"</strong> (titlul filei arată „(N)" şi sună un bip scurt la un produs nou, după primul tău click în pagină). Fiecare rând e <strong>un produs</strong> pus deoparte: „nr. N — K coduri", cu toate codurile încercate de numărător de pe el.
            <ul>
              <li>Ştii ce produs e (întrebi numărătorul sau te uiţi la el)? <strong>„Leagă de un produs"</strong> → scrii o bucată din denumire sau din cod → „Caută" → alegi produsul → citeşti confirmarea („Codurile … vor fi de acum, la toate inventarele, produsul …") → „Da, leagă". Toate codurile rândului se leagă o dată, <strong>permanent</strong>. Apoi îi spui numărătorului să scaneze din nou produsul pus deoparte; rândul arată „(rescanat)".</li>
              <li>Nu e un produs de numărat (etichetă de pe cutie, pliant, mostră)? <strong>„Nu se numără"</strong> (cu o notă, dacă vrei) — numai la inventarul acesta.</li>
              <li>Ai greşit? <strong>„Anulează"</strong> (de două ori) desface tot rândul; legăturile nu se şterg, devin inactive.</li>
              <li><strong>Atenţie la rândurile cu 2–3 coduri:</strong> dacă un cod nu pare al aceluiaşi produs (numărătorul a scanat din greşeală alt produs după buton), <strong>NU lega</strong> — legarea ar face greşeala permanentă la toate inventarele. Alege „Nu se numără", iar produsele se numără cu „Caută produs" (după nume).</li>
              <li>„LĂMURIT PARŢIAL" = rândul a fost lămurit pe jumătate (de obicei de pe o pagină veche): „Anulează" şi ia-o de la capăt.</li>
            </ul></li>
          <li><strong>„Diferențe suspecte"</strong>: de obicei unitate greşită (top / set / cutie numărate la bucată). Roagă numărătorul să verifice la raft şi, la nevoie, să corecteze totalul.</li>
          <li><strong>„Nescanate cu stoc"</strong>: spre final, întreabă numărătorul dacă a trecut prin toate locurile (raft, vitrină, magazie).</li>
          <li><strong>„Caută în produsele scanate"</strong>: scrii codul de bare, codul intern sau o bucată din denumire (merge şi fără diacritice, cu mai multe cuvinte) şi listele „Pe plus" şi „Scanate" arată numai produsele potrivite. Dedesubt scrie dacă produsul se mai găseşte în altă listă (de exemplu la „Nescanate"). Căutarea rămâne şi când pagina se reîmprospătează; „Goleşte" arată din nou tot. Se caută după codul de bare principal al produsului.</li>
          <li><strong>„Pe plus"</strong>: produsele numărate mai mult decât în program, cele mai mari diferenţe primele. Verifică-le la raft: de obicei e o unitate greşită sau un produs scanat în locul altuia.</li>
          <li><strong>„Şterge"</strong> (pe rândul unui produs scanat, numai cât sesiunea e deschisă): aduce la 0 tot ce s-a numărat la acel produs, oricâte coduri de bare i s-au citit. Pagina te întreabă înainte („Numărat acum: N → va fi 0"). Nimic nu se pierde: scanările rămân în istoric, cu o corectură pe numele tău. Produsul apare apoi la „Aduse la 0", iar în fişierul pentru TEAM iese cu 0, ca un produs nescanat. Dacă e totuşi pe raft, numărătorul îl scanează din nou.</li>
          <li><strong>Închiderea</strong> e refuzată cât mai e un produs „DE CLARIFICAT"; produsele legate dar nerescanate şi diferenţele suspecte dau doar o atenţionare.</li>
          <li><strong>O probă</strong> se face cu bifa „de probă" la „Sesiune nouă"; la sfârşit: „Anulează" pe orice rând legat (legăturile sunt permanente!), apoi „Şterge proba".</li>
        </ol>
        <p><strong>Exemplu — inventar la Marvimex, joi:</strong></p>
        <ul>
          <li><strong>Luni:</strong> se pune setul săptămânal, ca de obicei (nu are legătură cu inventarul).</li>
          <li><strong>Marţi:</strong> ajunge marfă la Marvimex → se recepţionează şi se pune pe raft. Intră în stocul Marvimex şi va fi în balanţa de joi. ✔</li>
          <li><strong>Miercuri:</strong> depozitul trimite marfă spre Marvimex → stă în X. În balanţa de joi e la X, nu la Marvimex, deci nu încurcă. ✔</li>
          <li><strong>Joi dimineaţă:</strong> balanţa pe firmă de la 01 până miercuri inclusiv (<code>…-FIRMA.xlsx</code> cu data de miercuri), pusă în folderul ARAFURA-INVENTAR din Drive; în sesiune, „Încarcă ultima balanță din Drive” → „Folosește acest fișier” → „Confirmă” (sau, de rezervă, „Încarcă balanța de pe calculator”); se opreşte vânzarea; se numără.</li>
          <li><strong>Joi, în timpul numărării:</strong> ajung cutiile plecate miercuri → rămân închise, deoparte, nu se scanează şi nu se recepţionează. ✔</li>
          <li><strong>Joi, după numărare:</strong> se închide sesiunea, se descarcă fişierul TEAM, se face importul; <strong>abia apoi</strong> se recepţionează cutiile de joi şi se reia vânzarea. ✔</li>
        </ul>
        <p><strong>La Showroom regula e alta</strong>, pentru că marfa ajunge acolo direct din depozit, fără gestiunea X (transferul intră în Showroom în aceeaşi zi, nu stă „pe drum"):</p>
        <ul>
          <li><strong>Până în ziua dinaintea numărării</strong> se lucrează normal: transferurile din aceste zile sunt în balanţă. Condiţia: tot ce s-a transferat spre Showroom trebuie să fie FIZIC acolo în dimineaţa numărării (altfel iese lipsă), iar retururile din Showroom să aibă documentul făcut înainte de scoaterea balanţei.</li>
          <li><strong>În ziua numărării</strong>, din momentul în care se scoate balanţa şi până după importul în TEAM, NU se face niciun document pe Showroom: nici transfer, nici vânzare, nici retur. Ce s-ar face atunci nu e în balanţă şi ar ieşi ca diferenţă.</li>
          <li>La „Tot magazinul" se scanează tot Showroom-ul: ce nu se scanează iese cu 0 în fişierul TEAM.</li>
        </ul>`,
      cifre: `
        <dl>
          <dt>Numărat</dt><dd>toate bucăţile scanate pentru produs (scanările se adună; corecţiile înlocuiesc totalul).</dd>
          <dt>Stoc scriptic</dt><dd>stocul din program: din balanţa încărcată pentru sesiune sau, până atunci, din balanţa de luni (ORIENTATIV).</dd>
          <dt>Diferenţa</dt><dd>numărat minus scriptic. Minus (roşu) = lipsă; plus = mai mult pe raft decât în program.</dd>
          <dt>Pe plus</dt><dd>produsele scanate cu diferenţa peste zero; în titlu: câte produse şi câte bucăţi în plus în total.</dd>
          <dt>Aduse la 0</dt><dd>produse scanate, apoi şterse de tine sau corectate la zero de numărător. În fişierul pentru TEAM ies cu 0.</dd>
          <dt>Nescanate, cu stoc în program</dt><dd>produse din categoria numărată care au stoc în program, dar nu au fost scanate. Pot fi lipsă de pe raft sau uitate la numărare — se verifică înainte de reglare.</dd>
          <dt>Diferențe suspecte</dt><dd>produse scanate la care numărătoarea diferă foarte mult de program: de 10 ori sau mai mult (și cu cel puțin 5 bucăți), 20+ numărate fără stoc în program, sau numărat 0 la 20+ în program. Des e o confuzie de unitate (top / set / cutie numărate ca bucăți). Verifică-le la raft înainte de închidere; închiderea rămâne posibilă (primești doar o atenționare). Fără balanța zilei lista e provizorie.</dd>
          <dt>De clarificat / Coduri de clarificat</dt><dd>din 12.12.2026, codul scanat care nu există nicăieri NU se mai numără: pe laptop sună alarma, ecranul se face roşu şi scanarea se blochează până la click de mouse; produsul se pune deoparte. Codul apare aici (în cel mult 10 secunde, cu „(N)” în titlul filei). „Leagă de un produs” = cauţi produsul după o bucată de denumire sau de cod şi confirmi; legătura e PERMANENTĂ (la toate inventarele), apoi numărătorul scanează produsul din nou şi se numără normal. „Nu se numără” = numai la inventarul acesta (de ex. o etichetă de pe cutie). „Anulează” desface lămurirea. Numărătorul poate încerca până la 3 coduri de bare de pe acelaşi produs (butonul „Scanează alt cod al produsului”); aici ajung numai codurile produselor la care niciun cod n-a fost bun. Codurile greşite ale aceluiaşi produs apar împreună, ca un singur „Produs necunoscut nr. N”; „Leagă de un produs”, „Nu se numără” şi „Anulează” se fac o singură dată, pentru toate codurile lui. Sesiunea NU se poate închide cât mai e ceva „DE CLARIFICAT”; codurile legate, dar încă nescanate din nou, dau doar o atenţionare.</dd>
          <dt>Coduri necunoscute (regula veche)</dt><dd>numai la sesiunile făcute înainte de 12.12.2026: coduri necunoscute numărate, cu două vorbe (titlu, preţ).</dd>
          <dt>Din altă categorie</dt><dd>produse scanate care nu sunt din categoria numărată; nu intră în diferenţe. La „Tot, fără carte", aici ajung cărţile scanate din greşeală.</dd>
          <dt>Produse noi scanate</dt><dd>produse din balanţă pe care baza noastră nu le cunoaşte încă, dar au fost numărate — intră în fişierul TEAM.</dd>
          <dt>Produse vechi scanate</dt><dd>produse care nu mai sunt în lista curentă, dar există în istoricul firmei (din 04.2024) — de exemplu cu etichetă veche; numărătorul le vede galben. Intră în fişierul TEAM cu stoc scriptic 0.</dd>
          <dt>Produse noi NESCANATE</dt><dd>produse din balanţă necunoscute încă la noi şi nescanate — NU intră în fişierul TEAM; în TEAM rămân cu stocul vechi. De obicei lista e goală.</dd>
        </dl>`,
      filtre: `
        <p>„Descarcă lista" dă fişierul pentru Excel cu toate produsele din categorie (numărate şi NESCANATE), cu diferenţa. Codurile se păstrează ca text (ISBN întreg). Al doilea buton dă codurile necunoscute, codurile de clarificat (cu starea lor) şi produsele din altă categorie. Dacă fişierul are „ORIENTATIV" în nume, balanţa zilei nu fusese încărcată.</p>
        <p>„Descarcă pentru TEAM" dă fişierul Excel care se importă în programul TEAM (forma primită de la TEAM). Intră: toată categoria din balanţă (nescanatele cu 0), produsele găsite în plus faţă de balanţă, produsele noi scanate şi produsele vechi scanate (din istoricul firmei, cu scriptic 0). La „Tot, fără carte" fişierul nu are nicio carte: stocul cărţilor din TEAM rămâne neatins. NU intră: codurile necunoscute, produsele din altă categorie şi produsele noi nescanate. Se dă numai după ce balanţa e încărcată. Dacă sesiunea e încă deschisă, numele primeşte „-PROVIZORIU"; la o sesiune de probă, „-PROBA". Sub butoane apare un mesaj cu câte rânduri are fişierul şi ce n-a intrat.</p>`,
      atentie: `
        <ul>
          <li>Banda galbenă „ORIENTATIV": nu trimite lista la reglare până nu e încărcată balanţa zilei.</li>
          <li>Multe NESCANATE: întreabă numărătorul dacă a terminat toate rafturile (vitrină, magazie) înainte să închizi.</li>
          <li>O sesiune închisă din greşeală se redeschide; numărătorul poate continua.</li>
          <li>Nu importa în TEAM un fişier cu „-PROVIZORIU" sau „-PROBA" în nume.</li>
          <li>„Produse noi NESCANATE" mai mare ca 0: verifică-le la raft înainte de import.</li>
          <li>Citeşte rezumatul înainte de „Confirmă": magazinul, perioada (până ieri) şi numărul de produse.</li>
          <li>„Înlocuieşte balanţa" schimbă stocul scriptic al sesiunii; scanările rămân.</li>
        </ul>`,
    },
    'verificare-stocuri': {
      laCe: `
        <p>O dată pe lună, după ce luna s-a închis, pagina compară documentele din fişa fiecărui magazin cu cele din fişa de la birou (backoffice) şi îţi arată:</p>
        <ul>
          <li>dacă marfa plecată din depozit a <strong>intrat în magazin</strong> (şi ce e încă <strong>pe drum</strong>);</li>
          <li>dacă <strong>retururile</strong> trimise de magazin au intrat în depozit;</li>
          <li>dacă <strong>bonurile de casă</strong> din magazin sunt aceleaşi cu cele de la birou;</li>
          <li>ce <strong>alte documente</strong> apar într-o singură parte.</li>
        </ul>
        <p>Nu este inventar la raft şi nu arată diferenţe de stoc.</p>`,
      cifre: `
        <p>Sus scrie când s-a făcut compararea şi când au fost scoase fişele din program.</p>
        <p><strong>1. Transferuri depozit ↔ magazin</strong> — câte un rând pe magazin:</p>
        <dl>
          <dt>Pe drum la începutul lunii</dt><dd>marfa plecată din depozit înainte de prima zi a lunii şi neintrată încă în magazin.</dd>
          <dt>Plecat din depozit</dt><dd>ce a plecat spre magazin în luna aleasă (rânduri şi bucăţi).</dd>
          <dt>Primit în magazin</dt><dd>ce a intrat în magazin în luna aleasă, inclusiv marfa plecată luna trecută.</dd>
          <dt>Pe drum la sfârşitul lunii</dt><dd>ce a plecat şi nu intrase în magazin în ultima zi a lunii. Se leagă: început + plecat − primit = sfârşit.</dd>
          <dt>Din care roşii</dt><dd>marfa pe drum de peste 3 zile (vezi mai jos).</dd>
          <dt>Diferenţe</dt><dd>transferuri care nu se potrivesc (lista „Diferenţe la transferuri").</dd>
          <dt>Retururi trimise / primite la fel / nepotrivite</dt><dd>retururile magazinului spre depozit; „primite la fel" = au intrat în depozit în aceeaşi zi, cu aceeaşi cantitate.</dd>
        </dl>
        <p><strong>Pe drum la sfârşitul lunii</strong> — câte un rând pe produs şi document:</p>
        <dl>
          <dt>Document de plecare / Plecat la</dt><dd>avizul cu care a plecat marfa şi data lui. „dinainte de 01.03.2026" = a plecat înainte de prima fişă pe care o avem.</dd>
          <dt>Zile</dt><dd>câte zile au trecut de la plecare până în ultima zi a lunii („peste N" = cel puţin atâtea).</dd>
          <dt>Pe drum</dt><dd>câte bucăţi lipsesc încă din magazin.</dd>
          <dt>Valoare</dt><dd>la costul de acum, fără TVA („fără cost" = produsul nu are cost cunoscut).</dd>
        </dl>
        <p>Câte bucăţi sunt pe drum din fiecare produs e exact. Avizul şi data sunt socotite după regula „ce a plecat primul s-a primit primul", pentru că la recepţie programul nu păstrează numărul avizului.</p>
        <p><strong>Diferenţe la transferuri</strong> — „Ce fel" spune ce nu se potriveşte, de exemplu „scos din tranzit, neintrat în magazin", „altă cantitate la recepţie", „retur neprimit în depozit".</p>
        <p><strong>2. Bonuri de casă</strong> — câte bonuri s-au comparat, câte se potrivesc şi lista celor care nu: „lipsă în backoffice", „lipsă în magazin" sau „diferit" (alte produse sau cantităţi).</p>
        <p><strong>3. Alte documente care nu se potrivesc</strong> — documente care apar numai în fişa magazinului sau numai în cea de la birou („Unde apare"). Compensările lui Lucian se arată numai ca un rând de sumar: nu sunt diferenţe, iar netul lor trebuie să fie zero.</p>`,
      filtre: `
        <ul>
          <li><strong>Luna</strong>: alegi luna comparată (când schimbi luna, se arată iar toate magazinele). <strong>Magazin</strong>: vezi numai un magazin (toate listele şi atenţionările lui).</li>
          <li>Bifa <strong>„numai cele roşii"</strong> lasă în lista „Pe drum" numai marfa întârziată.</li>
          <li>Fiecare listă are butonul ei <strong>„Descarcă lista"</strong>; descarcă exact ce vezi (cu bifa pusă, numai cele roşii).</li>
        </ul>`,
      atentie: `
        <ul>
          <li><span class="aj-rosu">Rând roşu</span> = marfă plecată de peste 3 zile (sau într-o lună dinainte) şi neintrată în magazin. Verifică la magazin dacă marfa a sosit: dacă a sosit, recepţia trebuie făcută în program; dacă nu, anunţă depozitul.</li>
          <li>Ce a plecat în ultimele 3 zile ale lunii nu e roşu: se lămureşte luna următoare.</li>
          <li><strong>Diferenţă la transferuri</strong> sau <strong>bon nepotrivit</strong>: verifică documentul cu acelaşi număr în magazin şi la birou şi spune-i lui Eugen ce ai găsit.</li>
          <li>Caseta <strong>„Atenţie: …"</strong> arată ceva de ştiut despre luna întreagă sau despre magazinul ales, de exemplu: fişele au fost scoase la peste 3 zile distanţă; fişa de la birou nu este cea folosită în rapoarte; marfă pe drum spre Magazin Servicii (care nu se verifică); plecări din depozit care nu au intrat nicăieri; transferuri de alt fel; istoricul mărfii vechi se opreşte la o lună. Compararea s-a făcut, dar spune-i lui Eugen.</li>
          <li>„Luna aceasta a fost comparată după regula veche" — se recompară singură la rularea următoare.</li>
        </ul>`,
      intrebari: `
        <dl>
          <dt>De ce nu văd luna aceasta / scrie „Nicio lună comparată încă"?</dt><dd>Luna se compară numai după ce s-a închis şi după ce fişele tuturor celor 6 magazine şi fişa de la birou sunt puse în Drive.</dd>
          <dt>Marfa a intrat pe 1–2 ale lunii următoare. De ce apare pe drum?</dt><dd>Pagina se uită numai până în ultima zi a lunii alese. Luna următoare nu va mai apărea.</dd>
          <dt>De ce avizul arătat nu e cel la care mă aşteptam?</dt><dd>Avizul e socotit „primul plecat, primul primit". Dacă magazinul a primit avizele în altă ordine, apare alt aviz, dar bucăţile pe produs sunt corecte.</dd>
          <dt>De ce se schimbă valoarea în lei?</dt><dd>Valoarea e la costul de acum, care se schimbă cu fiecare factură nouă.</dd>
          <dt>De ce nu apare Magazin Servicii?</dt><dd>Nu are fişă proprie, deci nu se verifică; apare numai o atenţionare dacă rămâne marfă pe drum spre el.</dd>
        </dl>`,
    },

    'comenzi': {
      laCe: `
        <p>Aici faci comenzile la furnizori. Pagina o văd numai oamenii care fac comenzi (şi administratorii); magazinele nu o văd. Fiecare poate face comandă la orice furnizor şi poate vedea situaţia oricărui furnizor.</p>
        <p>Pentru fiecare produs al furnizorului vezi, pe un singur rând, <strong>depozitul şi fiecare magazin</strong>: ce stoc are acum, cât a vândut într-o perioadă din trecut aleasă de tine şi câte zile a stat fără marfă în acea perioadă. Din ele programul socoteşte o cantitate propusă. Propunerea e o sugestie: cantitatea o hotărăşti tu.</p>
        <p>Cu <strong>„Analiza furnizorului”</strong> citeşti, în câteva rânduri, ce e important la un furnizor: câţi bani stau în marfă care stagnează, ce lipseşte din magazine şi cât pierdem din asta, ce negative are şi ce e de făcut. Cifrele sunt pe zilele alese de tine.</p>`,
      pasCuPas: `
        <ol>
          <li>Apeşi „Comandă nouă” şi alegi furnizorul.</li>
          <li>Alegi <strong>perioada din trecut la care te uiţi</strong> („Mă uit la vânzările din”). E alegerea cea mai importantă: din vânzările acestei perioade se socoteşte totul. Butoanele „2 / 4 / 8 / 12 săpt.” iau ultimele săptămâni până la ziua datelor. Pentru marfa care se vinde mai ales într-o anumită parte a anului (rechizite la început de şcoală, felicitări de sărbători), apasă „Aceeaşi perioadă anul trecut”.</li>
          <li>Alegi <strong>perioada pentru care comanzi</strong> („Comand pentru”): de la, până la. Butoanele „2 / 4 / 6 / 8 / 12 săpt.” pornesc de azi. Din această perioadă contează numai câte zile are.</li>
          <li>Scrii după câte zile marfa e socotită „stagnează” (căsuţa „Stagnează dacă nu s-a vândut nimic în ultimele … zile”; de obicei 90, cel puţin 30).</li>
          <li>Apeşi „Arată propunerea”. Te uiţi pe tabel; click pe un rând îţi arată socoteala, pentru depozit şi magazin cu magazin.</li>
          <li>Apeşi „Fă comanda din propunere” (sau „Comandă goală”, dacă vrei să pui totul de mână).</li>
          <li>În comandă schimbi cantităţile din coloana „Comand” (0 scoate rândul). Cu „Arată şi produsele care nu sunt în comandă” apar şi celelalte produse ale furnizorului, cu căsuţa goală: ce primeşte cantitate intră în comandă. Apeşi „Salvează”. Comanda e încă <strong>ciornă</strong>: n-a plecat nicăieri.</li>
          <li>Când e gata, apeşi „Finalizează”, apoi „Descarcă Excel pentru furnizor” şi trimiţi fişierul furnizorului, din e-mailul tău. După ce ai trimis-o, apeşi „Am trimis-o”.</li>
        </ol>
        <p><strong>Analiza furnizorului</strong>: butonul „Analiza furnizorului” (lângă furnizor, la „Comandă nouă”) sau „Analiza unui furnizor” (în lista de comenzi). Alegi furnizorul, cele două numere de zile şi apeşi „Arată analiza”. Citeşti textul; click pe un produs deschide fişa lui. „Copiază textul” îl ia ca să-l lipeşti într-un mesaj.</p>`,
      rationament: `
        <p>Pentru fiecare produs, programul ia pe rând depozitul şi magazinele:</p>
        <ol>
          <li><strong>Vânzarea pe zi</strong> = cât a vândut magazinul în perioada din trecut ÷ zilele în care a avut marfă.</li>
          <li><strong>Nevoia</strong> = vânzarea pe zi × zilele perioadei pentru care comanzi.</li>
          <li><strong>Lipsa</strong> = nevoia − stocul magazinului. Dacă magazinul are mai mult decât îi trebuie, lipsa lui e zero, iar ce are în plus NU se scade din comandă (se vede la „Arată: Cu marfă de mutat” şi în Excel, foaia „Detalii pe magazine”).</li>
          <li><strong>Depozitul</strong> se socoteşte la fel: vânzarea lui sunt facturile şi avizele (vânzarea en gros, către firme), făcute din depozit sau din Showroom. Nevoia lui = vânzarea pe zi × zilele perioadei.</li>
          <li><strong>Necesar</strong> = nevoia depozitului + lipsurile magazinelor. <strong>Propus</strong> = necesar − stocul din depozit − marfa pe drum, rotunjit în sus; niciodată sub zero.</li>
        </ol>
        <p>Stocul depozitului se scade o singură dată: acoperă întâi vânzarea en gros, iar ce rămâne acoperă lipsa magazinelor.</p>
        <p><strong>De ce se împarte la zilele cu marfă:</strong> un magazin care a stat jumătate din perioadă fără marfă n-a avut ce vinde în acele zile. Dacă am împărţi la toată perioada, ar părea că produsul se vinde de două ori mai încet decât se vinde de fapt.</p>
        <p><em>Exemplu inventat.</em> Perioada din trecut: 28 de zile; comanzi pentru 28 de zile; depozitul are 4 bucăţi, pe drum nu e nimic.</p>
        <ul>
          <li>Magazinul A a vândut 14 bucăţi, dar a avut marfă numai 14 zile din 28: 14 ÷ 14 = 1 pe zi; nevoia = 1 × 28 = 28; are 8; lipsa = 20.</li>
          <li>Magazinul B a vândut 7 bucăţi în 28 de zile cu marfă: 0,25 pe zi; nevoia = 7; are 12; lipsa = 0, iar 5 bucăţi „se pot muta” de la B la A.</li>
          <li>Magazinul C a avut marfă numai 3 zile: nu se poate socoti (sub 7 zile) şi apare „?”. Hotărăşti tu dacă pui ceva pentru el.</li>
          <li>Depozitul a vândut cu factură 28 de bucăţi în 28 de zile cu marfă: 1 pe zi; nevoia = 28.</li>
          <li>Necesar = 28 (depozit) + 20 (magazine) = 48 (?); propus = 48 − 4 (depozit) − 0 (pe drum) = 44.</li>
        </ul>
        <p><strong>Showroom-ul</strong> se socoteşte ca un magazin: vânzările lui sunt bonurile date acolo. El ia marfa şi direct din depozit, de aceea „are marfă” şi în zilele în care stocul lui e zero, dar depozitul are.</p>
        <p><strong>Stagnează</strong> (galben, la stoc) înseamnă că marfa stă într-un magazin fără să se vândă. Numărul de zile îl scrii tu (de obicei 90). Un loc stagnează când: are stoc, a avut marfa <strong>fără întrerupere</strong> toate aceste zile, în aceste zile <strong>n-a vândut nimic</strong> şi <strong>n-a primit marfă</strong>. Ţinând mouse-ul pe celulă vezi de când e marfa în magazin, data ultimei intrări şi data ultimei vânzări.</p>
        <p><em>Exemplu inventat</em>, cu 90 de zile: magazinul A are produsul de 120 de zile şi în ultimele 90 n-a vândut şi n-a primit nimic: stagnează. Magazinul B a primit marfa acum 10 zile: nu stagnează, chiar dacă n-a vândut încă nimic.</p>
        <p>Numărul de zile pentru „stagnează” schimbă numai culoarea galbenă şi cifrele de stagnare; <strong>nu schimbă „Propus”</strong>.</p>
        <p><strong>Analiza furnizorului</strong> e un text scurt, cu puncte numerotate:</p>
        <ol>
          <li><strong>Stagnează</strong>: câţi bani stau în marfă care stagnează, după regula de mai sus, şi cât înseamnă faţă de cât vindem într-o lună. Sumele sunt la preţul de achiziţie, fără TVA. Depozitul stagnează când produsul nu s-a vândut nicăieri în firmă.</li>
          <li><strong>De mutat în alt magazin</strong>: marfa care stagnează într-un magazin, dar se vinde în altul (apare numai dacă există).</li>
          <li><strong>Lipsuri</strong>: produse care se vând regulat (vândute în cel puţin 3 zile diferite şi cu marfă pe raft cel puţin 14 zile, în zilele alese; dacă alegi mai puţin de 28 de zile, ajunge jumătate din ele, de exemplu 7 zile din 14) şi acum sunt la zero, fără marfă pe drum. Cât pierdem pe lună = câte bucăţi vindea magazinul pe zi cât a avut marfă × 30 × preţul de raft, cu TVA. E o socoteală aproximativă. Scrie şi de unde se poate lua marfa: din depozit, din alt magazin sau de comandat.</li>
          <li><strong>Negative</strong>: produsele cu stoc negativ, de reglat înainte de comandă.</li>
          <li><strong>Netrimise niciodată</strong>: produse care se vând în alte magazine, dar în unele n-au ajuns niciodată (apare numai dacă există).</li>
          <li><strong>Ce e de făcut</strong>: paşii, pe scurt.</li>
        </ol>
        <p><em>Exemplu inventat</em> pentru pierdere: în ultimele 60 de zile magazinul A a avut produsul pe raft 40 de zile şi a vândut 12 bucăţi, adică 0,3 bucăţi pe zi. Pe o lună (30 de zile) ar fi 9 bucăţi; cu preţul de raft de 20 lei, pierdem cam 180 lei pe lună cât produsul lipseşte.</p>
        <p>Un stoc negativ nu e lipsă: e o greşeală de evidenţă (s-a vândut pe codul greşit sau marfa n-a fost primită în program). De aceea negativele au punctul lor şi se reglează înainte de comandă.</p>
        <p>Lipsurile din analiză nu sunt aceleaşi cu cele din pagina „Lipsuri”: acolo sunt 8 săptămâni fixe, numai pentru magazine; aici sunt zilele alese de tine, cu Showroom-ul şi depozitul.</p>`,
      cifre: `
        <dl>
          <dt>STOC ACUM</dt><dd>stocul de azi. „Depozit” = depozitele centrale adunate; apoi Showroom-ul şi fiecare magazin. <span>Roşu</span> = magazinul a avut produsul (măcar o zi, din aprilie 2024 încoace), dar acum nu mai are stoc. <span>Galben</span> = marfa stagnează acolo. <span>Albastru, cu „—”</span> = magazinul n-a avut niciodată produsul. Fără culoare = are stoc. La „Depozit”, roşu = depozitul nu are stoc, albastru cu „—” = depozitul n-a avut niciodată produsul (în istoricul nostru, din aprilie 2024; marfa mai veche din magazine poate să fi trecut totuşi prin depozit).</dd>
          <dt>VÂNDUT ÎN PERIOADĂ</dt><dd>bucăţile vândute în perioada din trecut. „Depozit” = ce s-a vândut cu factură sau cu aviz (en gros), din depozit sau din Showroom; apoi Showroom-ul şi fiecare magazin, cu bonurile lor.</dd>
          <dt>Semnul de sub „vândut”</dt><dd><code>–</code> = a avut marfă tot timpul; <code>5 z fără</code> = a stat 5 zile fără marfă; <code>⛔ 11 z fără</code> = a avut marfă mai puţin de 7 zile, nu se poate socoti (vezi „?” la Propus); <strong>niciodată</strong> = n-a avut niciodată produsul. <code>!</code> lângă cifra depozitului = comandă en gros mare, făcută o dată (vezi „Atenţie”). Ţine mouse-ul deasupra ca să vezi propoziţia întreagă.</dd>
          <dt>Stocul roşu sau galben</dt><dd>cu mouse-ul pe el vezi şi data ultimei vânzări din acel loc.</dd>
          <dt>În magazin din</dt><dd>ziua de la care locul are marfa fără întrerupere.</dd>
          <dt>Marfa pe care o avem (analiză)</dt><dd>stocul de azi al furnizorului, în magazine, Showroom şi depozit, la preţul de achiziţie, fără TVA.</dd>
          <dt>Bani blocaţi (analiză)</dt><dd>bucăţile care stagnează × preţul de achiziţie, fără TVA.</dd>
          <dt>Pierdere pe lună (analiză)</dt><dd>cât am încasa într-o lună din produsele care lipsesc acum, la preţul de raft, cu TVA. E aproximativă.</dd>
          <dt>Am pierdut deja (analiză)</dt><dd>cât am fi încasat în zilele alese, în zilele în care produsul a lipsit de pe raft, la preţul de raft, cu TVA. E aproximativă şi cuprinde şi produsele care între timp au primit marfă.</dd>
          <dt>De unde se poate lua (analiză)</dt><dd><strong>din depozit</strong> = depozitul are stoc, trebuie doar trimis; <strong>din alt magazin</strong> = stă nevândut în alt magazin, se poate muta; <strong>de comandat</strong> = nu e nicăieri. Ce e deja pe drum se scrie separat.</dd>
          <dt>Niciodată</dt><dd>din aprilie 2024, de când avem fişele.</dd>
          <dt>Comand de la tastatură</dt><dd>după ce scrii cantitatea, Enter, săgeata în jos sau Page Down te duce la căsuţa de dedesubt; săgeata în sus sau Page Up, la cea de deasupra.</dd>
          <dt>„44 ?” la Propus</dt><dd>cel puţin un loc n-a avut marfă destule zile în perioadă (sub 7), aşa că nu ştim cât ar fi vândut: nu e cuprins în propus, acolo hotărăşti tu. Cu mouse-ul pe propus vezi locurile fără marfă şi pe cele care n-au avut niciodată produsul. Necesarul (calculul) îl vezi la click pe rând.</dd>
          <dt>Pe drum</dt><dd>marfa plecată spre magazine şi încă neprimită; se scade din propunere.</dd>
          <dt>Propus</dt><dd>cantitatea socotită de program.</dd>
          <dt>Comand</dt><dd>cantitatea din comandă; porneşte de la „Propus” şi o schimbi tu. Cifra îngroşată = ai schimbat-o.</dd>
          <dt>„Se pot muta”</dt><dd>în Excel, foaia „Detalii pe magazine”: un magazin are în plus, altul are lipsă. E numai informaţie; mutările vor avea pagina lor.</dd>
          <dt>Stările comenzii</dt><dd><strong>ciornă</strong> = se lucrează la ea; <strong>finală</strong> = gata de trimis; <strong>trimisă</strong> = ai trimis-o furnizorului; <strong>anulată</strong> = s-a renunţat la ea.</dd>
        </dl>`,
      filtre: `
        <ul>
          <li><strong>„Arată / ascunde magazinele”</strong>: lasă numai codul, denumirea, cele două coloane „Depozit”, pe drum, propus şi comand; pagina ţine minte alegerea.</li>
          <li><strong>„Arată”</strong>: Propuse, Toate, Cu locuri fără marfă în perioadă, Cu marfă de mutat, Cu marfă care stagnează, Cu o comandă en gros mare (o singură zi). <strong>„Ordonează”</strong>: după propus sau după denumire. <strong>„Caută”</strong>: după nume, cod sau cod de bare. Familia (opţional) restrânge la o familie.</li>
          <li><strong>Click pe un rând</strong>: socoteala pentru depozit şi magazin cu magazin, până la „propus”. Al doilea click o închide.</li>
          <li><strong>„Descarcă în Excel”</strong>: aceleaşi rânduri ca în pagină (după „Arată” şi „Ordonează”), în trei foi: <strong>Comandă</strong> (forma simplă, cu stocul pe fiecare loc), <strong>FINAL</strong> (cod de bare, denumire, cantitate — se umple singură cu ce scrii la „Comand” în foaia Comandă) şi <strong>Detalii pe magazine</strong> (tot calculul). Dacă Excel deschide fişierul în „Vizualizare protejată”, apasă „Activare editare”, altfel foaia FINAL pare goală.</li>
          <li><strong>„Descarcă Excel pentru furnizor”</strong> (după „Finalizează”): numai cod de bare, denumire şi cantitate.</li>
          <li>În listă: filtrul pe stare şi „numai ale mele”.</li>
          <li><strong>„Stagnează dacă nu s-a vândut nimic în ultimele … zile”</strong>: între 30 şi 365 (de obicei 90). La analiză, <strong>„Vânzările şi lipsurile se socotesc pe ultimele … zile”</strong>: între 14 şi 365 (de obicei 60). Numerele se ţin minte pe calculatorul tău.</li>
        </ul>`,
      atentie: `
        <ul>
          <li><strong>Perioada din trecut hotărăşte tot.</strong> Pentru marfa care se vinde mai ales într-o parte a anului, ia aceeaşi perioadă de anul trecut. O perioadă foarte scurtă dă cifre care sar de la o săptămână la alta.</li>
          <li><strong>„?” = hotărăşti tu</strong>: programul n-a avut din ce socoti pentru acel loc (magazin sau depozit).</li>
          <li><strong>Vânzările cu factură sau aviz</strong> sunt vânzarea depozitului şi intră în socoteală, în coloana „Depozit” de la vândut.</li>
          <li><strong>Vânzarea en gros vine din comenzi mari şi rare.</strong> Când o singură zi face cel puţin jumătate din ce a vândut depozitul în perioadă, lângă cifră apare „!” (comandă en gros mare, făcută o dată). Acea zi <strong>nu e în propus</strong>: programul socoteşte fără ea, ca să nu presupună că o comandă mare se repetă. Ţine mouse-ul pe cifră ca să vezi cât ar fi propus cu ea; adaug-o tu dacă acel client comandă din nou. Pentru marfa vândută mai ales en gros, alege o perioadă din trecut mai lungă (12 săptămâni sau aceeaşi perioadă de anul trecut): cifrele sar mai puţin.</li>
          <li>Depozitul fără marfă în toată perioada şi fără nicio factură se socoteşte zero, fără „?”: dacă ştii că produsul se vinde en gros, pune tu cantitatea.</li>
          <li>Din perioada pentru care comanzi contează <strong>numai câte zile are</strong>. Dacă începe mai târziu, ce se vinde până atunci NU se scade din stoc; dacă vrei marfă şi până atunci, alege perioada de azi.</li>
          <li><strong>„Se pot muta”</strong> e numai informaţie: dacă muţi marfa între magazine, scade tu din comandă.</li>
          <li><strong>„Ai deja comenzi deschise la acest furnizor”</strong>: marfa deja comandată şi neprimită NU se scade singură din propunere.</li>
          <li>Baxul (câte bucăţi are un ambalaj) îl rotunjeşti tu, de mână.</li>
          <li>Pentru luna care încă nu s-a închis, zilele fără marfă pot fi cu câteva zile mai multe decât în realitate; după închiderea lunii se îndreaptă singure.</li>
          <li>Comenzile făcute înainte de această pagină se deschid cu tabelul vechi şi cifrele de atunci.</li>
          <li>Cifrele sunt la ziua datelor (scrisă sus). „Cifrele pe magazine se pregătesc” = aşteaptă câteva minute şi încearcă din nou.</li>
          <li>Dacă pleci de pe comandă cu schimbări nesalvate, ele se salvează singure. „Comanda a fost schimbată între timp de altcineva”: pagina o încarcă din nou; fă din nou ultima schimbare.</li>
          <li><strong>Comenzile salvate păstrează culorile din ziua în care au fost făcute</strong>, cu numărul de zile de atunci (scris în capul comenzii).</li>
          <li><strong>Analiza e numai informaţie</strong>: nu mută şi nu comandă nimic.</li>
          <li><strong>Pierderile din analiză sunt o socoteală aproximativă</strong>: arată unde e important, nu suma exactă.</li>
          <li><strong>În analiză, stocul, negativele şi preţurile sunt cele de azi</strong>, oricâte zile alegi. Zilele schimbă doar ce socotim „stagnează”, „se vinde” şi „lipseşte”, şi sumele care ies din ele.</li>
        </ul>`,
      intrebari: `
        <dl>
          <dt>De ce apare „?” la propus?</dt><dd>Un magazin (sau depozitul) a avut marfă mai puţin de 7 zile în perioada din trecut, deci nu se ştie cât vinde. Click pe rând arată care; pune tu cantitatea pentru el.</dd>
          <dt>De ce îmi propune să comand, dacă un magazin are marfă în plus?</dt><dd>Marfa în plus a unui magazin nu se scade singură, pentru că nu se mută singură. Dacă o muţi (vezi „Arată: Cu marfă de mutat”), comandă mai puţin.</dd>
          <dt>De ce Showroom-ul are „–” deşi stocul lui e zero?</dt><dd>Showroom-ul ia marfa şi direct din depozit: cât depozitul are marfă, Showroom-ul o poate vinde.</dd>
          <dt>De ce a crescut cantitatea propusă?</dt><dd>Acum intră în socoteală şi vânzarea en gros a depozitului (facturi şi avize). Click pe rând arată cât vine de la depozit şi cât de la magazine.</dd>
          <dt>Ce fac la un rând cu „!”?</dt><dd>Verifici dacă acel client mai comandă în perioada pentru care faci necesarul. Dacă da, adaugă tu acea comandă (cât ar fi propus cu ea vezi când ţii mouse-ul pe cifră); dacă nu, laşi propunerea aşa.</dd>
          <dt>Pleacă e-mailul singur?</dt><dd>Nu. Descarci Excelul, îl trimiţi tu furnizorului şi apeşi „Am trimis-o”. „Pregăteşte e-mailul” pune doar o ciornă, pe care o aprobă un administrator.</dd>
          <dt>Pot schimba comanda altcuiva?</dt><dd>O vezi, dar o schimbă numai cel care a făcut-o sau un administrator.</dd>
          <dt>Am greşit după „Finalizează”.</dt><dd>Apasă „Redeschide”: comanda devine din nou ciornă.</dd>
          <dt>De ce nu mai e galben un produs care ieri era?</dt><dd>Regula „stagnează” cere acum ca marfa să fi stat în magazin toate zilele alese, fără vânzare şi fără marfă primită. Dacă magazinul a primit marfă de curând, sau a avut marfa mai puţine zile, nu mai e galben.</dd>
          <dt>De ce nu pot scrie mai puţin de 30 de zile?</dt><dd>Sub 30 de zile marfa abia a ajuns în magazin; n-a avut timp să se vândă.</dd>
          <dt>Unde sunt listele din analiză?</dt><dd>Analiza e un text scurt, de citit repede. Numele produselor din text deschid fişa lor. Listele întregi sunt în paginile „Lipsuri”, „Marfă care stagnează” şi „Stocuri negative”, fiecare cu regulile ei.</dd>
          <dt>De ce nu se potriveşte pierderea cu pagina „Lipsuri”?</dt><dd>Pagina „Lipsuri” se uită la 8 săptămâni fixe, numai la magazine. Analiza se uită la zilele alese de tine, cu Showroom-ul şi depozitul, şi socoteşte numai produsele care se vând regulat.</dd>
          <dt>De ce se schimbă cifrele când schimb zilele?</dt><dd>Toate cifrele din analiză sunt socotite pe zilele alese: cu mai multe zile intră mai multe vânzări şi alte produse ajung „se vinde regulat” sau „stagnează”.</dd>
        </dl>`,
    },
    'mesaje': {
      laCe: `
        <p>Aici sunt mesajele scrise cu butonul „Scrie o problemă sau o idee” (sus, pe orice pagină): ce nu merge în aplicaţie şi ce ai vrea să fie altfel. Fiecare îşi vede numai mesajele lui şi răspunsurile primite; toate mesajele le vede numai cel care răspunde.</p>`,
      pasCuPas: `
        <ol>
          <li>Pe pagina unde ai văzut problema apeşi „Scrie o problemă sau o idee”.</li>
          <li>Alegi <strong>Problemă</strong> (ceva nu merge) sau <strong>Îmbunătăţire</strong> (ai vrea altfel) şi scrii, cu vorbele tale, ce ai văzut sau ce ai vrea. Pagina, numele tău şi ora se reţin singure.</li>
          <li>Poţi pune şi imagini (cel mult 3): faci o captură de ecran (tastele <strong>Windows + Shift + S</strong>, apoi alegi cu mausul bucata), dai clic în căsuţă şi apeşi <strong>Ctrl + V</strong>. Merge şi cu o imagine copiată de pe calculator, trasă cu mausul în căsuţă sau aleasă cu „Adaugă o imagine”.</li>
          <li>Apeşi „Trimite”. Mesajul apare aici, la „Mesaje”.</li>
          <li>În pagina „Mesaje” imaginile apar mici; dai clic pe una ca s-o vezi mare.</li>
          <li>Când primeşti răspuns, sus apare o bandă „Ai N răspunsuri la mesajele tale”, iar în meniu „Mesaje (N)”. Deschizi pagina şi citeşti răspunsul, marcat „răspuns nou”.</li>
        </ol>`,
      cifre: `
        <dl>
          <dt>Stările</dt><dd><strong>Nou</strong> = încă necitit; <strong>Mă uit</strong> = se lucrează la el; <strong>Rezolvat</strong> = s-a făcut; <strong>Nu facem</strong> = s-a hotărât să rămână aşa (de obicei cu un răspuns care spune de ce).</dd>
          <dt>Pagina</dt><dd>legătura duce exact unde erai când ai scris, cu aceleaşi filtre.</dd>
        </dl>`,
      atentie: `
        <ul>
          <li>Un mesaj trimis nu se mai schimbă şi nu se şterge. Dacă ai uitat ceva, scrii un mesaj nou.</li>
          <li>Dacă trimiterea nu merge (de ex. fără internet), textul rămâne în căsuţă; încearcă din nou.</li>
          <li>Cel mult 4000 de semne într-un mesaj şi cel mult 30 de mesaje pe zi.</li>
          <li>Imaginile se micşorează singure înainte de trimitere. După trimitere nu se mai pot scoate sau schimba (ca şi textul).</li>
          <li><strong>Imaginile se şterg singure după 14 zile</strong>, ca să nu se umple baza. Textul mesajului rămâne.</li>
          <li>Textul rămâne obligatoriu: scrie măcar două vorbe lângă imagine.</li>
        </ul>`,
      intrebari: `
        <dl>
          <dt>Cine vede ce scriu?</dt><dd>Tu şi cel care răspunde la mesaje. Colegii nu văd mesajele tale.</dd>
          <dt>Cine vede imaginile?</dt><dd>Tu şi cel care răspunde la mesaje — ca şi textul.</dd>
          <dt>De ce nu se lipeşte imaginea?</dt><dd>Dă întâi clic în căsuţa de text, apoi Ctrl + V. Dacă e un fişier care nu e imagine (de exemplu un PDF sau un Excel), nu se primeşte: fă o captură de ecran. O celulă copiată din Excel se lipeşte ca text.</dd>
          <dt>Pot răspunde la răspuns?</dt><dd>Scrie un mesaj nou; spune în el la ce mesaj te referi.</dd>
        </dl>`,
    },
  },
};
