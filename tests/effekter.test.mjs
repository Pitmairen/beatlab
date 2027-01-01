import test from 'node:test';
import assert from 'node:assert/strict';
import { check, setup } from './felles.mjs';

const open = setup();

test('romklang og ekko høres, og ekkoet følger tempoet', async t => {
  const page = await open(t);
  const r = await page.evaluate(async () => {
    // En kort tone ved 120 slag i minuttet. Styrken i små vinduer etterpå
    const play = async (reverb, echo) => {
      const ctx = new OfflineAudioContext(1, 96000, 48000), e = new Engine(4, ctx);
      e.setBus(3, .7, 1, true); e.setFx(3, reverb, echo, true); e.setEchoTime(.125, true);
      e.note(3, 'chip', 72, .8, 0, .05, false);
      const d = (await ctx.startRendering()).getChannelData(0);
      return at => { let s = 0; for (let i = at * 48000; i < (at + .05) * 48000; i++) s += d[i | 0] ** 2; return 10 * Math.log10(s / 2400 + 1e-12); };
    };
    const dry = await play(0, 0), hall = await play(1, 0), echo = await play(0, 1);
    return { dry: dry(.375), hall: hall(.375), echo: [.25, .375, .6, .75, 1.125].map(echo) };
  });
  assert.ok(r.dry < -80, `tørr: ${r.dry}`);
  assert.ok(r.hall > -60, `hall: ${r.hall}`);
  const [gap1, first, gap2, second, third] = r.echo;
  assert.ok(first > gap1 + 20 && second > gap2 + 15 && first > second && second > third && third > -70, r.echo.join(' '));
});

test('effektene følger sporet og låta, og gamle låter får verdiene de alltid har hatt', async t => {
  const page = await open(t);
  await page.evaluate(() => { toggleSetup(true); selectTrack(3); });
  await page.fill('#echo', '0.6'); await page.fill('#reverb', '0.9');
  await check(page, () => $('setupTrack').textContent === 'Melodi' && song.tracks[3].echo === .6 && song.tracks[3].reverb === .9 && song.tracks[2].echo === 0);
  await page.evaluate(() => selectTrack(2));
  await check(page, () => $('setupTrack').textContent === 'Akkorder' && +$('echo').value === 0);
  await check(page, async () => { const { song: s } = await decodeSong(await encodeSong('x')); return s.tracks[3].echo === .6 && s.tracks[3].reverb === .9; });
  await page.evaluate(() => saveNow()); await page.reload();
  await check(page, () => song.tracks[3].echo === .6);

  await page.evaluate(() => { for (const tr of song.tracks) { delete tr.reverb; delete tr.echo; } window.old = JSON.parse(JSON.stringify(song)); loadSong(old); });
  await check(page, () => song.tracks.every((tr, i) => tr.echo === 0 && tr.reverb === FX[i].reverb));
  await check(page, () => sanitizeSong(old).song.tracks.every((tr, i) => tr.reverb === FX[i].reverb));
  await page.waitForTimeout(150);
  const sends = await page.evaluate(() => engine.buses.map(b => b.send.gain.value));
  [.05, .02, .2, .2].forEach((x, i) => assert.ok(Math.abs(20 * Math.log10(sends[i] / x)) < .5, `spor ${i}: ${sends[i]}`));
});

test('lydfilen får med ekkoet', async t => {
  const page = await open(t);
  const [dry, wet] = await page.evaluate(async () => {
    const tail = async echo => {
      const s = newSong(); s.bpm = 60; s.tracks[3].inst = 'chip'; s.tracks[3].echo = echo; s.tracks[3].reverb = 0;
      s.tracks[3].notes = [{ t: 31, d: .5, n: 72, v: .8 }]; loadSong(s);
      const v = new DataView(await (await renderWav()).arrayBuffer()), rate = engine.ctx.sampleRate, end = Math.round(32 * .25 * 4 * rate);
      let sum = 0, n = 0; for (let i = end + Math.round(.3 * rate); i < end + rate * 1.9 && 46 + i * 4 < v.byteLength; i++, n++) sum += v.getInt16(44 + i * 4, true) ** 2;
      return Math.sqrt(sum / n);
    };
    return [await tail(0), await tail(.8)];
  });
  assert.ok(wet > 20 && wet > dry * 10, `uten ${dry}, med ${wet}`);
});

