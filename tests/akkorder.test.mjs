import test from 'node:test';
import assert from 'node:assert/strict';
import { check, MOBIL, PC, press, setup, songJson, track } from './felles.mjs';

const open = setup();

test('akkordene er riktige i alle tonearter og skalaer', async t => {
  const page = await open(t);
  const bad = await page.evaluate(() => {
    const out = [], sorted = x => [...x].sort((a, b) => a - b).join();
    for (const scale in SCALES) for (let key = 0; key < 12; key++) {
      song.scale = scale; song.key = key;
      for (const [degrees] of PROGRESSIONS[chordMode()]) voiceChords(degrees).forEach((c, i) => {
        const ok = sorted(c.map(n => n % 12)) === sorted(triad(degrees[i])) && c[0] < c[1] && c[1] < c[2] && c[0] >= 48 && c[2] <= 76
          && c.every(n => inScale(n, SCALES[scale].parent || scale)) && /^[A-G]#?m?$/.test(nameNotes(triadUp(degrees[i])));
        if (!ok) out.push([scale, key, degrees, c].join(' '));
      });
    }
    return out;
  });
  assert.deepEqual(bad, []);
});

for (const size of [MOBIL, PC]) test(`velge akkordrekke på ${size.join('x')}`, async t => {
  const page = await open(t, size);
  await page.evaluate(() => { loadSong(exampleSong(EXAMPLES.House)); song.key = 9; song.tracks[2].mute = true; renderAll(); });
  const before = await songJson(page), drums = JSON.parse(before).tracks[0].notes.length;
  await track(page, 2); await press(page, '#openProgs');
  assert.match(await page.textContent('#progs button:first-child'), /^Am – F – C – G/);
  await press(page, '#progs button:nth-child(1)');
  await check(page, drums => playing && song.bars === 4 && !song.tracks[2].mute && song.tracks[2].notes.length === 12 && song.tracks[0].notes.length === drums * 2, drums);
  await press(page, '#rhythms button:nth-child(3)'); await check(page, () => playing && song.tracks[2].notes.length === 48);
  await press(page, '#rhythms button:nth-child(4)');
  await check(page, () => { const n = song.tracks[2].notes; return playing && n.length === 32 && new Set(n.map(x => x.t)).size === 32 && n[0].n < n[1].n && n[1].n < n[2].n && n[3].n === n[1].n; });
  await press(page, '#progs button:nth-child(2)'); await press(page, '#progs button:nth-child(2)'); await check(page, () => !playing);
  await press(page, '#progDlg .dlgtop button'); await press(page, '#undo');
  assert.equal(await songJson(page), before);
});
