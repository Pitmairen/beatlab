'use strict';
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const mod = (a, n) => ((a % n) + n) % n;

/* ---------- Musikk ---------- */
const NOTE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SCALES = {
  major: { name: 'Dur (glad)', pcs: [0, 2, 4, 5, 7, 9, 11] },
  minor: { name: 'Moll (trist)', pcs: [0, 2, 3, 5, 7, 8, 10] },
  pentMajor: { name: 'Pentaton dur', pcs: [0, 2, 4, 7, 9], parent: 'major' },
  pentMinor: { name: 'Pentaton moll', pcs: [0, 3, 5, 7, 10], parent: 'minor' },
  blues: { name: 'Blues', pcs: [0, 3, 5, 6, 7, 10], parent: 'minor' },
};
const CHORDS = { '0,4,7': '', '0,3,7': 'm', '0,4,7,10': '7', '0,4,7,11': 'maj7', '0,3,7,10': 'm7', '0,3,6': 'dim', '0,4,8': 'aug', '0,5,7': 'sus4', '0,2,7': 'sus2' };
const TRACKS = [
  { name: 'Trommer', color: '#e2492f' },
  { name: 'Bass', color: '#ee8a2a', lo: 28, hi: 52, kb: 36 },
  { name: 'Akkorder', color: '#f2c53d', lo: 48, hi: 72, kb: 48 },
  { name: 'Melodi', color: '#7fc4b8', lo: 60, hi: 84, kb: 60 },
];
const BEAT = ['#e2492f', '#ee8a2a', '#f2c53d', '#efe8d8'];

const inScale = (n, scale = song.scale) => SCALES[scale].pcs.includes(mod(n - song.key, 12));
const snap = (n, scale) => { for (const d of [0, -1, 1, -2, 2]) if (inScale(n + d, scale)) return n + d; return n; };
function chordFrom(n) {
  const scale = SCALES[song.scale].parent || song.scale, pcs = SCALES[scale].pcs;
  const root = snap(n, scale), i = pcs.indexOf(mod(root - song.key, 12));
  return [0, 2, 4].map(k => root + mod(pcs[(i + k) % 7] - pcs[i], 12));
}
function nameNotes(notes) {
  const pcs = [...new Set(notes.map(n => mod(n, 12)))];
  if (!pcs.length) return '';
  const low = mod(Math.min(...notes), 12);
  for (const r of [low, ...pcs.filter(p => p !== low)]) {
    const suffix = CHORDS[pcs.map(p => mod(p - r, 12)).sort((a, b) => a - b).join()];
    if (suffix != null) return NOTE[r] + suffix + (r !== low ? '/' + NOTE[low] : '');
  }
  return pcs.map(p => NOTE[p]).join(' ');
}

/* ---------- Låt ---------- */
// En tone: t = start i 16-deler, d = lengde i 16-deler, n = MIDI-tone (eller trommenr.), v = styrke 0-1
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('beatlab.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('beatlab.' + k, JSON.stringify(v)); return true; } catch { return false; /* privat modus / fullt */ } },
};
// Låter laget før romklang og ekko kunne stilles, får mengden de alltid har hatt
const FX = [{ reverb: .24, echo: 0 }, { reverb: .15, echo: 0 }, { reverb: .47, echo: 0 }, { reverb: .47, echo: 0 }];
const withFx = s => { s.tracks.forEach((tr, i) => { tr.reverb ??= FX[i].reverb; tr.echo ??= FX[i].echo; }); return s; };
const newSong = () => withFx({
  bpm: 90, swing: 0, pump: 0, bars: 2, key: 0, scale: 'minor', quant: true,
  tracks: [
    { inst: 'kit', vol: .8, tone: 1, mute: false, notes: [] },
    { inst: 'bass', vol: .75, tone: 1, mute: false, notes: [] },
    { inst: 'piano', vol: .7, tone: 1, mute: false, notes: [] },
    { inst: 'lead', vol: .7, tone: 1, mute: false, notes: [] },
  ],
});
// Hjelpere til demolåta. En akkord per takt i en gitt rytme, og toner med start regnet fra hver sin takt
const chordBars = (chords, hits, v) => chords.flatMap((c, b) => hits.flatMap(([t, d, next]) => (next ? chords[(b + 1) % chords.length] : c).map(n => [b * 16 + t, d, n, v])));
const inBars = bars => bars.flatMap((notes, b) => notes.map(([t, d, n, v]) => [b * 16 + t, d, n, v]));
const [F_, G_, Am_, C_] = [[57, 60, 65], [59, 62, 67], [60, 64, 69], [60, 64, 67]];
// Discobass: grunntonen på slaget, oktaven over mellom slagene
const discoBass = roots => inBars(roots.map(r => [[0, 2, r], [2, 1, r + 12], [4, 2, r], [6, 1, r + 12], [7, 1, r + 12], [8, 2, r], [10, 1, r + 12], [12, 2, r], [14, 1, r + 12], [15, 1, r + 12]]));
const PIANO = [[0, 2], [3, 2], [6, 3], [11, 2], [14, 2, true]]; // siste slag tar neste akkord på forskudd
// Refrenget: samme lille motiv tre ganger, ett trinn høyere hver gang, og så et svar
const HOOK = [
  [[0, 2, 72], [3, 2, 72], [6, 2, 69], [8, 2, 72], [10, 2, 74], [12, 3, 72]],
  [[0, 2, 74], [3, 2, 74], [6, 2, 71], [8, 2, 74], [10, 2, 76], [12, 3, 74]],
  [[0, 2, 76], [3, 2, 76], [6, 2, 72], [8, 2, 76], [10, 2, 79], [12, 3, 76]],
];
const DANSEFOT = [
  { name: 'Intro', bars: 4,
    drums: { 0: 'x...x...x...x...', 3: ['................', '................', '..x...x...x...x.', '..x...x...x.x.x.'], 2: ['................', '................', '....x.......x...', '....x.......x..o'], 7: ['x...............', '................', '................', '................'] },
    notes: { 2: chordBars([F_, G_, Am_, C_], PIANO) } },
  { name: 'Vers', bars: 4,
    drums: { 0: 'x...x...x...x...', 2: '....x.......x...', 3: 'o.x.o.x.o.x.o.xo', 6: ['...o......o.....', '...o......o..o..'  , '...o......o.....', '...o......o..o.o'] },
    notes: {
      1: inBars([33, 29, 36, 31].map(r => [[0, 3, r], [3, 1, r], [6, 2, r + 12], [10, 1, r], [11, 2, r], [14, 2, r + 7]])),
      2: chordBars([Am_, F_, C_, G_], [[2, 1], [6, 1], [10, 1], [14, 1]], .6),
      3: inBars([[[2, 1, 69], [3, 2, 72], [6, 2, 69], [8, 3, 67]], [[10, 2, 69], [12, 2, 72], [14, 2, 74]], [[0, 3, 76], [3, 3, 74], [6, 4, 72]], [[8, 2, 74], [10, 2, 71], [12, 3, 67]]]) } },
  { name: 'Oppbygging', bars: 2,
    drums: { 0: ['x...x...x...x...', 'x.x.x.x.x.x.....'], 1: ['o...o...o.o.o.o.', 'oooooooxxxxx....'], 5: ['................', '............x.x.'] },
    notes: {
      1: inBars([29, 31].map((r, b) => [0, 2, 4, 6, 8, 10, 12, 14].filter(t => !b || t < 12).map(t => [t, 1, r]))),
      2: inBars([F_, G_].map((c, b) => [0, 2, 4, 6, 8, 10, 12, 14].filter(t => !b || t < 12).flatMap(t => c.map(n => [t, 1, n, .4 + b * .16 + t * .016])))),
      3: inBars([[[0, 2, 69], [4, 2, 72], [8, 2, 69], [12, 2, 72]], [[0, 1, 71], [2, 1, 74], [4, 1, 71], [6, 1, 74], [8, 1, 76], [9, 1, 77], [10, 1, 79], [11, 1, 83]]]) } }, // så et pust før refrenget
  { name: 'Refreng', bars: 4,
    drums: { 0: 'x...x...x...x...', 1: '....o.......o...', 2: '....x.......x...', 3: 'oo.ooo.ooo.ooo.o', 4: '..x...x...x...x.', 5: ['................', '................', '................', '.............o.x'], 7: ['x...............', '................', '................', '................'] },
    notes: { 1: discoBass([29, 31, 33, 36]), 2: chordBars([F_, G_, Am_, C_], PIANO), 3: inBars([...HOOK, [[0, 3, 79], [3, 3, 76], [6, 2, 74], [8, 4, 72], [14, 2, 71]]]) } },
  { name: 'Refreng 2', bars: 4,
    drums: { 0: ['x...x...x...x...', 'x...x...x...x..o', 'x...x...x...x...', 'x...x...x...x.x.'], 1: ['....o.......o...', '....o.......o...', '....o.......o...', '....o.......xoxx'], 2: '....x.......x...', 3: 'oo.ooo.ooo.ooo.o', 4: '..x...x...x...x.', 7: ['x...............', '................', '................', '................'] },
    notes: { 1: discoBass([29, 31, 33, 36]), 2: chordBars([F_, G_, Am_, C_], PIANO),
      // tostemt: en ters under på de lange tonene
      3: inBars([...HOOK.map((bar, b) => [...bar, ...[0, 3, 8, 12].map(t => [t, t === 12 ? 3 : 2, [69, 71, 72][b], .55])]), [[0, 2, 79], [2, 2, 81], [4, 2, 79], [6, 2, 76], [8, 2, 74], [10, 5, 72], [10, 5, 67, .55]]]) } },
  { name: 'Pause', bars: 4,
    drums: { 0: ['x...............', '................', '................', 'x...x...x...x...'], 3: ['................', '................', '..o...o...o...o.', '..o...o...o...o.'], 6: ['....o.......o...', '....o.......o...', '....o.......o...', '....o.......o...'], 7: ['x...............', '................', '................', '................'] },
    notes: { 1: inBars([29, 31, 33, 36].map(r => [[0, 14, r]])), 2: chordBars([F_, G_, Am_, C_], [[0, 15]], .6), 3: inBars([[[0, 8, 72], [8, 7, 69]], [[0, 8, 74], [8, 7, 71]], [[0, 8, 76], [8, 7, 72]], [[0, 12, 79]]]) } },
];
// Gamle spillmaskiner hadde for få stemmer til hele akkorder, så tonene ble spilt lynraskt etter hverandre
const arpeggio = (chords, v = .5) => inBars(chords.map(c => Array.from({ length: 16 }, (_, i) => [i, 1, c[[0, 1, 2, 1][i % 4]], i % 4 ? v * .8 : v])));
const bounceBass = roots => inBars(roots.map(r => [[0, 2, r], [4, 1, r + 12], [6, 2, r], [8, 2, r + 7], [12, 1, r + 12], [14, 2, r]]));
const SPILL = [
  { name: 'Start', bars: 2,
    drums: { 3: ['................', 'x...x...x.x.xxxx'], 1: ['................', '............o.oo'], 7: ['x...............', '................'] },
    notes: { 1: inBars([[[0, 4, 36]], [[0, 2, 31], [4, 2, 31], [8, 1, 31], [10, 1, 31], [12, 1, 31], [14, 1, 31]]]), 2: arpeggio([C_, G_]),
      3: inBars([[[0, 1, 83], [1, 5, 88]], [[8, 1, 72], [9, 1, 74], [10, 1, 76], [11, 1, 77], [12, 1, 79], [13, 1, 81], [14, 2, 83]]]) } },
  { name: 'Brett 1', bars: 4,
    drums: { 0: ['x.....x.x.......', 'x.....x.x.....x.'], 1: '....x.......x...', 3: 'x.o.x.o.x.o.x.oo' },
    notes: { 1: bounceBass([36, 31, 33, 29]), 2: arpeggio([C_, G_, Am_, F_]),
      3: inBars([
        [[0, 1, 76], [2, 1, 79], [4, 2, 84], [7, 1, 83], [8, 2, 84], [11, 1, 79], [12, 3, 76]],
        [[0, 1, 74], [2, 1, 79], [4, 2, 83], [7, 1, 81], [8, 2, 83], [11, 1, 79], [12, 3, 74]],
        [[0, 1, 72], [2, 1, 76], [4, 2, 81], [7, 1, 79], [8, 2, 81], [11, 1, 84], [12, 2, 83], [14, 2, 81]],
        [[0, 2, 81], [3, 2, 79], [6, 2, 77], [8, 2, 77], [10, 1, 76], [11, 1, 77], [12, 3, 79]]]) } },
  { name: 'Brett 2', bars: 4,
    drums: { 0: ['x.....x.x.......', 'x.....x.x.....x.', 'x...x...x...x...', 'x.x.x.x.x.......'], 1: ['....x.......x...', '....x.......x...', '....x.......x...', '....x...x...x.xx'], 3: 'x.o.x.o.x.o.x.oo', 7: ['x...............', '................', '................', '................'] },
    notes: { 1: bounceBass([29, 31, 33, 36]), 2: arpeggio([F_, G_, Am_, C_]),
      3: inBars([
        [[0, 1, 77], [2, 1, 81], [4, 2, 84], [7, 1, 83], [8, 2, 84], [11, 1, 81], [12, 3, 77]],
        [[0, 1, 79], [2, 1, 83], [4, 2, 86], [7, 1, 84], [8, 2, 86], [11, 1, 83], [12, 3, 79]],
        [[0, 1, 88], [1, 1, 86], [2, 2, 84], [4, 1, 86], [5, 1, 84], [6, 2, 83], [8, 1, 84], [9, 1, 83], [10, 2, 81], [12, 1, 83], [13, 1, 81], [14, 2, 79]],
        [[0, 1, 79], [2, 1, 79], [4, 2, 81], [6, 2, 83], [8, 5, 84]]]) } },
  { name: 'Boss', bars: 4,
    drums: { 0: 'x.xx..x.x.xx..x.', 1: ['....x.......x...', '....x.......x...', '....x.......x...', '....x...x.x.xxxx'], 3: 'x.x.x.x.x.x.x.x.', 5: ['..............x.', '..............x.', '..............x.', '................'] },
    notes: { 1: inBars([33, 33, 29, 31].map(r => Array.from({ length: 8 }, (_, i) => [i * 2, 1, i % 4 === 3 ? r + 12 : r]))), 2: arpeggio([Am_, Am_, F_, G_], .6),
      3: inBars([
        [[0, 1, 69], [1, 1, 69], [3, 1, 72], [4, 1, 69], [6, 1, 74], [7, 1, 72], [8, 1, 69], [9, 1, 69], [11, 1, 76], [12, 1, 74], [14, 1, 72]],
        [[0, 1, 69], [1, 1, 69], [3, 1, 72], [4, 1, 69], [6, 1, 74], [7, 1, 72], [8, 2, 76], [10, 2, 79], [12, 3, 76]],
        [[0, 1, 65], [1, 1, 65], [3, 1, 69], [4, 1, 65], [6, 1, 72], [7, 1, 69], [8, 1, 65], [9, 1, 65], [11, 1, 74], [12, 1, 72], [14, 1, 69]],
        [[0, 1, 67], [1, 1, 67], [3, 1, 71], [4, 1, 67], [6, 1, 74], [7, 1, 71], [8, 1, 74], [10, 1, 76], [12, 1, 77], [14, 2, 79]]]) } },
  { name: 'Seier', bars: 2,
    drums: { 0: ['x...x...........', 'x...x...x.......'], 1: ['oooox...........', 'o.o.x...x...oooo'], 7: ['....x...........', '........x.......'] },
    notes: { 1: inBars([[[0, 2, 31], [4, 8, 36]], [[0, 2, 29], [4, 2, 31], [8, 5, 31]]]), 2: arpeggio([C_, G_]),
      3: inBars([[[0, 1, 79], [1, 1, 79], [2, 1, 79], [4, 7, 84], [12, 2, 79], [14, 2, 84]], [[0, 2, 83], [2, 2, 79], [4, 2, 83], [6, 2, 86], [8, 5, 86]]]) } },
];
// Viser fram effektene: melodien har luft til ekkoet, akkordene er lange så pumpingen høres, og «Pause» er uten
// basstromme så romklangen får stå alene. «Bygg» stopper litt før refrenget, og da henger bare ekkoet igjen.
const [Am7_, F7_, C9_, Gs_] = [[57, 60, 64, 67], [53, 57, 60, 64], [55, 60, 62, 64], [55, 59, 62, 67]];
const offBass = roots => inBars(roots.map(r => [[2, 1, r + 12], [6, 1, r + 12], [7, 1, r], [10, 1, r + 12], [14, 1, r + 12], [15, 1, r]]));
const longChords = v => inBars([Am7_, F7_, C9_, Gs_].map(c => c.map(n => [0, 16, n, v])));
const CALL = inBars([[[0, 1, 81], [6, 1, 76]], [[0, 1, 72], [3, 1, 76]], [[0, 1, 79], [6, 1, 76]], [[0, 1, 74], [3, 1, 71]]]);
const EKKOROM = [
  { name: 'Intro', bars: 4, drums: { 3: ['................', '................', '..x...x...x...x.', '..x...x...x.x.xx'] }, notes: { 3: CALL } },
  { name: 'Vers', bars: 4,
    drums: { 0: 'x...x...x...x...', 3: '..x...x...x...x.', 6: ['................', '..........x..x..'], 7: ['x...............', '................', '................', '................'] },
    notes: { 1: inBars([33, 29, 36, 31].map(r => [[2, 1, r + 12], [10, 1, r + 12], [14, 1, r]])), 2: longChords(.6), 3: CALL } },
  { name: 'Bygg', bars: 2, sweep: ['', '', 'open', 'open'],
    drums: { 1: ['x...x...x.x.x.x.', 'xxxxxxxxxxxx....'], 3: ['..x...x...x...x.', '................'] },
    notes: { 2: inBars([F7_, Gs_].map((c, b) => (b ? [0, 2, 4, 6, 8, 10] : [0, 4, 8, 12]).flatMap((t, i) => c.map(n => [t, 1, n, .45 + b * .2 + i * .03])))),
      3: inBars([[[0, 1, 72], [4, 1, 74], [8, 1, 76], [12, 1, 79]], [[0, 1, 76], [2, 1, 79], [4, 1, 81], [6, 1, 83], [8, 1, 84], [10, 1, 86]]]) } },
  { name: 'Refreng', bars: 4,
    drums: { 0: 'x...x...x...x...', 2: '....x.......x...', 3: 'x.o.x.o.x.o.x.oo', 4: '..x...x...x...x.', 7: ['x...............', '................', '................', '................'] },
    notes: { 1: offBass([33, 29, 36, 31]), 2: longChords(.8),
      3: inBars([[[0, 1, 76], [3, 1, 76], [6, 1, 74], [8, 1, 72], [11, 1, 74]], [[0, 1, 72], [3, 1, 69], [6, 2, 72]],
        [[0, 1, 76], [3, 1, 76], [6, 1, 74], [8, 1, 72], [11, 1, 74], [14, 1, 76]], [[0, 1, 79], [3, 1, 74], [6, 2, 74]]]) } },
  { name: 'Refreng 2', bars: 4,
    drums: { 0: ['x...x...x...x...', 'x...x...x...x...', 'x...x...x...x...', 'x...x...x...x.x.'], 2: '....x.......x...', 3: 'x.o.x.o.x.o.x.oo', 4: '..x...x...x...x.', 6: '...x..x....x..x.' },
    notes: { 1: offBass([33, 29, 36, 31]), 2: longChords(.8),
      3: inBars([[[0, 1, 76], [3, 1, 79], [6, 1, 81], [8, 1, 79], [11, 1, 76]], [[0, 1, 81], [3, 1, 79], [6, 2, 76]],
        [[0, 1, 76], [3, 1, 79], [6, 1, 81], [8, 1, 79], [11, 1, 81], [14, 1, 84]], [[0, 1, 83], [3, 1, 79], [6, 2, 74]]]) } },
  { name: 'Pause', bars: 4,
    drums: { 6: ['............x...', '................'], 7: ['x...............', '................', '................', '................'] },
    notes: { 2: longChords(.65), 3: inBars([[[0, 1, 76], [3, 1, 76], [6, 1, 74], [8, 1, 72]], [[0, 1, 69]], [[0, 1, 76], [3, 1, 76], [6, 1, 74], [8, 1, 72]], [[0, 1, 79], [8, 1, 74]]]) } },
];
// 80-tallspop med de nye lydene. Kroken er ett motiv som gjentas litt lavere, og åpner også låta, bak et sveip
const [Fb_, Gb_, Eb_, Ab_] = [[60, 65, 69], [62, 67, 71], [59, 64, 67], [60, 64, 69]];
const slapBass = roots => inBars(roots.map(r => [[0, 2, r], [3, 1, r + 12], [6, 2, r, .65], [8, 2, r], [11, 1, r + 12], [14, 1, r + 12, .65]]));
const stabs = (chords, v) => inBars(chords.map(c => [[0, 3], [3, 3], [6, 4], [12, 3]].flatMap(([t, d]) => c.map(n => [t, d, n, v]))));
const NEON = [[[0, 1, 76], [2, 1, 79], [4, 2, 81], [7, 1, 79], [8, 2, 81], [11, 3, 84]], [[0, 2, 83], [3, 2, 79], [6, 3, 74], [12, 1, 79], [14, 1, 79]],
  [[0, 1, 74], [2, 1, 76], [4, 2, 79], [7, 1, 76], [8, 2, 79], [11, 3, 83]], [[0, 2, 81], [3, 2, 76], [6, 3, 72], [12, 1, 72], [14, 1, 74]]];
