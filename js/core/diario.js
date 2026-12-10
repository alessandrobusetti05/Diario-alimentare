// Diario "conta macro": sezioni dei pasti, voci, totali, suggerimenti dal piano e conversione
// dei giorni registrati con la versione precedente (opzioni del piano).
// Funzioni pure: nessun accesso a pagina o archivio, così si testano con Node.
//
// Registro di un giorno (versione 2):
//   { data: "2026-12-11", versione: 2, voci: [Voce], acqua: 0, aggiornato? }
// Voce:
//   { id, pasto: "colazione", nome, marca?, alimento?: id, grammi?, pezzi?, unita?: { nome, grammi },
//     per100?: { kcal, p, c, g }, macro: { kcal, p, c, g }, occhio?: true }
//   - con alimento: macro = per100 × grammi / 100 (per100 è una COPIA: correggere l'alimento
//     dopo non cambia i giorni passati);
//   - "a occhio": solo nome e macro scritte a mano.
// Alimento personale ("i miei alimenti"):
//   { id: "u-…", nome, marca?, per100, unita?, preferito?, sostituisce?: id alimento base, codice? }
import { ZERO, somma, scala, centro, creaIndiceAlimenti, calcolaGiornata, obiettivoGiornata } from './calcoli.js';

export const VERSIONE_GIORNO = 2;

/** Sezioni del diario, nell'ordine della giornata. "altro" compare solo se contiene qualcosa. */
export const SEZIONI = [
  { id: 'colazione', nome: 'Colazione' },
  { id: 'spuntino-mattina', nome: 'Spuntino mattina' },
  { id: 'pranzo', nome: 'Pranzo' },
  { id: 'merenda', nome: 'Spuntino pomeriggio' },
  { id: 'pre-allenamento', nome: 'Pre-allenamento' },
  { id: 'cena', nome: 'Cena' },
  { id: 'dopocena', nome: 'Dopocena' },
  { id: 'altro', nome: 'Altro', soloSePiena: true },
];
export const nomeSezione = (id) => (SEZIONI.find((s) => s.id === id) || { nome: id }).nome;

const arrotonda = (m) => ({ kcal: Math.round(m.kcal * 10) / 10, p: Math.round(m.p * 10) / 10, c: Math.round(m.c * 10) / 10, g: Math.round(m.g * 10) / 10 });

/** Nuovo id breve e (praticamente) unico. */
export const nuovoId = (prefisso = 'v') => prefisso + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export const nuovoGiornoDiario = (data) => ({ data, versione: VERSIONE_GIORNO, voci: [], acqua: 0 });

/** Grammi di una quantità: grammi diretti, oppure pezzi × grammi dell'unità. */
export function grammiQuantita({ grammi, pezzi, unita }) {
  if (typeof grammi === 'number') return grammi;
  if (typeof pezzi === 'number' && unita) return pezzi * unita.grammi;
  return 0;
}

/**
 * Crea una voce da un alimento e una quantità.
 * quantita = { grammi } oppure { pezzi } (usa alimento.unita)
 */
export function voceDaAlimento(alimento, quantita, pasto) {
  const voce = {
    id: nuovoId(),
    pasto,
    nome: alimento.nome,
    alimento: alimento.id,
    per100: alimento.libera ? { ...ZERO } : { ...ZERO, ...alimento.per100 },
  };
  if (alimento.marca) voce.marca = alimento.marca;
  if (alimento.unita) voce.unita = { ...alimento.unita };
  return cambiaQuantita(voce, quantita);
}

/** Voce "a occhio": nome libero e macro scritte a mano. */
export function voceAOcchio({ nome, kcal = 0, p = 0, c = 0, g = 0 }, pasto) {
  return { id: nuovoId(), pasto, nome: String(nome || 'A occhio').trim() || 'A occhio', occhio: true, macro: arrotonda({ kcal, p, c, g }) };
}

/** Ricalcola le macro di una voce dopo un cambio di quantità (le voci "a occhio" restano come sono). */
export function cambiaQuantita(voce, quantita) {
  if (voce.occhio) return voce;
  const { grammi, pezzi, ...v } = voce; // l'unità resta: serve per passare da grammi a pezzi
  if (quantita.pezzi !== undefined && voce.unita) v.pezzi = quantita.pezzi;
  else v.grammi = quantita.grammi || 0;
  v.macro = arrotonda(scala(voce.per100 || ZERO, grammiQuantita(v) / 100));
  return v;
}

/** Testo della quantità: "150 g", "2 fette (16 g)", "a occhio". */
export function testoQuantita(voce) {
  const n = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
  if (voce.occhio) return 'a occhio';
  if (typeof voce.pezzi === 'number' && voce.unita) {
    const nome = voce.pezzi === 1 ? voce.unita.nome : plurale(voce.unita.nome);
    return `${n(voce.pezzi)} ${nome} (${n(voce.pezzi * voce.unita.grammi)} g)`;
  }
  return `${n(voce.grammi || 0)} g`;
}

