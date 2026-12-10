import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  voceDaAlimento, voceAOcchio, cambiaQuantita, testoQuantita, totali, sezioniDelPiano, suggerimentiPiano,
  indiceCompleto, obiettivoDiario, recenti, corrisponde, creaPastoSalvato, vociPerSezione,
  eGiornoV1, convertiGiornoV1, convertiArchivio, nuovoGiornoDiario, giornoPieno,
} from '../js/core/diario.js';
import { calcolaGiornata, creaIndiceAlimenti } from '../js/core/calcoli.js';
import { creaArchivioMemoria } from '../js/dati/archivio-memoria.js';
import { alimentiDb, leggiJson } from './aiuto.mjs';

const db = alimentiDb().alimenti;
const piano = leggiJson('data', 'piano-esempio.json');
const indice = creaIndiceAlimenti(db);
const latte = indice.get('latte-ps'); // 46 kcal / 100 g
const fette = indice.get('fette-biscottate'); // fetta da 8 g
const quasi = (a, b) => assert.ok(Math.abs(a - b) < 0.2, `${a} ≠ ${b}`);

test('voce da alimento: grammi e macro calcolate, valori copiati', () => {
  const v = voceDaAlimento(latte, { grammi: 200 }, 'colazione');
  assert.equal(v.pasto, 'colazione');
  assert.equal(v.alimento, 'latte-ps');
  assert.equal(v.grammi, 200);
  quasi(v.macro.kcal, 92);
  assert.deepEqual(v.per100, { kcal: 46, p: 3.4, c: 4.9, g: 1.6 });
  assert.notEqual(v.per100, latte.per100); // copia: correggere l'alimento non cambia la voce
  assert.equal(testoQuantita(v), '200 g');
});

test('voce a pezzi: usa i grammi dell\'unità e si può passare ai grammi', () => {
  const v = voceDaAlimento(fette, { pezzi: 3 }, 'colazione');
  assert.equal(v.pezzi, 3);
  quasi(v.macro.kcal, 400 * 24 / 100);
  assert.equal(testoQuantita(v), '3 fette (24 g)');
  const g = cambiaQuantita(v, { grammi: 40 });
  assert.equal(g.pezzi, undefined);
  assert.equal(g.grammi, 40);
  assert.ok(g.unita, 'l\'unità resta disponibile');
  quasi(g.macro.kcal, 160);
});

test('voce a occhio e totali per sezione', () => {
  const g = nuovoGiornoDiario('2026-12-11');
  assert.equal(giornoPieno(g), false);
  g.voci.push(voceDaAlimento(latte, { grammi: 100 }, 'colazione'));
  g.voci.push(voceAOcchio({ nome: 'Pizza da amici', kcal: 900, p: 30 }, 'cena'));
  assert.equal(giornoPieno(g), true);
  const t = totali(g);
  quasi(t.giorno.kcal, 946);
  quasi(t.giorno.p, 33.4);
  quasi(t.perPasto.colazione.kcal, 46);
  assert.equal(t.perPasto.cena.kcal, 900);
  assert.equal(t.perPasto.pranzo.kcal, 0);
  assert.equal(testoQuantita(g.voci[1]), 'a occhio');
  assert.equal(cambiaQuantita(g.voci[1], { grammi: 5 }), g.voci[1]); // a occhio: nulla da ricalcolare
});

test('pasti del piano → sezioni del diario', () => {
  const s = sezioniDelPiano(piano);
  assert.equal(s.get('colazione'), 'colazione');
  assert.equal(s.get('spuntino-1'), 'spuntino-mattina');
  assert.equal(s.get('spuntino-2'), 'spuntino-mattina');
  assert.equal(s.get('pranzo-giovedi'), 'pranzo');
  assert.equal(s.get('merenda'), 'merenda');
  assert.equal(s.get('pre-allenamento'), 'pre-allenamento');
  assert.equal(s.get('cena-libera'), 'cena');
});

test('suggerimenti: alimenti del piano separati, senza doppioni, con la quantità del piano', () => {
  const col = suggerimentiPiano(piano, 'colazione');
  const ids = col.map((x) => x.alimento);
  assert.deepEqual(ids.slice(0, 3), ['latte-ps', 'biscotti-secchi', 'banana']);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(col[0], { alimento: 'latte-ps', grammi: 200 });
  assert.deepEqual(col[1], { alimento: 'biscotti-secchi', grammi: 45 }); // 40-50 g → 45
  assert.deepEqual(col[2], { alimento: 'banana', pezzi: 1 });
  // gli spuntini 1 e 2 finiscono insieme in "spuntino mattina"
  assert.deepEqual(suggerimentiPiano(piano, 'spuntino-mattina').map((x) => x.alimento), ['frutta-fresca', 'cracker', 'frutta-secca-mix']);
  assert.deepEqual(suggerimentiPiano(piano, 'dopocena'), []);
  assert.deepEqual(suggerimentiPiano(null, 'colazione'), []);
});

test('indice: un alimento personale che corregge uno di base prende il suo posto', () => {
  const mio = { id: 'u-latte', nome: 'Latte Granarolo PS', per100: { kcal: 47, p: 3.3, c: 5, g: 1.5 }, sostituisce: 'latte-ps' };
  const i = indiceCompleto(db, [piano], [mio]);
  assert.equal(i.get('latte-ps').nome, 'Latte Granarolo PS');
  assert.equal(i.get('u-latte'), mio);
  assert.equal(i.get('pasta').id, 'pasta');
});

