import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './felles.mjs';

const open = setup();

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