const NEON_HIGH = [NEON[0], NEON[1], [[0, 1, 76], [2, 1, 79], [4, 2, 83], [7, 1, 79], [8, 2, 83], [11, 3, 86]], [[0, 2, 88], [3, 2, 84], [6, 4, 81], [12, 1, 84], [14, 1, 83]]];
const NEONLYS = [
  { name: 'Intro', bars: 4, sweep: ['', '', '', 'open'],
    drums: { 0: ['................', '................', 'x...x...x...x...', 'x...x...x.......'], 1: ['................', '................', '................', '............x.xx'], 3: ['................', '..x...x...x...x.', '..x...x...x...x.', '..x...x...x.....'] }, notes: { 3: inBars(NEON) } },
  { name: 'Vers', bars: 4, sweep: ['', '', 'open', ''],
    drums: { 0: 'x.....x.x.......', 1: '....x.......x...', 3: 'x.o.x.o.x.o.x.oo', 7: ['x...............', '................', '................', '................'] },
    notes: { 1: slapBass([33, 31, 29, 31]), 2: inBars([Ab_, Gb_, Fb_, Gb_].map(c => c.map(n => [0, 15, n, .6]))),
      3: inBars([[[4, 1, 72], [6, 1, 74], [8, 3, 76]], [[4, 1, 74], [6, 1, 71], [8, 3, 74]], [[4, 1, 72], [6, 1, 69], [8, 2, 72], [11, 3, 76]], [[0, 3, 74], [8, 1, 79], [11, 2, 74]]]) } },
  { name: 'Bygg', bars: 2, sweep: ['', '', 'open', ''],
    drums: { 0: ['x...x...x...x...', 'x.x.x.x.x.......'], 1: ['....x.......x...', 'x.x.x.x.xxxx....'], 5: ['................', '............x.xx'] },
    notes: { 1: inBars([29, 31].map((r, b) => (b ? [0, 2, 4, 6, 8, 10] : [0, 2, 4, 6, 8, 10, 12, 14]).map(t => [t, 1, r]))),
      2: inBars([Fb_, Gb_].map((c, b) => (b ? [0, 2, 4, 6, 8, 10] : [0, 4, 8, 12]).flatMap((t, i) => c.map(n => [t, b ? 1 : 3, n, .55 + b * .15 + i * .03])))),
      3: inBars([[[0, 2, 77], [4, 2, 79], [8, 2, 81], [12, 2, 84]], [[0, 1, 83], [2, 1, 83], [4, 1, 83], [6, 1, 84], [8, 3, 86]]]) } },
  { name: 'Refreng', bars: 4,
    drums: { 0: 'x...x...x...x...', 1: '....x.......x...', 2: '....x.......x...', 3: 'x.o.x.o.x.o.x.oo', 4: '..x...x...x...x.', 7: ['x...............', '................', '................', '................'] },
    notes: { 1: slapBass([29, 31, 28, 33]), 2: stabs([Fb_, Gb_, Eb_, Ab_], .8), 3: inBars(NEON) } },
  { name: 'Refreng 2', bars: 4,
    drums: { 0: 'x...x...x...x...', 1: ['....x.......x...', '....x.......x...', '....x.......x...', '....x.......x.xx'], 2: '....x.......x...', 3: 'x.o.x.o.x.o.x.oo', 4: '..x...x...x...x.', 5: ['................', '..........x..x..', '................', '................'] },
    notes: { 1: slapBass([29, 31, 28, 33]), 2: stabs([Fb_, Gb_, Eb_, Ab_], .8), 3: inBars(NEON_HIGH) } },
  { name: 'Bro', bars: 4,
    drums: { 3: ['x...x...x...x...', 'x...x...x...x...', 'x...x...x...x...', 'x.x.x.x.x.x.xxxx'], 6: '........x.......', 7: ['x...............', '................', '................', '................'] },
    notes: { 1: inBars([33, 28, 29, 31].map(r => [[0, 12, r]])), 2: inBars([Ab_, Eb_, Fb_, Gb_].map(c => c.map(n => [0, 15, n, .5]))),
      3: inBars([[[0, 4, 84], [6, 2, 83], [8, 4, 81]], [[0, 4, 79], [8, 4, 76]], [[0, 4, 81], [6, 2, 79], [8, 4, 77]], [[0, 4, 79], [8, 2, 81], [12, 2, 83]]]) } },
];
// Trommer: streng per lyd, x = slag, o = svakt slag. En liste gir ulikt mønster i hver takt
// vol er målt slik at beatene er omtrent like sterke
const EXAMPLES = {
  'Hip-hop': { bpm: 88, swing: .2, vol: { 0: .9 }, drums: { 0: 'x......x..x.....', 1: '....x.......x...', 3: 'x.o.x.o.x.o.x.o.' } },
  'House': { bpm: 124, vol: { 0: .65 }, drums: { 0: 'x...x...x...x...', 2: '....x.......x...', 3: 'x.o.x.o.x.o.x.o.', 4: '..x...x...x...x.' }, inst: { 0: 'tr909' } },
  'Rock': { bpm: 112, vol: { 0: .95 }, drums: { 0: 'x.......x.x.....', 1: '....x.......x...', 3: 'x.x.x.x.x.x.x.x.' }, inst: { 0: 'acoustic', 1: 'ebass', 2: 'rockgtr', 3: 'rockgtr' } },
  'Trap': { bpm: 140, vol: { 0: .45 }, drums: { 0: 'x.....x...x.....', 2: '........x.......', 3: 'x.x.x.xxx.x.xoxo' }, inst: { 0: 'tr808', 1: 'sub' } },
  'Lo-fi': { bpm: 76, swing: .3, vol: { 0: 1 }, drums: { 0: ['x.....x...x.....', 'x..x......x.....'], 1: '....x.......x...', 3: 'x.o.x.o.x.o.x.oo' }, inst: { 0: 'kitlofi', 1: 'ebass', 2: 'piano', 3: 'kalimba' } },
  'Funk': { bpm: 104, vol: { 0: .95 }, drums: { 0: ['x.x.......x..x..', 'x.x....x..x.....'], 1: '....x..o.o..x..o', 3: 'xoxoxoxoxoxoxo..', 4: '..............x.' }, inst: { 0: 'acoustic', 1: 'ebass', 2: 'organ', 3: 'brass' } },
  'Disco': { bpm: 118, vol: { 0: .9 }, drums: { 0: 'x...x...x...x...', 1: '....x.......x...', 2: '....x.......x...', 3: 'xo..xo..xo..xo..', 4: '..x...x...x...x.' }, inst: { 0: 'acoustic', 1: 'ebass', 2: 'strings', 3: 'brass' } },
  'Techno': { bpm: 132, vol: { 0: .65 }, drums: { 0: 'x...x...x...x...', 2: '....x.......x...', 3: 'oo.ooo.ooo.ooo.o', 4: '..x...x...x...x.', 6: ['...x..x....x..x.', '...x..x..x.x..x.'] }, inst: { 0: 'tr909', 1: 'acid', 2: 'stab', 3: 'supersaw' } },
  'Drum and bass': { bpm: 174, vol: { 0: .9 }, drums: { 0: ['x.........x.....', 'x.........x..x..'], 1: ['....x..o.o..x...', '....x..o.o..x..o'], 3: 'x.x.x.x.x.x.x.x.' }, inst: { 0: 'acoustic', 1: 'reese', 2: 'pad', 3: 'bell' } },
  'Reggaeton': { bpm: 94, vol: { 0: .7 }, drums: { 0: 'x...x...x...x...', 1: '...x..x....x..x.', 3: 'x.o.x.o.x.o.x.o.' }, inst: { 0: 'tr909', 1: 'sub', 2: 'pluck', 3: 'flute' } },
  'Reggae': { bpm: 74, swing: .2, vol: { 0: 1 }, drums: { 0: '........x.......', 3: ['x.o.x.o.x.o.x.o.', 'x.o.x.o.x.o.x...'], 4: ['................', '..............x.'], 6: '........x.......' }, inst: { 0: 'acoustic', 1: 'ebass', 2: 'organ', 3: 'guitar' } },
  // Am–F–C–G. Bass, akkorder og melodi deler rytmen 3-3-2, og trommene har en overgang i siste takt
  'Pop': {
    bpm: 104, swing: .12, bars: 4, scale: 'minor', key: 9, inst: { 0: 'tr909', 1: 'bass', 2: 'grand', 3: 'pluck' }, vol: { 0: .7, 3: .9 },
    drums: {
      0: ['x..x..x...x.....', 'x..x..x...x..x..', 'x..x..x...x.....', 'x..x..x...x.x...'],
      1: ['....x.......x...', '....x.......x..o', '....x.......x...', '....x.......x.xx'],
      2: ['............x...', '............x...', '............x...', '............x...'],
      3: ['..o.x.oox.o.x...', 'x.o.x.o.x.oox.xo', 'x.o.x.oox.o.x...', 'x.o.x.o.x.o.....'],
      4: ['..............x.', '................', '..............x.', '................'],
      5: ['................', '................', '................', '..........o..x.x'],
      7: ['x...............', '................', '................', '................'],
    },
    notes: {
      1: [[0, 2, 33], [3, 2, 33], [6, 3, 33], [10, 2, 45], [12, 2, 40], [14, 2, 31], [16, 2, 29], [19, 2, 29], [22, 3, 29], [26, 2, 41], [28, 2, 36], [30, 2, 35], [32, 2, 36], [35, 2, 36], [38, 3, 36], [42, 2, 48], [44, 2, 43], [46, 2, 33], [48, 2, 31], [51, 2, 31], [54, 3, 31], [58, 2, 43], [60, 2, 38], [62, 2, 35]],
      2: [[0, 3, 57], [0, 3, 60], [0, 3, 64], [0, 3, 67], [3, 3, 57], [3, 3, 60], [3, 3, 64], [3, 3, 67], [6, 6, 57], [6, 6, 60], [6, 6, 64], [6, 6, 67], [14, 2, 57], [14, 2, 60], [14, 2, 64], [14, 2, 67], [16, 3, 57], [16, 3, 60], [16, 3, 64], [16, 3, 65], [19, 3, 57], [19, 3, 60], [19, 3, 64], [19, 3, 65], [22, 6, 57], [22, 6, 60], [22, 6, 64], [22, 6, 65], [30, 2, 57], [30, 2, 60], [30, 2, 64], [30, 2, 65], [32, 3, 55], [32, 3, 60], [32, 3, 64], [32, 3, 67], [35, 3, 55], [35, 3, 60], [35, 3, 64], [35, 3, 67], [38, 6, 55], [38, 6, 60], [38, 6, 64], [38, 6, 67], [46, 2, 55], [46, 2, 60], [46, 2, 64], [46, 2, 67], [48, 3, 55], [48, 3, 59], [48, 3, 62], [48, 3, 67], [51, 3, 55], [51, 3, 59], [51, 3, 62], [51, 3, 67], [54, 6, 55], [54, 6, 59], [54, 6, 62], [54, 6, 67], [62, 2, 55], [62, 2, 59], [62, 2, 62], [62, 2, 67]],
      3: [[0, 3, 76], [3, 3, 79], [6, 2, 76], [8, 2, 74], [10, 2, 72], [12, 4, 74], [16, 3, 72], [19, 3, 76], [22, 2, 72], [24, 2, 69], [26, 2, 72], [28, 4, 69], [32, 3, 76], [35, 3, 79], [38, 2, 81], [40, 2, 79], [42, 2, 76], [44, 4, 79], [48, 3, 74], [51, 3, 79], [54, 2, 74], [56, 2, 71], [58, 2, 72], [60, 2, 74], [62, 2, 71]],
    },
  },
  // Viser låtdeler. Bare hvite tangenter, så det er lett å spille med
  'Dansefot': { bpm: 122, swing: .1, key: 9, inst: { 0: 'tr909', 1: 'bass', 2: 'grand', 3: 'brass' }, vol: { 0: .65, 1: .8, 2: .6, 3: .95 }, parts: DANSEFOT, order: [0, 1, 1, 2, 3, 4, 5, 2, 3, 4, 0] },
  '8-bit-eventyr': { bpm: 150, key: 0, scale: 'major', inst: { 0: 'kit8', 1: 'chip', 2: 'chip', 3: 'chip' }, vol: { 0: .52, 1: .9, 2: .7, 3: 1 }, parts: SPILL, order: [0, 1, 2, 1, 2, 3, 3, 4, 1, 2] },
  'Ekkorom': { bpm: 122, key: 9, pump: .7, inst: { 0: 'tr909', 1: 'donk', 2: 'supersaw', 3: 'marimba' }, vol: { 0: .68, 1: .57, 2: .87, 3: .95 },
    reverb: { 0: .3, 2: .65, 3: .55 }, echo: { 3: .7 }, parts: EKKOROM, order: [0, 1, 1, 2, 3, 4, 5, 2, 3, 4, 0] },
  'Neonlys': { bpm: 118, key: 0, scale: 'major', pump: .4, inst: { 0: 'kit80', 1: 'slap', 2: 'obrass', 3: 'pizz' }, vol: { 0: .71, 1: .68, 2: .7, 3: .9 },
    reverb: { 0: .35, 2: .5, 3: .6 }, echo: { 3: .45 }, parts: NEONLYS, order: [0, 1, 1, 2, 3, 4, 5, 2, 3, 4, 4] },
  'Tom låt': {},
};
function exampleSong(x) {
  const s = newSong();
  for (const k of ['bpm', 'swing', 'pump', 'bars', 'scale', 'key']) if (x[k] != null) s[k] = x[k];
  for (const [i, inst] of Object.entries(x.inst || {})) s.tracks[i].inst = inst;
  for (const k of ['vol', 'reverb', 'echo']) for (const [i, v] of Object.entries(x[k] || {})) s.tracks[i][k] = v;
  const partNotes = (p, bars) => {
    const tracks = [[], [], [], []];
    for (const [n, pat] of Object.entries(p.drums || {}))
      for (let b = 0; b < bars; b++) [...(Array.isArray(pat) ? pat[b % pat.length] : pat)].forEach((ch, i) => ch !== '.' && tracks[0].push({ t: b * 16 + i, d: 1, n: +n, v: ch === 'x' ? .85 : .4 }));
    for (const [i, list] of Object.entries(p.notes || {})) tracks[i] = list.map(([t, d, n, v = .75]) => ({ t, d, n, v }));
    return tracks;
  };
  if (x.parts) {
    s.tracks.forEach((tr, i) => setSweep(tr, x.parts[0].sweep?.[i]));
    s.bars = x.parts[0].bars; s.part = 0; s.order = [...x.order];
    s.parts = x.parts.map((p, i) => i ? { name: p.name, bars: p.bars, notes: partNotes(p, p.bars), ...(p.sweep && { sweeps: [...p.sweep] }) } : { name: p.name });
  }
  partNotes(x.parts ? x.parts[0] : x, s.bars).forEach((notes, i) => { s.tracks[i].notes = notes; });
  return s;
}

