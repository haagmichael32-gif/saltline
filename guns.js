// guns.js - weapon statistics and procedural weapon / hand models.
// Model space: barrel along -Z, up +Y, origin at the pistol grip. Profiles use (forward, up).
(function () {
  const G = globalThis.G, T = globalThis.THREE;

  G.WEAPONS = {
    ar: { name: 'KV-4 WARDEN', cls: 'ASSAULT RIFLE', dmg: [32, 23], range: [24, 48], head: 1.5, rpm: 720, auto: true, mag: 30, reserve: 180, reload: 2.0, reloadE: 2.5, ads: 0.21, hip: 2.5, adsSpread: 0.1, zoom: 1.32, mob: 0.95, fov: 50, bars: [72, 74, 76, 70], blurb: 'Balanced 5.56 carbine. Reliable at every range.', ai: { burst: [3, 7], pause: [0.25, 0.7], ideal: 17 } },
    smg: { name: 'VESPER-9', cls: 'SUBMACHINE GUN', dmg: [29, 16], range: [12, 26], head: 1.4, rpm: 920, auto: true, mag: 32, reserve: 224, reload: 1.7, reloadE: 2.1, ads: 0.16, hip: 1.9, adsSpread: 0.25, zoom: 1.22, mob: 1.02, fov: 52, bars: [57, 92, 44, 94], blurb: 'Blistering rate of fire. Own the interiors.', ai: { burst: [5, 12], pause: [0.2, 0.5], ideal: 9 } },
    shotgun: { name: 'BULWARK 12', cls: 'SHOTGUN', dmg: [18, 5], pellets: 8, range: [8, 19], head: 1.2, rpm: 85, auto: false, mag: 7, reserve: 42, reload: 0.45, shells: true, ads: 0.2, hip: 3.3, adsSpread: 2.2, zoom: 1.15, mob: 0.97, fov: 54, bars: [98, 28, 18, 82], blurb: 'Pump-action breacher. One blast up close.', ai: { burst: [1, 1], pause: [0.1, 0.3], ideal: 5 } },
    sniper: { name: 'LONGBOW .338', cls: 'SNIPER RIFLE', dmg: [108, 102], range: [50, 90], head: 2, rpm: 50, auto: false, mag: 5, reserve: 35, reload: 2.5, reloadE: 3.0, ads: 0.34, hip: 5.5, adsSpread: 0, zoom: 4.6, scope: true, mob: 0.9, fov: 50, bars: [96, 16, 100, 48], blurb: 'Bolt-action. One hit to the chest or head.', ai: { burst: [1, 1], pause: [0.5, 1.2], ideal: 32 } },
    lmg: { name: 'ANVIL 240', cls: 'LIGHT MACHINE GUN', dmg: [33, 27], range: [30, 55], head: 1.4, rpm: 620, auto: true, mag: 100, reserve: 200, reload: 3.6, reloadE: 4.1, ads: 0.36, hip: 3.4, adsSpread: 0.16, zoom: 1.3, mob: 0.86, fov: 50, bars: [74, 62, 78, 34], blurb: 'Belt-fed suppression. Slow to handle, hard to stop.', ai: { burst: [8, 18], pause: [0.3, 0.8], ideal: 20 } },
    pistol: { name: 'P-19 SABLE', cls: 'SIDEARM', dmg: [38, 25], range: [12, 28], head: 1.5, rpm: 380, auto: false, mag: 15, reserve: 75, reload: 1.4, reloadE: 1.7, ads: 0.13, hip: 1.9, adsSpread: 0.2, zoom: 1.16, mob: 1.06, fov: 52, bars: [51, 42, 38, 100], blurb: 'Fast-draw 9mm sidearm.', ai: { burst: [1, 3], pause: [0.2, 0.5], ideal: 10 } },
  };
  for (const k in G.WEAPONS) G.WEAPONS[k].id = k;
  // How long a whole reload takes with `left` rounds still in the gun. The AI soldiers use it, so they reload as fast as people do.
  // The moments of a reload, as parts of its whole time. The hands move by these numbers in player.js and soldier.js, and the sounds follow them. OUT and IN count from DRY when the magazine is empty (time is left for the bolt), else from LEFT.
  G.RELOAD = { OUT: 0.19, IN: 0.605, DRY: 0.86, LEFT: 1.02, BACK: 0.8, SHUT: 0.835, BACK_LMG: 0.79, SHUT_LMG: 0.84, SHELL: 0.55, PUMP: [['back', 0.15], ['bolt', 0.36]] }; // PUMP: seconds after the last shell
  G.SHELL_START = 0.28; // the first shell also takes the time to turn the gun over
  G.reloadTime = (w, left) => (w.shells ? G.SHELL_START + w.reload * (w.mag - left) : left > 0 ? w.reload : w.reloadE);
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
  const BLK = 0x1a1b1d, DK = 0x26282b, MT = 0x3a3d41, ST = 0x8d9195, TAN = 0x9a8058, OD = 0x4d5238, BR = 0xc49a4a, WD = 0x7a5634;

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
      k.to('bolt').z(-0.12, -0.075, 0.062, 0.0125, ST); k.x(-0.082, 0.052, 0.03, 0.0052, 0.036, ST); k.push(new T.SphereGeometry(0.0105, 12, 10).translate(0.05, 0.045, 0.082), BLK); k.to('mag').ext([[0.06, 0.0], [0.13, -0.002], [0.128, -0.062], [0.064, -0.058]], 0.028, BLK, { b: 0.005 });
      return { muzzle: [0.84, 0.06], eject: [0.05, 0.062], sight: u, eye: 0.3, left: [0.3, 0.012, 0.026], mag: [0.095, -0.04], boltAct: true };
    },
    lmg(k) {
      k.ext([[-0.13, -0.004], [0.24, -0.004], [0.24, 0.075], [0.2, 0.09], [-0.11, 0.09], [-0.13, 0.07]], 0.05, DK, { b: 0.006 }); k.ext([[-0.06, 0.09], [0.13, 0.09], [0.12, 0.108], [-0.05, 0.108]], 0.052, MT, { b: 0.005 }); grip(k, -0.02, -0.002, 0.115); guard(k, -0.024, 0.036, -0.002); trigger(k, 0.0, -0.002);
      k.ext([[-0.13, 0.07], [-0.34, 0.066], [-0.36, 0.055], [-0.36, -0.055], [-0.33, -0.065], [-0.2, -0.01], [-0.13, -0.002]], 0.042, BLK, { b: 0.01 }); k.z(0.24, 0.42, 0.05, 0.027, BLK, { seg: 8 }); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.box(0.262 + i * 0.034, 0.054, s * 0.0255, 0.02, 0.013, 0.005, 0x070707);
      k.z(0.42, 0.68, 0.052, 0.0125, MT); k.z(0.3, 0.6, 0.02, 0.009, MT); k.z(0.68, 0.73, 0.052, 0.0135, BLK, { r2: 0.02 }); k.box(0.57, 0.036, 0, 0.026, 0.05, 0.028, DK); k.box(0.66, 0.085, 0, 0.012, 0.05, 0.006, BLK); k.torus(0.66, 0.112, 0, 0.011, 0.002, BLK);
      k.ext([[0.27, 0.085], [0.29, 0.085], [0.3, 0.125], [0.42, 0.13], [0.42, 0.142], [0.285, 0.137]], 0.013, BLK, { b: 0.004 }); k.rail(-0.05, 0.12, 0.112);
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
    if (cache[id]) return cache[id]; const k = new Kit(), meta = BUILD[id](k), parts = {}; meta.id = id;
    const kit = G.models && G.models.get('gun_' + id); if (kit) { for (const p in kit.geo) if (!p.startsWith('far')) parts[p] = kit.geo[p]; Object.assign(meta, kit.extras.meta); return (cache[id] = { parts, meta, optic: kit.extras.optic || null, whole: kit.geo.far, glow: kit.geo.farglow || null, mag: kit.geo.farmag || null, spin: kit.geo.farspin || null, kit }); } // the model made in Blender
    for (const p in k.parts) parts[p] = T.mergeGeometries(k.parts[p]);
    return (cache[id] = { parts, meta, optic: k.optic, spin: parts.spin || null, whole: T.mergeGeometries([].concat(...Object.keys(k.parts).filter((p) => p !== 'glow' && p !== 'spin' && !(meta.shells && p === 'mag')).map((p) => k.parts[p]))) }); // parts named glow light up by themselves
  };
  G.gunModel = model;
  let worldMat, glowMat; // shared by dropped weapons; soldiers get their own instance for lighting
  G.gunMat = (id, o) => { const kit = id && model(id).kit; return kit ? G.models.mat(kit.mats[0], o) : G.makeMat('dyn', 'gun', { metal: 0.5, rough: 0.62, bump: 0.35, ...o }); };
  const TONE = { stark: [2.4, 2.8, 3.6], zapotron: [2.2, 2.8, 3.2] }; // how bright the lit parts of the two energy guns are
  const own = {}; // one material for all dropped guns of a kind
  G.worldGun = (id, mat) => { const M = model(id), m = new T.Mesh(M.whole, mat || (M.kit ? own[id] = own[id] || G.gunMat(id) : worldMat = worldMat || G.gunMat())), gl = M.kit ? M.glow : M.parts.glow; m.castShadow = true; if (M.mag) { const q = (m.userData.mag = new T.Mesh(M.mag, m.material)); q.castShadow = true; m.add(q); } if (M.spin) { const q = (m.userData.spin = new T.Mesh(M.spin, m.material)); q.castShadow = true; m.add(q); } if (gl) m.add(new T.Mesh(gl, M.kit ? own[id + '*'] = own[id + '*'] || G.glowMat(id) : (glowMat = glowMat || G.glowMat()))); return m; };
  G.glowMat = (id) => { const kit = id && model(id).kit; const m = kit ? new T.MeshBasicMaterial({ map: kit.mats[0].map, color: new T.Color(...TONE[id]) }) : new T.MeshBasicMaterial({ vertexColors: true }); m.userData.tone = kit ? TONE[id] : [1, 1, 1]; return m; };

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

  /* ---------- fitted hands: every weapon except the Vesper (left hands of the long guns: see LEFT) ----------
     Each pose lists joints in millimetres, [right, up, forward] from the pistol grip: 4 joints for the index, middle, ring and little finger,
     4 for the thumb, then the knuckle line, the heel of the palm and the wrist, and last two directions: the back of the hand and the forearm.
     They were worked out by closing each finger on the model until it touched, so a change to a gun's shape needs its hands fitted again.
     L and R hold the gun, mag is the left hand on the magazine (or shell), rack the left hand on the slide or bolt release, bolt the right hand on the bolt handle; knob is where that handle sits, in metres. */
  const V3 = (x, y, z) => new T.Vector3(x, y, z);
  const FR = [0.0102, 0.0103, 0.01, 0.0091], FL = [[0.038, 0.024, 0.02], [0.041, 0.027, 0.021], [0.039, 0.025, 0.02], [0.031, 0.02, 0.018]], TR = [0.0135, 0.0122, 0.0112], TAPER = [1, 0.96, 0.88];
  const HOLD = {
    ar: {
      R: [47.3, -23.9, -4.9, 35.7, -24.2, 31.1, 13.1, -18.9, 37.2, -6.7, -18.3, 36.8, 47.3, -44, -8.8, 13.8, -48.5, 14.4, -13.2, -48.4, 14, -29.5, -45.9, 1, 47.3, -64.2, -12.6, 14.1, -68, 7.5, -10.8, -68.3, 9, -27.1, -66.1, -2.5, 47.3, -84.3, -16.5, 19.6, -86.9, -2.8, 1.6, -88.6, 5.8, -14.8, -87.2, -1.5, 30.4, -21.6, -52.4, 5.2, -22.9, -83.2, -24.8, -24.7, -64, -28.1, -17.7, -40.2, 47.3, -54.1, -10.7, 26.3, -43.1, -68, 33.2, -40, -84, .941, .064, -.333, .361, -.401, -.842],
    },
    shotgun: {
      R: [56.8, -24.2, -59.9, 38.5, -22.2, -25.8, 26.9, -19.4, -4.3, 15.7, -16.4, 12.4, 56.8, -44.3, -64, 21.2, -48.4, -44, -4.6, -49.9, -36.3, -22.9, -47.9, -46.4, 56.8, -64.4, -68.1, 22.2, -68, -50.5, -1.1, -69.8, -41.6, -19.1, -68.1, -50.1, 56.8, -84.5, -72.2, 27.8, -86.7, -61.4, 11.4, -89, -50.1, -6.3, -88.4, -53.2, 39.9, -21.5, -107.4, 19.7, -40, -133.2, -11.6, -33.8, -135.1, -27.4, -38.2, -116.1, 56.8, -54.4, -66.1, 35.8, -42.8, -123.2, 42.7, -39.5, -139.2, .941, .067, -.332, .361, -.401, -.842],
    },
    sniper: {
      R: [48.2, -23.8, -9.2, 20.3, -23.9, 16.3, 22.5, -18.4, 39.5, -3.2, -18.4, 41.1, 48.2, -44, -13.1, 13.6, -48.1, 8.4, -13.4, -48.1, 8.4, -29.4, -45.5, -5, 48.2, -64.1, -17, 14.2, -67.7, 1.7, -10.7, -68.1, 3.7, -26.6, -65.8, -8.2, 48.2, -84.2, -20.8, 20.1, -86.7, -8, 3, -88.6, 2.1, -13.2, -87.2, -5.6, 31.3, -21.6, -56.7, 7.5, -22.7, -87.2, -23.1, -25.2, -71.2, -29.1, -29.7, -47.6, 48.2, -54, -15, 27.2, -43, -72.3, 34.1, -39.9, -88.3, .941, .064, -.333, .361, -.401, -.842],
      bolt: [88.8, 36.6, -92.8, 62.3, 39.8, -65.8, 40.7, 41.4, -55.5, 31.3, 43.2, -37.9, 88.3, 16.2, -90.9, 48.8, 16.3, -102, 38.9, 18.8, -77, 32.4, 20.8, -57.2, 87.7, -4.2, -89.1, 49, -3.6, -93.6, 39.1, -1.2, -70.8, 38.3, 0.7, -50.9, 87.2, -24.6, -87.2, 56.9, -24.4, -94, 38.2, -23.2, -87, 37.5, -21.6, -69.1, 101.4, 31.7, -134.7, 79.4, 58.4, -121.6, 72.1, 57.9, -91.5, 50.3, 68.3, -84.8, 88, 6, -90, 105.7, 0.1, -149.1, 120.9, -1.2, -158.1, .958, 0, .287, .361, -.401, -.842],
      knob: [0.05, 0.045, 0.082],
    },
    lmg: {
      R: [42, -32.4, -46.3, 43.2, -16.1, -12.4, 20.1, -21.1, -10.3, -0.1, -20, -8.6, 42, -52.5, -50.2, 19.7, -59, -16.4, 42.9, -61.6, -2.8, 39.9, -65.6, 17.6, 42, -72.7, -54.1, 19.4, -78.7, -22.8, 36.9, -82, -5.2, 44.2, -85.6, 13.1, 42, -92.8, -57.9, 23.1, -97.4, -33.8, 12, -100.6, -17.5, 27.3, -102.3, -8.3, 25.1, -30.1, -93.8, -10.2, -29.9, -105.1, -28, -28.7, -79.9, -27.2, -24.5, -55.1, 42, -62.6, -52.1, 21, -51.6, -109.4, 27.9, -48.5, -125.4, .941, .064, -.333, .361, -.401, -.842],
    },
    pistol: {
      L: [-54.1, -33.8, 2, -28.8, -39.8, 29.8, -6.4, -41.5, 38.1, 13.1, -40.6, 33.8, -54.1, -53.9, -2.3, -24.3, -59.8, 25.3, 0.9, -61.8, 34.8, 19.7, -59.8, 25.6, -54.1, -73.9, -6.5, -22.3, -78.6, 15.5, -1.1, -81.4, 28.5, 17.3, -79.8, 20.9, -54.1, -94, -10.8, -23.3, -94.7, -7.3, -22.6, -98.9, 12.3, -5, -99.7, 15.9, -49.7, -35.2, -43.1, -39.5, -16.3, -13, -35.8, -14.6, 17.6, -25.1, 1.1, 33.9, -54.1, -63.9, -4.4, -47.9, -51.1, -64.7, -58.6, -48.1, -78.6, -.995, .021, -.097, -.514, -.432, -.741],
      R: [48.2, -18.9, -2.6, 20, -22.8, 22.3, 21.7, -8.3, 41.2, 1.7, -8.3, 41.3, 48.2, -38.9, -6.9, 13.5, -43.4, 14.4, -13.5, -43.4, 14.4, -29.4, -40.6, 0.9, 48.2, -59, -11.1, 14.1, -62.9, 7.3, -10.8, -63.3, 9.5, -26.5, -60.8, -2.7, 48.2, -79, -15.4, 20.2, -81.8, -2.4, 3.2, -84, 7.8, -13, -82.3, 0.1, 31.3, -15.7, -50, 8.5, -1.9, -77.7, -21.1, -0.2, -61.6, -26, 16.6, -43.8, 48.2, -48.9, -9, 27.2, -36.8, -66.1, 34.1, -33.4, -82, .941, .071, -.331, .361, -.401, -.842],
      mag: [-13.4, -133.5, -17.7, 21.9, -126.4, -5.5, 23, -102.6, -8.3, 41.6, -98.7, -1.9, -6.3, -136.1, -36.7, 29.4, -119.3, -25.7, 47.5, -99.6, -21.6, 67.2, -99.5, -14.3, 0.8, -138.7, -55.8, 27.9, -111.3, -49.4, 45.7, -94.3, -45.1, 64.4, -92.7, -38.3, 7.9, -141.3, -74.8, 19.9, -112.7, -74.3, 11.7, -95.3, -79.7, -4.8, -99.8, -85.3, -50.7, -132.3, -43.4, -31.8, -102.7, -31.7, -25.5, -118.4, -5.8, -13.3, -101.2, 7.5, -2.7, -137.4, -46.3, -60.6, -133.8, -68.4, -73.9, -144.9, -71.8, -.099, -.99, .099, -.594, -.594, -.542],
      rack: [-13.1, 83.8, -42.1, 23, 73.9, -35.1, 23.7, 50, -36.2, 22.6, 30.1, -37.5, -17.2, 82.7, -22, 22.7, 77.6, -14, 24, 50.6, -15.1, 22.7, 29.7, -16.5, -21.4, 81.7, -2, 15.6, 71.5, 5.2, 34.5, 55.5, 8.3, 26.1, 37.5, 5.6, -25.6, 80.6, 18.1, 3.6, 71.8, 23.7, 23.2, 70.5, 27.7, 26.5, 52.8, 27.4, -57, 72.8, -40.8, -47.1, 44, -61.6, -26.1, 43.1, -38.9, -24.9, 50.3, -15.1, -19.3, 82.2, -12, -78.1, 67.5, -25, -93.4, 76.1, -27.7, -.243, .97, 0, -.57, -.456, -.684],
    },
  };
  /* ---------- left hands of the long guns ----------
     These are described by joint angles, so a joint can only bend the way a real one does. In gun space [right, up, forward]:
     k middle of the knuckle line in mm, d where the fingers point, n where the palm faces, arm from the wrist down to the elbow, all as directions;
     f the bend at the three joints of the index, middle, ring and little finger in degrees; t the thumb: how far it stands off the fingers,
     how far it is raised towards the palm side, the bend at its two joints, and which way they fold (0 across the palm, 90 up). */
  const TL = [0.037, 0.031, 0.025], OPEN_F = [4, 8, 6, 5, 9, 7, 6, 10, 8, 8, 12, 9], OPEN_T = [66, 8, 6, 8, 0], RAD = Math.PI / 180;
  const jointed = (k, d, n, c, h, arm, right) => {
    const s = right ? d.clone().cross(n) : n.clone().cross(d), at = (o, v, l) => o.clone().addScaledVector(v, l), f = [], t = [k.clone().addScaledVector(d, -0.044).addScaledVector(s, 0.022)];
    for (let i = 0; i < 4; i++) { let a = 0, q = at(k, s, (1.5 - i) * 0.0205); const p = [q]; for (let j = 0; j < 3; j++) { a += c[i * 3 + j] * RAD; p.push((q = at(at(q, d, Math.cos(a) * FL[i][j]), n, Math.sin(a) * FL[i][j]))); } f.push(p); }
    const [az, el, b1, b2, tw] = h.map((v) => v * RAD), v0 = d.clone().multiplyScalar(Math.cos(az)).addScaledVector(s, Math.sin(az)).multiplyScalar(Math.cos(el)).addScaledVector(n, Math.sin(el)), w = s.clone().multiplyScalar(-Math.cos(tw)).addScaledVector(n, Math.sin(tw)); w.addScaledVector(v0, -w.dot(v0)).normalize();
    [0, b1, b1 + b2].forEach((b, j) => t.push(at(at(t[j], v0, Math.cos(b) * TL[j]), w, Math.sin(b) * TL[j])));
    const away = n.clone().negate(), p1 = at(k, d, -0.062); return { f, t, p0: k, p1, away, wrist: at(at(p1, d, -0.013), away, 0.012), arm, k, d, n, c, h };
  };
  const LEFT = {
    ar: {
      L: { k: [4.3, 9.9, 232], d: [0.821, 0.1154, 0.5592], n: [-0.1392, 0.9903, 0], arm: [-0.72, -0.407, -0.562], f: [-1, 24, 14.4, 7.6, 53.8, 32.3, 26.5, 52.7, 31.6, 43.4, 39.7, 23.8], t: [59, 23.2, 17, 11.8, 4.6] },
      mag: { k: [-29.1, -150, 148], d: [0, 0.3489, 0.9371], n: [1, 0, 0], arm: [-0.422, -0.422, -0.803], f: [25.1, 77.4, 46.4, 25.8, 84, 50.4, 19, 76.1, 45.7, 37.6, 63.2, 37.9], t: [51.2, 2.3, 10.5, 9, 3.3] },
      rack: { k: [-32.5, 45, 95], d: [0, 0.4229, 0.9062], n: [1, 0, 0], arm: [-0.449, -0.419, -0.789], f: [6.5, 27.5, 16.5, 3.3, 7.7, 4.6, -6, 5, 3, -6, 6, 3.6], t: [67, -8.2, 17, 10.3, 21] },
    },
    shotgun: {
      L: { k: [0.1, -21.1, 350], d: [0.827, 0.0578, 0.5592], n: [-0.0698, 0.9976, 0], arm: [-0.72, -0.407, -0.562], f: [4, 35.6, 21.4, 12.1, 52.1, 31.3, 29, 54, 32.4, 46.5, 39.5, 23.7], t: [54.1, 18.5, 17, 19, 25.2] },
      mag: { k: [25.7, -147.8, 42.4], d: [0.7363, -0.0333, 0.6759], n: [0.0452, 0.999, 0], arm: [-0.673, -0.405, -0.618], f: [70.3, 66, 39.6, 65.2, 71.4, 42.8, 65.9, 62.5, 37.5, 65.9, 56.2, 33.7], t: [58.9, 42.9, 24.6, 33, 28.3] },
    },
    sniper: {
      L: { k: [1.2, -18.2, 290], d: [0.827, 0.0578, 0.5592], n: [-0.0698, 0.9976, 0], arm: [-0.72, -0.407, -0.562], f: [7.7, 35, 21, 16.5, 49.4, 29.6, 30.2, 46.4, 27.8, 49.6, 31.9, 19.1], t: [53.1, 21.9, 7, 13, 7.8] },
      mag: { k: [11.4, -81.1, 100], d: [0.8639, 0.0604, 0.5], n: [-0.0698, 0.9976, 0], arm: [-0.696, -0.469, -0.544], f: [16.5, 67.2, 40.3, 24.6, 64.4, 38.6, 36.5, 62.8, 37.7, 83.4, 1.2, 0.7], t: [41.6, 31, 12.7, 17.8, 19.5] },
    },
    lmg: {
      L: { k: [0.3, -4.5, 303], d: [0.9249, 0.0647, 0.3746], n: [-0.0698, 0.9976, 0], arm: [-0.739, -0.407, -0.537], f: [16.4, 37.3, 22.4, 24.6, 40.4, 24.2, 38.4, 31.2, 18.7, 49, 18, 10.8], t: [60.9, 42.9, 7.1, 8.7, 2.4] },
      mag: { k: [-22.7, -140.1, 50], d: [0.9487, 0.0663, 0.309], n: [-0.0698, 0.9976, 0], arm: [-0.739, -0.407, -0.537], f: [-6, 19.2, 11.5, -6, 27.1, 16.3, -6, 32.5, 19.5, -6, 31.2, 18.7], t: [71.5, 41.5, 13.2, 11.5, -25] },
      rack: { k: [10.5, 135.2, 172], d: [0.9352, -0.0935, 0.3416], n: [-0.0995, -0.995, 0], arm: [-0.721, -0.421, -0.551], f: [44.6, 41.4, 24.8, 35.9, 46.7, 28, 40.3, 32.4, 19.4, 24.6, 35.4, 21.2], t: [56.6, 1, 16.1, 19, 45], via: [-190, 20, 190] },
    },
  };
  const pose = (a) => { const v = []; for (let i = 0; i < 25; i++) { const k = i < 23 ? 0.001 : 1; v.push(V3(a[i * 3] * k, a[i * 3 + 1] * k, -a[i * 3 + 2] * k)); } return { f: [0, 4, 8, 12].map((i) => v.slice(i, i + 4)), t: v.slice(16, 20), p0: v[20], p1: v[21], wrist: v[22], away: v[23].normalize(), arm: v[24].normalize() }; };
  G.movePose = (p, m) => { if (p.kit) return G.hands.move(p, m); const v = (q) => q.clone().applyMatrix4(m), d = (q) => q.clone().transformDirection(m); if (p.c) return jointed(v(p.k), d(p.d), d(p.n), p.c, p.h, d(p.arm)); return { f: p.f.map((c) => c.map(v)), t: p.t.map(v), p0: v(p.p0), p1: v(p.p1), away: d(p.away), wrist: v(p.wrist), arm: p.arm }; };
  const blend = (a, b, k, via) => { const o = via ? via.clone().multiplyScalar(Math.sin(k * 3.1416)) : V3(0, 0, 0), l = (p, q) => p.clone().lerp(q, k), m = (p, q) => l(p, q).add(o); if (a.c && b.c) return joined(a, b, k, o); return { f: a.f.map((c, i) => c.map((p, j) => m(p, b.f[i][j]))), t: a.t.map((p, j) => m(p, b.t[j])), p0: m(a.p0, b.p0), p1: m(a.p1, b.p1), wrist: m(a.wrist, b.wrist), away: l(a.away, b.away).normalize(), arm: l(a.arm, b.arm).normalize() }; };
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), frame = (p) => new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(p.d, p.n, p.d.clone().cross(p.n)));
  const joined = (a, b, k, o) => { const q = frame(a).slerp(frame(b), k); return jointed(a.k.clone().lerp(b.k, k).add(o), V3(1, 0, 0).applyQuaternion(q), V3(0, 1, 0).applyQuaternion(q), mix(a.c, b.c, k), mix(a.h, b.h, k), a.arm.clone().lerp(b.arm, k).normalize()); }; // turn the hand and bend its joints, never stretch it
  const loosen = (p, k) => { // the same hand with the fingers k of the way straight, lifted off the gun
    if (k <= 0) return p; if (p.c) return jointed(p.k.clone().addScaledVector(p.away, 0.05 * k * k), p.d, p.n, mix(p.c, OPEN_F, k), mix(p.h, OPEN_T, k), p.arm); const d = p.p0.clone().sub(p.p1).normalize(), up = p.away.clone().multiplyScalar(0.05 * k * k), run = (c, dirs, out = 0) => { let q = c[0].clone(); return c.map((o, j) => { if (j) q = q.clone().addScaledVector(dirs[j - 1], o.distanceTo(c[j - 1])); return o.clone().lerp(q, k).add(up).addScaledVector(d, -out * j * Math.sin(k * 3.1416)); }); }, bent = (g) => d.clone().multiplyScalar(Math.cos(g)).addScaledVector(p.away, -Math.sin(g));
    const u = p.away.clone().multiplyScalar(0.6).addScaledVector(d, -0.7).normalize(); return { f: p.f.map((c) => run(c, [bent(0), bent(0.18), bent(0.4)])), t: run(p.t, [u, u, d], 0.019), p0: p.p0.clone().add(up), p1: p.p1.clone().add(up), wrist: p.wrist.clone().add(up), away: p.away, arm: p.arm };
  };
  // One jointed hand with sleeve: rigid pieces, one bone each, placed from a pose.
  class FitHand {
    constructor(glove, cloth, left) {
      const GL = 0x2b2d2c, PAD = 0x4a4c44, bones = [], parts = [], sleeve = []; this.group = new T.Group(); this.bones = bones;
      const add = (list, g, color, uv = 3) => { g = paint(g, color, uv); const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = bones.length; sw[i * 4] = 1; } g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); list.push(g); }, bone = () => bones.push(new T.Bone());
      const cap = (r, l) => { add(parts, new T.CapsuleGeometry(r, l, 5, 12), GL); bone(); };
      for (let i = 0; i < 4; i++) FL[i].forEach((l, j) => cap(FR[i] * TAPER[j], l)); for (let j = 0; j < 3; j++) cap(TR[j], 0.03);
      for (let i = 0; i < 4; i++) { add(parts, new T.RoundedBoxGeometry(0.0165, 0.02, 0.008, 2, 0.0035).translate(0, 0.003, FR[i] - 0.001), PAD); bone(); }
      { const g = new T.RoundedBoxGeometry(0.084, 0.082, 0.03, 4, 0.0135), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = G.clamp(p.getY(i) / 0.082 + 0.5, 0, 1); p.setX(i, p.getX(i) * (1 - q * 0.26)); } g.computeVertexNormals(); add(parts, g, GL); add(parts, new T.RoundedBoxGeometry(0.056, 0.034, 0.007, 2, 0.003).translate(0, 0.004, 0.0155), PAD); bone(); }
      add(parts, new T.SphereGeometry(0.029, 14, 10), GL); add(parts, new T.CylinderGeometry(0.0315, 0.029, 0.05, 16, 1, true).translate(0, 0.022, 0), 0x232524); if (left) add(parts, new T.RoundedBoxGeometry(0.036, 0.034, 0.014, 2, 0.004).translate(0, 0.036, 0.034), 0x15171a);
      for (const g of limb(fold([[0, 0.04, 0, 0.0345], [0, 0.2, 0, 0.044], [0, 0.52, 0, 0.058]]), 0xffffff)) { const c = g.attributes.color, w = c.array.slice(); add(sleeve, g, 0xffffff, 1); g.attributes.color.array.set(w); } bone();
      const mesh = (list, mat, sk) => { const m = new T.SkinnedMesh(T.mergeGeometries(list), mat); m.frustumCulled = false; m.bind(sk, new T.Matrix4()); this.group.add(m); return m; }, sk = new T.Skeleton(bones, bones.map(() => new T.Matrix4())); for (const b of bones) { b.matrixAutoUpdate = false; this.group.add(b); } this.glove = mesh(parts, glove, sk); this.cloth = mesh(sleeve, cloth, sk);
    }
    // show pose a, or a point t of the way from a to b: the hand opens and lifts clear, travels, then closes again. via: how far the path swings out half way
    set(a, b, t = 0, via) {
      const k = b ? G.clamp(t, 0, 1) : 0; if (this.a === a && this.k === k && (!k || this.b === b)) return; this.a = a; this.b = b; this.k = k;
      const w = (this.now = !k ? a : k === 1 ? b : blend(loosen(a, G.smooth(0, 0.36, k)), loosen(b, G.smooth(1, 0.64, k)), G.smooth(0.22, 0.78, k), via));
      const B = this.bones, x = V3(), y = V3(), z = V3(); let n = 0;
      const put = (p, dir, sy) => { y.copy(dir).normalize(); x.crossVectors(y, w.away).normalize(); z.crossVectors(x, y); B[n].matrix.makeBasis(x, y.multiplyScalar(sy), z).setPosition(p); B[n++].matrixWorldNeedsUpdate = true; };
      const link = (p, q, l, r) => { const d = q.clone().sub(p); put(p.clone().add(q).multiplyScalar(0.5), d, (d.length() + r * 2) / (l + r * 2)); };
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) link(w.f[i][j], w.f[i][j + 1], FL[i][j], FR[i] * TAPER[j]);
      for (let j = 0; j < 3; j++) link(w.t[j], w.t[j + 1], 0.03, TR[j]);
      for (const c of w.f) { const d = c[1].clone().sub(c[0]); put(c[0].clone().addScaledVector(d, 0.3), d, 1); }
      put(w.p0.clone().add(w.p1).multiplyScalar(0.5), w.p1.clone().sub(w.p0), 1); put(w.wrist, w.arm, 1);
    }
  }

  /* ---------- the arm that holds the knife ----------
     Right hand closed round the handle for a thrust, described like the left hands above but in knife space, in metres: blade along -Z, back of the blade
     up, 0 in the middle of the handle. The handle lies diagonally across the palm, so the blade and the forearm are close to one line. */
  const KNIFE = { k: V3(0.0292, -0.0104, 0.026), d: V3(0.1369, -0.6267, -0.7672), n: V3(-0.9906, -0.0866, -0.1061), f: [6.8, 34.7, 20.8, 24.6, 73.4, 44.7, 61.4, 81.2, 45.6, 80, 88.3, 53], t: [40, 40.1, 16.9, 34.6, -6.8] };
  const newHand = (id) => { const g = G.hands && G.models.get('gun_gear') && G.hands.of(id); return g ? g.R : null; }; // how the hand made in Blender holds it, once it and the knife and grenades have loaded
  G.knifeArm = (glove, cloth) => {
    const root = new T.Group(), hand = newHand('knife') ? new G.hands.Hand(false) : new FitHand(glove, cloth, false), knife = G.knifeModel(), shoulder = V3(0, 0, 0), elbow = V3(0, 0, 0), K = newHand('knife'), wrist = K ? G.hands.wrist(K) : jointed(KNIFE.k, KNIFE.d, KNIFE.n, KNIFE.f, KNIFE.t, V3(0, 0, 1), true).wrist, v = V3(0, 0, 0), u = V3(0, 0, 0), q = new T.Quaternion();
    knife.position.z = -0.064; knife.frustumCulled = false; root.add(knife, hand.group);
    // Hold the knife at (x, y, z) with the blade towards the point (0, 0, -aim), the hand rolled by `roll`, and bend the arm to reach it from the shoulder.
    const reach = (x, y, z, aim, roll, sx, sy, sz) => {
      root.position.set(x, y, z); root.quaternion.setFromUnitVectors(v.set(0, 0, -1), u.set(-x, -y, -aim - z).normalize()).multiply(q.setFromAxisAngle(v.set(0, 0, 1), -roll));
      const w = wrist.clone().applyQuaternion(root.quaternion).add(root.position), A = 0.3, B = 0.28; shoulder.set(sx, sy, sz); v.subVectors(w, shoulder); const d = Math.min(v.length(), (A + B) * 0.995); v.normalize(); u.set(0.75, -0.4, 0.5); u.addScaledVector(v, -u.dot(v)).normalize();
      const a = (A * A - B * B + d * d) / (2 * d); elbow.copy(shoulder).addScaledVector(v, a).addScaledVector(u, Math.sqrt(Math.max(0, A * A - a * a))); const arm = elbow.clone().sub(w).normalize();
      arm.applyQuaternion(q.copy(root.quaternion).invert()); hand.set(K ? { ...K, at: null, arm } : jointed(KNIFE.k, KNIFE.d, KNIFE.n, KNIFE.f, KNIFE.t, arm, true));
    };
    return { root, knife, hand, reach, shoulder, elbow };
  };

  /* ---------- the arm that throws grenades ----------
     Right hand closed round a grenade, fitted to each one's shape: the palm on its right, the fingers round the front, the thumb round the near side.
     Described like the hands above, in grenade space and metres: its middle at 0, its axis up. */
  const THROW = {
    frag: { k: V3(0.053, -0.0054, -0.0166), d: V3(0, 0.0995, -0.995), n: V3(-1, 0, 0), f: [52, 30.5, 18.3, 46, 36.5, 27.4, 50, 32, 24, 70, 11, 8.3], t: [80, 44.4, 21.9, 48.8, 50.7] },
    flash: { k: V3(0.0385, -0.0142, -0.0077), d: V3(0, 0.1191, -0.9929), n: V3(-1, 0, 0), f: [39, 54.5, 32.7, 43, 60.5, 36.3, 48, 54.5, 32.7, 51, 36.5, 27.4], t: [79, 54.4, 5.7, 36.3, -53.8] },
  };
  G.throwArm = (glove, cloth) => {
    const root = new T.Group(), hand = newHand('frag') ? new G.hands.Hand(false) : new FitHand(glove, cloth, false), frag = G.fragModel(), flash = G.flashModel(), v = V3(0, 0, 0), u = V3(0, 0, 0), w = V3(0, 0, 0), q = new T.Quaternion(); root.rotation.order = 'YXZ'; root.add(frag, flash, hand.group);
    // Put the grenade at p = [x, y, z, pitch, yaw, roll] with the hand `open` (0..1) and bend the arm to reach it from the shoulder.
    const pose = (kind, p, open, sx, sy, sz) => {
      const K = newHand(kind), h = K || THROW[kind], wrist = K ? G.hands.wrist(K) : V3(0, 0, 0).copy(h.k).addScaledVector(h.d, -0.075).addScaledVector(h.n, -0.012), A = 0.3, B = 0.28; root.position.set(p[0], p[1], p[2]); root.rotation.set(p[3], p[4], p[5]); root.updateMatrix();
      w.copy(wrist).applyMatrix4(root.matrix); v.set(sx, sy, sz).sub(w).negate(); const d = Math.min(v.length(), (A + B) * 0.995); v.normalize(); u.set(0.75, -0.5, 0.3); u.addScaledVector(v, -u.dot(v)).normalize(); const a = (A * A - B * B + d * d) / (2 * d);
      const arm = V3(sx, sy, sz).addScaledVector(v, a).addScaledVector(u, Math.sqrt(Math.max(0, A * A - a * a))).sub(w).normalize().applyQuaternion(q.copy(root.quaternion).invert());
      hand.set(K ? G.hands.open({ ...K, arm }, open) : jointed(V3(0, 0, 0).copy(h.k).addScaledVector(h.n, -0.012 * open), h.d, h.n, mix(h.f, OPEN_F, open), mix(h.t, OPEN_T, open), arm, true)); // letting go, the palm draws back a little as the fingers straighten
    };
    return { root, hand, frag, flash, pose };
  };

  /* ---------- the soda of a perk machine (Zombies) ----------
     The can stands with its middle at 0, its axis up and the opening towards whoever drinks. open(0..1, 0..1) lifts the ring pull and pushes the lid in, then folds the ring back. */
  G.canModel = (perk) => {
    const kit = G.models && G.models.get('gun_gear'), g = new T.Group(), made = kit && kit.geo['can_' + perk], mat = made ? G.models.mat(kit.mats[1]) : G.gunMat(), part = (geo) => { const m = new T.Mesh(geo, mat); g.add(m); return m; };
    if (made) { part(made); const seal = part(kit.geo.can_seal), tab = part(kit.geo['can_' + perk + '_tab']); tab.position.y = 0.056; g.open = (k, back = 0) => { tab.rotation.x = k * 1.15 * (1 - back * 0.9); seal.visible = k < 0.45; seal.position.y = -0.0035 * Math.min(1, k / 0.45); }; }
    else { const k = new Kit(); k.y(0, 0, 0, 0.033, 0.108, perk === 'health' ? 0xa5161c : 0x1766b4, 20); k.y(0, 0.0565, 0, 0.028, 0.009, MT, 20); k.y(0, -0.0565, 0, 0.028, 0.009, MT, 20); part(T.mergeGeometries(k.parts.body)); g.open = () => {}; }
    g.mat = mat; g.open(0); return g;
  };
  // When things happen while drinking, as parts of the whole time: the ring is lifted, the can is at the mouth, it leaves the hand.
  G.DRINK = { RING: [0.285, 0.365], MOUTH: [0.5, 0.775], LET_GO: 0.905 };
  // Both arms with the can. pose(t): 0 reaching for it .. 1 thrown away, in the space of the camera.
  const mouth = (t, a, z = 0) => [t, 0, -0.086 - 0.061 * Math.cos(a), -0.055 + z - 0.061 * Math.sin(a), a, 0, 0, 0]; // the rim stays at the lips however far the can is tipped
  const CAN = [ // part of the time, x, y, z, how far it is tipped towards you, turned, leaning, how far the left hand is open
    [0.06, -0.19, -0.5, -0.52, -0.25, 0.1, 0.12, 0], [0.2, -0.075, -0.165, -0.46, 0.1, 0.06, 0.05, 0], [0.285, -0.025, -0.115, -0.355, 0.46, 0, 0, 0], [0.37, -0.025, -0.112, -0.35, 0.47, 0, 0, 0], [0.43, -0.012, -0.105, -0.3, 0.62, 0, 0, 0], mouth(0.5, 1.12), mouth(0.59, 1.34), mouth(0.68, 1.5), mouth(0.765, 1.64),
    [0.825, -0.06, -0.15, -0.27, 0.5, 0, 0.1, 0], [0.865, -0.1, -0.165, -0.31, 0.12, 0, 0.12, 0], [0.905, -0.2, -0.12, -0.42, -0.2, 0, 0.6, 0.35], [0.95, -0.35, -0.2, -0.47, -0.4, 0, 1, 0.9], [1, -0.46, -0.52, -0.42, -0.5, 0, 1.1, 0.6]];
  const RIGHT = [[0.17, 0.21, -0.3, 0.1, 0], [0.26, 0.012, 0.016, -0.004, 0], [0.285, 0, 0, 0, 0], [0.365, 0, 0.0089, 0.007, 0], [0.4, 0.03, 0.03, 0.02, 0], [0.49, 0.24, -0.3, 0.16, 0]]; // the right hand, away from its place at the ring
  G.drinkArms = (glove, cloth) => {
    const K = G.hands && G.models.get('gun_gear') && G.hands.of('can'), v = (a, q = 1) => V3(a[0] * q, a[1] * q, -a[2] * q), old = (g, right) => ({ k: v(g.k, 0.001), d: v(g.d).normalize(), n: v(g.n).normalize(), f: g.f, t: g.t, right }), P = K || { L: old(G.hands.GRIPS.can.L, false), open: old(G.hands.GRIPS.can.open, true) };
    const root = new T.Group(), can = new T.Group(), L = K ? new G.hands.Hand(true) : new FitHand(glove, cloth, true), R = K ? new G.hands.Hand(false) : new FitHand(glove, cloth, false), cans = {}, a = V3(0, 0, 0), b = V3(0, 0, 0), M = new T.Matrix4(), q = new T.Quaternion(); root.add(can); can.add(L.group, R.group); root.visible = false;
    // a hand in the can's space, its arm bent to reach back to the shoulder at (sx, sy, sz)
    const show = (hand, g, side, open) => {
      const w = (K ? G.hands.wrist(g) : V3(0, 0, 0).copy(g.k).addScaledVector(g.d, -0.075).addScaledVector(g.n, -0.012)).applyMatrix4(can.matrix), A = 0.3, B = 0.28; a.set(side * 0.24, -0.36, 0.06).sub(w).negate(); const d = Math.min(a.length(), (A + B) * 0.995); a.normalize(); b.set(side * 0.75, -0.55, 0.25); b.addScaledVector(a, -b.dot(a)).normalize(); const f = (A * A - B * B + d * d) / (2 * d);
      const arm = V3(side * 0.24, -0.36, 0.06).addScaledVector(a, f).addScaledVector(b, Math.sqrt(Math.max(0, A * A - f * f))).sub(w).normalize().applyQuaternion(q.copy(can.quaternion).invert()); hand.set(K ? (open > 0 ? G.hands.open({ ...g, arm }, open) : { ...g, at: null, arm }) : jointed(g.k, g.d, g.n, mix(g.f, OPEN_F, open), mix(g.t, OPEN_T, open), arm, g.right));
    };
    const soda = (perk) => cans[perk] || (cans[perk] = (() => { const c = G.canModel(perk); c.traverse((o) => { o.frustumCulled = false; }); can.add(c); return c; })());
    const pose = (perk, t, bx, by) => {
      const p = G.track(Math.max(CAN[0][0], t), CAN), r = G.track(t, RIGHT), D = G.DRINK, lift = G.smooth(D.RING[0], D.RING[1], t), sip = t > D.MOUTH[0] && t < D.MOUTH[1] ? Math.sin((t - D.MOUTH[0]) / (D.MOUTH[1] - D.MOUTH[0]) * 9.42) ** 2 * 0.0025 : 0; // three swallows
      can.position.set(p[0] + bx, p[1] + by - sip, p[2] + sip); can.rotation.set(p[3], p[4], p[5]); can.updateMatrix(); for (const k in cans) cans[k].visible = k === perk && t < D.LET_GO; const c = soda(perk); c.open(lift, G.smooth(D.RING[1] + 0.02, D.RING[1] + 0.065, t)); L.group.visible = t < 1; show(L, P.L, -1, G.clamp(p[6], 0, 1));
      if ((R.group.visible = t > RIGHT[0][0] && t < 0.49)) show(R, K ? G.movePose(P.open, M.makeTranslation(r[0], r[1], r[2])) : { ...P.open, k: P.open.k.clone().add(a.set(r[0], r[1], r[2])) }, 1, 0); return p;
    };
    return { root, can, L, R, soda, pose };
  };

  /* ---------- melee weapons (Zombies and the Shooting Range) ----------
     Made in Blender: the right hand at 0, the head towards -Z, the edge or striking side down. far: the simpler shape for the world. Their numbers are in zombie-settings.js. */
  const PLAIN = { // simple shapes, for when gun_gear.glb is missing
    crowbar: (k) => { k.z(-0.13, 0.5, 0, 0.011, ST, { seg: 6 }); k.box(0.51, -0.045, 0, 0.02, 0.1, 0.02, ST); }, bat: (k) => { k.z(-0.16, 0.2, 0, 0.015, BLK); k.z(0.2, 0.68, 0, 0.018, WD, { r2: 0.03 }); }, machete: (k) => { k.z(-0.12, 0.09, 0, 0.017, WD); k.box(0.34, 0, 0, 0.5, 0.05, 0.004, ST); },
    axe: (k) => { k.z(-0.33, 0.45, 0, 0.017, WD); k.box(0.42, -0.07, 0, 0.09, 0.16, 0.014, 0x9a1410); }, sledge: (k) => { k.z(-0.37, 0.5, 0, 0.018, 0xc9a512); k.box(0.48, 0, 0, 0.075, 0.18, 0.075, DK); }, katana: (k) => { k.z(-0.23, 0.05, 0, 0.014, BLK); k.y(0.055, 0, 0, 0.04, 0.006, DK); k.box(0.4, 0, 0, 0.7, 0.028, 0.005, ST); }, livewire: (k) => { k.z(-0.1, 0.075, 0, 0.018, BLK); k.box(0.13, 0, 0, 0.08, 0.045, 0.04, 0xc99512); k.z(0.17, 0.56, 0, 0.012, 0xb0683a); k.z(0.56, 0.66, 0.02, 0.004, ST); k.z(0.56, 0.66, -0.02, 0.004, ST); },
  };
  const gearKit = () => G.models && G.models.get('gun_gear'); const worldMelee = {};
  G.meleeMat = (up) => { const kit = gearKit(); if (up && G.meleeSteel) return G.meleeSteel(kit && kit.mats[2]); return kit && kit.mats[2] ? G.models.mat(kit.mats[2]) : G.gunMat(); };
  G.meleeModel = (id, far, mat, up) => {
    const kit = gearKit(), part = (n) => kit && kit.geo[(far ? 'far_' : 'm_') + n], made = part(id), g = new T.Group(); let geo = made; if (!made) { const k = new Kit(); PLAIN[id](k); geo = T.mergeGeometries(k.parts.body); }
    const m = (g.body = new T.Mesh(geo, mat || (worldMelee[!!up] = worldMelee[!!up] || G.meleeMat(up)))); m.castShadow = !!far; g.add(m); if (id === 'livewire') electrify(g, part('livewire_glow')); return g;
  };
  // The Livewire: parts that glow, and small arcs that jump between its forks and along the coil. live(dt, k): k is how hard it is working, 0..1.
  const ARCS = 5, LINKS = 6, electrify = (g, geo) => {
    const hot = new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), pos = new Float32Array(ARCS * LINKS * 12 * 3), bg = new T.BufferGeometry(); bg.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage)); const am = new T.MeshBasicMaterial({ color: new T.Color(1.1, 5.2, 9), transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }), arcs = new T.Mesh(bg, am); arcs.frustumCulled = false; if (geo) g.add(new T.Mesh(geo, hot)); g.add(arcs);
    const r = (a) => (Math.random() * 2 - 1) * a, a = V3(0, 0, 0), b = V3(0, 0, 0), s = V3(0, 0, 0), e = V3(0, 0, 0); let t = 0, wait = 0; const from = [() => a.set(0.017, 0, -0.655), () => a.set(0.017, 0, -0.655), () => { const f = 0.24 + Math.random() * 0.2; return a.set(r(0.015), 0.014, -f); }, () => a.set(0, 0, -0.626), () => { const f = 0.24 + Math.random() * 0.22; return a.set(-0.015, r(0.012), -f); }], to = [() => b.set(-0.017, 0, -0.655), () => b.set(-0.017, 0, -0.66), () => b.set(r(0.015), r(0.016), a.z - 0.05 - Math.random() * 0.05), () => b.set(r(0.028), r(0.024), -0.6 - Math.random() * 0.05), () => b.set(r(0.016), -0.015, a.z - 0.06)];
    g.live = (dt, k = 0) => {
      t += dt; const f = 0.75 + 0.25 * Math.sin(t * 31) * Math.sin(t * 17.3) + k * 0.9; hot.color.setRGB(0.35 * f + k * 0.8, 2.3 * f, 4.2 * f); wait -= dt; if (wait > 0) return; wait = 0.028 + Math.random() * 0.03; let n = 0;
      for (let i = 0; i < ARCS; i++) { const on = Math.random() < 0.5 + k * 0.5; from[i](); to[i](); const w = (i < 2 ? 0.0011 : 0.0008) * (1 + k * 0.8), j0 = V3(a.x, a.y, a.z); for (let j = 1; j <= LINKS; j++) { const q = j / LINKS, z = j === LINKS ? 0 : 0.006 * (1 + k); e.copy(a).lerp(b, q); if (i < 2) e.z -= Math.sin(q * 3.14) * (0.012 + 0.02 * Math.random()); e.x += r(z); e.y += r(z); e.z += r(z); for (const [ux, uy, uz] of [[w, 0, w], [0, w, 0]]) for (const [p, d] of [[j0, 1], [e, 1], [e, -1], [j0, 1], [e, -1], [j0, -1]]) { pos[n++] = on ? p.x + ux * d : 0; pos[n++] = on ? p.y + uy * d : 0; pos[n++] = on ? p.z + uz * d : 0; } j0.copy(e); } }
      bg.attributes.position.needsUpdate = true;
    }; g.live(0.1);
  };
  // Both arms with the melee weapon. pose(w, t, back, from): t 0..1 through the swing, in the space of the camera. from: the end of the swing before, which this one follows on from.
  G.meleeArms = (glove, cloth) => {
    const root = new T.Group(), all = {}, old = {}, kit = () => G.hands && gearKit() && G.hands.on(), K = kit(), L = K ? new G.hands.Hand(true) : new FitHand(glove, cloth, true), R = K ? new G.hands.Hand(false) : new FitHand(glove, cloth, false), a = V3(0, 0, 0), b = V3(0, 0, 0), p2 = V3(0, 0, 0), q = new T.Quaternion(), q2 = new T.Quaternion(), mat = G.meleeMat(), steel = G.meleeMat(true), v = (c, k = 1) => V3(c[0] * k, c[1] * k, -c[2] * k); root.add(L.group, R.group);
    const grip = (id) => (K ? G.hands.of('m_' + id) : old[id] || (old[id] = Object.fromEntries(Object.entries(G.hands.GRIPS['m_' + id]).map(([k, h]) => [k, { k: v(h.k, 0.001), d: v(h.d).normalize(), n: v(h.n).normalize(), f: h.f, t: h.t, right: k === 'R' }]))));
    const flow = { R: V3(0, 0, 0), L: V3(0, 0, 0) }; let flows = false;
    const show = (hand, g, side) => { // the arm bent to reach back to the shoulder, as for the can. The crowbar and the katana bring their own elbows
      if (flows) { const arm = V3(0, 0, 0).copy(side > 0 ? flow.R : flow.L).normalize().applyQuaternion(q2.copy(root.quaternion).invert()); hand.set(K ? { ...g, at: null, arm } : jointed(g.k, g.d, g.n, g.f, g.t, arm, g.right)); return; }
      const w = (K ? G.hands.wrist(g) : V3(0, 0, 0).copy(g.k).addScaledVector(g.d, -0.075).addScaledVector(g.n, -0.012)).applyMatrix4(root.matrix), A = 0.3, B = 0.28; a.set(side * 0.24, -0.36, 0.1).sub(w).negate(); const d = Math.min(a.length(), (A + B) * 0.995); a.normalize(); b.set(side * 0.8, -0.5, 0.2); b.addScaledVector(a, -b.dot(a)).normalize(); const f = (A * A - B * B + d * d) / (2 * d);
      const arm = V3(side * 0.24, -0.36, 0.1).addScaledVector(a, f).addScaledVector(b, Math.sqrt(Math.max(0, A * A - f * f))).sub(w).normalize().applyQuaternion(q2.copy(root.quaternion).invert()); hand.set(K ? { ...g, at: null, arm } : jointed(g.k, g.d, g.n, g.f, g.t, arm, g.right));
    };
    const weapon = (id) => all[id] || (all[id] = (() => { const m = G.meleeModel(id, false, mat); m.traverse((o) => { o.frustumCulled = false; }); root.add(m); return m; })());
    const pose = ({ id, up }, t, back, from, bx, by, low, dt) => {
      weapon(id).body.material = up ? steel : mat; for (const k in all) all[k].visible = k === id; flows = G.hands.flows(id); G.hands.swing(id, back, from && !flows ? Math.max(t, 0.1) : t, root.position, root.quaternion, flow); if (flows) { if (!from && t < 0.16) { const k = 1 - G.smooth(0, 0.16, t); root.position.y -= 0.34 * k; root.position.z += 0.05 * k; } } /* the first one comes up from below, the rest flow on */ else if (from && t < 0.24) { G.hands.swing(id, !back, 1, p2, q); const k = G.smooth(0, 0.24, t); root.position.lerp(p2, 1 - k); root.quaternion.slerp(q, 1 - k); }
      root.position.x += bx; root.position.y += by - low * 0.42; root.position.z += low * 0.05; root.updateMatrix(); const g = grip(id); show(R, g.R, 1); if ((L.group.visible = !!g.L)) show(L, g.L, -1); if (all[id].live) all[id].live(dt, G.smooth(0.1, 0.35, t) * (1 - G.smooth(0.55, 0.8, t)));
    };
    return { root, mats: [mat, steel], pose, weapon, hands: () => [R, L], tilt: () => (flows ? flow.body[1] : 0) };
  };

  // First-person rig for a weapon. Returns {root, gun, mag, bolt, left, right, ...}
  G.viewRig = (id) => {
    const m = model(id), root = new T.Group(), gm = G.gunMat(id), glove = G.makeMat('dyn', 'fabric', { rough: 0.9, bump: 0.7 }), cloth = G.makeMat('dyn', 'camoA', { rough: 1, bump: 0.9 }), mats = [gm, glove, cloth], rig = { id, root, mats, meta: m.meta, meshes: {} };
    for (const p in m.parts) { const q = new T.Mesh(m.parts[p], p === 'glow' ? (rig.glow = G.glowMat(id)) : gm); root.add(q); rig.meshes[p] = q; } if (m.meta.shells) rig.meshes.mag.visible = false;
    if (m.optic) { const o = m.optic; const lens = new T.Mesh(new T.PlaneGeometry(o.w, o.h), new T.MeshBasicMaterial({ color: 0x6fb3c8, transparent: true, opacity: 0.07, depthWrite: false })); lens.position.set(0, o.u, -o.f); root.add(lens);
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), rg = g.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, '#fff'); rg.addColorStop(0.25, '#fff'); rg.addColorStop(0.4, 'rgba(255,255,255,.3)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.fillRect(0, 0, 64, 64); const dot = new T.Mesh(new T.PlaneGeometry(0.0046, 0.0046), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), color: new T.Color(...(m.meta.dot || [7, 0.5, 0.25])), transparent: true, blending: T.AdditiveBlending, depthWrite: false })); dot.position.set(0, o.u, -o.f + 0.001); dot.renderOrder = 3; root.add(dot); rig.dot = dot; }
    const arm = (parts, sleeve) => { const g = new T.Group(); g.add(new T.Mesh(T.mergeGeometries(parts), glove), new T.Mesh(T.mergeGeometries(limb(fold(sleeve), 0xffffff)), cloth)); return g; };
    const fit = m.kit && G.hands && G.hands.of(id); if (fit) { const S = G.hands.mat(), L = new G.hands.Hand(true), R = new G.hands.Hand(false); rig.mats = [gm, S, S]; L.set(fit.L); R.set(fit.R); root.add(L.group, R.group); root.traverse((o) => { o.frustumCulled = false; }); return Object.assign(rig, { fit, handL: L, handR: R, left: L.group, right: R.group, leftHome: V3(0, 0, 0) }); }
    if (HOLD[id]) { const h = {}; for (const k in HOLD[id]) h[k] = k === 'knob' ? V3(...HOLD[id][k]) : pose(HOLD[id][k]); for (const k in LEFT[id]) { const p = LEFT[id][k], v = (a, q = 1) => V3(a[0] * q, a[1] * q, -a[2] * q); h[k] = jointed(v(p.k, 0.001), v(p.d).normalize(), v(p.n).normalize(), p.f, p.t, v(p.arm).normalize()); if (p.via) h[k].via = v(p.via, 0.001); } const L = new FitHand(glove, cloth, true), R = new FitHand(glove, cloth, false); L.set(h.L); R.set(h.R); root.add(L.group, R.group); root.traverse((o) => { o.frustumCulled = false; }); return Object.assign(rig, { fit: h, handL: L, handR: R, left: L.group, right: R.group, leftHome: V3(0, 0, 0) }); }
    { const p = hand(0.0175, true).map((g) => g.rotateX(0.24)); for (const g of limb([[0.034, -0.012, 0.062, 0.03], [0.05, -0.04, 0.1, 0.029]], 0x232524)) p.push(g); const a = arm(p, [[0.046, -0.034, 0.092, 0.034], [0.09, -0.1, 0.2, 0.043], [0.15, -0.22, 0.36, 0.056]]); a.position.set(0, -0.058 + (m.meta.pistol ? 0.004 : 0), 0.036); if (id === 'shotgun') a.position.z = 0.07; if (id === 'lmg') a.position.z = 0.055; root.add(a); rig.right = a; }
    { const mir = (g) => { g.scale(-1, 1, 1); const pos = g.attributes; for (const k of ['position', 'normal', 'color', 'uv']) { const s = pos[k].itemSize, ar = pos[k].array; for (let i = 0; i < ar.length; i += s * 3) for (let c = 0; c < s; c++) { const t = ar[i + c]; ar[i + c] = ar[i + s + c]; ar[i + s + c] = t; } } return g; };
      const lf = m.meta.left, inner = new T.Group(), vertical = m.meta.pistol || (lf && lf[3]), p = hand(vertical ? (m.meta.pistol ? 0.032 : 0.017) : lf[2], false).map(mir);
      const sleeveV = [[-0.046, -0.034, 0.088, 0.033], [-0.11, -0.12, 0.18, 0.043], [-0.2, -0.25, 0.32, 0.056]], cuffV = [[-0.032, -0.012, 0.058, 0.03], [-0.05, -0.04, 0.098, 0.029]];
      const sleeveH = [[-0.05, 0.078, 0.076, 0.033], [-0.07, 0.17, 0.13, 0.043], [-0.1, 0.36, 0.23, 0.056]].map((v) => [v[0], -v[1], v[2], v[3]]), cuffH = [[-0.034, -0.04, 0.062, 0.03], [-0.052, -0.084, 0.08, 0.029]];
      const S = vertical ? sleeveV : sleeveH; for (const g of limb(vertical ? cuffV : cuffH, 0x232524)) p.push(g); p.push(paint(new T.RoundedBoxGeometry(0.018, 0.036, 0.036, 2, 0.004).translate(vertical ? -0.078 : -0.09, vertical ? -0.05 : -0.09, vertical ? 0.112 : 0.09), 0x15171a, 3)); // watch
      const a = arm(p, S); if (!vertical) { a.applyMatrix4(new T.Matrix4().makeBasis(new T.Vector3(-1, 0, 0), new T.Vector3(0, 0, -1), new T.Vector3(0, -1, 0))); } inner.add(a); const h = new T.Group(); h.add(inner); if (m.meta.pistol) h.position.set(-0.004, -0.066, 0.03); else h.position.set(0, lf[1], -lf[0]); if (m.meta.pistol) inner.rotation.x = 0.24; root.add(h); rig.left = h; rig.leftHome = h.position.clone(); }
    root.traverse((o) => { o.frustumCulled = false; }); return rig;
  };

  G.gunKit = { BUILD, HOLD, LEFT, holo, guard, trigger, grip }; // energy.js adds its two guns here

  // Thrown items and knife
  // Zombies: the box of ammo zombies can leave behind (loot.js)
  G.ammoBox = () => { const k = new Kit(), W = 0.36, D = 0.2, Y = 0.17; k.box(0, -0.075, 0, D, 0.02, W, OD); for (const s of [-1, 1]) { k.box(s * D / 2, 0, 0, 0.018, Y, W, OD); k.box(0, 0, s * W / 2, D, Y, 0.018, OD); k.box(s * (D / 2 + 0.006), 0.03, 0, 0.012, 0.045, W * 0.9, 0xd8c23a); k.box(0, 0.085, s * W / 2, D + 0.03, 0.014, 0.03, DK); k.box(s * D / 2, 0.085, 0, 0.03, 0.014, W, DK); }
    for (let i = -1; i < 2; i++) { const x = i * 0.1; k.box(0, 0.085, x, 0.085, 0.24, 0.05, MT, { tilt: i * 0.05 }); k.box(0, 0.2, x, 0.09, 0.016, 0.054, BLK); for (let j = 0; j < 3; j++) k.z(-0.034, 0.03, 0.216 + j * 0.0001, 0.0105, BR, { x: x + (j - 1) * 0.017, r2: 0.0085, seg: 10 }); } k.box(-D / 2 - 0.03, 0.02, 0, 0.012, 0.02, 0.12, ST); return new T.Mesh(T.mergeGeometries(k.parts.body), G.gunMat()); };
  G.gearMat = () => { const kit = G.models && G.models.get('gun_gear'); return kit ? G.models.mat(kit.mats[0]) : G.gunMat(); };
  const gear = (part) => { const kit = G.models && G.models.get('gun_gear'); return kit ? new T.Mesh(kit.geo[part], G.gearMat()) : null; }; // made in Blender, unless that file is missing
  G.fragModel = () => { const made = gear('frag'); if (made) return made; const k = new Kit(); k.push(new T.SphereGeometry(0.036, 14, 12).scale(1, 1.18, 1), OD); for (let i = -2; i < 3; i++) k.torus(0, i * 0.013, 0, 0.0365 * Math.cos(i * 0.36), 0.0016, 0x363a28, 'y'); k.y(0, 0.047, 0, 0.012, 0.02, MT); k.box(0.018, 0.034, 0, 0.007, 0.05, 0.012, ST, { tilt: -0.25 }); k.torus(-0.02, 0.05, 0, 0.011, 0.0015, ST); return new T.Mesh(T.mergeGeometries(k.parts.body), G.gunMat()); };
  G.flashModel = () => { const made = gear('flash'); if (made) return made; const k = new Kit(); k.y(0, 0, 0, 0.022, 0.1, 0x9da3a6, 14); for (const u of [-0.045, 0.045]) k.y(0, u, 0, 0.0245, 0.012, DK, 6); k.y(0, 0.06, 0, 0.011, 0.02, MT); k.y(0, 0.0, 0, 0.0224, 0.02, 0x2f6fa8, 14); k.box(0.018, 0.045, 0, 0.007, 0.05, 0.012, ST, { tilt: -0.2 }); return new T.Mesh(T.mergeGeometries(k.parts.body), G.gunMat()); };
  G.knifeModel = () => { const made = gear('knife'); if (made) return made; const k = new Kit(); k.ext([[0.0, 0.012], [0.13, 0.01], [0.17, -0.004], [0.12, -0.014], [0.0, -0.014]], 0.004, 0xb9bdc0, { b: 0.0018 }); k.box(-0.004, 0, 0, 0.01, 0.045, 0.014, BLK); k.ext([[-0.12, 0.014], [-0.008, 0.013], [-0.008, -0.014], [-0.12, -0.018]], 0.022, BLK, { b: 0.006 }); return new T.Mesh(T.mergeGeometries(k.parts.body), G.gunMat()); };
})();
