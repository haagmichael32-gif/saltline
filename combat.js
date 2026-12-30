// combat.js - bullets, damage, explosions, thrown grenades, dropped weapons and killstreaks.
(function () {
  const G = globalThis.G, T = globalThis.THREE, C = (G.combat = {});
  const SHOT = G.MASK.SHOT, SEE = G.MASK.SEE;
  G.actors = []; G.time = 0;
  C.hostile = (a, b) => a !== b && a.team !== b.team;

  /* ---------- bullets ---------- */
  const THIN = G.THIN, BLAST = G.BLAST; C.falloff = G.falloff;
  // A bullet is a real thing that needs time to get somewhere: C.fly sends it off, C.stepBullets moves all of them once per frame. Its whole path is known from the start (ballistics.js).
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
      for (const a of G.actors) { if (!a.alive || a === src || !C.hostile(src, a) || b.met.includes(a)) continue; const cx = a.x - x, cy = a.y + 0.9 - y, cz = a.z - z, t = cx * dx + cy * dy + cz * dz; if (t < -1 || t > best + 1.5) continue; const px = cx - dx * t, py = cy - dy * t, pz = cz - dz * t; if (px * px + py * py + pz * pz > (a.wide || 1.9)) continue; const r = a.hitTest(x, y, z, dx, dy, dz, best); if (r) { best = r.t; who = a; bp = r.part; } }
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
  const land = (b, L) => {
    const { k, h } = L.end, { w, src } = b, ref = h.col && h.col.ref, mat = h.mat, quiet = b.o.quiet, { dx, dy, dz } = L; b.end = [h.x, h.y, h.z]; if (h.col && !h.col.on) return; // it has gone in the meantime: a broken window, an opened door
    if (w.energy) G.energy.hit(h, w); else if (!quiet || Math.random() < 0.5) G.fx.impact(h, dx, dy, dz, w.pellets ? 0.7 : 1); if (G.range && src.isPlayer) G.range.landed(b, L);
    if (!quiet) { const metal = mat === 'metal' || mat === 'contain' || mat === 'corr' || mat === 'grate'; G.audio.play(metal ? 'imp_metal' : mat === 'wood' ? 'imp_wood' : 'imp_concrete', { x: h.x, y: h.y, z: h.z, vol: metal ? 0.34 : 0.45, max: 40 }); if (metal && Math.random() < 0.22) G.audio.play('rico', { x: h.x, y: h.y, z: h.z, vol: 0.3, max: 45 }); }
    if (k === 'glass') { if (G.level.breakGlass(ref)) { G.fx.glassBreak(ref, dx, dy, dz); G.audio.play('glass', { x: h.x, y: h.y, z: h.z, vol: 0.8 }); } }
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
    if (src && !src.isPlayer && t.isPlayer) amt *= G.match.diff.dmg * ((src.diff && src.diff.wdmg) || 1); else if (src && !src.isPlayer && !t.isPlayer) amt *= 0.45;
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
    for (const a of [...G.actors]) { if (!a.alive || (a !== src && src && !C.hostile(src, a))) continue; const cy = a.y + 0.9, d = Math.hypot(a.x - x, cy - y, a.z - z); if (d > radius) continue; if (!W.clear(x, y + 0.25, z, a.x, a.y + 1.3, a.z, SEE) && !W.clear(x, y + 0.25, z, a.x, a.y + 0.5, a.z, SEE)) continue; const k = 1 - Math.pow(d / radius, 1.6), l = Math.max(d, 0.3); C.damage(a, dmg * k * (a === src ? 0.75 : 1), src || a, { w, air, part: 'blast', dx: (a.x - x) / l, dy: 0.35, dz: (a.z - z) / l, x: a.x, y: cy, z: a.z, blast: true, dist: src ? Math.hypot(src.x - a.x, src.z - a.z) : 0 }); }
    if (!G.net.on) for (const b of G.level.barrels) if (!b.dead) { const d = Math.hypot(b.x - x, b.y + 0.4 - y, b.z - z); if (d < radius * 0.8 && d > 0.01) { b.hp = 0; if (b.fuse < 0) { b.fuse = 0.12 + d * 0.05; b.src = src; b.air = air; } } }
    for (const g of G.level.glass) if (!g.broken && Math.hypot(g.x - x, g.y - y, g.z - z) < radius * 1.1) { G.level.breakGlass(g); const l = Math.hypot(g.x - x, g.z - z) || 1; G.fx.glassBreak(g, (g.x - x) / l, 0, (g.z - z) / l); G.audio.play('glass', { x: g.x, y: g.y, z: g.z, vol: 0.6 }); }
    if (G.bots) for (const c of G.bots.corpses) c.model.push(x, y, z, 7 * scale, radius * 1.1);
  };
  C.BARREL = { name: 'EXPLOSIVE BARREL', short: 'BARREL' };
  C.hurtBarrel = (b, d, src, air) => { if (b.dead || G.net.on) return; b.hp -= d; if (b.hp <= 0 && b.fuse < 0) { b.fuse = 0.05; b.src = src; b.air = !!air; } else if (b.hp < 40) b.burn = true; };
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
    for (const a of G.actors) { if (!a.alive) continue; const e = a.isPlayer ? a.eye() : { x: a.x, y: a.y + 1.6, z: a.z }, d = Math.hypot(e.x - x, e.y - y, e.z - z); if (d > 17 || !W.clear(x, y, z, e.x, e.y, e.z, SEE)) continue; const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw), dot = ((x - e.x) * fx + (z - e.z) * fz) / Math.max(d, 0.1), s = (1 - d / 19) * (dot > 0.2 ? 1 : 0.42); if (a.isPlayer) a.flashed(s); else if (C.hostile(src, a) || G.match.cfg.ffa) { a.blind = Math.max(a.blind || 0, s * 4); if (src.isPlayer) G.hud.hitmarker('hit'); } }
  };

  /* ---------- weapons on the ground ---------- */
  C.drops = [];
  C.drop = (id, x, y, z, mag, reserve, net) => { if (id === 'pistol' || (G.net.on && net === undefined)) return; // online, dropped guns come from the server
    const m = G.worldGun(id), g = G.level.world.ground(x, z, 0.1, y + 0.8); m.position.set(x, y + 0.9, z); m.rotation.set(G.rand(-0.4, 0.4), G.rand(6.28), Math.PI / 2 * 0.96); G.view.scene.add(m); C.drops.push({ id, x, y: g + 0.035, z, m, vy: 0, t: 26, mag, reserve, land: false, net }); if (C.drops.length > 14) removeDrop(0); };
  const removeDrop = (i) => { G.view.scene.remove(C.drops[i].m); C.drops.splice(i, 1); }; C.removeDrop = removeDrop;
  const updateDrops = (dt) => { for (let i = C.drops.length - 1; i >= 0; i--) { const d = C.drops[i]; if (d.loot) { G.loot.update(d, dt); continue; } d.t -= dt; if (!d.land) { d.vy -= 11 * dt; d.m.position.y += d.vy * dt; d.m.rotation.x *= 0.94; if (d.m.position.y <= d.y) { d.m.position.y = d.y; d.m.rotation.x = 0; d.land = true; G.audio.play('equip', { x: d.x, y: d.y, z: d.z, vol: 0.5 }); } } if (d.t <= 0) removeDrop(i); } };

  /* ---------- killstreaks ---------- */
  const KS = (C.streaks = G.STREAKS);
  C.AIR = { name: 'AIRSTRIKE', short: 'AIRSTRIKE' }; C.HELO = G.HELO;
  const air = { uav: {}, jets: [], bombs: [], helo: null };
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
  C.callHelo = (src) => { if (air.helo) return false; G.hud.banner('ATTACK HELO INBOUND', 'Friendly gunship on station', 'good'); G.audio.say('Attack helicopter is on station.', 'helo'); const m = heloModel || (heloModel = buildHelo()); G.view.scene.add(m); air.helo = { m, src, t: 0, x: -110, y: 34, z: -70, a: 2.4, yaw: 0, fire: 0, burst: 0, tgt: null, snd: G.audio.loop('rotor', 0.9) }; return true; };
  // Online helicopter: the server flies it and fires its gun, this only shows it. s = [x, y, z, yaw] or null when it has left.
  C.netHelo = (src, s) => {
    let h = air.helo; if (!s) { if (h) { G.view.scene.remove(h.m); h.snd && h.snd.stop(); air.helo = null; } return; }
    if (!h) { const m = heloModel || (heloModel = buildHelo()); G.view.scene.add(m); h = air.helo = { m, src, net: true, t: 0, x: s[0], y: s[1], z: s[2], yaw: s[3], snd: G.audio.loop('rotor', 0.9) }; } h.to = s;
  };
  const showHelo = (h, dt) => { const [x, y, z, yaw] = h.to, ox = h.x, oz = h.z; h.t += dt; h.x = G.damp(h.x, x, 7, dt); h.y = G.damp(h.y, y, 7, dt); h.z = G.damp(h.z, z, 7, dt); h.yaw += G.wrapPi(yaw - h.yaw) * (1 - Math.exp(-7 * dt)); const sp = Math.hypot(h.x - ox, h.z - oz) / Math.max(dt, 1e-3); h.m.position.set(h.x, h.y, h.z); h.m.rotation.set(0.1 + G.clamp(sp * 0.01, 0, 0.15), h.yaw, Math.sin(h.t * 0.9) * 0.05, 'YXZ'); h.m.userData.r.rotation.y += dt * 38; h.m.userData.t.rotation.x += dt * 50; if (h.snd) h.snd.pos(h.x, h.y, h.z); };
  const updateAir = (dt) => {
    for (let i = air.jets.length - 1; i >= 0; i--) { const j = air.jets[i]; j.t += dt; if (j.t < 0.9) { j.m.visible = false; continue; } j.m.visible = true; j.x += j.dx * 135 * dt; j.z += j.dz * 135 * dt; j.m.position.set(j.x, j.y, j.z); j.m.rotation.set(0, Math.atan2(-j.dx, -j.dz), Math.sin(j.t) * 0.06); const along = (j.tx - j.x) * j.dx + (j.tz - j.z) * j.dz; const lead = 135 * 1.28; if (j.dropped < 5 && along < lead + 12 - j.dropped * 6) { j.dropped++; air.bombs.push({ x: j.x, y: j.y - 1, z: j.z, vx: j.dx * 135, vz: j.dz * 135, t: 1.28, y0: j.y - 1, src: j.src }); } if (j.t > 7) { G.view.scene.remove(j.m); air.jets.splice(i, 1); } }
    for (let i = air.bombs.length - 1; i >= 0; i--) { const b = air.bombs[i]; b.t -= dt; b.vy = (b.vy || 0) + 56 * dt; const nx = b.x + b.vx * dt, ny = b.y - b.vy * dt, nz = b.z + b.vz * dt, d = [nx - b.x, ny - b.y, nz - b.z], l = Math.hypot(...d) || 1, h = G.level.world.ray(b.x, b.y, b.z, d[0] / l, d[1] / l, d[2] / l, l, SEE); if (h || b.t < -0.6) { const p = h ? [h.x + h.nx * 0.3, h.y + h.ny * 0.3, h.z + h.nz * 0.3] : [nx, 0.2, nz]; air.bombs.splice(i, 1); if (!G.net.on && Math.abs(p[0]) < 60 && Math.abs(p[2]) < 46) C.explode(p[0], p[1], p[2], BLAST.air.r, BLAST.air.dmg, b.src, C.AIR, BLAST.air.scale); continue; } b.x = nx; b.y = ny; b.z = nz; G.fx.smokeTrail(b.x, b.y, b.z, 1, 0.4); }
    const h = air.helo; if (h && h.net) showHelo(h, dt); else if (h) {
      h.t += dt; const leave = h.t > 38 || G.match.over; h.a += dt * 0.17; const tx = leave ? 160 : Math.cos(h.a) * 34, tz = leave ? -120 : Math.sin(h.a) * 25, k = leave ? 0.35 : 0.8; const vx = (tx - h.x) * k, vz = (tz - h.z) * k, sp = Math.hypot(vx, vz), m = Math.min(1, 20 / (sp || 1)); h.x += vx * m * dt; h.z += vz * m * dt; h.y = G.damp(h.y, leave ? 45 : 21 + Math.sin(h.t * 0.5) * 1.4, 0.6, dt);
      if (!h.tgt || !h.tgt.alive || h.t > (h.re || 0)) { h.re = h.t + 1.2; let bd = 1e9; h.tgt = null; for (const a of G.actors) if (a.alive && C.hostile(h.src, a)) { const d = Math.hypot(a.x - h.x, a.z - h.z); if (d < bd && d < 60 && G.level.world.clear(h.x, h.y - 1.4, h.z, a.x, a.y + 1.4, a.z, SEE)) { bd = d; h.tgt = a; } } }
      const t = h.tgt && !leave ? h.tgt : null, want = t ? Math.atan2(-(t.x - h.x), -(t.z - h.z)) : Math.atan2(-vx, -vz); h.yaw += G.wrapPi(want - h.yaw) * Math.min(1, dt * 2.2); h.m.position.set(h.x, h.y, h.z); h.m.rotation.set(0.1 + G.clamp(sp * 0.01, 0, 0.15), h.yaw, Math.sin(h.t * 0.9) * 0.05, 'YXZ'); h.m.userData.r.rotation.y += dt * 38; h.m.userData.t.rotation.x += dt * 50; if (h.snd) h.snd.pos(h.x, h.y, h.z);
      h.fire -= dt; if (t && h.fire <= 0 && h.t > 5) { h.burst = h.burst > 0 ? h.burst - 1 : 13; h.fire = h.burst ? 0.075 : 1.3; if (h.burst) { const ox = h.x - Math.sin(h.yaw) * 2.2, oy = h.y - 1.2, oz = h.z - Math.cos(h.yaw) * 2.2, far = Math.hypot(t.x - ox, t.y - oy, t.z - oz), ft = G.flightTime(C.HELO, far), dx = t.x + (t.vx || 0) * ft + G.gauss() * 1.5 - ox, dy = t.y + 0.9 + G.holdOver(C.HELO, far) + G.gauss() * 0.6 - oy, dz = t.z + (t.vz || 0) * ft + G.gauss() * 1.5 - oz, l = Math.hypot(dx, dy, dz); C.fly(h.src, ox, oy, oz, dx / l, dy / l, dz / l, C.HELO, { quiet: true, from: [ox, oy, oz] }); G.fx.muzzle(ox, oy, oz, dx / l, dy / l, dz / l, 2); G.audio.play('shot_lmg', { x: ox, y: oy, z: oz, vol: 0.9, ref: 9, wet: 0.4, rate: 0.8, max: 160 }); } }
      if (leave && h.x > 120) { G.view.scene.remove(h.m); h.snd && h.snd.stop(); air.helo = null; }
    }
  };
  C.update = (dt) => { C.stepBullets(dt); updateNades(dt); updateBarrels(dt); updateDrops(dt); updateAir(dt); };
  C.reset = () => { G.zeds.clear(); for (const b of C.bullets) gone(b); C.bullets.length = 0; claims.clear(); for (const n of C.nades) G.view.scene.remove(n.m); C.nades.length = 0; while (C.drops.length) removeDrop(0); for (const j of air.jets) G.view.scene.remove(j.m); air.jets.length = air.bombs.length = 0; if (air.helo) { G.view.scene.remove(air.helo.m); air.helo.snd && air.helo.snd.stop(); air.helo = null; } air.uav = {}; };
  C.streakOrder = Object.keys(KS);
})();
