"""Reglarea negativelor pe o gestiune, din balanța încărcată (PLAN.md, faza C: RN-C3; deciziile 65–70, 94, 98,
112, 113). Fără bază, fără rețea, fără fișiere: primește un dicționar simplu, întoarce un dicționar simplu (JSON).
Același fișier rulează în pagină (Pyodide) și în martorul din linia de comandă (`reglare_negative.py`).

Regulile propunerii sunt NUMAI în `reglare_logica.py` (versiunea 5); aici se construiesc minusurile și candidații
din balanță, se verifică rezultatul și se dau sugestii pentru ce a rămas nestins (sugestii, niciodată aplicate)."""
from __future__ import annotations

import datetime as dt
import difflib
import re
from collections import defaultdict

import reglare_logica as L

MAGAZINE = ("3", "12", "16", "21", "32", "64", "50")   # decizia 94 + răspunsul 40 (Eugen, 15.12): 6 magazine + 50 „Magazin Servicii”
FELURI = ("luna", "inventar")
TOL = L.TOLERANTA
_RE_COD_MOTIV = re.compile(r"acelasi fel exista, dar (la alt pret|in alta grupa|grupa minusului e necunoscuta): ([^\s(;]+)")


class EroareReglare(ValueError):
    """Intrări greșite sau un rezultat care nu trece verificările."""


def _f(x) -> float:
    return float(x) if x not in (None, "") else 0.0


def _data(s, ce):
    try:
        return s if isinstance(s, dt.date) else dt.date.fromisoformat(str(s))
    except ValueError:
        raise EroareReglare(f"{ce}: data „{s}” nu e o dată (AAAA-LL-ZZ)")


def _ultima_zi(d: dt.date) -> dt.date:
    urm = dt.date(d.year + (d.month == 12), d.month % 12 + 1, 1)
    return urm - dt.timedelta(days=1)


def verifica_intrari(intrari: dict):
    g = str(intrari.get("gestiune", "")).strip()
    if g not in MAGAZINE:
        raise EroareReglare(f"gestiunea „{g}” nu se reglează aici: numai magazinele {', '.join(MAGAZINE)}")
    fel = intrari.get("fel")
    if fel not in FELURI:
        raise EroareReglare(f"felul reglării „{fel}” nu există (luna / inventar)")
    de, la = _data(intrari.get("perioada_de"), "perioada_de"), _data(intrari.get("perioada_la"), "perioada_la")
    if de != la.replace(day=1):
        raise EroareReglare(f"balanța trebuie să înceapă pe 1 ale lunii lui {la:%d.%m.%Y} (începe pe {de:%d.%m.%Y})")
    if fel == "luna" and la != _ultima_zi(la):
        raise EroareReglare(f"reglarea de sfârșit de lună cere balanța până în ultima zi a lunii (este până pe {la:%d.%m.%Y})")
    return g, fel, de, la


def _aduna_balanta(randuri):
    """Articolul adunat peste rânduri (locații, loturi): stocuri, intrări, ieșiri, valoare; costul = cel mai mare."""
    a = {}
    for r in randuri:
        cod = L._norm(r.get("cod_art"))
        if not cod:
            continue
        x = a.setdefault(cod, {"cod": cod, "nume": None, "stoc": 0.0, "stoc_initial": 0.0, "intrari": 0.0,
                               "iesiri": 0.0, "valoare": None, "cost": None})
        if not x["nume"] and r.get("nume_art"):
            x["nume"] = r.get("nume_art")
        for k in ("stoc", "stoc_initial", "intrari", "iesiri"):
            x[k] += _f(r.get(k))
        if r.get("valoare") not in (None, ""):
            x["valoare"] = (x["valoare"] or 0.0) + _f(r.get("valoare"))
        if r.get("cost") not in (None, "") and (x["cost"] is None or _f(r.get("cost")) > x["cost"]):
            x["cost"] = _f(r.get("cost"))
    return a


def _cost(x, cost_azi):
    """Decizia 66 / 92: valoare ÷ stoc la stoc pozitiv; altfel `Cost`; lipsă sau zero → costul de azi; altfel 0."""
    c = None
    if x["stoc"] > TOL and x["valoare"] is not None:
        c = x["valoare"] / x["stoc"]
    elif x["cost"] is not None:
        c = x["cost"]
    if c not in (None, 0) and c > 0:
        return round(c, 6), ""
    if cost_azi not in (None, "", 0) and _f(cost_azi) > 0:
        return _f(cost_azi), "cost de azi"
    return 0.0, "fara cost"


