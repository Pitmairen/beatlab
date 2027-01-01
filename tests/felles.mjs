// Felles for alle testene: en liten filserver, nettleseren og et simulert MIDI-keyboard
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

// patches: { 'app.js': tekst => ny tekst } gjør det mulig å late som en fil er endret
export async function serve(port = 0) {
  const patches = {};
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
    try {
      let body = await readFile(join(ROOT, path));
      if (patches[path]) body = patches[path](body.toString());
      res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(r => server.listen(port, '127.0.0.1', r));
  return {
    patches, port: server.address().port, url: `http://127.0.0.1:${server.address().port}/`,
    stop: () => new Promise(r => { server.close(r); server.closeAllConnections(); }),
  };
}

export const launch = () => chromium.launch({
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
  headless: !process.env.VIS,
  args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
});

export const PC = [1280, 800], MOBIL = [371, 664];

// Kalles én gang øverst i hver testfil. open() gir en ny, tom app, og feiler testen hvis siden kaster feil
export function setup() {
  let browser, server;
  before(async () => { [browser, server] = await Promise.all([launch(), serve()]); });
  after(async () => { await browser?.close(); await server?.stop(); });
  return async function open(t, [width, height] = PC, { hash = '', init } = {}) {
    const touch = width < 1000;
    const context = await browser.newContext({
      viewport: { width, height }, isMobile: touch, hasTouch: touch, serviceWorkers: 'block',
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.stack));
    t.after(async () => { await context.close(); assert.deepEqual(errors, [], 'feil på siden'); });
    await page.addInitScript(() => {
      const input = { id: 'x', name: 'Testkeyboard', state: 'connected' };
      // send(status, data1, data2), f.eks. send(0x90, 60, 100) for å slå an C4
      window.send = (...data) => input.onmidimessage({ data, target: input, timeStamp: performance.now() });
      Object.defineProperty(navigator, 'requestMIDIAccess', { value: async () => ({ inputs: new Map([['x', input]]) }) });
    });
    if (init) await page.addInitScript(init);
    await page.goto(server.url + hash);
    return page;
  };
}

// Trykk slik en bruker ville gjort: finger på små skjermer, mus på store
export const press = (page, selector) => page.viewportSize().width < 1000 ? page.tap(selector) : page.click(selector);
export const track = (page, n) => press(page, `.track:nth-child(${n + 1}) .pick`);
export async function menu(page, selector) {
  if (await page.isVisible('#menuBtn')) await press(page, '#menuBtn');
  await press(page, selector);
}
export const check = async (page, fn, arg) => assert.ok(await page.evaluate(fn, arg), fn.toString());
export const songJson = page => page.evaluate(() => JSON.stringify(song, clean));
