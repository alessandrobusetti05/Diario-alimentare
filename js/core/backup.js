// Backup completo (piani, giorni, alimenti personali, pasti salvati, impostazioni)
// e conversione dei dati del prototipo.
// Lavora su qualunque archivio che rispetta il contratto (vedi js/dati/archivio-memoria.js).
import { validaPiano } from './schema.js';
import { indicePerPiano } from './calcoli.js';

export const FORMATO_BACKUP = 'diario-backup';
export const VERSIONE_BACKUP = 2; // la versione 1 (senza alimenti e pasti salvati) si può ancora ripristinare

/** Legge tutto l'archivio e crea l'oggetto di backup. */
export async function creaBackup(archivio, adesso = new Date()) {
  return {
    formato: FORMATO_BACKUP,
    versione: VERSIONE_BACKUP,
    creato: adesso.toISOString(),
    piani: await archivio.leggiPiani(),
    giorni: await archivio.tuttiIGiorni(),
    alimenti: await archivio.leggiAlimenti(),
    pastiSalvati: await archivio.leggiPastiSalvati(),
    impostazioni: await archivio.leggiImpostazioni(),
  };
}

/** Nome del file: diario-backup-2026-12-10.json */
export const nomeFileBackup = (adesso = new Date()) =>
  `diario-backup-${adesso.getFullYear()}-${String(adesso.getMonth() + 1).padStart(2, '0')}-${String(adesso.getDate()).padStart(2, '0')}.json`;

const DATA = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Controlla un backup prima del ripristino.
 * @returns {string[]} errori (vuoto = valido)
 */
export function validaBackup(b, alimentiDb = []) {
  const errori = [];
  if (!b || typeof b !== 'object') return ['Il file non contiene un backup.'];
  if (b.formato !== FORMATO_BACKUP) return ['Questo file non è un backup del Diario alimentare.'];
  if (b.versione !== 1 && b.versione !== VERSIONE_BACKUP) return [`Versione del backup non supportata: ${b.versione}.`];
  if (!Array.isArray(b.piani) || !Array.isArray(b.giorni)) return ['Backup incompleto: mancano piani o giorni.'];
  for (const p of b.piani) {
    const { errori: e } = validaPiano(p, indicePerPiano(p, alimentiDb));
    if (e.length) errori.push(`Piano "${p.nome || p.id}": ${e.length} errori (es. ${e[0].dove}: ${e[0].messaggio})`);
  }
  for (const g of b.giorni) {
    if (!g || !DATA.test(g.data)) { errori.push(`Giorno con data non valida: ${JSON.stringify(g && g.data)}.`); continue; }
    const v1 = typeof g.pasti === 'object' && g.pasti !== null;
    if (!v1 && !Array.isArray(g.voci)) errori.push(`Giorno ${g.data}: pasti mancanti.`);
  }
  for (const a of b.alimenti || []) {
    if (!a || !a.id || !a.nome || !a.per100 || typeof a.per100.kcal !== 'number') errori.push(`Alimento non valido: ${JSON.stringify(a && (a.nome || a.id))}.`);
  }
  for (const p of b.pastiSalvati || []) {
    if (!p || !p.id || !Array.isArray(p.voci)) errori.push(`Pasto salvato non valido: ${JSON.stringify(p && (p.nome || p.id))}.`);
  }
  return errori;
}

/**
 * Ripristina un backup nell'archivio.
 * modo "sostituisci": cancella tutto e carica il backup.
 * modo "unisci": aggiunge al contenuto attuale; per lo stesso giorno o piano vince il backup.
 */
export async function ripristinaBackup(archivio, b, { modo = 'sostituisci' } = {}) {
  if (modo === 'sostituisci') await archivio.svuota();
  for (const p of b.piani) await archivio.salvaPiano(p);
  for (const g of b.giorni) await archivio.salvaGiorno(g);
  for (const a of b.alimenti || []) await archivio.salvaAlimento(a);
  for (const p of b.pastiSalvati || []) await archivio.salvaPastoSalvato(p);
  if (modo === 'sostituisci') await archivio.salvaImpostazioni(b.impostazioni || {});
  else {
    const attuali = await archivio.leggiImpostazioni();
    await archivio.salvaImpostazioni({ ...b.impostazioni, ...attuali });
  }
  return { piani: b.piani.length, giorni: b.giorni.length, alimenti: (b.alimenti || []).length, pastiSalvati: (b.pastiSalvati || []).length };
}