def construieste(intrari: dict):
    """Minusurile și candidații pentru `reglare_logica.propune` (deciziile 65–70, 98, 112)."""
    g, fel, de, la = verifica_intrari(intrari)
    bal = _aduna_balanta(intrari.get("balanta") or [])
    produse = {L._norm(k): v for k, v in (intrari.get("produse") or {}).items()}
    stoc_azi = {L._norm(k): v for k, v in (intrari.get("stoc_azi") or {}).items()}
    iesiri_28 = {L._norm(k): v for k, v in (intrari.get("iesiri_28") or {}).items()}
    tranzit = {L._norm(k): v for k, v in (intrari.get("tranzit") or {}).items()}
    depozit = {L._norm(k): v for k, v in (intrari.get("depozit") or {}).items()}
    cost_azi = {L._norm(k): v for k, v in (intrari.get("cost_azi") or {}).items()}
    recent = {L._norm(c) for c in (intrari.get("stinse_recent") or [])}
    minusuri, candidati, note = [], {}, {}
    for cod in sorted(bal):
        x = bal[cod]
        p = produse.get(cod) or {}
        c_unit, nota = _cost(x, cost_azi.get(cod))
        note[cod] = nota
        info = {"nume": p.get("nume") or x["nume"], "familie": p.get("furnizor"), "furnizor": p.get("furnizor"),
                "pret": p.get("pret"), "cost": c_unit, "grupa": p.get("grupa")}
        pe_minus = x["stoc"] < -TOL
        azi = _f(stoc_azi[cod]) if cod in stoc_azi and stoc_azi[cod] not in (None, "") else x["stoc"]
        if pe_minus:
            minusuri.append(dict(info, magazin=g, cod=cod, minus=-x["stoc"], tranzit=_f(tranzit.get(cod)),
                                 depozit=_f(depozit.get(cod)), din_urma=False, stoc_nesigur=False, dovada="",
                                 semnal_din_urma=(x["stoc_initial"] < -TOL and abs(x["intrari"]) <= TOL
                                                  and abs(x["iesiri"]) <= TOL),
                                 # decizia 146: magazinul n-a avut marfa în lună (folosit numai de v6, nu iese în rezultat)
                                 fara_intrari=(abs(x["stoc_initial"]) <= TOL and abs(x["intrari"]) <= TOL)))
        candidati[(g, cod)] = dict(info, stoc_luna=x["stoc"], stoc_azi=azi, vanzari_4s=_f(iesiri_28.get(cod)),
                                   stins_recent=cod in recent, pe_minus=pe_minus, e_marfa=p.get("e_marfa", True))
    return g, fel, de, la, minusuri, candidati, note


def verifica(minusuri, candidati, rez, P):
    """Aceleași verificări ca în `mod_propunere`; excepție la orice abatere."""
    tot = defaultdict(float)
    for m in minusuri:
        tot[m["magazin"]] += float(m["minus"])
    st = defaultdict(float)
    for r in rez:
        st[r["magazin"]] += float(r["buc_stinse"])
    for d in set(tot) | set(st):
        if abs(tot[d] - st[d]) >= 0.01:
            raise EroareReglare(f"conservare {d}: minusuri {tot[d]} față de stinse {st[d]}")
    luat, luat_t1 = defaultdict(float), defaultdict(float)
    for r in rez:
        if r["cod_sursa"]:
            luat[(r["magazin"], L._norm(r["cod_sursa"]))] += float(r["buc_sursa"])
            if r["treapta"] == "T1":
                luat_t1[(r["magazin"], L._norm(r["cod_sursa"]))] += float(r["buc_sursa"])
    for k, v in luat.items():
        c = candidati.get(k)
        if c is None:
            raise EroareReglare(f"sursa {k[1]} nu e în balanță")
        if P.get("t1_fara_rezerva"):
            # versiunea 5 (decizia 138): T1 fără rezervă; celelalte trepte tot cu rezervă
            if v > L.stoc_liber(c["stoc_luna"], c["stoc_azi"]) + 1e-6:
                raise EroareReglare(f"stoc depășit la {k[1]}: luat {v}")
            if v - luat_t1[k] > L.stoc_liber(c["stoc_luna"], c["stoc_azi"], c["vanzari_4s"]) + 1e-6:
                raise EroareReglare(f"stoc liber depășit la {k[1]}: luat {v - luat_t1[k]}")
        elif v > L.stoc_liber(c["stoc_luna"], c["stoc_azi"], c["vanzari_4s"]) + 1e-6:
            raise EroareReglare(f"stoc liber depășit la {k[1]}: luat {v}")
    for r in rez:
        if r["treapta"] in ("T3a", "T3b") and r["pereche_confirmata"] != "pereche confirmata":
            if P.get("acelasi_fel") and not (r["fel_minus"] and r["fel_minus"] == r["fel_sursa"]):
                raise EroareReglare(f"alt fel la {r['cod_minus']} / {r['cod_sursa']}")
            if P.get("cere_aceeasi_grupa") and r["aceeasi_grupa"] != "da":
                raise EroareReglare(f"altă grupă la {r['cod_minus']} / {r['cod_sursa']}")


