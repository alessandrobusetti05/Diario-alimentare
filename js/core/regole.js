// Controllo delle regole del piano su una singola giornata.
// (Le frequenze settimanali si controllano sulla settimana: Fase 7.)
import { categorieDi, pastiDellaGiornata } from './calcoli.js';

/** Categorie registrate nella giornata, raggruppate per momento (pranzo, cena, …). */
export function categoriePerMomento(piano, registro, indice) {
  const r = new Map();
  for (const p of pastiDellaGiornata(piano, registro.giornata, registro)) {
    const sel = (registro.pasti || {})[p.id];
    const opzione = sel && p.opzioni.find((o) => o.id === sel.opzione);
    if (!opzione) continue;
    const insieme = r.get(p.momento) || new Set();
    for (const cat of categorieDi(opzione, sel, indice).keys()) insieme.add(cat);
    r.set(p.momento, insieme);
  }
  return r;
}

/**
 * Avvisi del giorno: regole "nonInsieme" e "diversi" non rispettate.
 * @returns {{ regola: string, messaggio: string }[]}
 */
export function avvisiGiorno(piano, registro, indice) {
  const avvisi = [];
  const perMomento = categoriePerMomento(piano, registro, indice);
  const presenti = new Set(pastiDellaGiornata(piano, registro.giornata, registro).map((p) => p.id));

  for (const regola of piano.regole || []) {
    if (regola.tipo === 'nonInsieme') {
      const [a, b] = regola.gruppi;
      const haA = a.categorie.some((c) => (perMomento.get(a.momento) || new Set()).has(c));
      const haB = b.categorie.some((c) => (perMomento.get(b.momento) || new Set()).has(c));
      if (haA && haB) avvisi.push({ regola: regola.nome, messaggio: `Regola del piano: ${regola.nome}.` });
    }
    if (regola.tipo === 'diversi') {
      const scelte = regola.pasti
        .filter((id) => presenti.has(id))
        .map((id) => (registro.pasti || {})[id])
        .filter(Boolean)
        .map((s) => s.opzione);
      if (new Set(scelte).size < scelte.length) {
        avvisi.push({ regola: regola.nome, messaggio: `Regola del piano: ${regola.nome}. Hai scelto la stessa opzione più volte.` });
      }
    }
  }
  return avvisi;
}
