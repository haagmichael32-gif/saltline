// range.js - the Shooting Range mode: targets, dummies, the wall for bullet holes, the list of hits, and picking any gun. The place itself is in range-map.js.
// One player, no enemies, no clock and no score. Bullets, damage, recoil and reloading are the same as everywhere else; only the spare ammo and the grenades never run out.
(function () {
  const G = globalThis.G, T = globalThis.THREE, S = G.RANGE, C = G.combat, $ = (id) => document.getElementById(id);

  /* ================= numbers to change ================= */
  const SET = {
    HEALTH: 100,             // of the player dummies and the zombie dummies (the same as a player, and a Walker in round 1)
    STAY_DOWN: 1.6,          // seconds a dummy lies on the ground before it gets up again
    POP_UP: [2.6, 4.2],      // a pop-up target stays up this long (from, to) ...
    POP_DOWN: [1.2, 2.6],    // ... and hides this long. One hit sends it down at once
    SLIDE: [1.1, 2.6],       // metres per second of the moving targets: at the nearest distance, at the furthest
    HOLES: 1500,             // bullet holes the wall can show. After that the oldest go first
    SAME_BURST: 0.5,         // seconds without a shot after which the wall starts a new pattern
    HITS_LISTED: 6,
  };

  const R = (G.shootingRange = { built: null, dummies: [], uses: [], tool: null, log: [], holes: [], shots: 0, hits: 0, heads: 0 });
  const PAPER = 0xf2efe4, FONT = '"Barlow Condensed", "Arial Narrow", sans-serif', rnd = G.rand;

  /* ================= painted signs and targets ================= */
  const paint = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  // One picture with every sign: [text, small text, red instead of dark?]
  const SIGNS = [...S.LANES.map((l) => [l.distance + ' m', '']), ['Recoil wall', S.WALL.z + ' m'], ['Reset targets', ''], ['Clear the wall', ''], ['Choose a gun', ''], ['Main menu', ''], ['Melee', '']], SW = 512, SH = 215;
  const signTex = () => paint(1024, SH * 6, (g) => SIGNS.forEach(([a, b], i) => {
    const x = (i % 2) * SW, y = ((i / 2) | 0) * SH, big = i < 6; g.fillStyle = big ? '#f4f1e6' : i > 6 && i < 11 ? '#8f2115' : '#22343a'; g.fillRect(x, y, SW, SH); g.strokeStyle = big ? '#22343a' : '#f4f1e6'; g.lineWidth = 10; g.strokeRect(x + 12, y + 12, SW - 24, SH - 24);
    g.fillStyle = big ? '#141d20' : '#f8f5ea'; g.textAlign = 'center'; g.textBaseline = 'middle'; let px = big ? 196 : 104; g.font = `800 ${px}px ${FONT}`; while (g.measureText(a).width > SW - 70) g.font = `800 ${(px -= 4)}px ${FONT}`; g.fillText(a, x + SW / 2, y + SH / 2 + (b ? -22 : 8)); if (b) { g.font = `700 58px ${FONT}`; g.fillText(b, x + SW / 2, y + SH - 52); }
  }));
  // All signs are one mesh. Each faces the players (towards -Z) unless it is turned by ry.
  const signs = [], sign = (i, x, y, z, w, h, ry = Math.PI) => { const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv, X = (i % 2) * SW, Y = ((i / 2) | 0) * SH; for (let k = 0; k < 4; k++) uv.setXY(k, (X + 1 + uv.getX(k) * (SW - 2)) / 1024, 1 - (Y + 1 + (1 - uv.getY(k)) * (SH - 2)) / (SH * 6)); g.rotateY(ry); g.translate(x, y, z); signs.push(g); };

  // The outline of a target board: a chest and a head, 1 m tall. Local: x to the side, y up from its lower edge
  const BODY = [[-0.25, 0], [0.25, 0], [0.25, 0.6], [0.2, 0.7], [0.07, 0.74], [0.115, 0.8], [0.115, 0.95], [0.07, 1], [-0.07, 1], [-0.115, 0.95], [-0.115, 0.8], [-0.07, 0.74], [-0.2, 0.7], [-0.25, 0.6]];
  const onBoard = (x, y) => { x = Math.abs(x); return y < 0 || y > 1 ? null : y > 0.74 ? (x < 0.118 ? 'head' : null) : x < (y > 0.6 ? 0.25 - (y - 0.6) * 0.6 : 0.25) ? 'chest' : null; };
  const boardTex = () => paint(512, 1024, (g) => {
    g.fillStyle = '#efe9d8'; g.fillRect(0, 0, 512, 1024); const X = (x) => (x + 0.25) * 1024, Y = (y) => (1 - y) * 1024;
    g.fillStyle = '#26343a'; g.beginPath(); BODY.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, X(x * 0.93), Y(0.012 + y * 0.976))); g.closePath(); g.fill();
    g.strokeStyle = '#efe9d8'; g.fillStyle = '#efe9d8'; g.lineWidth = 5; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [r, n] of [[0.2, '8'], [0.145, '9'], [0.09, '10']]) { g.beginPath(); g.ellipse(X(0), Y(0.42), r * 1024, r * 1.25 * 1024, 0, 0, 7); g.stroke(); g.font = `700 34px ${FONT}`; g.fillText(n, X(0), Y(0.42 + r * 1.25 - 0.028)); }
    g.fillStyle = '#c8321e'; g.beginPath(); g.ellipse(X(0), Y(0.42), 38, 47, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(X(0), Y(0.875), 46, 56, 0, 0, 7); g.fill(); g.strokeStyle = '#efe9d8'; g.beginPath(); g.ellipse(X(0), Y(0.875), 70, 84, 0, 0, 7); g.stroke();
  });
  const wallTex = () => { const w = S.WALL, k = 170; return paint(w.w * k, w.h * k, (g, W, H) => { // a line every half metre
    g.fillStyle = '#d9d5c9'; g.fillRect(0, 0, W, H); const line = (a, n, f) => { for (let i = 0; i <= n * 2; i++) { g.fillStyle = i % 2 ? '#a9a79c' : '#6d7274'; const q = i * k / 2, t = i % 2 ? 2 : 4; if (a) g.fillRect(0, H - q - t / 2, W, t); else g.fillRect(q - t / 2, 0, t, H); if (f && i % 2 === 0 && i) f(i / 2, q); } };
    line(false, w.w); line(true, w.h, (m, q) => { g.fillStyle = '#4b5355'; g.font = `700 40px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(m + ' m', 12, H - q - 24); });
    for (const x of AIM) { const X = W / 2 - x * k, Y = H - AIM_Y * k; g.strokeStyle = '#c8321e'; g.lineWidth = 7; g.beginPath(); g.arc(X, Y, 34, 0, 7); g.stroke(); g.fillStyle = '#c8321e'; g.beginPath(); g.arc(X, Y, 8, 0, 7); g.fill(); g.fillRect(X + 34, Y - 3, 24, 6); g.fillRect(X - 58, Y - 3, 24, 6); g.fillRect(X - 3, Y + 34, 6, 24); g.fillRect(X - 3, Y - 58, 6, 24); }
  }); };
  const AIM = [-3, 0, 3], AIM_Y = 1.5; // the red marks on the wall

  /* ================= things to shoot at ================= */
  // Every one is an "actor" like a player or a zombie, so bullets, grenades and the knife find it by themselves. C.damage (combat.js) sends what happens to it here.
  class Dummy {
    constructor(kind, lane, x, y, z) { Object.assign(this, { dummy: true, kind, lane, isPlayer: false, team: 1, name: { still: 'Still target', move: 'Moving target', pop: 'Pop-up target', zombie: 'Zombie dummy', tank: 'Tank dummy', player: 'Player dummy' }[kind], alive: true, x, y, z, bx: x, vx: 0, vy: 0, vz: 0, r: 0.3, h: 1.78, yaw: 0, hp: SET.HEALTH, down: 0, tilt: 0, t: rnd(0, 2), up: true, seen: 0, firstHit: 0, taken: 0 }); this.pivot = new T.Group(); this.pivot.position.set(x, y, z); R.built.root.add(this.pivot); }
    noteShot() { if (!this.taken) this.firstHit = G.time; this.taken++; }
  }
  class Board extends Dummy {
    constructor(kind, lane, x, y, z, low) {
      super(kind, lane, x, y, z); const M = R.built; this.low = low; this.board = new T.Group(); this.board.position.y = low; this.pivot.add(this.board); const m = new T.Mesh(M.boardGeo, M.boardMat), b = new T.Mesh(M.boardGeo, M.backMat); m.castShadow = z < S.LANES[3].distance; this.board.add(m, b); const rods = new T.Mesh(kind === 'move' ? M.hangGeo : M.stakeGeo, M.woodMat); rods.castShadow = m.castShadow; this.board.add(rods);
      this.marks = new T.InstancedMesh(M.markGeo, M.markMat, 40); this.marks.count = 0; this.marks.visible = false; this.marks.frustumCulled = false; this.marks.renderOrder = 3; this.board.add(this.marks); this.nm = 0; this.y = low + y - 0.4; this.h = 1.3;
    }
    hitTest(x, y, z, dx, dy, dz, max) { if (Math.abs(dz) < 1e-6) return null; const t = (this.z - z) / dz; if (t <= 0 || t > max) return null; const part = onBoard(x + dx * t - this.x, y + dy * t - this.pivot.position.y - this.low); return part ? { t, part } : null; }
    bleed(x, y, z, dx, dy, dz) { // the board rings, sparks, and keeps the hole
      const i = this.nm++ % 40, m = MX.makeRotationY(Math.PI); m.setPosition(x - this.x, y - this.pivot.position.y - this.low, 0); this.marks.setMatrixAt(i, m); this.marks.count = Math.min(40, this.nm); this.marks.visible = true; this.marks.instanceMatrix.needsUpdate = true;
      for (let k = 0; k < 5; k++) G.fx.glow.emit({ x, y, z: z - 0.02, vx: rnd(-2.4, 2.4), vy: rnd(-1, 2.6), vz: -Math.sign(dz) * rnd(0.6, 3.4), life: rnd(0.12, 0.35), size: 0.014, stretch: 0.14, cell: 9, r: 8, g: 4.6, b: 1.8, grav: 9, cool: 0.7 });
      G.audio.play('imp_metal', { x, y, z, vol: 0.55, max: 330, ref: 9 });
    }
    clean() { this.nm = this.marks.count = 0; this.marks.visible = false; }
    struck() { if (this.kind === 'pop') { this.up = false; this.t = rnd(...SET.POP_DOWN); } }
    step(dt) {
      if (this.kind === 'move') { const sp = G.lerp(SET.SLIDE[0], SET.SLIDE[1], Math.min(1, this.z / 200)), A = 2.35; this.t += dt * sp / A; this.x = this.bx + Math.sin(this.t) * A; this.vx = Math.cos(this.t) * sp; this.pivot.position.x = this.x; }
      if (this.kind === 'pop') { this.t -= dt; if (this.t <= 0) { this.up = !this.up; this.t = rnd(...(this.up ? SET.POP_UP : SET.POP_DOWN)); } this.tilt = G.clamp(this.tilt + (this.up ? -dt : dt) * 5.5, 0, 1); this.pivot.rotation.x = G.smooth(0, 1, this.tilt) * 1.5; this.alive = this.tilt < 0.12; }
    }
    reset() { this.clean(); if (this.kind === 'pop') { this.up = true; this.t = rnd(1.5, 4); } }
  }
  class Body extends Dummy {
    constructor(kind, lane, x, y, z, yaw) {
      super(kind, lane, x, y, z); this.yaw = yaw; this.maxHp = SET.HEALTH; if (kind === 'zombie' || kind === 'tank') { this.zed = kind === 'tank' ? 'tank' : 'walker'; this.K = { name: this.name }; this.h = kind === 'tank' ? G.ZED.tank.h : 1.75; this.model = new G.ZedModel(this.zed); } else this.model = new G.Soldier(1, 'ar');
      this.pivot.add(this.model.root); this.reset();
    }
    pose(dt) { const m = this.model, s = { x: this.x, y: this.y, z: this.z, yaw: this.yaw, pitch: 0, vx: 0, vz: 0, crouch: 0, aiming: false, grounded: true, act: 0, buff: false, dt }; m.animate(s); m.root.position.set(0, 0, 0); m.light(this.x, this.y, this.z, dt, true); }
    hitTest(x, y, z, dx, dy, dz, max) { return this.zed ? G.zedHit(this, x, y, z, dx, dy, dz, max, 0, null, this.zed) : this.model.hit(x - this.x, y - this.y, z - this.z, dx, dy, dz, max); }
    bleed(x, y, z, dx, dy, dz, head) { this.model.j.flinch = Math.min(1, (this.model.j.flinch || 0) + 0.6); this.seen = 0.7; G.fx.gore(x, y, z, dx, dy, dz, this.zed ? [0.16, 0.24, 0.05] : [0.62, 0.5, 0.33], head ? 5 : 3, false); } // straw, not blood
    struck(amt) { this.hp -= amt; if (this.hp > 0) return false; this.hp = 0; this.alive = false; this.down = SET.STAY_DOWN; return true; }
    step(dt, near) {
      if (!this.alive) { this.down -= dt; this.tilt = Math.min(1, this.tilt + dt * 3.4); if (this.down <= 0) { this.alive = true; this.hp = SET.HEALTH; this.taken = 0; } } else if (this.tilt > 0) this.tilt = Math.max(0, this.tilt - dt * 2.2);
      const k = this.alive ? G.smooth(0, 1, this.tilt) : this.tilt * this.tilt; if (this.lane) this.pivot.rotation.x = k * 1.5; else if (this.loose) { this.pivot.rotation.z = -k * 1.5; const f = this.off || (this.off = { x: 0, z: 0, k: 0 }); f.k = G.damp(f.k, this.alive ? 0 : 1, this.alive ? 4 : 9, dt); this.pivot.position.set(this.x + f.x * f.k, this.y, this.z + f.z * f.k); } else this.pivot.rotation.z = -k * 0.62; // the two for the knife lean back against the wall
      this.seen -= dt; if (this.seen > 0 || (near && (G.frame + this.id) % 3 === 0)) this.pose(this.seen > 0 ? dt : dt * 3); // far away they stand still
    }
    reset() { this.alive = true; this.hp = SET.HEALTH; this.tilt = this.down = this.taken = 0; for (let i = 0; i < 20; i++) this.pose(0.05); }
  }
  const MX = new T.Matrix4();

  /* ================= building it, once ================= */
  const stake = (x, y, h) => { const g = new T.BoxGeometry(0.035, h, 0.03); g.translate(x, y + h / 2, 0.035); return g; };
  const build = (W) => {
    const B = (R.built = { W, root: new T.Group() }), root = B.root; W.root.add(root); const still = (m, c) => { const x = G.makeMat('dyn', null, { vc: false, rough: 0.85, noMacro: true }); if (m) x.map = m; if (c) x.color.set(c); return x; };
    const shape = new T.Shape(BODY.map(([x, y]) => new T.Vector2(x, y))); B.boardGeo = new T.ShapeGeometry(shape); { const p = B.boardGeo.attributes.position, uv = B.boardGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + 0.25) * 2, p.getY(i)); B.boardGeo.rotateY(Math.PI); }
    B.boardMat = still(boardTex()); B.backMat = still(null, 0x8d6d4a); B.backMat.side = T.BackSide; B.woodMat = still(null, 0x7d6044); B.stakeGeo = T.mergeGeometries([stake(-0.14, -0.75, 1.3), stake(0.14, -0.75, 1.3)]); B.hangGeo = T.mergeGeometries([stake(-0.16, 0.5, 0.86), stake(0.16, 0.5, 0.86)]);
    B.markGeo = new T.CircleGeometry(0.016, 10); B.markMat = new T.MeshBasicMaterial({ color: 0x0d0c0b, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });

    // signs: over every lane, on every counter, and the boards out on the field
    S.LANES.forEach((l, i) => { const b = G.rangeBoard(l); sign(i, l.x, 4.08 + b.h / 2, l.distance + 0.46, b.w, b.h); sign(i, l.x, 3.02, 1.2, 1.5, 0.63); sign(i, l.x, 0.58, 0.366, 1.35, 0.567); });
    const w = S.WALL; sign(6, w.x, 3.02, 1.2, 1.9, 0.8); sign(6, w.x, 0.58, 0.366, 1.35, 0.567); sign(11, 27.68, 2.5, -4.4, 1.2, 0.5, -Math.PI / 2);
    // buttons: a red knob on a small desk, with its name on it. They stand on the counters, on the gun table and at the back wall
    const desks = [], knobs = [], add = (i, x, y, z, text, act, back) => { const f = back ? 0 : Math.PI, s = back ? 1 : -1, d = new T.BoxGeometry(0.46, 0.2, 0.22); d.translate(x, y + 0.1, z); desks.push(d); const k = new T.CylinderGeometry(0.06, 0.07, 0.05, 18); k.translate(x, y + 0.225, z); knobs.push(k); sign(i, x, y + 0.1, z + s * 0.1105, 0.44, 0.185, f); R.uses.push({ x, y, z, text, act }); };
    for (const l of S.LANES) add(7, l.x - 1.6, 1.04, 0.62, 'Reset the targets', () => R.reset()); add(8, w.x - 1.6, 1.04, 0.62, 'Clear the wall', () => R.clear()); add(7, w.x + 1.6, 1.04, 0.62, 'Reset the targets', () => R.reset());
    add(9, 0, 0.98, -4.7, 'Choose a gun', () => R.rack(), true); add(10, -3.5, 0.61, -7.6, 'Back to the main menu', () => G.emit('quit'), true);
    const desk = new T.Mesh(T.mergeGeometries(desks), still(null, 0x2f3a3e)), knob = new T.Mesh(T.mergeGeometries(knobs), still(null, 0xd8321c)); desk.castShadow = knob.castShadow = true; root.add(desk, knob);
    const sg = new T.Mesh(T.mergeGeometries(signs), still(signTex())); sg.receiveShadow = true; root.add(sg);
    // guns on the table, to look at
    { const m = G.gunMat ? G.gunMat() : null; let x = -2.05; if (m) for (const id of ['ar', 'smg', 'lmg', 'shotgun']) { const g = G.worldGun(id, G.gunModel(id).kit ? undefined : m); g.position.set(x, 1.03, -5.35); g.rotation.set(0, Math.PI / 2, Math.PI / 2, 'YXZ'); root.add(g); x += 1.1; if (x > -0.5 && x < 0.5) x = 0.75; } if (m) m.envMapIntensity = 0.7; }

    // the wall with its lines, the holes in it and the line that follows a burst
    { const face = new T.Mesh(new T.PlaneGeometry(w.w, w.h), still(wallTex())); face.rotation.y = Math.PI; face.position.set(w.x, w.h / 2, w.z); face.receiveShadow = true; root.add(face);
      const ring = (a, b, c) => { const g = a ? new T.RingGeometry(a, b, 14) : new T.CircleGeometry(b, 14), n = g.attributes.position.count, k = new Float32Array(n * 3).fill(c); g.setAttribute('color', new T.BufferAttribute(k, 3)); return g; };
      B.holes = new T.InstancedMesh(T.mergeGeometries([ring(0, 0.017, 0.01), ring(0.017, 0.033, 1)]), new T.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), SET.HOLES); B.holes.count = 0; B.holes.frustumCulled = false; B.holes.renderOrder = 3; B.holes.setColorAt(0, NEW); root.add(B.holes);
      B.path = new T.Line(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(3 * 400), 3)), new T.LineBasicMaterial({ color: 0xd8321c })); B.path.frustumCulled = false; B.path.visible = false; root.add(B.path); }

    // targets: five at every distance, and two dummies for the knife
    const D = R.dummies; for (const l of S.LANES) { const z = l.distance; D.push(new Board('still', l, l.x + 2.4, 0, z, 0.75), new Body('zombie', l, l.x + 1.2, 0.06, z, 0), new Board('move', l, l.x, 0, z, 2.4), new Body('player', l, l.x - 1.2, 0.06, z, 0), new Board('pop', l, l.x - 2.4, 0, z, 0.36)); }
    for (const k of S.MELEE) { const b = new Body('zombie', null, k.x, 0.12, k.z, Math.PI / 2); b.loose = true; D.push(b); }
    for (const k of S.KNIFE) D.push(new Body(k.kind, null, k.x, 0.12, k.z, Math.PI / 2)); D.forEach((d, i) => { d.id = i; });
    trees(root); for (const o of [desk, knob, sg]) { o.matrixAutoUpdate = false; } root.updateMatrixWorld(true);
  };
  // Woods behind the walls: trees far enough away to be simple.
  const trees = (root) => {
    const q = G.rng(77), parts = []; const cone = (r, h, y, c) => { const g = new T.ConeGeometry(r, h, 7).toNonIndexed(); g.translate(0, y + h / 2, 0); g.computeVertexNormals(); const k = new T.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); parts.push(g); };
    cone(0.16, 1, 0, 0x3a2a1d); cone(0.42, 0.5, 0.16, 0x22331f); cone(0.33, 0.42, 0.42, 0x293c25); cone(0.21, 0.36, 0.68, 0x31462b); const n = 230, m = new T.InstancedMesh(T.mergeGeometries(parts), G.makeMat('dyn', null, { rough: 1, noMacro: true }), n), o = new T.Object3D(), c = new T.Color();
    for (let i = 0; i < n; i++) { const back = i < 70, s = q() < 0.5 ? -1 : 1, x = back ? q.range(-110, 110) : s * (38 + q() * q() * 90), z = back ? S.END + 14 + q() * 70 : q.range(-30, S.END + 20), h = q.range(7, 13); o.position.set(x, -0.3, z); o.rotation.y = q() * 6; o.scale.set(h * q.range(0.75, 1.05), h, h * q.range(0.75, 1.05)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setScalar(q.range(0.75, 1.15))); }
    m.computeBoundingSphere(); root.add(m); const g = new T.Mesh(new T.PlaneGeometry(1500, 1500), G.makeMat('dyn', null, { vc: false, color: 0x7f7a52, rough: 1, noMacro: true })); g.rotation.x = -Math.PI / 2; g.position.set(0, -0.6, 160); root.add(g);
  };

  /* ================= what the shots did ================= */
  // How far gravity pulled the bullet down on its way (fall), and how far below the point it was aimed at it arrived (low; negative: above).
  const dropOf = (b, x, y, z) => { const w = b.w, [ox, oy, oz] = b.o0, [dx, dy, dz] = b.d0, flat = Math.hypot(dx, dz) || 1e-6, d = Math.hypot(x - ox, z - oz), t = d / (flat * w.speed); return { fall: 0.5 * w.gravity * t * t, low: oy + (dy / flat) * d - y }; };
  const list = (e) => { R.log.unshift(e); if (R.log.length > SET.HITS_LISTED) R.log.pop(); };
  // Called by C.damage for everything on the range.
  R.struck = (t, amt, src, info) => {
    if (!t.alive || amt <= 0 || !src || !src.isPlayer) return; const b = info.bullet, head = info.part === 'head' && !info.blast, w = info.w || {}; if (w.melee && w.id) return R.cut(t, amt, info, w); let e = b && b.shot.hits && b.shot.hits.find((q) => q.t === t); // the pellets of one shot are one line
    if (!e) t.noteShot(); const dead = !!t.struck(amt);
    if (e) { e.dmg += amt; e.n++; e.head = e.head || head; } else { const d = b ? dropOf(b, info.x, info.y, info.z) : null; e = { t, dmg: amt, n: 1, head, dist: b ? Math.hypot(info.x - b.o0[0], info.y - b.o0[1], info.z - b.o0[2]) : info.dist, fall: d && d.fall, low: d && d.low, gun: w.name || '', what: info.blast ? 'Grenade' : w.melee ? 'Knife' : '', at: G.time }; if (b) (b.shot.hits = b.shot.hits || []).push(e); list(e); R.hits++; }
    if (head && !e.counted) { e.counted = true; R.heads++; } if (dead) e.dead = { shots: t.taken, time: G.time - t.firstHit }; R.fresh = true;
    G.hud.hitmarker(dead ? 'kill' : head ? 'head' : 'hit'); G.audio.play(dead ? 'kill' : head ? 'hithead' : 'hit', { vol: dead ? 0.6 : 0.5 }); if (t instanceof Body) G.audio.play('flesh', { x: info.x, y: info.y, z: info.z, vol: 0.5, max: 60 });
  };
  // Melee weapons: one line for a whole swing. First what it is going to hit, then the damage of every hit and every flash of lightning.
  R.swung = (w, hits, P) => { const now = P.meleeN, gap = R.lastSwing && R.lastSwing.n === now - 1 && (P.chain || w.id === 'knife') && G.time - R.lastSwing.at < 2 ? G.time - R.lastSwing.at : null; R.lastSwing = { n: now, at: G.time }; R.sw = { mel: w, t: null, n: 0, arcs: 0, dmg: 0, jump: 0, dist: hits.length ? hits[0].d : null, far: hits.length ? hits[hits.length - 1].d : null, gap, dead: 0, at: G.time }; R.shots0 = (R.shots0 || 0) + 1; list(R.sw); R.fresh = true; };
  R.cut = (t, amt, info, w) => {
    const e = R.sw; if (info.arc) { e.arcs++; e.jump = amt; } else { if (!e.n) R.hits++; e.n++; if (w.tankTimes && t.zed === 'tank') e.tank = amt; else e.dmg = amt; } t.noteShot(); const dead = !!t.struck(amt); if (dead) e.dead++; if (t.loose && t.off) { t.off.x = info.dx * (w.knocksBack || 0.25); t.off.z = info.dz * (w.knocksBack || 0.25); } R.fresh = true; G.hud.hitmarker(dead ? 'kill' : 'hit'); G.audio.play(dead ? 'kill' : 'hit', { vol: 0.45 }); if (t.model) { t.model.j.flinch = 1; t.seen = 1; }
  };
  // Called by combat.js when a bullet of the player reaches something solid.
  const NEW = new T.Color(1.25, 0.42, 0.08), OLD = new T.Color(0.52, 0.52, 0.5);
  R.landed = (b, L) => {
    const h = L.end.h; if (!h.col || !h.col.ref || h.col.ref.kind !== 'holes' || h.nz > -0.9) return; const B = R.built, H = B.holes, w = S.WALL;
    if (G.time - (R.lastHole || -9) > SET.SAME_BURST || R.burst.length === 0 || R.burstGun !== b.w.name) { for (const i of R.burst) H.setColorAt(i.n % SET.HOLES, OLD); R.burst = []; R.burstGun = b.w.name; } R.lastHole = G.time;
    const n = R.nHoles++, i = n % SET.HOLES; MX.makeRotationY(Math.PI); MX.setPosition(h.x, h.y, w.z); H.setMatrixAt(i, MX); H.setColorAt(i, NEW); H.count = Math.min(SET.HOLES, R.nHoles); H.instanceMatrix.needsUpdate = H.instanceColor.needsUpdate = true; H.visible = true;
    const d = dropOf(b, h.x, h.y, h.z); R.burst.push({ n, x: h.x, y: h.y, shot: b.shot }); R.wallFall = d.fall; R.fresh = true; const p = B.path.geometry.attributes.position, one = R.burst.filter((q, k, a) => !k || a[k - 1].shot !== q.shot).slice(-400); one.forEach((q, k) => p.setXYZ(k, q.x, q.y, w.z - 0.004)); p.needsUpdate = true; B.path.geometry.setDrawRange(0, one.length); B.path.visible = one.length > 1;
  };
  R.burst = []; R.nHoles = 0;
  R.clear = () => { R.burst = []; R.nHoles = 0; R.lastHole = -9; if (R.built) { R.built.holes.count = 0; R.built.holes.visible = R.built.path.visible = false; } R.fresh = true; };
  R.reset = () => { for (const d of R.dummies) d.reset(); R.log = []; R.shots = R.hits = R.heads = 0; if (G.match.stats) G.match.stats.shots = 0; G.fx.clearDecals(); G.level.reset(); R.fresh = true; };

  /* ================= guns ================= */
  R.guns = () => [...G.PRIMARIES, ...Object.keys(G.WEAPONS).filter((id) => !G.PRIMARIES.includes(id))]; // everything there is
  R.give = (id, up) => { const P = G.player, w = G.weaponOf(id, up), s = { id, w, mag: w.mag, res: G.ENDLESS, up: !!up }; R.tool = null; const i = P.chosen; P.slots[i] = s; P.change(i, true); G.hud.ammo(); };
  R.arm = (id, up) => { const P = G.player; P.mel = id ? { id, up: !!up } : null; R.tool = id ? 'melee' : 'knife'; G.hud.melee(); G.hud.weaponName(id ? P.blade.name : 'Combat knife'); G.audio.play('mh_draw', { vol: 0.5 }); };
  // The knife of Zombies or the one of the other modes, whichever was picked last.
  R.knife = () => (R.ofZombies ? G.ZOMBIES.MELEE.KNIFE : G.NET.KNIFE); R.knifeArm = (K) => ({ ...K, id: 'knife', melee: true, name: 'COMBAT KNIFE, ' + (K === G.NET.KNIFE ? 'NORMAL MODES' : 'ZOMBIES'), short: 'KNIFE', hits: 1 });
  R.use = () => { if (R.near) { G.audio.play('uiok', { vol: 0.5 }); R.near.act(); } };
  R.pick = (tool) => { if (tool === 'knife' || tool === 'knifez') { R.ofZombies = tool === 'knifez'; return R.arm(null); } R.tool = tool; G.hud.weaponName({ knife: 'Combat knife', frag: 'Frag grenade', flash: 'Flashbang' }[tool]); }; // the left button uses it, until a gun is chosen again
  R.rack = () => { if (G.state === 'play') G.emit('rack'); };

  /* ================= running ================= */
  // Builds the range the first time it is needed. tell(how much of it is done, what is being done) is for the loading screen.
  let making = null; R.prepare = (tell) => making || (making = make(tell || (() => {})).catch((e) => { making = null; throw e; }));
  const pause = () => new Promise((r) => setTimeout(r, 40)), make = async (tell) => {
    if (R.built) return; tell(0.05, 'Building the range'); await pause(); G.tex.sand = G.tex.dirt; const W = await G.loadLevel('range'); tell(0.7, 'Setting up the targets'); await pause(); build(W); for (const id in G.WEAPONS) G.player.rig(id, true); tell(0.85, 'Warming up'); await pause();
    const V = G.view, now = G.level.id, p = V.cam.position.clone(), q = V.cam.quaternion.clone(); G.useLevel('range'); V.cam.position.set(2, 1.7, -2.6); V.cam.rotation.set(0, Math.PI, 0); V.cam.updateMatrixWorld(); V.r.compile(V.scene, V.cam); V.r.compile(V.vscene, V.vcam); V.render(); G.useLevel(now); V.cam.position.copy(p); V.cam.quaternion.copy(q); V.cam.updateMatrixWorld(); tell(1, 'Ready');
  };
  R.begin = () => { G.range = R; R.tool = null; R.sw = R.lastSwing = null; R.clear(); for (const d of R.dummies) G.actors.push(d); R.reset(); for (const s of G.player.slots) { s.res = G.ENDLESS; } G.player.yaw = S.SPAWN.yaw; $('rg').hidden = false; };
  R.end = () => { if (!G.range) return; G.range = null; G.input.hands = false; $('rg').hidden = true; G.hud.prompt('', 'range'); const c = G.view.cam; c.near = 0.08; c.updateProjectionMatrix(); };
  // Before the player moves: the targets, the keys, and the knife or grenade picked in the menu.
  R.update = (dt) => {
    const P = G.player, I = G.input, k = I.pressed; for (const d of R.dummies) d.step(dt, Math.hypot(d.x - P.x, d.z - P.z) < 60); P.lethal = P.tactical = 2; P.protect = G.time + 1;
    if (k.has('rack')) { k.delete('rack'); return R.rack(); } if (k.has('reset')) { R.reset(); G.audio.play('uiok', { vol: 0.5 }); } if (k.has('clear')) { R.clear(); G.audio.play('uiok', { vol: 0.5 }); }
    if (R.tool && (I.wheel || k.has('gun1') || k.has('gun2'))) { R.tool = null; G.hud.weaponName(P.wp.w.name); I.wheel = 0; } I.hands = !!R.tool;
    if (R.tool) { const key = { knife: 'melee', melee: 'melee', frag: 'frag', flash: 'flash' }[R.tool]; if (k.has('fire') && P.meleeT <= 0 && P.throwT <= 0) { k.add(key); I.keys.add(key); R.held = key; } else if (R.held && !I.fire) { I.keys.delete(R.held); R.held = null; } }
    let near = null, bd = 1.5; for (const u of R.uses) { const d = Math.hypot(u.x - P.x, u.z - P.z), fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw); if (d < bd && ((u.x - P.x) * fx + (u.z - P.z) * fz) / (d || 1) > 0.55) { bd = d; near = u; } } R.near = near; G.hud.prompt(near ? `${G.kbd('use')} ${near.text}` : '', 'range');
  };

  /* ================= the panel on the left ================= */
  const cm = (m) => { const a = Math.abs(m) * 100; return a < 1 ? a.toFixed(1) + ' cm' : a < 1000 ? Math.round(a) + ' cm' : (a / 100).toFixed(1) + ' m'; }, far = (d) => (d < 100 ? d.toFixed(1) : Math.round(d)) + ' m', aim = (e) => (Math.abs(e.low) < 0.005 ? 'where you aimed' : cm(e.low) + (e.low > 0 ? ' below your aim' : ' above your aim'));
  G.on('binds', () => { R.fresh = true; });
  R.hud = () => {
    const c = G.view.cam, near = Math.min(1, 0.16 * Math.tan(0.61) / Math.tan(c.fov * 0.00873)); if (Math.abs(near - c.near) > 0.004) { c.near = near; c.updateProjectionMatrix(); } // a zoomed picture sees nothing close by, and things 300 m away stay free of flicker
    const shots = G.match.stats.shots; if (shots !== R.shots) { R.shots = shots; R.fresh = true; } if (!R.fresh && G.settings.quality === R.q) return; R.fresh = false; R.q = G.settings.quality;
    const e = R.log[0], n = R.burst.length, many = (k, a) => `${k} ${a}${k === 1 ? '' : 's'}`, blow = (e) => { const w = e.mel; return `<section><strong>${w.name}<small>${e.n ? `${e.n} of ${w.hits} in one swing` : 'Missed'}</small></strong>${e.n ? `<dl>${e.dmg ? `<div><dt>Damage each</dt><dd>${Math.round(e.dmg)}</dd></div>` : ''}${e.tank ? `<div><dt>To the Tank</dt><dd>${Math.round(e.tank)}</dd></div>` : ''}<div><dt>Distance</dt><dd>${e.dist.toFixed(2)} m</dd></div><div><dt>Hit</dt><dd>${e.n}</dd></div></dl>` : `<p>Nothing within ${w.reach} m in front of you${w.miss > w.swing ? `. A miss takes ${w.miss.toFixed(2)} s, a hit ${w.swing.toFixed(2)} s` : ''}</p>`}${e.arcs ? `<p>Lightning: ${e.arcs} more, ${e.jump} each</p>` : ''}<p>${e.gap === null ? w.hold === false ? 'One press for every stab' : `Hold the key to swing again and again` : `${e.gap.toFixed(2)} s since the last swing`}</p></section>`; }; $('rg').innerHTML = `<h3>Shooting Range</h3><p class="n"><b>${R.shots}</b> shots <b>${R.hits}</b> hits <b>${R.heads}</b> headshots</p>` +
      (e && e.mel ? blow(e) : e ? `<section class="${e.head ? 'head' : ''}"><strong>${e.what || (e.head ? 'Headshot' : 'Hit')}<small>${e.t.name}${e.n > 1 ? ', ' + e.n + ' pellets' : ''}</small></strong><dl><div><dt>Damage</dt><dd>${Math.round(e.dmg * 10) / 10}</dd></div><div><dt>Distance</dt><dd>${far(e.dist)}</dd></div>${e.fall === null || e.fall === undefined ? '' : `<div><dt>Bullet drop</dt><dd>${cm(e.fall)}</dd></div>`}</dl>${e.low === null || e.low === undefined ? '' : `<p>Landed ${aim(e)}</p>`}${e.dead ? `<p>Down after ${e.dead.shots} ${e.dead.shots === 1 ? 'hit' : 'hits, ' + e.dead.time.toFixed(2) + ' s'}</p>` : ''}</section>` : '<section><p>Hit a target to see the damage, distance and bullet drop.</p></section>') +
      (R.log.length > 1 ? `<ol>${R.log.slice(1).map((q) => q.mel ? `<li><i>${q.n ? q.dist.toFixed(1) + ' m' : '–'}</i><b>${Math.round(q.dmg || q.tank || 0)}</b><span>${q.mel.short}</span><em>${q.n ? many(q.n + q.arcs, 'target') : 'missed'}</em></li>` : `<li><i>${far(q.dist)}</i><b>${Math.round(q.dmg * 10) / 10}</b><span>${q.what || (q.head ? 'Headshot' : 'Hit')}</span><em>${q.fall ? cm(q.fall) + ' drop' : ''}</em></li>`).join('')}</ol>` : '') +
      (n ? `<p class="w">Recoil wall: <b>${R.nHoles}</b> ${R.nHoles === 1 ? 'hole' : 'holes'}. Last burst <b>${cm(Math.max(...R.burst.map((q) => q.y)) - Math.min(...R.burst.map((q) => q.y)))}</b> high, <b>${cm(Math.max(...R.burst.map((q) => q.x)) - Math.min(...R.burst.map((q) => q.x)))}</b> wide</p>` : '') +
      `<p class="k">${G.kbd('rack')} Guns ${G.kbd('reset')} Reset targets ${G.kbd('clear')} Clear wall ${G.kbd('pause')} Menu</p>`;
  };
})();
