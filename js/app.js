// Avvio dell'app: archivio, dati, schermate e azioni dell'utente.
import { creaArchivioIndexedDB } from './dati/archivio-indexeddb.js';
import { validaPiano } from './core/schema.js';
import { indicePerPiano } from './core/calcoli.js';
import { aggiungiGiorni, oggi } from './core/giorni.js';
import { creaBackup, nomeFileBackup, validaBackup, ripristinaBackup, ePrototipo, convertiPrototipo } from './core/backup.js';
import { S, caricaTutto, caricaGiorno, modificaGiorno, salvaImpostazioni, aggiungiPiano, pianoAttivo, giornoMostrato } from './ui/stato.js';
import { oggiHTML, primoPastoVuoto } from './ui/oggi.js';
import { settimanaHTML } from './ui/settimana.js';
import { impostazioniHTML, benvenutoHTML } from './ui/impostazioni.js';
import { esc, eInstallata } from './ui/comune.js';

const $ = (sel) => document.querySelector(sel);
let versione = '';

// ---------------------------------------------------------------- disegno

function messaggioHTML() {
  const m = S.messaggio;
  if (!m) return '';
  const righe = (m.righe || []).slice(0, 12).map((r) => `<li>${esc(r)}</li>`).join('');
  const altre = (m.righe || []).length > 12 ? `<li>… e altri ${m.righe.length - 12}</li>` : '';
  return `<div class="msg ${m.tipo}" role="${m.tipo === 'errore' ? 'alert' : 'status'}" data-test="messaggio">
    <p>${esc(m.testo)}</p>${righe || altre ? `<ul>${righe}${altre}</ul>` : ''}
    <button class="x" data-act="chiudi-messaggio" aria-label="Chiudi messaggio">✕</button></div>`;
}

function navHTML() {
  if (!pianoAttivo()) return '';
  const voci = [['oggi', 'Oggi'], ['settimana', 'Settimana'], ['impostazioni', 'Impostazioni']];
  return `<nav aria-label="Sezioni">${voci.map(([k, nome]) =>
    `<button class="${S.scheda === k ? 'on' : ''}" data-act="scheda" data-k="${k}" aria-current="${S.scheda === k ? 'page' : 'false'}">${nome}</button>`).join('')}</nav>`;
}

let inDisegno = Promise.resolve();
/** Ridisegna la schermata corrente (mantenendo la posizione di scorrimento). */
function disegna() {
  inDisegno = inDisegno.then(async () => {
    const y = window.scrollY;
    let corpo;
    if (!pianoAttivo()) corpo = benvenutoHTML();
    else if (S.scheda === 'settimana') corpo = await settimanaHTML();
    else if (S.scheda === 'impostazioni') corpo = impostazioniHTML();
    else corpo = oggiHTML();
    $('#app').innerHTML = `<header><h1>Diario alimentare</h1><span class="mut">${esc(versione)}</span></header>${messaggioHTML()}${corpo}${navHTML()}`;
    if ($('#stato')) statoApp();
    window.scrollTo(0, y);
  }).catch(mostraErrore);
  return inDisegno;
}

function mostraErrore(e) {
  console.error(e);
  S.messaggio = { tipo: 'errore', testo: 'Qualcosa è andato storto: ' + (e && e.message ? e.message : e) };
  // Un solo messaggio alla volta: il nuovo errore prende il posto di quello vecchio.
  document.querySelectorAll('[data-test="messaggio"]').forEach((el) => el.remove());
  $('#app').insertAdjacentHTML('afterbegin', messaggioHTML());
  window.scrollTo(0, 0);
}

const avviso = (tipo, testo, righe) => { S.messaggio = { tipo, testo, righe }; window.scrollTo(0, 0); };

// ---------------------------------------------------------------- azioni

async function vaiAlGiorno(data) {
  await caricaGiorno(data);
  S.aperto = primoPastoVuoto();
  S.dettaglio = null;
  S.conferma = null;
  window.scrollTo(0, 0);
}

