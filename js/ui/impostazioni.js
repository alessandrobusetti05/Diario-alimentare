// Schermate "Impostazioni" e "Benvenuto" (primo avvio, nessun piano caricato).
import { S, pianoAttivo, giornoMostrato, riepilogo } from './stato.js';
import { esc, R, eInstallata, eIOS } from './comune.js';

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
      <p>Per iniziare serve il tuo <b>piano alimentare</b> in formato JSON.</p>
      <div class="pila">
        ${caricaFile('file-piano', 'Carica il mio piano')}
        <button class="btn ghost" data-act="piano-esempio">Prova con il piano di esempio</button>
        ${caricaFile('file-backup', 'Ripristina un backup', 'btn ghost')}
      </div>
      <p class="note">I dati restano solo su questo telefono. Nessun account, nessun server.</p>
    </section>`;
}

function pianiHTML() {
  const attivo = pianoAttivo();
  const lista = [...S.piani.values()].map((p) => `<button class="opt${p.id === attivo.id ? ' on' : ''}" data-act="attiva-piano" data-id="${esc(p.id)}" aria-pressed="${p.id === attivo.id}">
      <span class="ck">${p.id === attivo.id ? '✓' : ''}</span>
      <span class="otxt"><b>${esc(p.nome)}</b><small>${p.validoDal ? `dal ${esc(p.validoDal)}` : ''}${p.validoAl ? ` al ${esc(p.validoAl)}` : ''} · ${p.pasti.length} pasti</small></span>
    </button>`).join('');
  return `<section class="card"><h3>Piano alimentare</h3>
    <p class="note">Il piano attivo vale per i nuovi giorni. I giorni già registrati restano col piano con cui li hai compilati.</p>
    ${lista}
    <div class="two">${caricaFile('file-piano', 'Carica piano')}<button class="btn ghost" data-act="piano-esempio">Piano di esempio</button></div>
  </section>`;
}

function obiettivoHTML() {
  const { obiettivo } = riepilogo(giornoMostrato());
  const o = obiettivo.macro;
  const personale = obiettivo.fonte === 'personale';
  const spiegazione = personale ? 'Stai usando un obiettivo personale.'
    : obiettivo.fonte === 'nutrizionista' ? 'Obiettivo indicato nel piano dalla nutrizionista.'
      : `Il piano non indica calorie e macro: la stima è la media delle opzioni (${R(o.kcal)} kcal per il giorno aperto) e cambia con il tipo di giornata e l'allenamento.`;
  const campo = (nome, etichetta, v) => `<label>${etichetta}<input name="${nome}" type="number" inputmode="decimal" step="any" min="0" value="${R(v)}"></label>`;
  return `<section class="card"><h3>Obiettivo giornaliero</h3><p class="note">${esc(spiegazione)}</p>
    <form data-form="obiettivo">
      <div class="f4 lab">${campo('kcal', 'kcal', o.kcal)}${campo('p', 'Prot. g', o.p)}${campo('c', 'Carb. g', o.c)}${campo('g', 'Grassi g', o.g)}</div>
      <div class="two"><button class="btn" type="submit">Salva obiettivo</button>${personale ? '<button class="btn ghost" type="button" data-act="obiettivo-stima">Torna alla stima</button>' : ''}</div>
    </form></section>`;
}

function backupHTML() {
  return `<section class="card"><h3>Backup</h3>
    <p class="note">Salva spesso un backup: se il telefono si cancella o cambi telefono, i dati si recuperano solo da lì. Su iPhone scegli "Salva su File" (o iCloud Drive).</p>
    <div class="two"><button class="btn" data-act="esporta">Salva backup</button>${caricaFile('file-backup', 'Ripristina', 'btn ghost')}</div>
    <p class="note">Il ripristino accetta anche i dati esportati dal vecchio prototipo: vengono aggiunti al piano attivo.</p>
  </section>`;
}

function infoHTML() {
  return `<section class="card"><h3>Come leggere i numeri</h3><ul class="info">
    <li>Calorie e macro sono <b>stime</b> calcolate sulle grammature del piano; con un intervallo (es. 140-150g) si usa il valore centrale.</li>
    <li>La verdura consentita non conta; l'olio sì, nelle quantità indicate.</li>
    <li>Tocca <b>"Da dove vengono questi numeri?"</b> sotto un pasto per vedere alimenti, grammi e fonte.</li>
    <li>Per ora i valori sono una stima provvisoria: le fonti ufficiali (tabelle CREA/USDA, etichette) arriveranno con il database alimenti.</li>
  </ul></section>`;
}

export function impostazioniHTML() {
  return `${invitoInstallaHTML()}${pianiHTML()}${obiettivoHTML()}${backupHTML()}
    <section class="card"><h3>Stato dell'app</h3><ul id="stato" class="stato"></ul></section>
    ${infoHTML()}`;
}