/** Plurale semplice: fetta → fette, vasetto → vasetti, uovo → uova. */
export function plurale(parola) {
  const speciali = { uovo: 'uova', pizza: 'pizze', porzione: 'porzioni' };
  if (speciali[parola]) return speciali[parola];
  if (/o$/.test(parola)) return parola.slice(0, -1) + 'i';
  if (/a$/.test(parola)) return parola.slice(0, -1) + 'e';
  return parola;
}

/** Totali del giorno e di ogni sezione. */
export function totali(registro) {
  const perPasto = {};
  for (const s of SEZIONI) perPasto[s.id] = { ...ZERO };
  for (const v of registro.voci || []) perPasto[v.pasto] = somma(perPasto[v.pasto] || ZERO, v.macro);
  return { giorno: somma(ZERO, ...(registro.voci || []).map((v) => v.macro)), perPasto };
}

export const giornoPieno = (g) => !!g && (g.voci || []).length > 0;

// ------------------------------------------------------------------ piano → sezioni e suggerimenti

/**
 * Sezione del diario di ciascun pasto del piano.
 * Gli spuntini prima del pranzo vanno in "spuntino mattina"; dopo il pranzo in "pre-allenamento"
 * se sono legati all'allenamento, altrimenti in "spuntino pomeriggio".
 * @returns {Map<pastoId, sezioneId>}
 */
export function sezioniDelPiano(piano) {
  const r = new Map();
  let dopoPranzo = false;
  for (const p of piano.pasti) {
    let s;
    if (p.momento === 'colazione') s = 'colazione';
    else if (p.momento === 'pranzo') { s = 'pranzo'; dopoPranzo = true; }
    else if (p.momento === 'cena') { s = 'cena'; dopoPranzo = true; }
    else if (p.momento === 'dopocena') s = 'dopocena';
    else if (p.condizione === 'allenamento') s = 'pre-allenamento';
    else s = dopoPranzo ? 'merenda' : 'spuntino-mattina';
    r.set(p.id, s);
  }
  return r;
}

/**
 * Alimenti suggeriti dal piano per una sezione: tutti gli alimenti di tutte le opzioni dei pasti
 * di quella sezione, separati e senza doppioni, con la quantità indicata dal piano.
 * @returns {Array<{ alimento: id, grammi?: number, pezzi?: number }>}
 */
export function suggerimentiPiano(piano, sezione) {
  if (!piano) return [];
  const sezioni = sezioniDelPiano(piano);
  const visti = new Map();
  for (const p of piano.pasti) {
    if (sezioni.get(p.id) !== sezione) continue;
    for (const o of p.opzioni) for (const parte of o.parti) for (const sc of parte.scelte) for (const v of sc.voci) {
      if (visti.has(v.alimento)) continue;
      const s = { alimento: v.alimento };
      if (v.grammi !== undefined) s.grammi = centro(v.grammi);
      else if (v.pezzi !== undefined) s.pezzi = centro(v.pezzi);
      visti.set(v.alimento, s);
    }
  }
  return [...visti.values()];
}

/**
 * Indice di tutti gli alimenti utilizzabili: database di base, alimenti dei piani, alimenti personali.
 * Un alimento personale con "sostituisce" prende il posto dell'alimento base (la correzione vince).
 */
export function indiceCompleto(alimentiDb, piani = [], miei = []) {
  const indice = creaIndiceAlimenti(alimentiDb, ...piani.map((p) => p.alimenti || []), miei);
  for (const m of miei) if (m.sostituisce) indice.set(m.sostituisce, m);
  return indice;
}

/**
 * Obiettivo giornaliero: quello personale, altrimenti quello del piano (o la sua stima).
 * @returns {{ macro, fonte: 'personale' | 'nutrizionista' | 'stima' | 'nessuno' }}
 */
export function obiettivoDiario(personale, piano, alimentiDb) {
  if (personale && personale.kcal) return { macro: { ...ZERO, ...personale }, fonte: 'personale' };
  if (!piano) return { macro: { ...ZERO }, fonte: 'nessuno' };
  const indice = creaIndiceAlimenti(alimentiDb, piano.alimenti);
  return obiettivoGiornata(piano, piano.giornate[0].id, {}, indice);
}

// ------------------------------------------------------------------ recenti

/**
 * Alimenti usati di recente (dal più recente), con l'ultima quantità usata.
 * @param giorni registri in qualunque ordine
 * @returns {Array<{ alimento: id, grammi?: number, pezzi?: number }>}
 */
