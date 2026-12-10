import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creaArchivioMemoria } from '../js/dati/archivio-memoria.js';
import { creaBackup, validaBackup, ripristinaBackup, nomeFileBackup, ePrototipo, convertiPrototipo } from '../js/core/backup.js';
import { calcolaGiornata, indicePerPiano } from '../js/core/calcoli.js';
import { convertiGiornoV1, totali } from '../js/core/diario.js';
import { alimentiDb, leggiJson, esiste } from './aiuto.mjs';

const db = alimentiDb().alimenti;
const esempio = leggiJson('data', 'piano-esempio.json');
const giorno = (data, extra = {}) => ({ data, piano: esempio.id, giornata: 'normale', allenamento: false, pasti: { colazione: { opzione: 'A' } }, extra: [], acqua: 3, ...extra });

async function archivioPieno() {
  const a = creaArchivioMemoria();
  await a.salvaPiano(esempio);
  await a.salvaGiorno(giorno('2026-12-08'));
  await a.salvaGiorno(giorno('2026-12-07'));
  await a.salvaGiorno(giorno('2026-12-10', { acqua: 8 }));
  await a.salvaImpostazioni({ pianoAttivo: esempio.id, obiettivo: null });
  await a.salvaAlimento({ id: 'u-skyr', nome: 'Skyr', marca: 'Prova', per100: { kcal: 63, p: 11, c: 4, g: 0.2 }, unita: { nome: 'vasetto', grammi: 150 } });
  await a.salvaPastoSalvato({ id: 'm1', nome: 'Colazione solita', voci: [{ nome: 'Skyr', alimento: 'u-skyr', grammi: 150, per100: { kcal: 63, p: 11, c: 4, g: 0.2 }, macro: { kcal: 94.5, p: 16.5, c: 6, g: 0.3 } }] });
  return a;
}

test('archivio: salva e rilegge, copie indipendenti', async () => {
  const a = creaArchivioMemoria();
  const g = giorno('2026-12-10');
  await a.salvaGiorno(g);
  g.acqua = 99; // modificare l'oggetto dopo il salvataggio non cambia l'archivio
  assert.equal((await a.leggiGiorno('2026-12-10')).acqua, 3);
  assert.equal(await a.leggiGiorno('2026-12-11'), null);
  assert.deepEqual(await a.leggiImpostazioni(), {});
});

test('archivio: giorni in un intervallo, in ordine', async () => {
  const a = await archivioPieno();
  assert.deepEqual((await a.giorniTra('2026-12-07', '2026-12-08')).map((g) => g.data), ['2026-12-07', '2026-12-08']);
  assert.deepEqual((await a.tuttiIGiorni()).map((g) => g.data), ['2026-12-07', '2026-12-08', '2026-12-10']);
  await a.eliminaGiorno('2026-12-08');
  assert.equal((await a.tuttiIGiorni()).length, 2);
});

test('backup: nome del file con la data', () => {
  assert.equal(nomeFileBackup(new Date(2026, 11, 10, 21, 30)), 'diario-backup-2026-12-10.json');
});

test('backup: andata e ritorno senza perdere nulla', async () => {
  const a = await archivioPieno();
  const b = await creaBackup(a, new Date('2026-12-10T20:00:00Z'));
  assert.equal(b.formato, 'diario-backup');
  assert.equal(b.creato, '2026-12-10T20:00:00.000Z');
  assert.deepEqual(validaBackup(JSON.parse(JSON.stringify(b)), db), []);

  const nuovo = creaArchivioMemoria();
  await nuovo.salvaGiorno(giorno('2020-01-01')); // sarà cancellato dal ripristino "sostituisci"
  const r = await ripristinaBackup(nuovo, JSON.parse(JSON.stringify(b)));
  assert.deepEqual(r, { piani: 1, giorni: 3, alimenti: 1, pastiSalvati: 1 });
  assert.deepEqual(await nuovo.tuttiIGiorni(), await a.tuttiIGiorni());
  assert.deepEqual(await nuovo.leggiPiani(), await a.leggiPiani());
  assert.deepEqual(await nuovo.leggiImpostazioni(), await a.leggiImpostazioni());
  assert.deepEqual(await nuovo.leggiAlimenti(), await a.leggiAlimenti());
  assert.deepEqual(await nuovo.leggiPastiSalvati(), await a.leggiPastiSalvati());
});

test('backup: quelli della versione precedente (senza alimenti) si ripristinano ancora', async () => {
  const b = await creaBackup(await archivioPieno());
  b.versione = 1;
  delete b.alimenti;
  delete b.pastiSalvati;
  assert.deepEqual(validaBackup(b, db), []);
  const a = creaArchivioMemoria();
  const r = await ripristinaBackup(a, b);
  assert.deepEqual(r, { piani: 1, giorni: 3, alimenti: 0, pastiSalvati: 0 });
});

test('backup: alimenti e pasti salvati non validi vengono segnalati', async () => {
  const b = await creaBackup(await archivioPieno());
  b.alimenti.push({ id: 'u-x', nome: 'Senza valori' });
  b.pastiSalvati.push({ id: 'm2', nome: 'Rotto' });
  const errori = validaBackup(b, db);
  assert.equal(errori.length, 2);
  assert.match(errori[0], /Alimento non valido: "Senza valori"/);
  assert.match(errori[1], /Pasto salvato non valido: "Rotto"/);
});