let song = withFx(store.get('song', null) || exampleSong(EXAMPLES['Hip-hop']));
let sel = 0, page = 0, view = 'lag', kbLow = 60, noteLen = 2;
let ui = { keys: false, lock: false, chord: true, click: true, parts: false, arp: '', arpRate: 2, ...store.get('ui', {}) };
const loopLen = () => song.bars * 16;
const startStep = (n, len = loopLen()) => mod(song.quant ? Math.round(n.t) : Math.floor(n.t), len);

const clean = (k, v) => k[0] === '_' ? undefined : v;
const undoStack = [];
function checkpoint() {
  const snapshot = JSON.stringify(song, clean);
  if (undoStack.at(-1) !== snapshot) undoStack.push(snapshot);
  if (undoStack.length > 60) undoStack.shift();
  $('undo').disabled = false;
}
let saveTimer;
function changed() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 400); }
function saveNow() { store.set('song', JSON.parse(JSON.stringify(song, clean))); }
addEventListener('pagehide', saveNow);

const engine = new Engine(TRACKS.length);
const applyBuses = (e = engine, instant = false) => {
  song.tracks.forEach((t, i) => { e.setBus(i, t.vol, t.tone, instant); e.setFx(i, t.reverb, t.echo, instant); });
  e.setEchoTime(60 / song.bpm / 4, instant);
};
function loadSounds() {
  engine.kit = song.tracks[0].inst;
  for (const tr of song.tracks) engine.load(tr.inst).catch(() => { $('status').textContent = 'Fikk ikke lastet lyden. Bruker en synthlyd i stedet.'; });
}
function loadSong(s) {
  song = withFx(s); page = 0; loadSounds();
  // Ble låtdeler slått på av en låt som hadde flere, slås de av igjen når man går videre til en vanlig loop
  if (ui.partsAuto && !(s.parts?.length > 1)) { ui.parts = ui.partsAuto = false; store.set('ui', ui); }
  ensureParts();
  if (!ui.parts) playAll = false;
  TRACKS.forEach((_, i) => engine.silence(i));
  if (playing) rebase();
  applyBuses(); changed(); renderAll();
  if ($('partsDlg').open) { if (ui.parts) renderPartsDlg(); else $('partsDlg').close(); }
}

/* ---------- Låtdeler ---------- */
// Valgfritt (ui.parts). Delen man jobber med, ligger alltid i song.tracks og song.bars, så resten av appen ikke trenger
// å vite om deler. De andre ligger i song.parts som { name, bars, notes: [4 spor] }. song.order er rekkefølgen de spilles i.
const PART_NAMES = ['Vers', 'Refreng', 'Bro', 'Intro', 'Outro', 'Solo'], MAX_PARTS = 6, MAX_ORDER = 16;
let playAll = false;
function ensureParts() {
  if (ui.parts && !song.parts) { song.parts = [{ name: PART_NAMES[0] }]; song.part = 0; song.order = [0]; }
}
function movePart(s, p) {
  const from = s.parts[s.part], to = s.parts[p];
  if (from === to) return;
  from.bars = s.bars; from.notes = s.tracks.map(tr => tr.notes.map(({ t, d, n, v }) => ({ t, d, n, v })));
  if (s.tracks.some(tr => tr.sweep)) from.sweeps = s.tracks.map(tr => tr.sweep || '');
  s.bars = to.bars; s.tracks.forEach((tr, i) => { tr.notes = to.notes[i]; setSweep(tr, to.sweeps?.[i]); });
  delete to.bars; delete to.notes; delete to.sweeps;
  s.part = p;
}
// Filtersveip gjelder sporet i den delen man er i: 'open', 'close' eller ingenting
function setSweep(tr, kind) { if (kind === 'open' || kind === 'close') tr.sweep = kind; else delete tr.sweep; }
const partSweep = (p, i) => !song.parts || p === song.part ? song.tracks[i].sweep : song.parts[p].sweeps?.[i];
const partLen = p => (p === song.part ? song.bars : song.parts[p].bars) * 16;
const partNotes = (p, i) => !song.parts || p === song.part ? song.tracks[i].notes : song.parts[p].notes[i];
// Hvilken del steg k hører til, og hvor i delen det er
function place(k, all = playAll) {
  if (!all) return { part: song.part ?? 0, s: mod(k, loopLen()), len: loopLen() };
  let s = mod(k, song.order.reduce((sum, p) => sum + partLen(p), 0));
  for (const part of song.order) { const len = partLen(part); if (s < len) return { part, s, len }; s -= len; }
}

/* ---------- Avspilling ---------- */
let playing = false, recording = false, origin = 0, nextStep = 0, stepDur = 60 / song.bpm / 4, recordingEmpty = false;
const timeOf = k => origin + k * stepDur;
function rebase() {
  const t = timeOf(nextStep);
  stepDur = 60 / song.bpm / 4;
  origin = t - nextStep * stepDur;
}
function start(countIn) {
  unlock();
  stepDur = 60 / song.bpm / 4;
  nextStep = countIn ? -16 : 0;
  // _skip gjelder bare avspillingen tonen ble tatt opp i; nå telles stegene fra null igjen
  for (const tr of song.tracks) for (const n of tr.notes) delete n._skip;
  origin = engine.now + .1 - nextStep * stepDur;
  playing = true;
  tick(); renderTransport();
}
function stop() {
  stopRecording();
  playing = false;
  song.tracks.forEach((tr, i) => { engine.silence(i); engine.endSweep(i, tr.tone); });
  renderTransport(); showPlayhead(-1); showPart(-1);
  delete $('mark').dataset.beat;
  offerUpdate();
}
function startRecording() {
  setPlayAll(false); // opptak går alltid på den delen man ser
  checkpoint();
  recording = true; recordingEmpty = true;
  if (!playing) start(true);
  renderTransport();
}
function stopRecording() {
  if (!recording) return;
  for (const h of held.values()) closeRec(h);
  recording = false;
  if (recordingEmpty) { undoStack.pop(); $('undo').disabled = !undoStack.length; }
  changed(); renderTransport();
}
function tick() {
  if (!playing) return;
  const ahead = document.hidden ? 1.4 : .12; // bakgrunnsfaner får sjeldnere timere
  while (timeOf(nextStep) < engine.now + ahead) {
    if (timeOf(nextStep) > engine.now - .06) playStep(nextStep);
    nextStep++;
  }
}
setInterval(tick, 25);

function playStep(k) {
  const t = timeOf(k);
  if (k % 4 === 0 && (k < 0 || (recording && ui.click))) engine.click(t, k % 16 === 0);
  if (k >= 0) scheduleStep(engine, k, t, place(k));
}
function scheduleStep(engine, k, t, { part, s, len }, exporting) {
  song.tracks.forEach((tr, i) => {
    const sweep = partSweep(part, i);
    if (sweep) engine.sweep(i, sweep, tr.tone, s / len, (s + 1) / len, t, stepDur); else engine.endSweep(i, tr.tone, t);
    if (tr.mute) return;
    for (const n of partNotes(part, i)) {
      if (startStep(n, len) !== s || n._open || (k <= n._skip && !exporting)) continue;
      const late = song.quant ? (s % 2 ? song.swing * stepDur : 0) : (n.t - Math.floor(n.t)) * stepDur;
      if (i === 0) {
        engine.drum(n.n, n.v, t + late);
        if (n.n === 0 && song.pump) engine.pump(song.pump, t + late, stepDur);
      }
      else engine.note(i, tr.inst, n.n, n.v, t + late, Math.max(.05, n.d * stepDur * .96), false);
    }
  });
}

/* ---------- Spill og opptak ---------- */
const held = new Map(); // id -> { bus, raw, notes, voices, recs }
let sustain = false; const sustained = new Set();

// Hvor i loopen spilleren mente å treffe: det man hører er forsinket, så vi trekker fra det
const positionNow = ts => {
  const late = ts ? Math.min(.1, Math.max(0, (performance.now() - ts) / 1000)) : 0;
  return (engine.now - late - engine.latency - origin) / stepDur;
};
function record(track, n, v, pos) {
  if (!recording || pos < -1) return null;
  pos = Math.max(0, pos);
  const note = { t: mod(pos, loopLen()), d: 1, n, v, _skip: Math.round(pos), _from: pos, _open: track > 0 };
  const notes = song.tracks[track].notes;
  // Samme tone på samme sted erstattes i stedet for å dobles
  const dup = notes.findIndex(x => x.n === n && !x._open && startStep(x) === startStep(note));
  if (dup >= 0) notes.splice(dup, 1);
  notes.push(note);
  recordingEmpty = false;
  if (track === sel) paint();
  return note;
}
function closeRec(h, ts) {
  for (const r of h.recs) if (r._open) { r.d = Math.min(loopLen(), Math.max(.5, positionNow(ts) - r._from)); r._open = false; }
  if (h.recs.length) { changed(); if (h.bus === sel) paint(); }
}
function hitDrum(n, v, ts) {
  unlock();
  engine.drum(n, v, engine.now);
  if (record(0, n, v, positionNow(ts))) changed();
  if (sel === 0) {
    flash(n);
    $('status').textContent = DRUMS[n];
  }
}
function noteOn(id, raw, v, ts) {
  unlock();
  if (held.has(id)) noteOff(id);
  const learning = view === 'laer', tr = song.tracks[sel];
  const n = ui.lock && !learning ? snap(raw) : raw;
  const notes = sel === 2 && ui.chord && !learning ? chordFrom(n) : [n];
  if (ui.arp && !learning) {
    held.set(id, { bus: sel, raw, notes, voices: [], recs: [] });
    arpPress(id, notes, v); showHeld(n);
    return;
  }
  const pos = positionNow(ts);
  held.set(id, {
    bus: sel, raw, notes,
    voices: notes.map(x => engine.note(sel, tr.inst, x, v, engine.now, null, true)),
    recs: learning ? [] : notes.map(x => record(sel, x, v, pos)).filter(Boolean),
  });
  showHeld(n);
  if (learning) lessonInput(raw);
}
function noteOff(id, ts) {
  const h = held.get(id);
  if (!h) return;
  held.delete(id);
  closeRec(h, ts); arpRelease(id);
  if (sustain) h.voices.forEach(x => sustained.add(x)); else h.voices.forEach(x => x.off(engine.now));
  showHeld();
}
function setSustain(on) {
  sustain = on;
  if (!on) { sustained.forEach(v => v.off(engine.now)); sustained.clear(); arpDrop([...arp.keys].filter(([, k]) => k.up).map(([id]) => id)); }
}

