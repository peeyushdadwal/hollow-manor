// Fully procedural horror audio (WebAudio) - no sound files needed.
export class Sfx {
  constructor() { this.ctx = null; this.hbT = 0; this.alarmUntil = 0; }
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C();
    this.master = c.createGain(); this.master.gain.value = 0.85;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 6;
    this.master.connect(this.comp); this.comp.connect(c.destination);
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.nb = b;
    this.dist = c.createWaveShaper(); const k = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 128 - 1; k[i] = Math.tanh(x * 6); }
    this.dist.curve = k; this.dist.connect(this.master);
    this.ambient();
  }
  get ok() { return !!this.ctx; }
  noiseSrc(loop = false) { const s = this.ctx.createBufferSource(); s.buffer = this.nb; s.loop = loop; return s; }
  out(pos) {
    if (!pos) return this.master;
    const p = this.ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse';
    p.refDistance = 3; p.rolloffFactor = 1.4; p.maxDistance = 90;
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y ?? 1.4; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y ?? 1.4, pos.z);
    p.connect(this.master); return p;
  }
  listener(x, y, z, yaw) {
    if (!this.ctx) return; const l = this.ctx.listener, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    if (l.positionX) {
      l.positionX.value = x; l.positionY.value = y; l.positionZ.value = z;
      l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    } else { l.setPosition(x, y, z); l.setOrientation(fx, 0, fz, 0, 1, 0); }
  }
  // building blocks ---------------------------------------------------------
  tone(f, dur, { type = 'sine', vol = 0.2, pos, to, a = 0.01, filt, delay = 0, dest, q = 1 } = {}) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let n = o; if (filt) { const bq = c.createBiquadFilter(); bq.type = 'lowpass'; bq.frequency.value = filt; bq.Q.value = q; o.connect(bq); n = bq; }
    n.connect(g); g.connect(dest || this.out(pos)); o.start(t); o.stop(t + dur + 0.05); return o;
  }
  burst(dur, { vol = 0.2, type = 'lowpass', f = 800, q = 0.7, pos, a = 0.005, delay = 0, to, dest } = {}) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay;
    const s = this.noiseSrc(), bq = c.createBiquadFilter(), g = c.createGain();
    bq.type = type; bq.frequency.setValueAtTime(f, t); bq.Q.value = q; if (to) bq.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(bq); bq.connect(g); g.connect(dest || this.out(pos)); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  // ambience ----------------------------------------------------------------
  ambient() {
    const c = this.ctx, g = c.createGain(); g.gain.value = 0.0; g.gain.linearRampToValueAtTime(1, c.currentTime + 4); g.connect(this.master);
    this.ambGain = g;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160; lp.connect(g);
    [[41.2, 'sawtooth', 0.05], [41.9, 'sawtooth', 0.05], [82.4, 'sine', 0.05], [58, 'triangle', 0.03]].forEach(([f, t, v]) => {
      const o = c.createOscillator(), og = c.createGain(); o.type = t; o.frequency.value = f; og.gain.value = v; o.connect(og); og.connect(lp); o.start();
    });
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 60; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    const w = this.noiseSrc(true), bp = c.createBiquadFilter(), wg = c.createGain(); bp.type = 'bandpass'; bp.frequency.value = 380; bp.Q.value = 0.5; wg.gain.value = 0.05;
    const l2 = c.createOscillator(), l2g = c.createGain(); l2.frequency.value = 0.11; l2g.gain.value = 0.035; l2.connect(l2g); l2g.connect(wg.gain); l2.start();
    const l3 = c.createOscillator(), l3g = c.createGain(); l3.frequency.value = 0.05; l3g.gain.value = 180; l3.connect(l3g); l3g.connect(bp.frequency); l3.start();
    w.connect(bp); bp.connect(wg); wg.connect(g); w.start();
    const rnd = () => {
      const r = Math.random();
      if (r < 0.4) this.creak({ x: (Math.random() - 0.5) * 80 + 50, z: Math.random() * 60 + 4 }, 0.5);
      else if (r < 0.7) this.drip({ x: Math.random() * 90 + 4, z: Math.random() * 60 + 4 });
      else if (r < 0.85) this.whisper({ x: Math.random() * 90 + 4, z: Math.random() * 60 + 4 }, 0.5);
      else this.thump({ x: Math.random() * 90 + 4, z: Math.random() * 60 + 4 }, 0.5);
      setTimeout(rnd, 4000 + Math.random() * 9000);
    };
    setTimeout(rnd, 3000);
  }
  creak(pos, v = 1) { const f = 90 + Math.random() * 90; this.tone(f, 0.9, { type: 'sawtooth', vol: 0.06 * v, to: f * (0.6 + Math.random() * 0.8), pos, filt: 500, q: 8, a: 0.15 }); }
  drip(pos) { this.tone(1200 + Math.random() * 400, 0.25, { vol: 0.05, to: 500, pos }); this.tone(700, 0.4, { vol: 0.02, delay: 0.1, pos }); }
  thump(pos, v = 1) { this.tone(70, 0.4, { vol: 0.35 * v, to: 28, pos }); this.burst(0.2, { vol: 0.25 * v, f: 300, pos }); }
  whisper(pos, v = 1) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, o = this.out(pos);
    for (let i = 0; i < 3; i++) {
      const s = this.noiseSrc(), bp = c.createBiquadFilter(), g = c.createGain(), t0 = t + i * 0.42;
      bp.type = 'bandpass'; bp.frequency.value = 1500 + Math.random() * 2200; bp.Q.value = 7;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.16 * v, t0 + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
      s.connect(bp); bp.connect(g); g.connect(o); s.start(t0, Math.random()); s.stop(t0 + 0.45);
    }
  }
  // gameplay ------------------------------------------------------------------
  step(vol = 0.12, pos, heavy = false) { this.burst(heavy ? 0.28 : 0.12, { vol, f: heavy ? 220 : 520, pos }); if (heavy) this.tone(55, 0.25, { vol: vol * 1.8, to: 30, pos }); }
  pickup() { [880, 1320, 1760].forEach((f, i) => this.tone(f, 0.6, { vol: 0.12, delay: i * 0.07 })); }
  click() { this.burst(0.03, { vol: 0.2, type: 'highpass', f: 2500 }); }
  heartbeat(dt, fear) {
    if (!this.ctx || fear < 0.08) return; this.hbT -= dt;
    if (this.hbT <= 0) {
      this.hbT = 60 / (62 + fear * 100); const v = 0.25 + fear * 0.55;
      this.tone(58, 0.16, { vol: v, to: 38 }); this.tone(52, 0.2, { vol: v * 0.8, to: 32, delay: 0.17 });
    }
  }
  musicbox(pos) {
    const n = [659, 622, 659, 622, 659, 494, 587, 523, 440, 262, 330, 440, 494, 330, 415, 494, 523]; // eerie minor lullaby
    const d = [0.32, 0.32, 0.32, 0.32, 0.32, 0.32, 0.32, 0.32, 0.64, 0.32, 0.32, 0.32, 0.64, 0.32, 0.32, 0.32, 0.8];
    let t = 0; const o = this.out(pos);
    n.slice(0, 9 + Math.floor(Math.random() * 8)).forEach((f, i) => {
      const det = 1 + (Math.random() - 0.5) * 0.012;
      this.tone(f * det, 0.9, { type: 'triangle', vol: 0.11, delay: t, dest: o, a: 0.004 }); this.tone(f * 2 * det, 0.5, { type: 'sine', vol: 0.04, delay: t, dest: o }); t += d[i];
    });
  }
  hum(pos) { // old woman humming a lullaby
    const n = [196, 220, 233, 220, 196, 175, 196], o = this.out(pos); let t = 0;
    n.forEach(f => {
      if (!this.ctx) return; const c = this.ctx, st = c.currentTime + t;
      const os = c.createOscillator(), os2 = c.createOscillator(), g = c.createGain(), v = c.createOscillator(), vg = c.createGain(), bp = c.createBiquadFilter();
      os.type = 'sawtooth'; os2.type = 'sawtooth'; os.frequency.value = f; os2.frequency.value = f * 1.006; v.frequency.value = 5.2; vg.gain.value = 4; v.connect(vg); vg.connect(os.frequency); vg.connect(os2.frequency);
      bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 3;
      g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.1, st + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.9);
      os.connect(bp); os2.connect(bp); bp.connect(g); g.connect(o); os.start(st); os2.start(st); v.start(st); os.stop(st + 1); os2.stop(st + 1); v.stop(st + 1); t += 0.85;
    });
  }
  growl(pos, v = 1) { this.tone(70, 1.4, { type: 'sawtooth', vol: 0.22 * v, to: 42, pos, filt: 260, q: 4, a: 0.2 }); this.burst(1.2, { vol: 0.1 * v, f: 200, pos, a: 0.3 }); for (let i = 0; i < 5; i++) this.burst(0.08, { vol: 0.09 * v, type: 'highpass', f: 3000, pos, delay: 0.1 + i * 0.13 }); }
  hiss(pos, v = 1) { // The Watcher: a dry rasping breath, close to the ear
    this.burst(0.9, { vol: 0.16 * v, type: 'highpass', f: 1500, pos, a: 0.1 });
    this.tone(180, 0.7, { type: 'sawtooth', vol: 0.1 * v, to: 90, pos, filt: 700, q: 2, a: 0.05 });
    for (let i = 0; i < 3; i++) this.burst(0.12, { vol: 0.07 * v, type: 'highpass', f: 2600, pos, delay: 0.25 + i * 0.22 });
  }
  roar(pos, v = 1) { this.tone(110, 1.5, { type: 'sawtooth', vol: 0.4 * v, to: 38, pos, filt: 500, a: 0.05 }); this.tone(77, 1.5, { type: 'square', vol: 0.12 * v, to: 30, pos, filt: 300 }); this.burst(1.4, { vol: 0.3 * v, f: 900, to: 150, pos, type: 'bandpass', q: 1.5 }); }
  screech(pos, v = 1) {
    this.tone(900, 0.9, { type: 'sawtooth', vol: 0.18 * v, to: 2400, pos, filt: 4000, a: 0.03 });
    this.tone(1350, 0.9, { type: 'square', vol: 0.06 * v, to: 3100, pos, filt: 4000, a: 0.03 });
    this.burst(0.9, { vol: 0.12 * v, type: 'bandpass', f: 3000, q: 2, pos });
  }
  slam(pos, v = 1) { this.tone(65, 0.5, { vol: 0.6 * v, to: 24, pos }); this.burst(0.35, { vol: 0.5 * v, f: 700, pos }); }
  stinger(v = 1) {
    [[110, 'sawtooth'], [116.5, 'sawtooth'], [164.8, 'square'], [233, 'sawtooth'], [1760, 'sine']].forEach(([f, t]) => this.tone(f, 1.3, { type: t, vol: 0.12 * v, to: f * 0.9, filt: 3000, a: 0.005 }));
    this.burst(0.7, { vol: 0.4 * v, type: 'bandpass', f: 2200, q: 0.6 }); this.tone(50, 1.0, { vol: 0.7 * v, to: 25 });
  }
  scream(v = 1) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    for (const [f0, f1, dv] of [[620, 1500, 1], [940, 2100, 0.7], [310, 780, 0.8]]) {
      const o = c.createOscillator(), g = c.createGain(), lf = c.createOscillator(), lg = c.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + 0.25); o.frequency.exponentialRampToValueAtTime(f0 * 1.3, t + 1.5);
      lf.frequency.value = 38; lg.gain.value = 90; lf.connect(lg); lg.connect(o.frequency);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35 * v * dv, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
      o.connect(g); g.connect(this.dist); o.start(t); lf.start(t); o.stop(t + 1.8); lf.stop(t + 1.8);
    }
    this.burst(1.2, { vol: 0.3 * v, type: 'bandpass', f: 2500, q: 1.2 }); this.stinger(v);
  }
  chime() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 1.2, { vol: 0.1, delay: i * 0.12 })); }
  alarm(now) { // klaxon, called from game loop while alarm active
    if (!this.ctx || now < this.alarmUntil) return; this.alarmUntil = now + 0.9;
    this.tone(620, 0.42, { type: 'square', vol: 0.07, filt: 1800 }); this.tone(820, 0.42, { type: 'square', vol: 0.07, filt: 1800, delay: 0.45 });
  }
  flicker() { for (let i = 0; i < 6; i++) this.burst(0.03, { vol: 0.18, type: 'highpass', f: 3500, delay: i * 0.06 + Math.random() * 0.03 }); }
}
