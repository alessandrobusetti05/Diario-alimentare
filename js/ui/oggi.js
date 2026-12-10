// Schermata "Oggi": registrazione dei pasti della giornata.
import { calcolaOpzione, indiciScelte, pastiDellaGiornata, scelteEffettive } from '../core/calcoli.js';
import { avvisiGiorno } from '../core/regole.js';
import { dataEstesa, oggi } from '../core/giorni.js';
import { S, giornoMostrato, pianoDi, riepilogo } from './stato.js';
import { esc, R, rigaMacro, testoScelta, ETICHETTE_RUOLO } from './comune.js';

const BICCHIERI = 8; // 8 × 250 ml = 2 litri

function riepilogoHTML({ totale, obiettivo }) {
  const ob = obiettivo.macro;
  const restano = ob.kcal - totale.kcal;
  const pct = ob.kcal ? Math.min(100, (totale.kcal / ob.kcal) * 100) : 0;
  const oltre = totale.kcal > ob.kcal * 1.05;
  const fonte = { stima: 'obiettivo stimato dal piano', personale: 'obiettivo personale', nutrizionista: 'obiettivo della nutrizionista' }[obiettivo.fonte];
  const macro = [['Proteine', 'p'], ['Carboidrati', 'c'], ['Grassi', 'g']].map(([nome, k]) => {
    const p = ob[k] ? Math.min(100, (totale[k] / ob[k]) * 100) : 0;
    return `<div><div class="ml">${nome}</div><div class="mv"><b>${R(totale[k])}</b> / ${R(ob[k])} g</div>`
      + `<div class="bar sm"><i class="${k}" style="width:${p}%"></i></div></div>`;
  }).join('');
  return `<section class="hero${oltre ? ' over' : ''}" aria-label="Riepilogo del giorno">
    <div class="big"><span data-test="kcal-rimaste">${R(Math.abs(restano))}</span><span class="unit">${restano >= 0 ? 'kcal rimaste' : 'kcal oltre l\'obiettivo'}</span></div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="row"><span><b data-test="kcal-mangiate">${R(totale.kcal)}</b> mangiate</span><span>${fonte} ${R(ob.kcal)}</span></div>
    <div class="macs">${macro}</div>
  </section>`;
}

function dettaglioHTML(calcolo) {
  const righe = calcolo.voci.map((v) => `<tr>
      <td>${esc(v.nome)}${v.mancante ? ' <em>(non trovato)</em>' : ''}${v.stimata ? ' <em>(stima)</em>' : ''}</td>
      <td class="n">${v.libera ? 'libera' : R(v.grammi) + ' g'}</td>
      <td class="n">${R(v.macro.kcal)}</td>
      <td class="n mut">${R(v.macro.p)}/${R(v.macro.c)}/${R(v.macro.g)}</td>
    </tr>`).join('');
  const fonti = [...new Set(calcolo.voci.map((v) => v.fonte).filter(Boolean))].map((f) => (S.fonti[f] ? S.fonti[f].nome : f));
  return `<div class="dett"><table>
      <thead><tr><th>Alimento</th><th class="n">Grammi</th><th class="n">kcal</th><th class="n">P/C/G</th></tr></thead>
      <tbody>${righe}</tbody></table>
      ${fonti.length ? `<p class="note">Fonte dei valori: ${esc(fonti.join(', '))}.</p>` : ''}</div>`;
}

