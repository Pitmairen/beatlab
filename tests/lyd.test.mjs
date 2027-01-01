import test from 'node:test';
import assert from 'node:assert/strict';
import { check, press, setup } from './felles.mjs';

const open = setup();

test('ferdige beater klipper ikke og er omtrent like sterke', async t => {
  const names = await (await open(t)).evaluate(() => Object.keys(EXAMPLES).filter(n => n !== 'Tom låt'));
  const levels = {};
  // Seks sider samtidig, ellers tar det for lang tid
  await Promise.all([0, 1, 2, 3, 4, 5].map(async w => {
    const page = await open(t);
    for (const name of names.filter((_, i) => i % 6 === w)) levels[name] = await page.evaluate(async name => {
      openSong(exampleSong(EXAMPLES[name]));
      const wav = new DataView(await (await renderWav()).arrayBuffer()), rate = engine.ctx.sampleRate;
      const n = (wav.byteLength - 44) / 4, ctx = new OfflineAudioContext(1, n, rate), buf = ctx.createBuffer(1, n, rate), d = buf.getChannelData(0);
      let peak = 0;
      for (let i = 0; i < n; i++) { d[i] = (wav.getInt16(44 + i * 4, true) + wav.getInt16(46 + i * 4, true)) / 65536; peak = Math.max(peak, Math.abs(d[i])); }
      // Omtrent slik LUFS måles: øret er mest følsomt for lyse lyder, og stille partier teller ikke
      const src = ctx.createBufferSource(), shelf = ctx.createBiquadFilter(), low = ctx.createBiquadFilter();
      src.buffer = buf; shelf.type = 'highshelf'; shelf.frequency.value = 1500; shelf.gain.value = 4; low.type = 'highpass'; low.frequency.value = 38;
      src.connect(shelf).connect(low).connect(ctx.destination); src.start();
      const out = (await ctx.startRendering()).getChannelData(0), size = Math.round(.4 * rate), blocks = [];
      for (let a = 0; a + size < n - 2 * rate; a += size >> 2) { let e = 0; for (let i = a; i < a + size; i++) e += out[i] * out[i]; blocks.push(e / size); }
      const mean = x => x.reduce((a, b) => a + b, 0) / x.length, gate = mean(blocks) / 10;
      return { db: 10 * Math.log10(mean(blocks.filter(x => x > gate))), peak };
    }, name);
  }));
  for (const [name, { db, peak }] of Object.entries(levels)) {
    t.diagnostic(`${name}: ${db.toFixed(1)} dB, topp ${peak.toFixed(2)}`);
    assert.ok(peak > .1 && peak < .97, `${name} har topp ${peak}`);
    assert.ok(db > -24 && db < -16, `${name} er ${db.toFixed(1)} dB`);
  }
});

test('lydfilen er like sterk som appen', async t => {
  const page = await open(t);
  const r = await page.evaluate(async () => {
    loadSong(exampleSong(EXAMPLES['Trap']));
    await Promise.all(song.tracks.map(x => engine.load(x.inst)));
    const loop = loopLen() * 60 / song.bpm / 4, rate = engine.ctx.sampleRate, wav = new DataView(await (await renderWav()).arrayBuffer());
    let file = 0, n = 0, live = 0, m = 0, on = false;
    for (let i = Math.round(loop * rate); i < 2 * loop * rate; i++, n++) file += (wav.getInt16(44 + i * 4, true) / 32768) ** 2;
    const tap = engine.ctx.createScriptProcessor(4096, 2, 2);
    tap.onaudioprocess = e => { if (on) for (const x of e.inputBuffer.getChannelData(0)) { live += x * x; m++; } };
    engine.output.connect(tap); tap.connect(engine.ctx.destination);
    const wait = s => new Promise(r => setTimeout(r, s * 1000));
    start(); await wait(loop + .1); on = true; await wait(loop); on = false; stop();
    return 10 * Math.log10(file / n) - 10 * Math.log10(live / m);
  });
  assert.ok(Math.abs(r) < 1, `forskjell ${r.toFixed(2)} dB`);
});