test('backup: ripristino "unisci" tiene i dati attuali', async () => {
  const b = await creaBackup(await archivioPieno());
  const a = creaArchivioMemoria();
  await a.salvaGiorno(giorno('2020-01-01'));
  await a.salvaImpostazioni({ pianoAttivo: 'altro' });
  await ripristinaBackup(a, b, { modo: 'unisci' });
  assert.equal((await a.tuttiIGiorni()).length, 4);
  assert.equal((await a.leggiImpostazioni()).pianoAttivo, 'altro');
});

test('backup: file non validi vengono rifiutati con un messaggio chiaro', () => {
  assert.match(validaBackup(null)[0], /non contiene un backup/);
  assert.match(validaBackup({ formato: 'diario-piano' })[0], /non è un backup/);
  assert.match(validaBackup({ formato: 'diario-backup', versione: 9 })[0], /Versione/);
  const rotto = { formato: 'diario-backup', versione: 2, piani: [{ ...esempio, pasti: [] }], giorni: [{ data: '10/12/2026', voci: [] }, { data: '2026-12-10' }] };
  const errori = validaBackup(rotto, db);
  assert.equal(errori.length, 3);
  assert.match(errori[0], /Piano "Piano di esempio/);
  assert.match(errori[1], /data non valida/);
  assert.match(errori[2], /2026-12-10: pasti mancanti/);
});

// ---- Conversione dei dati del prototipo ----

test('riconosce i dati del prototipo', () => {
  assert.equal(ePrototipo({ days: {}, settings: {} }), true);
  assert.equal(ePrototipo({ formato: 'diario-backup', days: {} }), false);
  assert.equal(ePrototipo(null), false);
});

const pianoReale = esiste('privato', 'piano-2026-09.json') && leggiJson('privato', 'piano-2026-09.json');

test('converte i giorni del prototipo nel piano reale', { skip: !pianoReale && 'piano privato assente' }, () => {
  const proto = {
    days: {
      '2026-10-02': { // venerdì
        type: 'ven', workout: true, water: 6,
        sel: { col: { o: 'B', v: 1 }, sp2f: { o: 'A', v: 0 }, prf: { o: '1', v: 0 }, pre: { o: 'B', v: 0 }, cenf: { o: '1', v: 2, c: 'gnocchi' } },
        extras: [{ id: 'x1', n: 'Gelato', k: 200, p: 3, c: 25, f: 9 }],
      },
      '2026-10-03': { type: 'piz', workout: false, sel: { prp: { o: '2', v: 1, c: 'pane' }, cep: { o: 'P', v: 0, k: 1100 }, pra: { o: '99' } }, extras: [], water: 0 },
    },
    settings: { t: { k: 2800, p: 130, c: 350, f: 85 } },
  };
  const { giorni, obiettivo, avvisi } = convertiPrototipo(proto, pianoReale);
  assert.equal(giorni.length, 2);
  const [ven, piz] = giorni;
  assert.equal(ven.giornata, 'venerdi');
  assert.equal(ven.allenamento, true);
  assert.equal(ven.acqua, 6);
  assert.deepEqual(ven.pasti['cena-venerdi'], { opzione: '1', scelte: [1, 2, 0, 0, 0] }); // gnocchi + salmone
  assert.deepEqual(ven.pasti.colazione.scelte, [0, 0, 0, 1]); // frutta: seconda scelta
  assert.deepEqual(ven.extra, [{ id: 'x1', nome: 'Gelato', kcal: 200, p: 3, c: 25, g: 9 }]);
  assert.deepEqual(piz.pasti['pranzo-pizza'], { opzione: '2', scelte: [2, 1, 0, 0] }); // pane + spada
  assert.deepEqual(piz.pasti['cena-pizza'], { opzione: 'P', scelte: [0], kcal: 1100 });
  assert.deepEqual(obiettivo, { kcal: 2800, p: 130, c: 350, g: 85 });
  // la scelta inesistente è segnalata, non ignorata in silenzio
  assert.deepEqual(avvisi, ['2026-10-03: scelta "pra 99" non trovata nel piano.']);

  // i giorni convertiti si calcolano senza errori
  const indice = indicePerPiano(pianoReale, db);
  const kcal = calcolaGiornata(pianoReale, piz, indice).macro.kcal;
  assert.ok(kcal > 1100, `kcal ${kcal}`);

  // e passano al nuovo diario con le stesse calorie, alimento per alimento
  for (const g of giorni) {
    const prima = calcolaGiornata(pianoReale, g, indice).macro.kcal + g.extra.reduce((s, x) => s + x.kcal, 0);
    const { giorno: nuovo, avvisi: a2 } = convertiGiornoV1(g, pianoReale, db);
    assert.deepEqual(a2, []);
    assert.ok(Math.abs(totali(nuovo).giorno.kcal - prima) < 1, `${g.data}: ${totali(nuovo).giorno.kcal} invece di ${prima}`);
  }
});
