// Schermate "Impostazioni" e "Benvenuto" (primo avvio).
import { S, pianoAttivo, obiettivo, ePreferito } from './stato.js';
import { esc, R, N, eInstallata, eIOS } from './comune.js';

/**
 * Pulsanti per caricare file: un <label> che apre un <input type="file"> nascosto.
 * Gli input stanno in index.html, fuori da #app: così un ridisegno della pagina
 * mentre il file arriva non li sostituisce (e il file non va perso).
 */
const caricaFile = (id, testo, classe = 'btn') => `<label class="${classe}" for="${id}">${testo}</label>`;

export function invitoInstallaHTML() {
  if (eInstallata() || !eIOS()) return '';
  return `<section class="card avviso" data-test="invito-installa">
    <h2>Prima di iniziare: installa l'app</h2>
    <ol><li>Tocca <b>Condividi</b> (il quadrato con la freccia in su).</li><li>Scegli <b>Aggiungi alla schermata Home</b>.</li><li>Apri il <b>Diario</b> dall'icona sulla Home.</li></ol>
    <p class="mut">I dati inseriti in Safari e quelli dell'app installata sono <b>separati</b>: registra i pasti solo dall'app installata.</p>
  </section>`;
}

export function benvenutoHTML() {
  return `${invitoInstallaHTML()}
    <section class="card">
      <h2>Benvenuto</h2>
      <p>Registra quello che mangi, pasto per pasto: l'app somma calorie e macro della giornata.</p>
      <p class="note">Se hai il piano della nutrizionista in formato JSON, caricalo: sotto ogni pasto vedrai per primi gli alimenti che prevede.</p>
      <div class="pila">
        <button class="btn" data-act="inizia">Inizia</button>
        ${caricaFile('file-piano', 'Carica il mio piano', 'btn ghost')}
        <button class="btn ghost" data-act="piano-esempio">Prova con il piano di esempio</button>
        ${caricaFile('file-backup', 'Ripristina un backup', 'btn ghost')}
      </div>
      <p class="note">I dati restano solo su questo telefono. Nessun account, nessun server.</p>
    </section>`;
}

function obiettivoHTML() {
  const ob = obiettivo();
  const o = ob.macro;
  const spiegazione = {
    personale: 'Obiettivo personale.',
    nutrizionista: 'Obiettivo indicato nel piano della nutrizionista.',
    stima: 'Il piano non indica calorie e macro: questa è una stima (media delle opzioni del piano). Scrivi i tuoi valori quando li hai.',
    nessuno: 'Scrivi calorie e macro che vuoi raggiungere ogni giorno.',
  }[ob.fonte];
  const campo = (nome, etichetta, v) => `<label>${etichetta}<input name="${nome}" type="text" inputmode="decimal" value="${v ? R(v) : ''}" autocomplete="off"></label>`;
  return `<section class="card"><h3>Obiettivo giornaliero</h3><p class="note">${esc(spiegazione)}</p>
    <form data-form="obiettivo">
      <div class="f4 lab">${campo('kcal', 'kcal', o.kcal)}${campo('p', 'Prot. g', o.p)}${campo('c', 'Carb. g', o.c)}${campo('g', 'Grassi g', o.g)}</div>
      <div class="two"><button class="btn" type="submit">Salva obiettivo</button>${ob.fonte === 'personale' && pianoAttivo() ? '<button class="btn ghost" type="button" data-act="obiettivo-stima">Usa quello del piano</button>' : ''}</div>
    </form></section>`;
}

function mieiAlimentiHTML() {
  const lista = [...S.miei].sort((a, b) => a.nome.localeCompare(b.nome, 'it')).map((a) => `<button class="ris" data-act="modifica-mio" data-id="${esc(a.id)}">
      <span class="vt"><b>${ePreferito(a.id) ? '★ ' : ''}${esc(a.nome)}</b><small>${esc([a.marca, `${R(a.per100.kcal)} kcal · P ${N(a.per100.p)} · C ${N(a.per100.c)} · G ${N(a.per100.g)} per 100 g`].filter(Boolean).join(' · '))}</small></span>
    </button>`).join('');
  return `<section class="card"><h3>I miei alimenti <small>${S.miei.length}</small></h3>
    ${lista || '<p class="note">Ancora nessuno. Li crei dal pulsante "+" di un pasto, con "Nuovo alimento" o "Correggi valori".</p>'}
    <div class="two"><button class="btn ghost" data-act="nuovo-mio">Nuovo alimento</button></div>
  </section>`;
}

