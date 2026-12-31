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
      R: { k: [40.2, -51.4, -1.9], d: [0.1979, 0.1901, 0.9616], n: [-0.9606, -0.1577, 0.2288], f: [20.5, 13.6, 22.5, 39.3, 71.9, 48.7, 54.1, 67.1, 50.1, 64.0, 48.9, 21.2], s: [6.1, -3.4, -1.5, -4.5], t: [40.8, 42.7, 16.9, 43.0, -40.3], arm: [0.12, -0.34, -0.93] },
      L: { k: [24.9, -7.7, 234.1], d: [0.7793, -0.2841, 0.5586], n: [0.2605, 0.9575, 0.1236], f: [45.7, 24.5, 26.5, 59.5, 43.6, 41.2, 70.1, 38.9, 29.1, 76.0, 27.4, 16.6], s: [2.9, -1.1, -3.6, -5.1], t: [60.4, 25.6, -2.5, 15.1, -6.2], arm: [-0.62, -0.5, -0.6] },
      mag: { k: [-43.1, -81.7, 166.2], d: [-0.2003, 0.3553, 0.9131], n: [0.9793, 0.1004, 0.1757], f: [66.7, 100, 59.9, 69, 104, 62.5, 66.5, 102.6, 61.6, 68.2, 102.1, 61.4], s: [2, 0, -2, -4], t: [44.6, 25.2, 8.8, 13.7, 9.7], arm: [-0.422, -0.422, -0.803] },
      rack: { k: [-43.2, 84.6, 107.8], d: [-0.0873, 0.5416, 0.8361], n: [0.9864, 0.1643, -0.0035], f: [24.0, 47.6, 25.8, 25.8, 60.0, 34.4, 29.5, 60.5, 27.8, 15.3, 106.2, 70.0], s: [3.1, -1.4, 1.1, -1.5], t: [35.3, 21.3, 14.3, 20.4, -4.1], arm: [-0.449, -0.419, -0.789] },
    },
    smg: {
      R: { k: [39.7, -50.3, -3.5], d: [0.1837, 0.183, 0.9658], n: [-0.9666, -0.1449, 0.2113], f: [14.5, 39.7, 39.9, 37.3, 71.5, 48.3, 50.6, 67.8, 50.3, 61.0, 51.4, 14.9], s: [5.6, -2.4, -0.1, -6.8], t: [37.8, 43.3, 15.6, 36.8, -41.6], arm: [0.12, -0.34, -0.93] },
      L: { k: [-39.6, -33.5, 171.9], d: [0.0388, -0.0576, 0.9976], n: [0.9942, 0.1024, -0.0327], f: [14.8, 54.3, 34.5, 42.2, 76.4, 32.2, 36.4, 68.3, 39.7, 24.3, 48.9, 22.9], s: [2.0, 0.5, -2.1, -5.1], t: [24.8, 4.9, 10.4, 6.9, 21.2], arm: [-0.55, -0.52, -0.65] },
      mag: { k: [-44.3, -110.9, 115.7], d: [-0.1364, 0.6169, 0.7751], n: [0.9893, 0.1253, 0.0744], f: [38.4, 55.2, 32.5, 58.9, 69.4, 47.0, 71.4, 63.0, 40.4, 80.1, 46.3, 29.8], s: [1.5, 0.4, -2.4, -6.3], t: [22.9, 15.0, -3.6, -1.9, 28.8], arm: [-0.422, -0.422, -0.803] },
      rack: { k: [-59.9, 68.8, 127.4], d: [0.2675, 0.3908, 0.8807], n: [0.9631, -0.138, -0.2313], f: [57.6, 30.7, 26.1, 21.0, 39.7, 29.6, 12.6, 92.9, 68.2, 78.2, 53.2, 4.4], s: [5.4, 2.1, -1.2, -3.7], t: [68.6, 29.6, 2.3, 1.5, -5.4], arm: [-0.52, -0.42, -0.74] },
    },
    lmg: {
      R: { k: [39.3, -53.1, -25.0], d: [0.1768, 0.1874, 0.9662], n: [-0.967, -0.1498, 0.206], f: [13.4, 38.6, 36.4, 36.5, 73.1, 48.9, 49.9, 71.3, 45.9, 61.1, 50.8, 19.0], s: [6.9, -1.9, -2.3, -4.2], t: [37.2, 40.1, 9.4, 45.4, -38.0], arm: [0.12, -0.34, -0.93] },
      L: { k: [17.3, -16.6, 271.2], d: [0.7435, -0.2043, 0.6367], n: [0.315, 0.9469, -0.0639], f: [26.5, 44.2, 36.7, 52.3, 50.3, 35.6, 66.8, 43.4, 16.3, 72.5, 41.5, 24.4], s: [1.9, -0.6, -3.1, -5.1], t: [48.6, 16.9, -2.3, 3.3, -3.6], arm: [-0.62, -0.5, -0.6] },
      mag: { k: [23.7, -155.1, 111.6], d: [0.9651, -0.0975, 0.2432], n: [0.0622, 0.9869, 0.1489], f: [36.7, 38.5, 38.8, 44.6, 47.5, 21.5, 43.9, 44.9, 23.2, 33.2, 43.4, 24.2], s: [3.7, 0.6, -1.8, -4.5], t: [31.9, 18.2, 15.5, 24.5, 22.7], arm: [-0.739, -0.407, -0.537] },
      rack: { k: [29.2, 138.0, 205.4], d: [0.9887, -0.0053, 0.15], n: [-0.0186, -0.996, 0.0873], f: [60.1, 27.9, 16.8, 63.1, 27.7, 7.7, 55.4, 26.3, 16.7, 62.6, 73.2, 46.0], s: [3.5, 0.6, -1.5, -5.6], t: [58.2, 16.0, 2.2, -2.5, 12.6], arm: [-0.721, -0.421, -0.551], via: [-190, 20, 190] },
    },
    shotgun: {
      R: { k: [21.9, -16.5, -32.6], d: [-0.2307, -0.2397, 0.943], n: [-0.9719, 0.0094, -0.2353], f: [-2.3, 4.7, 2.9, 82.5, 63.3, 36.3, 82.0, 57.9, 34.4, 84.6, 70.9, 43.6], s: [-4.0, 0.7, -2.8, -6.4], t: [52.1, 12.3, 14.5, 41.0, 5.2], arm: [0.42, -0.55, -0.72] },
      L: { k: [16.6, -36.4, 352.6], d: [0.6626, -0.2694, 0.6988], n: [0.2574, 0.9581, 0.1253], f: [23.2, 37.9, 32.3, 42.5, 65.0, 39.1, 63.2, 59.8, 22.7, 81.1, 38.6, 9.0], s: [1.7, 0.9, -1.6, -6.4], t: [44.1, 27.1, 5.3, 3.1, -23.3], arm: [-0.62, -0.5, -0.6] },
      mag: { k: [-33, -68, 20], d: [0.7361, -0.0332, 0.6761], n: [0.045, 0.999, 0], f: [-0.9, 33.1, 19.7, -4.3, 39.5, 23.5, -7, 85.3, 50.8, -1.4, 35.4, 21.3], s: [2, 0, -2, -4], t: [8, 9.7, 36.9, 27.5, -6.2], arm: [-0.673, -0.405, -0.618] },
    },
    sniper: {
      R: { k: [39.5, -50.7, 0.9], d: [0.1763, 0.1894, 0.9659], n: [-0.9672, -0.1491, 0.2058], f: [13.7, 40.0, 39.2, 36.9, 74.0, 50.7, 51.1, 71.8, 45.6, 63.9, 50.5, 21.0], s: [6.9, -1.5, -2.0, -4.6], t: [37.4, 40.5, 9.7, 47.2, -38.3], arm: [0.12, -0.34, -0.93] },
      L: { k: [27.1, -37.2, 281.6], d: [0.7492, -0.1892, 0.6347], n: [0.1714, 0.9811, 0.0901], f: [35.2, 41.3, 33.3, 56.3, 48.3, 27.5, 74.9, 29.8, 15.7, 85.6, 15.3, 5.8], s: [-0.3, 1.1, -2.3, -5.5], t: [51.2, 30.6, -1.5, 6.5, -28.4], arm: [-0.62, -0.5, -0.6] },
      mag: { k: [33.2, -86.4, 129.5], d: [0.8811, 0.0088, 0.4729], n: [-0.0378, 0.9979, 0.0519], f: [61.7, 22.9, 17.3, 75.7, 21.8, 6.2, 84.4, 12.5, 7.6, 87.6, 7.6, 3.3], s: [0.8, 0.7, -1.9, -9.5], t: [31.8, 60.0, 4.6, -6.2, -49.0], arm: [-0.696, -0.469, -0.544] },
      bolt: { k: [101.3, 14.9, 12.4], d: [-0.1256, 0.0383, 0.9913], n: [-0.9822, 0.1362, -0.1297], f: [30.5, 57.3, 24.9, 39.0, 79.9, 54.6, 40.4, 81.7, 49.8, 40.7, 82.8, 49.7], s: [0.3, 1.0, -2.0, -5.4], t: [21.8, 24.9, 2.9, 3.3, 10.3], arm: [0.12, -0.34, -0.93], knob: [64, 44, 7] },
    },
    pistol: {
      R: { k: [50.5, -28.1, -27.4], d: [0.4874, 0.1574, 0.8589], n: [-0.8415, -0.1778, 0.5101], f: [38.9, 30.4, 17.9, 57.3, 64.6, 40.2, 60.3, 60.8, 37, 62.1, 39.7, 24.6], s: [-11, 0, -2, -4], t: [66.7, 47.9, 30.5, 21.3, -45], arm: [0.36, -0.42, -0.83] },
      L: { k: [-52.7, -67, 8.1], d: [-0.2247, -0.167, 0.96], n: [0.9678, 0.0764, 0.2398], f: [66.8, 37.3, 23.2, 72.6, 42.5, 26.8, 77.7, 35.8, 37.7, 86.2, 35.3, 27], s: [-6.2, 0.6, -11, -6.7], t: [52.5, 9.2, 36.4, 0.8, 18.8], arm: [-0.262, -0.303, -0.916] },
      mag: { k: [-7.5, -140.5, -51.5], d: [0.9266, 0.1626, 0.3391], n: [-0.1114, 0.9799, -0.1653], f: [2.8, 57.5, 35.8, 9.8, 62.9, 39.1, 16.3, 49.3, 42, 12.7, 48, 29.8], s: [-9.4, -2.7, -2, -1.7], t: [15, 13.2, 0.1, 8, -26], arm: [-0.594, -0.594, -0.542] },
      rack: { k: [-9.8, 93.8, -11.7], d: [0.7291, 0.665, 0.1618], n: [0.6751, -0.7377, -0.0102], f: [63.6, 58.6, 36.1, 63.3, 64.2, 39.8, 53.1, 64.1, 39.7, 43.2, 48.1, 29.8], s: [3, 0, -2, -4], t: [31.2, 14.1, 20.6, 8.1, 34.1], arm: [-0.57, -0.456, -0.684] },
    },
    stark: {
      R: { k: [38.5, -55.8, -2.3], d: [0.15, 0.1758, 0.9729], n: [-0.9795, -0.1073, 0.1704], f: [14.0, 39.9, 37.4, 36.1, 73.2, 51.0, 49.9, 73.4, 46.6, 58.3, 56.3, 19.6], s: [4.3, -0.7, -2.4, -5.7], t: [37.7, 42.3, 10.8, 49.2, -39.7], arm: [0.12, -0.34, -0.93] },
      L: { k: [10.0, -42.6, 290.6], d: [0.6635, -0.2801, 0.6938], n: [0.3744, 0.9271, 0.0163], f: [21.6, 39.8, 33.1, 44.6, 59.4, 43.0, 66.5, 43.5, 23.3, 78.6, 24.6, 13.0], s: [0.8, 1.2, -1.4, -5.6], t: [41.0, 19.2, -2.4, 4.8, 2.6], arm: [-0.62, -0.5, -0.6] },
      mag: { k: [-49.9, -103.3, 158.5], d: [-0.1829, 0.2096, 0.9605], n: [0.9737, 0.1734, 0.1475], f: [60.5, 44.8, 28.4, 66.1, 52.7, 45.5, 59.4, 51.9, 27.3, 43.6, 48.1, 24.5], s: [2.4, -0.6, -1.9, -4.8], t: [53.9, 17.8, -3.7, 9.5, 20.8], arm: [-0.422, -0.422, -0.803] },
      rack: { k: [-47.6, 74.4, 109.7], d: [0.0216, 0.6059, 0.7952], n: [0.9996, 0.0015, -0.0283], f: [58.4, 49.7, 35.2, 46.6, 55.8, 41.9, 28.9, 52.6, 22.3, 22.4, 64.1, 54.8], s: [5.2, -0.8, -1.6, -5.9], t: [71.8, 45.3, 25.5, 33.5, -21.9], arm: [-0.449, -0.419, -0.789] },
    },
    zapotron: {
      R: { k: [37.8, -57.0, -10.6], d: [0.2189, 0.0871, 0.9719], n: [-0.9653, -0.1258, 0.2287], f: [16.9, 29.5, 39.6, 34.3, 70.8, 48.0, 42.8, 71.3, 48.9, 44.8, 54.8, 22.3], s: [8.5, -1.0, -2.7, -3.6], t: [34.0, 47.3, 21.9, 43.6, -44.3], arm: [0.12, -0.34, -0.93] },
      L: { k: [14.2, -35.5, 220.4], d: [0.6877, -0.2083, 0.6955], n: [0.2913, 0.9566, -0.0016], f: [21.9, 24.9, 23.1, 37.9, 40.3, 42.5, 54.4, 29.9, 28.0, 64.0, 17.5, 14.2], s: [0.0, -0.6, -2.0, -6.5], t: [57.4, 23.2, 5.3, 7.1, -8.3], arm: [-0.62, -0.5, -0.6] },
      mag: { k: [38.5, -163.3, 115.2], d: [0.9146, -0.1003, 0.3917], n: [0.0618, 0.992, 0.1097], f: [73.4, 31.0, 14.7, 77.4, 31.2, 4.2, 85.0, 18.4, 3.1, 86.5, 11.3, 3.7], s: [3.9, -0.1, -1.3, -7.4], t: [62.1, 55.0, 18.3, 28.3, 0.3], arm: [-0.696, -0.469, -0.544] },
      rack: { k: [-43.2, 58.9, 84.0], d: [-0.0947, 0.3399, 0.9357], n: [0.9782, -0.1428, 0.1509], f: [81.9, 41.5, 36.5, 65.5, 44.7, 37.4, 52.2, 58.0, 39.3, 35.2, 73.1, 54.8], s: [2.8, -1.2, -2.2, -7.2], t: [62.4, 31.4, 9.5, 32.8, -27.3], arm: [-0.449, -0.419, -0.789], via: [-110, -20, 20] },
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
    can: { // a soda, measured from the middle of the can: L round it, open the right hand with its index finger behind the ring pull
      L: { k: [-46.5, -21, 49.8], d: [0.1915, 0.3201, 0.9278], n: [0.9568, 0.1496, -0.2492], f: [48.4, 30.1, 25.2, 58, 34.4, 33.2, 58.5, 34.4, 28.8, 55.7, 27.2, 16.6], s: [-11, -6.2, 0.3, -4.1], t: [75.5, 35.8, -0.1, 29.2, 30.9], arm: [-0.5, -0.62, -0.6] },
      open: { k: [69.9, 56.5, -9.3], d: [-0.4862, 0.281, 0.8274], n: [-0.3281, -0.9363, 0.1252], f: [-2.3, 25.8, 30.3, 87.6, 63.9, 39.5, 87.6, 64.1, 39.8, 87.6, 64.1, 39.7], s: [8.9, 0, -2, -4.1], t: [32.9, 22.1, 0.4, 1.4, 8.1], arm: [0.42, -0.6, -0.68] },
    },
  };
  const made = {};
  H.of = (id) => { if (!H.on() || !H.GRIPS[id]) return null; if (!rest) H.setup(G.models.get('hands').extras); if (made[id]) return made[id]; const o = (made[id] = {}), g = H.GRIPS[id]; for (const k in g) o[k] = H.grip(g[k], k === 'R' || k === 'bolt' || k === 'open'); if (o.bolt && o.bolt.knob) o.knob = o.bolt.knob; return o; };
})();
