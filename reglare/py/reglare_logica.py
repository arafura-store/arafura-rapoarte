"""Regulile pentru „Reglare negative” (PLAN.md, RN) — funcții pure, fără bază și fără rețea.

Aceleași reguli le folosesc programul de citire (reglare_negative.py) și, mai târziu, pagina.
Orice schimbare de regulă = VERSIUNE nouă (decizia 19).
Versiunea 7 (RN-P6c, deciziile 151–163): propunerea e cea din v6; se schimbă numai sugestiile (reglare_pagina.py).
"""
from __future__ import annotations

import math
import re
from collections import defaultdict

VERSIUNE = "1"
TOLERANTA = 0.0005          # sub atât, două cantități sunt „egale”
PRET_APROPIAT = 0.20        # ±20% (decizia 11, clasa 3; decizia 15, T3)

CLASE = (
    "set-bucata",
    "frate",
    "familie+furnizor+pret",
    "familie",
    "furnizor",
    "nicio legatura",
)

_RE_S = re.compile(r"^(\d+)S\d*$")


def _norm(cod) -> str:
    return str(cod or "").strip().upper()


def e_buc(cod) -> bool:
    """Codul unei bucăți dintr-un set: se termină în BUC și are ceva înainte (308161BUC)."""
    c = _norm(cod)
    return len(c) > 3 and c.endswith("BUC")


def set_pentru_buc(cod):
    """Codul setului pentru un cod …BUC (308161BUC → 308161); altfel None."""
    c = _norm(cod)
    return c[:-3] if e_buc(c) else None


def radacina(cod) -> str:
    """Rădăcina codului: fără BUC la sfârșit, fără sufixul S / S1 / S2 după cifre, fără partea de după punct.
    308331.1 → 308331; 402774S1 → 402774; 308161BUC → 308161; 12345 → 12345."""
    c = _norm(cod)
    if e_buc(c):
        c = c[:-3]
    c = c.split(".", 1)[0]
    m = _RE_S.match(c)
    if m:
        c = m.group(1)
    return c


def _acelasi_pret(a, b) -> bool:
    return a is not None and b is not None and abs(float(a) - float(b)) < 0.005


def _pret_apropiat(p_iesire, p_intrare) -> bool:
    if p_iesire is None or p_intrare is None:
        return False
    p_in = float(p_intrare)
    if p_in <= 0:
        return False
    return abs(float(p_iesire) - p_in) <= PRET_APROPIAT * p_in + 1e-9


def _egal_nenul(a, b) -> bool:
    return a not in (None, "") and b not in (None, "") and str(a).strip().upper() == str(b).strip().upper()


def clasa_legaturii(iesire: dict, intrari: list[dict]):
    """Decizia 11: pune o linie de IEȘIRE a lui Lucian în prima clasă care se potrivește față de liniile
    de INTRARE din același magazin și aceeași lună.
    Fiecare dict are: cod, familie, furnizor, pret. Întoarce (clasa, cod_intrare) — cod_intrare None la „nicio legatura”.
    Ordinea: întâi clasa (1..6), iar în cadrul clasei, prima intrare în ordinea codului (rezultat stabil)."""
    c_out = _norm(iesire.get("cod"))
    candidati = sorted((x for x in intrari if _norm(x.get("cod")) != c_out), key=lambda x: _norm(x.get("cod")))

    def gaseste(cond):
        for x in candidati:
            if cond(x):
                return _norm(x.get("cod"))
        return None

    reguli = (
        lambda x: set_pentru_buc(x.get("cod")) == c_out or set_pentru_buc(c_out) == _norm(x.get("cod")),
        lambda x: radacina(x.get("cod")) == radacina(c_out) and _acelasi_pret(x.get("pret"), iesire.get("pret")),
        lambda x: _egal_nenul(x.get("familie"), iesire.get("familie"))
        and _egal_nenul(x.get("furnizor"), iesire.get("furnizor"))
        and _pret_apropiat(iesire.get("pret"), x.get("pret")),
        lambda x: _egal_nenul(x.get("familie"), iesire.get("familie")),
        lambda x: _egal_nenul(x.get("furnizor"), iesire.get("furnizor")),
    )
    for clasa, cond in zip(CLASE, reguli):
        cod = gaseste(cond)
        if cod is not None:
            return clasa, cod
    return CLASE[-1], None


def retur_pe_bon(stoc_inainte: float, cantitate_retur: float, alte_vanzari_pe_bon: int) -> bool:
    """Decizia 13: retur pe bon (cantitate pozitivă) pe o poziție aflată pe minus, care o aduce FIX la zero,
    iar pe același bon s-a vândut alt produs → „stins prin bon”, nu prin reglare."""
    if cantitate_retur is None or stoc_inainte is None:
        return False
    if not (stoc_inainte < -TOLERANTA and cantitate_retur > TOLERANTA):
        return False
    return abs(stoc_inainte + cantitate_retur) <= TOLERANTA and (alte_vanzari_pe_bon or 0) > 0