def propune_gestiune(intrari: dict, parametri: dict | None = None) -> dict:
    """Propunerea pe o gestiune, implicit cu regulile v7 (`parametri` = alți parametri, de ex. `L.PARAMETRI_V6`
    pentru reglările vechi). Ieșire numai cu tipuri simple (se poate face JSON)."""
    P = dict(parametri or L.PARAMETRI_V7)
    g, fel, de, la, minusuri, candidati, note = construieste(intrari)
    rez = L.propune(minusuri, candidati, intrari.get("perechi_fixe") or [], P)
    verifica(minusuri, candidati, rez, P)
    randuri = []
    for r in rez:
        cm = candidati[(g, r["cod_minus"])]
        rr = dict(r, cost_minus=cm["cost"], nota_cost_minus=note.get(r["cod_minus"], ""), cost_sursa=None,
                  nota_cost_sursa="", sursa_stoc_luna=None, sursa_stoc_azi=None, sursa_rezerva=None, nume_sursa=None)
        if r["cod_sursa"]:
            cs = candidati[(g, L._norm(r["cod_sursa"]))]
            rr.update(cost_sursa=cs["cost"], nota_cost_sursa=note.get(L._norm(r["cod_sursa"]), ""),
                      sursa_stoc_luna=cs["stoc_luna"], sursa_stoc_azi=cs["stoc_azi"], sursa_rezerva=cs["vanzari_4s"],
                      nume_sursa=cs["nume"])
        randuri.append(rr)
    stins = defaultdict(float)
    motiv = {}
    for r in rez:
        if r["treapta"] == "T4":
            motiv[r["cod_minus"]] = r["motiv"]
        else:
            stins[r["cod_minus"]] += r["buc_stinse"]
    iesire_minus = []
    for m in minusuri:
        rest = m["minus"] - stins[m["cod"]]
        iesire_minus.append({"cod": m["cod"], "nume": m["nume"], "minus": round(m["minus"], 4), "cost": m["cost"],
                             "nota_cost": note.get(m["cod"], ""), "tranzit": m["tranzit"], "depozit": m["depozit"],
                             "semnal_din_urma": m["semnal_din_urma"], "de_stins": round(max(0.0, rest), 4),
                             "motiv": motiv.get(m["cod"], "")})
    trepte = defaultdict(lambda: {"randuri": 0, "bucati": 0.0})
    for r in rez:
        trepte[r["treapta"]]["randuri"] += 1
        trepte[r["treapta"]]["bucati"] = round(trepte[r["treapta"]]["bucati"] + r["buc_stinse"], 4)
    motive = defaultdict(int)
    for r in rez:
        if r["treapta"] == "T4":
            motive[r["motiv"].split(":")[0]] += 1
    control = {"minusuri": len(minusuri), "bucati": round(sum(m["minus"] for m in minusuri), 4),
               "lei": round(sum(m["minus"] * m["cost"] for m in minusuri), 2),
               "pe_trepte": {k: trepte[k] for k in sorted(trepte)}, "de_verificat_pe_motive": dict(sorted(motive.items())),
               "cost_de_azi": sum(1 for m in minusuri if note.get(m["cod"]) == "cost de azi"),
               "fara_cost": sum(1 for m in minusuri if note.get(m["cod"]) == "fara cost"),
               "din_urma": sum(1 for m in minusuri if m["semnal_din_urma"]),
               "marfa_pe_drum": sum(1 for m in minusuri if m["tranzit"] > TOL),
               "marfa_in_depozit": sum(1 for m in minusuri if m["depozit"] > TOL)}
    return {"versiune": P["versiune"], "gestiune": g, "fel": fel, "perioada_de": de.isoformat(),
            "perioada_la": la.isoformat(), "parametri": P, "minusuri": iesire_minus, "randuri": randuri,
            "control": control}


