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
    """Propunerea pe o gestiune, implicit cu regulile v6 (`parametri` = alți parametri, de ex. `L.PARAMETRI_V5`
    pentru reglările vechi). Ieșire numai cu tipuri simple (se poate face JSON)."""
    P = dict(parametri or L.PARAMETRI_V6)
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
    Nu schimbă nici `intrari`, nici `rezultat`. Întoarce {cod minus: [ {cod, nume, eticheta, stoc_liber, cost, pret} ]}."""
    P = dict(parametri or L.PARAMETRI_V6)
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
