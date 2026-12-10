// Avvio dell'app: archivio, dati, schermate e azioni dell'utente.
import { creaArchivioIndexedDB } from './dati/archivio-indexeddb.js';
import { validaPiano } from './core/schema.js';
import { indicePerPiano } from './core/calcoli.js';
import { aggiungiGiorni, oggi } from './core/giorni.js';
import { creaBackup, nomeFileBackup, validaBackup, ripristinaBackup, ePrototipo, convertiPrototipo } from './core/backup.js';
import {
  cambiaQuantita, convertiArchivio, creaPastoSalvato, nomeSezione, nuovoId, voceAOcchio, voceDaAlimento, vociPerSezione,
} from './core/diario.js';
import {
  S, caricaTutto, caricaGiorno, modificaGiorno, salvaImpostazioni, aggiungiPiano, pianoAttivo, giornoMostrato,
  indiceAlimenti, salvaMioAlimento, eliminaMioAlimento, salvaPastoSalvato, eliminaPastoSalvato, ePreferito,
} from './ui/stato.js';
import { oggiHTML } from './ui/oggi.js';
import { pannelloHTML, risultatiHTML, anteprimaHTML, quantitaProposta } from './ui/pannello.js';
import { settimanaHTML } from './ui/settimana.js';
import { impostazioniHTML, benvenutoHTML } from './ui/impostazioni.js';
import { esc, eInstallata, leggiNumero } from './ui/comune.js';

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

const mostraBenvenuto = () => !S.impostazioni.avviato && S.piani.size === 0;

function navHTML() {
  if (mostraBenvenuto() || S.pannello) return '';
  const voci = [['oggi', 'Oggi'], ['settimana', 'Settimana'], ['impostazioni', 'Impostazioni']];
  return `<nav aria-label="Sezioni">${voci.map(([k, nome]) =>
    `<button class="${S.scheda === k ? 'on' : ''}" data-act="scheda" data-k="${k}" aria-current="${S.scheda === k ? 'page' : 'false'}">${nome}</button>`).join('')}</nav>`;
}

