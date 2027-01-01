import test from 'node:test';
import assert from 'node:assert/strict';
import { check, MOBIL, PC, press, setup, songJson, track } from './felles.mjs';

const open = setup();

test('basslinjene finner grunntonen i alle akkordrekker, tonearter og rytmer', async t => {
  const page = await open(t);
  const bad = await page.evaluate(() => {
    const out = [];
    song.bars = 4;
    for (const scale in SCALES) for (let key = 0; key < 12; key++) {
      song.scale = scale; song.key = key;
      for (const [degrees] of PROGRESSIONS[chordMode()]) for (const r in RHYTHMS) {
        song.tracks[2].notes = voiceChords(degrees).flatMap((chord, bar) => RHYTHMS[r][1].flatMap(([t, d]) => chord.map(n => ({ t: bar * 16 + t, d, n, v: .75 }))));
        const { halves } = readChords(), want = degrees.flatMap(d => [triad(d)[0], triad(d)[0]]);
        if (halves.some((c, h) => c.root !== want[h])) out.push(['grunntone', scale, key, degrees, r].join(' '));
        for (const id in BASSLINES) {
          const line = bassline(id, halves), ids = line.map(n => n.t);
          const ok = line.length && new Set(ids).size === ids.length && line.every(n => n.t + n.d <= 64 && n.n >= 26 && n.n <= 52 && Number.isInteger(n.n) && inScale(n.n, chordMode()));
          if (!ok) out.push([id, scale, key, degrees, r].join(' '));
        }
      }
    }
    return out;
  });
  assert.deepEqual(bad.slice(0, 5), []);
});

test('akkorder med ekstra toner, omvendinger, bytte midt i takten og unøyaktig opptak', async t => {
  const page = await open(t);
  const roots = await page.evaluate(() => {
    const read = (bars, chords, quant = true) => {
      song.bars = bars; song.key = 9; song.scale = 'minor'; song.quant = quant;
      song.tracks[2].notes = chords.flatMap(([t, d, ...notes]) => notes.map(n => ({ t, d, n, v: .8 })));
      return readChords().halves.map(c => NOTE[c.root] + (c.minor ? 'm' : '')).join(' ');
    };
    return {
      septim: read(2, [[0, 16, 57, 60, 64, 67], [16, 16, 53, 57, 60, 64]]),
      omvending: read(2, [[0, 16, 60, 65, 69], [16, 16, 59, 62, 67]]),
      niende: read(1, [[0, 16, 55, 60, 62, 64]]),
      kvint: read(1, [[0, 16, 48, 55]]),
      midt: read(1, [[0, 8, 57, 60, 64], [8, 8, 55, 59, 62]]),
      pause: read(2, [[0, 4, 57, 60, 64], [24, 4, 55, 59, 62]]),
      opptak: read(2, [[15.7 + 16, 16.2, 57, 60, 64], [16.3, 15.9, 55, 59, 62]], false),
    };
  });
  assert.deepEqual(roots, { septim: 'Am Am F F', omvending: 'F F G G', niende: 'C C', kvint: 'C C', midt: 'Am G', pause: 'Am Am Am G', opptak: 'Am Am G G' });
});

for (const size of [MOBIL, PC]) test(`velge basslinje på ${size.join('x')}`, async t => {
  const page = await open(t, size);
  await page.evaluate(() => { const s = exampleSong(EXAMPLES.Pop); s.tracks[1].mute = true; loadSong(s); });
  const before = await songJson(page);
  assert.equal(await page.isVisible('#openBass'), false);
  await track(page, 1); await press(page, '#openBass');
  assert.match(await page.textContent('#bassInfo'), /^Følger akkordene dine: [A-G]#?m? – /);
  await press(page, '[data-line=hopp]');
  await check(page, () => playing && !song.tracks[1].mute && song.tracks[1].notes.length === song.bars * 8);
  await press(page, '[data-line=mellom]'); await check(page, () => playing && song.tracks[1].notes.every(n => n.t % 4 === 2));
  await press(page, '[data-line=mellom]'); await check(page, () => !playing);
  await press(page, '#bassDlg .dlgtop button'); await press(page, '#undo');
  assert.equal(await songJson(page), before);

  await page.evaluate(() => { song.tracks[2].notes = []; renderAll(); });
  await press(page, '#openBass'); assert.match(await page.textContent('#bassInfo'), /tomt.*liggende på A/);
});

test('akkordene i demolåtene blir lest riktig', async t => {
  const page = await open(t);
  const read = await page.evaluate(() => {
    const names = () => readChords().halves.map(c => NOTE[c.root] + (c.minor ? 'm' : '')).join(' '), out = {};
    for (const [name, part] of [['Pop'], ['Dansefot', 'Vers'], ['Dansefot', 'Refreng'], ['8-bit-eventyr', 'Brett 1'], ['Ekkorom', 'Refreng'], ['Neonlys', 'Refreng']]) {
      openSong(exampleSong(EXAMPLES[name]));
      if (part) goPart(song.parts.findIndex(p => p.name === part));
      out[name + (part ? ' ' + part : '')] = names();
    }
    return out;
  });
  assert.deepEqual(read, {
    Pop: 'Am Am F F C C G G', 'Dansefot Vers': 'Am Am F F C C G G', 'Dansefot Refreng': 'F F G G Am Am C C',
    '8-bit-eventyr Brett 1': 'C C G G Am Am F F', 'Ekkorom Refreng': 'Am Am F F C C G G', 'Neonlys Refreng': 'F F G G Em Em Am Am',
  });
});
