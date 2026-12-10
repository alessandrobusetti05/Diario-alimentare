// Schermata "Settimana": kcal giorno per giorno.
import { aggiungiGiorni, dataEstesa, giornoBreve, giornoCompilato, giorniSettimana, oggi, daChiave, nuovoGiorno } from '../core/giorni.js';
import { S, pianoAttivo, riepilogo } from './stato.js';
import { esc, R } from './comune.js';

export async function settimanaHTML() {
  const riferimento = aggiungiGiorni(oggi(), S.settimana * 7);
  const giorni = giorniSettimana(riferimento);
  const salvati = new Map((await S.archivio.giorniTra(giorni[0], giorni[6])).map((g) => [g.data, g]));
  const compilati = [];

  const righe = giorni.map((data) => {
    const g = salvati.get(data);
    const registro = g || nuovoGiorno(data, pianoAttivo());
    const { totale, obiettivo } = riepilogo(registro);
    const pieno = giornoCompilato(g);
    if (pieno) compilati.push(totale.kcal);
    const pct = pieno && obiettivo.macro.kcal ? Math.min(100, (totale.kcal / obiettivo.macro.kcal) * 100) : 0;
    const oltre = pieno && totale.kcal > obiettivo.macro.kcal * 1.05;
    return `<button class="wr${data === oggi() ? ' today' : ''}" data-act="vai-giorno" data-data="${data}" aria-label="${esc(dataEstesa(data))}">
      <span class="wd"><b>${giornoBreve(data)}</b> ${daChiave(data).getDate()}</span>
      <span class="bar"><i class="${oltre ? 'w' : ''}" style="width:${pct}%"></i></span>
      <span class="wk">${pieno ? R(totale.kcal) : '—'}</span></button>`;
  }).join('');

  const media = compilati.length ? compilati.reduce((a, b) => a + b, 0) / compilati.length : 0;
  const titolo = S.settimana === 0 ? 'Questa settimana' : S.settimana === -1 ? 'Settimana scorsa' : `${dataEstesa(giorni[0])} – ${dataEstesa(giorni[6])}`;
  return `
    <div class="top">
      <button class="nb" data-act="settimana-prima" aria-label="Settimana precedente">‹</button>
      <div class="dt"><b>${esc(titolo)}</b><small>${compilati.length ? `Media ${R(media)} kcal su ${compilati.length} ${compilati.length === 1 ? 'giorno' : 'giorni'}` : 'Nessun giorno registrato'}</small></div>
      <button class="nb" data-act="settimana-dopo" aria-label="Settimana successiva">›</button>
    </div>
    <section class="card"><h3>Calorie per giorno</h3>${righe}
      <p class="note">Tocca un giorno per aprirlo. Le frequenze settimanali del piano arriveranno in una prossima versione.</p></section>`;
}
