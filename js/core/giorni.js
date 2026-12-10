// Date.
// Una data è sempre una chiave testuale "AAAA-MM-GG" nell'ora locale del telefono.

const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

const due = (n) => String(n).padStart(2, '0');

/** Date → "2026-12-10" */
export const chiaveData = (d) => `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;

/** "2026-12-10" → Date (mezzanotte locale) */
export function daChiave(chiave) {
  const [a, m, g] = chiave.split('-').map(Number);
  return new Date(a, m - 1, g);
}

export const oggi = () => chiaveData(new Date());

export function aggiungiGiorni(chiave, n) {
  const d = daChiave(chiave);
  d.setDate(d.getDate() + n);
  return chiaveData(d);
}

/** Lunedì della settimana che contiene la data. */
export function inizioSettimana(chiave) {
  const giorno = daChiave(chiave).getDay(); // 0 = domenica
  return aggiungiGiorni(chiave, -((giorno + 6) % 7));
}

/** I 7 giorni (lun → dom) della settimana che contiene la data. */
export const giorniSettimana = (chiave) => Array.from({ length: 7 }, (_, i) => aggiungiGiorni(inizioSettimana(chiave), i));

/** "giovedì 10 dicembre" */
export function dataEstesa(chiave) {
  const d = daChiave(chiave);
  return `${GIORNI[d.getDay()]} ${d.getDate()} ${MESI[d.getMonth()]}`;
}

/** "gio" */
export const giornoBreve = (chiave) => GIORNI[daChiave(chiave).getDay()].slice(0, 3);
