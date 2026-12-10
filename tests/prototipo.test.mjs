// Confronto con il prototipo: per ogni opzione (e scelta) del piano reale, le kcal calcolate
// con il nuovo schema devono coincidere con quelle del prototipo.
// Usa file privati (prototipo e piano reale): sul PC di chi li ha gira, altrove viene saltato.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { calcolaOpzione, indicePerPiano, pasto } from '../js/core/calcoli.js';
import { alimentiDb, leggiJson, esiste, percorso } from './aiuto.mjs';

const disponibile = esiste('docs', 'prototype', 'data.js') && esiste('privato', 'piano-2026-09.json');
const salta = !disponibile && 'prototipo o piano privato assenti';

// Pasti del prototipo → pasti del nuovo piano
const MAPPA_PASTI = {
  col: 'colazione', sp1: 'spuntino-1', sp2: 'spuntino-2', sp2f: 'spuntino-2-venerdi',
  pra: 'pranzo', prf: 'pranzo-venerdi', prp: 'pranzo-pizza', pom: 'merenda',
  pre: 'pre-workout', cena: 'cena', cenf: 'cena-venerdi', cep: 'cena-pizza', dol: 'dopo-cena',
};

// Differenze volute rispetto al prototipo, con il motivo. Chiave: "pasto/opzione/variante/base".
const DIFFERENZE_ACCETTATE = {
  'pranzo/5/0/*': 'il piano dice 150-200g di pollo: ora si usa il centro (175g), il prototipo aveva due varianti da 150 e 200g',
  'pranzo/5/1/*': 'come sopra',
};

/** Carica data.js del prototipo (script non modulare) e ne restituisce le funzioni. */
function caricaPrototipo() {
  const codice = readFileSync(percorso('docs', 'prototype', 'data.js'), 'utf8');
  const contesto = { module: { exports: {} } };
  vm.runInNewContext(codice, contesto);
  return contesto.module.exports;
}

test('le kcal di ogni opzione coincidono con il prototipo', { skip: salta }, () => {
  const proto = caricaPrototipo();
  const piano = leggiJson('privato', 'piano-2026-09.json');
  const indice = indicePerPiano(piano, alimentiDb().alimenti);
  const confronti = [];
  const problemi = [];

  for (const [idProto, idNuovo] of Object.entries(MAPPA_PASTI)) {
    const opzioniProto = proto.SLOTS[idProto].o;
    const p = pasto(piano, idNuovo);
    assert.ok(p, `pasto ${idNuovo} mancante`);
    assert.equal(p.opzioni.length, opzioniProto.length, `${idNuovo}: numero di opzioni diverso`);

    opzioniProto.forEach((oProto, io) => {
      const oNuova = p.opzioni[io];
      const iCarbo = oNuova.parti.findIndex((pa) => pa.ruolo === 'carboidrati');
      // La parte che corrisponde alle "varianti" del prototipo: la prima con più scelte, esclusi i carboidrati
      const iVariante = oNuova.parti.findIndex((pa, i) => i !== iCarbo && pa.scelte.length > 1);
      const basi = oProto.cr ? Object.keys(oProto.cr) : [null];

      for (let iv = 0; iv < oProto.v.length; iv++) {
        for (const base of basi) {
          const chiave = `${idNuovo}/${oNuova.id}/${iv}/${base || '-'}`;
          const accettata = DIFFERENZE_ACCETTATE[chiave] || DIFFERENZE_ACCETTATE[`${idNuovo}/${oNuova.id}/${iv}/*`];
          const scelte = oNuova.parti.map(() => 0);
          if (iVariante >= 0) scelte[iVariante] = iv;
          else if (oProto.v.length > 1 && !accettata) { problemi.push(`${chiave}: il prototipo ha varianti, il nuovo piano no`); continue; }
          if (base) {
            const iBase = iCarbo >= 0 ? oNuova.parti[iCarbo].scelte.findIndex((sc) => sc.id === base) : -1;
            if (iBase < 0) continue; // es. pane nelle opzioni 7-8 del pranzo: il prototipo lo offriva, il piano no
            scelte[iCarbo] = iBase;
          }
          const atteso = proto.calc(oProto, { v: iv, c: base || undefined })[0];
          const ottenuto = calcolaOpzione(oNuova, { scelte }, indice).macro.kcal;
          const diff = ottenuto - atteso;
          confronti.push(chiave);
          // tolleranza: 1% + 5 kcal (arrotondamenti dei valori centrali, es. olio 10-15g = 12,5g invece di 12g)
          if (Math.abs(diff) > 0.01 * atteso + 5 && !accettata) {
            problemi.push(`${chiave}: prototipo ${atteso.toFixed(0)} kcal, nuovo ${ottenuto.toFixed(0)} kcal`);
          }
        }
      }
    });
  }

  assert.deepEqual(problemi, []);
  assert.ok(confronti.length > 100, `solo ${confronti.length} confronti`);
});
