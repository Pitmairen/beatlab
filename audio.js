// Lydmotor: synthlyder lages med Web Audio, innspilte lyder lastes fra sounds/ når de trengs.
'use strict';

const DRUMS = ['Basstromme', 'Skarp', 'Klapp', 'Hi-hat', 'Åpen hat', 'Tam', 'Kant', 'Crash'];
const DRUMS_SHORT = ['Bass', 'Skarp', 'Klapp', 'Hi-hat', 'Åpen', 'Tam', 'Kant', 'Crash'];

// osc: [bølgeform, frekvensforhold, detune i cent, styrke]. a/d/s/r: attack, decay, sustain, release.
// q: resonans i filteret. drop/dropTime: tonehøyden starter drop ganger for høyt og glir ned.
// lfo: [fart i Hz, cent på tonehøyden, cent på filteret] gir vibrato eller wobble.
// pad: et mykt lag bak lyden med egen styrkekurve, som bygger seg opp etter anslaget og henger igjen etterpå.
// restrike: en ny tone tar over for den forrige på samme tangent, for lyder som klinger så lenge at de ellers hoper seg opp.
// cut: filterets startfrekvens som multiplum av tonen, env: hvor mye filteret åpner seg i anslaget.
const INSTRUMENTS = {
  piano: { name: 'El-piano', group: 'Klokker og tangenter', osc: [['sine', 1, 0, 1], ['sine', 2, 3, .15]], fm: { ratio: 1, index: 1.6, decay: .5 }, a: .003, d: 1.6, s: .12, r: .25, gain: .34, cut: 14, env: 0 },
  // To FM-par som på Yamaha DX7: det ene gir kroppen, det andre det glassaktige anslaget. Hardere anslag gir mer klang
  dx: { name: 'DX-piano', group: 'Klokker og tangenter', osc: [['sine', 1, -3, .8], ['sine', 1, 3, .55]], fm: [{ osc: 0, ratio: 1, index: 1.3, decay: 1.4 }, { osc: 1, ratio: 14, index: 9, decay: .5, rest: .2 }], a: .002, d: 2.4, s: .06, r: .3, gain: .27, cut: 40, env: 0 },
  pad: { name: 'Pad', group: 'Myke', osc: [['sawtooth', 1, -9, .5], ['sawtooth', 1, 9, .5], ['triangle', .5, 0, .4]], a: .18, d: .6, s: .8, r: .7, gain: .17, cut: 4, env: 1 },
  organ: { name: 'Orgel', group: 'Klokker og tangenter', osc: [['sine', 1, 0, 1], ['sine', 2, 0, .6], ['sine', 3, 0, .35], ['sine', .5, 0, .5]], a: .008, d: .1, s: .95, r: .07, gain: .15, cut: 20, env: 0 },
  pluck: { name: 'Pluck', group: 'Lead', osc: [['sawtooth', 1, 0, .6], ['square', 1, 6, .4]], a: .002, d: .35, s: .02, r: .15, gain: .26, cut: 2, env: 8 },
  rave: { name: 'Rave-pluck', group: 'Lead', osc: [['sawtooth', 1, -13, .45], ['sawtooth', 1, 13, .45], ['square', 1, 0, .25], ['sawtooth', 2, 5, .35]], fm: { ratio: 2, index: 2, decay: .03, rest: 0 }, q: 2.5, a: .002, d: .34, s: .01, r: .14, gain: .56, cut: 2, env: 14 },
  pizz: { name: 'Pizzicato', group: 'Lead', osc: [['triangle', 1, -5, .7], ['sawtooth', 1, 6, .35], ['triangle', 2, 4, .3]], fm: { ratio: 3, index: 1.4, decay: .04 }, q: 1.5, a: .002, d: .42, s: .03, r: .35, gain: .4, cut: 2.5, env: 9,
    pad: { osc: [['sawtooth', 1, -11, .5], ['sawtooth', 1, 11, .5], ['sine', 1, 0, .5]], a: .11, r: 1.5, gain: .22, cut: 3.5 } },
  lead: { name: 'Synth-lead', group: 'Lead', osc: [['sawtooth', 1, -6, .5], ['square', 1, 6, .4]], a: .008, d: .2, s: .7, r: .12, gain: .2, cut: 6, env: 4 },
  chip: { name: '8-bit', group: 'Lead', osc: [['square', 1, 0, 1]], a: .002, d: .15, s: .6, r: .04, gain: .14, cut: 30, env: 0 },
  bass: { name: 'Synthbass', group: 'Bass', osc: [['sawtooth', 1, 0, .7], ['square', .5, 0, .4]], a: .004, d: .25, s: .55, r: .08, gain: .42, cut: 3, env: 7 },
  sub: { name: '808-bass', group: 'Bass', osc: [['sine', 1, 0, 1], ['triangle', 1, 0, .25]], drop: 2.2, a: .003, d: 1.8, s: .25, r: .18, gain: .62, cut: 12, env: 0 },
  acid: { name: 'Acid-bass', group: 'Bass', osc: [['sawtooth', 1, 0, 1]], q: 14, a: .003, d: .3, s: .4, r: .06, gain: .26, cut: 2, env: 14 },
  reese: { name: 'Mørk bass', group: 'Bass', osc: [['sawtooth', 1, -18, .5], ['sawtooth', 1, 18, .5], ['sine', .5, 0, .6]], a: .01, d: .3, s: .8, r: .1, gain: .36, cut: 5, env: 2 },
  wobble: { name: 'Wobble-bass', group: 'Bass', osc: [['sawtooth', 1, -6, .5], ['square', 1, 6, .4], ['sine', .5, 0, .5]], q: 6, lfo: [5, 0, 1900], a: .005, d: .2, s: .9, r: .08, gain: .3, cut: 6, env: 0 },
  fmbass: { name: 'Gummibass', group: 'Bass', osc: [['sine', 1, 0, 1]], fm: { ratio: 2, index: 3.5, decay: .18 }, a: .002, d: .6, s: .3, r: .08, gain: .5, cut: 20, env: 0 },
  donk: { name: 'Donk-bass', group: 'Bass', osc: [['sine', 1, 0, 1], ['triangle', 1, 0, .2]], fm: { ratio: 2, index: 7, decay: .06 }, drop: 1.6, dropTime: .03, a: .002, d: .3, s: .01, r: .08, gain: 1.1, cut: 14, env: 0 },
  supersaw: { name: 'Supersaw', group: 'Lead', osc: [-22, -11, 0, 11, 22].map(det => ['sawtooth', 1, det, .3]), a: .01, d: .3, s: .8, r: .25, gain: .2, cut: 10, env: 6 },
  // make: regnes ut første gang den velges, og spilles så som en innspilt lyd
  sync: { name: 'Sync-lead', group: 'Lead', sampled: true, make: 'syncSet', fallback: 'lead', a: .003, r: .16, gain: .3 },
  obrass: { name: 'Synthblåsere', group: 'Lead', osc: [['sawtooth', 1, -6, .5], ['sawtooth', 1, 6, .5], ['sawtooth', 2, 2, .12]], a: .012, d: .5, s: .82, r: .18, gain: .3, cut: 9, env: 7 },
  stab: { name: 'House-stab', group: 'Lead', osc: [['sawtooth', 1, -8, .5], ['sawtooth', 1, 8, .5], ['square', .5, 0, .3]], q: 4, a: .002, d: .22, s: .01, r: .12, gain: .34, cut: 2, env: 10 },
  hoover: { name: 'Hoover', group: 'Lead', osc: [['sawtooth', 1, -20, .35], ['sawtooth', 1, 20, .35], ['square', .5, 0, .35], ['sawtooth', 2, 9, .15]], drop: .6, dropTime: .13, lfo: [6, 9, 0], a: .006, d: .3, s: .85, r: .2, gain: .22, cut: 9, env: 4 },
  gfunk: { name: 'G-funk', group: 'Lead', osc: [['sawtooth', 1, 0, .35], ['sine', 1, 0, .6], ['sine', 2, 0, .25]], lfo: [5.5, 16, 0], a: .02, d: .2, s: .9, r: .1, gain: .2, cut: 6, env: 0 },
  flute: { name: 'Synthfløyte', group: 'Lead', osc: [['triangle', 1, 0, 1], ['sine', 2, 0, .15]], lfo: [5, 12, 0], a: .05, d: .2, s: .8, r: .12, gain: .26, cut: 8, env: 0 },
  bell: { name: 'Klokke', group: 'Klokker og tangenter', osc: [['sine', 1, 0, 1]], fm: { ratio: 3.5, index: 3, decay: 1 }, a: .002, d: 2.4, s: .01, r: .8, gain: .3, cut: 30, env: 0 },
  // Modulator på 3,5 ganger tonen gir de skjeve overtonene i et metallrør. Det siste paret er selve slaget
  tubular: { name: 'Rørklokker', group: 'Klokker og tangenter', osc: [['sine', 1, -3, .6], ['sine', 1, 3, .5], ['sine', 2, 0, .22]], fm: [{ osc: 0, ratio: 3.5, index: 5, decay: 3.2, rest: .5 }, { osc: 1, ratio: 3.5, index: 2.4, decay: 5, rest: .3 }, { osc: 2, ratio: 7, index: 16, decay: .25, rest: 0 }], a: .002, d: 5, s: .01, r: 1.5, gain: .3, cut: 40, env: 0, restrike: true },
  kalimba: { name: 'Kalimba', group: 'Klokker og tangenter', osc: [['sine', 1, 0, 1], ['sine', 3, 0, .12]], fm: { ratio: 5, index: 1.6, decay: .08 }, a: .002, d: .7, s: .01, r: .3, gain: .42, cut: 20, env: 0 },
  dream: { name: 'Drøm', group: 'Myke', osc: [['triangle', 1, -7, .6], ['triangle', 2, 7, .25], ['sine', .5, 0, .4]], lfo: [.6, 6, 500], a: .35, d: 1, s: .85, r: 1.1, gain: .26, cut: 5, env: 0 },
  eighties: { name: '80-talls', group: 'Myke', osc: [['sawtooth', 1, -12, .4], ['sawtooth', 1, 12, .4], ['square', 2, 4, .12]], lfo: [4, 5, 0], a: .06, d: .5, s: .75, r: .5, gain: .2, cut: 5, env: 4 },
  ufo: { name: 'Ufo', group: 'Effekter', osc: [['sine', 1, 0, 1], ['triangle', 1.5, 0, .2]], lfo: [6.5, 90, 0], a: .06, d: .2, s: .9, r: .4, gain: .24, cut: 12, env: 0 },
  laser: { name: 'Laser', group: 'Effekter', osc: [['sawtooth', 1, 0, .5], ['square', 1, 10, .4]], drop: 8, dropTime: .22, a: .002, d: .5, s: .15, r: .1, gain: .24, cut: 16, env: 0 },
  // Innspilte lyder. fallback er synthlyden som brukes til filen er lastet.
  grand: { name: 'Piano', sampled: true, fallback: 'piano', a: .002, r: .3, gain: .5 },
  guitar: { name: 'Gitar', sampled: true, fallback: 'pluck', a: .002, r: .3, gain: .5 },
  rockgtr: { name: 'Rockegitar', sampled: true, fallback: 'lead', a: .002, r: .12, gain: .36 },
  strings: { name: 'Strykere', sampled: true, fallback: 'pad', a: .02, r: .5, gain: .55 },
  brass: { name: 'Blåsere', sampled: true, fallback: 'lead', a: .005, r: .2, gain: .5 },
  choir: { name: 'Kor', sampled: true, fallback: 'pad', a: .02, r: .5, gain: .52 },
  ebass: { name: 'Bassgitar', sampled: true, fallback: 'bass', a: .002, r: .1, gain: .7 },
  rhodes: { name: 'Rhodes', sampled: true, fallback: 'piano', a: .002, r: .25, gain: .25 },
  slap: { name: 'Slapbass', sampled: true, fallback: 'bass', a: .002, r: .08, gain: 1 },
  sax: { name: 'Saksofon', sampled: true, fallback: 'lead', a: .01, r: .15, gain: .32 },
  shaku: { name: 'Shakuhachi', sampled: true, fallback: 'flute', a: .01, r: .25, gain: .34 },
  // from og make: lages av en annen innspilling, se vintage(). scoop: hvor langt under tonen den starter, i halvtoner
  samplerflute: { name: 'Sampler-fløyte', sampled: true, from: 'shaku', make: 'vintage', scoop: 2, fallback: 'flute', a: .003, r: .35, gain: .34 },
  marimba: { name: 'Marimba', sampled: true, fallback: 'kalimba', a: .002, r: .4, gain: .45 },
  orchhit: { name: 'Orkesterstøt', sampled: true, fallback: 'stab', a: .002, r: .3, gain: .45 },
};
const KITS = {
  kit: { name: 'Synth' },
  acoustic: { name: 'Akustisk', sampled: true },
  tr808: { name: '808', sampled: true },
  tr909: { name: '909', sampled: true },
  // Lages i appen, se eightiesKit(), lofiKit() og chipKit()
  kit80: { name: '80-talls', sampled: true, from: 'acoustic', make: 'eightiesKit' },
  kitlofi: { name: 'Lo-fi', sampled: true, from: 'acoustic', make: 'lofiKit' },
  kit8: { name: '8-bit', group: 'Synth', sampled: true, make: 'chipKit' },
};
const DRUM_LEVEL = [1, .75, .65, .35, .35, .75, .5, .45]; // samme rekkefølge som DRUMS