/* ---------- Arpeggiator ---------- */
// Spiller tonene man holder inne, én og én. Går loopen, følger den takten der. Ellers starter den når man trykker
const ARP = { up: s => s, down: s => [...s].reverse(), updown: s => [...s, ...s.slice(1, -1).reverse()] };
// keys: id -> { notes, v, up }. up er sluppet, men holdt av pedalen. next er neste steg, og at er tiden for det når loopen står
const arp = { keys: new Map(), next: 0, at: 0, i: 0, first: true, ready: 0, free: true, pending: [] };
const arpDur = () => playing ? stepDur : 60 / song.bpm / 4;
const arpTime = () => (playing ? timeOf(arp.next) : arp.at) + (song.quant && arp.next % 2 ? song.swing * arpDur() : 0);
function arpAnchor() {
  const rate = ui.arpRate, now = engine.now;
  arp.free = !playing; arp.next = 0; arp.at = now;
  // Trykker man litt etter slaget, mente man det slaget
  if (playing) arp.next = Math.ceil((now - origin) / stepDur / rate - Math.min(.5, .35 + engine.latency / stepDur / rate)) * rate;
}
function arpAdvance() { arp.i++; arp.next += ui.arpRate; arp.at += ui.arpRate * arpDur(); }
function arpPlay() {
  const strength = new Map();
  for (const k of arp.keys.values()) for (const n of k.notes) strength.set(n, Math.max(k.v, strength.get(n) || 0));
  const seq = ARP[ui.arp]([...strength.keys()].sort((a, b) => a - b)), n = seq[arp.i % seq.length], v = strength.get(n);
  const t = Math.max(arpTime(), engine.now), now = engine.now;
  const voice = engine.note(sel, song.tracks[sel].inst, n, v, t, ui.arpRate * arpDur() * .96, 'arp');
  const rec = playing && arp.next >= 0 ? record(sel, n, v, arp.next) : null;
  if (rec) { rec.d = ui.arpRate; rec._open = false; changed(); paint(); }
  arp.pending = arp.pending.filter(p => p.t > now);
  if (!arp.first) arp.pending.push({ t, voice, rec });
  arp.first = false;
  arpAdvance();
}
function arpTick() {
  const now = engine.now;
  if (!arp.keys.size || now < arp.ready) return;
  if (arp.free === playing || (playing && Math.abs(arp.next - (now - origin) / stepDur) > 8)) arpAnchor();
  while (arpTime() < now + .1) if (arp.first || arpTime() > now - .06) arpPlay(); else arpAdvance();
}
setInterval(arpTick, 25);
function arpPress(id, notes, v) {
  const fresh = !arp.keys.size;
  arp.keys.set(id, { notes, v });
  if (fresh) {
    arp.i = 0; arp.first = true;
    arp.ready = engine.now + (notes.length > 1 ? 0 : .02); // fingrene treffer aldri helt samtidig
    arpAnchor();
  }
  arpTick();
}
function arpRelease(id) {
  const k = arp.keys.get(id);
  if (k && sustain) k.up = true; else if (k) arpDrop([id]);
}
function arpDrop(ids) {
  if (!ids.length) return;
  if (ids.length === arp.keys.size && arp.first) arpPlay(); // et kort trykk skal også høres
  for (const id of ids) arp.keys.delete(id);
  if (arp.keys.size) return;
  // Det som er planlagt, men ikke har begynt, skal verken høres eller bli med i opptaket
  const late = arp.pending.filter(p => p.t > engine.now + .005), gone = new Set(late.map(p => p.rec));
  for (const p of late) p.voice.kill();
  arp.pending = [];
  if (late.some(p => p.rec)) { song.tracks[sel].notes = song.tracks[sel].notes.filter(n => !gone.has(n)); changed(); paint(); }
}
function releaseAll() { for (const id of [...held.keys()]) noteOff(id); setSustain(false); }

// Kalles ved all aktivitet: trykk, taster og toner fra MIDI-keyboard
function unlock() {
  if (engine.ctx.state !== 'running') engine.ctx.resume();
  keepAwake();
}

// Hold skjermen på mens loopen går, og i fem minutter etter siste aktivitet
let wakeLock = null, wakePending = false, wakeTimer = null;
async function keepAwake() {
  clearTimeout(wakeTimer);
  wakeTimer = setTimeout(allowSleep, 5 * 60 * 1000);
  if (wakeLock || wakePending || !navigator.wakeLock || document.hidden) return;
  wakePending = true;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => { wakeLock = null; });
  } catch { /* f.eks. strømsparing: skjermen oppfører seg som vanlig */ }
  wakePending = false;
}
function allowSleep() {
  if (playing) return keepAwake();
  wakeTimer = null;
  wakeLock?.release();
}
// Låsen slippes av nettleseren når man bytter app, så den må tas på nytt
document.addEventListener('visibilitychange', () => { if (!document.hidden && (playing || wakeTimer)) keepAwake(); });
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* bare iOS */ }
for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, unlock, true);

/* ---------- MIDI ---------- */
const MIDI_DEFAULT = { pads: {}, cc: { 74: 'tone', 7: 'vol' } };
let midiMap = store.get('midi', null) || structuredClone(MIDI_DEFAULT);
let midi = null, learn = null; // learn: { pads: nr } eller { cc: navn }
const GM = { 35: 0, 36: 0, 37: 6, 38: 1, 39: 2, 40: 1, 41: 5, 42: 3, 43: 5, 44: 3, 45: 5, 46: 4, 47: 5, 48: 5, 49: 7, 50: 5, 51: 7 };
const WHITE_DRUM = { 0: 0, 2: 1, 4: 2, 5: 3, 7: 4, 9: 5, 11: 6 };

function onMidi(e) {
  const [st, d1, d2 = 0] = e.data, type = st & 0xf0, ch = (st & 15) + 1, ts = e.timeStamp;
  const id = `m${e.target.id}:${ch}:${d1}`;
  if (type === 0x90 && d2 > 0) {
    const key = ch + ':' + d1;
    if (learn?.pads != null) return learnPad(key);
    const v = d2 / 127;
    let drum = midiMap.pads[key];
    if (drum == null && ch === 10) drum = GM[d1] ?? d1 % 8;
    if (drum == null && sel === 0 && view !== 'laer') drum = WHITE_DRUM[d1 % 12] ?? 7;
    if (drum != null) hitDrum(drum, v, ts); else noteOn(id, d1, v, ts);
  } else if (type === 0x80 || type === 0x90) noteOff(id, ts);
  else if (type === 0xe0) engine.bend.offset.setTargetAtTime((((d2 << 7) | d1) - 8192) / 8192 * 200, engine.now, .005);
  else if (type === 0xb0) onController(d1, d2);
}
const KNOB_NAMES = { vol: 'volum', tone: 'mørk/lys', reverb: 'romklang', echo: 'ekko' }, FADERS = Object.keys(KNOB_NAMES);
// Ikke knotter: bankvalg, tillegg til andre meldinger, og 120-127 som er kommandoer
const isKnob = cc => cc < 120 && ![0, 6, 32, 38, 96, 97, 98, 99, 100, 101].includes(cc);
function onController(cc, value) {
  if (learn?.cc && isKnob(cc)) {
    // Vent til knotten faktisk er vridd litt, så et tilfeldig signal fra en annen ikke tar plassen
    learn.seen ??= {};
    learn.seen[cc] ??= value;
    if (Math.abs(value - learn.seen[cc]) < 4) return;
    const before = midiMap.cc[cc];
    for (const k in midiMap.cc) if (midiMap.cc[k] === learn.cc) delete midiMap.cc[k];
    midiMap.cc[cc] = learn.cc; store.set('midi', midiMap);
    $('learnMsg').textContent = `Knotten styrer nå ${KNOB_NAMES[learn.cc]} på sporet du har valgt.`
      + (before && before !== learn.cc ? ` Den styrte ${KNOB_NAMES[before]} før.` : '');
    learn = null;
  }
  const target = isKnob(cc) && midiMap.cc[cc]; // egne valg går foran pedal og vibrato
  if (target) {
    song.tracks[sel][target] = value / 127;
    applyBuses(); changed(); syncSetup();
    if (!$('midiDlg').open) toast(`${KNOB_NAMES[target][0].toUpperCase() + KNOB_NAMES[target].slice(1)} på ${TRACKS[sel].name.toLowerCase()}: ${Math.round(value / 1.27)} %`, 1200);
  } else if (cc === 64) setSustain(value >= 64);
  else if (cc === 120 || cc === 123) releaseAll();
  else if (cc === 1) engine.vibrato.gain.setTargetAtTime(value / 127 * 45, engine.now, .01);
  const does = target ? `styrer ${KNOB_NAMES[target]} på ${TRACKS[sel].name.toLowerCase()}` : cc === 64 ? 'pedal' : cc === 1 ? 'vibrato' : 'ikke koblet til noe';
  $('knobInfo').textContent = `Mottar: CC ${cc}, verdi ${value} (${does})`;
}
function learnPad(key) {
  for (const k in midiMap.pads) if (midiMap.pads[k] === learn.pads && k !== key) delete midiMap.pads[k];
  midiMap.pads[key] = learn.pads;
  engine.drum(learn.pads, .8, engine.now);
  learn = learn.pads < 7 ? { pads: learn.pads + 1 } : null;
  if (!learn) store.set('midi', midiMap);
  $('learnMsg').textContent = learn ? 'Slå på paden for: ' + DRUMS[learn.pads] : 'Ferdig! Padsene er klare.';
}
async function connectMidi() {
  if (!navigator.requestMIDIAccess) return renderMidi();
  try {
    midi = await navigator.requestMIDIAccess();
    midi.onstatechange = bindMidi;
    bindMidi();
  } catch { renderMidi('Nettleseren fikk ikke lov til å bruke MIDI. Gi tillatelse ved adressefeltet, og prøv igjen.'); }
}
const midiInputs = () => midi ? [...midi.inputs.values()].filter(i => i.state === 'connected' && !/midi through/i.test(i.name)) : [];
function bindMidi() {
  if (!midiInputs().length) releaseAll();
  midiInputs().forEach(i => { i.onmidimessage = onMidi; });
  renderMidi();
}
function renderMidi(error) {
  const inputs = midiInputs();
  $('midiDot').classList.toggle('on', inputs.length > 0);
  $('menuBtn').classList.toggle('midi', inputs.length > 0);
  $('midiTip').hidden = !midi || inputs.length > 0;
  $('midiConnect').hidden = !!midi || !navigator.requestMIDIAccess;
  $('midiStatus').textContent = error
    || (!navigator.requestMIDIAccess ? 'Denne nettleseren støtter ikke MIDI-keyboard. Bruk Chrome, Edge eller Firefox på PC. Du kan fortsatt spille på skjermen.'
      : inputs.length ? 'Tilkoblet: ' + inputs.map(i => i.name).join(', ')
      : midi ? 'Fant ingen keyboard. Koble det til med USB og slå det på, så dukker det opp her.'
      : 'Koble keyboardet til med USB, og trykk «Koble til».');
}
$('midiConnect').onclick = connectMidi;
$('learnPads').onclick = () => { connectMidiIfNeeded(); learn = { pads: 0 }; $('learnMsg').textContent = 'Slå på paden for: ' + DRUMS[0]; };
for (const [id, cc] of [['learnVol', 'vol'], ['learnTone', 'tone'], ['learnReverb', 'reverb'], ['learnEcho', 'echo']])
  $(id).onclick = () => { connectMidiIfNeeded(); learn = { cc }; $('learnMsg').textContent = `Vri på knotten som skal styre ${KNOB_NAMES[cc]}.`; };
$('resetMidi').onclick = () => { midiMap = structuredClone(MIDI_DEFAULT); learn = null; store.set('midi', midiMap); $('learnMsg').textContent = 'Nullstilt.'; };
$('midiDlg').addEventListener('close', () => { if (learn?.pads) store.set('midi', midiMap); learn = null; $('learnMsg').textContent = ''; });
function connectMidiIfNeeded() { if (!midi) connectMidi(); }

/* ---------- Spor og rutenett ---------- */
const narrow = matchMedia('(max-width: 699px)');
const compact = matchMedia('(max-width: 699px), (max-height: 500px)'); // mobil, begge veier
const pageSize = () => narrow.matches ? 8 : 16;
let rowsKey = '', rowNotes = [], cells = []; // cells[rad][kolonne]

