// soldier.js - procedurally modelled, skinned soldier with IK animation and a Verlet ragdoll.
// Bones are flat children of the root so poses can be written directly in body space.
(function () {
  const G = globalThis.G, T = globalThis.THREE, V = (x, y, z) => new T.Vector3(x, y, z), Q = () => new T.Quaternion();
  // name, rest position. Rest pose: standing, arms down, facing -Z.
  const BONES = [['hips', 0, 0.97, 0], ['spine', 0, 1.1, 0], ['chest', 0, 1.3, 0], ['head', 0, 1.55, 0], ['uarmR', 0.2, 1.45, 0], ['farmR', 0.2, 1.17, 0], ['handR', 0.2, 0.92, 0], ['uarmL', -0.2, 1.45, 0], ['farmL', -0.2, 1.17, 0], ['handL', -0.2, 0.92, 0], ['thighR', 0.1, 0.93, 0], ['shinR', 0.1, 0.5, 0], ['footR', 0.1, 0.09, 0], ['thighL', -0.1, 0.93, 0], ['shinL', -0.1, 0.5, 0], ['footL', -0.1, 0.09, 0]];
  const B = {}; BONES.forEach((b, i) => (B[b[0]] = i)); const REST = BONES.map((b) => V(b[1], b[2], b[3]));
  const UA = 0.28, FA = 0.25, TH = 0.43, SH = 0.41, JAB = 0.58; // JAB: seconds one knife attack takes, as in player.js
  const ease = (t, k) => { if (t <= k[0][0]) return k[0][1]; for (let i = 0; i < k.length - 1; i++) if (t < k[i + 1][0]) return G.lerp(k[i][1], k[i + 1][1], G.smooth(k[i][0], k[i + 1][0], t)); return k[k.length - 1][1]; };

  const buildBody = (team) => {
    const enemy = team === 1, cloth = [], gear = [];
    const C = enemy ? { vest: 0x2c2a28, pouch: 0x38332e, strap: 0x1e1d1c, helm: 0x3a342d, boot: 0x2a221c, glove: 0x201f1e, skin: 0x8a6248, bal: 0x232222, acc: 0xc03a22, pad: 0x2a2826 } : { vest: 0x5b5a40, pouch: 0x6d6a4a, strap: 0x3a3a2c, helm: 0x5a5b42, boot: 0x4a3a2a, glove: 0x34352e, skin: 0xb07f5e, bal: 0x3c3f36, acc: 0x2f7fc4, pad: 0x3c3d30 };
    const push = (list, g, color, w, uv) => { // w: fn(x,y,z)->[[bone,weight],..] or bone index
      g = G.paintGeo(g, color, uv || 1); const p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const a = typeof w === 'number' ? [[w, 1]] : w(p.getX(i), p.getY(i), p.getZ(i)); let s = 0; a.forEach(([, k]) => (s += k)); a.forEach(([b, k], j) => { si[i * 4 + j] = b; sw[i * 4 + j] = k / s; }); } g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); list.push(g);
    };
    // rings: [y, rx, rz, dx, dz]; superellipse cross-sections for a clothed silhouette
    const loft = (rings, x0, w, color, list = cloth, seg = 14, pw = 2.4) => {
      const pos = [], uv = [], idx = [], n = rings.length; let run = 0; for (let j = 0; j < n; j++) { const [y, rx, rz, dx = 0, dz = 0] = rings[j]; if (j) run += Math.abs(y - rings[j - 1][0]); for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / pw; pos.push(x0 + dx + Math.sign(c) * Math.pow(Math.abs(c), e) * rx, y, dz + Math.sign(s) * Math.pow(Math.abs(s), e) * rz); uv.push((i / seg) * Math.max(1, Math.round((rx + rz) * 9)) * 0.5, run * 2.2); } }
      for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      if (rings[0][0] < rings[n - 1][0]) for (let k = 0; k < idx.length; k += 3) { const q = idx[k]; idx[k] = idx[k + 1]; idx[k + 1] = q; }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const N = g.attributes.normal; for (let j = 0; j < n; j++) { const a = j * (seg + 1), b = a + seg; const nx = N.getX(a) + N.getX(b), ny = N.getY(a) + N.getY(b), nz = N.getZ(a) + N.getZ(b), l = Math.hypot(nx, ny, nz) || 1; N.setXYZ(a, nx / l, ny / l, nz / l); N.setXYZ(b, nx / l, ny / l, nz / l); } push(list, g, color, w);
    };
    const mixY = (stops) => (x, y) => { for (let i = 0; i < stops.length - 1; i++) { const [y0, b0] = stops[i], [y1, b1] = stops[i + 1]; if (y >= y0 && y <= y1) { const t = G.smooth(y0, y1, y); return [[b0, 1 - t], [b1, t]]; } } return y < stops[0][0] ? [[stops[0][1], 1]] : [[stops[stops.length - 1][1], 1]]; };
    // torso
    loft([[0.84, 0.1, 0.085], [0.88, 0.155, 0.115], [0.95, 0.172, 0.125], [1.03, 0.16, 0.115], [1.1, 0.152, 0.108], [1.2, 0.162, 0.112], [1.32, 0.182, 0.122], [1.41, 0.192, 0.122], [1.48, 0.17, 0.1], [1.52, 0.1, 0.082], [1.545, 0.07, 0.07]], 0, mixY([[0.98, B.hips], [1.1, B.spine], [1.15, B.spine], [1.28, B.chest]]), 0xffffff, cloth, 18, 2.6);
    for (const s of [1, -1]) {
      const R = s > 0 ? 'R' : 'L', th = B['thigh' + R], sh = B['shin' + R], ft = B['foot' + R], ua = B['uarm' + R], fa = B['farm' + R], hd = B['hand' + R];
      loft([[0.97, 0.07, 0.09, -s * 0.01], [0.9, 0.095, 0.108], [0.8, 0.094, 0.104], [0.68, 0.082, 0.092], [0.58, 0.073, 0.082], [0.52, 0.07, 0.078, 0, -0.006], [0.46, 0.068, 0.074], [0.38, 0.07, 0.078, 0, 0.008], [0.28, 0.066, 0.074, 0, 0.008], [0.2, 0.062, 0.066], [0.15, 0.056, 0.058]].map((r) => r), s * 0.1, (x, y) => (y > 0.92 ? [[B.hips, G.smooth(0.88, 0.98, y)], [th, 1 - G.smooth(0.88, 0.98, y)]] : y > 0.44 && y < 0.58 ? [[sh, 1 - G.smooth(0.44, 0.58, y)], [th, G.smooth(0.44, 0.58, y)]] : y >= 0.58 ? [[th, 1]] : [[sh, 1]]), 0xffffff);
      loft([[1.52, 0.045, 0.055, -s * 0.05], [1.5, 0.068, 0.07, -s * 0.02], [1.45, 0.075, 0.076], [1.36, 0.068, 0.07], [1.26, 0.06, 0.062], [1.19, 0.055, 0.057], [1.14, 0.052, 0.054], [1.05, 0.05, 0.052], [0.96, 0.042, 0.044], [0.94, 0.036, 0.038]], s * 0.2, (x, y) => (y > 1.4 ? [[B.chest, G.smooth(1.42, 1.54, y) * 0.75], [ua, 1 - G.smooth(1.42, 1.54, y) * 0.75]] : y > 1.1 && y < 1.24 ? [[fa, 1 - G.smooth(1.1, 1.24, y)], [ua, G.smooth(1.1, 1.24, y)]] : y >= 1.24 ? [[ua, 1]] : [[fa, 1]]), 0xffffff, cloth, 12);
      const bx = (w, h, d, x, y, z, c, b, o = {}) => { const g = new T.RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.28); if (o.rx) g.rotateX(o.rx); if (o.rz) g.rotateZ(o.rz); if (o.ry) g.rotateY(o.ry); g.translate(x, y, z); push(gear, g, c, b, 2); };
      // boots, kneepads, elbow pads, gloves
      loft([[0.26, 0.058, 0.064, 0, 0.004], [0.16, 0.054, 0.062, 0, 0.002], [0.09, 0.05, 0.066, 0, -0.002], [0.07, 0.05, 0.085, 0, -0.024]], s * 0.1, (x, y) => (y > 0.14 ? [[sh, 1]] : [[ft, 1 - (y - 0.06) * 6], [sh, (y - 0.06) * 6 + 0.01]]), C.boot, gear, 12);
      bx(0.1, 0.085, 0.215, s * 0.1, 0.05, -0.045, C.boot, ft); bx(0.106, 0.028, 0.27, s * 0.1, 0.014, -0.04, 0x141210, ft); bx(0.094, 0.05, 0.1, s * 0.1, 0.045, -0.12, C.boot, ft);
      bx(0.115, 0.13, 0.05, s * 0.1, 0.505, -0.075, C.pad, sh); bx(0.13, 0.018, 0.15, s * 0.1, 0.54, -0.005, C.strap, th); bx(0.09, 0.09, 0.04, s * 0.2, 1.165, 0.052, C.pad, fa);
      bx(0.052, 0.105, 0.078, s * 0.2, 0.885, 0, C.glove, hd); bx(0.045, 0.07, 0.034, s * 0.2, 0.822, 0.018, C.glove, hd, { rx: 0.5 }); bx(0.026, 0.07, 0.028, s * 0.175, 0.885, -0.045, C.glove, hd, { rx: -0.35 }); loft([[0.97, 0.044, 0.046], [0.93, 0.041, 0.043]], s * 0.2, fa, C.glove, gear, 10);
      bx(0.024, 0.075, 0.085, s * 0.272, 1.4, 0, C.acc, ua); bx(0.09, 0.032, 0.17, s * 0.125, 1.5, 0, C.vest, B.chest, { rz: -s * 0.28 });
      if (s > 0) { bx(0.05, 0.16, 0.1, 0.205, 0.78, 0.0, C.pouch, th); bx(0.03, 0.09, 0.05, 0.225, 0.87, 0.01, 0x17181a, th); } else bx(0.06, 0.14, 0.12, -0.2, 0.8, 0, C.pouch, th);
    }
    const gb = (w, h, d, x, y, z, c, b, o = {}) => { const g = new T.RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * (o.r || 0.25)); if (o.rx) g.rotateX(o.rx); if (o.ry) g.rotateY(o.ry); if (o.rz) g.rotateZ(o.rz); g.translate(x, y, z); push(gear, g, c, b, 2); };
    // plate carrier, pouches, pack, belt
    const vestW = (x, y) => [[B.spine, 1 - G.smooth(1.08, 1.24, y)], [B.chest, G.smooth(1.08, 1.24, y)]];
    { const g = new T.RoundedBoxGeometry(0.31, 0.36, 0.07, 3, 0.025); g.translate(0, 1.3, -0.115); push(gear, g, C.vest, vestW, 2); } { const g = new T.RoundedBoxGeometry(0.31, 0.38, 0.07, 3, 0.025); g.translate(0, 1.3, 0.115); push(gear, g, C.vest, vestW, 2); }
    for (const s of [1, -1]) gb(0.05, 0.17, 0.2, s * 0.175, 1.19, 0, C.vest, vestW); for (let i = -1; i < 2; i++) { gb(0.082, 0.125, 0.05, i * 0.092, 1.19, -0.168, C.pouch, vestW); gb(0.084, 0.03, 0.054, i * 0.092, 1.245, -0.169, C.strap, vestW); } gb(0.13, 0.075, 0.035, 0.04, 1.365, -0.158, C.pouch, B.chest); gb(0.05, 0.022, 0.01, -0.08, 1.4, -0.155, C.acc, B.chest); gb(0.05, 0.1, 0.035, -0.095, 1.335, -0.16, 0x17181a, B.chest);
    gb(0.27, 0.31, 0.12, 0, 1.33, 0.2, C.pouch, B.chest, { r: 0.35 }); gb(0.2, 0.13, 0.06, 0, 1.24, 0.275, C.vest, B.chest, { r: 0.35 }); gb(0.045, 0.14, 0.045, 0.11, 1.5, 0.18, 0x17181a, B.chest); { const g = new T.CylinderGeometry(0.003, 0.004, 0.24, 5); g.translate(0.11, 1.66, 0.18); push(gear, g, 0x101010, B.chest); }
    loft([[1.02, 0.176, 0.128], [0.965, 0.182, 0.134]], 0, B.hips, C.strap, gear, 18, 2.6); for (const [x, z, ry] of [[-0.12, -0.12, 0.35], [0.12, -0.12, -0.35], [0.0, 0.14, 0]]) gb(0.085, 0.1, 0.05, x, 0.975, z, C.pouch, B.hips, { ry });
    // head: balaclava, face opening, goggles, helmet with rails and headset
    { const g = new T.SphereGeometry(0.5, 18, 14); g.scale(0.176, 0.246, 0.206); g.translate(0, 1.665, -0.008); push(gear, g, C.bal, B.head, 3); } { const g = new T.CylinderGeometry(0.058, 0.066, 0.12, 12, 1, true); g.translate(0, 1.56, 0.005); push(gear, g, C.bal, (x, y) => [[B.head, G.smooth(1.5, 1.58, y)], [B.chest, 1 - G.smooth(1.5, 1.58, y)]], 3); }
    gb(0.13, 0.05, 0.05, 0, 1.682, -0.088, C.skin, B.head, { r: 0.4 }); gb(0.026, 0.034, 0.03, 0, 1.662, -0.112, C.skin, B.head); gb(0.142, 0.046, 0.034, 0, 1.692, -0.103, 0x101214, B.head, { r: 0.42 }); gb(0.12, 0.03, 0.012, 0, 1.692, -0.118, enemy ? 0x6a2a14 : 0x1a3a4a, B.head, { r: 0.4 });
    { const g = new T.SphereGeometry(0.5, 22, 12, 0, 6.2832, 0, Math.PI * 0.56); g.scale(0.236, 0.236, 0.278); g.translate(0, 1.7, 0.008); push(gear, g, C.helm, B.head, 4); } gb(0.19, 0.014, 0.05, 0, 1.727, -0.122, C.helm, B.head, { rx: 0.22 }); gb(0.036, 0.034, 0.02, 0, 1.768, -0.128, 0x17181a, B.head); for (const s of [1, -1]) { gb(0.014, 0.022, 0.12, s * 0.117, 1.735, 0.0, 0x17181a, B.head); gb(0.032, 0.078, 0.062, s * 0.1, 1.668, 0.012, 0x1d1f20, B.head, { r: 0.4 }); } gb(0.05, 0.014, 0.09, 0, 1.819, 0.02, C.acc, B.head); { const g = new T.CylinderGeometry(0.003, 0.003, 0.08, 5); g.rotateX(1.3); g.translate(-0.095, 1.63, -0.05); push(gear, g, 0x101010, B.head); }
    const a = T.mergeGeometries(cloth), b = T.mergeGeometries(gear), g = T.mergeGeometries([a, b], true); g.boundingSphere = new T.Sphere(V(0, 0.9, 0), 1.6); return g;
  };

  /* ---------- helpers for writing limb poses ---------- */
  const t1 = V(), t2 = V(), t3 = V(), m4 = new T.Matrix4(), ya = V(), xa = V(), za = V();
  // orient a bone whose rest axis is -Y (limb) so that it points along dir with `fwd` facing -Z
  const limbQ = (q, dir, fwd) => { ya.copy(dir).negate().normalize(); za.copy(fwd).negate(); za.addScaledVector(ya, -za.dot(ya)); if (za.lengthSq() < 1e-6) { za.set(0.01, 0.1, 1); za.addScaledVector(ya, -za.dot(ya)); } za.normalize(); xa.crossVectors(ya, za); m4.makeBasis(xa, ya, za); return q.setFromRotationMatrix(m4); };
  const basisQ = (q, x, y) => { ya.copy(y).normalize(); xa.copy(x); xa.addScaledVector(ya, -xa.dot(ya)).normalize(); za.crossVectors(xa, ya); m4.makeBasis(xa, ya, za); return q.setFromRotationMatrix(m4); };
  // two-bone IK: writes the middle joint
  const ik = (a, c, l1, l2, pole, mid) => { t1.subVectors(c, a); let d = t1.length(); const mx = (l1 + l2) * 0.999; if (d > mx) { t1.multiplyScalar(mx / d); c.copy(a).add(t1); d = mx; } d = Math.max(d, 0.08); const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); t1.normalize(); t2.copy(pole).addScaledVector(t1, -pole.dot(t1)); if (t2.lengthSq() < 1e-6) t2.set(0, 0, 1); t2.normalize(); return mid.copy(a).addScaledVector(t1, x).addScaledVector(t2, h); };

  G.limbs = { ik, limbQ, basisQ }; // zombies.js poses its bodies with these too
  const geos = [], ZERO = V(0, 0, 0);
  G.Soldier = class {
    constructor(team, gunId) {
      this.team = team; const g = geos[team] || (geos[team] = buildBody(team)); this.mats = [G.makeMat('dyn', team === 1 ? 'camoB' : 'camoA', { rough: 1, bump: 1, rim: true }), G.makeMat('dyn', 'fabric', { rough: 0.92, bump: 0.6, rim: true })];
      this.root = new T.Group(); this.bones = REST.map((r) => { const b = new T.Bone(); b.position.copy(r); return b; }); this.mesh = new T.SkinnedMesh(g, this.mats); for (const b of this.bones) this.mesh.add(b); this.mesh.bind(new T.Skeleton(this.bones, REST.map((r) => new T.Matrix4().makeTranslation(-r.x, -r.y, -r.z))), new T.Matrix4()); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.boundingSphere = new T.Sphere(V(0, 0.9, 0), 1.7); this.root.add(this.mesh);
      this.gmat = G.gunMat(); this.gunPivot = new T.Group(); this.root.add(this.gunPivot); this.knife = new T.Mesh((G.Soldier.blade = G.Soldier.blade || G.knifeModel().geometry), this.gmat); this.knife.castShadow = true; this.knife.visible = false; this.root.add(this.knife); G.view.scene.add(this.root); this.setGun(gunId || 'ar');
      this.p = REST.map((r) => r.clone()); this.j = { phase: Math.random() * 6, hipYaw: 0, crouch: 0, aim: 0, lean: 0, flinch: 0, kick: 0, reload: 0, amb: -1, ambT: 0 }; this.muzzle = V(); this.rag = null;
    }
    setGun(id, up = false) { if (this.gunId === id && this.gunUp === up) return; this.gunId = id; this.gunUp = up; if (this.gun) this.gunPivot.remove(this.gun); this.gun = up ? G.upgradedGun(id) : G.worldGun(id, this.gmat); this.gunPivot.add(this.gun); this.meta = G.gunModel(id).meta; }
    light(x, y, z, dt, force) { const j = this.j; j.ambT -= dt; if (j.ambT <= 0 || force) { j.ambT = 0.15; j.tgt = G.ambientAt(x, y + 1.1, z) * 1.5 + 0.22; } j.amb = j.amb < 0 || force ? j.tgt : G.damp(j.amb, j.tgt, 8, dt); for (const m of this.mats) m.envMapIntensity = j.amb; this.gmat.envMapIntensity = j.amb; }
    dispose() { G.view.scene.remove(this.root); for (const m of this.mats) m.dispose(); this.gmat.dispose(); this.mesh.skeleton.dispose(); }

    stab() { this.j.stab = 1e-3; } // start a knife jab

    // s: {x,y,z, yaw,pitch, vx,vz, crouch, aiming, grounded, reload, sprint, dt}
    animate(s) {
      const j = this.j, dt = s.dt, p = this.p, b = this.bones, sp = Math.hypot(s.vx, s.vz); this.root.position.set(s.x, s.y, s.z); this.mesh.boundingSphere.radius = 1.7; this.gunPivot.visible = true;
      const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), fx = -sy, fz = -cy, rx = cy, rz = -sy; // forward, right
      const vf = s.vx * fx + s.vz * fz, vr = s.vx * rx + s.vz * rz; let mv = sp > 0.3 ? Math.atan2(-vr, Math.abs(vf) > 0.05 ? vf : 0.05) : 0; const back = vf < -0.2; if (back) mv = G.wrapPi(mv + Math.PI); mv = G.clamp(mv, -1.0, 1.0); j.hipYaw = G.damp(j.hipYaw, mv * Math.min(1, sp / 1.5), 9, dt);
      j.crouch = G.damp(j.crouch, s.crouch, 11, dt); j.aim = G.damp(j.aim, s.sprint ? 0 : s.aiming ? 1 : 0.45, 9, dt); j.sprint = G.damp(j.sprint || 0, s.sprint ? 1 : 0, 9, dt); j.lean = G.damp(j.lean, sp > 0.2 ? G.clamp(vf * 0.045, -0.12, 0.3) : 0, 7, dt); j.flinch = G.damp(j.flinch, 0, 9, dt); j.kick = G.damp(j.kick, 0, 18, dt); j.air = G.damp(j.air || 0, s.grounded ? 0 : 1, 10, dt); j.reload = G.damp(j.reload, s.reload ? 1 : 0, 9, dt); j.low = G.damp(j.low || 0, s.lower ? 1 : 0, 15, dt); const sl = (j.slide = G.damp(j.slide || 0, s.slide ? 1 : 0, 14, dt)), SL = G.NET.SLIDE;
      const cyc = 1.15 + sp * 0.33; j.phase += (sp / cyc) * 6.283 * dt * (back ? -1 : 1); const run = G.clamp(sp / 1.2, 0, 1) * (1 - sl), ph = j.phase, bob = Math.abs(Math.sin(ph)) * 0.045 * run;
      const hy = s.yaw + j.hipYaw, hcy = Math.cos(hy), hsy = Math.sin(hy), hf = V(-hsy, 0, -hcy), hr = V(hcy, 0, -hsy), F = V(fx, 0, fz), Rr = V(rx, 0, rz);
      const hipY = G.lerp(0.97 - j.crouch * 0.36 - 0.035 * run + bob - j.air * 0.04, SL.hip, sl), hip = p[B.hips].set(0, hipY, 0).addScaledVector(F, -j.crouch * 0.06 + j.lean * 0.05);
      // knife jab: jab how far the right hand has left the gun, out how far the arm is stretched, turn the shoulders behind it
      if (j.stab > 0) { j.stab += dt; if (j.stab > JAB) j.stab = 0; } const jq = (j.stab || 0) / JAB, jab = ease(jq, [[0, 0], [0.11, 1], [0.55, 1], [0.88, 0]]), out = ease(jq, [[0.1, 0], [0.24, 1], [0.31, 1], [0.7, 0]]), turn = ease(jq, [[0, 0], [0.11, -0.22], [0.24, 0.5], [0.31, 0.5], [0.8, 0]]);
      // spine curls forward with lean/crouch and shares the aim pitch
      const pt = s.pitch, bend = G.lerp(j.lean + j.crouch * 0.3 + j.sprint * 0.16 + 0.05 - pt * 0.35 + j.flinch * 0.25, SL.bend, sl), chestYaw = s.yaw - 0.3 * j.aim + turn + Math.sin(ph) * 0.09 * run, cq = Q().setFromEuler(new T.Euler(-bend, chestYaw, Math.sin(ph) * 0.03 * run, 'YXZ')), sq = Q().setFromEuler(new T.Euler(-bend * 0.55, (hy + chestYaw) / 2, 0, 'YXZ')), hq = Q().setFromEuler(new T.Euler(-bend * 0.25, hy, -Math.sin(ph) * 0.045 * run, 'YXZ'));
      b[0].quaternion.copy(hq); b[1].quaternion.copy(sq); b[2].quaternion.copy(cq); p[1].set(0, 0.13, 0).applyQuaternion(hq).add(hip); p[2].set(0, 0.2, 0).applyQuaternion(sq).add(p[1]); p[3].set(0, 0.25, 0).applyQuaternion(cq).add(p[2]);
      b[3].quaternion.setFromEuler(new T.Euler(pt * 0.85 - j.flinch * 0.3 - j.reload * 0.3, s.yaw + (s.look || 0), -0.12 * j.aim * (1 - j.reload), 'YXZ'));
      // legs: feet follow an elliptical path along the travel direction
      const md = sp > 0.3 ? V(s.vx / sp, 0, s.vz / sp) : hf.clone(), A = Math.min(0.5, cyc * 0.25) * run * (1 - j.crouch * 0.35);
      for (const [k, sg, o] of [['R', 1, 0], ['L', -1, Math.PI]]) {
        const th = B['thigh' + k], sh = B['shin' + k], ft = B['foot' + k], q = ph * (back ? -1 : 1) + o, joint = p[th].set(sg * 0.1, -0.04, 0).applyQuaternion(hq).add(hip), lift = Math.max(0, Math.sin(q)) * (0.12 + sp * 0.028) * run, fwd = Math.cos(q) * A;
        const stance = 0.11 + (1 - run) * 0.05 + j.crouch * 0.05, foot = p[ft].set(0, 0.09 + lift + j.air * (sg > 0 ? 0.24 : 0.1), 0).addScaledVector(hr, sg * stance).addScaledVector(md, fwd).addScaledVector(hf, (1 - run) * (sg > 0 ? -0.13 : 0.15) + j.crouch * (sg > 0 ? -0.24 : 0.16) * (1 - run * 0.7) + j.air * (sg > 0 ? 0.1 : -0.1)); if (sl > 0.01) foot.lerp(t1.set(0, 0.1, 0).addScaledVector(hr, sg * 0.13).addScaledVector(hf, sg > 0 ? SL.leg : SL.leg * 0.62), sl); // sliding: sit back with both feet out in front
        const pole = hf.clone().addScaledVector(hr, sg * (0.12 + j.crouch * 0.25)); ik(joint, foot, TH, SH, pole, p[sh]); limbQ(b[th].quaternion, t3.subVectors(p[sh], joint), pole); limbQ(b[sh].quaternion, t3.subVectors(foot, p[sh]), pole);
        const toe = -lift * 2.2 * (Math.cos(q) < 0 ? 1.4 : -0.3) - j.crouch * (sg > 0 ? 0.7 : 0) * (1 - run) - j.air * 0.5; b[ft].quaternion.setFromEuler(new T.Euler(toe, hy - sg * 0.12, 0, 'YXZ'));
      }
      // weapon: shouldered when aiming, across the body when running, dipped while reloading
      const up = j.aim * (1 - j.sprint), pist = this.meta.pistol, gq = Q().setFromEuler(new T.Euler(pt * (0.55 + 0.45 * up) - 0.42 * (1 - up) * (1 - j.sprint) + j.reload * 0.45 + j.kick * 0.05 - jab * 0.45 - j.low * 0.95, s.yaw + 0.12 * (1 - up) + j.sprint * 0.95, j.sprint * 0.35 - j.reload * 0.4, 'YXZ'));
      const eye = t1.copy(p[3]).add(t2.set(0, -0.03, 0)); const off = pist ? V(0.03, -0.03, -0.44) : V(0.1, -0.075, -0.25); off.lerp(pist ? V(0.1, -0.3, -0.3) : V(0.1, -0.24, -0.24), 1 - up); if (j.sprint > 0.01) off.lerp(V(0.12, -0.26, -0.26), j.sprint); off.z += j.kick * 0.05; off.y -= j.reload * 0.06 + jab * 0.1 + j.low * 0.24; off.z += j.low * 0.06; off.x -= jab * 0.1; const gy = Q().setFromEuler(new T.Euler(pt * 0.7 * up, s.yaw, 0, 'YXZ')); off.applyQuaternion(gy).add(eye);
      this.gunPivot.position.copy(off); this.gunPivot.quaternion.copy(gq);
      // arms
      const lf = this.meta.left, gripR = V(0.02, -0.05, 0.05).applyQuaternion(gq).add(off), gripL = (pist || !lf ? V(-0.03, -0.055, 0.03) : V(-0.03, lf[1] - 0.045, -Math.min(lf[0], 0.32))); if (j.reload > 0.02) gripL.lerp(V(-0.02, -0.16 + Math.sin(performance.now() * 0.009) * 0.06, -0.09), j.reload); gripL.applyQuaternion(gq).add(off);
      for (const [k, sg, tgt] of [['R', 1, gripR], ['L', -1, gripL]]) { const u = B['uarm' + k], f = B['farm' + k], h = B['hand' + k], joint = p[u].set(sg * 0.2, 0.15, 0).applyQuaternion(cq).add(p[2]), pole = V(0, -1, 0).addScaledVector(Rr, sg * (sg > 0 ? 0.75 : 0.35)).addScaledVector(F, -0.15); p[h].copy(tgt); if (jab > 0 && sg > 0) p[h].lerp(t3.copy(joint).addScaledVector(Rr, G.lerp(0.05, -0.12, out)).addScaledVector(F, G.lerp(0.06, 0.5, out) * Math.cos(pt)).add(t2.set(0, G.lerp(-0.2, -0.04, out) + G.lerp(0.06, 0.5, out) * Math.sin(pt), 0)), jab); ik(joint, p[h], UA, FA, pole, p[f]); const back2 = pole.clone().negate(); limbQ(b[u].quaternion, t3.subVectors(p[f], joint), back2); limbQ(b[f].quaternion, t3.subVectors(p[h], p[f]), back2); b[h].quaternion.copy(b[f].quaternion); }
      if ((this.knife.visible = jq > 0.05 && jq < 0.8)) { this.knife.quaternion.setFromEuler(new T.Euler(pt, s.yaw, 0, 'YXZ')); this.knife.position.set(0, 0, -0.06).applyQuaternion(this.knife.quaternion).add(p[B.handR]).addScaledVector(t3.subVectors(p[B.handR], p[B.farmR]).normalize(), 0.05); }
      for (let i = 0; i < b.length; i++) b[i].position.copy(p[i]);
      this.muzzle.set(0, this.meta.muzzle[1], -this.meta.muzzle[0]).applyQuaternion(gq).add(off).add(this.root.position); this.light(s.x, s.y, s.z, dt);
    }

    /* ---------- ragdoll ---------- */
    startRagdoll(vx, vy, vz, hit) { // hit: {part, dx,dy,dz, force}
      this.mesh.boundingSphere.radius = 7; const big = this.size || 1; // zombies come in other sizes
      const o = this.root.position, P = {}, p = this.p, put = (n, v) => { P[n] = { x: v.x + o.x, y: v.y + o.y, z: v.z + o.z, r: 0.07 * big }; }, q2 = this.bones[2].quaternion;
      put('pelvis', p[B.hips]); put('neck', p[B.head]); put('head', (this.skullAt ? this.skullAt.clone() : V(0, 0.17 * big, 0)).applyQuaternion(this.bones[3].quaternion).add(p[B.head])); P.head.r = 0.11 * big; for (const k of ['R', 'L']) { put('sh' + k, p[B['uarm' + k]]); put('el' + k, p[B['farm' + k]]); put('ha' + k, p[B['hand' + k]]); put('hi' + k, p[B['thigh' + k]]); put('kn' + k, p[B['shin' + k]]); put('fo' + k, p[B['foot' + k]]); } P.pelvis.r = 0.12 * big; P.neck.r = 0.1 * big;
      const names = Object.keys(P), S = [], st = (a, b, mn, stiff = 1) => { const A = P[a], C = P[b], d = Math.hypot(A.x - C.x, A.y - C.y, A.z - C.z); S.push({ a: A, b: C, d: mn === undefined ? d : mn * big, min: mn !== undefined, k: stiff }); };
      for (const [a, b] of [['pelvis', 'neck'], ['neck', 'head'], ['shR', 'shL'], ['hiR', 'hiL'], ['neck', 'shR'], ['neck', 'shL'], ['pelvis', 'hiR'], ['pelvis', 'hiL'], ['shR', 'hiR'], ['shL', 'hiL'], ['shR', 'hiL'], ['shL', 'hiR'], ['pelvis', 'shR'], ['pelvis', 'shL'], ['shR', 'elR'], ['elR', 'haR'], ['shL', 'elL'], ['elL', 'haL'], ['hiR', 'knR'], ['knR', 'foR'], ['hiL', 'knL'], ['knL', 'foL']]) st(a, b);
      st('head', 'shR', undefined, 0.3); st('head', 'shL', undefined, 0.3); st('head', 'pelvis', 0.62); st('hiR', 'foR', 0.42); st('hiL', 'foL', 0.42); st('shR', 'haR', 0.24); st('shL', 'haL', 0.24); st('knR', 'knL', 0.16); st('foR', 'foL', 0.17); st('knR', 'shR', 0.42); st('knL', 'shL', 0.42); st('haR', 'pelvis', 0.2); st('haL', 'pelvis', 0.2);
      const h = 1 / 90, dir = hit || { dx: 0, dy: 0, dz: 0, force: 0 }, up = { head: ['head', 'neck'], chest: ['neck', 'shR', 'shL'], gut: ['pelvis', 'neck'], leg: ['hiR', 'hiL', 'knR', 'knL'] }[dir.part] || ['neck', 'pelvis', 'shR', 'shL'];
      for (const n of names) { const a = P[n], f = up.includes(n) ? 1 : dir.blast ? 0.8 : 0.22, k = dir.force * f; a.px = a.x - (vx + dir.dx * k + G.rand(-0.25, 0.25)) * h; a.py = a.y - (vy + dir.dy * k + (dir.blast ? dir.force * 0.55 : 0)) * h; a.pz = a.z - (vz + dir.dz * k + G.rand(-0.25, 0.25)) * h; }
      this.rag = { P, S, list: names.map((n) => P[n]), t: 0, acc: 0, still: 0, fk: { R: V(0, 0, -1), L: V(0, 0, -1) } }; this.gunPivot.visible = false; const f = V(0, 0, -1).applyQuaternion(q2); this.rag.fk.R.copy(f); this.rag.fk.L.copy(f); this.knife.visible = false; this.j.stab = 0;
    }
    push(x, y, z, f, rad) { const r = this.rag; if (!r) return; for (const a of r.list) { const dx = a.x - x, dy = a.y - y + 0.4, dz = a.z - z, d = Math.hypot(dx, dy, dz) || 1; if (d > rad) continue; const k = (f * (1 - d / rad)) / d / 90; a.px -= dx * k; a.py -= dy * k + 0.02; a.pz -= dz * k; r.still = 0; } }
    ragdoll(dt) {
      const r = this.rag, W = G.level.world; r.t += dt; if (r.still < 0.6) {
        r.acc = Math.min(r.acc + dt, 0.06); const h = 1 / 90; let mv = 0;
        while (r.acc >= h) { r.acc -= h; mv = 0;
          for (const a of r.list) { const vx = (a.x - a.px) * 0.992, vy = (a.y - a.py) * 0.992, vz = (a.z - a.pz) * 0.992; a.px = a.x; a.py = a.y; a.pz = a.z; a.x += G.clamp(vx, -0.2, 0.2); a.y += G.clamp(vy, -0.2, 0.2) - 9.8 * h * h * 1.15; a.z += G.clamp(vz, -0.2, 0.2); }
          for (let k = 0; k < 7; k++) for (const s of r.S) { const a = s.a, b = s.b, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-4; if (s.min && d > s.d) continue; const f = ((d - s.d) / d) * 0.5 * s.k; a.x += dx * f; a.y += dy * f; a.z += dz * f; b.x -= dx * f; b.y -= dy * f; b.z -= dz * f; }
          for (const a of r.list) { let g = 0; W.near(a.x, a.z, a.r, (c, lx, lz, ddx, ddz) => { if (!(c.mask & 1) || a.y - a.r > c.y1 || a.y + a.r < c.y0) return; if (a.py >= c.y1 - 0.02 && a.y > c.y1 - 0.25) { g = Math.max(g, c.y1); return; } let nx, nz, pen; const d = Math.hypot(ddx, ddz); if (d > 1e-6) { nx = ddx / d; nz = ddz / d; pen = a.r - d; } else { const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz); if (a.y > c.y1 - 0.2 && c.y1 - a.y < Math.min(px, pz)) { g = Math.max(g, c.y1); return; } if (px < pz) { nx = lx < 0 ? -1 : 1; nz = 0; pen = px + a.r; } else { nx = 0; nz = lz < 0 ? -1 : 1; pen = pz + a.r; } } if (c.rot) { const q = nx * c.c + nz * c.s; nz = -nx * c.s + nz * c.c; nx = q; } a.x += nx * pen; a.z += nz * pen; }); if (a.y < g + a.r) { if (a.y - a.py < -0.045 && !r.thud) { r.thud = 1; G.audio && G.audio.play('land', { x: a.x, y: a.y, z: a.z, vol: 0.7 }); G.fx.dust(a.x, g, a.z, 3, 0.7); } a.y = g + a.r; a.px += (a.x - a.px) * 0.45; a.pz += (a.z - a.pz) * 0.45; a.py = a.y; } mv = Math.max(mv, Math.abs(a.x - a.px) + Math.abs(a.y - a.py) + Math.abs(a.z - a.pz)); } }
        if (r.t > 0.8 && mv < 0.0035) r.still += dt; else r.still = Math.max(0, r.still - dt); if (r.t > 5) r.still = 1;
      }
      this.poseRag(); const c = r.P.pelvis; this.light(c.x, c.y - 0.6, c.z, dt);
    }
    poseRag() {
      const r = this.rag, P = r.P, b = this.bones, o = this.root.position, g = (n, v) => v.set(P[n].x - o.x, P[n].y - o.y, P[n].z - o.z); const pel = g('pelvis', V()), nk = g('neck', V()), hd = g('head', V()), up = nk.clone().sub(pel), hx = g('hiR', V()).sub(g('hiL', V())), sx = g('shR', V()).sub(g('shL', V())), mx = hx.clone().normalize().add(sx.clone().normalize());
      basisQ(b[0].quaternion, hx, up); b[0].position.copy(pel); basisQ(b[1].quaternion, mx, up); b[1].position.copy(pel).addScaledVector(up, 0.23); basisQ(b[2].quaternion, sx, up); b[2].position.copy(pel).addScaledVector(up, 0.57); basisQ(b[3].quaternion, sx, hd.sub(nk)); b[3].position.copy(nk); const f = V(0, 0, -1).applyQuaternion(b[0].quaternion), fc = V(0, 0, 1).applyQuaternion(b[2].quaternion);
      for (const k of ['R', 'L']) { const h = g('hi' + k, V()), n = g('kn' + k, V()), t = g('fo' + k, V()), e1 = n.clone().sub(h), e2 = t.clone().sub(n); b[B['thigh' + k]].position.copy(h); limbQ(b[B['thigh' + k]].quaternion, e1, f); b[B['shin' + k]].position.copy(n); limbQ(b[B['shin' + k]].quaternion, e2, f); b[B['foot' + k]].position.copy(t); b[B['foot' + k]].quaternion.copy(b[B['shin' + k]].quaternion).multiply(Q().setFromEuler(new T.Euler(-0.35, 0, 0))); const s = g('sh' + k, V()), e = g('el' + k, V()), w = g('ha' + k, V()); b[B['uarm' + k]].position.copy(s); limbQ(b[B['uarm' + k]].quaternion, e.clone().sub(s), fc); b[B['farm' + k]].position.copy(e); limbQ(b[B['farm' + k]].quaternion, w.clone().sub(e), fc); b[B['hand' + k]].position.copy(w); b[B['hand' + k]].quaternion.copy(b[B['farm' + k]].quaternion); }
    }
    // world-space hit volumes: [part, capsule a, capsule b, radius]
    hit(ox, oy, oz, dx, dy, dz, max) {
      const p = this.p, o = this.root.position, X = ox - o.x, Y = oy - o.y, Z = oz - o.z; let best = max, part = null; const test = (a, c, r, n) => { const t = G.rayCapsule(X, Y, Z, dx, dy, dz, a.x, a.y, a.z, c.x, c.y, c.z, r); if (t > 0 && t < best) { best = t; part = n; } };
      const hd = V(0, 0.15, 0).applyQuaternion(this.bones[3].quaternion).add(p[3]); test(hd, t1.copy(hd).setY(hd.y - 0.05), 0.135, 'head'); test(t1.copy(p[2]).setY(p[2].y - 0.03), t2.copy(p[3]).setY(p[3].y - 0.09), 0.2, 'chest'); test(t1.copy(p[0]).setY(p[0].y - 0.02), p[1], 0.18, 'gut');
      for (const k of ['R', 'L']) { test(p[B['thigh' + k]], p[B['shin' + k]], 0.1, 'leg'); test(p[B['shin' + k]], p[B['foot' + k]], 0.085, 'leg'); test(p[B['uarm' + k]], p[B['farm' + k]], 0.075, 'arm'); test(p[B['farm' + k]], p[B['hand' + k]], 0.065, 'arm'); } return part ? { t: best, part } : null;
    }
  };
  G.warmSoldiers = () => { for (const t of [0, 1]) geos[t] = geos[t] || buildBody(t); };
})();
