import test from 'node:test';
import assert from 'node:assert/strict';
import { check, MOBIL, PC, press, setup, track } from './felles.mjs';

const open = setup();
// Klar til å spille på melodisporet. hits samler tonene fra arpeggiatoren: { n, t }
const ready = async (t, arp, rate, sel = 3) => {
  const page = await open(t);
  await page.evaluate(async ([arp, rate, sel]) => {
    await connectMidi(); setBpm(120); song.swing = 0; song.bars = 1; selectTrack(sel); setArp({ arp, arpRate: rate });
    const o = engine.note.bind(engine); window.hits = [];
    engine.note = (...a) => { if (a[6] === 'arp') hits.push({ n: a[2], t: a[4], late: a[4] <= engine.now }); return o(...a); };
  }, [arp, rate, sel]);
  return page;
};
const play = (page, ...notes) => page.evaluate(notes => notes.forEach(n => send(0x90, n, 90)), notes);
const release = (page, ...notes) => page.evaluate(notes => notes.forEach(n => send(0x80, n, 0)), notes);

for (const [arp, want] of [['up', [60, 64, 67, 60, 64]], ['down', [67, 64, 60, 67, 64]], ['updown', [60, 64, 67, 64, 60]]])
  test(`mønsteret ${arp} går jevnt når loopen står, og stopper når man slipper`, async t => {
    const page = await ready(t, arp, 1);
    await play(page, 67, 60, 64); // rekkefølgen man trykker i, har ikke noe å si
    await page.waitForFunction(() => hits.length >= 5);
    await release(page, 60, 64, 67);
    const hits = await page.evaluate(() => window.hits);
    assert.deepEqual(hits.slice(0, 5).map(h => h.n), want);
    // Er maskinen så opptatt at en tone ikke rekkes i tide, spilles den straks. Da sier tiden ingenting om takten
    const onTime = hits.slice(0, 5).map((h, i) => ({ ...h, i })).filter(h => h.i && !h.late);
    assert.ok(onTime.length >= 3, 'for mange toner kom for sent');
    for (const h of onTime) assert.ok(Math.abs(h.t - onTime[0].t - (h.i - onTime[0].i) * .125) < .002, `tone ${h.i} er utenfor takten`);
    const count = hits.length; await page.waitForTimeout(350);
    await check(page, n => hits.length === n && !song.tracks[3].notes.length, count);
    await check(page, () => engine.buses[3].voices.size === 0 || [...engine.buses[3].voices].every(v => v.released));
  });

test('følger takten i loopen og blir til vanlige toner i opptaket', async t => {
  const page = await ready(t, 'up', 2);
  await page.evaluate(() => start()); await press(page, '#rec');
  await page.waitForFunction(() => positionNow() > 16.9); await play(page, 60, 64, 67);
  await page.waitForFunction(() => positionNow() > 26.5); await release(page, 60, 64, 67);
  const r = await page.evaluate(() => ({ off: hits.map(h => (h.t - origin) / stepDur), notes: song.tracks[3].notes.map(({ t, d, n, _open }) => ({ t, d, n, _open })) }));
  for (const x of r.off.slice(1)) assert.ok(Math.abs(x / 2 - Math.round(x / 2)) < .01, `utenfor takten: ${x}`);
  assert.ok(r.notes.length >= 4 && r.notes.length <= 6, JSON.stringify(r.notes));
  assert.ok(r.notes.every((n, i) => n.t % 2 === 0 && n.d === 2 && !n._open && n.n === [60, 64, 67][i % 3]), JSON.stringify(r.notes));
  // Opptaket inneholder det man hørte, og verken mer eller mindre
  assert.equal(new Set(r.notes.map(n => n.t)).size, r.notes.length);
  await press(page, '#rec'); await press(page, '#undo'); await check(page, () => song.tracks[3].notes.length === 0);
});

