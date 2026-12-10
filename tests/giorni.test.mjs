import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chiaveData, daChiave, aggiungiGiorni, inizioSettimana, giorniSettimana, dataEstesa } from '../js/core/giorni.js';

test('chiavi di data e conversione', () => {
  assert.equal(chiaveData(new Date(2026, 0, 5)), '2026-01-05');
  assert.equal(chiaveData(daChiave('2026-12-10')), '2026-12-10');
});

test('aggiungere giorni, anche a cavallo di mese, anno e ora legale', () => {
  assert.equal(aggiungiGiorni('2026-12-31', 1), '2027-01-01');
  assert.equal(aggiungiGiorni('2026-03-01', -1), '2026-02-28');
  assert.equal(aggiungiGiorni('2026-03-28', 2), '2026-03-30'); // passaggio all'ora legale (29/3)
  assert.equal(aggiungiGiorni('2026-10-24', 2), '2026-10-26'); // ritorno all'ora solare (25/10)
});

test('settimana da lunedì a domenica', () => {
  assert.equal(inizioSettimana('2026-12-10'), '2026-12-07'); // giovedì → lunedì
  assert.equal(inizioSettimana('2026-12-13'), '2026-12-07'); // domenica → lunedì precedente
  assert.deepEqual(giorniSettimana('2026-12-10'), ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
});

test('data in italiano', () => {
  assert.equal(dataEstesa('2026-12-10'), 'giovedì 10 dicembre');
});
