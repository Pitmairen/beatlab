import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { check, MOBIL, PC, press, setup, songJson } from './felles.mjs';

const open = setup();
// Vers (2 takter) og refreng (1 takt), med forskjellige trommer. Refrenget er åpent etterpå
const twoParts = page => page.evaluate(() => {
  loadSong(newSong()); song.bpm = 200;
  $('partsOn').checked = true; $('partsOn').onchange({ target: $('partsOn') });
  song.tracks[0].notes = [{ t: 0, d: 1, n: 0, v: .8 }, { t: 16, d: 1, n: 1, v: .8 }];
  addPart(false); setBars(1); song.tracks[0].notes = [{ t: 0, d: 1, n: 7, v: .8 }];
  undoStack.length = 0; renderAll();
});
const spyDrums = page => page.evaluate(() => { const o = engine.drum.bind(engine); window.hits = []; engine.drum = (...a) => { hits.push(a[0]); return o(...a); }; });

test('låtdeler er av som standard og endrer ikke låta', async t => {
  const page = await open(t, MOBIL);
  assert.equal(await page.isVisible('#partbar'), false);
  await check(page, () => !song.parts && !playAll);
});

for (const size of [MOBIL, PC]) test(`slå på, kopiere og bytte del på ${size.join('x')}`, async t => {
  const page = await open(t, size);
  if (!await page.isVisible('#setup')) { if (await page.isVisible('#menuBtn')) await press(page, '#menuBtn'); await press(page, '#openSetup'); }
  await press(page, '#partsOn');
  if (await page.isVisible('#closeSetup')) await press(page, '#closeSetup');
  await press(page, '#editParts'); await press(page, '#copyPart'); await press(page, '#partsDlg .dlgtop button');
  await check(page, () => song.parts.map(p => p.name).join() === 'Vers,Refreng' && song.part === 1 && song.order.join() === '0,1');
  const verse = await page.evaluate(() => JSON.stringify(song.parts[0].notes[0]));
  await page.evaluate(() => { checkpoint(); song.tracks[0].notes = []; renderAll(); });
  await press(page, '#parts button:nth-child(1)');
  assert.equal(await page.evaluate(() => JSON.stringify(song.tracks[0].notes)), verse); // verset er urørt av endringen i refrenget
  await page.reload();
  await check(page, () => ui.parts && song.parts.length === 2 && song.parts[1].notes[0].length === 0);
});

test('alle deler spilles i rekkefølge, hver med sin lengde', async t => {
  const page = await open(t); await twoParts(page); await spyDrums(page);
  await page.evaluate(() => { song.order = [0, 1, 1]; });
  await press(page, '#playAll'); await press(page, '#play');
  await page.waitForFunction(() => hits.length >= 6, null, { timeout: 12000 });
  assert.equal(await page.evaluate(() => hits.slice(0, 6).join()), '0,1,7,7,0,1');
});

test('uten «Alle deler» går bare den delen man ser, og bytte starter den nye fra begynnelsen', async t => {
  const page = await open(t); await twoParts(page); await spyDrums(page);
  await press(page, '#play'); await page.waitForFunction(() => hits.length >= 2);
  await check(page, () => hits.every(n => n === 7));
  await page.evaluate(() => { hits.length = 0; }); await press(page, '#parts button:nth-child(1)');
  await check(page, () => playing && nextStep <= 17);
  await page.waitForFunction(() => hits.includes(0) && hits.includes(1), null, { timeout: 6000 });
});

test('opptak går på delen man ser', async t => {
  const page = await open(t); await twoParts(page);
  await press(page, '#playAll'); await press(page, '#play'); await press(page, '#rec');
  await check(page, () => !playAll && recording);
  await page.waitForFunction(() => positionNow() > 1); await page.evaluate(() => hitDrum(3, .8)); await press(page, '#rec');
  await check(page, () => song.tracks[0].notes.some(n => n.n === 3) && !song.parts[0].notes[0].some(n => n.n === 3));
});

test('navn, rekkefølge, sletting og angre', async t => {
  const page = await open(t, MOBIL); await twoParts(page);
  const before = await songJson(page);
  await press(page, '#editParts');
  await press(page, '#orderAdd button:nth-child(1)'); await check(page, () => song.order.join() === '0,1,0');
  await press(page, '#orderList li:nth-child(3) button:nth-of-type(1)'); await check(page, () => song.order.join() === '0,0,1');
  await press(page, '#orderList li:nth-child(1) button:nth-of-type(3)'); await check(page, () => song.order.join() === '0,1');
  await page.fill('#partList li:nth-child(1) input', '<b>Start</b>'); await press(page, '#partList li:nth-child(2) button');
  await check(page, () => song.parts.length === 1 && song.part === 0 && song.order.join() === '0' && song.bars === 2 && song.tracks[0].notes.length === 2 && !document.querySelector('#parts b'));
  await press(page, '#partsDlg .dlgtop button');
  for (let i = 0; i < 5; i++) await press(page, '#undo');
  assert.equal(await songJson(page), before);
});

