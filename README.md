# Diario alimentare

Web app (PWA) per iPhone per contare calorie e macro: si aggiungono gli alimenti pasto per pasto e l'app fa i totali della giornata. Se si carica il piano alimentare, sotto ogni pasto compaiono per primi gli alimenti che prevede.

- **I dati restano sul telefono** (IndexedDB). Nessun account, nessun server.
- Funziona **offline** una volta aggiunta alla schermata Home.
- Alimenti personali (dall'etichetta), aggiunte "a occhio", pasti salvati, copia da ieri.
- Ognuno carica **il proprio piano** (facoltativo): nel repository c'è solo un piano di esempio inventato.

## Come si usa su iPhone

1. Apri il link in **Safari**.
2. Tocca **Condividi → Aggiungi alla schermata Home**.
3. Apri l'app dall'icona sulla Home e registra i pasti da lì (i dati di Safari e quelli dell'app installata sono separati).

## Sviluppo

Serve [Node.js](https://nodejs.org) (versione LTS). L'app non ha dipendenze; per i test nel browser: `npm install` e `npx playwright install webkit`.

```bash
npm run serve   # avvia l'app su http://localhost:8080
npm test        # esegue i test
npm run test:e2e  # test nel browser (Playwright, WebKit con profilo iPhone)
```

Si lavora sul ramo `sviluppo`; `main` (pubblicato su GitHub Pages) riceve solo i rilasci.
A ogni rilascio aumentare `VERSIONE` in `sw.js` (e `version` in `package.json`), altrimenti i telefoni continuano a usare i file salvati.

## Privacy

Non committare mai piani reali, PDF o backup: sono esclusi da `.gitignore`.