const MUTE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path fill="currentColor" d="M4 9v6h4l5 4V5L8 9z"/>';
function renderTracks() {
  $('tracks').replaceChildren(...TRACKS.map((t, i) => {
    const muted = song.tracks[i].mute;
    const box = el('div', 'track' + (i === sel ? ' sel' : '') + (muted ? ' muted' : ''));
    box.style.setProperty('--c', t.color);
    const pick = el('button', 'pick', t.name), mute = el('button', 'mute');
    pick.setAttribute('aria-pressed', i === sel);
    pick.onclick = () => selectTrack(i);
    mute.innerHTML = MUTE_SVG + (muted ? '<path d="M16 9l6 6M22 9l-6 6"/></svg>' : '<path d="M16 9q3 3 0 6M19 6q6 6 0 12"/></svg>');
    mute.setAttribute('aria-label', 'Demp ' + t.name); mute.setAttribute('aria-pressed', muted);
    mute.onclick = () => { song.tracks[i].mute = !muted; if (!muted) engine.silence(i); changed(); renderTracks(); };
    box.append(pick, mute);
    return box;
  }));
}
function selectTrack(i) {
  if (view === 'laer' && i === 0) setView('spill');
  releaseAll();
  sel = i;
  if (i) kbLow = TRACKS[i].kb;
  renderAll(); centerGrid();
}
function getRows() {
  if (sel === 0) return DRUMS.map((_, i) => i);
  const t = TRACKS[sel], set = new Set(song.tracks[sel].notes.map(n => n.n));
  for (let n = t.lo; n <= t.hi; n++) if (inScale(n)) set.add(n);
  return [...set].sort((a, b) => b - a);
}
function buildGrid(rows) {
  const size = pageSize(), grid = $('grid'), top = grid.scrollTop;
  rowNotes = rows; cells = [];
  grid.style.setProperty('--cols', size);
  grid.style.setProperty('--hit', TRACKS[sel].color);
  grid.replaceChildren(...rows.map((n, r) => {
    const label = sel === 0 ? (narrow.matches ? DRUMS_SHORT : DRUMS)[n] : NOTE[n % 12] + (Math.floor(n / 12) - 1);
    const row = el('div', 'grow' + (sel ? ' mel' : '') + (sel && mod(n - song.key, 12) === 0 ? ' root' : ''));
    row.append(el('span', '', sel === 0 ? DRUMS_SHORT[n] : label));
    cells.push(Array.from({ length: size }, (_, c) => {
      const b = el('button', 'cell');
      if (Math.floor(c / 4) % 2) b.classList.add('alt');
      if (c % 4 === 0 && c) b.classList.add('q');
      if (sel === 0) b.style.setProperty('--hit', BEAT[Math.floor((page * size + c) / 4) % 4]);
      b.setAttribute('aria-label', `${label}, steg ${page * size + c + 1}`);
      b.onclick = () => toggleCell(r, page * size + c);
      row.append(b);
      return b;
    }));
    return row;
  }));
  grid.scrollTop = top;
}
function paint() {
  const rows = getRows(), key = [sel, page, pageSize(), song.key, song.scale, rows].join('|');
  if (key !== rowsKey) { rowsKey = key; buildGrid(rows); }
  const size = pageSize(), from = page * size;
  const state = new Map();
  for (const n of song.tracks[sel].notes) {
    if (n.t >= loopLen()) continue;
    const s = startStep(n), len = sel ? Math.max(1, Math.round(n.d)) : 1;
    for (let i = 0; i < len; i++) {
      const k = n.n + ':' + (s + i);
      if (i === 0) state.set(k, n.v < .5 ? 'soft' : 'on'); else if (!state.has(k)) state.set(k, 'tail');
    }
  }
  rowNotes.forEach((n, r) => cells[r].forEach((b, c) => {
    const s = state.get(n + ':' + (from + c));
    b.classList.toggle('on', s === 'on' || s === 'soft');
    b.classList.toggle('soft', s === 'soft');
    b.classList.toggle('tail', s === 'tail');
    b.setAttribute('aria-pressed', !!s);
  }));
}
function toggleCell(r, step) {
  const tr = song.tracks[sel], n = rowNotes[r];
  const hit = tr.notes.find(x => x.n === n && step >= startStep(x) && step < startStep(x) + (sel ? Math.max(1, Math.round(x.d)) : 1));
  const chord = sel === 2 && ui.chord;
  checkpoint();
  if (hit) {
    const s = startStep(hit);
    tr.notes = tr.notes.filter(x => chord ? startStep(x) !== s : x !== hit);
  } else {
    const notes = chord ? chordFrom(n) : [n], d = sel ? Math.min(noteLen, loopLen() - step) : 1;
    tr.notes = tr.notes.filter(x => !(notes.includes(x.n) && startStep(x) === step));
    for (const x of notes) tr.notes.push({ t: step, d, n: x, v: .8 });
    if (!playing) notes.forEach(x => sel ? engine.note(sel, tr.inst, x, .8, engine.now, .25, false) : engine.drum(x, .8, engine.now));
  }
  changed(); paint();
}
function centerGrid() {
  const grid = $('grid');
  if (sel === 0) { grid.scrollTop = 0; return; }
  const used = song.tracks[sel].notes.map(n => n.n);
  const target = used.length ? (Math.max(...used) + Math.min(...used)) / 2 : TRACKS[sel].kb + 6;
  const r = rowNotes.findIndex(n => n <= target);
  const row = grid.children[Math.max(0, r)];
  if (row) grid.scrollTop = row.offsetTop - grid.offsetTop - grid.clientHeight / 2;
}
function renderPages() {
  const count = loopLen() / pageSize();
  page = Math.min(page, count - 1);
  // På mobil er en side en halv takt: 1a og 1b er første og andre halvdel av takt 1
  const half = pageSize() === 8, pairs = [];
  for (let i = 0; i < count && count > 1; i++) {
    const bar = half ? Math.floor(i / 2) + 1 : i + 1;
    const b = el('button', i === page ? 'sel' : '', half ? bar + 'ab'[i % 2] : bar);
    b.setAttribute('aria-label', `Takt ${bar}` + (half ? (i % 2 ? ', andre halvdel' : ', første halvdel') : ''));
    b.setAttribute('aria-pressed', i === page);
    b.onclick = () => { page = i; renderPages(); paint(); };
    if (!half || i % 2 === 0) pairs.push(el('div', 'pair'));
    pairs.at(-1).append(b);
  }
  $('pages').replaceChildren(...pairs);
  $('pages').classList.toggle('many', half && count > 4);
}
let lastHead = -1;
function showPlayhead(step) {
  if (step === lastHead) return;
  lastHead = step;
  const size = pageSize(), c = step - page * size;
  for (const row of cells) row.forEach((b, i) => b.classList.toggle('now', step >= 0 && i === c));
  $('pages').querySelectorAll('button').forEach((b, i) => b.classList.toggle('now', step >= 0 && i === Math.floor(step / size)));
}
(function frame() {
  if (playing) {
    const pos = (engine.now - engine.latency - origin) / stepDur;
    const count = pos < 0 && recording ? Math.min(4, Math.ceil(-pos / 4)) : 0;
    if (count) $('rec').dataset.count = count; else delete $('rec').dataset.count;
    if (pos < 0 && recording) $('status').textContent = 'Gjør deg klar … ' + Math.min(4, Math.ceil(-pos / 4));
    else if (/^Gjør/.test($('status').textContent)) $('status').textContent = 'Spill!';
    const at = place(Math.floor(pos));
    showPlayhead(pos < 0 || at.part !== (song.part ?? 0) ? -1 : at.s);
    showPart(pos < 0 ? -1 : at.part);
    const beat = String(mod(Math.floor(pos / 4), 4));
    if ($('mark').dataset.beat !== beat) $('mark').dataset.beat = beat;
  }
  requestAnimationFrame(frame);
})();

/* ---------- Tangenter og pads ---------- */
// keyList har alle tangentene; samme tone kan finnes i begge rader
let keyList = [], keyEls = new Map(), pcOctave = 60;
function renderKeys() {
  const box = $('keys');
  document.body.classList.toggle('showkeys', ui.keys);
  $('keysToggle').querySelector('use').setAttribute('href', sel ? '#i-keys' : '#i-grid');
  $('keysToggle').lastElementChild.textContent = ui.keys ? 'Skjul' : sel ? 'Vis tangenter' : 'Vis trommepads';
  $('keysToggle').setAttribute('aria-expanded', ui.keys);
  keyEls = new Map(); keyList = [];
  box.style.setProperty('--accent', TRACKS[sel].color);
  box.classList.toggle('pads', sel === 0);
  $('octaves').hidden = sel === 0;
  $('chordWrap').hidden = sel !== 2 || view === 'laer';
  // De skriver toner inn i sporet, så de hører til der man ser rutenettet
  $('openProgs').hidden = sel !== 2 || view !== 'lag';
  $('openBass').hidden = sel !== 1 || view !== 'lag';
  $('openArp').hidden = sel === 0 || view === 'laer';
  box.replaceChildren();
  if (sel === 0) {
    (narrow.matches ? DRUMS_SHORT : DRUMS).forEach((name, i) => {
      const p = el('div', 'pad', name); p.dataset.n = i; p.style.setProperty('--hit', BEAT[i % 4]);
      keyEls.set(i, p); box.append(p);
    });
    return;
  }
  const onlyScale = ui.lock && view !== 'laer';
  const isWhite = n => !NOTE[mod(n, 12)].includes('#');
  const isMain = n => onlyScale ? inScale(n) : isWhite(n);
  const count = Math.max(8, Math.min(29, Math.floor(box.clientWidth / 42)));
  // Høy, smal skjerm: to rader med en oktav mellom i stedet for lange, strakte tangenter. Lyseste rad øverst
  const rows = view === 'spill' && narrow.matches && box.clientHeight >= 300 ? 2 : 1;
  const span = count / (onlyScale ? SCALES[song.scale].pcs.length : 7) * 12 + (rows - 1) * 12;
  const highest = Math.max(60, Math.floor((127 - span) / 12) * 12); // ikke forbi den øverste MIDI-tonen
  kbLow = Math.max(24, Math.min(highest, kbLow));
  for (let r = rows - 1; r >= 0; r--) {
    const row = el('div', 'kbrow'), main = [];
    for (let n = kbLow + r * 12; main.length < count && n < 128; n++) if (isMain(n)) main.push(n);
    const w = 100 / main.length;
    const add = (n, cls, text, left, width) => {
      const k = el('div', `key ${cls}${inScale(n) ? ' in' : ''}`, text);
      k.style.left = left + '%'; k.style.width = width + '%'; k.dataset.n = n;
      keyEls.set(n, k); keyList.push([n, k]); row.append(k);
    };
    main.forEach((m, i) => {
      add(m, 'w', NOTE[m % 12] + (m % 12 === 0 ? m / 12 - 1 : ''), i * w, w);
      const next = m + 1;
      if (!onlyScale && !isWhite(next) && i < main.length - 1)
        add(next, 'b', w * box.clientWidth / 100 > 44 ? NOTE[next % 12] : '', (i + 1) * w - w * .31, w * .62);
    });
    box.append(row);
  }
  const pitch = n => NOTE[n % 12] + (Math.floor(n / 12) - 1);
  $('octRange').textContent = pitch(Math.min(...keyEls.keys())) + '–' + pitch(Math.max(...keyEls.keys()));
  $('octDown').disabled = kbLow <= 24;
  $('octUp').disabled = kbLow >= highest;
  showHeld(); showTarget();
}
function flash(n) {
  const p = keyEls.get(n);
  if (!p) return;
  p.classList.add('down');
  clearTimeout(p._t); p._t = setTimeout(() => p.classList.remove('down'), 110);
}
function showHeld(focus) {
  if (sel === 0) return;
  // Følg med hvis keyboardet spiller utenfor det som vises
  if (focus != null && !keyEls.has(focus)) { kbLow = Math.floor(focus / 12) * 12; renderKeys(); }
  const all = [...held.values()].flatMap(h => h.notes), down = new Set(all);
  for (const [n, k] of keyList) k.classList.toggle('down', down.has(n));
  if (all.length) $('status').textContent = nameNotes(all);
}
const pointers = new Map();
let lastKeyTouch = -Infinity; // når skjermtangentene sist ble rørt
function pointerKey(e) {
  const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('#keys [data-n]');
  return hit ? +hit.dataset.n : null;
}
$('keys').addEventListener('pointerdown', e => {
  e.preventDefault();
  lastKeyTouch = e.timeStamp; // også i mellomrommet mellom radene
  const n = pointerKey(e);
  if (n == null) return;
  pointers.set(e.pointerId, n);
  if (sel === 0) hitDrum(n, .85, e.timeStamp); else noteOn('p' + e.pointerId, n, .8, e.timeStamp);
});
addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId) || sel === 0) return;
  const n = pointerKey(e);
  if (n == null || n === pointers.get(e.pointerId)) return;
  pointers.set(e.pointerId, n);
  noteOn('p' + e.pointerId, n, .8, e.timeStamp);
});
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => { if (pointers.delete(e.pointerId)) { lastKeyTouch = e.timeStamp; noteOff('p' + e.pointerId, e.timeStamp); } });
$('keys').addEventListener('contextmenu', e => e.preventDefault());
$('keysToggle').onclick = () => { releaseAll(); ui.keys = !ui.keys; store.set('ui', ui); renderKeys(); };
function shiftOctave(dir) {
  kbLow += dir * 12;
  renderKeys();
  // Tangentene ser like ut i alle oktaver, så bevegelsen viser at noe skjedde
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const row of $('keys').children) row.animate([{ transform: `translateX(${dir * 60}px)`, opacity: .3 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' });
}
$('octDown').onclick = () => shiftOctave(-1);
$('octUp').onclick = () => shiftOctave(1);

const PC_KEYS = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12 };
addEventListener('keydown', e => {
  if (e.repeat && (e.code === 'Space' || e.code in PC_KEYS) && !e.target.closest('input, select, dialog')) return e.preventDefault();
  const picking = ($('instDlg').open || $('arpDlg').open) && e.code in PC_KEYS; // man kan spille mens man velger lyd
  if (e.repeat || e.altKey || !picking && e.target.closest('dialog, select, input:not([type=checkbox]):not([type=range])')) return;
  if ((e.ctrlKey || e.metaKey)) { if (e.code === 'KeyZ') { e.preventDefault(); undo(); } return; }
  if (e.code === 'Space') { e.preventDefault(); playing ? stop() : start(); }
  else if (e.code === 'KeyR') $('rec').click();
  else if (/^Digit[1-8]$/.test(e.code)) hitDrum(e.code.slice(5) - 1, .85, e.timeStamp);
  else if (e.code in PC_KEYS) {
    const n = PC_KEYS[e.code];
    if (sel === 0) hitDrum(WHITE_DRUM[n % 12] ?? 7, .85, e.timeStamp);
    else noteOn('k' + e.code, Math.ceil(kbLow / 12) * 12 + n, .8, e.timeStamp);
  }
});
// Mellomrom på en fokusert knapp skal bare starte/stoppe, ikke også trykke på knappen
addEventListener('keyup', e => {
  if (e.code === 'Space' && !e.target.closest('dialog, select, input')) e.preventDefault();
  noteOff('k' + e.code, e.timeStamp);
});
addEventListener('blur', releaseAll);

/* ---------- Lær ---------- */
const LESSONS = [
  { name: 'Fem fingre', text: 'Legg høyre tommel på C og én finger på hver hvite tangent bortover. Trykk på den gule tangenten.', fingers: true, notes: 'C D E F G F E D C E G E C' },
  { name: 'Mary hadde et lite lam', text: 'Samme håndstilling, tommelen på C.', fingers: true, notes: 'E D C D E E E D D D E G G E D C D E E E E D D E D C' },
  { name: 'Ode til gleden', text: 'Beethoven! Fortsatt med tommelen på C.', fingers: true, notes: 'E E F G G F E D C C D E E D D E E F G G F E D C C D E D C C' },
  { name: 'Lisa gikk til skolen', text: 'Her må lillefingeren strekke seg opp til A.', notes: 'C D E F G G A A A A G A A A A G F F F F E E D D D D C' },
  { name: 'Dine første akkorder', text: 'Hold tre tangenter samtidig: hopp over én hvit tangent mellom hver finger.', notes: 'C-E-G F-A-C C-E-G G-B-D C-E-G' },
  { name: 'Fire akkorder til tusen låter', text: 'C, G, Am og F går igjen i utrolig mange poplåter. Prøv dem på akkordsporet etterpå!', notes: 'C-E-G G-B-D A-C-E F-A-C C-E-G G-B-D A-C-E F-A-C' },
].map(l => ({
  ...l,
  steps: l.notes.split(' ').map(s => s.split('-').reduce((out, name) => {
    let n = 60 + NOTE.indexOf(name);
    while (out.length && n < out.at(-1)) n += 12;
    return [...out, n];
  }, [])),
}));
let lesson = 0, lessonPos = 0;
function renderLesson() {
  const l = LESSONS[lesson];
  $('lessonText').textContent = l.text;
  $('chips').replaceChildren(...l.steps.map((s, i) => {
    const c = el('div', 'chip' + (i < lessonPos ? ' done' : i === lessonPos ? ' cur' : ''), nameNotes(s));
    if (l.fingers) c.append(el('small', '', 'finger ' + ({ 60: 1, 62: 2, 64: 3, 65: 4, 67: 5 })[s[0]]));
    else if (s.length > 1) c.append(el('small', '', s.map(n => NOTE[n % 12]).join(' ')));
    return c;
  }));
  $('chips').children[lessonPos]?.scrollIntoView({ block: 'nearest' });
  showTarget();
}
function showTarget() {
  const t = view === 'laer' ? LESSONS[lesson].steps[lessonPos] || [] : [];
  const exact = t.every(n => keyEls.has(n)), pcs = t.map(n => n % 12);
  for (const [n, k] of keyList) k.classList.toggle('target', sel > 0 && (exact ? t.includes(n) : pcs.includes(n % 12)));
}
// Alle oktaver godtas, så øvelsene virker også på små keyboard
function lessonInput(n) {
  const t = LESSONS[lesson].steps[lessonPos];
  if (!t) return;
  const want = t.map(x => x % 12), down = new Set([...held.values()].map(h => h.raw % 12));
  if (!want.includes(n % 12)) { $('lessonMsg').textContent = `Det var ${NOTE[n % 12]}. Prøv ${want.map(p => NOTE[p]).join(' + ')}.`; return; }
  if (!want.every(p => down.has(p))) { $('lessonMsg').textContent = 'Hold den, og legg til resten.'; return; }
  lessonPos++;
  const left = LESSONS[lesson].steps.length - lessonPos;
  $('lessonMsg').textContent = left ? '' : 'Du klarte hele! Prøv en gang til litt raskere, eller velg neste øvelse.';
  renderLesson();
}
const restartLesson = () => { lessonPos = 0; $('lessonMsg').textContent = ''; renderLesson(); };
LESSONS.forEach((l, i) => $('lesson').append(new Option(l.name, i)));
$('lesson').onchange = e => { lesson = +e.target.value; restartLesson(); };
$('lessonRestart').onclick = restartLesson;

function setView(v) {
  if (v === view) return;
  releaseAll();
  view = document.body.dataset.view = v;
  if (v === 'laer') { stopRecording(); if (sel === 0) sel = 3; kbLow = 60; restartLesson(); }
  renderAll();
}
document.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => setView(b.dataset.go); });
// På nettbrett ligger fanene rett under tangentene. Et trykk der mens man spiller, eller rett etterpå, er nesten alltid en bom
let strayTap = false;
const views = document.querySelector('.views');
// På mobil er plassen for liten til det, så der ligger de øverst i menyen
function placeViews() { toggleMenu(false); if (compact.matches) $('menus').prepend(views); else document.querySelector('main').after(views); }
compact.addEventListener('change', placeViews);
placeViews();
views.addEventListener('pointerdown', e => { strayTap = e.pointerType === 'touch' && (pointers.size > 0 || e.timeStamp - lastKeyTouch < 400); });
views.addEventListener('click', e => { if (strayTap && e.detail) { e.stopPropagation(); e.preventDefault(); } strayTap = false; }, true);

