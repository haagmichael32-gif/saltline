// zombie-dog.js - the body and the movement of the zombie dog. It uses the same 16 bones as the other zombies:
// its front legs are their arms, its back legs are their legs. zombies.js builds it, horde.js decides what it does.
(function () {
  const G = globalThis.G, T = globalThis.THREE, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Q = () => new T.Quaternion(), TAU = Math.PI * 2, { ik, limbQ, basisQ } = G.limbs;
  const HIP = [0, 0.56, 0.34], SPINE = [0, 0.03, -0.19], CHEST = [0, 0.03, -0.28], HEAD = [0, 0.08, -0.35], SHOULDER = [0.105, -0.12, -0.17], THIGH = [0.085, -0.04, 0]; // each from the joint before it
  const DIM = { hip: 0.56, torso: 0.5, sw: 0.105, hw: 0.085, UA: 0.25, FA: 0.25, TH: 0.27, SH: 0.3, size: 0.8 };
  const rest = () => {
    const p = [V(...HIP)]; p.push(p[0].clone().add(V(...SPINE))); p.push(p[1].clone().add(V(...CHEST))); p.push(p[2].clone().add(V(...HEAD)));
    for (const s of [1, -1]) { const a = p[2].clone().add(V(s * SHOULDER[0], SHOULDER[1], SHOULDER[2])); p.push(a, a.clone().setY(a.y - DIM.UA), a.clone().setY(a.y - DIM.UA - DIM.FA)); }
    for (const s of [1, -1]) { const a = p[0].clone().add(V(s * THIGH[0], THIGH[1], THIGH[2])); p.push(a, a.clone().setY(a.y - DIM.TH), a.clone().setY(a.y - DIM.TH - DIM.SH)); } return p;
  };

  /* ---------- the body: a starved hound, skin torn off its ribs ---------- */
  const body = ({ R, push, ball, box, spike, rod, loft }) => {
    const fur = 0x6b5748, dark = 0x40332b, raw = 0x7c2f27, bone = 0xcbb995, H = 0, S = 1, C = 2, K = 3, sm = G.smooth, z0 = R[2].z;
    const along = (x, y, z) => (z > 0.05 ? [[H, sm(0.05, 0.26, z)], [S, 1 - sm(0.05, 0.26, z)]] : z > -0.12 ? [[S, sm(-0.12, 0.05, z)], [C, 1 - sm(-0.12, 0.05, z)]] : [[C, 1 - sm(-0.34, -0.5, z)], [K, sm(-0.34, -0.5, z)]]).filter((w) => w[1] > 0.001);
    // rings along the body: [z, half width, half height, height]
    const tube = (rings, w, color, seg = 14) => {
      const pos = [], uv = [], idx = []; let run = 0; rings.forEach(([z, rx, ry, cy, dx = 0], j) => { if (j) run += Math.abs(z - rings[j - 1][0]); for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, c = Math.cos(a), s = Math.sin(a); pos.push(dx + c * rx * (s < 0 ? 1 - 0.25 * s * s : 1), cy + s * ry, z); uv.push((i / seg) * 2, run * 2); } });
      for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); push('skin', g, color, w);
    };
    tube([[0.47, 0.02, 0.025, 0.59], [0.43, 0.075, 0.085, 0.57], [0.34, 0.112, 0.135, 0.55], [0.24, 0.095, 0.112, 0.575], [0.13, 0.082, 0.092, 0.59], [0.02, 0.112, 0.135, 0.55], [-0.1, 0.135, 0.175, 0.525], [-0.22, 0.135, 0.18, 0.53], [-0.32, 0.105, 0.145, 0.57], [-0.4, 0.074, 0.1, 0.645], [-0.5, 0.062, 0.078, 0.705]], along, fur, 16);
    tube([[0.44, 0.03, 0.03, 0.6], [0.52, 0.024, 0.024, 0.59], [0.6, 0.02, 0.02, 0.54], [0.67, 0.014, 0.014, 0.47], [0.72, 0.004, 0.004, 0.42]], H, dark, 7); // a bald tail
    // ribs on both sides; on the left the skin is gone and something glows between them
    for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const z = 0.02 - i * 0.046, g = new T.TorusGeometry(0.128 + 0.012 * Math.sin(i * 0.8), 0.0085, 5, 9, 1.9); g.rotateZ(-0.95); g.scale(s * 1.02, 1.28, 1); g.rotateY(s * 0.1); g.translate(0, 0.53, z); if (s < 0) { const q = g.index.array; for (let k = 0; k < q.length; k += 3) { const t = q[k]; q[k] = q[k + 1]; q[k + 1] = t; } g.computeVertexNormals(); } push('skin', g, s < 0 ? bone : 0x8c7762, along); }
    { const g = new T.SphereGeometry(1, 14, 10); g.scale(0.045, 0.085, 0.105); g.translate(-0.095, 0.54, -0.1); push('glow', g, 0xff3a10, along); }
    for (let i = 0; i < 9; i++) { const z = 0.32 - i * 0.075, y = [0.68, 0.685, 0.68, 0.682, 0.688, 0.7, 0.71, 0.72, 0.745][i], g = new T.ConeGeometry(0.016, i > 4 ? 0.075 : 0.055, 5); g.rotateX(0.55); g.translate(0, y, z); push('skin', g, bone, along); } // spine
    for (const s of [1, -1]) { ball('skin', s > 0 ? 'uarmR' : 'uarmL', -s * 0.012, 0.0, 0.01, 0.055, 0.13, 0.085, fur, { seg: 12 }); ball('skin', s > 0 ? 'thighR' : 'thighL', -s * 0.005, -0.03, 0.01, 0.058, 0.14, 0.1, s > 0 ? fur : raw, { seg: 12 }); }
    const leg = (x, a, b, y, l1, l2, r, z, back) => { const n = y - l1, e = n - l2; loft('skin', [[y - 0.02, r[0], r[0] * 1.5], [y - l1 * 0.55, r[1], r[1] * 1.5, 0, back ? -0.01 : 0], [n + 0.03, r[2], r[2] * 1.25], [n, r[2], r[2] * 1.3], [n - 0.03, r[2] * 0.95, r[2] * 1.2, 0, back ? 0.012 : 0], [n - l2 * 0.45, r[3], r[3] * 1.2, 0, back ? 0.05 : 0.004], [e + 0.05, r[3] * 0.95, r[3] * 1.1, 0, back ? 0.022 : 0], [e + 0.012, r[3] * 1.05, r[3] * 1.15]].map(([h, rx, rz, dx = 0, dz = 0]) => [h, rx, rz, dx, dz + z]), x, (q, h) => (h > n - 0.04 && h < n + 0.04 ? [[b, 1 - sm(n - 0.04, n + 0.04, h)], [a, sm(n - 0.04, n + 0.04, h)]] : h > n ? [[a, 1]] : [[b, 1]]), fur, { seg: 9 }); };
    for (const s of [1, -1]) {
      const k = s > 0 ? 'R' : 'L'; leg(R[s > 0 ? 4 : 7].x, s > 0 ? 4 : 7, s > 0 ? 5 : 8, R[4].y, DIM.UA, DIM.FA, [0.042, 0.036, 0.027, 0.02], R[4].z, false); leg(R[s > 0 ? 10 : 13].x, s > 0 ? 10 : 13, s > 0 ? 11 : 14, R[10].y, DIM.TH, DIM.SH, [0.048, 0.044, 0.029, 0.02], R[10].z, true);
      for (const n of ['hand' + k, 'foot' + k]) { ball('skin', n, 0, 0.0, -0.022, 0.032, 0.026, 0.045, dark); for (let i = -1; i < 2; i++) { ball('skin', n, i * 0.02, -0.006, -0.056, 0.012, 0.014, 0.02, dark, { seg: 6, seg2: 5 }); spike('skin', n, i * 0.021, -0.012, -0.082, 0.006, 0.03, 0x1a1411, { rx: -1.9 }); } }
    }
    // head: narrow skull, bare teeth, one ear left
    ball('skin', 'head', 0, 0.035, -0.055, 0.072, 0.066, 0.092, fur, { seg: 14, seg2: 10 }); ball('skin', 'head', 0, 0.0, -0.05, 0.062, 0.055, 0.075, fur, { seg: 12 }); { const y = R[3].y, z = R[3].z; tube([[z - 0.08, 0.052, 0.05, y + 0.02], [z - 0.13, 0.043, 0.038, y + 0.018], [z - 0.2, 0.034, 0.029, y + 0.01], [z - 0.255, 0.028, 0.024, y + 0.004], [z - 0.27, 0.006, 0.006, y + 0.002]], K, fur, 10); }
    ball('skin', 'head', 0, 0.018, -0.262, 0.017, 0.013, 0.014, 0x0d0a09, { seg: 8 }); box('skin', 'head', 0, -0.072, -0.135, 0.056, 0.024, 0.19, fur, { rx: -0.34 }); box('skin', 'head', 0, -0.052, -0.13, 0.036, 0.014, 0.16, 0x5b1712, { rx: -0.34 }); ball('skin', 'head', 0, -0.03, -0.06, 0.044, 0.035, 0.05, 0x2a0b08); // muzzle, jaw, tongue
    for (const s of [1, -1]) {
      for (let i = 0; i < 6; i++) { const z = -0.115 - i * 0.026, big = i === 4 ? 1.9 : 1; spike('skin', 'head', s * (0.038 - i * 0.0028), -0.02 - (big > 1 ? 0.012 : 0), z, 0.0065 * (big > 1 ? 1.25 : 1), 0.026 * big, 0xd8caa0, { rx: Math.PI, seg: 4 }); spike('skin', 'head', s * (0.026 - i * 0.0014), -0.048 - i * 0.0088, z + 0.004, 0.0055, 0.024 * (i === 4 ? 1.7 : 1), 0xcdbf95, { seg: 4 }); }
      ball('skin', 'head', s * 0.043, 0.05, -0.108, 0.022, 0.02, 0.022, 0x120a08); ball('glow', 'head', s * 0.046, 0.051, -0.121, 0.0135, 0.0125, 0.0115, 0xffb347, { seg: 8, seg2: 6 }); box('skin', 'head', s * 0.043, 0.072, -0.115, 0.036, 0.012, 0.04, dark, { rz: s * 0.45 });
    }
    spike('skin', 'head', 0.052, 0.12, -0.005, 0.03, 0.11, dark, { seg: 5, rz: -0.35, rx: 0.35 }); spike('skin', 'head', -0.05, 0.1, -0.005, 0.03, 0.05, raw, { seg: 5, rz: 0.5, rx: 0.3 }); ball('skin', 'chest', 0.08, 0.02, -0.12, 0.05, 0.07, 0.06, raw); // torn shoulder
  };

  /* ---------- how it moves. Poses face -Z; zombies.js turns them ---------- */
  const E = new T.Euler(0, 0, 0, 'YXZ'), hq = Q(), sq = Q(), cq = Q(), t1 = V(), t2 = V(), t3 = V(), pole = V(), AHEAD = V(0, 0, -1), joint = (out, base, q, [x, y, z], s = 1) => out.set(s * x, y, z).applyQuaternion(q).add(base);
  const frac = (v) => v - Math.floor(v), limb = (p, b, set, n, foot, l1, l2, front) => { pole.set(0, 0, front ? 1 : -1); ik(p[n], foot, l1, l2, pole, p[n + 1]); set(b[n], t3.subVectors(p[n + 1], p[n])); set(b[n + 1], t3.subVectors(foot, p[n + 1])); };
  const frame = (p, q, hx, hy, hz) => { joint(p[1], p[0].set(hx, hy, hz), hq, SPINE); joint(p[2], p[1], sq, CHEST); joint(p[3], p[2], cq, HEAD); q(0, hq); q(1, sq); q(2, cq); for (const s of [1, -1]) { joint(p[s > 0 ? 4 : 7], p[2], cq, SHOULDER, s); joint(p[s > 0 ? 10 : 13], p[0], hq, THIGH, s); } };
  // o: {a, q, lift, hit, rise, sp} as for the others. The gait goes from a trot over to a gallop, where both back feet land close together, then both front feet.
  function animate(s, j, D, Y, { a, q, lift, hit, rise, sp }) {
    const p = this.p, b = this.bones, ACT = G.ZED_ACT, run = j.run, g = G.smooth(2.4, 4.6, sp), c = j.phase / TAU, leap = a === ACT.LEAP || a === ACT.HOP ? 1 : 0, wave = Math.sin((c + 0.08) * TAU), wave2 = Math.cos((c + 0.08) * TAU), idle = Math.sin(j.wob * 2.6), low = (1 - run) * 0.02;
    const pitch = wave * 0.13 * g * run + lift * 0.3 - hit * 0.16 + leap * 0.12 - j.flinch * 0.12 - (1 - rise) * 0.3, arch = wave2 * 0.24 * g * run, sway = Math.sin(c * TAU) * 0.05 * run * (1 - g), hy = 0.56 - low + wave2 * 0.035 * g * run + Math.abs(Math.sin(c * TAU)) * 0.012 * run * (1 - g) - lift * 0.1 + j.flinch * -0.03, dz = 0.34 + lift * 0.1 - hit * 0.3;
    hq.setFromEuler(E.set(pitch - arch, -sway, 0)); sq.setFromEuler(E.set(pitch, 0, sway * 0.6)); cq.setFromEuler(E.set(pitch + arch * 0.8, sway, 0)); frame(p, (i, r) => b[i].quaternion.copy(r), 0, hy, dz);
    b[3].quaternion.setFromEuler(E.set(-pitch * 0.4 + 0.1 + idle * 0.04 * (1 - run) + lift * 0.5 - hit * 0.28 - arch * 0.3 + (1 - run) * -0.16, Math.sin(j.wob * 1.3) * 0.22 * (1 - run) + Math.sin(hit * 6) * 0.2, Math.sin(j.wob * 3.1) * 0.07));
    const A = Math.min(0.38, 0.1 + sp * 0.05) * run, st = 0.52 - 0.18 * g, up = (0.07 + 0.07 * g) * run;
    for (let n = 0; n < 4; n++) { // back right, back left, front right, front left
      const front = n > 1, sg = n % 2 ? -1 : 1, k = frac(c + G.lerp([0, 0.5, 0.5, 0][n], [0, 0.12, 0.5, 0.63][n], g)), i = front ? (sg > 0 ? 4 : 7) : sg > 0 ? 10 : 13, base = front ? -0.31 : 0.36, f = p[i + 2]; let z, y; if (k < st) { z = G.lerp(-A, A, k / st); y = 0; } else { const t = (k - st) / (1 - st); z = G.lerp(A, -A, t * t * (3 - 2 * t)); y = Math.sin(t * Math.PI) * up; }
      f.set(sg * (front ? 0.1 : 0.095), 0.04 + y, base + z + (1 - run) * (sg * 0.03) + (front ? -hit * 0.24 : 0)); if (front && lift) f.y += lift * (sg === j.side ? 0.26 : 0.1); if (leap) f.set(sg * 0.1, p[i].y - 0.24, p[i].z + (front ? -0.36 : 0.36)); if (front && rise < 1) f.lerp(t1.set(sg * 0.14, p[i].y + 0.3, p[i].z - 0.3), 1 - rise);
      limb(p, b, (o, d) => limbQ(o.quaternion, d, AHEAD), i, f, front ? D.UA : D.TH, front ? D.FA : D.SH, front); b[i + 2].quaternion.setFromEuler(E.set(y ? -0.7 * Math.sin(((k - st) / (1 - st)) * Math.PI) : 0, 0, 0));
    }
    const B = this.body; if (B) { B.jaw = 0.22 + idle * 0.05 * (1 - run) + Math.abs(wave) * 0.1 * run + lift * 0.45 - hit * 0.3 + leap * 0.45; B.tail[0] = -0.32 + 0.3 * run * g + wave * 0.12 * run + leap * 0.25 - lift * 0.1; B.tail[1] = Math.sin(j.wob * 1.9) * 0.1 + Math.sin(c * TAU) * 0.09 * run; }
  }
  // Up a wall and over an edge: nose up, scratching with all fours, then the body tips over the edge.
  function hang(s, j, D, a, q) {
    const p = this.hp, b = this.hq, H = s.hold, u = H.u, e = H.e, P = H.p, turn = (s.y / G.ZED_GRIP) * 0.5, wall = H.wall, sway = Math.sin(turn * TAU) * wall, k = G.smooth(0.22, 0.92, P), th = G.lerp(1.28, 0, k), claw = a === G.ZED_ACT.CLAW, beat = claw ? Math.sin(j.wob * 11) : 0;
    hq.setFromEuler(E.set(th + 0.1 * wall, 0, sway * 0.08)); sq.setFromEuler(E.set(th, 0, 0)); cq.setFromEuler(E.set(th * 0.94, 0, -sway * 0.1)); frame(p, (i, r) => b[i].copy(r), sway * 0.03, G.lerp(0.2, 0.56, k), G.lerp(Math.min(0.1, 0.24 - e), 0.34, k)); b[3].setFromEuler(E.set(th * 0.55 + beat * 0.1, Math.sin(j.wob * 2.7) * 0.15, 0));
    for (let n = 0; n < 4; n++) {
      const front = n > 1, sg = n % 2 ? -1 : 1, i = front ? (sg > 0 ? 4 : 7) : sg > 0 ? 10 : 13, f = p[i + 2], c = frac(turn + (sg > 0) * 0.5 + (front ? 0 : 0.25)), y = front ? p[i].y + 0.34 : p[i].y - 0.12, go = c < 0.5 ? y - G.ZED_GRIP * c * 1.4 : y - G.ZED_GRIP * 0.7 * (1 - G.smooth(0.5, 1, c));
      f.set(sg * 0.12, go, -(e - 0.04) + (c < 0.5 ? 0 : 0.07)); if (front && go > u - 0.02) f.set(sg * 0.12, u + 0.035, -(e + 0.08)); if (front && claw) f.set(sg * 0.1, u + 0.12 + 0.2 * Math.max(0, beat * sg), -(e + 0.05 + 0.24 * Math.max(0, -beat * sg))); if (!front && f.y > u - 0.05) f.y = Math.max(0.03, u - 0.05);
      const on = front ? G.smooth(0.05, 0.4, P) : G.smooth(0.5, 0.78, P), off = G.smooth(0.78, 1, P); if (on) f.lerp(t1.set(sg * 0.12, Math.max(0.04, u + 0.035), front ? Math.min(-(e + 0.1), p[i].z + 0.1) : -(e + 0.02)), claw && front ? 0 : on); if (off) f.lerp(t2.set(sg * 0.1, 0.04, front ? -0.31 : 0.36), off);
      limb(p, b, (o, d) => limbQ(o, d, t1.set(0, -Math.sin(th) * 0.4, -1)), i, f, front ? D.UA : D.TH, front ? D.FA : D.SH, front); b[i + 2].setFromEuler(E.set(th * 0.6, 0, 0));
    }
  }
  // Dead: the same points as for a person, but the trunk lies along the ground
  const LAY = Q().setFromAxisAngle(V(1, 0, 0), Math.PI / 2);
  function poseRag() {
    const P = this.rag.P, b = this.bones, o = this.root.position, g = (n) => V(P[n].x - o.x, P[n].y - o.y, P[n].z - o.z), pel = g('pelvis'), nk = g('neck'), hx = g('hiR').sub(g('hiL')), sx = g('shR').sub(g('shL')), up = nk.clone().sub(pel), mx = hx.clone().normalize().add(sx.clone().normalize());
    basisQ(b[0].quaternion, hx, up).multiply(LAY); b[0].position.copy(pel); basisQ(b[1].quaternion, mx, up).multiply(LAY); b[1].position.copy(pel).addScaledVector(up, 0.23); basisQ(b[2].quaternion, sx, up).multiply(LAY); b[2].position.copy(pel).addScaledVector(up, 0.57); basisQ(b[3].quaternion, sx, g('head').sub(nk)).multiply(LAY); b[3].position.copy(nk);
    for (const [x, y, z, n, F] of [['shR', 'elR', 'haR', 4, 2], ['shL', 'elL', 'haL', 7, 2], ['hiR', 'knR', 'foR', 10, 0], ['hiL', 'knL', 'foL', 13, 0]]) { const A = g(x), B = g(y), C = g(z), f = t1.set(0, 0, -1).applyQuaternion(b[F].quaternion).clone(); b[n].position.copy(A); limbQ(b[n].quaternion, B.clone().sub(A), f); b[n + 1].position.copy(B); limbQ(b[n + 1].quaternion, C.clone().sub(B), f); b[n + 2].position.copy(C); b[n + 2].quaternion.copy(b[n + 1].quaternion); }
  }
  G.ZED_DOG = { DIM, rest, body, animate, hang, poseRag, skullAt: V(0, 0.02, -0.17), LOOK: { gore: [0.1, 0.007, 0.005], blood: 0.75, glow: 3.4 }, STYLE: { stride: 1.7 } };
})();
