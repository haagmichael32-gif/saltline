// net.js - online play in the browser: the connection, the other players, and showing what the server decides.
// Your own movement runs locally so it feels instant; health, kills, scores, flags and the clock only change when the server says so.
(function () {
  const G = globalThis.G, T = globalThis.THREE, R = G.NET, F = R.F, C = G.combat, M = G.match, N = G.net, $ = (id) => document.getElementById(id), clamp = G.clamp;
  const now = () => performance.now(), esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  Object.assign(N, { on: false, room: null, me: 0, phase: 'off', error: '', info: '', ping: 0, side: 0, teams: null, watching: null, byId: new Map(), local: null });
  let sock = null, hello = null, token = '', code = '', wantAt = 0, lostAt = 0, heardAt = 0, tryAt = 0, checkedAt = 0, rtt = 0, offs = null, sim = 0, acc = 0, seq = 0, team = 0, nadeN = 0, watchAt = 0, gone = new Map(), prevBy = [];

  /* ================= connection ================= */
  // The page's own server unless the player typed another address. Empty when there is none (a file opened from disk).
  N.address = () => {
    const typed = (G.settings.server || '').trim(); if (!typed) return /^https?:$/.test(location.protocol) ? location.origin.replace(/^http/, 'ws') : '';
    const local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(typed.replace(/^\w+:\/\//, '')), full = /^\w+:\/\//.test(typed) ? typed : (local ? 'http://' : 'https://') + typed;
    try { return new URL(full).origin.replace(/^http/, 'ws'); } catch (e) { return ''; }
  };
  const MENU = new Set(['joined', 'room', 'err', 'note', 'pong', 'teams', 'begin']); // what still matters while choosing a team
  const send = (o) => { if (N.local) N.local.out.push(JSON.stringify(o)); else if (sock && sock.readyState === 1) sock.send(JSON.stringify(o)); };
  const fail = (msg) => { drop(); N.phase = 'off'; N.error = msg; G.menu.refresh(); };
  const drop = () => { const s = sock; sock = null; if (s) { s.onopen = s.onmessage = s.onclose = s.onerror = null; try { s.close(); } catch (e) { /* already closed */ } } };
  const UNREACHABLE = () => (N.address() ? 'Could not reach the game server at ' + N.address().replace(/^ws/, 'http') + '. ' : '') + 'Online play needs a page opened from a running game server. Single-player still works here.';
  // A map that has not been used yet is made first, with a note on the screen. What the server says meanwhile waits in line.
  let line = null;
  const deal = (m) => { if (line && m.t !== 'pong') return void line.push(m); const f = on[m.t]; if (!f || (N.teams && !MENU.has(m.t))) return; if (m.t === 'begin') return unfold(m.mode, () => f(m)); f(m); };
  // A match begins: shows the loading screen and builds the map if this browser has not done that yet. What the server sends meanwhile waits in line.
  const unfold = (mode, then) => { const mine = (line = []); G.loading.open(mode); G.loading.ready(mode).catch((x) => { console.error(x); return x; }).then((x) => { if (line !== mine) return; line = null; if (x instanceof Error) return kicked('The map could not be loaded. Reload the page and try again.'); then(); for (const m of mine) deal(m); }); };
  const connect = () => {
    drop(); const url = N.address(); if (!url) return fail(UNREACHABLE()); let s; try { s = new WebSocket(url); } catch (e) { return N.room ? undefined : fail(UNREACHABLE()); }
    sock = s; tryAt = now(); s.onopen = () => { offs = null; heardAt = now(); send(hello); }; s.onmessage = (e) => { heardAt = now(); let m; try { m = JSON.parse(e.data); } catch (x) { return; } deal(m); };
    s.onclose = s.onerror = () => { if (s !== sock) return; drop(); if (N.room) lost(); else if (now() - wantAt < 45000 && now() - tryAt > 300 && N.phase === 'connecting' && N.slow) setTimeout(() => { if (N.phase === 'connecting') connect(); }, 1500); else fail(UNREACHABLE()); };
  };
  // msg: {t: 'create'} or {t: 'join', code}
  N.enter = (msg) => { if (N.phase === 'connecting') return; N.error = N.info = ''; N.phase = 'connecting'; N.slow = false; wantAt = now(); token = ''; hello = { v: R.VERSION, name: G.settings.name === 'You' ? '' : G.settings.name, gun: G.settings.primary, ...msg }; G.menu.refresh(); connect(); };
  N.cancel = () => { drop(); N.phase = 'off'; N.info = ''; G.menu.refresh(); };
  N.leave = () => { if (!N.local) send({ t: 'leave' }); drop(); line = null; G.loading.close(); N.wantAgain = false; N.local = null; N.room = null; N.on = false; N.phase = 'off'; N.watching = null; N.teams = null; N.side = 0; token = ''; N.info = N.error = ''; banner(''); G.hud.watching(''); };
  const banner = (t) => { const e = $('netlost'); if (e.textContent !== t) e.textContent = t; e.classList.toggle('on', !!t); };
  const lost = () => { if (!lostAt) lostAt = now(); N.phase = 'lost'; };
  const kicked = (msg) => { const playing = G.state !== 'menu'; N.leave(); lostAt = 0; if (playing) G.flow.quit('online'); N.error = msg; G.menu.refresh(); };
  const watchdog = () => {
    const t = now(), froze = t - checkedAt; checkedAt = t; if (froze > 1200 && N.phase === 'on') heardAt = Math.max(heardAt, t - 2500); // this page was busy or asleep: read what has arrived before calling the connection dead
    if (N.phase === 'connecting') { if (!N.slow && t - wantAt > 4000) { N.slow = true; N.info = 'Still connecting. A free server can take up to a minute to wake up.'; G.menu.refresh(); } if (t - wantAt > 60000) fail(UNREACHABLE()); return; } if (!N.room) return;
    if (N.phase === 'on') { if (t - heardAt > 5000) { lostAt = heardAt; drop(); lost(); } else if (t - (N.pingAt || 0) > 950) { N.pingAt = t; send({ t: 'ping', c: t, rtt }); } }
    if (N.phase === 'lost') { const left = R.GRACE - (t - lostAt); if (left < -1500) return kicked('You were disconnected for more than 10 seconds and left the room.'); banner('Connection lost. Reconnecting' + (left > 0 ? ', ' + Math.ceil(left / 1000) + ' s left' : '')); if (t - tryAt > (sock ? 2500 : 800)) { hello = { v: R.VERSION, t: 'resume', code, token }; connect(); } }
  };

  /* ================= the server's clock ================= */
  // Smallest (local - server) difference seen, letting it creep up slowly in case the route gets slower.
  const sync = (s) => { const d = now() - s; offs = offs === null || d < offs ? d : offs + Math.min(d - offs, 0.25); };
  N.serverNow = () => now() - (offs || 0);

  /* ================= other players ================= */
  const localTeam = (t) => (M.cfg.ffa ? t : t === team ? 0 : 1); // your own team always shows as blue
  const lying = {};
  class Remote {
    constructor(p) { Object.assign(this, { id: p.id, name: p.name, bot: !!p.bot, team: localTeam(p.team), spec: p.spec, away: p.away, isPlayer: false, r: 0.34, h: 1.78, step: 0.46, x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, yaw: p.yaw, pitch: 0, crouch: 0, alive: false, hp: 100, respawn: Infinity, kills: p.k, deaths: p.d, assists: p.a, score: p.s, streak: 0, model: null, gunId: 'ar', buf: [], late: 45, delay: 110, lead: 0, mx: 0, mz: 0, rt: 0, seq: 0, ox: 0, oy: 0, oz: 0, stepD: 0, flags: F.GROUND, mel: p.ml ? { id: p.ml[0], up: !!p.ml[1] } : null }); if (p.alive) this.appear(p); }
    appear(p) { this.leave(); Object.assign(this, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: 0, vx: 0, vy: 0, vz: 0, alive: true, hp: 100, seq: p.seq, buf: [], lean: 0, pr: 0, tw: 0, sk: 0, ox: 0, oy: 0, oz: 0, flags: F.GROUND, fresh: true, h: 1.78, crouch: 0 }); this.gunId = R.GUNS[p.gun] || 'ar'; this.gunUp = false; this.w = G.WEAPONS[this.gunId]; this.model = G.bots.takeModel(this.team, this.gunId); }
    leave() { this.calm(); this.hush(); if (this.model) { this.model.root.visible = false; this.model.rag = null; G.bots.free[this.model.team].push(this.model); this.model = null; } this.alive = false; }
    hitTest(x, y, z, dx, dy, dz, max) { return this.model ? this.model.hit(x, y, z, dx, dy, dz, max) : null; }
    push(s) {
      if (s.seq < this.seq) return; if (s.seq > this.seq) { this.seq = s.seq; this.buf.length = 0; this.flagsIn = 0; } const b = this.buf; if (b.length && s.t <= b[b.length - 1].t) return; b.push(s); if (b.length > 60) b.shift(); this.late = Math.max(this.late, Math.min(420, N.serverNow() - s.t));
      // a jab is shown as soon as it is heard of, not after the usual delay, so the blade is out when the hit lands
      const f = s.flags, was = this.flagsIn || 0; this.flagsIn = f; if (f & F.STAB && this.model && (!(was & F.STAB) || (f ^ was) & F.STAB2)) { this.model.stab(this.mel); if (this.mel) this.sound('sw_' + this.mel.id, 0.7, 20); else this.sound('swoosh', 0.5, 16); }
    }
    // Draw the player a moment in the past, between two reports, so uneven packets do not show.
    update(dt) {
      const m = this.model; if (!m) return; const b = this.buf; this.late = Math.max(20, this.late - 20 * dt); const want = clamp(this.late + 60, 90, 480); this.delay += clamp(want - this.delay, -45 * dt, 300 * dt); this.lead = this.away ? 0 : Math.min(0.45, (this.delay + N.ping) / 1000); this.rt = Math.max(this.rt, N.serverNow() - this.delay);
      while (b.length > 1 && b[1].t <= this.rt) b.shift(); const was = this.flags;
      if (b.length) {
        const a = b[0], q = b[1], s = q && this.rt > a.t ? R.mix(a, q, (this.rt - a.t) / (q.t - a.t), Remote.tmp) : Object.assign(Remote.tmp, a); if (!q && this.rt > a.t && !this.away) { const k = Math.min(this.rt - a.t, 140) / 1000; s.x += a.vx * k; s.z += a.vz * k; }
        const jump = Math.hypot(s.x + this.ox - this.x, s.y + this.oy - this.y, s.z + this.oz - this.z); if (!this.fresh && jump > 0.3 + Math.hypot(s.vx, s.vy, s.vz) * dt * 2.2 && jump < 4) { this.ox = this.x - s.x; this.oy = this.y - s.y; this.oz = this.z - s.z; } this.fresh = false; const k = Math.exp(-11 * dt); this.ox *= k; this.oy *= k; this.oz *= k;
        const px = this.x, pz = this.z, k2 = Math.max(dt, 0.004); this.x = s.x + this.ox; this.y = s.y + this.oy; this.z = s.z + this.oz; this.mx = clamp((this.x - px) / k2, -10, 10); this.mz = clamp((this.z - pz) / k2, -10, 10); this.vx = s.vx; this.vy = s.vy; this.vz = s.vz; this.yaw = G.wrapPi(s.yaw); this.pitch = s.pitch; this.lean = s.lean || 0; if (s.flags & F.PRONE) this.tw = s.tw || 0; this.flags = s.flags; if (this.away) this.vx = this.vy = this.vz = 0; const id = R.GUNS[s.gun], up = !!(s.flags & F.UP); if (id && (id !== this.gunId || up !== this.gunUp)) { this.gunId = id; this.gunUp = up; this.w = G.weaponOf(id, up); m.setGun(id, up); this.sound('equip', 0.4, 20); }
      }
      const f = this.flags, ground = !!(f & F.GROUND), slide = !!(f & F.SLIDE), low = !!(f & (F.SLIDE | F.CROUCH | F.PRONE)), flat = !!(f & F.PRONE), sprint = !!(f & F.SPRINT), sp = Math.hypot(this.vx, this.vz), foe = C.hostile(this, G.player); this.h = R.heightOf(f); this.crouch = low ? 1 : 0;
      if (flat !== !!(was & F.PRONE)) this.sound('cloth', 0.5, 14); this.pr = clamp(this.pr + (flat ? dt : -dt) / R.PRONE.TIME, 0, 1); if (this.pr) { R.lies(G.level.world, this.x, this.y, this.z, this.yaw + this.tw, lying); this.sk = lying.k; }
      if (slide && !(was & F.SLIDE)) { this.sound('slide', 0.8, 30); G.fx.dust(this.x, this.y, this.z, 5, 0.8); } if (!ground && was & F.GROUND) this.sound('cloth', 0.5, 18); if (ground && !(was & F.GROUND)) this.sound('land', 0.5, 26); this.reloading(f, was, dt); if (f & F.SWING && !(was & F.SWING) && !(f & F.STAB)) m.windUp();
      if (ground && !slide) { this.stepD += sp * dt; if (this.stepD > (sprint ? 2.2 : 1.6)) { this.stepD = 0; if (sp > 1.6 && !low) { G.level.world.ground(this.x, this.z, 0.3, this.y + 0.3); const q = G.level.world._mat; this.sound(q === 'grate' || q === 'metal' || q === 'contain' ? 'step_metal' : q === 'wood' ? 'step_wood' : 'step_concrete', (sprint ? 0.85 : 0.5) * (foe ? 1.2 : 0.5), 26); } } }
      m.animate({ x: this.x, y: this.y, z: this.z, yaw: this.yaw, pitch: this.pitch, vx: this.vx, vz: this.vz, crouch: low ? 1 : 0, slide, lean: this.lean, pr: this.pr, tw: this.tw, sk: this.sk, aiming: (!!(f & F.ADS) || G.time - (this.firedAt || -9) < 1.2) && !(f & F.LOWER), lower: !!(f & F.LOWER), grounded: ground || !!(f & F.MANTLE), reload: !!(f & F.RELOAD), load: this.rl, sprint: sprint && sp > 3, dt }); this.zap(dt);
    }
    // Reloading: the sounds of every step from where they stand, and where their hands are. It stops when they change guns, die, or do something else
    reloading(f, was, dt) {
      const on = f & F.RELOAD && !this.away; if (on && (!this.rl || this.rl.closing)) { if (this.rl) this.rl.stop(); this.rl = G.audio.others(this, this.w, !!(f & F.DRY), f & F.QUICK ? G.LAST_STOP.PERKS.reload.reloadTime : 1); }
      if (!this.rl) return; if (!on) this.rl.end(!!(f & (F.LOWER | F.MANTLE | F.SWING | F.STAB)) || this.rl.w !== this.w); this.rl.step(dt); if (this.rl.over) this.rl = null;
    }
    hush() { if (this.rl) this.rl.stop(); this.rl = null; }
    // The Zapotron being charged: its sound follows the player, and the pinchers turn
    zap(dt) {
      const m = this.model, on = this.flags & F.CHARGE && this.gunId === 'zapotron' && !this.away, was = this.charge || 0, z = m.muzzle; this.charge = on ? (was || G.energy.HEARD) + dt : 0;
      if (on && !was) this.whine = G.energy.whine({ x: z.x, y: z.y, z: z.z, vol: 1.1, ref: 4, max: 60 }); else if (on) G.audio.move(this.whine, z.x, z.y, z.z); else if (was) this.calm();
      const q = m.gun.userData.spin; if (q) G.energy.turn(q, this.pinch = this.pinch && this.pinch.on === q ? this.pinch : { on: q }, on ? Math.min(1, this.charge / this.w.charge) : 0, dt);
    }
    calm() { if (this.whine) G.audio.hush(this.whine, 0.05); this.whine = null; this.charge = 0; }
    sound(n, vol, max) { G.audio.play(n, { x: this.x, y: this.y + 0.8, z: this.z, vol, ref: 2.4, max }); }
    shot(m) {
      if (!this.model) return; const g = G.WEAPONS[R.GUNS[m.g]] || this.w, w = g.modes ? g.modes[m.q === 1 ? 1 : 0] : g, o = m.o.map((v) => v / 1000), z = this.model.muzzle, foe = C.hostile(this, G.player); this.model.j.kick = 1; let d;
      m.d.forEach((q, i) => { d = R.unvec(q); C.fly(this, o[0], o[1], o[2], d[0], d[1], d[2], w, { quiet: i > 1, from: i < 2 ? [z.x, z.y, z.z] : null, enemy: foe }); });
      if (w.energy) G.energy.flash(z.x, z.y, z.z, w, true); else { G.fx.muzzle(z.x, z.y, z.z, d[0], d[1], d[2], w.pellets || w.scope ? 1.4 : 1); if (Math.hypot(z.x - G.view.cam.position.x, z.z - G.view.cam.position.z) < 26 && Math.random() < 0.6) G.fx.light(z.x, z.y, z.z, 0xffb060, 14, 0.05, 8); } G.audio.play('shot_' + w.id + (w.q || ''), { x: z.x, y: z.y, z: z.z, vol: w.energy ? 1.45 * G.energy.LOUD[w.id + (w.q || '')] : 1.15, ref: 5.5, wet: 0.35, max: 130 }); C.noise(this, this.x, this.y, this.z, 34);
    }
    die(info) { this.calm(); this.hush(); const m = this.model; this.alive = false; this.model = null; if (!m) return; m.startRagdoll(this.vx, 0, this.vz, { part: info.blast ? 'blast' : info.part, dx: info.dx, dy: info.dy, dz: info.dz, blast: info.blast, force: info.blast ? 7.5 : info.w.pellets ? 5.5 : info.w.id === 'sniper' ? 6.5 : 3.4 }); G.bots.addCorpse(m); if (Math.random() < 0.65) setTimeout(() => { if (m.rag) { const p = m.rag.P.neck; G.fx.pool(p.x, G.level.world.ground(p.x, p.z, 0.05, p.y + 0.3), p.z); } }, 900); }
  }
  Remote.tmp = {};
  const who = (id) => (id === N.me ? G.player : N.byId.get(id) || gone.get(id) || G.zeds.get(id));
  const addPlayer = (p) => { if (p.id === N.me) return; removePlayer(p.id); const r = new Remote(p); N.byId.set(p.id, r); G.bots.list.push(r); G.actors.push(r); };
  const removePlayer = (id) => { const r = N.byId.get(id); if (!r) return; r.leave(); N.byId.delete(id); gone.set(id, r); G.bots.list.splice(G.bots.list.indexOf(r), 1); G.actors.splice(G.actors.indexOf(r), 1); };

  /* ================= starting, joining or rejoining a match ================= */
  const begin = (m) => {
    const P = G.player, me = m.me, cfg = R.MODES[m.mode], I = G.input; N.on = true; N.teams = null; N.wantAgain = false; N.watching = null; G.useLevel(cfg.map || 'yard'); G.stop.end(); G.weather.set(m.weather, m.night); N.at = m.horde ? m.horde.at : 0; /* the server's match clock: drops and power-ups run on it */ watchAt = 0; seq = me.seq; team = me.team; N.side = cfg.ffa ? 0 : team; gone = new Map(); N.byId.clear(); G.audio.pause && G.audio.pause(false); G.flow.enter(m.mode);
    // the browser only hands over the mouse after a click, so players who did not just click see "Click to take control"
    if ((I.touch && I.touch.on) || !navigator.userActivation || navigator.userActivation.isActive) I.lock(); else I.free = false;
    M.cfg = cfg; M.diff = G.DIFF.regular; C.reset(); G.zeds.clear(); if (cfg.zombies) G.zeds.voices(); G.bots.clear(); G.fx.clearDecals && G.fx.clearDecals(); G.level.reset(); G.time = 0; G.actors.length = 0;
    Object.assign(M, { over: m.over, frozen: m.intro > 0, intro: m.intro, hold: m.hold, clock: m.clock, teamScore: scores(m.score), respawnDelay: cfg.respawn, wave: 0, left: 0, inWave: false, gap: 0, power: {}, flags: [], result: null, endT: 0, slow: 1, lead: 0, headline: '', winner: '', stats: { shots: 0, shotsHit: 0, hits: 0, kills: 0, deaths: 0, heads: 0, damage: 0, best: 0, xp: 0, caps: 0, medals: [] } });
    P.reset(); P.mel = me.ml ? { id: me.ml[0], up: !!me.ml[1] } : null; Object.assign(P, { id: me.id, team: 0, name: me.name, nemesis: null, spec: me.spec, alive: false, deathCam: null, respawnAt: Infinity, kills: me.k, deaths: me.d, assists: me.a, score: me.s, streak: me.streak, damagers: null }); G.actors.push(P); m.players.forEach(addPlayer);
    M.rest = false; M.duel = null; if (m.duel) { rounds(m.duel); M.rest = m.duel.p === 'after'; } M.flags = m.flags.length ? G.level.map.flags.map((f) => ({ ...f, y: 0, r: 3.4, owner: -1, prog: 0, by: -1 })) : []; G.zones.set(M.flags); applyFlags(m.flags, true); for (const i of m.glass) G.level.breakGlass(G.level.glass[i]); for (const i of m.dead) C.removeBarrel(G.level.barrels[i]); m.burn.forEach(burn); for (const [i, age] of m.ext || []) C.burst(i, Math.max(0.01, age)); m.drops.forEach(on.drop);
    if (cfg.stop) G.stop.begin(m.horde.stop, me); G.hud.reset(); if (me.alive) { arrive(me); P.hp = me.hp; setAmmo(me.slots); P.lethal = me.lethal; P.tactical = me.tactical; } else { P.hp = 0; G.view.showGun = false; if (cfg.zombies || me.spec || me.wait === null) watch(); else P.respawnAt = G.time + me.wait; } ready(me.ready); if (cfg.stop) G.stop.resume(); P.fade = 1; if (me.spec && !cfg.zombies) C.setUav(0, Infinity); if (m.horde) { for (const [k, left] of m.horde.on) M.power[k] = N.at + left; for (const p of m.horde.acid) G.zeds.puddle(...p); }
    G.hud.banner(cfg.name.toUpperCase(), me.spec ? (cfg.zombies ? `You join in when this ${cfg.unit.toLowerCase()} is over` : 'You play in the next match') : cfg.ffa || cfg.zombies ? cfg.brief : R.TEAMS[team] + '. ' + cfg.brief, 'mode', cfg.duel ? 2.6 : 3.6); if (cfg.duel && !me.spec && M.frozen) roundIs(); G.audio.say(cfg.name + '. ' + cfg.brief + '.', 'start', 0); G.audio.music(true, M.frozen ? 1 : 0); if (me.alive && !M.over) G.hud.alive();
  };
  const arrive = (p) => { const P = G.player, keep = G.settings.primary; seq = p.seq; toldGun = askedGun; N.watching = null; watchAt = 0; G.hud.watching(''); if (!p.slots || !M.cfg.zombies) G.settings.primary = R.GUNS[p.gun] || keep; P.spawn(p); G.settings.primary = keep; P.fade = 1; G.hud.alive(); };
  // 1v1: which round it is, what it is played with, and how many each has won. a: this player (or the first one, for whoever watches), b: the other
  const rounds = (d) => { const w = d.w.map(([id, name, n], i) => ({ id, name, n, t: d.t && d.t[i] })), i = Math.max(0, w.findIndex((q) => q.id === N.me)); M.duel = { round: d.n, gun: R.GUNS[d.g], replays: d.r, left: d.left || '', a: w[i], b: w[1 - i] || { id: 0, name: '', n: 0 }, shown: false }; M.teamScore = [M.duel.a.n, M.duel.b.n]; };
  const roundIs = () => { const D = M.duel, fresh = !D.replays && (D.round - 1) % R.DUEL.ROUNDS_PER_GUN === 0; G.hud.banner('ROUND ' + D.round + (D.replays ? ' AGAIN' : ''), (fresh ? (D.round > 1 ? 'New gun: ' : 'Both of you have the ') : '') + G.WEAPONS[D.gun].name, 'good', 2.4, D.round > 1); };
  const setAmmo = (list) => { const P = G.player; list.forEach(([id, mag, res, up], i) => { const s = P.slots[i]; if (s && s.id === id && !s.up === !up) { s.mag = mag; s.res = res; } else P.slots[i] = { id, w: G.weaponOf(id, up), mag, res, up: !!up }; }); G.hud.ammo(); };
  const ready = (r) => { const P = G.player; ['uav', 'airstrike', 'gunship'].forEach((k, i) => (P.streakReady[k] = r[i])); G.hud.streaks(); };
  const scores = (s) => (team === 1 ? [s[1], s[0]] : [s[0], s[1]]);
  const burn = (i) => { const b = G.level.barrels[i]; b.burn = true; b.hp = Infinity; }; // smoke and flames only; the server decides when it blows

  const applyFlags = (list, quiet) => list.forEach((q, i) => {
    const f = M.flags[i]; if (!f) return; const own = q[0] < 0 ? -1 : localTeam(q[0]), by = q[1] < 0 ? -1 : localTeam(q[1]), P = G.player; f.prog = q[2] / 100; f.contest = !!q[3];
    if (!quiet && by === 1 && prevBy[i] !== 1 && f.owner === 0 && G.time - (f.warn || -99) > 12) { f.warn = G.time; G.hud.banner('LOSING ' + f.id, '', 'bad', 1.6); G.audio.say('We are losing ' + f.id + '.', 'lose' + f.id, 10); } prevBy[i] = f.by = by; if (own === f.owner) return; f.owner = own; G.zones.color(f); if (quiet || own < 0) return;
    if (own === 0) { G.audio.play('capture', { vol: 0.6 }); G.hud.banner('SECURED ' + f.id, '', 'good', 1.8); G.audio.say('We have taken ' + f.id + '.', 'cap' + f.id, 4); if (f.me && P.alive) M.stats.caps++; } else { G.audio.play('lost', { vol: 0.55 }); G.hud.banner('LOST ' + f.id, '', 'bad', 1.8); G.audio.say('Enemy has taken ' + f.id + '.', 'lost' + f.id, 4); }
  });

  /* ================= messages from the server ================= */
  const ARMS = { claw: { name: 'CLAWS', short: 'CLAW', claw: true }, acid: { name: 'ACID', short: 'ACID', acid: true }, burst: { name: 'EXPLODER', short: 'BURST' }, nuke: { name: 'NUKE', short: 'NUKE' }, knife: { name: 'COMBAT KNIFE', short: 'KNIFE', melee: true }, fall: { name: 'FALL', short: 'FALL' }, helo: G.HELO }, arm = (k) => G.WEAPONS[k] || G.meleeOf(k) || ARMS[k] || { frag: C.LETHAL.frag, barrel: C.BARREL, air: C.AIR }[k] || { name: '', short: '' };
  const NOTE = { join: (m) => `<b>${esc(m.name)}</b> joined`, left: (m) => `<b>${esc(m.name)}</b> left`, timeout: (m) => `<b>${esc(m.name)}</b> was disconnected`, lost: (m) => `<b>${esc(m.name)}</b> lost connection`, back: (m) => `<b>${esc(m.name)}</b> is back` };
  const on = {
    joined(m) { N.me = m.id; token = m.token; code = m.code; N.phase = 'on'; N.info = N.error = ''; lostAt = 0; banner(''); },
    room(m) { const first = !N.room; N.room = m; if (first) G.emit('room'); if ((N.on && !M.over && m.state !== 'play') || (N.teams && m.state !== 'play')) { N.on = false; N.teams = null; G.flow.toRoom(); } else { G.menu.refresh(); G.menu.votes(); } if (N.wantAgain && m.state === 'lobby') { N.wantAgain = false; if (m.host === N.me) N.start(); } for (const p of m.players) { const r = N.byId.get(p.id); if (r) r.away = p.away; } },
    err(m) { if (m.code === 'gone' && (N.room || N.phase === 'lost')) return kicked(m.msg); if (!N.room) return fail(m.msg); N.error = m.msg; G.menu.refresh(); },
    note(m) { const f = NOTE[m.k]; if (!f) return; const r = N.byId.get(m.id); if (r) r.away = m.k === 'lost'; let t = f(m); if (m.host) t += m.hostId === N.me ? '. You are the host now' : `. <b>${esc(m.host)}</b> is the host now`; N.info = t; if (N.on) G.hud.note(t); },
    pong(m) { const d = now() - m.c; rtt = rtt ? rtt * 0.7 + d * 0.3 : d; N.ping = Math.round(rtt); },
    begin,
    teams(m) { N.on = false; N.teams = m; N.teamsEnd = now() + m.left * 1000; G.flow.pick(); },
    hold(m) { M.hold = m.n; M.intro = m.intro; },
    S(m) {
      if (!N.on) return; sync(m.s); const P = G.player; if (P.alive) P.hp = m.h; if (m.m !== undefined) G.stop.cash = m.m; if (!M.over) { if (Math.abs(M.clock - m.c) > 0.4) M.clock = m.c; if (!M.duel) M.teamScore = scores(m.ts); if (m.fl) applyFlags(m.fl); if (m.he) C.netHelo(who(m.he[6]), m.he); if (m.w) { M.wave = m.w[0]; M.left = m.w[1]; M.inWave = !!m.w[2]; M.gap = m.w[3]; if (Math.abs(N.at - m.w[4]) > 0.2) N.at = m.w[4]; } } if (m.zd) G.zeds.snap(m.s, m.zd);
      for (const q of m.p) { const r = N.byId.get(q[0]); if (r && r.alive) r.push(R.unpack(q, 1)); }
    },
    go() { M.frozen = false; M.intro = 0; G.audio.play('beep2', { vol: 0.45 }); G.audio.music(true, 0); },
    /* ---- 1v1: the server starts and ends every round ---- */
    du(m) { if (!N.on) return; rounds(m.du); if (M.frozen) M.intro = m.intro; },
    round(m) { // the map is as good as new, and both start again: where, follows
      if (!N.on) return; const P = G.player; C.reset(); G.bots.bury(); G.fx.clearDecals && G.fx.clearDecals(); G.level.reset(); rounds(m.du); Object.assign(M, { frozen: true, intro: m.intro, clock: m.clock, rest: false }); if (P.spec) C.setUav(0, Infinity); roundIs(); G.audio.say('Round ' + M.duel.round + '.', 'round', 0); G.audio.music(true, 1);
    },
    rend(m) {
      if (!N.on || M.over) return; const name = (q) => esc(q.name), hp = (id) => m.hp[m.du.w.findIndex((q) => q[0] === id)]; rounds(m.du); M.rest = true; const D = M.duel, won = m.win === D.a.id, sc = `${D.a.n} – ${D.b.n}`, P = G.player;
      const why = m.why === 'both' ? 'You both went down. This round is played again' : m.why === 'equal' ? `Time is up and you both have ${m.hp[0]} health. This round is played again` : m.why === 'time' ? `${sc}. Time is up: ${hp(D.a.id)} health against ${hp(D.b.id)}` : sc;
      G.hud.banner(!m.win ? 'ROUND DRAWN' : P.spec ? name(won ? D.a : D.b).toUpperCase() + ' WINS THE ROUND' : won ? 'ROUND WON' : 'ROUND LOST', why, !m.win ? 'mode' : won ? 'good' : 'bad', 2.9, true); G.audio.play(won ? 'capture' : m.win ? 'lost' : 'beep2', { vol: 0.55 }); if (!P.spec) G.audio.say(!m.win ? 'Round drawn.' : won ? 'Round won.' : 'Round lost.', 'rend', 0); G.audio.music(false);
    },
    add(m) { if (N.on) addPlayer(m.p); }, rem(m) { removePlayer(m.id); },
    spawn(m) { if (!N.on) return; if (m.id === N.me) arrive(m); else { const r = N.byId.get(m.id); if (r) r.appear(m); } },
    tire(m) { const t = (G.level.world.tires || [])[m.i]; if (!t) return; G.fx.tire(t); G.audio.play('tire', { x: t.x, y: t.top, z: t.z, vol: 0.7, ref: 3, max: 34, rate: G.rand(0.95, 1.05) }); }, // somebody else bounced on it
    fix(m) { const P = G.player; seq = m.seq; P.endSlide(); if (P.proneOn && (P.lie = null, P.roomFor(1.78))) { P.proneOn = false; P.ahead = 0; } Object.assign(P, { x: m.x, y: m.y, z: m.z, vx: 0, vy: 0, vz: 0, slideWait: false, mantle: null, grounded: true }); for (const g of G.level.glass) if (g.broken !== m.glass.includes(g.i)) { if (g.broken) G.level.mendGlass(g); else G.level.breakGlass(g); } },
    sh(m) { const r = N.byId.get(m.id); if (r) r.shot(m); },
    hs(m) { const s = who(m.id); if (!s) return; const o = m.o.map((v) => v / 1000), d = R.unvec(m.d); if (C.helo()) C.helo().aim = d; C.fly(s, ...o, ...d, G.HELO, { quiet: true, from: o }); G.fx.muzzle(...o, ...d, 2); G.audio.play('shot_lmg', { x: o[0], y: o[1], z: o[2], vol: 0.9, ref: 9, wet: 0.4, rate: 0.8, max: 160 }); },
    hurt(m) { const P = G.player; if (!P.alive) return; P.hp = m.h; P.lastHurt = G.time; P.onHurt(m.n, Math.hypot(m.x - P.x, m.z - P.z) > 0.5 ? { x: m.x, z: m.z } : null, {}); },
    hit(m) { const z = m.id && G.zeds.get(m.id); if (z) z.hp = m.q; G.hud.hitmarker(m.k); G.audio.play(m.k === 'kill' ? 'kill' : m.k === 'head' ? 'hithead' : 'hit', { vol: m.k === 'kill' ? 0.6 : 0.5 }); M.stats.hits++; M.stats.damage += m.n; },
    kill(m) {
      if (!N.on) return; const P = G.player, v = who(m.id), s = m.by ? who(m.by) : null, w = arm(m.k), d = R.unvec(m.d), head = m.part === 'head' && !w.melee, S = M.stats; if (!v) return; if (s && s.zed && m.k === 'claw') s.name = s.K.name; const info = { w, part: m.part, dx: d[0], dy: d[1], dz: d[2], dist: m.dist, blast: !!m.blast, wall: !!m.wall }; G.hud.feed(s, v, w, head, info.wall);
      if (v === P) { if (!P.alive) return; P.hp = 0; P.alive = false; if (s) s.hp = m.hp; P.onDeath(s || P, info); S.deaths++; G.career.deaths++; P.respawnAt = m.wait < 0 ? Infinity : G.time + m.wait; if (m.wait < 0) watchAt = G.time + 3.4; G.hud.death(s, w, info); } else v.die(info);
      if (s === P && v !== P) { S.kills++; G.career.kills++; if (head) { S.heads++; G.career.headshots++; } G.hud.killed(v); }
    },
    pts(m) { M.give(m.n, m.l, !!m.b); }, medal(m) { M.medal(m.n, m.d); },
    str(m) { const P = G.player; P.streak = m.n; M.stats.best = Math.max(M.stats.best, m.n); G.career.bestStreak = Math.max(G.career.bestStreak, m.n); ready(m.r); if (m.f) { G.hud.streaks(m.f); G.audio.play('streak', { vol: 0.6 }); G.audio.say(m.f === 'uav' ? 'UAV ready.' : m.f === 'airstrike' ? 'Airstrike ready.' : 'Attack helicopter ready.', 'rdy' + m.f, 2); } },
    board(m) { for (const [id, k, d, a, s, h] of m.b) { const p = who(id); if (p) { p.kills = k; p.deaths = d; p.assists = a; p.score = s; p.heads = h || 0; } } },
    nade(m) { const s = who(m.id); if (!s) return; if (s.model) { s.model.letGo(); s.sound('pin', 0.6, 25); } C.throwNade(m.k, s, ...m.p, ...m.v, m.f, m.n); },
    ext(m) { C.burst(m.i); },
    boom(m) { const B = G.BLAST[m.k]; if (m.n) C.takeNade(m.n); if (m.b !== undefined) C.removeBarrel(G.level.barrels[m.b]); C.explode(...m.p, B.r, B.dmg, who(m.id), arm(m.k), B.scale); },
    flash(m) { C.takeNade(m.n); C.flash(...m.p, who(m.id) || { team: -1 }); },
    glass(m) { for (const i of m.i) { const g = G.level.glass[i]; if (G.level.breakGlass(g)) { G.fx.glassBreak(g, 0, 0, 0); G.audio.play('glass', { x: g.x, y: g.y, z: g.z, vol: 0.7 }); } } },
    burn(m) { burn(m.i); },
    uav(m) { const s = who(m.id); if (s) C.callUav(s.team, s); },
    air(m) { const s = who(m.id); if (s) C.callAirstrike(s, m.x, m.z, m.c); }, busy() { G.hud.banner('AIRSPACE BUSY', 'Another helicopter is up', 'bad', 2); },
    helo(m) { const s = who(m.id), foe = s && C.hostile(s, G.player); G.hud.banner(foe ? 'ENEMY ATTACK HELO' : 'ATTACK HELO INBOUND', foe ? 'Get under cover' : 'Friendly gunship on station', foe ? 'bad' : 'good'); G.audio.say(foe ? 'Enemy attack helicopter inbound.' : 'Attack helicopter is on station.', 'helo'); }, heloff() { C.netHelo(null, null); },
    // Your bullets hit the helicopter: n: what is left of it. hdown: somebody (id) shot down the one that o called in, with gun k; f: how it falls
    hh(m) { G.hud.hitmarker(m.n > 0 ? 'hit' : 'kill'); G.audio.play(m.n > 0 ? 'hit' : 'kill', { vol: m.n > 0 ? 0.5 : 0.6 }); C.heloShot(m.n); }, hdown(m) { C.downHelo(m.f, who(m.o), who(m.id), arm(m.k)); },
    drop(m) { if (M.cfg.zombies) return G.loot.drop(m); C.drop(m.g, m.x, m.y, m.z, m.mag, m.res, m.n); const d = C.drops.find((q) => q.net === m.n); if (d && m.used) d.used = true; }, undrop(m) { if (M.cfg.zombies) return G.loot.gone(m.n); const i = C.drops.findIndex((d) => d.net === m.n); if (i >= 0) C.removeDrop(i); }, used(m) { const d = C.drops.find((q) => q.net === m.n); if (d) d.used = true; },
    ammo(m) { const P = G.player; if (!P.alive) return; setAmmo(m.s); if (m.eq) { if (askedGun === toldGun) P.change(0, true, true); P.dropNear = null; } },
    // which gun the server says we hold. Only the answer to the last choice counts
    held(m) { const P = G.player; toldGun = m.n; if (m.n === askedGun && P.alive && P.chosen !== m.i) P.change(m.i, false, true); },
    res(m) { const P = G.player; m.add.forEach((n, i) => (P.slots[i].res += n)); G.audio.play('magIn', { vol: 0.35 }); G.hud.ammo(); },
    /* ---- Zombies: rounds, zombies and what they drop ---- */
    supply(m) { const P = G.player; if (m.k === 'left') P.lethal = m.n; else if (m.k === 'nade') { P.lethal += m.n; G.loot.got('nade', '+' + m.n + (m.n > 1 ? ' grenades' : ' grenade')); } else { const s = P.slots[m.i]; if (!s) return; s.res += m.n; G.loot.got('mags', '+' + m.n + ' ' + s.w.name); } G.hud.ammo(); G.hud.loadout(); },
    wave(m) {
      M.wave = m.n; M.left = m.z; M.inWave = true; G.stop.planks = 0; /* points for boards start again */ M.dogs = !!m.dog; const U = M.cfg.unit; G.career.bestRound = Math.max(G.career.bestRound || 0, m.n); const T = G.ZOMBIES.TYPES, fresh = m.k.filter((k) => k !== 'tank').map((k) => T[k].name + 's'), sub = m.dog ? 'Dogs, and nothing but dogs. The last one drops ' + G.POWERS[G.LAST_STOP.DOGS.LAST_ONE_DROPS].name : m.tank ? (m.tank > 1 ? m.tank + ' Tanks are coming' : 'A Tank is coming') : fresh.length ? 'New: ' + fresh.join(' and ') : m.z + ' zombies';
      G.hud.banner(m.dog ? 'DOG ROUND' : U.toUpperCase() + ' ' + m.n, sub, 'bad', 3); G.audio.say(m.dog ? 'Dog round.' : U + ' ' + m.n + '.', 'wave', 0); G.audio.play('warn', { vol: 0.45 }); G.zeds.howl(m.tank, m.dog); G.audio.music(true, m.tank ? 2 : 0); if (N.watching) watch(true);
    },
    clear(m) { const U = M.cfg.unit; M.inWave = false; M.dogs = false; M.gap = m.gap; G.hud.banner(U.toUpperCase() + ' ' + m.n + ' CLEARED', `Next ${U.toLowerCase()} in ${m.gap} seconds`, 'good', 3); G.audio.play('capture', { vol: 0.6 }); G.audio.say(U + ' cleared.', 'clear', 0); if (N.watching) watch(true); },
    zk(m) {
      const d = R.unvec(m.d), w = arm(m.k), head = m.part === 'head' && !w.melee, z = G.zeds.die(m.id, { w, part: m.part, dx: d[0], dy: d[1], dz: d[2], blast: !!m.blast }), s = m.by ? who(m.by) : null, S = M.stats; if (!z) return;
      if (s === G.player) { S.kills++; G.career.kills++; if (head) { S.heads++; G.career.headshots++; } G.hud.killed(z); } if (z.zed === 'tank' && s) G.hud.feed(s, z, w, head);
    },
    zmove(m) { G.zeds.moved(m.id); }, spit(m) { G.zeds.spit(m); }, splat(m) { G.zeds.splat(m); }, scream(m) { G.zeds.scream(m); }, burst(m) { G.zeds.burst(m); },
    gear(m) { const P = G.player; if (!P.alive) return; const had = P.slots.map((s) => s.w.name); setAmmo(m.s); P.slots.length = m.s.length; if (m.i >= 0) { if (askedGun === toldGun) P.change(m.i, true, true); P.dropNear = null; } else P.cancelReload(); G.audio.play('pickup', { vol: 0.5 }); const s = m.i >= 0 && P.slots[m.i]; if (s && !had.includes(s.w.name)) G.hud.took(s.w); G.hud.ammo(); },
    // What somebody fights with: the knife ('') or a melee weapon. f: they just got it
    mel(m) { const s = who(m.id), w = m.w ? { id: m.w, up: !!m.u } : null; if (!s) return; s.mel = w; if (s !== G.player) return; s.dropNear = null; G.hud.melee(); if (m.f && w) { G.audio.play('equip', { vol: 0.6 }); G.audio.play('mh_draw', { vol: 0.5 }); const q = G.meleeOf(w.id, w.up); G.hud.medal(q.name, q.rarity[0].toUpperCase() + q.rarity.slice(1) + ' · ' + q.damage + ' damage'); } },
    // Somebody's swing landed: h: the zombies it hit, j: where the lightning went on to. The one who swung has already seen the blood
    sw(m) { const s = who(m.id), w = G.meleeOf(m.w, m.u), hit = m.h.map((i) => G.zeds.get(i)).filter(Boolean); if (!w) return; if (s && s !== G.player) for (const z of hit) { const x = z.x - s.x, y = z.z - s.z, d = Math.hypot(x, y) || 1; G.energy.struck(w, z, z.x - (x / d) * 0.2, z.y + Math.min(1.25, z.h * 0.7), z.z - (y / d) * 0.2, x / d, y / d); } if (m.j.length && hit[0]) G.energy.jump(hit[0], m.j.map((i) => G.zeds.get(i)).filter(Boolean)); },
    power(m) { const s = who(m.id), P = G.POWERS[m.k]; if (m.l) M.power[m.k] = N.at + m.l; G.loot.power(m.k, s); G.hud.banner(P.name.toUpperCase(), s && s !== G.player ? 'Picked up by ' + s.name : P.text, 'power', 2.4); G.audio.say(P.name + '.', 'pw' + m.k, 0); },
    over(m) {
      if (M.cfg.zombies) { if (!N.on || M.over) return; on.board(m); M.wave = m.wave; N.watching = null; G.hud.watching(''); return M.end('over'); }
      if (!N.on || M.over) return; on.board(m); if (m.du) rounds(m.du); else M.teamScore = scores(m.score); const P = G.player, c = M.cfg, win = c.ffa ? who(m.win) : null; if (c.ffa) M.winner = win ? win.name : ''; N.watching = null; G.hud.watching('');
      if (P.spec) { M.over = true; M.endT = 0; M.result = 'draw'; M.headline = 'Match over'; Object.assign(M.stats, { bonus: 0, before: G.career.xp }); G.audio.music(false); G.hud.banner(win ? win.name.toUpperCase() + ' WINS' : 'DRAW', '', 'mode', 5); return; } M.end(c.ffa ? (!win ? 'draw' : win === P ? 'win' : 'lose') : m.win < 0 ? 'draw' : m.win === team ? 'win' : 'lose'); if (win && win !== P) G.hud.note(`<b>${esc(win.name)}</b> wins the match`);
    },
  };

  for (const k in G.stop.take) on[k] = G.stop.take[k]; // doors, boards, power, purchases and the blackout

  /* ================= per step ================= */
  N.update = (dt) => { // takes the place of match.update online
    N.at += dt; if (N.local) N.local.step(); if (M.cfg.zombies) G.zeds.update(dt); G.stop.update(dt); if (M.over) { M.endT += dt; return; } const P = G.player;
    if (M.frozen && M.hold) { /* others are still choosing a team */ } else if (M.frozen) { const a = M.intro; M.intro = Math.max(0.01, M.intro - dt); if (Math.ceil(a) !== Math.ceil(M.intro)) G.audio.play('beep', { vol: 0.35 }); } else if (!M.rest) { const c = M.clock, D = M.duel; M.clock = Math.max(0, c - dt); if (D) { if (!D.shown && M.clock <= R.DUEL.REVEAL) { D.shown = true; C.setUav(0, Infinity); G.hud.banner('LAST ' + R.DUEL.REVEAL + ' SECONDS', P.spec ? '' : 'You can both see where the other is', 'mode', 2.6); G.audio.play('streak', { vol: 0.6 }); G.audio.say('Positions revealed.', 'uavd', 0); G.audio.music(true, 2); } } else if (c > 60 && M.clock <= 60) { G.audio.say('One minute remaining.', '60', 0); G.audio.music(true, 2); } if (M.clock < 10 && Math.ceil(c) !== Math.ceil(M.clock)) G.audio.play('beep', { vol: 0.4 }); }
    for (const f of M.flags) { f.me = P.alive && Math.abs(P.y) < 2.4 && Math.hypot(P.x - f.x, P.z - f.z) < f.r; if (f.me && f.by === 0) { const q = Math.floor(f.prog * 8); if (q !== f.tick) { f.tick = q; G.audio.play('beep2', { vol: 0.18, rate: 0.9 + f.prog * 0.5 }); } } } if (watchAt && G.time > watchAt) { watchAt = 0; watch(); }
  };
  N.report = (dt) => { // tell the server where we are, stamped with simulation time so slow frames do not bunch up
    sim += dt * 1000; if (Math.abs(now() - sim) > 250) sim = now(); const P = G.player; if (!P.alive || M.over) return; acc += dt; if (acc < R.SEND - 1e-4) return; acc = Math.min(acc - R.SEND, R.SEND); here();
  };
  const here = () => {
    const P = G.player;
    const flags = (P.proneOn ? F.PRONE : 0) | (P.slide > 0 ? F.SLIDE : P.h < 1.5 ? F.CROUCH : 0) | (P.sprinting ? F.SPRINT : 0) | (P.ads > 0.5 ? F.ADS : 0) | (P.grounded ? F.GROUND : 0) | (P.reloadT > 0 ? F.RELOAD | (P.rEmpty && !P.wp.w.shells ? F.DRY : 0) | (G.stop.reloadTime() < 1 ? F.QUICK : 0) : 0) | (P.mantle ? F.MANTLE : 0) | (P.wp.w.charge && P.chargeT >= G.energy.HEARD ? F.CHARGE : 0) | (P.meleeT > 0 || P.throwT > 0 ? F.SWING : 0) | (P.meleeT > 0 ? F.STAB | (P.meleeN & 1 ? F.STAB2 : 0) : 0);
    send({ t: 's', a: R.pack(sim, seq, { x: P.x, y: P.y, z: P.z, yaw: P.yaw, pitch: P.pitch + P.recP, vx: P.vx, vy: P.vy, vz: P.vz, flags, gun: R.GUNS.indexOf(P.wp.id), lean: P.lean, tw: P.tw }) });
  };
  N.touched = (t, src) => { if (t === G.player) return; if (t.model) t.model.j.flinch = 0.8; if (src === G.player) G.audio.play('flesh', { x: t.x, y: t.y + 1.2, z: t.z, vol: 0.55, max: 40 }); };
  // A shot is sent twice: when it leaves the gun, and again when it lands on somebody. h: [[pellet, who, which part, when they stood there, ms in the air], ...]
  let shotN = 0; N.shotId = () => (shotN = (shotN + 1) % 1e6);
  N.fired = (e, dirs, q, n) => send({ t: 'f', i: G.player.cur, q: q || undefined, n, o: [e.x, e.y, e.z].map((v) => Math.round(v * 1000)), d: dirs.map(R.vec) });
  N.landed = (n, h) => send({ t: 'h', n, h });
  // Your own screen flies the bullet from the rounded numbers it sends, so everybody has the same path.
  N.round = (e, d) => { for (const k of ['x', 'y', 'z']) e[k] = Math.round(e[k] * 1000) / 1000; const v = R.unvec(R.vec(d)), l = Math.hypot(...v); for (let i = 0; i < 3; i++) d[i] = v[i] / l; };
  let askedGun = 0, toldGun = 0; N.holdGun = (i) => send({ t: 'w', i, n: ++askedGun });
  N.bounced = (t) => { here(); send({ t: 'b', i: t.i }); };
  N.reload = (k) => send({ t: 'r', k, i: G.player.cur });
  N.swung = (t, dx, dy, dz) => { here(); /* a lunge is quick: first where we are at this moment */ send({ t: 'm', id: t ? t.id : 0, d: R.vec([dx, dy, dz]), vt: t ? Math.round(t.rt) : M.cfg.zombies ? Math.round(G.zeds.clock.rt) : 0 }); };
  N.threw = (k, x, y, z, vx, vy, vz, f) => { const n = ++nadeN; send({ t: 'n', k, n, p: [x, y, z], v: [vx, vy, vz], f }); return N.me + ':' + n; };
  N.streak = (k, x, z) => send({ t: 'k', k, x, z });
  N.use = (id, melee) => send({ t: 'use', id, i: G.player.cur, m: melee ? 1 : undefined }); N.plank = (i) => send({ t: 'plank', i });
  // Play again, online: back to the room, and the host starts the next match as soon as the room is ready.
  N.again = () => { N.wantAgain = true; G.flow.toRoom(); if (N.room && N.room.state === 'lobby') { N.wantAgain = false; if (N.room.host === N.me) N.start(); } };
  // A 1v1 rematch: as soon as everybody in the room has asked for it, the server starts the next match.
  N.rematch = () => send({ t: 'again' });
  N.pick = (d) => send({ t: 'p', n: d.net });
  N.swapGun = (d) => { if (now() - (d.asked || 0) < 500) return; d.asked = now(); send({ t: 'x', n: d.net, i: G.player.cur }); };
  N.setMode = (id) => { N.error = ''; send({ t: 'mode', id }); }; N.setBots = (id) => { N.error = ''; send({ t: 'bots', id }); }; N.chooseTeam = (i) => send({ t: 'team', i }); N.start = () => { N.error = ''; send({ t: 'start' }); };
  N.finish = () => { N.on = false; N.local = null; N.watching = null; watchAt = 0; G.hud.watching(''); };

  /* ================= spectating ================= */
  const watch = (stay) => { const list = G.bots.list.filter((r) => r.alive), i = list.indexOf(N.watching), Zs = M.cfg.zombies; N.watching = stay && i >= 0 ? N.watching : list.length ? list[(i + 1) % list.length] : N.watching || {}; N.goneT = 0; const P = G.player, t = N.watching; P.deathCam = null; G.hud.watching((t.name ? `Spectating <b>${esc(t.name)}</b>${list.length > 1 ? '<br>Click for the next player' : ''}` : Zs ? 'Waiting for the next ' + M.cfg.unit.toLowerCase() : 'Waiting for the next match') + (Zs ? (M.inWave ? `<br>You are back when this ${M.cfg.unit.toLowerCase()} is over` : '') : P.spec ? '<br>You play in the next match' : '')); };
  const v1 = new T.Vector3(), v2 = new T.Vector3(), m4 = new T.Matrix4(), q4 = new T.Quaternion();
  N.watchCam = (dt) => {
    const t = N.watching, I = G.input, cam = G.view.cam, u = G.view.fu, P = G.player; G.view.showGun = false; G.hud.scope(false); u.uAds.value = u.uBlur.value = 0; for (const k of ['uFlash', 'uHurt', 'uLow']) u[k].value = G.damp(u[k].value, 0, 4, dt); if (I.pressed.has('fire') || I.pressed.has('jump')) return watch(); if (!t.alive) { N.goneT = (N.goneT || 0) + dt; if (N.goneT > 1.6 && G.bots.list.some((r) => r.alive)) return watch(); }
    if (t.name) { const eye = t.y + Math.max(0.7, t.h - 0.2), c = Math.cos(t.pitch * 0.6), dx = Math.sin(t.yaw) * c, dy = -Math.sin(t.pitch * 0.6) + 0.12, dz = Math.cos(t.yaw) * c, l = Math.hypot(dx, dy, dz), h = G.level.world.ray(t.x, eye, t.z, dx / l, dy / l, dz / l, 3, G.MASK.SEE), r = h ? Math.max(0.5, h.t - 0.25) : 2.75; v1.set(t.x + (dx / l) * r, eye + (dy / l) * r + 0.12, t.z + (dz / l) * r); v2.set(t.x - dx * 6, eye - dy * 6 + 0.5, t.z - dz * 6); P.x = t.x; P.y = t.y; P.z = t.z; P.yaw = t.yaw; } else if (M.cfg.zombies) { v1.set(-6, 7.5, -4); v2.set(6, 2, -20); } else { v1.set(6, 24, 34); v2.set(0, 0, 0); }
    const far = cam.position.distanceTo(v1) > 12, k = far ? 1 : 1 - Math.exp(-12 * dt); cam.position.lerp(v1, k); m4.lookAt(cam.position, v2, new T.Vector3(0, 1, 0)); q4.setFromRotationMatrix(m4); cam.quaternion.slerp(q4, far ? 1 : 1 - Math.exp(-10 * dt)); if (Math.abs(cam.fov - 56) > 0.05) { cam.fov = 56; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
  };

  /* ================= single-player Zombies and 1v1 against a bot: the same rules, run right here ================= */
  // The match is the one the server runs for online rooms (arena.js). Messages both ways are copied, exactly as if they had been sent.
  N.solo = (skill, mode = 'stop') => {
    if (R.MODES[mode].stop && !G.stop.ready) return unfold(mode, () => N.solo(skill, mode)); const L = (N.rules = G.loadArena(mode)), box = [], out = [], me = 1, name = G.settings.name || 'You', put = (id, text) => { if (id === me) box.push(text); };
    const room = { send: (id, o) => put(id, JSON.stringify(o)), raw: put, all: (o, except) => { if (except !== me) box.push(JSON.stringify(o)); }, matchOver() { /* the end screen follows by itself */ } }, arena = new L.Arena(room, mode, skill); if (R.MODES[mode].stop) arena.places = G.LAST_STOP.TEAM.SOLO_PLACES;
    drop(); offs = null; N.me = me; N.ping = 0; N.room = null; let at = 0; const flush = () => { while (box.length && N.local === self) { const m = JSON.parse(box.shift()), f = on[m.t]; if (f) f(m); } }, self = { arena, out, step() { while (out.length) arena.message(me, JSON.parse(out.shift())); const t = now(); if (t - at >= R.TICK - 3) { at = t; arena.tick(t); } flush(); } }; N.local = self;
    arena.add(me, name, 'ar', false); arena.fill(); box.length = 0; box.push(JSON.stringify(arena.hello(me))); flush();
  };

  N.init = () => { setInterval(watchdog, 250); G.on('loadout', () => { if (N.room) send({ t: 'gun', id: G.settings.primary }); }); addEventListener('pagehide', (e) => { if (!e.persisted) send({ t: 'leave' }); }); };
})();