/* ---------- Kontroller ---------- */
function renderTransport() {
  $('play').classList.toggle('playing', playing);
  $('play').setAttribute('aria-label', playing ? 'Stopp' : 'Spill av');
  $('rec').setAttribute('aria-pressed', recording);
  markExample(); markProgression(); markBassline();
  if (!recording) delete $('rec').dataset.count;
  if (!recording && /^(Gjør|Spill!)/.test($('status').textContent)) $('status').textContent = '';
}
$('play').onclick = () => playing ? stop() : start();
$('rec').onclick = () => {
  if (recording) return playing && nextStep <= 0 ? stop() : stopRecording();
  if (view === 'laer') setView('spill');
  startRecording();
};
function undo() {
  if (!undoStack.length) return;
  stopRecording();
  if (!undoStack.length) return;
  const keep = page;
  loadSong(JSON.parse(undoStack.pop()));
  page = keep; renderAll();
}
$('undo').onclick = undo;

let bpmRepeat;
const setBpm = b => { song.bpm = Math.max(50, Math.min(200, b)); if (playing) rebase(); else stepDur = 60 / song.bpm / 4; engine.setEchoTime(stepDur); $('bpm').textContent = song.bpm; changed(); };
for (const [id, d] of [['bpmDown', -1], ['bpmUp', 1]]) {
  $(id).onclick = e => { if (e.detail === 0) setBpm(song.bpm + d); }; // tastatur
  $(id).onpointerdown = () => { setBpm(song.bpm + d); clearTimeout(bpmRepeat); const go = () => { setBpm(song.bpm + d); bpmRepeat = setTimeout(go, 60); }; bpmRepeat = setTimeout(go, 400); };
  for (const t of ['pointerup', 'pointerleave', 'pointercancel']) $(id).addEventListener(t, () => clearTimeout(bpmRepeat));
}

NOTE.forEach((n, i) => $('key').append(new Option(n, i)));
Object.entries(SCALES).forEach(([id, s]) => $('scale').append(new Option(s.name, id)));
const instList = () => sel ? INSTRUMENTS : KITS;
function renderInstruments() {
  const name = instList()[song.tracks[sel].inst].name;
  $('inst').textContent = name;
  $('inst').setAttribute('aria-label', 'Velg lyd. Nå: ' + name);
}
function openInstruments() {
  const groups = new Map([['Innspilt', null]]); // innspilte lyder først
  for (const [id, p] of Object.entries(instList())) {
    const label = p.group || (p.sampled ? 'Innspilt' : 'Synth');
    if (!groups.get(label)) {
      const box = el('div', 'sounds');
      box.setAttribute('role', 'group'); box.setAttribute('aria-label', label);
      groups.set(label, box);
    }
    const b = el('button', '', p.name);
    b.dataset.inst = id;
    b.onclick = () => chooseInstrument(id);
    groups.get(label).append(b);
  }
  $('instH').textContent = 'Lyd: ' + TRACKS[sel].name;
  $('instGroups').style.setProperty('--accent', TRACKS[sel].color);
  $('instGroups').replaceChildren(...[...groups].flatMap(([label, box]) => [el('h3', '', label), box]));
  markInstrument();
  $('instDlg').showModal();
  const current = $('instGroups').querySelector('[aria-pressed=true]');
  current.focus({ preventScroll: true }); current.scrollIntoView({ block: 'center' });
}
function markInstrument() {
  for (const b of $('instGroups').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.inst === song.tracks[sel].inst);
}
async function chooseInstrument(id) {
  const track = sel;
  releaseAll();
  song.tracks[track].inst = id;
  loadSounds(); changed(); renderInstruments(); markInstrument();
  await engine.load(id).catch(() => {});
  // Smakebit, men ikke oppå en låt som spiller, og ikke hvis man har valgt noe annet imens
  if (playing || sel !== track || song.tracks[track].inst !== id) return;
  engine.silence(track);
  const t = engine.now + .02;
  if (track === 0) [0, 3, 1, 3].forEach((n, i) => engine.drum(n, .8, t + i * .17));
  else if (track === 2) chordFrom(60).forEach(n => engine.note(track, id, n, .75, t, .7, false));
  else chordFrom(track === 1 ? 36 : 60).forEach((n, i) => engine.note(track, id, n, .8, t + i * .2, .2, false));
}
$('noteLen').value = noteLen;

function syncSetup() {
  const tr = song.tracks[sel];
  $('bpm').textContent = song.bpm;
  $('bars').value = song.bars; $('key').value = song.key; $('scale').value = song.scale;
  $('swing').value = song.swing; $('pump').value = song.pump || 0; $('quant').checked = song.quant;
  for (const p of FADERS) $(p).value = tr[p];
  $('sweep').value = tr.sweep || '';
  $('setupTrack').textContent = TRACKS[sel].name;
  $('lock').checked = ui.lock; $('click').checked = ui.click; $('chordMode').checked = ui.chord; $('partsOn').checked = ui.parts;
  $('lenWrap').hidden = sel === 0;
  renderInstruments();
  $('undo').disabled = !undoStack.length;
}
$('bars').onchange = e => { checkpoint(); setBars(+e.target.value); changed(); renderAll(); };
function setBars(bars) {
  const old = loopLen(), len = bars * 16;
  for (const tr of song.tracks) {
    const base = tr.notes.filter(n => n.t < Math.min(old, len));
    tr.notes = [...base];
    for (let off = old; off < len; off += old) tr.notes.push(...base.map(n => ({ t: n.t + off, d: n.d, n: n.n, v: n.v }))); // lengre loop: gjenta det som er der
  }
  song.bars = bars;
};
$('key').onchange = e => { checkpoint(); song.key = +e.target.value; changed(); renderAll(); };
$('scale').onchange = e => { checkpoint(); song.scale = e.target.value; changed(); renderAll(); };
for (const p of ['swing', 'pump']) $(p).oninput = e => { song[p] = +e.target.value; changed(); };
$('quant').onchange = e => { song.quant = e.target.checked; changed(); paint(); };
$('sweep').onchange = e => { setSweep(song.tracks[sel], e.target.value); changed(); };
for (const p of FADERS) $(p).oninput = e => { song.tracks[sel][p] = +e.target.value; applyBuses(); changed(); };
$('lock').onchange = e => { ui.lock = e.target.checked; store.set('ui', ui); renderKeys(); };
$('click').onchange = e => { ui.click = e.target.checked; store.set('ui', ui); };
$('chordMode').onchange = e => { ui.chord = e.target.checked; store.set('ui', ui); };
$('inst').onclick = openInstruments;
function syncArp() {
  $('openArp').setAttribute('aria-pressed', !!ui.arp);
  for (const b of $('arpDlg').querySelectorAll('[data-arp]')) b.setAttribute('aria-pressed', b.dataset.arp === ui.arp);
  for (const b of $('arpDlg').querySelectorAll('[data-rate]')) b.setAttribute('aria-pressed', +b.dataset.rate === ui.arpRate);
}
function setArp(change) { releaseAll(); Object.assign(ui, change); store.set('ui', ui); syncArp(); }
document.querySelectorAll('[data-arp]').forEach(b => { b.onclick = () => setArp({ arp: b.dataset.arp }); });
document.querySelectorAll('[data-rate]').forEach(b => { b.onclick = () => setArp({ arpRate: +b.dataset.rate }); });
$('openArp').onclick = () => $('arpDlg').showModal();
if (ui.arp && !Object.hasOwn(ARP, ui.arp)) ui.arp = '';
if (ui.arpRate !== 1) ui.arpRate = 2;
syncArp();
document.querySelectorAll('dialog').forEach(d => { d.onclick = e => { if (e.target === d) d.close(); }; }); // klikk utenfor lukker
$('noteLen').onchange = e => { noteLen = +e.target.value; };
$('clear').onclick = $('clearMenu').onclick = () => { checkpoint(); song.tracks[sel].notes = []; engine.silence(sel); changed(); paint(); };

function toggleSetup(on) { $('setup').classList.toggle('open', on); $('openSetup').setAttribute('aria-expanded', on); renderKeys(); }
$('openSetup').onclick = () => toggleSetup(!$('setup').classList.contains('open'));
$('closeSetup').onclick = () => toggleSetup(false);
// Smale skjermer: menyknapp, og meny og oppsett lukkes ved trykk utenfor
function toggleMenu(on) { $('menus').classList.toggle('open', on); $('menuBtn').setAttribute('aria-expanded', on); }
$('menuBtn').onclick = () => toggleMenu(!$('menus').classList.contains('open'));
$('menus').addEventListener('click', e => { if (e.target.closest('button')) toggleMenu(false); });
addEventListener('pointerdown', e => {
  if (!compact.matches) return;
  if (!e.target.closest('#menus, #menuBtn')) toggleMenu(false);
  if ($('setup').classList.contains('open') && !e.target.closest('#setup, .top')) toggleSetup(false);
});
addEventListener('keydown', e => { if (e.key === 'Escape') { toggleMenu(false); if (compact.matches) toggleSetup(false); } });
if (innerWidth >= 1000 && innerHeight >= 700) { $('setup').classList.add('open'); $('openSetup').setAttribute('aria-expanded', true); }
$('openMidi').onclick = () => { renderMidi(); $('midiDlg').showModal(); };
$('openSongs').onclick = () => { example = null; browsing = false; $('shareMsg').textContent = $('backupMsg').textContent = ''; markExample(); renderSongs(); $('songsDlg').showModal(); };
function renderSongs() {
  const songs = store.get('songs', {});
  $('songList').replaceChildren(...Object.keys(songs).sort().map(name => {
    const li = el('li'), open = el('button', '', name), del = el('button', '', 'Slett');
    open.onclick = () => { stopRecording(); checkpoint(); openSong(songs[name]); $('songName').value = name; $('songsDlg').close(); };
    del.onclick = () => {
      if (!del._sure) { del._sure = true; del.textContent = 'Sikker?'; return; }
      const all = store.get('songs', {}); delete all[name]; store.set('songs', all); renderSongs();
    };
    li.append(open, del);
    return li;
  }));
}
$('saveForm').onsubmit = e => {
  e.preventDefault();
  const name = $('songName').value.trim();
  if (!name) return;
  store.set('songs', { ...store.get('songs', {}), [name]: JSON.parse(JSON.stringify(song, clean)) });
  renderSongs();
};
// Man kan prøvespille beats uten at panelet lukkes. Angre går tilbake til det man hadde før prøvingen
let example = null, browsing = false;
async function chooseExample(name, x) {
  if (example === name && playing) return stop();
  if (playing) stop();
  if (!browsing) { checkpoint(); browsing = true; }
  example = name;
  openSong(exampleSong(x)); centerGrid();
  if (x.parts) setPlayAll(true);
  if (!x.drums && !x.parts) return $('songsDlg').close();
  markExample();
  const mine = song;
  await Promise.all(song.tracks.map(t => engine.load(t.inst).catch(() => {})));
  if (song === mine && !playing && $('songsDlg').open) start();
}
function markExample() {
  for (const b of $('examples').children) {
    const on = b.dataset.example === example;
    b.setAttribute('aria-pressed', on);
    b.classList.toggle('sounding', on && playing);
  }
}
Object.entries(EXAMPLES).forEach(([name, x]) => {
  const b = el('button', '', name);
  b.dataset.example = name;
  b.onclick = () => chooseExample(name, x);
  $('examples').append(b);
});