export function recenti(giorni, max = 30) {
  const ordinati = [...giorni].sort((a, b) => b.data.localeCompare(a.data));
  const visti = new Map();
  for (const g of ordinati) {
    for (const v of [...(g.voci || [])].reverse()) {
      if (v.occhio || !v.alimento || visti.has(v.alimento)) continue;
      visti.set(v.alimento, typeof v.pezzi === 'number' ? { alimento: v.alimento, pezzi: v.pezzi } : { alimento: v.alimento, grammi: v.grammi });
      if (visti.size >= max) return [...visti.values()];
    }
  }
  return [...visti.values()];
}

// ------------------------------------------------------------------ ricerca

const semplifica = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** true se tutte le parole cercate compaiono nel nome o nella marca (senza accenti e maiuscole). */
export function corrisponde(alimento, testo) {
  const dove = semplifica(`${alimento.nome} ${alimento.marca || ''}`);
  return semplifica(testo).split(/\s+/).filter(Boolean).every((parola) => dove.includes(parola));
}

// ------------------------------------------------------------------ pasti salvati

/** Pasto salvato dalle voci di una sezione: { id, nome, voci } (voci senza id e senza sezione). */
export function creaPastoSalvato(nome, voci) {
  return { id: nuovoId('m'), nome: String(nome).trim(), voci: voci.map(({ id, pasto, ...resto }) => resto) };
}

/** Voci da aggiungere a una sezione partendo da un pasto salvato (o dalle voci di un altro giorno). */
export const vociPerSezione = (voci, pasto) => voci.map(({ id, pasto: _p, ...resto }) => ({ ...JSON.parse(JSON.stringify(resto)), id: nuovoId(), pasto }));

// ------------------------------------------------------------------ conversione dalla versione 1

/** true se il registro è nel formato precedente (opzioni del piano). */
export const eGiornoV1 = (g) => !!g && g.versione !== VERSIONE_GIORNO && typeof g.pasti === 'object' && g.pasti !== null;

/**
 * Converte un giorno della versione 1 (opzioni scelte nel piano + extra) in voci.
 * Ogni alimento dell'opzione scelta diventa una voce con i suoi grammi.
 * Se il piano non c'è più, ogni pasto diventa una voce "a occhio" con le kcal note (se ci sono).
 * @returns {{ giorno, avvisi: string[] }}
 */
export function convertiGiornoV1(g, piano, alimentiDb) {
  const nuovo = { data: g.data, versione: VERSIONE_GIORNO, voci: [], acqua: g.acqua || 0 };
  if (g.aggiornato) nuovo.aggiornato = g.aggiornato;
  const avvisi = [];
  if (piano) {
    const indice = creaIndiceAlimenti(alimentiDb, piano.alimenti);
    const sezioni = sezioniDelPiano(piano);
    const calcolo = calcolaGiornata(piano, g, indice);
    for (const [pastoId, c] of Object.entries(calcolo.pasti)) {
      const sezione = sezioni.get(pastoId) || 'altro';
      for (const v of c.voci) {
        if (v.mancante) { avvisi.push(`${g.data}: alimento "${v.alimento}" non trovato, ignorato.`); continue; }
        const a = indice.get(v.alimento);
        const voce = voceDaAlimento(a, { grammi: Math.round(v.grammi * 10) / 10 }, sezione);
        if (v.libera) { voce.per100 = { ...ZERO }; voce.macro = { ...ZERO }; }
        nuovo.voci.push(voce);
      }
    }
    for (const pastoId of Object.keys(g.pasti || {})) {
      if (!calcolo.pasti[pastoId]) avvisi.push(`${g.data}: pasto "${pastoId}" non convertito (non previsto in quel tipo di giornata).`);
    }
  } else if (Object.keys(g.pasti || {}).length) {
    avvisi.push(`${g.data}: piano "${g.piano}" non trovato, pasti convertiti senza dettaglio.`);
    for (const [pastoId, sel] of Object.entries(g.pasti)) {
      nuovo.voci.push(voceAOcchio({ nome: pastoId, kcal: sel.kcal || 0 }, 'altro'));
    }
  }
  for (const x of g.extra || []) {
    nuovo.voci.push(voceAOcchio({ nome: x.nome, kcal: x.kcal, p: x.p, c: x.c, g: x.g }, 'altro'));
  }
  return { giorno: nuovo, avvisi };
}

/**
 * Converte tutti i giorni della versione 1 presenti nell'archivio. Si può chiamare più volte:
 * i giorni già convertiti restano come sono.
 * @returns {Promise<{ convertiti: number, avvisi: string[] }>}
 */
export async function convertiArchivio(archivio, alimentiDb) {
  const piani = new Map((await archivio.leggiPiani()).map((p) => [p.id, p]));
  let convertiti = 0;
  const avvisi = [];
  for (const g of await archivio.tuttiIGiorni()) {
    if (!eGiornoV1(g)) continue;
    const r = convertiGiornoV1(g, piani.get(g.piano), alimentiDb);
    await archivio.salvaGiorno(r.giorno);
    avvisi.push(...r.avvisi);
    convertiti++;
  }
  return { convertiti, avvisi };
}
