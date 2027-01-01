import test from 'node:test';
import assert from 'node:assert/strict';
import { check, press, setup } from './felles.mjs';

const open = setup();

test('ferdige beater klipper ikke og er omtrent like sterke', async t => {
  const names = await (await open(t)).evaluate(() => Object.keys(EXAMPLES).filter(n => n !== 'Tom låt'));
  const levels = {};
  // Tre sider samtidig, ellers tar det for lang tid
  await Promise.all([0, 1, 2].map(async w => {
    const page = await open(t);
    for (const name of names.filter((_, i) => i % 3 === w)) levels[name] = await page.evaluate(async name => {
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

test('instrumentene er stemt og omtrent like sterke', async t => {
  const page = await open(t);
  const all = await page.evaluate(async () => {
    const out = [];
    for (const id of Object.keys(INSTRUMENTS).filter(x => INSTRUMENTS[x].group !== 'Effekter')) {
      await engine.load(id);
      const n = (INSTRUMENTS[id].group === 'Bass' || /bass|slap/.test(id)) ? 40 : 66, ctx = new OfflineAudioContext(1, 48000, 48000), e = new Engine(4, ctx);
      e.samples = engine.samples; e.setBus(3, .7, 1, true); e.note(3, id, n, .8, 0, .5, false);
      const d = (await ctx.startRendering()).getChannelData(0);
      let sum = 0; for (let i = 0; i < 24000; i++) sum += d[i] * d[i];
      // Styrken på hver av de tolv tonene, lagt sammen over oktavene. Med vreng kan overtonen en kvint over (7) være sterkest
      const power = Array.from({ length: 12 }, (_, pc) => [0, 1, 2].reduce((acc, oct) => {
        const w = 2 * Math.PI * 440 * 2 ** ((n + pc + 12 * oct - 69) / 12) / 48000; let re = 0, im = 0;
        for (let i = 0; i < 16000; i++) { const x = d[i + 3000] * (.5 - .5 * Math.cos(2 * Math.PI * i / 16000)); re += x * Math.cos(w * i); im += x * Math.sin(w * i); }
        return acc + re * re + im * im;
      }, 0));
      out.push({ id, db: 10 * Math.log10(sum / 24000), pc: power.indexOf(Math.max(...power)) });
    }
    return out;
  });
  t.diagnostic(all.map(x => `${x.id} ${x.db.toFixed(0)}`).join(', '));
  assert.deepEqual(all.filter(x => ![0, 7].includes(x.pc) || x.db < -42 || x.db > -16), []);
});

test('Rørklokker klinger lenge, men hoper seg ikke opp når samme tone gjentas', async t => {
  const page = await open(t);
  const r = await page.evaluate(async () => {
    const play = async (hits, dur) => {
      const ctx = new OfflineAudioContext(1, 48000 * 5, 48000), e = new Engine(4, ctx);
      e.setBus(3, .7, 1, true); e.setFx(3, 0, 0, true);
      for (let i = 0; i < hits; i++) e.note(3, 'tubular', 67, .8, i * .25, dur, false);
      const d = (await ctx.startRendering()).getChannelData(0);
      return (from, to) => { let s = 0; for (let i = from * 48000 | 0; i < to * 48000; i++) s += d[i] ** 2; return 10 * Math.log10(s / ((to - from) * 48000) + 1e-12); };
    };
    const long = await play(1, 4), many = await play(12, .2);
    return { strike: long(0, .2), ring: long(2, 2.5), second: many(.25, .5), last: many(2.75, 3) };
  });
  t.diagnostic(JSON.stringify(r));
  assert.ok(r.ring > r.strike - 20, 'skal fortsatt klinge etter to sekunder');
  assert.ok(Math.abs(r.last - r.second) < 3, 'gjentatte slag skal ikke bli sterkere');
});

test('Pizzicato har et mykt lag som henger igjen, men som ikke hoper seg opp', async t => {
  const page = await open(t);
  const r = await page.evaluate(async () => {
    const play = async (id, hits) => {
      const ctx = new OfflineAudioContext(1, 48000 * 5, 48000), e = new Engine(4, ctx);
      e.setBus(3, .7, 1, true);
      for (let i = 0; i < hits; i++) e.note(3, id, 64, .8, i * .25, .1, false);
      const d = (await ctx.startRendering()).getChannelData(0);
      return (from, to) => { let s = 0; for (let i = from * 48000 | 0; i < to * 48000; i++) s += d[i] ** 2; return 10 * Math.log10(s / ((to - from) * 48000) + 1e-12); };
    };
    const one = await play('pizz', 1), pluck = await play('pluck', 1), many = await play('pizz', 12);
    return { attack: one(0, .1), tail: one(.5, .8), end: one(4.5, 5), pluckTail: pluck(.5, .8), second: many(.25, .5), last: many(2.75, 3) };
  });
  t.diagnostic(JSON.stringify(r));
  assert.ok(r.tail > r.pluckTail + 20 && r.tail > r.attack - 25 && r.tail < r.attack - 4, 'laget skal høres, men ligge bak');
  assert.ok(r.end < -80, 'og det skal dø ut');
  assert.ok(Math.abs(r.last - r.second) < 2, 'gjentatte toner skal ikke bli sterkere og sterkere');
});

test('DX-piano klinger lysere når man slår hardere, og anslaget dør ut før kroppen', async t => {
  const page = await open(t);
  const r = await page.evaluate(async () => {
    // Styrken på glassklangen (rundt 14 ganger tonen) i forhold til selve tonen
    const play = async vel => {
      const ctx = new OfflineAudioContext(1, 96000, 48000), e = new Engine(4, ctx), f = 261.63;
      e.setBus(3, .7, 1, true); e.note(3, 'dx', 60, vel, 0, 1.8, false);
      const d = (await ctx.startRendering()).getChannelData(0);
      const level = (mult, from) => { let best = 0; for (const k of mult) { let re = 0, im = 0; for (let i = 0; i < 4800; i++) { const w = 2 * Math.PI * f * k / 48000, x = d[from + i] * (.5 - .5 * Math.cos(2 * Math.PI * i / 4800)); re += x * Math.cos(w * i); im += x * Math.sin(w * i); } best = Math.max(best, Math.hypot(re, im)); } return 20 * Math.log10(best); };
      return from => level([13, 15], from) - level([1], from);
    };
    const hard = await play(1), soft = await play(.3);
    return { hard: hard(0), soft: soft(0), late: hard(57600) };
  });
  t.diagnostic(JSON.stringify(r));
  assert.ok(r.hard > r.soft + 5, 'hardt anslag skal gi mer glassklang');
  assert.ok(r.hard > -25 && r.late < r.hard - 12, 'glassklangen skal høres i anslaget og så dø ut');
});

test('Sampler-fløyte glir opp til tonen, holder den lenge og har ikke hørbar skjøt', async t => {
  const page = await open(t);
  const r = await page.evaluate(async () => {
    await engine.load('samplerflute');
    const play = async n => {
      const ctx = new OfflineAudioContext(1, 48000 * 9, 48000), e = new Engine(4, ctx);
      e.samples = engine.samples; e.setBus(3, .7, 1, true); e.setFx(3, 0, 0, true); e.note(3, 'samplerflute', n, .8, 0, 8, false);
      const d = (await ctx.startRendering()).getChannelData(0), db = (a, z) => { let s = 0; for (let i = a * 48000 | 0; i < z * 48000; i++) s += d[i] ** 2; return 10 * Math.log10(s / ((z - a) * 48000) + 1e-12); };
      const windows = []; for (let a = 1; a < 7.8; a += .1) windows.push(db(a, a + .1));
      // Tonehøyde i et lite vindu: den frekvensen nær tonen som har mest energi
      const pitch = at => { let best = 0, c = 0; for (let cents = -400; cents <= 200; cents += 20) { const w = 2 * Math.PI * 440 * 2 ** ((n - 69 + cents / 100) / 12) / 48000; let re = 0, im = 0; for (let i = 0; i < 2400; i++) { const x = d[at * 48000 + i | 0] * (.5 - .5 * Math.cos(2 * Math.PI * i / 2400)); re += x * Math.cos(w * i); im += x * Math.sin(w * i); } if (re * re + im * im > best) { best = re * re + im * im; c = cents; } } return c; };
      return { attack: db(0, .2), min: Math.min(...windows), max: Math.max(...windows), early: pitch(.01), late: pitch(.3) };
    };
    return [await play(72), await play(84)];
  });
  t.diagnostic(JSON.stringify(r));
  for (const x of r) {
    assert.ok(x.max - x.min < 9 && x.min > -50, 'tonen skal holde seg jevn');
    assert.ok(x.attack > x.max + 2, 'anslaget skal være sterkest');
    assert.ok(x.early < x.late - 40 && Math.abs(x.late) <= 40, 'den skal gli opp til riktig tone');
  }
});

test('Sync-lead sveiper i klang, men ikke i tonehøyde, og kan holdes lenge', async t => {
  const page = await open(t);
  const r = await page.evaluate(async () => {
    const t0 = performance.now(); await engine.load('sync'); const ms = Math.round(performance.now() - t0);
    const play = async n => {
      const ctx = new OfflineAudioContext(1, 48000 * 6, 48000), e = new Engine(4, ctx);
      e.samples = engine.samples; e.setBus(3, .7, 1, true); e.setFx(3, 0, 0, true); e.note(3, 'sync', n, 1, 0, 5.5, false);
      const d = (await ctx.startRendering()).getChannelData(0), f = 440 * 2 ** ((n - 69) / 12);
      const at = (freq, from) => { const w = 2 * Math.PI * freq / 48000; let re = 0, im = 0; for (let i = 0; i < 9600; i++) { const x = d[from * 48000 + i | 0] * (.5 - .5 * Math.cos(2 * Math.PI * i / 9600)); re += x * Math.cos(w * i); im += x * Math.sin(w * i); } return 20 * Math.log10(Math.hypot(re, im) + 1e-9); };
      // Sterkeste overtone: den flytter seg nedover når klangen sveiper
      const strongest = from => { let best = -99, k = 0; for (let h = 1; h <= 9; h++) { const v = at(f * h, from); if (v > best) { best = v; k = h; } } return k; };
      const levels = []; for (let a = 1.5; a < 5.2; a += .1) { let s = 0; for (let i = a * 48000 | 0; i < (a + .1) * 48000; i++) s += d[i] ** 2; levels.push(10 * Math.log10(s / 4800)); }
      // Energi midt mellom overtonene er støy fra utregningen
      return { start: strongest(0), end: strongest(3), wobble: Math.max(...levels) - Math.min(...levels), noise: Math.max(...[1.5, 2.5, 3.5, 4.5].map(h => at(f * h, 3))) - at(f, 3) };
    };
    return { ms, low: await play(57), mid: await play(69), high: await play(82) };
  });
  t.diagnostic(JSON.stringify(r));
  for (const x of [r.low, r.mid, r.high]) {
    assert.ok(x.start > x.end, 'klangen skal sveipe nedover');
    assert.ok(x.wobble < 6, 'den skal holde seg jevn i sløyfen');
    assert.ok(x.noise < -35, 'lite støy mellom overtonene');
  }
});
