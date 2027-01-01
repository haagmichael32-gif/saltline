// arena.js - one online match, run by the server. The server alone decides health, damage, deaths, respawns,
// scores, objectives and the clock. Players report where they moved and what they fired; this file checks it.
// Single-player Zombies runs this same file inside the browser (see net.js), so both play by one set of rules.
'use strict';
(function () {
const NODE = typeof module === 'object' && !!module.exports;
if (NODE) {
  const fs = require('fs'), path = require('path'), vm = require('vm'); globalThis.window = globalThis;
  for (const f of ['three.bundle.js', 'core.js', 'zombie-settings.js', 'last-stop-settings.js', 'weather-settings.js', 'physics.js', 'rules.js', 'vehicles.js', 'props.js', 'map.js', 'last-stop-map.js', 'nav.js', 'guns.js', 'energy.js', 'gun-settings.js', 'climb.js', 'horde.js', 'last-stop.js']) vm.runInThisContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), f);
}
// One of these is made for every map: 'yard', and 'stop' for the Zombies mode.
const load = (mapId) => {
const G = globalThis.G, N = G.NET, F = N.F, { MOVE, SHOT, SEE } = G.MASK, clamp = G.clamp;

/* ---------- the map, shared by every room (windows and barrels are switched per room in enter()) ---------- */
const map = mapId === 'stop' ? G.buildStop() : G.buildMap(), W = map.world;
const GLASS = map.glass.map((q, i) => { const e = { ...q, i, kind: 'glass' }; e.col = W.add(G.glassBox(q, e)); return e; });
const EXTS = G.extinguishers(map); // the fire extinguishers on the walls
const BARRELS = map.barrels.map((q, i) => { const e = { ...q, i, kind: 'barrel' }; e.col = W.add(G.barrelBox(q, e)); return e; });
const nav = (!NODE && G.navs[mapId]) || G.buildNav(W);
// Doors people can open. Routes are found with all of them open; a shut one then closes the places in its doorway.
const DOORS = (map.use || []).filter((u) => u.t === 'door').map((u) => { const x = u.axis === 'x', col = W.add({ x: u.x, y: u.y, z: u.z, w: x ? u.w : u.thick, h: u.h, d: x ? u.thick : u.w, mat: 'metal' }); return { ...u, col, nodes: nav.inBox(u.x, u.z, x ? u.w / 2 + 0.3 : 0.75, x ? 0.75 : u.w / 2 + 0.3, 0, 2) }; });
const setDoor = (d, open) => { d.col.on = !open; for (const n of d.nodes) nav.shut[n] = open ? 0 : 1; };
const SPOTS = map.spawns.map((s) => {
  let best = 0, yaw = 0; // face the most open direction, preferring the middle of the map
  for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283, dx = -Math.sin(a), dz = -Math.cos(a), h = W.ray(s.x, 1.3, s.z, dx, 0, dz, 26, SEE), l = Math.hypot(s.x, s.z) || 1, q = (h ? h.t : 26) + ((dx * -s.x + dz * -s.z) / l) * 7; if (q > best) { best = q; yaw = a; } }
  const n = nav.nearest(s.x, 0, s.z, 3), p = n >= 0 ? nav.at(n) : s; return { x: p.x, y: p.y, z: p.z, yaw };
});
const Mind = (NODE ? require('./npcs.js') : G.makeMind)({ G, W, nav, hot: map.hot, hostile: (a, b) => hostile(a, b) }), Stop = map.use ? G.makeStop(G.makeHorde({ W, nav, hot: map.hot, glass: GLASS, windows: map.windows }), { W, nav, map, doors: DOORS, setDoor }) : null;
let active = null; // the room whose windows and barrels are currently in the world

const MAX_RUN = 11, MAX_UP = 8.5; // fastest legitimate average movement, m/s (sprint 7.3, slide start 9.4, climbing)
const lying = {}, mm = (v) => Math.round(v * 1000), hostile = (a, b) => a !== b && a.team !== b.team;
const nums = (a, n) => Array.isArray(a) && a.length === n && a.every((v) => typeof v === 'number' && Number.isFinite(v));
const gunIndex = (id) => N.GUNS.indexOf(id);

/* ================= 1v1 ================= */
// Places on opposite sides of the map to start a round from, that cannot see each other, not even after a step to the side: [west, east].
let pairList = null; const pairs = () => {
  if (pairList) return pairList; pairList = []; const steps = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]], sees = (a, b) => steps.some(([ax, az]) => steps.some(([bx, bz]) => [[1.65, 1.65], [1, 1.65], [1.65, 1], [1, 1]].some(([p, q]) => W.clear(a.x + ax, a.y + p, a.z + az, b.x + bx, b.y + q, b.z + bz, SEE))));
  for (const w of SPOTS) if (w.x < -30) for (const e of SPOTS) if (e.x > 30 && !sees(w, e)) pairList.push([w, e]); return pairList;
};
// The rounds of a 1v1: whose they are, who starts where and with what, and when the next one begins. phase: 'count' (3, 2, 1), 'fight', 'after'.
class Duel {
  constructor(arena) { this.arena = arena; this.who = []; this.wins = [0, 0]; this.round = 1; this.replays = 0; this.phase = 'count'; this.due = this.next = 0; this.won = false; this.gone = ''; this.stats = new Map(); this.guns = N.DUEL.GUNS.map((g) => [Math.random(), g]).sort((a, b) => a[0] - b[0]).map((q) => q[1]); this.deal(); }
  deal() { const all = pairs(), was = this.pair; do this.pair = G.pick(all); while (all.length > 1 && this.pair === was); }
  get gun() { return this.guns[Math.floor((this.round - 1) / N.DUEL.ROUNDS_PER_GUN) % this.guns.length]; }
  tally(a) { let s = this.stats.get(a.id); if (!s) this.stats.set(a.id, (s = { heads: 0, dealt: 0, fired: 0, landed: 0 })); return s; }
  // Somebody arrives after the start: they take an open place, or the bot's during the very first countdown. Later they watch until the match is over.
  lets() {
    if (this.who.length < 2) return true; const i = this.who.findIndex((a) => a.bot); if (i < 0 || this.phase !== 'count' || this.round > 1 || this.replays) return false;
    const b = this.who[i], A = this.arena; this.free = i; this.who[i] = null; A.actors.delete(b.id); b.alive = false; b.gone = true; A.room.all({ t: 'rem', id: b.id }); A.intro = N.DUEL.LOADING + N.DUEL.COUNTDOWN; return true;
  }
  joined(a) { if (this.free !== undefined) { this.who[this.free] = a; this.free = undefined; this.arena.room.all({ t: 'du', du: this.state(), intro: this.arena.intro }); } else if (this.who.length < 2) this.who.push(a); }
  // Both play a gun once from each side: the places stay for two rounds and the players swap.
  spot(a) { const s = this.pair[(Math.max(0, this.who.indexOf(a)) + this.round) % 2]; return { ...G.spawnAt(W, s, []), y: s.y, yaw: s.yaw }; }
  // n: the round, g: its gun, w: [id, name, rounds won] of both, r: how often this round was replayed. At the end also t: [kills, deaths, headshots, damage, shots that hit in %] of both.
  state(end) { return { n: this.round, g: gunIndex(this.gun), w: this.who.map((a, i) => [a.id, a.name, this.wins[i]]), r: this.replays, p: this.phase, ...(end ? { left: this.gone || undefined, t: this.who.map((a) => { const s = this.tally(a); return [a.kills, a.deaths, s.heads, Math.round(s.dealt), s.fired ? Math.round((s.landed / s.fired) * 100) : 0]; }) } : {}) }; }
  step(dt) {
    const A = this.arena; if (this.phase === 'after') { if (A.time >= this.next) this.start(); return; } if (this.due) { if (A.time >= this.due) this.settle(); return; }
    A.clock = Math.max(0, A.clock - dt); if (A.clock <= 0) return this.timeUp(); if (A.clock <= N.DUEL.REVEAL) for (const [i, a] of this.who.entries()) if (a.bot && a.alive) { const e = this.who[1 - i]; if (!a.bot.target) { a.bot.memory = { a: e, x: e.x, y: e.y, z: e.z, t: A.time, heard: true }; a.bot.alert = A.time + 1; } }
  }
  fallen() { if (this.phase === 'fight' && !this.due && this.who.some((a) => !a.alive)) this.due = this.arena.time + N.DUEL.TRADE; }
  settle() { const up = this.who.filter((a) => a.alive); this.finish(up.length === 1 ? up[0] : null, up.length ? 'kill' : 'both'); }
  timeUp() { const [a, b] = this.who, x = Math.ceil(a.hp), y = Math.ceil(b.hp); this.finish(x === y ? null : x > y ? a : b, x === y ? 'equal' : 'time'); } // compared as both players see it: in whole points
  finish(win, why) {
    const A = this.arena; this.due = 0; this.phase = 'after'; this.won = !!win; if (win && ++this.wins[this.who.indexOf(win)] >= A.cfg.limit) return A.end(win.id);
    this.next = A.time + N.DUEL.AFTER; A.room.all({ t: 'rend', win: win ? win.id : 0, why, hp: this.who.map((a) => Math.max(0, Math.ceil(a.hp))), du: this.state() });
  }
  // The next round, or the same one again. Everything on the map is put back first.
  start() {
    const A = this.arena; if (this.won) { this.round++; this.replays = 0; if ((this.round - 1) % N.DUEL.ROUNDS_PER_GUN === 0) this.deal(); } else this.replays++;
    A.nades.length = A.shots.length = A.clouds.length = 0; A.glass.clear(); A.burst.clear(); A.drops.clear(); for (const b of A.barrels) Object.assign(b, { hp: 60, fuse: -1, dead: false, burn: false, src: null }); active = null; A.enter();
    this.phase = 'count'; A.frozen = true; A.intro = N.DUEL.COUNTDOWN; A.clock = N.DUEL.ROUND; A.room.all({ t: 'round', du: this.state(), intro: A.intro, clock: A.clock }); for (const a of this.who) A.spawn(a);
  }
  left(a) { const i = this.who.indexOf(a); if (i < 0 || this.arena.over) return; this.gone = a.name; const o = this.who[1 - i]; if (o) this.arena.end(o.id); }
}

