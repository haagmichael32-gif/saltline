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

  /* ---------- damage rules used in every mode ---------- */
  // How many metres of each material a bullet can pass through.
  G.THIN = { wood: 0.95, metal: 0.12, contain: 0.12, corr: 0.3, grate: 0.16, plasterIn: 0.24, fabric: 0.2, plaster: 0.0 };
  G.ENDLESS = 9999; // spare ammo that never runs out (the pistol in Last Standing)
  G.falloff = (w, d) => { const [a, b] = w.dmg, [r0, r1] = w.range; return d <= r0 ? a : d >= r1 ? b : a + (b - a) * ((d - r0) / (r1 - r0)); };
  G.partMult = (w, part) => (part === 'head' ? w.head : part === 'leg' ? 0.88 : part === 'arm' ? 0.92 : 1);
  G.BLAST = { frag: { r: 7.2, dmg: 185, scale: 1 }, barrel: { r: 5.6, dmg: 190, scale: 1.15 }, air: { r: 9, dmg: 240, scale: 1.7 } };
  G.HELO = { name: 'ATTACK HELO', short: 'HELO', dmg: [44, 34], range: [40, 90], head: 1.2 };
  // Kills made by these streaks count as kills but never as progress toward another streak. A barrel they set off counts as theirs.
  G.AIR_KILL = (k) => k === 'air' || k === 'helo';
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
  N.VERSION = 8;        // raise this when the messages change, so old pages are told to reload
  N.TICK = 50;          // server step and snapshot interval, ms
  N.SEND = 1 / 30;      // how often a client reports its own movement, seconds
  N.GRACE = 10000;      // a disconnected player keeps their place for this long, ms
  N.CODE = 5;           // characters in a room code
  N.ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
  N.MODES = {
    tdm: { id: 'tdm', name: 'Team Deathmatch', short: 'TDM', brief: 'Eliminate the enemy team', blurb: 'Two teams. First to 75 kills wins.', max: 12, min: 1, limit: 75, time: 600, respawn: 3.2 },
    dom: { id: 'dom', name: 'Domination', short: 'DOM', brief: 'Capture and hold the flags', blurb: 'Two teams fight over A, B and C. First to 200 points wins.', max: 12, min: 1, limit: 200, time: 600, respawn: 3.6 },
    ffa: { id: 'ffa', name: 'Free For All', short: 'FFA', brief: 'Everyone is hostile', blurb: 'No teams. First to 25 kills wins.', max: 8, min: 1, limit: 25, time: 600, respawn: 2.6, ffa: true },
    last: { id: 'last', name: 'Last Standing', short: 'ZOMBIES', brief: 'Survive the zombies together', blurb: 'One team of up to 4 against endless waves of zombies. Start with a pistol and find better guns.', max: G.ZOMBIES.TEAM.ONLINE_PLACES, min: 1, limit: 0, time: 0, respawn: Infinity, zombies: true, unit: 'Wave' }, // its numbers are in last-standing-settings.js
    stop: { id: 'stop', name: 'Zombies', short: 'LAST STOP', brief: 'Hold the truck stop as long as you can', blurb: 'Up to 4 players at an abandoned truck stop at night. Earn points, open doors, turn on the power and survive round after round.', max: G.LAST_STOP.TEAM.ONLINE_PLACES, min: 1, limit: 0, time: 0, respawn: Infinity, zombies: true, stop: true, map: 'stop', unit: 'Round' }, // its numbers are in last-stop-settings.js
  };
  N.BOTS = ['off', 'recruit', 'regular', 'hardened', 'veteran']; // what fills the open places
  N.TEAMS = ['Task Force Gull', 'Iron Tide']; // sides in the team modes
  N.PICK = 20;          // seconds to choose a team before the server chooses
  N.INTRO = 4;          // countdown before a match starts, seconds
  N.GUNS = ['ar', 'smg', 'shotgun', 'sniper', 'lmg', 'pistol', 'stark', 'zapotron'];
  const F = (N.F = { CROUCH: 1, SLIDE: 2, SPRINT: 4, ADS: 8, GROUND: 16, RELOAD: 32, MANTLE: 64, SWING: 128, STAB: 256, STAB2: 512, UP: 1024, LOWER: 2048 }); /* added by the server: UP, the gun in hand is upgraded; LOWER, it is on its way down to be changed */ // STAB: a knife attack is under way; STAB2 flips with every new one

  // Movement state as whole numbers: [time, seq, x, y, z, yaw, pitch, vx, vy, vz, flags, gun]
  const i = Math.round;
  N.pack = (t, seq, s) => [i(t), seq, i(s.x * 1000), i(s.y * 1000), i(s.z * 1000), i(s.yaw * 1e4), i(s.pitch * 1e4), i(s.vx * 100), i(s.vy * 100), i(s.vz * 100), s.flags, s.gun];
  N.unpack = (a, k = 0) => ({ t: a[k], seq: a[k + 1], x: a[k + 2] / 1000, y: a[k + 3] / 1000, z: a[k + 4] / 1000, yaw: a[k + 5] / 1e4, pitch: a[k + 6] / 1e4, vx: a[k + 7] / 100, vy: a[k + 8] / 100, vz: a[k + 9] / 100, flags: a[k + 10], gun: a[k + 11] });
  N.vec = (v) => v.map((q) => i(q * 1e4)); N.unvec = (v) => v.map((q) => q / 1e4);
  N.heightOf = (f) => (f & F.SLIDE ? 1.0 : f & F.CROUCH ? 1.22 : 1.78);
  // Blend two movement states; k may run past 1 for a moment of extrapolation.
  N.mix = (a, b, k, o = {}) => { o.x = a.x + (b.x - a.x) * k; o.y = a.y + (b.y - a.y) * k; o.z = a.z + (b.z - a.z) * k; const q = Math.min(1, k); o.yaw = a.yaw + G.wrapPi(b.yaw - a.yaw) * q; o.pitch = a.pitch + (b.pitch - a.pitch) * q; o.vx = a.vx + (b.vx - a.vx) * q; o.vy = a.vy + (b.vy - a.vy) * q; o.vz = a.vz + (b.vz - a.vz) * q; const s = q < 0.5 ? a : b; o.flags = s.flags; o.gun = s.gun; o.hold = s.hold; if (a.cr !== undefined) { o.cr = a.cr + (b.cr - a.cr) * q; o.sl = a.sl + (b.sl - a.sl) * q; } return o; };

  // Hit volumes for the server. They follow the same spine the soldier model uses, without needing the model:
  // s = {x, y, z, yaw, pitch, vx, vz, flags, cr (0..1 crouched), sl (0..1 sliding)}. `pad` grows them for a hit the shooter's screen already showed.
  N.hit = (s, ox, oy, oz, dx, dy, dz, max, pad = 0, claim = null) => {
    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), rx = -fz, rz = fx, vf = s.vx * fx + s.vz * fz, sp = Math.hypot(s.vx, s.vz), run = Math.min(1, sp / 1.2) * (1 - s.sl), spr = s.flags & F.SPRINT ? 1 : 0;
    const lean = clamp(vf * 0.045, -0.12, 0.3) * (1 - s.sl), bend = (lean + s.cr * 0.3 + spr * 0.16 + 0.05 - s.pitch * 0.35) * (1 - s.sl) + N.SLIDE.bend * s.sl;
    const hy = (0.97 - s.cr * 0.36 - 0.035 * run + 0.02 * run) * (1 - s.sl) + N.SLIDE.hip * s.sl, hf = (-s.cr * 0.06 + lean * 0.05) * (1 - s.sl);
    const at = (f, y, r = 0) => [s.x + fx * f + rx * r, s.y + y, s.z + fz * f + rz * r], up = (p, a, l) => [p[0] + Math.sin(a) * l, p[1] + Math.cos(a) * l];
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
  N.SLIDE = { hip: 0.36, bend: -0.62, leg: 0.8 }; // pose of a sliding soldier, also used by soldier.js

  N.cleanName = (s) => String(s === undefined ? '' : s).replace(/[^\p{L}\p{N}\p{P}\p{S} ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  N.cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
})();
