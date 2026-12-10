// Controllo di un piano rispetto allo schema (vedi schema/piano.md).
// Non lancia eccezioni: restituisce l'elenco dei problemi, scritti in italiano,
// così l'editor e l'import PDF possono mostrarli all'utente.

export const FORMATO_PIANO = 'diario-piano';
export const VERSIONE_SCHEMA = 1;
export const MOMENTI = ['colazione', 'spuntino', 'pranzo', 'cena', 'dopocena'];
export const TIPI_REGOLA = ['frequenza', 'nonInsieme', 'diversi'];

const eNumero = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
const eTesto = (x) => typeof x === 'string' && x.trim() !== '';

/** Grammatura valida: numero ≥ 0 oppure [min, max] con min ≤ max. */
function grammaturaValida(v) {
  if (eNumero(v)) return true;
  return Array.isArray(v) && v.length === 2 && eNumero(v[0]) && eNumero(v[1]) && v[0] <= v[1];
}

/**
 * @param {object} piano
 * @param {Map<string, object>} indiceAlimenti  alimenti disponibili (database + piano)
 * @returns {{ errori: {dove, messaggio}[], avvisi: {dove, messaggio}[] }}
 *   errori = il piano non si può usare; avvisi = si può usare ma c'è qualcosa da controllare
 */