class Arena {
  // room: { send(id, obj), all(obj, exceptId), raw(id, text) }
  // bots: a skill level from G.DIFF to fill open places with AI soldiers, or nothing
  constructor(room, modeId, bots) {
    this.holding = 0; this.teamsDirty = false; this.skill = (bots && G.DIFF[bots]) || null; this.botId = 1000; this.botNade = 0; this.botUav = -99;
    this.room = room; this.cfg = N.MODES[modeId]; this.weather = G.pickWeather(!!this.cfg.zombies); this.night = G.pickNight(this.cfg); /* [fog, rain], and night or day: picked once, the same for everybody, also for those who join late */ this.actors = new Map(); this.time = 0; this.intro = N.INTRO; this.frozen = true; this.clock = this.cfg.time; this.score = [0, 0]; this.over = false; this.result = null;
    this.flags = this.cfg.rules === 'dom' ? map.flags.map((f) => ({ id: f.id, x: f.x, y: 0, z: f.z, r: 3.4, owner: -1, by: -1, prog: 0, contest: false })) : []; this.domT = 0; this.used = SPOTS.map(() => -99); this.first = false;
    this.nades = []; this.shots = []; this.drops = new Map(); this.dropId = 1; this.glass = new Set(); this.barrels = BARRELS.map((b) => ({ x: b.x, y: b.y, z: b.z, i: b.i, hp: 60, fuse: -1, dead: false, burn: false, src: null })); this.jets = []; this.bombs = []; this.helo = null; this.burst = new Map(); this.clouds = []; this.boardDirty = false; this.last = 0; this.horde = this.cfg.zombies ? new Stop(this) : null; this.duel = this.cfg.duel ? new Duel(this) : null; if (this.duel) this.intro = N.DUEL.LOADING + N.DUEL.COUNTDOWN;
  }
  // Everyone a shot, a blast or a body can meet, and everyone an AI soldier can fight. Zombies are kept apart from the players (horde.js).
  bodies() { return this.horde ? [...this.actors.values(), ...this.horde.list.values()] : this.actors.values(); }
  foes() { return (this.horde ? this.horde.list : this.actors).values(); }
  // Rooms share one collision world, so put this room's broken windows and barrels in place before using it.
  enter() { if (active === this) return; active = this; for (const g of GLASS) g.col.on = !this.glass.has(g.i); for (const b of BARRELS) b.col.on = !this.barrels[b.i].dead; if (this.horde) this.horde.enter(); }

  /* ================= players joining and leaving ================= */
  add(id, name, primary, late, bot) {
    this.enter(); const pick = !bot && !this.cfg.ffa && !this.horde, watching = !!(late && !this.over && (this.duel ? !this.duel.lets(id) : this.horde && this.horde.busy)); if (!bot && !this.duel) this.makeRoom(this.smallerTeam()); const team = this.horde ? 0 : this.cfg.ffa ? 10 + id : bot ? bot.team : -1; // zombies: one team, and whoever comes during a wave watches until it is over
    const a = { id, name, primary, bot: null, team, pick, pickBy: this.time + N.PICK, spec: watching || pick, alive: false, hp: 0, seq: 0, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, flags: F.GROUND, gun: gunIndex(primary), cr: 0, sl: 0, t: 0, sentT: -1, hist: [], kills: 0, deaths: 0, assists: 0, score: 0, streak: 0, ready: { uav: 0, airstrike: 0, gunship: 0 }, damagers: new Map(), respawnAt: 0, lastHurt: -99, lastKill: -99, combo: 0, dry: 0, nemesis: 0, away: false, off: null, rx: 0, run: 0, rise: 0, slots: [], tok: 0, tokT: 0, strikes: 0, r: 0.34, h: 1.78, maxHp: 100, cash: 0 }; if (this.horde) this.horde.joined(a);
    if (this.duel && !watching) this.duel.joined(a); if (bot) a.bot = new Mind(this, a, this.skill); this.actors.set(id, a); this.boardDirty = this.teamsDirty = true; if (!a.spec) this.spawn(a, true); if (!pick) this.room.all({ t: 'add', p: this.describe(a) }, id); return a;
  }
  remove(id) { const a = this.actors.get(id); if (!a) return; this.actors.delete(id); a.alive = false; a.gone = true; this.room.all({ t: 'rem', id }); this.boardDirty = this.teamsDirty = true; if (this.duel) return this.duel.left(a); if (!a.bot && !(this.horde && this.horde.busy)) this.fill(); this.check(); }

  /* ================= choosing a team ================= */
  // In the team modes people start as `pick`: no team, not spawned, but with a place kept for them.
  side(t) { return this.playing().filter((a) => a.team === t); }
  people(t) { return this.side(t).filter((a) => !a.bot).length; }
  locked(t) { return this.people(t) > this.people(1 - t) || this.people(t) >= this.cfg.max / 2; }
  teams(a, msg) { return { t: 'teams', mode: this.cfg.id, left: Math.max(0, a.pickBy - this.time), size: this.cfg.max / 2, score: this.frozen ? null : this.score, lock: [this.locked(0), this.locked(1)], sides: [0, 1].map((t) => this.side(t).map((o) => [o.id, o.name, o.bot ? 1 : 0])), wait: this.choosing().map((o) => [o.id, o.name]), msg }; }
  choosing() { return [...this.actors.values()].filter((a) => a.pick); }
  choose(a, t) {
    if (!a.pick || this.over || (t !== 0 && t !== 1)) return; if (this.locked(t)) return this.room.send(a.id, this.teams(a, this.people(t) > this.people(1 - t) ? `${N.TEAMS[t]} already has more players. Join ${N.TEAMS[1 - t]}.` : `${N.TEAMS[t]} is full.`)); this.place(a, t);
  }
  place(a, t) {
    this.enter(); const side = this.side(t); if (side.length >= this.cfg.max / 2) this.dismiss(side); a.pick = a.spec = false; a.team = t; this.boardDirty = this.teamsDirty = true;
    this.spawn(a, true); this.room.all({ t: 'add', p: this.describe(a) }, a.id); this.fill(); this.room.send(a.id, this.hello(a.id));
  }

  // AI soldiers take the open places, and step aside when a person joins. People still choosing or watching count towards the limit.
  playing() { return [...this.actors.values()].filter((a) => !a.spec); }
  fill() {
    if (!this.skill || this.over) return; const max = this.places || this.cfg.max; const names = new Set([...this.actors.values()].map((a) => a.name.toLowerCase())), bag = G.BOT_NAMES.filter((n) => !names.has(n.toLowerCase())).sort(() => Math.random() - 0.5);
    for (let list = this.playing(); this.actors.size < max && bag.length; list = this.playing()) { const n = [0, 1].map((t) => list.filter((a) => a.team === t).length); this.add(this.botId++, bag.pop(), 'ar', false, { team: this.horde || n[0] <= n[1] ? 0 : 1 }); }
  }
  makeRoom(team) { if (this.actors.size >= this.cfg.max) this.dismiss(this.playing().filter((a) => this.cfg.ffa || a.team === team)) || this.dismiss(this.playing()); }
  dismiss(list) { const b = list.filter((a) => a.bot).sort((a, b) => a.alive - b.alive || a.score - b.score)[0]; if (b) this.remove(b.id); return !!b; }
  smallerTeam() { if (this.horde) return 0; let n = [0, 0]; const list = this.playing(), people = [0, 0]; for (const a of list) { n[a.team]++; if (!a.bot) people[a.team]++; } if (people[0] !== people[1]) return people[0] < people[1] ? 0 : 1; return n[0] !== n[1] ? (n[0] < n[1] ? 0 : 1) : this.score[0] !== this.score[1] ? (this.score[0] < this.score[1] ? 0 : 1) : this.actors.size % 2; }
  setAway(id, on) { const a = this.actors.get(id); if (a) { a.away = on; a.off = null; this.teamsDirty = true; if (on) { a.vx = a.vy = a.vz = 0; a.flags &= F.GROUND | F.CROUCH | F.PRONE; } } }
  describe(a) { return { id: a.id, name: a.name, bot: a.bot ? 1 : 0, team: a.team, spec: a.spec, away: a.away, alive: a.alive, seq: a.seq, x: a.x, y: a.y, z: a.z, yaw: a.yaw, gun: a.gun, ml: a.melee ? [a.melee.id, a.melee.up ? 1 : 0] : undefined, k: a.kills, d: a.deaths, a: a.assists, s: a.score }; }
  // Everything a player needs to (re)enter the match.
  hello(id) {
    const a = this.actors.get(id); if (a.pick) return this.teams(a); const others = [...this.actors.values()].filter((o) => o !== a && !o.pick).map((o) => this.describe(o));
    return { t: 'begin', mode: this.cfg.id, weather: this.weather, night: this.night, intro: this.frozen ? this.intro : 0, hold: this.frozen ? this.waitFor() : 0, clock: this.clock, score: this.score, over: this.over, players: others, flags: this.flagState(), glass: [...this.glass], dead: this.barrels.filter((b) => b.dead).map((b) => b.i), ext: [...this.burst].map(([i, at]) => [i, Math.round((this.time - at) * 100) / 100]), burn: this.barrels.filter((b) => b.burn && !b.dead).map((b) => b.i), drops: [...this.drops.values()].map((d) => this.dropMsg(d)), horde: this.horde ? this.horde.hello() : undefined, duel: this.duel ? this.duel.state() : undefined,
      me: { ...this.describe(a), hp: a.hp, wait: a.alive || a.spec ? 0 : Math.max(0, a.respawnAt - this.time), slots: this.slotMsg(a), streak: a.streak, ready: Object.values(a.ready), lethal: a.lethal || 0, tactical: a.tactical || 0, ...(this.horde ? this.horde.mine(a) : {}) } };
  }
  slotMsg(a) { return a.slots.map((s) => (s.up ? [s.id, s.mag, s.res, 1] : [s.id, s.mag, s.res])); }
  sync(a) { this.room.send(a.id, { t: 'ammo', s: this.slotMsg(a) }); }

