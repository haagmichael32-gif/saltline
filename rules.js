// rules.js - numbers and formulas shared by the game in the browser and the online server (server.js).
(function () {
  const G = globalThis.G, N = (G.NET = {}), clamp = G.clamp;

  /* ---------- healing, in every mode ---------- */
  // How fast lost health comes back by itself, for every player and bot, online and offline.
  // 1 = the original speed (38 health a second), 0.8 = 20% slower, 0.5 = half as fast. Maximum health and the wait before it starts are not affected.
  N.HEALING_SPEED = 0.8;

  /* ---------- grenades, in every mode ---------- */
  // Times are in seconds, counted from the moment the grenade leaves the hand. Holding the key longer before throwing uses up some of the frag's time.
  G.GRENADES = {
    FRAG_EXPLODES_AFTER: 2.0,  // it was 3.4
    FLASH_EXPLODES_AFTER: 1.0, // flashbang; it was 1.5
    BOTS_RUN_WITH_LEFT: 1.3,   // enemy bots start running from a frag when this much time is left
  };

  /* ---------- the knife ---------- */
  // Every mode except Zombies, which has its own (MELEE.KNIFE in zombie-settings.js), and One Shot, which has none. Seconds and metres.
  N.KNIFE = {
    damage: 150,      // a player has 100 health
    swing: 0.58,      // from one stab to the next when it hits...
    miss: 0.80,       // ...and when it hits nobody
    lands: 0.14,      // from pressing the key to the hit
    reach: 2.5,
    lunge: 3.0,       // you are pulled towards an enemy this near, so that the stab still reaches
    hold: false,      // true: holding the key keeps stabbing. false: one press for every stab
  };
  N.knife = (cfg) => (cfg && cfg.zombies ? G.ZOMBIES.MELEE.KNIFE : N.KNIFE);

  /* ---------- 1v1 ---------- */
  // Rounds of one life. The server runs them (class Duel in arena.js); against a bot offline the same code runs in the browser. Seconds.
  N.DUEL = {
    ROUND: 90,          // how long a round lasts. After that whoever has more health wins it
    REVEAL: 20,         // for the last seconds of a round both see where the other is
    COUNTDOWN: 3,       // before every round
    LOADING: 1.5,       // the first countdown waits this long, so that nobody misses it behind the loading screen
    AFTER: 3.2,         // between the end of a round and the next countdown
    TRADE: 0.3,         // both going down within this time counts as the same moment: bullets that were already flying still land
    ROUNDS_PER_GUN: 2,
    GUNS: ['ar', 'smg', 'shotgun', 'sniper', 'lmg'], // in a new order every match
    GRENADES: 1,        // and no flashbangs
  };

  /* ---------- One Shot ---------- */
  // Everyone has only the sniper rifle, every hit kills, and people jump high and float down. These numbers are used in One Shot and nowhere else.
  N.ONE_SHOT = {
    GUN: 'sniper',    // the only gun; spare ammo never runs out
    JUMP_HEIGHT: 2,   // one jump goes this many times as high as in the other modes, with the low gravity already counted in
    GRAVITY: 0.4,     // people fall with this share of normal gravity. Bullets drop as always
    TOP: 8.5,         // metres: nobody gets higher than this. The highest place to stand is at 6 m
    EDGE: [46.5, 32.5], // metres from the middle of the map to its outer walls
    MAX_AIR: 6,       // seconds: whoever is still in the air after this goes back to where they last stood
  };
  N.GRAVITY = 14; N.JUMP = 5; // people in every other mode: m/s2, and the speed at which a jump leaves the ground
  N.gravity = (cfg) => (cfg && cfg.one ? N.GRAVITY * N.ONE_SHOT.GRAVITY : N.GRAVITY);
  // The speed that takes a jump to exactly JUMP_HEIGHT times the height a normal one reaches at the same frame rate (dt: seconds a step).
  // Bodies move in steps, so a jump really reaches (v - g*dt/2)^2 / 2g. That is set equal to the wanted height and solved for v.
  N.jumpSpeed = (cfg, dt = 0) => { if (!cfg || !cfg.one) return N.JUMP; const g = N.gravity(cfg); return (N.JUMP - (N.GRAVITY * dt) / 2) * Math.sqrt((N.ONE_SHOT.JUMP_HEIGHT * g) / N.GRAVITY) + (g * dt) / 2; };
  N.jumpHeight = (cfg) => ((N.JUMP * N.JUMP) / (2 * N.GRAVITY)) * (cfg && cfg.one ? N.ONE_SHOT.JUMP_HEIGHT : 1);
  /* Loose tyres bounce people: always to the same height, however they got there, so bounces never add up.
     HEIGHT: how many normal jumps high. REACH: from a bounce nobody gets hold of a ledge that a jump from the ground beside the tyres would not reach. */
  N.TIRE = { HEIGHT: 1.5, REACH: 2.25 };
  N.bounceSpeed = (cfg, dt = 0) => { const k = (N.gravity(cfg) * dt) / 2; return (N.jumpSpeed(cfg, dt) - k) * Math.sqrt(N.TIRE.HEIGHT) + k; };
  N.bounceTop = (cfg, t) => t.top + N.jumpHeight(cfg) * N.TIRE.HEIGHT; // where the feet are at the top of a bounce
  N.tireLedge = (cfg, t) => t.y + N.jumpHeight(cfg) + N.TIRE.REACH;
  N.onlyGun = (mk) => [{ ...mk(N.ONE_SHOT.GUN), res: G.ENDLESS }];
  N.outside = (cfg, e) => !!cfg.one && (Math.abs(e.x) > N.ONE_SHOT.EDGE[0] || Math.abs(e.z) > N.ONE_SHOT.EDGE[1] || e.y > N.ONE_SHOT.TOP);
  // Should this AI soldier jump now? Only with headroom, and only when there is somewhere good to land in the direction it is going.
  G.hop = (W, b, now, fight) => {
    if (!b.grounded || now < (b.hopT || 0)) return false; b.hopT = now + 0.5; const cfg = { one: true }, H = N.jumpHeight(cfg), T = 2 * Math.sqrt((2 * H) / N.gravity(cfg)), S = G.MASK.MOVE; if (!W.clear(b.x, b.y + 1.2, b.z, b.x, b.y + 1.9 + H, b.z, S)) return false;
    for (const k of [0.5, 1]) { const x = b.x + b.vx * T * k, z = b.z + b.vz * T * k; if (!W.clear(b.x, b.y + 1.9, b.z, x, b.y + 1.9, z, S)) return false; const g = W.ground(x, z, 0.3, b.y + 0.5); if (g < b.y - 0.8 || !W.fits(x, g, z, 0.34, 1.78, 0.46)) return false; }
    b.hopT = now + (fight ? G.rand(2, 5) : G.rand(3.5, 9)); return true;
  };

  /* ---------- damage rules used in every mode ---------- */
  // How many metres of each material a bullet can pass through.
  G.THIN = { wood: 0.95, metal: 0.12, contain: 0.12, corr: 0.3, grate: 0.16, plasterIn: 0.24, fabric: 0.2, plaster: 0.0 };
  G.ENDLESS = 9999; // spare ammo that never runs out (the pistol in Zombies)
  G.falloff = (w, d) => { const [a, b] = w.dmg, [r0, r1] = w.range; return d <= r0 ? a : d >= r1 ? b : a + (b - a) * ((d - r0) / (r1 - r0)); };
  G.partMult = (w, part) => (part === 'head' ? w.head : part === 'leg' ? 0.88 : part === 'arm' ? 0.92 : 1);
  G.BLAST = { frag: { r: 7.2, dmg: 185, scale: 1 }, barrel: { r: 5.6, dmg: 190, scale: 1.15 }, air: { r: 9, dmg: 240, scale: 1.7 } };
  G.HELO = { name: 'ATTACK HELO', short: 'HELO', dmg: [44, 34], range: [40, 90], head: 1.2 };
  // Kills made by these streaks count as kills but never as progress toward another streak. A barrel they set off counts as theirs.
  G.AIR_KILL = (k) => k === 'air' || k === 'helo';

  /* ---------- the attack helicopter: everything about it in one place ---------- */
  const HE = (G.HELICOPTER = {
    HEALTH: 1500, // how much damage brings it down
    SMOKES_BELOW: 0.5, // share of its health below which it trails smoke
    BURNS_BELOW: 0.22, // and below which it burns
    STAYS: 38, // seconds until it flies home
    FALLS_FOR: 3.2, // seconds from being shot down to the crash
    GUN: [3.45, 1.28], // the muzzle: metres ahead of and below its middle
    BOTS: 0.6, // share of the bots that shoot at an enemy helicopter when no enemy is in sight
    BOT_RANGE: 80, // metres
    // What bullets can hit: rods in its own space [from x, y, z, to x, y, z, radius]; the nose points to -z. The turning rotor lets them through.
    BODY: [[0, -0.1, -3.5, 0, -0.05, 1.7, 1.12], [0, -0.4, -4.2, 0, -0.4, -3.4, 0.55], [-0.75, 1.3, -1.0, -0.75, 1.35, 1.7, 0.42], [0.75, 1.3, -1.0, 0.75, 1.35, 1.7, 0.42], [0, 1.3, -1.6, 0, 1.2, 1.9, 0.5], [0, 0.55, 2.2, 0, 0.6, 7.2, 0.45], [0, 0.7, 7.0, 0, 2.1, 7.8, 0.28], [-2.35, -0.2, 0, 2.35, -0.2, 0, 0.3], [-1.6, 0.62, 6.35, 1.6, 0.62, 6.35, 0.14]],
  });
  // Where a line first touches a round-ended rod; Infinity if it misses.
  const rod = (ox, oy, oz, dx, dy, dz, ax, ay, az, bx, by, bz, r) => {
    const Bx = bx - ax, By = by - ay, Bz = bz - az, Ox = ox - ax, Oy = oy - ay, Oz = oz - az, bb = Bx * Bx + By * By + Bz * Bz, bd = Bx * dx + By * dy + Bz * dz, bo = Bx * Ox + By * Oy + Bz * Oz, od = dx * Ox + dy * Oy + dz * Oz, oo = Ox * Ox + Oy * Oy + Oz * Oz; const a = bb - bd * bd, b = bb * od - bo * bd, c = bb * oo - bo * bo - r * r * bb, h = b * b - a * c;
    if (a > 1e-6 && h >= 0) { const t = (-b - Math.sqrt(h)) / a, y = bo + t * bd; if (y > 0 && y < bb) return t; } let best = Infinity; for (const e of [0, 1]) { const x = Ox - Bx * e, y = Oy - By * e, z = Oz - Bz * e, B = dx * x + dy * y + dz * z, C = x * x + y * y + z * z - r * r, H = B * B - C; if (H > 0) best = Math.min(best, -B - Math.sqrt(H)); } return best;
  };
  /* ================= fire extinguishers =================
     One shot bursts it. The smoke is a number of round puffs that spread from it until a wall stops them. The server, the bots and every screen work them out
     in the same way, so all see the same smoke, and whatever hides behind it is hidden from everybody, on every graphics setting. */
  const EX = (G.EXTINGUISHER = {
    REACH: 4, // metres the smoke spreads
    GROWS: 1.3, // seconds until it is that big
    BLOCKS: 8, // seconds until it begins to fade
    FADES: 2.5, // seconds the fading takes
    PUFFS: 64, SIZE: 1.3, // how many, and how big each of them gets, in metres
    HIDES: 2.4, // metres of puffs one after the other that nobody can look through
  });
  G.extinguishers = (map) => (map.vehicles || []).filter((v) => v.type === 'extinguisher');
  // The cloud of one of them. W: the collision world. at: the time it burst.
  G.smokeCloud = (W, v, at) => {
    const c = Math.cos(v.ry), s = Math.sin(v.ry), px = v.x + 0.12 * c, y = v.y + 0.3, pz = v.z - 0.12 * s, SEE = G.MASK.SEE, free = (x, y, z, dx, dy, dz, d) => { const h = W.ray(x, y, z, dx, dy, dz, d + 0.4, SEE); return h ? h : null; };
    const o0 = free(px + 0.13 * c, y, pz - 0.13 * s, c, 0, -s, 0.35), off = o0 ? Math.max(0.1, o0.t - 0.15) : 0.4, x = px + (0.13 + off) * c, z = pz - (0.13 + off) * s, far = EX.REACH - EX.SIZE * 0.85, puffs = [], cloud = { v, x, y, z, at, puffs, floor: 0 };
    for (let i = 0; i < EX.PUFFS; i++) {
      const a = i * 2.39996, u = ((i * 0.618034) % 1) * 2 - 1, q = Math.sqrt(1 - u * u), r = far * Math.cbrt((i * 0.754878 + 0.2) % 1); let dx = Math.cos(a) * q * r, dy = u * r * 0.6 + 0.35, dz = Math.sin(a) * q * r, X = x, Y = y, Z = z;
      for (let k = 0; k < 3; k++) { const l = Math.hypot(dx, dy, dz); if (l < 0.05) break; const h = free(X, Y, Z, dx / l, dy / l, dz / l, l), t = h ? Math.max(0, h.t - 0.4) : l, m = Math.min(l, t) / l; X += dx * m; Y += dy * m; Z += dz * m; if (!h) break; const n = dx * h.nx + dy * h.ny + dz * h.nz, w = 1 - m; dx = (dx - n * h.nx) * w; dy = (dy - n * h.ny) * w; dz = (dz - n * h.nz) * w; } // along the wall for the rest of the way
      const g = W.ray(X, Y, Z, 0, -1, 0, 4, SEE), f = g ? Y - g.t : 0; const up = W.ray(X, Math.max(Y, f + 0.45), Z, 0, 1, 0, 4, SEE), top = up ? Math.max(Y, f + 0.45) + up.t : 99; puffs.push({ x: X, y: Math.max(Y, f + 0.45), z: Z, top, r: EX.SIZE * (0.88 + ((i * 0.569) % 1) * 0.24), f, i });
    } return cloud;
  };
  // One puff at a moment: its place and size
  G.smokePuff = (c, p, age, o) => { const q = Math.min(1, age / EX.GROWS), k = 1 - (1 - q) * (1 - q) * (1 - q); o.x = c.x + (p.x - c.x) * k; o.y = c.y + (p.y - c.y) * k + Math.max(0, age - EX.GROWS) * 0.02; o.z = c.z + (p.z - c.z) * k; o.r = p.r * (0.22 + 0.78 * k); return o; };
  G.smokeThick = (age) => (age < 0 ? 0 : age < EX.BLOCKS ? Math.min(1, age / 0.35) : Math.max(0, 1 - (age - EX.BLOCKS) / EX.FADES)); // 1 = nobody sees through it
  // Is there too much smoke between two points? list: the clouds that are there now
  const PF = {}; G.smokeHides = (list, now, ax, ay, az, bx, by, bz) => {
    if (!list || !list.length) return false; const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz); if (l < 1e-3) return false; const ux = dx / l, uy = dy / l, uz = dz / l; let sum = 0;
    for (const c of list) {
      const age = now - c.at, k = G.smokeThick(age); if (k < 0.5) continue; const t0 = Math.max(0, Math.min(l, (c.x - ax) * ux + (c.y - ay) * uy + (c.z - az) * uz)); if (Math.hypot(ax + ux * t0 - c.x, ay + uy * t0 - c.y, az + uz * t0 - c.z) > EX.REACH + 1) continue;
      for (const p of c.puffs) { G.smokePuff(c, p, age, PF); const r = PF.r * 0.86, ox = PF.x - ax, oy = PF.y - ay, oz = PF.z - az, t = ox * ux + oy * uy + oz * uz, h = r * r - (ox * ox + oy * oy + oz * oz - t * t); if (h <= 0) continue; const w = Math.sqrt(h), a = Math.max(0, t - w), b = Math.min(l, t + w); if (b > a && (sum += (b - a) * k) >= EX.HIDES) return true; }
    } return false;
  };
  // h: { x, y, z, yaw, pitch }. Metres along the line to the helicopter, or -1. grow: how much bigger than it really is.
  G.heloHit = (h, ox, oy, oz, dx, dy, dz, max, grow = 0) => {
    const X = ox - h.x, Y = oy - h.y, Z = oz - h.z, k = -(X * dx + Y * dy + Z * dz); if (k < -9 || k > max + 9 || X * X + Y * Y + Z * Z - k * k > 81) return -1; const c = Math.cos(h.yaw), s = Math.sin(h.yaw), C = Math.cos(h.pitch || 0), S = Math.sin(h.pitch || 0);
    const turn = (x, y, z) => { const u = x * c - z * s, w = x * s + z * c; return [u, y * C + w * S, w * C - y * S]; }, o = turn(X, Y, Z), d = turn(dx, dy, dz); let best = Infinity; for (const q of HE.BODY) { const t = rod(...o, ...d, q[0], q[1], q[2], q[3], q[4], q[5], q[6] + grow); if (t < best) best = t; } return best <= max ? Math.max(0, best) : -1;
  };
  // The nose goes down when it hurries. sp: metres per second
  G.heloPitch = (sp) => -0.03 - Math.min(0.15, sp * 0.011);
  // It has been shot down. Works out once how it falls, so that everybody sees it come down in the same place. down(x, y, z): height of whatever is below.
  G.heloFall = (h, down) => {
    const T = HE.FALLS_FOR, m = (v, a) => Math.max(-a, Math.min(a, v)), X = h.x + (h.vx || 0) * T * 0.55 - Math.sin(h.yaw) * 3, Z = h.z + (h.vz || 0) * T * 0.55 - Math.cos(h.yaw) * 3, s = Math.random() < 0.5 ? 1 : -1, o = {}; let best = null, least = Infinity;
    for (const [ax, az] of [[0, 0], [0, 6], [0, -6], [7, 0], [-7, 0], [8, 9], [-8, 9], [8, -9], [-8, -9], [0, 14], [0, -14], [16, 6], [-16, 6]]) { // the nearest place where nothing tall (the crane) is in the way
      const gx = m(X + ax, 39), gz = m(Z + az, 26), f = { p: [h.x, h.y, h.z, h.yaw, h.pitch || 0], g: [gx, down(gx, h.y, gz) + 0.9, gz], s }; let bad = Math.hypot(ax, az) * 0.02 + Math.max(0, f.g[1] - 5);
      for (let t = 0.6; t < T - 0.3; t += 0.2) { G.heloAt(f, t, o); for (const [bx, bz] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) if (down(o.x + bx, h.y, o.z + bz) > o.y - 1.2) bad += 0.6; } if (bad < least) { least = bad; best = f; } if (bad < 0.05) break;
    } return best;
  };
  G.heloAt = (f, t, o) => { const q = Math.min(1, t / HE.FALLS_FOR), k = q * (1.6 - 0.6 * q), r = Math.min(1, t * 0.9); o.x = f.p[0] + (f.g[0] - f.p[0]) * k; o.z = f.p[2] + (f.g[2] - f.p[2]) * k; o.y = f.p[1] + (f.g[1] - f.p[1]) * Math.pow(q, 1.9); o.yaw = f.p[3] + f.s * (0.7 * t + 1.05 * t * t); o.pitch = f.p[4] + (Math.sin(t * 3.1) * 0.12 - 0.16 * q) * r; o.roll = f.s * (0.42 * q + Math.sin(t * 2.3) * 0.13) * r; return o; };
  G.STREAKS = { uav: { name: 'UAV', kills: 3, desc: 'Reveals enemies on the minimap' }, airstrike: { name: 'AIRSTRIKE', kills: 5, desc: 'Bombing run where you aim' }, gunship: { name: 'ATTACK HELO', kills: 8, desc: 'Helicopter hunts the enemy team' } };

  /* ---------- AI soldiers, single-player and online ---------- */
  G.DIFF = {
    recruit: { name: 'RECRUIT', react: 0.85, err: 3.3, settle: 1.6, turn: 4.4, dmg: 0.5, head: 0.04, nade: 0.25, cover: 0.35, burst: 0.8, pause: 1.9 },
    regular: { name: 'REGULAR', react: 0.6, err: 2.4, settle: 1.15, turn: 6, dmg: 0.58, head: 0.1, nade: 0.5, cover: 0.55, burst: 1, pause: 1.25 },
    hardened: { name: 'HARDENED', react: 0.38, err: 1.6, settle: 0.8, turn: 8, dmg: 0.78, head: 0.18, nade: 0.8, cover: 0.7, burst: 1.1, pause: 0.95 },
    veteran: { name: 'VETERAN', react: 0.24, err: 1.05, settle: 0.5, turn: 11, dmg: 1, head: 0.28, nade: 1, cover: 0.8, burst: 1.25, pause: 0.75 },
  };
  G.BOT_NAMES = ['Mercer', 'Okafor', 'Reyes', 'Lindqvist', 'Tanaka', 'Boone', 'Varga', 'Castell', 'Hollis', 'Dray', 'Novak', 'Ibarra', 'Quill', 'Sato', 'Brandt', 'Amari', 'Kessler', 'Rook', 'Volkov', 'Pike', 'Marlow', 'Zane', 'Orlov', 'Finch', 'Dusk', 'Harrow', 'Cinder', 'Wolfe', 'Slate', 'Torres'];

  /* ---------- online play ---------- */
  N.SLIDE_COOLDOWN = 1; // seconds a player must wait after a slide ends before the next one can start (0 = no wait); the server holds everyone to it
  N.GUN_SWITCH_TIME = 0.5; // seconds it takes to change guns, for players and bots in every mode: no shooting, aiming or reloading until it is over (0 = instant). Quick Hands in Zombies removes it
  N.VERSION = 15;       // raise this when the messages change, so old pages are told to reload
  N.TICK = 50;          // server step and snapshot interval, ms
  N.SEND = 1 / 30;      // how often a client reports its own movement, seconds
  N.GRACE = 10000;      // a disconnected player keeps their place for this long, ms
  N.CODE = 5;           // characters in a room code
  N.ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
  N.MODES = {
    tdm: { id: 'tdm', name: 'Team Deathmatch', short: 'TDM', brief: 'Eliminate the enemy team', blurb: 'Two teams. First to 75 kills wins.', max: 12, min: 1, limit: 75, time: 600, respawn: 3.2 },
    dom: { id: 'dom', name: 'Domination', short: 'DOM', brief: 'Capture and hold the flags', blurb: 'Two teams fight over A, B and C. First to 200 points wins.', max: 12, min: 1, limit: 200, time: 600, respawn: 3.6 },
    ffa: { id: 'ffa', name: 'Free For All', short: 'FFA', brief: 'Everyone is hostile', blurb: 'No teams. First to 25 kills wins.', max: 8, min: 1, limit: 25, time: 600, respawn: 2.6, ffa: true },
    duel: { id: 'duel', name: '1v1', short: '1V1', brief: 'First to 7 rounds', blurb: 'You against one other. One life each round, the same gun for both, and a new gun every 2 rounds. First to 7 rounds wins.', max: 2, min: 2, limit: 7, time: 90, respawn: Infinity, ffa: true, duel: true }, // its numbers are in N.DUEL
    stop: { id: 'stop', name: 'Zombies', short: 'LAST STOP', brief: 'Hold the truck stop as long as you can', blurb: 'Up to 4 players at an abandoned truck stop at night. Earn points, open doors, turn on the power and survive round after round.', max: G.LAST_STOP.TEAM.ONLINE_PLACES, min: 1, limit: 0, time: 0, respawn: Infinity, zombies: true, stop: true, map: 'stop', unit: 'Round' }, // its numbers are in last-stop-settings.js
  };
  for (const m of Object.values(N.MODES)) m.rules = m.id;
  // One Shot with the rules of one of the modes above. The host picks which.
  N.RULES = ['tdm', 'ffa', 'dom']; const SHOT = 'Sniper rifles only. Any hit kills, jumps are twice as high and everyone floats down.';
  N.oneShot = (m) => ({ ...m, id: 'os' + m.id, rules: m.id, one: true, kind: m.name, name: 'One Shot: ' + m.name, short: 'ONE SHOT', blurb: SHOT + ' ' + m.blurb.replace(/^Six against six\. /, '') });
  N.ONE = { name: 'One Shot', blurb: SHOT }; for (const k of N.RULES) { const m = N.oneShot(N.MODES[k]); N.MODES[m.id] = m; }
  N.BOTS = ['off', 'recruit', 'regular', 'hardened', 'veteran']; // what fills the open places
  N.TEAMS = ['Task Force Gull', 'Iron Tide']; // sides in the team modes
  N.PICK = 20;          // seconds to choose a team before the server chooses
  N.INTRO = 4;          // countdown before a match starts, seconds
  /* ---------- leaning (all modes) ----------
     lean goes from -1 (all the way left) to 1 (right). From the hips up the body tilts by ANGLE degrees and the hips move aside by HIP metres, for the camera, the gun,
     the body others see and the shapes that bullets hit, all with the same numbers. SPEED: how quickly it gets there (18: most of the way in a fifth of a second). */
  N.LEAN = { ANGLE: 15, HIP: 0.2, SPEED: 18, HEAD: 0.2 }; // HEAD: the room the head and shoulders need between walls, metres
  N.leaned = (lean, up, cr = 0) => { const hy = 0.97 - cr * 0.36, a = lean * N.LEAN.ANGLE * 0.0174533, over = Math.max(0, up - hy); return { side: lean * N.LEAN.HIP * Math.min(1, up / hy) + Math.sin(a) * over, down: (1 - Math.cos(a)) * over }; };
  // Where the part of somebody that is `up` metres above their feet is when they stand straight.
  N.spot = (e, up) => {
    if (e.pr > 0) { // lying down: up is a part of their height as it is then, from the feet to the head
      const [bx, bz] = back(e), q = clamp(up / PR.HEIGHT, 0, 1), head = q > 0.69, d = head ? 0.08 : 1.5 - 1.85 * q, k = e.pr, tall = (head ? 1.05 : 0.65) * (1 - k); return { x: e.x + bx * d * k, y: e.y + tall + ((head ? PR.NECK[1] + 0.14 : 0.18) + (e.sk || 0) * d) * k, z: e.z + bz * d * k };
    }
    if (!e.lean) return { x: e.x, y: e.y + up, z: e.z }; const q = N.leaned(e.lean, up, e.cr === undefined ? e.crouch || 0 : e.cr); return { x: e.x + Math.cos(e.yaw) * q.side, y: e.y + up - q.down, z: e.z - Math.sin(e.yaw) * q.side };
  };
  // How far somebody can lean that way before the head or a shoulder would be in a wall. Both the player's own screen and the server ask this.
  N.leanRoom = (W, e, want, eyeY, cr) => {
    if (!want) return 0; const c = Math.cos(e.yaw), s = Math.sin(e.yaw), fits = (k) => { const q = N.leaned(k, eyeY, cr), x = e.x + c * q.side, z = e.z - s * q.side, y = e.y + eyeY - q.down; return W.fits(x, y - 0.5, z, N.LEAN.HEAD, 0.62) && W.clear(e.x, e.y + eyeY, e.z, x, y, z, G.MASK.ALL); };
    if (fits(want)) return want; let lo = 0, hi = want; for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; } return lo;
  };
  N.leans = (f) => !!(f & F.GROUND) && !(f & (F.SPRINT | F.SLIDE | F.MANTLE | F.PRONE)); // sprinting, jumping, sliding, climbing and lying down cancel it
  /* ---------- lying down (all modes) ----------
     Everyone lies on their front, with the head over the spot where they stood and the legs behind it. What a bullet hits, the room the body needs, where zombies can reach it
     and how others see it all come from these numbers. Pairs are [metres ahead of that spot (negative: behind), metres above the ground].
     On a player: pr goes from 0 (up) to 1 (lying), tw is how far the body is turned away from where they look, sk is how steeply it lies (metres up for every metre back). */
  const PR = (N.PRONE = {
    TIME: 0.5,      // seconds it takes to lie down or to get up
    SPEED: 1.15,    // crawling, metres a second
    RECOIL: 0.9,    // what is left of the recoil of a crouching player
    HEIGHT: 0.56,   // how high somebody lying down is: they fit under anything higher than this
    EYE: 0.4,       // how high the eyes are
    DOWN: -0.75, UP: 1.2, // how far they can look down and up (radians)
    TWIST: 1,       // how far the body can stay behind when they turn (radians)
    STEEP: 0.95,    // the steepest place to lie on, metres up for every metre
    HIP: [-0.67, 0.14], WAIST: [-0.54, 0.15], CHEST: [-0.345, 0.175], NECK: [-0.105, 0.25], KNEE: [-1.1, 0.09], FOOT: [-1.5, 0.09],
    ROOM: [[-0.45, 0.18], [-0.8, 0.17], [-1.12, 0.16], [-1.42, 0.16]], // the body behind the head, as circles on the ground: [ahead, radius]
    BOTS: 0.5,      // how often a bot that stops to shoot from a distance lies down for it
  });
  const back = (e) => { const a = e.yaw + (e.tw || 0); return [Math.sin(a), Math.cos(a)]; }; // which way the legs are
  // How high something that is `up` metres above the feet of somebody standing is, now that they may be lying down.
  N.low = (e, up) => up - (up - Math.min(up, 0.12 + up * 0.17)) * (e.pr || 0);
  N.eyeOf = (e, up) => up + (PR.EYE - up) * (e.pr || 0);
  // The part of the body nearest to x, z: for somebody lying down that can be the legs.
  N.nearest = (e, x, z) => { if (!(e.pr > 0.5)) return e; const [bx, bz] = back(e), d = clamp((x - e.x) * bx + (z - e.z) * bz, 0, 1.45); return { x: e.x + bx * d, z: e.z + bz * d, d }; };
  N.middle = (e) => { const [bx, bz] = back(e); return { x: e.x + bx * 0.65, z: e.z + bz * 0.65 }; };
  // Is there room to lie at x, y, z with the legs away from `yaw`? True or false; o.k is how steeply the body lies, and without room o.x, o.z is the shortest way out.
  N.lies = (W, x, y, z, yaw, o = {}) => {
    const bx = Math.sin(yaw), bz = Math.cos(yaw), M = G.MASK.MOVE; let at = y, far = 0, flat = 0, most = -9, ok = true; o.k = o.x = o.z = 0; const push = (px, pz) => { ok = false; if (Math.abs(px) > Math.abs(o.x)) o.x = px; if (Math.abs(pz) > Math.abs(o.z)) o.z = pz; };
    for (const [f, r] of PR.ROOM) {
      const X = x - bx * f, Z = z - bz * f, g = W.ground(X, Z, r, at + 0.46), deep = y + (o.k || 0) * -f - g;
      if (deep > 0.62) { if (f > -0.6) push(-bx * 0.08, -bz * 0.08); /* nothing under the hips: only the legs may stick out over an edge */ } else { const h = W.ground(X, Z, 0.08, g + 0.02) - y; at = g; far = -f; flat = h / far; if (f < -0.4) most = Math.max(most, (h - (f > -0.6 ? 0.14 : 0.05)) / far); o.k = Math.max(flat, most); } /* over the edges of steps, not through them */
      W.near(X, Z, r, (c, lx, lz, dx, dz) => {
        if (!(c.mask & M) || c.y1 <= at + 0.03 || c.y0 >= at + 0.38) return; let nx, nz, pen; const d = Math.hypot(dx, dz);
        if (d > 1e-6) { nx = dx / d; nz = dz / d; pen = r - d; } else { const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz); if (px < pz) { nx = lx < 0 ? -1 : 1; nz = 0; pen = px + r; } else { nx = 0; nz = lz < 0 ? -1 : 1; pen = pz + r; } }
        if (c.rot) { const a = nx * c.c + nz * c.s; nz = -nx * c.s + nz * c.c; nx = a; } push(nx * (pen + 0.002), nz * (pen + 0.002));
      });
    }
    if (Math.abs(o.k) > PR.STEEP) { o.k = clamp(o.k, -PR.STEEP, PR.STEEP); ok = false; } return ok;
  };
  // Somebody wants to lie down where they stand: how the body can lie there (tw), and if need be how far they move forward for it (d). Null: no room.
  N.layDown = (W, e, moves = true) => {
    const at = (x, z, tw, d) => { e.lie = { by: G.wrapPi(e.yaw + tw), x, y: e.y, z, ok: true }; return { tw, d }; }; // a place that is known to be good: where the body stays when it can go nowhere else
    if (!W.fits(e.x, e.y, e.z, e.r - 0.02, PR.HEIGHT - 0.04, 0.46)) return null; const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
    for (const tw of [0, 0.35, -0.35, 0.7, -0.7, 0.98, -0.98]) if (N.lies(W, e.x, e.y, e.z, e.yaw + tw)) return at(e.x, e.z, tw, 0);
    if (moves) for (let d = 0.2; d < 1.3; d += 0.2) { const x = e.x + fx * d, z = e.z + fz * d; if (Math.abs(W.ground(x, z, e.r * 0.75, e.y + 0.3) - e.y) > 0.12 || !W.fits(x, e.y, z, e.r, 0.9, 0.3) || !W.clear(e.x, e.y + 0.5, e.z, x, e.y + 0.5, z, G.MASK.MOVE)) return null; for (const tw of [0, 0.4, -0.4]) if (N.lies(W, x, e.y, z, e.yaw + tw)) return at(x, z, tw, d); }
    return null;
  };
  // Every step of somebody lying down, after W.move: the body follows where they look, is pushed out of walls, and stops them where it cannot go. Nothing ever goes through a wall.
  const spare = {}, tried = {};
  N.crawl = (W, e, dt) => {
    const L = (e.lie = e.lie || {}), was = L.by === undefined ? e.yaw + (e.tw || 0) : L.by, most = 6 * dt, limit = (b) => { const d = G.wrapPi(e.yaw - b); return Math.abs(d) > PR.TWIST ? G.wrapPi(e.yaw - Math.sign(d) * PR.TWIST) : b; };
    const take = (b, o) => { e.tw = clamp(G.wrapPi(b - e.yaw), -PR.TWIST, PR.TWIST); e.sk = o.k; L.by = b; L.x = e.x; L.y = e.y; L.z = e.z; L.ok = true; return true; };
    const x0 = e.x, z0 = e.z, reach = Math.max(0.02, 3 * dt), turn = clamp(G.wrapPi(e.yaw - was), -most, most), keep = limit(was);
    for (const part of Math.abs(turn) > 0.002 ? [1, 0.35, 0.12, 0] : [0]) {
      const b = limit(G.wrapPi(was + turn * part)); if (N.lies(W, x0, e.y, z0, b, spare)) return take(b, spare);
      for (let i = 0; i < 4; i++) { // pushed out of what the legs touch, as far as the head and shoulders have room
        if (!spare.x && !spare.z) break; const x = e.x + spare.x, z = e.z + spare.z; if (Math.hypot(x - x0, z - z0) > reach || !W.fits(x, e.y, z, e.r - 0.01, PR.HEIGHT - 0.04, 0.46) || !W.clear(e.x, e.y + 0.5, e.z, x, e.y + 0.5, z, G.MASK.MOVE)) break; e.x = x; e.z = z; if (N.lies(W, x, e.y, z, b, spare)) return take(b, spare); }
      e.x = x0; e.z = z0;
    }
    if (L.ok && Math.hypot(L.x - x0, L.z - z0) < 1 && N.lies(W, L.x, L.y, L.z, L.by, tried)) { e.x = L.x; e.y = L.y; e.z = L.z; e.vx = e.vz = 0; const d = G.wrapPi(e.yaw - L.by); if (Math.abs(d) > PR.TWIST) e.yaw = G.wrapPi(L.by + Math.sign(d) * PR.TWIST); return take(L.by, tried); } // no way out: it stays as it was, and the view with it
    e.tw = clamp(G.wrapPi(keep - e.yaw), -PR.TWIST, PR.TWIST); e.sk = spare.k; L.by = keep; L.ok = false; return false;
  };
  /* Bots lie down now and then: when they stop to shoot at somebody far away, there is room for it and they can still see them from down there. b: the bot's mind, e: its body, t: who it fights. */
  N.botLies = (W, b, e, t, now, id) => {
    if (b.lying || now < (b.lieNext || 0) || !e.grounded || Math.hypot(t.x - e.x, t.z - e.z) < 14) return; b.lieNext = now + G.rand(6, 12); if (Math.random() > PR.BOTS * (id === 'sniper' || id === 'lmg' ? 2 : 1)) return;
    const p = N.layDown(W, e, false), q = t.h === undefined ? t : N.spot(t, t.h * 0.66); if (!p || !W.clear(e.x, e.y + PR.EYE, e.z, q.x, q.y, q.z)) return; b.lying = true; b.lieT = now + G.rand(3.5, 7); b.lieMin = now + G.rand(2.2, 3.6); e.tw = p.tw; b.crawls = 0; b.path = null;
  };
  // Every step: is this bot lying down? It gets up when it has had enough, lost its target, wants to go somewhere or somebody comes close.
  N.botFlat = (W, b, e, t, now, dt) => {
    if (b.lying && (now > b.lieT || b.path || b.state !== 'fight' || !e.grounded || (t ? Math.hypot(t.x - e.x, t.z - e.z) < 7 : now > b.lieMin)) && W.fits(e.x, e.y, e.z, e.r - 0.02, 1.76, 0.46)) { b.lying = false; b.lieNext = now + G.rand(7, 14); }
    e.pr = clamp((e.pr || 0) + (b.lying ? dt : -dt) / PR.TIME, 0, 1); if (!e.pr) { e.tw = e.sk = 0; e.lie = null; } return !!b.lying;
  };
  // The legs of somebody lying down are in the way of others too (physics.js, people).
  N.legs = (e) => { if (!(e.pr > 0.7)) return null; const [bx, bz] = back(e), q = (e.legs = e.legs || [0.62, 1.18].map((d) => ({ d, r: 0.2, h: 0.34, alive: true, vx: 0, vz: 0, bodyKey: Math.random() }))); for (const p of q) { p.x = e.x + bx * p.d; p.y = e.y + (e.sk || 0) * p.d; p.z = e.z + bz * p.d; p.vx = e.vx; p.vz = e.vz; p.lead = e.lead; p.mx = e.mx; p.mz = e.mz; } return q; };
  // The server's own look at the body of somebody lying down: legs well inside a wall are never right.
  N.pokes = (W, s) => { const [bx, bz] = back(s); let at = s.y; for (const d of [0.6, 1, 1.45]) { const x = s.x + bx * d, z = s.z + bz * d, g = W.ground(x, z, 0.06, at + 0.5); if (at - g < 0.7) at = g; if (W.inside(x, at + 0.3, z, G.MASK.MOVE, -0.09)) return true; } return false; };
  N.GUNS = ['ar', 'smg', 'shotgun', 'sniper', 'lmg', 'pistol', 'stark', 'zapotron'];
  const F = (N.F = { CROUCH: 1, SLIDE: 2, SPRINT: 4, ADS: 8, GROUND: 16, RELOAD: 32, MANTLE: 64, SWING: 128, STAB: 256, STAB2: 512, UP: 1024, LOWER: 2048, CHARGE: 4096, DRY: 8192, QUICK: 16384, PRONE: 32768 }); /* added by the server: UP, the gun in hand is upgraded; LOWER, it is on its way down to be changed */ // STAB: a knife attack is under way; STAB2 flips with every new one; CHARGE: the Zapotron is being charged; DRY and QUICK: reloading an empty gun, or with Quick Hands

  // Movement state as whole numbers: [time, seq, x, y, z, yaw, pitch, vx, vy, vz, flags, gun, lean]. Somebody lying down cannot lean: then the last one is how far the body is turned (tw)
  const i = Math.round;
  N.pack = (t, seq, s) => [i(t), seq, i(s.x * 1000), i(s.y * 1000), i(s.z * 1000), i(s.yaw * 1e4), i(s.pitch * 1e4), i(s.vx * 100), i(s.vy * 100), i(s.vz * 100), s.flags, s.gun, i(((s.flags & F.PRONE ? s.tw : s.lean) || 0) * 100)];
  N.unpack = (a, k = 0) => ({ t: a[k], seq: a[k + 1], x: a[k + 2] / 1000, y: a[k + 3] / 1000, z: a[k + 4] / 1000, yaw: a[k + 5] / 1e4, pitch: a[k + 6] / 1e4, vx: a[k + 7] / 100, vy: a[k + 8] / 100, vz: a[k + 9] / 100, flags: a[k + 10], gun: a[k + 11], lean: a[k + 10] & F.PRONE ? 0 : (a[k + 12] || 0) / 100, tw: a[k + 10] & F.PRONE ? clamp((a[k + 12] || 0) / 100, -PR.TWIST, PR.TWIST) : 0 });
  N.vec = (v) => v.map((q) => i(q * 1e4)); N.unvec = (v) => v.map((q) => q / 1e4);
  N.heightOf = (f) => (f & F.PRONE ? PR.HEIGHT : f & F.SLIDE ? 1.0 : f & F.CROUCH ? 1.22 : 1.78);
  // Blend two movement states; k may run past 1 for a moment of extrapolation.
  N.mix = (a, b, k, o = {}) => { o.x = a.x + (b.x - a.x) * k; o.y = a.y + (b.y - a.y) * k; o.z = a.z + (b.z - a.z) * k; const q = Math.min(1, k); o.yaw = a.yaw + G.wrapPi(b.yaw - a.yaw) * q; o.pitch = a.pitch + (b.pitch - a.pitch) * q; o.vx = a.vx + (b.vx - a.vx) * q; o.vy = a.vy + (b.vy - a.vy) * q; o.vz = a.vz + (b.vz - a.vz) * q; const s = q < 0.5 ? a : b; o.flags = s.flags; o.gun = s.gun; o.hold = s.hold; o.lean = (a.lean || 0) + ((b.lean || 0) - (a.lean || 0)) * q; o.tw = (a.tw || 0) + ((b.tw || 0) - (a.tw || 0)) * q; if (a.pr !== undefined) { o.pr = a.pr + (b.pr - a.pr) * q; o.sk = s.sk; } else o.pr = 0; if (a.cr !== undefined) { o.cr = a.cr + (b.cr - a.cr) * q; o.sl = a.sl + (b.sl - a.sl) * q; } return o; };

  // Hit volumes for the server. They follow the same spine the soldier model uses, without needing the model:
  // s = {x, y, z, yaw, pitch, vx, vz, flags, cr (0..1 crouched), sl (0..1 sliding), lean, pr, tw, sk (lying down)}. `pad` grows them for a hit the shooter's screen already showed.
  N.hit = (s, ox, oy, oz, dx, dy, dz, max, pad = 0, claim = null) => {
    if (s.pr > 0.02) return hitLow(s, ox, oy, oz, dx, dy, dz, max, pad, claim);
    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), rx = -fz, rz = fx, vf = s.vx * fx + s.vz * fz, sp = Math.hypot(s.vx, s.vz), run = Math.min(1, sp / 1.2) * (1 - s.sl), spr = s.flags & F.SPRINT ? 1 : 0;
    const lean = clamp(vf * 0.045, -0.12, 0.3) * (1 - s.sl), bend = (lean + s.cr * 0.3 + spr * 0.16 + 0.05 - s.pitch * 0.35) * (1 - s.sl) + N.SLIDE.bend * s.sl;
    const hy = (0.97 - s.cr * 0.36 - 0.035 * run + 0.02 * run) * (1 - s.sl) + N.SLIDE.hip * s.sl, hf = (-s.cr * 0.06 + lean * 0.05) * (1 - s.sl);
    // leaning: what is above the hips tilts over them, and the legs follow the hips
    const ln = (s.lean || 0) * (1 - s.sl), la = ln * N.LEAN.ANGLE * 0.0174533, lc = Math.cos(la), ls = Math.sin(la), at = (f, y, r = 0) => { if (ln) { const o = y - hy; if (o > -0.05) { y = hy + o * lc - r * ls; r = r * lc + o * ls + N.LEAN.HIP * ln; } else r += N.LEAN.HIP * ln * Math.max(0, y / hy); } return [s.x + fx * f + rx * r, s.y + y, s.z + fz * f + rz * r]; }, up = (p, a, l) => [p[0] + Math.sin(a) * l, p[1] + Math.cos(a) * l];
    const p0 = [hf, hy], p1 = up(p0, bend * 0.25, 0.13), p2 = up(p1, bend * 0.55, 0.2), p3 = up(p2, bend, 0.25), hd = up(p3, -s.pitch * 0.85, 0.15);
    let best = max, part = null; const test = (a, b, r, n) => { const t = G.rayCapsule(ox, oy, oz, dx, dy, dz, a[0], a[1], a[2], b[0], b[1], b[2], r + pad); if (t > 0 && t < best) { best = t; part = n; } return t > 0 && t < max; };
    if (claim === 'head' && test(at(hd[0], hd[1]), at(hd[0], hd[1] - 0.05), 0.135, 'head')) return { t: best, part };
    const legF = N.SLIDE.leg * s.sl, legs = (n) => { for (const k of [-0.11, 0.11]) test(at(hf, hy - 0.04, k), at(legF * (k > 0 ? 1 : 0.7), 0.12, k), 0.11 + 0.05 * run + (claim ? 0.1 : 0), n); };
    if (claim === 'leg') legs('leg'); else {
      test(at(p2[0], p2[1] - 0.03), at(p3[0], p3[1] - 0.09), 0.2, 'chest'); test(at(p0[0], p0[1] - 0.02), at(p1[0], p1[1]), 0.18, 'gut');
      if (claim === 'arm') test(at(p2[0] + 0.1, p2[1] + 0.1), at(p2[0] + 0.32, p2[1] + 0.05), 0.24, 'arm'); else { legs('leg'); test(at(hd[0], hd[1]), at(hd[0], hd[1] - 0.05), 0.135, 'head'); }
    }
    return part ? { t: best, part: claim && part !== 'head' ? claim : part } : null;
  };
  // The same for somebody lying down, or on the way there: every part goes from where it is on somebody crouching or standing to where it is on the ground.
  const hitLow = (s, ox, oy, oz, dx, dy, dz, max, pad, claim) => {
    const k = s.pr, [bx, bz] = back(s), rx = bz, rz = -bx, hy = 0.97 - s.cr * 0.36, up = hy + 0.56, at = ([f, y], [f1, y1], r = 0) => { const F1 = f + (f1 - f) * k, Y = y + (y1 - (s.sk || 0) * f1 - y) * k; return [s.x - bx * F1 + rx * r, s.y + Y, s.z - bz * F1 + rz * r]; };
    let best = max, part = null; const test = (a, b, r, n) => { const t = G.rayCapsule(ox, oy, oz, dx, dy, dz, a[0], a[1], a[2], b[0], b[1], b[2], r + pad); if (t > 0 && t < best) { best = t; part = n; } return t > 0 && t < max; };
    const nk = at([0, up], PR.NECK), a = -s.pitch * 0.85, hd = [nk[0] - Math.sin(s.yaw) * Math.sin(a) * 0.15, nk[1] + Math.cos(a) * 0.15, nk[2] - Math.cos(s.yaw) * Math.sin(a) * 0.15], chin = [hd[0], hd[1] - 0.05, hd[2]]; if (claim === 'head' && test(hd, chin, 0.135, 'head')) return { t: best, part };
    const legs = () => { for (const r of [-0.11, 0.11]) { const kn = at([0.1, hy * 0.5], PR.KNEE, r); test(at([0, hy], PR.HIP, r), kn, 0.12 + (claim ? 0.08 : 0), 'leg'); test(kn, at([0, 0.12], PR.FOOT, r), 0.11 + (claim ? 0.08 : 0), 'leg'); } };
    if (claim === 'leg') legs(); else { test(at([0, up - 0.25], PR.CHEST), at([0, up - 0.09], [PR.NECK[0], PR.NECK[1] - 0.05]), 0.19, 'chest'); test(at([0, hy], PR.HIP), at([0, hy + 0.13], PR.WAIST), 0.175, 'gut'); if (claim === 'arm') test(at([0.1, up - 0.15], [-0.2, 0.16]), at([0.32, up - 0.2], [0.42, 0.2]), 0.26, 'arm'); else { legs(); test(hd, chin, 0.135, 'head'); } }
    return part ? { t: best, part: claim && part !== 'head' ? claim : part } : null;
  };
  N.SLIDE = { hip: 0.36, bend: -0.62, leg: 0.8 }; // pose of a sliding soldier, also used by soldier.js

  N.cleanName = (s) => String(s === undefined ? '' : s).replace(/[^\p{L}\p{N}\p{P}\p{S} ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  N.cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
})();