class Engine {
  // ctx oppgis bare ved eksport, da brukes en OfflineAudioContext
  constructor(trackCount, ctx) {
    const c = this.ctx = ctx || new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    this.kit = 'kit';
    this.samples = {}; // id -> { tone: { buffer, offset, level } }
    this.loading = {};
    this.master = c.createGain();
    this.master.gain.value = .8;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -12; comp.ratio.value = 6; comp.attack.value = .004; comp.release.value = .15;
    // Kompressoren løfter nivået, så det skrus ned igjen. Toppene den ikke rekker å ta, rundes av
    // i stedet for å klippe: kurven er helt rett opp til 0,8 og nærmer seg så 1. Den dekker -2 til 2.
    const level = c.createGain();
    level.gain.value = .72 / 2;
    this.output = c.createWaveShaper();
    this.output.curve = Float32Array.from({ length: 4001 }, (_, i) => {
      const x = i / 1000 - 2, a = Math.abs(x);
      return a <= .8 ? x : Math.sign(x) * (.8 + .19 * Math.tanh((a - .8) / .19));
    });
    this.master.connect(comp).connect(level).connect(this.output).connect(c.destination);

    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;

    const ir = c.createBuffer(2, c.sampleRate * 1.4, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    }
    const reverb = c.createConvolver();
    reverb.buffer = ir;
    reverb.connect(this.master);

    // Ekko: hver gjentakelse er svakere og litt mørkere enn den forrige. Felles for sporene, som sender hver sin mengde
    this.delay = c.createDelay(1);
    const damp = c.createBiquadFilter(), thin = c.createBiquadFilter(), again = c.createGain();
    damp.type = 'lowpass'; damp.frequency.value = 3800; damp.Q.value = 0;
    thin.type = 'highpass'; thin.frequency.value = 180; thin.Q.value = 0;
    again.gain.value = .42;
    this.delay.connect(damp).connect(thin).connect(this.master);
    thin.connect(again).connect(this.delay);

    // Pitch bend og vibrato påvirker bare det som spilles live
    this.bend = c.createConstantSource(); this.bend.offset.value = 0; this.bend.start();
    const lfo = c.createOscillator(); lfo.frequency.value = 5.5; lfo.start();
    this.vibrato = c.createGain(); this.vibrato.gain.value = 0;
    lfo.connect(this.vibrato);

    this.buses = Array.from({ length: trackCount }, (_, i) => {
      const filter = c.createBiquadFilter(), vol = c.createGain(), send = c.createGain(), echo = c.createGain();
      filter.type = 'lowpass'; filter.frequency.value = 18000;
      send.gain.value = echo.gain.value = 0;
      const duck = c.createGain();
      filter.connect(vol).connect(duck); duck.connect(this.master); duck.connect(send).connect(reverb); duck.connect(echo).connect(this.delay);
      return { input: filter, filter, vol, duck, send, echo, voices: new Set() };
    });
  }