function pastiSalvatiHTML() {
  const lista = [...S.pastiSalvati].sort((a, b) => a.nome.localeCompare(b.nome, 'it')).map((p) => `<div class="ex">
      <span><b>${esc(p.nome)}</b><small>${esc(p.voci.map((v) => v.nome).join(', '))}</small></span>
      <span class="exk">${R(p.voci.reduce((s, v) => s + v.macro.kcal, 0))} kcal</span>
      <button class="x" data-act="elimina-pasto-salvato" data-id="${esc(p.id)}" aria-label="Elimina ${esc(p.nome)}">✕</button>
    </div>`).join('');
  return `<section class="card"><h3>Pasti salvati <small>${S.pastiSalvati.length}</small></h3>
    ${lista || '<p class="note">Ancora nessuno. Sotto un pasto già registrato tocca "Salva come pasto": la prossima volta lo aggiungi con un tocco.</p>'}
  </section>`;
}

function pianiHTML() {
  const attivo = pianoAttivo();
  const lista = [...S.piani.values()].map((p) => `<button class="opt${attivo && p.id === attivo.id ? ' on' : ''}" data-act="attiva-piano" data-id="${esc(p.id)}" aria-pressed="${!!attivo && p.id === attivo.id}">
      <span class="ck">${attivo && p.id === attivo.id ? '✓' : ''}</span>
      <span class="otxt"><b>${esc(p.nome)}</b><small>${p.validoDal ? `dal ${esc(p.validoDal)}` : ''}${p.validoAl ? ` al ${esc(p.validoAl)}` : ''} · ${p.pasti.length} pasti</small></span>
    </button>`).join('');
  return `<section class="card"><h3>Piano alimentare</h3>
    <p class="note">Il piano attivo serve per i suggerimenti: sotto ogni pasto vedi per primi gli alimenti che prevede.</p>
    ${lista || '<p class="note">Nessun piano caricato.</p>'}
    <div class="two">${caricaFile('file-piano', 'Carica piano')}<button class="btn ghost" data-act="piano-esempio">Piano di esempio</button></div>
  </section>`;
}

function backupHTML() {
  return `<section class="card"><h3>Backup</h3>
    <p class="note">Salva spesso un backup: se il telefono si cancella o cambi telefono, i dati si recuperano solo da lì. Su iPhone scegli "Salva su File" (o iCloud Drive).</p>
    <div class="two"><button class="btn" data-act="esporta">Salva backup</button>${caricaFile('file-backup', 'Ripristina', 'btn ghost')}</div>
    <p class="note">Il ripristino accetta anche i backup delle versioni precedenti e i dati del vecchio prototipo.</p>
  </section>`;
}

function infoHTML() {
  return `<section class="card"><h3>Come leggere i numeri</h3><ul class="info">
    <li>Calorie e macro sono <b>stime</b>: dipendono dai valori degli alimenti e dalle quantità che scrivi.</li>
    <li>Gli alimenti di base (quelli del piano) hanno valori medi provvisori. Se usi una marca precisa, tocca <b>"Correggi valori"</b> e copia l'etichetta: da lì in poi vale la tua versione.</li>
    <li>Ogni voce del diario ricorda i valori con cui l'hai registrata: correggere un alimento non cambia i giorni passati.</li>
  </ul></section>`;
}

export function impostazioniHTML() {
  return `${invitoInstallaHTML()}${obiettivoHTML()}${mieiAlimentiHTML()}${pastiSalvatiHTML()}${pianiHTML()}${backupHTML()}
    <section class="card"><h3>Stato dell'app</h3><ul id="stato" class="stato"></ul></section>
    ${infoHTML()}`;
}
