// Archivio sul telefono con IndexedDB (nessuna libreria).
// Stesse funzioni dell'archivio in memoria: vedi il contratto in archivio-memoria.js.

const NOME_DB = 'diario-alimentare';
const VERSIONE_DB = 2;

/** Trasforma una richiesta IndexedDB in una Promise. */
const promessa = (req) => new Promise((ok, ko) => {
  req.onsuccess = () => ok(req.result);
  req.onerror = () => ko(req.error);
});

function apriDb() {
  return new Promise((ok, ko) => {
    const req = indexedDB.open(NOME_DB, VERSIONE_DB);
    req.onupgradeneeded = () => {
      const db = req.result;
      // Versione 1: le tre "tabelle"
      if (!db.objectStoreNames.contains('giorni')) db.createObjectStore('giorni', { keyPath: 'data' });
      if (!db.objectStoreNames.contains('piani')) db.createObjectStore('piani', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('impostazioni')) db.createObjectStore('impostazioni');
      // Versione 2: alimenti personali e pasti salvati
      if (!db.objectStoreNames.contains('alimenti')) db.createObjectStore('alimenti', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('pastiSalvati')) db.createObjectStore('pastiSalvati', { keyPath: 'id' });
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => ko(req.error);
    req.onblocked = () => ko(new Error('Archivio bloccato: chiudi le altre finestre dell\'app e riprova.'));
  });
}

export async function creaArchivioIndexedDB() {
  const db = await apriDb();

  /** Esegue fn(store) in una transazione e aspetta che la transazione sia completata. */
  const usa = (nome, modo, fn) => new Promise((ok, ko) => {
    const tx = db.transaction(nome, modo);
    let risultato;
    Promise.resolve(fn(tx.objectStore(nome))).then((r) => { risultato = r; }, ko);
    tx.oncomplete = () => ok(risultato);
    tx.onerror = () => ko(tx.error);
    tx.onabort = () => ko(tx.error || new Error('Operazione annullata'));
  });

  return {
    tipo: 'indexeddb',
    leggiGiorno: (data) => usa('giorni', 'readonly', (s) => promessa(s.get(data))).then((g) => g ?? null),
    salvaGiorno: (g) => usa('giorni', 'readwrite', (s) => promessa(s.put(g))).then(() => {}),
    eliminaGiorno: (data) => usa('giorni', 'readwrite', (s) => promessa(s.delete(data))).then(() => {}),
    giorniTra: (dal, al) => usa('giorni', 'readonly', (s) => promessa(s.getAll(IDBKeyRange.bound(dal, al)))),
    tuttiIGiorni: () => usa('giorni', 'readonly', (s) => promessa(s.getAll())),
    leggiPiani: () => usa('piani', 'readonly', (s) => promessa(s.getAll())),
    salvaPiano: (p) => usa('piani', 'readwrite', (s) => promessa(s.put(p))).then(() => {}),
    eliminaPiano: (id) => usa('piani', 'readwrite', (s) => promessa(s.delete(id))).then(() => {}),
    leggiImpostazioni: () => usa('impostazioni', 'readonly', (s) => promessa(s.get('impostazioni'))).then((i) => i ?? {}),
    salvaImpostazioni: (i) => usa('impostazioni', 'readwrite', (s) => promessa(s.put(i, 'impostazioni'))).then(() => {}),
    leggiAlimenti: () => usa('alimenti', 'readonly', (s) => promessa(s.getAll())),
    salvaAlimento: (a) => usa('alimenti', 'readwrite', (s) => promessa(s.put(a))).then(() => {}),
    eliminaAlimento: (id) => usa('alimenti', 'readwrite', (s) => promessa(s.delete(id))).then(() => {}),
    leggiPastiSalvati: () => usa('pastiSalvati', 'readonly', (s) => promessa(s.getAll())),
    salvaPastoSalvato: (p) => usa('pastiSalvati', 'readwrite', (s) => promessa(s.put(p))).then(() => {}),
    eliminaPastoSalvato: (id) => usa('pastiSalvati', 'readwrite', (s) => promessa(s.delete(id))).then(() => {}),
    svuota: async () => {
      for (const nome of ['giorni', 'piani', 'impostazioni', 'alimenti', 'pastiSalvati']) await usa(nome, 'readwrite', (s) => promessa(s.clear()));
    },
  };
}