let inDisegno = Promise.resolve();
/** Ridisegna la schermata corrente (mantenendo la posizione di scorrimento, salvo indicazioni). */
function disegna() {
  inDisegno = inDisegno.then(async () => {
    const y = S.scorri ?? window.scrollY;
    S.scorri = null;
    let corpo;
    if (S.pannello) corpo = pannelloHTML();
    else if (mostraBenvenuto()) corpo = benvenutoHTML();
    else if (S.scheda === 'settimana') corpo = await settimanaHTML();
    else if (S.scheda === 'impostazioni') corpo = impostazioniHTML();
    else corpo = oggiHTML();
    const testata = S.pannello ? '' : `<header><h1>Diario alimentare</h1><span class="mut">${esc(versione)}</span></header>`;
    $('#app').innerHTML = `${testata}${messaggioHTML()}${corpo}${navHTML()}`;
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

const avviso = (tipo, testo, righe) => { S.messaggio = { tipo, testo, righe }; };

// ---------------------------------------------------------------- pannello

/** Apre il pannello (dalla schermata) ricordando dove si era. */
function apriPannello(stato) {
  S.yPagina = window.scrollY;
  S.pannello = stato;
  S.scorri = 0;
}
/** Passa a un'altra vista del pannello; "Indietro" torna a quella attuale. */
function vaiA(stato) {
  S.pannello = { ...stato, prima: S.pannello };
  S.scorri = 0;
}
function chiudiPannello() {
  S.pannello = null;
  S.scorri = S.yPagina || 0;
}

/** Alimento (o valori copiati nella voce) mostrato nella vista quantità. */
function unitaInQuantita() {
  const p = S.pannello;
  if (p.voce) {
    const v = giornoMostrato().voci.find((x) => x.id === p.voce);
    return v && v.unita;
  }
  const a = indiceAlimenti().get(p.alimento);
  return a && a.unita;
}

const quantitaDa = (modo, valore) => (modo === 'pezzi' ? { pezzi: valore } : { grammi: valore });

// ---------------------------------------------------------------- azioni

async function vaiAlGiorno(data) {
  await caricaGiorno(data);
  S.salvaPasto = null;
  S.conferma = null;
  S.scorri = 0;
}

const azioni = {
  'scheda': async (d) => { S.scheda = d.k; S.scorri = 0; if (d.k === 'oggi') await vaiAlGiorno(S.data); },
  'giorno-prima': () => vaiAlGiorno(aggiungiGiorni(S.data, -1)),
  'giorno-dopo': () => vaiAlGiorno(aggiungiGiorni(S.data, 1)),
  'vai-oggi': () => vaiAlGiorno(oggi()),
  'vai-giorno': async (d) => { S.scheda = 'oggi'; await vaiAlGiorno(d.data); },
  'settimana-prima': () => { S.settimana--; },
  'settimana-dopo': () => { S.settimana++; },
  'acqua': (d) => modificaGiorno((g) => { const i = Number(d.i) + 1; g.acqua = g.acqua === i ? i - 1 : i; }),
  'azzera': async () => {
    if (S.conferma !== 'azzera') {
      S.conferma = 'azzera';
      setTimeout(() => { if (S.conferma === 'azzera') { S.conferma = null; disegna(); } }, 4000);
      return;
    }
    S.conferma = null;
    await modificaGiorno((g) => { g.voci = []; g.acqua = 0; });
  },
  'chiudi-messaggio': () => { S.messaggio = null; },
  'inizia': () => salvaImpostazioni({ avviato: true }),
  'attiva-piano': (d) => salvaImpostazioni({ pianoAttivo: d.id }),
  'piano-esempio': async () => {
    const piano = await (await fetch('data/piano-esempio.json')).json();
    await aggiungiPiano(piano);
    avviso('ok', `Piano "${piano.nome}" caricato e attivo.`);
  },
  'obiettivo-stima': () => salvaImpostazioni({ obiettivo: null }),
  'esporta': esportaBackup,

  // pasti della giornata
  'aggiungi': (d) => apriPannello({ vista: 'cerca', pasto: d.pasto, q: '' }),
  'modifica-voce': (d) => {
    const v = giornoMostrato().voci.find((x) => x.id === d.id);
    if (!v) return;
    if (v.occhio) apriPannello({ vista: 'occhio', pasto: v.pasto, voce: v.id });
    else apriPannello({ vista: 'quantita', pasto: v.pasto, voce: v.id, modo: typeof v.pezzi === 'number' ? 'pezzi' : 'grammi', valore: v.pezzi ?? v.grammi });
  },
  'copia-ieri': async (d) => {
    const voci = (S.ieri.voci || []).filter((v) => v.pasto === d.pasto);
    await modificaGiorno((g) => { g.voci.push(...vociPerSezione(voci, d.pasto)); });
  },
  'salva-pasto': (d) => { S.salvaPasto = d.pasto; },
  'annulla-salva-pasto': () => { S.salvaPasto = null; },

  // pannello
  'chiudi-pannello': chiudiPannello,
  'indietro': () => { if (S.pannello.prima) { S.pannello = S.pannello.prima; S.scorri = 0; } else chiudiPannello(); },
  'scegli-alimento': (d) => vaiA({ vista: 'quantita', pasto: S.pannello.pasto, alimento: d.id, modo: d.modo, valore: Number(d.valore) }),
  'a-occhio': () => vaiA({ vista: 'occhio', pasto: S.pannello.pasto }),
  'nuovo-alimento': () => vaiA({ vista: 'alimento', pasto: S.pannello.pasto, q: (S.pannello.q || '').trim(), bozza: null, ritorno: 'quantita' }),
  'correggi-alimento': (d) => {
    const a = indiceAlimenti().get(d.id);
    vaiA({ vista: 'alimento', pasto: S.pannello.pasto, bozza: JSON.parse(JSON.stringify(a)), ritorno: 'quantita' });
  },
  'modo': (d) => {
    const p = S.pannello;
    const unita = unitaInQuantita();
    if (!unita || p.modo === d.modo) return;
    p.valore = d.modo === 'pezzi' ? Math.max(1, Math.round((p.valore / unita.grammi) * 2) / 2) : Math.round(p.valore * unita.grammi * 10) / 10;
    p.modo = d.modo;
  },
  'preferito': (d) => {
    const lista = (S.impostazioni.preferiti || []).filter((id) => id !== d.id);
    if (!ePreferito(d.id)) lista.push(d.id);
    return salvaImpostazioni({ preferiti: lista });
  },
  'elimina-voce': async (d) => {
    await modificaGiorno((g) => { g.voci = g.voci.filter((v) => v.id !== d.id); });
    chiudiPannello();
  },
  'aggiungi-pasto-salvato': async (d) => {
    const p = S.pastiSalvati.find((x) => x.id === d.id);
    const pasto = S.pannello.pasto;
    await modificaGiorno((g) => { g.voci.push(...vociPerSezione(p.voci, pasto)); });
    chiudiPannello();
    avviso('ok', `"${p.nome}" aggiunto a ${nomeSezione(pasto)}.`);
  },

  // impostazioni: alimenti e pasti salvati
  'nuovo-mio': () => apriPannello({ vista: 'alimento', bozza: null, ritorno: 'impostazioni' }),
  'modifica-mio': (d) => {
    const a = S.miei.find((x) => x.id === d.id);
    apriPannello({ vista: 'alimento', bozza: JSON.parse(JSON.stringify(a)), ritorno: 'impostazioni' });
  },
  'elimina-mio': async (d) => {
    const a = S.miei.find((x) => x.id === d.id);
    if (!window.confirm(`Eliminare "${a.nome}" dai tuoi alimenti? I giorni già registrati non cambiano.`)) return;
    await eliminaMioAlimento(d.id);
    await salvaImpostazioni({ preferiti: (S.impostazioni.preferiti || []).filter((id) => id !== d.id) });
    chiudiPannello();
    avviso('ok', `"${a.nome}" eliminato.`);
  },
  'elimina-pasto-salvato': async (d) => {
    const p = S.pastiSalvati.find((x) => x.id === d.id);
    if (!window.confirm(`Eliminare il pasto salvato "${p.nome}"?`)) return;
    await eliminaPastoSalvato(d.id);
  },
};

const NON_CANCELLANO_MESSAGGIO = new Set(['chiudi-messaggio', 'azzera', 'modo', 'preferito']);

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.tagName === 'INPUT') return;
  const azione = azioni[el.dataset.act];
  if (!azione) return;
  e.preventDefault();
  if (!NON_CANCELLANO_MESSAGGIO.has(el.dataset.act)) S.messaggio = null;
  try {
    await azione(el.dataset);
  } catch (err) {
    mostraErrore(err);
    return;
  }
  disegna();
});

