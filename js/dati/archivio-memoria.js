// Archivio in memoria: stesse funzioni dell'archivio IndexedDB, usato nei test.
//
// CONTRATTO DI OGNI ARCHIVIO (adattatore) — tutte le funzioni restituiscono una Promise:
//   leggiGiorno(data)            → registro o null
//   salvaGiorno(registro)        → salva (chiave: registro.data)
//   eliminaGiorno(data)
//   giorniTra(dal, al)           → registri con dal ≤ data ≤ al, in ordine di data
//   tuttiIGiorni()               → tutti i registri, in ordine di data
//   leggiPiani()                 → tutti i piani
//   salvaPiano(piano)            → salva (chiave: piano.id)
//   eliminaPiano(id)
//   leggiImpostazioni()          → oggetto (vuoto se mai salvate)
//   salvaImpostazioni(oggetto)
//   leggiAlimenti()              → alimenti personali ("i miei alimenti")
//   salvaAlimento(alimento)      → salva (chiave: alimento.id)
//   eliminaAlimento(id)
//   leggiPastiSalvati()          → pasti salvati
//   salvaPastoSalvato(pasto)     → salva (chiave: pasto.id)
//   eliminaPastoSalvato(id)
//   svuota()                     → cancella tutto (usato dal ripristino "sostituisci")
// Una futura sincronizzazione sarà un altro adattatore con le stesse funzioni.

const copia = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));

export function creaArchivioMemoria() {
  const giorni = new Map();
  const piani = new Map();
  const alimenti = new Map();
  const pastiSalvati = new Map();
  let impostazioni = {};

  return {
    tipo: 'memoria',
    async leggiGiorno(data) { return copia(giorni.get(data)) ?? null; },
    async salvaGiorno(g) { giorni.set(g.data, copia(g)); },
    async eliminaGiorno(data) { giorni.delete(data); },
    async giorniTra(dal, al) {
      return [...giorni.values()].filter((g) => g.data >= dal && g.data <= al).sort((a, b) => a.data.localeCompare(b.data)).map(copia);
    },
    async tuttiIGiorni() { return [...giorni.values()].sort((a, b) => a.data.localeCompare(b.data)).map(copia); },
    async leggiPiani() { return [...piani.values()].map(copia); },
    async salvaPiano(p) { piani.set(p.id, copia(p)); },
    async eliminaPiano(id) { piani.delete(id); },
    async leggiImpostazioni() { return copia(impostazioni); },
    async salvaImpostazioni(i) { impostazioni = copia(i); },
    async leggiAlimenti() { return [...alimenti.values()].map(copia); },
    async salvaAlimento(a) { alimenti.set(a.id, copia(a)); },
    async eliminaAlimento(id) { alimenti.delete(id); },
    async leggiPastiSalvati() { return [...pastiSalvati.values()].map(copia); },
    async salvaPastoSalvato(p) { pastiSalvati.set(p.id, copia(p)); },
    async eliminaPastoSalvato(id) { pastiSalvati.delete(id); },
    async svuota() { giorni.clear(); piani.clear(); alimenti.clear(); pastiSalvati.clear(); impostazioni = {}; },
  };
}
