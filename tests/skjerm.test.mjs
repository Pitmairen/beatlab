import test from 'node:test';
import assert from 'node:assert/strict';
import { check, menu, MOBIL, PC, press, setup, track } from './felles.mjs';

const open = setup();
const SIZES = [[320, 568], MOBIL, [412, 915], [640, 340], [740, 360], [820, 1180], [1280, 800]];
const show = (page, view) => page.evaluate(v => setView(v), view);

// Finner alt som stikker utenfor skjermen, har for liten plass til teksten eller kuttes av runde skjermhjørner
const problems = (page, corner) => page.evaluate(corner => {
  const bad = [], W = innerWidth, H = innerHeight, name = e => e.id || e.textContent.trim() || e.className;
  if (document.documentElement.scrollWidth > W || document.body.scrollHeight > H) bad.push('siden kan rulles');
  for (const e of document.querySelectorAll('button:not(.cell), select, .key, .pad')) {
    if (!e.checkVisibility() || e.closest('.learn, .setup, .parts')) continue; // disse ruller for seg selv
    const r = e.getBoundingClientRect(), css = getComputedStyle(e);
    if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) bad.push(name(e) + ' er utenfor');
    if (e.matches('button, .pad') && css.textOverflow !== 'ellipsis' && e.scrollWidth > e.clientWidth + 1) bad.push(name(e) + ' har for liten plass');
    if (!corner) continue;
    for (const [x, y, own] of [[r.left, r.top, css.borderTopLeftRadius], [W - r.right, r.top, css.borderTopRightRadius], [r.left, H - r.bottom, css.borderBottomLeftRadius], [W - r.right, H - r.bottom, css.borderBottomRightRadius]]) {
      const inset = parseFloat(own) * .293, a = corner - x - inset, b = corner - y - inset;
      if (a > 0 && b > 0 && Math.hypot(a, b) > corner) bad.push(name(e) + ' kuttes i hjørnet');
    }
  }
  return bad;
}, corner);

for (const size of SIZES) test(`alt får plass på ${size.join('x')}`, async t => {
  const page = await open(t, size);
  await page.evaluate(() => toggleSetup(false));
  for (const view of ['lag', 'spill', 'laer']) for (let i = view === 'laer' ? 1 : 0; i < 4; i++) {
    await show(page, view); await page.evaluate(i => selectTrack(i), i);
    assert.deepEqual(await problems(page), [], `${view}, spor ${i}`);
  }
  await show(page, 'lag');
  await page.evaluate(() => { setBars(4); ui.keys = true; renderAll(); });
  assert.deepEqual(await problems(page), [], '4 takter og tangenter');
  await page.evaluate(() => { ui.keys = false; ui.parts = true; ensureParts(); addPart(true); addPart(true); });
  for (const view of ['lag', 'spill']) { await show(page, view); assert.deepEqual(await problems(page), [], `${view} med låtdeler`); }
  await show(page, 'lag'); await check(page, () => $('grid').clientHeight >= 100);
  await page.evaluate(() => { $('editParts').click(); });
  await check(page, () => { const d = $('partsDlg').getBoundingClientRect(); return [...document.querySelectorAll('#partsDlg button, #partsDlg input')].every(e => e.getBoundingClientRect().right <= d.right - 10 && e.getBoundingClientRect().left >= d.left); });
  await page.evaluate(() => $('partsDlg').close());
  if (size[0] >= 1000) return;
  await page.evaluate(() => $('full').click()); await page.waitForFunction(() => root.classList.contains('edge'));
  for (const view of ['lag', 'spill', 'laer']) { await show(page, view); assert.deepEqual(await problems(page, 40), [], `${view} i fullskjerm`); }
});

for (const size of [[320, 568], MOBIL, [740, 360]]) test(`menyen på ${size.join('x')}`, async t => {
  const page = await open(t, size);
  await press(page, '#menuBtn');
  assert.deepEqual(await problems(page), []);
  await press(page, '[data-go=spill]');
  await check(page, () => view === 'spill' && !$('menus').classList.contains('open'));
  for (const [button, dialog] of [['#openSongs', '#songsDlg'], ['#openMidi', '#midiDlg']]) {
    await menu(page, button);
    await page.evaluate(d => { const e = document.querySelector(d); e.scrollTop = e.scrollHeight; }, dialog);
    await press(page, dialog + ' .dlgtop button'); // lukkeknappen må nås også når man har rullet ned
    assert.equal(await page.isVisible(dialog), false);
  }
});

test('fanene flytter seg mellom menyen og bunnen når skjermen endres', async t => {
  const page = await open(t, MOBIL);
  await check(page, () => !!views.closest('#menus'));
  await page.setViewportSize({ width: 1000, height: 800 }); await page.waitForFunction(() => !views.closest('#menus'));
  await page.setViewportSize({ width: 371, height: 664 }); await page.waitForFunction(() => !!views.closest('#menus'));
});

test('på nettbrett kommer man ikke borti fanene mens man spiller', async t => {
  const page = await open(t, [820, 1180]);
  await page.evaluate(() => { setView('spill'); selectTrack(3); });
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const at = s => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.bottom - 10 }; }, s);
  const key = await at('.key.w'), tab = await at('[data-go=laer]');
  const view = async () => { await page.waitForTimeout(100); return page.evaluate(() => view); };
  await touch('touchStart', key); await touch('touchEnd'); await touch('touchStart', tab); await touch('touchEnd');
  assert.equal(await view(), 'spill');
  await page.waitForTimeout(450); await touch('touchStart', tab); await touch('touchEnd');
  assert.equal(await view(), 'laer');
});

