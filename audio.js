// Lydmotor: alle lyder lages i nettleseren med Web Audio, ingen lydfiler.
'use strict';

const DRUMS = ['Basstromme', 'Skarp', 'Klapp', 'Hi-hat', 'Åpen hat', 'Tam', 'Kant', 'Crash'];
const DRUMS_SHORT = ['Bass', 'Skarp', 'Klapp', 'Hi-hat', 'Åpen', 'Tam', 'Kant', 'Crash'];

// osc: [bølgeform, frekvensforhold, detune i cent, styrke]. a/d/s/r: attack, decay, sustain, release.
// cut: filterets startfrekvens som multiplum av tonen, env: hvor mye filteret åpner seg i anslaget.
const INSTRUMENTS = {
  piano: { name: 'El-piano', osc: [['sine', 1, 0, 1], ['sine', 2, 3, .15]], fm: { ratio: 1, index: 1.6, decay: .5 }, a: .003, d: 1.6, s: .12, r: .25, gain: .34, cut: 14, env: 0 },
  pad: { name: 'Pad', osc: [['sawtooth', 1, -9, .5], ['sawtooth', 1, 9, .5], ['triangle', .5, 0, .4]], a: .18, d: .6, s: .8, r: .7, gain: .17, cut: 4, env: 1 },
  organ: { name: 'Orgel', osc: [['sine', 1, 0, 1], ['sine', 2, 0, .6], ['sine', 3, 0, .35], ['sine', .5, 0, .5]], a: .008, d: .1, s: .95, r: .07, gain: .15, cut: 20, env: 0 },
  pluck: { name: 'Pluck', osc: [['sawtooth', 1, 0, .6], ['square', 1, 6, .4]], a: .002, d: .35, s: .02, r: .15, gain: .26, cut: 2, env: 8 },
  lead: { name: 'Synth-lead', osc: [['sawtooth', 1, -6, .5], ['square', 1, 6, .4]], a: .008, d: .2, s: .7, r: .12, gain: .2, cut: 6, env: 4 },
  chip: { name: '8-bit', osc: [['square', 1, 0, 1]], a: .002, d: .15, s: .6, r: .04, gain: .14, cut: 30, env: 0 },
  bass: { name: 'Synthbass', osc: [['sawtooth', 1, 0, .7], ['square', .5, 0, .4]], a: .004, d: .25, s: .55, r: .08, gain: .42, cut: 3, env: 7 },
  sub: { name: '808-bass', osc: [['sine', 1, 0, 1], ['triangle', 1, 0, .25]], drop: 2.2, a: .003, d: 1.8, s: .25, r: .18, gain: .62, cut: 12, env: 0 },
};

class Engine {
  constructor(trackCount) {
    const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    this.master = c.createGain();
    this.master.gain.value = .8;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -12; comp.ratio.value = 6; comp.attack.value = .004; comp.release.value = .15;
    this.output = c.createGain();
    this.output.gain.value = .72; // kompressoren løfter nivået, så vi trenger litt luft mot klipping
    this.master.connect(comp).connect(this.output).connect(c.destination);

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

    // Pitch bend og vibrato påvirker bare det som spilles live
    this.bend = c.createConstantSource(); this.bend.offset.value = 0; this.bend.start();
    const lfo = c.createOscillator(); lfo.frequency.value = 5.5; lfo.start();
    this.vibrato = c.createGain(); this.vibrato.gain.value = 0;
    lfo.connect(this.vibrato);

    this.buses = Array.from({ length: trackCount }, (_, i) => {
      const filter = c.createBiquadFilter(), vol = c.createGain(), send = c.createGain();
      filter.type = 'lowpass'; filter.frequency.value = 18000;
      send.gain.value = i === 0 ? .05 : i === 1 ? .02 : .2;
      filter.connect(vol); vol.connect(this.master); vol.connect(send).connect(reverb);
      return { input: filter, filter, vol, voices: new Set() };
    });
  }

  get now() { return this.ctx.currentTime; }
  get latency() { return this.ctx.outputLatency || this.ctx.baseLatency || 0; }

  setBus(i, volume, tone) {
    const b = this.buses[i];
    b.vol.gain.setTargetAtTime(volume * volume * 1.5, this.now, .015);
    b.filter.frequency.setTargetAtTime(150 * Math.pow(120, tone), this.now, .015);
  }

  silence(i) { for (const v of [...this.buses[i].voices]) if (!v.live) v.kill(); }

  // dur = null betyr at tonen holdes til off() kalles
  note(bus, instId, midi, vel, t, dur, live) {
    const c = this.ctx, p = INSTRUMENTS[instId], b = this.buses[bus];
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    t = Math.max(t, this.now);
    const amp = c.createGain(), out = c.createGain(), flt = c.createBiquadFilter();
    const peak = p.gain * (.3 + .7 * vel);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(peak, t + p.a);
    amp.gain.setTargetAtTime(peak * p.s, t + p.a, p.d / 3);
    const lim = x => Math.min(18000, Math.max(200, x));
    flt.type = 'lowpass'; flt.Q.value = 1;
    flt.frequency.setValueAtTime(lim(f * (p.cut + p.env * vel)), t);
    flt.frequency.setTargetAtTime(lim(f * p.cut), t, .09);
    flt.connect(amp).connect(out).connect(b.input);

    const oscs = p.osc.map(([type, ratio, det, g]) => {
      const o = c.createOscillator(), og = c.createGain();
      o.type = type; o.detune.value = det; og.gain.value = g;
      o.frequency.setValueAtTime(f * ratio * (p.drop || 1), t);
      if (p.drop) o.frequency.exponentialRampToValueAtTime(f * ratio, t + .05);
      if (live) { this.bend.connect(o.detune); this.vibrato.connect(o.detune); }
      o.connect(og).connect(flt);
      o.start(t);
      return o;
    });
    if (p.fm) {
      const m = c.createOscillator(), mg = c.createGain();
      m.frequency.value = f * p.fm.ratio;
      mg.gain.setValueAtTime(f * p.fm.index * vel, t);
      mg.gain.setTargetAtTime(f * .12, t, p.fm.decay / 3);
      m.connect(mg).connect(oscs[0].frequency);
      m.start(t);
      oscs.push(m);
    }
    const stopAll = at => oscs.forEach(o => o.stop(at));
    const voice = {
      live,
      off: at => {
        at = Math.max(at, t + p.a);
        amp.gain.setTargetAtTime(0, at, p.r / 3);
        stopAll(at + p.r * 2.5);
      },
      kill: () => { out.gain.setTargetAtTime(0, this.now, .008); stopAll(this.now + .06); },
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