  get now() { return this.ctx.currentTime; }
  get latency() { return this.ctx.outputLatency || this.ctx.baseLatency || 0; }

  setBus(i, volume, tone, instant) {
    const b = this.buses[i];
    if (instant) { b.vol.gain.value = volume * volume * 1.5; b.filter.frequency.value = 150 * Math.pow(120, tone); return; }
    b.vol.gain.setTargetAtTime(volume * volume * 1.5, this.now, .015);
    if (!b.swept) b.filter.frequency.setTargetAtTime(150 * Math.pow(120, tone), this.now, .015); // sveipet styrer filteret selv
  }
  // Filteret åpner eller lukker seg gjennom loopen. Kalles for hvert steg, med hvor langt man er kommet (0 til 1) nå og ved neste steg
  sweep(i, kind, tone, from, to, t, step) {
    const b = this.buses[i], p = b.filter.frequency, dark = Math.min(tone, .18);
    const freq = x => 150 * Math.pow(120, dark + (tone - dark) * (kind === 'open' ? x : 1 - x));
    t = Math.max(t, this.now);
    b.swept = true;
    p.setTargetAtTime(freq(from), t, .004);
    p.setTargetAtTime(freq(to), t + .02, step / 2);
  }
  endSweep(i, tone, t = this.now) {
    const b = this.buses[i], p = b.filter.frequency;
    if (!b.swept) return;
    b.swept = false;
    p.cancelScheduledValues(t); p.setTargetAtTime(150 * Math.pow(120, tone), t, .015);
  }

