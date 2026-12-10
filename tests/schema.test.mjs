import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validaPiano } from '../js/core/schema.js';
import { indicePerPiano } from '../js/core/calcoli.js';
import { alimentiDb, leggiJson, esiste } from './aiuto.mjs';

const db = alimentiDb().alimenti;
const controlla = (piano) => validaPiano(piano, indicePerPiano(piano, db));
const copia = (x) => JSON.parse(JSON.stringify(x));
const esempio = leggiJson('data', 'piano-esempio.json');

test('il piano di esempio è valido, senza avvisi', () => {
  assert.deepEqual(controlla(esempio), { errori: [], avvisi: [] });
});

test('il piano reale (privato, solo sul PC) è valido', { skip: !esiste('privato', 'piano-2026-09.json') && 'file privato assente' }, () => {
  const r = controlla(leggiJson('privato', 'piano-2026-09.json'));
  assert.deepEqual(r.errori, []);
  assert.deepEqual(r.avvisi, []);
});

/** Applica una modifica a una copia del piano di esempio e restituisce i messaggi d'errore. */
function erroriDopo(modifica) {
  const p = copia(esempio);
  modifica(p);
  return controlla(p).errori.map((e) => `${e.dove}: ${e.messaggio}`);
}
const contiene = (lista, testo) => assert.ok(lista.some((m) => m.includes(testo)), `nessun errore con "${testo}" in:\n${lista.join('\n')}`);

test('alimento inesistente: errore con il percorso leggibile', () => {
  const errori = erroriDopo((p) => { p.pasti[3].opzioni[0].parti[1].scelte[0].voci[0].alimento = 'legumi-inventati'; });
  contiene(errori, 'Pranzo › Legumi › parte 2 (proteine) › Legumi in scatola: Alimento "legumi-inventati" non trovato');
});

test('giornata che usa un pasto inesistente', () => {
  contiene(erroriDopo((p) => { p.giornate[0].pasti.push('merenda-2'); }), 'Pasto "merenda-2" non esiste');
});

test('id ripetuti', () => {
  contiene(erroriDopo((p) => { p.pasti[1].id = 'colazione'; }), 'Id del pasto ripetuto');
  contiene(erroriDopo((p) => { p.pasti[0].opzioni[1].id = 'A'; }), 'Id dell\'opzione ripetuto');
});

test('parte senza scelte e opzione senza parti', () => {
  contiene(erroriDopo((p) => { p.pasti[0].opzioni[0].parti[0].scelte = []; }), 'La parte non ha scelte');
  contiene(erroriDopo((p) => { p.pasti[0].opzioni[0].parti = []; }), 'L\'opzione non ha parti');
});

test('grammature non valide o mancanti', () => {
  contiene(erroriDopo((p) => { p.pasti[0].opzioni[0].parti[1].scelte[0].voci[0].grammi = [50, 40]; }), 'Grammatura non valida');
  contiene(erroriDopo((p) => { delete p.pasti[0].opzioni[0].parti[0].scelte[0].voci[0].grammi; }), 'Manca la quantità');
  contiene(erroriDopo((p) => { p.pasti[0].opzioni[0].parti[0].scelte[0].voci[0] = { alimento: 'latte-ps', pezzi: 1 }; }), 'non ha il peso di un pezzo');
});

test('momento, giorno automatico e regole non validi', () => {
  contiene(erroriDopo((p) => { p.pasti[0].momento = 'brunch'; }), 'Momento non valido');
  contiene(erroriDopo((p) => { p.giornate[1].auto.giorni = [7]; }), 'Giorno della settimana non valido');
  contiene(erroriDopo((p) => { p.regole[0].tipo = 'boh'; }), 'Tipo di regola non valido');
  contiene(erroriDopo((p) => { delete p.regole[0].min; delete p.regole[0].max; }), 'almeno un minimo o un massimo');
  contiene(erroriDopo((p) => { p.regole.at(-1).pasti = ['spuntino-1', 'spuntino-9']; }), 'Pasto "spuntino-9" non esiste');
});

test('avvisi: categoria di regola mai usata, pasto non usato', () => {
  const p = copia(esempio);
  p.regole.push({ tipo: 'frequenza', nome: 'Polenta', categoria: 'polenta', max: 1 });
  p.pasti.push({ id: 'spuntino-notte', nome: 'Spuntino notturno', momento: 'spuntino', opzioni: copia(p.pasti[1].opzioni) });
  const { errori, avvisi } = controlla(p);
  assert.deepEqual(errori, []);
  const testi = avvisi.map((a) => a.messaggio);
  contiene(testi, 'categoria "polenta"');
  contiene(testi, 'Pasto non usato');
});

test('file che non è un piano', () => {
  assert.ok(validaPiano(null).errori.length > 0);
  contiene(validaPiano({ formato: 'altro' }).errori.map((e) => e.messaggio), 'formato');
});