  /* ================= spawning ================= */
  pickSpawn(who) {
    if (this.duel) return this.duel.spot(who);
    let best = 0, bs = -1e9; const opening = this.frozen, alive = [...this.actors.values()].filter((a) => a.alive && a !== who);
    SPOTS.forEach((s, i) => {
      let sc = Math.random() * 7 - Math.max(0, 9 - (this.time - this.used[i])) * 6; if (opening && !this.cfg.ffa) sc += (who.team === 0 ? -s.x : s.x) * 2.2;
      for (const a of alive) { const d = Math.hypot(a.x - s.x, a.z - s.z); if (d < 1.7) sc -= 1e5; if (hostile(who, a)) { if (d < 30) sc -= (30 - d) * (d < 14 ? 5 : 2.1); else if (d > 48) sc -= (d - 48) * 0.7; if (d < 46 && W.clear(a.x, a.y + N.eyeOf(a, 1.6), a.z, s.x, s.y + 1.4, s.z)) sc -= 55; } else sc += d < 22 && d > 3 ? 4 : 0; }
      if (!opening) for (const f of this.flags) { const d = Math.hypot(f.x - s.x, f.z - s.z); if (f.owner === who.team && d < 30) sc += (30 - d) * 0.7; else if (f.owner >= 0 && f.owner !== who.team && d < 24) sc -= 14; }
      if (sc > bs) { bs = sc; best = i; }
    });
    this.used[best] = this.time; const s = SPOTS[best]; return { ...G.spawnAt(W, s, alive), y: s.y, yaw: s.yaw };
  }
  spawn(a, quiet) {
    if (a.bot && !this.horde) a.primary = Mind.gun();
    const p = this.pickSpawn(a), mk = (id) => ({ id, w: G.WEAPONS[id], mag: G.WEAPONS[id].mag, res: G.WEAPONS[id].reserve }), now = performance.now();
    Object.assign(a, { h: 1.78, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: 0, vx: 0, vy: 0, vz: 0, flags: F.GROUND, cr: 0, sl: 0, pr: 0, tw: 0, sk: 0, crawl: 1, slidT: -1e9, slidS: -1e9, alive: true, seq: a.seq + 1, protect: this.time + 2, slots: this.horde ? this.horde.gear(a, mk) : this.cfg.one ? N.onlyGun(mk) : [mk(this.duel ? this.duel.gun : a.primary), mk('pistol')], hp: a.maxHp, gun: gunIndex(this.cfg.one ? N.ONE_SHOT.GUN : this.duel ? this.duel.gun : a.primary), lethal: this.cfg.one ? 0 : this.duel ? N.DUEL.GRENADES : !this.horde ? 2 : a.lethal, tactical: this.horde || this.cfg.one || this.duel ? 0 : 2, base: p.y, lastHurt: -99, combo: 0, tok: 1, tokT: now, top: p.y, lean: 0, leanAt: -1e9, airAt: 0, sprung: null, landed: null, safe: { x: p.x, y: p.y, z: p.z }, hist: [], t: now, rx: now, run: 2, rise: 2, reload: null, swingAt: 0, sw: null, shown: null });
    if (this.horde) this.horde.spawned(a); if (a.bot) a.bot.spawned(); a.damagers.clear(); this.mark(a); this.room.all({ t: 'spawn', id: a.id, x: a.x, y: a.y, z: a.z, yaw: a.yaw, seq: a.seq, gun: a.gun, slots: this.horde || this.duel ? this.slotMsg(a) : undefined, lethal: this.horde || this.duel ? a.lethal : undefined }, quiet ? a.id : 0);
  }
  mark(a) { a.hist.push({ t: a.t, x: a.x, y: a.y, z: a.z, yaw: a.yaw, pitch: a.pitch, vx: a.vx, vy: a.vy, vz: a.vz, flags: a.flags, cr: a.cr, sl: a.sl, lean: a.lean || 0, pr: a.pr || 0, tw: a.tw || 0, sk: a.sk || 0 }); while (a.hist.length > 2 && a.hist[0].t < a.t - 1200) a.hist.shift(); }
  // Where a player was at an earlier moment (server ms), as other players saw it.
  at(a, t) { const h = a.hist; let i = h.length - 1; if (i < 0) return a; if (t >= h[i].t) return h[i]; while (i > 0 && h[i - 1].t > t) i--; if (i === 0) return h[0]; const p = h[i - 1], q = h[i]; return N.mix(p, q, (t - p.t) / Math.max(1, q.t - p.t)); }

  /* ================= messages from players ================= */
  message(id, m) {
    const a = this.actors.get(id); if (!a) return; if (m.t === 'gun') { if (G.PRIMARIES.includes(m.id)) a.primary = m.id; return; }
    if (m.t === 'team') return this.choose(a, m.i);
    if (this.over || a.spec) return; this.enter(); const now = performance.now();
    if (m.t === 's') this.moved(a, m.a, now); else if (m.t === 'h') this.claim(a, m, now); /* a bullet still counts when its shooter has fallen */ else if (!a.alive) return; else if (a.drink && 'frmnxw'.includes(m.t)) this.busy(a, m); else if (m.t === 'f') this.fire(a, m, now); else if (m.t === 'r') this.reload(a, m, now); else if (m.t === 'm') this.melee(a, m, now); else if (m.t === 'b') this.bounce(a, m); else if (m.t === 'n') this.nade(a, m); else if (m.t === 'k') this.streak(a, m); else if (m.t === 'p') this.pick(a, m); else if (m.t === 'x') this.swapGun(a, m); else if (m.t === 'w') { this.change(a, m.i | 0); this.room.send(a.id, { t: 'held', i: this.heldAt(a), n: m.n }); } else if (this.horde) { if (m.t === 'use') this.horde.use(a, String(m.id), this.heldAt(a), !!m.m); else if (m.t === 'plank') this.horde.plank(a, m.i | 0); }
  }

  // Someone drinking a soda (last-stop.js) has their hands full: no shooting, reloading, stabbing, throwing, changing or taking guns. Their own screen is put right.
  busy(a, m) { if (m.t === 'w') this.room.send(a.id, { t: 'held', i: this.heldAt(a), n: m.n }); else if (m.t === 'n') this.room.send(a.id, { t: 'supply', k: 'left', n: a.lethal }); else if (m.t !== 'm') this.sync(a); }

  /* ================= changing guns ================= */
  // The server decides which gun everyone holds. Changing takes N.GUN_SWITCH_TIME: for the first half the old gun is still in hand, and until the end there
  // is no shooting or reloading. Choosing again starts the time over. Match time (end) is for bots and what others see, the real clock (ms) for players.
  heldAt(a) { return Math.max(0, a.slots.findIndex((s) => gunIndex(s.id) === a.gun)); }
  switchTime(a) { return this.horde && this.horde.quickSwitch(a) ? 0 : N.GUN_SWITCH_TIME; }
  change(a, k, fresh) { // fresh: a gun they just took or bought, which may lie in the place of the one they held
    const s = a.slots[k], T = this.switchTime(a); if (!s || (!fresh && k === this.heldAt(a))) return; a.gun = gunIndex(s.id); if (k > 0) a.found = k; a.reload = null;
    a.sw = { half: this.time + T / 2, end: this.time + T, ms: performance.now() + T * 1000 }; if (T) a.zapAt = a.sw.ms;
  }
  // Is this player's gun still on its way up? 150 ms to spare for messages that arrive unevenly, like the slide.
  switching(a, now) { return !!a.sw && now < a.sw.ms - 150; }

