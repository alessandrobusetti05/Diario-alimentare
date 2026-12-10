import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validaAlimenti } from '../js/core/schema.js';
import { alimentiDb } from './aiuto.mjs';

test('il database alimenti è valido', () => {
  assert.deepEqual(validaAlimenti(alimentiDb()), []);
});

test('le kcal sono coerenti con i macro (4·P + 4·C + 9·G, tolleranza 15%)', () => {
  // Trova errori di battitura nei valori: le kcal "dichiarate" devono essere vicine a quelle ricavate dai macro.
  const fuori = [];
  for (const a of alimentiDb().alimenti) {
    const { kcal, p, c, g } = a.per100;
    const stimate = 4 * p + 4 * c + 9 * g;
    if (Math.abs(stimate - kcal) > 0.15 * kcal + 10) fuori.push(`${a.nome}: ${kcal} kcal dichiarate, ${stimate.toFixed(0)} dai macro`);
  }
  assert.deepEqual(fuori, []);
});

test('verdura consentita: quantità libera e 0 kcal', () => {
  const verdura = alimentiDb().alimenti.find((a) => a.id === 'verdura');
  assert.equal(verdura.libera, true);
  assert.equal(verdura.per100.kcal, 0);
});