# ---------------------------------------------------------------- RN-4: perechi fixe
_RE_COD_S = re.compile(r"^(.*\d)S\d*$")
_RE_FACTOR_NUME = re.compile(r"(\d+)\s*(?:buc|bucati|coli|file|foi)\b|(?:/|amb\.?\s*)(\d+)\s*(?:buc|bucati)?\b", re.I)


def baza_cod_s(cod):
    """Codul fără sufixul S / S1 / S2 de la sfârșit (402774S1 → 402774; 205601.2S3 → 205601.2); altfel None."""
    m = _RE_COD_S.match(_norm(cod))
    return m.group(1) if m else None


def fel_cod_s(pret_cod, pret_baza):
    """Un cod …S1 față de codul de bază: același preț → „frate” (variantă de culoare);
    baza de cel puțin 1,5 ori mai scumpă → „set-bucata” (bucata dintr-un set, de confirmat de om); altfel None."""
    if pret_cod is None or pret_baza is None or float(pret_cod) <= 0:
        return None
    if _acelasi_pret(pret_cod, pret_baza):
        return "frate"
    if float(pret_baza) >= 1.5 * float(pret_cod):
        return "set-bucata"
    return None


def factor_din_nume(nume):
    """Bucăți pe set citite din denumire: „100buc/top”, „3 buc/set”, „100 coli/mapa”, „(amb.100buc)”, „color 1003/60”.
    Întoarce cel mai mare număr > 1 găsit, sau None."""
    if not nume:
        return None
    gasite = []
    for m in _RE_FACTOR_NUME.finditer(str(nume)):
        v = m.group(1) or m.group(2)
        if v and 1 < int(v) <= 10000:
            gasite.append(int(v))
    return max(gasite) if gasite else None