test('ingenting blir tatt opp under nedtellingen', async t => {
  const page = await ready(t, 'up', 1);
  await press(page, '#rec'); await play(page, 60, 64, 67);
  await page.waitForFunction(() => positionNow() > -2);
  await check(page, () => hits.length > 4 && !song.tracks[3].notes.length);
  await page.waitForFunction(() => positionNow() > 4); await release(page, 60, 64, 67);
  await check(page, () => song.tracks[3].notes.some(n => n.t === 0) && song.tracks[3].notes.every(n => Number.isInteger(n.t) && n.t < 8));
});

test('et kort trykk høres, og pedalen holder mønsteret i gang', async t => {
  const page = await ready(t, 'up', 1);
  await page.evaluate(() => { send(0x90, 72, 90); send(0x80, 72, 0); });
  await check(page, () => hits.length === 1 && hits[0].n === 72);
  await page.evaluate(() => { hits.length = 0; send(0xb0, 64, 127); send(0x90, 60, 90); send(0x90, 64, 90); send(0x80, 60, 0); send(0x80, 64, 0); });
  await page.waitForFunction(() => hits.length >= 5);
  await check(page, () => new Set(hits.map(h => h.n)).size === 2);
  const n = await page.evaluate(() => { send(0xb0, 64, 0); return hits.length; });
  await page.waitForTimeout(300); await check(page, n => hits.length === n && arp.keys.size === 0, n);
});

test('tempo, start og stopp mens man holder en akkord', async t => {
  const page = await ready(t, 'up', 1);
  await play(page, 60, 64, 67); await page.waitForFunction(() => hits.length > 3);
  await page.evaluate(() => { start(); hits.length = 0; }); await page.waitForFunction(() => hits.length > 5);
  await check(page, () => hits.slice(1).every(h => { const x = (h.t - origin) / stepDur; return Math.abs(x - Math.round(x)) < .01; }));
  await page.evaluate(() => { setBpm(160); hits.length = 0; }); await page.waitForFunction(() => hits.length > 5);
  await check(page, () => Math.abs(hits[4].t - hits[3].t - 60 / 160 / 4) < .002);
  await page.evaluate(() => { stop(); hits.length = 0; }); await page.waitForFunction(() => hits.length > 5);
  await check(page, () => Math.abs(hits[4].t - hits[3].t - 60 / 160 / 4) < .002);
  await release(page, 60, 64, 67);
});

for (const size of [MOBIL, PC]) test(`slå på arpeggio og spille med én finger på ${size.join('x')}`, async t => {
  const page = await open(t, size);
  await page.evaluate(() => setView('spill')); await track(page, 2);
  await press(page, '#openArp'); await press(page, '[data-arp=up]'); await press(page, '[data-rate="1"]'); await press(page, '#arpDlg .dlgtop button');
  await check(page, () => $('openArp').getAttribute('aria-pressed') === 'true' && JSON.parse(localStorage['beatlab.ui'] || '{}').arp === 'up');
  const notes = await page.evaluate(async () => {
    const o = engine.note.bind(engine), got = []; engine.note = (...a) => { got.push(a[2]); return o(...a); };
    noteOn('p1', 60, .8); await new Promise(r => setTimeout(r, 700)); noteOff('p1'); return got;
  });
  assert.ok(notes.length >= 3 && new Set(notes.slice(0, 3)).size === 3, notes.join());
  await check(page, () => $('openProgs').hidden && !$('openArp').hidden); // ferdige akkorder og basslinjer finnes bare i «Lag beat»
  await track(page, 1); await check(page, () => $('openBass').hidden && !$('openArp').hidden); await track(page, 2);
  // I «Lag beat» på mobil byttes knappen ut med tangentene, slik som Akkordrekker
  await page.evaluate(() => { setView('lag'); ui.keys = false; renderKeys(); });
  assert.ok(await page.isVisible('#openArp') && await page.isVisible('#openProgs'));
  if (size === MOBIL) { await press(page, '#keysToggle'); assert.ok(!await page.isVisible('#openArp') && !await page.isVisible('#openProgs')); }
  // Øvelsene skal høre tangentene slik de trykkes
  await page.evaluate(() => { setView('laer'); noteOn('p1', 60, .8); });
  await check(page, () => $('openArp').hidden && lessonPos === 1 && !arp.keys.size);
  await page.evaluate(() => releaseAll());
});
