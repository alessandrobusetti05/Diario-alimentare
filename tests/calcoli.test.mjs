import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  centro, somma, creaIndiceAlimenti, indicePerPiano, grammiDi, calcolaVoce, calcolaOpzione, indiciScelte,
  categorieDi, pastiDellaGiornata, giornataPerData, obiettivoGiornata, calcolaGiornata, pasto,
} from '../js/core/calcoli.js';
import { alimentiDb, leggiJson } from './aiuto.mjs';

const vicino = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg || ''} atteso ${b}, ottenuto ${a}`);

// Mini database per test indipendenti dai valori reali
const indice = creaIndiceAlimenti([
  { id: 'pasta', nome: 'Pasta', per100: { kcal: 350, p: 10, c: 70, g: 2 } },
  { id: 'pane', nome: 'Pane', per100: { kcal: 270, p: 8, c: 56, g: 1 } },
  { id: 'olio', nome: 'Olio', per100: { kcal: 900, p: 0, c: 0, g: 100 } },
  { id: 'uovo', nome: 'Uovo', per100: { kcal: 140, p: 12, c: 1, g: 10 }, unita: { nome: 'uovo', grammi: 50 } },
  { id: 'verdura', nome: 'Verdura', per100: { kcal: 0, p: 0, c: 0, g: 0 }, libera: true },
]);

const opzioneUova = {
  id: '1', nome: 'Uova',
  parti: [
    { ruolo: 'carboidrati', scelte: [
      { id: 'pasta', nome: 'Pasta', voci: [{ alimento: 'pasta', grammi: [80, 100] }] },
      { id: 'pane', nome: 'Pane', categorie: ['pane'], voci: [{ alimento: 'pane', grammi: 100 }] },
    ] },
    { ruolo: 'proteine', scelte: [{ nome: '3 uova', categorie: ['uova'], voci: [{ alimento: 'uovo', pezzi: 3 }] }] },
    { ruolo: 'verdura', scelte: [{ nome: 'Verdura', voci: [{ alimento: 'verdura', libera: true }] }] },
    { ruolo: 'olio', scelte: [{ nome: 'Olio', voci: [{ alimento: 'olio', grammi: 10 }] }] },
  ],
};

test('centro di una grammatura', () => {
  assert.equal(centro(150), 150);
  assert.equal(centro([140, 150]), 145);
  assert.equal(centro(undefined), 0);
});

test('somma dei macro', () => {
  assert.deepEqual(somma({ kcal: 1, p: 2, c: 3, g: 4 }, { kcal: 10, p: 0, c: 0, g: 1 }), { kcal: 11, p: 2, c: 3, g: 5 });
});

test('grammi: grammi indicati, altrimenti pezzi × unità', () => {
  const uovo = indice.get('uovo');
  assert.equal(grammiDi({ alimento: 'uovo', pezzi: 3 }, uovo), 150);
  assert.equal(grammiDi({ alimento: 'uovo', pezzi: [2, 3] }, uovo), 125);
  assert.equal(grammiDi({ alimento: 'uovo', pezzi: 3, grammi: 160 }, uovo), 160, 'i grammi vincono sui pezzi');
});

test('voce: macro proporzionali ai grammi e fonte riportata', () => {
  const v = calcolaVoce({ alimento: 'pasta', grammi: 80 }, indice);
  vicino(v.macro.kcal, 280);
  vicino(v.macro.c, 56);
  assert.equal(v.nome, 'Pasta');
  assert.equal(v.grammi, 80);
});

test('voce libera (verdura) = 0 kcal', () => {
  assert.equal(calcolaVoce({ alimento: 'verdura', libera: true }, indice).macro.kcal, 0);
});

test('alimento mancante: segnalato, non fa crashare', () => {
  const v = calcolaVoce({ alimento: 'non-esiste', grammi: 10 }, indice);
  assert.equal(v.mancante, true);
  assert.equal(v.macro.kcal, 0);
});

test('opzione con scelte predefinite (la prima di ogni parte)', () => {
  const r = calcolaOpzione(opzioneUova, {}, indice);
  // pasta 90 g = 315 kcal, 3 uova 150 g = 210 kcal, verdura 0, olio 10 g = 90 kcal
  vicino(r.macro.kcal, 315 + 210 + 0 + 90);
  assert.deepEqual(r.voci.map((v) => v.alimento), ['pasta', 'uovo', 'verdura', 'olio']);
});

test('opzione con una scelta diversa (pane al posto della pasta)', () => {
  const r = calcolaOpzione(opzioneUova, { scelte: [1] }, indice);
  vicino(r.macro.kcal, 270 + 210 + 90);
});

test('indici di scelta non validi tornano alla prima scelta', () => {
  assert.deepEqual(indiciScelte(opzioneUova, { scelte: [5, -1, 'x'] }), [0, 0, 0, 0]);
});

test('categorie: volte e pezzi (uova contate a pezzi)', () => {
  const conPane = categorieDi(opzioneUova, { scelte: [1] }, indice);
  assert.deepEqual(conPane.get('uova'), { volte: 1, pezzi: 3 });
  assert.deepEqual(conPane.get('pane'), { volte: 1, pezzi: 1 });
  assert.equal(categorieDi(opzioneUova, {}, indice).has('pane'), false, 'con la pasta niente categoria "pane"');
});

// ---- Sul piano di esempio ----
const piano = leggiJson('data', 'piano-esempio.json');
const indiceEsempio = indicePerPiano(piano, alimentiDb().alimenti);

test('pre-allenamento solo nei giorni di allenamento', () => {
  const senza = pastiDellaGiornata(piano, 'normale').map((p) => p.id);
  const con = pastiDellaGiornata(piano, 'normale', { allenamento: true }).map((p) => p.id);
  assert.ok(!senza.includes('pre-allenamento'));
  assert.ok(con.includes('pre-allenamento'));
  assert.equal(con.length, senza.length + 1);
});

test('giornata proposta in base al giorno della settimana', () => {
  assert.equal(giornataPerData(piano, new Date(2026, 11, 9)), 'normale'); // mercoledì
  assert.equal(giornataPerData(piano, new Date(2026, 11, 10)), 'giovedi');
  assert.equal(giornataPerData(piano, new Date(2026, 11, 13)), 'libero'); // domenica
});

test('obiettivo: stima dalla media delle opzioni se la nutrizionista non lo indica', () => {
  const o = obiettivoGiornata(piano, 'normale', {}, indiceEsempio);
  assert.equal(o.fonte, 'stima');
  assert.ok(o.macro.kcal > 1000 && o.macro.kcal < 3000, `kcal stimate ${o.macro.kcal}`);
  const conAllenamento = obiettivoGiornata(piano, 'normale', { allenamento: true }, indiceEsempio);
  assert.ok(conAllenamento.macro.kcal > o.macro.kcal);
});

test('obiettivo: quello della nutrizionista vince sulla stima', () => {
  const conObiettivo = { ...piano, obiettivo: { kcal: 2200, p: 120, c: 280, g: 70, fonte: 'nutrizionista' } };
  const o = obiettivoGiornata(conObiettivo, 'normale', {}, indiceEsempio);
  assert.deepEqual(o, { macro: { kcal: 2200, p: 120, c: 280, g: 70 }, fonte: 'nutrizionista' });
});

test('giornata registrata: somma dei pasti scelti, pasti esclusi ignorati', () => {
  const registro = {
    giornata: 'normale',
    allenamento: false,
    pasti: {
      colazione: { opzione: 'B' },
      pranzo: { opzione: '1', scelte: [1, 1] },
      'pre-allenamento': { opzione: 'A' }, // ignorato: oggi niente allenamento
    },
  };
  const r = calcolaGiornata(piano, registro, indiceEsempio);
  const colazione = calcolaOpzione(pasto(piano, 'colazione').opzioni[1], {}, indiceEsempio).macro.kcal;
  const pranzo = calcolaOpzione(pasto(piano, 'pranzo').opzioni[0], { scelte: [1, 1] }, indiceEsempio).macro.kcal;
  vicino(r.macro.kcal, colazione + pranzo);
  assert.deepEqual(Object.keys(r.pasti), ['colazione', 'pranzo']);
});