  moved(a, m, now) {
    if (!a.alive || !nums(m, 13) || m[1] !== a.seq) return; const s = N.unpack(m), el = clamp((now - a.rx) / 1000, 0, 2.5); a.rx = now;
    // put the sender's clock on the server's timeline: the smallest delay seen so far is the honest one
    const off = now - s.t; a.off = a.off === null || off < a.off ? off : a.off + Math.min(off - a.off, 0.2); const t = clamp(s.t + a.off, Math.max(a.t + 1, now - 500), Math.max(now, a.t + 1)), dt = Math.min(0.25, (t - a.t) / 1000);
    s.yaw = G.wrapPi(s.yaw); s.pitch = clamp(s.pitch, -1.6, 1.6); if (this.frozen) { a.yaw = s.yaw; a.pitch = s.pitch; a.t = t; this.mark(a); return; }
    // movement checks: speed, walls, flying
    a.run = Math.min(MAX_RUN * 2.5, a.run + el * MAX_RUN); a.rise = Math.min(MAX_UP * 1.5, a.rise + el * MAX_UP); const d = Math.hypot(s.x - a.x, s.z - a.z), up = s.y - a.y, climb = (s.flags | a.flags) & F.MANTLE;
    if (d > a.run + 0.6 || up > a.rise + 0.6 || Math.abs(s.x) > 60 || Math.abs(s.z) > 46 || s.y > 40) return this.fix(a);
    const down = s.flags & F.PRONE, was = a.flags & F.PRONE, mid = down || was ? 0.5 : 0.6; // somebody lying down fits under things that are lower
    if (!climb && d > 0.02 && !W.clear(a.x, a.y + mid, a.z, s.x, s.y + mid, s.z, MOVE)) return this.fix(a); if (!climb && W.inside(s.x, s.y + (down ? 0.5 : 0.6), s.z, MOVE, -0.02)) return this.fix(a);
    if (down && was && a.pr >= 1) { a.crawl = Math.min(1.4, a.crawl + el * 2.4); if (d > a.crawl + 0.6 || N.pokes(W, s)) return this.fix(a); a.crawl -= d; } // crawling, and at most pushed off a wall by the legs
    if (!climb && this.walksInto(a, s, t)) return this.fix(a);
    // the map's limits, and nobody climbs through a wall, a window or a ceiling
    if (W.within) { const top = Math.max(a.y, s.y) + 1; if (!this.allowed(s.x, s.z) || (climb && (!W.clear(a.x, a.y + 0.9, a.z, a.x, top, a.z, MOVE) || !W.clear(a.x, top, a.z, s.x, top, s.z, MOVE)))) return this.fix(a); }
    if (s.y < -4) { a.safe = this.pickSpawn(a); return this.fix(a); }
    const ground = !!(s.flags & F.GROUND) && s.y - W.ground(s.x, s.z, 0.36, s.y + 0.3) < 0.6; if (ground || climb) a.airAt = 0; else { if (a.sprung && s.y > N.bounceTop(this.cfg, a.sprung) + 0.4) return this.fix(a); a.airAt = a.airAt || now; if (now - a.airAt > (this.cfg.one ? N.ONE_SHOT.MAX_AIR * 1000 : 3500)) return this.fix(a); }
    if (climb && a.sprung && s.y > N.tireLedge(this.cfg, a.sprung) + 0.3) return this.fix(a); if (ground || climb) { a.landed = a.sprung; a.sprung = null; }
    if (this.cfg.one) { if (N.outside(this.cfg, s) || (!climb && !ground && s.y > a.base + N.jumpHeight(this.cfg) + 2.3)) return this.fix(a); /* no higher than one jump from where they last stood, or from the head of somebody standing there */ if (ground || climb) a.base = s.y; }
    // Slide cooldown, with 150 ms to spare for reports that arrive unevenly. Both clocks have to agree: after a hiccup in the connection ours squeezes old reports together.
    const sliding = s.flags & F.SLIDE, slid = a.flags & F.SLIDE, wait = N.SLIDE_COOLDOWN * 1000 - 150; if (sliding && !slid && t - a.slidT < wait && s.t - a.slidS < wait) return this.fix(a); if (slid && !sliding) { a.slidT = t; a.slidS = s.t; }
    a.run -= d; if (up > 0) a.rise -= up; a.strikes = Math.max(0, a.strikes - 0.02);
    const F2 = s.flags & (1023 | F.CHARGE | F.DRY | F.QUICK | F.PRONE), cr = F2 & (F.CROUCH | F.SLIDE | F.PRONE) ? 1 : 0, wasUp = !(a.flags & F.GROUND); Object.assign(a, { x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch, vx: clamp(s.vx, -20, 20), vy: clamp(s.vy, -40, 20), vz: clamp(s.vz, -20, 20), flags: F2, h: N.heightOf(F2), t, cr: G.damp(a.cr, cr, 11, dt), sl: G.damp(a.sl, F2 & F.SLIDE ? 1 : 0, 14, dt) }); a.lean = this.leaning(a, s.lean, t, dt); if (a.pr || down) { a.pr = clamp(a.pr + (down ? dt : -dt) / N.PRONE.TIME, 0, 1); a.tw = s.tw; N.lies(W, a.x, a.y, a.z, a.yaw + a.tw, lying); a.sk = a.pr ? lying.k : 0; }
    this.mark(a);
    if (climb) a.top = a.y; else if (!ground) a.top = Math.max(a.top, a.y); else { const v = Math.sqrt(28 * Math.max(0, a.top - a.y)); a.top = a.y; if (wasUp && v > 11 && !this.cfg.one && !a.landed) this.hurt(a, (v - 11) * 16, null, { k: 'fall', part: 'leg' }); a.landed = null; if (a.alive) a.safe = { x: a.x, y: a.y, z: a.z }; }
  }
  // Bounced on loose tyres: only when they really are on them. It counts as a landing without damage, and moved() holds the flight to the height of one bounce.
  bounce(a, m) {
    const t = (W.tires || [])[m.i | 0], r = 0.34 + a.r + 0.3; if (!t || Math.abs(a.x - t.x) > r || Math.abs(a.z - t.z) > r || a.y < t.y - 0.3 || a.y > t.top + 0.7) return;
    a.sprung = t; a.landed = null; a.airAt = 0; a.top = Math.max(a.y, t.top); a.base = t.top + N.jumpHeight(this.cfg) * (N.TIRE.HEIGHT - 1); for (const o of this.actors.values()) if (!o.bot && o !== a) this.room.send(o.id, { t: 'tire', i: t.i });
  }
  // How far this player leans: never further or faster than anybody can, not while sprinting, jumping, sliding or climbing (a moment to straighten up is left), and never into a wall.
  leaning(a, want, t, dt) {
    if (N.leans(a.flags)) a.leanAt = t; if (!want || t - a.leanAt > 300) return 0; const most = 0.12 + dt * N.LEAN.SPEED * 0.5; want = clamp(clamp(want, -1, 1), a.lean - most, a.lean + most);
    const room = N.leanRoom(W, a, want, G.lerp(1.63, 1.08, a.cr), a.cr); return Math.abs(want) - Math.abs(room) < 0.03 ? want : room;
  }
  // Characters are solid. Each player's own screen already stops them, against others as they were a moment ago, and eases them apart if they
  // meet anyway. So only refuse what no delay explains: moving into someone at every place they have been for a full second. Someone who has
  // hardly moved in that time looks the same on every screen, so there the check is exact to 5 cm.
  walksInto(a, s, t) {
    const me = { y: s.y, r: a.r, h: N.heightOf(s.flags) }, inside = (p, o) => { const gap = G.bodyGap(me, { y: p.y, r: o.r, h: N.heightOf(p.flags) }); return gap - Math.hypot(s.x - p.x, s.z - p.z) > (Math.hypot(p.x - o.x, p.z - o.z) < 0.15 ? 0.05 : gap * 0.38); };
    for (const o of this.actors.values()) {
      if (o === a || !o.alive || o.away || o.t < t - 300) continue; const d = Math.hypot(s.x - o.x, s.z - o.z); if (d > 0.7 || d > Math.hypot(a.x - o.x, a.z - o.z) - 0.001) continue;
      if (o.hist.length && o.hist[0].t < t - 900 && o.hist.every((p) => p.t < t - 1000 || inside(p, o))) return true;
    }
    return false;
  }
  // May people be here: inside the outer walls, and in a part of the map that is open? Only maps with limits (W.within) ask this.
  allowed(x, z) { return !W.within || (W.within(x, z) && (!this.horde || this.horde.opened(x, z))); }
  // The safety check: whoever is outside the map all the same, however they got there, goes to the nearest safe spot inside.
  patrol() {
    if (!W.within) return; for (const a of this.actors.values()) { if (!a.alive || (this.allowed(a.x, a.z) && a.y > W.floor - 1)) continue; const p = this.shelter(a); a.returned = (a.returned || 0) + 1; if (a.bot) { Object.assign(a, p, { vx: 0, vy: 0, vz: 0 }); a.bot.path = null; a.hist.length = 0; this.mark(a); } else { a.safe = p; a.airAt = 1; this.fix(a); } }
  }
  shelter(a) { let best = null, bd = 1e9; for (let q = 0; q < nav.n; q++) { const x = nav.X[q], y = nav.Y[q], z = nav.Z[q], d = Math.hypot(x - a.x, z - a.z) + Math.abs(y - a.y) * 1.5; if (d < bd && nav.reach[q] && nav.pen[q] < 0.7 && this.allowed(x, z) && G.roomAt(this.actors.values(), a, x, y, z)) { bd = d; best = q; } } return best === null ? this.pickSpawn(a) : nav.at(best); }
  // Refuse a movement report and put the player back where the server last accepted them.
  fix(a) { const p = a.airAt || a.y < -4 ? a.safe : a; a.x = p.x; a.y = p.y; a.z = p.z; a.vx = a.vy = a.vz = 0; a.airAt = 0; a.top = a.y; a.seq++; a.strikes++; a.run = 2; a.rise = 2; a.hist.length = 0; this.mark(a); a.base = a.y; this.room.send(a.id, { t: 'fix', x: a.x, y: a.y, z: a.z, seq: a.seq, glass: [...this.glass] }); }

