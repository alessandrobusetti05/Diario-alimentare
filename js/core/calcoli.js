// Calcoli nutrizionali sul piano. Funzioni "pure": nessun accesso a pagina o archivio,
// così si possono usare sia nell'app sia nei test con Node.
//
// Macro sempre in questa forma: { kcal, p, c, g }  (p = proteine, c = carboidrati, g = grassi)
// Lo schema del piano è descritto in schema/piano.md.

export const ZERO = Object.freeze({ kcal: 0, p: 0, c: 0, g: 0 });
const CHIAVI = ['kcal', 'p', 'c', 'g'];

/** Somma più macro. */
export function somma(...lista) {
  const r = { kcal: 0, p: 0, c: 0, g: 0 };
  for (const m of lista) for (const k of CHIAVI) r[k] += m[k] || 0;
  return r;
}

/** Moltiplica le macro per un fattore. */
export function scala(m, fattore) {
  const r = {};
  for (const k of CHIAVI) r[k] = (m[k] || 0) * fattore;
  return r;
}

/** Valore centrale di una grammatura: 150 → 150, [140, 150] → 145. */
export function centro(valore) {
  if (Array.isArray(valore)) return (valore[0] + valore[valore.length - 1]) / 2;
  return typeof valore === 'number' ? valore : 0;
}

/**
 * Crea l'indice degli alimenti (id → alimento) da una o più liste.
 * Le liste successive vincono: gli alimenti propri di un piano sostituiscono quelli del database.
 */
export function creaIndiceAlimenti(...liste) {
  const indice = new Map();
  for (const lista of liste) for (const a of lista || []) indice.set(a.id, a);
  return indice;
}

/** Indice degli alimenti da usare per un piano: database + alimenti propri del piano. */
export function indicePerPiano(piano, alimentiDb) {
  return creaIndiceAlimenti(alimentiDb, piano.alimenti);
}

/** Grammi di una voce: i grammi indicati, altrimenti pezzi × grammi dell'unità. */
export function grammiDi(voce, alimento) {
  if (voce.grammi !== undefined) return centro(voce.grammi);
  if (voce.pezzi !== undefined && alimento && alimento.unita) return centro(voce.pezzi) * alimento.unita.grammi;
  return 0;
}

/**
 * Calcola una singola voce ("alimento + grammi").
 * Restituisce anche nome, grammi e fonte, così ogni numero è riconducibile alla sua origine.
 */
export function calcolaVoce(voce, indice) {
  const alimento = indice.get(voce.alimento);
  if (!alimento) {
    return { alimento: voce.alimento, nome: voce.alimento, grammi: centro(voce.grammi), macro: { ...ZERO }, mancante: true };
  }
  const grammi = grammiDi(voce, alimento);
  const libera = !!(voce.libera || alimento.libera);
  return {
    alimento: alimento.id,
    nome: alimento.nome,
    grammi,
    libera,
    fonte: alimento.fonte,
    macro: libera ? { ...ZERO } : scala(alimento.per100, grammi / 100),
  };
}

/**
 * Indici delle scelte fatte, una per parte (la prima scelta se non indicata).
 * selezione = { scelte: [indice parte 0, indice parte 1, ...] }
 */
export function indiciScelte(opzione, selezione = {}) {
  const scelte = selezione.scelte || [];
  return opzione.parti.map((parte, i) => {
    const n = scelte[i];
    return Number.isInteger(n) && n >= 0 && n < parte.scelte.length ? n : 0;
  });
}

/** Le scelte effettive (oggetti) di un'opzione. */
export function scelteEffettive(opzione, selezione) {
  const indici = indiciScelte(opzione, selezione);
  return opzione.parti.map((parte, i) => parte.scelte[indici[i]]);
}

/**
 * Calcola un'opzione con le scelte indicate.
 * @returns {{ macro, voci: Array }} macro totali e dettaglio voce per voce
 */
export function calcolaOpzione(opzione, selezione = {}, indice) {
  let voci = [];
  for (const scelta of scelteEffettive(opzione, selezione)) {
    for (const voce of scelta.voci) voci.push(calcolaVoce(voce, indice));
  }
  let macro = somma(...voci.map((v) => v.macro));

  // Pasto libero (es. pizza): la stima in kcal è modificabile; macro e voci si scalano in proporzione.
  const stima = selezione.kcal;
  if (opzione.libera && typeof stima === 'number' && stima > 0 && macro.kcal > 0) {
    const f = stima / macro.kcal;
    voci = voci.map((v) => ({ ...v, grammi: v.grammi * f, macro: scala(v.macro, f), stimata: true }));
    macro = scala(macro, f);
  }
  return { macro, voci };
}

