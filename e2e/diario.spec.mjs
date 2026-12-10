// Flussi principali dell'app, come li farebbe una persona sul telefono.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Mercoledì 9 dicembre 2026, ore 12
const ADESSO = new Date('2026-12-09T12:00:00+01:00');

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(ADESSO);
  // Niente foglio di condivisione nei test: il backup viene scaricato come file
  await page.addInitScript(() => { delete Navigator.prototype.canShare; delete Navigator.prototype.share; });
});

const kcalMangiate = async (page) => Number(await page.getByTestId('kcal-mangiate').textContent());
const sezione = (page, id) => page.getByTestId(`pasto-${id}`);

async function iniziaConEsempio(page) {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Benvenuto' })).toBeVisible();
  await page.getByRole('button', { name: 'Prova con il piano di esempio' }).click();
  await expect(page.getByTestId('messaggio')).toContainText('caricato e attivo');
  await expect(page.getByTestId('data')).toHaveText('mercoledì 9 dicembre');
}

/** Apre il "+" di una sezione. */
const apriAggiungi = (page, nome) => page.getByRole('button', { name: `Aggiungi a ${nome}` }).click();

/** Dal pannello aperto: sceglie un alimento dall'elenco, scrive la quantità (se data) e aggiunge. */
async function aggiungiAlimento(page, nome, quantita) {
  await page.locator('.ris', { hasText: nome }).first().click();
  if (quantita !== undefined) await page.locator('#valore').fill(String(quantita));
  await page.getByRole('button', { name: 'Aggiungi', exact: true }).click();
  await expect(page.locator('.pannello')).toHaveCount(0);
}

test('registrare alimenti separati dal piano e a occhio, e ritrovarli dopo la ricarica', async ({ page }) => {
  await iniziaConEsempio(page);
  await expect(page.getByTestId('kcal-mangiate')).toHaveText('0');

  // Colazione: gli alimenti del piano sono separati, ognuno con la sua quantità
  await apriAggiungi(page, 'Colazione');
  const piano = page.locator('.ris');
  await expect(piano.nth(0)).toContainText('Latte parzialmente scremato');
  await expect(piano.nth(1)).toContainText('Biscotti secchi');
  await page.locator('.ris', { hasText: 'Latte parzialmente scremato' }).click();
  await page.locator('#valore').fill('250');
  await expect(page.getByTestId('anteprima-kcal')).toHaveText('115'); // 46 kcal/100 g × 250 g
  await page.getByRole('button', { name: 'Aggiungi', exact: true }).click();

  await apriAggiungi(page, 'Colazione');
  await aggiungiAlimento(page, 'Biscotti secchi'); // 45 g proposti dal piano → 189 kcal
  await expect(sezione(page, 'colazione').locator('.voce')).toHaveCount(2);
  await expect(page.getByTestId('kcal-mangiate')).toHaveText('304');

  // Pranzo a occhio
  await apriAggiungi(page, 'Pranzo');
  await page.getByRole('button', { name: 'A occhio' }).click();
  await page.locator('[name=nome]').fill('Toast al bar');
  await page.locator('[name=kcal]').fill('350');
  await page.locator('[name=p]').fill('15');
  await page.getByRole('button', { name: 'Aggiungi', exact: true }).click();
  await expect(sezione(page, 'pranzo')).toContainText('Toast al bar');
  await expect(sezione(page, 'pranzo')).toContainText('a occhio');
  const totale = await kcalMangiate(page);
  expect(totale).toBe(654);

  // Acqua
  await page.getByRole('button', { name: 'Bicchiere 3' }).click();
  await expect(page.getByTestId('litri')).toHaveText('0,75 / 2 litri');

  await page.reload();
  await expect(page.getByTestId('kcal-mangiate')).toHaveText(String(totale));
  await expect(sezione(page, 'colazione').locator('.voce')).toHaveCount(2);
  await expect(page.getByTestId('litri')).toHaveText('0,75 / 2 litri');
});

