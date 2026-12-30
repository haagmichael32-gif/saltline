// hands.js - first-person hands: one gloved hand made in Blender (hands.glb), bent joint by joint, and how it holds every weapon.
// Without hands.glb, or for a weapon whose own model did not load, guns.js uses its older hands made of simple pieces.
(function () {
  const G = globalThis.G, T = globalThis.THREE, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), RAD = Math.PI / 180, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const H = (G.hands = {}), FN = ['index', 'middle', 'ring', 'pinky'], NB = 33;

  /* ---------- how a hand is described ----------
     The hand's own space: x towards the index finger, y along the fingers, z out of the palm, 0 in the middle of the knuckle line, in metres.
     A grip says where that space sits on the weapon and how the joints bend:
       k  where its middle is, in mm [right, up, forward] from the pistol grip     d  where the fingers point     n  where the palm faces
       f  the bend of the three joints of the index, middle, ring and little finger, in degrees      s  how far each finger leans sideways, in degrees
       t  the thumb: how far it stands off the fingers, how far it is raised towards the palm side, the bend at its two joints, which way they fold (0 across the palm, 90 up)
       arm  from the wrist to the elbow */
  const OPEN = { f: [6, 10, 8, 7, 12, 9, 9, 14, 10, 12, 16, 11], t: [52, 26, 8, 10, 10], s: [7, 1, -5, -10] };
  H.grip = (g, right) => { const v = (a, q = 1) => V(a[0] * q, a[1] * q, -a[2] * q), n = v(g.n).normalize(), d = v(g.d); d.addScaledVector(n, -d.dot(n)).normalize(); const p = { kit: true, right: !!right, k: v(g.k, 0.001), d, n, c: g.f, s: g.s || [3, 0, -2, -4], h: g.t, arm: v(g.arm).normalize() }; if (g.via) p.via = v(g.via, 0.001); if (g.knob) p.knob = v(g.knob, 0.001); return p; };
  const side = (p) => (p.right ? p.d.clone().cross(p.n) : p.n.clone().cross(p.d));
  H.base = (p, m = new T.Matrix4()) => m.makeBasis(side(p), p.d, p.n).setPosition(p.k); // for a left hand this mirrors the right one
  H.wrist = (p) => V(...J.wrist).applyMatrix4(H.base(p));
  H.move = (p, m) => { const q = (v) => v.clone().transformDirection(m); return { ...p, k: p.k.clone().applyMatrix4(m), d: q(p.d), n: q(p.n), arm: q(p.arm) }; };

  /* ---------- the joints ---------- */
  let J = null, rest = null; const frame = (y, x) => { x = x.clone().addScaledVector(y, -x.dot(y)).normalize(); return new T.Matrix4().makeBasis(x, y, x.clone().cross(y)); }, dir = (a, b) => V(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  H.setup = (joints) => {
    J = joints; const pos = [], rot = [], len = [], O = V();
    FN.forEach((f, i) => { const c = J.joints[f], e = dir(c[0], c[1]); e.z = 0; e.normalize(); const x = V(e.y, -e.x, 0); for (let j = 0; j < 3; j++) { const v = dir(c[j], c[j + 1]); len[i * 3 + j] = v.length(); pos[i * 3 + j] = V(...c[j]); rot[i * 3 + j] = frame(v.normalize(), x); } });
    { const c = J.joints.thumb, a = dir(c[1], c[2]).normalize(), x = a.clone().cross(V(...J.flex)).normalize(); for (let j = 0; j < 3; j++) { const v = dir(c[j], c[j + 1]); len[12 + j] = v.length(); pos[12 + j] = V(...c[j]); rot[12 + j] = frame(v.normalize(), x); } }
    rest = { pos, len, inv: rot.map((m) => m.clone().transpose()) }; H.rest = rest; H.J = J; return O;
  };
  const M1 = new T.Matrix4(), Q = Array.from({ length: 16 }, () => new T.Quaternion()), QI = new T.Quaternion(), QH = new T.Quaternion(), at = V(), t1 = V(), t2 = V(), one = V(1, 1, 1), DOWN = V(0, -1, 0);
  // Fill out[0..32] with the matrices that carry each bone from the model's resting hand to pose p, in the hand's own space.
  H.solve = (p, out) => {
    const put = (i, pivot, q, r) => { out[i].compose(at, q, one); t2.copy(r).applyMatrix4(out[i].setPosition(0, 0, 0)); out[i].setPosition(pivot.x - t2.x, pivot.y - t2.y, pivot.z - t2.z); }, turn = (i, y, x) => { t1.copy(x).cross(y); M1.makeBasis(x, y, t1).multiply(rest.inv[i]); Q[i].setFromRotationMatrix(M1); };
    out[0].identity(); const P = (p.at = p.at || Array.from({ length: 5 }, () => [V(), V(), V(), V()])), y = V(), x = V(), e = V(), w = V();
    for (let i = 0; i < 4; i++) { const s = p.s[i] * RAD, c = P[i]; e.set(Math.sin(s), Math.cos(s), 0); x.set(e.y, -e.x, 0); let a = 0, was = QI; c[0].copy(rest.pos[i * 3]);
      for (let j = 0; j < 3; j++) { const n = i * 3 + j; a += p.c[n] * RAD; y.copy(e).multiplyScalar(Math.cos(a)); y.z += Math.sin(a); turn(n, y, x); put(2 + n, c[j], Q[n], rest.pos[n]); QH.copy(was).slerp(Q[n], 0.5); put(17 + n, c[j], QH, rest.pos[n]); was = Q[n]; c[j + 1].copy(c[j]).addScaledVector(y, rest.len[n]); } }
    { const [az, el, b1, b2, tw] = p.h.map((v) => v * RAD), c = P[4], v0 = V(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el)); w.set(-Math.cos(tw), 0, Math.sin(tw)); w.addScaledVector(v0, -w.dot(v0)).normalize(); x.copy(v0).cross(w); let was = QI; c[0].copy(rest.pos[12]);
      [0, b1, b1 + b2].forEach((b, j) => { const n = 12 + j; y.copy(v0).multiplyScalar(Math.cos(b)).addScaledVector(w, Math.sin(b)); turn(n, y, x); put(14 + j, c[j], Q[n], rest.pos[n]); QH.copy(was).slerp(Q[n], 0.5); put(29 + j, c[j], QH, rest.pos[n]); was = Q[n]; c[j + 1].copy(c[j]).addScaledVector(y, rest.len[n]); }); }
    const s = side(p), W = V(...J.wrist); y.set(p.arm.dot(s), p.arm.dot(p.d), p.arm.dot(p.n)).normalize(); Q[15].setFromUnitVectors(DOWN, y); put(1, W, Q[15], W); QH.copy(QI).slerp(Q[15], 0.5); put(32, W, QH, W); return out;
  };
  H.bones = () => Array.from({ length: NB }, () => new T.Matrix4());

  /* ---------- from one grip to another ---------- */
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), turn = (p) => new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(p.d, p.n, p.d.clone().cross(p.n)));
  const loosen = (p, k) => (k <= 0 ? p : { ...p, at: null, k: p.k.clone().addScaledVector(p.n, -0.045 * k * k), c: mix(p.c, OPEN.f, k), h: mix(p.h, OPEN.t, k), s: mix(p.s, OPEN.s, k) });
  H.open = (p, k) => ({ ...p, at: null, k: p.k.clone().addScaledVector(p.n, -0.012 * k), c: mix(p.c, OPEN.f, k), h: mix(p.h, OPEN.t, k), s: mix(p.s, OPEN.s, k) }); // letting go of a grenade
  H.pull = (p, k) => { const c = p.c.slice(); c[0] += 2 * k; c[1] += 9 * k; c[2] += 5 * k; return { ...p, at: null, c }; }; // the trigger finger squeezing
  const between = (a, b, k, via) => { const q = turn(a).slerp(turn(b), k), at = a.k.clone().lerp(b.k, k); if (via) at.addScaledVector(via, Math.sin(k * 3.1416)); return { kit: true, right: a.right, k: at, d: V(1, 0, 0).applyQuaternion(q), n: V(0, 1, 0).applyQuaternion(q), c: mix(a.c, b.c, k), h: mix(a.h, b.h, k), s: mix(a.s, b.s, k), arm: a.arm.clone().lerp(b.arm, k).normalize() }; };

  /* ---------- the hand on screen ---------- */
  let mat = null; H.on = () => !!(G.models && G.models.get('hands'));
  H.mat = () => { if (!mat) { mat = G.models.mat(G.models.get('hands').mats[0], { key: 'hands' }); mat.color.setRGB(0.72, 0.71, 0.7); } return mat; };
  H.team = (t) => { if (!mat || H.tm === t) return; H.tm = t; mat.map = G.models.get('hands').mats[t ? 1 : 0].map; };
  H.Hand = class {
    constructor(left) {
      const A = G.models.get('hands'); if (!rest) H.setup(A.extras); this.group = new T.Group(); const B = (this.space = new T.Group()); B.matrixAutoUpdate = false; this.group.add(B); this.b = Array.from({ length: NB }, () => { const b = new T.Bone(); b.matrixAutoUpdate = false; B.add(b); return b; }); this.m = this.b.map((b) => b.matrix);
      const sk = new T.Skeleton(this.b, this.b.map(() => new T.Matrix4())); this.meshes = [A.geo.hand, left && A.geo.watch].filter(Boolean).map((g) => { const m = new T.SkinnedMesh(g, H.mat()); m.frustumCulled = false; m.bind(sk, new T.Matrix4()); B.add(m); return m; });
    }
    show(p) { this.now = p; H.solve(p, this.m); H.base(p, this.space.matrix); this.space.matrixWorldNeedsUpdate = true; for (const b of this.b) b.matrixWorldNeedsUpdate = true; }
    squeeze(a, k) { if (this.a === a && !this.k && Math.abs((this.squeezed || 0) - k) < 0.03) return; this.a = a; this.k = 0; this.squeezed = k; this.show(k ? H.pull(a, k) : a); }
    // show grip a, or a point t of the way from a to b: the hand opens and lifts clear, travels, then closes again. via: how far the path swings out half way
    set(a, b, t = 0, via) {
      const k = b ? Math.min(1, Math.max(0, t)) : 0; if (this.a === a && this.k === k && (!k || this.b2 === b)) return; this.squeezed = 0; this.a = a; this.b2 = b; this.k = k;
      this.show(!k ? a : k === 1 ? b : between(loosen(a, sm(0, 0.36, k)), loosen(b, sm(1, 0.64, k)), sm(0.22, 0.78, k), via));
    }
  };

  /* ---------- how every weapon is held ----------
     R and L hold the gun, mag is the left hand on the magazine or shell, rack the left hand on the slide, bolt or charging handle, bolt the right hand on a bolt handle (knob: where that handle ends).
     They were worked out by closing the joints on the finished models until glove and gun touch. A change to a gun's shape needs its hands fitted again. */
  H.GRIPS = {
    ar: {
      R: { k: [40.1, -51.4, 1.1], d: [0.7124, -0.1058, 0.6937], n: [-0.6965, 0.0133, 0.7174], f: [43.3, 52.9, 29.5, 67.9, 90.5, 55.1, 76.1, 95.4, 56.4, 76.1, 98.7, 59.2], s: [3.6, 0, -2, -4], t: [80, 62, 9.3, 21, 25.5], arm: [0.12, -0.34, -0.93] },
      L: { k: [34.3, 9.4, 255.2], d: [0.8185, -0.1486, 0.5549], n: [0.1028, 0.9883, 0.1131], f: [50.4, 72.7, 41.6, 62.7, 76.3, 44.1, 69.4, 82.4, 49.1, 78.9, 98.2, 58.4], s: [2, 0, -2, -4], t: [57.3, 11.4, 9.6, 15.2, -1], arm: [-0.72, -0.407, -0.562] },
      mag: { k: [-43.1, -81.7, 166.2], d: [-0.2003, 0.3553, 0.9131], n: [0.9793, 0.1004, 0.1757], f: [66.7, 100, 59.9, 69, 104, 62.5, 66.5, 102.6, 61.6, 68.2, 102.1, 61.4], s: [2, 0, -2, -4], t: [44.6, 25.2, 8.8, 13.7, 9.7], arm: [-0.422, -0.422, -0.803] },
      rack: { k: [-47.1, 52.3, 103.6], d: [-0.164, 0.422, 0.8916], n: [0.9849, 0.1213, 0.1238], f: [85.2, 63, 39.8, 53.3, 81.8, 50.6, 37.5, 80.9, 49.3, 33, 100.9, 61], s: [2, 0, -2, -4], t: [59.6, -5.7, 46.7, 11.1, 22], arm: [-0.449, -0.419, -0.789] },
    },
    smg: {
      R: { k: [43.9, -51.6, -16.2], d: [0.5158, -0.1808, 0.8374], n: [-0.8563, -0.1395, 0.4973], f: [33.4, 46.9, 28.1, 48.6, 70.2, 52.8, 47.5, 72.8, 49.1, 43, 57.5, 35.3], s: [12.3, 0, -2, -4], t: [10.1, 77.1, 10.2, 22.9, 39.2], arm: [0.12, -0.34, -0.93] },
      L: { k: [-30.4, -31, 165.7], d: [0.1641, -0.0345, 0.9858], n: [0.9795, 0.1242, -0.1587], f: [5.3, 51.9, 31.9, 28.5, 84.9, 49.7, 21, 80.9, 48.7, 88, 53.5, 32.1], s: [2, 0, -2, -4], t: [39.7, 0.6, 4.7, 21.3, 18.3], arm: [-0.6, -0.47, -0.64] },
      mag: { k: [-49.7, -99.9, 98.4], d: [-0.0014, 0.3471, 0.9378], n: [1, -0.003, 0.0026], f: [36.9, 41.9, 35.8, 42.8, 63.1, 42.3, 42.9, 61.1, 37.5, 42, 36.6, 20.9], s: [2, 0, -2, -4], t: [54.7, 25.8, 1.9, 12.5, 9], arm: [-0.422, -0.422, -0.803] },
      rack: { k: [-64, 62, 134], d: [0.3502, 0.2998, 0.8874], n: [0.9302, 0, -0.3671], f: [81.3, 13.1, 8, 32.4, 34.9, 46, 20.7, 86.9, 58.7, 54.2, 65.2, 39], s: [2, 0, -2, -4], t: [55.8, 24, 13, 22.7, 19], arm: [-0.52, -0.42, -0.74] },
    },
    lmg: {
      R: { k: [42.5, -52.8, -35.8], d: [0.4699, -0.1771, 0.8648], n: [-0.8824, -0.1184, 0.4553], f: [29.2, 53.1, 25.5, 46.8, 71.9, 55.5, 44.9, 74.8, 48.8, 40.3, 61.2, 35.6], s: [17.2, 0, -2, -4], t: [8, 72.4, 9.9, 22.2, 21.5], arm: [0.12, -0.34, -0.93] },
      L: { k: [15, -40, 286], d: [0.8271, 0.058, 0.5591], n: [-0.07, 0.9975, 0], f: [18.4, 44.9, 27, 53.7, 9.3, 10.5, 76.5, 68, 39.9, 76.5, 74.4, 44.3], s: [2, 0, -2, -4], t: [51.5, 25.6, 13.1, 16.1, 12.5], arm: [-0.72, -0.407, -0.562] },
      mag: { k: [18.4, -152.3, 107.7], d: [0.9325, -0.0685, 0.3545], n: [0.0426, 0.9959, 0.0804], f: [25.9, 45.8, 27.9, 34.6, 56.1, 30.5, 38.6, 56.7, 9, 32.8, 47.9, 26.9], s: [2, 0, -2, -4], t: [28.2, 18.3, 10, 13.1, -27.2], arm: [-0.739, -0.407, -0.537] },
      rack: { k: [27, 150, 204], d: [0.935, -0.094, 0.342], n: [-0.1, -0.995, 0], f: [70.4, 10, 5.6, 64.7, 16.8, 9.6, 56.2, 17.3, 9.6, 87.5, 16.8, 10.2], s: [2, 0, -2, -4], t: [56.5, 14.4, 15.7, 20.3, 30.5], arm: [-0.721, -0.421, -0.551], via: [-190, 20, 190] },
    },
    shotgun: {
      R: { k: [14.6, -18.5, -27], d: [-0.3454, -0.4555, 0.8205], n: [-0.7619, 0.6465, 0.0382], f: [-12.3, 50.8, 17, 0.3, 88.7, 53.9, 64.7, 71.7, 33.7, 70.2, 72.2, 28.4], s: [-3.5, 0, -2, -4], t: [30.6, 8, 3.5, 13.7, 29.4], arm: [0.45, -0.62, -0.64] },
      L: { k: [33, -27.6, 379.9], d: [0.7944, -0.035, 0.6064], n: [-0.0202, 0.9963, 0.084], f: [39.4, 104, 64, 57.2, 52, 31.1, 69.1, 104, 63.4, 81.6, 101.8, 59.5], s: [2, 0, -2, -4], t: [54.4, 25.3, 9.5, 13.6, 13.5], arm: [-0.72, -0.407, -0.562] },
      mag: { k: [-33, -68, 20], d: [0.7361, -0.0332, 0.6761], n: [0.045, 0.999, 0], f: [-0.9, 33.1, 19.7, -4.3, 39.5, 23.5, -7, 85.3, 50.8, -1.4, 35.4, 21.3], s: [2, 0, -2, -4], t: [8, 9.7, 36.9, 27.5, -6.2], arm: [-0.673, -0.405, -0.618] },
    },
    sniper: {
      R: { k: [43.6, -45, 0.6], d: [0.4547, -0.0372, 0.8898], n: [-0.8826, -0.1524, 0.4447], f: [31.5, 54.3, 52.6, 67.7, 87.6, 53.2, 76, 84.3, 49.8, 77.1, 75.4, 45.2], s: [11.3, 0, -2, -4], t: [18.7, 78, 5.3, 22.5, 26.8], arm: [0.12, -0.34, -0.93] },
      L: { k: [31.1, -28.5, 265.5], d: [0.7718, -0.074, 0.6316], n: [0.0018, 0.9935, 0.1142], f: [34.3, 34.2, 27.2, 54, 45.4, 27.5, 74.6, 25.3, 9.4, 78.4, 18.2, 4.2], s: [2, 0, -2, -4], t: [55.8, 27.4, 11, 14.5, 13], arm: [-0.72, -0.407, -0.562] },
      mag: { k: [24, -100, 139], d: [0.8639, 0.0606, 0.5], n: [-0.07, 0.9975, 0], f: [57.8, 14.9, 12.9, 68.3, 22.8, 13.7, 78, 12.7, 6.8, 79.8, 11.5, 4.5], s: [2, 0, -2, -4], t: [38.7, 39.8, 11.7, 17.9, 18.8], arm: [-0.696, -0.469, -0.544] },
      bolt: { k: [101, 8, 15], d: [-0.2858, 0.0896, 0.9541], n: [-0.9579, 0, -0.287], f: [23.1, 87.8, 52.5, 35.9, 100.8, 61.1, 36, 100.2, 59.8, 36.2, 100, 59.9], s: [2, 0, -2, -4], t: [34, 23.4, 12, 21.2, 21.2], arm: [0.12, -0.34, -0.93], knob: [64, 44, 7] },
    },
    pistol: {
      R: { k: [35.6, -34.1, -8.2], d: [0.249, -0.1089, 0.9624], n: [-0.9681, -0.0577, 0.2439], f: [8.3, 84.4, 7.3, 40.9, 94.3, 56.7, 56.8, 87.5, 52, 53.2, 73.5, 43.3], s: [-8.3, 0, -2, -4], t: [8, 73.6, 19.8, 21.4, 32.9], arm: [0.36, -0.42, -0.83] },
      L: { k: [-51, -74.2, 22.7], d: [-0.2245, -0.3412, 0.9128], n: [0.9704, 0.0076, 0.2415], f: [88, 38.9, 22.8, 88, 95.7, 57, 88, 94.7, 56.6, 88, 57, 32.3], s: [2, 0, -2, -4], t: [43.6, 15.1, -6, 5.2, -34.8], arm: [-0.514, -0.432, -0.741] },
      mag: { k: [37.7, -146, -31.2], d: [0.9282, -0.123, 0.3512], n: [0.148, 0.988, -0.0451], f: [35, 50, 30, 35, 50, 30, 35, 50, 30, 35, 50, 30], s: [2, 0, -2, -4], t: [60.1, 57.3, 16.5, 14.5, 10.9], arm: [-0.594, -0.594, -0.542] },
      rack: { k: [29.6, 97.2, -12.9], d: [0.9172, 0.3369, 0.2129], n: [0.3501, -0.9363, -0.0265], f: [88, 42.4, 25.8, 88, 39.4, 21.4, 88, 34, 6.5, 74, 35.1, 18.4], s: [2, 0, -2, -4], t: [73.1, 35.4, 44.7, 21.3, 26.5], arm: [-0.57, -0.456, -0.684] },
    },
    stark: {
      R: { k: [42.3, -54.5, -16.6], d: [0.4828, -0.1452, 0.8636], n: [-0.8739, -0.1444, 0.4642], f: [18.6, 67.6, 9.9, 44.3, 75, 47.3, 44.7, 75.3, 45.8, 41.3, 57.7, 34.4], s: [19.8, 0, -2, -4], t: [8.2, 68.4, 8.8, 23.1, 29.3], arm: [0.12, -0.34, -0.93] },
      L: { k: [32.1, -38.4, 312.5], d: [0.784, -0.0721, 0.6165], n: [0.0472, 0.9973, 0.0566], f: [35.9, 41.5, 35.7, 56.7, 56.3, 34.2, 75.4, 33.4, 2, 81.2, 27.8, 15.3], s: [2, 0, -2, -4], t: [58, 26, 10, 14, 14], arm: [-0.72, -0.407, -0.562] },
      mag: { k: [-46.5, -101.7, 159.2], d: [-0.1478, 0.3419, 0.928], n: [0.9846, 0.1399, 0.1053], f: [52.8, 59.1, 35.5, 60.2, 70.5, 43.6, 57.2, 67.6, 42.5, 48.9, 55.6, 32.8], s: [2, 0, -2, -4], t: [48, 18, -5.2, 10.6, -22.8], arm: [-0.422, -0.422, -0.803] },
      rack: { k: [-50.8, 69.9, 112.3], d: [-0.1558, 0.3867, 0.9089], n: [0.9843, 0.1382, 0.1099], f: [88, 51.1, 30.1, 36.2, 60.2, 38.1, 18.2, 50.5, 32, 21.5, 104, 62.2], s: [2, 0, -2, -4], t: [80, 10.6, -5.6, -8, -21.7], arm: [-0.449, -0.419, -0.789] },
    },
    zapotron: {
      R: { k: [42.1, -53.8, -17.2], d: [0.4643, -0.1328, 0.8757], n: [-0.8846, -0.1178, 0.4512], f: [28.1, 40.4, 32.8, 43.8, 69.5, 54, 43.9, 72.5, 48.1, 40.6, 57.2, 34.2], s: [16.5, 0, -2, -4], t: [8, 65.5, 10.7, 21.9, 25.9], arm: [0.12, -0.34, -0.93] },
      L: { k: [37.5, -27.7, 221.1], d: [0.7748, -0.007, 0.6321], n: [0.0086, 1, 0.0005], f: [35.5, 24.2, 13.8, 54.2, 21.1, 12.2, 65, 14.5, 8.4, 69.3, 81.2, 47.7], s: [2, 0, -2, -4], t: [66.2, 25.7, 0.4, 4.9, 9.6], arm: [-0.739, -0.407, -0.537] },
      mag: { k: [24.7, -158.3, 113.3], d: [0.8937, -0.0328, 0.4474], n: [0.0052, 0.998, 0.0628], f: [57.7, 79.5, 47.7, 61.1, 38.1, 16.5, 68.3, 34.9, 3.5, 68.2, 29.1, 5.6], s: [2, 0, -2, -4], t: [44.2, 34.6, 25.5, 14.7, 12.4], arm: [-0.696, -0.469, -0.544] },
      rack: { k: [-54, 69.5, 90.3], d: [-0.1515, 0.3034, 0.9407], n: [0.9854, 0.1206, 0.1198], f: [43.2, 103.6, 64, 31.1, 2, 2, 25.8, 10.5, 35, 24.4, 100.3, 61.2], s: [2, 0, -2, -4], t: [70.8, 13.3, 1.6, 9.8, -19.3], arm: [-0.449, -0.419, -0.789], via: [-110, -20, 20] },
    },
    knife: {
      R: { k: [30.5, -5.3, 14.4], d: [0.0577, -0.4564, 0.8879], n: [-0.9889, -0.1484, -0.0121], f: [10.3, 14.7, 8.2, 8.3, 42.4, 51.3, 54.6, 95.2, 44.2, 88, 76.3, 24.4], s: [2, 0, -2, -4], t: [13.6, 28.1, 14.8, 25.9, 24.8], arm: [0.1, 0.45, -0.88] },
    },
    frag: {
      R: { k: [44, -17.5, -23.3], d: [0.0272, 0.085, 0.996], n: [-0.9996, 0, 0.0273], f: [-5, 51, 28.4, 2.1, 48.8, 29.7, 3.3, 44.6, 26.3, 14.9, 15.6, 6.3], s: [2, 0, -2, -4], t: [22.5, 40.9, 12.5, 23.7, 19.4], arm: [0.1, -0.35, -0.93] },
    },
    flash: {
      R: { k: [33.9, -6.4, -17.6], d: [0.0203, 0.1231, 0.9922], n: [-0.9998, 0.0028, 0.0201], f: [-0.5, 51.1, 30.8, 5, 65.8, 40.5, 2.6, 57.1, 35.3, -8.4, 44.2, 26.4], s: [2, 0, -2, -4], t: [22, 32, 10.7, 23.3, 17.8], arm: [0.1, -0.35, -0.93] },
    },
  };
  const made = {};
  H.of = (id) => { if (!H.on() || !H.GRIPS[id]) return null; if (!rest) H.setup(G.models.get('hands').extras); if (made[id]) return made[id]; const o = (made[id] = {}), g = H.GRIPS[id]; for (const k in g) o[k] = H.grip(g[k], k === 'R' || k === 'bolt'); if (o.bolt && o.bolt.knob) o.knob = o.bolt.knob; return o; };
})();
