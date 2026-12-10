// Piccole funzioni di formattazione condivise dalle schermate.
import { centro, grammiDi } from '../core/calcoli.js';

/** Protegge il testo prima di inserirlo nell'HTML. */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const R = (x) => Math.round(x || 0);

/** "P 30 · C 80 · G 12" */
export const rigaMacro = (m) => `P ${R(m.p)} · C ${R(m.c)} · G ${R(m.g)}`;

/** 150 → "150", [140, 150] → "140-150", 12.5 → "12,5" */
export function intervallo(v) {
  const n = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
  if (Array.isArray(v)) return v[0] === v[1] ? n(v[0]) : `${n(v[0])}-${n(v[1])}`;
  return n(v);
}

/** Quantità di una voce come scritta nel piano: "140-150g", "2 uova", "libera". */
export function quantitaVoce(voce, alimento) {
  if (voce.libera || (alimento && alimento.libera)) return 'quantità libera';
  if (voce.grammi !== undefined) return `${intervallo(voce.grammi)}g`;
  if (voce.pezzi !== undefined) {
    const nomeUnita = alimento && alimento.unita ? alimento.unita.nome : 'pz';
    const plurale = centro(voce.pezzi) === 1 ? nomeUnita : pluraleItaliano(nomeUnita);
    return `${intervallo(voce.pezzi)} ${plurale}`;
  }
  return '';
}

/** Plurale semplice delle unità usate nel database (uovo → uova, fetta → fette, …). */
export function pluraleItaliano(parola) {
  const speciali = { uovo: 'uova', pizza: 'pizze' };
  if (speciali[parola]) return speciali[parola];
  if (parola.endsWith('o')) return parola.slice(0, -1) + 'i';
  if (parola.endsWith('a')) return parola.slice(0, -1) + 'e';
  return parola;
}

/** Testo di una scelta: "Pasta/riso/cereali 140-150g" oppure "Pane 55g + Marmellata 30g". */
export function testoScelta(scelta, indice) {
  if (scelta.voci.length === 1) {
    const v = scelta.voci[0];
    const q = quantitaVoce(v, indice.get(v.alimento));
    if (q === 'quantità libera') return `${scelta.nome} libera`;
    // il nome contiene già la quantità (es. "1 banana", "2 uova"): non ripeterla
    if (!q || scelta.nome.toLowerCase().includes(q.toLowerCase())) return scelta.nome;
    return `${scelta.nome} ${q}`;
  }
  return scelta.voci.map((v) => {
    const a = indice.get(v.alimento);
    return `${a ? a.nome : v.alimento} ${quantitaVoce(v, a)}`;
  }).join(' + ');
}

/** Grammi effettivi di una voce, per il dettaglio. */
export const grammiEffettivi = (voce, indice) => grammiDi(voce, indice.get(voce.alimento));

/** Etichette dei ruoli delle parti, mostrate sopra le scelte. */
export const ETICHETTE_RUOLO = {
  carboidrati: 'Base', proteine: 'Proteine', frutta: 'Frutta', olio: 'Olio', verdura: 'Verdura', condimento: 'Condimento',
};

/** true se l'app è aperta dall'icona sulla Home (PWA installata). */
export const eInstallata = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

/** true su iPhone/iPad (anche iPad che si presenta come Mac). */
export const eIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
