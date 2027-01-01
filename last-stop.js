// last-stop.js - the rules of the Zombies mode at the Last Stop truck stop: rounds, points, doors, boards, things to buy, power,
// perks, the upgrade machine and the blackout. It builds on the zombies in horde.js.
// The server (or the browser, in single-player) decides all of it. Every number is in last-stop-settings.js.
(function () {
  const G = globalThis.G, N = G.NET, L = G.LAST_STOP, S = G.ZOMBIES, V = L.ROUNDS, KINDS = G.ZED_KINDS, clamp = G.clamp;

  /* ================= rounds, as plain sums ================= */
  const isDogRound = (n) => n % L.DOGS.EVERY === 0;
  // Every 7th round, and one later when that is a dog round.
  const isBlackout = (n) => { const E = L.BLACKOUT.EVERY; return (n % E === 0 && !isDogRound(n)) || (n > 1 && (n - 1) % E === 0 && isDogRound(n - 1)); };
  const tanksIn = (n) => { const T = V.TANKS; k = (n - T.firstRound) / T.everyRounds; return k < 0 || k % 1 ? 0 : T.count[Math.min(k, T.count.length - 1)]; };
  const roundSize = (n, people) => Math.max(1, Math.round((V.ZOMBIES_IN_ROUND_1 + V.MORE_EACH_ROUND * (n - 1)) * (isDogRound(n) ? L.DOGS.SIZE : 1) * (1 + V.MORE_PER_EXTRA_PERSON * (Math.max(1, people) - 1))));
  const byPeople = (list, people) => list[clamp(people, 1, list.length) - 1];
  // How many may be on the map at once, and the seconds between two arrivals (each one up to 30% sooner or later).
  const mostAlive = (n, people) => (isDogRound(n) ? L.DOGS.MOST_ALIVE : n >= V.MOST_ALIVE_FROM ? byPeople(V.MOST_ALIVE, people) : Math.min(V.MOST_ALIVE[0], V.MORE_ALIVE_AT_START + V.MORE_ALIVE_EACH_ROUND * (n - 1)));
  const spawnGap = (n, people) => (isDogRound(n) ? G.along(L.DOGS.SPAWN_EVERY, n) : G.lerp(V.SPAWN_EVERY, V.SPAWN_FASTEST, Math.min(1, (n - 1) / Math.max(1, V.SPAWN_FASTEST_FROM - 1)))) * byPeople(V.SPAWN_TIMES, people);
  const tankHealth = (people) => 1 + V.TANKS.healthPerExtraPerson * (Math.max(1, people) - 1);
  // How many times its health of round 1 a zombie has: evenly more at first, later each round a little more than the one before. A Tank stays with the first way.
  const healthIn = (n, kind) => { const E = V.HEALTH_STEADY_TO, k = 1 + V.HEALTH_EACH_ROUND * ((kind === 'tank' ? n : Math.min(n, E)) - 1); return kind === 'tank' || n <= E ? k : k * Math.pow(V.HEALTH_LATER, n - E); };
  // Which zombies a round is made of, in a random order. First rounds, shares and limits of the specials are in zombie-settings.js.
  const planRound = (n, people) => {
    const total = roundSize(n, people), out = []; if (isDogRound(n)) return Array.from({ length: total }, () => 'dog');
    for (let i = tanksIn(n); i > 0 && out.length < total; i--) out.push('tank');
    for (const k of KINDS) { const K = S.TYPES[k]; if (k === 'walker' || k === 'tank' || k === 'dog' || V.NOT_USED.includes(k) || n < K.firstWave) continue; const share = K.share * (0.6 + 0.4 * Math.min(1, (n - K.firstWave) / 5)); let q = Math.floor(total * share); if (!q && (total * K.share >= 1 || K.maxAlive)) q = 1; for (; q > 0 && out.length < total; q--) out.push(k); }
    while (out.length < total) out.push('walker'); for (let i = out.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [out[i], out[j]] = [out[j], out[i]]; } return out;
  };
  G.stopRounds = { isDogRound, isBlackout, tanksIn, roundSize, mostAlive, spawnGap, tankHealth, healthIn, planRound };

  /* ================= upgraded guns ================= */
  const made = {}; // one shared copy per gun
  G.upgraded = (id) => {
    if (made[id]) return made[id]; const w = G.WEAPONS[id], U = L.UPGRADE, mag = Math.round(w.mag * U.magazine), hit = (d) => d.map((v) => v * U.damage);
    const u = (made[id] = { ...w, name: w.name + ' ' + U.suffix, up: true, mag, dmg: hit(w.dmg) }); if (w.modes) u.modes = w.modes.map((m) => ({ ...m, name: u.name, up: true, mag, dmg: hit(m.dmg) })); return G.setFeel(u, true); // gun-settings.js
  };
  G.weaponOf = (id, up) => (up ? G.upgraded(id) : G.WEAPONS[id]);
  // What something costs this player right now, and what they would get. Both the server and the player's own screen ask this.
  // p: { slots, perks, cash }   s: { power, open }   held: the gun in their hands
  G.stopOffer = (u, p, s, held) => {
    const P = L.PRICES, all = (g) => g.mag >= g.w.mag && g.res >= (g.id === 'pistol' ? G.ENDLESS : g.w.reserve);
    if (u.t === 'door') return s.open.has(u.id) ? null : { price: P.DOORS[u.id], what: 'door' };
    if (u.t === 'gun') { const have = p.slots.find((g) => g.id === u.id); return have ? { price: Math.round(P.GUNS[u.id] * P.AMMO), what: 'ammo', no: all(have) ? 'full' : '' } : { price: P.GUNS[u.id], what: 'gun' }; }
    if (u.t === 'power') return s.power ? null : { price: P.POWER, what: 'power' };
    if (u.t === 'perk') return { price: P.PERK, what: 'perk', no: p.perks[u.id] ? 'have' : s.power ? '' : 'power' };
    if (u.t === 'upgrade') return { price: held && held.w.melee ? G.ZOMBIES.MELEE.UPGRADE_PRICE[held.w.rarity] : P.UPGRADE, what: 'upgrade', no: !s.power ? 'power' : held && held.w.up ? 'done' : '' }; return null; // held: { w } of the gun in hand or of the melee weapon
  };

  // Standing inside, right in front of a window? Returns its number or -1. Asked here and on the player's own screen.
  const inFront = (p, w) => { const x = w.axis === 'x', far = (x ? p.z - w.at : p.x - w.at) * -w.out, side = Math.abs((x ? p.x : p.z) - (w.s0 + w.s1) / 2); return far > -0.2 && far < L.WINDOWS.REPAIR_WITHIN && side < 1.5 && Math.abs(p.y) < 1; };
  G.stopWindowNear = (p, windows) => windows.findIndex((w) => inFront(p, w));
  // Close enough to buy or use something, and on the right side of the wall it hangs on?
  G.stopReach = (p, u, more) => Math.hypot(p.x - u.x, p.z - u.z) < L.USE_WITHIN + more + (u.t === 'door' ? u.w / 2 : 0) && Math.abs(p.y + 1 - u.y) < 2.2 && (u.t === 'door' || (p.x - u.x) * u.nx + (p.z - u.z) * u.nz > -0.25);

  /* ================= the mode ================= */
  G.makeStop = (Horde, { W, nav, map, doors, setDoor }) => {
    const R = Horde.routes, HOLES = R.holes, B = L.WINDOWS, ACT = G.ZED_ACT, mid = (h) => (h.axis === 'x' ? { x: (h.s0 + h.s1) / 2, z: h.at } : { x: h.at, z: (h.s0 + h.s1) / 2 });
    // Where the zombies of each window come from: places outside it, a few steps away.
    const outside = HOLES.map((h, i) => { const w = map.windows[i], c = mid(h), out = []; for (let k = 0; k < R.n; k++) { if (!R.can[k] || Math.abs(R.Y[k]) > 0.3) continue; const far = (h.axis === 'x' ? R.Z[k] - h.at : R.X[k] - h.at) * w.out, side = Math.abs(h.axis === 'x' ? R.X[k] - c.x : R.Z[k] - c.z); if (far > 1.6 && far < 4.6 && side < 4.5 && !G.stopArea(R.X[k], R.Z[k]) && R.pen[k] < 0.6) out.push(k); } return out; });

    // Where loot may lie: open floor that people can walk to, with room to stand over it and more floor of the same height around it. So never in a wall,
    // on a roof, on top of something, under something, on stairs or in a doorway. (Whether that part of the map is open yet is asked at the time.)
    const flat = []; for (let q = 0; q < nav.n; q++) if (nav.reach[q] && W.within(nav.X[q], nav.Z[q]) && G.stopArea(nav.X[q], nav.Z[q]) && Math.abs(W.ground(nav.X[q], nav.Z[q], 0.05, nav.Y[q] + 0.1) - nav.Y[q]) < 0.05 && W.fits(nav.X[q], nav.Y[q], nav.Z[q], 0.3, 1.75, 0.06)) flat.push(q);
    const byCell = new Map(), cell = (x, z) => Math.floor(x) * 1000 + Math.floor(z), around = (x, z, far) => { const out = [], k = Math.ceil(far); for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) for (const q of byCell.get(cell(x + i, z + j)) || []) if (Math.hypot(nav.X[q] - x, nav.Z[q] - z) <= far) out.push(q); return out; };
    const file = (l) => { byCell.clear(); for (const q of l) { const k = cell(nav.X[q], nav.Z[q]); if (!byCell.has(k)) byCell.set(k, []); byCell.get(k).push(q); } }; file(flat);
    file(flat.filter((q) => around(nav.X[q], nav.Z[q], 1.01).filter((o) => Math.abs(nav.Y[o] - nav.Y[q]) < 0.03).length >= 7));
    // The floor inside each window, best place first: a step or two into the room, straight in front of it.
    const inside = map.windows.map((w) => { const X = w.axis === 'x', m = (w.s0 + w.s1) / 2, x = X ? m : w.at - w.out * 1.6, z = X ? w.at - w.out * 1.6 : m; return around(x, z, 3).filter((q) => G.stopArea(nav.X[q], nav.Z[q]) === w.area && Math.abs(nav.Y[q]) < 0.05 && W.clear(X ? m : w.at - w.out * 0.3, 1.5, X ? w.at - w.out * 0.3 : m, nav.X[q], 1.5, nav.Z[q], G.MASK.MOVE)).sort((a, b) => Math.hypot(nav.X[a] - x, nav.Z[a] - z) - Math.hypot(nav.X[b] - x, nav.Z[b] - z)); });
    G.stopLoot = { around, inside }; // for looking at from outside

    class Stop extends Horde {
      constructor(arena) { super(arena); this.timer = V.FIRST_ROUND_AFTER; this.open = new Set(); this.mains = false; this.wood = HOLES.map(() => B.BOARDS); this.darkTill = 0; this.gifts = new Set(); this.areas = new Set(['diner']); }
      // Rooms share one copy of the map: put this room's doors and boards in place.
      enter() { for (const d of doors) setDoor(d, this.open.has(d.id)); HOLES.forEach((h, i) => (h.boards = this.wood[i])); }
      get dark() { return this.A.time < this.darkTill; }

      /* ---------- people ---------- */
      joined(a) { a.cash = L.TEAM.START_POINTS; a.perks = {}; a.drink = null; a.heads = 0; a.planks = 0; a.plankAt = -9; a.lethal = L.TEAM.START_GRENADES; a.maxHp = L.TEAM.HEALTH; }
      table() { return [...this.A.actors.values()].map((a) => [a.id, a.kills, a.deaths, a.assists, a.score, a.heads || 0]); }
      gear(a, mk) { a.maxHp = L.TEAM.HEALTH * (a.perks.health ? L.PERKS.health.health : 1); return super.gear(a, mk); }
      fell(t, src, info) { if (t.drink) { t.cash += t.drink.price; this.A.room.send(t.id, { t: 'refund', id: t.drink.id, n: t.drink.price }); t.drink = null; } /* died before the can was empty */ t.perks = {}; t.maxHp = L.TEAM.HEALTH; if (!t.bot) this.A.room.send(t.id, { t: 'perks', p: [] }); super.fell(t, src, info); }
      quickSwitch(a) { return !!(a.perks && a.perks.reload && L.PERKS.reload.noSwitchDelay); }
      size() { return this.people().filter((a) => !a.spec).length; } // bots do not make a round bigger

      /* ---------- rounds ---------- */
      begin(n) {
        const A = this.A; this.wave = n; this.state = 'wave'; this.queue = planRound(n, this.size()); this.spawnT = 0; this.missed = 0; this.waveAt = A.time; for (const a of A.actors.values()) { a.planks = 0; if (!a.alive) a.respawnAt = Infinity; }
        this.all({ t: 'wave', n, z: this.queue.length, k: KINDS.filter((k) => k !== 'walker' && !V.NOT_USED.includes(k) && S.TYPES[k].firstWave === n && k !== 'tank'), tank: this.queue.filter((k) => k === 'tank').length, dog: isDogRound(n) ? 1 : 0 });
        if (isBlackout(n)) { this.darkTill = A.time + L.BLACKOUT.TIME; this.all({ t: 'dark', on: 1, l: L.BLACKOUT.TIME }); }
      }
      cleared() {
        const A = this.A; this.state = 'break'; this.timer = V.BREAK; this.all({ t: 'clear', n: this.wave, gap: V.BREAK });
        const late = this.people().filter((a) => a.spec); for (const a of late) a.spec = false; while (A.actors.size > (A.places || A.cfg.max) && A.dismiss([...A.actors.values()])) { /* a bot makes room for each person who joined */ } A.fill();
        for (const a of A.actors.values()) if (!a.alive) a.respawnAt = A.time;
      }
      step(dt, now) { if (this.darkTill && !this.dark) { this.darkTill = 0; this.all({ t: 'dark', on: 0 }); } for (const a of this.A.actors.values()) if (a.drink && this.A.time >= a.drink.till) this.drunk(a); super.step(dt, now); }
      spawner(dt, now) {
        if (this.state !== 'wave' || !this.queue.length) return; const people = this.size(), most = mostAlive(this.wave, people); this.spawnT -= dt; if (this.spawnT > 0 || this.list.size >= most) return;
        const alive = {}; for (const z of this.list.values()) alive[z.zed] = (alive[z.zed] || 0) + 1; const i = this.queue.findIndex((k) => (alive[k] || 0) < (S.TYPES[k].maxAlive || 1e9)); if (i < 0) return;
        const p = this.place(this.queue[i]); if (!p) { this.missed += dt; return; } const k = this.queue.splice(i, 1)[0]; this.add(k, p, now); this.missed = 0;
        this.spawnT = spawnGap(this.wave, people) * G.rand(0.7, 1.3);
      }
      add(kind, p, now) {
        const z = super.add(kind, p, now); z.hp = z.maxHp = Math.round(z.K.health * healthIn(this.wave, kind) * (kind === 'tank' ? tankHealth(this.size()) : 1)); if (p.hole !== undefined) z.home = p.hole; return z;
      }
      boosts(z) { return [...super.boosts(z), this.dark ? L.BLACKOUT.ZOMBIE_SPEED : 1]; }
      walkerHealth() { return S.TYPES.walker.health * healthIn(this.wave); }

      /* ---------- where they come from: outside a window, or up through the ground of an opened area ---------- */
      stepAreas() { const A = this.areas; A.clear(); A.add('diner'); for (let k = 0; k < doors.length; k++) for (const d of doors) if (this.open.has(d.id) && d.joins.some((a) => A.has(a))) for (const a of d.joins) A.add(a); }
      opened(x, z) { const a = G.stopArea(x, z); return !a || this.areas.has(a); }
      free(x, y, z) { for (const o of this.list.values()) if (Math.hypot(o.x - x, o.z - z) < 1 && Math.abs(o.y - y) < 1) return false; return true; }
      place(kind) {
        const P = L.SPAWNING, T = this.living(), D = this.flow.now.d; if (!T.length) return null; this.targets = T; const ground = kind === 'tank' || Math.random() > P.AT_WINDOWS || this.missed > 1.5; // Tanks are too big to come in quickly through a window
        if (!ground) { const near = HOLES.map((h, i) => { const c = mid(h); return { i, d: Math.min(...T.map((t) => Math.hypot(t.x - c.x, t.z - c.z) + Math.abs(t.y) * 3)) }; }).filter((q) => this.areas.has(map.windows[q.i].area) && outside[q.i].length).sort((a, b) => a.d - b.d), l = near.filter((q) => q.d < P.WINDOW_WITHIN), pick = l.length ? l : near.slice(0, 2);
          for (let k = 0; k < 8 && pick.length; k++) { const q = pick[Math.min(pick.length - 1, (Math.random() * Math.random() * pick.length * 1.4) | 0)], c = G.pick(outside[q.i]); if (!(D[c] < 1e6) || !this.free(R.X[c], R.Y[c], R.Z[c])) continue; return { x: R.X[c], y: R.Y[c], z: R.Z[c], hole: q.i }; } }
        for (let k = 0; k < 16; k++) {
          const t = G.pick(T), a = Math.random() * 6.283, r = Math.sqrt(G.rand(P.GROUND_CLOSEST ** 2, P.GROUND_FARTHEST ** 2)), q = nav.nearest(t.x + Math.cos(a) * r, Math.random() < 0.6 ? 0 : t.y, t.z + Math.sin(a) * r, 3); if (q < 0 || !(D[q] < 90) || nav.pen[q] > 0.6) continue; const p = nav.at(q), area = G.stopArea(p.x, p.z);
          if (!area || !this.areas.has(area) || p.y > 1.5 || T.some((o) => Math.hypot(o.x - p.x, o.z - p.z) + Math.abs(o.y - p.y) < P.GROUND_CLOSEST)) continue; if (this.missed < 1.5 && k < 11 && this.seen(p) && this.inView(p)) continue; if (!this.free(p.x, p.y, p.z)) continue; return p;
        }
        return null;
      }

      /* ---------- where loot lands ---------- */
      // Right there if people can get to it, else on the floor inside the nearest window of an open part of the map. Every drop goes through here:
      // guns, power-ups, ammo, grenades and the Max Ammo of a dog round.
      floor(at) { return this.close(at) || this.atWindow(at); }
      close(at) {
        if (!W.within(at.x, at.z) || !this.opened(at.x, at.z)) return null; const y = W.ground(at.x, at.z, 0.2, at.y + 0.4); let best = -1, bd = 1e9;
        for (const q of around(at.x, at.z, 4.5)) { const X = nav.X[q], Y = nav.Y[q], Z = nav.Z[q], d = Math.hypot(X - at.x, Z - at.z) + Math.abs(Y - y) * 0.5; if (d >= bd || Y > at.y + 0.5 || !this.opened(X, Z) || !W.clear(at.x, at.y + 0.5, at.z, X, at.y + 0.5, Z, G.MASK.MOVE) || !W.clear(X, at.y + 0.5, Z, X, Y + 0.5, Z, G.MASK.MOVE)) continue; bd = d; best = q; }
        if (best < 0) return null; const p = nav.at(best); return Math.abs(p.y - y) < 0.05 && Math.hypot(p.x - at.x, p.z - at.z) < 0.4 && W.fits(at.x, y, at.z, 0.3, 1.75, 0.06) ? { x: at.x, y, z: at.z } : p;
      }
      atWindow(at) {
        let best = -1, bd = 1e9; map.windows.forEach((w, i) => { const c = mid(w), d = Math.hypot(c.x - at.x, c.z - at.z); if (d < bd && this.areas.has(w.area) && inside[i].length) { bd = d; best = i; } });
        return nav.at(inside[best][0]);
      }
      // Several things from one zombie, or things already lying there: side by side, a step apart.
      spot(p, near) {
        const room = (x, z) => near.reduce((m, d) => Math.min(m, Math.abs(d.y - p.y) < 1.5 ? Math.hypot(d.x - x, d.z - z) : 9), 9); let best = p, most = room(p.x, p.z), bd = 1e9; if (most >= 1) return p;
        for (const q of around(p.x, p.z, 3.4)) { const X = nav.X[q], Y = nav.Y[q], Z = nav.Z[q], m = Math.min(1, room(X, Z)), d = Math.hypot(X - p.x, Z - p.z); if (m < most || (m === most && d >= bd) || Math.abs(Y - p.y) > 0.3 || !this.opened(X, Z) || !W.clear(p.x, p.y + 0.6, p.z, X, Y + 0.6, Z, G.MASK.MOVE)) continue; most = m; bd = d; best = nav.at(q); }
        return best;
      }

      /* ---------- windows ---------- */
      blocked(w) { return !!w.hole && this.wood[w.hole.i] > 0; }
      setWood(i, n, by) { this.wood[i] = HOLES[i].boards = n; this.all({ t: 'wood', i, n, id: by ? by.id : 0 }); }
      // A zombie with boards in front of it: it tears them off one by one, and claws through the gaps at anyone who stands too close.
      tear(z, dt, T) {
        const g = z.go, w = g.w, i = w.hole.i, K = z.K; if (z.act === ACT.CLAW && z.clawing) { if (!z.done && z.actT <= 0) { z.done = true; z.actT = 0.3; for (const t of this.targets) if (t === z.prey && t.alive && Math.hypot(t.x - z.x, t.z - z.z) < K.reach + 0.55) this.bite(z, t); } else if (z.done && z.actT <= 0) { z.act = ACT.CLIMB; z.clawing = false; z.next = T + K.every; } return; }
        if (T < z.stun) return; const near = z.zed === 'exploder' ? null : this.targets.find((t) => t.alive && Math.hypot(t.x - z.x, t.z - z.z) < K.reach + 0.35 && Math.abs(t.y - z.y) < 1.2);
        if (near && T > z.next) { z.prey = near; z.clawing = true; this.doing(z, ACT.CLAW, K.windup); return; }
        z.act = ACT.CLAW; const every = z.zed === 'tank' ? B.TEAR_TANK : z.zed === 'dog' ? B.TEAR_DOG : B.TEAR_EVERY; g.tear = (g.tear || 0) + dt; if (g.tear >= every) { g.tear = 0; this.setWood(i, this.wood[i] - 1); } if (this.wood[i] <= 0) { z.act = ACT.CLIMB; z.clawing = false; }
      }
      plank(a, i) {
        const T = this.A.time, h = HOLES[i]; if (!h || a.bot || a.drink || this.wood[i] >= B.BOARDS || T - a.plankAt < B.REPAIR_EVERY * 0.75 || !inFront(a, map.windows[i])) return; for (const z of this.list.values()) if (z.go && z.go.w.hole === h && z.go.step !== 'wall') return; // someone is climbing through
        a.plankAt = T; this.setWood(i, this.wood[i] + 1, a); if (a.planks < L.POINTS.BOARDS_MOST_A_ROUND) { const n = Math.min(L.POINTS.BOARD, L.POINTS.BOARDS_MOST_A_ROUND - a.planks); a.planks += n; this.A.award(a, n, 'BOARD'); this.A.room.send(a.id, { t: 'boards', n: a.planks, full: a.planks >= L.POINTS.BOARDS_MOST_A_ROUND ? 1 : 0 }); }
      }

      /* ---------- points ---------- */
      worth(n, kill) { return n * (this.on.double ? 2 : kill && this.dark ? L.BLACKOUT.POINTS : 1); } // never both
      hurt(z, amt, src, info) { const was = z.hp; super.hurt(z, amt, src, info); if (z.alive && z.hp < was && src && !src.zed && !src.gone && src.alive !== undefined) this.A.award(src, this.worth(L.POINTS.HIT), ''); }
      reward(z, src, info, head) { if (head) src.heads++; this.A.award(src, this.worth(z.zed === 'tank' ? L.POINTS.TANK_KILL : head ? L.POINTS.HEADSHOT_KILL : info.melee || info.k === 'knife' ? Math.round(L.POINTS.KILL * S.MELEE.KILL_POINTS) : L.POINTS.KILL, true), head ? 'HEADSHOT' : info.k === 'knife' ? 'KNIFE KILL' : info.melee ? (info.arc ? 'LIGHTNING KILL' : G.meleeOf(info.k).name + ' KILL') : info.blast ? 'BLOWN UP' : z.zed === 'walker' ? 'ZOMBIE KILLED' : z.K.name.toUpperCase() + ' KILLED', true); }
      assisted() { /* hits are paid at once, so there is nothing more to pay */ }
      nuked() { return L.POINTS.NUKE * (this.on.double ? 2 : 1); }
      // The last dog of a dog round always leaves Max Ammo.
      slay(z, src, info) { const last = isDogRound(this.wave) && !this.queue.length && this.list.size === 1 && this.list.has(z.id); super.slay(z, src, info); if (last && !this.gifts.has(this.wave) && !this.A.over) { this.gifts.add(this.wave); const p = this.floor(z), d = this.lay(L.DOGS.LAST_ONE_DROPS, this.spot(p, [...this.A.drops.values()]), { power: true, put: true }); d.until += 30; } }

      /* ---------- buying and using ---------- */
      // melee: at the upgrade machine, the melee weapon instead of the gun in hand.
      use(a, id, i, melee) {
        const A = this.A, u = map.use.find((q) => q.id === id), no = (why) => { if (!a.bot) A.room.send(a.id, { t: 'no', id, why }); }; if (!u || a.bot || a.drink || !G.stopReach(a, u, 0.8)) return; // a second press while the first can is being drunk buys nothing
        if (melee && (u.t !== 'upgrade' || !a.melee)) return; const held = melee ? { w: G.meleeOf(a.melee.id, a.melee.up) } : a.slots[i | 0] || a.slots[0], o = G.stopOffer(u, a, { open: this.open, power: this.mains }, held); if (!o) return no('gone'); if (o.no) return no(o.no); if (a.cash < o.price) return no('points');
        a.cash -= o.price; A.room.send(a.id, { t: 'bought', id, what: o.what, price: o.price });
        if (o.what === 'door') { this.open.add(id); setDoor(doors.find((d) => d.id === id), true); this.stepAreas(); this.flowT = 0; this.all({ t: 'door', id, by: a.id }); }
        else if (o.what === 'power') { this.mains = true; this.all({ t: 'mains', by: a.id }); }
        else if (o.what === 'ammo') { this.refill(a.slots.find((s) => s.id === id)); a.reload = null; this.send(a, -1); }
        else if (o.what === 'gun') { const w = G.WEAPONS[id], s = { id, w, mag: w.mag, res: w.reserve }; let k = a.slots.length; if (k > 2) { k = i === 1 || i === 2 ? i : a.found || 2; a.slots[k] = s; } else a.slots.push(s); a.reload = null; A.change(a, k, true); this.send(a, k, true); }
        else if (o.what === 'perk') { a.drink = { id, price: o.price, till: A.time + L.DRINK_TIME }; a.reload = null; a.zapAt = performance.now() + L.DRINK_TIME * 1000; this.all({ t: 'drink', id: a.id, p: id, l: L.DRINK_TIME }); }
        else if (o.what === 'upgrade' && melee) this.wield(a, { id: a.melee.id, up: true }, true);
        else if (o.what === 'upgrade') { held.w = G.upgraded(held.id); held.up = true; this.refill(held); A.change(a, a.slots.indexOf(held), true); this.send(a, a.slots.indexOf(held), true); }
      }

      // The can is empty: now the perk works.
      drunk(a) { const id = a.drink.id; a.drink = null; a.perks[id] = true; if (id === 'health') { a.maxHp = L.TEAM.HEALTH * L.PERKS.health.health; a.hp = a.maxHp; } this.A.room.send(a.id, { t: 'perks', p: Object.keys(a.perks) }); }

      hello() { const T = this.A.time; return { ...super.hello(), stop: { drinks: [...this.A.actors.values()].filter((a) => a.drink).map((a) => [a.id, a.drink.id, a.drink.till - T]), open: [...this.open], mains: this.mains ? 1 : 0, wood: this.wood, dark: this.dark ? Math.round((this.darkTill - T) * 10) / 10 : 0 } }; }
      mine(a) { return { cash: a.cash, boards: a.planks, perks: Object.keys(a.perks), maxHp: a.maxHp }; }
    }
    return Stop;
  };
})();