  /* ================= shooting ================= */
  fire(a, m, now) {
    const s = a.slots[m.i | 0] || a.slots[0]; if (s !== a.slots[this.heldAt(a)] || this.switching(a, now)) return this.sync(a); let w = s.w; const n = w.pellets || 1; if (this.frozen || !nums(m.o, 3) || !Array.isArray(m.d) || !m.d.length || m.d.length > n || !m.d.every((d) => nums(d, 3))) return;
    // guns with two ways of firing say which one it was. A charged shot needs the time and the ammo it costs, otherwise it counts as a normal one
    if (w.modes) { const q = w.modes[m.q === 1 ? 1 : 0]; w = q.pierce && (now - (a.zapAt || 0) < s.w.charge * 850 || s.mag < q.ammo) ? w.modes[0] : q; }
    // fire rate: a small allowance absorbs bunched-up packets, never a faster average
    if (a.tokGun !== s.id) { a.tokGun = s.id; a.tok = 1; } a.tok = Math.min(1 + (w.rpm / 60) * 0.35, a.tok + ((now - a.tokT) / 1000) * (w.rpm / 60)); a.tokT = now; if (a.tok < 0.75 || s.mag <= 0) return this.sync(a);
    const [ox, oy, oz] = m.o.map((v) => v / 1000), ey = a.y + N.low(a, a.cr > 0.5 ? 0.9 : 1.4); if (Math.hypot(ox - a.x, oy - ey, oz - a.z) > 2.5 || !W.clear(a.x, ey, a.z, ox, oy, oz, SHOT)) return this.sync(a);
    a.tok--; s.mag -= w.ammo || 1; a.zapAt = now; a.protect = 0; const dirs = m.d.map((d) => { const v = N.unvec(d), l = Math.hypot(...v) || 1; return v.map((q) => q / l); });
    this.shoot(a, [ox, oy, oz], dirs, s, w, Number.isInteger(m.n) ? m.n : -1, now);
  }
  // Show everyone a shot and send its bullets on their way. n: the shooter's own number for it. Their screen then says who it landed on (claim); without a number (AI soldiers) that is worked out here.
  shoot(a, [ox, oy, oz], dirs, s, w = s.w, n, now = this.last) {
    if (this.duel) this.duel.tally(a).fired++;
    dirs = dirs.map((d) => { const v = N.unvec(N.vec(d)), l = Math.hypot(...v); return v.map((q) => q / l); }); this.room.all({ t: 'sh', id: a.id, g: gunIndex(s.id), q: w.q || undefined, o: [ox, oy, oz].map(mm), d: dirs.map(N.vec) }, a.id); this.noise(a, a.x, a.z, 34); this.launch(a, ox, oy, oz, dirs, { k: s.id, w }, w, n, now);
  }
  launch(src, ox, oy, oz, dirs, info, w, n, now) { const b = dirs.map((d) => { const path = G.flight(W, ox, oy, oz, ...d, w), L = path[path.length - 1]; return { path, k: 0, t: 0, clear: 0, left: w.pierce || 1, met: [], over: false, ends: L.t + L.T }; }); this.shots.push({ src, w, info, n, b, at: now, t: 0, ends: Math.max(...b.map((q) => q.ends)) }); if (this.shots.length > 1500) this.shots.shift(); }
  // Move every bullet on to the present: windows break and barrels are hit when it gets there. AI soldiers' bullets also look for people, where they stand at that moment.
  stepShots(now) {
    const S = this.shots; let n = 0; for (const s of S) {
      const dt = (now - s.at) / 1000 - s.t, hits = new Map(); s.t += dt; if (dt > 0) for (const b of s.b) if (!b.over) b.over = !G.flyOn(b, dt, s.n === undefined ? (L, from, len, back) => this.meet(s, b, L, from, len, back, hits) : null, (L) => this.land(s, L)); this.wound(s, hits); if (this.over) return;
      if (s.n === undefined ? s.b.some((b) => !b.over) : s.t < s.ends + 1.5) S[n++] = s; // a claim needs a moment to get here
    } S.length = n;
  }
  // A fire extinguisher has been shot: it bursts once in a match, and its smoke hides everybody behind it. It hurts nobody.
  shotExt(v) { const i = EXTS.indexOf(v); if (i < 0 || this.burst.has(i)) return; this.burst.set(i, this.time); this.clouds.push(G.smokeCloud(W, v, this.time)); this.room.all({ t: 'ext', i }); }
  hidden(ax, ay, az, bx, by, bz) { return this.clouds.length > 0 && G.smokeHides(this.clouds, this.time, ax, ay, az, bx, by, bz); }
  land(s, L) { const { k, h } = L.end, ref = h.col && h.col.ref; if (h.col && h.col.car && h.col.car.type === 'extinguisher') return this.shotExt(h.col.car); if (k === 'glass') { if (h.col.on) this.smash([ref]); } else if (k === 'barrel') this.hurtBarrel(this.barrels[ref.i], G.falloff(s.w, L.dist + L.len), s.src, s.w === G.HELO); }
  meet(s, b, L, from, len, back, hits) {
    const s0 = from - back, x = L.x + L.dx * s0, y = L.y + L.dy * s0, z = L.z + L.dz * s0, max = len + back, when = s.at + (L.t + (from + len) / (L.len / Math.max(L.T, 1e-9))) * 1000;
    for (;;) {
      let best = max, who = null, part = null;
      for (const t of this.foes()) { if (!t.alive || !hostile(s.src, t) || b.met.includes(t.id)) continue; const cx = t.x - x, cz = t.z - z, along = cx * L.dx + cz * L.dz; if (along < -4 || along > max + 4 || Math.abs(cx * L.dz - cz * L.dx) > 3) continue; const q = (t.zed ? G.zedHit : N.hit)(this.at(t, when), x, y, z, L.dx, L.dy, L.dz, best, 0, null, t.zed); if (q) { best = q.t; who = t; part = q.part; } }
      const H = this.helo; if (H && hostile(s.src, H.src)) { const q = G.heloHit(H, x, y, z, L.dx, L.dy, L.dz, best); if (q >= 0) { this.count(s, L, H, 'hull', s0 + q, hits); return true; } }
      if (!who) return false; b.met.push(who.id); this.count(s, L, who, part, s0 + best, hits); if (--b.left <= 0) return true;
    }
  }
  count(s, L, t, part, at, hits) { const dist = L.dist + at, amt = G.falloff(s.w, dist) * G.partMult(s.w, part) * L.power, q = hits.get(t); if (!q) hits.set(t, { amt, part, dx: L.dx, dy: L.dy, dz: L.dz, dist, wall: L.wall }); else { q.amt += amt; if (part === 'head') q.part = 'head'; } }
  wound(s, hits) { if (this.duel && hits.size && !s.met) { s.met = true; this.duel.tally(s.src).landed++; } for (const [t, h] of hits) if (t.helo) this.hurtHelo(t, h.amt, s.src, s.info); else this.hurt(t, h.amt, s.src, { ...s.info, part: h.part, dx: h.dx, dy: h.dy, dz: h.dz, dist: h.dist, wall: h.wall }); }
  // The shooter's screen says a bullet landed on somebody: it only counts if that bullet really exists, has had the time to get there, and passes through that player
  // as they stood at the moment the shooter saw. Walls are part of the path, so nobody can be hit through one.
  claim(a, m, now) {
    const s = this.shots.find((q) => q.src === a && q.n === m.n); if (!s || !Array.isArray(m.h) || m.n === undefined) return; const hits = new Map();
    for (const c of m.h.slice(0, 40)) {
      if (!Array.isArray(c) || !nums([c[0], c[1], c[3], c[4]], 4)) continue; if (c[1] === -1) { // the helicopter: it has to have been in the way at some moment of the last half second
        const b = s.b[c[0]], H = this.helo, fly = c[4] / 1000; if (!H || !b || b.left <= 0 || !hostile(a, H.src) || s.at + c[4] > now + 300) continue;
        for (const L of b.path) { if (L.t + L.T < fly - 0.04) continue; if (L.t > fly + 0.04) break; let q = -1; for (let i = H.past.length - 1; i >= 0 && q < 0; i--) q = G.heloHit(H.past[i], L.x, L.y, L.z, L.dx, L.dy, L.dz, L.len + (L.end ? 0 : 0.5), 0.3); if (q >= 0) { b.left = 0; b.over = true; this.count(s, L, H, 'hull', q, hits); break; } } continue; }
      const b = s.b[c[0]], t = this.horde ? this.horde.list.get(c[1]) : this.actors.get(c[1]), fly = c[4] / 1000; if (!b || b.left <= 0 || !t || !t.alive || !hostile(a, t) || b.met.includes(t.id) || s.at + c[4] > now + 300) continue;
      const st = this.at(t, clamp(c[3], now - 600, now)); for (const L of b.path) { if (L.t + L.T < fly - 0.04) continue; if (L.t > fly + 0.04) break; const q = (t.zed ? G.zedHit : N.hit)(st, L.x, L.y, L.z, L.dx, L.dy, L.dz, L.len + (L.end ? 0 : 0.3), 0.2, String(c[2]), t.zed); if (q) { b.met.push(t.id); if (--b.left <= 0) b.over = true; this.count(s, L, t, q.part, q.t, hits); break; } }
    }
    this.wound(s, hits);
  }
  noise(src, x, z, range) { src.firedAt = this.time; for (const a of this.actors.values()) if (a.bot && a.alive && hostile(a, src)) { const d = Math.hypot(a.x - x, a.z - z); if (d < range) a.bot.hear(src, d); } }
  // Losing teams' bots shoot slightly straighter and leaders' slightly worse, which keeps matches close.
  edge(team) { return this.cfg.ffa || !this.cfg.limit ? 1 : 1 + clamp((this.score[team] - this.score[1 - team]) / this.cfg.limit * 1.6, -0.35, 0.5); }
  reload(a, m, now) {
    const s = a.slots[m.i | 0] || a.slots[0], w = s.w; if (s !== a.slots[this.heldAt(a)] || this.switching(a, now)) { a.reload = null; return this.sync(a); } if (m.k === 0) { a.reload = { s, at: now, need: w.shells ? 0 : (s.mag === 0 ? w.reloadE * 0.86 : w.reload * 0.66) * 1000 }; return; }
    const r = a.reload; if (!r || r.s !== s || s.res <= 0 || s.mag >= w.mag) return this.sync(a);
    if (m.k === 2 && w.shells) { if (now - (r.shell || 0) < w.reload * 400) return this.sync(a); r.shell = now; s.mag++; if (s.res < G.ENDLESS) s.res--; } else if (m.k === 1 && !w.shells && now - r.at > r.need * 0.5) { const n = Math.min(w.mag - s.mag, s.res); s.mag += n; if (s.res < G.ENDLESS) s.res -= n; a.reload = null; } else this.sync(a);
  }
  melee(a, m, now) {
    if (this.frozen || this.cfg.one || !nums(m.d, 3)) return; if (this.horde && a.melee) return this.horde.swing(a, m, now); const K = N.knife(this.cfg); if (now < (a.swingAt || 0) - 150) return; a.protect = 0; const [dx, dy, dz] = N.unvec(m.d), t = this.horde ? this.horde.list.get(m.id) : this.actors.get(m.id), foe = t && t.alive && hostile(a, t), p = foe && this.at(t, clamp(Number(m.vt) || now, now - 600, now)), body = foe && N.nearest(p, a.x, a.z), far = foe ? Math.hypot(body.x - a.x, body.z - a.z) : 99;
    a.swingAt = Math.max(a.swingAt || 0, now - 250) + (far < K.reach + 2.5 ? K.swing : K.miss) * 1000; // a stab at nobody takes longer. On time over many stabs, but a late message is not punished
    if (foe) { if (far < K.reach + 0.9 && Math.abs(p.y - a.y) < 1.8 && W.clear(a.x, a.y + N.low(a, 1.2), a.z, body.x, p.y + N.low(p, 1.0), body.z, SHOT)) this.hurt(t, K.damage, a, { k: 'knife', part: 'chest', dx, dy: 0, dz, dist: 1 }); return; }
    this.nick(a, m, 1.9);
  }
  // A blade that met nobody can still break a window.
  nick(a, m, reach) {
    const [dx, dy, dz] = N.unvec(m.d), h = W.ray(a.x, a.y + N.eyeOf(a, a.cr > 0.5 ? 1 : 1.6), a.z, dx, dy, dz, reach, SHOT), r = h && h.col && h.col.ref; if (r && r.kind === 'glass') this.smash([r]);
  }

