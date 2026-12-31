// Tamamen sentezlenmiş ses: Web Audio osilatörleri ve gürültü. Ses dosyası yoktur.
const LOUD = { shoot: 0.5, hit: 0.5 };

class AudioEngine {
  ctx = null; volume = 0.7; music = 0.5; last = new Map();
  /** Tarayıcı kuralı: ilk kullanıcı hareketinde açılır. */
  unlock() {
    if (!this.ctx) {
      const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!AC) return;
      const c = (this.ctx = new AC());
      this.master = c.createGain();
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 5;
      this.master.connect(comp).connect(c.destination);
      this.bus = c.createGain(); this.bus.connect(this.master);
      this.amb = c.createGain(); this.amb.connect(this.master);
      const len = c.sampleRate * 1.5, buf = (this.noiseBuf = c.createBuffer(1, len, c.sampleRate)), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.#ambient();
      this.setVolumes(this.volume, this.music);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  setVolumes(v, m) {
    this.volume = v; this.music = m;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
    this.amb.gain.setTargetAtTime(m * 0.5, this.ctx.currentTime, 0.2);
  }
  /** Yalnızlık: rüzgâr + ağır ağır değişen iki notalık ped. */
  #ambient() {
    const c = this.ctx, wind = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    wind.buffer = this.noiseBuf; wind.loop = true; f.type = 'bandpass'; f.frequency.value = 380; f.Q.value = 0.9; g.gain.value = 0.11;
    lfo.frequency.value = 0.07; lg.gain.value = 190; lfo.connect(lg).connect(f.frequency); lfo.start();
    wind.connect(f).connect(g).connect(this.amb); wind.start();
    const chords = [[110, 164.8, 246.9], [98, 146.8, 220], [87.3, 130.8, 207.7], [98, 164.8, 220]];
    let i = 0;
    const pad = () => {
      if (c.state === 'running' && this.music > 0.01) {
        const t = c.currentTime;
        for (const fr of chords[i++ % chords.length]) {
          const o = c.createOscillator(), a = c.createGain(), lp = c.createBiquadFilter();
          o.type = 'triangle'; o.frequency.value = fr; o.detune.value = Math.random() * 8 - 4; lp.type = 'lowpass'; lp.frequency.value = 700;
          a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.055, t + 3); a.gain.linearRampToValueAtTime(0, t + 9);
          o.connect(lp).connect(a).connect(this.amb); o.start(t); o.stop(t + 9.2);
        }
      }
    };
    pad();
    setInterval(pad, 7500);
  }

  #tone(out, { f, f2 = f, t = 0, d = 0.15, type = 'square', v = 0.2, a = 0.004 }) {
    const c = this.ctx, s = c.currentTime + t, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), s + d);
    g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(v, s + a); g.gain.exponentialRampToValueAtTime(0.0001, s + d);
    o.connect(g).connect(out); o.start(s); o.stop(s + d + 0.02);
  }
  #noise(out, { f = 1200, f2 = f, t = 0, d = 0.12, v = 0.3, type = 'bandpass', q = 0.8 }) {
    const c = this.ctx, s = c.currentTime + t, n = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
    n.buffer = this.noiseBuf; b.type = type; b.Q.value = q;
    b.frequency.setValueAtTime(f, s); b.frequency.exponentialRampToValueAtTime(Math.max(30, f2), s + d);
    g.gain.setValueAtTime(v, s); g.gain.exponentialRampToValueAtTime(0.0001, s + d);
    n.connect(b).connect(g).connect(out); n.start(s, Math.random()); n.stop(s + d + 0.02);
  }

  /** gain/pan: konumsal ses. gap: aynı sesin en sık tekrar aralığı (sn). */
  play(name, { gain = 1, pan = 0, gap = 0.035 } = {}) {
    const fn = SOUNDS[name];
    if (!fn || !this.ctx || this.ctx.state !== 'running' || gain < 0.03) return;
    const now = this.ctx.currentTime;
    if (now - (this.last.get(name) ?? -1) < gap) return;
    this.last.set(name, now);
    const g = this.ctx.createGain(), p = this.ctx.createStereoPanner();
    g.gain.value = gain * (LOUD[name.split(':')[0]] ?? 0.8);
    p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
    g.connect(p).connect(this.bus);
    fn((o) => this.#tone(g, o), (o) => this.#noise(g, o));
    setTimeout(() => p.disconnect(), 2500);
  }
}

