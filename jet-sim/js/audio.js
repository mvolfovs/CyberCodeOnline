// Tout le son est synthétisé (WebAudio) : aucune ressource audio.
export class Sound {
  start() {
    if (this.c) { this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C(), m = this.m = c.createGain(); m.gain.value = .0001; const cp = c.createDynamicsCompressor(); m.connect(cp).connect(c.destination);
    const n = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = n.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * .97 + w * .03; d[i] = b * 6 * .5 + w * .5; } this.n = n;
    const ns = (type, f, q) => { const s = c.createBufferSource(); s.buffer = n; s.loop = true; const k = c.createBiquadFilter(); k.type = type; k.frequency.value = f; k.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(k).connect(g).connect(m); s.start(0, Math.random() * 3); return { k, g, s }; };
    this.rum = ns('lowpass', 180, .7); this.jet = ns('bandpass', 700, .5); this.win = ns('bandpass', 1800, .4); this.abn = ns('lowpass', 420, 2); this.roll = ns('lowpass', 90, 3);
    this.wh = [1, 1.503, 2.01].map((r, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = i ? 'sine' : 'triangle'; g.gain.value = 0; o.connect(g).connect(m); o.start(); return { o, g, r }; });
    // crépitement de la postcombustion : modulation d'amplitude par un bruit lent
    const lf = c.createOscillator(), lg = c.createGain(); lf.type = 'sawtooth'; lf.frequency.value = 27; lg.gain.value = 130; lf.connect(lg).connect(this.abn.k.frequency); lf.start();
    const w = this.warn = { o: c.createOscillator(), g: c.createGain() }; w.o.type = 'square'; w.o.frequency.value = 620; w.g.gain.value = 0; w.o.connect(w.g).connect(m); w.o.start();
  }
  set(o) {
    if (!this.c) return; const t = this.c.currentTime, s = (p, v, k = .08) => p.setTargetAtTime(v, t, k), e = o.eng, v = Math.min(1, o.ias / 330), inn = o.cockpit ? .55 : 1;
    s(this.m.gain, o.mute ? 0 : .55, .2); s(this.rum.g.gain, (.1 + e * .75) * inn); s(this.rum.k.frequency, 110 + e * 240); s(this.jet.g.gain, e * e * .36 * inn); s(this.jet.k.frequency, 420 + e * 900 + v * 300); s(this.win.g.gain, v * v * (.34 + .12 * Math.min(6, Math.abs(o.g))) * (o.cockpit ? 1.1 : .7)); s(this.win.k.frequency, 700 + v * 2300); s(this.abn.g.gain, o.ab * 1.05 * inn); s(this.roll.g.gain, o.ground ? Math.min(1, o.ias / 60) * .9 : 0);
    for (const w of this.wh) { s(w.o.frequency, (420 + e * 1650) * w.r, .15); s(w.g.gain, (.02 + e * .016) * inn / w.r); } s(this.warn.g.gain, o.warn && (t * 5 % 1 < .5) ? .045 : 0, .01);
  }
  tone(f, d = .25, g = .16, type = 'sine') { if (!this.c) return; const t = this.c.currentTime, o = this.c.createOscillator(), a = this.c.createGain(); o.type = type; o.frequency.value = f; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(a).connect(this.m); o.start(); o.stop(t + d); }
  chime(n = 0) { [0, 4, 7].forEach((s, i) => setTimeout(() => this.tone(660 * 2 ** ((s + n % 5) / 12), .35, .13), i * 55)); }
  burst(d, f, g) { if (!this.c) return; const t = this.c.currentTime, s = this.c.createBufferSource(), k = this.c.createBiquadFilter(), a = this.c.createGain(); s.buffer = this.n; k.type = 'lowpass'; k.frequency.setValueAtTime(f, t); k.frequency.exponentialRampToValueAtTime(50, t + d); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(k).connect(a).connect(this.m); s.start(0, Math.random()); s.stop(t + d); }
}
