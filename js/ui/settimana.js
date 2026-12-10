// Schermata "Settimana": kcal giorno per giorno e medie di kcal e macro.
import { aggiungiGiorni, dataEstesa, giornoBreve, giorniSettimana, oggi, daChiave } from '../core/giorni.js';
import { giornoPieno, totali } from '../core/diario.js';
import { S, obiettivo } from './stato.js';
import { esc, R } from './comune.js';

export async function settimanaHTML() {
  const riferimento = aggiungiGiorni(oggi(), S.settimana * 7);
  const giorni = giorniSettimana(riferimento);
  const salvati = new Map((await S.archivio.giorniTra(giorni[0], giorni[6])).map((g) => [g.data, g]));
  const ob = obiettivo().macro;
  const compilati = [];

  const righe = giorni.map((data) => {
    const g = salvati.get(data);
    const pieno = giornoPieno(g);
    const tot = pieno ? totali(g).giorno : null;
    if (tot) compilati.push(tot);
    const pct = tot && ob.kcal ? Math.min(100, (tot.kcal / ob.kcal) * 100) : 0;
    const oltre = tot && ob.kcal && tot.kcal > ob.kcal * 1.05;
    return `<button class="wr${data === oggi() ? ' today' : ''}" data-act="vai-giorno" data-data="${data}" aria-label="${esc(dataEstesa(data))}">
      <span class="wd"><b>${giornoBreve(data)}</b> ${daChiave(data).getDate()}</span>
      <span class="bar"><i class="${oltre ? 'w' : ''}" style="width:${pct}%"></i></span>
      <span class="wk">${tot ? R(tot.kcal) : '—'}</span></button>`;
  }).join('');

  const media = (k) => compilati.reduce((s, t) => s + t[k], 0) / (compilati.length || 1);
  const titolo = S.settimana === 0 ? 'Questa settimana' : S.settimana === -1 ? 'Settimana scorsa' : `${dataEstesa(giorni[0])} – ${dataEstesa(giorni[6])}`;
  const medie = compilati.length ? `<section class="card"><h3>Media giornaliera <small>${compilati.length} ${compilati.length === 1 ? 'giorno' : 'giorni'}</small></h3>
      <div class="macs medie">
        <div><div class="ml">kcal</div><div class="mv"><b>${R(media('kcal'))}</b>${ob.kcal ? ` / ${R(ob.kcal)}` : ''}</div></div>
        <div><div class="ml">Proteine</div><div class="mv"><b>${R(media('p'))}</b>${ob.p ? ` / ${R(ob.p)}` : ''} g</div></div>
        <div><div class="ml">Carboidrati</div><div class="mv"><b>${R(media('c'))}</b>${ob.c ? ` / ${R(ob.c)}` : ''} g</div></div>
        <div><div class="ml">Grassi</div><div class="mv"><b>${R(media('g'))}</b>${ob.g ? ` / ${R(ob.g)}` : ''} g</div></div>
      </div><p class="note">Contano solo i giorni in cui hai registrato qualcosa.</p></section>` : '';
  return `
    <div class="top">
      <button class="nb" data-act="settimana-prima" aria-label="Settimana precedente">‹</button>
      <div class="dt"><b>${esc(titolo)}</b><small>${compilati.length ? `Media ${R(media('kcal'))} kcal` : 'Nessun giorno registrato'}</small></div>
      <button class="nb" data-act="settimana-dopo" aria-label="Settimana successiva">›</button>
    </div>
    ${medie}
    <section class="card"><h3>Calorie per giorno</h3>${righe}<p class="note">Tocca un giorno per aprirlo.</p></section>`;
}
