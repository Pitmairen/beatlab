import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { readdir, readFile } from 'node:fs/promises';
import { check, launch, serve } from './felles.mjs';

test('sw.js kjenner alle filene appen trenger', async () => {
  const root = new URL('../', import.meta.url), sw = await readFile(new URL('sw.js', root), 'utf8'), html = await readFile(new URL('index.html', root), 'utf8');
  for (const f of await readdir(new URL('sounds/', root))) if (f.endsWith('.js')) assert.ok(sw.includes(`'${f.slice(0, -3)}'`), f);
  for (const [, f] of html.matchAll(/<(?:script src|link [^>]*href)="([^":#]+)"/g)) assert.ok(sw.includes(`'${f}'`), f);
});

test('appen virker uten nett, men henter ny versjon når nettet er der', async t => {
  let server = await serve();
  const browser = await launch(), context = await browser.newContext(), port = server.port, errors = [];
  t.after(async () => { await browser.close(); await server?.stop(); assert.deepEqual(errors, []); });
  const open = async (path = '') => { const p = await context.newPage(); p.on('pageerror', e => errors.push(e.stack)); await p.goto(server?.url ?? `http://127.0.0.1:${port}/${path}`); return p; };

  let page = await open();
  await page.evaluate(() => caches.open('annen-app'));
  await page.waitForFunction(() => $('toast').textContent.includes('uten nett'), null, { timeout: 20000 });
  await page.close();

  server.patches['app.js'] = s => s + '\nwindow.nyVersjon = true;';
  page = await open(); await check(page, () => window.nyVersjon); await page.close();

  await server.stop(); server = null;
  for (const path of ['', 'index.html']) {
    page = await open(path);
    await check(page, async () => {
      await Promise.all([...Object.keys(INSTRUMENTS), ...Object.keys(KITS)].map(x => engine.load(x)));
      return window.nyVersjon && Object.keys(engine.samples).length === [...Object.values(INSTRUMENTS), ...Object.values(KITS)].filter(x => x.sampled).length;
    });
    await page.click('#play'); await page.waitForFunction(() => playing && nextStep > 0);
    await check(page, async () => (await caches.keys()).includes('annen-app')); // andre sider på samme adresse røres ikke
    await page.close();
  }

  // Svært dårlig dekning: noe svarer, men det kommer aldri noe data
  const sockets = [], silent = createServer(s => { sockets.push(s); s.on('error', () => {}); });
  await new Promise(r => silent.listen(port, '127.0.0.1', r));
  const t0 = Date.now(); page = await open();
  assert.ok(Date.now() - t0 < 7000, `brukte ${Date.now() - t0} ms`);
  await check(page, () => !!document.querySelector('.track'));
  sockets.forEach(s => s.destroy()); silent.close();
});

test('en åpen app får tilbud om ny versjon, men ikke mens musikken går', async t => {
  let server = await serve();
  const browser = await launch(), context = await browser.newContext({ viewport: { width: 371, height: 664 } });
  t.after(async () => { await browser.close(); await server?.stop(); });
  const open = async () => { const p = await context.newPage(); await p.goto(server.url); await p.waitForFunction(() => navigator.serviceWorker.controller); return p; };
  const page = await open(), bar = () => page.isVisible('#update');
  await page.waitForFunction(() => $('toast').textContent.includes('uten nett'), null, { timeout: 20000 });
  const ask = async text => { await page.evaluate(() => { $('toast').textContent = ''; $('checkUpdate').click(); }); await page.waitForFunction(x => $('toast').textContent.includes(x), text); };
  await ask('nyeste versjonen'); assert.equal(await bar(), false);

  // Appen har ligget i bakgrunnen mens en ny versjon ble lagt ut
  server.patches['app.js'] = s => s + '\nwindow.nyVersjon = true;';
  await page.evaluate(() => { song.bpm = 133; start(); lastUpdateCheck = 0; document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForFunction(() => updateReady); assert.equal(await bar(), false);
  await page.click('#play'); assert.equal(await bar(), true);
  await check(page, () => document.body.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth);
  await page.click('#updateLater'); await page.click('#play'); await page.click('#play'); assert.equal(await bar(), false); // maser ikke
  await page.evaluate(() => $('checkUpdate').click()); await page.click('#updateNow');
  await page.waitForFunction(() => window.nyVersjon);
  await check(page, () => song.bpm === 133); await page.waitForTimeout(300); assert.equal(await bar(), false);

  // En annen fane henter neste versjon: bare den gamle fanen får beskjed
  server.patches['app.js'] = s => s + '\nwindow.nyVersjon = 2;';
  const other = await open(); await check(other, () => window.nyVersjon === 2);
  await page.waitForFunction(() => updateReady); await other.waitForTimeout(300); await check(other, () => !updateReady);
  await other.close();

  await page.reload(); await server.stop(); server = null;
  await ask('ikke kontakt');
});