test('samme tone fra loopen og spilleren blir ikke dobbelt så sterk', async t => {
  const page = await open(t);
  const worst = await page.evaluate(async () => {
    await Promise.all(Object.keys(INSTRUMENTS).map(x => engine.load(x)));
    const peak = async fn => {
      const ctx = new OfflineAudioContext(2, 48000, 48000);
      Object.defineProperty(ctx, 'baseLatency', { value: .0107 });
      const e = new Engine(4, ctx); e.samples = engine.samples;
      e.setBus(3, .7, 1, true); fn(e, ctx);
      const d = (await ctx.startRendering()).getChannelData(0);
      let m = 0; for (let i = 24000; i < 43200; i++) m = Math.max(m, Math.abs(d[i]));
      return m;
    };
    const out = [];
    for (const id of Object.keys(INSTRUMENTS)) {
      const n = INSTRUMENTS[id].group === 'Bass' ? 40 : 72;
      const live = (e, c) => c.suspend(.512).then(() => { e.note(3, id, n, .8, c.currentTime, null, true); c.resume(); });
      const [alone, both] = await Promise.all([peak(live), peak((e, c) => { e.note(3, id, n, .8, .2, 1, false); live(e, c); })]);
      out.push([both / alone, id]);
    }
    return out.sort((a, b) => b[0] - a[0])[0];
  });
  t.diagnostic(`verst: ${worst[1]} ${worst[0].toFixed(2)}x`);
  assert.ok(worst[0] < 1.4, worst.join(' '));
});

test('mange kraftige lyder samtidig klipper ikke', async t => {
  const page = await open(t);
  await check(page, async () => {
    const ctx = new OfflineAudioContext(2, 72000, 48000), e = new Engine(4, ctx);
    for (let i = 0; i < 4; i++) e.setBus(i, 1, 1, true);
    e.drum(0, 1, .5); e.drum(7, 1, .5); e.note(1, 'sub', 36, 1, .5, .5, false);
    for (const n of [60, 63, 67]) { e.note(2, 'organ', n - 12, 1, .5, .6, false); e.note(3, 'lead', n, 1, .5, .6, true); }
    return (await ctx.startRendering()).getChannelData(0).every(x => Math.abs(x) <= 1);
  });
});

test('ingen toner blir hengende, uansett lyd', async t => {
  const page = await open(t);
  await page.evaluate(async () => {
    await Promise.all(Object.keys(INSTRUMENTS).map(x => engine.load(x)));
    selectTrack(3);
    for (const id in INSTRUMENTS) { song.tracks[3].inst = id; noteOn('q', 60, .8); noteOff('q'); }
  });
  await page.waitForFunction(() => engine.buses.every(b => b.voices.size === 0), null, { timeout: 8000 });
});

test('mangler en lydfil, brukes en synthlyd og man får beskjed', async t => {
  const page = await open(t);
  await page.evaluate(() => { KITS.borte = { name: 'x', sampled: true }; song.tracks[0].inst = 'borte'; loadSounds(); });
  await page.waitForFunction(() => $('status').textContent.includes('Fikk ikke'));
  await page.evaluate(() => engine.drum(0, .8, engine.now));
});

test('lydvelgeren gir smakebit, men ikke mens loopen går', async t => {
  const page = await open(t);
  await page.evaluate(() => { selectTrack(3); const note = engine.note.bind(engine); window.calls = 0; engine.note = (...a) => { calls++; return note(...a); }; });
  await press(page, '#inst'); await press(page, '[data-inst=laser]');
  await page.waitForFunction(() => calls === 3 && song.tracks[3].inst === 'laser');
  await page.evaluate(() => { start(); calls = 0; });
  await press(page, '[data-inst=ufo]'); await page.waitForTimeout(150);
  await check(page, () => calls === 0 && song.tracks[3].inst === 'ufo');
});

test('trommesettene er omtrent like sterke, og 80-tallsskarpen kuttes brått', async t => {
  const page = await open(t);
  const r = await page.evaluate(async () => {
    const out = {};
    for (const id of Object.keys(KITS)) {
      await engine.load(id);
      const sets = [];
      for (let n = 0; n < 8; n++) {
        const c = new OfflineAudioContext(1, 48000, 48000), e = new Engine(4, c);
        e.samples = engine.samples; e.kit = id; e.setBus(0, .8, 1, true); e.setFx(0, 0, 0, true); e.drum(n, .85, 0);
        const d = (await c.startRendering()).getChannelData(0), db = (a, z) => { let s = 0; for (let i = a * 48000 | 0; i < z * 48000; i++) s += d[i] ** 2; return Math.round(10 * Math.log10(s / ((z - a) * 48000) + 1e-12)); };
        sets.push({ db: db(0, .1), late: db(.2, .3), after: db(.42, .5) });
      }
      out[id] = sets;
    }
    return out;
  });
  for (const [id, set] of Object.entries(r)) {
    t.diagnostic(`${id}: ${set.map(x => x.db).join(' ')}`);
    for (const [n, lo, hi] of [[0, -25, -13], [1, -34, -22], [2, -38, -22], [3, -50, -32], [4, -44, -24], [5, -27, -16], [6, -48, -32], [7, -35, -22]])
      assert.ok(set[n].db > lo && set[n].db < hi, `${id}, tromme ${n}: ${set[n].db} dB`);
  }
  const snare = r.kit80[1];
  assert.ok(snare.late > snare.db - 12 && snare.after < snare.late - 25, JSON.stringify(snare));
});
