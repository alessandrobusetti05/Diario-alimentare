import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avvisiGiorno } from '../js/core/regole.js';
import { indicePerPiano, calcolaOpzione, pasto } from '../js/core/calcoli.js';
import { alimentiDb, leggiJson } from './aiuto.mjs';

const piano = leggiJson('data', 'piano-esempio.json');
const indice = indicePerPiano(piano, alimentiDb().alimenti);
const giorno = (pasti, extra = {}) => ({ data: '2026-12-09', piano: piano.id, giornata: 'normale', allenamento: false, pasti, ...extra });
const nomi = (registro) => avvisiGiorno(piano, registro, indice).map((a) => a.regola);

test('nessun avviso in una giornata regolare', () => {
  assert.deepEqual(nomi(giorno({ 'spuntino-1': { opzione: 'A' }, 'spuntino-2': { opzione: 'B' }, pranzo: { opzione: '1' }, cena: { opzione: '1' } })), []);
});

test('stesso spuntino mattutino due volte', () => {
  assert.deepEqual(nomi(giorno({ 'spuntino-1': { opzione: 'C' }, 'spuntino-2': { opzione: 'C' } })), ['Spuntini mattutini diversi']);
});

test('pane a pranzo e patate a cena', () => {
  // pranzo 1, scelta 1 della base = pane; cena 1, scelta 1 della base = patate
  const r = giorno({ pranzo: { opzione: '1', scelte: [1] }, cena: { opzione: '1', scelte: [1] } });
  assert.deepEqual(nomi(r), ['Non pane/patate sia a pranzo sia a cena']);
});

test('pasta a pranzo e pane a cena: nessun avviso', () => {
  // pranzo 1 con la scelta predefinita (pasta); cena 2 ha solo il pane come base
  assert.deepEqual(nomi(giorno({ pranzo: { opzione: '1' }, cena: { opzione: '2' } })), []);
});

test('pasti esclusi dalla giornata non contano', () => {
  // pre-allenamento registrato ma oggi niente allenamento: nessun effetto (e nessun errore)
  assert.deepEqual(nomi(giorno({ 'pre-allenamento': { opzione: 'A' } })), []);
});

test('pasto libero: la stima modificata scala kcal e macro', () => {
  const opzione = pasto(piano, 'cena-libera').opzioni[0];
  const base = calcolaOpzione(opzione, {}, indice).macro;
  const stimata = calcolaOpzione(opzione, { kcal: 1000 }, indice);
  assert.ok(Math.abs(stimata.macro.kcal - 1000) < 1e-9);
  assert.ok(Math.abs(stimata.macro.p - base.p * (1000 / base.kcal)) < 1e-9);
  assert.equal(stimata.voci[0].stimata, true);
  // su un'opzione non libera la stima viene ignorata
  const normale = pasto(piano, 'pranzo').opzioni[0];
  assert.equal(calcolaOpzione(normale, { kcal: 5000 }, indice).macro.kcal, calcolaOpzione(normale, {}, indice).macro.kcal);
});
