# Diario alimentare — istruzioni per Claude Code

## Cos'è
Web app (PWA) per iPhone per **contare calorie e macro**: si aggiungono gli alimenti, separati, sotto ogni pasto (colazione, spuntini, pranzo, cena…) e l'app fa i totali della giornata. Il piano della nutrizionista serve solo per i **suggerimenti** (i suoi alimenti compaiono per primi sotto ogni pasto). Deve poter essere condivisa con altre persone tramite un link.

**Cambio di rotta (dicembre 2026, v0.2.0):** il modello "spunta le opzioni del piano" della v0.1.0 è stato sostituito dal conta macro. Riferimento d'uso: le app conta-calorie tipo YAZIO, prendendo solo le idee generali (mai grafica, testi o dati), personalizzato sulla dieta dell'utente, gratuito e senza cose inutili.

## Documenti da leggere prima di iniziare
- `docs/brief-claude-code.md`: obiettivi, requisiti, architettura, modello dati, criteri di accettazione.
- `docs/decisioni-utente.md`: decisioni dell'utente. **Se c'è conflitto con il brief, vale questo.**
- `docs/prototype/`: prototipo funzionante (data.js, ui.js, head.html) da cui partire per la logica di calcolo.
- `docs/piano-alimentare-2026-09.txt`: piano attuale.
- `docs/corpus-piani/`: 18 piani storici, usati come test per l'import PDF.

## Decisioni fisse
- Dispositivo: iPhone, Safari iOS e PWA aggiunta alla Home. Interfaccia mobile-first.
- Dati solo locali sul telefono (IndexedDB), nessun account, nessun backend. Il livello dati passa da un adapter, così in futuro si può aggiungere la sincronizzazione.
- Obbligatori: export/import JSON e backup facile. Chiedere `navigator.storage.persist()`.
- Quantità flessibili: grammi, porzioni, stima a occhio. Ogni voce è "pesata" o "stimata".
- (Rimandato) Import del piano da PDF con pdf.js in locale, parser su misura per il formato della nutrizionista (tutti gli utenti previsti seguono la stessa). Nel codice non scrivere mai nome, telefono o email della nutrizionista: intestazioni e piè di pagina si riconoscono con schemi generici. Le righe non riconosciute vanno segnalate, mai ignorate. Revisione nell'editor del piano.
- Lo schema JSON del piano, il registro del giorno (voci), gli alimenti personali e il backup sono descritti in `schema/piano.md`. Piano controllato da `js/core/schema.js`, calcoli sul piano in `js/core/calcoli.js`, diario (voci, totali, suggerimenti, conversione dalla v1) in `js/core/diario.js`: funzioni pure, testabili con Node.
- Ogni voce del diario copia i valori per 100 g dell'alimento: correggere un alimento non cambia i giorni passati. "Correggi valori" su un alimento di base crea un alimento personale con `sostituisce`.
- Valori nutrizionali: alimenti personali (dall'etichetta), scanner e ricerca su Open Food Facts (Rilascio 2), voce "a occhio".
- Il piano reale si genera in `privato/` (ignorata da Git) con `node privato/genera-piano-2026-09.mjs`. Il test `tests/prototipo.test.mjs` lo confronta con il prototipo e viene saltato se i file privati mancano.
- Scanner codici a barre con libreria JS (su iOS Safari non esiste BarcodeDetector), dati da Open Food Facts: inviare solo il codice o il testo cercato.
- Notifiche: rimandate, non implementarle.
- Hosting: GitHub Pages.

## Rilasci
- **Rilascio 1 — v0.2.0 "Conta macro"** (fatto): anello kcal e barre macro, sezioni con "+", suggerimenti dal piano, recenti, preferiti, alimenti personali, a occhio, pasti salvati, copia da ieri, obiettivo, conversione dei giorni v1.
- **Rilascio 2 — v0.3.0 "Scanner e ricerca"**: scanner codice a barre e ricerca per nome su Open Food Facts; ricette (ingredienti e porzioni).
- **Rilascio 3 — v0.4.0 "Andamento"**: peso (e composizione corporea ai check), grafici del peso e medie settimanali.
- Rimandati: import PDF, editor del piano, statistiche di aderenza, lista della spesa, pianificazione della settimana. Non per ora: notifiche.

## Regole
- **Privacy:** il repository sarà pubblico. Non committare mai piani reali, PDF o dati personali. `docs/corpus-piani/` e qualsiasi piano reale stanno in `.gitignore`. Nel repository va solo un piano di esempio inventato.
- Lavorare per fasi piccole sul ramo `sviluppo` (commit e invio del ramo non toccano il sito). `main` = GitHub Pages: ci si unisce `sviluppo` solo a fine rilascio, con l'ok dell'utente, così il telefono riceve pochi aggiornamenti. Prima del rilascio spiegare come provarlo sul telefono.
- Prima di scrivere codice nuovo, proporre un piano e aspettare l'ok.
- Verificare con test: `npm test` (Node) e `npm run test:e2e` (Playwright, WebKit con profilo iPhone; su Windows il test offline viene saltato). Se si riprende l'import PDF, il parser deve girare su tutti i piani del corpus e riportare le righe non riconosciute.
- Niente librerie pesanti senza motivo. Preferire codice semplice e leggibile.
- Rispondere all'utente in italiano, con spiegazioni semplici: sta imparando a usare Claude Code.
- Strumenti: Node.js e Git sono installati in `C:\Program Files\nodejs` e `C:\Program Files\Git\cmd` (se non sono nel PATH della shell, aggiungerli). Test: `npm test`. Server locale: `npm run serve` (porta 8080).
- A ogni rilascio aumentare `VERSIONE` in `sw.js` e `version` in `package.json` (un test controlla che coincidano).

## Da chiarire con la nutrizionista (non bloccante)
Kcal e macro obiettivo, lista delle verdure consentite, eventuale piano in digitale. Nel frattempo "verdura consentita" = voce libera a 0 kcal, con lista modificabile.