const up = (T, notes, step, o) => notes.forEach((f, i) => T({ f, t: i * step, ...o }));
const SOUNDS = {
  'shoot:wave': (T, N) => { T({ f: 130, f2: 45, d: 0.25, type: 'sine', v: 0.9 }); N({ f: 500, f2: 120, d: 0.2, v: 0.6 }); },
  'shoot:arrow': (T, N) => { N({ f: 3200, f2: 700, d: 0.13, v: 0.5 }); T({ f: 700, f2: 180, d: 0.1, type: 'triangle', v: 0.45 }); },
  'shoot:dagger': (T, N) => { N({ f: 5200, f2: 2400, d: 0.08, v: 0.5, q: 2 }); N({ f: 6000, f2: 3000, t: 0.03, d: 0.07, v: 0.35, q: 2 }); },
  'shoot:petal': (T) => { T({ f: 520, f2: 880, d: 0.13, type: 'sine', v: 0.5 }); T({ f: 1040, f2: 1400, d: 0.09, type: 'sine', v: 0.2 }); },
  'shoot:ember': (T, N) => { T({ f: 200, f2: 90, d: 0.2, type: 'triangle', v: 0.8 }); N({ f: 700, f2: 300, d: 0.16, v: 0.35 }); },
  'shoot:nut': (T, N) => { T({ f: 900, f2: 420, d: 0.07, v: 0.22 }); N({ f: 2600, d: 0.05, v: 0.4 }); },
  'shoot:ice': (T, N) => { up(T, [1500, 1900, 2350], 0.02, { d: 0.09, type: 'sine', v: 0.24 }); N({ f: 6000, d: 0.07, v: 0.2 }); },
  'shoot:bolt': (T, N) => { T({ f: 1300, f2: 160, d: 0.13, type: 'sawtooth', v: 0.32 }); N({ f: 4000, f2: 1500, d: 0.09, v: 0.35 }); },
  'shoot:pellet': (T, N) => { N({ f: 1500, f2: 250, d: 0.17, v: 1, q: 0.4 }); T({ f: 170, f2: 50, d: 0.14, type: 'sine', v: 0.8 }); },
  'shoot:feather': (T, N) => { N({ f: 2400, f2: 900, d: 0.12, v: 0.5, q: 1.5 }); T({ f: 380, f2: 230, d: 0.1, type: 'triangle', v: 0.35 }); },
  'shoot:spark': (T) => T({ f: 1100, f2: 500, d: 0.06, v: 0.16 }),
  hit: (T, N) => { N({ f: 1900, f2: 500, d: 0.07, v: 0.6 }); T({ f: 320, f2: 140, d: 0.07, v: 0.22 }); },
  hurt: (T, N) => { T({ f: 210, f2: 85, d: 0.16, type: 'sawtooth', v: 0.42 }); N({ f: 700, f2: 200, d: 0.12, v: 0.5 }); },
  boom: (T, N) => { N({ f: 1000, f2: 70, d: 0.42, v: 1, type: 'lowpass' }); T({ f: 120, f2: 32, d: 0.35, type: 'sine', v: 0.9 }); },
  slam: (T, N) => { T({ f: 100, f2: 26, d: 0.55, type: 'sine', v: 1 }); N({ f: 700, f2: 60, d: 0.5, v: 1, type: 'lowpass' }); },
  nova: (T, N) => { up(T, [2100, 1600, 1200, 900], 0.04, { d: 0.32, type: 'sine', v: 0.28 }); N({ f: 7000, f2: 1200, d: 0.5, v: 0.5 }); },
  strike: (T, N) => { N({ f: 5000, f2: 300, d: 0.22, v: 0.8, q: 0.4 }); T({ f: 900, f2: 60, d: 0.16, type: 'sawtooth', v: 0.3 }); },
  super: (T, N) => { up(T, [330, 495, 660, 990], 0.045, { d: 0.24, type: 'sawtooth', v: 0.22 }); N({ f: 400, f2: 5000, d: 0.3, v: 0.35 }); },
  superready: (T) => up(T, [660, 880, 1320], 0.08, { d: 0.22, type: 'triangle', v: 0.45 }),
  dash: (T, N) => N({ f: 600, f2: 2600, d: 0.17, v: 0.55 }),
  shield: (T) => { T({ f: 300, f2: 620, d: 0.25, type: 'triangle', v: 0.5 }); T({ f: 450, f2: 930, d: 0.25, type: 'sine', v: 0.3 }); },
  shieldbreak: (T, N) => { N({ f: 5200, f2: 1500, d: 0.2, v: 0.6 }); T({ f: 800, f2: 240, d: 0.15, type: 'triangle', v: 0.35 }); },
  cube: (T) => up(T, [784, 1175], 0.06, { d: 0.14, type: 'triangle', v: 0.5 }),
  crack: (T, N) => { N({ f: 900, f2: 200, d: 0.25, v: 0.9, q: 0.5 }); N({ f: 2600, t: 0.04, d: 0.08, v: 0.4 }); },
  thud: (T, N) => N({ f: 480, f2: 240, d: 0.07, v: 0.6 }),
  death: (T, N) => { T({ f: 500, f2: 55, d: 0.55, type: 'sawtooth', v: 0.35 }); N({ f: 1400, f2: 100, d: 0.5, v: 0.6 }); },
  kill: (T) => up(T, [523, 659, 784, 1047], 0.06, { d: 0.18, v: 0.16 }),
  zone: (T) => { T({ f: 196, f2: 185, d: 0.8, type: 'sawtooth', v: 0.2, a: 0.1 }); T({ f: 147, f2: 139, t: 0.35, d: 1, type: 'sawtooth', v: 0.2, a: 0.1 }); },
  count: (T) => T({ f: 440, d: 0.14, type: 'triangle', v: 0.6 }),
  go: (T) => { T({ f: 880, d: 0.4, type: 'triangle', v: 0.6 }); T({ f: 1320, d: 0.4, type: 'triangle', v: 0.3 }); },
  win: (T) => { up(T, [523, 659, 784, 1047, 1319], 0.12, { d: 0.45, type: 'triangle', v: 0.45 }); up(T, [262, 392], 0.3, { d: 0.9, type: 'sawtooth', v: 0.12 }); },
  lose: (T) => up(T, [392, 349, 311, 262], 0.17, { d: 0.42, type: 'triangle', v: 0.38 }),
  click: (T) => T({ f: 620, f2: 380, d: 0.06, type: 'triangle', v: 0.45 }),
  deny: (T) => up(T, [220, 175], 0.09, { d: 0.12, v: 0.16 }),
  tick: (T, N) => { N({ f: 2800, d: 0.03, v: 0.6, q: 3 }); T({ f: 1200, f2: 700, d: 0.03, v: 0.14 }); },
  prize: (T, N) => { up(T, [523, 659, 784, 1047, 1319, 1568], 0.075, { d: 0.5, type: 'triangle', v: 0.4 }); N({ f: 3000, f2: 9000, d: 0.7, v: 0.16 }); },
};

