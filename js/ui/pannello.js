// Pannello a tutto schermo per aggiungere o modificare ciò che si è mangiato.
//
// S.pannello = {
//   vista: 'cerca' | 'quantita' | 'occhio' | 'alimento',
//   pasto,            sezione del diario in cui aggiungere (assente se si arriva dalle Impostazioni)
//   q,                testo cercato
//   alimento,         id dell'alimento scelto (vista quantità)
//   voce,             id della voce che si sta modificando (vista quantità o a occhio)
//   modo, valore,     quantità: 'grammi' | 'pezzi' e il numero
//   bozza,            alimento da modificare nella vista "alimento" (null = nuovo)
//   ritorno,          dove tornare dopo il salvataggio dell'alimento: 'quantita' | 'impostazioni'
// }
import { corrisponde, grammiQuantita, nomeSezione, plurale, suggerimentiPiano } from '../core/diario.js';
import { scala, ZERO } from '../core/calcoli.js';
import { S, ePreferito, giornoMostrato, indiceAlimenti, pianoAttivo } from './stato.js';
import { esc, N, R, rigaMacro } from './comune.js';

const MAX_RISULTATI = 40;

/** Quantità proposta per un alimento: dal piano o dall'ultima volta, altrimenti 1 porzione o 100 g. */
export function quantitaProposta(alimento, proposta = {}) {
  if (typeof proposta.pezzi === 'number' && alimento.unita) return { modo: 'pezzi', valore: proposta.pezzi };
  if (typeof proposta.grammi === 'number' && proposta.grammi > 0) return { modo: 'grammi', valore: proposta.grammi };
  if (alimento.unita) return { modo: 'pezzi', valore: 1 };
  return { modo: 'grammi', valore: 100 };
}

const grammiDi = (alimento, { modo, valore }) => grammiQuantita(modo === 'pezzi' ? { pezzi: valore, unita: alimento.unita } : { grammi: valore });
const macroDi = (alimento, q) => (alimento.libera ? { ...ZERO } : scala(alimento.per100, grammiDi(alimento, q) / 100));

function testoProposta(alimento, q) {
  if (alimento.libera) return 'quantità libera';
  if (q.modo === 'pezzi') return `${N(q.valore)} ${q.valore === 1 ? alimento.unita.nome : plurale(alimento.unita.nome)}`;
  return `${N(q.valore)} g`;
}

function rigaAlimento(alimento, proposta) {
  const q = quantitaProposta(alimento, proposta);
  const m = macroDi(alimento, q);
  const dati = `data-id="${esc(alimento.id)}" data-modo="${q.modo}" data-valore="${q.valore}"`;
  return `<button class="ris" data-act="scegli-alimento" ${dati}>
    <span class="vt"><b>${ePreferito(alimento.id) ? '★ ' : ''}${esc(alimento.nome)}</b><small>${esc([alimento.marca, testoProposta(alimento, q)].filter(Boolean).join(' · '))}</small></span>
    <span class="vk">${R(m.kcal)}<small> kcal</small></span>
  </button>`;
}

function rigaPastoSalvato(p) {
  const kcal = p.voci.reduce((s, v) => s + v.macro.kcal, 0);
  return `<button class="ris" data-act="aggiungi-pasto-salvato" data-id="${esc(p.id)}">
    <span class="vt"><b>${esc(p.nome)}</b><small>${esc(p.voci.map((v) => v.nome).join(', '))}</small></span>
    <span class="vk">${R(kcal)}<small> kcal</small></span>
  </button>`;
}

const gruppo = (titolo, righe) => (righe.length ? `<h4>${esc(titolo)}</h4>${righe.join('')}` : '');