test('pads har samme plass i «Lag beat» og «Spill»', async t => {
  const page = await open(t, MOBIL);
  const order = () => page.evaluate(() => {
    const r = [...document.querySelectorAll('.pad')].map(e => e.getBoundingClientRect()), pos = k => [...new Set(r.map(x => Math.round(x[k])))];
    return r.map(x => pos('x').indexOf(Math.round(x.x)) + ',' + pos('y').indexOf(Math.round(x.y))).join(' ');
  });
  await press(page, '#keysToggle'); const a = await order();
  await show(page, 'spill');
  assert.equal(a, '0,0 1,0 2,0 3,0 0,1 1,1 2,1 3,1'); assert.equal(await order(), a);
});

test('mobil viser halve takter, og trykk havner på riktig steg', async t => {
  const page = await open(t, MOBIL);
  await track(page, 3); await page.evaluate(() => { setBars(4); renderAll(); });
  await page.locator('#pages button', { hasText: '3b' }).tap(); await page.locator('.grow:nth-child(8) .cell').nth(2).tap();
  await check(page, () => song.tracks[3].notes.at(-1).t === 42);
});

test('oktavknappene viser hvor man er, og stopper i endene', async t => {
  const page = await open(t, MOBIL);
  await show(page, 'spill'); await track(page, 3);
  const range = () => page.textContent('#octRange');
  assert.match(await range(), /^C4/); await press(page, '#octDown'); assert.match(await range(), /^C3/);
  for (let i = 0; i < 9 && !await page.isDisabled('#octUp'); i++) await press(page, '#octUp');
  assert.ok(await page.isDisabled('#octUp')); await check(page, () => Math.max(...keyEls.keys()) <= 127);
});

test('«Ferdig» i Oppsett er alltid synlig på mobil', async t => {
  const page = await open(t, [320, 568]);
  await page.evaluate(() => { $('checkUpdate').hidden = false; toggleSetup(true); });
  await check(page, () => {
    const b = $('closeSetup').getBoundingClientRect();
    return b.bottom <= innerHeight && $('setup').scrollWidth <= $('setup').clientWidth && document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) === $('closeSetup');
  });
  await press(page, '#closeSetup'); assert.equal(await page.isVisible('#setup'), false);
});

test('logoen viser slagene i takten mens musikken går', async t => {
  const page = await open(t);
  await check(page, () => !$('mark').dataset.beat);
  await press(page, '#play');
  for (const beat of ['0', '1', '2', '3', '0']) await page.waitForFunction(b => $('mark').dataset.beat === b, beat);
  await press(page, '#play'); await page.waitForTimeout(60);
  await check(page, () => !$('mark').dataset.beat);
});

test('alt i Oppsett får plass i sitt eget felt på alle bredder', async t => {
  const page = await open(t, [2533, 1100]);
  await page.evaluate(() => { $('checkUpdate').hidden = false; toggleSetup(true); });
  for (const width of [700, 740, 1000, 1040, 1099, 1100, 1289, 1440, 1700, 1799, 1800, 1920, 2533]) {
    await page.setViewportSize({ width, height: 800 });
    const bad = await page.evaluate(() => [...document.querySelectorAll('.setgroup')].flatMap(g => {
      const box = g.getBoundingClientRect(), items = [...g.querySelectorAll('strong, select, input, button')];
      return items.filter((e, i) => {
        const a = e.getBoundingClientRect();
        return a.right > box.right || a.left < box.left || a.bottom > box.bottom + 1 || (e.type === 'range' && a.width < 50)
          || items.slice(0, i).some(o => { const b = o.getBoundingClientRect(); return a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1; });
      }).map(e => e.id || e.textContent);
    }));
    assert.deepEqual(bad, [], `bredde ${width}`);
  }
});

test('knappene ligger fast når man bytter spor og lyd', async t => {
  const moved = await Promise.all([[320, 568], MOBIL, [700, 900], [844, 390], PC].map(async size => {
    const page = await open(t, size);
    return page.evaluate(async size => {
      const out = [];
      for (const v of ['lag', 'spill', 'laer']) for (const keys of v === 'lag' ? [false, true] : [true]) {
        setView(v); ui.keys = keys;
        const seen = {};
        for (const k of v === 'laer' ? [1, 2, 3] : [0, 1, 2, 3]) {
          selectTrack(k);
          const list = instList(), names = Object.keys(list).sort((a, b) => list[a].name.length - list[b].name.length);
          for (const id of [names[0], names.at(-1)]) {
            song.tracks[k].inst = id; renderInstruments(); renderKeys();
            // Padsene har sin egen høyde, så der sammenlignes ikke tangentene og rutenettet
            for (const e of ['inst', 'pages', 'lenWrap', 'chordWrap', 'openArp', 'octaves', 'keysToggle', ...(k ? ['keys', 'grid'] : [])]) {
              const b = $(e).getBoundingClientRect();
              if (b.width) (seen[e] ??= new Set()).add(Math.round(b.left) + ',' + Math.round(b.top));
            }
            for (const e of document.querySelectorAll('.surfacebar > *, .trackbar > *')) if (e.getBoundingClientRect().right > innerWidth - 7) out.push([size, v, e.id, 'stikker ut'].join(' '));
          }
        }
        for (const e in seen) if (seen[e].size > 1) out.push([size, v, keys, e, ...seen[e]].join(' '));
      }
      return out;
    }, size);
  }));
  assert.deepEqual(moved.flat(), []);
});