const azioni = {
  'scheda': async (d) => { S.scheda = d.k; window.scrollTo(0, 0); if (d.k === 'oggi') await vaiAlGiorno(S.data); },
  'giorno-prima': () => vaiAlGiorno(aggiungiGiorni(S.data, -1)),
  'giorno-dopo': () => vaiAlGiorno(aggiungiGiorni(S.data, 1)),
  'vai-oggi': () => vaiAlGiorno(oggi()),
  'vai-giorno': async (d) => { S.scheda = 'oggi'; await vaiAlGiorno(d.data); },
  'settimana-prima': () => { S.settimana--; },
  'settimana-dopo': () => { S.settimana++; },
  'giornata': (d) => modificaGiorno((g) => { g.giornata = d.id; }),
  'allenamento': () => modificaGiorno((g) => { g.allenamento = !g.allenamento; }),
  'apri': (d) => { S.aperto = S.aperto === d.pasto ? null : d.pasto; S.dettaglio = null; },
  'scegli': (d) => modificaGiorno((g) => {
    // secondo tocco sulla stessa opzione = la toglie
    if (g.pasti[d.pasto] && g.pasti[d.pasto].opzione === d.opz) delete g.pasti[d.pasto];
    else g.pasti[d.pasto] = { opzione: d.opz, scelte: [] };
  }),
  'scelta': (d) => modificaGiorno((g) => {
    const sel = g.pasti[d.pasto];
    const scelte = sel.scelte || [];
    scelte[Number(d.parte)] = Number(d.i);
    sel.scelte = Array.from(scelte, (x) => x ?? 0);
  }),
  'dettaglio': (d) => { S.dettaglio = S.dettaglio === d.pasto ? null : d.pasto; },
  'acqua': (d) => modificaGiorno((g) => { const i = Number(d.i) + 1; g.acqua = g.acqua === i ? i - 1 : i; }),
  'togli-extra': (d) => modificaGiorno((g) => { g.extra = g.extra.filter((x) => x.id !== d.id); }),
  'azzera': async () => {
    if (S.conferma !== 'azzera') {
      S.conferma = 'azzera';
      setTimeout(() => { if (S.conferma === 'azzera') { S.conferma = null; disegna(); } }, 4000);
      return;
    }
    S.conferma = null;
    await modificaGiorno((g) => { g.pasti = {}; g.extra = []; g.acqua = 0; });
    S.aperto = primoPastoVuoto();
  },
  'chiudi-messaggio': () => { S.messaggio = null; },
  'attiva-piano': (d) => salvaImpostazioni({ pianoAttivo: d.id }),
  'piano-esempio': async () => {
    const piano = await (await fetch('data/piano-esempio.json')).json();
    await aggiungiPiano(piano);
    await caricaGiorno(S.data);
    S.aperto = primoPastoVuoto();
    avviso('ok', `Piano "${piano.nome}" caricato e attivo.`);
  },
  'obiettivo-stima': () => salvaImpostazioni({ obiettivo: null }),
  'esporta': esportaBackup,
};

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.tagName === 'INPUT') return;
  const azione = azioni[el.dataset.act];
  if (!azione) return;
  e.preventDefault();
  if (el.dataset.act !== 'chiudi-messaggio' && el.dataset.act !== 'azzera') S.messaggio = null;
  try {
    await azione(el.dataset);
  } catch (err) {
    mostraErrore(err);
    return;
  }
  disegna();
});

// Stima del pasto libero
document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.dataset && el.dataset.act === 'stima') {
    const v = parseFloat(String(el.value).replace(',', '.'));
    if (v > 0) {
      await modificaGiorno((g) => { g.pasti[el.dataset.pasto].kcal = v; });
      disegna();
    }
  }
  if ((el.id === 'file-piano' || el.id === 'file-backup') && el.files[0]) {
    const file = el.files[0];
    el.value = ''; // così si può scegliere di nuovo lo stesso file
    if (el.id === 'file-piano') await caricaPianoDaFile(file).catch(mostraErrore);
    else await ripristinaDaFile(file).catch(mostraErrore);
  }
});