export const audio = new AudioEngine();

/** Maç olayını sese çevirir. */
export function playEvent(e, s) {
  const me = s.focus;
  const dx = e.x !== undefined && me ? e.x - me.rx : 0, dy = e.y !== undefined && me ? e.y - me.ry : 0;
  const d = Math.hypot(dx, dy), gain = Math.max(0, 1 - d / 17) ** 1.4 * (e.id === me?.id ? 1 : 0.75), at = { gain, pan: dx / 16 };
  switch (e.e) {
    case 'shoot': audio.play(`shoot:${e.l}`, at); break;
    case 'hit': if (e.id === me?.id) audio.play('hurt', { gain: e.d ? 0.4 : 1, gap: 0.08 }); else audio.play('hit', { ...at, gain: e.s === me?.id ? 1 : gain * 0.5 }); break;
    case 'superready': if (e.id === me?.id) audio.play(e.e); break;
    case 'dash': case 'cube': if (s.visible(s.byId(e.id))) audio.play(e.e, at); break;
    case 'tilebreak': audio.play('crack', at); break;
    case 'tilehit': audio.play('thud', { ...at, gain: gain * 0.7, gap: 0.06 }); break;
    case 'death': audio.play(e.s === me?.id && e.id !== me?.id ? 'kill' : 'death', { ...at, gain: Math.max(gain, e.s === me?.id ? 1 : 0) }); break;
    case 'arc': audio.play('strike', { ...at, gain: gain * 0.4 }); break;
    case 'blink': audio.play('dash', at); break;
    case 'zone': case 'go': audio.play(e.e); break;
    default: audio.play(e.e, at);
  }
}