/* ---------- Låtdeler: knapperad og panel ---------- */
function setPlayAll(on) {
  if (on === playAll) return;
  const was = playing;
  if (was) stop();
  playAll = on;
  if (was) start();
  renderParts();
}
// Låter med flere deler slår på låtdeler selv, ellers ville man bare fått høre én av dem
function openSong(s) {
  setPlayAll(false);
  if (s.parts?.length > 1 && !ui.parts) { ui.parts = ui.partsAuto = true; store.set('ui', ui); }
  loadSong(s);
}
function goPart(p) {
  if (p === song.part) return;
  stopRecording(); releaseAll();
  movePart(song, p);
  page = 0;
  if (playing && !playAll) { // ny del begynner på sin første takt, men midt i takten hvis det er der vi er
    const t = timeOf(nextStep);
    nextStep = mod(nextStep, 16); origin = t - nextStep * stepDur;
  }
  changed(); renderAll(); centerGrid();
}
let lastPart = -1;
function showPart(p) {
  if (p === lastPart) return;
  lastPart = p;
  [...$('parts').children].forEach((b, i) => b.classList.toggle('now', playAll && i === p));
}
function renderParts() {
  $('partbar').hidden = !ui.parts;
  lastPart = -1;
  if (!ui.parts) return;
  $('parts').replaceChildren(...song.parts.map((x, i) => {
    const b = el('button', i === song.part ? 'sel' : '', x.name);
    b.setAttribute('aria-pressed', i === song.part);
    b.onclick = () => goPart(i);
    return b;
  }));
  $('playAll').setAttribute('aria-pressed', playAll);
  const box = $('parts'), cur = box.children[song.part];
  box.scrollLeft = cur.offsetLeft - box.offsetLeft - 20;
}
function iconButton(text, label, onclick, disabled) {
  const b = el('button', 'mini', text);
  b.setAttribute('aria-label', label); b.onclick = onclick; b.disabled = !!disabled;
  return b;
}
function editParts(fn) { stopRecording(); checkpoint(); fn(); changed(); renderAll(); renderPartsDlg(); }
function renderPartsDlg() {
  const { parts, order } = song, full = parts.length >= MAX_PARTS;
  $('partList').replaceChildren(...parts.map((x, i) => {
    const li = el('li'), name = el('input');
    name.value = x.name; name.maxLength = 14; name.setAttribute('aria-label', 'Navn på del ' + (i + 1));
    // Navnet oppdateres mens man skriver. Tegnes lista på nytt når feltet forlates, mister man trykket på neste knapp
    let fresh = true;
    name.onblur = () => { fresh = true; };
    name.oninput = () => {
      if (fresh) { checkpoint(); fresh = false; }
      x.name = name.value.trim() || PART_NAMES[i]; changed(); renderParts(); renderOrder();
    };
    li.append(name, iconButton('Slett', 'Slett ' + x.name, () => editParts(() => removePart(i)), parts.length === 1));
    return li;
  }));
  renderOrder();
  $('copyPart').disabled = $('newPart').disabled = full;
}
function renderOrder() {
  const { parts, order } = song;
  $('copyPart').textContent = `Kopier «${parts[song.part].name}»`;
  $('orderList').replaceChildren(...order.map((p, i) => {
    const li = el('li'), swap = j => () => editParts(() => { [order[i], order[j]] = [order[j], order[i]]; });
    li.append(el('span', '', `${i + 1}. ${parts[p].name}`),
      iconButton('↑', `Flytt ${parts[p].name} opp`, swap(i - 1), i === 0), iconButton('↓', `Flytt ${parts[p].name} ned`, swap(i + 1), i === order.length - 1),
      iconButton('✕', `Ta ut ${parts[p].name}`, () => editParts(() => order.splice(i, 1)), order.length === 1));
    return li;
  }));
  $('orderAdd').replaceChildren(...parts.map((x, i) => iconButton('+ ' + x.name, `Legg til ${x.name}`, () => editParts(() => order.push(i)), order.length >= MAX_ORDER)));
}
function addPart(copy) {
  editParts(() => {
    const name = PART_NAMES.find(n => !song.parts.some(x => x.name === n)) || 'Del ' + (song.parts.length + 1);
    song.parts.push({ name, bars: song.bars, notes: song.tracks.map(tr => copy ? tr.notes.map(({ t, d, n, v }) => ({ t, d, n, v })) : []) });
    if (copy && song.tracks.some(tr => tr.sweep)) song.parts.at(-1).sweeps = song.tracks.map(tr => tr.sweep || '');
    if (song.order.length < MAX_ORDER) song.order.push(song.parts.length - 1);
    goPart(song.parts.length - 1);
  });
}
function removePart(i) {
  if (i === song.part) goPart(i ? i - 1 : 1);
  song.parts.splice(i, 1);
  if (song.part > i) song.part--;
  song.order = song.order.filter(p => p !== i).map(p => p > i ? p - 1 : p);
  if (!song.order.length) song.order = [song.part];
}
$('copyPart').onclick = () => addPart(true);
$('newPart').onclick = () => addPart(false);
$('editParts').onclick = () => { renderPartsDlg(); $('partsDlg').showModal(); };
$('playAll').onclick = () => setPlayAll(!playAll);
$('partsOn').onchange = e => {
  setPlayAll(false);
  ui.parts = e.target.checked; ui.partsAuto = false; store.set('ui', ui);
  ensureParts(); changed(); renderAll();
  if (!ui.parts && song.parts.length > 1) toast(`Nå spilles bare «${song.parts[song.part].name}». De andre delene er tatt vare på, og kommer tilbake når du slår på låtdeler igjen.`);
};

/* ---------- Akkordrekker ---------- */
// Trinn i skalaen, én akkord per takt: 0 er grunnakkorden
const PROGRESSIONS = {
  minor: [[[0, 5, 2, 6], 'Pop, litt trist'], [[0, 6, 5, 6], 'Driv og rock'], [[5, 6, 0, 0], 'Spenning som løser seg'], [[0, 3, 5, 4], 'Mørk og filmaktig']],
  major: [[[0, 4, 5, 3], 'Glad pop'], [[0, 5, 3, 4], 'Gammeldags og varm'], [[5, 3, 0, 4], 'Lengselsfull'], [[0, 3, 4, 3], 'Enkel rock']],
};
// Start og lengde i 16-deler innenfor hver takt. Et tredje tall er hvilken av de tre tonene som spilles, ellers alle
const RHYTHMS = { lang: ['Lange', [[0, 16]]], slag: ['Fire slag', [[0, 3], [4, 3], [8, 3], [12, 3]]], synk: ['Synkoper', [[0, 3], [3, 3], [6, 6], [14, 2]]], brutt: ['Brutt', [0, 1, 2, 1, 0, 1, 2, 1].map((i, k) => [k * 2, 2, i])] };
let progression = -1, rhythm = 'lang', progBrowsing = false;
const chordMode = () => SCALES[song.scale].parent || song.scale;
const triad = deg => [0, 2, 4].map(k => mod(song.key + SCALES[chordMode()].pcs[(deg + k) % 7], 12));
// Hver akkord legges så nær den forrige som mulig, slik en pianist ville gjort
function voiceChords(degrees) {
  let prev = null;
  return degrees.map(deg => {
    const pcs = triad(deg), options = [];
    for (let low = 52; low < 64; low++) {
      const i = pcs.indexOf(low % 12);
      if (i < 0 || (!prev && i)) continue; // den første starter på grunntonen
      const b = low + mod(pcs[(i + 1) % 3] - low, 12);
      options.push([low, b, b + mod(pcs[(i + 2) % 3] - b, 12)]);
    }
    const move = o => o.reduce((sum, n, i) => sum + Math.abs(n - prev[i]), 0);
    return prev = prev ? options.reduce((a, o) => move(o) < move(a) ? o : a) : options[0];
  });
}
const playChords = (degrees, rhythm) => voiceChords(degrees).flatMap((chord, bar) =>
  RHYTHMS[rhythm][1].flatMap(([t, d, i]) => (i == null ? chord : [chord[i]]).map(n => ({ t: bar * 16 + t, d, n, v: .75 }))));
function applyProgression(i) {
  stopRecording(); setPlayAll(false);
  if (!progBrowsing) { checkpoint(); progBrowsing = true; } // angre går tilbake til før man begynte å prøve
  progression = i;
  setBars(4);
  const tr = song.tracks[2];
  tr.mute = false;
  tr.notes = playChords(PROGRESSIONS[chordMode()][i][0], rhythm);
  engine.silence(2);
  applyBuses(); changed(); renderAll(); centerGrid();
}
function chooseProgression(i) {
  if (progression === i && playing) return stop();
  applyProgression(i);
  if (!playing) start(); else markProgression();
}
function markProgression() {
  [...$('progs').children].forEach((b, i) => { b.setAttribute('aria-pressed', i === progression); b.classList.toggle('sounding', i === progression && playing); });
  for (const b of $('rhythms').children) b.setAttribute('aria-pressed', b.dataset.rhythm === rhythm);
}
Object.entries(RHYTHMS).forEach(([id, [name]]) => {
  const b = el('button', '', name);
  b.dataset.rhythm = id;
  b.onclick = () => { rhythm = id; if (progression >= 0) applyProgression(progression); markProgression(); };
  $('rhythms').append(b);
});
$('openProgs').onclick = () => {
  progression = -1; progBrowsing = false;
  $('progKey').textContent = `${NOTE[song.key]} ${chordMode() === 'major' ? 'dur' : 'moll'}`;
  $('progs').replaceChildren(...PROGRESSIONS[chordMode()].map(([degrees, mood], i) => {
    const b = el('button', '', degrees.map(d => nameNotes(triadUp(d))).join(' – '));
    b.append(el('small', '', mood));
    b.onclick = () => chooseProgression(i);
    return b;
  }));
  markProgression(); $('progDlg').showModal();
};
// Grunntonen nederst, så navnet blir «F» og ikke «F/C»
const triadUp = deg => { const [a, b, c] = triad(deg); return [a, a + mod(b - a, 12), a + mod(c - a, 12)]; };

/* ---------- Basslinjer ---------- */
// Følger akkordene som ligger i akkordsporet, enten de er spilt inn, tegnet inn eller kommer fra en akkordrekke.
// Akkordene leses for hver halve takt, så det går bra å bytte midt i.
const HALF = 8;
// Den grunntonen som forklarer mest av det som klinger. notes: [{ n, len }]. Lange toner teller mest, så en kort tone som
// tar neste akkord på forskudd ikke lurer oss. Den dypeste tonen avgjør når flere passer like godt.
function readChord(notes) {
  if (!notes.length) return null;
  const sound = Array(12).fill(0);
  for (const { n, len } of notes) sound[mod(n, 12)] += len;
  const most = Math.max(...sound), at = pc => sound[pc % 12] / most, has = pc => at(pc) >= .3;
  const low = mod(Math.min(...notes.filter(x => has(mod(x.n, 12))).map(x => x.n)), 12);
  let best = null;
  for (let root = 0; root < 12; root++) for (const [third, fifth, sevenths, weight] of [[4, 7, [10, 11], 1], [3, 7, [10], 1], [3, 6, [10], .9], [5, 7, [10], .75], [2, 7, [10], .75]]) {
    if (!has(root)) continue;
    const score = weight * (at(root) + at(root + third) + at(root + fifth) + .6 * Math.max(...sevenths.map(x => at(root + x)))) + (root === low ? .3 : 0);
    if (!best || score > best.score) best = { score, root, third, fifth, minor: third === 3 && has(root + 3) };
  }
  // Uten ters i akkorden hentes den fra skalaen
  if (!has(best.root + best.third) || best.third === 5 || best.third === 2) best.third = [4, 3].find(x => inScale(best.root + x, chordMode())) ?? 4;
  return best;
}
function readChords() {
  const len = loopLen(), halves = Array.from({ length: len / HALF }, (_, h) => {
    const sounding = [];
    for (const n of song.tracks[2].notes) {
      const from = startStep(n), overlap = [0, len].reduce((sum, wrap) => sum + Math.max(0, Math.min(from + n.d, (h + 1) * HALF + wrap) - Math.max(from, h * HALF + wrap)), 0);
      // Det som slås an helt sist i takten, hører nesten alltid til neste akkord
      const early = from % 16 >= 14 && from >= h * HALF && from < (h + 1) * HALF;
      if (overlap > 0) sounding.push({ n: n.n, len: overlap * (early ? .2 : 1) });
    }
    return readChord(sounding);
  });
  const any = halves.some(Boolean), tonic = readChord([{ n: song.key, len: 1 }]);
  // Der det er stille, gjelder akkorden før. I starten av loopen er det den siste
  let last = halves.findLast(Boolean) || tonic;
  return { any, halves: halves.map(c => last = c || last) };
}
const bassNote = root => 28 + mod(root - 28, 12); // fra E1, den dypeste tonen på en bassgitar
// Hver linje gir [start, lengde, halvtoner over grunntonen] for en halv takt
const BASSLINES = {
  lang: ['Lange', 'Rolig, én tone per akkord'],
  jevn: ['Jevn', 'Rock og techno', [[0, 2, 0], [2, 2, 0], [4, 2, 0], [6, 2, 0]]],
  hopp: ['Hopp', 'Disco og spillmusikk', [[0, 2, 0], [2, 2, 12], [4, 2, 0], [6, 2, 12]]],
  mellom: ['Mellom slagene', 'House', [[2, 2, 0], [6, 2, 0]]],
  synk: ['Synkoper', 'Reggaeton og hip-hop', [[0, 3, 0], [3, 3, 0], [6, 2, 0]]],
  gang: ['Vandrende', 'Går mot neste akkord'],
};
function bassline(id, halves) {
  const out = [], add = (t, d, n) => out.push({ t, d, n, v: t % 4 ? .7 : .8 });
  halves.forEach((c, h) => {
    const t = h * HALF, n = bassNote(c.root), next = halves[(h + 1) % halves.length], second = h % 2;
    const same = second && halves[h - 1].root === c.root;
    if (id === 'lang') { if (same) out.at(-1).d += HALF; else add(t, HALF, n); }
    else if (id === 'gang') {
      add(t, 4, same ? n + c.fifth : n);
      // Siste slag før et bytte er nabotonen til neste grunntone, fra den siden man kommer
      const goal = bassNote(next.root), side = goal > n ? -1 : 1;
      const step = goal + side * [1, 2].find(x => inScale(goal + side * x, chordMode()));
      add(t + 4, 4, next.root === c.root ? n + (second ? 12 : c.third) : Number.isFinite(step) ? step : n);
    } else for (const [at, d, up] of BASSLINES[id][2]) add(t + at, d, n + up);
  });
  return out;
}
let bassChoice = null, bassBrowsing = false;
function applyBassline(id) {
  stopRecording(); setPlayAll(false);
  if (!bassBrowsing) { checkpoint(); bassBrowsing = true; }
  bassChoice = id;
  const tr = song.tracks[1];
  tr.mute = false; tr.notes = bassline(id, readChords().halves);
  engine.silence(1);
  applyBuses(); changed(); renderAll(); centerGrid();
}
function markBassline() {
  for (const b of $('basslines').children) { const on = b.dataset.line === bassChoice; b.setAttribute('aria-pressed', on); b.classList.toggle('sounding', on && playing); }
}
for (const [id, [name, mood]] of Object.entries(BASSLINES)) {
  const b = el('button', '', name);
  b.dataset.line = id; b.append(el('small', '', mood));
  b.onclick = () => {
    if (bassChoice === id && playing) return stop();
    applyBassline(id);
    if (!playing) start(); else markBassline();
  };
  $('basslines').append(b);
}
$('openBass').onclick = () => {
  bassChoice = null; bassBrowsing = false;
  const { any, halves } = readChords();
  const names = halves.map(c => NOTE[c.root] + (c.minor ? 'm' : '')).filter((x, i, all) => i % 2 === 0 || x !== all[i - 1]);
  $('bassInfo').textContent = any ? `Følger akkordene dine: ${names.join(' – ')}.`
    : `Akkordsporet er tomt, så bassen blir liggende på ${NOTE[song.key]}. Det blir finere hvis du legger inn akkorder først.`;
  markBassline(); $('bassDlg').showModal();
};

