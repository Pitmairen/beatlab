import test from 'node:test';
import assert from 'node:assert/strict';
import { check, MOBIL, press, setup, track } from './felles.mjs';

const open = setup();
const withMidi = async (t, size) => { const page = await open(t, size); await page.evaluate(() => connectMidi()); return page; };
// Skrur på en knott: mange små steg, slik en ekte knott sender
const turn = (page, cc, from, to) => page.evaluate(([cc, from, to]) => { for (let v = from; v <= to; v++) send(0xb0, cc, v); }, [cc, from, to]);

test('en tone litt utenfor takten rettes opp og spilles i neste runde', async t => {
  const page = await withMidi(t);
  await track(page, 3); await press(page, '#play'); await press(page, '#rec');
  await page.evaluate(() => new Promise(done => {
    const timer = setInterval(() => {
      const pos = mod(positionNow(), 32);
      if (pos < 3.65 || pos > 4.3) return;
      clearInterval(timer); send(0x90, 72, 90);
      setTimeout(() => { send(0x80, 72, 0); done(); }, stepDur * 3000);
    }, 3);
  }));
  const note = await page.evaluate(() => song.tracks[3].notes.map(n => ({ step: startStep(n), d: n.d, n: n.n })));
  assert.equal(note.length, 1); assert.equal(note[0].step, 4); assert.equal(note[0].n, 72);
  assert.ok(Math.abs(note[0].d - 3) < .6, `lengde ${note[0].d}`);
  await page.evaluate(() => { const o = engine.note.bind(engine); window.calls = 0; engine.note = (...a) => { calls++; return o(...a); }; });
  await page.waitForFunction(() => calls === 1, null, { timeout: 8000 });
  await press(page, '#rec'); await press(page, '#undo');
  await check(page, () => song.tracks[3].notes.length === 0);
});

test('det man spilte inn, høres fra første runde etter stopp og start', async t => {
  const page = await withMidi(t);
  await page.evaluate(() => { setBpm(200); song.bars = 1; renderAll(); selectTrack(3); start(); });
  await press(page, '#rec');
  await page.waitForFunction(() => positionNow() > 34);
  await page.evaluate(() => send(0x90, 60, 90)); await page.waitForTimeout(150); await page.evaluate(() => send(0x80, 60, 0));
  await page.evaluate(() => { stop(); const o = engine.note.bind(engine); window.hits = []; engine.note = (...a) => { hits.push((a[4] - origin) / stepDur); return o(...a); }; start(); });
  await page.waitForFunction(() => hits.length > 0);
  await check(page, () => hits[0] < 16);
});

test('opptak fra stopp teller ned, og kan avbrytes', async t => {
  const page = await open(t, MOBIL);
  await press(page, '#rec'); await page.waitForFunction(() => $('rec').dataset.count);
  await press(page, '#rec');
  await check(page, () => !playing && !recording && !$('rec').dataset.count);
});

test('pads på kanal 10 og egne pads spiller trommer', async t => {
  const page = await withMidi(t);
  await page.evaluate(() => { const o = engine.drum.bind(engine); window.drums = []; engine.drum = (...a) => { drums.push(a[0]); return o(...a); }; });
  await page.evaluate(() => { send(0x99, 36, 110); send(0x99, 49, 110); });
  await check(page, () => drums.join() === '0,7');
  await press(page, '#openMidi'); await press(page, '#learnPads');
  await page.evaluate(() => { for (let i = 0; i < 8; i++) { send(0x90, 80 + i, 100); send(0x80, 80 + i, 0); } drums.length = 0; $('midiDlg').close(); selectTrack(3); send(0x90, 83, 100); });
  await check(page, () => drums.join() === '3' && held.size === 0);
});

test('pedalen holder tonene', async t => {
  const page = await withMidi(t);
  await track(page, 3);
  await page.evaluate(() => { send(0xb0, 64, 127); send(0x90, 60, 90); send(0x80, 60, 0); });
  await check(page, () => sustained.size === 1);
  await page.evaluate(() => send(0xb0, 64, 0));
  await check(page, () => sustained.size === 0);
});

test('knotter kan kobles til, og tilfeldige signaler tar ikke plassen', async t => {
  const page = await withMidi(t);
  await track(page, 3);
  const learn = async () => { await page.evaluate(() => { $('midiDlg').open || $('midiDlg').showModal(); $('resetMidi').click(); $('learnVol').click(); }); };
  for (const cc of [71, 16, 1, 64]) {
    await learn(); await turn(page, cc, 60, 75); await turn(page, cc, 20, 20);
    await check(page, () => Math.abs(song.tracks[3].vol - 20 / 127) < .01);
  }
  await learn(); await turn(page, 74, 50, 51); await turn(page, 71, 10, 30);
  await check(page, () => midiMap.cc[71] === 'vol' && midiMap.cc[74] === 'tone');
  await learn(); await turn(page, 74, 10, 30);
  assert.match(await page.textContent('#learnMsg'), /styrte mørk\/lys før/);
});

test('én tangent gir akkord, og lås holder seg til skalaen', async t => {
  const page = await withMidi(t);
  await track(page, 2); await page.evaluate(() => send(0x90, 48, 90));
  assert.equal(await page.textContent('#status'), 'Cm');
  await page.evaluate(() => send(0x80, 48, 0));
  await track(page, 3); await page.evaluate(() => { ui.lock = true; send(0x90, 61, 90); });
  await check(page, () => [...held.values()][0].notes[0] === 60);
});

test('rutenettet legger inn og fjerner toner, og lengre loop gjentar', async t => {
  const page = await open(t);
  await track(page, 2); await page.evaluate(() => { $('grid').scrollTop = 0; });
  await press(page, '.grow:last-child .cell:nth-child(2)'); await check(page, () => song.tracks[2].notes.length === 3);
  await press(page, '.grow:last-child .cell:nth-child(2)'); await check(page, () => song.tracks[2].notes.length === 0);
  const before = await page.evaluate(() => song.tracks[0].notes.length);
  await page.selectOption('#bars', '4');
  assert.equal(await page.evaluate(() => song.tracks[0].notes.length), before * 2);
});

test('PC-tastatur og øvelser', async t => {
  const page = await withMidi(t);
  await page.keyboard.press('Space'); await check(page, () => playing);
  await page.keyboard.press('Space'); await check(page, () => !playing);
  await press(page, '[data-go=laer]');
  await page.keyboard.press('KeyA'); await page.keyboard.press('KeyS'); await check(page, () => lessonPos === 2);
  await page.selectOption('#lesson', '4');
  await page.evaluate(() => { for (const n of [48, 52, 55]) send(0x90, n, 90); }); // en oktav under er også riktig
  await check(page, () => lessonPos === 1);
});

test('skjermen holdes på mens man spiller, og slippes etter fem minutter', async t => {
  const page = await open(t, MOBIL, { init: () => {
    window.locks = 0;
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { locks++; const l = new EventTarget(); l.release = async () => { locks--; l.dispatchEvent(new Event('release')); }; return l; } } });
  } });
  await page.clock.install(); await page.reload();
  const locks = () => page.evaluate(() => locks);
  assert.equal(await locks(), 0);
  await page.evaluate(() => hitDrum(0, .8)); assert.equal(await locks(), 1);
  await page.clock.runFor(290000); assert.equal(await locks(), 1);
  await page.clock.runFor(20000); assert.equal(await locks(), 0);
});