// Moduli: fuori piano e obiettivo
const numero = (v) => { const n = parseFloat(String(v || '').replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : 0; };
document.addEventListener('submit', async (e) => {
  const form = e.target;
  e.preventDefault();
  const f = Object.fromEntries(new FormData(form));
  if (form.dataset.form === 'extra') {
    const nome = String(f.nome || '').trim();
    if (!nome || !numero(f.kcal)) {
      form.querySelector(nome ? '[name=kcal]' : '[name=nome]').focus();
      return;
    }
    await modificaGiorno((g) => {
      g.extra = g.extra || [];
      g.extra.push({ id: 'x' + Date.now().toString(36), nome, kcal: numero(f.kcal), p: numero(f.p), c: numero(f.c), g: numero(f.g) });
    });
  }
  if (form.dataset.form === 'obiettivo') {
    await salvaImpostazioni({ obiettivo: { kcal: numero(f.kcal), p: numero(f.p), c: numero(f.c), g: numero(f.g) } });
    avviso('ok', 'Obiettivo personale salvato.');
  }
  disegna();
});

// ---------------------------------------------------------------- file

async function leggiJson(file) {
  try {
    return JSON.parse(await file.text());
  } catch {
    throw new Error(`"${file.name}" non è un file JSON valido.`);
  }
}

async function caricaPianoDaFile(file) {
  const piano = await leggiJson(file);
  const { errori, avvisi } = validaPiano(piano, indicePerPiano(piano, S.alimenti));
  if (errori.length) {
    avviso('errore', `Il piano non è stato caricato: ${errori.length} ${errori.length === 1 ? 'problema' : 'problemi'}.`, errori.map((x) => `${x.dove}: ${x.messaggio}`));
  } else {
    const sostituito = S.piani.has(piano.id);
    await aggiungiPiano(piano);
    await caricaGiorno(S.data);
    S.aperto = primoPastoVuoto();
    avviso('ok', `Piano "${piano.nome}" ${sostituito ? 'aggiornato' : 'caricato'} e attivo.`, avvisi.map((x) => `Da controllare — ${x.dove}: ${x.messaggio}`));
  }
  await disegna();
}

async function ripristinaDaFile(file) {
  const dati = await leggiJson(file);

  if (ePrototipo(dati)) {
    const piano = pianoAttivo();
    if (!piano) throw new Error('Per importare i dati del prototipo carica prima il piano.');
    const { giorni, obiettivo, avvisi } = convertiPrototipo(dati, piano);
    if (!window.confirm(`Importare ${giorni.length} giorni dal prototipo nel piano "${piano.nome}"? I giorni già presenti con la stessa data verranno sostituiti.`)) return;
    for (const g of giorni) await S.archivio.salvaGiorno(g);
    if (obiettivo && !S.impostazioni.obiettivo) await salvaImpostazioni({ obiettivo });
    await caricaTutto();
    avviso('ok', `Importati ${giorni.length} giorni dal prototipo.`, avvisi);
    return disegna();
  }

  const errori = validaBackup(dati, S.alimenti);
  if (errori.length) {
    avviso('errore', 'Backup non ripristinato.', errori);
    return disegna();
  }
  const quando = new Date(dati.creato).toLocaleString('it-IT');
  if (!window.confirm(`Ripristinare il backup del ${quando}? Tutti i dati attuali su questo telefono verranno sostituiti (${dati.giorni.length} giorni, ${dati.piani.length} piani).`)) return;
  await ripristinaBackup(S.archivio, dati, { modo: 'sostituisci' });
  await caricaTutto();
  S.scheda = 'oggi';
  avviso('ok', `Backup ripristinato: ${dati.giorni.length} giorni, ${dati.piani.length} piani.`);
  await disegna();
}

async function esportaBackup() {
  const backup = await creaBackup(S.archivio);
  const nome = nomeFileBackup();
  const file = new File([JSON.stringify(backup, null, 2)], nome, { type: 'application/json' });
  // Su iPhone: foglio di condivisione (Salva su File, AirDrop, Mail…)
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Backup Diario alimentare' });
      avviso('ok', `Backup pronto: ${backup.giorni.length} giorni, ${backup.piani.length} piani.`);
    } catch (e) {
      if (e.name !== 'AbortError') throw e;
    }
    return;
  }
  // Altrove: download del file
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: nome });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  avviso('ok', `Backup scaricato: ${nome}.`);
}