test('pumping demper de andre sporene når basstromma slår, men ikke ellers', async t => {
  const page = await open(t);
  const r = await page.evaluate(async () => {
    // Lang akkord og basstromme på hvert slag ved 120. Trommelyden er skrudd av, så bare akkorden måles
    const play = async (pump, { kick = 0, mute = false } = {}) => {
      const s = newSong(); Object.assign(s, { bpm: 120, bars: 1, pump });
      s.tracks[0].vol = 0; s.tracks[0].mute = mute; s.tracks[0].notes = [0, 4, 8, 12].map(t => ({ t, d: 1, n: kick, v: .85 }));
      s.tracks[2].inst = 'organ'; s.tracks[2].reverb = 0; s.tracks[2].notes = [{ t: 0, d: 16, n: 60, v: .8 }];
      loadSong(s);
      const v = new DataView(await (await renderWav()).arrayBuffer()), rate = engine.ctx.sampleRate;
      return at => { let e = 0, n = 0; for (let i = Math.round(at * rate); i < (at + .03) * rate; i++, n++) e += v.getInt16(44 + i * 4, true) ** 2; return 10 * Math.log10(e / n + 1e-6); };
    };
    const full = await play(1), half = await play(.5), off = await play(0), hat = await play(1, { kick: 3 }), muted = await play(1, { mute: true });
    // Rett etter slag 2, og rett før slag 3
    return Object.fromEntries(Object.entries({ full, half, off, hat, muted }).map(([k, f]) => [k, [f(.515), f(.96)]]));
  });
  t.diagnostic(JSON.stringify(r));
  const dip = k => r[k][1] - r[k][0];
  assert.ok(dip('full') > 12, `full: ${dip('full')}`);
  assert.ok(dip('half') > 3 && dip('half') < dip('full') - 5, `halv: ${dip('half')}`);
  for (const k of ['off', 'hat', 'muted']) assert.ok(Math.abs(dip(k)) < 1.5, `${k}: ${dip(k)}`);
  assert.ok(Math.abs(r.full[1] - r.off[1]) < 2, 'lyden skal være tilbake før neste slag');
});

test('pumping lagres med låta, og lyden er tilbake når musikken stopper', async t => {
  const page = await open(t);
  await page.evaluate(() => { loadSong(exampleSong(EXAMPLES.House)); toggleSetup(true); });
  await page.fill('#pump', '1');
  await check(page, async () => (await decodeSong(await encodeSong('x'))).song.pump === 1);
  await page.evaluate(() => { start(); window.low = 1; window.timer = setInterval(() => { low = Math.min(low, engine.buses[2].duck.gain.value); }, 5); });
  await page.waitForFunction(() => low < .6);
  await page.evaluate(() => stop()); await page.waitForTimeout(900);
  await check(page, () => engine.buses[2].duck.gain.value > .97 && engine.buses[0].duck.gain.value === 1);
  await page.evaluate(() => { const old = JSON.parse(JSON.stringify(song)); delete old.pump; loadSong(old); });
  await check(page, () => +$('pump').value === 0);
});

test('Ekkorom bruker effektene, og de blir ikke med over i neste låt', async t => {
  const page = await open(t);
  await page.evaluate(() => openSong(exampleSong(EXAMPLES.Ekkorom)));
  await check(page, () => song.pump > .5 && song.tracks[3].echo > .5 && song.tracks[2].reverb > FX[2].reverb);
  // Pumpingen skal høres på lange akkorder, og «Pause» er uten basstromme
  await check(page, () => {
    const kicks = name => partNotes(song.parts.findIndex(p => p.name === name), 0).filter(n => n.n === 0).length;
    return kicks('Refreng') === 16 && kicks('Pause') === 0;
  });
  await page.evaluate(() => openSong(exampleSong(EXAMPLES.House)));
  await check(page, () => !song.pump && song.tracks.every((tr, i) => tr.echo === 0 && tr.reverb === FX[i].reverb));
});
