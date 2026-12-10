// Flussi principali dell'app, come li farebbe una persona sul telefono.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Mercoledì 9 dicembre 2026, ore 12: giornata "normale" nel piano di esempio
const ADESSO = new Date('2026-12-09T12:00:00+01:00');

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(ADESSO);
  // Niente foglio di condivisione nei test: il backup viene scaricato come file
  await page.addInitScript(() => { delete Navigator.prototype.canShare; delete Navigator.prototype.share; });
});

const kcalMangiate = async (page) => Number(await page.getByTestId('kcal-mangiate').textContent());

async function iniziaConEsempio(page) {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Benvenuto' })).toBeVisible();
  await page.getByRole('button', { name: 'Prova con il piano di esempio' }).click();
  await expect(page.getByTestId('messaggio')).toContainText('caricato e attivo');
  await expect(page.getByTestId('data')).toHaveText('mercoledì 9 dicembre');
}

/** Registra la prima opzione di un pasto (apre il pasto se è chiuso). */
async function scegliPrima(page, idPasto) {
  const pasto = page.getByTestId(`pasto-${idPasto}`);
  const intestazione = pasto.locator('.sh');
  if ((await intestazione.getAttribute('aria-expanded')) !== 'true') await intestazione.click();
  await pasto.locator('.opt').first().click();
  await expect(pasto).toHaveClass(/done/);
}

test('registrare una giornata completa, con pochi tocchi, e ritrovarla dopo la ricarica', async ({ page }) => {
  await iniziaConEsempio(page);
  const pasti = ['colazione', 'spuntino-1', 'spuntino-2', 'pranzo', 'merenda', 'cena'];
  let tocchi = 0;
  for (const p of pasti) {
    const aperto = (await page.getByTestId(`pasto-${p}`).locator('.sh').getAttribute('aria-expanded')) === 'true';
    tocchi += aperto ? 1 : 2;
    await scegliPrima(page, p);
  }
  // criterio del brief: circa un tocco per pasto (al massimo due: apri + scegli)
  expect(tocchi).toBeLessThanOrEqual(pasti.length * 2);

  // lo spuntino 2 uguale allo spuntino 1 fa scattare la regola del piano
  await expect(page.getByRole('status').filter({ hasText: 'Spuntini mattutini diversi' })).toBeVisible();

  // il totale è la somma dei pasti
  const perPasto = await page.locator('.slot .sk').allTextContents();
  const somma = perPasto.filter(Boolean).reduce((s, t) => s + parseInt(t, 10), 0);
  const totale = await kcalMangiate(page);
  expect(Math.abs(totale - somma)).toBeLessThanOrEqual(pasti.length); // arrotondamenti
  expect(totale).toBeGreaterThan(1000);

  await page.reload();
  await expect(page.getByTestId('kcal-mangiate')).toHaveText(String(totale));
  for (const p of pasti) await expect(page.getByTestId(`pasto-${p}`)).toHaveClass(/done/);
});

test('scelte, dettaglio, fuori piano, acqua e allenamento', async ({ page }) => {
  await iniziaConEsempio(page);
  const pranzo = page.getByTestId('pasto-pranzo');
  await pranzo.locator('.sh').click();
  await pranzo.locator('.opt').first().click(); // Legumi, con pasta
  const conPasta = await kcalMangiate(page);
  await pranzo.getByRole('button', { name: /^Pane/ }).click();
  await expect(pranzo.getByRole('button', { name: /^Pane/ })).toHaveClass(/on/);
  expect(await kcalMangiate(page)).not.toBe(conPasta);

  // "da dove vengono questi numeri": alimenti, grammi e fonte
  await pranzo.getByRole('button', { name: 'Da dove vengono questi numeri?' }).click();
  const tabella = pranzo.locator('.dett');
  await expect(tabella).toContainText('Pane / pan bauletto');
  await expect(tabella).toContainText('100 g');
  await expect(tabella).toContainText('Fonte dei valori: Stima provvisoria');

  // pane a pranzo + patate a cena = avviso
  const cena = page.getByTestId('pasto-cena');
  await cena.locator('.sh').click();
  await cena.locator('.opt').nth(2).click(); // carne rossa con patate
  await expect(page.getByRole('status').filter({ hasText: 'Non pane/patate' })).toBeVisible();

  // fuori piano
  const prima = await kcalMangiate(page);
  const form = page.locator('form[data-form=extra]');
  await form.getByLabel('Cosa hai mangiato').fill('Gelato');
  await form.getByLabel('kcal').fill('200');
  await form.getByRole('button', { name: 'Aggiungi' }).click();
  await expect(page.getByTestId('kcal-mangiate')).toHaveText(String(prima + 200));
  await page.getByRole('button', { name: 'Elimina Gelato' }).click();
  await expect(page.getByTestId('kcal-mangiate')).toHaveText(String(prima));

  // acqua
  await page.getByRole('button', { name: 'Bicchiere 3' }).click();
  await expect(page.getByTestId('litri')).toHaveText('0,75 / 2 litri');

  // allenamento: compare il pre-allenamento
  await expect(page.getByTestId('pasto-pre-allenamento')).toHaveCount(0);
  await page.getByRole('switch', { name: 'Mi alleno oggi' }).click();
  await expect(page.getByTestId('pasto-pre-allenamento')).toHaveCount(1);
});

test('cambiare giorno: i giorni sono separati', async ({ page }) => {
  await iniziaConEsempio(page);
  await scegliPrima(page, 'colazione');
  const oggi = await kcalMangiate(page);
  await page.getByRole('button', { name: 'Giorno precedente' }).click();
  await expect(page.getByTestId('data')).toHaveText('martedì 8 dicembre');
  await expect(page.getByTestId('kcal-mangiate')).toHaveText('0');
  await page.getByRole('button', { name: 'Torna a oggi' }).click();
  await expect(page.getByTestId('kcal-mangiate')).toHaveText(String(oggi));
  // giovedì: il piano di esempio propone da solo la giornata "Giovedì"
  await page.getByRole('button', { name: 'Giorno successivo' }).click();
  await expect(page.getByRole('button', { name: 'Giovedì', pressed: true })).toBeVisible();
});

test('backup e ripristino su un altro "telefono"', async ({ page, browser }) => {
  await iniziaConEsempio(page);
  await scegliPrima(page, 'colazione');
  await scegliPrima(page, 'pranzo');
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
  expect(backup.giorni).toHaveLength(1);

  // nuovo contesto = telefono vuoto
  const altro = await browser.newContext({ ...test.info().project.use });
  const p2 = await altro.newPage();
  await p2.clock.setFixedTime(ADESSO);
  await p2.goto('./');
  await expect(p2.getByRole('heading', { name: 'Benvenuto' })).toBeVisible();
  p2.on('dialog', (d) => d.accept());
  await p2.locator('#file-backup').setInputFiles(percorso);
  await expect(p2.getByTestId('messaggio')).toContainText('Backup ripristinato: 1 giorni, 1 piani');
  await expect(p2.getByTestId('kcal-mangiate')).toHaveText(String(totale));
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
  await scegliPrima(page, 'colazione');
  await context.setOffline(false);
});
