// combat.js - bullets, damage, explosions, thrown grenades, dropped weapons and killstreaks.
(function () {
  const G = globalThis.G, T = globalThis.THREE, C = (G.combat = {});
  const SHOT = G.MASK.SHOT, SEE = G.MASK.SEE;
  G.actors = []; G.time = 0;
  C.hostile = (a, b) => a !== b && a.team !== b.team;

  /* ---------- bullets ---------- */
  const THIN = G.THIN, BLAST = G.BLAST; C.falloff = G.falloff;
  // A bullet is a real thing that needs time to get somewhere: C.fly sends it off, C.stepBullets moves all of them once per frame. Its whole path is known from the start (G.flight in physics.js).
  // o: { quiet: no sound and fewer sparks, from: [x, y, z] of the muzzle for the streak you see, near: it is your own gun, enemy, shot: shared by the pellets of one shot, i: which pellet }
  C.bullets = []; const MOST = 900, SPOT = {}, claims = new Map();
  C.fly = (src, ox, oy, oz, dx, dy, dz, w, o = {}) => {
    if (C.bullets.length >= MOST) gone(C.bullets.shift()); const path = G.flight(G.level.world, ox, oy, oz, dx, dy, dz, w), L = path[path.length - 1];
    const b = { src, w, o, path, k: 0, t: 0, clear: 0, left: w.pierce || 1, met: [], o0: [ox, oy, oz], d0: [dx, dy, dz], heard: false, over: false, look: null, shot: o.shot || { hit: false } }; C.bullets.push(b);
    if (o.from) { // the streak leaves the muzzle and slides over to the true path, so it does not start between your eyes
      const f = o.from, far = L.dist + L.len; b.look = { x: f[0], y: f[1], z: f[2], vx: 0, vy: 0, vz: 0, stretch: 0, size: 0.05, over: false, seen: 0, ox: f[0] - ox, oy: f[1] - oy, oz: f[2] - oz, join: Math.min(30, far * 0.8) }; }
    return b;
  };
  const gone = (b) => { b.over = true; if (b.look) b.look.over = true; };
  // Does it meet anybody between `from` and `from + len` on leg L? People are where they are on the screen right now.
  const meet = (b, L, from, len, back) => {
    const { src, w } = b, s0 = from - back, x = L.x + L.dx * s0, y = L.y + L.dy * s0, z = L.z + L.dz * s0, { dx, dy, dz } = L; let max = len + back;
    for (;;) {
      let best = max, who = null, bp = null;
      for (const a of G.actors) { if (!a.alive || a === src || !C.hostile(src, a) || b.met.includes(a)) continue; const m = a.pr > 0.3 ? G.NET.middle(a) : a, cx = m.x - x, cy = a.y + G.NET.low(a, 0.9) - y, cz = m.z - z, t = cx * dx + cy * dy + cz * dz; if (t < -1 || t > best + 1.5) continue; const px = cx - dx * t, py = cy - dy * t, pz = cz - dz * t; if (px * px + py * py + pz * pz > (a.wide || 1.9)) continue; const r = a.hitTest(x, y, z, dx, dy, dz, best); if (r) { best = r.t; who = a; bp = r.part; } }
      const H = air.helo, up = H && H.src && C.hostile(src, H.src) ? G.heloHit(H, x, y, z, dx, dy, dz, best) : -1; if (up >= 0) { // the helicopter stops it
        const at = s0 + up, X = (x + dx * up), Y = y + dy * up, Z = z + dz * up; b.end = [X, Y, Z]; heloSparks(X, Y, Z, dx, dy, dz, !b.o.quiet); if (!b.shot.hit && src.isPlayer) { b.shot.hit = true; G.match.stats.shotsHit++; }
        if (b.o.n !== undefined) { if (!claims.has(b.o.n)) claims.set(b.o.n, []); claims.get(b.o.n).push([b.o.i, -1, 'hull', 0, Math.round((L.t + at / (L.len / Math.max(L.T, 1e-9))) * 1000)]); } C.hurtHelo(C.falloff(w, L.dist + at) * L.power * (b.o.mult || 1), src, w); return true; }
      if (!who) break; const at = s0 + best, dist = L.dist + at, X = x + dx * best, Y = y + dy * best, Z = z + dz * best, sp = L.len / Math.max(L.T, 1e-9); b.met.push(who);
      if (who.bleed) who.bleed(X, Y, Z, dx, dy, dz, bp === 'head'); else if (!who.isPlayer) G.fx.blood(X, Y, Z, dx, dy, dz, bp === 'head'); if (w.energy) G.energy.flesh(X, Y, Z, w);
      if (!b.shot.hit && src.isPlayer) { b.shot.hit = true; G.match.stats.shotsHit++; }
      if (b.o.n !== undefined) { if (!claims.has(b.o.n)) claims.set(b.o.n, []); claims.get(b.o.n).push([b.o.i, who.id, bp, Math.round(who.rt), Math.round((L.t + at / sp) * 1000)]); }
      C.damage(who, C.falloff(w, dist) * G.partMult(w, bp) * L.power * (b.o.mult || 1), src, { w, part: bp, dx, dy, dz, x: X, y: Y, z: Z, dist, wall: L.wall, bullet: b }); if (--b.left <= 0) { b.end = [X, Y, Z]; return true; }
    }
    // the crack of one that just misses you
    const P = G.player; if (!b.heard && P && P.alive && src !== P && C.hostile(src, P) && !b.met.includes(P)) { const e = P.eye(), t = (e.x - x) * dx + (e.y - y) * dy + (e.z - z) * dz; if (t >= 0 && t < max && L.dist + s0 + t > 2) { const mx = x + dx * t, my = y + dy * t, mz = z + dz * t, d = Math.hypot(mx - e.x, my - e.y, mz - e.z); if (d < 2) { b.heard = true; G.audio.play('whizz', { x: mx, y: my, z: mz, vol: 0.75, ref: 1.5 }); P.suppress = Math.min(1, (P.suppress || 0) + 0.22); } } }
    return false;
  };
  // It has come to the end of leg L, where something solid is.
  const isExt = (h) => h.col && h.col.car && h.col.car.type === 'extinguisher', land = (b, L) => {
    const { k, h } = L.end, { w, src } = b, ref = h.col && h.col.ref, mat = h.mat, quiet = b.o.quiet, { dx, dy, dz } = L; b.end = [h.x, h.y, h.z]; if (h.col && !h.col.on) return; // it has gone in the meantime: a broken window, an opened door
    if (w.energy) G.energy.hit(h, w); else if (!quiet || Math.random() < 0.5) G.fx.impact(h, dx, dy, dz, w.pellets ? 0.7 : 1); if (G.range && src.isPlayer) G.range.landed(b, L);
    if (!quiet) { const metal = mat === 'metal' || mat === 'contain' || mat === 'corr' || mat === 'grate'; G.audio.play(metal ? 'imp_metal' : mat === 'wood' ? 'imp_wood' : 'imp_concrete', { x: h.x, y: h.y, z: h.z, vol: metal ? 0.34 : 0.45, max: 40 }); if (metal && Math.random() < 0.22) G.audio.play('rico', { x: h.x, y: h.y, z: h.z, vol: 0.3, max: 45 }); }
    if (isExt(h)) { if (!G.net.on) C.burst(G.extinguishers(G.level.map).indexOf(h.col.car)); } else if (k === 'glass') { if (G.level.breakGlass(ref)) { G.fx.glassBreak(ref, dx, dy, dz); G.audio.play('glass', { x: h.x, y: h.y, z: h.z, vol: 0.8 }); } }
    else if (k === 'barrel') C.hurtBarrel(ref, C.falloff(w, L.dist + L.len), src, w === C.HELO);
    else if (k === 'pass') G.fx.impact({ ...h, x: L.end.x, y: L.end.y, z: L.end.z, nx: -h.nx, ny: -h.ny, nz: -h.nz }, -dx, -dy, -dz, 0.5);
  };
  const trace = (b, dt, done) => { // move the streak, or draw the next piece of the beam
    const l = b.look, p = done && b.end ? null : G.bulletAt(b.path, b.t, SPOT), L = b.path[Math.min(b.k, b.path.length - 1)]; let x, y, z, dist; if (p) ({ x, y, z, dist } = p); else { [x, y, z] = b.end; dist = Math.hypot(x - b.o0[0], y - b.o0[1], z - b.o0[2]); }
    const k = Math.max(0, 1 - dist / l.join); x += l.ox * k; y += l.oy * k; z += l.oz * k; const ax = x - l.x, ay = y - l.y, az = z - l.z, step = Math.hypot(ax, ay, az), w = b.w;
    if (w.energy) { if (step > 0.3) G.energy.trail(l.x, l.y, l.z, x, y, z, w, b.o.near && !l.seen); l.x = x; l.y = y; l.z = z; l.seen++; if (done) l.over = true; return; }
    if (done) { if (!l.seen && step > 4) G.fx.tracer(l.x, l.y, l.z, x, y, z, b.o.enemy, b.o.near, w.speed); l.over = true; return; } if (step < 1e-4) return;
    const far = Math.hypot(x - b.o0[0] - l.ox, y - b.o0[1] - l.oy, z - b.o0[2] - l.oz), s = Math.min(far * 0.9, G.clamp(w.speed * dt * 0.7, 3, 11)), u = 1 / step; l.vx = ax * u; l.vy = ay * u; l.vz = az * u; l.stretch = s; l.x = x; l.y = y; l.z = z; l.px = x - l.vx * s / 2; l.py = y - l.vy * s / 2; l.pz = z - l.vz * s / 2; { const c = G.view.cam.position; l.size = Math.min(0.4, Math.max(0.05, Math.hypot(x - c.x, y - c.y, z - c.z) * 0.0019)); } /* never thinner than a point on the screen, so it can be followed all the way */ if (!l.seen++) G.fx.ride(l, b.o.enemy);
  };
  C.stepBullets = (dt) => {
    let n = 0; const B = C.bullets; for (const b of B) { if (b.over) continue; const on = G.flyOn(b, dt, (L, from, len, back) => meet(b, L, from, len, back), (L) => land(b, L)); if (b.look) trace(b, dt, !on); if (on) B[n++] = b; else gone(b); } B.length = n;
    if (claims.size) { for (const [k, h] of claims) G.net.landed(k, h); claims.clear(); }
  };
  C.spreadDir = (yaw, pitch, deg, out) => { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * deg * 0.01745, y = yaw + Math.cos(a) * r, p = pitch + Math.sin(a) * r, c = Math.cos(p); out[0] = -Math.sin(y) * c; out[1] = Math.sin(p); out[2] = -Math.cos(y) * c; return out; };
  // tell the AI (and minimap) about loud events
  C.noise = (src, x, y, z, range) => { src.firedAt = G.time; for (const a of G.actors) if (a.hear && a.alive && C.hostile(a, src)) { const d = Math.hypot(a.x - x, a.z - z); if (d < range) a.hear(src, x, y, z, d); } };

  C.footfall = (src, range) => { for (const a of G.actors) if (a.hear && a.alive && C.hostile(a, src)) { const d = Math.hypot(a.x - src.x, a.z - src.z, (a.y - src.y) * 1.5); if (d < range && Math.random() < 0.6) a.hear(src, src.x, src.y, src.z, d); } };

  /* ---------- damage ---------- */
  C.damage = (t, amt, src, info) => {
    if (t.dummy) { if (G.range) G.range.struck(t, amt, src, info); return; } // the Shooting Range (range.js)
    if (G.net.on) { G.net.touched(t, src, info); return; } // online, only the server takes health away
    if (!t.alive || amt <= 0 || G.match.over) return; if (t.protect > G.time) return;
    if (src && !src.isPlayer && t.isPlayer) amt *= G.match.diff.dmg * ((src.diff && src.diff.wdmg) || 1); else if (src && !src.isPlayer && !t.isPlayer) amt *= 0.45; if (G.match.cfg.one && info.bullet && src !== t) amt = Math.max(amt, t.hp); // One Shot: any bullet that hits, wherever
    t.hp -= amt; t.lastHurt = G.time; if (src && src !== t) { (t.damagers = t.damagers || new Map()).set(src, G.time); t.lastAttacker = src; }
    if (t.onHurt) t.onHurt(amt, src, info); const dead = t.hp <= 0;
    if (src && src.isPlayer && t !== src) { G.hud.hitmarker(dead ? 'kill' : info.part === 'head' ? 'head' : 'hit'); G.audio.play(dead ? 'kill' : info.part === 'head' ? 'hithead' : 'hit', { vol: dead ? 0.6 : 0.5 }); G.match.stats.hits++; G.match.stats.damage += Math.round(amt); }
    if (!t.isPlayer) G.audio.play('flesh', { x: info.x, y: info.y, z: info.z, vol: 0.55, max: 40 });
    if (dead) { t.hp = 0; t.alive = false; t.diedAt = G.time; if (t.onDeath) t.onDeath(src, info); G.match.onKill(t, src, info); t.damagers = null; }
  };

  /* ---------- explosions ---------- */
  C.explode = (x, y, z, radius, dmg, src, w, scale = 1, air = w === C.AIR) => { // air: set off by an air strike or helicopter
    const W = G.level.world; G.fx.explosion(x, y, z, scale); G.audio.play('boom', { x, y, z, vol: 1.5 * scale, ref: 9, wet: 0.6, max: 200 }); const e = G.player && G.player.eye();
    if (e) { const d = Math.hypot(x - e.x, y - e.y, z - e.z); if (d > 24) G.audio.play('boomfar', { x, y, z, vol: 0.9 * scale, ref: 16, max: 300 }); G.player.shake(G.clamp(1.5 * scale * (1 - d / (radius * 4.5)), 0, 1.4)); if (d < radius * 0.8 && G.player.alive) G.audio.deafen(1.6); }
    if (src) C.noise(src, x, y, z, 40);
    for (const a of [...G.actors]) { if (!a.alive || (a !== src && src && !C.hostile(src, a))) continue; const cy = a.y + G.NET.low(a, 0.9), d = Math.hypot(a.x - x, cy - y, a.z - z); if (d > radius) continue; if (!W.clear(x, y + 0.25, z, a.x, a.y + G.NET.low(a, 1.3), a.z, SEE) && !W.clear(x, y + 0.25, z, a.x, a.y + G.NET.low(a, 0.5), a.z, SEE)) continue; const k = 1 - Math.pow(d / radius, 1.6), l = Math.max(d, 0.3); C.damage(a, dmg * k * (a === src ? 0.75 : 1), src || a, { w, air, part: 'blast', dx: (a.x - x) / l, dy: 0.35, dz: (a.z - z) / l, x: a.x, y: cy, z: a.z, blast: true, dist: src ? Math.hypot(src.x - a.x, src.z - a.z) : 0 }); }
    if (!G.net.on) for (const b of G.level.barrels) if (!b.dead) { const d = Math.hypot(b.x - x, b.y + 0.4 - y, b.z - z); if (d < radius * 0.8 && d > 0.01) { b.hp = 0; if (b.fuse < 0) { b.fuse = 0.12 + d * 0.05; b.src = src; b.air = air; } } }
    for (const g of G.level.glass) if (!g.broken && Math.hypot(g.x - x, g.y - y, g.z - z) < radius * 1.1) { G.level.breakGlass(g); const l = Math.hypot(g.x - x, g.z - z) || 1; G.fx.glassBreak(g, (g.x - x) / l, 0, (g.z - z) / l); G.audio.play('glass', { x: g.x, y: g.y, z: g.z, vol: 0.6 }); }
    if (G.bots) for (const c of G.bots.corpses) c.model.push(x, y, z, 7 * scale, radius * 1.1);
  };
  C.BARREL = { name: 'EXPLOSIVE BARREL', short: 'BARREL' };
  C.hurtBarrel = (b, d, src, air) => { if (b.dead || G.net.on) return; b.hp -= d; if (b.hp <= 0 && b.fuse < 0) { b.fuse = 0.05; b.src = src; b.air = !!air; } else if (b.hp < 40) b.burn = true; };
  // --- fire extinguishers: a shot bursts them, once in a match. The smoke hides everybody behind it (rules.js: G.smokeCloud) but hurts nobody.
  const torn = new Map(); C.clouds = []; C.hidden = (ax, ay, az, bx, by, bz) => C.clouds.length > 0 && G.smokeHides(C.clouds, G.time, ax, ay, az, bx, by, bz);
  C.burst = (i, age = 0) => { // age: seconds since it burst, for somebody who joins later
    const v = G.extinguishers(G.level.map)[i]; if (!v || torn.has(i)) return; torn.set(i, G.burstOf(v)); if (age < G.EXTINGUISHER.BLOCKS + G.EXTINGUISHER.FADES) C.clouds.push(G.smokeCloud(G.level.world, v, G.time - age)); if (age > 0.5) return; const x = v.x + Math.cos(v.ry) * 0.2, y = v.y + 0.28, z = v.z - Math.sin(v.ry) * 0.2;
    G.audio.play('extburst', { x, y, z, vol: 1.5, ref: 7, wet: 0.35, max: 110, exact: true }); const l = G.fx.lum(x, y, z); for (let n = 0; n < 10; n++) G.fx.smoke.emit({ x, y, z, vx: Math.cos(v.ry) * G.rand(1, 5) + G.rand(-2, 2), vy: G.rand(0, 4), vz: -Math.sin(v.ry) * G.rand(1, 5) + G.rand(-2, 2), life: G.rand(0.6, 1.1), size: G.rand(0.02, 0.05), cell: 10, r: l * (n % 2 ? 0.6 : 0.5), g: l * (n % 2 ? 0.05 : 0.5), b: l * (n % 2 ? 0.04 : 0.5), grav: 11, spin: G.rand(-14, 14), floor: v.y - 1 }); };
  const stepClouds = (dt) => { if (C.clouds.length) C.clouds = C.clouds.filter((c) => G.time - c.at < G.EXTINGUISHER.BLOCKS + G.EXTINGUISHER.FADES); G.fx.clouds(C.clouds, dt); for (const t of torn.values()) t.near(G.view.cam.position); };
  C.mendExts = () => { for (const t of torn.values()) t.end(); torn.clear(); C.clouds = []; G.fx.clouds(C.clouds, 0); };
  C.removeBarrel = (b) => { b.dead = true; b.burn = false; b.col.on = false; b.mesh.visible = false; };
  const updateBarrels = (dt) => { for (const b of G.level.barrels) { if (b.dead) continue; if (b.burn) { b.hp -= dt * 14; if (Math.random() < 0.5) G.fx.glow.emit({ x: b.x + G.rand(-0.15, 0.15), y: b.y + 0.95, z: b.z + G.rand(-0.15, 0.15), vy: G.rand(1, 2), life: 0.4, size: 0.4, size1: 0.1, cell: 4, r: 5, g: 2, b: 0.5, cool: 0.5 }); if (b.hp <= 0 && b.fuse < 0) b.fuse = 0; } if (b.fuse >= 0) { b.fuse -= dt; if (b.fuse < 0) { C.removeBarrel(b); C.explode(b.x, b.y + 0.5, b.z, BLAST.barrel.r, BLAST.barrel.dmg, b.src || null, C.BARREL, BLAST.barrel.scale, !!b.air); } } } };

  /* ---------- grenades ---------- */
  C.LETHAL = { frag: { name: 'M9 FRAG', short: 'FRAG', fuse: G.GRENADES.FRAG_EXPLODES_AFTER }, flash: { name: 'FLASHBANG', short: 'FLASH', fuse: G.GRENADES.FLASH_EXPLODES_AFTER } };
  C.nades = []; const pool = { frag: [], flash: [] };
  C.throwNade = (kind, src, x, y, z, vx, vy, vz, fuse, id) => { if (G.net.on && src === G.player) id = G.net.threw(kind, x, y, z, vx, vy, vz, fuse); const m = pool[kind].pop() || (kind === 'frag' ? G.fragModel() : G.flashModel()); m.castShadow = m.visible = true; m.material.envMapIntensity = 1; G.view.scene.add(m); const n = { kind, src, x, y, z, vx, vy, vz, t: fuse === undefined ? C.LETHAL[kind].fuse : fuse, m, id, acc: 0, spin: G.rand(6, 14), rest: false, trail: 0 }; C.nades.push(n); return n; };
  C.takeNade = (id) => { const i = C.nades.findIndex((n) => n.id === id); if (i >= 0) dropNade(i); };
  const dropNade = (i) => { const n = C.nades[i]; n.hand = null; G.view.scene.remove(n.m); pool[n.kind].push(n.m); C.nades.splice(i, 1); };
  const updateNades = (dt) => {
    const W = G.level.world;
    for (let i = C.nades.length - 1; i >= 0; i--) {
      const n = C.nades[i]; n.t -= dt;
      if (!n.rest) {
        const smash = (ref, h, sp) => { G.level.breakGlass(ref); G.fx.glassBreak(ref, n.vx / sp, 0, n.vz / sp); G.audio.play('glass', { x: h.x, y: h.y, z: h.z, vol: 0.7 }); }, bounce = (v) => G.audio.play('bounce', { x: n.x, y: n.y, z: n.z, vol: Math.min(1, v * 0.14) });
        if (n.id === undefined) G.nadeStep(W, n, dt, smash, bounce); else for (n.acc += dt; n.acc >= 1 / 60 && !n.rest; n.acc -= 1 / 60) G.nadeStep(W, n, 1 / 60, smash, bounce); // online: same fixed step as the server, so both see the same bounces
        n.m.rotation.x += n.spin * dt; n.m.rotation.z += n.spin * 0.6 * dt; n.spin *= 0.995; }
      // Your own grenade is flying from the moment you let go, but it is still drawn in your hand while the arm swings (hand, handT) and then joins its real path from there.
      if (n.hand && (n.handT -= dt) <= 0) { const h = n.hand(); n.hand = null; n.off = h; h.x -= n.x; h.y -= n.y + 0.02; h.z -= n.z; n.offK = 1; n.m.quaternion.copy(h.q); }
      const k = n.off && n.offK > 0 ? G.smooth(0, 1, (n.offK = Math.max(0, n.offK - dt / 0.18))) : 0, x = n.x + (k && n.off.x * k), y = n.y + 0.02 + (k && n.off.y * k), z = n.z + (k && n.off.z * k); n.m.visible = !n.hand;
      n.m.position.set(x, y, z); n.trail -= dt; if (n.trail <= 0 && !n.rest && !n.hand) { n.trail = 0.04; G.fx.smokeTrail(x, y, z, 0.35, 0.5); }
      if (n.kind === 'frag' && n.t < G.GRENADES.BOTS_RUN_WITH_LEFT) for (const a of G.actors) if (a.alive && a.fleeNade && C.hostile(n.src, a) && Math.hypot(a.x - n.x, a.z - n.z) < 6) a.fleeNade(n);
      if (n.t <= 0 && n.id !== undefined) { if (n.t < -3) dropNade(i); } // online: the server says when it goes off
      else if (n.t <= 0) { dropNade(i); if (n.kind === 'frag') C.explode(n.x, n.y + 0.1, n.z, BLAST.frag.r, BLAST.frag.dmg, n.src, C.LETHAL.frag, BLAST.frag.scale); else C.flash(n.x, n.y + 0.2, n.z, n.src); }
    }
  };
  C.flash = (x, y, z, src) => {
    G.fx.flashbang(x, y, z); G.audio.play('bang', { x, y, z, vol: 1.4, ref: 8, wet: 0.6, max: 120 }); const W = G.level.world;
    for (const a of G.actors) { if (!a.alive) continue; const e = a.isPlayer ? a.eye() : { x: a.x, y: a.y + G.NET.eyeOf(a, 1.6), z: a.z }, d = Math.hypot(e.x - x, e.y - y, e.z - z); if (d > 17 || !W.clear(x, y, z, e.x, e.y, e.z, SEE)) continue; const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw), dot = ((x - e.x) * fx + (z - e.z) * fz) / Math.max(d, 0.1), s = (1 - d / 19) * (dot > 0.2 ? 1 : 0.42); if (a.isPlayer) a.flashed(s); else if (C.hostile(src, a) || G.match.cfg.ffa) { a.blind = Math.max(a.blind || 0, s * 4); if (src.isPlayer) G.hud.hitmarker('hit'); } }
  };

  /* ---------- weapons on the ground ---------- */
  C.drops = [];
  C.drop = (id, x, y, z, mag, reserve, net) => { if (id === 'pistol' || G.match.cfg.one || (G.net.on && net === undefined)) return; // online, dropped guns come from the server
    const m = G.worldGun(id), g = G.level.world.ground(x, z, 0.1, y + 0.8); m.position.set(x, y + 0.9, z); m.rotation.set(G.rand(-0.4, 0.4), G.rand(6.28), Math.PI / 2 * 0.96); G.view.scene.add(m); C.drops.push({ id, x, y: g + 0.035, z, m, vy: 0, t: 26, mag, reserve, land: false, net }); if (C.drops.length > 14) removeDrop(0); };
  const removeDrop = (i) => { G.view.scene.remove(C.drops[i].m); C.drops.splice(i, 1); }; C.removeDrop = removeDrop;
  const updateDrops = (dt) => { for (let i = C.drops.length - 1; i >= 0; i--) { const d = C.drops[i]; if (d.loot) { G.loot.update(d, dt); continue; } d.t -= dt; if (!d.land) { d.vy -= 11 * dt; d.m.position.y += d.vy * dt; d.m.rotation.x *= 0.94; if (d.m.position.y <= d.y) { d.m.position.y = d.y; d.m.rotation.x = 0; d.land = true; G.audio.play('equip', { x: d.x, y: d.y, z: d.z, vol: 0.5 }); } } if (d.t <= 0) removeDrop(i); } };

  /* ---------- killstreaks ---------- */
  const KS = (C.streaks = G.STREAKS);
  C.AIR = { name: 'AIRSTRIKE', short: 'AIRSTRIKE' }; C.HELO = G.HELO;
  const air = { uav: {}, jets: [], bombs: [], helo: null, falls: [], parts: [], fires: [] };
  C.setUav = (team, until) => { air.uav[team] = until; };
  C.uavFor = (team) => (air.uav[team] || 0) > G.time;
  C.callUav = (team, src) => { air.uav[team] = G.time + 25; const mine = team === G.player.team; G.hud.banner(mine ? 'UAV ONLINE' : 'ENEMY UAV OVERHEAD', mine ? 'Enemy positions revealed' : 'Your position is exposed', mine ? 'good' : 'bad'); G.audio.say(mine ? 'UAV is online.' : 'Enemy UAV overhead.', 'uav' + mine); if (!mine) for (const a of G.actors) if (a.team === team && a.hear) for (const e of G.actors) if (e.alive && C.hostile(a, e)) a.hear(e, e.x, e.y, e.z, 30); };
  let jetModel, heloModel;
  const mk = (list) => { const m = new T.Mesh(T.mergeGeometries(list.map(([g, c, p, r]) => { if (r) g.rotateX(r[0]).rotateY(r[1]).rotateZ(r[2]); g.translate(...p); return G.paintGeo(g, c); })), G.makeMat('dyn', 'metal', { metal: 0.35, rough: 0.7, bump: 0.2 })); m.castShadow = false; return m; };
  const wing = (pts, th) => { const g = new T.ExtrudeGeometry(new T.Shape(pts.map((p) => new T.Vector2(p[0], p[1]))), { depth: th, bevelEnabled: false }); g.rotateX(Math.PI / 2); return g; };
  const buildJet = () => mk([[new T.CylinderGeometry(0.75, 0.6, 9, 12), 0x767d82, [0, 0, 0.5], [Math.PI / 2, 0, 0]], [new T.ConeGeometry(0.75, 3.4, 12), 0x6a7176, [0, 0, -5.6], [-Math.PI / 2, 0, 0]], [new T.SphereGeometry(0.62, 12, 8).scale(1, 0.9, 2.4), 0x1c2830, [0, 0.55, -3.2]], [wing([[0.4, -1.4], [6.2, 2.6], [6.2, 3.8], [0.4, 3.4]], 0.12), 0x6f767b, [0, 0, 0]], [wing([[-0.4, -1.4], [-0.4, 3.4], [-6.2, 3.8], [-6.2, 2.6]], 0.12), 0x6f767b, [0, 0, 0]], [wing([[0.4, 3.8], [2.8, 5.2], [2.8, 5.9], [0.4, 5.4]], 0.1), 0x656c71, [0, 0, 0]], [wing([[-0.4, 3.8], [-0.4, 5.4], [-2.8, 5.9], [-2.8, 5.2]], 0.1), 0x656c71, [0, 0, 0]], [new T.BoxGeometry(0.1, 2, 1.6), 0x656c71, [0.55, 1.2, 4.2]], [new T.BoxGeometry(0.1, 2, 1.6), 0x656c71, [-0.55, 1.2, 4.2]]]);
  const buildHelo = () => { const g = new T.Group(), OD = 0x4a4f3c, DK = 0x24282a; const b = mk([[new T.SphereGeometry(1, 18, 12).scale(1.05, 1.05, 2.5), OD, [0, 0, 0]], [new T.SphereGeometry(0.9, 14, 10).scale(0.95, 0.85, 1.4), 0x16222a, [0, 0.22, -1.35]], [new T.CylinderGeometry(0.2, 0.52, 5.4, 10), OD, [0, 0.35, 4.4], [Math.PI / 2, 0, 0]], [new T.BoxGeometry(0.12, 1.7, 0.9), OD, [0, 1.0, 6.9]], [new T.BoxGeometry(2.0, 0.08, 0.6), OD, [0, 0.4, 6.2]], [new T.BoxGeometry(1.0, 0.6, 2.2), DK, [0, 1.15, 0.5]], [new T.CylinderGeometry(0.12, 0.12, 0.6, 8), DK, [0, 1.6, 0.4]], [new T.BoxGeometry(3.8, 0.1, 0.7), OD, [0, -0.2, 0.3]], [new T.CylinderGeometry(0.24, 0.24, 1.3, 10), DK, [1.6, -0.45, 0.2], [Math.PI / 2, 0, 0]], [new T.CylinderGeometry(0.24, 0.24, 1.3, 10), DK, [-1.6, -0.45, 0.2], [Math.PI / 2, 0, 0]], [new T.CylinderGeometry(0.05, 0.05, 1.2, 6), DK, [0, -1.05, -2.0], [Math.PI / 2, 0, 0]], [new T.BoxGeometry(0.08, 0.08, 3.4), DK, [0.85, -1.4, 0]], [new T.BoxGeometry(0.08, 0.08, 3.4), DK, [-0.85, -1.4, 0]]]); g.add(b); const r = mk([[new T.BoxGeometry(9.6, 0.05, 0.26), DK, [0, 0, 0]], [new T.BoxGeometry(0.26, 0.05, 9.6), DK, [0, 0, 0]]]); r.position.set(0, 1.92, 0.4); g.add(r); const t = mk([[new T.BoxGeometry(0.05, 1.7, 0.14), DK, [0, 0, 0]]]); t.position.set(0.18, 1.3, 7.1); g.add(t); g.userData = { r, t }; return g; };
  C.callAirstrike = (src, tx, tz, course) => { // course: flight direction chosen by the server online
    const foe = src !== G.player && C.hostile(src, G.player); G.hud.banner(foe ? 'ENEMY AIRSTRIKE' : 'AIRSTRIKE INBOUND', foe ? 'Take cover' : 'Danger close', foe ? 'bad' : 'good'); G.audio.say(foe ? 'Enemy airstrike inbound. Take cover.' : 'Airstrike inbound. Keep your heads down.', 'air'); const a = Math.random() < 0.5 ? 0 : Math.PI, dx = course ? course[0] : Math.cos(a + G.rand(-0.35, 0.35)), dz = course ? course[1] : Math.sin(a + G.rand(-0.35, 0.35)), l = Math.hypot(dx, dz);
    G.audio.play('jet', { delay: 1.2, vol: 1.1 }); for (let i = 0; i < 2; i++) { const m = jetModel ? jetModel.clone() : (jetModel = buildJet()).clone(); G.view.scene.add(m); air.jets.push({ m, x: tx - (dx / l) * 330 - dz * i * 14, z: tz - (dz / l) * 330 + dx * i * 14, y: 46 + i * 4, dx: dx / l, dz: dz / l, t: 0, tx: tx - dz * (i ? 3 : -3), tz: tz + dx * (i ? 3 : -3), dropped: 0, src }); }
  };
  // --- the helicopter: what everybody sees of it. The numbers are in rules.js (G.HELICOPTER), the model is in vehicles.js.
  const HE = G.HELICOPTER, POSE = {}; C.helo = () => air.helo; C.falling = () => air.falls; const newHelo = () => { const m = G.makeHelo() || heloModel || (heloModel = buildHelo()); G.view.scene.add(m); return m; };
  const heloSparks = (x, y, z, dx, dy, dz, loud) => { const g = G.fx.glow; for (let i = 0; i < 5; i++) g.emit({ x, y, z, vx: G.rand(-4, 4) - dx * 5, vy: G.rand(-3, 3) - dy * 5, vz: G.rand(-4, 4) - dz * 5, life: G.rand(0.12, 0.35), size: 0.035, stretch: 0.3, cell: 9, r: 9, g: 5.5, b: 2, grav: 12 }); g.emit({ x, y, z, life: 0.07, size: 0.5, size1: 0.9, cell: 8, r: 7, g: 4.5, b: 2 }); if (loud || Math.random() < 0.4) G.audio.play('imp_metal', { x, y, z, vol: 0.9, ref: 7, max: 130, rate: G.rand(0.75, 0.95) }); };
  // Smoke and flames out of its engines, more of them the worse it is. at: a place in its own space, in metres
  const spot = new T.Vector3(), heloAt = (h, x, y, z) => { spot.set(x, y, z).applyQuaternion(h.m.quaternion).add(h.m.position); return spot; };
  const heloSmoke = (h, dt, v) => {
    if (v >= HE.SMOKES_BELOW) return; const bad = v < HE.BURNS_BELOW, l = G.fx.lum(h.x, h.y, h.z), k = G.view.preset ? Math.max(0.5, G.view.preset.PARTICLES) : 1; h.puff = (h.puff || 0) + dt * (bad ? 34 : 18) * k;
    while (h.puff > 1) { h.puff--; const s = Math.random() < 0.5 ? -1 : 1, p = heloAt(h, s * 0.95, 1.4, 1.9), c = l * (bad ? G.rand(0.05, 0.14) : G.rand(0.3, 0.42)); G.fx.smoke.emit({ x: p.x, y: p.y, z: p.z, vx: (h.vx || 0) * 0.35 + G.rand(-0.5, 0.5), vy: G.rand(0.1, 1), vz: (h.vz || 0) * 0.35 + G.rand(-0.5, 0.5), life: G.rand(1.4, 2.6), size: 0.45, size1: G.rand(2, 3.2) * (bad ? 1.35 : 1), cell: G.randInt(4), r: c, g: c, b: c, a: bad ? 0.6 : 0.36, drag: 0.8, spin: G.rand(-0.8, 0.8) }); if (bad) G.fx.glow.emit({ x: p.x + G.rand(-0.2, 0.2), y: p.y, z: p.z + G.rand(-0.2, 0.2), vx: h.vx || 0, vy: G.rand(0.3, 1.6), vz: h.vz || 0, life: G.rand(0.15, 0.4), size: 0.8, size1: 0.25, cell: 4 + G.randInt(2), r: 5, g: 2.2, b: 0.6, a: 0.85, cool: 0.7, spin: G.rand(-3, 3) }); }
  };
  // Turns the rotors, aims the gun, blinks the lights. spin: 1 = full speed
  const heloLook = (h, dt, spin = 1) => {
    const u = h.m.userData; u.r.rotation.y += dt * 38 * spin; u.t.rotation.x += dt * 50 * spin; if (!u.gun) return; u.look(G.level.dark, spin);
    if (h.aim) { heloAim.set(h.aim[0], h.aim[1], h.aim[2]).applyQuaternion(heloTurn.copy(h.m.quaternion).invert()); const y = Math.atan2(-heloAim.x, -heloAim.z), p = Math.asin(G.clamp(heloAim.y, -1, 1)); u.gun.rotation.y = G.damp(u.gun.rotation.y, G.clamp(y, -1.4, 1.4), 9, dt); u.gun.rotation.x = G.damp(u.gun.rotation.x, G.clamp(p, -1.1, 0.1), 9, dt); }
    const t = G.time, dark = G.level.dark ? 1.5 : 1; for (const [x, y, z, r, g, b, s, k, o] of HELO_LIGHTS) { if (k && (t * k + (o || 0)) % 1 > 0.16) continue; const p = heloAt(h, x, y, z); G.fx.glow.emit({ x: p.x, y: p.y, z: p.z, life: Math.max(0.03, dt * 2.2), size: s * dark, cell: 8, r, g, b, a: 0.9 }); }
  };
  const heloAim = new T.Vector3(), heloTurn = new T.Quaternion(), HELO_LIGHTS = [/* x, y, z, red, green, blue, size, flashes per second (0 = always on), later by */ [-2.52, -0.08, 0.02, 5, 0.25, 0.2, 0.22, 0], [2.52, -0.08, 0.02, 0.2, 3.6, 0.9, 0.22, 0], [0, 2.22, 8.12, 3, 3, 3.2, 0.2, 0], [0, 1.95, 1.1, 10, 0.4, 0.3, 0.55, 0.9], [0, -1.24, 0.9, 10, 0.4, 0.3, 0.5, 0.9, 0.5], [0, 2.25, 7.9, 8, 8, 9, 0.5, 1.6, 0.25], [0, -1.18, -3.55, 6, 5.4, 4.2, 0.4, 0]];
  const quietHelo = () => { for (const b of C.bullets) if (b.w === C.HELO) gone(b); C.bullets = C.bullets.filter((b) => !b.over); }; // the bullets of its gun that are still on the way
  C.heloShot = (left) => { const h = air.helo; if (h) { h.hp = left; h.seen = G.time + 4; } }; // you have hit it: show how much is left
  C.hurtHelo = (amt, src, w) => { const h = air.helo; if (G.net.on || !h || G.match.over || !C.hostile(src, h.src)) return; h.hp = Math.max(0, h.hp - amt); if (src.isPlayer) { h.seen = G.time + 4; G.hud.hitmarker(h.hp > 0 ? 'hit' : 'kill'); G.audio.play(h.hp > 0 ? 'hit' : 'kill', { vol: 0.5 }); } if (h.hp <= 0) C.downHelo(G.heloFall(h, (x, y, z) => { const r = G.level.world.ray(x, y, z, 0, -1, 0, y + 1, G.MASK.SHOT); return r ? r.y : 0; }), h.src, src, w); };
  // It has been shot down. f: how it falls (G.heloFall), own: who called it in, by: who shot it down with w. No kill and no streak: this only tells people about it.
  C.downHelo = (f, own, by, w = {}) => {
    const h = air.helo || { m: newHelo(), snd: null, hp: 0 }; air.helo = null; quietHelo(); Object.assign(h, { f, fell: 0, hp: 0, aim: null }); air.falls.push(h); if (h.snd && h.snd.rate) h.snd.rate(0.92); G.fx.explosion(f.p[0], f.p[1] + 0.9, f.p[2] + 0.5, 0.9, true); G.audio.play('boom', { x: f.p[0], y: f.p[1], z: f.p[2], vol: 1.1, ref: 9, wet: 0.5, max: 220, rate: 1.2 }); G.audio.play('helofall', { x: f.p[0], y: f.p[1], z: f.p[2], vol: 1, ref: 12, max: 260, exact: true });
    const P = G.player, foe = !own || C.hostile(own, P), me = by && by.isPlayer, name = own && own.isPlayer ? 'Your helicopter' : (own ? own.name + '’s' : 'Enemy') + ' helicopter'; G.hud.feed(by, { name, team: own ? own.team : -1, isPlayer: !!own && own.isPlayer }, w, false, false);
    G.hud.banner(me ? 'HELICOPTER SHOT DOWN' : foe ? 'ENEMY HELICOPTER DOWN' : 'HELICOPTER LOST', me ? 'You brought it down' : by ? 'Shot down by ' + by.name : '', foe ? 'good' : 'bad'); G.audio.say(foe ? 'Enemy helicopter destroyed.' : 'Our helicopter is down.', 'helo');
  };
  const crash = (h) => { // it hits the ground: fire, noise and torn metal, but nobody is hurt
    const [x, y, z] = h.f.g, e = G.player && G.player.eye(); G.fx.explosion(x, y - 0.5, z, 2); G.fx.explosion(x + 1.2, y + 0.6, z - 0.9, 1.2, true); G.audio.play('boom', { x, y, z, vol: 2.2, ref: 11, wet: 0.7, max: 260, rate: 0.85 }); G.audio.play('imp_metal', { x, y, z, vol: 1.6, ref: 10, max: 200, rate: 0.45 }); if (e) { const d = Math.hypot(x - e.x, y - e.y, z - e.z); if (d > 24) G.audio.play('boomfar', { x, y, z, vol: 1.4, ref: 16, max: 320 }); G.player.shake(G.clamp(1.7 * (1 - d / 32), 0, 1.4)); }
    G.view.scene.remove(h.m); h.snd && h.snd.stop(); air.fires.push({ x, y: y - 0.7, z, t: 0, puff: 0 });
    for (const p of h.m.userData.wreck ? h.m.userData.wreck() : []) { const a = Math.random() * 6.283, v = p.far ? G.rand(4, 10) : G.rand(1, 3); G.view.scene.add(p.m); air.parts.push({ ...p, x: x + Math.cos(a) * 0.8, y: y + G.rand(0.3, 1.4), z: z + Math.sin(a) * 0.8, vx: Math.cos(a) * v, vy: G.rand(4, 10), vz: Math.sin(a) * v, sx: G.rand(-7, 7), sy: G.rand(-6, 6), t: 0, rest: false }); }
  };
  const stepWrecks = (dt) => {
    for (let i = air.falls.length - 1; i >= 0; i--) { const h = air.falls[i], x = h.x, z = h.z; h.fell += dt; const p = G.heloAt(h.f, h.fell, POSE); h.vx = x === undefined ? 0 : (p.x - x) / Math.max(dt, 1e-3); h.vz = z === undefined ? 0 : (p.z - z) / Math.max(dt, 1e-3); h.x = p.x; h.y = p.y; h.z = p.z; h.m.position.set(p.x, p.y, p.z); h.m.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ'); heloLook(h, dt, 0.75 - 0.4 * Math.min(1, h.fell / HE.FALLS_FOR)); heloSmoke(h, dt * 2.2, 0); if (h.snd) { h.snd.pos(p.x, p.y, p.z); h.snd.rate && h.snd.rate(0.85 - 0.12 * h.fell + Math.sin(h.fell * 11) * 0.07); } if (h.fell >= HE.FALLS_FOR) { air.falls.splice(i, 1); crash(h); } }
    for (let i = air.fires.length - 1; i >= 0; i--) { const f = air.fires[i], k = 1 - f.t / 9; f.t += dt; if (k <= 0) { air.fires.splice(i, 1); continue; } f.puff += dt * 26 * (0.4 + 0.6 * k) * (G.view.preset ? Math.max(0.5, G.view.preset.PARTICLES) : 1); const l = G.fx.lum(f.x, f.y + 1, f.z); while (f.puff > 1) { f.puff--; const c = l * G.rand(0.05, 0.16), a = Math.random() * 6.283, r = Math.random() * 1.3; G.fx.smoke.emit({ x: f.x + Math.cos(a) * r, y: f.y + 0.4, z: f.z + Math.sin(a) * r, vx: G.rand(-0.3, 0.6), vy: G.rand(1.8, 3.4), vz: G.rand(-0.3, 0.3), life: G.rand(2.4, 4.4), size: 0.7, size1: G.rand(2.6, 4.6), cell: G.randInt(4), r: c, g: c, b: c, a: 0.62 * Math.min(1, k * 2), drag: 0.25, spin: G.rand(-0.6, 0.6) }); G.fx.glow.emit({ x: f.x + Math.cos(a) * r, y: f.y + 0.3, z: f.z + Math.sin(a) * r, vy: G.rand(0.8, 2.4), life: G.rand(0.25, 0.6), size: 0.9 * k + 0.2, size1: 0.2, cell: 4 + G.randInt(2), r: 4.6, g: 2, b: 0.5, a: 0.8, cool: 0.7, spin: G.rand(-2, 2) }); } if (Math.random() < dt * 9) G.fx.light(f.x, f.y + 1.2, f.z, 0xff8a3a, 34 * k, 0.18, 12); }
    for (let i = air.parts.length - 1; i >= 0; i--) { const p = air.parts[i]; p.t += dt; if (p.t > 16) { G.view.scene.remove(p.m); air.parts.splice(i, 1); continue; } if (!p.rest) { p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.m.rotation.x += p.sx * dt; p.m.rotation.y += p.sy * dt; const g = G.level.world.ground(p.x, p.z, 0.05, p.y + 0.6) + p.h; if (p.y < g) { p.y = g; if (p.vy < -2.5) { p.vy *= -0.3; p.vx *= 0.5; p.vz *= 0.5; p.sx *= 0.4; p.sy *= 0.4; } else p.rest = true; } } else { p.m.rotation.x = G.damp(p.m.rotation.x, p.lie, 7, dt); p.m.rotation.z = G.damp(p.m.rotation.z, 0, 7, dt); if (p.t > 14) p.y -= dt * 0.5; } p.m.position.set(p.x, p.y, p.z); }
  };
  C.callHelo = (src) => { if (air.helo) return false; G.hud.banner('ATTACK HELO INBOUND', 'Friendly gunship on station', 'good'); G.audio.say('Attack helicopter is on station.', 'helo'); const m = newHelo(); air.helo = { m, src, hp: HE.HEALTH, seen: 0, vx: 0, vz: 0, pitch: 0, t: 0, x: -110, y: 34, z: -70, a: 2.4, yaw: 0, fire: 0, burst: 0, tgt: null, snd: G.audio.loop('rotor', 0.9) }; return true; };
  // Online helicopter: the server flies it and fires its gun, this only shows it. s = [x, y, z, yaw, pitch, health, who called it in] or null when it has left.
  C.netHelo = (src, s) => {
    let h = air.helo; if (!s) { if (h) { G.view.scene.remove(h.m); h.snd && h.snd.stop(); air.helo = null; } return; }
    if (!h) { const m = newHelo(); h = air.helo = { m, src, hp: s[5], seen: 0, vx: 0, vz: 0, pitch: s[4], net: true, t: 0, x: s[0], y: s[1], z: s[2], yaw: s[3], snd: G.audio.loop('rotor', 0.9) }; } h.to = s; h.hp = s[5]; if (src) h.src = src;
  };
  const showHelo = (h, dt) => { const [x, y, z, yaw] = h.to, ox = h.x, oz = h.z; h.t += dt; h.x = G.damp(h.x, x, 7, dt); h.y = G.damp(h.y, y, 7, dt); h.z = G.damp(h.z, z, 7, dt); h.yaw += G.wrapPi(yaw - h.yaw) * (1 - Math.exp(-7 * dt)); h.vx = (h.x - ox) / Math.max(dt, 1e-3); h.vz = (h.z - oz) / Math.max(dt, 1e-3); h.pitch = G.damp(h.pitch, h.to[4], 7, dt); showIt(h, dt); };
  const showIt = (h, dt) => { const v = h.hp / HE.HEALTH; h.m.position.set(h.x, h.y, h.z); h.m.rotation.set(h.pitch, h.yaw, Math.sin(h.t * 0.9) * 0.05, 'YXZ'); heloLook(h, dt); heloSmoke(h, dt, v); if (h.snd) { h.snd.pos(h.x, h.y, h.z); if (h.snd.rate) h.snd.rate(v < HE.BURNS_BELOW ? 0.93 + Math.sin(h.t * 9) * 0.05 : 1); } };
  const updateAir = (dt) => {
    for (let i = air.jets.length - 1; i >= 0; i--) { const j = air.jets[i]; j.t += dt; if (j.t < 0.9) { j.m.visible = false; continue; } j.m.visible = true; j.x += j.dx * 135 * dt; j.z += j.dz * 135 * dt; j.m.position.set(j.x, j.y, j.z); j.m.rotation.set(0, Math.atan2(-j.dx, -j.dz), Math.sin(j.t) * 0.06); const along = (j.tx - j.x) * j.dx + (j.tz - j.z) * j.dz; const lead = 135 * 1.28; if (j.dropped < 5 && along < lead + 12 - j.dropped * 6) { j.dropped++; air.bombs.push({ x: j.x, y: j.y - 1, z: j.z, vx: j.dx * 135, vz: j.dz * 135, t: 1.28, y0: j.y - 1, src: j.src }); } if (j.t > 7) { G.view.scene.remove(j.m); air.jets.splice(i, 1); } }
    for (let i = air.bombs.length - 1; i >= 0; i--) { const b = air.bombs[i]; b.t -= dt; b.vy = (b.vy || 0) + 56 * dt; const nx = b.x + b.vx * dt, ny = b.y - b.vy * dt, nz = b.z + b.vz * dt, d = [nx - b.x, ny - b.y, nz - b.z], l = Math.hypot(...d) || 1, h = G.level.world.ray(b.x, b.y, b.z, d[0] / l, d[1] / l, d[2] / l, l, SEE); if (h || b.t < -0.6) { const p = h ? [h.x + h.nx * 0.3, h.y + h.ny * 0.3, h.z + h.nz * 0.3] : [nx, 0.2, nz]; air.bombs.splice(i, 1); if (!G.net.on && Math.abs(p[0]) < 60 && Math.abs(p[2]) < 46) C.explode(p[0], p[1], p[2], BLAST.air.r, BLAST.air.dmg, b.src, C.AIR, BLAST.air.scale); continue; } b.x = nx; b.y = ny; b.z = nz; G.fx.smokeTrail(b.x, b.y, b.z, 1, 0.4); }
    stepWrecks(dt); const h = air.helo; if (h && h.net) showHelo(h, dt); else if (h) {
      h.t += dt; const leave = h.t > HE.STAYS || G.match.over; h.a += dt * 0.17; const tx = leave ? 160 : Math.cos(h.a) * 34, tz = leave ? -120 : Math.sin(h.a) * 25, k = leave ? 0.35 : 0.8; const vx = (tx - h.x) * k, vz = (tz - h.z) * k, sp = Math.hypot(vx, vz), m = Math.min(1, 20 / (sp || 1)); h.vx = vx * m; h.vz = vz * m; h.pitch = G.heloPitch(sp * m); h.x += vx * m * dt; h.z += vz * m * dt; h.y = G.damp(h.y, leave ? 45 : 21 + Math.sin(h.t * 0.5) * 1.4, 0.6, dt);
      if (!h.tgt || !h.tgt.alive || h.t > (h.re || 0)) { h.re = h.t + 1.2; let bd = 1e9; h.tgt = null; for (const a of G.actors) if (a.alive && C.hostile(h.src, a)) { const d = Math.hypot(a.x - h.x, a.z - h.z); if (d < bd && d < 60 && G.level.world.clear(h.x, h.y - 1.4, h.z, a.x, a.y + G.NET.low(a, 1.4), a.z, SEE) && !C.hidden(h.x, h.y - 1.4, h.z, a.x, a.y + G.NET.low(a, 1.4), a.z)) { bd = d; h.tgt = a; } } }
      const t = h.tgt && !leave ? h.tgt : null, want = t ? Math.atan2(-(t.x - h.x), -(t.z - h.z)) : Math.atan2(-vx, -vz); h.yaw += G.wrapPi(want - h.yaw) * Math.min(1, dt * 2.2); showIt(h, dt);
      h.fire -= dt; if (t && h.fire <= 0 && h.t > 5) { h.burst = h.burst > 0 ? h.burst - 1 : 13; h.fire = h.burst ? 0.075 : 1.3; if (h.burst) { const ox = h.x - Math.sin(h.yaw) * HE.GUN[0], oy = h.y - HE.GUN[1], oz = h.z - Math.cos(h.yaw) * HE.GUN[0], far = Math.hypot(t.x - ox, t.y - oy, t.z - oz), ft = G.flightTime(C.HELO, far), dx = t.x + (t.vx || 0) * ft + G.gauss() * 1.5 - ox, dy = t.y + G.NET.low(t, 0.9) + G.holdOver(C.HELO, far) + G.gauss() * 0.6 - oy, dz = t.z + (t.vz || 0) * ft + G.gauss() * 1.5 - oz, l = Math.hypot(dx, dy, dz); h.aim = [dx / l, dy / l, dz / l]; C.fly(h.src, ox, oy, oz, dx / l, dy / l, dz / l, C.HELO, { quiet: true, from: [ox, oy, oz] }); G.fx.muzzle(ox, oy, oz, dx / l, dy / l, dz / l, 2); G.audio.play('shot_lmg', { x: ox, y: oy, z: oz, vol: 0.9, ref: 9, wet: 0.4, rate: 0.8, max: 160 }); } }
      if (leave && h.x > 120) { G.view.scene.remove(h.m); h.snd && h.snd.stop(); air.helo = null; }
    }
  };
  C.update = (dt) => { C.stepBullets(dt); updateNades(dt); updateBarrels(dt); updateDrops(dt); updateAir(dt); stepClouds(dt); };
  C.reset = () => { C.mendExts(); G.zeds.clear(); for (const b of C.bullets) gone(b); C.bullets.length = 0; claims.clear(); for (const n of C.nades) G.view.scene.remove(n.m); C.nades.length = 0; while (C.drops.length) removeDrop(0); for (const j of air.jets) G.view.scene.remove(j.m); air.jets.length = air.bombs.length = 0; if (air.helo) { G.view.scene.remove(air.helo.m); air.helo.snd && air.helo.snd.stop(); air.helo = null; } for (const h of air.falls) { G.view.scene.remove(h.m); h.snd && h.snd.stop(); } for (const p of air.parts) G.view.scene.remove(p.m); air.falls.length = air.parts.length = air.fires.length = 0; air.uav = {}; };
  C.streakOrder = Object.keys(KS);
})();