  /* ================= grenades, barrels, explosions ================= */
  nade(a, m) {
    const kind = m.k === 'flash' ? 'flash' : 'frag', left = kind === 'frag' ? 'lethal' : 'tactical'; if (this.frozen || !nums(m.p, 3) || !nums(m.v, 3) || a[left] <= 0 || typeof m.n !== 'number') return this.horde && this.room.send(a.id, { t: 'supply', k: 'left', n: a.lethal });
    const [x, y, z] = m.p, sp = Math.hypot(...m.v), k = sp > 26 ? 26 / sp : 1; if (Math.hypot(x - a.x, y - a.y - 1.3, z - a.z) > 2.6) return; a[left]--; a.protect = 0; const n = { id: a.id + ':' + Math.abs(m.n | 0), kind, src: a, x, y, z, vx: m.v[0] * k, vy: m.v[1] * k, vz: m.v[2] * k, t: kind === 'frag' ? clamp(Number(m.f) || G.GRENADES.FRAG_EXPLODES_AFTER, 0.05, G.GRENADES.FRAG_EXPLODES_AFTER) : G.GRENADES.FLASH_EXPLODES_AFTER, acc: 0, rest: false };
    this.nades.push(n); this.room.all({ t: 'nade', n: n.id, id: a.id, k: kind, p: m.p, v: [n.vx, n.vy, n.vz], f: n.t }, a.id);
  }
  stepNades(dt) {
    for (let i = this.nades.length - 1; i >= 0; i--) { const n = this.nades[i]; n.t -= dt; for (n.acc += dt; n.acc >= 1 / 60 && !n.rest; n.acc -= 1 / 60) G.nadeStep(W, n, 1 / 60, (g) => this.smash([g]));
      if (n.kind === 'frag' && n.t < G.GRENADES.BOTS_RUN_WITH_LEFT) for (const a of this.actors.values()) if (a.bot && a.alive && hostile(n.src, a) && Math.hypot(a.x - n.x, a.z - n.z) < 6) a.bot.flee(n);
      if (n.t <= 0) { this.nades.splice(i, 1); if (n.kind === 'frag') this.explode('frag', n.x, n.y + 0.1, n.z, n.src, { n: n.id }); else { this.room.all({ t: 'flash', n: n.id, id: n.src.id, p: [n.x, n.y + 0.2, n.z] }); this.blind(n); } } }
  }
  blind(n) { for (const a of this.actors.values()) { if (!a.bot || !a.alive || !hostile(n.src, a)) continue; const eye = a.y + N.eyeOf(a, 1.6), ex = a.x - n.x, ey = eye - n.y - 0.2, ez = a.z - n.z, d = Math.hypot(ex, ey, ez); if (d > 17 || !W.clear(n.x, n.y + 0.2, n.z, a.x, eye, a.z, SEE)) continue; const facing = (ex * Math.sin(a.yaw) + ez * Math.cos(a.yaw)) / Math.max(d, 0.1) > 0.2; a.bot.blind = Math.max(a.bot.blind, (1 - d / 19) * (facing ? 4 : 1.7)); this.room.send(n.src.id, { t: 'hit', k: 'hit', n: 0, id: a.id }); } }
  smash(list) { const out = []; for (const g of list) if (!this.glass.has(g.i)) { this.glass.add(g.i); g.col.on = false; out.push(g.i); } if (out.length) this.room.all({ t: 'glass', i: out }); }
  hurtBarrel(b, d, src, air) { if (b.dead) return; b.hp -= d; if (b.hp <= 0 && b.fuse < 0) { b.fuse = 0.05; b.src = src; b.air = !!air; } else if (b.hp < 40 && !b.burn) { b.burn = true; this.room.all({ t: 'burn', i: b.i }); } }
  stepBarrels(dt) { if (this.clouds.length) this.clouds = this.clouds.filter((c) => this.time - c.at < G.EXTINGUISHER.BLOCKS + G.EXTINGUISHER.FADES); for (const b of this.barrels) { if (b.dead) continue; if (b.burn) { b.hp -= dt * 14; if (b.hp <= 0 && b.fuse < 0) b.fuse = 0; } if (b.fuse >= 0) { b.fuse -= dt; if (b.fuse < 0) { b.dead = true; b.burn = false; BARRELS[b.i].col.on = false; this.explode('barrel', b.x, b.y + 0.5, b.z, b.src, { b: b.i }, b.air); } } } }
  explode(kind, x, y, z, src, more, air = G.AIR_KILL(kind)) {
    const B = G.BLAST[kind]; this.room.all({ t: 'boom', k: kind, p: [x, y, z], id: src ? src.id : 0, ...more }); if (src) this.noise(src, x, z, 40);
    for (const a of [...this.bodies()]) { if (!a.alive || (a !== src && src && !hostile(src, a))) continue; const cy = a.y + N.low(a, 0.9), d = Math.hypot(a.x - x, cy - y, a.z - z); if (d > B.r) continue; if (!W.clear(x, y + 0.25, z, a.x, a.y + N.low(a, 1.3), a.z, SEE) && !W.clear(x, y + 0.25, z, a.x, a.y + N.low(a, 0.5), a.z, SEE)) continue; const l = Math.max(d, 0.3); this.hurt(a, B.dmg * (1 - Math.pow(d / B.r, 1.6)) * (a === src ? 0.75 : 1), src, { k: kind, air, part: 'blast', blast: true, dx: (a.x - x) / l, dy: 0.35, dz: (a.z - z) / l, x, z, dist: src ? Math.hypot(src.x - a.x, src.z - a.z) : 0 }); }
    for (const b of this.barrels) if (!b.dead) { const d = Math.hypot(b.x - x, b.y + 0.4 - y, b.z - z); if (d < B.r * 0.8 && d > 0.01) { b.hp = 0; if (b.fuse < 0) { b.fuse = 0.12 + d * 0.05; b.src = src; b.air = air; } } }
    this.smash(GLASS.filter((g) => Math.hypot(g.x - x, g.y - y, g.z - z) < B.r * 1.1));
  }

