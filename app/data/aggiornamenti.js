/* =========================================================
   AGGIORNAMENTI — pacchetto aggiuntivo facoltativo.
   Qui puoi incollare nuove ricette, alimenti, schede di conservazione o patogeni
   senza toccare i file principali. Se un elemento ha lo stesso "id" di uno esistente,
   lo sostituisce (utile per correggere una ricetta).
   Esempio:
   DB.aggiornamenti.ricette.push({id:"mia-ricetta", nome:"...", ...});
   ========================================================= */
window.DB = window.DB || {};
DB.aggiornamenti = {
  versione: "1.1 — dicembre 2026",
  ricette: [],
  alimenti: [],
  conservazione: [],
  patogeni: []
};
