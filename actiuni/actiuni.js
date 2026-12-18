// ARAFURA — stratul de acțiuni (PLAN.md, pasul AG-9). Singura ușă: ar_actiune_executa (în bază).
// Încărcat în index.html înainte de app.js; îl folosesc pagina „Comenzi la furnizori” (PLAN.md, CM-8) și dreptul de comenzi din app.js.
(function (radacina, fabrica) {
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else radacina.Actiuni = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function mesajDin(e) {
    if (!e) return 'eroare necunoscută';
    if (typeof e === 'string') return e;
    return e.message || String(e);
  }

  // Întoarce MEREU { ok, rezultat, mesaj, refuzat }; nu aruncă niciodată.
  async function executa(client, nume, parametri) {
    try {
      const { data, error } = await client.rpc('ar_actiune_executa',
        { p_nume: nume, p_parametri: parametri || {}, p_prin: 'pagina' });
      if (error) return { ok: false, rezultat: null, mesaj: mesajDin(error), refuzat: false };
      const d = data || {};
      return { ok: d.ok === true, rezultat: d.ok === true ? d.rezultat : null,
               mesaj: d.ok === true ? '' : (d.mesaj || 'eroare'), refuzat: d.refuzat === true };
    } catch (e) {
      return { ok: false, rezultat: null, mesaj: mesajDin(e), refuzat: false };
    }
  }

  // Lista acțiunilor pe care le are voie omul logat ('pagina') sau agentul ('agent').
  async function lista(client, prin) {
    try {
      const { data, error } = await client.rpc('ar_actiuni_lista', { p_prin: prin || 'pagina' });
      if (error) return { ok: false, rezultat: null, mesaj: mesajDin(error), refuzat: false };
      return { ok: true, rezultat: Array.isArray(data) ? data : [], mesaj: '', refuzat: false };
    } catch (e) {
      return { ok: false, rezultat: null, mesaj: mesajDin(e), refuzat: false };
    }
  }

  return { executa, lista };
});