// Mentre si scrive: ricerca e anteprima della quantità (senza ridisegnare tutto, così la tastiera resta aperta)
document.addEventListener('input', (e) => {
  const el = e.target;
  if (!S.pannello) return;
  if (el.id === 'cerca') {
    S.pannello.q = el.value;
    $('#risultati').innerHTML = risultatiHTML();
  }
  if (el.id === 'valore') {
    S.pannello.valore = leggiNumero(el.value) ?? 0;
    $('#anteprima').innerHTML = anteprimaHTML();
  }
});

// File scelti: piano o backup
document.addEventListener('change', async (e) => {
  const el = e.target;
  if ((el.id === 'file-piano' || el.id === 'file-backup') && el.files[0]) {
    const file = el.files[0];
    el.value = ''; // così si può scegliere di nuovo lo stesso file
    if (el.id === 'file-piano') await caricaPianoDaFile(file).catch(mostraErrore);
    else await ripristinaDaFile(file).catch(mostraErrore);
  }
});

// ---------------------------------------------------------------- moduli

const moduli = {
  async quantita(f, form) {
    const valore = leggiNumero(f.valore);
    if (!valore) { form.querySelector('[name=valore]').focus(); return; }
    const p = S.pannello;
    const q = quantitaDa(p.modo, valore);
    if (p.voce) {
      await modificaGiorno((g) => { g.voci = g.voci.map((v) => (v.id === p.voce ? cambiaQuantita(v, q) : v)); });
    } else {
      const a = indiceAlimenti().get(p.alimento);
      await modificaGiorno((g) => { g.voci.push(voceDaAlimento(a, q, p.pasto)); });
    }
    chiudiPannello();
  },

  async occhio(f, form) {
    const kcal = leggiNumero(f.kcal);
    if (kcal === null) { form.querySelector('[name=kcal]').focus(); return; }
    const p = S.pannello;
    const valori = { nome: f.nome, kcal, p: leggiNumero(f.p) || 0, c: leggiNumero(f.c) || 0, g: leggiNumero(f.g) || 0 };
    if (p.voce) {
      await modificaGiorno((g) => { g.voci = g.voci.map((v) => (v.id === p.voce ? { ...voceAOcchio(valori, v.pasto), id: v.id } : v)); });
    } else {
      await modificaGiorno((g) => { g.voci.push(voceAOcchio(valori, p.pasto)); });
    }
    chiudiPannello();
  },

  async alimento(f, form) {
    const nome = String(f.nome || '').trim();
    const kcal = leggiNumero(f.kcal);
    if (!nome) { form.querySelector('[name=nome]').focus(); return; }
    if (kcal === null) { form.querySelector('[name=kcal]').focus(); return; }
    const p = S.pannello;
    const b = p.bozza;
    const mio = b && b.id.startsWith('u-');
    const a = { id: mio ? b.id : nuovoId('u-'), nome, per100: { kcal, p: leggiNumero(f.p) || 0, c: leggiNumero(f.c) || 0, g: leggiNumero(f.g) || 0 } };
    const marca = String(f.marca || '').trim();
    if (marca) a.marca = marca;
    const unitaNome = String(f.unita || '').trim();
    const unitaGrammi = leggiNumero(f.unitaGrammi);
    if (unitaNome && unitaGrammi) a.unita = { nome: unitaNome, grammi: unitaGrammi };
    if (b && !mio) a.sostituisce = b.id; // correzione di un alimento di base
    else if (b && b.sostituisce) a.sostituisce = b.sostituisce;
    if (b && b.codice) a.codice = b.codice;
    await salvaMioAlimento(a);

    if (p.ritorno === 'impostazioni') {
      chiudiPannello();
      avviso('ok', `"${a.nome}" salvato nei tuoi alimenti.`);
      return;
    }
    const prima = p.prima;
    if (prima && prima.vista === 'quantita') {
      // correzione dalla vista quantità: se si stava modificando una voce, la voce prende i nuovi valori
      if (prima.voce) {
        await modificaGiorno((g) => {
          g.voci = g.voci.map((v) => (v.id === prima.voce ? { ...voceDaAlimento(a, quantitaDa(prima.modo, prima.valore), v.pasto), id: v.id } : v));
        });
      }
      S.pannello = { ...prima, alimento: a.id };
    } else {
      S.pannello = { vista: 'quantita', pasto: p.pasto, alimento: a.id, ...quantitaProposta(a), prima };
    }
    S.scorri = 0;
  },

  async 'salva-pasto'(f, form) {
    const nome = String(f.nome || '').trim();
    if (!nome) { form.querySelector('[name=nome]').focus(); return; }
    const voci = giornoMostrato().voci.filter((v) => v.pasto === form.dataset.pasto);
    await salvaPastoSalvato(creaPastoSalvato(nome, voci));
    S.salvaPasto = null;
    avviso('ok', `Pasto "${nome}" salvato: lo trovi nel "+" di ogni pasto.`);
  },

  async obiettivo(f, form) {
    const kcal = leggiNumero(f.kcal);
    if (!kcal) { form.querySelector('[name=kcal]').focus(); return; }
    await salvaImpostazioni({ obiettivo: { kcal, p: leggiNumero(f.p) || 0, c: leggiNumero(f.c) || 0, g: leggiNumero(f.g) || 0 } });
    avviso('ok', 'Obiettivo salvato.');
  },
};