// ---------------------------------------------------------------------------------------------
// Dati del prototipo
// Formato: { days: { "2026-10-01": { type, workout, sel: { slot: { o, v, c, k } }, extras: [...], water } },
//            settings: { t: { k, p, c, f } } }

/** true se l'oggetto sembra un'esportazione del prototipo. */
export const ePrototipo = (x) => !!x && typeof x === 'object' && typeof x.days === 'object' && !x.formato;

// Pasti del prototipo → pasti del piano convertito
const PASTI_PROTOTIPO = {
  col: 'colazione', sp1: 'spuntino-1', sp2: 'spuntino-2', sp2f: 'spuntino-2-venerdi',
  pra: 'pranzo', prf: 'pranzo-venerdi', prp: 'pranzo-pizza', pom: 'merenda',
  pre: 'pre-workout', cena: 'cena', cenf: 'cena-venerdi', cep: 'cena-pizza', dol: 'dopo-cena',
};
const GIORNATE_PROTOTIPO = { norm: 'normale', ven: 'venerdi', piz: 'pizza' };

/**
 * Indici delle parti che corrispondono a "base" (carboidrati) e "variante" del prototipo:
 * la variante è la prima parte con più scelte che non sia la base.
 */
export function partiPrototipo(opzione) {
  const base = opzione.parti.findIndex((p) => p.ruolo === 'carboidrati');
  const variante = opzione.parti.findIndex((p, i) => i !== base && p.scelte.length > 1);
  return { base, variante };
}

/**
 * Converte i dati del prototipo in registri di giornata per il piano indicato.
 * Le scelte che non si possono convertire vengono segnalate, non ignorate.
 * @returns {{ giorni: object[], obiettivo: object|null, avvisi: string[] }}
 */
export function convertiPrototipo(proto, piano) {
  const giorni = [];
  const avvisi = [];
  const pasti = new Map(piano.pasti.map((p) => [p.id, p]));

  for (const [data, d] of Object.entries(proto.days || {}).sort(([a], [b]) => a.localeCompare(b))) {
    if (!DATA.test(data) || !d) { avvisi.push(`Giorno ignorato: data non valida "${data}".`); continue; }
    const giornata = GIORNATE_PROTOTIPO[d.type] || piano.giornate[0].id;
    const registro = { data, piano: piano.id, giornata, allenamento: !!d.workout, pasti: {}, extra: [], acqua: Number(d.water) || 0 };
    if (!piano.giornate.some((g) => g.id === giornata)) {
      avvisi.push(`${data}: giornata "${giornata}" non presente nel piano, uso "${piano.giornate[0].nome}".`);
      registro.giornata = piano.giornate[0].id;
    }

    for (const [slot, s] of Object.entries(d.sel || {})) {
      const p = pasti.get(PASTI_PROTOTIPO[slot]);
      const opzione = p && p.opzioni.find((o) => o.id === s.o);
      if (!opzione) { avvisi.push(`${data}: scelta "${slot} ${s.o}" non trovata nel piano.`); continue; }
      const { base, variante } = partiPrototipo(opzione);
      const scelte = opzione.parti.map(() => 0);
      if (variante >= 0 && s.v) scelte[variante] = Math.min(s.v, opzione.parti[variante].scelte.length - 1);
      if (base >= 0 && s.c) {
        const i = opzione.parti[base].scelte.findIndex((sc) => sc.id === s.c);
        if (i >= 0) scelte[base] = i;
        else avvisi.push(`${data}: base "${s.c}" non prevista in ${p.nome} ${opzione.nome}, uso "${opzione.parti[base].scelte[0].nome}".`);
      }
      const sel = { opzione: opzione.id, scelte };
      if (opzione.libera && s.k > 0) sel.kcal = s.k;
      registro.pasti[p.id] = sel;
    }

    for (const x of d.extras || []) {
      registro.extra.push({ id: x.id, nome: x.n, kcal: x.k || 0, p: x.p || 0, c: x.c || 0, g: x.f || 0 });
    }
    giorni.push(registro);
  }

  const t = proto.settings && proto.settings.t;
  const obiettivo = t ? { kcal: t.k, p: t.p, c: t.c, g: t.f } : null;
  return { giorni, obiettivo, avvisi };
}