/** Elenco dei risultati della vista "cerca" (ridisegnato a ogni lettera digitata). */
export function risultatiHTML() {
  const { pasto, q = '' } = S.pannello;
  const indice = indiceAlimenti();
  const visti = new Set();
  const prendi = (lista) => lista.filter(({ a }) => a && !visti.has(a.id) && visti.add(a.id));
  const daProposte = (lista) => lista.map((x) => ({ a: indice.get(x.alimento), p: x }));
  const piano = daProposte(suggerimentiPiano(pianoAttivo(), pasto));
  const recenti = daProposte(S.recenti);
  const ultimaQuantita = new Map(S.recenti.map((x) => [x.alimento, x]));
  const preferiti = (S.impostazioni.preferiti || []).map((id) => ({ a: indice.get(id), p: ultimaQuantita.get(id) }));
  const miei = [...S.miei].sort((x, y) => x.nome.localeCompare(y.nome, 'it')).map((a) => ({ a, p: ultimaQuantita.get(a.id) }));

  if (q.trim()) {
    const salvati = S.pastiSalvati.filter((p) => corrisponde(p, q));
    const tutti = [...preferiti, ...recenti, ...miei, ...piano, ...[...indice.values()].map((a) => ({ a, p: ultimaQuantita.get(a.id) }))];
    const trovati = prendi(tutti.filter(({ a }) => a && corrisponde(a, q)));
    const righe = trovati.slice(0, MAX_RISULTATI).map(({ a, p }) => rigaAlimento(a, p));
    if (!righe.length && !salvati.length) {
      return `<p class="vuoto">Nessun alimento trovato per "${esc(q)}".</p>
        <button class="btn ghost" data-act="nuovo-alimento">Crea "${esc(q.trim())}" dall'etichetta</button>`;
    }
    return gruppo('Pasti salvati', salvati.map(rigaPastoSalvato)) + gruppo('Alimenti', righe);
  }

  const html = gruppo('Pasti salvati', S.pastiSalvati.map(rigaPastoSalvato))
    + gruppo('Dal tuo piano', prendi(piano).map(({ a, p }) => rigaAlimento(a, p)))
    + gruppo('Recenti', prendi(recenti).slice(0, 15).map(({ a, p }) => rigaAlimento(a, p)))
    + gruppo('Preferiti', prendi(preferiti).map(({ a, p }) => rigaAlimento(a, p)))
    + gruppo('I miei alimenti', prendi(miei).map(({ a, p }) => rigaAlimento(a, p)));
  return html || '<p class="vuoto">Cerca un alimento oppure creane uno nuovo dall\'etichetta.</p>';
}

function testata(titolo, indietro = 'indietro') {
  return `<div class="pt"><button class="nb" data-act="${indietro}" aria-label="Indietro">‹</button><h2>${esc(titolo)}</h2></div>`;
}

function cercaHTML() {
  const { pasto, q = '' } = S.pannello;
  return `${testata(`Aggiungi a ${nomeSezione(pasto)}`, 'chiudi-pannello')}
    <input id="cerca" type="search" placeholder="Cerca un alimento…" value="${esc(q)}" autocomplete="off" aria-label="Cerca un alimento">
    <div class="two"><button class="btn ghost" data-act="a-occhio">A occhio</button><button class="btn ghost" data-act="nuovo-alimento">Nuovo alimento</button></div>
    <div id="risultati" class="risultati">${risultatiHTML()}</div>`;
}

/** Fonte dei valori nella vista quantità: la voce che si modifica (valori copiati) o l'alimento. */
function sorgenteQuantita() {
  const p = S.pannello;
  if (p.voce) {
    const v = giornoMostrato().voci.find((x) => x.id === p.voce);
    return v && { id: v.alimento, nome: v.nome, marca: v.marca, per100: v.per100 || ZERO, unita: v.unita, voce: v };
  }
  return indiceAlimenti().get(p.alimento);
}

/** Anteprima di kcal e macro per la quantità scritta (aggiornata mentre si digita). */
export function anteprimaHTML() {
  const a = sorgenteQuantita();
  const { modo, valore } = S.pannello;
  if (!a) return '';
  const m = macroDi(a, { modo, valore: valore || 0 });
  return `<div class="grande"><b data-test="anteprima-kcal">${R(m.kcal)}</b> kcal</div><div class="mut">${rigaMacro(m)} · ${N(grammiDi(a, { modo, valore: valore || 0 }))} g</div>`;
}

function quantitaHTML() {
  const p = S.pannello;
  const a = sorgenteQuantita();
  if (!a) return `${testata('Alimento non trovato')}<p class="vuoto">Questo alimento non esiste più.</p>`;
  const v = a.per100;
  const titolo = p.voce ? 'Modifica' : `Aggiungi a ${nomeSezione(p.pasto)}`;
  const seg = a.unita ? `<div class="seg" role="group" aria-label="Unità">
      <button type="button" class="${p.modo === 'grammi' ? 'on' : ''}" data-act="modo" data-modo="grammi" aria-pressed="${p.modo === 'grammi'}">Grammi</button>
      <button type="button" class="${p.modo === 'pezzi' ? 'on' : ''}" data-act="modo" data-modo="pezzi" aria-pressed="${p.modo === 'pezzi'}">${esc(plurale(a.unita.nome))} (${N(a.unita.grammi)} g)</button>
    </div>` : '';
  const modificabile = a.id && indiceAlimenti().has(a.id);
  return `${testata(titolo, p.voce ? 'chiudi-pannello' : 'indietro')}
    <section class="card">
      <h2 class="nome-alimento">${esc(a.nome)}${a.marca ? ` <small>${esc(a.marca)}</small>` : ''}</h2>
      <p class="note">Per 100 g: ${R(v.kcal)} kcal · P ${N(v.p)} · C ${N(v.c)} · G ${N(v.g)}${a.unita ? ` · 1 ${esc(a.unita.nome)} = ${N(a.unita.grammi)} g` : ''}</p>
      <form data-form="quantita" class="form">
        ${seg}
        <label class="lab">Quantità ${p.modo === 'pezzi' ? `(${esc(plurale(a.unita.nome))})` : '(grammi)'}
          <input id="valore" name="valore" type="text" inputmode="decimal" value="${esc(N(p.valore))}" autocomplete="off"></label>
        <div id="anteprima" class="anteprima">${anteprimaHTML()}</div>
        <button class="btn" type="submit">${p.voce ? 'Salva' : 'Aggiungi'}</button>
      </form>
      <div class="two">
        ${a.id ? `<button class="btn ghost" data-act="preferito" data-id="${esc(a.id)}" aria-pressed="${ePreferito(a.id)}">${ePreferito(a.id) ? '★ Preferito' : '☆ Preferito'}</button>` : ''}
        ${modificabile ? `<button class="btn ghost" data-act="correggi-alimento" data-id="${esc(a.id)}">Correggi valori</button>` : ''}
      </div>
      ${p.voce ? `<button class="link elimina" data-act="elimina-voce" data-id="${esc(p.voce)}">Elimina dal diario</button>` : ''}
    </section>`;
}