// Fullskjerm. Knappen skjules der nettleseren ikke støtter det (bl.a. iPhone)
const root = document.documentElement;
const installed = matchMedia('(display-mode: standalone), (display-mode: fullscreen)');
function renderFull() {
  const on = !!document.fullscreenElement;
  root.classList.toggle('isfull', on);
  root.classList.toggle('edge', on || installed.matches); // appen går helt ut i skjermhjørnene
  $('full').setAttribute('aria-label', on ? 'Avslutt fullskjerm' : 'Fullskjerm');
  $('fullText').textContent = on ? 'Avslutt fullskjerm' : 'Fullskjerm';
  $('full').title = on ? 'Avslutt fullskjerm' : 'Fullskjerm';
}
$('full').hidden = !document.fullscreenEnabled;
$('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen({ navigationUI: 'hide' })).catch(() => {});
document.addEventListener('fullscreenchange', renderFull);
renderFull();
/* ---------- Ny versjon ---------- */
// En app på telefonen kan ligge åpen i dagevis uten å lastes på nytt, så den ser etter ny versjon når den hentes fram
let updateReady = false, updateSnoozed = false, askedForUpdate = false, lastUpdateCheck = Date.now();
function checkForUpdate() {
  lastUpdateCheck = Date.now();
  navigator.serviceWorker?.ready.then(r => r.active.postMessage('se-etter-ny'));
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  updateSnoozed = false; offerUpdate();
  if (!updateReady && Date.now() - lastUpdateCheck > 10 * 60000) checkForUpdate();
});
// Linjen flytter på knappene, så den venter til musikken er stoppet
function offerUpdate() {
  if (!updateReady || updateSnoozed || playing || held.size || !$('update').hidden) return;
  $('update').hidden = false; renderAll();
}
$('checkUpdate').onclick = () => { if (updateReady) { updateSnoozed = false; return offerUpdate(); } askedForUpdate = true; checkForUpdate(); };
$('updateNow').onclick = () => { stop(); saveNow(); location.reload(); };
$('updateLater').onclick = () => { updateSnoozed = true; $('update').hidden = true; renderAll(); };
// Gjør at appen kan installeres på startskjermen. Virker bare fra en nettadresse, ikke fra fil
if (location.protocol.startsWith('http')) {
  const link = el('link'); link.rel = 'manifest'; link.href = 'manifest.webmanifest';
  document.head.append(link);
  // Lagrer appen og lydene på enheten, så den virker uten nett. Hopper over lydene hvis brukeren sparer data
  if (navigator.serviceWorker) {
    navigator.serviceWorker.onmessage = ({ data }) => {
      if (data === 'klar-uten-nett') toast('Beatlab er lagret på enheten og virker nå også uten nett.', 5000);
      if (data === 'ny-versjon') { updateReady = true; askedForUpdate = false; offerUpdate(); }
      if (askedForUpdate && data === 'ingen-ny') toast('Du har den nyeste versjonen.', 4000);
      if (askedForUpdate && data === 'ingen-kontakt') toast('Fikk ikke kontakt med nettet. Prøv igjen senere.', 4000);
      if (data.startsWith('ingen-')) askedForUpdate = false;
    };
    $('checkUpdate').hidden = false;
    addEventListener('load', () => navigator.serviceWorker.register('sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then(r => { if (!navigator.connection?.saveData) r.active.postMessage('hent-lyder'); })
      .catch(() => { /* ikke støttet her; appen virker som før med nett */ }));
  }
}

/* ---------- Deling ---------- */
// Lenken inneholder hele låta: JSON, komprimert, base64url
const pipe = (data, transform) => new Blob([data]).stream().pipeThrough(transform);
async function encodeSong(name) {
  const json = JSON.stringify({ name, ...song }, (k, v) => clean(k, typeof v === 'number' ? Math.round(v * 100) / 100 : v));
  const bytes = new Uint8Array(await new Response(pipe(json, new CompressionStream('deflate-raw'))).arrayBuffer());
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function decodeSong(code) {
  const bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const reader = pipe(bytes, new DecompressionStream('deflate-raw')).getReader(), parts = [];
  for (let size = 0, r; !(r = await reader.read()).done;) {
    if ((size += r.value.length) > 500000) { reader.cancel(); throw new Error('For stor'); }
    parts.push(r.value);
  }
  return sanitizeSong(JSON.parse(await new Blob(parts).text()));
}
// Lenker kan komme fra hvem som helst, så bare kjente felter med gyldige verdier slipper inn
function sanitizeSong(x) {
  const num = (v, lo, hi, d) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;
  const s = newSong();
  if (!Array.isArray(x?.tracks)) throw new Error('Ikke en låt');
  s.bpm = Math.round(num(x.bpm, 50, 200, s.bpm));
  s.swing = num(x.swing, 0, .5, 0); s.pump = num(x.pump, 0, 1, 0);
  s.bars = [1, 2, 4].includes(x.bars) ? x.bars : 2;
  s.key = Math.round(num(x.key, 0, 11, 0));
  if (typeof x.scale === 'string' && Object.hasOwn(SCALES, x.scale)) s.scale = x.scale;
  s.quant = x.quant !== false;
  const notes = (list, i, len) => (Array.isArray(list) ? list : []).slice(0, 2000)
    .filter(n => n && [n.t, n.d, n.n, n.v].every(Number.isFinite) && n.t >= 0 && n.t < len && n.n >= 0 && n.n <= (i ? 127 : 7))
    .map(n => ({ t: n.t, d: num(n.d, .1, len, 1), n: Math.round(n.n), v: num(n.v, 0, 1, .8) }));
  s.tracks.forEach((tr, i) => {
    const from = x.tracks[i] || {};
    if (typeof from.inst === 'string' && Object.hasOwn(i ? INSTRUMENTS : KITS, from.inst)) tr.inst = from.inst;
    tr.vol = num(from.vol, 0, 1, tr.vol); tr.tone = num(from.tone, 0, 1, 1); tr.reverb = num(from.reverb, 0, 1, tr.reverb); tr.echo = num(from.echo, 0, 1, 0); tr.mute = from.mute === true;
    tr.notes = notes(from.notes, i, s.bars * 16); setSweep(tr, from.sweep);
  });
  if (Array.isArray(x.parts) && x.parts.length > 1) {
    const list = x.parts.slice(0, MAX_PARTS), valid = p => Number.isInteger(p) && p >= 0 && p < list.length;
    s.part = valid(x.part) ? x.part : 0;
    s.parts = list.map((from, p) => {
      const part = { name: typeof from?.name === 'string' && from.name.trim().slice(0, 14) || 'Del ' + (p + 1) };
      if (p === s.part) return part;
      part.bars = [1, 2, 4].includes(from?.bars) ? from.bars : 2;
      part.notes = s.tracks.map((_, i) => notes(from?.notes?.[i], i, part.bars * 16));
      const sweeps = s.tracks.map((_, i) => ['open', 'close'].includes(from?.sweeps?.[i]) ? from.sweeps[i] : '');
      if (sweeps.some(Boolean)) part.sweeps = sweeps;
      return part;
    });
    s.order = (Array.isArray(x.order) ? x.order : []).filter(valid).slice(0, MAX_ORDER);
    if (!s.order.length) s.order = list.map((_, p) => p);
  }
  return { song: s, name: typeof x.name === 'string' ? x.name.slice(0, 40) : '' };
}
async function openSharedLink() {
  const code = location.hash.match(/^#b=([\w-]+)$/)?.[1];
  if (!code) return;
  history.replaceState(null, '', location.pathname + location.search); // så en omlasting ikke åpner den på nytt
  try {
    const shared = await decodeSong(code);
    if (playing) stop();
    checkpoint(); openSong(shared.song); centerGrid();
    $('songName').value = shared.name;
    toast(`Åpnet ${shared.name ? '«' + shared.name + '»' : 'en delt låt'}. Trykk angre for å få tilbake din egen.`);
  } catch { toast('Lenken er ødelagt eller ufullstendig, så låta kunne ikke åpnes.'); }
}
addEventListener('hashchange', openSharedLink);
let toastTimer;
function toast(text, ms = 7000) {
  $('toast').textContent = text; $('toast').classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), ms);
}
const touch = matchMedia('(pointer: coarse)');
const isEmpty = (parts = wholeSong() ? song.order : [song.part]) => song.tracks.every((t, i) => t.mute || parts.every(p => !partNotes(p, i).length));
const wholeSong = () => ui.parts && song.order.length > 1;
$('shareLink').onclick = async () => {
  if (isEmpty(song.parts?.map((_, p) => p))) { $('shareMsg').textContent = 'Låta er tom. Lag noe først!'; return; }
  const name = $('songName').value.trim();
  const base = location.protocol.startsWith('http') ? location.origin + location.pathname : 'https://beatlab.myr1.net/';
  const url = base + '#b=' + await encodeSong(name);
  if (touch.matches && navigator.share) {
    try { await navigator.share({ title: name || 'Beatlab', url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); $('shareMsg').textContent = 'Lenken er kopiert. Lim den inn i en melding.'; }
  catch { prompt('Kopier lenken:', url); }
};

// Hele rekkefølgen én gang, eller loopen nok ganger til omtrent et halvt minutt. Pluss litt utklinging
async function renderWav() {
  await Promise.all(song.tracks.map(t => engine.load(t.inst).catch(() => {})));
  const sd = 60 / song.bpm / 4, len = loopLen(), all = wholeSong();
  const steps = all ? song.order.reduce((sum, p) => sum + partLen(p), 0) : len * Math.max(1, Math.round(30 / (len * sd)));
  const rate = engine.ctx.sampleRate;
  const tail = song.tracks.some(t => t.echo && t.notes.length) || all ? Math.max(2, 18 * sd) : 2; // så ekkoet får dø ut
  const ctx = new OfflineAudioContext(2, Math.ceil((steps * sd + tail) * rate), rate);
  const off = new Engine(TRACKS.length, ctx);
  off.samples = engine.samples; off.kit = song.tracks[0].inst;
  applyBuses(off, true);
  // Tonene legges inn én takt om gangen mens det rendres. Legges alle inn på forhånd, blir lange låter svært trege
  const addBar = from => { for (let k = from; k < Math.min(from + 16, steps); k++) scheduleStep(off, k, k * sd, place(k, all), true); };
  addBar(0);
  for (let from = 16; from < steps; from += 16) {
    if (ctx.suspend) ctx.suspend(from * sd - .1).then(() => { addBar(from); ctx.resume(); });
    else addBar(from); // Firefox
  }
  return wavBlob(await ctx.startRendering());
}
function wavBlob(buffer) {
  const ch = [buffer.getChannelData(0), buffer.getChannelData(1)], n = buffer.length;
  let peak = .001;
  for (const c of ch) for (const x of c) peak = Math.max(peak, Math.abs(x));
  // Samme nivå som i appen; skrus bare ned hvis det ellers ville klippet
  const gain = Math.min(1, .98 / peak) * 32767, v = new DataView(new ArrayBuffer(44 + n * 4));
  const str = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, buffer.sampleRate, true);
  v.setUint32(28, buffer.sampleRate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 4, true);
  for (let i = 0, at = 44; i < n; i++, at += 4) { v.setInt16(at, ch[0][i] * gain, true); v.setInt16(at + 2, ch[1][i] * gain, true); }
  return new Blob([v], { type: 'audio/wav' });
}
function download(blob, name) {
  const a = el('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
$('saveAudio').onclick = async () => {
  if (isEmpty()) { $('shareMsg').textContent = 'Låta er tom. Lag noe først!'; return; }
  const b = $('saveAudio');
  b.disabled = true; $('shareMsg').textContent = 'Lager lydfil …';
  try {
    const name = ($('songName').value.trim().replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'beatlab') + '.wav';
    const file = new File([await renderWav()], name, { type: 'audio/wav' });
    $('shareMsg').textContent = '';
    if (touch.matches && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    download(file, name);
    $('shareMsg').textContent = `Lagret som «${name}».`;
  } catch { $('shareMsg').textContent = 'Klarte ikke å lage lydfilen.'; }
  finally { b.disabled = false; }
};

/* ---------- Backup ---------- */
// Hvilken del man hadde åpen, regnes ikke som en forskjell
const normalSong = x => { const s = sanitizeSong(x).song; if (s.parts) movePart(s, 0); return JSON.stringify(s); };
const sameSong = (a, b) => normalSong(a) === normalSong(b);
// Første ledige navn: «Låt», «Låt (2)», «Låt (3)» ...
function freeName(songs, name) {
  let free = name;
  for (let i = 2; songs.has(free); i++) free = `${name} (${i})`;
  return free;
}
const countSongs = n => n === 1 ? '1 låt' : n + ' låter';
$('backup').onclick = () => {
  const songs = new Map(Object.entries(store.get('songs', {})));
  // Ta også med det man holder på med, hvis det ikke er lagret
  const open = JSON.parse(JSON.stringify(song, clean));
  if (!isEmpty(song.parts?.map((_, p) => p)) && ![...songs.values()].some(s => sameSong(s, open)))
    songs.set(freeName(songs, $('songName').value.trim() || 'Ikke lagret'), open);
  if (!songs.size) { $('backupMsg').textContent = 'Du har ingen låter å ta backup av ennå.'; return; }
  const now = new Date(), date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(x => String(x).padStart(2, '0')).join('-');
  const name = `beatlab-backup-${date}.json`;
  download(new Blob([JSON.stringify({ app: 'beatlab', version: 1, songs: Object.fromEntries(songs) })], { type: 'application/json' }), name);
  $('backupMsg').textContent = `${countSongs(songs.size)} lagret i «${name}».`;
};
$('restore').onclick = () => $('restoreFile').click();
$('restoreFile').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = ''; // så samme fil kan velges igjen
  if (!file) return;
  let incoming;
  try {
    if (file.size > 20e6) throw new Error('For stor');
    const data = JSON.parse(await file.text());
    if (data?.app !== 'beatlab' || typeof data.songs !== 'object' || !data.songs) throw new Error('Ikke en backup');
    incoming = Object.entries(data.songs);
  } catch { $('backupMsg').textContent = 'Dette er ikke en backup fra Beatlab.'; return; }
  const songs = new Map(Object.entries(store.get('songs', {})));
  let added = 0, known = 0, bad = 0;
  for (const [rawName, raw] of incoming) {
    const name = rawName.trim().slice(0, 40) || 'Uten navn';
    let s;
    try { s = sanitizeSong(raw).song; } catch { bad++; continue; }
    if ([...songs].some(([n, x]) => (n === name || n.startsWith(name + ' (')) && sameSong(x, s))) { known++; continue; }
    songs.set(freeName(songs, name), s); added++;
  }
  if (added && !store.set('songs', Object.fromEntries(songs))) { $('backupMsg').textContent = 'Det er ikke plass til låtene i nettleseren. Ingenting ble endret.'; return; }
  renderSongs();
  $('backupMsg').textContent = [`${countSongs(added)} hentet inn.`, known && `${countSongs(known)} hadde du fra før.`, bad && `${countSongs(bad)} var ødelagt og ble hoppet over.`].filter(Boolean).join(' ');
};

function renderAll() {
  document.documentElement.style.setProperty('--accent', TRACKS[sel].color);
  $('status').textContent = '';
  document.querySelectorAll('[data-go]').forEach(b => { b.classList.toggle('sel', b.dataset.go === view); b.setAttribute('aria-pressed', b.dataset.go === view); });
  // Samme instrumentvelger brukes i alle visninger
  const bar = document.querySelector(view === 'lag' ? '.trackbar' : '.surfacebar');
  if ($('inst').parentNode !== bar) bar.prepend($('inst'));
  renderParts(); renderTracks(); syncSetup(); renderPages(); paint(); renderKeys();
  lastHead = -1;
}
let resizeTimer;
addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { renderPages(); paint(); renderKeys(); }, 80); });

ensureParts(); applyBuses(); renderAll(); renderMidi(); loadSounds(); openSharedLink();
// Har man sagt ja til MIDI før, kobles keyboardet til automatisk
navigator.permissions?.query({ name: 'midi' }).then(p => { if (p.state === 'granted') connectMidi(); }, () => {});
