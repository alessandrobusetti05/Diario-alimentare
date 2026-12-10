// Stato dell'app e operazioni che modificano i dati (sempre passando dall'archivio).
import { aggiungiGiorni, oggi } from '../core/giorni.js';
import { indiceCompleto, nuovoGiornoDiario, obiettivoDiario, recenti, totali } from '../core/diario.js';

export const S = {
  archivio: null,
  fonti: {},          // fonti dei valori nutrizionali (dal database alimenti)
  alimenti: [],       // database alimenti di base (sola lettura)
  piani: new Map(),   // id → piano (serve per i suggerimenti)
  miei: [],           // alimenti personali
  pastiSalvati: [],
  recenti: [],        // [{ alimento, grammi | pezzi }]
  impostazioni: {},   // { pianoAttivo, obiettivo, preferiti: [id], avviato }
  data: oggi(),       // giorno mostrato in "Oggi"
  giorno: null,       // registro del giorno mostrato (null = ancora vuoto)
  ieri: null,         // registro del giorno prima (per "copia da ieri")
  scheda: 'oggi',     // oggi | settimana | impostazioni
  settimana: 0,       // 0 = questa settimana, -1 = scorsa, …
  pannello: null,     // pannello aperto (aggiungi / quantità / a occhio / alimento), vedi pannello.js
  salvaPasto: null,   // sezione di cui si sta salvando il pasto
  conferma: null,     // azione in attesa di secondo tocco (es. 'azzera')
  messaggio: null,    // { tipo: 'ok' | 'errore', testo, righe? }
  scorri: null,       // posizione da ripristinare al prossimo disegno
};

let indice = null;
/** Tutti gli alimenti utilizzabili (base + piani + personali), id → alimento. */
export function indiceAlimenti() {
  if (!indice) indice = indiceCompleto(S.alimenti, [...S.piani.values()], S.miei);
  return indice;
}
const dimenticaIndice = () => { indice = null; };

export const pianoAttivo = () => S.piani.get(S.impostazioni.pianoAttivo) || S.piani.values().next().value || null;

/** Registro del giorno mostrato: quello salvato oppure uno nuovo, vuoto. */
export const giornoMostrato = () => S.giorno || nuovoGiornoDiario(S.data);

export const obiettivo = () => obiettivoDiario(S.impostazioni.obiettivo, pianoAttivo(), S.alimenti);

/** Totali del giorno e per sezione, con l'obiettivo. */
export const riepilogo = (registro) => ({ ...totali(registro), obiettivo: obiettivo() });

export const ePreferito = (id) => (S.impostazioni.preferiti || []).includes(id);

/** Carica dall'archivio tutto ciò che serve all'avvio (o dopo un ripristino). */
export async function caricaTutto() {
  S.piani = new Map((await S.archivio.leggiPiani()).map((p) => [p.id, p]));
  S.miei = await S.archivio.leggiAlimenti();
  S.pastiSalvati = await S.archivio.leggiPastiSalvati();
  S.impostazioni = await S.archivio.leggiImpostazioni();
  dimenticaIndice();
  await aggiornaRecenti();
  await caricaGiorno(S.data);
}

export async function aggiornaRecenti() {
  const giorni = await S.archivio.giorniTra(aggiungiGiorni(oggi(), -60), aggiungiGiorni(oggi(), 1));
  S.recenti = recenti(giorni);
}

export async function caricaGiorno(data) {
  S.data = data;
  S.giorno = await S.archivio.leggiGiorno(data);
  S.ieri = await S.archivio.leggiGiorno(aggiungiGiorni(data, -1));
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
  await aggiornaRecenti();
}

export async function salvaImpostazioni(modifiche) {
  S.impostazioni = { ...S.impostazioni, ...modifiche };
  await S.archivio.salvaImpostazioni(S.impostazioni);
}

/** Aggiunge (o sostituisce) un piano e lo rende attivo. */
export async function aggiungiPiano(piano) {
  await S.archivio.salvaPiano(piano);
  S.piani.set(piano.id, piano);
  dimenticaIndice();
  await salvaImpostazioni({ pianoAttivo: piano.id, avviato: true });
}

/** Salva (crea o aggiorna) un alimento personale. */
export async function salvaMioAlimento(a) {
  await S.archivio.salvaAlimento(a);
  S.miei = [...S.miei.filter((x) => x.id !== a.id), a];
  dimenticaIndice();
}

export async function eliminaMioAlimento(id) {
  await S.archivio.eliminaAlimento(id);
  S.miei = S.miei.filter((x) => x.id !== id);
  dimenticaIndice();
}

export async function salvaPastoSalvato(p) {
  await S.archivio.salvaPastoSalvato(p);
  S.pastiSalvati = [...S.pastiSalvati.filter((x) => x.id !== p.id), p];
}

export async function eliminaPastoSalvato(id) {
  await S.archivio.eliminaPastoSalvato(id);
  S.pastiSalvati = S.pastiSalvati.filter((x) => x.id !== id);
}
