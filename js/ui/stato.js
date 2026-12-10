// Stato dell'app e operazioni che modificano i dati (sempre passando dall'archivio).
import { indicePerPiano, obiettivoGiornata, calcolaGiornata, somma, ZERO } from '../core/calcoli.js';
import { nuovoGiorno, oggi } from '../core/giorni.js';

export const S = {
  archivio: null,
  fonti: {},          // fonti dei valori nutrizionali (dal database alimenti)
  alimenti: [],       // database alimenti
  piani: new Map(),   // id → piano
  impostazioni: {},   // { pianoAttivo, obiettivo }
  data: oggi(),       // giorno mostrato in "Oggi"
  giorno: null,       // registro del giorno mostrato (null = non ancora registrato)
  scheda: 'oggi',     // oggi | settimana | impostazioni
  settimana: 0,       // 0 = questa settimana, -1 = scorsa, …
  aperto: null,       // pasto aperto nella fisarmonica
  dettaglio: null,    // pasto di cui si vede "da dove viene"
  conferma: null,     // azione in attesa di secondo tocco (es. 'azzera')
  messaggio: null,    // { tipo: 'ok' | 'errore', testo, righe? }
};

const indici = new Map();
/** Indice degli alimenti per un piano (database + alimenti del piano), con cache. */
export function indiceDi(piano) {
  if (!indici.has(piano.id)) indici.set(piano.id, indicePerPiano(piano, S.alimenti));
  return indici.get(piano.id);
}
export const dimenticaIndice = (id) => indici.delete(id);

export const pianoAttivo = () => S.piani.get(S.impostazioni.pianoAttivo) || S.piani.values().next().value || null;

/** Il piano con cui è registrato un giorno (se è stato eliminato, quello attivo). */
export const pianoDi = (registro) => (registro && S.piani.get(registro.piano)) || pianoAttivo();

/** Registro del giorno mostrato: quello salvato oppure uno nuovo, vuoto, col piano attivo. */
export const giornoMostrato = () => S.giorno || nuovoGiorno(S.data, pianoAttivo());

/** Totali e obiettivo di un registro. */
export function riepilogo(registro) {
  const piano = pianoDi(registro);
  const indice = indiceDi(piano);
  const calcolo = calcolaGiornata(piano, registro, indice);
  const extra = somma(...(registro.extra || []).map((x) => ({ kcal: x.kcal, p: x.p, c: x.c, g: x.g })), ZERO);
  const personale = S.impostazioni.obiettivo;
  const obiettivo = personale && personale.kcal
    ? { macro: { ...personale }, fonte: 'personale' }
    : obiettivoGiornata(piano, registro.giornata, registro, indice);
  return { piano, indice, calcolo, totale: somma(calcolo.macro, extra), obiettivo };
}

/** Carica dall'archivio piani, impostazioni e il giorno mostrato. */
export async function caricaTutto() {
  S.piani = new Map((await S.archivio.leggiPiani()).map((p) => [p.id, p]));
  indici.clear();
  S.impostazioni = await S.archivio.leggiImpostazioni();
  await caricaGiorno(S.data);
}

export async function caricaGiorno(data) {
  S.data = data;
  S.giorno = await S.archivio.leggiGiorno(data);
}

/**
 * Modifica il giorno mostrato e lo salva.
 * fn riceve una copia del registro da modificare.
 */
export async function modificaGiorno(fn) {
  const g = JSON.parse(JSON.stringify(giornoMostrato()));
  fn(g);
  g.aggiornato = new Date().toISOString();
  S.giorno = g;
  await S.archivio.salvaGiorno(g);
}

export async function salvaImpostazioni(modifiche) {
  S.impostazioni = { ...S.impostazioni, ...modifiche };
  await S.archivio.salvaImpostazioni(S.impostazioni);
}

/** Aggiunge (o sostituisce) un piano e lo rende attivo. */
export async function aggiungiPiano(piano) {
  await S.archivio.salvaPiano(piano);
  S.piani.set(piano.id, piano);
  dimenticaIndice(piano.id);
  await salvaImpostazioni({ pianoAttivo: piano.id });
}
