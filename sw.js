// Service worker: salva i file dell'app sul telefono così funziona anche senza rete.
// IMPORTANTE: a ogni rilascio aumentare VERSIONE, altrimenti i telefoni tengono i file vecchi.
const VERSIONE = '0.2.0';
const CACHE = 'diario-' + VERSIONE;

// Tutti i file necessari per aprire l'app offline (percorsi relativi: funziona anche in /nome-repo/).
// Un test controlla che qui ci siano tutti i file di js/, css/, data/ e icons/.
const FILE_APP = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/core/backup.js',
  'js/core/calcoli.js',
  'js/core/diario.js',
  'js/core/giorni.js',
  'js/core/schema.js',
  'js/dati/archivio-indexeddb.js',
  'js/dati/archivio-memoria.js',
  'js/ui/comune.js',
  'js/ui/impostazioni.js',
  'js/ui/oggi.js',
  'js/ui/pannello.js',
  'js/ui/settimana.js',
  'js/ui/stato.js',
  'data/alimenti.json',
  'data/piano-esempio.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];

// Sul PC di sviluppo prima la rete (si vedono subito le modifiche), sul telefono prima la copia salvata.
const SVILUPPO = ['localhost', '127.0.0.1'].includes(self.location.hostname);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILE_APP)));
});

self.addEventListener('activate', (event) => {
  // elimina le cache delle versioni precedenti
  event.waitUntil(
    caches.keys()
      .then((nomi) => Promise.all(nomi.filter((n) => n.startsWith('diario-') && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

// La pagina chiede di attivare subito la nuova versione (pulsante "Aggiorna ora")
self.addEventListener('message', (event) => {
  if (event.data === 'attiva-nuova-versione') self.skipWaiting();
  if (event.data === 'versione') event.source.postMessage({ versione: VERSIONE });
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const dallaCache = () => caches.match(req, { ignoreSearch: true });
  // offline e pagina non in cache: mostra comunque l'app
  const ripiego = () => (req.mode === 'navigate' ? caches.match('index.html') : Response.error());

  if (SVILUPPO) {
    event.respondWith(fetch(req).catch(() => dallaCache().then((r) => r || ripiego())));
    return;
  }
  event.respondWith(dallaCache().then((salvata) => salvata || fetch(req).catch(ripiego)));
});