// ---------------------------------------------------------------- stato dell'app (Impostazioni)

let persistente = null;
async function chiediArchiviazionePersistente() {
  if (!navigator.storage || !navigator.storage.persist) return null;
  if (await navigator.storage.persisted()) return true;
  try { return await navigator.storage.persist(); } catch { return false; }
}

async function statoApp() {
  const ul = $('#stato');
  const riga = (etichetta, valore, ok) => {
    const li = document.createElement('li');
    li.innerHTML = `<span>${esc(etichetta)}</span><span class="${ok === undefined ? '' : ok ? 'ok' : 'no'}">${esc(valore)}</span>`;
    ul.append(li);
  };
  riga('Versione', versione || '—');
  riga('Installata sulla Home', eInstallata() ? 'sì' : 'no', eInstallata());
  riga('Funziona offline', navigator.serviceWorker && navigator.serviceWorker.controller ? 'sì' : 'non ancora', !!(navigator.serviceWorker && navigator.serviceWorker.controller));
  riga('Dati protetti dalla cancellazione', persistente === null ? 'non supportato' : persistente ? 'sì' : 'non ancora', !!persistente);
  const giorni = (await S.archivio.tuttiIGiorni()).length;
  riga('Giorni registrati', String(giorni));
  if (navigator.storage && navigator.storage.estimate) {
    const { usage = 0 } = await navigator.storage.estimate();
    riga('Spazio usato', `${(usage / 1e6).toFixed(1)} MB`);
  }
}

// ---------------------------------------------------------------- service worker

async function registraServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  // Alla primissima apertura non c'è un service worker che controlla la pagina: il suo arrivo non deve ricaricare.
  const avevaController = !!navigator.serviceWorker.controller;
  const reg = await navigator.serviceWorker.register('sw.js');

  const mostraAggiornamento = (sw) => {
    $('#aggiornamento').hidden = false;
    $('#btn-aggiorna').onclick = () => sw.postMessage('attiva-nuova-versione');
  };
  if (reg.waiting && navigator.serviceWorker.controller) mostraAggiornamento(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const nuovo = reg.installing;
    nuovo.addEventListener('statechange', () => {
      if (nuovo.state === 'installed' && navigator.serviceWorker.controller) mostraAggiornamento(nuovo);
    });
  });

  let ricaricato = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (ricaricato || !avevaController) return;
    ricaricato = true;
    location.reload();
  });

  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data && e.data.versione) { versione = 'v' + e.data.versione; disegna(); }
  });
  const sw = navigator.serviceWorker.controller || (await navigator.serviceWorker.ready).active;
  if (sw) sw.postMessage('versione');
}

// ---------------------------------------------------------------- avvio

async function avvio() {
  try {
    S.archivio = await creaArchivioIndexedDB();
    const db = await (await fetch('data/alimenti.json')).json();
    S.alimenti = db.alimenti;
    S.fonti = db.fonti || {};
    await caricaTutto();
    if (pianoAttivo() && !S.impostazioni.pianoAttivo) await salvaImpostazioni({ pianoAttivo: pianoAttivo().id });
    S.aperto = pianoAttivo() ? primoPastoVuoto() : null;
    await disegna();
  } catch (e) {
    mostraErrore(e);
  }
  registraServiceWorker().catch(console.error);
  chiediArchiviazionePersistente().then((p) => { persistente = p; });
}

// Quando l'app torna in primo piano dopo la mezzanotte, "Oggi" passa al giorno nuovo
let ultimoOggi = oggi();
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !S.archivio) return;
  if (oggi() !== ultimoOggi) {
    if (S.data === ultimoOggi) await vaiAlGiorno(oggi());
    ultimoOggi = oggi();
    disegna();
  }
});

// Per i test automatici
window.__diario = { S, giornoMostrato };

avvio();
