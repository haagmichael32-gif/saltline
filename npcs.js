// npcs.js - AI soldiers for online matches, run by the server. They think and fight like the single-player ones in bots.js,
// but act on the server's own player records, so every client simply sees them as other players.
'use strict';
(function () {
const make = ({ G, W, nav, hot, hostile }) => {
  const N = G.NET, F = N.F, clamp = G.clamp, tall = (e) => (e.zed ? e.h : N.heightOf(e.flags));
  // Finding routes is the expensive part. All rooms share this allowance of milliseconds, so bots never hold up a small server.
  let owed = 0, owedAt = 0; const PATH_SHARE = 0.08;
  const route = (from, to, bias) => { const t = performance.now(), p = nav.path(from, to, bias); owed += performance.now() - t; return p; };
  const canRoute = () => { const t = performance.now(); owed = Math.max(0, owed - (t - owedAt) * PATH_SHARE); owedAt = t; return owed <= 0; };

  class Mind {
    constructor(arena, a, diff) { this.arena = arena; this.a = a; this.diff = diff; this.aw = new Map(); this.bias = G.rand(0.3, 4); this.phase = Math.random(); }
    static gun() { const r = Math.random(); return r < 0.42 ? 'ar' : r < 0.68 ? 'smg' : r < 0.8 ? 'lmg' : r < 0.91 ? 'shotgun' : 'sniper'; }
    spawned() {
      const a = this.a, now = this.arena.time; if (!this.arena.horde) a.lethal = this.arena.cfg.one ? 0 : 1; a.tactical = 0; a.protect = now + 1; Object.assign(a, { r: 0.34, h: 1.78, step: 0.46, grounded: true }); this.aw.clear();
      const gun = this.arena.horde ? this.arena.horde.best(a) : a.slots[0]; Object.assign(this, { slot: gun, w: gun.w, target: null, memory: null, path: null, pi: 0, state: 'roam', stateT: 0, think: Math.random() * 0.2, reloadT: 0, burst: 0, shotT: G.rand(0.2, 0.6), moveT: 0, mx: 0, mz: 0, stuck: 0, sx: a.x, sz: a.z, stT: 0, onTarget: 0, blind: 0, nadeT: now + G.rand(6, 20), coverT: 0, inCover: false, ex: G.gauss(), ey: G.gauss(), lookOff: 0, lookT: 0, stand: 0, goalT: 0, lost: -9, alert: 0, fleeing: 0, idle: false, restYaw: undefined, flag: null, aimHead: false, lying: false, lieNext: now + G.rand(2, 9) }); a.pr = a.tw = a.sk = 0; a.lie = null;
    }
    arm() { const s = this.arena.horde.best(this.a); if (s === this.slot) return; this.slot = s; this.w = s.w; this.burst = 0; this.arena.change(this.a, this.a.slots.indexOf(s)); } // zombie modes: hold the best gun that still has ammo
    get changing() { const w = this.a.sw; return !!w && this.arena.time < w.end; } // a gun on its way up cannot be fired or reloaded
    hurt(amt, src, info) { if (info && info.k === 'helo') { this.airman = true; return; } /* shot at from the air: shoot back */ this.onTarget = Math.max(0, this.onTarget - 0.25); if (!src || !hostile(this.a, src)) return; const now = this.arena.time; this.attacker = src; this.aw.set(src, Math.max(this.aw.get(src) || 0, 0.75)); this.memory = { a: src, x: src.x, y: src.y, z: src.z, t: now }; if (!this.target) this.alert = now + 2; if (this.a.hp < 55 && this.coverT < now && Math.random() < this.diff.cover) this.takeCover(src); }
    hear(src, d) { const now = this.arena.time; if (this.target || (this.memory && now - this.memory.t <= 1.2)) return; const e = 1 + d * 0.12; this.memory = { a: src, x: src.x + G.gauss() * e, y: src.y, z: src.z + G.gauss() * e, t: now - 0.5, heard: true }; if (d < 26) this.alert = now + 1.6; }
    flee(n) { const a = this.a, now = this.arena.time; if (this.fleeing > now) return; this.fleeing = now + 1.6; const l = Math.hypot(a.x - n.x, a.z - n.z) || 1, p = nav.nearest(a.x + (a.x - n.x) / l * 7, a.y, a.z + (a.z - n.z) / l * 7, 4); if (p >= 0) { this.setPath(nav.at(p), true); this.state = 'flee'; this.stateT = now + 1.6; } }
    setPath(g, force) { if (!force && !canRoute()) return false; this.path = route(this.a, g, this.bias); this.pi = 1; this.idle = false; return !!this.path; }
    backOff(o) { const a = this.a, q = G.sideRoom(nav, W, a, o); this.bias = G.rand(0.3, 4); if (this.target) { this.mx = -this.mx; this.mz = -this.mz; this.path = null; } else if (q && this.setPath(q, true)) { this.state = 'yield'; this.stateT = this.arena.time + 2; } else { this.path = null; this.goalT = 0; } } // cannot get past someone: let them through, then try another route
    takeCover(from) { const a = this.a, now = this.arena.time, c = nav.findCover(a.x, a.y, a.z, from.x, from.y + 1.5, from.z, 13); this.coverT = now + 5; if (!c || !this.setPath(c, true)) return false; this.state = 'cover'; this.stateT = now + G.rand(2.4, 4); this.inCover = false; this.coverHigh = c.high; return true; }
    // An enemy helicopter within reach, for the bots that shoot at one (rules.js, G.HELICOPTER) when nobody is in sight.
    air() { const A = this.arena, H = A.helo, a = this.a, q = G.HELICOPTER; if (!H) return null; if (this.airFor !== H) { this.airFor = H; this.airman = Math.random() < q.BOTS; } return this.airman && !this.target && !this.w.pellets && H.t > 4 && this.blind <= 0 && this.state !== 'flee' && hostile(a, H.src) && Math.hypot(H.x - a.x, H.y - a.y, H.z - a.z) < q.BOT_RANGE && W.clear(a.x, a.y + N.eyeOf(a, 1.6 - a.cr * 0.42), a.z, H.x, H.y, H.z) && !A.hidden(a.x, a.y + 1.6 - a.cr * 0.42, a.z, H.x, H.y, H.z) ? H : null; }
    canSee(e) { const a = this.a, y = a.y + N.eyeOf(a, 1.6 - a.cr * 0.42), h = tall(e), A = this.arena, sees = (p) => W.clear(a.x, y, a.z, p.x, p.y, p.z) && !A.hidden(a.x, y, a.z, p.x, p.y, p.z); return sees(N.spot(e, h - (e.pr > 0 ? 0.16 : 0.2))) || sees(N.spot(e, h * 0.55)); }

    sense(dt) {
      if (this.blind > 0) { this.target = null; return; } const a = this.a, now = this.arena.time, fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw); let best = null, bs = 1e9;
      for (const e of this.arena.foes()) {
        if (!e.alive || !hostile(a, e)) { this.aw.delete(e); continue; } const dx = e.x - a.x, dz = e.z - a.z, d = Math.hypot(dx, dz), dot = (dx * fx + dz * fz) / (d || 1), vis = d < 75 && (dot > 0.42 || d < 3.2) && this.canSee(e); let w = this.aw.get(e) || 0;
        if (vis) { const sp = Math.hypot(e.vx, e.vz), k = (1.35 - Math.min(d, 60) / 75) * (dot > 0.8 ? 1.25 : 0.8) * (sp > 4 ? 1.2 : sp < 1 ? 0.8 : 1) * (e.cr > 0.5 ? 0.75 : 1) * (now - (e.firedAt || -9) < 0.6 ? 1.7 : 1) * (this.alert > now ? 1.6 : 1); w = Math.min(1.5, w + (dt / this.diff.react) * k); } else w = Math.max(0, w - dt * 0.55);
        this.aw.set(e, w); if (vis && w >= 1) { const s = d + (e === this.target ? -7 : 0) + (e === this.attacker && now - a.lastHurt < 2.5 ? -8 : 0) + (e.bot ? 0 : 1); if (s < bs) { bs = s; best = e; } }
      }
      if (best) { if (this.target !== best) { this.onTarget = 0; this.burst = 0; this.shotT = Math.max(this.shotT, G.rand(0.04, 0.2)); this.aimHead = Math.random() < this.diff.head; } this.target = best; this.memory = { a: best, x: best.x, y: best.y, z: best.z, t: now }; } else if (this.target) { this.target = null; this.lost = now; }
    }

    // Where to go when nobody is in sight: flags in Domination (mostly defending once two are held), otherwise busy places, often near an enemy.
    goal() {
      const A = this.arena, a = this.a, all = [...A.actors.values()]; if (A.horde) return A.horde.goal(a);
      if (A.flags.length) { const ahead = A.flags.filter((f) => f.owner === a.team).length >= 2; let best = null, bs = -1e9; for (const f of A.flags) { const mates = all.filter((o) => o.alive && o !== a && o.team === a.team && Math.hypot(o.x - f.x, o.z - f.z) < 9).length; let s = -Math.hypot(f.x - a.x, f.z - a.z) * 0.5 + Math.random() * 22 - mates * 9; if (f.owner !== a.team) s += ahead ? 2 : 24; else s += (f.prog > 0 ? 18 : 0) + (ahead ? 8 : 0); if (s > bs) { bs = s; best = f; } } this.flag = best; const q = Math.random() * 6.28, r = best.owner === a.team && !best.prog ? G.rand(2, 6) : Math.random() * 2.6, n = nav.nearest(best.x + Math.cos(q) * r, 0, best.z + Math.sin(q) * r, 3); return n >= 0 ? nav.at(n) : best; }
      const foes = all.filter((o) => o.alive && hostile(a, o)), people = foes.filter((o) => !o.bot); let aim = null; if (foes.length && Math.random() < 0.55) aim = people.length && Math.random() < 0.38 ? G.pick(people) : G.pick(foes);
      let best = null, bs = -1e9; for (const h of hot) { const d = Math.hypot(h.x - a.x, h.z - a.z); if (d < 7) continue; let s = Math.random() * 16 - Math.abs(d - 22) * 0.25; if (aim) s -= Math.hypot(h.x - aim.x, h.z - aim.z) * 0.75; if (s > bs) { bs = s; best = h; } } return best;
    }
    hold() { return this.flag ? (this.flag.owner === this.a.team ? G.rand(6, 14) : 14) : G.rand(0.4, 2.2); }

    decide() {
      const now = this.arena.time, t = this.target, w = this.w, a = this.a, s = this.slot;
      if (this.reloadT <= 0 && !this.changing && (s.mag <= 0 || (!t && s.mag < w.mag * 0.45 && now - this.lost > 1.5))) { this.reloadT = G.reloadTime(w, s.mag); this.burst = 0; }
      if ((this.state === 'flee' || (this.state === 'yield' && !t && this.path)) && now < this.stateT) return;
      if (this.state === 'cover') { if (now < this.stateT && a.hp < 100) { if (!this.path) this.inCover = true; if (!t || this.reloadT > 0 || !this.inCover) return; } else { this.state = 'roam'; this.path = null; this.inCover = false; } }
      if (t) {
        if (this.reloadT > 0 && this.coverT < now && Math.random() < this.diff.cover * 0.5 && this.takeCover(t)) return; this.state = 'fight'; if (now <= this.moveT) return;
        const dx = t.x - a.x, dz = t.z - a.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, id = w.ai.ideal; let f = d > id * 1.5 ? 0.9 : d < id * 0.45 ? -0.7 : G.rand(-0.25, 0.4), k = G.rand(0.5, 1) * (Math.random() < 0.5 ? 1 : -1); if (this.arena.cfg.one) { f *= 0.7; k *= 0.9; } else if (w.id === 'sniper' || (w.id === 'lmg' && d > 10)) { f *= 0.25; k *= 0.3; } if (d > 14 && Math.random() < 0.28) f = k = 0;
        this.stand = f === 0 && k === 0 && Math.random() < 0.55 ? 1 : 0; this.mx = ux * f - uz * k; this.mz = uz * f + ux * k; this.moveT = now + G.rand(0.45, 1.35); this.path = null; if (f === 0 && k === 0 && !this.arena.horde) N.botLies(W, this, a, t, now, w.id); else if (this.lying) this.crawls = Math.random() < 0.4 ? this.moveT : 0; return;
      }
      // In Domination the flags come first: a far-off noise, or an enemy who ran off, is not worth leaving for.
      if (this.lying && now < this.lieMin) return; // it watches the place for a moment before it gets up
      const m = this.memory, stay = m && this.flag && Math.hypot(m.x - a.x, m.z - a.z) > (m.heard ? 9 : this.idle ? 14 : 24);
      if (m && !stay && now - m.t < 7 && m.a.alive) { // go and look where the enemy was last seen or heard, perhaps after a grenade
        const d = Math.hypot(m.x - a.x, m.z - a.z), age = now - m.t; if (!m.heard && age > 0.8 && age < 4 && a.lethal > 0 && now > this.nadeT && d > 9 && d < 27 && Math.random() < this.diff.nade * 0.3) return this.throwAt(m);
        if ((this.state !== 'hunt' || (this.huntM !== m && !this.path)) && this.setPath(m)) { this.state = 'hunt'; this.huntM = m; } if (!this.path && d < 3) this.memory = null; return;
      }
      if (this.state !== 'roam') { this.state = 'roam'; this.path = null; this.idle = false; }
      if (this.idle && this.flag) { const f = this.flag; if (f.owner !== a.team) this.taking = true; else if (this.taking) { this.taking = false; this.goalT = now + G.rand(1, 4); } } else this.taking = false; // once a flag is taken, move on or guard it
      if ((this.idle && this.flag ? now > this.goalT : !this.path || now > this.goalT) && canRoute()) { const g = this.goal(); if (g && this.setPath(g, true)) this.goalT = now + G.rand(14, 24); }
      if (a.ready.uav && !this.arena.cfg.ffa && now - this.arena.botUav > 55) { this.arena.botUav = now; this.arena.streak(a, { k: 'uav' }); }
    }
    throwAt(m) { const a = this.a, dx = m.x - a.x, dz = m.z - a.z, d = Math.hypot(dx, dz), t = clamp(d / 13, 0.75, 1.7), g = 11.5, dy = m.y + 0.2 - (a.y + 1.6); this.nadeT = this.arena.time + 14; a.yaw = Math.atan2(-dx, -dz); this.arena.nade(a, { k: 'frag', n: ++this.arena.botNade, p: [a.x + dx / d * 0.5, a.y + 1.65, a.z + dz / d * 0.5], v: [dx / t * 0.94, dy / t + 0.5 * g * t, dz / t * 0.94], f: G.GRENADES.FRAG_EXPLODES_AFTER }); }

    step(dt, clockMs) {
      const A = this.arena, now = A.time, a = this.a, s = this.slot; if (this.blind > 0) this.blind -= dt; this.think -= dt; if (this.think <= 0) { this.think = Math.max(0, this.think + 0.17); this.sense(0.17); this.decide(); this.sky = this.air(); }
      const t = this.target, sky = !t && this.sky === A.helo && this.sky || null; if (this.reloadT > 0 && (this.reloadT -= dt) <= 0) { if (A.horde) A.horde.botReload(this); else s.mag = this.w.mag; }
      // ---- movement
      let wx = 0, wz = 0, speed = 0, sprint = false, look = null, want = 0;
      if (this.path) {
        const P = this.path; let q = P[this.pi], d = 0; const to = () => { d = Math.hypot(q.x - a.x, q.z - a.z); }; if (q) { to(); if (d < (this.pi === P.length - 1 ? 0.35 : 0.5) && Math.abs(q.y - a.y) < (A.cfg.one && !a.grounded ? 2.6 : 1.6)) { q = P[++this.pi]; if (q) to(); } }
        if (q && d > 0.01) { wx = (q.x - a.x) / d; wz = (q.z - a.z) / d; const far = now - Math.max(this.lost, a.lastHurt) > 3; sprint = !t && !sky && this.reloadT <= 0 && (this.state === 'flee' || this.state === 'cover' || (far && this.state === 'roam' && (this.w.id === 'smg' || this.phase > 0.35) && a.y - q.y < 0.6)); speed = sprint ? 5.6 : t || sky ? 3.2 : this.state === 'hunt' ? 3.7 : 4.2; const h = P[Math.min(P.length - 1, this.pi + (d < 2.2 ? 1 : 0))]; look = Math.atan2(a.x - h.x, a.z - h.z); speed = Math.min(speed, d / dt); }
        if (!q) { this.path = null; if (this.state === 'roam') { this.goalT = now + this.hold(); this.idle = true; } }
      } else if (this.state === 'fight' && t) {
        const l = Math.hypot(this.mx, this.mz); if (l > 0.05) { const px = a.x + this.mx / l * 0.9, pz = a.z + this.mz / l * 0.9, n = nav.nearest(px, a.y, pz, 1); if (n < 0 || Math.abs(nav.Y[n] - a.y) > 0.7 || Math.hypot(nav.X[n] - px, nav.Z[n] - pz) > 0.6) { this.mx = -this.mx; this.mz = -this.mz; this.moveT = Math.min(this.moveT, now + 0.3); } else { wx = this.mx / l; wz = this.mz / l; speed = Math.min(1, l) * 3.4; } } want = this.stand;
      }
      if (this.state === 'cover' && this.inCover && !this.coverHigh) want = this.reloadT > 0 || !t ? 1 : 0; const flat = N.botFlat(W, this, a, t, now, dt); if (flat) { want = 1; if (this.crawls < now) { wx = wz = speed = 0; } } else if (a.cr > 0.5) speed *= 0.55; a.cr = G.damp(a.cr, want, 8, dt); a.h = flat ? N.PRONE.HEIGHT : 1.78 - a.cr * 0.52; if (flat) speed = Math.min(speed, N.PRONE.SPEED); else if (a.pr > 0) speed *= 1 - a.pr;
      const wish = { x: wx, z: wz, s: speed }, jam = G.giveWay(W, a, A.actors.values(), wish, dt); wx = wish.x; wz = wish.z; speed = wish.s; if (jam) this.backOff(jam);
      const one = A.cfg.one, e = 1 - Math.exp(-(a.grounded ? 10 : one ? 3 : 1.5) * dt); a.vx += (wx * speed - a.vx) * e; a.vz += (wz * speed - a.vz) * e; const n = Math.max(1, Math.round(dt / 0.025)), pull = N.gravity(A.cfg); if (one && want < 0.5 && G.hop(W, a, now, !!t)) { a.vy = N.jumpSpeed(A.cfg, dt / n); a.grounded = false; } const up = !a.grounded; for (let i = 0; i < n; i++) { W.move(a, dt / n, pull, A.bodies()); if (flat && a.grounded) N.crawl(W, a, dt / n); } if (one && up && a.grounded && this.path) { this.path = null; this.goalT = 0; } /* landed: find the way again from here */ if (a.bump && this.state === 'fight' && !this.path) { this.mx = -this.mx; this.mz = -this.mz; this.moveT = Math.min(this.moveT, now + 0.4); } if (a.y < -5) Object.assign(a, A.pickSpawn(a));
      this.stT += dt; if (this.stT > 0.8) { if (this.path && speed > 2 && Math.hypot(a.x - this.sx, a.z - this.sz) < 0.35) { if (++this.stuck > 1) { this.path = null; this.goalT = 0; this.state = 'roam'; this.memory = null; if (this.stuck > 3) { const q = nav.nearest(a.x, a.y, a.z, 5); if (q >= 0 && G.roomAt(A.actors.values(), a, nav.X[q], nav.Y[q], nav.Z[q])) Object.assign(a, nav.at(q)); this.stuck = 0; } } } else this.stuck = Math.max(0, this.stuck - 1); this.sx = a.x; this.sz = a.z; this.stT = 0; }
      // ---- aiming
      let ty, tp = 0; const ey = a.y + N.eyeOf(a, 1.58 - a.cr * 0.42), m = this.memory;
      if (t) { this.onTarget += dt; const d = Math.hypot(t.x - a.x, t.z - a.z), h = tall(t), k = this.diff.err * (t.bot ? 1.75 : 1) * A.edge(a.team) * (0.35 + 1.5 * Math.exp(-this.onTarget / this.diff.settle)) * (1 + Math.min(1, Math.hypot(t.vx, t.vz) / 7) * 0.7) * (0.55 + Math.min(1.1, 9 / (d + 5))) * 0.01745; this.ex = G.damp(this.ex, G.gauss() * 2.2, 3, dt); this.ey = G.damp(this.ey, G.gauss() * 1.6, 3, dt); const ft = G.flightTime(this.w, d); let p = N.spot(t, this.aimHead ? h - 0.16 : h * 0.66); if (t.lean && !this.aimHead && !W.clear(a.x, ey, a.z, p.x, p.y, p.z)) p = N.spot(t, h - 0.16); /* somebody peeking round a corner: aim at what sticks out */ /* aim where they will be, and higher the further the bullet falls */ ty = Math.atan2(a.x - p.x - (t.vx || 0) * ft, a.z - p.z - (t.vz || 0) * ft) + this.ex * k; tp = Math.atan2(p.y + G.holdOver(this.w, d) - ey, d) + this.ey * k; } else if (sky) { this.onTarget += dt; const dx = sky.x - a.x, dz = sky.z - a.z, d = Math.hypot(dx, dz), far = Math.hypot(d, sky.y - ey), ft = G.flightTime(this.w, far), k = this.diff.err * 1.4 * (0.35 + 1.5 * Math.exp(-this.onTarget / this.diff.settle)) * 0.01745; this.ex = G.damp(this.ex, G.gauss() * 2.2, 3, dt); this.ey = G.damp(this.ey, G.gauss() * 1.6, 3, dt); ty = Math.atan2(-dx - sky.vx * ft, -dz - sky.vz * ft) + this.ex * k; tp = Math.atan2(sky.y - 0.1 + G.holdOver(this.w, far) - ey, d) + this.ey * k; } else if (m && !sprint && now - m.t < 3.5 && (this.state !== 'roam' || this.alert > now)) { ty = Math.atan2(a.x - m.x, a.z - m.z); tp = Math.atan2(m.y + 1.2 - ey, Math.max(2, Math.hypot(m.x - a.x, m.z - a.z))); } else {
        if (now > this.lookT) { this.lookT = now + G.rand(0.8, 2.6); this.lookOff = this.idle && !this.path ? G.rand(-2.2, 2.2) : Math.random() < 0.5 ? 0 : G.rand(-1, 1); } if (look !== null) this.restYaw = look; ty = (look !== null ? look : this.restYaw === undefined ? a.yaw : this.restYaw) + (sprint ? 0 : this.lookOff);
      }
      const turn = this.diff.turn * (t ? 1 : 0.8), dy = G.wrapPi(ty - a.yaw); a.yaw = G.wrapPi(a.yaw + clamp(dy * Math.min(1, dt * turn * 1.6), -turn * dt, turn * dt)); a.pitch = clamp(a.pitch + clamp((tp - a.pitch) * Math.min(1, dt * turn), -3 * dt, 3 * dt), -1.2, 1.2);
      // ---- shooting
      this.shotT -= dt; const ready = (t ? t.alive : sky) && this.reloadT <= 0 && !this.changing && !sprint && Math.abs(dy) < 0.14 && this.blind <= 0 && !(this.state === 'cover' && !this.inCover && this.path);
      if (ready) for (let i = 0; i < 2 && this.shotT <= 0 && s.mag > 0 && a.alive && !A.over; i++) { const w = this.w; if (this.burst <= 0) this.burst = Math.max(1, Math.round(G.rand(w.ai.burst[0], w.ai.burst[1]) * this.diff.burst)); this.fire(); this.burst--; this.shotT = Math.max(this.shotT, -dt) + (this.burst > 0 ? 60 / w.rpm * (w.auto ? 1 : 1.5) : G.rand(...w.ai.pause) * this.diff.pause * (!t || t.bot ? 1.5 : 1) + (w.auto ? 0 : 60 / w.rpm)); } else if (this.shotT < 0) this.shotT = 0;
      a.flags = (a.grounded ? F.GROUND : 0) | (want ? F.CROUCH : 0) | (flat ? F.PRONE : 0) | (sprint && Math.hypot(a.vx, a.vz) > 3 ? F.SPRINT : 0) | (t || sky || this.alert > now || this.state === 'hunt' ? F.ADS : 0) | (this.reloadT > 0 ? F.RELOAD | (s.mag <= 0 ? F.DRY : 0) : 0); a.t = clockMs; A.mark(a);
    }
    fire() {
      const a = this.a, w = this.w, o = [a.x, a.y + N.eyeOf(a, 1.56 - a.cr * 0.42), a.z], spread = (w.pellets ? w.hip : w.scope ? 0.12 : 0.55) * 0.01745, dirs = []; this.slot.mag--; a.protect = 0;
      for (let i = 0; i < (w.pellets || 1); i++) { const q = Math.random() * 6.283, r = Math.sqrt(Math.random()) * spread, y = a.yaw + Math.cos(q) * r, p = a.pitch + Math.sin(q) * r, c = Math.cos(p); dirs.push([-Math.sin(y) * c, Math.sin(p), -Math.cos(y) * c]); }
      this.arena.shoot(a, o, dirs, this.slot);
    }
  }
  return Mind;
};
if (typeof module === 'object' && module.exports) module.exports = make; else globalThis.G.makeMind = make; // in the browser single-player Zombies runs it too
})();
