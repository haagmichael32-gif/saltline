// tools.js - two tools for whoever changes the game. The game does not need this file to run.
//   node tools.js pack      run it after changing any .glb file: it writes models-offline.js, models-offline-2.js and models-offline-3.js, copies of all models as text.
//   node tools.js voices    makes the zombie voices again: the zombie-*.mp3 files (needs ffmpeg)
'use strict';
const fs = require('fs'), path = require('path');

/* ---------- pack: the copies are only read when index.html is opened by double-click, because browsers may not read .glb files from a folder. There are three because GitHub's upload page takes files up to 25 MB. ---------- */
const pack = () => {
  const list = fs.readdirSync(__dirname).filter((f) => f.endsWith('.glb')), size = (f) => fs.statSync(path.join(__dirname, f)).size; list.sort((a, b) => size(b) - size(a));
  const packs = [[], [], []], full = [0, 0, 0]; for (const f of list) { const i = full.indexOf(Math.min(...full)); packs[i].push(f); full[i] += size(f); } // the big ones first, each into the emptiest pack
  packs.forEach((files, i) => {
    const name = i ? `models-offline-${i + 1}.js` : 'models-offline.js', out = [`// ${name} - made by tools.js from the .glb files. Do not edit.\nObject.assign((globalThis.G.MODEL_PARTS = globalThis.G.MODEL_PARTS || {}), {`];
    for (const f of files) out.push(`'${path.basename(f, '.glb')}': '${fs.readFileSync(path.join(__dirname, f)).toString('base64')}',`);
    fs.writeFileSync(path.join(__dirname, name), out.join('\n') + '\n});\n'); console.log(`${name}: ${files.length} models, ${(size(name) / 1048576).toFixed(1)} MB`);
  });
};