test('å slå av låtdeler mister ingenting', async t => {
  const page = await open(t); await twoParts(page);
  const before = await songJson(page), toggle = on => page.evaluate(on => { $('partsOn').checked = on; $('partsOn').onchange({ target: $('partsOn') }); }, on);
  await toggle(false); assert.equal(await page.isVisible('#partbar'), false); assert.equal(await songJson(page), before);
  await toggle(true); assert.equal(await songJson(page), before);
});

test('delt lenke har med alle delene, og slår dem på hos mottakeren', async t => {
  const page = await open(t); await twoParts(page);
  const code = await page.evaluate(() => encodeSong('To deler')), other = await open(t, MOBIL);
  await other.evaluate(c => { location.hash = '#b=' + c; }, code); await other.waitForFunction(() => $('toast').classList.contains('show'));
  assert.equal(await page.evaluate(x => normalSong(JSON.parse(x)), await songJson(other)), await page.evaluate(() => normalSong(song)));
  assert.ok(await other.isVisible('#partbar'));
  await check(page, () => { const other = JSON.parse(JSON.stringify(song)); movePart(other, 0); return sameSong(song, other); });
  const bad = await page.evaluate(() => sanitizeSong({ tracks: [], part: 99, order: [0, 7, -1, 'x', 1], parts: [null, { name: 5, bars: 999, notes: [[{ t: 40, d: 1, n: 1, v: 1 }, { t: 1, d: 1, n: 1, v: 1 }]] }, ...Array(50).fill({})] }).song);
  assert.equal(bad.parts.length, 6); assert.equal(bad.part, 0); assert.deepEqual(bad.order, [0, 1]);
  assert.deepEqual([bad.parts[1].name, bad.parts[1].bars, bad.parts[1].notes[0].length], ['Del 2', 2, 1]);
});

test('lydfilen inneholder hele rekkefølgen én gang', async t => {
  const page = await open(t); await twoParts(page);
  await page.evaluate(() => { song.order = [0, 1, 0]; });
  await press(page, '#openSongs');
  const [file] = await Promise.all([page.waitForEvent('download'), press(page, '#saveAudio')]);
  const wav = await readFile(await file.path()), seconds = (wav.length - 44) / wav.readUInt32LE(28);
  assert.ok(Math.abs(seconds - (5 * 16 * 60 / 200 / 4 + 2)) < .05, `${seconds} s`);
});

test('demolåta spiller alle deler, og låtdeler er av igjen etterpå', async t => {
  const page = await open(t, MOBIL);
  await press(page, '#menuBtn'); await press(page, '#openSongs'); await press(page, '[data-example=Dansefot]');
  await page.waitForFunction(() => playing && playAll && song.parts.length === 6 && !$('partbar').hidden);
  await press(page, '[data-example=Funk]'); await page.waitForFunction(() => playing && song.bpm === EXAMPLES.Funk.bpm);
  await check(page, () => !ui.parts && !playAll && $('partbar').hidden && !song.parts);
  await press(page, '[data-example=Dansefot]'); await page.waitForFunction(() => playAll && playing);
  await press(page, '#songsDlg .dlgtop button'); await press(page, '#undo');
  await check(page, () => !ui.parts && !playAll && !song.parts);
});

test('demolåtene med deler går opp, og melodi, bass og akkorder er hvite tangenter', async t => {
  const page = await open(t);
  const bad = await page.evaluate(() => Object.keys(EXAMPLES).filter(n => EXAMPLES[n].parts).flatMap(name => {
    openSong(exampleSong(EXAMPLES[name]));
    return song.parts.flatMap((part, p) => song.tracks.flatMap((_, i) => {
      const notes = partNotes(p, i), ids = notes.map(n => n.t + ':' + n.n);
      return notes.filter((n, j) => n.t + n.d > partLen(p) || ids.indexOf(ids[j]) !== j || (i && !SCALES.major.pcs.includes(n.n % 12))).map(n => [name, part.name, i, n.t, n.n].join(' '));
    }));
  }));
  assert.deepEqual(bad, []);
});