test('nuovo alimento dall\'etichetta, con porzione, ricerca e preferito', async ({ page }) => {
  await iniziaConEsempio(page);
  await apriAggiungi(page, 'Spuntino mattina');
  await page.locator('#cerca').fill('skyr fage');
  await expect(page.locator('#risultati')).toContainText('Nessun alimento trovato');
  await page.getByRole('button', { name: /Crea "skyr fage"/ }).click();

  await page.locator('[name=nome]').fill('Skyr bianco');
  await page.locator('[name=marca]').fill('Fage');
  await page.locator('[name=kcal]').fill('63');
  await page.locator('[name=p]').fill('11');
  await page.locator('[name=c]').fill('4');
  await page.locator('[name=g]').fill('0,2');
  await page.locator('[name=unita]').fill('vasetto');
  await page.locator('[name=unitaGrammi]').fill('150');
  await page.getByRole('button', { name: 'Salva alimento' }).click();

  // si passa subito alla quantità: 1 vasetto proposto
  await expect(page.getByRole('button', { name: /vasetti/, pressed: true })).toBeVisible();
  await page.locator('#valore').fill('2');
  await expect(page.getByTestId('anteprima-kcal')).toHaveText('189'); // 63 × 300 g / 100
  await page.getByRole('button', { name: '☆ Preferito' }).click();
  await expect(page.getByRole('button', { name: '★ Preferito' })).toBeVisible();
  await page.getByRole('button', { name: 'Aggiungi', exact: true }).click();
  await expect(sezione(page, 'spuntino-mattina')).toContainText('2 vasetti (300 g)');

  // la ricerca lo ritrova (anche per marca), e compare tra i preferiti
  await apriAggiungi(page, 'Spuntino pomeriggio');
  await page.locator('#cerca').fill('FAGE');
  await expect(page.locator('.ris')).toHaveCount(1);
  await expect(page.locator('.ris')).toContainText('★ Skyr bianco');
  await page.getByRole('button', { name: 'Indietro' }).click();

  await page.getByRole('button', { name: 'Impostazioni' }).click();
  await expect(page.locator('.card', { hasText: 'I miei alimenti' })).toContainText('Skyr bianco');
});

test('correggere i valori di una voce e poi eliminarla', async ({ page }) => {
  await iniziaConEsempio(page);
  await apriAggiungi(page, 'Colazione');
  await aggiungiAlimento(page, 'Latte parzialmente scremato', 200);
  await expect(page.getByTestId('kcal-mangiate')).toHaveText('92');

  await sezione(page, 'colazione').locator('.voce').click();
  await page.getByRole('button', { name: 'Correggi valori' }).click();
  await page.locator('[name=marca]').fill('Granarolo');
  await page.locator('[name=kcal]').fill('50');
  await page.getByRole('button', { name: 'Salva alimento' }).click();
  await expect(page.locator('.pannello')).toContainText('Granarolo');
  await page.getByRole('button', { name: 'Indietro' }).click();
  await expect(page.getByTestId('kcal-mangiate')).toHaveText('100'); // la voce usa i nuovi valori
  await expect(sezione(page, 'colazione')).toContainText('Granarolo');

  // da adesso il latte del piano è quello corretto
  await apriAggiungi(page, 'Spuntino pomeriggio');
  await page.locator('#cerca').fill('latte');
  await expect(page.locator('.ris').first()).toContainText('Granarolo');
  await page.getByRole('button', { name: 'Indietro' }).click();

  await sezione(page, 'colazione').locator('.voce').click();
  await page.getByRole('button', { name: 'Elimina dal diario' }).click();
  await expect(sezione(page, 'colazione').locator('.voce')).toHaveCount(0);
  await expect(page.getByTestId('kcal-mangiate')).toHaveText('0');
});