/* ---------- voices ---------- */
// Everything here is computed, nothing is recorded or copied. A voice is a simulated throat: vocal cords that beat
// unevenly push air into a tube whose width changes along its length like a mouth forming "uuh", "aah" or "err".
const voices = () => {
  const { spawnSync } = require('child_process'), OUT = process.env.OUT || __dirname, RATE = 64000, FILE_RATE = 32000, TAU = Math.PI * 2;
  let seed = 1; const rnd = (a = 0, b = 1) => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return a + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (b - a); }, gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.73, pick = (l) => l[(rnd() * l.length) | 0], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const curve = (t, k) => { if (t <= k[0][0]) return k[0][1]; for (let i = 0; i < k.length - 1; i++) if (t < k[i + 1][0]) { let q = (t - k[i][0]) / (k[i + 1][0] - k[i][0]); q = q * q * (3 - 2 * q); return k[i][1] + (k[i + 1][1] - k[i][1]) * q; } return k[k.length - 1][1]; };
  const drift = (speed) => { let a = gauss(), b = gauss(), t = 0; return (dt) => { t += dt * speed; if (t >= 1) { t = 0; a = b; b = gauss(); } const q = t * t * (3 - 2 * t); return a + (b - a) * q; }; };

  // Width of the throat and mouth in cm, from the vocal cords (0) to the lips (1).
  const MOUTH = {
    aah: [[0, 0.6], [0.08, 0.5], [0.15, 0.85], [0.32, 0.85], [0.46, 1.1], [0.62, 2.1], [0.82, 2.5], [0.95, 2.3], [1, 2.2]], uh: [[0, 0.6], [0.08, 0.55], [0.16, 1.15], [0.4, 1.25], [0.6, 1.7], [0.85, 1.9], [1, 1.6]], eah: [[0, 0.6], [0.08, 0.6], [0.16, 1.5], [0.35, 1.8], [0.55, 1.5], [0.7, 1.55], [0.9, 2.2], [1, 2.4]],
    ooh: [[0, 0.6], [0.08, 0.55], [0.16, 1.1], [0.35, 1.05], [0.5, 1.5], [0.7, 2.3], [0.88, 1.9], [0.96, 1.1], [1, 0.9]], uuh: [[0, 0.6], [0.08, 0.6], [0.18, 1.7], [0.4, 1.8], [0.55, 0.95], [0.66, 1.15], [0.8, 2], [0.93, 1.2], [1, 0.65]], err: [[0, 0.6], [0.1, 0.5], [0.2, 1.2], [0.4, 1], [0.55, 1.6], [0.7, 0.9], [0.85, 1.7], [1, 1.5]], ihh: [[0, 0.6], [0.08, 0.6], [0.18, 2], [0.42, 2.1], [0.6, 1.2], [0.75, 0.75], [0.88, 1], [1, 1.5]],
  };

  // o: len, f(t) pitch, push(t) air pressure, mouth [[t, shape]...], air(t) breath noise, rough, half (every second beat weaker), growl (slow beating of the folds above), tube (length in steps of 5.5 mm)
  const throat = (o) => {
    const n = (o.len * RATE) | 0, out = new Float32Array(n), N = o.tube, A = new Float64Array(N), K = new Float64Array(N + 1), R = new Float64Array(N + 1), L = new Float64Array(N + 1), shapes = o.mouth.map(([t, m]) => [t, Array.from({ length: N }, (_, i) => curve(i / (N - 1), MOUTH[m]))]);
    const wander = drift(3.1), shiver = drift(11), wide = drift(2.3); let ph = 1, T = 1, amp = 1, odd = 0, oq = 0.6, gp = 0, gamp = 1, gf = 1, hp = 0, prev = 0, nl = 0, tense = 0, burst = 0, squeeze = N >> 1;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      if (i % 64 === 0) { // the mouth moves slowly
        let a = shapes[0], b = shapes[0]; for (let s = 0; s < shapes.length - 1; s++) if (t >= shapes[s][0]) { a = shapes[s]; b = shapes[s + 1]; } if (t >= shapes[shapes.length - 1][0]) a = b = shapes[shapes.length - 1]; let q = b === a ? 0 : clamp((t - a[0]) / (b[0] - a[0]), 0, 1); q = q * q * (3 - 2 * q); const w = 1 + 0.07 * wide(64 / RATE); let min = 9;
        for (let j = 0; j < N; j++) { const d = (a[1][j] + (b[1][j] - a[1][j]) * q) * (j > N * 0.5 ? w : 2 - w); A[j] = d * d; if (j > N * 0.3 && d < min) { min = d; squeeze = j; } } for (let j = 1; j < N; j++) K[j] = (A[j - 1] - A[j]) / (A[j - 1] + A[j]);
      }
      const push = curve(t, o.push);
      if (ph >= 1) { // the next beat of the vocal cords: never quite like the last
        ph -= Math.floor(ph); odd ^= 1; const f = o.pitch * curve(t, o.f) * (1 + 0.045 * wander(T) + 0.02 * shiver(T) + gauss() * 0.009 * o.rough); if (burst > 0) burst--; else if (rnd() < 0.05 * o.break) burst = 2 + ((rnd() * 5) | 0);
        T = (1 / Math.max(18, f)) * (1 + (odd ? 0.05 : -0.05) * o.half) * (burst ? rnd(0.62, 1.35) : 1); amp = (1 + gauss() * 0.16 * o.rough) * (odd ? 1 - 0.75 * o.half : 1) * (burst ? rnd(0.4, 1.5) : 1); oq = clamp(0.62 - 0.22 * push + gauss() * 0.04 * o.rough, 0.3, 0.8); tense = clamp(0.16 + 0.12 * (1 - push), 0.05, 0.4);
      }
      ph += 1 / (T * RATE); const p = ph / oq, g = p < 1 - tense ? 0.5 - 0.5 * Math.cos((Math.PI * p) / (1 - tense)) : p < 1 ? Math.cos((Math.PI / 2) * ((p - 1 + tense) / tense)) : 0;
      gp += gf / RATE; if (gp >= 1) { gp -= 1; gf = (1 / T) * o.growlAt * (1 + gauss() * 0.13); gamp = 1 + gauss() * 0.25; } const growl = 1 - o.growl * clamp(gamp, 0.3, 1.4) * (0.5 + 0.5 * Math.cos(TAU * gp));
      const w = gauss(); nl += (w - nl) * 0.13; const air = curve(t, o.air) * (0.25 + 0.75 * g) * nl * (0.55 + 0.45 * growl), s = push * (g * amp * growl * (1 - 0.55 * curve(t, o.air)) + air * 0.028);
      // the tube: waves run both ways and are partly thrown back wherever its width changes
      let r0 = L[0] * 0.72 + s; const open = -0.82, last = R[N - 1] * open; let carry = r0; for (let j = 1; j < N; j++) { const k = K[j] * (R[j - 1] + L[j]), up = R[j - 1] - k, down = L[j] + k; R[j - 1] = carry * 0.9965; L[j - 1] = down * 0.9965; carry = up; } R[N - 1] = carry * 0.9965; L[N - 1] = last * 0.9965;
      if (o.hiss) { const h = gauss() * o.hiss * push * (0.3 + 0.7 * growl) * 0.02; R[squeeze] += h; L[squeeze] += h; }
      const lip = R[N - 1]; hp = lip - prev; prev = lip; out[i] = hp;
    }
    return out;
  };

  const add = (d, s, at = 0, k = 1) => { at = (at * RATE) | 0; for (let i = 0; i < s.length && i + at < d.length; i++) if (i + at >= 0) d[i + at] += s[i] * k; return d; };
  const level = (d) => { let e = 0, c = 0, m = 0; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > m * 0.05) { e += d[i] * d[i]; c++; } return Math.sqrt(e / (c || 1)); };
  const biquad = (d, type, f, q, gain = 0) => { const w = (TAU * f) / RATE, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = Math.pow(10, gain / 40); let b0, b1, b2, a0, a1, a2; if (type === 'low') { b1 = 1 - c; b0 = b2 = b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (type === 'high') { b1 = -(1 + c); b0 = b2 = (1 + c) / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else { b0 = 1 + al * A; b1 = a1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; } let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < d.length; i++) { const x = d[i], y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; d[i] = y; } return d; };
  // Wet bubbles in the throat: short rising blips. amount: how many a second, over time
  const bubbles = (d, amount, vol, low = 1) => { const n = d.length; let next = 0; for (let i = 0; i < n; i++) { if (i < next) continue; const a = curve(i / n, amount); if (a <= 0.5) { next = i + 400; continue; } next = i + (RATE / a) * rnd(0.3, 1.9); const f0 = rnd(170, 520) * low, up = rnd(1.4, 2.6), dec = rnd(0.008, 0.028), k = vol * rnd(0.3, 1); let ph = 0; for (let j = 0; j < dec * 6 * RATE && i + j < n; j++) { const t = j / RATE; ph += (TAU * f0 * (1 + (up - 1) * Math.min(1, t / (dec * 2.5)))) / RATE; d[i + j] += (Math.sin(ph) + 0.35 * gauss() * Math.exp(-t / 0.003)) * Math.min(1, t / 0.0015) * Math.exp(-t / dec) * k; } } return d; };
  const tilt = (d, f, high, low) => { const a = 1 - Math.exp((-TAU * f) / RATE), b = 1 - Math.exp((-TAU * 300) / RATE); let p = 0, q = 0; for (let i = 0; i < d.length; i++) { p += (d[i] - p) * a; q += (d[i] - q) * b; d[i] = p + (d[i] - p) * high + q * low; } return d; }; // darker on top, fuller below
  const body = (d) => { const s = d.slice(); for (const [ms, k] of [[7.1, 0.12], [11.9, -0.1], [17.3, 0.09], [24.7, -0.07], [33.1, 0.06], [46, 0.05]]) add(d, s, (ms * rnd(0.7, 1.4)) / 1000, k); return d; }; // chest and nearby ground

  /* ---- what each kind sounds like. pitch in Hz ---- */
  const KIND = {
    walker: { pitch: [72, 112], tube: 33, rough: 0.8, half: 0.45, growl: 0.55, growlAt: 0.5, break: 0.5, air: 0.3, hiss: 0.02, low: 0.55, drive: 2.2, wet: 0, mouths: [['uh', 'aah', 'uh'], ['uuh', 'ooh', 'uh'], ['ooh', 'aah', 'ooh'], ['err', 'uh', 'err'], ['uuh', 'aah', 'err'], ['eah', 'uh', 'uuh']] },
    runner: { pitch: [150, 230], tube: 29, dark: 1700, bright: 0.45, deep: 0.5, rough: 1.2, half: 0.7, growl: 0.65, growlAt: 0.34, break: 1.4, air: 0.42, hiss: 0.05, low: 0.45, drive: 3.4, wet: 0, quick: 0.8, mouths: [['err', 'eah', 'aah'], ['ihh', 'eah', 'err'], ['uh', 'eah', 'eah'], ['err', 'aah', 'eah']] },
    crawler: { pitch: [58, 92], tube: 29, rough: 1.9, half: 0.85, growl: 0.75, growlAt: 0.5, break: 1.1, air: 0.5, hiss: 0.05, dark: 1500, bright: 0.4, low: 0.4, drive: 2.6, wet: 5, mouths: [['err', 'ihh', 'err'], ['eah', 'err', 'uh'], ['uh', 'ihh', 'eah'], ['err', 'eah', 'ihh']] },
    spitter: { pitch: [84, 126], tube: 34, rough: 1.2, half: 0.5, growl: 0.6, growlAt: 0.5, break: 0.7, air: 0.34, hiss: 0.03, low: 0.4, drive: 2, wet: 30, mouths: [['uuh', 'ooh', 'uuh'], ['ooh', 'uh', 'ooh'], ['uuh', 'aah', 'ooh'], ['uh', 'uuh', 'uh']] },
    tank: { pitch: [40, 58], dark: 700, bright: 0.25, deep: 1.4, tube: 46, rough: 1.3, half: 0.55, growl: 0.7, growlAt: 0.5, break: 0.7, air: 0.36, hiss: 0.03, low: 0.8, drive: 3.6, wet: 0, slow: 1.25, mouths: [['ooh', 'aah', 'ooh'], ['uh', 'aah', 'aah'], ['err', 'aah', 'uh'], ['uuh', 'aah', 'err']] },
    exploder: { pitch: [62, 88], dark: 800, tube: 39, rough: 1.1, half: 0.5, growl: 0.5, growlAt: 0.5, break: 0.5, air: 0.5, hiss: 0.02, low: 0.6, drive: 1.9, wet: 16, belly: 0.5, slow: 1.1, mouths: [['uuh', 'ooh', 'uuh'], ['ooh', 'uuh', 'ooh'], ['uuh', 'uh', 'uuh'], ['uh', 'ooh', 'uuh']] },
    screamer: { pitch: [330, 470], dark: 1800, bright: 0.4, deep: 0.6, tube: 26, rough: 0.8, half: 0.3, growl: 0.35, growlAt: 0.25, break: 0.9, air: 0.32, hiss: 0.03, low: 0.35, drive: 2.4, wet: 0, wail: 1, mouths: [['uuh', 'aah', 'uuh'], ['ooh', 'eah', 'ooh'], ['ihh', 'eah', 'uh'], ['uh', 'aah', 'ihh']] },
    dog: { pitch: [88, 128], dark: 1500, bright: 0.42, deep: 0.8, tube: 25, rough: 1.4, half: 0.75, growl: 0.8, growlAt: 0.27, break: 1, air: 0.36, hiss: 0.05, low: 0.5, drive: 3, wet: 0, mouths: [['err', 'eah', 'err'], ['uh', 'aah', 'err'], ['err', 'aah', 'uh'], ['ihh', 'eah', 'err']] },
  };
  /* ---- what it is doing. n: how many versions; loud: level in dB ---- */
  const MOOD = {
    idle: { n: 6, loud: -22, make: () => { const two = rnd() < 0.4, a = rnd(0.25, 0.5); return { len: rnd(1.25, 2.2), f: [[0, rnd(0.8, 0.95)], [a, rnd(1.05, 1.25)], [0.75, rnd(0.85, 1)], [1, rnd(0.6, 0.75)]], push: two ? [[0, 0], [0.14, 0.6], [0.4, 0.55], [0.5, 0.16], [0.62, 0.65], [0.8, 0.5], [1, 0]] : [[0, 0], [0.2, 0.55], [a + 0.15, 0.65], [0.8, 0.4], [1, 0]], air: 1, rough: 0.7, drive: 0.8 }; } },
    chase: { n: 6, loud: -18.5, make: () => { const a = rnd(0.2, 0.45); return { len: rnd(0.75, 1.3), f: [[0, rnd(0.95, 1.15)], [a, rnd(1.4, 1.75)], [0.7, rnd(1.15, 1.4)], [1, rnd(0.8, 0.95)]], push: [[0, 0], [0.09, 0.85], [a, 1], [0.72, 0.85], [1, 0]], air: 1, rough: 1.15, drive: 1.15, open: true }; } },
    attack: { n: 5, loud: -15.5, make: () => ({ len: rnd(0.45, 0.75), f: [[0, rnd(1.2, 1.4)], [rnd(0.2, 0.35), rnd(1.9, 2.4)], [0.65, rnd(1.5, 1.8)], [1, rnd(0.9, 1.1)]], push: [[0, 0], [0.06, 1], [0.35, 1.25], [0.7, 1], [1, 0]], air: 0.95, rough: 1.35, drive: 1.45, open: true }) },
    hurt: { n: 5, loud: -18, make: () => ({ len: rnd(0.24, 0.42), f: [[0, rnd(1.7, 2.2)], [0.25, rnd(1.6, 2.1)], [1, rnd(0.8, 1.05)]], push: [[0, 0], [0.05, 1.15], [0.35, 0.9], [1, 0]], air: 1.15, rough: 1.2, drive: 1.2 }) },
    die: { n: 5, loud: -17.5, make: () => ({ len: rnd(1.25, 2), f: [[0, rnd(1.5, 1.9)], [0.14, rnd(1.7, 2.2)], [0.5, rnd(1.05, 1.25)], [1, rnd(0.42, 0.55)]], push: [[0, 0], [0.04, 1.15], [0.25, 1], [0.6, 0.55], [0.85, 0.28], [1, 0]], air: 1.25, rough: 1.3, drive: 1.2, end: 'uuh', wet: true }) },
  };
  // Things only one kind does: the Screamer's scream, the Exploder about to burst, the Spitter bringing it up.
  const SPECIAL = {
    screamer: { special: { n: 2, loud: -13, make: () => ({ len: rnd(1.9, 2.2), f: [[0, 1.3], [0.12, rnd(2.5, 2.9)], [0.5, rnd(2.7, 3.1)], [0.8, rnd(2.2, 2.6)], [1, 1.2]], push: [[0, 0], [0.05, 1], [0.5, 1.3], [0.82, 1.1], [1, 0]], air: 1.3, rough: 1.8, drive: 1.9, open: true, half: 1.9, growl: 1.5 }) } },
    exploder: { special: { n: 2, loud: -15, make: () => ({ len: 0.95, f: [[0, 1.1], [0.6, 2.2], [1, 4.2]], push: [[0, 0], [0.15, 0.7], [0.9, 1.3], [0.985, 1.3], [1, 0]], air: 1.1, rough: 1.4, drive: 1.6, bubble: [[0, 20], [1, 90]], bvol: 0.5, mouth: ['uuh', 'ooh', 'aah'] }) } },
    // the dog growls, barks two or three times when it hunts, and howls before a dog round
    dog: {
      idle: { n: 5, loud: -21, make: () => ({ len: rnd(1.1, 1.9), f: [[0, 0.8], [0.4, rnd(0.9, 1.1)], [1, 0.75]], push: [[0, 0], [0.12, 0.6], [0.5, 0.75], [0.85, 0.55], [1, 0]], air: 1.1, rough: 1.2, drive: 1, growl: 1.15 }) },
      chase: { n: 6, loud: -16.5, make: () => { const n = 2 + (rnd() < 0.5), f = [], push = [[0, 0]]; for (let i = 0; i < n; i++) { const a = i / n + 0.01, w = 1 / n; f.push([a, 1.2], [a + w * 0.2, rnd(2.6, 3.3)], [a + w * 0.55, rnd(1.3, 1.6)]); push.push([a + w * 0.06, 1.25], [a + w * 0.34, 1], [a + w * 0.56, 0.02], [a + w * 0.9, 0.02]); } push.push([1, 0]); return { len: 0.3 * n, f, push, air: 1, rough: 1.1, drive: 1.5, open: true, growl: 0.5 }; } },
      special: { n: 2, loud: -15, make: () => ({ len: rnd(2.3, 2.7), f: [[0, 1.6], [0.2, rnd(3.6, 4.2)], [0.7, rnd(3.3, 3.8)], [1, 2.1]], push: [[0, 0], [0.12, 0.7], [0.4, 1], [0.75, 0.8], [1, 0]], air: 0.9, rough: 0.5, drive: 0.8, half: 0.3, growl: 0.35, mouth: ['uuh', 'ooh', 'uuh'] }) },
    },
    spitter: { special: { n: 2, loud: -16, make: () => ({ len: rnd(0.75, 0.9), f: [[0, 0.8], [0.55, 0.65], [0.8, 1.7], [1, 1.1]], push: [[0, 0], [0.2, 0.55], [0.6, 0.6], [0.8, 1.3], [1, 0]], air: 1.3, rough: 1.5, drive: 1.3, bubble: [[0, 40], [0.7, 85], [1, 20]], bvol: 0.6, mouth: ['uuh', 'uuh', 'aah'] }) } },
  };

  const sound = (kind, mood, v, M) => {
    const Z = KIND[kind]; seed = (Object.keys(KIND).indexOf(kind) * 131 + mood.length * 977 + mood.charCodeAt(0) * 53 + v * 7919 + 5) * 2654435; for (let i = 0; i < 5; i++) rnd();
    const m = M.make(), len = m.len * (Z.slow || 1) * (Z.quick || 1), pitch = rnd(...Z.pitch), shape = m.mouth || Z.mouths[v % Z.mouths.length].slice(); if (m.open) shape[1] = pick(['aah', 'eah', 'aah']); if (m.end) shape[2] = m.end; const turn = rnd(0.25, 0.55);
    if (Z.wail && mood !== 'special') { const f = m.f; m.f = f.flatMap(([t, q], i) => (i < f.length - 1 ? [[t, q], [t + (f[i + 1][0] - t) * 0.5, ((q + f[i + 1][1]) / 2) * rnd(0.8, 1.22)]] : [[t, q]])); }
    const o = { len, pitch, f: m.f, push: m.push, mouth: [[0, shape[0]], [turn, shape[1]], [0.95, shape[2]]], air: [[0, clamp(Z.air * m.air * 1.3, 0, 0.95)], [0.3, clamp(Z.air * m.air, 0, 0.9)], [1, clamp(Z.air * m.air * 1.7, 0, 1)]], rough: Z.rough * m.rough, half: clamp(Z.half * (m.half || 1) * m.rough, 0, 1), growl: clamp(Z.growl * (m.growl || 1) * m.rough, 0, 0.92), growlAt: Z.growlAt, break: Z.break * m.rough, hiss: Z.hiss, tube: Z.tube };
    const pad = 0.06, d = new Float32Array(((len + pad) * RATE) | 0), a = throat(o); add(d, a, 0, 1 / (level(a) || 1));
    // a second, larger throat an octave or so below, a little late: no longer quite human
    const b = throat({ ...o, pitch: pitch * rnd(0.48, 0.56), tube: Math.round(Z.tube * 1.22), rough: o.rough * 1.2, mouth: [[0, shape[0]], [turn + 0.08, shape[1]], [1, shape[2]]] }); biquad(b, 'low', 1900, 0.7); add(d, b, rnd(0.008, 0.02), Z.low / (level(b) || 1));
    if (Z.belly || kind === 'tank') { const c = throat({ ...o, pitch: pitch * 0.5, tube: 60, growl: 0.85, half: 0.9, mouth: [[0, 'uuh'], [1, 'ooh']] }); biquad(c, 'low', 420, 0.8); add(d, c, 0, (Z.belly || 0.6) / (level(c) || 1)); }
    biquad(d, 'high', kind === 'tank' ? 38 : 65, 0.7); const k = Z.drive * m.drive * 0.62; for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * k + 0.12) - 0.119; // strained: overdriven, and not evenly
    if (m.bubble) bubbles(d, m.bubble, m.bvol); else if (Z.wet || m.wet) { const w = Math.max(Z.wet, m.wet ? 14 : 0); bubbles(d, m.wet ? [[0, 0], [0.35, w * 0.5], [0.8, w * 1.8], [1, w]] : [[0, w * 0.6], [0.5, w], [1, w * 0.8]], m.wet ? 0.3 : 0.34, kind === 'exploder' ? 0.6 : 1); }
    biquad(d, 'high', 45, 0.7); tilt(d, Z.dark || 1100, Z.bright || 0.3, Z.deep === undefined ? 0.9 : Z.deep); biquad(d, 'low', kind === 'tank' || kind === 'exploder' ? 6500 : 10500, 0.7); body(d);
    const n = d.length, up = 0.012 * RATE, down = 0.09 * RATE; for (let i = 0; i < n; i++) d[i] *= Math.min(1, i / up) * Math.min(1, (n - i) / down);
    const gain = Math.pow(10, M.loud / 20) / level(d); let top = 0; for (let i = 0; i < n; i++) { d[i] *= gain; top = Math.max(top, Math.abs(d[i])); } if (top > 0.8) for (let i = 0; i < n; i++) d[i] = Math.abs(d[i]) < 0.55 ? d[i] : Math.sign(d[i]) * (0.55 + 0.33 * Math.tanh((Math.abs(d[i]) - 0.55) / 0.33)); // peaks are rounded off
    return d;
  };
  const wav = (file, d, rate) => { const b = Buffer.alloc(44 + d.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + d.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(d.length * 2, 40); for (let i = 0; i < d.length; i++) b.writeInt16LE(clamp(Math.round(d[i] * 32767), -32768, 32767), 44 + i * 2); fs.writeFileSync(file, b); };
  module.exports = { sound, KIND, MOOD, SPECIAL, RATE, wav };

  if (require.main === module) {
    const GAP = 0.35, cuts = {}, data = {}; let total = 0, only = process.argv[3];
    for (const kind in KIND) {
      if (only && only !== kind) continue; const list = [], moods = { ...MOOD, ...(SPECIAL[kind] || {}) }; let at = GAP; cuts[kind] = {}; for (const mood in moods) { cuts[kind][mood] = []; for (let v = 0; v < moods[mood].n; v++) { const d = sound(kind, mood, v, moods[mood]); list.push([at, d]); cuts[kind][mood].push([+at.toFixed(3), +(d.length / RATE).toFixed(3)]); at += d.length / RATE + GAP; } }
      const all = new Float32Array((at * RATE) | 0); for (const [t, d] of list) add(all, d, t); const tmp = path.join(require('os').tmpdir(), `zombie-${kind}.wav`), mp3 = path.join(OUT, `zombie-${kind}.mp3`); wav(tmp, all, RATE); const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-ar', String(FILE_RATE), '-ac', '1', '-codec:a', 'libmp3lame', '-b:a', '56k', mp3]); fs.unlinkSync(tmp); if (r.status) { console.error(String(r.stderr || r.error)); process.exit(1); } data[kind] = fs.readFileSync(mp3).toString('base64'); total += fs.statSync(mp3).size; console.log(`zombie-${kind}.mp3  ${list.length} sounds, ${at.toFixed(0)} s`);
    }
    if (!only) { // where each voice is goes into zombies.js, and all sound files as text into zombie-sounds-offline.js
      const list = JSON.stringify(cuts).replace(/("(?:walker|runner|crawler|spitter|tank|exploder|screamer|dog)":)/g, '\n    $1'), code = path.join(OUT, 'zombies.js'), steps = path.join(OUT, 'reload-sounds.mp3'); if (fs.existsSync(code)) fs.writeFileSync(code, fs.readFileSync(code, 'utf8').replace(/G\.ZOMBIE_SOUNDS = \{[\s\S]*?\};\n/, () => `G.ZOMBIE_SOUNDS = ${list};\n`));
      fs.writeFileSync(path.join(OUT, 'zombie-sounds-offline.js'), `// Made by tools.js. The zombie voices and the reload sounds as text. Only used when index.html is opened straight from a folder, where a browser may not read other files.\nG.ZOMBIE_MP3 = ${JSON.stringify(data, null, 1)};\n` + (fs.existsSync(steps) ? `G.RELOAD_MP3 = "${fs.readFileSync(steps).toString('base64')}";\n` : '')); console.log((total / 1e6).toFixed(2) + ' MB');
    }
  }
};

const job = { pack, voices }[process.argv[2]]; if (job) job(); else console.log('node tools.js pack      after changing a .glb file\nnode tools.js voices    makes the zombie voices again (needs ffmpeg)');