def sugestii_gestiune(intrari: dict, rezultat: dict, cate: int = 5, parametri: dict | None = None) -> dict:
    """Decizia 113: pentru fiecare minus cu „de stins” peste zero, cel mult `cate` produse ale magazinului care
    pot fi sursă și mai au stoc liber după propunere. Ordinea: produsul din motiv; setul bucății; același fel
    (prețul cel mai apropiat întâi); aceeași rădăcină de cod; același furnizor (denumirea cea mai apropiată).
    Versiunea 6 (decizia 143, `sugestii_furnizor_intai`): setul bucății; apoi același fel — întâi cele de la același
    furnizor, apoi prețul cel mai apropiat (produsul din motiv își păstrează eticheta); aceeași rădăcină de cod; același
    furnizor. După ele, cel mult `sugestii_se_vand_repede` produse care se vând repede (au marfă, dar nu și stoc liber
    cu rezervă), numai din set / același fel / aceeași rădăcină, cu cheia `se_vinde_repede`.
    Versiunea 7 (deciziile 153–160, `sugestii_potriviri`): grupurile set, altă ambalare, același fel (cu sinonimele
    aprobate și asemănarea cuvintelor), aceeași marcă, aceeași rădăcină, baterie de altă mărime, același furnizor (cu
    legătură), cu cote; cheile noi `potrivire`, `factor`, `stins_recent` (vezi `_sugestii_v7`).
    Nu schimbă nici `intrari`, nici `rezultat`. Întoarce {cod minus: [ {cod, nume, eticheta, stoc_liber, cost, pret} ]}."""
    P = dict(parametri or L.PARAMETRI_V7)
    g, _, _, _, minusuri, candidati, _ = construieste(intrari)
    luat = defaultdict(float)
    for r in rezultat.get("randuri") or []:
        if r.get("cod_sursa"):
            luat[L._norm(r["cod_sursa"])] += float(r["buc_sursa"])

    def liber(cod):
        c = candidati.get((g, cod))
        if not c or not L._poate_fi_sursa(c):
            return 0.0
        return L.stoc_liber(c["stoc_luna"], c["stoc_azi"], c["vanzari_4s"], luat[cod])

    def real(cod):       # stocul real rămas, fără rezervă (decizia 143, partea a doua)
        c = candidati.get((g, cod))
        if not c or not L._poate_fi_sursa(c):
            return 0.0
        return L.stoc_liber(c["stoc_luna"], c["stoc_azi"], 0.0, luat[cod])

    surse = sorted(cod for (_, cod), c in candidati.items() if liber(cod) > TOL)
    fel = {cod: L.fel_produs(candidati[(g, cod)].get("nume"), P) for cod in surse}
    cate_repezi = int(P.get("sugestii_se_vand_repede") or 0) if P.get("sugestii_furnizor_intai") else 0
    repezi = sorted(cod for (_, cod), c in candidati.items() if real(cod) > TOL and liber(cod) <= TOL) if cate_repezi else []
    fel_r = {cod: L.fel_produs(candidati[(g, cod)].get("nume"), P) for cod in repezi}
    pe_minus = {m["cod"]: m for m in minusuri}
    if P.get("sugestii_potriviri"):
        return _sugestii_gestiune_v7(rezultat, P, g, minusuri, candidati, luat, liber, real, cate)
    rez = {}
    for mi in rezultat.get("minusuri") or []:
        if float(mi.get("de_stins") or 0) <= TOL:
            continue
        cod_m = L._norm(mi["cod"])
        m = pe_minus[cod_m]
        alese, vazute = [], {cod_m}

        def adauga(cod, eticheta):
            if cod in vazute or cod not in fel or len(alese) >= cate:
                return
            vazute.add(cod)
            c = candidati[(g, cod)]
            alese.append({"cod": cod, "nume": c.get("nume"), "eticheta": eticheta, "stoc_liber": round(liber(cod), 4),
                          "cost": c.get("cost"), "pret": c.get("pret")})

        mo = _RE_COD_MOTIV.search(mi.get("motiv") or "")
        if P.get("sugestii_furnizor_intai"):
            rez[cod_m] = _sugestii_v6(m, cod_m, mo, candidati, g, P, surse, fel, repezi, fel_r, liber, cate, cate_repezi)
            continue
        if mo:
            adauga(L._norm(mo.group(2)), "același fel, alt preț" if mo.group(1) == "la alt pret" else "același fel, altă grupă")
        s = L.set_pentru_buc(cod_m)
        if s:
            adauga(s, "setul lui — scrie câte bucăți are un set")
        fm = L.fel_produs(m.get("nume"), P)
        if fm is not None:
            pm = m.get("pret")

            def dist(cod):
                pc = candidati[(g, cod)].get("pret")
                return (abs(float(pc) - float(pm)) if pc is not None and pm is not None else float("inf"), cod)
            for cod in sorted((c for c in surse if fel[c] == fm), key=dist):
                c = candidati[(g, cod)]
                et = "același fel"
                if L._grupa_fata_de(c, m) != "da":
                    et += ", altă grupă"
                if not L._pret_in_prag(pm, c.get("pret"), P["pret_apropiat"]):
                    et += ", alt preț"
                adauga(cod, et)
        rad = L.radacina(cod_m)
        for cod in surse:
            if L.radacina(cod) == rad:
                adauga(cod, "același cod-rădăcină")
        if str(m.get("furnizor") or "").strip():
            fur = [c for c in surse if L._egal_nenul(candidati[(g, c)].get("furnizor"), m.get("furnizor"))]
            nm = str(m.get("nume") or "").upper()
            for cod in sorted(fur, key=lambda c: (-round(difflib.SequenceMatcher(
                    None, str(candidati[(g, c)].get("nume") or "").upper(), nm).ratio(), 6), c)):
                adauga(cod, "același furnizor")
        rez[cod_m] = alese
    return rez


def _sugestii_v6(m, cod_m, mo, candidati, g, P, surse, fel, repezi, fel_r, liber, cate, cate_repezi):
    """Decizia 143: ordinea v6 a sugestiilor unui minus (vezi `sugestii_gestiune`)."""
    alese, vazute = [], {cod_m}
    din_motiv = {}
    if mo:
        din_motiv[L._norm(mo.group(2))] = ("același fel, alt preț" if mo.group(1) == "la alt pret"
                                           else "același fel, altă grupă")
    pm = m.get("pret")

    def adauga(cod, eticheta, cheie=None):
        if cod in vazute:
            return
        vazute.add(cod)
        c = candidati[(g, cod)]
        x = {"cod": cod, "nume": c.get("nume"), "eticheta": eticheta, "stoc_liber": round(liber(cod), 4),
             "cost": c.get("cost"), "pret": c.get("pret")}
        if cheie:
            x[cheie] = True
        alese.append(x)

    def dist(cod):
        pc = candidati[(g, cod)].get("pret")
        return abs(float(pc) - float(pm)) if pc is not None and pm is not None else float("inf")

    def eticheta_fel(cod):
        if cod in din_motiv:
            return din_motiv[cod]
        c = candidati[(g, cod)]
        et = "același fel"
        if L._grupa_fata_de(c, m) != "da":
            et += ", altă grupă"
        if not L._pret_in_prag(pm, c.get("pret"), P["pret_apropiat"]):
            et += ", alt preț"
        return et

    def tari(coduri, fel_de):
        """Grupurile tari, în ordine: setul bucății; același fel (furnizor întâi, apoi preț); aceeași rădăcină."""
        out = []
        s = L.set_pentru_buc(cod_m)
        if s and s in coduri:
            out.append((s, "setul lui — scrie câte bucăți are un set"))
        fm = L.fel_produs(m.get("nume"), P)
        if fm is not None:
            la_fel = [c for c in coduri if fel_de[c] == fm]
            if din_motiv:
                la_fel += [c for c in din_motiv if c in coduri and c not in la_fel]
            for cod in sorted(la_fel, key=lambda c: (0 if L._egal_nenul(candidati[(g, c)].get("furnizor"), m.get("furnizor"))
                                                      else 1, dist(c), c)):
                out.append((cod, eticheta_fel(cod)))
        else:
            out += [(c, din_motiv[c]) for c in din_motiv if c in coduri]
        rad = L.radacina(cod_m)
        out += [(c, "același cod-rădăcină") for c in coduri if L.radacina(c) == rad]
        return out

    for cod, et in tari(surse, fel):
        if len(alese) < cate:
            adauga(cod, et)
    if str(m.get("furnizor") or "").strip():
        fur = [c for c in surse if L._egal_nenul(candidati[(g, c)].get("furnizor"), m.get("furnizor"))]
        nm = str(m.get("nume") or "").upper()
        for cod in sorted(fur, key=lambda c: (-round(difflib.SequenceMatcher(
                None, str(candidati[(g, c)].get("nume") or "").upper(), nm).ratio(), 6), c)):
            if len(alese) < cate:
                adauga(cod, "același furnizor")
    n = 0
    for cod, et in tari(repezi, fel_r):
        if n >= cate_repezi:
            break
        if cod not in vazute:
            adauga(cod, et, "se_vinde_repede")
            n += 1
    return alese