/**
 * Categorie toccate da un'opzione con le scelte indicate (servono per le frequenze settimanali).
 * Per ogni categoria: quante volte e quanti pezzi (es. uova: 1 volta, 3 pezzi).
 * @returns {Map<string, {volte: number, pezzi: number}>}
 */
export function categorieDi(opzione, selezione, indice) {
  const r = new Map();
  const aggiungi = (cat, pezzi) => {
    const v = r.get(cat) || { volte: 0, pezzi: 0 };
    v.volte = 1;
    v.pezzi += pezzi;
    r.set(cat, v);
  };
  for (const cat of opzione.categorie || []) aggiungi(cat, 1);
  for (const scelta of scelteEffettive(opzione, selezione)) {
    if (!scelta.categorie) continue;
    // pezzi = somma dei pezzi delle voci (es. "3 uova"), altrimenti 1
    const pezzi = scelta.voci.reduce((s, v) => s + (v.pezzi !== undefined ? centro(v.pezzi) : 0), 0) || 1;
    for (const cat of scelta.categorie) aggiungi(cat, pezzi);
  }
  return r;
}

/** Trova un pasto e una giornata per id. */
export const pasto = (piano, id) => piano.pasti.find((p) => p.id === id);
export const giornata = (piano, id) => piano.giornate.find((g) => g.id === id);

/**
 * I pasti di una giornata. I pasti con condizione "allenamento" compaiono solo se ci si allena.
 */
export function pastiDellaGiornata(piano, giornataId, { allenamento = false } = {}) {
  const g = giornata(piano, giornataId);
  if (!g) return [];
  return g.pasti.map((id) => pasto(piano, id)).filter((p) => p && (p.condizione !== 'allenamento' || allenamento));
}

/**
 * Giornata proposta per una data: quella con "auto" sul giorno della settimana, altrimenti la prima.
 * Giorni: 0 = domenica, 1 = lunedì, ... 6 = sabato (come Date.getDay()).
 */
export function giornataPerData(piano, data) {
  const giorno = data.getDay();
  const auto = piano.giornate.find((g) => g.auto && (g.auto.giorni || []).includes(giorno));
  return (auto || piano.giornate[0]).id;
}

/** Media delle opzioni di un pasto (con le scelte predefinite): base della stima dell'obiettivo. */
export function mediaPasto(p, indice) {
  if (!p.opzioni.length) return { ...ZERO };
  return scala(somma(...p.opzioni.map((o) => calcolaOpzione(o, {}, indice).macro)), 1 / p.opzioni.length);
}

/**
 * Obiettivo del giorno: quello indicato dalla nutrizionista, se c'è,
 * altrimenti la stima = somma delle medie dei pasti della giornata.
 * @returns {{ macro, fonte: 'nutrizionista' | 'stima' | 'personale' }}
 */
export function obiettivoGiornata(piano, giornataId, opzioni, indice) {
  const o = piano.obiettivo;
  if (o && o.kcal) return { macro: { kcal: o.kcal, p: o.p || 0, c: o.c || 0, g: o.g || 0 }, fonte: o.fonte || 'nutrizionista' };
  const macro = somma(...pastiDellaGiornata(piano, giornataId, opzioni).map((p) => mediaPasto(p, indice)));
  return { macro, fonte: 'stima' };
}

/**
 * Calcola una giornata registrata.
 * registro = { giornata, allenamento, pasti: { [pastoId]: { opzione: id, scelte: [..] } } }
 * @returns {{ macro, pasti: Object<pastoId, {opzione, macro, voci}> }}
 */
export function calcolaGiornata(piano, registro, indice) {
  const risultato = { macro: { ...ZERO }, pasti: {} };
  for (const p of pastiDellaGiornata(piano, registro.giornata, registro)) {
    const sel = (registro.pasti || {})[p.id];
    if (!sel) continue;
    const opzione = p.opzioni.find((o) => o.id === sel.opzione);
    if (!opzione) continue;
    const calcolo = calcolaOpzione(opzione, sel, indice);
    risultato.pasti[p.id] = { opzione: opzione.id, ...calcolo };
    risultato.macro = somma(risultato.macro, calcolo.macro);
  }
  return risultato;
}