function opzioneHTML(pasto, opzione, sel, indice) {
  const scelta = !!sel && sel.opzione === opzione.id;
  const s = scelta ? sel : {};
  const calcolo = calcolaOpzione(opzione, s, indice);
  const descrizione = scelteEffettive(opzione, s).map((sc) => testoScelta(sc, indice)).join(' · ');
  const dati = `data-pasto="${esc(pasto.id)}" data-opz="${esc(opzione.id)}"`;
  let h = `<button class="opt${scelta ? ' on' : ''}" data-act="scegli" ${dati} aria-pressed="${scelta}">
      <span class="ck">${scelta ? '✓' : ''}</span>
      <span class="otxt"><b>${esc(opzione.nome)}</b><small>${esc(descrizione)}</small></span>
      <span class="onum"><b>${R(calcolo.macro.kcal)}</b><small>${rigaMacro(calcolo.macro)}</small></span>
    </button>`;
  if (!scelta) return h;

  // Configurazione: una riga di pulsanti per ogni parte con più scelte
  const indici = indiciScelte(opzione, s);
  let cfg = opzione.parti.map((parte, ip) => {
    if (parte.scelte.length < 2) return '';
    const etichetta = ETICHETTE_RUOLO[parte.ruolo] || 'Scegli';
    return `<div class="chips"><span class="cl">${esc(etichetta)}</span>${parte.scelte.map((sc, is) =>
      `<button class="chip${indici[ip] === is ? ' on' : ''}" data-act="scelta" ${dati} data-parte="${ip}" data-i="${is}">${esc(testoScelta(sc, indice))}</button>`).join('')}</div>`;
  }).join('');
  if (opzione.libera) {
    cfg += `<div class="chips"><span class="cl">Stima</span><input type="number" inputmode="numeric" class="num" data-act="stima" ${dati} value="${R(calcolo.macro.kcal)}" aria-label="Stima kcal"><span class="cl">kcal (macro in proporzione)</span></div>`;
  }
  const aperto = S.dettaglio === pasto.id;
  cfg += `<button class="link-sm" data-act="dettaglio" data-pasto="${esc(pasto.id)}">${aperto ? 'Nascondi dettaglio' : 'Da dove vengono questi numeri?'}</button>`;
  if (aperto) cfg += dettaglioHTML(calcolo);
  return h + `<div class="cfg">${cfg}</div>`;
}

function pastoHTML(pasto, registro, calcoloPasto, indice) {
  const sel = registro.pasti[pasto.id];
  const opzione = sel && pasto.opzioni.find((o) => o.id === sel.opzione);
  const aperto = S.aperto === pasto.id;
  let h = `<section class="slot${opzione ? ' done' : ''}" data-test="pasto-${esc(pasto.id)}">
    <button class="sh" data-act="apri" data-pasto="${esc(pasto.id)}" aria-expanded="${aperto}">
      <span class="dot">${opzione ? '✓' : ''}</span>
      <span class="st"><b>${esc(pasto.nome)}</b><small>${opzione ? esc(opzione.nome) : 'Tocca per scegliere'}</small></span>
      <span class="sk">${calcoloPasto ? R(calcoloPasto.macro.kcal) + ' kcal' : ''}</span>
      <span class="chev" aria-hidden="true">${aperto ? '▴' : '▾'}</span>
    </button>`;
  if (aperto) {
    h += `<div class="opts">${pasto.nota ? `<p class="note">${esc(pasto.nota)}</p>` : ''}${pasto.opzioni.map((o) => opzioneHTML(pasto, o, sel, indice)).join('')}</div>`;
  }
  return h + '</section>';
}

function fuoriPianoHTML(registro) {
  const lista = (registro.extra || []).map((x) => `<div class="ex">
      <span><b>${esc(x.nome)}</b><small>${rigaMacro(x)}</small></span>
      <span class="exk">${R(x.kcal)} kcal</span>
      <button class="x" data-act="togli-extra" data-id="${esc(x.id)}" aria-label="Elimina ${esc(x.nome)}">✕</button>
    </div>`).join('');
  return `<section class="card"><h3>Fuori piano</h3>
    <p class="note">Qualcosa che non era nel piano? Aggiungilo: entra nei totali.</p>${lista}
    <form class="form" data-form="extra">
      <input name="nome" placeholder="Cosa hai mangiato" maxlength="60" aria-label="Cosa hai mangiato" autocomplete="off">
      <div class="f4">
        <input name="kcal" type="number" inputmode="decimal" step="any" min="0" placeholder="kcal" aria-label="kcal">
        <input name="p" type="number" inputmode="decimal" step="any" min="0" placeholder="P g" aria-label="Proteine in grammi">
        <input name="c" type="number" inputmode="decimal" step="any" min="0" placeholder="C g" aria-label="Carboidrati in grammi">
        <input name="g" type="number" inputmode="decimal" step="any" min="0" placeholder="G g" aria-label="Grassi in grammi">
      </div>
      <button class="btn" type="submit">Aggiungi</button>
    </form></section>`;
}