document.addEventListener('submit', async (e) => {
  const form = e.target;
  e.preventDefault();
  const modulo = moduli[form.dataset.form];
  if (!modulo) return;
  S.messaggio = null;
  try {
    await modulo(Object.fromEntries(new FormData(form)), form);
  } catch (err) {
    mostraErrore(err);
    return;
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
    if (!window.confirm(`Importare ${giorni.length} giorni dal prototipo? I giorni già presenti con la stessa data verranno sostituiti.`)) return;
    for (const g of giorni) await S.archivio.salvaGiorno(g);
    if (obiettivo && !S.impostazioni.obiettivo) await salvaImpostazioni({ obiettivo });
    const conv = await convertiArchivio(S.archivio, S.alimenti);
    await caricaTutto();
    avviso('ok', `Importati ${giorni.length} giorni dal prototipo.`, [...avvisi, ...conv.avvisi]);
    return disegna();
  }

  const errori = validaBackup(dati, S.alimenti);
  if (errori.length) {
    avviso('errore', 'Backup non ripristinato.', errori);
    return disegna();
  }
  const quando = new Date(dati.creato).toLocaleString('it-IT');
  if (!window.confirm(`Ripristinare il backup del ${quando}? Tutti i dati attuali su questo telefono verranno sostituiti (${dati.giorni.length} giorni).`)) return;
  const r = await ripristinaBackup(S.archivio, dati, { modo: 'sostituisci' });
  const conv = await convertiArchivio(S.archivio, S.alimenti);
  if (!S.impostazioni.avviato) await S.archivio.salvaImpostazioni({ ...(await S.archivio.leggiImpostazioni()), avviato: true });
  await caricaTutto();
  S.scheda = 'oggi';
  avviso('ok', `Backup ripristinato: ${r.giorni} giorni, ${r.piani} piani, ${r.alimenti} alimenti, ${r.pastiSalvati} pasti salvati.`, conv.avvisi);
  await disegna();
}

async function esportaBackup() {
  const backup = await creaBackup(S.archivio);
  const nome = nomeFileBackup();
  const file = new File([JSON.stringify(backup, null, 2)], nome, { type: 'application/json' });
  const riassunto = `${backup.giorni.length} giorni, ${backup.alimenti.length} alimenti, ${backup.pastiSalvati.length} pasti salvati`;
  // Su iPhone: foglio di condivisione (Salva su File, AirDrop, Mail…)
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Backup Diario alimentare' });
      avviso('ok', `Backup pronto: ${riassunto}.`);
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
  avviso('ok', `Backup scaricato: ${nome} (${riassunto}).`);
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
    if (e.data && e.data.versione) { versione = 'v' + e.data.versione; if (!S.pannello) disegna(); }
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
    // Giorni registrati con la versione precedente (opzioni del piano) → nuovo diario
    const conv = await convertiArchivio(S.archivio, S.alimenti);
    await caricaTutto();
    if (conv.convertiti) {
      avviso('ok', `Ho portato ${conv.convertiti} ${conv.convertiti === 1 ? 'giorno' : 'giorni'} nel nuovo diario: ogni alimento ora è una voce separata.`, conv.avvisi);
    }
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
    if (S.data === ultimoOggi && !S.pannello) await vaiAlGiorno(oggi());
    ultimoOggi = oggi();
    if (!S.pannello) disegna();
  }
});

// Per i test automatici
window.__diario = { S, giornoMostrato };

avvio();