  /* ================= health, deaths and scoring ================= */
  hurt(t, amt, src, info) {
    if (t.zed) return this.horde.hurt(t, amt, src, info); if (!t.alive || amt <= 0 || this.over || this.frozen || (t.protect > this.time && src !== t) || (this.duel && this.duel.phase !== 'fight')) return; const self = src === t; if (src && src.bot && !self) amt *= t.bot ? 0.45 : src.bot.diff.dmg; if (this.cfg.one && info.w && !self) amt = Math.max(amt, t.hp); /* One Shot: any bullet that hits, wherever */ if (this.duel && src && !self) this.duel.tally(src).dealt += Math.min(amt, t.hp); t.hp -= amt; t.lastHurt = this.time; if (src && !self) t.damagers.set(src, this.time); const dead = t.hp <= 0;
    this.room.send(t.id, { t: 'hurt', n: Math.round(amt), h: Math.max(0, Math.ceil(t.hp)), id: src && !self ? src.id : 0, x: info.blast ? info.x : src ? src.x : t.x, z: info.blast ? info.z : src ? src.z : t.z });
    if (src && !self) this.room.send(src.id, { t: 'hit', k: dead ? 'kill' : info.part === 'head' ? 'head' : 'hit', n: Math.round(amt), id: t.id }); if (dead) this.kill(t, src, info); else if (t.bot) t.bot.hurt(amt, src, info);
  }
  award(a, pts, label, big) { a.score += pts; a.cash += pts; this.boardDirty = true; this.room.send(a.id, { t: 'pts', n: pts, l: label, b: big ? 1 : 0 }); }
  medal(a, n, d) { this.room.send(a.id, { t: 'medal', n, d: d || '' }); }
  kill(t, src, info) {
    if (this.horde) return this.horde.fell(t, src, info);
    const self = !src || src === t, ended = t.streak, air = !!info.air || G.AIR_KILL(info.k), knife = info.k === 'knife', head = info.part === 'head' && !knife; t.hp = 0; t.alive = false; t.deaths++; t.streak = 0; t.vx = t.vy = t.vz = 0; t.respawnAt = this.time + this.cfg.respawn; this.boardDirty = true;
    this.room.all({ t: 'kill', id: t.id, by: self ? 0 : src.id, k: info.k, part: info.part, d: N.vec([info.dx || 0, info.dy || 0, info.dz || 0]), dist: Math.round((info.dist || 0) * 10) / 10, wall: info.wall ? 1 : 0, blast: info.blast ? 1 : 0, hp: self ? 0 : Math.max(0, Math.round(src.hp)), wait: Number.isFinite(this.cfg.respawn) ? this.cfg.respawn : -1 });
    const gun = t.slots.find((s) => gunIndex(s.id) === t.gun); if (gun && gun.id !== 'pistol' && !this.cfg.one && !this.duel) this.addDrop(gun.id, t.x, t.y, t.z, gun.mag, gun.res);
    for (const [a, tm] of t.damagers) if (a !== src && !a.gone && this.time - tm < 6) { a.assists++; this.award(a, 40, 'ASSIST'); } t.damagers.clear(); this.streakNews(t);
    if (!self) {
      const a = src; if (this.duel && head) this.duel.tally(a).heads++; a.kills++; if (!air) a.streak++; if (this.cfg.rules === 'tdm') this.score[a.team]++; this.award(a, head ? 125 : 100, head ? 'HEADSHOT' : knife ? 'KNIFE KILL' : info.blast ? 'BLOWN UP' : info.wall ? 'WALLBANG' : 'ENEMY KILLED', true);
      a.combo = this.time - a.lastKill < 3.2 ? a.combo + 1 : 1; a.lastKill = this.time; const multi = { 2: 'DOUBLE KILL', 3: 'TRIPLE KILL', 4: 'QUAD KILL', 5: 'RAMPAGE', 6: 'UNSTOPPABLE' }[a.combo]; if (multi) { this.award(a, 50 * (a.combo - 1), ''); this.medal(a, multi, a.combo + ' rapid kills'); }
      if (!this.first) this.medal(a, 'FIRST BLOOD', 'Drew first blood'); if (info.w && info.dist > 38) this.medal(a, 'LONGSHOT', Math.round(info.dist) + ' m'); else if (info.w && info.dist < 2.6) this.medal(a, 'POINT BLANK'); if (a.nemesis === t.id) { a.nemesis = 0; this.medal(a, 'PAYBACK', 'Killed ' + t.name); this.award(a, 25, ''); } if (ended >= 4) this.medal(a, 'SHUTDOWN', 'Ended a ' + ended + ' streak'); if (a.dry >= 3) this.medal(a, 'COMEBACK', 'Broke a losing run'); a.dry = 0; if (a.alive && a.hp < 22) this.medal(a, 'SURVIVOR', 'Killed on the brink'); if (info.wall) this.medal(a, 'PENETRATOR', 'Through cover');
      for (const f of this.flags) if (Math.hypot(f.x - t.x, f.z - t.z) < 7) { this.award(a, 50, (f.owner === a.team ? 'DEFEND ' : 'ASSAULT ') + f.id); break; }
      const loop = air ? 0 : ((a.streak - 1) % 8) + 1; let fresh = null; for (const k in G.STREAKS) if (!this.cfg.one && !this.duel && G.STREAKS[k].kills === loop) { a.ready[k]++; fresh = k; } const named = { 5: 'KILLING SPREE', 10: 'MERCILESS', 15: 'RUTHLESS', 20: 'RELENTLESS', 25: 'NUCLEAR' }[a.streak]; if (named && !air) this.medal(a, named, a.streak + ' kills without dying'); this.streakNews(a, fresh); t.nemesis = a.id; t.dry++; this.first = true;
    }
    this.check();
  }
  streakNews(a, fresh) { this.room.send(a.id, { t: 'str', n: a.streak, r: Object.values(a.ready), f: fresh || 0 }); }
  check() {
    if (this.horde) return this.horde.check(); if (this.over || this.frozen) return; if (this.duel) return this.duel.fallen(); const list = [...this.actors.values()].filter((a) => !a.spec), c = this.cfg;
    if (c.ffa) { const top = list.find((a) => a.kills >= c.limit); if (top) this.end(top.id); } else if (Math.max(...this.score) >= c.limit) this.end(this.leader());
  }
  leader() { return this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1; }
  timeUp() {
    if (!this.cfg.ffa) return this.end(this.leader()); const list = [...this.actors.values()].filter((a) => !a.spec);
    list.sort((a, b) => b.kills - a.kills || b.score - a.score || b.hp - a.hp); const [a, b] = list; this.end(a && (!b || a.kills !== b.kills || a.score !== b.score) ? a.id : 0);
  }
  end(win) { if (this.over) return; this.over = true; this.result = win; this.boardDirty = false; this.room.all({ t: 'over', win, score: this.score, b: this.board(), time: this.cfg.time && this.clock <= 0 ? 1 : 0, wave: this.horde ? this.horde.wave : undefined, du: this.duel ? this.duel.state(true) : undefined }); this.room.matchOver(win); }
  board() { if (this.horde) return this.horde.table(); return [...this.actors.values()].filter((a) => !a.pick).map((a) => [a.id, a.kills, a.deaths, a.assists, a.score]); }

  /* ================= domination ================= */
  flagState() { return this.flags.map((f) => [f.owner, f.by, Math.round(f.prog * 100), f.contest ? 1 : 0]); }
  stepFlags(dt) {
    for (const f of this.flags) {
      const on = [...this.actors.values()].filter((a) => a.alive && Math.abs(a.y) < 2.4 && Math.hypot(a.x - f.x, a.z - f.z) < f.r), n = [0, 1].map((t) => on.filter((a) => a.team === t).length), t = n[0] > n[1] ? 0 : n[1] > n[0] ? 1 : -1; f.contest = n[0] > 0 && n[1] > 0;
      if (!f.contest && t >= 0 && t !== f.owner) { if (f.by !== t && f.prog > 0) f.prog = Math.max(0, f.prog - dt * 0.4); else { f.by = t; f.prog += dt * (0.075 + Math.min(3, n[t]) * 0.055); } if (f.prog >= 1) { const was = f.owner; f.owner = t; f.prog = 0; f.by = -1; for (const a of on) if (a.team === t) this.award(a, was >= 0 ? 200 : 150, 'CAPTURED ' + f.id, true); } } else if ((t < 0 && !f.contest) || t === f.owner) f.prog = Math.max(0, f.prog - dt * 0.25);
    }
    this.domT += dt; if (this.domT >= 3) { this.domT -= 3; for (const f of this.flags) if (f.owner >= 0) this.score[f.owner]++; this.check(); }
  }

  /* ================= dropped weapons ================= */
  dropMsg(d) { if (this.horde) return this.horde.dropMsg(d); return { t: 'drop', n: d.n, g: d.id, x: d.x, y: d.y, z: d.z, mag: d.mag, res: d.res, used: d.used ? 1 : 0 }; }
  addDrop(id, x, y, z, mag, res) { const d = { n: this.dropId++, id, x, y, z, mag, res, used: false, until: this.time + 26 }; this.drops.set(d.n, d); this.room.all(this.dropMsg(d)); if (this.drops.size > 14) this.takeDrop(this.drops.keys().next().value); }
  takeDrop(n) { this.drops.delete(n); this.room.all({ t: 'undrop', n }); }
  near(a, d, r) { return d && Math.hypot(d.x - a.x, d.z - a.z) < r && Math.abs(d.y - a.y) < 2; }
  pick(a, m) { const d = this.drops.get(m.n); if (this.horde) return this.horde.pick(a, d); if (!this.near(a, d, 2.2) || d.used) return; const s = a.slots[0], p = a.slots[1], r = s.res, q = p.res; if (r >= s.w.reserve) return; d.used = true; s.res = Math.min(s.w.reserve, r + s.w.mag); p.res = Math.min(75, q + 15); this.room.send(a.id, { t: 'res', add: [s.res - r, p.res - q] }); if (d.id === s.id) this.takeDrop(d.n); else this.room.all({ t: 'used', n: d.n }); }
  swapGun(a, m) { const d = this.drops.get(m.n), o = a.slots[0]; if (this.horde) return this.horde.take(a, d, this.heldAt(a)); if (!this.near(a, d, 2.8) || d.id === o.id) return this.sync(a); this.takeDrop(d.n); this.addDrop(o.id, a.x, a.y, a.z, o.mag, o.res); const w = G.WEAPONS[d.id]; a.slots[0] = { id: d.id, w, mag: clamp(d.mag, 1, w.mag), res: w.mag * 2 }; this.change(a, 0, true); this.room.send(a.id, { t: 'ammo', s: this.slotMsg(a), eq: 1 }); }

