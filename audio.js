// audio.js - every sound is synthesised into buffers at start-up; includes 3D playback,
// reverb, a small generative score and optional spoken announcer (browser speech synthesis).
(function () {
  const G = globalThis.G, B = {}; let ctx, master, sfx, music, verb, comp, sr = 48000, voices = 0;
  const A = (G.audio = { ready: false });
  const noise = () => Math.random() * 2 - 1;
  const make = (len, fn) => { const n = (len * sr) | 0, b = new AudioBuffer({ length: n, sampleRate: sr }), d = b.getChannelData(0); fn(d, n); let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i])); const k = m > 0 ? 0.95 / m : 1, f = Math.min(n, 200); for (let i = 0; i < n; i++) d[i] *= k * (i > n - f ? (n - i) / f : 1); return b; };

  const gun = (o) => make(o.len, (d, n) => {
    let ph = 0, lp = 0, lp2 = 0, tl = 0, hp = 0, prev = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr, w = noise(); ph += (6.283 * (o.f1 + (o.f0 - o.f1) * Math.exp(-t / o.fd))) / sr;
      const cut = o.c1 + (o.c0 - o.c1) * Math.exp(-t / o.cd), a = 1 - Math.exp((-6.283 * cut) / sr); lp += (w - lp) * a; lp2 += (lp - lp2) * a;
      tl += (w - tl) * (1 - Math.exp((-6.283 * o.tc * Math.exp(-t * 1.4)) / sr)); hp = w - prev; prev = w;
      const crack = hp * Math.exp(-t / 0.0022) * o.crack, body = Math.sin(ph) * Math.exp(-t / o.bd) * o.body, blast = lp2 * Math.exp(-t / o.nd) * o.noise, tail = tl * (1 - Math.exp(-t / 0.012)) * Math.exp(-t / o.td) * o.tail;
      let mech = 0; if (t > o.mt && t < o.mt + 0.03) mech = Math.sin(t * o.mf) * noise() * Math.exp(-(t - o.mt) / 0.006) * o.mech;
      d[i] = Math.tanh((crack + body + blast + tail) * o.drive) + mech;
    }
  });
  const GUN = {
    ar: { len: 0.75, f0: 190, f1: 52, fd: 0.022, bd: 0.075, body: 1.1, c0: 9500, c1: 900, cd: 0.03, nd: 0.05, noise: 2.1, crack: 0.8, tc: 1500, td: 0.17, tail: 1.1, drive: 1.7, mt: 0.045, mf: 21000, mech: 0.12 },
    smg: { len: 0.5, f0: 240, f1: 80, fd: 0.016, bd: 0.045, body: 0.9, c0: 11000, c1: 1500, cd: 0.02, nd: 0.034, noise: 2, crack: 0.8, tc: 2100, td: 0.1, tail: 0.8, drive: 1.6, mt: 0.035, mf: 24000, mech: 0.16 },
    shotgun: { len: 1.1, f0: 150, f1: 38, fd: 0.035, bd: 0.13, body: 1.5, c0: 7000, c1: 500, cd: 0.055, nd: 0.1, noise: 2.6, crack: 0.8, tc: 1100, td: 0.28, tail: 1.5, drive: 2.1, mt: 9, mf: 1, mech: 0 },
    sniper: { len: 1.7, f0: 170, f1: 34, fd: 0.035, bd: 0.15, body: 1.6, c0: 12000, c1: 600, cd: 0.045, nd: 0.09, noise: 2.6, crack: 1.5, tc: 1000, td: 0.5, tail: 1.6, drive: 2.2, mt: 9, mf: 1, mech: 0 },
    lmg: { len: 0.85, f0: 160, f1: 44, fd: 0.028, bd: 0.095, body: 1.4, c0: 8000, c1: 700, cd: 0.035, nd: 0.06, noise: 2.2, crack: 0.8, tc: 1200, td: 0.2, tail: 1.2, drive: 1.9, mt: 0.05, mf: 17000, mech: 0.14 },
    pistol: { len: 0.55, f0: 260, f1: 75, fd: 0.016, bd: 0.05, body: 1, c0: 11000, c1: 1200, cd: 0.022, nd: 0.042, noise: 2, crack: 0.9, tc: 1700, td: 0.12, tail: 0.9, drive: 1.7, mt: 0.04, mf: 23000, mech: 0.14 },
  };
  const click = (parts, len = 0.3) => make(len, (d, n) => { for (const [t0, f, dec, amp, nz] of parts) { let lp = 0; for (let i = (t0 * sr) | 0; i < n; i++) { const t = i / sr - t0; if (t > dec * 8) break; const w = noise(); lp += (w - lp) * 0.5; d[i] += (Math.sin(6.283 * f * t) * (1 - nz) + (w - lp * 0.4) * nz) * Math.exp(-t / dec) * amp; } } });
  const thud = (len, f0, f1, dec, nz, cut) => make(len, (d, n) => { let ph = 0, lp = 0; const a = 1 - Math.exp((-6.283 * cut) / sr); for (let i = 0; i < n; i++) { const t = i / sr; ph += (6.283 * (f1 + (f0 - f1) * Math.exp(-t / 0.02))) / sr; lp += (noise() - lp) * a; d[i] = (Math.sin(ph) * (1 - nz) + lp * 3 * nz) * Math.exp(-t / dec); } });
  const boom = (len, near) => make(len, (d, n) => { let ph = 0, a = 0, b = 0, cr = 0; for (let i = 0; i < n; i++) { const t = i / sr, w = noise(); ph += (6.283 * (26 + 70 * Math.exp(-t / 0.09))) / sr; const c = near ? 5200 * Math.exp(-t / 0.22) + 160 : 700 * Math.exp(-t / 0.5) + 90; a += (w - a) * (1 - Math.exp((-6.283 * c) / sr)); b += (a - b) * 0.5; if (Math.random() < 0.0009) cr = 1; cr *= 0.994; d[i] = Math.tanh((Math.sin(ph) * Math.exp(-t / 0.4) * 1.3 + b * 3.4 * Math.exp(-t / (near ? 0.42 : 0.8)) + w * cr * 0.2 * Math.exp(-t / 0.5) * (near ? 1 : 0) + (near ? w * Math.exp(-t / 0.006) * 0.8 : 0)) * 1.8); } });
  const tone = (len, notes, type = 0) => make(len, (d, n) => { for (const [t0, f, dec, amp] of notes) { let ph = 0; for (let i = (t0 * sr) | 0; i < n; i++) { const t = i / sr - t0; ph += (6.283 * f) / sr; const s = Math.sin(ph); d[i] += (type ? Math.sin(ph + s * 1.4 * Math.exp(-t * 9)) : s) * Math.exp(-t / dec) * Math.min(1, t * 700) * amp; } } });

  A.more = []; // other files add their own sounds here: functions that get the list to fill
  // Synthesis runs while the loading screen is up so the first click never stalls.
  A.prep = () => {
    if (B.wind || typeof AudioBuffer === 'undefined') return;
    for (const k in GUN) B['shot_' + k] = [0, 1, 2].map((v) => gun({ ...GUN[k], f0: GUN[k].f0 * (1 + v * 0.04 - 0.04), nd: GUN[k].nd * (1 + v * 0.05) }));
    extra(); Object.assign(B, {
      dry: click([[0, 2400, 0.006, 0.8, 0.5], [0.02, 1500, 0.01, 0.4, 0.4]], 0.1), magOut: click([[0, 900, 0.016, 0.9, 0.6], [0.05, 420, 0.03, 0.8, 0.5], [0.11, 1900, 0.006, 0.3, 0.7]], 0.3), magIn: click([[0, 500, 0.02, 0.8, 0.6], [0.075, 300, 0.028, 1, 0.45], [0.08, 2100, 0.008, 0.6, 0.6]], 0.3), bolt: click([[0, 1500, 0.014, 0.8, 0.65], [0.03, 800, 0.02, 0.5, 0.7], [0.11, 1900, 0.012, 1, 0.55], [0.115, 420, 0.02, 0.8, 0.4]], 0.3), shell: click([[0, 1300, 0.012, 0.7, 0.5], [0.045, 700, 0.02, 1, 0.5]], 0.2), pump: click([[0, 700, 0.03, 0.9, 0.7], [0.02, 1600, 0.01, 0.5, 0.6], [0.16, 900, 0.028, 1, 0.65], [0.175, 380, 0.03, 0.8, 0.4]], 0.4), equip: click([[0, 500, 0.03, 0.5, 0.8], [0.07, 1200, 0.012, 0.6, 0.6]], 0.25), pin: click([[0, 3200, 0.012, 0.7, 0.3], [0.05, 2300, 0.04, 0.5, 0.2]], 0.3), casing: tone(0.3, [[0, 5200, 0.03, 0.6], [0.0, 7400, 0.02, 0.5], [0.07, 5600, 0.02, 0.3]]),
      step_concrete: [0, 1, 2, 3].map((i) => thud(0.16, 130 + i * 12, 70, 0.03, 0.72, 1500 + i * 220)), step_metal: [0, 1, 2, 3].map((i) => make(0.3, (d, n) => { for (let j = 0; j < n; j++) { const t = j / sr; d[j] = noise() * Math.exp(-t / 0.012) * 0.5 + (Math.sin(t * 6.283 * (310 + i * 24)) + Math.sin(t * 6.283 * (742 + i * 31)) * 0.6 + Math.sin(t * 6.283 * 1290) * 0.3) * Math.exp(-t / 0.055) * 0.35; } })), step_wood: [0, 1, 2, 3].map((i) => thud(0.2, 210 + i * 18, 110, 0.045, 0.5, 900)),
      land: thud(0.35, 110, 45, 0.08, 0.6, 900), slide: make(0.6, (d, n) => { let l = 0; for (let i = 0; i < n; i++) { const t = i / sr; l += (noise() - l) * 0.28; d[i] = l * Math.sin(Math.min(1, t / 0.08) * 1.57) * Math.exp(-t / 0.22) * (0.7 + 0.3 * Math.sin(t * 90)); } }), cloth: make(0.2, (d, n) => { let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += (noise() - l) * 0.12; d[i] = l * Math.sin(t * 3.14); } }),
      flesh: thud(0.18, 190, 70, 0.04, 0.65, 2200), hurt: thud(0.3, 120, 48, 0.09, 0.5, 1400), hit: tone(0.09, [[0, 2100, 0.013, 0.8], [0, 3300, 0.008, 0.6]], 1), hithead: tone(0.2, [[0, 2900, 0.03, 0.8], [0.012, 4300, 0.03, 0.6]], 1), kill: tone(0.35, [[0, 1250, 0.03, 0.9], [0.055, 1880, 0.07, 0.9], [0.055, 3760, 0.03, 0.3]], 1),
      imp_concrete: [0, 1, 2].map(() => thud(0.2, 420, 140, 0.02, 0.85, 3600)), imp_metal: [0, 1, 2].map((i) => tone(0.35, [[0, 1700 + i * 330, 0.05, 0.7], [0, 2900 + i * 410, 0.035, 0.5], [0, 640, 0.02, 0.8]], 1)), imp_wood: [0, 1].map(() => thud(0.16, 340, 160, 0.025, 0.6, 1800)), rico: [0, 1, 2].map((i) => make(0.5, (d, n) => { let ph = 0; for (let j = 0; j < n; j++) { const t = j / sr; ph += (6.283 * (3400 + i * 500) * Math.exp(-t * (2.2 + i * 0.5))) / sr; d[j] = Math.sin(ph) * Math.exp(-t / 0.13) * Math.min(1, t * 300); } })), whizz: [0, 1, 2].map((i) => make(0.22, (d, n) => { let l = 0, b = 0; for (let j = 0; j < n; j++) { const t = j / n, f = 0.5 - 0.42 * t; l += (noise() - l) * f; b += (l - b) * f * 0.6; d[j] = (l - b) * Math.pow(Math.sin(Math.pow(t, 0.5) * 3.14), 3); } })),
      boom: boom(2.4, true), boomfar: boom(3, false), bounce: click([[0, 900, 0.02, 0.9, 0.4], [0.004, 2300, 0.012, 0.4, 0.3]], 0.15), swoosh: make(0.28, (d, n) => { let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += (noise() - l) * (0.1 + 0.4 * Math.sin(t * 3.14)); d[i] = l * Math.pow(Math.sin(t * 3.14), 2); } }), stab: thud(0.25, 260, 60, 0.05, 0.6, 2600), glass: make(0.9, (d, n) => { for (let k = 0; k < 34; k++) { const t0 = Math.pow(Math.random(), 1.7) * 0.5, f = G.rand(2200, 8200), dec = G.rand(0.01, 0.06), a = G.rand(0.2, 0.7); for (let i = (t0 * sr) | 0; i < n; i++) { const t = i / sr - t0; if (t > dec * 7) break; d[i] += Math.sin(6.283 * f * t) * Math.exp(-t / dec) * a; } } for (let i = 0; i < n; i++) d[i] += noise() * Math.exp(-i / sr / 0.03) * 1.2; }), bang: make(1.2, (d, n) => { for (let i = 0; i < n; i++) { const t = i / sr; d[i] = Math.tanh(noise() * Math.exp(-t / 0.035) * 3 + Math.sin(t * 6.283 * 90) * Math.exp(-t / 0.09) * 2); } }), ring: make(3.6, (d, n) => { for (let i = 0; i < n; i++) { const t = i / sr; d[i] = Math.sin(t * 6.283 * 3900) * Math.exp(-t / 1.1) * Math.min(1, t * 20); } }),
      ui: tone(0.07, [[0, 1500, 0.012, 0.6]]), uiok: tone(0.22, [[0, 740, 0.04, 0.7], [0.05, 1110, 0.07, 0.7]], 1), medal: tone(0.7, [[0, 880, 0.12, 0.5], [0.07, 1320, 0.2, 0.6], [0.07, 2640, 0.1, 0.2]], 1), streak: tone(1, [[0, 523, 0.12, 0.6], [0.09, 659, 0.12, 0.6], [0.18, 1046, 0.35, 0.8]], 1), beep: tone(0.14, [[0, 880, 0.05, 0.8]]), beep2: tone(0.5, [[0, 1320, 0.16, 0.9]]), capture: tone(0.9, [[0, 440, 0.2, 0.6], [0.12, 660, 0.35, 0.7]], 1), lost: tone(0.9, [[0, 466, 0.2, 0.7], [0.14, 311, 0.4, 0.8]], 1), warn: tone(0.3, [[0, 980, 0.05, 0.8], [0.11, 980, 0.05, 0.8]], 1), heart: make(0.55, (d, n) => { for (const t0 of [0, 0.17]) for (let i = (t0 * sr) | 0; i < n; i++) { const t = i / sr - t0; d[i] += Math.sin(6.283 * 48 * t) * Math.exp(-t / 0.06) * Math.min(1, t * 200); } }),
      jet: make(4.5, (d, n) => { let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / n, e = Math.exp(-Math.pow((t - 0.42) / 0.17, 2)), c = 300 + 5200 * e; a += (noise() - a) * (1 - Math.exp((-6.283 * c) / sr)); b += (a - b) * 0.4; d[i] = b * (0.1 + e) + Math.sin(i / sr * 6.283 * (260 - 110 * t)) * e * 0.05; } }), rotor: make(1, (d, n) => { let a = 0; for (let i = 0; i < n; i++) { const t = i / sr, p = (t * 12) % 1; a += (noise() - a) * 0.05; d[i] = a * 4 * Math.pow(1 - p, 3) + Math.sin(t * 6.283 * 36) * 0.18 + a * 0.6; } }), wind: make(6, (d, n) => { let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / n; a += (noise() - a) * 0.03; b += (a - b) * 0.05; d[i] = b * (0.65 + 0.35 * Math.sin(t * 6.283 * 2)) + (a - b) * 0.14 * (0.5 + 0.5 * Math.sin(t * 6.283 * 3)); } const f = (sr * 0.5) | 0; for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[n - f + i] * (1 - k); } }),
    });
  };

  const extra = () => { while (A.more.length) A.more.pop()(B, { make, click, thud, tone, boom, noise, gun, sr }); };

  A.init = () => {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const C = globalThis.AudioContext; if (!C) return;
    try { ctx = new C({ latencyHint: 'interactive', sampleRate: sr }); } catch (e) { return; }
    A.ctx = ctx; master = ctx.createGain(); comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.16;
    A.duck = ctx.createBiquadFilter(); A.duck.type = 'lowpass'; A.duck.frequency.value = 20000; sfx = ctx.createGain(); music = ctx.createGain(); sfx.connect(A.duck); A.duck.connect(comp); music.connect(comp); comp.connect(master); master.connect(ctx.destination);
    verb = ctx.createConvolver(); { const n = (sr * 1.9) | 0, b = ctx.createBuffer(2, n, sr); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / sr, e = Math.exp(-t / 0.42) * (t < 0.012 ? 0 : 1); lp += (noise() - lp) * (0.5 * Math.exp(-t * 1.6) + 0.03); d[i] = lp * e; } for (const [t, g] of [[0.031, 0.8], [0.067, 0.5], [0.113, 0.5], [0.171, 0.35], [0.26, 0.28]]) { const k = ((t + c * 0.004) * sr) | 0; for (let i = 0; i < 260; i++) d[k + i] += noise() * g * (1 - i / 260) * 0.5; } } verb.buffer = b; } const vg = ctx.createGain(); vg.gain.value = 0.9; verb.connect(vg); vg.connect(sfx);
    A.prep();
    A.ready = true; A.volume();
    const w = ctx.createBufferSource(); w.buffer = B.wind; w.loop = true; w.loopEnd = 5.5; A.windGain = ctx.createGain(); A.windGain.gain.value = 0.07; w.connect(A.windGain); A.windGain.connect(sfx); w.start();
  };
  A.volume = () => { if (!ctx) return; const s = G.settings; master.gain.value = s.master; sfx.gain.value = s.sfx; music.gain.value = s.music * 0.55; };

  // play(name, {x,y,z, vol, rate, wet, ref, delay}) - positional when x is given
  A.play = (name, o = {}) => {
    if (!A.ready || voices > 46) return; let b = B[name]; if (!b) return; if (Array.isArray(b)) b = b[o.pick === undefined ? (Math.random() * b.length) | 0 : o.pick];
    let vol = o.vol === undefined ? 1 : o.vol, dist = 0; const L = A.ear;
    if (o.x !== undefined && L) { dist = Math.hypot(o.x - L.x, o.y - L.y, o.z - L.z); if (dist > (o.max || 90)) return; }
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = (o.rate || 1) * G.rand(0.97, 1.03); g.gain.value = vol; let out = s;
    if (o.x !== undefined && L) {
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(700, 19000 * Math.exp(-dist / 26)) * (o.muffle || 1); s.connect(f); out = f;
      const p = ctx.createPanner(); p.panningModel = dist < 34 && voices < 20 ? 'HRTF' : 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = o.ref || 3; p.rolloffFactor = 1; p.positionX.value = o.x; p.positionY.value = o.y; p.positionZ.value = o.z; out.connect(p); out = p; s.pan = p;
    }
    out.connect(g); g.connect(sfx); if (o.wet) { const w = ctx.createGain(); w.gain.value = o.wet; g.connect(w); w.connect(verb); }
    voices++; s.gain = g; s.onended = () => { voices--; g.disconnect(); }; s.start(ctx.currentTime + (o.delay || 0) + Math.min(0.25, dist / 340));
    return s;
  };
  A.have = (name, buffers) => { B[name] = buffers; };
  A.hush = (s, t) => { s.gain.gain.setTargetAtTime(0, ctx.currentTime, t / 3); s.stop(ctx.currentTime + t * 2); }; // fade a playing sound out
  A.loop = (name, vol) => { if (!A.ready) return null; const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createPanner(); s.buffer = B[name]; s.loop = true; p.panningModel = 'equalpower'; p.refDistance = 12; p.rolloffFactor = 1; g.gain.value = vol; s.connect(p); p.connect(g); g.connect(sfx); s.start(); return { pos: (x, y, z) => { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; }, stop: () => { g.gain.linearRampToValueAtTime(0, ctx.currentTime + 1); s.stop(ctx.currentTime + 1.1); } }; };
  A.listen = (cam) => { const p = cam.position, e = cam.matrixWorld.elements; A.ear = { x: p.x, y: p.y, z: p.z }; if (!A.ready) return; const l = ctx.listener; if (l.positionX) { const t = ctx.currentTime; l.positionX.setValueAtTime(p.x, t); l.positionY.setValueAtTime(p.y, t); l.positionZ.setValueAtTime(p.z, t); l.forwardX.setValueAtTime(-e[8], t); l.forwardY.setValueAtTime(-e[9], t); l.forwardZ.setValueAtTime(-e[10], t); l.upX.setValueAtTime(e[4], t); l.upY.setValueAtTime(e[5], t); l.upZ.setValueAtTime(e[6], t); } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); } };
  A.deafen = (t) => { if (!A.ready) return; const f = A.duck.frequency, n = ctx.currentTime; f.cancelScheduledValues(n); f.setValueAtTime(380, n); f.exponentialRampToValueAtTime(20000, n + t); };

  /* ---- score: D-minor ostinato, drums and swells; intensity 0..2 ---- */
  let timer = 0, next = 0, step = 0, inten = 0, playing = false;
  const mt = (m) => 440 * Math.pow(2, (m - 69) / 12), CH = [[38, 50, 53, 57], [34, 46, 50, 53], [41, 53, 57, 60], [36, 48, 52, 55]];
  const synth = (t, f, dur, vol, type, cut, det = 6) => { const g = ctx.createGain(), fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(cut, t); fl.frequency.exponentialRampToValueAtTime(Math.max(80, cut * 0.35), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.08, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); fl.connect(g); g.connect(music); const w = ctx.createGain(); w.gain.value = 0.35; g.connect(w); w.connect(verb); for (const s of [-1, 1]) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = s * det; o.connect(fl); o.start(t); o.stop(t + dur + 0.05); } };
  const drum = (t, f, vol, dec) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(f * 2.4, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.07); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dec); o.connect(g); g.connect(music); const w = ctx.createGain(); w.gain.value = 0.4; g.connect(w); w.connect(verb); o.start(t); o.stop(t + dec + 0.05); };
  const hat = (t, vol) => { const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(); s.buffer = B.step_concrete[0]; s.playbackRate.value = 3; f.type = 'highpass'; f.frequency.value = 5000; g.gain.value = vol; s.connect(f); f.connect(g); g.connect(music); s.start(t); };
  A.music = (on, i = 0) => {
    inten = i; if (!A.ready || on === playing) return; playing = on; clearInterval(timer); if (!on) return; next = ctx.currentTime + 0.1; step = 0;
    timer = setInterval(() => { if (ctx.state !== 'running') { next = ctx.currentTime + 0.1; return; } const S = 60 / 96 / 4; while (next < ctx.currentTime + 0.35) { const bar = (step / 16) | 0, c = CH[(bar >> 1) & 3], q = step % 16, t = next; if (step % 32 === 0) { synth(t, mt(c[0]), S * 32, 0.16, 'sawtooth', 320, 9); synth(t, mt(c[1]), S * 32, 0.05, 'sawtooth', 700, 14); synth(t, mt(c[2]), S * 32, 0.035, 'triangle', 900, 10); } const pat = [0, 2, 1, 2, 3, 2, 1, 2]; if (q % 2 === 0 && (bar > 1 || inten)) synth(t, mt(c[1 + (pat[q / 2] % 3)] + (pat[q / 2] === 3 ? 12 : 0)), S * 1.7, q % 8 === 0 ? 0.075 : 0.045, 'sawtooth', 1300 + inten * 700, 5); if ((bar > 3 || inten) && (q === 0 || q === 6 || q === 10)) drum(t, q ? 58 : 46, q ? 0.26 : 0.42, 0.45); if (inten > 0 && q % 4 === 2) hat(t, 0.09); if (inten > 1 && q % 4 === 0) drum(t, 90, 0.2, 0.12); if (step % 64 === 48) synth(t, mt(c[3] + 12), S * 14, 0.05, 'sawtooth', 2000, 12); step++; next += S; } }, 90);
  };
  A.sting = (win) => { if (!A.ready) return; const t = ctx.currentTime + 0.05; const n = win ? [[0, [50, 57, 62, 66]], [0.42, [52, 59, 64, 67]], [0.84, [57, 62, 66, 69, 74]]] : [[0, [50, 53, 57, 62]], [0.5, [48, 51, 55, 60]], [1, [43, 46, 50, 55]]]; for (const [d, c] of n) for (const m of c) synth(t + d, mt(m), d > 0.8 ? 3.2 : 0.6, 0.09, 'sawtooth', 2400, 8); drum(t, 48, 0.6, 0.6); drum(t + (win ? 0.84 : 1), 42, 0.7, 1.1); };

  let voice = null; const lastSaid = {};
  A.say = (text, key = text, gap = 6) => { const S = globalThis.speechSynthesis; if (!G.settings.voice || !S || typeof SpeechSynthesisUtterance === 'undefined') return; const n = performance.now() / 1000; if (n - (lastSaid[key] || -99) < gap || S.pending) return; lastSaid[key] = n; try { if (!voice) { const v = S.getVoices().filter((q) => /^en/i.test(q.lang)); voice = v.find((q) => /(daniel|george|ryan|guy|male|david|uk english male)/i.test(q.name) && !/female/i.test(q.name)) || v[0] || null; } const u = new SpeechSynthesisUtterance(text); if (voice) u.voice = voice; u.pitch = 0.72; u.rate = 1.12; u.volume = Math.min(1, G.settings.master * 0.9); S.speak(u); } catch (e) { /* speech is optional */ } };
})();
