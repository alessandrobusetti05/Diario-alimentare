// Piccole funzioni di formattazione condivise dalle schermate.

/** Protegge il testo prima di inserirlo nell'HTML. */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const R = (x) => Math.round(x || 0);

/** 12.5 → "12,5" (al massimo un decimale) */
export const N = (x) => String(Math.round((x || 0) * 10) / 10).replace('.', ',');

/** "P 30 · C 80 · G 12" */
export const rigaMacro = (m) => `P ${R(m.p)} · C ${R(m.c)} · G ${R(m.g)}`;

/** Legge un numero scritto dall'utente ("12,5" o "12.5"); null se vuoto o non valido. */
export function leggiNumero(v) {
  const n = parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** true se l'app è aperta dall'icona sulla Home (PWA installata). */
export const eInstallata = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

/** true su iPhone/iPad (anche iPad che si presenta come Mac). */
export const eIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
