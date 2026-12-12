// ARAFURA — instrucţiuni de folosire, câte una pe fiecare pagină (PLAN.md, deciziile 100–110).
// Se schimbă NUMAI textele de aici; logica e în app.js. Fiecare text e HTML simplu, scris de noi:
// numai p, ul, ol, li, dl, dt, dd, strong, em, code, br, span (atribut permis: class).
// Fără telefoane, e-mailuri, cifre reale sau nume de furnizori (depozitul paginii e public).
window.ARAFURA_INSTRUCTIUNI = {
  sectiuni: [
    { cheie: 'laCe',      titlu: 'La ce foloseşte pagina' },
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
    'inventar': {
      laCe: `
        <p>Aici deschizi o numărare (sesiune), vezi în timp ce se numără ce s-a scanat şi la sfârşit descarci lista de diferenţe pentru reglare. Numărătorul lucrează pe pagina de numărare (adresa e scrisă sus), cu contul lui de numărare; el nu vede stocul şi costul. Vede, la fiecare produs scanat: preţul numai la inventarul din magazine (lista MAGAZINE; la Showroom apare după ce vine lista Showroom, la depozite niciodată), ultimul furnizor cu data facturii, ultima intrare şi ultima vânzare în gestiune, ultima vânzare pe firmă şi unitatea de măsură („SE NUMĂRĂ LA", mare, pe fond portocaliu când nu e bucată). Când codul nu se citește, folosește „Caută produs" (după nume sau cod).</p>
        <p><strong>Regula de lucru la magazine</strong> (Tomis 3, Marvimex, Medgidia, Poarta 6, Babadag, Năvodari):</p>
        <p><em>De ştiut:</em> marfa trimisă din depozit trece prin gestiunea X („pe drum") şi intră în stocul magazinului abia când magazinul face recepţia. Retururile magazinului spre depozit nu trec prin X: ies din magazin în aceeaşi zi. Balanţa arată numai ce e în program — ce e în X NU e în stocul magazinului şi nici nu se numără.</p>
        <ol>
          <li><strong>Cu o săptămână înainte:</strong> se hotărăsc magazinul, categoria şi ziua; se anunţă magazinul.</li>
          <li><strong>Până în ziua dinaintea numărării (inclusiv):</strong> se lucrează normal, depozitul poate trimite marfă. Tot ce ajunge fizic în magazin în aceste zile se <strong>recepţionează în aceeaşi zi</strong>; retururile spre depozit se fac cu document, iar marfa lor pleacă fizic.</li>
          <li><strong>În ziua numărării, dimineaţa:</strong> se scoate din backoffice balanţa pe TOATĂ firma, de la 1 ale lunii până ieri inclusiv, cu numele <code>AAAA-LL-ZZ-FIRMA.xlsx</code> (data de ieri), şi se pune în folderul ARAFURA-INVENTAR din Drive. „Sesiune nouă" — magazinul, ce se numără, ziua — FĂRĂ bifa „de probă". În sesiune: „Încarcă ultima balanță din Drive" → „Folosește acest fișier" → citeşti rezumatul → „Confirmă" (de rezervă: „Încarcă balanța de pe calculator"). Până atunci stocul e „ORIENTATIV".</li>
          <li><strong>În ziua numărării, până la sfârşit:</strong> nu se vinde din categoria numărată (la „Tot magazinul" — nimic) şi nu se face niciun document pentru ea (recepţie, transfer, retur). Marfa care ajunge în ziua numărării rămâne <strong>în cutii închise, deoparte, NESCANATĂ</strong>. Numărătorul scanează; tu vezi aici, la fiecare 10 secunde, ce a numărat.</li>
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
          <dt>Nescanate, cu stoc în program</dt><dd>produse din categoria numărată care au stoc în program, dar nu au fost scanate. Pot fi lipsă de pe raft sau uitate la numărare — se verifică înainte de reglare.</dd>
          <dt>Diferențe suspecte</dt><dd>produse scanate la care numărătoarea diferă foarte mult de program: de 10 ori sau mai mult (și cu cel puțin 5 bucăți), 20+ numărate fără stoc în program, sau numărat 0 la 20+ în program. Des e o confuzie de unitate (top / set / cutie numărate ca bucăți). Verifică-le la raft înainte de închidere; închiderea rămâne posibilă (primești doar o atenționare). Fără balanța zilei lista e provizorie.</dd>
          <dt>De clarificat / Coduri de clarificat</dt><dd>din 12.12.2026, codul scanat care nu există nicăieri NU se mai numără: pe laptop sună alarma, ecranul se face roşu şi scanarea se blochează până la click de mouse; produsul se pune deoparte. Codul apare aici (în cel mult 10 secunde, cu „(N)” în titlul filei). „Leagă de un produs” = cauţi produsul după o bucată de denumire sau de cod şi confirmi; legătura e PERMANENTĂ (la toate inventarele), apoi numărătorul scanează produsul din nou şi se numără normal. „Nu se numără” = numai la inventarul acesta (de ex. o etichetă de pe cutie). „Anulează” desface lămurirea. Numărătorul poate încerca până la 3 coduri de bare de pe acelaşi produs (butonul „Scanează alt cod al produsului”); aici ajung numai codurile produselor la care niciun cod n-a fost bun. Codurile greşite ale aceluiaşi produs apar împreună, ca un singur „Produs necunoscut nr. N”; „Leagă de un produs”, „Nu se numără” şi „Anulează” se fac o singură dată, pentru toate codurile lui. Sesiunea NU se poate închide cât mai e ceva „DE CLARIFICAT”; codurile legate, dar încă nescanate din nou, dau doar o atenţionare.</dd>
          <dt>Coduri necunoscute (regula veche)</dt><dd>numai la sesiunile făcute înainte de 12.12.2026: coduri necunoscute numărate, cu două vorbe (titlu, preţ).</dd>
          <dt>Din altă categorie</dt><dd>produse scanate care nu sunt din categoria numărată; nu intră în diferenţe.</dd>
          <dt>Produse noi scanate</dt><dd>produse din balanţă pe care baza noastră nu le cunoaşte încă, dar au fost numărate — intră în fişierul TEAM.</dd>
          <dt>Produse vechi scanate</dt><dd>produse care nu mai sunt în lista curentă, dar există în istoricul firmei (din 04.2024) — de exemplu cu etichetă veche; numărătorul le vede galben. Intră în fişierul TEAM cu stoc scriptic 0.</dd>
          <dt>Produse noi NESCANATE</dt><dd>produse din balanţă necunoscute încă la noi şi nescanate — NU intră în fişierul TEAM; în TEAM rămân cu stocul vechi. De obicei lista e goală.</dd>
        </dl>`,
      filtre: `
        <p>„Descarcă lista" dă fişierul pentru Excel cu toate produsele din categorie (numărate şi NESCANATE), cu diferenţa. Codurile se păstrează ca text (ISBN întreg). Al doilea buton dă codurile necunoscute, codurile de clarificat (cu starea lor) şi produsele din altă categorie. Dacă fişierul are „ORIENTATIV" în nume, balanţa zilei nu fusese încărcată.</p>
        <p>„Descarcă pentru TEAM" dă fişierul Excel care se importă în programul TEAM (forma primită de la TEAM). Intră: toată categoria din balanţă (nescanatele cu 0), produsele găsite în plus faţă de balanţă, produsele noi scanate şi produsele vechi scanate (din istoricul firmei, cu scriptic 0). NU intră: codurile necunoscute, produsele din altă categorie şi produsele noi nescanate. Se dă numai după ce balanţa e încărcată. Dacă sesiunea e încă deschisă, numele primeşte „-PROVIZORIU"; la o sesiune de probă, „-PROBA". Sub butoane apare un mesaj cu câte rânduri are fişierul şi ce n-a intrat.</p>`,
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
  },
};