test('obiettivo: personale, altrimenti la stima del piano, altrimenti nessuno', () => {
  assert.equal(obiettivoDiario({ kcal: 2000, p: 120, c: 250, g: 60 }, piano, db).fonte, 'personale');
  const stima = obiettivoDiario(null, piano, db);
  assert.equal(stima.fonte, 'stima');
  assert.ok(stima.macro.kcal > 1000);
  assert.deepEqual(obiettivoDiario({}, null, db), { macro: { kcal: 0, p: 0, c: 0, g: 0 }, fonte: 'nessuno' });
});

test('recenti: dal più recente, senza doppioni, con l\'ultima quantità', () => {
  const g1 = { data: '2026-12-09', voci: [voceDaAlimento(latte, { grammi: 150 }, 'colazione'), voceAOcchio({ nome: 'x', kcal: 1 }, 'cena')] };
  const g2 = { data: '2026-12-10', voci: [voceDaAlimento(fette, { pezzi: 2 }, 'colazione'), voceDaAlimento(latte, { grammi: 250 }, 'colazione')] };
  assert.deepEqual(recenti([g1, g2]), [{ alimento: 'latte-ps', grammi: 250 }, { alimento: 'fette-biscottate', pezzi: 2 }]);
  assert.equal(recenti([g1, g2], 1).length, 1);
});

test('ricerca: parole in qualunque ordine, senza accenti e maiuscole', () => {
  const a = { nome: 'Yogurt greco 0%', marca: 'Fage' };
  assert.ok(corrisponde(a, 'greco yog'));
  assert.ok(corrisponde(a, 'FAGE'));
  assert.ok(!corrisponde(a, 'skyr'));
  assert.ok(corrisponde({ nome: 'Caffè' }, 'caffe'));
});

test('pasti salvati: si salvano senza sezione e si aggiungono con id nuovi', () => {
  const voci = [voceDaAlimento(latte, { grammi: 200 }, 'colazione'), voceDaAlimento(fette, { pezzi: 4 }, 'colazione')];
  const p = creaPastoSalvato('  Colazione solita ', voci);
  assert.equal(p.nome, 'Colazione solita');
  assert.equal(p.voci[0].id, undefined);
  assert.equal(p.voci[0].pasto, undefined);
  const nuove = vociPerSezione(p.voci, 'merenda');
  assert.equal(nuove.length, 2);
  assert.ok(nuove.every((v) => v.pasto === 'merenda' && v.id));
  assert.notEqual(nuove[0].id, voci[0].id);
  nuove[0].per100.kcal = 999; // le copie sono indipendenti dal pasto salvato
  assert.equal(p.voci[0].per100.kcal, 46);
});

// ------------------------------------------------------------------ conversione dalla versione 1

const giornoV1 = {
  data: '2026-12-09', piano: 'piano-esempio', giornata: 'normale', allenamento: false,
  pasti: { colazione: { opzione: 'A', scelte: [0, 0, 0] }, pranzo: { opzione: '1', scelte: [] } },
  extra: [{ id: 'x1', nome: 'Gelato', kcal: 200, p: 3, c: 25, g: 9 }],
  acqua: 5,
};

test('conversione v1: stesse calorie di prima, alimenti separati nelle sezioni giuste', () => {
  assert.ok(eGiornoV1(giornoV1));
  const { giorno, avvisi } = convertiGiornoV1(giornoV1, piano, db);
  assert.deepEqual(avvisi, []);
  assert.equal(giorno.versione, 2);
  assert.equal(giorno.acqua, 5);
  assert.ok(!eGiornoV1(giorno));
  const prima = calcolaGiornata(piano, giornoV1, creaIndiceAlimenti(db, piano.alimenti)).macro.kcal + 200;
  quasi(totali(giorno).giorno.kcal, prima);
  const colazione = giorno.voci.filter((v) => v.pasto === 'colazione').map((v) => v.alimento);
  assert.deepEqual(colazione, ['latte-ps', 'biscotti-secchi', 'banana']);
  assert.ok(giorno.voci.some((v) => v.pasto === 'pranzo'));
  const gelato = giorno.voci.find((v) => v.nome === 'Gelato');
  assert.equal(gelato.occhio, true);
  assert.equal(gelato.pasto, 'altro');
});

test('conversione v1: senza piano, i pasti diventano voci a occhio e viene segnalato', () => {
  const { giorno, avvisi } = convertiGiornoV1({ ...giornoV1, piano: 'sparito' }, null, db);
  assert.equal(avvisi.length, 1);
  assert.match(avvisi[0], /piano "sparito" non trovato/);
  assert.equal(giorno.voci.length, 3); // 2 pasti + 1 extra
  assert.ok(giorno.voci.every((v) => v.occhio));
});

test('conversione dell\'archivio: solo i giorni vecchi, e rifarla non cambia nulla', async () => {
  const a = creaArchivioMemoria();
  await a.salvaPiano(piano);
  await a.salvaGiorno(giornoV1);
  const nuovo = nuovoGiornoDiario('2026-12-10');
  nuovo.voci.push(voceAOcchio({ nome: 'Toast', kcal: 300 }, 'pranzo'));
  await a.salvaGiorno(nuovo);
  assert.equal((await convertiArchivio(a, db)).convertiti, 1);
  assert.equal((await convertiArchivio(a, db)).convertiti, 0);
  const giorni = await a.tuttiIGiorni();
  assert.ok(giorni.every((g) => g.versione === 2));
  assert.deepEqual(giorni[1], nuovo);
});