  // Mengden av hver effekt, 0 til 1
  setFx(i, reverb, echo, instant) {
    const b = this.buses[i], set = (p, v) => instant ? p.value = v : p.setTargetAtTime(v, this.now, .015);
    set(b.send.gain, reverb * reverb * .9); set(b.echo.gain, echo * echo * .8);
  }
  // Basstromma dytter de andre sporene ned, og de kommer tilbake i løpet av slaget
  pump(amount, t, step) {
    t = Math.max(t, this.now);
    for (const { duck } of this.buses.slice(1)) {
      duck.gain.setTargetAtTime(1 - .92 * amount, t, .004);
      duck.gain.setTargetAtTime(1, t + .04, step * 1.1);
    }
  }
  // Tre sekstendeler mellom hvert ekko, så det havner mellom slagene
  setEchoTime(step, instant) {
    const s = Math.min(1, step * 3), p = this.delay.delayTime;
    if (instant) p.value = s; else p.setTargetAtTime(s, this.now, .03);
  }

  silence(i) { for (const v of [...this.buses[i].voices]) if (!v.live) v.kill(); }

  // Lastes med <script> og ikke fetch, så det virker også når siden åpnes rett fra disk
  load(id) {
    if (!(INSTRUMENTS[id] || KITS[id])?.sampled || this.samples[id]) return Promise.resolve();
    const { from, make } = INSTRUMENTS[id] || KITS[id];
    return this.loading[id] ??= (async () => {
      try {
        if (make) {
          if (from) await this.load(from);
          this.samples[id] = await this[make](this.samples[from]);
          return;
        }
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = `sounds/${id}.js`; s.onload = resolve;
          s.onerror = () => { s.remove(); reject(new Error('Fant ikke ' + s.src)); };
          document.head.append(s);
        });
        const set = {};
        await Promise.all(Object.entries(window.SOUNDS[id]).map(async ([n, b64]) => {
          const bytes = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0));
          const buffer = await this.ctx.decodeAudioData(bytes.buffer);
          const d = buffer.getChannelData(0);
          let peak = 0, i = 0;
          for (const x of d) peak = Math.max(peak, Math.abs(x));
          while (i < d.length && Math.abs(d[i]) < peak * .02) i++; // mp3 starter med litt stillhet
          set[n] = { buffer, peak, offset: Math.max(0, i / buffer.sampleRate - .002) };
        }));
        delete window.SOUNDS[id];
        const loudest = Math.max(...Object.values(set).map(s => s.peak));
        for (const s of Object.values(set)) s.level = 1 / (KITS[id] ? s.peak : loudest);
        this.samples[id] = set;
      } finally { delete this.loading[id]; }
    })();
  }

  // Oscillator-sync, som på Roland JX-8P: en svinger starter en annen på nytt for hver periode, mens den andre synker i
  // tonehøyde. Grunntonen ligger fast, men klangen sveiper. Nettleseren har ikke dette selv, så bølgen regnes ut her.
  async syncSet() {
    const rate = this.ctx.sampleRate, set = {}, OVER = 4, TAPS = 24;
    // Regnes ut med fire ganger så mange punkter og filtreres ned, ellers kommer det skurrende toner som ikke hører hjemme
    const fir = Float32Array.from({ length: TAPS }, (_, i) => { const x = (i - (TAPS - 1) / 2) / OVER * .9; return Math.sin(Math.PI * x) / (Math.PI * x) * (.5 - .5 * Math.cos(2 * Math.PI * (i + .5) / TAPS)); });
    const sum = fir.reduce((a, b) => a + b), pause = () => new Promise(go => setTimeout(go)); // slipper musikken til underveis
    for (let n = 33; n <= 93; n += 4) {
      // Sløyfen er et helt antall perioder for begge de to lagene, så skjøten ikke høres
      const f = 440 * 2 ** ((n - 69) / 12), periods = Math.round(f * 1.2), loopLen = Math.round(periods / f * rate), loopStart = Math.round(1.35 * rate);
      const len = loopStart + loopLen, raw = new Float32Array(len * OVER + TAPS), layers = [periods / loopLen, (periods + 2) / loopLen];
      for (let i = 0; i < raw.length; i++) {
        if (i % 80000 === 0) await pause();
        const t = i / OVER, left = Math.max(0, 1 - t / rate / 1.3), ratio = 1.7 + 3.6 * left ** 3;
        for (const step of layers) { const main = t * step % 1; raw[i] += main * ratio % 1 * 2 - 1 + (main - .5) * .7; }
      }
      const buffer = this.ctx.createBuffer(1, len, rate), d = buffer.getChannelData(0);
      let dc = 0, peak = 0;
      for (let i = 0; i < len; i++) {
        if (i % 30000 === 0) await pause();
        let x = 0;
        for (let k = 0; k < TAPS; k++) x += raw[i * OVER + k] * fir[k];
        x /= sum; dc += (x - dc) * .002; d[i] = x - dc;
        peak = Math.max(peak, Math.abs(d[i]));
      }
      set[n] = { buffer, peak, offset: 0, level: 1 / peak, loop: [loopStart / rate, len / rate] };
    }
    return set;
  }

  // Gjør ferdige trommelyder om til et sett. trim jevner ut styrken mellom settene
  drumSet(sounds, trim) {
    return Object.fromEntries(sounds.map((d, n) => {
      const buffer = this.ctx.createBuffer(1, d.length, this.ctx.sampleRate);
      buffer.copyToChannel(d, 0);
      let peak = 0;
      for (const x of d) peak = Math.max(peak, Math.abs(x));
      return [n, { buffer, peak, offset: 0, level: trim[n] / peak }];
    }));
  }
  // Stor romklang som kuttes brått, slik skarptrommene låt på 80-tallet. Tammene får en synketone i tillegg
  async eightiesKit(set) {
    const rate = this.ctx.sampleRate, room = this.ctx.createBuffer(1, Math.round(.3 * rate), rate), ir = room.getChannelData(0);
    for (let i = 0; i < ir.length; i++) ir[i] = (Math.random() * 2 - 1) * (1 - .5 * i / ir.length);
    const wet = [.25, 1.1, 1, .05, .05, .9, .5, .15], gate = [.3, .34, .32, .12, .5, .45, .2, 1.8], speed = [.94, .9, .95, 1.05, 1.05, .85, 1, 1];
    const sounds = await Promise.all(wet.map(async (amount, n) => {
      const c = new OfflineAudioContext(1, Math.round((gate[n] + .05) * rate), rate), s = set[n];
      const src = c.createBufferSource(), dry = c.createGain(), reverb = c.createConvolver(), send = c.createGain(), out = c.createGain();
      src.buffer = s.buffer; src.playbackRate.value = speed[n]; dry.gain.value = 1 / s.peak; send.gain.value = amount * 7; reverb.buffer = room;
      src.connect(dry).connect(out); dry.connect(reverb).connect(send).connect(out);
      out.gain.setValueAtTime(1, gate[n]); out.gain.linearRampToValueAtTime(0, gate[n] + .04);
      out.connect(c.destination); src.start(0, s.offset);
      // Basstromma og tammen får en dyp tone under: [fra, til, sveip, styrke]
      const body = { 0: [140, 48, .08, .9], 5: [230, 75, .32, 1.1] }[n];
      if (body) {
        const o = c.createOscillator(), g = c.createGain();
        o.frequency.setValueAtTime(body[0], 0); o.frequency.exponentialRampToValueAtTime(body[1], body[2]);
        g.gain.setValueAtTime(body[3], 0); g.gain.exponentialRampToValueAtTime(.05, gate[n]);
        o.connect(g).connect(out); o.start();
      }
      return (await c.startRendering()).getChannelData(0);
    }));
    return this.drumSet(sounds, [1, .95, .9, 1.7, 1.7, 1, 1, .9]);
  }
  // Som fra en slitt plate: litt langsommere, uten den øverste diskanten, grovkornet og lett presset
  async lofiKit(set) {
    const rate = this.ctx.sampleRate, top = [1800, 3200, 3000, 5200, 4800, 1800, 3000, 4500], long = [.5, .5, .45, .2, .7, .8, .3, 1.8], hold = Math.round(rate / 14000);
    const sounds = await Promise.all(top.map(async (freq, n) => {
      const c = new OfflineAudioContext(1, Math.round(long[n] * rate), rate), s = set[n], src = c.createBufferSource(), drive = c.createGain(), cut = c.createBiquadFilter(), end = c.createGain();
      src.buffer = s.buffer; src.playbackRate.value = .9; drive.gain.value = 1 / s.peak;
      cut.type = 'lowpass'; cut.frequency.value = freq; cut.Q.value = 0;
      end.gain.setValueAtTime(1, long[n] * .6); end.gain.linearRampToValueAtTime(0, long[n]);
      src.connect(drive).connect(cut).connect(end).connect(c.destination); src.start(0, s.offset);
      const d = (await c.startRendering()).getChannelData(0), out = new Float32Array(d.length);
      let peak = 0;
      for (const x of d) peak = Math.max(peak, Math.abs(x));
      for (let i = 0; i < d.length; i++) out[i] = Math.round(Math.tanh(d[i - i % hold] / peak * 2.2) * 60) / 60;
      return out;
    }));
    return this.drumSet(sounds, [.7, .7, .6, .6, .5, .65, .8, .6]);
  }
  // Slik spillmaskinene lagde trommer: trappete trekantbølge, firkantbølge og støy, med bare 16 trinn i volumet
  chipKit() {
    const rate = this.ctx.sampleRate, step = x => Math.round(x * 15) / 15;
    const noise = speed => { let reg = 1, next = 0, out = 1; return i => { if (i >= next) { next += rate / speed; const bit = (reg ^ reg >> 1) & 1; reg = reg >> 1 | bit << 14; out = reg & 1 ? 1 : -1; } return out; }; };
    const wave = (shape, f0, f1, sweep) => { let phase = 0; return i => { phase += f0 * (f1 / f0) ** Math.min(1, i / rate / sweep) / rate; const x = phase % 1; return shape === 'square' ? (x < .5 ? 1 : -1) : step(1 - Math.abs(4 * x - 2) / 2) * 2 - 1; }; };
    // Hver lyd er lag av [bølge, styrke, hvor fort den dør ut, start]
    const make = (len, ...layers) => Float32Array.from({ length: Math.round(len * rate) }, (_, i) => layers.reduce((sum, [fn, gain, decay, from = 0]) => {
      const t = i / rate - from, x = fn(i);
      return t < 0 ? sum : sum + x * gain * step(Math.max(0, 1 - t / decay) ** 1.6);
    }, 0));
    return this.drumSet([
      make(.22, [wave('triangle', 240, 48, .09), 1, .22], [noise(6000), .3, .015]),
      make(.18, [noise(11000), .8, .17], [wave('triangle', 260, 150, .05), .7, .07]),
      make(.2, [noise(7000), .7, .025], [noise(7000), .7, .025, .024], [noise(7000), .7, .15, .048]),
      make(.05, [noise(30000), 1, .045]),
      make(.26, [noise(30000), 1, .25]),
      make(.26, [wave('triangle', 300, 90, .2), 1, .26]),
      make(.04, [wave('square', 1700, 1500, .03), 1, .035]),
      make(1, [noise(17000), 1, 1]),
    ], [1, .6, .35, .8, .5, .9, .7, .5]);
  }

  // Som en sampler fra 80-tallet: ett opptak strukket over hele klaviaturet, 8 bit, lav samplingsrate og en sløyfe
  // som holder tonen. Opptaket får også mer pust i anslaget.
  vintage(set, root = 72) {
    const { buffer, offset, peak } = set[root], rate = buffer.sampleRate, from = Math.round(offset * rate);
    const src = buffer.getChannelData(0).subarray(from, from + Math.round(2.6 * rate)), len = src.length, d = new Float32Array(len);
    let low = 0;
    for (let i = 0; i < len; i++) {
      const t = i / rate, noise = Math.random() * 2 - 1;
      low += (noise - low) * .25;
      d[i] = src[i] / peak * (1 + .8 * Math.exp(-t / .12)) + (noise - low) * (.22 * Math.exp(-t / .1) + .012);
    }
    // Slutten tones over i det som ligger rett før sløyfen starter, så skjøten ikke høres
    const loopStart = Math.round(1.1 * rate), fade = Math.round(.35 * rate);
    for (let i = 0; i < fade; i++) { const a = i / fade * Math.PI / 2, k = len - fade + i; d[k] = d[k] * Math.cos(a) + d[loopStart - fade + i] * Math.sin(a); }
    let top = 0;
    for (const x of d) top = Math.max(top, Math.abs(x));
    const out = this.ctx.createBuffer(1, len, rate), o = out.getChannelData(0), hold = rate / 27700;
    for (let i = 0; i < len; i++) {
      const x = d[Math.floor(Math.floor(i / hold) * hold)] / top;
      const packed = Math.round(Math.log1p(255 * Math.abs(x)) / Math.log(256) * 127) / 127; // 8 bit, finest for svake lyder
      o[i] = Math.sign(x) * (256 ** packed - 1) / 255;
    }
    return { [root]: { buffer: out, peak: 1, offset: 0, level: 1, loop: [loopStart / rate, len / rate] } };
  }

  // dur = null betyr at tonen holdes til off() kalles. live er sann for det man spiller selv, og 'arp' fra arpeggiatoren
  note(bus, instId, midi, vel, t, dur, live) {
    const c = this.ctx, b = this.buses[bus];
    let p = INSTRUMENTS[instId];
    const set = p.sampled && this.samples[instId];
    if (p.sampled && !set) p = INSTRUMENTS[p.fallback];
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    // Lydtråden ligger litt foran det vi ser. Uten litt margin hoppes den myke starten over, og det klikker
    t = Math.max(t, this.now + (live ? Math.min(.012, c.baseLatency || 0) : 0));
    // Samme tone fra loopen og fra spilleren samtidig blir dobbelt så sterk, så bare én får klinge
    for (const v of [...b.voices]) {
      if (v.midi !== midi) continue;
      if (v.fade && v.released) v.fade(t); // bare en hale igjen, så den nye tonen får overta mykt
      else if (v.fade === null) continue; // er alt på vei ut
      else if (live === 'arp') { if (v.live !== 'arp') v.kill(t); } // tonene er planlagt litt fram i tid
      else if (live) v.kill();
      else if (v.live && !v.released) return null;
    }
    const amp = c.createGain(), out = c.createGain(), flt = c.createBiquadFilter();
    const peak = p.gain * (.3 + .7 * vel);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(peak, t + p.a);
    if (!set) amp.gain.setTargetAtTime(peak * p.s, t + p.a, p.d / 3);
    const lim = x => Math.min(18000, Math.max(200, x));
    flt.type = 'lowpass'; flt.Q.value = set ? 0 : p.q || 1;
    if (set) flt.frequency.value = 2500 + 15500 * vel; // svake anslag låter litt mørkere
    else {
      flt.frequency.setValueAtTime(lim(f * (p.cut + p.env * vel)), t);
      flt.frequency.setTargetAtTime(lim(f * p.cut), t, .09);
    }
    flt.connect(amp).connect(out).connect(b.input);

    const oscs = set ? [this.sampleSource(set, midi, t, flt, live, p.scoop)] : p.osc.map(([type, ratio, det, g]) => {
      const o = c.createOscillator(), og = c.createGain();
      o.type = type; o.detune.value = det; og.gain.value = g;
      o.frequency.setValueAtTime(f * ratio * (p.drop || 1), t);
      if (p.drop) o.frequency.exponentialRampToValueAtTime(f * ratio, t + (p.dropTime || .05));
      if (live) { this.bend.connect(o.detune); this.vibrato.connect(o.detune); }
      o.connect(og).connect(flt);
      o.start(t);
      return o;
    });
    // fm: én eller flere modulatorer. osc er nummeret på svingeren som moduleres
    for (const { osc = 0, ratio, index, decay, rest = .12 } of [p.fm || []].flat()) {
      if (f * ratio > c.sampleRate * .45) continue; // over det som kan gjengis
      const m = c.createOscillator(), mg = c.createGain();
      m.frequency.value = f * ratio;
      mg.gain.setValueAtTime(f * index * vel, t);
      mg.gain.setTargetAtTime(f * rest, t, decay / 3);
      m.connect(mg).connect(oscs[osc].frequency);
      m.start(t);
      oscs.push(m);
    }
    if (p.lfo) {
      const [rate, pitch, filter] = p.lfo, l = c.createOscillator(), lp = c.createGain(), lf = c.createGain();
      l.frequency.value = rate; lp.gain.value = pitch; lf.gain.value = filter;
      for (const o of oscs) l.connect(lp).connect(o.detune);
      l.connect(lf).connect(flt.detune);
      l.start(t);
      oscs.push(l);
    }
    const pad = !set && p.pad, padAmp = pad && c.createGain();
    if (pad) {
      const soft = c.createBiquadFilter();
      soft.type = 'lowpass'; soft.Q.value = 0; soft.frequency.value = lim(f * pad.cut);
      padAmp.gain.setValueAtTime(0, t);
      padAmp.gain.linearRampToValueAtTime(pad.gain * (.3 + .7 * vel), t + pad.a);
      soft.connect(padAmp).connect(out);
      for (const [type, ratio, det, g] of pad.osc) {
        const o = c.createOscillator(), og = c.createGain();
        o.type = type; o.frequency.value = f * ratio; o.detune.value = det; og.gain.value = g;
        if (live) { this.bend.connect(o.detune); this.vibrato.connect(o.detune); }
        o.connect(og).connect(soft); o.start(t); oscs.push(o);
      }
    }
    const stopAll = at => oscs.forEach(o => o.stop(at));
    const voice = {
      live, midi, released: false,
      off: at => {
        voice.released = true;
        at = Math.max(at, t + p.a);
        amp.gain.setTargetAtTime(0, at, p.r / 3);
        if (pad) padAmp.gain.setTargetAtTime(0, Math.max(at, t + pad.a), pad.r / 3);
        stopAll(at + Math.max(p.r, pad ? pad.a + pad.r : 0) * 2.5);
      },
      fade: (pad || p.restrike) && (at => { voice.fade = null; (pad ? padAmp : out).gain.setTargetAtTime(0, at, .06); stopAll(at + .3); }), // bare én gang, ellers lever den for lenge
      kill: (at = this.now) => { out.gain.setTargetAtTime(0, at, .008); stopAll(at + .06); },
    };
    b.voices.add(voice);
    oscs[0].onended = () => {
      b.voices.delete(voice);
      if (live) for (const o of oscs) { try { this.bend.disconnect(o.detune); this.vibrato.disconnect(o.detune); } catch { /* FM-oscillatoren er ikke koblet til */ } }
      out.disconnect();
    };
    if (dur != null) voice.off(t + dur);
    return voice;
  }

  sampleSource(set, midi, t, dest, live, scoop) {
    const root = Object.keys(set).map(Number).reduce((a, n) => Math.abs(n - midi) < Math.abs(a - midi) ? n : a);
    const s = set[root], src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = s.buffer;
    const speed = Math.pow(2, (midi - root) / 12);
    src.playbackRate.value = speed;
    if (scoop) {
      // Venter litt før den glir, ellers er det over før pusten er hørbar
      for (const at of [t, t + .045]) src.playbackRate.setValueAtTime(speed * Math.pow(2, -scoop / 12), at);
      src.playbackRate.exponentialRampToValueAtTime(speed, t + .17);
    }
    if (s.loop) { src.loop = true; [src.loopStart, src.loopEnd] = s.loop; }
    if (live && src.detune) { this.bend.connect(src.detune); this.vibrato.connect(src.detune); }
    g.gain.value = s.level;
    src.connect(g).connect(dest);
    src.start(t, s.offset);
    return src;
  }

  drum(n, vel, t) {
    const c = this.ctx, dest = this.buses[0].input;
    t = Math.max(t, this.now);
    const v = .25 + .75 * vel;
    const env = (peak, decay, at = t) => {
      const g = c.createGain();
      g.gain.setValueAtTime(peak * v, at);
      g.gain.exponentialRampToValueAtTime(.0005, at + decay);
      g.connect(dest);
      return g;
    };
    const tone = (type, f0, f1, sweep, peak, decay) => {
      const o = c.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + sweep);
      o.connect(env(peak, decay)); o.start(t); o.stop(t + decay);
    };
    const hiss = (type, freq, q, peak, decay, at = t) => {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = env(peak, decay, at);
      s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
      s.connect(f).connect(g); s.start(at, Math.random() * .5); s.stop(at + decay);
      return g;
    };
    if (n === 3 && this.openHat) this.openHat.gain.cancelScheduledValues(t), this.openHat.gain.setTargetAtTime(0, t, .008);
    if (n === 3 || n === 4) this.openHat = null;
    const s = this.samples[this.kit]?.[n];
    if (s) {
      const src = c.createBufferSource(), g = c.createGain();
      src.buffer = s.buffer;
      g.gain.setValueAtTime(s.level * DRUM_LEVEL[n] * v, t);
      src.connect(g).connect(dest); src.start(t, s.offset);
      if (n === 4) this.openHat = g;
      return;
    }
    switch (n) {
      case 0: tone('sine', 165, 46, .09, 1, .42); hiss('lowpass', 2500, 1, .25, .015); break;
      case 1: tone('triangle', 240, 170, .05, .5, .14); hiss('highpass', 1600, .7, .5, .2); break;
      case 2: [0, .011, .022].forEach(d => hiss('bandpass', 1300, 1.2, .7, .03, t + d)); hiss('bandpass', 1300, 1, .7, .2, t + .032); break;
      case 3: hiss('highpass', 8000, 1, .35, .055); break;
      case 4: this.openHat = hiss('highpass', 7500, 1, .32, .38); break;
      case 5: tone('sine', 210, 95, .18, .75, .34); break;
      case 6: tone('triangle', 1750, 1600, .02, .45, .045); hiss('bandpass', 2600, 3, .4, .03); break;
      case 7: hiss('highpass', 4800, .6, .4, 1.5); hiss('bandpass', 7000, 2, .25, .7); break;
    }
  }

  click(t, strong) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.frequency.value = strong ? 1600 : 1050;
    g.gain.setValueAtTime(.3, t); g.gain.exponentialRampToValueAtTime(.001, t + .04);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + .05);
  }
}
