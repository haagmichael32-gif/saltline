// horde.js - the zombies of the Zombies mode: their minds, what they drop, and who is still alive. Rounds, points and places to appear are in last-stop.js.
// arena.js runs it on the server, or inside the browser for single-player. All its numbers are in zombie-settings.js.
(function () {
  const G = globalThis.G, N = G.NET, S = G.ZOMBIES, clamp = G.clamp;
  const KINDS = (G.ZED_KINDS = Object.keys(S.TYPES)), POWER = (G.POWERS = {}); for (const p of S.DROPS.POWERS) POWER[p.id] = p;

  // Shape of every kind for bullets and knives: [forward, up] points and radii. The models in zombies.js follow these.
  // h: height, r: how much room it takes on the ground, skull: head ball, trunk: body from low to high
  G.ZED = {
    walker: { h: 1.75, r: 0.34, skull: [0.08, 1.58, 0.145], trunk: [[-0.01, 0.3], [0.03, 1.3], 0.25] },
    runner: { h: 1.6, r: 0.34, skull: [0.19, 1.45, 0.14], trunk: [[-0.06, 0.35], [0.1, 1.2], 0.22] },
    crawler: { h: 0.55, r: 0.36, skull: [0.24, 0.4, 0.14], trunk: [[-0.42, 0.16], [0.08, 0.26], 0.19] },
    spitter: { h: 1.85, r: 0.34, skull: [0.11, 1.66, 0.145], trunk: [[-0.03, 0.35], [0.06, 1.37], 0.25] },
    tank: { h: 2.1, r: 0.42, skull: [0.27, 1.91, 0.165], trunk: [[-0.04, 0.45], [0.09, 1.5], 0.45] },
    exploder: { h: 1.7, r: 0.4, skull: [0, 1.53, 0.14], trunk: [[0.02, 0.45], [0.04, 1.13], 0.37] },
    screamer: { h: 1.95, r: 0.32, skull: [0.04, 1.82, 0.14], trunk: [[0, 0.3], [0.01, 1.5], 0.2] },
    dog: { h: 0.85, r: 0.34, skull: [0.62, 0.74, 0.15], trunk: [[-0.42, 0.52], [0.36, 0.56], 0.21] },
  };
  // Where a ray meets a zombie standing at s. pad and claim: see N.hit in rules.js.
  G.zedHit = (s, ox, oy, oz, dx, dy, dz, max, pad, claim, kind) => {
    const Z = G.ZED[kind], skull = (s.hold || Z).skull, trunk = (s.hold || Z).trunk, fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw); let best = max, part = null; /* s.hold: on a wall it is bent another way */ const slack = claim ? pad + 0.12 : pad; // arms and legs swing outside the simple shape
    const test = (a, b, r, n) => { const t = G.rayCapsule(ox, oy, oz, dx, dy, dz, s.x + fx * a[0], s.y + a[1], s.z + fz * a[0], s.x + fx * b[0], s.y + b[1], s.z + fz * b[0], r + slack); if (t > 0 && t < best) { best = t; part = n; } };
    if (claim !== 'head') test(trunk[0], trunk[1], Z.trunk[2], claim || 'chest'); if (!claim || claim === 'head') test(skull, [skull[0], skull[1] - 0.04], Z.skull[2], 'head');
    return part ? { t: best, part } : null;
  };

  // Knocked over: where the hips are (up as a share of standing, back in metres) and how far the body has tipped back, by the share of the time that has gone by. zombies.js draws it with the same numbers.
  const FALL = { up: [[0, 1], [0.09, 0.86], [0.22, 0.15], [0.28, 0.2], [0.34, 0.14], [0.56, 0.14], [0.7, 0.17], [0.87, 0.55], [1, 1]], back: [[0, 0], [0.09, 0.14], [0.22, 0.16], [0.6, 0.16], [0.72, 0.06], [0.87, 0.04], [1, 0]], tip: [[0, 0], [0.09, 0.42], [0.22, 1.5], [0.28, 1.4], [0.34, 1.53], [0.55, 1.53], [0.7, 0.42], [0.8, -0.35], [0.88, -0.55], [1, 0]] };
  G.zedFall = (kind, t) => { const g = (k) => { let i = 0; while (i < k.length - 2 && t > k[i + 1][0]) i++; return k[i][1] + (k[i + 1][1] - k[i][1]) * G.smooth(k[i][0], k[i + 1][0], t); }, H = G.ZED[kind].h / 1.75, up = g(FALL.up), back = g(FALL.back) * H, tip = g(FALL.tip), y = up * 0.95 * H, at = (d) => [-back - Math.sin(tip) * d * H, y + Math.cos(tip) * d * H]; return { up, back, tip, skull: at(0.64), trunk: [at(-0.02), at(0.36)] }; };

  /* ================= melee weapons (numbers: MELEE in zombie-settings.js) ================= */
  const MW = S.MELEE, swings = {}; G.MELEE = Object.keys(MW.WEAPONS); G.meleeRank = (id) => (MW.WEAPONS[id] ? MW.RARITY.indexOf(MW.WEAPONS[id].rarity) : -1); // -1: not a melee weapon
  G.meleeOf = (id, up) => { const k = id + (up ? '+' : ''), m = MW.WEAPONS[id]; if (swings[k] || !m) return swings[k]; const U = up ? MW.UPGRADE : { damage: 1, hits: 0, jumps: 0 }; return (swings[k] = { ...m, id, up: !!up, melee: true, name: m.name + (up ? ' ' + G.LAST_STOP.UPGRADE.suffix : ''), short: m.name, damage: m.damage * U.damage, hits: m.hits + (m.jumps ? 0 : U.hits), jumps: m.jumps ? m.jumps + U.jumps : 0, jumpDamage: m.jumps ? m.jumpDamage * U.damage : 0 }); };
  G.meleeDamage = (w, b) => w.damage * (b.zed === 'tank' && w.tankTimes ? w.tankTimes : 1); // what one blow does to this one
  // Who a swing hits, nearest first. The server asks this for zombies, the Shooting Range for its dummies, and every player's own screen for the blood.
  // p: who swings, facing (fx, fz). list: everybody it could hit. at(b): where that one stood on the screen of the player.
  const AHEAD = 0.72, AROUND = 0.5; // the first one has to be in front (44 degrees either way), the others may be a little to the side (60)
  G.meleeHits = (w, p, fx, fz, list, at, W) => {
    const out = [], l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; for (const b of list) { if (!b.alive) continue; const q = at(b), dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz), c = d < 0.3 ? 1 : (dx * fx + dz * fz) / d; if (d > w.reach || c < AROUND || Math.abs(q.y - p.y) > 1.5) continue; if (!W.clear(p.x, p.y + N.low(p, 1.3), p.z, q.x, q.y + Math.min(1.2, (b.tall || b.h || 1.75) * 0.7), q.z, G.MASK.SHOT)) continue; out.push({ b, q, d, c }); }
    out.sort((a, b) => a.d - b.d); const first = out.findIndex((o) => o.c > AHEAD); if (first < 0) return []; return [out[first], ...out.filter((o, i) => i !== first)].slice(0, w.hits);
  };
  // The lightning of the Livewire: from the zombie that was struck to the nearest others in sight.
  G.meleeJumps = (w, from, list, struck, W) => { if (!w.jumps) return []; const out = []; for (const b of list) { if (!b.alive || struck.includes(b)) continue; const d = Math.hypot(b.x - from.x, b.y - from.y, b.z - from.z); if (d <= w.jumpWithin && (W.clear(from.x, from.y + 1.1, from.z, b.x, b.y + Math.min(1.1, (b.tall || b.h || 1.75) * 0.7), b.z, G.MASK.SHOT) || W.clear(from.x, from.y + 0.4, from.z, b.x, b.y + 0.4, b.z, G.MASK.SHOT))) out.push({ b, d }); } return out.sort((a, b) => a.d - b.d).slice(0, w.jumps).map((o) => o.b); };

  const grow = (wave, each, most) => Math.min(most, 1 + (wave - 1) * each); // how much of its starting value something has reached by this round
  // The value of a list like [[1, 1.9], [5, 3.3]] in this round: evenly between two points, and flat before the first and after the last.
  const along = G.along = (list, n) => { let i = 0; while (i < list.length - 2 && n > list[i + 1][0]) i++; const [a, v] = list[i], [b, w] = list[i + 1] || list[i]; return b === a ? v : v + (w - v) * clamp((n - a) / (b - a), 0, 1); };
  G.zedSpeed = (K, n) => (K.speeds ? along(K.speeds, n) : K.speed * grow(n, S.WAVES.SPEED_EACH_WAVE, S.WAVES.SPEED_LIMIT)); // before the 10% each one differs
  G.zedDamage = (K, n) => (K.damages ? along(K.damages, n) : K.damage * grow(n, S.WAVES.DAMAGE_EACH_WAVE, S.WAVES.DAMAGE_LIMIT)); G.zedBlast = (K, n) => along(K.blastDamages, n);

  /* ================= what a zombie drops ================= */
  const roll = (list) => { let q = Math.random() * list.reduce((s, e) => s + e.odds, 0); for (const e of list) if ((q -= e.odds) < 0) return e; return list[list.length - 1]; };
  // melee: the melee weapon the player who got the kill carries ('' for the knife). They are never given the same again or a less rare one, but one of the regular guns.
  const PLAIN = S.DROPS.GUNS.filter((e) => !e.guns.some((id) => S.GUNS[id] || S.MELEE.WEAPONS[id]));
  G.rollGun = (melee) => { const id = G.pick(roll(S.DROPS.GUNS).guns); return melee && G.meleeRank(id) >= 0 && (id === melee || G.meleeRank(id) < G.meleeRank(melee)) ? G.pick(roll(PLAIN).guns) : id; };
  G.rollDrop = (melee) => { const C = S.DROPS.CHANCE, q = Math.random() * (C.gun + C.power + C.nothing); if (q < C.gun) return { gun: G.rollGun(melee) }; if (q < C.gun + C.power) return { power: roll(S.DROPS.POWERS).id }; return null; };
  // Which gun ammo goes into: the one in hand, or when that one never runs out (the pistol) the other gun used last. Null if there is none.
  G.ammoFor = (slots, cur, found) => { const s = slots[cur]; if (s && s.res < G.ENDLESS) return s; return slots[found] || slots.find((q) => q.res < G.ENDLESS) || null; };
  G.lowOnAmmo = (s) => !!s && s.mag + s.res < s.w.mag * S.DROPS.AMMO.lowBelow;
  // Ammo and grenades: two rolls of their own for every kill. low: the player who got it is running out.
  G.rollSupplies = (low) => { const A = S.DROPS.AMMO, out = []; if (Math.random() * 100 < (low ? A.chanceWhenLow : A.chance)) out.push('mags'); if (Math.random() * 100 < S.DROPS.GRENADE.chance) out.push('nade'); return out; };

  const apart = (a, p) => { const q = N.nearest(a, p.x, p.z); return Math.hypot(q.x - p.x, q.z - p.z); }; // how far p is from the body of a player
  const RISE = 0.9, F = N.F, LIMBS = [0, 0.45, -0.45, 0.9, -0.9]; // seconds a new zombie takes to get up
  // What a zombie is doing, as sent to the players. BUFF is added while a scream is driving it on.
  const ACT = (G.ZED_ACT = { NONE: 0, HIT: 1, SPIT: 2, SCREAM: 3, FUSE: 4, RISE: 5, LEAP: 6, CLIMB: 7, OVER: 8, VAULT: 9, HOP: 10, CLAW: 11, DOWN: 12, SHOCK: 13, BUFF: 16 }); // CLIMB to CLAW: see climb.js. DOWN: knocked over, SHOCK: held by lightning

  // last-stop.js builds the mode on this and adds: begin, cleared, spawner, place, floor, spot, reward, assisted and nuked.
  G.makeHorde = ({ W, nav, hot, glass, windows }) => { const R = G.buildClimb(W, nav, windows, glass); class Horde {
    constructor(arena) {
      this.A = arena; this.list = new Map(); this.nextId = 5000; this.wave = 0; this.state = 'wait'; this.timer = 0; this.queue = []; this.spawnT = 0; this.flow = R.flow(false); this.bigFlow = R.flow(true); this.routes = R; this.used = []; this.flowT = 0;
      this.acid = []; this.puddles = []; this.shotN = 0; this.on = {}; this.missed = 0; this.rolls = { gun: 0, power: 0, mags: 0, nade: 0, kills: 0 };
    }
    get busy() { return this.state === 'wave'; } // someone who joins during a round has to wait
    living() { return [...this.A.actors.values()].filter((a) => a.alive); }
    people() { return [...this.A.actors.values()].filter((a) => !a.bot); }
    all(m) { this.A.room.all(m); }

    /* ================= rounds ================= */
    check() { const A = this.A; if (A.over || A.frozen) return; if (this.state === 'wave' && !this.people().some((a) => a.alive)) return A.end(0); if (this.state === 'wave' && !this.queue.length && !this.list.size) this.cleared(); }
    left() { return this.queue.length + this.list.size; }

    step(dt, now) {
      const A = this.A; if (this.state !== 'wave') { this.timer -= dt; if (this.timer <= 0) this.begin(this.wave + 1); }
      for (const a of A.actors.values()) if (a.alive && a.slots.length > 1) { const i = a.slots.findIndex((s) => N.GUNS.indexOf(s.id) === a.gun); if (i > 0) a.found = i; } // the last found gun each player held
      this.steer(dt); this.spawner(dt, now); this.crowd = [...this.list.values()]; this.targets = this.living(); for (const z of this.crowd) if (z.alive && !A.over) this.move(z, Math.max(dt, 0.001), now); if (A.over) return;
      this.stepAcid(dt); this.stepDrops(); for (const k in this.on) if (A.time >= this.on[k]) delete this.on[k]; this.check();
    }

    /* ================= finding the way: one map of distances for the whole horde ================= */
    steer(dt) { this.countUsers(); this.flowT -= dt; if (!this.flow.busy && !this.bigFlow.busy && this.flowT <= 0) { const t = this.living(); if (t.length) { this.flow.start(t); this.flowT = 0.3; for (const z of this.list.values()) if (z.zed === 'tank') { this.bigFlow.start(t); break; } } } if (this.flow.busy) this.flow.step(6000); else if (this.bigFlow.busy) this.bigFlow.step(6000); }

    /* ================= arriving ================= */
    add(kind, p, now) {
      const K = S.TYPES[kind], B = G.ZED[kind], hp = K.health;
      const z = { id: this.nextId++, zed: kind, K, name: K.name, team: 1, alive: true, hp, maxHp: hp, x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, yaw: p.yaw || 0, pitch: 0, cr: 0, sl: 0, flags: F.GROUND, gun: 0, r: Math.min(B.r, 0.36), h: B.h, step: 0.46, grounded: true, hist: [], t: now, act: ACT.RISE, actT: RISE, done: false, next: 0, special: this.A.time + G.rand(1, 3), think: Math.random() * 0.2, target: null, way: null, direct: false, buff: 0, stun: 0, damagers: new Map(), speed: G.zedSpeed(K, this.wave) * G.rand(0.9, 1.1), hurtBy: G.zedDamage(K, this.wave), side: G.rand(-1, 1), px: p.x, pz: p.z, idleT: 0, moved: false, leapAt: 0 };
      z.h = Math.min(z.h, 1.78); z.tall = B.h; const t = this.living()[0]; if (t) z.yaw = Math.atan2(z.x - t.x, z.z - t.z); this.list.set(z.id, z); this.mark(z, now); return z;
    }
    mark(z, now) { z.t = now; z.hist.push({ t: now, x: z.x, y: z.y, z: z.z, yaw: z.yaw, pitch: 0, vx: z.vx, vy: 0, vz: z.vz, flags: z.flags, gun: 0, hold: z.act === ACT.DOWN ? G.zedFall(z.zed, 1 - Math.max(0, z.actT) / z.downT) : z.crest === undefined || !z.go ? null : G.zedHold(z.zed, z.crest - z.y, this.edge(z), z.go.w.kind === 'window') }); while (z.hist.length > 2 && z.hist[0].t < now - 1200) z.hist.shift(); }
    edge(z) { const w = z.go.w; return (z.x - w.ex) * w.nx + (z.z - w.ez) * w.nz; } // how far a climber is from the wall; negative when it is over the edge
    // Can anyone see something standing at p? People and bots both count.
    seen(p, h = 1.8) {
      for (const a of this.targets || this.living()) { const ey = a.y + N.eyeOf(a, 1.6), dx = p.x - a.x, dz = p.z - a.z, l = Math.hypot(dx, dz) || 1, sx = (-dz / l) * 0.4, sz = (dx / l) * 0.4; for (const [u, k] of [[h, 0], [h * 0.55, 0], [0.2, 0], [h * 0.8, 1], [h * 0.8, -1]]) if (W.clear(a.x, ey, a.z, p.x + sx * k, p.y + u, p.z + sz * k)) return true; } return false;
    }
    inView(p) { for (const a of this.targets || this.living()) { const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz) || 1; if ((-Math.sin(a.yaw) * dx - Math.cos(a.yaw) * dz) / d > 0.25) return true; } return false; }
    /* ================= a zombie's mind ================= */
    decide(z) { // between two spots that disagree it finishes what it was doing, instead of turning back and forth
      const was = z.way, T = this.A.time; this.plot(z); const w = z.way; if (!w || (was && was.x === w.x && was.z === w.z)) return;
      if (was && T < z.wayT && !w.foot && !z.direct && Math.hypot(was.x - z.x, was.z - z.z) > 0.4 && (was.x - z.x) * (w.x - z.x) + (was.z - z.z) * (w.z - z.z) < 0) z.way = was; else z.wayT = T + 0.9;
    }
    plot(z) {
      const A = this.A, D = this.mapFor(z), n = R.nearest(z.x, z.y, z.z, 3); let best = null, bs = 1e9; z.node = n; z.way = null; z.direct = z.perch = false;
      const by = n >= 0 && D.who[n] >= 0 ? D.list[D.who[n]] : null; // the nearest player, counting the way there
      for (const a of this.targets) { if (!a.alive) continue; const d = Math.hypot(a.x - z.x, a.z - z.z) + Math.abs(a.y - z.y) * 2, s = d - (a === z.target ? 1.5 : 0) - (a === by ? 4 : 0); if ((d < 7 || a === by) && s < bs) { bs = s; best = a; } } z.target = best || (by && by.alive ? by : this.targets.find((a) => a.alive)) || null; const t = z.target; if (!t) return;
      const flat = Math.hypot(t.x - z.x, t.z - z.z), up = t.y - z.y; z.far = n >= 0 && D.d[n] < 1e6 ? D.d[n] : flat;
      if (flat < 9 && Math.abs(up) < 1.2) { const m = R.nearest(t.x, t.y, t.z, 2); z.direct = (flat < 1.6 && this.sees(z, t, 0.7)) || (n >= 0 && m >= 0 && (n === m || R.straight(n, m))); }
      if (n < 0) { z.plan = null; const q = R.nearest(z.x, z.y, z.z, 12); if (q >= 0) z.way = R.at(q); return; } if (z.direct) { z.plan = null; return; }
      let c = n, last = n, line = true, walk = 0, w = null; for (let k = 0; k < 24; k++) { if (D.via[c] >= 0) { w = R.ways[D.via[c]]; break; } const q = D.to[c]; if (q < 0 || q === c) break; walk += 0.55; if (line && k > 0 && (k > 11 || Math.abs(R.Y[q] - R.Y[n]) > 0.5 || !R.straight(n, q))) line = false; c = q; if (line) last = q; } // as far along the way as it can walk in a straight line, and whether there is something to climb before long
      if (w) { this.choose(z, n, w, walk); const p = this.toward(z, n); if (p) { z.way = p; return; } } else z.plan = null;
      z.way = R.at(last); z.perch = !w && up > 0.7 && up < 3 && flat < 3.4 && D.d[n] < 3; if (last === n && Math.hypot(z.way.x - z.x, z.way.z - z.z) < 0.5) z.way = null; // perch: as near as any way leads, the player is still a little higher
    }
    // Somebody lying down is reached low down, at whatever part of them is nearest: under a car or a table as well.
    limb(z, t, up = 1.5) {
      const q = N.nearest(t, z.x, z.z), bx = Math.sin(t.yaw + t.tw), bz = Math.cos(t.yaw + t.tw), top = z.y + Math.min(up, 1.1); // the nearest part may be round a corner while the rest is in plain view
      for (const k of LIMBS) { const d = clamp(q.d + k, 0, 1.45), x = t.x + bx * d, zz = t.z + bz * d, y = t.y + 0.28 + (t.sk || 0) * d; if (W.clear(z.x, top, z.z, x, y, zz) || W.clear(z.x, z.y + 0.4, z.z, x, y, zz)) return { x, z: zz, d, seen: true }; }
      return q;
    }
    sees(z, t, up = 1.5) { if (t.pr > 0.5) { const q = this.limb(z, t, up); return !!q.seen || (z.held > 0.35 && Math.hypot(q.x - z.x, q.z - z.z) < 1.5 && W.clear(z.x, z.y + 1.1, z.z, q.x, Math.max(z.y, t.y) + 1.1, q.z)); // standing on what they are under, it grabs around the edge
    } return W.clear(z.x, z.y + up, z.z, t.x, t.y + 1.1, t.z); }
    // The boosts do not add up: only the biggest one counts, and there is a limit after it.
    speedOf(z) { return Math.min(z.speed * Math.max(1, ...this.boosts(z)), z.zed === 'dog' ? S.WAVES.FASTEST_DOG : S.WAVES.FASTEST); }
    boosts(z) { return [z.buff > this.A.time ? S.TYPES.screamer.buffSpeed : 1, this.state === 'wave' && this.left() <= S.WAVES.HURRY_LAST && z.zed !== 'runner' ? S.WAVES.HURRY_SPEED : 1]; }

    move(z, dt, now) {
      if (z.go) return this.ride(z, dt, now); if (z.push) this.nudge(z, dt); const A = this.A, K = z.K, T = A.time; z.think -= dt; if (z.think <= 0) { z.think = 0.18 + Math.random() * 0.06; this.decide(z); } const t = z.target && z.target.alive ? z.target : null; let wx = 0, wz = 0, sp = this.speedOf(z), look = null; const low = t && t.pr > 0.5, at = !t ? null : low && Math.abs(t.x - z.x) < 5 && Math.abs(t.z - z.z) < 5 ? this.limb(z, t) : t, arm = K.reach + (low && z.held > 0.35 ? 1 : 0); /* it goes down on its knees to get at somebody it cannot get any closer to */
      const dx = t ? at.x - z.x : 0, dz = t ? at.z - z.z : 0, d = t ? Math.hypot(dx, dz) || 0.01 : 99, up = t ? t.y - z.y : 0; if (z.act) z.actT -= dt;
      if (z.act === ACT.LEAP) { this.fly(z, dt, now); return; }
      if (z.shove && !(z.shove.t > 0)) z.shove = null; if (z.act === ACT.DOWN || z.act === ACT.SHOCK || z.shove) return this.reel(z, dt, now, T);
      if (z.act === ACT.RISE) { sp = 0; if (z.actT <= 0) z.act = 0; }
      else if (z.act === ACT.HIT) { look = t; sp *= z.done ? 0.15 : 0.45; if (d < K.reach * 0.8) sp = 0; if (!z.done && z.actT <= 0) { z.done = true; z.actT = 0.3; if (t && d < arm + 0.5 && up < 2.3 && up > -1.6 && (dx * -Math.sin(z.yaw) + dz * -Math.cos(z.yaw)) / d > 0.2 && this.sees(z, t, z.zed === 'crawler' ? 0.6 : 1.4)) this.bite(z, t); } else if (z.done && z.actT <= 0) { z.act = 0; z.next = T + K.every - K.windup - 0.3; } }
      else if (z.act === ACT.SPIT) { look = t; sp = 0; if (!z.done && z.actT <= 0) { z.done = true; z.actT = 0.4; if (t) this.spit(z, t); } else if (z.done && z.actT <= 0) { z.act = 0; z.special = T + K.spitEvery * G.rand(0.85, 1.2); } }
      else if (z.act === ACT.SCREAM) { look = t; sp = 0; if (!z.done && z.actT <= 0) { z.done = true; z.actT = 0.9; this.scream(z); } else if (z.done && z.actT <= 0) { z.act = 0; z.special = T + K.screamEvery; } }
      else if (z.act === ACT.FUSE) { sp *= 0.55; if (z.actT <= 0) return this.burst(z, null); }
      else if (t && T > z.stun) {
        if (z.zed === 'exploder') { if (d < K.reach && Math.abs(up) < 1.8 && this.sees(z, t)) this.doing(z, ACT.FUSE, K.windup); }
        else if (d < arm && T > z.next && up < 2.2 && up > -1.5 && this.sees(z, t, z.zed === 'crawler' ? 0.6 : 1.4)) this.doing(z, ACT.HIT, K.windup);
        else if (z.zed === 'spitter' && T > z.special && d > K.spitFrom && d < K.spitTo) { if (this.sees(z, t)) this.doing(z, ACT.SPIT, K.spitWindup); else z.special = T + 0.25; }
        else if (z.zed === 'screamer' && T > z.special && d < K.screamFrom) this.doing(z, ACT.SCREAM, K.screamWindup);
        else if (z.perch && T > z.leapAt && !(T < z.asideT) && d < 3.4 && up > 0.7 && up < 4.2) return this.leap(z, t, dt, now);
      }
      if (T < z.stun) sp *= 0.12; const aside = T < z.asideT;
      // which way: straight at the player, or along the map of distances. Spitters and Screamers like to keep off
      let keep = false; if (t && sp > 0) {
        if (z.zed === 'spitter' && d < 9 && d > 3 && z.direct && z.act !== ACT.HIT) keep = true; if (z.zed === 'screamer' && d < 7 && d > 2.6 && z.direct) keep = true;
        if (z.zed === 'spitter') { if (z.act || d >= K.spitFrom || d < 3) { if (z.act || d >= K.spitFrom) z.pinned = 0; } else z.pinned = (z.pinned || 0) + dt; if (z.pinned > 2.5) keep = false; } if (keep && (T < z.rim + 3 || z.y > 1.5)) keep = false; // too close to spit, or no room to back off (an edge, the top of a container): it comes in and claws
        if (aside) { wx = z.aside[0]; wz = z.aside[1]; } else if (keep) { look = t; const q = z.side > 0 ? 1 : -1, f = d < 6 ? -0.5 : 0; wx = (dx / d) * f - (dz / d) * q * 0.7; wz = (dz / d) * f + (dx / d) * q * 0.7; sp *= 0.6; if (z.blocked) z.side = -z.side; }
        else if (z.direct || !z.way) { if (d > K.reach * (z.zed === 'exploder' ? 0.6 : 0.85)) { wx = dx / d; wz = dz / d; } else sp = 0; if (z.perch) sp = d < 0.6 ? 0 : sp; }
        // (a climb starts from the ground, or from a ledge it has landed on)
        else { const ax = z.way.x - z.x, az = z.way.z - z.z, l = Math.hypot(ax, az); if (l > 0.05) { wx = ax / l; wz = az / l; } if (z.way.foot && z.plan) { if (l < 0.35 && z.y > z.plan.w.y0 - 0.6 && z.y < Math.max(z.plan.w.y0 + 0.6, z.plan.w.yc + 0.15)) { if (!z.act && this.board(z, dt)) return this.ride(z, dt, now); sp = l < 0.15 ? 0 : sp * 0.5; } } else if (l < 0.45) z.think = 0; }
      }
      // keep a little room between zombies, so a crowd spreads out instead of walking in one another
      let ox = 0, oz = 0; for (const o of this.crowd) { if (o === z || !o.alive) continue; const qx = z.x - o.x, qz = z.z - o.z, q = qx * qx + qz * qz, rr = z.r + o.r + 0.3; if (q > rr * rr || Math.abs(z.y - o.y) > 1.2) continue; const l = Math.sqrt(q) || 0.01, k = (rr - l) / rr; ox += (qx / l) * k; oz += (qz / l) * k; }
      let vx = wx * sp + ox * 2.6, vz = wz * sp + oz * 2.6; const vl = Math.hypot(vx, vz), most = Math.max(sp, 1.4); if (vl > most) { vx *= most / vl; vz *= most / vl; }
      const room = K.reach * 0.82, close = t && z.zed !== 'exploder' && z.direct && !z.perch && d < room + 0.1; if (close) { const k = Math.max(0, room - d) * 4; vx -= (dx / d) * k; vz -= (dz / d) * k; } // stop at arm's length, and step back from someone who walks into it
      const e = 1 - Math.exp(-(close ? 24 : z.zed === 'tank' ? 5 : 9) * dt); z.vx += (vx - z.vx) * e; z.vz += (vz - z.vz) * e; if (z.grounded && z.y > 0.5) this.mind(z, dt); const x0 = z.x, z0 = z.z; for (let i = 0; i < 2; i++) W.move(z, dt / 2, 14, this.targets); if (z.y < -5) return this.relocate(z, now); z.held = low && d < 3.2 ? (Math.hypot(z.x - x0, z.z - z0) < Math.max(0.35, sp * 0.35) * dt ? Math.min(1, (z.held || 0) + dt) : Math.max(0, (z.held || 0) - dt)) : 0;
      const want = look ? Math.atan2(-dx, -dz) : Math.hypot(z.vx, z.vz) > 0.25 ? Math.atan2(-z.vx, -z.vz) : t ? Math.atan2(-dx, -dz) : z.yaw, turn = (z.zed === 'runner' ? 9 : z.zed === 'tank' ? 3.2 : 5.5) * dt; z.yaw = G.wrapPi(z.yaw + clamp(G.wrapPi(want - z.yaw), -turn, turn)); this.mark(z, now);
      if (this.alone(z, t, d, dt, keep)) this.relocate(z, now);
    }
    // Knocked back, on the ground or held by lightning: it cannot walk or hit, only slide with the blow.
    reel(z, dt, now, T) {
      const s = z.shove; if (s) { const k = Math.min(1, dt / s.t), q = k * (2 - k); /* fast at first, then slower: all of the way in the given time */ z.vx = (s.x * q) / dt; z.vz = (s.z * q) / dt; s.x -= s.x * q; s.z -= s.z * q; s.t -= dt; } else z.vx = z.vz = 0;
      for (let i = 0; i < 2; i++) W.move(z, dt / 2, 14, this.targets); if (z.y < -5) return this.relocate(z, now); z.vx = z.vz = 0; z.idleT = 0; z.px = z.x; z.pz = z.z;
      if ((z.act === ACT.DOWN || z.act === ACT.SHOCK) && z.actT <= 0) { z.act = 0; z.think = 0; z.next = Math.max(z.next, T + 0.25); } this.mark(z, now);
    }
    // One swing of a melee weapon. m: { d: which way the player looks, vt: the moment shown on their screen }
    swing(a, m, now) {
      const A = this.A, w = G.meleeOf(a.melee.id, a.melee.up); if (A.frozen || A.over || now < (a.swingAt || 0) - 150) return; a.swingAt = Math.max(a.swingAt || 0, now - 250) + w.swing * 1000; a.protect = 0; // on time over many swings, but a late message is not punished
      const [dx, , dz] = N.unvec(m.d), vt = clamp(m.vt || now, now - 600, now), all = [...this.list.values()], hit = G.meleeHits(w, a, dx, dz, all, (z) => A.at(z, vt), W), struck = hit.map((h) => h.b), arcs = struck.length ? G.meleeJumps(w, struck[0], all, struck, W) : [];
      this.all({ t: 'sw', id: a.id, w: w.id, u: w.up ? 1 : 0, h: struck.map((z) => z.id), j: arcs.map((z) => z.id) }); if (!struck.length) { A.nick(a, m, w.reach); return; }
      const info = (z, more) => { const x = z.x - a.x, y = z.z - a.z, l = Math.hypot(x, y) || 1; return { k: w.id, melee: true, part: 'chest', dx: x / l, dy: 0, dz: y / l, dist: l, ...more }; };
      const big = (z) => z.zed === 'tank'; for (const z of arcs) this.shock(z, big(z) ? w.stunsTank : w.stuns); for (const z of struck) { const i = info(z); this.hurt(z, G.meleeDamage(w, z), a, i); if (z.alive) { if (w.knocksBack) { if (big(z)) z.push = { x: i.dx * w.tankPush, z: i.dz * w.tankPush, t: 0.3 }; else this.shove(z, i.dx, i.dz, w.knocksBack); } if (w.knocksDown && w.downKinds.includes(z.zed)) this.fall(z, w.knocksDown, i.dx, i.dz, w.downAgain); if (w.stunsStruck) this.shock(z, big(z) ? w.stunsTank : w.stunsStruck); } } for (const z of arcs) this.hurt(z, w.jumpDamage, a, info(z, { arc: true }));
    }
    // Can a blow throw it off its feet? Not while it is half way through a window, comes up out of the ground, jumps, or is about to go off. One that climbs or tears at boards loses its hold.
    upset(z) { if (!z.alive || z.act === ACT.RISE || z.act === ACT.LEAP || z.act === ACT.FUSE || (z.go && z.go.step !== 'wall')) return false; if (z.go) { this.letGo(z); z.grounded = false; } return true; }
    shove(z, x, z1, far) { if (!this.upset(z)) return; z.shove = { x: x * far, z: z1 * far, t: 0.4 }; if (z.act && z.act !== ACT.DOWN && z.act !== ACT.SHOCK) z.act = 0; z.next = Math.max(z.next, this.A.time + 0.5); z.plan = null; }
    // again: seconds after it is back on its feet in which it cannot be knocked over once more
    fall(z, time, x, z1, again) { if (this.A.time < z.downTill) return; z.downTill = this.A.time + time + again; if (!this.upset(z)) { if (z.alive) z.stun = Math.max(z.stun, this.A.time + time); return; } z.yaw = Math.atan2(x, z1); z.act = ACT.DOWN; z.actT = z.downT = time; z.done = false; z.shove = { x: x * 0.7, z: z1 * 0.7, t: 0.35 }; z.plan = null; } // on its back, head away from the blow
    shock(z, time) { z.stun = z.jolt = Math.max(z.stun, this.A.time + time); if (z.act === ACT.DOWN || z.go || !this.upset(z)) return; z.actT = z.act === ACT.SHOCK ? Math.max(z.actT, time) : time; z.act = ACT.SHOCK; z.done = false; }
    // A Tank that is hit by a bat slides a little and does not stop for it.
    nudge(z, dt) { const s = z.push, k = Math.min(1, dt / s.t), q = k * (2 - k), v = [z.vx, z.vy, z.vz]; z.vx = (s.x * q) / dt; z.vz = (s.z * q) / dt; z.vy = 0; s.x -= s.x * q; s.z -= s.z * q; s.t -= dt; W.move(z, dt, 0, this.targets); [z.vx, z.vy, z.vz] = v; if (s.t <= 0) z.push = null; }
    doing(z, act, time) { z.act = act; z.actT = time; z.done = false; }
    bite(z, t) { const L = z.K.damages, n = z.hurtBy * (z.buff > this.A.time ? S.TYPES.screamer.buffDamage : 1); this.A.hurt(t, L ? Math.min(n, L[L.length - 1][1]) : n, z, /* a Tank never hits harder than the top of its list, not even with a Screamer about */ { k: 'claw', part: 'chest', dx: -Math.sin(z.yaw), dy: 0.1, dz: -Math.cos(z.yaw), dist: 1 }); }

    // Not getting anywhere? First take another way, then move somewhere hidden, so a wave can always end.
    alone(z, t, d, dt, keep) {
      if (!t || z.act || keep || (d < 2.4 && Math.abs(t.y - z.y) < 2.2) || this.A.time < z.stun) { z.idleT = 0; z.px = z.x; z.pz = z.z; z.moved = false; z.near = Math.min(z.near || 1e9, z.far); return false; }
      z.idleT += dt; if (Math.hypot(z.x - z.px, z.z - z.pz) > 1.4) { z.px = z.x; z.pz = z.z; z.idleT = 0; z.moved = false; } // it is walking
      z.slow = (z.slow || 0) + dt; if (z.far < (z.near === undefined ? 1e9 : z.near) - 0.5) { z.near = z.far; z.slow = 0; } if (z.slow > 1) z.near = Math.min(1e9, z.near + dt * 1.5); // walking, but round in circles?
      if (z.idleT > S.SPAWNING.STUCK_AFTER && !z.moved) { z.moved = true; const q = R.nearest(z.x, z.y, z.z, 4); if (q >= 0) { z.x = R.X[q]; z.y = R.Y[q]; z.z = R.Z[q]; z.vy = 0; } z.plan = null; z.think = 0; }
      return z.idleT > S.SPAWNING.MOVE_AFTER || z.slow > S.SPAWNING.MOVE_AFTER * 4;
    }
    relocate(z, now) { const p = this.place(); z.idleT = S.SPAWNING.STUCK_AFTER; if (!p) return; Object.assign(z, { x: p.x, y: p.y, z: p.z, px: p.x, pz: p.z, vx: 0, vy: 0, vz: 0, idleT: 0, slow: 0, near: undefined, moved: false, act: ACT.RISE, actT: RISE, think: 0, plan: null, go: null, hist: [], jumps: (z.jumps || 0) + 1 }); this.relocated = (this.relocated || 0) + 1; this.mark(z, now); this.all({ t: 'zmove', id: z.id }); }

    // Players standing on something the horde cannot walk up to are jumped at.
    leap(z, t, dt, now) { if (W.ray(z.x, z.y + 1, z.z, 0, 1, 0, t.y - z.y + 1.1, G.MASK.MOVE)) { const a = Math.random() * 6.283; z.aside = [Math.cos(a), Math.sin(a)]; z.asideT = this.A.time + G.rand(0.7, 1.2); return; } // something overhead: jump from further out
      const g = 14, up = Math.max(0.3, t.y - z.y + 0.7), vy = Math.sqrt(2 * g * up), air = vy / g + Math.sqrt((2 * 0.7) / g), dx = t.x - z.x, dz = t.z - z.z, d = Math.hypot(dx, dz) || 1, go = Math.max(0.5, d - 0.6); z.act = ACT.LEAP; z.actT = 1.6; z.done = false; z.leapAt = this.A.time + G.rand(2, 3.5); z.jx = ((dx / d) * go) / air; z.jz = ((dz / d) * go) / air; z.vy = vy; z.grounded = false; z.yaw = Math.atan2(-dx, -dz); this.fly(z, dt, now); }
    fly(z, dt, now) { for (let i = 0; i < 2; i++) { z.vx = z.jx; z.vz = z.jz; W.move(z, dt / 2, 14, this.targets); } const t = z.target; if (!z.done && t && t.alive && z.vy < 2.5 && Math.abs(t.y - z.y) < 1.4 && Math.hypot(t.x - z.x, t.z - z.z) < z.K.reach + 0.2) { z.done = true; this.bite(z, t); } this.mark(z, now); if ((z.grounded && z.vy <= 0) || z.actT <= 0) { z.act = 0; z.think = 0; z.vx = z.vz = 0; } }

    /* ================= spitting, screaming, blowing up ================= */
    spit(z, t) {
      const K = z.K, ox = z.x - Math.sin(z.yaw) * 0.45, oy = z.y + 1.55, oz = z.z - Math.cos(z.yaw) * 0.45, dx = t.x - ox, dy = t.y + N.low(t, 1) - oy, dz = t.z - oz, time = Math.max(0.12, Math.hypot(dx, dz) / K.spitSpeed), g = 9, n = ++this.shotN; // aimed at where the player is now: keep moving and it misses
      const s = { n, src: z, x: ox, y: oy, z: oz, vx: dx / time, vy: dy / time + 0.5 * g * time, vz: dz / time, g, t: 4 }; this.acid.push(s); this.all({ t: 'spit', n, id: z.id, p: [ox, oy, oz].map((v) => Math.round(v * 100) / 100), v: [s.vx, s.vy, s.vz].map((v) => Math.round(v * 100) / 100) });
    }
    stepAcid(dt) {
      const A = this.A;
      for (let i = this.acid.length - 1; i >= 0; i--) {
        const s = this.acid[i], K = s.src.K; s.t -= dt; let end = s.t <= 0, hit = null;
        for (let k = 0; k < 3 && !end; k++) { const h = dt / 3, x = s.x, y = s.y, z = s.z; s.vy -= s.g * h; s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h; const lx = s.x - x, ly = s.y - y, lz = s.z - z, l = Math.hypot(lx, ly, lz) || 1, w = W.ray(x, y, z, lx / l, ly / l, lz / l, l, G.MASK.SEE | G.MASK.SHOT); if (w) { s.x = w.x + w.nx * 0.05; s.y = w.y + w.ny * 0.05; s.z = w.z + w.nz * 0.05; end = true; } for (const a of this.targets) if (a.alive && apart(a, s) < 0.5 && s.y > a.y - 0.1 && s.y < a.y + N.heightOf(a.flags) + 0.15) { hit = a; end = true; break; } }
        if (!end) continue; this.acid.splice(i, 1); if (hit) A.hurt(hit, K.spitDamage * grow(this.wave, S.WAVES.DAMAGE_EACH_WAVE, S.WAVES.DAMAGE_LIMIT), s.src, { k: 'acid', part: 'chest', dx: s.vx / 15, dy: 0, dz: s.vz / 15, dist: 5 });
        const y = W.ground(s.x, s.z, 0.1, s.y + 0.4), p = { x: s.x, y, z: s.z, src: s.src, until: A.time + K.puddleTime, tick: A.time + 0.35 }; this.puddles.push(p); this.all({ t: 'splat', n: s.n, p: [s.x, s.y, s.z].map((v) => Math.round(v * 100) / 100), y: Math.round(y * 100) / 100, r: K.puddleSize, l: K.puddleTime }); if (A.over) return;
      }
      for (let i = this.puddles.length - 1; i >= 0; i--) { const p = this.puddles[i], K = p.src.K; if (A.time > p.until) { this.puddles.splice(i, 1); continue; } if (A.time < p.tick) continue; p.tick = A.time + 0.5; for (const a of this.targets) if (a.alive && Math.abs(a.y - p.y) < 0.8 && apart(a, p) < K.puddleSize) A.hurt(a, K.puddleDamage * 0.5, p.src, { k: 'acid', part: 'leg', dist: 3 }); if (A.over) return; }
    }
    scream(z) { const K = z.K, T = this.A.time; let n = 0; for (const o of this.list.values()) if (o !== z && o.alive && Math.hypot(o.x - z.x, o.z - z.z) < K.buffSize) { o.buff = T + K.buffTime; n++; } this.all({ t: 'scream', id: z.id, n }); }
    // An Exploder goes off, by itself or because someone killed it (then the zombies it takes with it are theirs).
    // spare: a player it does not hurt, because they killed it with a melee weapon
    burst(z, by, spare) {
      const A = this.A, K = z.K, y = z.y + 0.9; if (z.alive) this.gone(z, null, { k: 'burst', part: 'blast', blast: true }); this.all({ t: 'burst', p: [z.x, y, z.z].map((v) => Math.round(v * 100) / 100) });
      const near = (o, h) => { const d = Math.hypot(o.x - z.x, o.y + N.low(o, 0.9) - y, o.z - z.z); return d < K.blastSize && (W.clear(z.x, y, z.z, o.x, o.y + N.low(o, h), o.z) || W.clear(z.x, y, z.z, o.x, o.y + N.low(o, 0.4), o.z)) ? 1 - Math.pow(d / K.blastSize, 1.5) : 0; };
      const info = (o) => { const l = Math.max(0.3, Math.hypot(o.x - z.x, o.z - z.z)); return { k: 'burst', part: 'blast', blast: true, dx: (o.x - z.x) / l, dy: 0.35, dz: (o.z - z.z) / l, x: z.x, z: z.z, dist: l }; };
      const hard = G.zedBlast(K, this.wave), most = this.walkerHealth() * K.blastToZombies; for (const o of this.living()) { const k = o === spare ? 0 : near(o, 1.3); if (k > 0) A.hurt(o, hard * k, z, info(o)); } for (const o of [...this.list.values()]) { const k = near(o, 1); if (k > 0 && o.alive) this.hurt(o, most * k, by, info(o)); }
      for (const b of A.barrels) if (!b.dead && Math.hypot(b.x - z.x, b.z - z.z) < K.blastSize * 0.7) A.hurtBarrel(b, 100, by); A.smash(glass.filter((g) => Math.hypot(g.x - z.x, g.y - y, g.z - z.z) < K.blastSize)); this.check();
    }

    /* ================= getting hurt and dying ================= */
    hurt(z, amt, src, info) {
      const A = this.A, K = z.K; if (!z.alive || amt <= 0 || A.over || A.frozen) return; if (src && src.bot) amt *= S.TEAM.BOT_DAMAGE; if (K.bulletArmour && info.w && !info.w.energy && info.part !== 'head') amt *= K.bulletArmour; if (this.on.insta && src) amt = Math.max(amt, z.hp);
      z.hp -= amt; if (src) z.damagers.set(src, A.time); const dead = z.hp <= 0, part = info.part === 'head' ? 'head' : 'hit'; if (src && !src.bot) A.room.send(src.id, { t: 'hit', k: dead ? 'kill' : part, n: Math.round(Math.min(amt, 9999)), id: z.id, q: Math.max(0, Math.round((z.hp / z.maxHp) * 100)) });
      if (dead) return this.slay(z, src, info); if (z.act !== ACT.DOWN && z.act !== ACT.SHOCK && amt > z.maxHp * 0.3 && K !== S.TYPES.tank) { z.stun = A.time + 0.4; if (z.act === ACT.HIT && !z.done) { z.act = 0; z.next = A.time + 0.5; } }
    }
    gone(z, src, info) { z.alive = false; z.hp = 0; this.list.delete(z.id); this.all({ t: 'zk', id: z.id, by: src ? src.id : 0, k: info.k, part: info.part, d: N.vec([info.dx || 0, info.dy || 0, info.dz || 0]), blast: info.blast ? 1 : 0 }); }
    slay(z, src, info) {
      const A = this.A, K = z.K, head = info.part === 'head' && info.k !== 'knife' && !info.melee, nuke = info.k === 'nuke'; this.gone(z, src, info); this.rolls.kills++;
      if (nuke) { if (src && !src.gone) src.kills++; } else if (src && !src.gone) { src.kills++; this.reward(z, src, info, head); for (const [a, tm] of z.damagers) if (a !== src && !a.gone && A.time - tm < 8) { a.assists++; this.assisted(a); } } z.damagers.clear();
      if (nuke && z.zed === 'tank') this.drop(z, src && !src.gone ? src : null, true); if (!nuke) { this.drop(z, src && !src.gone ? src : null); if (z.zed === 'exploder') this.burst(z, src, info.melee || info.k === 'knife' ? src : null); } this.check();
    }
    // A player or bot died: they keep their guns for the next round.
    fell(t, src, info) {
      const A = this.A, zed = src && src.zed ? src : null; Object.assign(t, { hp: 0, alive: false, vx: 0, vy: 0, vz: 0, respawnAt: Infinity }); t.deaths++; A.boardDirty = true; t.damagers.clear();
      A.room.all({ t: 'kill', id: t.id, by: zed ? zed.id : 0, z: zed ? KINDS.indexOf(zed.zed) : undefined, k: info.k, part: info.part, d: N.vec([info.dx || 0, info.dy || 0, info.dz || 0]), dist: Math.round((info.dist || 0) * 10) / 10, wall: 0, blast: info.blast ? 1 : 0, hp: zed && zed.alive ? Math.round((zed.hp / zed.maxHp) * 100) : 0, wait: -1 }); this.check();
    }

    /* ================= guns people carry: the pistol, and up to two they found ================= */
    gear(a, mk) { if (!a.slots.length) return [{ ...mk('pistol'), res: G.ENDLESS }]; for (const s of a.slots) { const n = Math.min(s.w.mag - s.mag, s.res); s.mag += n; if (s.res < G.ENDLESS) s.res -= n; } return a.slots; }
    spawned(a) { const i = a.slots.findIndex((s) => N.GUNS.indexOf(s.id) === a.gun), k = a.bot ? a.slots.indexOf(this.best(a)) : i < 0 ? a.slots.length - 1 : i; a.gun = N.GUNS.indexOf(a.slots[k].id); a.kept = true; }
    full(s) { return s.mag >= s.w.mag && s.res >= (s.id === 'pistol' ? G.ENDLESS : s.w.reserve); }
    refill(s) { s.mag = s.w.mag; s.res = s.id === 'pistol' ? G.ENDLESS : s.w.reserve; }
    send(a, cur, fresh) { if (!a.bot) this.A.room.send(a.id, { t: 'gear', s: this.A.slotMsg(a), i: cur, f: fresh ? 1 : 0 }); }
    // Take a gun off the ground. i: which of their guns the player is holding.
    take(a, d, i) {
      const A = this.A; if (!d || d.power || d.supply || !A.near(a, d, 2.8)) return A.sync(a); if (G.meleeRank(d.id) >= 0) return this.takeMelee(a, d); const have = a.slots.find((s) => s.id === d.id); if (have) { if (this.full(have)) return A.sync(a); A.takeDrop(d.n); this.refill(have); a.reload = null; return this.send(a, -1); }
      A.takeDrop(d.n); const w = d.up ? G.upgraded(d.id) : G.WEAPONS[d.id], s = { id: d.id, w, up: d.up, mag: clamp(d.mag, 0, w.mag), res: clamp(d.res, 0, w.reserve) }; let k = a.slots.length; if (k > 2) { k = i === 1 || i === 2 ? i : a.found || 2; const o = a.slots[k]; a.slots[k] = s; this.lay(o.id, a, { mag: o.mag, res: o.res, up: o.up }); } else a.slots.push(s); a.reload = null; if (!a.bot) A.change(a, k, true); /* bots choose for themselves: Mind.arm */ this.send(a, k, true);
    }
    // A melee weapon takes the place of the knife, or of the one they had, which stays behind. It is never in the way of a gun.
    takeMelee(a, d) { const A = this.A, had = a.melee; if (a.bot || (had && had.id === d.id && (had.up || !d.up))) return A.sync(a); A.takeDrop(d.n); if (had) this.lay(had.id, a, { up: had.up }); this.wield(a, { id: d.id, up: !!d.up }, true); }
    // Everybody is told what someone fights with, so that they see it in their hand. Null is the knife.
    wield(a, m, fresh) { a.melee = m; a.swingAt = 0; this.all({ t: 'mel', id: a.id, w: m ? m.id : '', u: m && m.up ? 1 : 0, f: fresh ? 1 : 0 }); }
    // Walking over something: power-ups always, guns only as ammo for one they already carry.
    pick(a, d) { if (!d || !this.A.near(a, d, 2.2)) return; if (d.power) return this.power(d.id, a, d); if (d.supply) return this.supply(a, d); const s = a.slots.find((q) => q.id === d.id); if (s && !this.full(s)) this.take(a, d, 0); }

    /* ================= drops and power-ups ================= */
    dropMsg(d) { return { t: 'drop', n: d.n, g: d.power || d.supply ? '' : d.id, w: d.power ? d.id : undefined, u: d.supply ? d.id : undefined, x: d.x, y: d.y, z: d.z, mag: d.mag, res: d.res, p: d.up && G.meleeRank(d.id) >= 0 ? 1 : undefined, l: Math.round((d.until - this.A.time) * 10) / 10 }; }
    // by: the player who got the kill. A zombie can leave several things, which are laid out side by side.
    // only: nothing but the weapon of a Tank (a Nuke got it)
    drop(z, by, only) {
      const own = by && by.melee ? by.melee.id : '', r = only ? null : G.rollDrop(own), gun = (r && r.gun) || (z.zed === 'tank' ? G.rollGun(own) : ''), out = []; /* a Tank always leaves a weapon */ if (gun) { this.rolls.gun++; out.push([gun]); } if (r && r.power) { this.rolls.power++; out.push([r.power, { power: true }]); }
      if (!only) for (const k of G.rollSupplies(!!by && G.lowOnAmmo(this.ammoOf(by)))) { this.rolls[k]++; out.push([k, { supply: true }]); } if (!out.length) return;
      const p = this.floor(z), near = [...this.A.drops.values()].filter((d) => Math.hypot(d.x - p.x, d.z - p.z) < 4 && Math.abs(d.y - p.y) < 1.5); for (const [id, o] of out) near.push(this.lay(id, this.spot(p, near), { ...o, put: true }));
    }
    // Put something on the ground where people can walk to it.
    lay(id, at, o = {}) {
      const A = this.A, w = G.WEAPONS[id], p = o.put ? at : this.floor(at);
      const d = { n: A.dropId++, id, power: !!o.power, supply: !!o.supply, up: o.up, x: p.x, y: p.y, z: p.z, mag: !w ? 0 : o.mag === undefined ? w.mag : o.mag, res: !w ? 0 : o.res === undefined ? w.reserve : o.res, born: A.time, until: A.time + S.DROPS.STAYS }; A.drops.set(d.n, d); A.room.all(A.dropMsg(d)); return d;
    }
    stepDrops() { const A = this.A, T = S.TEAM; for (const d of [...A.drops.values()]) for (const a of A.actors.values()) if (a.bot && a.alive && A.near(a, d, 1.2)) { if (d.power ? A.time - d.born > T.BOT_TAKES_POWER_AFTER : this.wants(a, d)) { if (d.power) this.power(d.id, a, d); else if (d.supply) this.supply(a, d); else { this.take(a, d, 0); a.bot.arm(); } break; } } }
    ammoOf(a) { return G.ammoFor(a.slots, a.slots.findIndex((s) => N.GUNS.indexOf(s.id) === a.gun), a.found); }
    // Ammo or a grenade for the one player who walked over it. Someone who has no use for it leaves it for the others.
    supply(a, d) {
      const A = this.A, D = S.DROPS; if (!A.drops.has(d.n)) return;
      if (d.id === 'nade') { const n = Math.min(D.GRENADE.gives, D.GRENADE.most - a.lethal); if (n <= 0) return; A.takeDrop(d.n); a.lethal += n; if (!a.bot) A.room.send(a.id, { t: 'supply', k: 'nade', n }); return; }
      const s = this.ammoOf(a), n = s ? Math.min(s.w.mag * D.AMMO.gives, s.w.reserve - s.res) : 0; if (n <= 0) return; A.takeDrop(d.n); s.res += n; if (a.bot) a.bot.arm(); else A.room.send(a.id, { t: 'supply', k: 'mags', i: a.slots.indexOf(s), n });
    }
    power(id, by, d) {
      const A = this.A, P = POWER[id], team = this.living(); if (d) { if (!A.drops.has(d.n)) return; A.takeDrop(d.n); } if (P.time) this.on[id] = A.time + P.time; this.all({ t: 'power', k: id, id: by ? by.id : 0, l: P.time || 0 });
      if (id === 'ammo') for (const a of team) { a.slots.forEach((s) => this.refill(s)); a.reload = null; this.send(a, -1); if (a.bot) a.bot.reloadT = 0; }
      if (id === 'health') for (const a of team) a.hp = a.maxHp || 100;
      if (id === 'nuke') { const pay = by && by.alive !== undefined ? by : team[0]; const all = [...this.list.values()], sum = this.nuked(all); if (sum) for (const a of team) A.award(a, sum, 'NUKE', true); for (const z of all) this.slay(z, pay, { k: 'nuke', part: 'blast', blast: true, dx: 0, dy: 0.6, dz: 0 }); }
    }

    /* ================= bots on the team ================= */
    best(a) { const rank = ['zapotron', 'stark', 'lmg', 'ar', 'smg', 'shotgun', 'sniper', 'pistol']; return a.slots.filter((s) => s.mag + s.res > 0).sort((p, q) => rank.indexOf(p.id) - rank.indexOf(q.id))[0] || a.slots[0]; }
    wants(a, d) { if (d.supply) { if (this.A.time - d.born < S.TEAM.BOT_TAKES_SUPPLIES_AFTER) return false; if (d.id === 'nade') return a.lethal < S.DROPS.GRENADE.most; const s = this.ammoOf(a); return !!s && s.res < s.w.reserve * 0.5; } return !d.power && G.meleeRank(d.id) < 0 && this.A.time - d.born > S.TEAM.BOT_TAKES_GUN_AFTER && d.id !== 'zapotron' && d.id !== 'stark' && a.slots.length < 2; } // the two special guns and the melee weapons are left for people
    botReload(m) { const s = m.slot, n = Math.min(s.w.mag - s.mag, s.res); s.mag += n; if (s.res < G.ENDLESS) s.res -= n; m.arm(); }
    // Bots stay around the people, fetch what nobody else took, and otherwise look for zombies near by.
    goal(a) {
      const A = this.A, mates = this.living().filter((o) => o !== a), people = mates.filter((o) => !o.bot); let best = null, bd = 26; for (const d of A.drops.values()) { const f = nav.nearest(d.x, d.y, d.z, 2); if (f < 0 || Math.abs(nav.Y[f] - d.y) > 0.6) continue; if (!(d.power ? A.time - d.born > S.TEAM.BOT_TAKES_POWER_AFTER : this.wants(a, d))) continue; const q = Math.hypot(d.x - a.x, d.z - a.z); if (q < bd) { bd = q; best = d; } } if (best) return best;
      const m = people.length ? people.reduce((p, q) => (Math.hypot(q.x - a.x, q.z - a.z) < Math.hypot(p.x - a.x, p.z - a.z) ? q : p)) : null, c = m || (mates.length ? G.pick(mates) : a); for (let k = 0; k < 8; k++) { const q = Math.random() * 6.283, r = G.rand(3, m ? 9 : 14), n = nav.nearest(c.x + Math.cos(q) * r, c.y, c.z + Math.sin(q) * r, 3); if (n >= 0 && Math.abs(nav.Y[n] - c.y) < 1.5) return nav.at(n); } return G.pick(hot);
    }

    /* ================= what the players are told ================= */
    news() { return [this.wave, this.left(), this.state === 'wave' ? 1 : 0, Math.round(Math.max(0, this.timer) * 10) / 10, Math.round(this.A.time * 100) / 100]; } // in every snapshot
    pack() { const out = [], T = this.A.time; for (const z of this.list.values()) out.push([z.id, KINDS.indexOf(z.zed), Math.round(z.x * 100), Math.round(z.y * 100), Math.round(z.z * 100), Math.round(z.yaw * 100), z.act | (z.buff > T ? ACT.BUFF : 0), ...(z.zed === 'tank' ? [Math.ceil((z.hp / z.maxHp) * 100)] : z.crest === undefined ? [] : [-1]), ...(z.crest === undefined ? [] : [Math.round(z.crest * 100), Math.round(this.edge(z) * 100)])]); return out; } // climbing: how high the edge is and how far it is in front.  // a Tank's health is shown while aiming at it
    hello() { const T = this.A.time; return { at: T, on: Object.keys(this.on).map((k) => [k, Math.round((this.on[k] - T) * 10) / 10]), acid: this.puddles.map((p) => [p.x, p.y, p.z, p.src.K.puddleSize, Math.max(0.1, p.until - T)]) }; }
  }
  Object.assign(Horde.prototype, G.climbing({ W, nav, routes: R })); Horde.routes = R; return Horde; };
})();
