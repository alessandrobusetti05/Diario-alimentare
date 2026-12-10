// Schermata "Oggi": anello delle calorie, barre delle macro e sezioni dei pasti con le loro voci.
import { SEZIONI, testoQuantita } from '../core/diario.js';
import { dataEstesa, oggi } from '../core/giorni.js';
import { S, giornoMostrato, riepilogo } from './stato.js';
import { esc, R, rigaMacro } from './comune.js';

const BICCHIERI = 8; // 8 × 250 ml = 2 litri
const RAGGIO = 52;
const CIRCONFERENZA = 2 * Math.PI * RAGGIO;

/** Anello delle kcal (rimaste al centro) e tre barre per proteine, carboidrati, grassi. */
function riepilogoHTML({ giorno: tot, obiettivo }) {
  const ob = obiettivo.macro;
  const haObiettivo = ob.kcal > 0;
  const restano = ob.kcal - tot.kcal;
  const frazione = haObiettivo ? Math.min(1, tot.kcal / ob.kcal) : 0;
  const oltre = haObiettivo && tot.kcal > ob.kcal * 1.05;
  const fonte = { stima: 'stimato dal piano', personale: 'personale', nutrizionista: 'della nutrizionista' }[obiettivo.fonte] || '';
  const centro = haObiettivo
    ? `<b data-test="kcal-rimaste">${R(Math.abs(restano))}</b><small>${restano >= 0 ? 'kcal rimaste' : 'kcal in più'}</small>`
    : `<b data-test="kcal-rimaste">${R(tot.kcal)}</b><small>kcal</small>`;
  const macro = [['Proteine', 'p'], ['Carboidrati', 'c'], ['Grassi', 'g']].map(([nome, k]) => {
    const pct = ob[k] ? Math.min(100, (tot[k] / ob[k]) * 100) : 0;
    return `<div><div class="ml">${nome}</div><div class="mv"><b>${R(tot[k])}</b>${ob[k] ? ` / ${R(ob[k])}` : ''} g</div>`
      + `<div class="bar sm"><i class="${k}" style="width:${pct}%"></i></div></div>`;
  }).join('');
  return `<section class="hero${oltre ? ' over' : ''}" aria-label="Riepilogo del giorno">
    <div class="anello-riga">
      <div class="anello">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle class="fondo" cx="60" cy="60" r="${RAGGIO}"/>
          <circle class="pieno" cx="60" cy="60" r="${RAGGIO}" stroke-dasharray="${CIRCONFERENZA}" stroke-dashoffset="${CIRCONFERENZA * (1 - frazione)}"/>
        </svg>
        <div class="anello-testo">${centro}</div>
      </div>
      <div class="anello-dati">
        <div><small>Mangiate</small><b data-test="kcal-mangiate">${R(tot.kcal)}</b></div>
        <div><small>Obiettivo${fonte ? ` ${fonte}` : ''}</small><b>${haObiettivo ? R(ob.kcal) : '—'}</b></div>
        ${haObiettivo ? '' : '<button class="lnk" data-act="scheda" data-k="impostazioni">Imposta un obiettivo</button>'}
      </div>
    </div>
    <div class="macs">${macro}</div>
  </section>`;
}

function voceHTML(v) {
  return `<button class="voce" data-act="modifica-voce" data-id="${esc(v.id)}">
    <span class="vt"><b>${esc(v.nome)}</b><small>${esc([v.marca, testoQuantita(v)].filter(Boolean).join(' · '))}</small></span>
    <span class="vk">${R(v.macro.kcal)}</span>
  </button>`;
}

function sezioneHTML(sezione, registro, tot) {
  const voci = registro.voci.filter((v) => v.pasto === sezione.id);
  if (sezione.soloSePiena && !voci.length) return '';
  const m = tot.perPasto[sezione.id];
  const daIeri = !voci.length && S.ieri ? (S.ieri.voci || []).filter((v) => v.pasto === sezione.id) : [];
  const kcalIeri = daIeri.reduce((s, v) => s + v.macro.kcal, 0);
  let azioni = '';
  if (daIeri.length) azioni += `<button class="link-sm" data-act="copia-ieri" data-pasto="${sezione.id}">Copia da ieri (${R(kcalIeri)} kcal)</button>`;
  if (voci.length && S.salvaPasto !== sezione.id) azioni += `<button class="link-sm" data-act="salva-pasto" data-pasto="${sezione.id}">Salva come pasto</button>`;
  const form = S.salvaPasto === sezione.id ? `<form class="riga-form" data-form="salva-pasto" data-pasto="${sezione.id}">
      <input name="nome" placeholder="Nome (es. Colazione solita)" maxlength="40" aria-label="Nome del pasto salvato" value="${esc(sezione.nome)}">
      <button class="btn-sm pieno" type="submit">Salva</button><button class="x" type="button" data-act="annulla-salva-pasto" aria-label="Annulla">✕</button>
    </form>` : '';
  return `<section class="slot${voci.length ? ' done' : ''}" data-test="pasto-${sezione.id}">
    <div class="sh">
      <span class="st"><b>${esc(sezione.nome)}</b><small>${voci.length ? rigaMacro(m) : 'Niente ancora'}</small></span>
      <span class="sk">${voci.length ? `${R(m.kcal)} kcal` : ''}</span>
      <button class="piu" data-act="aggiungi" data-pasto="${sezione.id}" aria-label="Aggiungi a ${esc(sezione.nome)}">+</button>
    </div>
    ${voci.length ? `<div class="voci">${voci.map(voceHTML).join('')}</div>` : ''}
    ${azioni || form ? `<div class="azioni">${azioni}${form}</div>` : ''}
  </section>`;
}

function acquaHTML(registro) {
  const n = registro.acqua || 0;
  const litri = String((n * 0.25).toFixed(2)).replace(/\.?0+$/, '').replace('.', ',') || '0';
  return `<section class="card"><h3>Acqua <small data-test="litri">${litri} / 2 litri</small></h3><div class="water">${
    Array.from({ length: BICCHIERI }, (_, i) => `<button class="gl${i < n ? ' on' : ''}" data-act="acqua" data-i="${i}" aria-label="Bicchiere ${i + 1}" aria-pressed="${i < n}"></button>`).join('')
  }</div></section>`;
}

export function oggiHTML() {
  const registro = giornoMostrato();
  const r = riepilogo(registro);
  const eOggi = S.data === oggi();
  return `
    <div class="top">
      <button class="nb" data-act="giorno-prima" aria-label="Giorno precedente">‹</button>
      <div class="dt"><b data-test="data">${esc(dataEstesa(S.data))}</b><small>${eOggi ? 'Oggi' : '<button class="lnk" data-act="vai-oggi">Torna a oggi</button>'}</small></div>
      <button class="nb" data-act="giorno-dopo" aria-label="Giorno successivo">›</button>
    </div>
    ${riepilogoHTML(r)}
    ${SEZIONI.map((s) => sezioneHTML(s, registro, r)).join('')}
    ${acquaHTML(registro)}
    ${registro.voci.length ? `<button class="link" data-act="azzera">${S.conferma === 'azzera' ? 'Tocca ancora per confermare l\'azzeramento' : 'Azzera questa giornata'}</button>` : ''}`;
}