test('pasti salvati e copia da ieri', async ({ page }) => {
  await iniziaConEsempio(page);
  await apriAggiungi(page, 'Colazione');
  await aggiungiAlimento(page, 'Latte parzialmente scremato', 200);
  await apriAggiungi(page, 'Colazione');
  await aggiungiAlimento(page, 'Biscotti secchi', 40);
  const colazione = await kcalMangiate(page);

  await sezione(page, 'colazione').getByRole('button', { name: 'Salva come pasto' }).click();
  await page.getByLabel('Nome del pasto salvato').fill('Colazione solita');
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  await expect(page.getByTestId('messaggio')).toContainText('Pasto "Colazione solita" salvato');

  // giorno dopo: copia da ieri
  await page.getByRole('button', { name: 'Giorno successivo' }).click();
  await expect(page.getByTestId('data')).toHaveText('giovedì 10 dicembre');
  await sezione(page, 'colazione').getByRole('button', { name: /Copia da ieri/ }).click();
  await expect(page.getByTestId('kcal-mangiate')).toHaveText(String(colazione));

  // e il pasto salvato si aggiunge con un tocco anche in un'altra sezione
  await apriAggiungi(page, 'Dopocena');
  await page.locator('.ris', { hasText: 'Colazione solita' }).click();
  await expect(page.getByTestId('messaggio')).toContainText('aggiunto a Dopocena');
  await expect(page.getByTestId('kcal-mangiate')).toHaveText(String(colazione * 2));

  // il giorno prima non è cambiato
  await page.getByRole('button', { name: 'Giorno precedente' }).click();
  await expect(page.getByTestId('kcal-mangiate')).toHaveText(String(colazione));
});

test('iniziare senza piano e impostare l\'obiettivo', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Inizia' }).click();
  await page.getByRole('button', { name: 'Imposta un obiettivo' }).click();
  const ob = page.locator('form[data-form=obiettivo]');
  await ob.locator('[name=kcal]').fill('2200');
  await ob.locator('[name=p]').fill('130');
  await ob.getByRole('button', { name: 'Salva obiettivo' }).click();
  await expect(page.getByTestId('messaggio')).toContainText('Obiettivo salvato');
  await page.getByRole('button', { name: 'Oggi' }).click();

  // senza piano niente suggerimenti, ma si cerca nel database di base
  await apriAggiungi(page, 'Pranzo');
  await expect(page.locator('#risultati')).toContainText('Cerca un alimento');
  await page.locator('#cerca').fill('pasta');
  await aggiungiAlimento(page, 'Pasta', 80);
  const kcal = await kcalMangiate(page);
  expect(kcal).toBeGreaterThan(0);
  await expect(page.getByTestId('kcal-rimaste')).toHaveText(String(2200 - kcal));
});

test('i giorni registrati con la versione precedente passano al nuovo diario', async ({ page }) => {
  // Archivio come lo lasciava la versione 0.1.0: database v1, piano e un giorno con le opzioni
  const piano = JSON.parse(readFileSync('data/piano-esempio.json', 'utf8'));
  await page.goto('./manifest.webmanifest');
  await page.evaluate(async (piano) => {
    const db = await new Promise((ok, ko) => {
      const req = indexedDB.open('diario-alimentare', 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('giorni', { keyPath: 'data' });
        req.result.createObjectStore('piani', { keyPath: 'id' });
        req.result.createObjectStore('impostazioni');
      };
      req.onsuccess = () => ok(req.result);
      req.onerror = () => ko(req.error);
    });
    const tx = db.transaction(['giorni', 'piani', 'impostazioni'], 'readwrite');
    tx.objectStore('piani').put(piano);
    tx.objectStore('impostazioni').put({ pianoAttivo: piano.id }, 'impostazioni');
    tx.objectStore('giorni').put({
      data: '2026-12-09', piano: piano.id, giornata: 'normale', allenamento: false,
      pasti: { colazione: { opzione: 'A', scelte: [0, 0, 0] } },
      extra: [{ id: 'x1', nome: 'Gelato', kcal: 200, p: 3, c: 25, g: 9 }], acqua: 4,
    });
    await new Promise((ok) => { tx.oncomplete = ok; });
    db.close();
  }, piano);

  await page.goto('./');
  await expect(page.getByTestId('messaggio')).toContainText('Ho portato 1 giorno nel nuovo diario');
  const voci = sezione(page, 'colazione').locator('.voce');
  await expect(voci).toHaveCount(3);
  await expect(voci.nth(0)).toContainText('Latte parzialmente scremato');
  await expect(voci.nth(1)).toContainText('Biscotti secchi');
  await expect(voci.nth(2)).toContainText('Banana');
  await expect(sezione(page, 'altro')).toContainText('Gelato');
  await expect(page.getByTestId('kcal-mangiate')).toHaveText('589'); // latte 92 + biscotti 189 + banana 108 + gelato 200
  await expect(page.getByTestId('litri')).toHaveText('1 / 2 litri');
});

