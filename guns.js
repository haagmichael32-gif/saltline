// guns.js - weapon statistics and procedural weapon / hand models.
// Model space: barrel along -Z, up +Y, origin at the pistol grip. Profiles use (forward, up).
(function () {
  const G = globalThis.G, T = globalThis.THREE;

  G.WEAPONS = {
    ar: { name: 'KV-4 WARDEN', cls: 'ASSAULT RIFLE', dmg: [32, 23], range: [24, 48], head: 1.5, rpm: 720, auto: true, mag: 30, reserve: 180, reload: 2.0, reloadE: 2.5, ads: 0.21, hip: 2.5, adsSpread: 0.1, rv: 0.62, rh: 0.26, kick: 1, zoom: 1.32, mob: 0.95, fov: 50, bars: [72, 74, 76, 70], blurb: 'Balanced 5.56 carbine. Reliable at every range.', ai: { burst: [3, 7], pause: [0.25, 0.7], ideal: 17 } },
    smg: { name: 'VESPER-9', cls: 'SUBMACHINE GUN', dmg: [29, 18], range: [12, 26], head: 1.4, rpm: 920, auto: true, mag: 32, reserve: 224, reload: 1.7, reloadE: 2.1, ads: 0.16, hip: 1.9, adsSpread: 0.25, rv: 0.48, rh: 0.36, kick: 0.75, zoom: 1.22, mob: 1.02, fov: 52, bars: [58, 92, 44, 94], blurb: 'Blistering rate of fire. Own the interiors.', ai: { burst: [5, 12], pause: [0.2, 0.5], ideal: 9 } },
    shotgun: { name: 'BULWARK 12', cls: 'SHOTGUN', dmg: [18, 5], pellets: 8, range: [8, 19], head: 1.2, rpm: 74, auto: false, mag: 7, reserve: 42, reload: 0.5, shells: true, ads: 0.2, hip: 3.3, adsSpread: 2.2, rv: 3.2, rh: 0.6, kick: 2.6, zoom: 1.15, mob: 0.97, fov: 54, bars: [98, 24, 18, 82], blurb: 'Pump-action breacher. One blast up close.', ai: { burst: [1, 1], pause: [0.1, 0.3], ideal: 5 } },
    sniper: { name: 'LONGBOW .338', cls: 'SNIPER RIFLE', dmg: [130, 108], range: [50, 90], head: 2, rpm: 46, auto: false, mag: 5, reserve: 35, reload: 2.8, reloadE: 3.3, ads: 0.34, hip: 5.5, adsSpread: 0, rv: 3.6, rh: 0.5, kick: 3, zoom: 4.6, scope: true, mob: 0.9, fov: 50, bars: [100, 14, 100, 48], blurb: 'Bolt-action. One hit to the chest or head.', ai: { burst: [1, 1], pause: [0.5, 1.2], ideal: 32 } },
    lmg: { name: 'ANVIL 240', cls: 'LIGHT MACHINE GUN', dmg: [37, 29], range: [30, 55], head: 1.4, rpm: 620, auto: true, mag: 100, reserve: 200, reload: 4.0, reloadE: 4.5, ads: 0.36, hip: 3.4, adsSpread: 0.16, rv: 0.6, rh: 0.42, kick: 1.15, zoom: 1.3, mob: 0.86, fov: 50, bars: [80, 62, 78, 34], blurb: 'Belt-fed suppression. Slow to handle, hard to stop.', ai: { burst: [8, 18], pause: [0.3, 0.8], ideal: 20 } },
    pistol: { name: 'P-19 SABLE', cls: 'SIDEARM', dmg: [38, 24], range: [12, 28], head: 1.5, rpm: 430, auto: false, mag: 15, reserve: 75, reload: 1.4, reloadE: 1.7, ads: 0.13, hip: 1.9, adsSpread: 0.2, rv: 1.1, rh: 0.3, kick: 1.1, zoom: 1.16, mob: 1.06, fov: 52, bars: [50, 48, 38, 100], blurb: 'Fast-draw 9mm sidearm.', ai: { burst: [1, 3], pause: [0.2, 0.5], ideal: 10 } },
  };
  for (const k in G.WEAPONS) G.WEAPONS[k].id = k;
  G.PRIMARIES = ['ar', 'smg', 'shotgun', 'sniper', 'lmg'];

  /* ---------- modelling kit ---------- */
  const paint = (g, color, uvs = 1) => {
    g = g.index ? g.toNonIndexed() : g; const c = new T.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new T.BufferAttribute(a, 3));
    if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(n * 2), 2)); else if (uvs !== 1) { const u = g.attributes.uv.array; for (let i = 0; i < u.length; i++) u[i] *= uvs; } return g;
  };
  G.paintGeo = paint;
  class Kit {
    constructor() { this.parts = {}; this.p = 'body'; }
    to(p) { this.p = p; return this; }
    push(g, color, uv = 1) { (this.parts[this.p] = this.parts[this.p] || []).push(paint(g, color, uv)); return this; }
    ext(pts, w, color, o = {}) { const b = Math.min(o.b === undefined ? 0.0035 : o.b, w * 0.45), s = new T.Shape(pts.map((p) => new T.Vector2(p[0], p[1]))); if (o.hole) s.holes.push(new T.Path(o.hole.map((p) => new T.Vector2(p[0], p[1])))); const g = new T.ExtrudeGeometry(s, { depth: w - b * 2, bevelEnabled: b > 0, bevelSize: b * 0.8, bevelThickness: b, bevelSegments: 2, steps: 1, curveSegments: 6 }); g.translate(0, 0, -w / 2 + b); g.rotateY(Math.PI / 2); g.translate(o.x || 0, 0, 0); return this.push(g, color, 5); }
    z(f0, f1, u, r, color, o = {}) { const g = new T.CylinderGeometry(o.r2 === undefined ? r : o.r2, r, Math.abs(f1 - f0), o.seg || 16, 1, !!o.open); g.rotateX(-Math.PI / 2); g.translate(o.x || 0, u, -(f0 + f1) / 2); return this.push(g, color, 0.5); }
    x(f, u, x, r, len, color, seg = 10) { const g = new T.CylinderGeometry(r, r, len, seg); g.rotateZ(Math.PI / 2); g.translate(x, u, -f); return this.push(g, color, 0.3); }
    y(f, u, x, r, len, color, seg = 10) { const g = new T.CylinderGeometry(r, r, len, seg); g.translate(x, u, -f); return this.push(g, color, 0.3); }
    box(f, u, x, l, h, w, color, o = {}) { const g = o.sharp ? new T.BoxGeometry(w, h, l) : new T.RoundedBoxGeometry(w, h, l, 2, Math.min(0.004, w * 0.3, h * 0.3, l * 0.3)); if (o.tilt) g.rotateX(o.tilt); if (o.roll) g.rotateZ(o.roll); g.translate(x, u, -f); return this.push(g, color, 0.4); }
    rail(f0, f1, u, x = 0, color = 0x1b1c1e) { this.box((f0 + f1) / 2, u, x, f1 - f0, 0.006, 0.016, color, { sharp: 1 }); for (let f = f0 + 0.004; f < f1 - 0.003; f += 0.0102) this.box(f, u + 0.0052, x, 0.0052, 0.0048, 0.021, color, { sharp: 1 }); return this; }
    torus(f, u, x, r, t, color, axis = 'z') { const g = new T.TorusGeometry(r, t, 8, 22); if (axis === 'x') g.rotateY(Math.PI / 2); if (axis === 'y') g.rotateX(Math.PI / 2); g.translate(x, u, -f); return this.push(g, color, 0.3); }
  }
  const BLK = 0x1a1b1d, DK = 0x26282b, MT = 0x3a3d41, ST = 0x8d9195, TAN = 0x9a8058, OD = 0x4d5238, BR = 0xc49a4a;

  const holo = (k, f, u) => { // compact reflex sight; returns its optical height
    k.box(f, u + 0.006, 0, 0.062, 0.012, 0.03, BLK); k.box(f - 0.018, u + 0.018, 0, 0.026, 0.014, 0.034, DK);
    const c = u + 0.038; k.box(f + 0.014, c - 0.019, 0, 0.032, 0.005, 0.042, BLK); k.box(f + 0.014, c + 0.0205, 0, 0.034, 0.004, 0.044, BLK); for (const s of [-1, 1]) k.box(f + 0.014, c, s * 0.021, 0.032, 0.042, 0.0035, BLK); k.x(f - 0.018, u + 0.02, 0.02, 0.005, 0.008, MT); k.optic = { f: f + 0.014, u: c, w: 0.039, h: 0.036 }; return c;
  };
  const guard = (k, f0, f1, u0, depth = 0.032) => k.ext([[f0, u0], [f1, u0], [f1, u0 - depth * 0.85], [f1 - 0.008, u0 - depth], [f0 + 0.004, u0 - depth]], 0.012, BLK, { b: 0.002, hole: [[f0 + 0.004, u0 - 0.003], [f0 + 0.007, u0 - depth + 0.005], [f1 - 0.01, u0 - depth + 0.005], [f1 - 0.005, u0 - depth * 0.8], [f1 - 0.005, u0 - 0.003]] });
  const trigger = (k, f, u) => k.ext([[f, u], [f + 0.007, u], [f + 0.003, u - 0.012], [f + 0.008, u - 0.024], [f + 0.003, u - 0.024], [f - 0.003, u - 0.011]], 0.006, MT, { b: 0.001 });
  const grip = (k, f, u, h, c = BLK) => { k.ext([[f - 0.05, u], [f + 0.0, u], [f - 0.006, u - h * 0.35], [f - 0.018, u - h * 0.7], [f - 0.022, u - h], [f - 0.068, u - h * 0.94], [f - 0.058, u - h * 0.4]], 0.031, c, { b: 0.008 }); for (let i = 0; i < 5; i++) k.box(f - 0.034 - i * 0.004, u - h * 0.28 - i * h * 0.13, 0, 0.03, 0.0035, 0.0335, DK, { sharp: 1, tilt: -0.16 }); };

  const BUILD = {
    ar(k) {
      k.ext([[-0.1, -0.006], [0.15, -0.006], [0.15, 0.034], [-0.115, 0.034], [-0.115, 0.012]], 0.034, DK).ext([[-0.12, 0.034], [0.155, 0.034], [0.155, 0.068], [0.14, 0.076], [-0.12, 0.076]], 0.031, DK);
      k.ext([[0.052, -0.004], [0.14, -0.004], [0.137, -0.052], [0.056, -0.047]], 0.033, DK, { b: 0.005 }); grip(k, 0.004, -0.004, 0.115); guard(k, -0.002, 0.056, -0.004); trigger(k, 0.022, -0.004);
      k.z(0.155, 0.43, 0.052, 0.0265, TAN, { seg: 8 }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.box(0.19 + i * 0.041, 0.053, s * 0.0245, 0.026, 0.011, 0.004, BLK); for (let i = 0; i < 6; i++) k.box(0.19 + i * 0.041, 0.0275, 0, 0.026, 0.004, 0.011, BLK);
      k.z(0.15, 0.165, 0.052, 0.029, DK, { seg: 8 }); k.z(0.43, 0.565, 0.052, 0.0088, MT); k.z(0.43, 0.45, 0.052, 0.013, DK); k.z(0.565, 0.63, 0.052, 0.0135, BLK); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) k.box(0.58 + i * 0.016, 0.052, s * 0.0125, 0.008, 0.009, 0.004, 0x070707, { sharp: 1 });
      k.rail(-0.115, 0.425, 0.0805); k.z(-0.12, -0.28, 0.05, 0.0145, DK); k.ext([[-0.175, 0.074], [-0.325, 0.074], [-0.345, 0.066], [-0.345, -0.055], [-0.325, -0.062], [-0.3, -0.05], [-0.235, 0.012], [-0.175, 0.022]], 0.036, TAN, { b: 0.007, hole: [[-0.255, 0.02], [-0.315, -0.034], [-0.315, 0.02]] }); k.box(-0.35, 0.006, 0, 0.012, 0.125, 0.034, BLK);
      k.box(0.022, 0.053, 0.0165, 0.066, 0.02, 0.003, 0x0b0b0c); k.box(-0.022, 0.05, 0.0175, 0.016, 0.018, 0.006, DK); k.x(0.02, 0.012, 0, 0.004, 0.038, MT); k.x(-0.075, 0.012, 0, 0.004, 0.038, MT); k.box(-0.055, 0.012, -0.0185, 0.02, 0.006, 0.004, MT); k.box(0.06, 0.012, 0.0185, 0.012, 0.008, 0.004, MT);
      k.box(-0.112, 0.074, 0, 0.022, 0.008, 0.044, DK); k.box(0.37, 0.093, 0, 0.018, 0.02, 0.008, BLK); k.box(-0.085, 0.092, 0, 0.018, 0.016, 0.016, BLK); k.y(0.31, 0.0, 0, 0.0135, 0.052, BLK, 8); // stubby foregrip
      const s = holo(k, 0.035, 0.086); k.box(0.335, 0.056, 0.036, 0.075, 0.022, 0.018, BLK); k.z(0.37, 0.378, 0.056, 0.008, 0x9fb7c4, { x: 0.036, seg: 10 });
      k.to('bolt').box(0.024, 0.053, 0.0168, 0.05, 0.014, 0.004, ST); k.to('mag').ext([[0.062, -0.03], [0.132, -0.034], [0.138, -0.09], [0.152, -0.15], [0.17, -0.196], [0.103, -0.215], [0.084, -0.16], [0.07, -0.09]], 0.0245, OD, { b: 0.004 }); for (let i = 0; i < 3; i++) k.box(0.115 + i * 0.012, -0.1 - i * 0.032, 0, 0.055, 0.004, 0.0265, DK, { sharp: 1, tilt: 0.25 });
      return { muzzle: [0.635, 0.052], eject: [0.03, 0.055], sight: s, eye: 0.17, left: [0.31, 0.03, 0.03], mag: [0.11, -0.12], hold: [0, 0] };
    },
    smg(k) {
      k.ext([[-0.115, -0.002], [0.19, -0.002], [0.2, 0.03], [0.2, 0.072], [-0.115, 0.074], [-0.122, 0.05]], 0.036, DK, { b: 0.007 }); grip(k, 0.002, -0.002, 0.11); guard(k, -0.004, 0.054, -0.001); trigger(k, 0.02, -0.002);
      k.ext([[0.052, 0], [0.108, 0], [0.108, -0.045], [0.055, -0.045]], 0.031, DK, { b: 0.004 }); k.z(0.2, 0.3, 0.046, 0.0235, BLK, { seg: 12 }); for (let i = 0; i < 4; i++) for (let a = 0; a < 6; a++) { const t = a / 6 * 6.283; k.box(0.216 + i * 0.022, 0.046 + Math.sin(t) * 0.0228, Math.cos(t) * 0.0228, 0.011, 0.007, 0.007, 0x070707); }
      k.z(0.3, 0.325, 0.046, 0.0105, MT); k.z(0.31, 0.45, 0.046, 0.0185, BLK, { seg: 20 }); for (const f of [0.322, 0.436]) k.z(f, f + 0.006, 0.046, 0.0195, MT, { seg: 20 });
      k.rail(-0.1, 0.19, 0.079); for (const s of [-1, 1]) k.z(-0.12, -0.31, 0.056, 0.0048, MT, { x: s * 0.013, seg: 8 }); k.ext([[-0.305, 0.07], [-0.322, 0.07], [-0.322, -0.045], [-0.3, -0.05]], 0.034, BLK, { b: 0.006 }); k.y(0.16, -0.032, 0, 0.0145, 0.066, BLK, 10); k.z(0.153, 0.167, -0.064, 0.0145, BLK);
      k.box(0.05, 0.05, 0.0185, 0.052, 0.018, 0.003, 0x0b0b0c); k.x(-0.06, 0.016, 0, 0.004, 0.04, MT); k.box(-0.03, 0.016, -0.0195, 0.018, 0.006, 0.004, 0xb03020); k.box(0.12, 0.058, -0.02, 0.09, 0.005, 0.004, BLK);
      const s = holo(k, 0.03, 0.084); k.to('bolt').box(0.05, 0.05, 0.0188, 0.042, 0.013, 0.004, ST); k.x(0.14, 0.058, -0.028, 0.0055, 0.02, MT); k.to('mag').ext([[0.058, -0.03], [0.1, -0.03], [0.107, -0.13], [0.115, -0.205], [0.074, -0.212], [0.064, -0.13]], 0.0225, BLK, { b: 0.004 });
      return { muzzle: [0.455, 0.046], eject: [0.05, 0.05], sight: s, eye: 0.17, left: [0.16, -0.028, 0.017, 1], mag: [0.085, -0.11] };
    },
    shotgun(k) {
      k.ext([[-0.07, 0.0], [0.15, -0.004], [0.155, 0.062], [-0.02, 0.066], [-0.075, 0.05]], 0.038, DK, { b: 0.008 }); guard(k, 0.0, 0.062, 0.0); trigger(k, 0.028, -0.002);
      k.ext([[-0.03, 0.05], [-0.02, 0.0], [-0.055, -0.03], [-0.07, -0.085], [-0.112, -0.078], [-0.105, -0.03], [-0.15, 0.004], [-0.33, -0.055], [-0.35, -0.05], [-0.35, 0.052], [-0.335, 0.06], [-0.11, 0.052]], 0.038, 0x5a3b24, { b: 0.011 }); k.box(-0.356, 0.0, 0, 0.018, 0.112, 0.037, BLK);
      k.z(0.15, 0.6, 0.05, 0.0118, MT); k.z(0.15, 0.53, 0.019, 0.0128, DK); k.z(0.53, 0.55, 0.019, 0.0142, BLK); k.box(0.525, 0.035, 0, 0.018, 0.05, 0.022, BLK); k.box(0.38, 0.066, 0, 0.44, 0.004, 0.009, BLK); for (let i = 0; i < 22; i++) k.box(0.17 + i * 0.02, 0.0625, 0, 0.004, 0.006, 0.006, BLK, { sharp: 1 });
      k.push(new T.SphereGeometry(0.0035, 8, 6).translate(0, 0.0725, -0.592), BR); k.box(0.05, 0.04, 0.0195, 0.075, 0.021, 0.003, 0x0b0b0c); k.box(-0.02, 0.07, 0, 0.012, 0.009, 0.014, BLK); k.box(0.59, 0.05, 0, 0.03, 0.026, 0.026, BLK);
      for (let i = 0; i < 5; i++) { k.y(-0.17 - i * 0.026, 0.012 - i * 0.006, 0.026, 0.0095, 0.042, 0xa32318, 10); k.y(-0.17 - i * 0.026, -0.012 - i * 0.006, 0.026, 0.0098, 0.009, BR, 10); } k.box(-0.222, 0.0, 0.021, 0.14, 0.022, 0.006, BLK, { tilt: 0.2 });
      k.to('pump').z(0.28, 0.43, 0.019, 0.023, 0x5a3b24, { seg: 14 }); for (let i = 0; i < 7; i++) k.z(0.297 + i * 0.018, 0.303 + i * 0.018, 0.019, 0.0245, 0x3d2716, { seg: 14 }); k.to('bolt').box(0.05, 0.04, 0.0198, 0.065, 0.016, 0.004, ST);
      k.to('mag').y(0.05, -0.05, 0, 0.0095, 0.05, 0xa32318, 10).y(0.05, -0.078, 0, 0.0098, 0.01, BR, 10);
      return { muzzle: [0.61, 0.05], eject: [0.05, 0.045], sight: 0.0745, eye: 0.13, left: [0.355, 0.0, 0.023], mag: [0.05, -0.07], shells: true };
    },
    sniper(k) {
      k.ext([[-0.12, 0.0], [0.16, -0.006], [0.3, 0.012], [0.4, 0.02], [0.4, 0.044], [-0.12, 0.05]], 0.044, TAN, { b: 0.01 }); grip(k, 0.0, 0.002, 0.115, TAN); guard(k, -0.002, 0.056, 0.0); trigger(k, 0.022, 0.0);
      k.ext([[-0.12, 0.048], [-0.34, 0.052], [-0.36, 0.044], [-0.36, -0.062], [-0.34, -0.07], [-0.3, -0.055], [-0.23, 0.0], [-0.12, 0.002]], 0.04, TAN, { b: 0.009, hole: [[-0.16, 0.026], [-0.225, 0.018], [-0.3, -0.03], [-0.3, 0.028]] }); k.box(-0.235, 0.066, 0, 0.125, 0.022, 0.034, BLK); k.box(-0.367, -0.008, 0, 0.016, 0.115, 0.038, BLK);
      k.z(-0.125, 0.2, 0.06, 0.0165, DK, { seg: 14 }); k.z(0.2, 0.74, 0.06, 0.0128, MT, { r2: 0.0098 }); for (let a = 0; a < 6; a++) { const t = a / 6 * 6.283; k.box(0.42, 0.06 + Math.sin(t) * 0.0115, Math.cos(t) * 0.0115, 0.3, 0.004, 0.004, BLK, { sharp: 1 }); } k.z(0.74, 0.83, 0.06, 0.0165, BLK, { seg: 8 }); for (let i = 0; i < 3; i++) k.box(0.757 + i * 0.024, 0.06, 0, 0.011, 0.014, 0.036, 0x070707, { sharp: 1 });
      k.box(0.05, 0.062, 0.0165, 0.07, 0.016, 0.004, 0x0b0b0c); k.rail(-0.09, 0.17, 0.079);
      const u = 0.124; for (const f of [-0.035, 0.105]) { k.box(f, u - 0.03, 0, 0.022, 0.03, 0.022, BLK); k.z(f - 0.011, f + 0.011, u, 0.0205, BLK, { seg: 18 }); } k.z(-0.13, 0.19, u, 0.0165, DK, { seg: 20 }); k.z(0.19, 0.225, u, 0.0165, DK, { r2: 0.0285, seg: 22 }); k.z(0.225, 0.3, u, 0.0285, DK, { seg: 22, open: false }); k.z(-0.13, -0.15, u, 0.0165, DK, { r2: 0.022, seg: 20 }); k.z(-0.15, -0.2, u, 0.022, BLK, { seg: 20 }); k.y(0.035, u + 0.024, 0, 0.0125, 0.022, BLK, 14); k.x(0.035, u, 0.025, 0.0125, 0.022, BLK, 14); k.z(0.2995, 0.302, u, 0.0255, 0x27424e, { seg: 22 }); k.z(-0.2, -0.202, u, 0.0185, 0x1a2f3a, { seg: 20 });
      for (const s of [-1, 1]) k.ext([[0.36, 0.022], [0.375, 0.022], [0.55, 0.0], [0.555, -0.008], [0.54, -0.01], [0.36, 0.01]], 0.009, BLK, { b: 0.002, x: s * 0.02 });
      k.to('bolt').z(-0.12, -0.075, 0.062, 0.0125, ST); k.x(-0.082, 0.052, 0.03, 0.0052, 0.036, ST); k.push(new T.SphereGeometry(0.0105, 12, 10).translate(0.05, 0.045, 0.082), BLK); k.to('mag').ext([[0.06, 0.0], [0.13, -0.002], [0.128, -0.062], [0.064, -0.058]], 0.028, BLK, { b: 0.005 });
      return { muzzle: [0.84, 0.06], eject: [0.05, 0.062], sight: u, eye: 0.3, left: [0.3, 0.012, 0.026], mag: [0.095, -0.04], boltAct: true };
    },
    lmg(k) {
      k.ext([[-0.13, -0.004], [0.24, -0.004], [0.24, 0.075], [0.2, 0.09], [-0.11, 0.09], [-0.13, 0.07]], 0.05, DK, { b: 0.006 }); k.ext([[-0.06, 0.09], [0.13, 0.09], [0.12, 0.108], [-0.05, 0.108]], 0.052, MT, { b: 0.005 }); grip(k, -0.02, -0.002, 0.115); guard(k, -0.024, 0.036, -0.002); trigger(k, 0.0, -0.002);
      k.ext([[-0.13, 0.07], [-0.34, 0.066], [-0.36, 0.055], [-0.36, -0.055], [-0.33, -0.065], [-0.2, -0.01], [-0.13, -0.002]], 0.042, BLK, { b: 0.01 }); k.z(0.24, 0.42, 0.05, 0.027, BLK, { seg: 8 }); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.box(0.262 + i * 0.034, 0.054, s * 0.0255, 0.02, 0.013, 0.005, 0x070707);
      k.z(0.42, 0.68, 0.052, 0.0125, MT); k.z(0.3, 0.6, 0.02, 0.009, MT); k.z(0.68, 0.73, 0.052, 0.0135, BLK, { r2: 0.02 }); k.box(0.57, 0.036, 0, 0.026, 0.05, 0.028, DK); k.box(0.66, 0.085, 0, 0.012, 0.05, 0.006, BLK); k.torus(0.66, 0.112, 0, 0.011, 0.002, BLK);
      k.ext([[0.27, 0.085], [0.29, 0.085], [0.3, 0.125], [0.42, 0.13], [0.42, 0.142], [0.285, 0.137]], 0.013, BLK, { b: 0.004 }); for (const s of [-1, 1]) k.z(0.36, 0.6, 0.004, 0.0055, MT, { x: s * 0.024, seg: 8 }); k.rail(-0.05, 0.12, 0.112);
      const s = holo(k, 0.02, 0.118); for (let i = 0; i < 6; i++) { const t = i / 5; k.z(0.02, 0.066, 0.066 + Math.sin(t * 2.6) * 0.02 - t * 0.05, 0.0052, BR, { x: -0.03 - t * 0.028, seg: 8 }); k.box(0.045, 0.066 + Math.sin(t * 2.6) * 0.02 - t * 0.05, -0.03 - t * 0.028, 0.012, 0.012, 0.012, 0x222222, { sharp: 1 }); }
      k.box(0.05, 0.062, 0.0255, 0.08, 0.02, 0.003, 0x0b0b0c); k.to('bolt').box(0.05, 0.062, 0.0258, 0.05, 0.014, 0.004, ST); k.x(0.12, 0.055, 0.036, 0.006, 0.026, MT); k.to('mag').box(0.055, -0.066, -0.012, 0.11, 0.115, 0.085, OD); k.box(0.055, -0.012, -0.012, 0.114, 0.012, 0.088, DK); k.box(0.055, -0.07, -0.0555, 0.05, 0.03, 0.003, 0xd8c98a);
      return { muzzle: [0.735, 0.052], eject: [0.05, 0.05], sight: s, eye: 0.18, left: [0.33, 0.024, 0.028], mag: [0.055, -0.07] };
    },
    pistol(k) {
      k.ext([[-0.045, 0.028], [0.135, 0.028], [0.135, 0.012], [0.055, 0.008], [0.03, 0.0], [-0.03, 0.0], [-0.052, 0.018]], 0.027, BLK, { b: 0.004 }); grip(k, 0.006, 0.004, 0.108); guard(k, 0.002, 0.056, 0.011, 0.034); trigger(k, 0.026, 0.006); k.rail(0.075, 0.13, 0.009); k.box(-0.02, 0.018, 0.0145, 0.03, 0.006, 0.004, MT);
      k.z(0.12, 0.142, 0.045, 0.0068, ST); k.to('slide').ext([[-0.052, 0.029], [0.137, 0.029], [0.137, 0.052], [0.13, 0.06], [-0.05, 0.06], [-0.056, 0.05]], 0.0255, MT, { b: 0.003 }); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.box(-0.042 + i * 0.0065, 0.045, s * 0.0127, 0.0028, 0.024, 0.0015, BLK, { sharp: 1, tilt: 0.12 }); k.box(0.042, 0.055, 0.007, 0.036, 0.011, 0.013, 0x0b0b0c); k.box(0.128, 0.064, 0, 0.006, 0.008, 0.0036, BLK); k.push(new T.SphereGeometry(0.0013, 6, 5).translate(0, 0.0655, -0.1245), 0xffffff); for (const s of [-1, 1]) k.box(-0.046, 0.0645, s * 0.0058, 0.008, 0.009, 0.0062, BLK);
      k.to('mag').ext([[-0.045, -0.01], [-0.008, -0.01], [-0.022, -0.105], [-0.015, -0.117], [-0.071, -0.112], [-0.066, -0.098]], 0.021, DK, { b: 0.003 });
      return { muzzle: [0.145, 0.045], eject: [0.04, 0.056], sight: 0.0672, eye: 0.36, left: null, mag: [-0.05, -0.1], pistol: true };
    },
  };

  const cache = {};
  const model = (id) => {
    if (cache[id]) return cache[id]; const k = new Kit(), meta = BUILD[id](k), parts = {}; for (const p in k.parts) parts[p] = T.mergeGeometries(k.parts[p]);
    return (cache[id] = { parts, meta, optic: k.optic, whole: T.mergeGeometries([].concat(...Object.keys(k.parts).filter((p) => !(meta.shells && p === 'mag')).map((p) => k.parts[p]))) });
  };
  G.gunModel = model;
  let worldMat; // shared by dropped weapons; soldiers get their own instance for lighting
  G.gunMat = () => G.makeMat('dyn', 'gun', { metal: 0.5, rough: 0.62, bump: 0.35 });
  G.worldGun = (id, mat) => { const m = new T.Mesh(model(id).whole, mat || (worldMat = worldMat || G.gunMat())); m.castShadow = true; return m; };

  /* ---------- gloved hands ---------- */
  const seg = (a, b, r) => { const v = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = v.length(), g = new T.CapsuleGeometry(r, l, 4, 9); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return g; };
  // Right hand closed around a vertical bar at the origin; palm towards +Z/+X.
  const hand = (R, trig) => {
    const GL = 0x2b2d2c, PAD = 0x4a4c44, parts = [], q = R - 0.016, chain = (pts, r) => { for (let i = 0; i < pts.length - 1; i++) parts.push(paint(seg(pts[i], pts[i + 1], r * (1 - i * 0.05)), GL, 3)); };
    for (let i = 0; i < 4; i++) { const y = 0.031 - i * 0.0205, r = 0.0103 - (i === 3 ? 0.0012 : 0); if (i === 0 && trig) { chain([[0.03 + q, y + 0.004, 0.022], [0.03 + q, y + 0.008, -0.026], [0.02, y + 0.006, -0.055], [0.004, y + 0.002, -0.062]], r); continue; } chain([[0.031 + q, y, 0.024 + q], [0.034 + q, y, -0.016 - q * 0.4], [0.017 + q * 0.6, y - 0.001, -0.037 - q], [-0.015 - q * 0.4, y - 0.002, -0.036 - q], [-0.03 - q, y - 0.002, -0.016 - q * 0.4]], r); parts.push(paint(new T.RoundedBoxGeometry(0.009, 0.017, 0.021, 2, 0.004).translate(0.043 + q, y, 0.013), PAD, 3)); }
    if (trig || R > 0.03 && R < 0.0321) chain([[0.012, 0.03, 0.05 + q], [-0.018 - q * 0.5, 0.047, 0.032 + q * 0.6], [-0.03 - q, 0.044, 0.0], [-0.027 - q, 0.042, -0.02]], 0.0125); else chain([[0.004, 0.026, 0.046 + q], [-0.02 - q * 0.75, 0.036, 0.026 + q * 0.7], [-0.027 - q * 0.9, 0.05, 0.004], [-0.024 - q * 0.9, 0.062, -0.012]], 0.0115);
    parts.push(paint(new T.RoundedBoxGeometry(0.036, 0.086, 0.05, 3, 0.015).rotateY(-0.5).translate(0.022 + q * 0.8, 0.001, 0.036 + q), GL, 3)); parts.push(paint(new T.RoundedBoxGeometry(0.008, 0.056, 0.032, 2, 0.004).rotateY(-0.42).translate(0.043 + q, 0.004, 0.043 + q), PAD, 3));
    return parts;
  };
  const limb = (pts, color) => { // tapered sleeve along a polyline [x,y,z,r]
    const out = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], v = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = v.length(), g = new T.CylinderGeometry(b[3], a[3], l, 14, 1, true); { const u = g.attributes.uv.array; for (let k = 0; k < u.length; k += 2) { u[k] *= 1.6; u[k + 1] = (u[k + 1] * l + i * 0.021) * 5; } } g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); out.push(paint(g, color)); } return out;
  };
  const fold = (pts) => { const o = []; for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 4; k++) { const t = k / 4, a = pts[i], b = pts[i + 1], j = (k & 1 ? 0.0035 : -0.001) + Math.sin(i * 7 + k * 3) * 0.0015; o.push([0, 1, 2, 3].map((q) => a[q] + (b[q] - a[q]) * t + (q === 3 ? j : 0))); } o.push(pts[pts.length - 1]); return o; };

  // First-person rig for a weapon. Returns {root, gun, mag, bolt, left, right, ...}
  G.viewRig = (id) => {
    const m = model(id), root = new T.Group(), gm = G.gunMat(), glove = G.makeMat('dyn', 'fabric', { rough: 0.9, bump: 0.7 }), cloth = G.makeMat('dyn', 'camoA', { rough: 1, bump: 0.9 }), mats = [gm, glove, cloth], rig = { id, root, mats, meta: m.meta, meshes: {} };
    for (const p in m.parts) { const q = new T.Mesh(m.parts[p], gm); root.add(q); rig.meshes[p] = q; } if (m.meta.shells) rig.meshes.mag.visible = false;
    if (m.optic) { const o = m.optic; const lens = new T.Mesh(new T.PlaneGeometry(o.w, o.h), new T.MeshBasicMaterial({ color: 0x6fb3c8, transparent: true, opacity: 0.07, depthWrite: false })); lens.position.set(0, o.u, -o.f); root.add(lens);
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), rg = g.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, '#fff'); rg.addColorStop(0.25, '#fff'); rg.addColorStop(0.4, 'rgba(255,255,255,.3)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.fillRect(0, 0, 64, 64); const dot = new T.Mesh(new T.PlaneGeometry(0.0046, 0.0046), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), color: new T.Color(7, 0.5, 0.25), transparent: true, blending: T.AdditiveBlending, depthWrite: false })); dot.position.set(0, o.u, -o.f + 0.001); dot.renderOrder = 3; root.add(dot); rig.dot = dot; }
    const arm = (parts, sleeve) => { const g = new T.Group(); g.add(new T.Mesh(T.mergeGeometries(parts), glove), new T.Mesh(T.mergeGeometries(limb(fold(sleeve), 0xffffff)), cloth)); return g; };
    { const p = hand(0.0175, true).map((g) => g.rotateX(0.24)); for (const g of limb([[0.034, -0.012, 0.062, 0.03], [0.05, -0.04, 0.1, 0.029]], 0x232524)) p.push(g); const a = arm(p, [[0.046, -0.034, 0.092, 0.034], [0.09, -0.1, 0.2, 0.043], [0.15, -0.22, 0.36, 0.056]]); a.position.set(0, -0.058 + (m.meta.pistol ? 0.004 : 0), 0.036); if (id === 'shotgun') a.position.z = 0.07; if (id === 'lmg') a.position.z = 0.055; root.add(a); rig.right = a; }
    { const mir = (g) => { g.scale(-1, 1, 1); const pos = g.attributes; for (const k of ['position', 'normal', 'color', 'uv']) { const s = pos[k].itemSize, ar = pos[k].array; for (let i = 0; i < ar.length; i += s * 3) for (let c = 0; c < s; c++) { const t = ar[i + c]; ar[i + c] = ar[i + s + c]; ar[i + s + c] = t; } } return g; };
      const lf = m.meta.left, inner = new T.Group(), vertical = m.meta.pistol || (lf && lf[3]), p = hand(vertical ? (m.meta.pistol ? 0.032 : 0.017) : lf[2], false).map(mir);
      const sleeveV = [[-0.046, -0.034, 0.088, 0.033], [-0.11, -0.12, 0.18, 0.043], [-0.2, -0.25, 0.32, 0.056]], cuffV = [[-0.032, -0.012, 0.058, 0.03], [-0.05, -0.04, 0.098, 0.029]];
      const sleeveH = [[-0.05, 0.078, 0.076, 0.033], [-0.07, 0.17, 0.13, 0.043], [-0.1, 0.36, 0.23, 0.056]].map((v) => [v[0], -v[1], v[2], v[3]]), cuffH = [[-0.034, -0.04, 0.062, 0.03], [-0.052, -0.084, 0.08, 0.029]];
      const S = vertical ? sleeveV : sleeveH; for (const g of limb(vertical ? cuffV : cuffH, 0x232524)) p.push(g); p.push(paint(new T.RoundedBoxGeometry(0.018, 0.036, 0.036, 2, 0.004).translate(vertical ? -0.078 : -0.09, vertical ? -0.05 : -0.09, vertical ? 0.112 : 0.09), 0x15171a, 3)); // watch
      const a = arm(p, S); if (!vertical) { a.applyMatrix4(new T.Matrix4().makeBasis(new T.Vector3(-1, 0, 0), new T.Vector3(0, 0, -1), new T.Vector3(0, -1, 0))); } inner.add(a); const h = new T.Group(); h.add(inner); if (m.meta.pistol) h.position.set(-0.004, -0.066, 0.03); else h.position.set(0, lf[1], -lf[0]); if (m.meta.pistol) inner.rotation.x = 0.24; root.add(h); rig.left = h; rig.leftHome = h.position.clone(); }
    root.traverse((o) => { o.frustumCulled = false; }); return rig;
  };

  // Thrown items and knife
  G.fragModel = () => { const k = new Kit(); k.push(new T.SphereGeometry(0.036, 14, 12).scale(1, 1.18, 1), OD); for (let i = -2; i < 3; i++) k.torus(0, i * 0.013, 0, 0.0365 * Math.cos(i * 0.36), 0.0016, 0x363a28, 'y'); k.y(0, 0.047, 0, 0.012, 0.02, MT); k.box(0.018, 0.034, 0, 0.007, 0.05, 0.012, ST, { tilt: -0.25 }); k.torus(-0.02, 0.05, 0, 0.011, 0.0015, ST); return new T.Mesh(T.mergeGeometries(k.parts.body), G.gunMat()); };
  G.flashModel = () => { const k = new Kit(); k.y(0, 0, 0, 0.022, 0.1, 0x9da3a6, 14); for (const u of [-0.045, 0.045]) k.y(0, u, 0, 0.0245, 0.012, DK, 6); k.y(0, 0.06, 0, 0.011, 0.02, MT); k.y(0, 0.0, 0, 0.0224, 0.02, 0x2f6fa8, 14); k.box(0.018, 0.045, 0, 0.007, 0.05, 0.012, ST, { tilt: -0.2 }); return new T.Mesh(T.mergeGeometries(k.parts.body), G.gunMat()); };
  G.knifeModel = () => { const k = new Kit(); k.ext([[0.0, 0.012], [0.13, 0.01], [0.17, -0.004], [0.12, -0.014], [0.0, -0.014]], 0.004, 0xb9bdc0, { b: 0.0018 }); k.box(-0.004, 0, 0, 0.01, 0.045, 0.014, BLK); k.ext([[-0.12, 0.014], [-0.008, 0.013], [-0.008, -0.014], [-0.12, -0.018]], 0.022, BLK, { b: 0.006 }); return new T.Mesh(T.mergeGeometries(k.parts.body), G.gunMat()); };
})();
