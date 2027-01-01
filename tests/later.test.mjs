import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { check, menu, MOBIL, press, setup, songJson } from './felles.mjs';

const open = setup();
const example = (page, name) => press(page, `[data-example="${name}"]`);

test('låta og lagrede låter overlever omlasting', async t => {
  const page = await open(t);
  await page.evaluate(() => { loadSong(exampleSong(EXAMPLES['Pop'])); });
  await press(page, '#openSongs'); await page.fill('#songName', 'Min låt'); await press(page, '#saveForm button');
  const before = await songJson(page);
  await page.reload();
  assert.equal(await songJson(page), before);
  await check(page, () => !!store.get('songs')['Min låt']);
});

test('man kan prøvespille beater uten at panelet lukkes, og angre alt på én gang', async t => {
  const page = await open(t, MOBIL);
  await page.evaluate(() => { song.bpm = 77; renderAll(); });
  await menu(page, '#openSongs');
  for (const name of ['Funk', 'Lo-fi']) { await example(page, name); await page.waitForFunction(n => playing && $('songsDlg').open && document.querySelector('.beats .sounding')?.textContent === n, name); }
  await example(page, 'Lo-fi'); await check(page, () => !playing && $('songsDlg').open);
  await press(page, '#songsDlg .dlgtop button'); await press(page, '#undo');
  await check(page, () => song.bpm === 77);
});

test('ferdige beater har gyldige mønstre', async t => {
  const page = await open(t);
  await check(page, () => Object.values(EXAMPLES).flatMap(x => x.parts || [x]).every(x => Object.values(x.drums || {}).flat().every(s => /^[xo.]{16}$/.test(s))));
  await check(page, () => { const s = song = exampleSong(EXAMPLES['Pop']); return s.tracks.slice(1).every(tr => tr.notes.length && tr.notes.every(n => inScale(n.n) && n.t + n.d <= 64)); });
});

test('en delt lenke gir nøyaktig samme låt, og angre gir tilbake ens egen', async t => {
  const page = await open(t);
  await page.evaluate(() => { loadSong(exampleSong(EXAMPLES['Pop'])); song.tracks[3].notes[0].t = .37; });
  await press(page, '#openSongs'); await page.fill('#songName', 'Æøå <b>x</b>'); await press(page, '#shareLink');
  await page.waitForFunction(() => $('shareMsg').textContent.includes('kopiert'));
  const link = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  const other = await open(t, MOBIL);
  const own = await songJson(other);
  await other.evaluate(h => { location.hash = h; }, link.hash);
  await other.waitForFunction(() => $('toast').classList.contains('show'));
  assert.equal(await songJson(other), await songJson(page));
  assert.match(await other.textContent('#toast'), /Æøå <b>x<\/b>/); // navnet vises som tekst
  assert.equal(new URL(other.url()).hash, '');
  await press(other, '#undo'); assert.equal(await songJson(other), own);
});

test('ødelagte og manipulerte lenker slipper ikke inn', async t => {
  const page = await open(t, MOBIL, { hash: '#b=abcd' });
  await page.waitForFunction(() => $('toast').textContent.includes('ødelagt'));
  const s = await page.evaluate(() => sanitizeSong({ bpm: 1e9, swing: 'x', bars: 999, key: -5, scale: '__proto__', tracks: [
    { inst: 'constructor', vol: 99, reverb: 'x', echo: 50, notes: [{ t: 0, d: 1, n: 99, v: 1 }, { t: 1, d: 1e9, n: 1, v: 5 }, null, 'x'] }, { inst: '../../x', notes: 'abc' }, null] }).song);
  assert.deepEqual([s.bpm, s.swing, s.bars, s.key, s.scale], [200, 0, 2, 0, 'minor']);
  assert.deepEqual(s.tracks[0], { inst: 'kit', vol: 1, tone: 1, reverb: .24, echo: 1, mute: false, notes: [{ t: 1, d: 32, n: 1, v: 1 }] });
  assert.equal(s.tracks[1].inst, 'bass');
  // En liten lenke som pakker seg ut til noe enormt
  const error = await page.evaluate(async () => {
    const bytes = new Uint8Array(await new Response(pipe('a'.repeat(5e6), new CompressionStream('deflate-raw'))).arrayBuffer());
    return decodeSong(btoa([...bytes].map(b => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')).then(() => '', e => e.message);
  });
  assert.equal(error, 'For stor');
});

test('lydfilen lastes ned med trygt navn og riktig lengde', async t => {
  const page = await open(t);
  await press(page, '#openSongs'); await page.fill('#songName', '../Æøå?');
  const [file] = await Promise.all([page.waitForEvent('download'), press(page, '#saveAudio')]);
  assert.equal(file.suggestedFilename(), 'Æøå.wav');
  const wav = await readFile(await file.path()), seconds = (wav.length - 44) / wav.readUInt32LE(28);
  assert.equal(wav.toString('latin1', 0, 4), 'RIFF');
  assert.ok(seconds > 24 && seconds < 40, `${seconds} s`);
});

test('backup kan hentes inn på en annen enhet uten å overskrive noe', async t => {
  const page = await open(t);
  await page.evaluate(() => { store.set('songs', { 'Låt A': exampleSong(EXAMPLES.Rock), 'Æøå': exampleSong(EXAMPLES.Funk) }); loadSong(exampleSong(EXAMPLES['Pop'])); });
  await press(page, '#openSongs');
  const [file] = await Promise.all([page.waitForEvent('download'), press(page, '#backup')]);
  const backup = { name: 'b.json', mimeType: 'application/json', buffer: await readFile(await file.path()) };
  const other = await open(t, MOBIL);
  await other.evaluate(() => store.set('songs', { 'Låt A': exampleSong(EXAMPLES.Techno) }));
  const own = await songJson(other);
  const restore = async file => {
    await other.evaluate(() => { $('backupMsg').textContent = ''; }); await other.setInputFiles('#restoreFile', file);
    await other.waitForFunction(() => $('backupMsg').textContent); return other.textContent('#backupMsg');
  };
  const names = () => other.evaluate(() => Object.keys(store.get('songs')));
  assert.equal(await restore(backup), '3 låter hentet inn.');
  assert.deepEqual(await names(), ['Låt A', 'Låt A (2)', 'Æøå', 'Ikke lagret']);
  await check(other, () => store.get('songs')['Låt A'].bpm === EXAMPLES.Techno.bpm && store.get('songs')['Låt A (2)'].bpm === EXAMPLES.Rock.bpm);
  assert.equal(await songJson(other), own);
  assert.match(await restore(backup), /3 låter hadde du fra før/);
  assert.equal((await names()).length, 4);
  assert.match(await restore({ ...backup, buffer: Buffer.from('{"x":1}') }), /ikke en backup/);
  assert.match(await restore({ ...backup, buffer: Buffer.from('{"app":"beatlab","songs":{"ok":{"tracks":[]},"feil":5}}') }), /1 låt hentet inn.*1 låt var ødelagt/);
});