export function validaPiano(piano, indiceAlimenti = new Map()) {
  const errori = [];
  const avvisi = [];
  const errore = (dove, messaggio) => errori.push({ dove, messaggio });
  const avviso = (dove, messaggio) => avvisi.push({ dove, messaggio });

  if (!piano || typeof piano !== 'object') {
    errore('piano', 'Il file non contiene un piano.');
    return { errori, avvisi };
  }
  if (piano.formato !== FORMATO_PIANO) errore('piano', `Il campo "formato" deve essere "${FORMATO_PIANO}".`);
  if (piano.versione !== VERSIONE_SCHEMA) errore('piano', `Versione dello schema non supportata: ${piano.versione}.`);
  if (!eTesto(piano.id)) errore('piano', 'Manca l\'identificativo del piano ("id").');
  if (!eTesto(piano.nome)) errore('piano', 'Manca il nome del piano.');

  // Obiettivo (facoltativo)
  if (piano.obiettivo != null) {
    const o = piano.obiettivo;
    for (const k of ['kcal', 'p', 'c', 'g']) {
      if (o[k] != null && !eNumero(o[k])) errore('Obiettivo', `Valore non valido per "${k}".`);
    }
  }

  // Alimenti propri del piano (facoltativi)
  for (const [i, a] of (piano.alimenti || []).entries()) {
    const dove = `Alimenti del piano › ${a && a.nome ? a.nome : '#' + (i + 1)}`;
    if (!eTesto(a.id)) errore(dove, 'Manca l\'id dell\'alimento.');
    if (!a.per100 || !['kcal', 'p', 'c', 'g'].every((k) => eNumero(a.per100[k]))) errore(dove, 'Valori per 100 g mancanti o non validi.');
  }

  // Pasti
  const idPasti = new Set();
  const categorieUsate = new Set();
  if (!Array.isArray(piano.pasti) || piano.pasti.length === 0) errore('piano', 'Il piano non ha pasti.');
  for (const [ip, pasto] of (piano.pasti || []).entries()) {
    const nomePasto = pasto && eTesto(pasto.nome) ? pasto.nome : `Pasto #${ip + 1}`;
    if (!eTesto(pasto.id)) errore(nomePasto, 'Manca l\'id del pasto.');
    else if (idPasti.has(pasto.id)) errore(nomePasto, `Id del pasto ripetuto: "${pasto.id}".`);
    idPasti.add(pasto.id);
    if (!eTesto(pasto.nome)) errore(nomePasto, 'Manca il nome del pasto.');
    if (!MOMENTI.includes(pasto.momento)) errore(nomePasto, `Momento non valido: "${pasto.momento}" (ammessi: ${MOMENTI.join(', ')}).`);
    if (pasto.condizione != null && pasto.condizione !== 'allenamento') errore(nomePasto, `Condizione non valida: "${pasto.condizione}".`);
    if (!Array.isArray(pasto.opzioni) || pasto.opzioni.length === 0) {
      errore(nomePasto, 'Il pasto non ha opzioni.');
      continue;
    }

    const idOpzioni = new Set();
    for (const [io, opz] of pasto.opzioni.entries()) {
      const nomeOpz = `${nomePasto} › ${opz && eTesto(opz.nome) ? opz.nome : 'Opzione #' + (io + 1)}`;
      if (!eTesto(opz.id)) errore(nomeOpz, 'Manca l\'id dell\'opzione.');
      else if (idOpzioni.has(opz.id)) errore(nomeOpz, `Id dell'opzione ripetuto: "${opz.id}".`);
      idOpzioni.add(opz.id);
      if (!eTesto(opz.nome)) errore(nomeOpz, 'Manca il nome dell\'opzione.');
      if (opz.libera != null && typeof opz.libera !== 'boolean') errore(nomeOpz, '"libera" deve essere true o false.');
      for (const c of opz.categorie || []) categorieUsate.add(c);
      if (!Array.isArray(opz.parti) || opz.parti.length === 0) {
        errore(nomeOpz, 'L\'opzione non ha parti.');
        continue;
      }

      for (const [ipa, parte] of opz.parti.entries()) {
        const nomeParte = `${nomeOpz} › parte ${ipa + 1}${parte && parte.ruolo ? ' (' + parte.ruolo + ')' : ''}`;
        if (!Array.isArray(parte.scelte) || parte.scelte.length === 0) {
          errore(nomeParte, 'La parte non ha scelte.');
          continue;
        }
        for (const [is, scelta] of parte.scelte.entries()) {
          const nomeScelta = `${nomeParte} › ${scelta && eTesto(scelta.nome) ? scelta.nome : 'scelta ' + (is + 1)}`;
          if (!eTesto(scelta.nome)) errore(nomeScelta, 'Manca il nome della scelta.');
          for (const c of scelta.categorie || []) categorieUsate.add(c);
          if (!Array.isArray(scelta.voci) || scelta.voci.length === 0) {
            errore(nomeScelta, 'La scelta non ha voci.');
            continue;
          }
          for (const voce of scelta.voci) {
            const alimento = indiceAlimenti.get(voce.alimento);
            if (!alimento) {
              errore(nomeScelta, `Alimento "${voce.alimento}" non trovato nel database.`);
              continue;
            }
            const libera = voce.libera || alimento.libera;
            if (voce.grammi !== undefined && !grammaturaValida(voce.grammi)) errore(nomeScelta, `Grammatura non valida per "${alimento.nome}".`);
            if (voce.pezzi !== undefined && !grammaturaValida(voce.pezzi)) errore(nomeScelta, `Numero di pezzi non valido per "${alimento.nome}".`);
            if (voce.grammi === undefined && !libera) {
              if (voce.pezzi === undefined) errore(nomeScelta, `Manca la quantità di "${alimento.nome}".`);
              else if (!alimento.unita) errore(nomeScelta, `"${alimento.nome}" è indicato a pezzi ma l'alimento non ha il peso di un pezzo.`);
            }
          }
        }
      }
    }
  }

  // Giornate
  if (!Array.isArray(piano.giornate) || piano.giornate.length === 0) errore('piano', 'Il piano non ha tipi di giornata.');
  const idGiornate = new Set();
  const giorniAuto = new Map();
  for (const [ig, g] of (piano.giornate || []).entries()) {
    const nomeG = `Giornata ${g && eTesto(g.nome) ? '"' + g.nome + '"' : '#' + (ig + 1)}`;
    if (!eTesto(g.id)) errore(nomeG, 'Manca l\'id della giornata.');
    else if (idGiornate.has(g.id)) errore(nomeG, `Id della giornata ripetuto: "${g.id}".`);
    idGiornate.add(g.id);
    if (!Array.isArray(g.pasti) || g.pasti.length === 0) errore(nomeG, 'La giornata non ha pasti.');
    for (const id of g.pasti || []) if (!idPasti.has(id)) errore(nomeG, `Pasto "${id}" non esiste.`);
    for (const giorno of (g.auto && g.auto.giorni) || []) {
      if (!Number.isInteger(giorno) || giorno < 0 || giorno > 6) errore(nomeG, `Giorno della settimana non valido: ${giorno} (0 = domenica … 6 = sabato).`);
      else if (giorniAuto.has(giorno)) avviso(nomeG, `Il giorno ${giorno} è già assegnato a "${giorniAuto.get(giorno)}".`);
      else giorniAuto.set(giorno, g.nome);
    }
  }
  // Pasti definiti ma mai usati
  const usati = new Set((piano.giornate || []).flatMap((g) => g.pasti || []));
  for (const p of piano.pasti || []) if (p.id && !usati.has(p.id)) avviso(p.nome || p.id, 'Pasto non usato in nessuna giornata.');

  // Regole
  for (const [ir, r] of (piano.regole || []).entries()) {
    const nomeR = `Regola ${r && eTesto(r.nome) ? '"' + r.nome + '"' : '#' + (ir + 1)}`;
    if (!TIPI_REGOLA.includes(r.tipo)) {
      errore(nomeR, `Tipo di regola non valido: "${r.tipo}".`);
      continue;
    }
    if (!eTesto(r.nome)) errore(nomeR, 'Manca il nome della regola.');
    if (r.tipo === 'frequenza') {
      if (!eTesto(r.categoria)) errore(nomeR, 'Manca la categoria.');
      else if (!categorieUsate.has(r.categoria)) avviso(nomeR, `Nessuna scelta del piano ha la categoria "${r.categoria}".`);
      if (r.min == null && r.max == null) errore(nomeR, 'Indicare almeno un minimo o un massimo.');
      if ((r.min != null && !eNumero(r.min)) || (r.max != null && !eNumero(r.max))) errore(nomeR, 'Minimo o massimo non validi.');
      if (r.conta != null && !['volte', 'pezzi'].includes(r.conta)) errore(nomeR, `"conta" deve essere "volte" o "pezzi".`);
    }
    if (r.tipo === 'nonInsieme') {
      if (!Array.isArray(r.gruppi) || r.gruppi.length !== 2) errore(nomeR, 'Servono esattamente due gruppi.');
      for (const gr of r.gruppi || []) {
        if (!MOMENTI.includes(gr.momento)) errore(nomeR, `Momento non valido: "${gr.momento}".`);
        if (!Array.isArray(gr.categorie) || gr.categorie.length === 0) errore(nomeR, 'Ogni gruppo deve avere delle categorie.');
      }
    }
    if (r.tipo === 'diversi') {
      if (!Array.isArray(r.pasti) || r.pasti.length < 2) errore(nomeR, 'Servono almeno due pasti.');
      for (const id of r.pasti || []) if (!idPasti.has(id)) errore(nomeR, `Pasto "${id}" non esiste.`);
    }
  }

  return { errori, avvisi };
}

/** Controllo del file del database alimenti. */
export function validaAlimenti(db) {
  const errori = [];
  if (!db || db.formato !== 'diario-alimenti') errori.push('Il campo "formato" deve essere "diario-alimenti".');
  const ids = new Set();
  for (const a of (db && db.alimenti) || []) {
    const nome = a.nome || a.id || '?';
    if (!eTesto(a.id)) errori.push(`${nome}: manca l'id.`);
    else if (ids.has(a.id)) errori.push(`${nome}: id ripetuto "${a.id}".`);
    ids.add(a.id);
    if (!eTesto(a.nome)) errori.push(`${a.id}: manca il nome.`);
    if (!a.per100 || !['kcal', 'p', 'c', 'g'].every((k) => eNumero(a.per100[k]))) errori.push(`${nome}: valori per 100 g mancanti o non validi.`);
    if (!db.fonti || !db.fonti[a.fonte]) errori.push(`${nome}: fonte "${a.fonte}" non definita.`);
    if (a.unita && (!eTesto(a.unita.nome) || !(a.unita.grammi > 0))) errori.push(`${nome}: unità non valida.`);
  }
  return errori;
}
