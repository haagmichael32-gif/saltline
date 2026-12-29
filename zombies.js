// zombies.js - how the zombies of Last Standing look, move and sound on screen.
// Where they are and what they do is decided in horde.js; their numbers are in last-standing-settings.js.
(function () {
  const G = globalThis.G, T = globalThis.THREE, S = G.ZOMBIES, ACT = G.ZED_ACT, KINDS = G.ZED_KINDS, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Q = () => new T.Quaternion(), rnd = G.rand;
  const NAMES = ['hips', 'spine', 'chest', 'head', 'uarmR', 'farmR', 'handR', 'uarmL', 'farmL', 'handL', 'thighR', 'shinR', 'footR', 'thighL', 'shinL', 'footL'], B = {}; NAMES.forEach((n, i) => (B[n] = i)); // the same 16 bones as a soldier
  const { ik, limbQ } = G.limbs, TAU = Math.PI * 2;

  // Sizes in metres. hip: hip height, torso: hips to neck, sw/hw: half the shoulder and hip width, then upper arm, forearm, thigh, shin.
  const DIM = {
    walker: { hip: 0.93, torso: 0.57, sw: 0.19, hw: 0.095, UA: 0.29, FA: 0.27, TH: 0.42, SH: 0.41, size: 1 },
    runner: { hip: 0.91, torso: 0.55, sw: 0.175, hw: 0.09, UA: 0.3, FA: 0.3, TH: 0.42, SH: 0.4, size: 0.97 },
    crawler: { hip: 0.93, torso: 0.57, sw: 0.18, hw: 0.09, UA: 0.29, FA: 0.29, TH: 0.36, SH: 0.36, size: 0.95 },
    spitter: { hip: 0.97, torso: 0.62, sw: 0.18, hw: 0.09, UA: 0.3, FA: 0.3, TH: 0.45, SH: 0.42, size: 1.04 },
    tank: { hip: 1.02, torso: 0.86, sw: 0.4, hw: 0.17, UA: 0.44, FA: 0.44, TH: 0.45, SH: 0.44, size: 1.45 },
    exploder: { hip: 0.82, torso: 0.6, sw: 0.24, hw: 0.13, UA: 0.26, FA: 0.24, TH: 0.36, SH: 0.36, size: 1.05 },
    screamer: { hip: 1.08, torso: 0.6, sw: 0.165, hw: 0.08, UA: 0.36, FA: 0.36, TH: 0.5, SH: 0.47, size: 1.08 },
  };
  const DOG = G.ZED_DOG; DIM.dog = DOG.DIM; // its body and movement are in zombie-dog.js
  const restOf = (D) => {
    if (D === DOG.DIM) return DOG.rest();
    const sh = D.hip + D.torso * 0.9, th = D.hip - 0.04, out = [V(0, D.hip), V(0, D.hip + D.torso * 0.23), V(0, D.hip + D.torso * 0.58), V(0, D.hip + D.torso)];
    for (const s of [1, -1]) out.push(V(s * D.sw, sh), V(s * D.sw, sh - D.UA), V(s * D.sw, sh - D.UA - D.FA)); for (const s of [1, -1]) out.push(V(s * D.hw, th), V(s * D.hw, th - D.TH), V(s * D.hw, th - D.TH - D.SH)); return out;
  };

  /* ================= building a body ================= */
  const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
  const noise3 = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t) => t * t * (3 - 2 * t), a = f(x - X), b = f(y - Y), c = f(z - Z), L = G.lerp, h = (i, j, k) => hash(X + i, Y + j, Z + k); return L(L(L(h(0, 0, 0), h(1, 0, 0), a), L(h(0, 1, 0), h(1, 1, 0), a), b), L(L(h(0, 0, 1), h(1, 0, 1), a), L(h(0, 1, 1), h(1, 1, 1), a), b), c); };

  const build = (kind) => {
    const D = DIM[kind], R = restOf(D), set = { skin: [], cloth: [], glow: [] };
    const push = (to, g, color, w, uv) => { // w: a bone, or (x, y, z) -> [[bone, weight], ...]
      g = G.paintGeo(g, color, uv || 1); const p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const a = typeof w === 'number' ? [[w, 1]] : w(p.getX(i), p.getY(i), p.getZ(i)); let s = 0; for (const [, k] of a) s += k; a.forEach(([b, k], j) => { si[i * 4 + j] = b; sw[i * 4 + j] = k / s; }); }
      g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); set[to].push(g);
    };
    // rings: [y, rx, rz, dx, dz]; rag: how far the last ring is torn up and down
    const loft = (to, rings, x0, w, color, o = {}) => {
      const seg = o.seg || 12, pw = o.pw || 2.3, pos = [], uv = [], idx = [], n = rings.length; let run = 0;
      for (let j = 0; j < n; j++) { const [y, rx, rz, dx = 0, dz = 0] = rings[j]; if (j) run += Math.abs(y - rings[j - 1][0]); for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, c = Math.cos(a), s = Math.sin(a), e = 2 / pw, t = o.rag && j === n - 1 ? (hash(i % seg, kind.length, rings.length) - 0.5) * o.rag * 2 : 0; pos.push(x0 + dx + Math.sign(c) * Math.pow(Math.abs(c), e) * rx, y + t, dz + Math.sign(s) * Math.pow(Math.abs(s), e) * rz); uv.push((i / seg) * Math.max(1, Math.round((rx + rz) * 6)) * 0.5, run * 1.6); } }
      for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } if (rings[0][0] < rings[n - 1][0]) for (let k = 0; k < idx.length; k += 3) { const q = idx[k]; idx[k] = idx[k + 1]; idx[k + 1] = q; }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const N = g.attributes.normal; for (let j = 0; j < n; j++) { const a = j * (seg + 1), b = a + seg, nx = N.getX(a) + N.getX(b), ny = N.getY(a) + N.getY(b), nz = N.getZ(a) + N.getZ(b), l = Math.hypot(nx, ny, nz) || 1; N.setXYZ(a, nx / l, ny / l, nz / l); N.setXYZ(b, nx / l, ny / l, nz / l); } push(to, g, color, w);
    };
    // Shapes placed relative to a bone. o: rx, ry, rz turn the shape first; w: weights instead of the bone
    const put = (to, g, bone, x, y, z, color, o = {}) => { if (o.rz) g.rotateZ(o.rz); if (o.rx) g.rotateX(o.rx); if (o.ry) g.rotateY(o.ry); const r = R[B[bone]]; g.translate(r.x + x, r.y + y, r.z + z); push(to, g, color, o.w || B[bone], o.uv || 1); };
    const ball = (to, bone, x, y, z, rx, ry, rz, color, o = {}) => { const g = new T.SphereGeometry(1, o.seg || 10, o.seg2 || 7); g.scale(rx, ry, rz); put(to, g, bone, x, y, z, color, o); };
    const box = (to, bone, x, y, z, w, h, d, color, o = {}) => put(to, new T.RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.3), bone, x, y, z, color, o);
    const spike = (to, bone, x, y, z, r, len, color, o = {}) => put(to, new T.ConeGeometry(r, len, o.seg || 5), bone, x, y, z, color, o); // points up before turning
    const rod = (to, bone, x, y, z, r, len, color, o = {}) => put(to, new T.CylinderGeometry(o.r2 === undefined ? r : o.r2, r, len, o.seg || 7), bone, x, y, z, color, o);

    const hipY = D.hip, neckY = D.hip + D.torso, at = (t) => hipY + D.torso * t, skirt = kind === 'screamer' || kind === 'spitter', trunk = (x, y) => { const t = (y - hipY) / D.torso; // coats and gowns move with the legs
      if (y < hipY - 0.09 && skirt) { const l = G.smooth(0.09, 0.55, hipY - y) * 0.62, r = G.smooth(-0.1, 0.1, x); return [[B.hips, 1 - l], [B.thighR, l * r], [B.thighL, l * (1 - r)]]; } return t < 0.02 ? [[B.hips, 1]] : t < 0.25 ? [[B.hips, 1 - G.smooth(0.02, 0.25, t)], [B.spine, G.smooth(0.02, 0.25, t)]] : [[B.spine, 1 - G.smooth(0.3, 0.6, t)], [B.chest, G.smooth(0.3, 0.6, t)]]; };
    const torso = (to, rings, color, o = {}) => loft(to, rings.map(([t, ...r]) => [at(t), ...r]), 0, trunk, color, { seg: 16, pw: 2.5, ...o });
    // r: radii at the shoulder, upper arm, elbow, forearm, wrist
    const arm = (to, s, r, color, o = {}) => { const k = s > 0 ? 'R' : 'L', u = B['uarm' + k], f = B['farm' + k], y = R[u].y, e = y - D.UA, h = e - D.FA, w = (x, q) => (q > y - 0.07 ? [[B.chest, G.smooth(y - 0.06, y + 0.07, q) * 0.7], [u, 1 - G.smooth(y - 0.06, y + 0.07, q) * 0.7]] : q > e - 0.05 && q < e + 0.05 ? [[f, 1 - G.smooth(e - 0.05, e + 0.05, q)], [u, G.smooth(e - 0.05, e + 0.05, q)]] : q > e ? [[u, 1]] : [[f, 1]]), all = [[y + r[0] * 0.8, r[0] * 0.55, r[0] * 0.6, -s * r[0] * 0.5], [y + r[0] * 0.3, r[0] * 0.98, r[0]], [y - D.UA * 0.4, r[1], r[1] * 1.05], [e + 0.05, r[2] * 1.02, r[2] * 1.05], [e, r[2], r[2]], [e - 0.05, r[2] * 1.02, r[2] * 1.04], [e - D.FA * 0.4, r[3], r[3] * 1.04], [h + 0.01, r[4], r[4] * 1.05]], cut = o.cut || all.length; loft(to, all.slice(0, cut), s * D.sw, w, color, { rag: o.rag }); };
    const leg = (to, s, r, color, o = {}) => { const k = s > 0 ? 'R' : 'L', th = B['thigh' + k], sh = B['shin' + k], y = R[th].y, n = y - D.TH, a = n - D.SH, w = (x, q) => (q > y - 0.04 ? [[B.hips, G.smooth(y - 0.05, y + 0.06, q)], [th, 1 - G.smooth(y - 0.05, y + 0.06, q)]] : q > n - 0.06 && q < n + 0.06 ? [[sh, 1 - G.smooth(n - 0.06, n + 0.06, q)], [th, G.smooth(n - 0.06, n + 0.06, q)]] : q > n ? [[th, 1]] : [[sh, 1]]), all = [[y + 0.05, r[0] * 0.75, r[0] * 0.95, -s * 0.01], [y - 0.03, r[0], r[0] * 1.08], [y - D.TH * 0.45, r[1], r[1] * 1.08], [n + 0.06, r[2] * 1.02, r[2] * 1.05], [n, r[2], r[2] * 1.04, 0, -0.005], [n - 0.06, r[2] * 0.97, r[2] * 1.02], [n - D.SH * 0.4, r[3], r[3] * 1.12, 0, 0.008], [a + 0.05, r[4], r[4] * 1.1]], cut = o.cut || all.length; loft(to, all.slice(0, cut), s * D.hw, w, color, { rag: o.rag }); };
    const foot = (to, s, k, color) => { const n = 'foot' + (s > 0 ? 'R' : 'L'); ball(to, n, 0, 0.005, 0.01, 0.045 * k, 0.055 * k, 0.055 * k, color); box(to, n, 0, -0.03, -0.055 * k, 0.085 * k, 0.06, 0.2 * k, color); };
    const hand = (s, k, color, claw, len = 0.05, curl = 0.5) => { const n = 'hand' + (s > 0 ? 'R' : 'L'); ball('skin', n, 0, -0.04 * k, 0, 0.03 * k, 0.05 * k, 0.042 * k, color); for (let i = 0; i < 4; i++) { const z = (-0.036 + i * 0.024) * k; rod('skin', n, -s * 0.004, -0.1 * k, z, 0.009 * k, 0.07 * k, color, { r2: 0.011 * k, rz: -s * curl * 0.4 }); if (claw) spike('skin', n, -s * (0.012 + 0.018 * curl) * k, -(0.135 + len * 0.4) * k, z, 0.0085 * k, len * k, claw, { rz: Math.PI - s * curl * 0.5 }); } rod('skin', n, -s * 0.012 * k, -0.055 * k, -0.05 * k, 0.01 * k, 0.06 * k, color, { rx: 0.6 }); };
    // A head facing -Z. gape: how far the jaw hangs open
    const skull = (o) => {
      const c = o.skin, k = o.k || 1, dz = o.z || 0, dy = o.y || 0, g = o.gape || 0.03; ball('skin', 'head', 0, 0.12 * k + dy, dz, 0.082 * k, 0.105 * k, 0.1 * k, c, { seg: 16, seg2: 12, uv: 2 }); ball('skin', 'head', 0, 0.075 * k + dy, dz - 0.035 * k, 0.062 * k, 0.055 * k, 0.06 * k, c, { seg: 12, seg2: 8 });
      box('skin', 'head', 0, 0.137 * k + dy, dz - 0.083 * k, 0.12 * k, 0.026 * k, 0.034 * k, c); for (const s of [1, -1]) { ball('skin', 'head', s * 0.033 * k, 0.116 * k + dy, dz - 0.08 * k, 0.023 * k, 0.02 * k, 0.02 * k, 0x140c0a); ball('glow', 'head', s * 0.033 * k, 0.116 * k + dy, dz - 0.094 * k, 0.0105 * k, 0.0095 * k, 0.008 * k, o.eye, { seg: 7, seg2: 5 }); ball('skin', 'head', s * 0.052 * k, 0.085 * k + dy, dz - 0.062 * k, 0.018 * k, 0.03 * k, 0.03 * k, c); if (!o.noEar) box('skin', 'head', s * 0.084 * k, 0.108 * k + dy, dz + 0.008, 0.014 * k, 0.045 * k, 0.03 * k, c, { ry: s * 0.4 }); }
      ball('skin', 'head', 0, 0.086 * k + dy, dz - 0.098 * k, 0.012 * k, 0.015 * k, 0.01 * k, 0x1c0f0c); const my = (0.058 - g * 0.5) * k + dy; ball('skin', 'head', 0, my, dz - 0.078 * k, 0.034 * k, (0.014 + g * 0.5) * k, 0.026 * k, o.mouth || 0x240806); ball('skin', 'head', 0, my - (0.02 + g * 0.55) * k, dz - 0.062 * k, 0.046 * k, 0.02 * k, 0.046 * k, c); // jaw
      for (let i = -2; i < 3; i++) { const x = i * 0.0125 * k; spike('skin', 'head', x, my + (0.01 + g * 0.42) * k, dz - (0.1 - Math.abs(i) * 0.003) * k, 0.006 * k, 0.017 * k, 0xc9bf98, { rx: Math.PI, seg: 4 }); spike('skin', 'head', x * 1.05, my - (0.006 + g * 0.42) * k, dz - (0.1 - Math.abs(i) * 0.003) * k, 0.006 * k, 0.015 * k, 0xbfb388, { seg: 4 }); }
      const y0 = R[B.head].y, nr = o.neck || 0.05; loft('skin', [[y0 + 0.07 * k + dy, nr * 0.95, nr, 0, dz * 0.6 + 0.01], [y0 - 0.02, nr, nr * 1.05, 0, 0.005], [y0 - 0.09, nr * 1.5, nr * 1.35]], 0, (x, y) => [[B.head, G.smooth(y0 - 0.05, y0 + 0.04, y)], [B.chest, 1 - G.smooth(y0 - 0.05, y0 + 0.04, y)]], c);
    };
    const wound = (bone, x, y, z, r, n = 4) => { ball('skin', bone, x, y, z, r, r * 1.2, r * 0.45, 0x3d0c0a, { ry: Math.atan2(x, -z) }); for (let i = 0; i < n; i++) rod('skin', bone, x * 1.04, y + (i / (n - 1) - 0.5) * r * 1.9, z * 1.06, 0.008, r * 1.5, 0xc4b591, { rz: Math.PI / 2 + 0.1, ry: Math.atan2(x, -z) }); }; // torn open, ribs showing

    BODY[kind]({ D, R, push, torso, arm, leg, foot, hand, skull, wound, ball, box, spike, rod, loft, at, hipY, neckY });

    // dirt, bruises and blood, painted over everything but the glowing parts
    const L = LOOK[kind], dirty = (list) => { for (const g of list) { const p = g.attributes.position, c = g.attributes.color; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = noise3(x * 11 + 5, y * 11, z * 11 + 3), m = noise3(x * 27, y * 27 + 9, z * 27), k = (0.62 + 0.6 * n) * (y < 0.35 ? 0.68 + y * 0.9 : 1), up = (y - hipY) / D.torso, b = G.clamp((n * 0.6 + m * 0.4 - (0.62 - L.blood * 0.3 * (z < 0 ? 1.15 : 0.6) * (up > 0.35 || (Math.abs(x) > D.sw * 0.85 && y > hipY - 0.4) ? 1 : up > 0 ? 0.5 : 0.1))) * 7, 0, 0.9); c.setXYZ(i, G.lerp(c.getX(i) * k, L.gore[0], b), G.lerp(c.getY(i) * k, L.gore[1], b), G.lerp(c.getZ(i) * k, L.gore[2], b)); } } };
    dirty(set.skin); dirty(set.cloth); for (const g of set.glow) { const p = g.attributes.position, c = g.attributes.color, n = g.attributes.normal; if (p.count < 300) continue; for (let i = 0; i < p.count; i++) { const v = Math.abs(noise3(p.getX(i) * 24, p.getY(i) * 24, p.getZ(i) * 24) - 0.5) * 2, k = 0.16 + 1.15 * Math.pow(v, 0.8) * (0.35 + 0.65 * Math.max(0, Math.abs(n.getZ(i)))); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } } // the big glowing sacs have veins
    const parts = [set.skin, set.cloth.length ? set.cloth : null, set.glow].map((l) => (l ? T.mergeGeometries(l) : null)), g = T.mergeGeometries(parts.filter(Boolean), true); g.userData = { cloth: !!parts[1], rest: R }; g.boundingSphere = new T.Sphere(V(0, 1, 0), 2); return g;
  };

  // gore: colour of its blood (linear), blood: how much of it is on the body, glow: brightness of eyes and glowing parts
  const LOOK = {
    walker: { gore: [0.09, 0.008, 0.006], blood: 0.55, glow: 2.2, tints: [0xffffff, 0xd8c7b2, 0xb9cfd8, 0xd9b0a2] },
    runner: { gore: [0.12, 0.006, 0.005], blood: 0.55, glow: 3 },
    crawler: { gore: [0.08, 0.005, 0.006], blood: 1.1, glow: 2.6 },
    spitter: { gore: [0.12, 0.3, 0.02], blood: 0.55, glow: 2.4 },
    tank: { gore: [0.05, 0.006, 0.005], blood: 0.5, glow: 4 },
    exploder: { gore: [0.24, 0.05, 0.008], blood: 0.5, glow: 2 },
    screamer: { gore: [0.05, 0.004, 0.012], blood: 0.7, glow: 3.2 },
  };

  const BODY = {
    // An ordinary person in torn work clothes, one sleeve gone.
    walker({ torso, arm, leg, foot, hand, skull, wound, box, ball }) {
      const s = 0x9aa57f; torso('skin', [[-0.12, 0.13, 0.1], [0, 0.155, 0.112], [0.25, 0.138, 0.098], [0.55, 0.16, 0.108], [0.8, 0.172, 0.108], [0.92, 0.14, 0.09], [1, 0.07, 0.065]], s);
      torso('cloth', [[0.985, 0.085, 0.078], [0.93, 0.155, 0.1], [0.8, 0.185, 0.122], [0.55, 0.174, 0.124], [0.25, 0.158, 0.114], [0.02, 0.176, 0.13], [-0.13, 0.182, 0.136]], 0x93abb6, { rag: 0.05 }); box('cloth', 'chest', 0.004, -0.03, -0.122, 0.02, 0.3, 0.012, 0x3c474d);
      arm('skin', 1, [0.066, 0.05, 0.042, 0.044, 0.03], s); arm('skin', -1, [0.066, 0.05, 0.042, 0.044, 0.03], s); arm('cloth', -1, [0.076, 0.063, 0.055, 0.053, 0.04], 0x93abb6, { cut: 7, rag: 0.05 }); arm('cloth', 1, [0.076, 0.064, 0.056], 0x93abb6, { cut: 3, rag: 0.045 });
      for (const q of [1, -1]) { leg('cloth', q, [0.092, 0.083, 0.066, 0.062, 0.058], 0x45423d); foot('cloth', q, 1, q > 0 ? 0x2b2320 : 0x8f9a76); hand(q, 1, s, 0x6a5f43, 0.03, 0.7); }
      torso('cloth', [[0.045, 0.166, 0.122], [-0.02, 0.17, 0.126]], 0x241c17); skull({ skin: s, eye: 0xffe9a0, gape: 0.03, neck: 0.052 }); ball('cloth', 'head', 0.012, 0.165, 0.018, 0.083, 0.07, 0.096, 0x2c231b, { seg: 12 }); wound('chest', 0.1, -0.09, -0.115, 0.055);
    },
    // Skinned muscle, spine poking out, long claws.
    runner({ D, torso, arm, leg, foot, hand, skull, wound, spike, ball, box }) {
      const s = 0xb2685a, m = 0x8e3f36; torso('skin', [[-0.12, 0.11, 0.09], [0, 0.128, 0.095], [0.22, 0.104, 0.078], [0.42, 0.125, 0.095], [0.7, 0.158, 0.108], [0.9, 0.135, 0.085], [1, 0.06, 0.058]], s);
      for (let i = 0; i < 5; i++) for (const q of [1, -1]) box('skin', 'chest', q * 0.066, -0.1 + i * 0.045, -0.098 + Math.abs(i - 2) * 0.004, 0.085, 0.013, 0.02, 0xd3b8a0, { rz: q * 0.22, ry: -q * 0.35 }); for (const q of [1, -1]) ball('skin', 'chest', q * 0.07, 0.11, -0.085, 0.062, 0.04, 0.026, m);
      for (let i = 0; i < 7; i++) spike('skin', i < 2 ? 'spine' : 'chest', 0, i < 2 ? 0.02 + i * 0.09 : -0.12 + (i - 2) * 0.075, 0.115 - Math.abs(i - 4) * 0.006, 0.018, 0.075, 0xcdbd9a, { rx: 1.1 });
      for (const q of [1, -1]) { arm('skin', q, [0.062, 0.043, 0.034, 0.037, 0.024], q > 0 ? s : m); leg('skin', q, [0.082, 0.07, 0.05, 0.052, 0.034], q > 0 ? m : s); leg('cloth', q, [0.1, 0.09, 0.074], 0x34373f, { cut: 4, rag: 0.05 }); foot('skin', q, 0.95, s); hand(q, 1.05, m, 0x2a1d16, 0.075, 0.4); } torso('cloth', [[0.06, 0.134, 0.1], [-0.06, 0.138, 0.112], [-0.19, 0.1, 0.1]], 0x34373f);
      skull({ skin: s, eye: 0xff7a2a, gape: 0.05, neck: 0.044, noEar: true, z: -0.015 }); wound('spine', -0.09, 0.03, -0.07, 0.045);
    },
    // The upper half of a person: one leg is a stump, the other trails behind.
    crawler({ torso, arm, leg, foot, hand, skull, wound, ball, rod, box }) {
      const s = 0x8b9aa3; torso('skin', [[-0.14, 0.12, 0.09], [0, 0.145, 0.1], [0.25, 0.125, 0.085], [0.55, 0.15, 0.1], [0.8, 0.168, 0.105], [0.92, 0.135, 0.088], [1, 0.066, 0.062]], s);
      torso('cloth', [[0.95, 0.14, 0.098], [0.8, 0.18, 0.116], [0.55, 0.164, 0.112], [0.36, 0.15, 0.104]], 0x7a4a2c, { rag: 0.06 }); arm('skin', 1, [0.068, 0.053, 0.044, 0.048, 0.032], s); arm('skin', -1, [0.068, 0.053, 0.044, 0.048, 0.032], s);
      leg('cloth', 1, [0.088, 0.08, 0.068], 0x3a3f4a, { cut: 4, rag: 0.05 }); ball('skin', 'thighR', 0, -0.3, 0, 0.055, 0.05, 0.055, 0x4a0d0b); rod('skin', 'thighR', 0, -0.36, 0, 0.018, 0.1, 0xcdbfa0); leg('cloth', -1, [0.088, 0.08, 0.064, 0.06, 0.05], 0x3a3f4a); foot('skin', -1, 0.95, s);
      for (let i = 0; i < 4; i++) rod('skin', 'hips', -0.05 + i * 0.035, -0.16 - (i % 2) * 0.05, 0.02, 0.016, 0.2, 0x6d1a18, { rz: (i - 1.5) * 0.25 }); for (const q of [1, -1]) hand(q, 1.1, s, 0x3a332a, 0.05, 0.2); torso('cloth', [[0.05, 0.15, 0.106], [-0.04, 0.152, 0.108]], 0x1e1a18);
      skull({ skin: s, eye: 0xff5040, gape: 0.045, neck: 0.05 }); ball('cloth', 'head', -0.02, 0.17, 0.02, 0.07, 0.055, 0.09, 0x4b4038, { seg: 10 }); wound('chest', -0.1, -0.12, 0.095, 0.06);
    },
    // Swollen glowing throat and belly, long neck, yellow raincoat.
    spitter({ torso, arm, leg, foot, hand, skull, ball, box, R }) {
      const s = 0xa3b05a, y = 0xb99a35; torso('skin', [[-0.12, 0.12, 0.1], [0, 0.145, 0.112], [0.25, 0.14, 0.125, 0, -0.02], [0.5, 0.15, 0.12, 0, -0.012], [0.8, 0.16, 0.112], [0.92, 0.13, 0.09], [1, 0.066, 0.066]], s);
      torso('cloth', [[0.95, 0.15, 0.1, 0, 0.018], [0.8, 0.185, 0.12, 0, 0.02], [0.5, 0.175, 0.125, 0, 0.02], [0.2, 0.18, 0.13, 0, 0.024], [-0.05, 0.205, 0.15, 0, 0.026], [-0.42, 0.23, 0.175, 0, 0.03]], y, { rag: 0.07 }); ball('skin', 'spine', 0, 0.07, -0.125, 0.105, 0.13, 0.045, s, { seg: 14 }); ball('glow', 'spine', 0, 0.07, -0.13, 0.088, 0.113, 0.062, 0x4fd41c, { seg: 18, seg2: 14 }); // belly
      ball('glow', 'head', 0, 0.0, -0.06, 0.066, 0.078, 0.062, 0x4fd41c, { seg: 18, seg2: 14 }); ball('glow', 'head', 0, -0.075, -0.075, 0.05, 0.05, 0.045, 0x4fd41c, { seg: 18, seg2: 12 });
      for (const [x, yy, z, r] of [[0.08, 0.12, 0.13, 0.045], [-0.06, 0.05, 0.14, 0.055], [0.02, -0.04, 0.14, 0.04], [-0.11, 0.14, 0.11, 0.032]]) { ball('skin', 'chest', x, yy, z, r * 1.25, r * 1.2, r, s); ball('glow', 'chest', x, yy, z + r * 0.35, r * 0.8, r * 0.8, r * 0.85, 0x4fd41c); }
      for (const q of [1, -1]) { arm('skin', q, [0.058, 0.044, 0.037, 0.04, 0.027], s); arm('cloth', q, [0.074, 0.066, 0.062], y, { cut: 4, rag: 0.05 }); leg('cloth', q, [0.086, 0.076, 0.06, 0.058, 0.052], 0x3d4433); foot('cloth', q, 1.05, 0x26301f); hand(q, 1.05, s, 0x53611f, 0.045, 0.3); }
      skull({ skin: s, eye: 0xb6ff4a, gape: 0.075, neck: 0.056, mouth: 0x274a0c, z: -0.02, noEar: true });
    },
    // A wall of muscle with steel bolted on.
    tank({ D, torso, arm, leg, foot, hand, skull, ball, box, rod, spike }) {
      const s = 0x85766a, d = 0x5f5148, st = 0x596067; torso('skin', [[-0.12, 0.2, 0.17], [0, 0.235, 0.19], [0.2, 0.235, 0.195, 0, -0.01], [0.45, 0.31, 0.235, 0, -0.01], [0.7, 0.4, 0.265], [0.88, 0.37, 0.24, 0, 0.02], [0.98, 0.2, 0.16, 0, 0.01], [1.02, 0.1, 0.1]], s, { seg: 20 });
      for (const q of [1, -1]) { ball('skin', 'chest', q * 0.17, 0.08, -0.2, 0.17, 0.12, 0.09, s, { seg: 12 }); ball('skin', 'chest', q * 0.24, 0.27, 0.03, 0.18, 0.13, 0.17, d, { seg: 12 }); for (let i = 0; i < 3; i++) ball('skin', 'spine', q * 0.07, -0.02 + i * 0.1, -0.2, 0.07, 0.05, 0.04, s); }
      for (const q of [1, -1]) { arm('skin', q, [0.17, 0.135, 0.105, 0.14, 0.095], q > 0 ? s : d); leg('cloth', q, [0.165, 0.15, 0.115, 0.12, 0.095], 0x33343a); foot('cloth', q, 1.75, 0x1f1d1c); const h = q > 0 ? 'handR' : 'handL', c = q > 0 ? s : d; ball('skin', h, 0, -0.07, 0, 0.1, 0.13, 0.13, c, { seg: 12 }); for (let i = 0; i < 4; i++) { const z = -0.092 + i * 0.061; box('skin', h, -q * 0.015, -0.185, z, 0.13, 0.075, 0.056, c, { rz: q * 0.12 }); box('skin', h, -q * 0.085, -0.14, z, 0.05, 0.1, 0.052, c); box('skin', h, q * 0.052, -0.165, z, 0.05, 0.075, 0.056, 0x3f342b); } box('skin', h, -q * 0.05, -0.1, -0.13, 0.07, 0.12, 0.055, c, { rx: 0.35 }); }
      box('cloth', 'chest', 0.02, -0.06, -0.265, 0.36, 0.26, 0.04, st, { rx: 0.1 }); box('cloth', 'chest', 0.02, -0.06, -0.29, 0.3, 0.04, 0.03, 0x343a3f, { rx: 0.1 }); for (const [x, y] of [[-0.13, 0.04], [0.17, 0.04], [-0.13, -0.16], [0.17, -0.16]]) rod('cloth', 'chest', x, y, -0.29, 0.016, 0.03, 0x23272a, { rx: Math.PI / 2 });
      box('cloth', 'uarmR', 0.09, 0.02, 0, 0.09, 0.34, 0.34, st, { rz: 0.25 }); box('cloth', 'uarmR', 0.12, 0.13, 0, 0.12, 0.05, 0.36, 0x7e3a22, { rz: 0.25 }); for (let i = -1; i < 2; i++) spike('cloth', 'uarmR', 0.17, 0.12, i * 0.11, 0.03, 0.16, 0x7b8389, { rz: -0.9 }); box('cloth', 'farmL', -0.05, -0.2, 0, 0.12, 0.26, 0.24, st, { rz: -0.05 }); box('cloth', 'thighR', 0.09, -0.16, -0.05, 0.1, 0.24, 0.22, st);
      for (let i = 0; i < 12; i++) rod('cloth', 'chest', -0.3 + i * 0.052, 0.24 - i * 0.045, -0.24 - Math.sin(i / 11 * 3.14) * 0.055, 0.02, 0.05, 0x2b2f32, { rz: 0.85, rx: i & 1 ? 0.5 : -0.5 }); rod('cloth', 'hips', 0, 0.0, 0, 0.245, 0.09, 0x2a241f, { seg: 18 }); for (const [x, y, z, a] of [[0.13, 0.26, 0.22, 0.4], [-0.16, 0.2, 0.24, -0.3], [0.02, 0.1, 0.26, 0.1]]) rod('cloth', 'chest', x, y, z, 0.017, 0.4, 0x6d4630, { rx: -0.7, rz: a });
      skull({ skin: 0x9b8a7b, eye: 0xff2a12, gape: 0.04, neck: 0.12, k: 1.12, y: 0.0, z: -0.08 }); box('cloth', 'head', 0, 0.15, -0.05, 0.2, 0.1, 0.2, st); box('cloth', 'head', 0, 0.055, -0.185, 0.13, 0.05, 0.05, st);
    },
    // A bloated body full of something that wants out.
    exploder({ torso, arm, leg, foot, hand, skull, ball, box }) {
      const s = 0xb48a86; torso('skin', [[-0.18, 0.15, 0.14], [-0.05, 0.25, 0.25, 0, -0.03], [0.15, 0.325, 0.34, 0, -0.07], [0.38, 0.34, 0.35, 0, -0.075], [0.6, 0.29, 0.28, 0, -0.04], [0.8, 0.23, 0.18, 0, -0.01], [0.93, 0.16, 0.12], [1, 0.08, 0.078]], s, { seg: 20, pw: 2.1 });
      torso('cloth', [[0.95, 0.17, 0.125, 0, 0.01], [0.8, 0.25, 0.19, 0, 0.005], [0.62, 0.3, 0.28, 0, -0.03]], 0x8a8f86, { rag: 0.07, seg: 20, pw: 2.1 });
      const boil = (b, x, y, z, r) => { const l = Math.hypot(x, z) || 1, X = x / l, Z = z / l; ball('skin', b, x - X * r * 0.55, y, z - Z * r * 0.55, r * 1.3, r * 1.25, r * 1.3, 0x9a5a4c); ball('glow', b, x + X * r * 0.12, y, z + Z * r * 0.12, r * 0.9, r * 0.9, r * 0.9, 0xff7a1c, { seg: 18, seg2: 12 }); };
      for (const [x, y, z, r] of [[0.12, 0.05, -0.38, 0.06], [-0.13, 0.12, -0.36, 0.075], [0.02, -0.06, -0.4, 0.045], [0.25, 0.1, -0.23, 0.05], [-0.27, 0.0, -0.2, 0.055], [0.05, 0.2, -0.36, 0.05], [-0.03, 0.02, -0.41, 0.032]]) boil('spine', x, y, z, r); for (const [x, y, z, r] of [[0.14, -0.02, 0.2, 0.06], [-0.12, 0.02, 0.19, 0.07], [0.0, -0.12, 0.25, 0.055], [0.17, 0.14, -0.08, 0.04]]) boil('chest', x, y, z, r); boil('head', 0.055, 0.17, 0.02, 0.035); boil('uarmL', -0.06, -0.08, 0, 0.035);
      for (const q of [1, -1]) { arm('skin', q, [0.085, 0.072, 0.056, 0.058, 0.04], s); leg('cloth', q, [0.13, 0.115, 0.088, 0.082, 0.07], 0x4a4f58); foot('cloth', q, 1.15, 0x27221e); hand(q, 1.05, s, 0x6a4a3a, 0.02, 0.4); } torso('cloth', [[-0.06, 0.25, 0.245, 0, -0.028], [-0.16, 0.2, 0.19, 0, -0.01], [-0.24, 0.16, 0.15]], 0x4a4f58, { seg: 20, pw: 2.1 });
      skull({ skin: s, eye: 0xffa040, gape: 0.04, neck: 0.075, k: 1.02, z: -0.03 });
    },
    // Tall, pale and thin, long black hair, a torn gown and a mouth that opens far too wide.
    screamer({ torso, arm, leg, foot, hand, skull, ball, box, loft, R, D }) {
      const s = 0xdcd6cb, w = 0xc6beb0; torso('skin', [[-0.12, 0.1, 0.08], [0, 0.12, 0.09], [0.25, 0.095, 0.07], [0.55, 0.125, 0.085], [0.8, 0.145, 0.09], [0.92, 0.115, 0.075], [1, 0.05, 0.05]], s); torso('cloth', [[0.94, 0.12, 0.085], [0.8, 0.158, 0.104], [0.55, 0.14, 0.1], [0.25, 0.122, 0.095], [0, 0.155, 0.12], [-0.25, 0.185, 0.145], [-0.7, 0.215, 0.18], [-1.1, 0.24, 0.2]], w, { rag: 0.13 });
      for (const q of [1, -1]) { arm('skin', q, [0.05, 0.035, 0.028, 0.031, 0.021], s); leg('skin', q, [0.07, 0.056, 0.04, 0.042, 0.028], s); foot('skin', q, 0.9, s); hand(q, 1.35, s, 0x2a2230, 0.095, 0.15); }
      skull({ skin: s, eye: 0xc060ff, gape: 0.1, neck: 0.036, mouth: 0x12030f, noEar: true }); ball('glow', 'head', 0, 0.012, -0.066, 0.02, 0.034, 0.02, 0x7a22c0); const y = R[B.head].y; ball('cloth', 'head', 0, 0.145, 0.02, 0.094, 0.095, 0.106, 0x15120f, { seg: 14 });
      loft('cloth', [[y + 0.17, 0.09, 0.075, 0, 0.045], [y + 0.05, 0.105, 0.07, 0, 0.055], [y - 0.1, 0.11, 0.05, 0, 0.095], [y - 0.3, 0.1, 0.035, 0, 0.12]], 0, (x, q) => [[B.head, G.smooth(y - 0.2, y, q)], [B.chest, 1 - G.smooth(y - 0.2, y, q)]], 0x15120f, { rag: 0.09, seg: 14 }); for (const q of [1, -1]) loft('cloth', [[y + 0.18, 0.02, 0.03, 0, -0.045], [y + 0.02, 0.022, 0.03, q * 0.01, -0.055], [y - 0.16, 0.018, 0.02, q * 0.015, -0.075]], q * 0.075, B.head, 0x15120f, { rag: 0.06, seg: 6 });
    },
  };
  LOOK.dog = DOG.LOOK; BODY.dog = DOG.body;
  const GEO = {}; G.warmZombies = () => { // during loading: one of each is built and drawn once, so that nothing hitches when they first appear
    const all = KINDS.map((k) => { GEO[k] = GEO[k] || build(k); const m = new ZedModel(k); m.animate({ x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, act: 0, dt: 0.02 }); return [k, m]; }); return () => { for (const [k, m] of all) { m.root.visible = false; (G.bots.free[k] = G.bots.free[k] || []).push(m); } };
  };

  /* ================= how each kind stands and moves ================= */
  // lean: body forward, stride: metres per two steps, roll: side to side, drop: how far the knees are bent
  // R/L: where the hands hang, from the shoulder (right, up, ahead), swing: how much the arms move with the steps
  const STYLE = {
    walker: { lean: 0.16, stride: 1.05, lift: 0.05, roll: 0.09, drop: 0.03, R: [0.0, -0.1, 0.46], L: [0.04, -0.4, 0.2], swing: 0.05, head: 0.12, tilt: 0.22, wide: 0.02, limp: 0.55 },
    runner: { lean: 0.62, stride: 2.5, lift: 0.19, roll: 0.05, drop: 0.09, R: [0.1, -0.3, 0.12], L: [0.1, -0.3, 0.12], swing: 0.3, head: -0.12, tilt: 0.05, wide: 0.02, limp: 0 },
    spitter: { lean: 0.3, stride: 1.4, lift: 0.07, roll: 0.05, drop: 0.05, R: [0.1, -0.42, 0.22], L: [0.1, -0.42, 0.22], swing: 0.07, head: -0.16, tilt: 0, wide: 0.02, limp: 0.1 },
    tank: { lean: 0.32, stride: 1.75, lift: 0.1, roll: 0.075, drop: 0.09, R: [0.2, -0.72, 0.12], L: [0.2, -0.72, 0.12], swing: 0.2, head: -0.05, tilt: 0, wide: 0.1, limp: 0 },
    exploder: { lean: -0.05, stride: 1.05, lift: 0.07, roll: 0.13, drop: 0.03, R: [0.24, -0.36, 0.12], L: [0.24, -0.36, 0.12], swing: 0.06, head: 0.1, tilt: 0, wide: 0.05, limp: 0 },
    screamer: { lean: 0.05, stride: 1.5, lift: 0.05, roll: 0.03, drop: 0.0, R: [0.16, -0.62, 0.14], L: [0.16, -0.62, 0.14], swing: 0.03, head: 0.1, tilt: -0.15, wide: 0, limp: 0 },
    crawler: { stride: 0.95 }, dog: DOG.STYLE,
  };
  const E = new T.Euler(0, 0, 0, 'YXZ'), hq = Q(), sq = Q(), cq = Q(), yq = Q(), t1 = V(), t2 = V(), t3 = V(), pole = V(), tgt = V(), DOWN = V(0, -1, 0), curve = (t, k) => { if (t <= k[0][0]) return k[0][1]; for (let i = 0; i < k.length - 1; i++) if (t < k[i + 1][0]) return G.lerp(k[i][1], k[i + 1][1], G.smooth(k[i][0], k[i + 1][0], t)); return k[k.length - 1][1]; };
  const wind = (kind, act) => { const K = S.TYPES[kind]; return act === ACT.SPIT ? K.spitWindup : act === ACT.SCREAM ? K.screamWindup : K.windup; };

  const P0 = G.Soldier.prototype;
  class ZedModel {
    constructor(kind) {
      this.team = this.kind = kind; this.dim = DIM[kind]; this.size = this.dim.size; this.style = STYLE[kind]; const g = GEO[kind] || (GEO[kind] = build(kind)), rest = (this.rest = g.userData.rest); this.mats = [G.makeMat('dyn', 'plaster', { rough: 0.85, bump: 0.8, rim: true })]; if (g.userData.cloth) this.mats.push(G.makeMat('dyn', 'fabric', { rough: 0.95, bump: 0.7, rim: true })); this.gmat = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
      this.root = new T.Group(); this.bones = rest.map((r) => { const b = new T.Bone(); b.position.copy(r); return b; }); this.mesh = new T.SkinnedMesh(g, [...this.mats, this.gmat]); for (const b of this.bones) this.mesh.add(b); this.mesh.bind(new T.Skeleton(this.bones, rest.map((r) => new T.Matrix4().makeTranslation(-r.x, -r.y, -r.z))), new T.Matrix4()); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.boundingSphere = new T.Sphere(V(0, 0.9, 0), 2.1); this.root.add(this.mesh);
      this.gunPivot = {}; this.knife = {}; this.p = rest.map((r) => r.clone()); this.hp = rest.map(() => V()); this.hq = rest.map(() => Q()); this.rag = null; if (kind === 'dog') this.skullAt = DOG.skullAt; G.view.scene.add(this.root); this.fresh();
    }
    fresh() { this.rag = null; this.root.visible = true; this.j = { phase: Math.random() * 6, act: 0, at: 0, side: 1, flinch: 0, amb: -1, ambT: 0, run: 0, buff: 0, hold: 0, wob: Math.random() * 9, fade: 1 }; for (const b of this.bones) b.scale.setScalar(1); if (LOOK[this.kind].tints && this.mats[1]) this.mats[1].color.set(G.pick(LOOK[this.kind].tints)); }
    // s: {x, y, z, yaw, vx, vz, act, buff, dt}. Poses are worked out facing -Z and turned to face yaw at the end.
    animate(s) {
      const j = this.j, D = this.dim, Y = this.style, dt = s.dt, p = this.p, b = this.bones, sp = Math.hypot(s.vx, s.vz), crawl = this.kind === 'crawler'; if (s.act !== j.act) { j.act = s.act; j.at = 0; if (s.act === ACT.HIT) j.side = -j.side; } j.at += dt; j.wob += dt; j.flinch = G.damp(j.flinch, 0, 7, dt); j.buff = G.damp(j.buff, s.buff ? 1 : 0, 6, dt); j.run = G.damp(j.run, G.clamp(sp / 0.7, 0, 1), 8, dt); const dog = this.kind === 'dog'; j.phase += (sp / (dog ? 0.8 + sp * 0.27 : Y.stride)) * TAU * dt; this.mesh.boundingSphere.radius = 2.1;
      const w = wind(this.kind, j.act) || 0.5, q = j.at / w, a = j.act, rise = a === ACT.RISE ? G.clamp(j.at / 0.85, 0, 1) : 1; this.root.position.set(s.x, s.y - (1 - G.smooth(0, 1, rise)) * (crawl || dog ? 0.8 : D.hip + D.torso + 0.25), s.z);
      // lift: arms raised before a blow (0..1), hit: the blow itself (0..1). It lands a little early, because what is on screen is a moment behind the server
      const lift = a === ACT.HIT ? curve(q, [[0, 0], [0.55, 1], [0.68, 1], [0.86, 0]]) : 0, hit = a === ACT.HIT ? curve(q, [[0.62, 0], [0.84, 1], [1.1, 1], [1.6, 0]]) : 0; (dog ? DOG.animate : crawl ? this.crawl : this.stand).call(this, s, j, D, Y, { a, q, lift, hit, rise, sp });
      j.hold = s.hold ? Math.min(1, j.hold + dt * 7) : Math.max(0, j.hold - dt * 6); if (s.hold) (dog ? DOG.hang : this.hang).call(this, s, j, D, a, q); if (j.hold > 0) { const k = G.smooth(0, 1, j.hold); for (let i = 0; i < 16; i++) { p[i].lerp(this.hp[i], k); b[i].quaternion.slerp(this.hq[i], k); } }
      yq.setFromAxisAngle(t1.set(0, 1, 0), s.yaw); for (let i = 0; i < 16; i++) { p[i].applyQuaternion(yq); b[i].quaternion.premultiply(yq); b[i].position.copy(p[i]); }
      const L = LOOK[this.kind], fuse = a === ACT.FUSE ? Math.min(1, q) : 0, puff = a === ACT.SPIT && q < 1 ? q : 0, k = L.glow * (1 + j.flinch * 0.6) * (this.kind === 'exploder' ? (0.8 + 0.25 * Math.sin(j.wob * 5)) * (1 + fuse * (2.4 + 2 * Math.sin(j.at * (18 + 34 * fuse)))) : 1 + puff * 1.3); this.gmat.color.setRGB(k * (1 + j.buff * 0.4), k * (1 - j.buff * 0.55), k * (1 + j.buff * 1.6)); this.light(s.x, s.y, s.z, dt);
      if (this.kind === 'exploder') { const z = 1 + fuse * (0.16 + 0.07 * Math.sin(j.at * 46)) + 0.02 * Math.sin(j.wob * 3); b[1].scale.setScalar(z); b[2].scale.setScalar(1 + (z - 1) * 0.6); } if (this.kind === 'spitter') b[3].scale.setScalar(1 + puff * 0.12);
    }
    stand(s, j, D, Y, { a, q, lift, hit, rise, sp }) {
      const p = this.p, b = this.bones, ph = j.phase, run = j.run, kind = this.kind, tank = kind === 'tank', shake = (a === ACT.FUSE ? 0.03 : a === ACT.SCREAM && q > 1 ? 0.012 : 0) + j.buff * 0.006, jx = shake * Math.sin(j.wob * 71), leap = a === ACT.LEAP || a === ACT.HOP ? 1 : 0, scream = a === ACT.SCREAM ? curve(q, [[0, 0], [0.9, 1], [2.1, 1], [2.4, 0]]) : 0, spit = a === ACT.SPIT ? curve(q, [[0, 0], [0.8, -1], [0.92, 1], [1.2, 0.8], [1.6, 0]]) : 0, limp = Math.max(0, Math.sin(ph)) * Y.limp * run, idle = Math.sin(j.wob * 1.7) * 0.02;
      const lean = Y.lean * (kind === 'runner' ? 0.45 + 0.55 * run : 1) + idle - lift * (tank ? 0.42 : 0.2) + hit * (tank ? 0.5 : 0.34) - j.flinch * 0.3 - scream * 0.32 + spit * 0.3 + leap * 0.3 + (a === ACT.FUSE ? -0.12 : 0), twist = Math.sin(ph) * 0.12 * run + (tank ? 0 : (lift * -0.4 + hit * 0.45) * j.side), roll = Math.sin(ph) * Y.roll * run + limp * 0.08;
      const hipY = D.hip - Y.drop - limp * 0.045 + Math.abs(Math.sin(ph)) * 0.03 * run * (kind === 'runner' ? 1.7 : 1) - (1 - rise) * 0.05, hip = p[0].set(roll * 0.35 + jx, hipY, lean * 0.12); hq.setFromEuler(E.set(-lean * 0.3, -twist * 0.5, -roll * 0.5)); sq.setFromEuler(E.set(-lean * 0.7, twist * 0.2, -roll * 0.2)); cq.setFromEuler(E.set(-lean * 1.15, twist, roll * 0.5));
      p[1].set(0, D.torso * 0.23, 0).applyQuaternion(hq).add(hip); p[2].set(0, D.torso * 0.35, 0).applyQuaternion(sq).add(p[1]); p[3].set(0, D.torso * 0.42, 0).applyQuaternion(cq).add(p[2]); b[0].quaternion.copy(hq); b[1].quaternion.copy(sq); b[2].quaternion.copy(cq);
      const twitch = kind === 'screamer' ? (hash(Math.floor(j.wob * 7), 1, 2) - 0.5) * 0.35 * (1 - scream) : Math.sin(j.wob * 2.3) * 0.06; b[3].quaternion.setFromEuler(E.set(-Y.head - lean * 0.15 + lift * 0.25 + scream * 0.62 - spit * 0.55 + j.flinch * 0.5 + (1 - rise) * 0.4, twitch * 0.8, Y.tilt * (1 - scream) + twitch + Math.sin(ph) * 0.05 * run));
      // legs
      const A = Math.min(0.55, Y.stride * 0.24) * run; for (let i = 0; i < 2; i++) { const sg = i ? -1 : 1, th = i ? 13 : 10, o = ph + i * Math.PI, joint = p[th].set(sg * D.hw, -0.04, 0).applyQuaternion(hq).add(hip), foot = p[th + 2].set(sg * (D.hw + Y.wide + 0.02) + roll * 0.1, D.hip - 0.04 - D.TH - D.SH + Math.max(0, Math.sin(o)) * Y.lift * run * (i ? 1 : 1 - Y.limp * 0.7), -Math.cos(o) * A + (1 - run) * sg * 0.09 + (i ? 0 : Y.limp * 0.06)); if (leap) foot.set(sg * (D.hw + 0.05), hipY - 0.55, 0.28 + sg * 0.12); pole.set(sg * (0.1 + Y.wide), 0, -1); ik(joint, foot, D.TH, D.SH, pole, p[th + 1]); limbQ(b[th].quaternion, t3.subVectors(p[th + 1], joint), pole); limbQ(b[th + 1].quaternion, t3.subVectors(foot, p[th + 1]), pole); b[th + 2].quaternion.setFromEuler(E.set(-Math.max(0, Math.sin(o)) * 0.6 * run, -sg * 0.15, 0)); }
      // arms
      for (let i = 0; i < 2; i++) {
        const sg = i ? -1 : 1, u = i ? 7 : 4, H = i ? Y.L : Y.R, joint = p[u].set(sg * D.sw, D.torso * 0.32, 0).applyQuaternion(cq).add(p[2]), sw = Math.sin(ph + i * Math.PI) * Y.swing * run, mine = tank || sg === j.side ? 1 : 0.25, R = D.UA + D.FA; tgt.set(sg * H[0], H[1] + idle + Math.abs(sw) * 0.25, -(H[2] - sw));
        if (lift) tgt.lerp(t1.set(sg * (tank ? 0.1 : 0.12), R * 0.62, tank ? 0.05 : -0.12), lift * mine); if (hit) tgt.lerp(t1.set(tank ? -sg * 0.22 : -sg * 0.18, tank ? -R * 0.55 : -0.12, -R * (tank ? 0.72 : 0.92)), hit * mine); if (scream) tgt.lerp(t1.set(sg * R * 0.62, -R * 0.3, R * 0.42), scream); if (spit) tgt.lerp(t1.set(sg * 0.24, -R * 0.55, R * (spit < 0 ? 0.4 : 0.15)), Math.abs(spit)); if (a === ACT.FUSE) tgt.lerp(t1.set(sg * R * 0.7, R * 0.12 + jx * 3, -R * 0.35), Math.min(1, q * 2)); if (leap) tgt.lerp(t1.set(sg * 0.08, R * 0.25, -R * 0.85), 0.9); if (rise < 1) tgt.lerp(t1.set(sg * 0.12, R * 0.85, -R * 0.3), (1 - rise) * 0.95); if (j.buff > 0.05 && !lift && !hit && !scream) tgt.lerp(t1.set(sg * 0.1, -0.05, -R * 0.75), j.buff * 0.6);
        const hd = p[u + 2].copy(joint).add(tgt); pole.set(sg * 0.6, tgt.y > 0.1 ? 0.2 : -0.6, 0.6); ik(joint, hd, D.UA, D.FA, pole, p[u + 1]); t2.copy(pole).negate(); limbQ(b[u].quaternion, t3.subVectors(p[u + 1], joint), t2); limbQ(b[u + 1].quaternion, t3.subVectors(hd, p[u + 1]), t2); b[u + 2].quaternion.copy(b[u + 1].quaternion);
      }
    }
    // On a wall, or over an edge or a sill. s.hold tells where the edge is (climb.js zedHold). Hands and feet stay where they hold while the body moves past them.
    hang(s, j, D, a, q) {
      const p = this.hp, b = this.hq, H = s.hold, u = H.u, e = H.e, P = H.p, legless = this.kind === 'crawler', R = D.UA + D.FA, turn = (s.y / G.ZED_GRIP) * 0.5, wall = H.wall, sway = Math.sin(turn * TAU) * wall, bend = H.bend;
      const hip = p[0].set(sway * 0.045, (legless ? 0.6 : D.hip) * H.hips, -0.09 * wall); hq.setFromEuler(E.set(-bend * 0.75, -sway * 0.1, -sway * 0.1)); sq.setFromEuler(E.set(-bend, sway * 0.06, -sway * 0.03)); cq.setFromEuler(E.set(-bend * 1.1, sway * 0.2, sway * 0.08));
      p[1].set(0, D.torso * 0.23, 0).applyQuaternion(hq).add(hip); p[2].set(0, D.torso * 0.35, 0).applyQuaternion(sq).add(p[1]); p[3].set(0, D.torso * 0.42, 0).applyQuaternion(cq).add(p[2]); b[0].copy(hq); b[1].copy(sq); b[2].copy(cq); b[3].setFromEuler(E.set(0.5 * wall - bend * 0.35, sway * 0.25 + Math.sin(j.wob * 2.7) * 0.08, Math.sin(j.wob * 2.1) * 0.12));
      const over = G.smooth(0.02, 0.24, P), off = G.smooth(0.72, 0.97, P), claw = a === ACT.CLAW, lift = claw ? curve(q, [[0, 0], [0.55, 1], [0.7, 1], [0.86, 0]]) : 0, hit = claw ? curve(q, [[0.62, 0], [0.84, 1], [1.1, 1], [1.5, 0]]) : 0;
      for (let i = 0; i < 2; i++) { // arms: one holds and pulls while the other reaches up
        const sg = i ? -1 : 1, n = i ? 7 : 4, joint = p[n].set(sg * D.sw, D.torso * 0.32, 0).applyQuaternion(cq).add(p[2]), c = (((turn + i * 0.5) % 1) + 1) % 1, high = joint.y + R * 0.88, reach = c < 0.5 ? high - G.ZED_GRIP * c * 2 : high - G.ZED_GRIP * (1 - G.smooth(0.5, 1, c)), out = c < 0.5 ? 0 : Math.sin((c - 0.5) * TAU) * 0.16, hd = p[n + 2].set(sg * (D.sw + 0.05), reach, -(e - 0.03) + out);
        if (reach > u - 0.03) hd.set(hd.x, u + 0.035, -(e + 0.09)); hd.lerp(t1.set(sg * (D.sw + 0.08), u + 0.035, -(e + 0.12)), over); if (sg === j.side) { if (lift) hd.lerp(t1.set(sg * 0.24, joint.y + R * 0.85, 0.1), lift); if (hit) hd.lerp(t1.set(-sg * 0.06, u + 0.3, -(e + 0.62)), hit); } if (off) hd.lerp(t1.set(joint.x + sg * 0.1, joint.y - R * 0.6, joint.z - 0.24), off);
        pole.set(sg * 0.9, -0.5, 0.45); ik(joint, hd, D.UA, D.FA, pole, p[n + 1]); t2.copy(pole).negate(); limbQ(b[n], t3.subVectors(p[n + 1], joint), t2); limbQ(b[n + 1], t3.subVectors(hd, p[n + 1]), t2); b[n + 2].copy(b[n + 1]);
        const th = i ? 13 : 10, l = p[th].set(sg * D.hw, -0.04, 0).applyQuaternion(hq).add(hip), g = (((turn + i * 0.5 + 0.5) % 1) + 1) % 1, ft = p[th + 2]; // legs push the same way; one knee comes over the edge first
        if (legless) { ft.set(sg * (D.hw + 0.03) - sway * 0.06, l.y - (D.TH + D.SH) * 0.96, l.z + 0.1 + sway * 0.04); ft.lerp(t1.set(sg * 0.13, u + 0.07, Math.max(l.z + 0.3, 0.35)), G.smooth(0.45, 0.8, P)); }
        else { ft.set(sg * (D.hw + 0.1), g < 0.5 ? 0.6 - G.ZED_GRIP * g * 2 : 0.05 + G.ZED_GRIP * G.smooth(0.5, 1, g), -(e - 0.1) + (g < 0.5 ? 0 : Math.sin((g - 0.5) * TAU) * 0.12)); if (ft.y > u - 0.1) ft.y = Math.max(0, u - 0.1); const k1 = G.smooth(i ? 0.5 : 0.24, i ? 0.8 : 0.5, P); ft.lerp(t1.set(sg * (D.hw + 0.14), Math.max(0, u) + 0.05, -(e + 0.1)), k1); }
        const down = G.smooth(0.8, 1, P) * (legless ? 0 : 1); if (down) ft.lerp(t1.set(sg * (D.hw + 0.04), 0.06, sg * 0.1), down); if (e < -0.3 && !legless) ft.y = G.lerp(ft.y, 0.06, G.smooth(-0.3, -0.55, e));
        pole.set(sg * (0.75 - 0.5 * over), 0.1, -1); ik(l, ft, D.TH, D.SH, pole, p[th + 1]); limbQ(b[th], t3.subVectors(p[th + 1], l), pole); limbQ(b[th + 1], t3.subVectors(ft, p[th + 1]), pole); b[th + 2].setFromEuler(E.set(legless ? -1.2 : -0.7 * wall - 0.5 * over * (1 - down), -sg * 0.15, 0));
      }
    }
    crawl(s, j, D, Y, { a, q, lift, hit, rise }) { // flat on the ground, pulled along by the arms
      const p = this.p, b = this.bones, ph = j.phase, run = j.run, leap = a === ACT.LEAP || a === ACT.HOP ? 1 : 0, up = lift * 0.35 + hit * 0.18 + leap * 0.3 + j.flinch * 0.12 + (1 - rise) * 0.8, roll = Math.sin(ph) * 0.16 * run, hip = p[0].set(Math.sin(ph) * 0.03 * run, 0.15 + up * 0.05, 0.36 - hit * 0.12);
      hq.setFromEuler(E.set(-1.5 + up * 0.2, -roll * 0.6, 0)); sq.setFromEuler(E.set(-1.38 + up * 0.5, -roll * 0.2, 0)); cq.setFromEuler(E.set(-1.2 + up * 0.9, roll * 0.5, roll * 0.5)); p[1].set(0, D.torso * 0.23, 0).applyQuaternion(hq).add(hip); p[2].set(0, D.torso * 0.35, 0).applyQuaternion(sq).add(p[1]); p[3].set(0, D.torso * 0.42, 0).applyQuaternion(cq).add(p[2]); b[0].quaternion.copy(hq); b[1].quaternion.copy(sq); b[2].quaternion.copy(cq);
      b[3].quaternion.setFromEuler(E.set(-0.3 + lift * 0.4 - hit * 0.2 + Math.sin(j.wob * 3) * 0.05, -roll * 0.8, Math.sin(j.wob * 2.1) * 0.12));
      for (let i = 0; i < 2; i++) {
        const sg = i ? -1 : 1, u = i ? 7 : 4, o = ph + i * Math.PI, joint = p[u].set(sg * D.sw, D.torso * 0.32, 0).applyQuaternion(cq).add(p[2]), hd = p[u + 2].set(sg * 0.27, 0.09 + Math.max(0, Math.sin(o)) * 0.13 * run, joint.z - 0.24 - Math.cos(o) * 0.22 * run); if (sg === j.side) { if (lift) hd.lerp(t1.set(sg * 0.26, joint.y + 0.38, joint.z - 0.18), lift); if (hit) hd.lerp(t1.set(-sg * 0.05, 0.42, joint.z - 0.52), hit); } if (leap) hd.set(sg * 0.2, joint.y + 0.15, joint.z - 0.5);
        pole.set(sg * 0.8, 0.9, 0.35); ik(joint, hd, D.UA, D.FA, pole, p[u + 1]); t2.copy(pole).negate(); limbQ(b[u].quaternion, t3.subVectors(p[u + 1], joint), t2); limbQ(b[u + 1].quaternion, t3.subVectors(hd, p[u + 1]), t2); b[u + 2].quaternion.setFromEuler(E.set(1.35, -sg * 0.2, 0));
        const th = i ? 13 : 10, l = p[th].set(sg * D.hw, -0.04, 0).applyQuaternion(hq).add(hip), drag = Math.sin(ph + 1 + i) * 0.18 * run; t3.set(sg * 0.12 + drag * 0.4, -0.12, 1).normalize(); p[th + 1].copy(l).addScaledVector(t3, D.TH); p[th + 1].y = Math.max(0.07, p[th + 1].y); limbQ(b[th].quaternion, t3.subVectors(p[th + 1], l), DOWN); t3.set(-sg * 0.16 - drag, -0.06, 1).normalize(); p[th + 2].copy(p[th + 1]).addScaledVector(t3, D.SH); p[th + 2].y = Math.max(0.06, p[th + 2].y); limbQ(b[th + 1].quaternion, t3.subVectors(p[th + 2], p[th + 1]), DOWN); b[th + 2].quaternion.copy(b[th + 1].quaternion).multiply(t4.setFromEuler(E.set(-0.9, 0, 0)));
      }
    }
    dispose() { G.view.scene.remove(this.root); for (const m of this.mats) m.dispose(); this.gmat.dispose(); this.mesh.skeleton.dispose(); }
  }
  const t4 = Q(); for (const k of ['startRagdoll', 'push', 'ragdoll', 'poseRag']) ZedModel.prototype[k] = P0[k];
  ZedModel.prototype.poseRag = function () { (this.kind === 'dog' ? DOG : P0).poseRag.call(this); };
  ZedModel.prototype.light = function (x, y, z, dt, force) { const j = this.j; j.ambT -= dt; if (j.ambT <= 0 || force) { j.ambT = 0.2; j.tgt = G.ambientAt(x, y + 1, z) * 1.6 + 0.75; } j.amb = j.amb < 0 || force ? j.tgt : G.damp(j.amb, j.tgt, 8, dt); for (const m of this.mats) m.envMapIntensity = j.amb; }; // a little brighter than soldiers, to stand out in the shade // they fall like soldiers do
  G.ZedModel = ZedModel;

  /* ================= voices ================= */
  // The voices are the zombie-*.mp3 files, one for each kind. zombie-sounds.js tells where each growl is inside its file.
  const C = S.SOUNDS, RANK = { idle: 0, chase: 1, hurt: 2, die: 3, attack: 3, special: 5 }, MANY = { hurt: 2, die: 3, attack: 3, special: 2 }, FAR = { idle: 34, chase: 38, hurt: 34, die: 44, attack: 40, special: 60 }, talk = { on: [], last: {}, gap: 0, state: 0, len: {} };
  const cut = (all, [at, len]) => { // one voice out of the file. Browsers disagree by some hundredths of a second about where an mp3 begins, so look for its start
    const R = all.sampleRate, d = all.getChannelData(0); let a = Math.max(0, ((at - 0.09) * R) | 0), z = Math.min(d.length, ((at + len + 0.12) * R) | 0); while (a < z && Math.abs(d[a]) < 0.004) a++; while (z > a && Math.abs(d[z - 1]) < 0.003) z--; a = Math.max(0, a - 60); const n = Math.max(64, z - a), b = new AudioBuffer({ length: n, sampleRate: R }), o = b.getChannelData(0), e = 0.006 * R; for (let i = 0; i < n; i++) o[i] = (d[a + i] || 0) * Math.min(1, i / e, (n - i) / e); return b;
  };
  const voices = async () => {
    if (talk.state || !G.audio || !G.ZOMBIE_SOUNDS || !globalThis.OfflineAudioContext) return; talk.state = 1; const dec = new OfflineAudioContext(1, 1, 32000);
    const packed = () => (talk.pack = talk.pack || new Promise((ok, no) => { if (G.ZOMBIE_MP3) return ok(); const t = document.createElement('script'); t.src = 'zombie-sounds-offline.js'; t.onload = ok; t.onerror = no; document.head.appendChild(t); })); // opened from a folder: the browser may not read the mp3 files
    const one = async (k) => { let raw; try { if (location.protocol === 'file:') throw 0; const r = await fetch(`zombie-${k}.mp3`); if (!r.ok) throw 0; raw = await r.arrayBuffer(); } catch (e) { await packed(); raw = Uint8Array.from(atob(G.ZOMBIE_MP3[k]), (c) => c.charCodeAt(0)).buffer; } const all = await dec.decodeAudioData(raw), L = G.ZOMBIE_SOUNDS[k]; for (const m in L) { const l = L[m].map((q) => cut(all, q)); talk.len[k + m] = l.map((b) => b.duration); G.audio.have('zv_' + k + m, l); } };
    try { for (const k of KINDS) await one(k); talk.state = 2; } catch (e) { talk.state = 0; }
  };
  // One zombie says one thing at a time, and only so many talk at once: whoever is closest and has the most to say.
  const speak = (z, mood, o = {}) => {
    const L = talk.len[z.zed + mood], ear = G.audio.ear, now = G.time; if (!L || !C.LOUDNESS || !ear) return false; const big = z.zed === 'tank' || z.zed === 'screamer' ? 1.6 : 1, d = Math.hypot(z.x - ear.x, z.y + 1 - ear.y, z.z - ear.z); if (d > FAR[mood] * big) return false;
    talk.on = talk.on.filter((v) => v.end > now); const rank = RANK[mood], stop = (v) => { if (v.s) G.audio.hush(v.s, 0.07); talk.on.splice(talk.on.indexOf(v), 1); }, worth = (r, q) => r * 12 - q, mine = talk.on.find((v) => v.z === z);
    if (mine && mine.rank >= rank && mine.end - now > 0.12) return false; if (rank < 2 && (now < talk.gap || talk.on.filter((v) => v.rank < 2 && v !== mine).length >= C.MOST_GROWLING)) return false; if (MANY[mood] && talk.on.filter((v) => v.mood === mood && v !== mine).length >= MANY[mood]) return false;
    if (mine) stop(mine); if (talk.on.length >= C.MOST_AT_ONCE) { let low = null; for (const v of talk.on) if (!low || worth(v.rank, v.d) < worth(low.rank, low.d)) low = v; if (worth(low.rank, low.d) >= worth(rank, d)) return false; stop(low); }
    const key = z.zed + mood, was = talk.last[key] || (talk.last[key] = []); let i; do i = (Math.random() * L.length) | 0; while (was.includes(i)); was.push(i); if (was.length > Math.min(3, L.length - 1)) was.shift(); // never one of the last few again
    const rate = (o.time ? L[i] / o.time : 1) * (o.rate || 1) * rnd(1 - C.PITCH_CHANGE, 1 + C.PITCH_CHANGE), crowd = 1 / (1 + 0.09 * talk.on.length), s = G.audio.play('zv_' + key, { x: z.x, y: z.y + z.h * 0.8, z: z.z, pick: i, rate, vol: 1.25 * C.LOUDNESS * crowd * (z.zed === 'tank' ? 1.25 : 1) * (o.vol || 1), ref: 3.2 * big, wet: mood === 'special' && z.zed === 'screamer' ? 0.6 : 0.18, max: 999, delay: o.delay });
    if (!s) return false; talk.on.push({ z, s, mood, rank, d, end: now + (o.delay || 0) + L[i] / rate }); if (rank < 2) talk.gap = now + rnd(0.18, 0.4); return true;
  };
  const howl = (tank, dog) => { const e = G.audio.ear; if (!e) return; const a = rnd(TAU); (dog ? ['dog', 'dog', 'dog', 'dog'] : tank ? ['tank', 'walker', 'runner'] : ['walker', 'runner', 'walker', 'crawler']).forEach((k, i) => { const mood = dog && talk.len.dogspecial ? 'special' : 'chase', L = talk.len[k + mood], b = a + i * 1.7; if (L) G.audio.play('zv_' + k + mood, { x: e.x + Math.cos(b) * 34, y: 2, z: e.z + Math.sin(b) * 34, ref: 11, wet: 0.8, vol: (k === 'tank' ? 1.7 : 1) * C.LOUDNESS, rate: rnd(0.84, 0.96), delay: i * 0.28 }); }); }; // a new wave, from far off

  /* ================= other sounds, synthesised ================= */
  if (G.audio) G.audio.more.push((X, K) => Object.assign(X, {
    zspit: K.make(0.45, (d, n) => { let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += (K.noise() - l) * (0.5 - 0.42 * t); d[i] = l * (Math.exp(-t * 7) + 0.35 * Math.exp(-Math.pow((t - 0.3) / 0.1, 2))) * (0.7 + 0.3 * Math.sin(i / 60)); } }),
    zsplat: [0, 1].map((v) => K.make(0.6, (d, n) => { let l = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / K.sr; if (Math.random() < 0.002 * Math.exp(-t * 5)) b = 1; b *= 0.985; l += (K.noise() - l) * (0.12 + v * 0.06); d[i] = l * (Math.exp(-t / 0.05) * 2 + b * 0.9 * Math.exp(-t / 0.25)); } })), zsizzle: K.make(1.2, (d, n) => { let l = 0; for (let i = 0; i < n; i++) { const w = K.noise(); l += (w - l) * 0.3; d[i] = (w - l) * (0.3 + (Math.random() < 0.01 ? 1 : 0)) * Math.sin((i / n) * Math.PI); } }),
    zburst: K.make(1.3, (d, n) => { let a = 0, ph = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / K.sr; ph += (TAU * (38 + 90 * Math.exp(-t / 0.05))) / K.sr; a += (K.noise() - a) * (0.05 + 0.4 * Math.exp(-t / 0.07)); if (Math.random() < 0.0018) b = 1; b *= 0.988; d[i] = Math.tanh((Math.sin(ph) * Math.exp(-t / 0.2) * 1.2 + a * 3 * Math.exp(-t / 0.2) + a * b * 2.4 * Math.exp(-t / 0.4)) * 1.7); } }), zstomp: [0, 1].map((v) => K.thud(0.5, 95 - v * 10, 34, 0.11, 0.35, 420)), zclaw: [0, 1, 2].map((v) => K.make(0.26, (d, n) => { let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += (K.noise() - l) * (0.2 + 0.3 * Math.sin(t * 3.14)); d[i] = l * (Math.pow(Math.sin(t * 3.14), 2) * 0.5 + Math.exp(-Math.pow((t - 0.5) / 0.09, 2)) * (0.8 + 0.5 * Math.sin(i * (0.05 + v * 0.02)))); } })), zdig: K.make(0.8, (d, n) => { let l = 0, b = 0; for (let i = 0; i < n; i++) { if (Math.random() < 0.0012) b = 1; b *= 0.992; l += (K.noise() - l) * 0.09; d[i] = l * (0.2 + b) * Math.sin((i / n) * 3.14); } }),
  }));

  /* ================= the zombies on this screen ================= */
  const RISE = ACT.RISE, list = new Map(), clock = { late: 30, delay: 90, rt: 0 }, balls = new Map(), dead = new Map(); let pools = [], poolMat = null, rings = [];
  const say = (z, n, o) => G.audio.play(n, { x: z.x, y: z.y + z.h * 0.8, z: z.z, ref: 3, wet: 0.15, ...o });
  const act0 = (q) => q.act & 15;
  class Zed {
    constructor(id, kind, q) { const Z = G.ZED[kind], K = S.TYPES[kind]; Object.assign(this, { id, zed: kind, K, name: K.name, team: 1, isPlayer: false, alive: true, hp: 100, maxHp: 100, r: Math.min(Z.r, 0.36), h: Z.h, step: 0.46, wide: kind === 'tank' ? 2.9 : 0, x: q.x, y: q.y, z: q.z, vx: 0, vy: 0, vz: 0, yaw: q.yaw, pitch: 0, act: -1, hold: null, grip: 1e9, buff: false, buf: [], stepD: 0, idle: rnd(0.5, 5), lodT: 0 }); const free = G.bots.free[kind] || (G.bots.free[kind] = []), m = free.pop(); if (m) m.fresh(); this.model = m || new ZedModel(kind); }
    get rt() { return clock.rt; } // the moment being shown, so that the server can check shots against it
    hitTest(x, y, z, dx, dy, dz, max) { return G.zedHit(this, x, y, z, dx, dy, dz, max, 0, null, this.zed); }
    bleed(x, y, z, dx, dy, dz, head) { this.ouch(); const g = LOOK[this.zed].gore, k = this.zed === 'spitter' || this.zed === 'exploder' ? 1.6 : 4; G.fx.gore(x, y, z, dx, dy, dz, [g[0] * k, g[1] * k, g[2] * k], head ? 6 : 3, k > 2); if (this.model) this.model.j.flinch = Math.min(1, (this.model.j.flinch || 0) + (this.zed === 'tank' ? 0.12 : 0.55)); }
    push(q) { const b = this.buf; if (!b.length || q.t > b[b.length - 1].t) b.push(q); if (b.length > 40) b.shift(); }
    acts(a) { // it starts something new
      const was = this.act; this.act = a; const K = this.K; if (a === RISE) { G.fx.dust(this.x, this.y, this.z, 7, 0.9); say(this, 'zdig', { vol: 0.55, max: 26 }); } else if (a === ACT.HIT) { speak(this, 'attack'); say(this, 'swoosh', { vol: 0.5, rate: this.zed === 'tank' ? 0.6 : 0.9, max: 18, delay: K.windup * 0.6 }); }
      else if (a === ACT.SPIT) speak(this, 'special', { time: K.windup }); else if (a === ACT.SCREAM) speak(this, 'special', { delay: K.screamWindup * 0.75 }); else if (a === ACT.FUSE) speak(this, 'special', { time: Math.max(0.3, K.windup) }); else if (a === ACT.OVER || a === ACT.VAULT) say(this, 'cloth', { vol: 0.8, rate: 0.8, max: 20 }); else if (was === ACT.HOP && a !== ACT.CLIMB) { say(this, 'land', { vol: this.zed === 'tank' ? 1.3 : 0.7, max: 26 }); G.fx.dust(this.x, this.y, this.z, 3, 0.7); } else if (a === ACT.LEAP) speak(this, 'attack');
      if (was < 0) this.idle = rnd(0.4, 3);
    }
    update(dt, cam) {
      const b = this.buf, t = clock.rt; while (b.length > 1 && b[1].t <= t) b.shift(); if (!b.length) return; const a = b[0], q = b[1]; let k = q && t > a.t ? (t - a.t) / (q.t - a.t) : 0; if (q && (q.jump || Math.hypot(q.x - a.x, q.z - a.z) > 4)) k = 0;
      const x = q ? G.lerp(a.x, q.x, k) : a.x, y = q ? G.lerp(a.y, q.y, k) : a.y, z = q ? G.lerp(a.z, q.z, k) : a.z, w = Math.max(dt, 0.004); if (a.jump || this.act < 0 || Math.hypot(x - this.x, z - this.z) > 3) { this.x = x; this.y = y; this.z = z; a.jump = false; } const vx = (x - this.x) / w, vz = (z - this.z) / w, e = 1 - Math.exp(-14 * dt); this.vx += (G.clamp(vx, -9, 9) - this.vx) * e; this.vz += (G.clamp(vz, -9, 9) - this.vz) * e; this.x = x; this.y = y; this.z = z; this.yaw = q ? a.yaw + G.wrapPi(q.yaw - a.yaw) * k : a.yaw; if (a.hp >= 0) { if (a.hp < this.hp) this.ouch(); this.hp = a.hp; }
      this.hold = a.crest === undefined ? null : G.zedHold(this.zed, a.crest - y, q && q.crest !== undefined ? G.lerp(a.edge, q.edge, k) : a.edge, act0(a) === ACT.VAULT); if (this.hold && act0(a) !== ACT.VAULT) { const n = Math.floor(y / G.ZED_GRIP); if (n > this.grip) { const f = [-Math.sin(this.yaw), -Math.cos(this.yaw)], h = G.level.world.ray(x, y + 0.7, z, f[0], 0, f[1], 0.9, 1), m = h ? h.mat : ''; say(this, m === 'metal' || m === 'contain' ? 'step_metal' : m === 'wood' ? 'step_wood' : 'step_concrete', { vol: this.zed === 'tank' ? 1 : 0.6, rate: this.zed === 'tank' ? 0.6 : rnd(0.75, 0.9), max: 26, ref: 3 }); } this.grip = n; } else this.grip = 1e9;
      const act = a.act & 15, buff = !!(a.act & ACT.BUFF); if (act !== this.act) this.acts(act); if (buff && !this.buff) speak(this, 'chase', { rate: 1.12 }); this.buff = buff;
      const m = this.model, d = Math.hypot(x - cam.x, y - cam.y, z - cam.z), sp = Math.hypot(this.vx, this.vz); this.lodT += dt; if (d > 26 && (G.frame + this.id) % 2 && act !== RISE) m.root.position.set(x, y, z); else { m.animate({ x, y, z, yaw: this.yaw, vx: this.vx, vz: this.vz, act, buff, dt: Math.min(this.lodT, 0.1), hold: this.hold }); this.lodT = 0; } // far away every second frame is enough
      this.stepD += sp * dt; const tank = this.zed === 'tank', L = tank ? 0.875 : this.zed === 'runner' ? 1.25 : this.zed === 'dog' ? 0.62 : 0.7; if (this.stepD > L) { this.stepD = 0; if (tank) { say(this, 'zstomp', { vol: 1.1, ref: 6, max: 60, wet: 0.3 }); if (d < 12) G.player.shake(0.22 * (1 - d / 12)); G.fx.dust(x, y, z, 2, 0.6); } else if (this.zed === 'crawler') say(this, 'cloth', { vol: 0.5, rate: 0.7, max: 12 }); else if (this.zed !== 'screamer') say(this, 'step_concrete', { vol: this.zed === 'runner' ? 0.6 : this.zed === 'exploder' ? 0.55 : this.zed === 'dog' ? 0.3 : 0.28, rate: this.zed === 'exploder' ? 0.7 : this.zed === 'dog' ? 1.7 : 1, max: 22, ref: 2.2 }); }
      if (buff && Math.random() < dt * 9) G.fx.glow.emit({ x: x + rnd(-0.3, 0.3), y: y + rnd(0.2, this.h), z: z + rnd(-0.3, 0.3), vy: rnd(0.5, 1.4), life: rnd(0.3, 0.7), size: 0.07, size1: 0.01, cell: 8, r: 2.6, g: 0.6, b: 5 }); if (this.zed === 'spitter' && d < 30 && Math.random() < dt * 5) G.fx.smoke.emit({ x: x - Math.sin(this.yaw) * 0.2, y: y + 1.45, z: z - Math.cos(this.yaw) * 0.2, vy: -0.3, life: 0.7, size: 0.05, cell: 12, r: 0.3, g: 0.75, b: 0.08, grav: 5, a: 0.8 });
      this.idle -= dt * (act ? 0.4 : 1); if (this.idle <= 0) { const P = G.player, near = d < C.CHASE_WITHIN || (P.alive && Math.hypot(x - P.x, z - P.z) < C.CHASE_WITHIN); this.idle = speak(this, near ? 'chase' : 'idle') ? rnd(...C.GROWL_EVERY) : rnd(0.3, 1.1); }
    }
    ouch() { if (G.time > (this.sore || 0) && Math.random() < 0.55) { this.sore = G.time + rnd(0.5, 1.1); speak(this, 'hurt'); } }
    drop() { if (this.model) { this.model.root.visible = false; G.bots.free[this.zed].push(this.model); this.model = null; } this.alive = false; }
    die(info) {
      const m = this.model, w = info.w || {}; this.alive = false; this.hp = 0; this.model = null; if (!m) return; speak(this, 'die'); if (this.zed === 'exploder') { m.root.visible = false; G.bots.free.exploder.push(m); return; } // nothing left to fall over
      const off = this.hold ? 1.5 : 0; m.startRagdoll(this.vx * 0.7 + Math.sin(this.yaw) * off, 0, this.vz * 0.7 + Math.cos(this.yaw) * off, // shot off a wall it falls backwards
        { part: info.blast ? 'blast' : info.part, dx: info.dx, dy: info.dy, dz: info.dz, blast: info.blast, force: (info.blast ? 6.5 : w.pellets ? 5 : w.id === 'sniper' || w.id === 'zapotron' ? 6 : 3) / (this.zed === 'tank' ? 2.4 : 1) }); G.bots.addCorpse(m, 7); if (LOOK[this.zed].gore[1] < 0.02 && Math.random() < 0.5) setTimeout(() => { if (m.rag) { const p = m.rag.P.neck; G.fx.pool(p.x, G.level.world.ground(p.x, p.z, 0.05, p.y + 0.3), p.z); } }, 800);
    }
  }

  const Z = (G.zeds = { list, clock, voices, howl, speak, talk, get: (id) => list.get(id) || dead.get(id) || null });
  const lose = (z) => { z.drop(); list.delete(z.id); const i = G.actors.indexOf(z); if (i >= 0) G.actors.splice(i, 1); };
  // What the server sees, a few dozen times a second. rows: [id, kind, x, y, z, yaw, act, hp%]
  Z.snap = (t, rows) => {
    clock.late = Math.max(clock.late, Math.min(420, G.net.serverNow() - t)); const seen = new Set(); for (const r of rows) { const q = { t, x: r[2] / 100, y: r[3] / 100, z: r[4] / 100, yaw: r[5] / 100, act: r[6], hp: r[7], crest: r[8] === undefined ? undefined : r[8] / 100, edge: r[9] / 100 }; seen.add(r[0]); let z = list.get(r[0]); if (!z) { if (dead.has(r[0])) continue; z = new Zed(r[0], KINDS[r[1]], q); list.set(z.id, z); G.actors.push(z); } if (z.skip) { q.jump = true; z.skip = false; } z.push(q); }
    for (const z of [...list.values()]) if (!seen.has(z.id)) lose(z);
  };
  Z.moved = (id) => { const z = list.get(id); if (z) { G.fx.dust(z.x, z.y, z.z, 6, 0.9); z.skip = true; } }; // it was stuck and has been put somewhere else
  Z.die = (id, info) => { const z = list.get(id); if (!z) return null; list.delete(id); dead.set(id, z); if (dead.size > 60) dead.delete(dead.keys().next().value); const i = G.actors.indexOf(z); if (i >= 0) G.actors.splice(i, 1); z.die(info); return z; };
  Z.clear = () => { talk.on.length = 0; talk.gap = 0; for (const z of [...list.values()]) lose(z); list.clear(); dead.clear(); for (const b of balls.values()) G.view.scene.remove(b.m); balls.clear(); for (const p of pools) G.view.scene.remove(p.m); pools = []; for (const r of rings) G.view.scene.remove(r.m); rings = []; clock.late = 30; clock.delay = 90; clock.rt = 0; };

  /* ================= acid, screams and bursts ================= */
  const pool = () => { // a bubbling puddle, drawn flat on the ground
    if (!poolMat) poolMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uTime: G.uniforms.uTime, k: { value: 1 }, s: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `uniform float uTime,k,s; varying vec2 v; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
      void main(){ float a = atan(v.y,v.x), r = length(v), e = .74+.2*n(vec2(a*1.6+s,s*3.))+.06*sin(a*7.+s*9.), m = smoothstep(e,e-.12,r)*k; if (m < .01) discard; float b = n(v*7.+vec2(s*5.,uTime*.9)), c = smoothstep(.62,.72,n(v*11.+vec2(uTime*.35,-uTime*.6)+s)); vec3 col = mix(vec3(.02,.07,.008), vec3(.09,.34,.02), b*b) + vec3(.22,.62,.07)*c + vec3(.1,.42,.02)*smoothstep(e-.2,e-.04,r); gl_FragColor = vec4(col, m*.8); }` });
    const m = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), poolMat.clone()); m.material.uniforms.uTime = G.uniforms.uTime; m.material.uniforms.s.value = Math.random() * 9; m.renderOrder = 4; return m;
  };
  Z.puddle = (x, y, z, r, left) => { const m = pool(); m.position.set(x, y + 0.02, z); m.scale.setScalar(r * 1.25); G.view.scene.add(m); pools.push({ m, x, y, z, r, left, t: 0, snd: 0 }); };
  Z.spit = (o) => { const z = list.get(o.id), m = new T.Mesh(Z.ballGeo || (Z.ballGeo = new T.SphereGeometry(0.13, 10, 8)), Z.ballMat || (Z.ballMat = new T.MeshBasicMaterial({ color: new T.Color(0.22, 1.5, 0.05), toneMapped: false }))); m.position.set(...o.p); G.view.scene.add(m); balls.set(o.n, { m, x: o.p[0], y: o.p[1], z: o.p[2], vx: o.v[0], vy: o.v[1], vz: o.v[2], t: 0 }); if (z) say(z, 'zspit', { vol: 1.1, max: 45 }); };
  Z.splat = (o) => { const b = balls.get(o.n), [x, y, z] = o.p; if (b) { G.view.scene.remove(b.m); balls.delete(o.n); } G.audio.play('zsplat', { x, y, z, vol: 0.9, max: 40 }); for (let i = 0; i < 16; i++) G.fx.smoke.emit({ x, y, z, vx: rnd(-3, 3), vy: rnd(0.5, 4), vz: rnd(-3, 3), life: rnd(0.3, 0.7), size: 0.09, size1: 0.3, cell: 12 + (i & 1), r: 0.25, g: 0.9, b: 0.06, a: 0.85, grav: 9 }); G.fx.light(x, y + 0.3, z, 0x7dff3a, 10, 0.25, 7); Z.puddle(x, o.y, z, o.r, o.l); };
  const ring = (x, y, z, r, time, col) => { const m = new T.Mesh(new T.RingGeometry(0.965, 1, 72).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: new T.Color(...col), transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false })); m.position.set(x, y, z); G.view.scene.add(m); rings.push({ m, r, t: 0, time }); };
  Z.scream = (o) => { const z = list.get(o.id); if (!z) return; for (let i = 0; i < 3; i++) setTimeout(() => ring(z.x, z.y + 0.25 + i * 0.6, z.z, S.TYPES.screamer.buffSize, 0.9, [1.6, 0.5, 3.4]), i * 130); const P = G.player, d = Math.hypot(P.x - z.x, P.z - z.z); if (P.alive && d < 22) P.shake(0.5 * (1 - d / 22)); };
  Z.burst = (o) => { const [x, y, z] = o.p, R = S.TYPES.exploder.blastSize, P = G.player, d = Math.hypot(P.x - x, P.y + 1 - y, P.z - z); G.audio.play('zburst', { x, y, z, vol: 1.5, ref: 8, wet: 0.5, max: 120 }); G.fx.light(x, y, z, 0xff8a30, 120, 0.35, 16); ring(x, y - 0.6, z, R, 0.35, [4, 1.5, 0.3]); G.fx.glow.emit({ x, y, z, life: 0.1, size: 2.4, size1: 4, cell: 8, r: 5, g: 2.4, b: 0.5 });
    for (let i = 0; i < 26; i++) { const a = rnd(TAU), v = rnd(2, 8); G.fx.smoke.emit({ x, y, z, vx: Math.cos(a) * v, vy: rnd(0, 6), vz: Math.sin(a) * v, life: rnd(0.5, 1.1), size: 0.2, size1: rnd(0.6, 1.4), cell: i % 3 ? 12 + (i & 1) : G.randInt(4), r: 0.5, g: 0.13, b: 0.03, a: 0.8, drag: 2, grav: 7 }); if (i < 14) G.fx.glow.emit({ x, y, z, vx: Math.cos(a) * v * 1.3, vy: rnd(1, 7), vz: Math.sin(a) * v * 1.3, life: rnd(0.4, 0.9), size: 0.1, stretch: 0.2, cell: 9, r: 6, g: 2.2, b: 0.4, grav: 11 }); }
    const g = G.level.world.ground(x, z, 0.1, y); for (let i = 0; i < 3; i++) G.fx.decal(x + rnd(-1.4, 1.4), g + 0.004, z + rnd(-1.4, 1.4), 0, 1, 0, 10 + G.randInt(3), rnd(1.2, 2.2)); if (d < R * 2.4) P.shake(1.1 * (1 - d / (R * 2.4))); for (const c of G.bots.corpses) c.model.push(x, y, z, 5, R); };

  Z.update = (dt) => {
    const cam = G.view.cam.position; for (const v of talk.on) if (v.s.pan && v.z.alive && v.end > G.time) { const p = v.s.pan; p.positionX.value = v.z.x; p.positionY.value = v.z.y + v.z.h * 0.8; p.positionZ.value = v.z.z; } /* a growl moves along with its zombie */ clock.late = Math.max(20, clock.late - 20 * dt); clock.delay += G.clamp(G.clamp(clock.late + 60, G.net.local ? 60 : 90, 480) - clock.delay, -45 * dt, 300 * dt); clock.rt = Math.max(clock.rt, G.net.serverNow() - clock.delay); for (const z of list.values()) z.update(dt, cam);
    for (const [n, b] of balls) { b.t += dt; b.vy -= 9 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.m.position.set(b.x, b.y, b.z); b.m.scale.setScalar(1 + 0.2 * Math.sin(b.t * 30)); for (let i = 0; i < 2; i++) G.fx.smoke.emit({ x: b.x + rnd(-0.06, 0.06), y: b.y + rnd(-0.06, 0.06), z: b.z + rnd(-0.06, 0.06), life: 0.45, size: 0.13, size1: 0.03, cell: 12 + (i & 1), r: 0.25, g: 0.95, b: 0.06, a: 0.8, grav: 3 }); if (b.t > 4) { G.view.scene.remove(b.m); balls.delete(n); } }
    for (let i = pools.length - 1; i >= 0; i--) { const p = pools[i]; p.t += dt; p.left -= dt; p.m.material.uniforms.k.value = Math.min(1, p.t * 6, Math.max(0, p.left) * 1.4); if (Math.random() < dt * 7) G.fx.smoke.emit({ x: p.x + rnd(-0.7, 0.7) * p.r, y: p.y + 0.1, z: p.z + rnd(-0.7, 0.7) * p.r, vy: rnd(0.3, 0.8), life: 0.9, size: 0.12, size1: 0.6, cell: G.randInt(4), r: 0.32, g: 0.7, b: 0.14, a: 0.22 }); p.snd -= dt; if (p.snd <= 0) { p.snd = 1; G.audio.play('zsizzle', { x: p.x, y: p.y, z: p.z, vol: 0.4, max: 18 }); } if (p.left <= 0) { G.view.scene.remove(p.m); p.m.geometry.dispose(); p.m.material.dispose(); pools.splice(i, 1); } }
    for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t += dt; const k = r.t / r.time; r.m.scale.setScalar(Math.max(0.1, r.r * (1 - (1 - k) * (1 - k)))); r.m.material.opacity = Math.max(0, 1 - k) * 0.8; if (k >= 1) { G.view.scene.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose(); rings.splice(i, 1); } }
  };
})();