  /* ================= killstreaks ================= */
  streak(a, m) {
    if (this.frozen || this.cfg.one || this.duel || !a.ready[m.k]) return this.streakNews(a);
    if (m.k === 'uav') { a.ready.uav--; this.room.all({ t: 'uav', id: a.id }); for (const o of this.actors.values()) if (o.bot && o.alive && o.team === a.team) for (const e of this.actors.values()) if (e.alive && hostile(o, e)) o.bot.hear(e, 30); } else if (m.k === 'gunship') { if (this.helo) return this.room.send(a.id, { t: 'busy' }); a.ready.gunship--; this.helo = { helo: true, id: -1, hp: G.HELICOPTER.HEALTH, src: a, t: 0, x: -110, y: 34, z: -70, vx: 0, vz: 0, a: 2.4, yaw: 0, pitch: 0, fire: 0, burst: 0, tgt: null, re: 0, past: [] }; this.room.all({ t: 'helo', id: a.id }); } else if (m.k === 'airstrike') {
      if (!nums([m.x, m.z], 2) || Math.abs(m.x) > 50 || Math.abs(m.z) > 36 || W.inside(m.x, 9, m.z)) return this.streakNews(a); a.ready.airstrike--; const q = (Math.random() < 0.5 ? 0 : Math.PI), ux = Math.cos(q + G.rand(-0.35, 0.35)), uz = Math.sin(q + G.rand(-0.35, 0.35)), l = Math.hypot(ux, uz), dx = ux / l, dz = uz / l;
      for (let i = 0; i < 2; i++) this.jets.push({ src: a, x: m.x - dx * 330 - uz * i * 14, z: m.z - dz * 330 + ux * i * 14, y: 46 + i * 4, dx, dz, t: 0, tx: m.x - uz * (i ? 3 : -3), tz: m.z + ux * (i ? 3 : -3), dropped: 0 }); this.room.all({ t: 'air', id: a.id, x: m.x, z: m.z, c: [ux, uz] });
    } else return; this.streakNews(a);
  }
  stepAir(dt) {
    for (let i = this.jets.length - 1; i >= 0; i--) { const j = this.jets[i]; j.t += dt; if (j.t < 0.9) continue; j.x += j.dx * 135 * dt; j.z += j.dz * 135 * dt; const along = (j.tx - j.x) * j.dx + (j.tz - j.z) * j.dz; while (j.dropped < 5 && along < 135 * 1.28 + 12 - j.dropped * 6) { const lag = (135 * 1.28 + 12 - j.dropped * 6 - along); j.dropped++; this.bombs.push({ x: j.x - j.dx * lag, y: j.y - 1, z: j.z - j.dz * lag, vx: j.dx * 135, vy: 0, vz: j.dz * 135, t: 1.28, src: j.src }); } if (j.t > 7) this.jets.splice(i, 1); }
    for (let i = this.bombs.length - 1; i >= 0; i--) { const b = this.bombs[i]; b.t -= dt; b.vy += 56 * dt; const nx = b.x + b.vx * dt, ny = b.y - b.vy * dt, nz = b.z + b.vz * dt, d = [nx - b.x, ny - b.y, nz - b.z], l = Math.hypot(...d) || 1, h = W.ray(b.x, b.y, b.z, d[0] / l, d[1] / l, d[2] / l, l, SEE); if (h || b.t < -0.6) { const p = h ? [h.x + h.nx * 0.3, h.y + h.ny * 0.3, h.z + h.nz * 0.3] : [nx, 0.2, nz]; this.bombs.splice(i, 1); if (Math.abs(p[0]) < 60 && Math.abs(p[2]) < 46) this.explode('air', p[0], p[1], p[2], b.src); continue; } b.x = nx; b.y = ny; b.z = nz; }
    const h = this.helo; if (!h) return; h.t += dt; const leave = h.t > G.HELICOPTER.STAYS; h.a += dt * 0.17; const tx = leave ? 160 : Math.cos(h.a) * 34, tz = leave ? -120 : Math.sin(h.a) * 25, k = leave ? 0.35 : 0.8, vx = (tx - h.x) * k, vz = (tz - h.z) * k, sp = Math.hypot(vx, vz), m = Math.min(1, 20 / (sp || 1)); h.vx = vx * m; h.vz = vz * m; h.pitch = G.heloPitch(sp * m); h.x += vx * m * dt; h.z += vz * m * dt; h.y = G.damp(h.y, leave ? 45 : 21 + Math.sin(h.t * 0.5) * 1.4, 0.6, dt); h.past.push({ x: h.x, y: h.y, z: h.z, yaw: h.yaw, pitch: h.pitch }); if (h.past.length > 14) h.past.shift();
    if (!h.tgt || !h.tgt.alive || h.t > h.re) { h.re = h.t + 1.2; let bd = 60; h.tgt = null; for (const a of this.actors.values()) if (a.alive && hostile(h.src, a)) { const d = Math.hypot(a.x - h.x, a.z - h.z); if (d < bd && W.clear(h.x, h.y - 1.4, h.z, a.x, a.y + N.low(a, 1.4), a.z, SEE) && !this.hidden(h.x, h.y - 1.4, h.z, a.x, a.y + N.low(a, 1.4), a.z)) { bd = d; h.tgt = a; } } }
    const t = h.tgt && !leave ? h.tgt : null, want = t ? Math.atan2(-(t.x - h.x), -(t.z - h.z)) : Math.atan2(-vx, -vz); h.yaw += G.wrapPi(want - h.yaw) * Math.min(1, dt * 2.2); h.fire -= dt;
    while (t && t.alive && h.fire <= 0 && h.t > 5) { h.burst = h.burst > 0 ? h.burst - 1 : 13; h.fire += h.burst ? 0.075 : 1.3; if (h.burst) { const [gf, gd] = G.HELICOPTER.GUN, ox = h.x - Math.sin(h.yaw) * gf, oy = h.y - gd, oz = h.z - Math.cos(h.yaw) * gf, far = Math.hypot(t.x - ox, t.y - oy, t.z - oz), ft = G.flightTime(G.HELO, far), d = [t.x + t.vx * ft + G.gauss() * 1.5 - ox, t.y + N.low(t, 0.9) + G.holdOver(G.HELO, far) + G.gauss() * 0.6 - oy, t.z + t.vz * ft + G.gauss() * 1.5 - oz], l = Math.hypot(...d), u = d.map((v) => v / l); this.room.all({ t: 'hs', id: h.src.id, o: [ox, oy, oz].map(mm), d: N.vec(u) }); this.launch(h.src, ox, oy, oz, [u], { k: 'helo' }, G.HELO, undefined, this.last); } } if (h.fire < 0) h.fire = 0;
    if (leave && h.x > 120) { this.helo = null; this.room.all({ t: 'heloff' }); }
  }
  // Somebody's bullet has hit the helicopter. Bringing it down is no kill, and counts for no streak and no score.
  hurtHelo(h, amt, src, info) {
    if (h !== this.helo || this.over || !src || !hostile(src, h.src)) return; h.hp = Math.max(0, h.hp - amt); this.room.send(src.id, { t: 'hh', n: Math.ceil(h.hp) }); if (h.hp > 0) return;
    this.helo = null; this.shots = this.shots.filter((s) => s.w !== G.HELO); // its gun falls silent at once
    this.room.all({ t: 'hdown', id: src.id, o: h.src.id, k: info.k, f: G.heloFall(h, (x, y, z) => { const r = W.ray(x, y, z, 0, -1, 0, y + 1, SHOT); return r ? r.y : 0; }) });
  }

  /* ================= one server step ================= */
  tick(now) {
    const dt = this.last ? Math.min(0.25, (now - this.last) / 1000) : 0; this.last = now; if (this.over) return; this.enter(); this.time += dt;
    for (const a of this.choosing()) if (this.time >= a.pickBy) this.place(a, this.smallerTeam());
    if (this.frozen) {
      const n = this.waitFor(); if (n !== this.holding) { this.holding = n; this.room.all({ t: 'hold', n, intro: this.intro }); } if (!n) this.intro -= dt; // the countdown waits while people choose
      if (this.intro <= 0) { this.frozen = false; this.teamsDirty = true; for (const a of this.actors.values()) if (a.bot) a.bot.nadeT = this.time + G.rand(6, 20); if (this.duel) this.duel.phase = 'fight'; this.room.all({ t: 'go' }); this.check(); }
    } else {
      if (this.cfg.time && !this.duel) this.clock = Math.max(0, this.clock - dt);
      for (const a of this.actors.values()) { if (a.alive) { if (this.time - a.lastHurt > 4.2 && a.hp < a.maxHp) a.hp = Math.min(a.maxHp, a.hp + 38 * N.HEALING_SPEED * dt); } else if (!a.spec && !a.away && this.time >= a.respawnAt) this.spawn(a); }
      for (const a of this.actors.values()) if (a.bot && a.alive && !this.over) a.bot.step(Math.max(dt, 0.001), now);
      if (this.horde && !this.over) this.horde.step(dt, now); if (!this.over) this.patrol();
      this.stepShots(now); if (this.over) return; this.stepNades(dt); this.stepBarrels(dt); this.stepAir(dt); for (const [n, d] of this.drops) if (this.time > d.until) this.takeDrop(n); if (this.flags.length) this.stepFlags(dt); if (this.duel) { if (!this.over) this.duel.step(dt); } else if (this.cfg.time && !this.over && this.clock <= 0) this.timeUp();
    }
    if (this.over) return; if (this.boardDirty) { this.boardDirty = false; this.room.all({ t: 'board', b: this.board() }); } if (this.teamsDirty) { this.teamsDirty = false; for (const a of this.choosing()) this.room.send(a.id, this.teams(a)); } this.snapshot(now);
  }
  waitFor() { return this.time < N.PICK + 5 ? this.choosing().filter((a) => !a.away).length : 0; }
  snapshot(now) {
    const p = []; for (const a of this.actors.values()) if (a.alive && a.t !== a.sentT) { a.sentT = a.t; const q = [a.id, ...N.pack(a.t, a.seq, a)], low = a.sw && this.time < a.sw.half && a.shown; if (!low) a.shown = { gun: a.gun, up: !!a.slots[this.heldAt(a)].up }; q[12] = a.shown.gun; if (a.shown.up) q[11] |= F.UP; if (a.sw && this.time < a.sw.end) q[11] = (q[11] & ~(F.ADS | F.RELOAD | F.CHARGE)) | (low ? F.LOWER : 0); p.push(q); } const h = this.helo;
    const rest = JSON.stringify({ s: Math.round(now), c: Math.round(this.clock * 10) / 10, ts: this.score, p, fl: this.flags.length ? this.flagState() : undefined, he: h ? [+h.x.toFixed(2), +h.y.toFixed(2), +h.z.toFixed(2), +h.yaw.toFixed(3), +h.pitch.toFixed(3), Math.ceil(h.hp), h.src.id] : undefined, w: this.horde ? this.horde.news() : undefined, zd: this.horde ? this.horde.pack() : undefined }).slice(1);
    const cash = !!this.horde; // everyone is told their own points
    for (const a of this.actors.values()) if (!a.pick) this.room.raw(a.id, '{"t":"S","h":' + Math.max(0, Math.ceil(a.hp)) + (cash ? ',"m":' + a.cash : '') + ',' + rest);
  }
}
return { Arena, G, W, SPOTS, pairs, map, nav, doors: DOORS };
};
const made = {}, on = (mapId) => made[mapId] || (made[mapId] = load(mapId)), forMode = (mode) => on(globalThis.G.NET.MODES[mode].map || 'yard');
if (NODE) { on('stop'); module.exports = { ...on('yard'), forMode }; } else globalThis.G.loadArena = forMode;
})();