function acquaHTML(registro) {
  const n = registro.acqua || 0;
  const litri = String((n * 0.25).toFixed(2)).replace(/\.?0+$/, '').replace('.', ',') || '0';
  return `<section class="card"><h3>Acqua <small data-test="litri">${litri} / 2 litri</small></h3><div class="water">${
    Array.from({ length: BICCHIERI }, (_, i) => `<button class="gl${i < n ? ' on' : ''}" data-act="acqua" data-i="${i}" aria-label="Bicchiere ${i + 1}" aria-pressed="${i < n}"></button>`).join('')
  }</div></section>`;
}

export function oggiHTML() {
  const registro = { ...giornoMostrato() };
  const pianoGiorno = pianoDi(registro);
  // Giornata non più presente nel piano (piano sostituito): si mostra la prima
  if (!pianoGiorno.giornate.some((g) => g.id === registro.giornata)) registro.giornata = pianoGiorno.giornate[0].id;
  const r = riepilogo(registro);
  const { piano, indice, calcolo } = r;
  const pasti = pastiDellaGiornata(piano, registro.giornata, registro);
  const eOggi = S.data === oggi();
  const haAllenamento = piano.pasti.some((p) => p.condizione === 'allenamento');
  const avvisi = avvisiGiorno(piano, registro, indice);

  return `
    <div class="top">
      <button class="nb" data-act="giorno-prima" aria-label="Giorno precedente">‹</button>
      <div class="dt"><b data-test="data">${esc(dataEstesa(S.data))}</b><small>${eOggi ? 'Oggi' : '<button class="lnk" data-act="vai-oggi">Torna a oggi</button>'}</small></div>
      <button class="nb" data-act="giorno-dopo" aria-label="Giorno successivo">›</button>
    </div>
    <div class="seg" role="group" aria-label="Tipo di giornata">${piano.giornate.map((g) =>
      `<button class="${g.id === registro.giornata ? 'on' : ''}" data-act="giornata" data-id="${esc(g.id)}" aria-pressed="${g.id === registro.giornata}">${esc(g.nome)}</button>`).join('')}</div>
    ${haAllenamento ? `<div class="tog"><span>Mi alleno oggi <small>aggiunge lo spuntino pre-allenamento</small></span>
      <button class="sw${registro.allenamento ? ' on' : ''}" data-act="allenamento" role="switch" aria-checked="${!!registro.allenamento}" aria-label="Mi alleno oggi"><i></i></button></div>` : ''}
    ${riepilogoHTML(r)}
    ${avvisi.map((a) => `<div class="warn" role="status">${esc(a.messaggio)}</div>`).join('')}
    ${pasti.map((p) => pastoHTML(p, registro, calcolo.pasti[p.id], indice)).join('')}
    ${fuoriPianoHTML(registro)}
    ${acquaHTML(registro)}
    <p class="mut piccolo">Piano: ${esc(piano.nome)}</p>
    <button class="link" data-act="azzera">${S.conferma === 'azzera' ? 'Tocca ancora per confermare l\'azzeramento' : 'Azzera questa giornata'}</button>`;
}

/** Primo pasto non ancora registrato (da aprire quando si arriva su un giorno). */
export function primoPastoVuoto() {
  const registro = giornoMostrato();
  const piano = pianoDi(registro);
  const p = pastiDellaGiornata(piano, registro.giornata, registro).find((x) => !registro.pasti[x.id]);
  return p ? p.id : null;
}
