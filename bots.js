// bots.js - AI soldiers: perception, target memory, squad roaming, cover use, burst fire, grenades.
(function () {
  const G = globalThis.G, C = G.combat;
  G.DIFF = {
    recruit: { name: 'RECRUIT', react: 0.85, err: 3.3, settle: 1.6, turn: 4.4, dmg: 0.5, head: 0.04, nade: 0.25, cover: 0.35, burst: 0.8, pause: 1.9 },
    regular: { name: 'REGULAR', react: 0.6, err: 2.4, settle: 1.15, turn: 6, dmg: 0.58, head: 0.1, nade: 0.5, cover: 0.55, burst: 1, pause: 1.25 },
    hardened: { name: 'HARDENED', react: 0.38, err: 1.6, settle: 0.8, turn: 8, dmg: 0.78, head: 0.18, nade: 0.8, cover: 0.7, burst: 1.1, pause: 0.95 },
    veteran: { name: 'VETERAN', react: 0.24, err: 1.05, settle: 0.5, turn: 11, dmg: 1, head: 0.28, nade: 1, cover: 0.8, burst: 1.25, pause: 0.75 },
  };
  const NAMES = ['Mercer', 'Okafor', 'Reyes', 'Lindqvist', 'Tanaka', 'Boone', 'Varga', 'Castell', 'Hollis', 'Dray', 'Novak', 'Ibarra', 'Quill', 'Sato', 'Brandt', 'Amari', 'Kessler', 'Rook', 'Volkov', 'Pike', 'Marlow', 'Zane', 'Orlov', 'Finch', 'Dusk', 'Harrow', 'Cinder', 'Wolfe', 'Slate', 'Torres'];
  const D3 = [0, 0, 0]; let budget = 0;
  const Bots = (G.bots = { list: [], corpses: [], free: [[], []] });
  const takeModel = (team, gun) => { const t = team === 0 && !G.match.cfg.ffa ? 0 : 1, m = Bots.free[t].pop(); if (m) { m.rag = null; m.root.visible = true; m.setGun(gun); m.j.crouch = m.j.sprint = m.j.reload = m.j.slide = 0; m.j.amb = -1; return m; } return new G.Soldier(t, gun); };
  Bots.takeModel = takeModel;
  Bots.addCorpse = (model, life = 14) => { Bots.corpses.push({ model, t: life }); if (Bots.corpses.length > 12) release(0); };
  const release = (i) => { const c = Bots.corpses[i]; c.model.root.visible = false; c.model.rag = null; Bots.free[c.model.team].push(c.model); Bots.corpses.splice(i, 1); };

  class Bot {
    constructor(name, team, diff) {
      this.name = name; this.team = team; this.diff = diff; this.isPlayer = false; this.kills = this.deaths = this.assists = this.score = this.streak = 0;
      this.r = 0.34; this.h = 1.78; this.step = 0.46; this.x = this.y = this.z = this.vx = this.vy = this.vz = 0; this.yaw = this.pitch = 0; this.alive = false; this.hp = 100; this.respawn = 0; this.bias = G.rand(0.3, 4); this.aw = new Map(); this.model = null; this.gunId = 'ar'; this.phase = Math.random(); this.stepD = 0;
    }
    spawn(p) {
      this.x = p.x; this.y = p.y; this.z = p.z; this.vx = this.vy = this.vz = 0; this.grounded = true; this.hp = this.maxHp || 100; this.alive = true; this.protect = G.time + 1; this.yaw = p.yaw === undefined ? Math.atan2(p.x, p.z) : p.yaw; this.pitch = 0; const r = Math.random(); this.gunId = this.forceGun || (r < 0.42 ? 'ar' : r < 0.68 ? 'smg' : r < 0.8 ? 'lmg' : r < 0.91 ? 'shotgun' : 'sniper'); this.w = G.WEAPONS[this.gunId]; this.mag = this.w.mag; this.model = takeModel(this.team, this.gunId);
      this.target = null; this.memory = null; this.aw.clear(); this.path = null; this.goal = null; this.state = 'roam'; this.think = Math.random() * 0.2; this.reloadT = 0; this.burst = 0; this.shotT = G.rand(0.2, 0.6); this.moveT = 0; this.mx = this.mz = 0; this.crouch = 0; this.stuck = 0; this.sx = p.x; this.sz = p.z; this.stT = 0; this.onTarget = 0; this.blind = 0; this.nadeT = G.time + G.rand(6, 20); this.nades = 1; this.coverT = 0; this.ex = G.gauss(); this.ey = G.gauss(); this.lookOff = 0; this.lookT = 0; this.damagers = null; this.stand = 0;
    }
    hitTest(x, y, z, dx, dy, dz, max) { return this.model.hit(x, y, z, dx, dy, dz, max); }
    onHurt(amt, src, info) { this.model.j.flinch = Math.min(1.4, 0.5 + amt / 60); this.onTarget = Math.max(0, this.onTarget - 0.25); if (src && src !== this && C.hostile(this, src)) { this.aw.set(src, Math.max(this.aw.get(src) || 0, 0.75)); this.memory = { a: src, x: src.x, y: src.y, z: src.z, t: G.time }; if (!this.target) this.alert = G.time + 2; if (this.hp < 55 && this.coverT < G.time && Math.random() < this.diff.cover) this.takeCover(src); } }
    onDeath(src, info) {
      this.respawn = G.time + G.match.respawnDelay; const m = this.model, part = info.blast ? 'blast' : info.part; m.startRagdoll(this.vx, 0, this.vz, { part, dx: info.dx || 0, dy: info.dy || 0, dz: info.dz || 0, blast: info.blast, force: info.blast ? 7.5 : info.w && info.w.pellets ? 5.5 : info.w && info.w.id === 'sniper' ? 6.5 : 3.4 }); Bots.addCorpse(m); this.model = null; C.drop(this.gunId, this.x + G.rand(-0.3, 0.3), this.y, this.z + G.rand(-0.3, 0.3), this.mag, this.w.mag); if (Math.random() < 0.65) setTimeout(() => { if (m.rag) { const p = m.rag.P.neck; G.fx.pool(p.x, G.level.world.ground(p.x, p.z, 0.05, p.y + 0.3), p.z); } }, 900);
    }
    hear(src, x, y, z, d) { if (this.target) return; const e = 1 + d * 0.12; if (!this.memory || G.time - this.memory.t > 1.2) { this.memory = { a: src, x: x + G.gauss() * e, y, z: z + G.gauss() * e, t: G.time - 0.5, heard: true }; if (d < 26) this.alert = G.time + 1.6; } }
    fleeNade(n) { if (this.fleeing > G.time) return; this.fleeing = G.time + 1.6; const l = Math.hypot(this.x - n.x, this.z - n.z) || 1, p = G.nav.nearest(this.x + (this.x - n.x) / l * 7, this.y, this.z + (this.z - n.z) / l * 7, 4); if (p >= 0) { const q = G.nav.at(p); this.setPath(q, true); this.state = 'flee'; this.stateT = G.time + 1.6; } }
    setPath(g, force) { if (!force && budget <= 0) return false; budget--; const p = G.nav.path(this, g, this.bias); this.path = p; this.pi = 1; this.goal = g; return !!p; }
    takeCover(from) { const c = G.nav.findCover(this.x, this.y, this.z, from.x, from.y + 1.5, from.z, 13); this.coverT = G.time + 5; if (c && this.setPath(c, true)) { this.state = 'cover'; this.stateT = G.time + G.rand(2.4, 4); this.inCover = false; this.coverHigh = c.high; return true; } return false; }
    canSee(e) { const W = G.level.world, y = this.y + 1.6 - this.crouch * 0.42; return W.clear(this.x, y, this.z, e.x, e.y + e.h - 0.2, e.z) || W.clear(this.x, y, this.z, e.x, e.y + e.h * 0.55, e.z); }

    sense(dt) {
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw); let best = null, bs = 1e9; if (this.blind > 0) { this.target = null; return; }
      for (const e of G.actors) {
        if (!e.alive || !C.hostile(this, e)) { this.aw.delete(e); continue; } const dx = e.x - this.x, dz = e.z - this.z, d = Math.hypot(dx, dz); let a = this.aw.get(e) || 0;
        const dot = (dx * fx + dz * fz) / (d || 1), vis = d < 75 && (dot > 0.42 || d < 3.2) && this.canSee(e);
        if (vis) { const sp = Math.hypot(e.vx || 0, e.vz || 0), k = (1.35 - Math.min(d, 60) / 75) * (dot > 0.8 ? 1.25 : 0.8) * (sp > 4 ? 1.2 : sp < 1 ? 0.8 : 1) * (e.crouch > 0.5 ? 0.75 : 1) * (G.time - (e.firedAt || -9) < 0.6 ? 1.7 : 1) * (this.alert > G.time ? 1.6 : 1); a = Math.min(1.5, a + (dt / this.diff.react) * k); } else a = Math.max(0, a - dt * 0.55);
        this.aw.set(e, a); if (vis && a >= 1) { const s = d + (e === this.target ? -7 : 0) + (e === this.lastAttacker && G.time - this.lastHurt < 2.5 ? -8 : 0) + (e.isPlayer ? 1 : 0); if (s < bs) { bs = s; best = e; } }
      }
      if (best) { if (this.target !== best) { this.onTarget = 0; this.burst = 0; this.shotT = Math.max(this.shotT, G.rand(0.04, 0.2)); this.aimHead = Math.random() < this.diff.head; } this.target = best; this.memory = { a: best, x: best.x, y: best.y, z: best.z, t: G.time }; } else if (this.target) { this.target = null; this.lost = G.time; }
    }

    decide() {
      const now = G.time, t = this.target, w = this.w;
      if (this.reloadT <= 0 && this.mag <= 0) this.startReload(); else if (this.reloadT <= 0 && !t && this.mag < w.mag * 0.45 && now - (this.lost || 0) > 1.5) this.startReload();
      if (this.state === 'flee' && now < this.stateT) return;
      if (this.state === 'cover') { if (now < this.stateT && this.hp < 100) { if (!this.path) this.inCover = true; if (!t || this.reloadT > 0 || !this.inCover) return; } else { this.state = 'roam'; this.path = null; this.inCover = false; } }
      if (t) {
        if (this.reloadT > 0 && this.coverT < now && Math.random() < this.diff.cover * 0.5 && this.takeCover(t)) return; this.state = 'fight';
        if (now > this.moveT) { const dx = t.x - this.x, dz = t.z - this.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, side = Math.random() < 0.5 ? 1 : -1, id = w.ai.ideal; let f = d > id * 1.5 ? 0.9 : d < id * 0.45 ? -0.7 : G.rand(-0.25, 0.4), s = G.rand(0.5, 1) * side; if (w.id === 'sniper' || (w.id === 'lmg' && d > 10)) { f *= 0.25; s *= 0.3; } if (d > 14 && Math.random() < 0.28) f = s = 0; this.stand = f === 0 && s === 0 && Math.random() < 0.55 ? 1 : 0; this.mx = ux * f - uz * s; this.mz = uz * f + ux * s; this.moveT = now + G.rand(0.45, 1.35); this.path = null; } return;
      }
      const m = this.memory;
      if (m && now - m.t < 7 && (!m.a || m.a.alive)) { // hunt last known position, maybe flush with a grenade
        const d = Math.hypot(m.x - this.x, m.z - this.z), age = now - m.t;
        if (!m.heard && age > 0.8 && age < 4 && this.nades > 0 && now > this.nadeT && d > 9 && d < 27 && Math.random() < this.diff.nade * 0.3) { this.throwAt(m); return; }
        if (this.state !== 'hunt' || (this.huntM !== m && !this.path)) { if (this.setPath({ x: m.x, y: m.y, z: m.z })) { this.state = 'hunt'; this.huntM = m; } } if (!this.path && d < 3) this.memory = null; return;
      }
      if (this.state !== 'roam') { this.state = 'roam'; this.path = null; }
      if (!this.path || now > (this.goalT || 0)) { const g = G.match.goalFor(this); if (g && this.setPath(g)) this.goalT = now + G.rand(14, 24); }
    }
    startReload() { this.reloadT = this.w.shells ? 0.5 * (this.w.mag - this.mag) + 0.3 : this.w.reload * 1.15; this.burst = 0; G.audio.play('magOut', { x: this.x, y: this.y + 1.2, z: this.z, vol: 0.4, max: 22 }); }
    throwAt(m) { const dx = m.x - this.x, dz = m.z - this.z, d = Math.hypot(dx, dz), t = G.clamp(d / 13, 0.75, 1.7), g = 11.5, dy = m.y + 0.2 - (this.y + 1.6); this.nades--; this.nadeT = G.time + 14; C.throwNade('frag', this, this.x + dx / d * 0.5, this.y + 1.65, this.z + dz / d * 0.5, dx / t * 0.94, dy / t + 0.5 * g * t, dz / t * 0.94, G.rand(2.3, 3.1)); this.yaw = Math.atan2(-dx, -dz); this.model.j.flinch = 1; G.audio.play('pin', { x: this.x, y: this.y + 1.5, z: this.z, vol: 0.6, max: 25 }); if (G.player.alive && C.hostile(this, G.player) && Math.hypot(m.x - G.player.x, m.z - G.player.z) < 9) G.audio.say('Grenade!', 'nade', 8); }

    update(dt) {
      const now = G.time; if (now - this.lastHurt > 5 && this.hp < 100 && !this.maxHp) this.hp = Math.min(100, this.hp + 32 * dt); if (this.blind > 0) this.blind -= dt;
      this.think -= dt; if (this.think <= 0) { this.think += 0.17; this.sense(0.17); this.decide(); if (this.think < -0.2) this.think = 0; }
      const t = this.target; if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) { this.mag = this.w.mag; G.audio.play('magIn', { x: this.x, y: this.y + 1.2, z: this.z, vol: 0.4, max: 22 }); } }
      // ---- movement
      let wx = 0, wz = 0, speed = 0, sprint = false, lookYaw = null, want = 0;
      if (this.path) {
        const P = this.path; let q = P[this.pi]; if (q) { let dx = q.x - this.x, dz = q.z - this.z, d = Math.hypot(dx, dz); if (d < (this.pi === P.length - 1 ? 0.35 : 0.5) && Math.abs(q.y - this.y) < 1.6) { this.pi++; q = P[this.pi]; if (q) { dx = q.x - this.x; dz = q.z - this.z; d = Math.hypot(dx, dz); } } if (q && d > 0.01) { wx = dx / d; wz = dz / d; const far = now - Math.max(this.lost || -9, this.lastHurt || -9) > 3; sprint = !t && this.reloadT <= 0 && (this.state === 'flee' || this.state === 'cover' || (far && this.state === 'roam' && (this.w.id === 'smg' || this.phase > 0.35) && P.length - this.pi > 0 && this.y - q.y < 0.6)); speed = sprint ? 5.6 : t ? 3.2 : this.state === 'hunt' ? 3.7 : 4.2; const ah = P[Math.min(P.length - 1, this.pi + (d < 2.2 ? 1 : 0))]; lookYaw = Math.atan2(-(ah.x - this.x), -(ah.z - this.z)); } } if (!q) { this.path = null; if (this.state === 'roam') this.goalT = Math.min(this.goalT || 0, now + (G.match.holdTime ? G.match.holdTime(this) : G.rand(0.3, 1.6))), this.idle = true; }
      } else if (this.state === 'fight' && t) { const l = Math.hypot(this.mx, this.mz); if (l > 0.05) { const px = this.x + this.mx / l * 0.9, pz = this.z + this.mz / l * 0.9, n = G.nav.nearest(px, this.y, pz, 1); if (n < 0 || Math.abs(G.nav.Y[n] - this.y) > 0.7 || Math.hypot(G.nav.X[n] - px, G.nav.Z[n] - pz) > 0.6) { this.mx = -this.mx; this.mz = -this.mz; this.moveT = Math.min(this.moveT, now + 0.3); } else { wx = this.mx / l; wz = this.mz / l; speed = Math.min(1, l) * 3.4; } } want = this.stand; }
      if (this.state === 'cover' && this.inCover && !this.coverHigh) want = this.reloadT > 0 || !t ? 1 : 0;
      if (this.crouch > 0.5) speed *= 0.55; this.crouch = G.damp(this.crouch, want, 8, dt); this.h = 1.78 - this.crouch * 0.52;
      for (const o of G.actors) { if (o === this || !o.alive) continue; const dx = this.x - o.x, dz = this.z - o.z, d2 = dx * dx + dz * dz; if (d2 < 0.8 && d2 > 1e-4 && Math.abs(this.y - o.y) < 1.5) { const d = Math.sqrt(d2), k = (0.9 - d) * 2.2; wx += dx / d * k; wz += dz / d * k; if (speed < 1.5) speed = 1.5; } }
      const a = 1 - Math.exp(-(this.grounded ? 10 : 1.5) * dt); this.vx += (wx * speed - this.vx) * a; this.vz += (wz * speed - this.vz) * a; G.level.world.move(this, dt, 14);
      // stuck detection
      this.stT += dt; if (this.stT > 0.8) { const m = Math.hypot(this.x - this.sx, this.z - this.sz); if (this.path && speed > 2 && m < 0.35) { this.stuck++; if (this.stuck > 1) { this.path = null; this.goalT = 0; this.state = 'roam'; this.memory = null; if (this.stuck > 3) { const n = G.nav.nearest(this.x, this.y, this.z, 5); if (n >= 0) { const q = G.nav.at(n); this.x = q.x; this.y = q.y; this.z = q.z; } this.stuck = 0; } } } else this.stuck = Math.max(0, this.stuck - 1); this.sx = this.x; this.sz = this.z; this.stT = 0; }
      if (this.y < -5) { const q = G.match.pickSpawn(this); this.x = q.x; this.y = q.y; this.z = q.z; }
      const sp = Math.hypot(this.vx, this.vz); if (this.grounded) { this.stepD += sp * dt; if (this.stepD > (sprint ? 2.0 : 1.5)) { this.stepD = 0; const m = this.floorMat, k = m === 'grate' || m === 'metal' || m === 'contain' ? 'step_metal' : m === 'wood' ? 'step_wood' : 'step_concrete', foe = C.hostile(this, G.player); if (sp > 1.6) G.audio.play(k, { x: this.x, y: this.y, z: this.z, vol: (sprint ? 0.85 : 0.5) * (foe ? 1.2 : 0.5), ref: 2.4, max: 26 }); } }
      // ---- aiming
      let ty, tp = 0; const ey = this.y + 1.58 - this.crouch * 0.42;
      if (t) { this.onTarget += dt; const d = Math.hypot(t.x - this.x, t.z - this.z), k = this.diff.err * (t.isPlayer ? 1 : 1.75) * G.match.edge(this.team) * (0.35 + 1.5 * Math.exp(-this.onTarget / this.diff.settle)) * (1 + Math.min(1, Math.hypot(t.vx, t.vz) / 7) * 0.7) * (0.55 + Math.min(1.1, 9 / (d + 5))) * 0.01745; this.ex = G.damp(this.ex, G.gauss() * 2.2, 3, dt); this.ey = G.damp(this.ey, G.gauss() * 1.6, 3, dt); const hy = t.y + (this.aimHead ? t.h - 0.16 : t.h * 0.66); ty = Math.atan2(-(t.x - this.x), -(t.z - this.z)) + this.ex * k; tp = Math.atan2(hy - ey, d) + this.ey * k; } else if (this.memory && now - this.memory.t < 3.5 && (this.state !== 'roam' || this.alert > now)) { const m = this.memory; ty = Math.atan2(-(m.x - this.x), -(m.z - this.z)); tp = Math.atan2(m.y + 1.2 - ey, Math.max(2, Math.hypot(m.x - this.x, m.z - this.z))); if (sprint && lookYaw !== null) { ty = lookYaw; tp = 0; } } else { if (now > this.lookT) { this.lookT = now + G.rand(0.8, 2.6); this.lookOff = Math.random() < 0.5 ? 0 : G.rand(-1, 1); if (this.idle && !this.path) this.lookOff = G.rand(-2.2, 2.2); } ty = (lookYaw === null ? (this.restYaw === undefined ? this.yaw : this.restYaw) : (this.restYaw = lookYaw)) + (sprint ? 0 : this.lookOff); }
      const turn = this.diff.turn * (t ? 1 : 0.8), dy = G.wrapPi(ty - this.yaw); this.yaw = G.wrapPi(this.yaw + G.clamp(dy * Math.min(1, dt * turn * 1.6), -turn * dt, turn * dt)); this.pitch += G.clamp((tp - this.pitch) * Math.min(1, dt * turn), -3 * dt, 3 * dt); this.pitch = G.clamp(this.pitch, -1.2, 1.2);
      // ---- shooting
      this.shotT -= dt; if (t && this.reloadT <= 0 && this.mag > 0 && !sprint && Math.abs(dy) < 0.14 && this.shotT <= 0 && this.blind <= 0 && !(this.state === 'cover' && !this.inCover && this.path)) { if (this.burst <= 0) this.burst = Math.max(1, Math.round(G.rand(this.w.ai.burst[0], this.w.ai.burst[1]) * this.diff.burst)); this.fire(); this.burst--; this.shotT = this.burst > 0 ? 60 / this.w.rpm * (this.w.auto ? 1 : 1.5) : G.rand(...this.w.ai.pause) * this.diff.pause * (t.isPlayer ? 1 : 1.5) + (this.w.auto ? 0 : 60 / this.w.rpm); }
      this.model.animate({ x: this.x, y: this.y, z: this.z, yaw: this.yaw, pitch: this.pitch, vx: this.vx, vz: this.vz, crouch: this.crouch, aiming: !!t || this.alert > now || this.state === 'hunt', grounded: this.grounded, reload: this.reloadT > 0, sprint: sprint && sp > 3, dt });
    }
    fire() {
      const w = this.w, m = this.model.muzzle, ey = this.y + 1.56 - this.crouch * 0.42, n = w.pellets || 1; this.mag--; this.model.j.kick = 1; let r; const spread = w.pellets ? w.hip : w.scope ? 0.12 : 0.55;
      for (let i = 0; i < n; i++) { C.spreadDir(this.yaw, this.pitch, spread, D3); r = C.bullet(this, this.x, ey, this.z, D3[0], D3[1], D3[2], w, { quiet: i > 1 }); if (i < 2) G.fx.tracer(m.x, m.y, m.z, r.x, r.y, r.z, C.hostile(this, G.player)); }
      G.fx.muzzle(m.x, m.y, m.z, D3[0], D3[1], D3[2], w.pellets || w.scope ? 1.4 : 1); const d = Math.hypot(m.x - G.view.cam.position.x, m.z - G.view.cam.position.z); if (d < 26 && Math.random() < 0.6) G.fx.light(m.x, m.y, m.z, 0xffb060, 14, 0.05, 8); G.audio.play('shot_' + w.id, { x: m.x, y: m.y, z: m.z, vol: 1.15, ref: 5.5, wet: 0.35, max: 130 }); C.noise(this, this.x, this.y, this.z, 34);
    }
  }
  Bots.Bot = Bot; let nameBag = [];
  Bots.add = (team, diff) => { if (!nameBag.length) nameBag = NAMES.slice().sort(() => Math.random() - 0.5); const b = new Bot(nameBag.pop(), team, diff); Bots.list.push(b); G.actors.push(b); return b; };
  Bots.update = (dt) => { budget = 2; for (const b of Bots.list) { if (b.alive) b.update(dt); else if (!G.match.over && G.time > b.respawn && G.match.canRespawn(b)) b.spawn(G.match.pickSpawn(b)); } for (let i = Bots.corpses.length - 1; i >= 0; i--) { const c = Bots.corpses[i]; c.t -= dt; c.model.ragdoll(dt); if (c.t < 0) release(i); } };
  Bots.clear = () => { for (const b of Bots.list) if (b.model) { b.model.root.visible = false; b.model.rag = null; Bots.free[b.model.team].push(b.model); b.model = null; } Bots.list.length = 0; while (Bots.corpses.length) release(0); nameBag = []; };
})();