def factor_din_istoric(rapoarte):
    """Factorul „dedus” din reglările lui Lucian: mediana rapoartelor bucăți intrate / seturi ieșite
    (numai rapoartele > 1), rotunjită la întreg. None dacă nu există."""
    r = sorted(float(x) for x in rapoarte if x and float(x) > 1)
    if not r:
        return None
    n = len(r)
    med = r[n // 2] if n % 2 else (r[n // 2 - 1] + r[n // 2]) / 2
    return round(med)


def alege_factor(din_excel=None, din_istoric=None, din_nume=None):
    """Ordinea (PLAN RN-4): Excel-ul completat de om > raportul măsurat la Lucian („dedus”) > denumirea.
    Întoarce (factor, sursa) sau (None, "necunoscut")."""
    for v, s in ((din_excel, "excel"), (din_istoric, "dedus din reglari"), (din_nume, "din denumire")):
        if v:
            return v, s
    return None, "necunoscut"


# ---------------------------------------------------------------- RN-5: propunerea (versiunea 1)
import difflib  # noqa: E402

PARAMETRI_IMPLICITI = {
    "versiune": VERSIUNE,
    "pret_apropiat": PRET_APROPIAT,   # T3: ±20%
    "saptamani_rezerva": 4,           # rezerva = vânzarea ultimelor 4 săptămâni (decizia 16, întrebarea 4)
    "luni_fara_stingere": 3,          # sursa nu a fost ea însăși stinsă în ultimele 3 luni
    "max_surse": 3,                   # cel mult 3 surse pe un minus
}


def stoc_liber(stoc_luna, stoc_azi, rezerva=0.0, deja_luat=0.0) -> float:
    """Decizia 16: cel mai mic dintre stocul de la sfârșitul lunii și stocul de azi, minus rezerva și ce s-a
    luat deja în aceeași propunere; niciodată sub zero."""
    s = min(float(stoc_luna or 0), float(stoc_azi or 0)) - float(rezerva or 0) - float(deja_luat or 0)
    return max(0.0, s)


def _poate_fi_sursa(c: dict) -> bool:
    return (float(c.get("stoc_luna") or 0) > TOLERANTA and float(c.get("stoc_azi") or 0) > TOLERANTA
            and not c.get("stins_recent") and not c.get("pe_minus") and c.get("e_marfa", True) is not False)


def _asemanare(a, b) -> float:
    return difflib.SequenceMatcher(None, str(a or "").upper(), str(b or "").upper()).ratio()


def _pret_in_prag(p_minus, p_cand, prag) -> bool:
    if p_minus is None or p_cand is None or float(p_minus) <= 0:
        return False
    return abs(float(p_cand) - float(p_minus)) <= prag * float(p_minus) + 1e-9


def _memorie_fel(P):
    """Numai viteză (RN-C2a), nicio regulă: ține minte felul fiecărei denumiri cât durează O chemare a lui
    `propune`. `fel_produs` rămâne fără stare. Numai denumirile `str` intră în memorie (1, 1.0 și True ar
    avea aceeași cheie, dar alt text)."""
    memorie = {}

    def fel_tinut(denumire):
        if type(denumire) is not str:
            return fel_produs(denumire, P)
        try:
            return memorie[denumire]
        except KeyError:
            f = memorie[denumire] = fel_produs(denumire, P)
            return f
    return fel_tinut


def _t3_v2(m, mag, cod, set_cod, rest, surse, motiv_rest, fel_m, fixe, pe_mag, liber, luat, rand, P, fel_tinut):
    """Treapta T3 a versiunii 2. Ordinea candidaților (decizia 32): pereche confirmată de om; T3a înaintea
    T3b; pereche din istoric (care trece regula v2); denumirea cea mai apropiată; stocul liber; codul."""
    confirmate = {_norm(p["sursa"]) for p in fixe.get(cod, [])
                  if p.get("sursa") and str(p.get("confirmat") or "").strip().lower() == "da"
                  and not str(p.get("fel", "")).startswith("set-bucata")}
    ist = {_norm(p["sursa"]) for p in fixe.get(cod, [])
           if p.get("sursa") and p.get("fel") in ("familie+furnizor+pret", "familie")}
    cand, alt_pret, alta_grupa = [], [], []
    cere_grupa = bool(P.get("cere_aceeasi_grupa"))   # versiunea 4 (decizia 47); fără ea: exact ca înainte
    for sc, c in pe_mag.get(mag, []):
        if sc == cod or sc == set_cod:
            continue
        conf = sc in confirmate
        acelasi = fel_m is not None and fel_tinut(c.get("nume")) == fel_m
        pret_ok = _pret_in_prag(m.get("pret"), c.get("pret"), P["pret_apropiat"])
        g = _grupa_fata_de(c, m) if cere_grupa else "da"
        if not conf and not (acelasi and pret_ok and g == "da"):
            if acelasi and c.get("pret") is not None and m.get("pret") is not None and liber(mag, sc) > TOLERANTA:
                if g == "da":
                    alt_pret.append((abs(float(c["pret"]) - float(m["pret"])), sc, c))
                else:
                    alta_grupa.append((0 if pret_ok else 1, abs(float(c["pret"]) - float(m["pret"])), sc, c, g))
            continue
        lib = liber(mag, sc)
        if lib <= TOLERANTA:
            continue
        t3a = conf or _egal_nenul(c.get("furnizor"), m.get("furnizor"))
        cand.append(((0 if conf else 1), (0 if t3a else 1), (0 if sc in ist else 1),
                     -round(_asemanare(c.get("nume"), m.get("nume")), 6), -lib, sc, c, t3a, conf))
    for *_, sc, c, t3a, conf in sorted(cand, key=lambda x: x[:6]):
        if rest <= TOLERANTA or surse >= P["max_surse"]:
            break
        q = min(rest, liber(mag, sc))
        if q <= TOLERANTA:
            continue
        rand("T3a" if t3a else "T3b", sc, q, q, float(c.get("cost") or 0),
             confirmat="pereche confirmata" if conf else ("istoric" if sc in ist else ""))
        luat[(mag, sc)] += q
        rest -= q
        surse += 1
    if rest > TOLERANTA and motiv_rest == "nicio sursa potrivita":
        if fel_m is None and not cand:
            motiv_rest = "fara denumire"
        elif not cand and alt_pret:
            d, sc, c = sorted(alt_pret, key=lambda x: (x[0], x[1]))[0]
            motiv_rest = f"acelasi fel exista, dar la alt pret: {sc} ({float(c['pret']):.2f})"
        elif not cand and alta_grupa:
            *_, sc, c, g = sorted(alta_grupa, key=lambda x: (x[0], x[1], x[2]))[0]
            if m.get("grupa") in (None, "") or not str(m.get("grupa")).strip():
                motiv_rest = f"acelasi fel exista, dar grupa minusului e necunoscuta: {sc}"
            elif g == "necunoscut":
                motiv_rest = f"acelasi fel exista, dar in alta grupa: {sc} (grupa necunoscuta)"
            else:
                motiv_rest = f"acelasi fel exista, dar in alta grupa: {sc} ({str(c.get('grupa')).strip()})"
    return rest, surse, motiv_rest


def _grupa_fata_de(c: dict, m: dict) -> str:
    """Decizia 49: grupa sursei față de minus — „da” / „nu” / „necunoscut” (ca în coloana „aceeasi grupa”)."""
    gc, gm = c.get("grupa"), m.get("grupa")
    if gc in (None, "") or gm in (None, "") or not str(gc).strip() or not str(gm).strip():
        return "necunoscut"
    return "da" if _egal_nenul(gc, gm) else "nu"


def propune(minusuri: list[dict], candidati: dict, perechi_fixe: list[dict], parametri: dict | None = None):
    """Deciziile 14–19. Pentru fiecare minus (magazin, cod) caută surse în același magazin, pe trepte:
      T1 set–bucată (din setul lui, cantitate = minus ÷ factor, fracții de set permise),
      T2 frate (aceeași rădăcină și același preț, sau pereche fixă „frate”), bucată la bucată,
      T3 asemănător (perechi fixe din istoric, apoi aceeași familie + același furnizor + preț ±20%),
      T4 nestins (cu motiv) — tot ce rămâne.
    Versiunea 5 (deciziile 135–138): la un minus întreg fiecare rând stinge bucăți întregi (rotunjit în jos; o sursă
    cu sub o bucată liberă nu e folosită), iar la T1 nu se scade rezerva (`bucati_intregi`, `t1_fara_rezerva`).
    Versiunea 6 (deciziile 139–150): prescurtările din denumiri citite ca și cuvântul întreg (`PRESCURTARI_V6`),
    iar „marfă în depozit” intră în motiv numai când magazinul n-a avut marfa în lună (`depozit_numai_fara_intrari`).
    minusuri: [{magazin, cod, minus (bucăți, pozitiv), cost, nume, familie, furnizor, pret,
                tranzit, din_urma, stoc_nesigur}]
    candidati: {(magazin, cod): {stoc_luna, stoc_azi, vanzari_4s, stins_recent, pe_minus, e_marfa,
                                 nume, familie, furnizor, pret, cost}}
    perechi_fixe: [{minus, sursa, factor, fel, confirmat}]
    Întoarce rânduri (dict) — un rând pe sursă + un rând T4 pentru rest. Nu citește nimic din bază."""
    P = dict(PARAMETRI_IMPLICITI, **(parametri or {}))
    fel_tinut = _memorie_fel(P)
    luat = defaultdict(float)                      # (magazin, cod sursă) -> bucăți luate deja
    fixe = defaultdict(list)
    for p in perechi_fixe or []:
        fixe[_norm(p.get("minus"))].append(p)
    pe_mag = defaultdict(list)
    for (mag, cod), c in candidati.items():
        pe_mag[mag].append((_norm(cod), c))
    for mag in pe_mag:
        pe_mag[mag].sort(key=lambda x: x[0])

    def liber(mag, cod, cu_rezerva=True):
        c = candidati.get((mag, cod)) or candidati.get((mag, _norm(cod)))
        if not c or not _poate_fi_sursa(c):
            return 0.0
        return stoc_liber(c.get("stoc_luna"), c.get("stoc_azi"), c.get("vanzari_4s") if cu_rezerva else 0.0,
                          luat[(mag, _norm(cod))])

    rez = []
    for m in sorted(minusuri, key=lambda x: (str(x["magazin"]), _norm(x["cod"]))):
        mag, cod = m["magazin"], _norm(m["cod"])
        total = float(m["minus"])
        rest = total
        cost_m = float(m.get("cost") or 0)
        baza = {"magazin": mag, "cod_minus": cod, "nume_minus": m.get("nume"), "minus_total": round(total, 4),
                "dovada": m.get("dovada", "")}
        fel_m = fel_tinut(m.get("nume"))
        fel_txt = " ".join(fel_m) if fel_m else ""
        # versiunea 5 (decizia 135): la un minus întreg, fiecare rând stinge bucăți întregi, rotunjit în jos
        intreg = bool(P.get("bucati_intregi")) and abs(total - round(total)) <= TOLERANTA

        def liber_buc(mg, cd):
            q = liber(mg, cd)
            return float(math.floor(q + 1e-9)) if intreg else q

        def rand(treapta, sursa=None, buc_sursa=0.0, buc_stinse=0.0, cost_s=0.0, motiv="", confirmat=""):
            lei_m = round(buc_stinse * cost_m, 2)
            lei_s = round(buc_sursa * cost_s, 2)
            cs = candidati.get((mag, _norm(sursa))) if sursa else None
            fs = fel_tinut(cs.get("nume")) if cs else None
            if cs:
                af = "da" if _egal_nenul(cs.get("furnizor"), m.get("furnizor")) else "nu"
                if cs.get("grupa") in (None, "") or m.get("grupa") in (None, ""):
                    ag = "necunoscut"
                else:
                    ag = "da" if _egal_nenul(cs.get("grupa"), m.get("grupa")) else "nu"
            else:
                af = ag = ""
            rez.append(dict(baza, treapta=treapta, cod_sursa=sursa or "", buc_sursa=round(buc_sursa, 4),
                            buc_stinse=round(buc_stinse, 4), lei_minus=lei_m, lei_sursa=lei_s,
                            diferenta_lei=round(lei_m - lei_s, 2), motiv=motiv, pereche_confirmata=confirmat,
                            fel_minus=fel_txt, fel_sursa=" ".join(fs) if fs else "", acelasi_furnizor=af,
                            aceeasi_grupa=ag))

        # minusuri care NU se sting prin pereche (decizia 17)
        motiv_t4 = None
        if m.get("din_urma"):
            motiv_t4 = "negativ din urma"
        elif m.get("stoc_nesigur"):
            motiv_t4 = "stoc nesigur (V1 diferit de V2)"
        elif float(m.get("tranzit") or 0) >= total - TOLERANTA and float(m.get("tranzit") or 0) > 0:
            motiv_t4 = "marfa pe drum (receptie nefacuta)"
        if motiv_t4:
            rand("T4", buc_stinse=total, motiv=motiv_t4)
            continue

        surse = 0
        motiv_rest = "nicio sursa potrivita"

        # T1 set–bucată
        set_cod, factor, conf = None, None, ""
        for p in fixe.get(cod, []):
            if str(p.get("fel", "")).startswith("set-bucata") and p.get("sursa"):
                set_cod, factor, conf = _norm(p["sursa"]), p.get("factor"), p.get("confirmat") or ""
                break
        if set_cod is None and (set_pentru_buc(cod) or None):
            set_cod = set_pentru_buc(cod)
        if set_cod is not None:
            if not factor:
                motiv_rest = "factor necunoscut (set-bucata)"
            else:
                f = float(factor)
                lib = liber(mag, set_cod, cu_rezerva=not P.get("t1_fara_rezerva"))   # decizia 138
                if lib > TOLERANTA and surse < P["max_surse"]:
                    if intreg:
                        bucati = math.floor(min(rest, lib * f) + 1e-9)
                        seturi = bucati / f
                    else:
                        seturi = min(rest / f, lib)
                        bucati = seturi * f
                    if not intreg or bucati >= 1:
                        c = candidati.get((mag, set_cod), {})
                        rand("T1", set_cod, seturi, bucati, float(c.get("cost") or 0), confirmat=conf)
                        luat[(mag, set_cod)] += seturi
                        rest -= bucati
                        surse += 1
                if rest > TOLERANTA:
                    motiv_rest = "set fara stoc"

        # T2 frate
        if rest > TOLERANTA:
            frati_fixi = {_norm(p["sursa"]): p for p in fixe.get(cod, []) if p.get("fel") == "frate" and p.get("sursa")}
            cand = []
            for sc, c in pe_mag.get(mag, []):
                if sc == cod or sc == set_cod:      # setul nu e „frate” al bucății lui (T1 l-a tratat)
                    continue
                if sc in frati_fixi or (radacina(sc) == radacina(cod) and _acelasi_pret(c.get("pret"), m.get("pret"))):
                    lib = liber_buc(mag, sc)
                    if lib > TOLERANTA:
                        cand.append((-lib, sc, c, (frati_fixi.get(sc) or {}).get("confirmat") or ""))
            for _, sc, c, conf in sorted(cand, key=lambda x: (x[0], x[1])):
                if rest <= TOLERANTA or surse >= P["max_surse"]:
                    break
                lib = liber_buc(mag, sc)
                q = min(rest, lib)
                if q <= TOLERANTA:
                    continue
                rand("T2", sc, q, q, float(c.get("cost") or 0), confirmat=conf)
                luat[(mag, sc)] += q
                rest -= q
                surse += 1

        # T3 în versiunea 2 (deciziile 30–33): același fel + preț ±20%; T3a același furnizor, T3b alt furnizor
        if rest > TOLERANTA and P.get("acelasi_fel"):
            rest, surse, motiv_rest = _t3_v2(m, mag, cod, set_cod, rest, surse, motiv_rest, fel_m, fixe, pe_mag,
                                             liber_buc, luat, rand, P, fel_tinut)

        # T3 asemănător (versiunea 1): perechi fixe din istoric, apoi familie + furnizor + preț ±20%
        if rest > TOLERANTA and not P.get("acelasi_fel"):
            ist = {_norm(p["sursa"]) for p in fixe.get(cod, [])
                   if p.get("sursa") and p.get("fel") in ("familie+furnizor+pret", "familie")}
            cand = []
            for sc, c in pe_mag.get(mag, []):
                if sc == cod or sc == set_cod:      # setul nu se ia 1 la 1 pentru bucata lui
                    continue
                ok = sc in ist or (_egal_nenul(c.get("familie"), m.get("familie"))
                                   and _egal_nenul(c.get("furnizor"), m.get("furnizor"))
                                   and m.get("pret") is not None and c.get("pret") is not None
                                   and float(m["pret"]) > 0
                                   and abs(float(c["pret"]) - float(m["pret"])) <= P["pret_apropiat"] * float(m["pret"]) + 1e-9)
                if ok:
                    lib = liber_buc(mag, sc)
                    if lib > TOLERANTA:
                        cand.append((0 if sc in ist else 1, -round(_asemanare(c.get("nume"), m.get("nume")), 6), -lib, sc, c))
            for *_, sc, c in sorted(cand, key=lambda x: (x[0], x[1], x[2], x[3])):
                if rest <= TOLERANTA or surse >= P["max_surse"]:
                    break
                q = min(rest, liber_buc(mag, sc))
                if q <= TOLERANTA:
                    continue
                rand("T3", sc, q, q, float(c.get("cost") or 0), confirmat="istoric" if sc in ist else "")
                luat[(mag, sc)] += q
                rest -= q
                surse += 1

        # T4 restul
        if rest > TOLERANTA:
            if surse >= P["max_surse"]:
                motiv_rest = "acoperit partial (maximum de surse)"
            elif surse > 0 and motiv_rest == "nicio sursa potrivita":
                motiv_rest = "acoperit partial"
            if P.get("depozit_numai_fara_intrari"):
                # versiunea 6 (decizia 146): numai informativ, numai când magazinul n-a avut marfa în lună
                if float(m.get("depozit") or 0) > 0 and m.get("fara_intrari"):
                    motiv_rest += "; magazinul n-a avut marfa in luna, in depozit exista pe acelasi cod"
            elif float(m.get("depozit") or 0) > 0:
                motiv_rest += "; marfa in depozit pe acelasi cod (transfer neoperat?)"
            rand("T4", buc_stinse=rest, motiv=motiv_rest)
    return rez


# ---------------------------------------------------------------- RN-6c (versiunea 2): „felul produsului” din denumire
import unicodedata  # noqa: E402

CUVINTE_SARITE = ("de", "cu", "la", "si", "din", "in", "pt", "pentru", "tip", "buc", "bucati", "file", "coli", "foi",
                  "amb", "gr", "mp", "mm", "cm", "ml")
SINONIME_FEL = {"creioane": "creion", "foi": "foaie", "coala": "coli", "carioci": "carioca",
                # RN-6f (din feluri-2026-10.csv): forme ale aceluiași cuvânt — plural, articulat, greșeală
                "baloane": "balon", "detergen": "detergent", "stickers": "sticker", "accesoriu": "accesorii",
                "fabulele": "fabule", "enciclopedia": "enciclopedie", "dinozauri": "dinozaur",
                "activitatile": "activitati"}
_TERMINATII = ("ului", "uri", "ul", "ii", "ie", "a", "e", "i")   # se taie cea mai lungă potrivită, o singură dată
_CUVINTE_LARGI_BRUTE = ("set", "pachet", "hartie", "carton", "coperta", "etichete", "coli", "mapa", "marker", "carte",
                        "folie", "bloc", "registru", "mina", "rezerva", "joc", "jucarie", "cutie", "plic", "banda",
                        "rola", "suport", "solutie")


def _fara_diacritice(s: str) -> str:
    return "".join(ch for ch in unicodedata.normalize("NFKD", s) if not unicodedata.combining(ch))


def _radacina_cuvant(cuvant: str, sinonime: dict | None = None) -> str:
    """Decizia 28 pasul 5: întâi sinonimele, apoi se taie O terminație (cea mai lungă potrivită),
    numai dacă rămân cel puțin 3 litere."""
    c = (sinonime if sinonime is not None else SINONIME_FEL).get(cuvant, cuvant)
    for t in sorted(_TERMINATII, key=len, reverse=True):
        if c.endswith(t) and len(c) - len(t) >= 3:
            return c[: -len(t)]
    return c


CUVINTE_LARGI = tuple(sorted({_radacina_cuvant(c) for c in _CUVINTE_LARGI_BRUTE}))


def fel_produs(denumire, parametri: dict | None = None):
    """Decizia 28: felul produsului = rădăcina primului cuvânt care spune ceva din denumire; la un cuvânt
    larg (set, hartie, bloc, mapa…) se adaugă și rădăcina cuvântului următor. Întoarce un tuplu de 1–2
    cuvinte sau None („fără fel”). Fără stare: același rezultat la orice chemare."""
    if not denumire:
        return None
    P = parametri or {}
    sarite = set(P.get("cuvinte_sarite") or CUVINTE_SARITE)
    sinonime = P.get("sinonime_fel") or SINONIME_FEL
    largi = set(P.get("cuvinte_largi") or CUVINTE_LARGI)
    text = _fara_diacritice(str(denumire)).lower()
    text = re.sub(r"[^0-9a-z]+", " ", text)
    cuvinte = [w for w in text.split()
               if not any(ch.isdigit() for ch in w) and len(w) >= 3 and w not in sarite]
    if not cuvinte:
        return None
    primul = _radacina_cuvant(cuvinte[0], sinonime)
    if P.get("fel_baterii"):   # versiunea 3 (deciziile 41–42): bateria primește mărimea în fel
        prefixe = set(P.get("prefixe_baterie") or PREFIXE_BATERIE)
        k = None
        if primul == "bater":
            k = 0
        elif cuvinte[0] in prefixe and len(cuvinte) > 1 and _radacina_cuvant(cuvinte[1], sinonime) == "bater":
            k = 1
        if k is not None:
            marime = marime_baterie(denumire, P)
            if marime:
                return ("bater", marime)
            if len(cuvinte) > k + 1:
                return ("bater", _radacina_cuvant(cuvinte[k + 1], sinonime))
            return ("bater",)
    if primul in largi and len(cuvinte) > 1:
        return (primul, _radacina_cuvant(cuvinte[1], sinonime))
    return (primul,)


def acelasi_fel(a, b, parametri: dict | None = None) -> bool:
    """Două denumiri sunt „același fel” dacă au felul egal; fals dacă oricare nu are fel."""
    fa, fb = fel_produs(a, parametri), fel_produs(b, parametri)
    return fa is not None and fb is not None and fa == fb


PARAMETRI_V2 = dict(PARAMETRI_IMPLICITI, versiune="2", acelasi_fel=True, alt_furnizor=True,
                    cuvinte_largi=list(CUVINTE_LARGI), cuvinte_sarite=list(CUVINTE_SARITE),
                    sinonime_fel=dict(SINONIME_FEL))


# ---------------------------------------------------------------- versiunea 3: bateriile pe mărime (decizii 38–45)
# (tipar aplicat cu re.fullmatch pe un cuvânt cu litere mari, mărimea — poate folosi grupul din tipar). Ordinea contează.
MARIMI_BATERII = (
    (r"AG0*(\d{1,2})", r"ag\1"),
    (r"CR(\d{4})", r"cr\1"),
    (r"ZA(\d{2,3})", r"za\1"),
    (r"L?R0?6", "aa"),
    (r"L?R0?3", "aaa"),
    (r"L?R14", "c"),
    (r"L?R20", "d"),
    (r"AA", "aa"),
    (r"AAA", "aaa"),
    (r"9V|6LF22|6LR61|6F22", "9v"),
    (r"23A|A23|LR23A|V23GA|MN21", "23a"),
    (r"27A|A27|LR27A|MN27", "27a"),
    (r"MN11|11A|A11", "mn11"),
    (r"[SL]R(\d{2,4})(?:SW|W)?", r"sr\1"),
)
PREFIXE_BATERIE = ("new", "set")


def marime_baterie(denumire, parametri: dict | None = None):
    """Decizia 40: mărimea bateriei citită din denumire („aa”, „cr2032”, „ag4”…) sau None."""
    if not denumire:
        return None
    P = parametri or {}
    tabel = P.get("marimi_baterii") or MARIMI_BATERII
    text = _fara_diacritice(str(denumire)).upper()
    cuvinte = re.sub(r"[^0-9A-Z]+", " ", text).split()
    for tipar, marime in tabel:
        rx = re.compile(tipar)
        for w in cuvinte:
            m = rx.fullmatch(w)
            if m:
                return m.expand(marime)
    return None


PARAMETRI_V3 = dict(PARAMETRI_V2, versiune="3", fel_baterii=True, prefixe_baterie=list(PREFIXE_BATERIE),
                    marimi_baterii=[list(x) for x in MARIMI_BATERII])


# ---------------------------------------------------------------- versiunea 4: aceeași grupă + bureții (decizii 46–53)
CUVINTE_LARGI_V4 = tuple(sorted(set(CUVINTE_LARGI) | {_radacina_cuvant("burete")}))
PARAMETRI_V4 = dict(PARAMETRI_V3, versiune="4", cere_aceeasi_grupa=True, cuvinte_largi=list(CUVINTE_LARGI_V4))

# ---------------------------------------------------------------- versiunea 5: bucăți întregi, T1 fără rezervă (decizii 135–138)
PARAMETRI_V5 = dict(PARAMETRI_V4, versiune="5", bucati_intregi=True, t1_fara_rezerva=True)

# ---------------------------------------------------------------- versiunea 6: prescurtări, depozit informativ, sugestii (decizii 139–150)
# Prescurtările aprobate de Eugen pe 17.12.2026 (răspunsul 44, listele A + B): cuvânt scurt → cuvânt întreg.
PRESCURTARI_V6 = {"amb": "ambalaj", "cop": "coperta", "ferm": "fermoar", "pov": "povesti", "col": "color",
                  "div": "diverse", "imit": "imitatie", "alim": "alimentare", "acc": "accesorii", "sup": "suport",
                  "cart": "carton", "cul": "culori", "rez": "rezerva", "buc": "bucati", "univ": "universal",
                  "vol": "volum", "etich": "etichete", "prot": "protectie", "mec": "mecanic", "str": "straturi",
                  "ext": "exterior", "int": "interior", "diam": "diametru"}
SINONIME_FEL_V6 = dict(SINONIME_FEL, **PRESCURTARI_V6)
PARAMETRI_V6 = dict(PARAMETRI_V5, versiune="6", sinonime_fel=dict(SINONIME_FEL_V6), depozit_numai_fara_intrari=True,
                    sugestii_furnizor_intai=True, sugestii_se_vand_repede=3)

# ---------------------------------------------------------------- versiunea 7: sugestiile care găsesc singure potrivirile (decizii 151–163)
# Propunerea e cea din v6; cheile noi sunt citite numai de sugestii (reglare_pagina.py).
CUVINTE_PACHET_V7 = ("set", "top", "pachet", "pac", "cutie", "amb", "ambalaj", "bax")
# Răspunsul 46 (Eugen, 17.12.2026): „da”, numai la sugestii; alte perechi numai cu „da”-ul lui. NU intră în sinonime_fel.
SINONIME_SUGESTII_V7 = (("detartrant", "anticalcar"),)
# Decizia 157 („Ce cuvânt poate fi marcă”, 17.12.2026): cuvinte care nu pot fi marcă; aici se adaugă și cele tăiate de
# Eugen la RN-P6c sub-pasul g (cuvântul întreg, litere mici, fără diacritice).
NU_MARCA_V7 = (
    # unități și măsuri
    "bucata", "bucati", "coala", "coli", "foaie", "pach", "pachete", "role", "dimensiune", "dimensiuni", "micron",
    "microni", "strat", "straturi", "grame", "litri", "metri",
    # culori
    "alb", "alba", "negru", "neagra", "rosu", "rosie", "galben", "galbena", "verde", "albastru", "albastra", "bleu",
    "bleumarin", "turcoaz", "mov", "violet", "lila", "roz", "fuchsia", "magenta", "orange", "oranj", "portocaliu",
    "portocalie", "maro", "bej", "crem", "gri", "auriu", "aurie", "argintiu", "argintie", "ivory", "transparent",
    "transparenta", "color", "colorat", "colorata", "culoare", "culori", "multicolor", "neon", "pastel",
    # cuvinte generale (văzute la măsurătoare)
    "simplu", "simpla", "simple", "forte", "new", "ink", "tematic", "tematica",
    # tăiate de Eugen la RN-P6c sub-pasul g (17.12.2026)
    "trandafir", "paste",
)
NU_MARCA_RADACINI_V7 = tuple(sorted({_radacina_cuvant(w, SINONIME_FEL_V6)
                                     for w in (*NU_MARCA_V7, *CUVINTE_PACHET_V7, *PREFIXE_BATERIE)}))
# Răspunsurile 48 și 50 (Eugen, 17.12.2026): bateriile de altă mărime la coadă, cel mult 2; stinse recent ultimele, cel mult 2.
PARAMETRI_V7 = dict(PARAMETRI_V6, versiune="7", sugestii_potriviri=True, sugestii_cuvinte_pachet=list(CUVINTE_PACHET_V7),
                    sugestii_prag_ambalare=2.0, sugestii_rar_la_mie=5,
                    sugestii_sinonime=[list(x) for x in SINONIME_SUGESTII_V7], sugestii_nu_marca=list(NU_MARCA_RADACINI_V7),
                    sugestii_cote={"ambalare": 2, "fel": 3, "marca": 2}, sugestii_fara_alt_tip_baterie=True,
                    sugestii_baterii_alta_marime=2, sugestii_stinse_recent=2, sugestii_furnizor_cu_legatura=True,
                    sugestii_marca_fara_fel=True)


def clasa_legaturii_v2(iesire: dict, intrari: list[dict]):
    """RN-6g: clasa v2 a unei ieșiri a lui Lucian față de intrările din același magazin și lună (prima potrivită).
    Dict-urile au: cod, nume, furnizor, pret. Întoarce (clasa, cod_intrare)."""
    c_out = _norm(iesire.get("cod"))
    candidati = sorted((x for x in intrari if _norm(x.get("cod")) != c_out), key=lambda x: _norm(x.get("cod")))
    fo = fel_produs(iesire.get("nume"))

    def fel(x):
        return fel_produs(x.get("nume"))
    reguli = (
        ("set-bucata", lambda x: set_pentru_buc(x.get("cod")) == c_out or set_pentru_buc(c_out) == _norm(x.get("cod"))),
        ("frate", lambda x: radacina(x.get("cod")) == radacina(c_out) and _acelasi_pret(x.get("pret"), iesire.get("pret"))),
        ("acelasi fel + furnizor + pret", lambda x: fo is not None and fel(x) == fo
         and _egal_nenul(x.get("furnizor"), iesire.get("furnizor")) and _pret_apropiat(iesire.get("pret"), x.get("pret"))),
        ("acelasi fel, alt furnizor + pret", lambda x: fo is not None and fel(x) == fo
         and _pret_apropiat(iesire.get("pret"), x.get("pret"))),
        ("acelasi fel, alt pret", lambda x: fo is not None and fel(x) == fo),
        ("acelasi furnizor, alt fel", lambda x: _egal_nenul(x.get("furnizor"), iesire.get("furnizor"))),
    )
    for clasa, cond in reguli:
        for x in candidati:
            if cond(x):
                return clasa, _norm(x.get("cod"))
    return "nicio legatura", None


def compara_versiuni(randuri_a: list[dict], randuri_b: list[dict]):
    """Pentru fiecare (magazin, cod minus): sursele și treptele din a și din b și o etichetă:
    „la fel”, „alta sursa”, „acum de verificat”, „acum stins”, „alta impartire”."""
    def grupe(rr):
        g = defaultdict(list)
        for r in rr:
            g[(str(r["magazin"]), _norm(r["cod_minus"]))].append(r)
        return g
    ga, gb = grupe(randuri_a), grupe(randuri_b)
    rez = []
    for k in sorted(set(ga) | set(gb)):
        a, b = ga.get(k, []), gb.get(k, [])
        sa = {(_norm(r["cod_sursa"])): round(float(r["buc_stinse"]), 3) for r in a if r["cod_sursa"]}
        sb = {(_norm(r["cod_sursa"])): round(float(r["buc_stinse"]), 3) for r in b if r["cod_sursa"]}
        if sa == sb:
            et = "la fel"
        elif sa and not sb:
            et = "acum de verificat"
        elif sb and not sa:
            et = "acum stins"
        elif set(sa) == set(sb):
            et = "alta impartire"
        else:
            et = "alta sursa"
        rez.append({"magazin": k[0], "cod_minus": k[1], "eticheta": et,
                    "surse_a": " + ".join(f"{s} {q:g}" for s, q in sorted(sa.items())),
                    "trepte_a": " ".join(sorted({r["treapta"] for r in a})),
                    "surse_b": " + ".join(f"{s} {q:g}" for s, q in sorted(sb.items())),
                    "trepte_b": " ".join(sorted({r["treapta"] for r in b}))})
    return rez