const campo = (nome, etichetta, valore, extra = '') =>
  `<label class="lab">${etichetta}<input name="${nome}" type="text" inputmode="decimal" value="${valore === undefined || valore === null ? '' : esc(N(valore))}" autocomplete="off" ${extra}></label>`;

function occhioHTML() {
  const p = S.pannello;
  const v = p.voce ? giornoMostrato().voci.find((x) => x.id === p.voce) : null;
  const m = v ? v.macro : {};
  return `${testata(v ? 'Modifica' : `A occhio · ${nomeSezione(p.pasto)}`, v ? 'chiudi-pannello' : 'indietro')}
    <section class="card">
      <p class="note">Per quando non conosci gli alimenti precisi: scrivi una stima delle calorie e, se le sai, delle macro.</p>
      <form data-form="occhio" class="form">
        <label class="lab">Cosa hai mangiato<input name="nome" maxlength="60" value="${esc(v ? v.nome : '')}" placeholder="es. Pizza da amici" autocomplete="off"></label>
        <div class="f4">${campo('kcal', 'kcal', m.kcal, 'required')}${campo('p', 'Prot. g', m.p)}${campo('c', 'Carb. g', m.c)}${campo('g', 'Grassi g', m.g)}</div>
        <button class="btn" type="submit">${v ? 'Salva' : 'Aggiungi'}</button>
      </form>
      ${v ? `<button class="link elimina" data-act="elimina-voce" data-id="${esc(v.id)}">Elimina dal diario</button>` : ''}
    </section>`;
}

function alimentoHTML() {
  const p = S.pannello;
  const b = p.bozza || {};
  const mio = b.id && b.id.startsWith('u-');
  const titolo = !b.id ? 'Nuovo alimento' : mio ? 'Modifica alimento' : 'Correggi valori';
  const v = b.per100 || {};
  const nota = b.id && !mio
    ? 'Le correzioni diventano un tuo alimento e valgono da adesso in poi: i giorni già registrati non cambiano.'
    : 'Copia i valori dall\'etichetta (colonna "per 100 g"). La porzione è facoltativa: serve per scrivere "2 fette" invece dei grammi.';
  return `${testata(titolo)}
    <section class="card">
      <p class="note">${esc(nota)}</p>
      <form data-form="alimento" class="form">
        <label class="lab">Nome<input name="nome" maxlength="60" value="${esc(b.nome || p.q || '')}" placeholder="es. Skyr bianco" autocomplete="off" required></label>
        <label class="lab">Marca (facoltativa)<input name="marca" maxlength="40" value="${esc(b.marca || '')}" autocomplete="off"></label>
        <h4>Valori per 100 g</h4>
        <div class="f4">${campo('kcal', 'kcal', v.kcal, 'required')}${campo('p', 'Prot. g', v.p)}${campo('c', 'Carb. g', v.c)}${campo('g', 'Grassi g', v.g)}</div>
        <h4>Porzione (facoltativa)</h4>
        <div class="two stretto">
          <label class="lab">Nome<input name="unita" maxlength="20" value="${esc(b.unita ? b.unita.nome : '')}" placeholder="es. vasetto" autocomplete="off"></label>
          ${campo('unitaGrammi', 'Grammi', b.unita ? b.unita.grammi : null)}
        </div>
        <button class="btn" type="submit">Salva alimento</button>
      </form>
      ${mio && p.ritorno === 'impostazioni' ? `<button class="link elimina" data-act="elimina-mio" data-id="${esc(b.id)}">Elimina questo alimento</button>` : ''}
    </section>`;
}

export function pannelloHTML() {
  const vista = { cerca: cercaHTML, quantita: quantitaHTML, occhio: occhioHTML, alimento: alimentoHTML }[S.pannello.vista];
  return `<div class="pannello" role="dialog" aria-modal="true">${vista()}</div>`;
}