# ---------------------------------------------------------------- versiunea 7 (RN-P6c, deciziile 153–160)
_RE_FORMAT = re.compile(r"[abc][0-9]")
_MOTIV_STINS = "; a fost el însuși pe minus în ultimele 3 luni — verifică-i stocul"


def _cuvinte_text(nume):
    return re.sub(r"[^0-9a-z]+", " ", L._fara_diacritice(str(nume or "")).lower()).split()


def cuvinte_potrivire(nume, P) -> frozenset:
    """Decizia 154: rădăcinile cuvintelor fără cifre (≥ 3 litere, fără cele sărite) și formatele „a4”, „b5”…"""
    sarite = set(P.get("cuvinte_sarite") or L.CUVINTE_SARITE)
    sin = P.get("sinonime_fel") or L.SINONIME_FEL
    out = set()
    for w in _cuvinte_text(nume):
        if _RE_FORMAT.fullmatch(w):
            out.add(w)
        elif len(w) >= 3 and w not in sarite and not any(ch.isdigit() for ch in w):
            out.add(L._radacina_cuvant(w, sin))
    return frozenset(out)


def pondere(df_w: int, n: int) -> int:
    """Decizia 154: ponderea unui cuvânt care apare în `df_w` din `n` denumiri (număr întreg, fără logaritm)."""
    return (n // max(1, df_w)).bit_length()


def e_rar(w, df_w: int, n: int, P) -> bool:
    """Decizia 154: cuvânt rar = în cel mult max(2, n·‰/1000) denumiri; nu e format, nu e tăiat de Eugen."""
    return (not _RE_FORMAT.fullmatch(w) and w not in set(P.get("sugestii_nu_marca") or ())
            and df_w <= max(2, n * int(P.get("sugestii_rar_la_mie") or 5) // 1000))


def e_cuvant_de_fel(df_fel0_w: int, df_w: int) -> bool:
    """Decizia 157 (îndreptată 17.12.2026): cel puțin jumătate din denumirile cu acest cuvânt ÎNCEP cu el → e un fel
    de produs („minge”), nu o marcă."""
    return df_fel0_w > 0 and 2 * df_fel0_w >= df_w


def e_pachet(nume, P) -> bool:
    """Decizia 155: denumirea spune că e pachet („set”, „top”, „amb.”…)."""
    pachet = set(P.get("sugestii_cuvinte_pachet") or L.CUVINTE_PACHET_V7)
    return any(w in pachet for w in _cuvinte_text(nume))


def fel_sinonim(fel_m, fel_c, P):
    """Decizia 156 (schimbată 17.12.2026): perechea aprobată care face felurile egale, pe ULTIMA rădăcină; altfel None."""
    if not fel_m or not fel_c or tuple(fel_m) == tuple(fel_c) or fel_m[0] == "bater" or fel_c[0] == "bater":
        return None
    if len(fel_m) == 2 and len(fel_c) == 2 and fel_m[0] != fel_c[0]:
        return None
    sin = P.get("sinonime_fel") or L.SINONIME_FEL
    for a, b in P.get("sugestii_sinonime") or ():
        ra, rb = L._radacina_cuvant(a, sin), L._radacina_cuvant(b, sin)
        if ra != rb and {fel_m[-1], fel_c[-1]} == {ra, rb}:
            return (a, b)
    return None


def _stinsa_recent_cu_stoc(c) -> bool:
    """Decizia 158a: singura piedică a sursei e „stinsă recent”."""
    return bool(c.get("stins_recent")) and L._poate_fi_sursa(dict(c, stins_recent=False))


def _alta_baterie(nume_m, nume_c, fel_m, fel_c, P):
    """Decizia 158: amândouă baterii, cu mărimi cunoscute și diferite (AG1 față de AG10) → (mărime minus, mărime sursă)."""
    if not fel_m or not fel_c or fel_m[0] != "bater" or fel_c[0] != "bater":
        return None
    a, b = L.marime_baterie(nume_m, P), L.marime_baterie(nume_c, P)
    return (a, b) if a and b and a != b else None


def _raport_pret(m, c):
    """Decizia 155: (preț sursă ÷ preț minus, „prețul”) sau, fără prețuri, costurile; altfel (None, None)."""
    pm, pc = m.get("pret"), c.get("pret")
    if pm not in (None, "") and pc not in (None, "") and float(pm) > 0 and float(pc) > 0:
        return round(float(pc) / float(pm), 6), "prețul"
    cm, cc = m.get("cost"), c.get("cost")
    if cm not in (None, "") and cc not in (None, "") and float(cm) > 0 and float(cc) > 0:
        return round(float(cc) / float(cm), 6), "costul"
    return None, None


def potrivire_ambalare(cod_m, m, c, P, numai_sursa_pachet=False):
    """Decizia 155: (K, abatere, eticheta) când factorul din denumiri e confirmat de preț; altfel None.
    K = câte unități de minus face o unitate de sursă."""
    nm, nc = m.get("nume"), c.get("nume")
    fm, fc = L.factor_din_nume(nm), L.factor_din_nume(nc)
    pm, pc, ebm = e_pachet(nm, P), e_pachet(nc, P), L.e_buc(cod_m)
    variante = []
    if fc and (ebm or numai_sursa_pachet or (pc and not pm)):
        variante.append((1, float(fc)))
    if not numai_sursa_pachet:
        if fm and pm and not ebm:
            variante.append((2, 1.0 / fm))
        if fm and fc and fm != fc and pm and pc and not ebm:
            variante.append((3, float(fc) / fm))
    if not variante:
        return None
    R, ce = _raport_pret(m, c)
    if R is None:
        return None

    def abatere(k):
        return round(max(R / k, k / R), 6)
    nr, K = min(variante, key=lambda t: (abatere(t[1]), t[0]))
    ab = abatere(K)
    if not (ab <= float(P.get("sugestii_prag_ambalare") or 2.0) and ab < max(R, 1.0 / R)):
        return None
    if numai_sursa_pachet:
        et = f"setul lui: pachet de {fc} — 1 din sursă = {fc} din minus; verificat cu {ce}"
    elif nr == 1:
        et = f"altă ambalare: sursa e pachet de {fc} — 1 din sursă = {fc} din minus; verificat cu {ce}"
    elif nr == 2:
        et = f"altă ambalare: minusul e pachet de {fm}, sursa e la bucată — 1 din minus = {fm} din sursă; verificat cu {ce}"
    else:
        et = f"altă ambalare: pachet de {fm} (minusul), pachet de {fc} (sursa); verificat cu {ce}"
    return round(K, 6), ab, et


def _sugestii_gestiune_v7(rezultat, P, g, minusuri, candidati, luat, liber, real, cate):
    """Deciziile 153–160: un index pe gestiune, apoi grupurile fiecărui minus (vezi `_sugestii_v7`)."""
    cod_toti = sorted(cod for (_, cod) in candidati)
    info = {}
    df = defaultdict(int)
    for cod in cod_toti:
        c = candidati[(g, cod)]
        cuv = cuvinte_potrivire(c.get("nume"), P) if c.get("nume") else frozenset()
        info[cod] = (L.fel_produs(c.get("nume"), P), cuv)
        for w in cuv:
            df[w] += 1
    n = sum(1 for cod in cod_toti if candidati[(g, cod)].get("nume"))
    idx_fel0, idx_ultim, idx_cuv, idx_furn, idx_rad = (defaultdict(list) for _ in range(5))
    for cod in cod_toti:
        fel, cuv = info[cod]
        if fel:
            idx_fel0[fel[0]].append(cod)
            idx_ultim[fel[-1]].append(cod)
        for w in cuv:
            idx_cuv[w].append(cod)
        f = str(candidati[(g, cod)].get("furnizor") or "").strip().upper()
        if f:
            idx_furn[f].append(cod)
        idx_rad[L.radacina(cod)].append(cod)
    libere = {cod for cod in cod_toti if liber(cod) > TOL}
    cate_repezi = int(P.get("sugestii_se_vand_repede") or 0)
    repezi = {cod for cod in cod_toti if real(cod) > TOL and liber(cod) <= TOL} if cate_repezi else set()
    cate_stinse = int(P.get("sugestii_stinse_recent") or 0)
    stinse = ({cod for cod in cod_toti if _stinsa_recent_cu_stoc(candidati[(g, cod)])
               and L.stoc_liber(candidati[(g, cod)]["stoc_luna"], candidati[(g, cod)]["stoc_azi"], 0.0, luat[cod]) > TOL}
              if cate_stinse else set())
    ctx = dict(P=P, g=g, candidati=candidati, info=info, df=df, n=n, idx_fel0=idx_fel0, idx_ultim=idx_ultim,
               idx_cuv=idx_cuv, idx_furn=idx_furn, idx_rad=idx_rad, liber=liber)
    pe_minus = {m["cod"]: m for m in minusuri}
    rez = {}
    for mi in rezultat.get("minusuri") or []:
        if float(mi.get("de_stins") or 0) <= TOL:
            continue
        cod_m = L._norm(mi["cod"])
        mo = _RE_COD_MOTIV.search(mi.get("motiv") or "")
        rez[cod_m] = _sugestii_v7(pe_minus[cod_m], cod_m, mo, ctx, libere, repezi, stinse, cate, cate_repezi, cate_stinse)
    return rez


def _grupuri_v7(m, cod_m, mo, ctx, pool, cu_furnizor):
    """Deciziile 155–158: grupurile 1–6 (fiecare o listă ordonată de (cod, eticheta, potrivire, factor)) dintr-un
    „pool” de coduri. Un cod ține de primul grup care îl prinde."""
    P, g, candidati, info, df, n = ctx["P"], ctx["g"], ctx["candidati"], ctx["info"], ctx["df"], ctx["n"]
    fel_m, cuv_m = info[cod_m]
    pm = m.get("pret")
    fur_m = str(m.get("furnizor") or "").strip().upper()
    vazute = {cod_m}
    grupuri = {k: [] for k in ("set", "ambalare", "fel", "marca", "radacina", "baterie", "furnizor")}

    def c_(cod):
        return candidati[(g, cod)]

    def furn(cod):
        return 0 if L._egal_nenul(c_(cod).get("furnizor"), m.get("furnizor")) else 1

    def dist(cod):
        pc = c_(cod).get("pret")
        return abs(float(pc) - float(pm)) if pc is not None and pm is not None else float("inf")

    def baterie_alta(cod):
        return P.get("sugestii_fara_alt_tip_baterie") and _alta_baterie(m.get("nume"), c_(cod).get("nume"), fel_m,
                                                                        info[cod][0], P)

    def rare_comune(cod):
        comune = [w for w in cuv_m & info[cod][1] if w not in set(fel_m or ()) and e_rar(w, df[w], n, P)]
        return sorted(comune, key=lambda w: (-pondere(df[w], n), w))

    def poate_fi_marca(w):
        return not (P.get("sugestii_marca_fara_fel") and e_cuvant_de_fel(len(ctx["idx_fel0"].get(w, ())), df[w]))

    def marci_comune(cod):
        """Decizia 157, „Ce cuvânt poate fi marcă”: nu e felul sursei, nu e cuvânt de fel în magazin."""
        rare = rare_comune(cod)
        if not P.get("sugestii_marca_fara_fel"):
            return rare
        fel_c = set(info[cod][0] or ())
        return [w for w in rare if w not in fel_c and poate_fi_marca(w)]

    def pune(grup, lista):
        for cod, et, factor in lista:
            if cod in vazute:
                continue
            vazute.add(cod)
            grupuri[grup].append((cod, et, grup, factor))

    # 1. setul bucății (pe cod)
    s = L.set_pentru_buc(cod_m)
    if s and s in pool and not baterie_alta(s):
        a = potrivire_ambalare(cod_m, m, c_(s), P, numai_sursa_pachet=True)
        pune("set", [(s, a[2], a[0]) if a else (s, "setul lui — scrie câte bucăți are un set", None)])
    # 2. altă ambalare
    if fel_m:
        amb = []
        for cod in ctx["idx_fel0"].get(fel_m[0], ()):
            if cod in vazute or cod not in pool or baterie_alta(cod):
                continue
            a = potrivire_ambalare(cod_m, m, c_(cod), P)
            if a:
                amb.append(((furn(cod), 0 if info[cod][0] == fel_m else 1, a[1], cod), (cod, a[2], a[0])))
        pune("ambalare", [x for _, x in sorted(amb)])
    # 3. același fel (cu produsul din motiv și cu sinonimele aprobate)
    din_motiv = {}
    if mo:
        din_motiv[L._norm(mo.group(2))] = ("același fel, alt preț" if mo.group(1) == "la alt pret"
                                           else "același fel, altă grupă")
    fel_lista = {}
    if fel_m:
        for cod in ctx["idx_fel0"].get(fel_m[0], ()):
            if info[cod][0] == fel_m:
                fel_lista[cod] = None
        for a, b in P.get("sugestii_sinonime") or ():
            sin = P.get("sinonime_fel") or L.SINONIME_FEL
            for w in (L._radacina_cuvant(a, sin), L._radacina_cuvant(b, sin)):
                for cod in ctx["idx_ultim"].get(w, ()):
                    if cod not in fel_lista:
                        pereche = fel_sinonim(fel_m, info[cod][0], P)
                        if pereche:
                            fel_lista[cod] = pereche
    for cod in din_motiv:
        fel_lista.setdefault(cod, None)
    fel_sort = []
    for cod, pereche in fel_lista.items():
        if cod in vazute or cod not in pool or baterie_alta(cod):
            continue
        c = c_(cod)
        if cod in din_motiv:
            et = din_motiv[cod]
        else:
            et = f"același fel, alt cuvânt ({pereche[0]} ≈ {pereche[1]})" if pereche else "același fel"
            if L._grupa_fata_de(c, m) != "da":
                et += ", altă grupă"
            if not L._pret_in_prag(pm, c.get("pret"), P["pret_apropiat"]):
                et += ", alt preț"
        rare = rare_comune(cod)
        if rare:
            et += "; în comun: " + ", ".join(w.upper() for w in rare[:2])
        asem = sum(pondere(df[w], n) for w in cuv_m & info[cod][1])
        fel_sort.append(((furn(cod), 1 if pereche else 0, -asem, dist(cod), cod), (cod, et, None)))
    pune("fel", [x for _, x in sorted(fel_sort)])
    # 4. aceeași marcă sau serie
    marca = []
    cand = sorted({cod for w in cuv_m if w not in set(fel_m or ()) and e_rar(w, df[w], n, P) and poate_fi_marca(w)
                   for cod in ctx["idx_cuv"].get(w, ())})
    for cod in cand:
        if cod in vazute or cod not in pool or baterie_alta(cod):
            continue
        c = c_(cod)
        if not (furn(cod) == 0 or L._grupa_fata_de(c, m) == "da"):
            continue
        rare = marci_comune(cod)
        if not rare:
            continue
        et = "aceeași marcă sau serie: " + ", ".join(w.upper() for w in rare[:2])
        if L._grupa_fata_de(c, m) != "da":
            et += ", altă grupă"
        marca.append(((furn(cod), -sum(pondere(df[w], n) for w in rare), dist(cod), cod), (cod, et, None)))
    pune("marca", [x for _, x in sorted(marca)])
    # 5. aceeași rădăcină de cod
    pune("radacina", [(cod, "același cod-rădăcină", None) for cod in ctx["idx_rad"].get(L.radacina(cod_m), ())
                      if cod in pool and not baterie_alta(cod)])
    if not cu_furnizor:
        return grupuri
    # 5a. baterie de altă mărime (decizia 158, numai cu parametrul peste 0)
    if int(P.get("sugestii_baterii_alta_marime") or 0) > 0 and fel_m and fel_m[0] == "bater":
        bat = []
        for cod in ctx["idx_fel0"].get("bater", ()):
            if cod in vazute or cod not in pool:
                continue
            mar = _alta_baterie(m.get("nume"), c_(cod).get("nume"), fel_m, info[cod][0], P)
            if mar and (furn(cod) == 0 or L._grupa_fata_de(c_(cod), m) == "da"):
                et = (f"baterie de ALTĂ mărime: {mar[1].upper()} (minusul e {mar[0].upper()}) — "
                      "numai dacă nu ai mărimea potrivită")
                bat.append(((furn(cod), dist(cod), cod), (cod, et, None)))
        pune("baterie", [x for _, x in sorted(bat)])
    # 6. același furnizor (cu legătură)
    if fur_m:
        nm = str(m.get("nume") or "").upper()
        fur = []
        for cod in ctx["idx_furn"].get(fur_m, ()):
            if cod in vazute or cod not in pool or baterie_alta(cod):
                continue
            if P.get("sugestii_furnizor_cu_legatura"):
                comun = [w for w in cuv_m & info[cod][1] if not _RE_FORMAT.fullmatch(w)]
                if not comun and L._grupa_fata_de(c_(cod), m) != "da":
                    continue
            fur.append(cod)
        fur.sort(key=lambda c: (-round(difflib.SequenceMatcher(None, str(c_(c).get("nume") or "").upper(), nm).ratio(), 6), c))
        pune("furnizor", [(cod, "același furnizor", None) for cod in fur])
    return grupuri


_ORDINE_V7 = ("set", "ambalare", "fel", "marca", "radacina", "baterie", "furnizor")


def _sugestii_v7(m, cod_m, mo, ctx, libere, repezi, stinse, cate, cate_repezi, cate_stinse):
    """Decizia 159: cel mult `cate` cu stoc liber (cu cote), apoi cel mult `cate_repezi` care se vând repede (grupurile
    1–5), apoi cel mult `cate_stinse` stinse recent (grupurile 1–3)."""
    P, g, candidati, liber = ctx["P"], ctx["g"], ctx["candidati"], ctx["liber"]
    cote = P.get("sugestii_cote") or {}
    gr = _grupuri_v7(m, cod_m, mo, ctx, libere, True)
    ales = []      # (index grup, loc în grup, element)

    def ia(grup, cat):
        k = 0
        for loc, x in enumerate(gr[grup]):
            if len(ales) >= cate or k >= cat:
                break
            if any(y[2] is x for y in ales):
                continue
            ales.append((_ORDINE_V7.index(grup), loc, x))
            k += 1
    inf = 10 ** 9
    for grup, cat in (("set", inf), ("ambalare", int(cote.get("ambalare", inf))), ("fel", int(cote.get("fel", inf))),
                      ("marca", int(cote.get("marca", inf))), ("radacina", inf)):
        ia(grup, cat)
    for grup in ("ambalare", "fel", "marca"):
        ia(grup, inf)
    ia("baterie", int(P.get("sugestii_baterii_alta_marime") or 0))
    ia("furnizor", inf)
    ales.sort(key=lambda t: (t[0], t[1]))
    out, vazute = [], {cod_m}

    def adauga(x, stoc, cheie=None, sufix=""):
        cod, et, potrivire, factor = x
        vazute.add(cod)
        c = candidati[(g, cod)]
        d = {"cod": cod, "nume": c.get("nume"), "eticheta": et + sufix, "stoc_liber": stoc, "cost": c.get("cost"),
             "pret": c.get("pret"), "potrivire": potrivire}
        if factor is not None:
            d["factor"] = factor
        if cheie:
            d[cheie] = True
        out.append(d)
    for _, _, x in ales:
        adauga(x, round(liber(x[0]), 4))
    if cate_repezi and repezi:
        gr_r = _grupuri_v7(m, cod_m, mo, ctx, repezi, False)
        k = 0
        for grup in ("set", "ambalare", "fel", "marca", "radacina"):
            for x in gr_r[grup]:
                if k < cate_repezi and x[0] not in vazute:
                    adauga(x, round(liber(x[0]), 4), "se_vinde_repede")
                    k += 1
    if cate_stinse and stinse:
        gr_s = _grupuri_v7(m, cod_m, mo, ctx, stinse, False)
        k = 0
        for grup in ("set", "ambalare", "fel"):
            for x in gr_s[grup]:
                if k < cate_stinse and x[0] not in vazute:
                    adauga(x, 0.0, "stins_recent", _MOTIV_STINS)
                    k += 1
    return out