test('backup e ripristino su un altro "telefono"', async ({ page, browser }) => {
  await iniziaConEsempio(page);
  await apriAggiungi(page, 'Colazione');
  await page.getByRole('button', { name: 'Nuovo alimento' }).click();
  await page.locator('[name=nome]').fill('Pane di casa');
  await page.locator('[name=kcal]').fill('260');
  await page.getByRole('button', { name: 'Salva alimento' }).click();
  await page.locator('#valore').fill('60');
  await page.getByRole('button', { name: 'Aggiungi', exact: true }).click();
  const totale = await kcalMangiate(page);

  await page.getByRole('button', { name: 'Impostazioni' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Salva backup' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('diario-backup-2026-12-09.json');
  const percorso = await download.path();
  const backup = JSON.parse(readFileSync(percorso, 'utf8'));
  expect(backup.formato).toBe('diario-backup');
  expect(backup.versione).toBe(2);
  expect(backup.giorni).toHaveLength(1);
  expect(backup.alimenti.map((a) => a.nome)).toEqual(['Pane di casa']);

  // nuovo contesto = telefono vuoto
  const altro = await browser.newContext({ ...test.info().project.use });
  const p2 = await altro.newPage();
  await p2.clock.setFixedTime(ADESSO);
  await p2.goto('./');
  await expect(p2.getByRole('heading', { name: 'Benvenuto' })).toBeVisible();
  p2.on('dialog', (d) => d.accept());
  await p2.locator('#file-backup').setInputFiles(percorso);
  await expect(p2.getByTestId('messaggio')).toContainText('Backup ripristinato: 1 giorni, 1 piani, 1 alimenti');
  await expect(p2.getByTestId('kcal-mangiate')).toHaveText(String(totale));
  await expect(sezione(p2, 'colazione')).toContainText('Pane di casa');
  await altro.close();
});

test('un piano con errori viene rifiutato e spiegato', async ({ page }) => {
  await page.goto('./');
  const piano = JSON.parse(readFileSync('data/piano-esempio.json', 'utf8'));
  piano.pasti[0].opzioni[0].parti[0].scelte[0].voci[0].alimento = 'latte-di-drago';
  await page.locator('#file-piano').setInputFiles({ name: 'piano.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(piano)) });
  const msg = page.getByTestId('messaggio');
  await expect(msg).toContainText('Il piano non è stato caricato: 1 problema');
  await expect(msg).toContainText('Alimento "latte-di-drago" non trovato');
  await expect(page.getByRole('heading', { name: 'Benvenuto' })).toBeVisible();

  await page.locator('#file-piano').setInputFiles({ name: 'rotto.json', mimeType: 'application/json', buffer: Buffer.from('{ non è json') });
  await expect(msg).toContainText('non è un file JSON valido');
});

test('funziona senza rete dopo la prima apertura', async ({ page, context }) => {
  // Il WebKit di Playwright per Windows non è il vero Safari: ricaricando offline con un
  // service worker attivo va in "internal error". Su Mac/Linux il test gira normalmente.
  test.skip(process.platform === 'win32', 'WebKit su Windows non supporta il ricaricamento offline');
  await iniziaConEsempio(page);
  const haSw = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return false;
    await navigator.serviceWorker.ready;
    return true;
  });
  test.skip(!haSw, 'service worker non disponibile in questo browser di test');
  await page.reload(); // ora la pagina è controllata dal service worker
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('data')).toHaveText('mercoledì 9 dicembre');
  await apriAggiungi(page, 'Colazione');
  await aggiungiAlimento(page, 'Latte parzialmente scremato');
  await context.setOffline(false);
});
