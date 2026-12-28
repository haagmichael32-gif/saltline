// net.js - online play in the browser: the connection, the other players, and showing what the server decides.
// Your own movement runs locally so it feels instant; health, kills, scores, flags and the clock only change when the server says so.
(function () {
  const G = globalThis.G, T = globalThis.THREE, R = G.NET, F = R.F, C = G.combat, M = G.match, N = G.net, $ = (id) => document.getElementById(id), clamp = G.clamp;
  const now = () => performance.now(), esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  Object.assign(N, { on: false, room: null, me: 0, phase: 'off', error: '', info: '', ping: 0, side: 0, teams: null, watching: null, byId: new Map() });
  let sock = null, hello = null, token = '', code = '', wantAt = 0, lostAt = 0, heardAt = 0, tryAt = 0, checkedAt = 0, rtt = 0, offs = null, sim = 0, acc = 0, seq = 0, team = 0, nadeN = 0, watchAt = 0, gone = new Map(), prevBy = [];

  /* ================= connection ================= */
  // The page's own server unless the player typed another address. Empty when there is none (a file opened from disk).
  N.address = () => {
    const typed = (G.settings.server || '').trim(); if (!typed) return /^https?:$/.test(location.protocol) ? location.origin.replace(/^http/, 'ws') : '';
    const local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(typed.replace(/^\w+:\/\//, '')), full = /^\w+:\/\//.test(typed) ? typed : (local ? 'http://' : 'https://') + typed;
    try { return new URL(full).origin.replace(/^http/, 'ws'); } catch (e) { return ''; }
  };
  const MENU = new Set(['joined', 'room', 'err', 'note', 'pong', 'teams', 'begin']); // what still matters while choosing a team
  const send = (o) => { if (sock && sock.readyState === 1) sock.send(JSON.stringify(o)); };
  const fail = (msg) => { drop(); N.phase = 'off'; N.error = msg; G.menu.refresh(); };
  const drop = () => { const s = sock; sock = null; if (s) { s.onopen = s.onmessage = s.onclose = s.onerror = null; try { s.close(); } catch (e) { /* already closed */ } } };
  const UNREACHABLE = () => (N.address() ? 'Could not reach the game server at ' + N.address().replace(/^ws/, 'http') + '. ' : '') + 'Online play needs a page opened from a running game server. Single-player still works here.';
  const connect = () => {
    drop(); const url = N.address(); if (!url) return fail(UNREACHABLE()); let s; try { s = new WebSocket(url); } catch (e) { return N.room ? undefined : fail(UNREACHABLE()); }
    sock = s; tryAt = now(); s.onopen = () => { offs = null; heardAt = now(); send(hello); }; s.onmessage = (e) => { heardAt = now(); let m; try { m = JSON.parse(e.data); } catch (x) { return; } const f = on[m.t]; if (f && (!N.teams || MENU.has(m.t))) f(m); };
    s.onclose = s.onerror = () => { if (s !== sock) return; drop(); if (N.room) lost(); else if (now() - wantAt < 45000 && now() - tryAt > 300 && N.phase === 'connecting' && N.slow) setTimeout(() => { if (N.phase === 'connecting') connect(); }, 1500); else fail(UNREACHABLE()); };
  };
  // msg: {t: 'create'} or {t: 'join', code}
  N.enter = (msg) => { if (N.phase === 'connecting') return; N.error = N.info = ''; N.phase = 'connecting'; N.slow = false; wantAt = now(); token = ''; hello = { v: R.VERSION, name: G.settings.name === 'You' ? '' : G.settings.name, gun: G.settings.primary, ...msg }; G.menu.refresh(); connect(); };
  N.cancel = () => { drop(); N.phase = 'off'; N.info = ''; G.menu.refresh(); };
  N.leave = () => { send({ t: 'leave' }); drop(); N.room = null; N.on = false; N.phase = 'off'; N.watching = null; N.teams = null; N.side = 0; token = ''; N.info = N.error = ''; banner(''); G.hud.watching(''); };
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
  class Remote {
    constructor(p) { Object.assign(this, { id: p.id, name: p.name, bot: !!p.bot, team: localTeam(p.team), spec: p.spec, away: p.away, isPlayer: false, r: 0.34, h: 1.78, step: 0.46, x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, yaw: p.yaw, pitch: 0, crouch: 0, alive: false, hp: 100, respawn: Infinity, kills: p.k, deaths: p.d, assists: p.a, score: p.s, streak: 0, model: null, gunId: 'ar', buf: [], late: 45, delay: 110, lead: 0, mx: 0, mz: 0, rt: 0, seq: 0, ox: 0, oy: 0, oz: 0, stepD: 0, flags: F.GROUND }); if (p.alive) this.appear(p); }
    appear(p) { this.leave(); Object.assign(this, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: 0, vx: 0, vy: 0, vz: 0, alive: true, hp: 100, seq: p.seq, buf: [], ox: 0, oy: 0, oz: 0, flags: F.GROUND, fresh: true, h: 1.78, crouch: 0 }); this.gunId = R.GUNS[p.gun] || 'ar'; this.w = G.WEAPONS[this.gunId]; this.model = G.bots.takeModel(this.team, this.gunId); }
    leave() { if (this.model) { this.model.root.visible = false; this.model.rag = null; G.bots.free[this.model.team].push(this.model); this.model = null; } this.alive = false; }
    hitTest(x, y, z, dx, dy, dz, max) { return this.model ? this.model.hit(x, y, z, dx, dy, dz, max) : null; }
    push(s) {
      if (s.seq < this.seq) return; if (s.seq > this.seq) { this.seq = s.seq; this.buf.length = 0; this.flagsIn = 0; } const b = this.buf; if (b.length && s.t <= b[b.length - 1].t) return; b.push(s); if (b.length > 60) b.shift(); this.late = Math.max(this.late, Math.min(420, N.serverNow() - s.t));
      // a jab is shown as soon as it is heard of, not after the usual delay, so the blade is out when the hit lands
      const f = s.flags, was = this.flagsIn || 0; this.flagsIn = f; if (f & F.STAB && this.model && (!(was & F.STAB) || (f ^ was) & F.STAB2)) { this.model.stab(); this.sound('swoosh', 0.5, 16); }
    }
    // Draw the player a moment in the past, between two reports, so uneven packets do not show.
    update(dt) {
      const m = this.model; if (!m) return; const b = this.buf; this.late = Math.max(20, this.late - 20 * dt); const want = clamp(this.late + 60, 90, 480); this.delay += clamp(want - this.delay, -45 * dt, 300 * dt); this.lead = this.away ? 0 : Math.min(0.45, (this.delay + N.ping) / 1000); this.rt = Math.max(this.rt, N.serverNow() - this.delay);
      while (b.length > 1 && b[1].t <= this.rt) b.shift(); const was = this.flags;
      if (b.length) {
        const a = b[0], q = b[1], s = q && this.rt > a.t ? R.mix(a, q, (this.rt - a.t) / (q.t - a.t), Remote.tmp) : Object.assign(Remote.tmp, a); if (!q && this.rt > a.t && !this.away) { const k = Math.min(this.rt - a.t, 140) / 1000; s.x += a.vx * k; s.z += a.vz * k; }
        const jump = Math.hypot(s.x + this.ox - this.x, s.y + this.oy - this.y, s.z + this.oz - this.z); if (!this.fresh && jump > 0.3 + Math.hypot(s.vx, s.vy, s.vz) * dt * 2.2 && jump < 4) { this.ox = this.x - s.x; this.oy = this.y - s.y; this.oz = this.z - s.z; } this.fresh = false; const k = Math.exp(-11 * dt); this.ox *= k; this.oy *= k; this.oz *= k;
        const px = this.x, pz = this.z, k2 = Math.max(dt, 0.004); this.x = s.x + this.ox; this.y = s.y + this.oy; this.z = s.z + this.oz; this.mx = clamp((this.x - px) / k2, -10, 10); this.mz = clamp((this.z - pz) / k2, -10, 10); this.vx = s.vx; this.vy = s.vy; this.vz = s.vz; this.yaw = G.wrapPi(s.yaw); this.pitch = s.pitch; this.flags = s.flags; if (this.away) this.vx = this.vy = this.vz = 0; const id = R.GUNS[s.gun]; if (id && id !== this.gunId) { this.gunId = id; this.w = G.WEAPONS[id]; m.setGun(id); this.sound('equip', 0.4, 20); }
      }
      const f = this.flags, ground = !!(f & F.GROUND), slide = !!(f & F.SLIDE), low = !!(f & (F.SLIDE | F.CROUCH)), sprint = !!(f & F.SPRINT), sp = Math.hypot(this.vx, this.vz), foe = C.hostile(this, G.player); this.h = R.heightOf(f); this.crouch = low ? 1 : 0;
      if (slide && !(was & F.SLIDE)) { this.sound('slide', 0.8, 30); G.fx.dust(this.x, this.y, this.z, 5, 0.8); } if (!ground && was & F.GROUND) this.sound('cloth', 0.5, 18); if (ground && !(was & F.GROUND)) this.sound('land', 0.5, 26); if (f & F.RELOAD && !(was & F.RELOAD)) this.sound('magOut', 0.4, 22); if (!(f & F.RELOAD) && was & F.RELOAD) this.sound('magIn', 0.4, 22); if (f & F.SWING && !(was & F.SWING) && !(f & F.STAB)) { m.j.flinch = 1; this.sound('swoosh', 0.5, 16); }
      if (ground && !slide) { this.stepD += sp * dt; if (this.stepD > (sprint ? 2.2 : 1.6)) { this.stepD = 0; if (sp > 1.6 && !low) { G.level.world.ground(this.x, this.z, 0.3, this.y + 0.3); const q = G.level.world._mat; this.sound(q === 'grate' || q === 'metal' || q === 'contain' ? 'step_metal' : q === 'wood' ? 'step_wood' : 'step_concrete', (sprint ? 0.85 : 0.5) * (foe ? 1.2 : 0.5), 26); } } }
      m.animate({ x: this.x, y: this.y, z: this.z, yaw: this.yaw, pitch: this.pitch, vx: this.vx, vz: this.vz, crouch: low ? 1 : 0, slide, aiming: !!(f & F.ADS) || G.time - (this.firedAt || -9) < 1.2, grounded: ground || !!(f & F.MANTLE), reload: !!(f & F.RELOAD), sprint: sprint && sp > 3, dt });
    }
    sound(n, vol, max) { G.audio.play(n, { x: this.x, y: this.y + 0.8, z: this.z, vol, ref: 2.4, max }); }
    shot(m) {
      if (!this.model) return; const w = G.WEAPONS[R.GUNS[m.g]] || this.w, o = m.o.map((v) => v / 1000), z = this.model.muzzle, foe = C.hostile(this, G.player); this.model.j.kick = 1; let d;
      m.d.forEach((q, i) => { d = R.unvec(q); const r = C.bullet(this, o[0], o[1], o[2], d[0], d[1], d[2], w, { quiet: i > 1 }); if (i < 2) G.fx.tracer(z.x, z.y, z.z, r.x, r.y, r.z, foe); });
      G.fx.muzzle(z.x, z.y, z.z, d[0], d[1], d[2], w.pellets || w.scope ? 1.4 : 1); if (Math.hypot(z.x - G.view.cam.position.x, z.z - G.view.cam.position.z) < 26 && Math.random() < 0.6) G.fx.light(z.x, z.y, z.z, 0xffb060, 14, 0.05, 8); G.audio.play('shot_' + w.id, { x: z.x, y: z.y, z: z.z, vol: 1.15, ref: 5.5, wet: 0.35, max: 130 }); C.noise(this, this.x, this.y, this.z, 34);
    }
    die(info) { const m = this.model; this.alive = false; this.model = null; if (!m) return; m.startRagdoll(this.vx, 0, this.vz, { part: info.blast ? 'blast' : info.part, dx: info.dx, dy: info.dy, dz: info.dz, blast: info.blast, force: info.blast ? 7.5 : info.w.pellets ? 5.5 : info.w.id === 'sniper' ? 6.5 : 3.4 }); G.bots.addCorpse(m); if (Math.random() < 0.65) setTimeout(() => { if (m.rag) { const p = m.rag.P.neck; G.fx.pool(p.x, G.level.world.ground(p.x, p.z, 0.05, p.y + 0.3), p.z); } }, 900); }
  }
  Remote.tmp = {};
  const who = (id) => (id === N.me ? G.player : N.byId.get(id) || gone.get(id) || null);
  const addPlayer = (p) => { if (p.id === N.me) return; removePlayer(p.id); const r = new Remote(p); N.byId.set(p.id, r); G.bots.list.push(r); G.actors.push(r); };
  const removePlayer = (id) => { const r = N.byId.get(id); if (!r) return; r.leave(); N.byId.delete(id); gone.set(id, r); G.bots.list.splice(G.bots.list.indexOf(r), 1); G.actors.splice(G.actors.indexOf(r), 1); };

  /* ================= starting, joining or rejoining a match ================= */
  const begin = (m) => {
    const P = G.player, me = m.me, cfg = R.MODES[m.mode], I = G.input; N.on = true; N.teams = null; N.watching = null; watchAt = 0; seq = me.seq; team = me.team; N.side = cfg.ffa ? 0 : team; gone = new Map(); N.byId.clear(); G.audio.pause && G.audio.pause(false); G.flow.enter();
    // the browser only hands over the mouse after a click, so players who did not just click see "Click to take control"
    if ((I.touch && I.touch.on) || !navigator.userActivation || navigator.userActivation.isActive) I.lock(); else I.free = false;
    M.cfg = cfg; M.diff = G.DIFF.regular; C.reset(); G.bots.clear(); G.fx.clearDecals && G.fx.clearDecals(); G.level.reset(); G.time = 0; G.actors.length = 0;
    Object.assign(M, { over: m.over, frozen: m.intro > 0, intro: m.intro, hold: m.hold, clock: m.clock, teamScore: scores(m.score), respawnDelay: cfg.respawn, wave: 0, lives: 0, flags: [], result: null, endT: 0, slow: 1, lead: 0, headline: '', winner: '', stats: { shots: 0, shotsHit: 0, hits: 0, kills: 0, deaths: 0, heads: 0, damage: 0, best: 0, xp: 0, caps: 0, medals: [] } });
    P.reset(); Object.assign(P, { id: me.id, team: 0, name: me.name, nemesis: null, spec: me.spec, alive: false, deathCam: null, respawnAt: Infinity, kills: me.k, deaths: me.d, assists: me.a, score: me.s, streak: me.streak, damagers: null }); G.actors.push(P); m.players.forEach(addPlayer);
    M.flags = m.flags.length ? G.level.map.flags.map((f) => ({ ...f, y: 0, r: 3.4, owner: -1, prog: 0, by: -1 })) : []; G.zones.set(M.flags); applyFlags(m.flags, true); for (const i of m.glass) G.level.breakGlass(G.level.glass[i]); for (const i of m.dead) C.removeBarrel(G.level.barrels[i]); m.burn.forEach(burn); m.drops.forEach(on.drop);
    G.hud.reset(); if (me.alive) { arrive(me); P.hp = me.hp; setAmmo(me.slots); P.lethal = me.lethal; P.tactical = me.tactical; } else { P.hp = 0; G.view.showGun = false; if (cfg.last || me.wait === null) watch(); else P.respawnAt = G.time + me.wait; } ready(me.ready); P.fade = 1; if (me.spec || m.reveal) C.setUav(0, Infinity);
    G.hud.banner(cfg.name.toUpperCase(), me.spec ? 'You play in the next match' : cfg.ffa ? cfg.brief : R.TEAMS[team] + '. ' + cfg.brief, 'mode', 3.6); G.audio.say(cfg.name + '. ' + cfg.brief + '.', 'start', 0); G.audio.music(true, M.frozen ? 1 : 0); if (me.alive && !M.over) G.hud.alive();
  };
  const arrive = (p) => { const P = G.player, keep = G.settings.primary; seq = p.seq; N.watching = null; watchAt = 0; G.hud.watching(''); G.settings.primary = R.GUNS[p.gun] || keep; P.spawn(p); G.settings.primary = keep; P.fade = 1; G.hud.alive(); };
  const setAmmo = (list) => { const P = G.player; list.forEach(([id, mag, res], i) => { const s = P.slots[i]; if (s && s.id === id) { s.mag = mag; s.res = res; } else P.slots[i] = { id, w: G.WEAPONS[id], mag, res }; }); G.hud.ammo(); };
  const ready = (r) => { const P = G.player; ['uav', 'airstrike', 'gunship'].forEach((k, i) => (P.streakReady[k] = r[i])); G.hud.streaks(); };
  const scores = (s) => (team === 1 ? [s[1], s[0]] : [s[0], s[1]]);
  const burn = (i) => { const b = G.level.barrels[i]; b.burn = true; b.hp = Infinity; }; // smoke and flames only; the server decides when it blows

  const applyFlags = (list, quiet) => list.forEach((q, i) => {
    const f = M.flags[i]; if (!f) return; const own = q[0] < 0 ? -1 : localTeam(q[0]), by = q[1] < 0 ? -1 : localTeam(q[1]), P = G.player; f.prog = q[2] / 100; f.contest = !!q[3];
    if (!quiet && by === 1 && prevBy[i] !== 1 && f.owner === 0 && G.time - (f.warn || -99) > 12) { f.warn = G.time; G.hud.banner('LOSING ' + f.id, '', 'bad', 1.6); G.audio.say('We are losing ' + f.id + '.', 'lose' + f.id, 10); } prevBy[i] = f.by = by; if (own === f.owner) return; f.owner = own; G.zones.color(f); if (quiet || own < 0) return;
    if (own === 0) { G.audio.play('capture', { vol: 0.6 }); G.hud.banner('SECURED ' + f.id, '', 'good', 1.8); G.audio.say('We have taken ' + f.id + '.', 'cap' + f.id, 4); if (f.me && P.alive) M.stats.caps++; } else { G.audio.play('lost', { vol: 0.55 }); G.hud.banner('LOST ' + f.id, '', 'bad', 1.8); G.audio.say('Enemy has taken ' + f.id + '.', 'lost' + f.id, 4); }
  });

  /* ================= messages from the server ================= */
  const ARMS = { knife: { name: 'COMBAT KNIFE', short: 'KNIFE', melee: true }, fall: { name: 'FALL', short: 'FALL' }, helo: G.HELO }, arm = (k) => G.WEAPONS[k] || ARMS[k] || { frag: C.LETHAL.frag, barrel: C.BARREL, air: C.AIR }[k] || { name: '', short: '' };
  const NOTE = { join: (m) => `<b>${esc(m.name)}</b> joined`, left: (m) => `<b>${esc(m.name)}</b> left`, timeout: (m) => `<b>${esc(m.name)}</b> was disconnected`, lost: (m) => `<b>${esc(m.name)}</b> lost connection`, back: (m) => `<b>${esc(m.name)}</b> is back` };
  const on = {
    joined(m) { N.me = m.id; token = m.token; code = m.code; N.phase = 'on'; N.info = N.error = ''; lostAt = 0; banner(''); },
    room(m) { const first = !N.room; N.room = m; if (first) G.emit('room'); if ((N.on && !M.over && m.state !== 'play') || (N.teams && m.state !== 'play')) { N.on = false; N.teams = null; G.flow.toRoom(); } else G.menu.refresh(); for (const p of m.players) { const r = N.byId.get(p.id); if (r) r.away = p.away; } },
    err(m) { if (m.code === 'gone' && (N.room || N.phase === 'lost')) return kicked(m.msg); if (!N.room) return fail(m.msg); N.error = m.msg; G.menu.refresh(); },
    note(m) { const f = NOTE[m.k]; if (!f) return; const r = N.byId.get(m.id); if (r) r.away = m.k === 'lost'; let t = f(m); if (m.host) t += m.hostId === N.me ? '. You are the host now' : `. <b>${esc(m.host)}</b> is the host now`; N.info = t; if (N.on) G.hud.note(t); },
    pong(m) { const d = now() - m.c; rtt = rtt ? rtt * 0.7 + d * 0.3 : d; N.ping = Math.round(rtt); },
    begin,
    teams(m) { N.on = false; N.teams = m; N.teamsEnd = now() + m.left * 1000; G.flow.pick(); },
    hold(m) { M.hold = m.n; M.intro = m.intro; },
    S(m) {
      if (!N.on) return; sync(m.s); const P = G.player; if (P.alive) P.hp = m.h; if (!M.over) { if (Math.abs(M.clock - m.c) > 0.4) M.clock = m.c; M.teamScore = scores(m.ts); if (m.fl) applyFlags(m.fl); if (m.he) C.netHelo(null, m.he); }
      for (const q of m.p) { const r = N.byId.get(q[0]); if (r && r.alive) r.push(R.unpack(q, 1)); }
    },
    go() { M.frozen = false; M.intro = 0; G.audio.play('beep2', { vol: 0.45 }); G.audio.music(true, 0); },
    add(m) { if (N.on) addPlayer(m.p); }, rem(m) { removePlayer(m.id); },
    spawn(m) { if (!N.on) return; if (m.id === N.me) arrive(m); else { const r = N.byId.get(m.id); if (r) r.appear(m); } },
    fix(m) { const P = G.player; seq = m.seq; P.endSlide(); Object.assign(P, { x: m.x, y: m.y, z: m.z, vx: 0, vy: 0, vz: 0, slideWait: false, mantle: null, grounded: true }); for (const g of G.level.glass) if (g.broken !== m.glass.includes(g.i)) { if (g.broken) G.level.mendGlass(g); else G.level.breakGlass(g); } },
    sh(m) { const r = N.byId.get(m.id); if (r) r.shot(m); },
    hs(m) { const s = who(m.id); if (!s) return; const o = m.o.map((v) => v / 1000), d = R.unvec(m.d), r = C.bullet(s, ...o, ...d, G.HELO, { quiet: true }); G.fx.tracer(...o, r.x, r.y, r.z, false); G.fx.muzzle(...o, ...d, 2); G.audio.play('shot_lmg', { x: o[0], y: o[1], z: o[2], vol: 0.9, ref: 9, wet: 0.4, rate: 0.8, max: 160 }); },
    hurt(m) { const P = G.player; if (!P.alive) return; P.hp = m.h; P.lastHurt = G.time; P.onHurt(m.n, Math.hypot(m.x - P.x, m.z - P.z) > 0.5 ? { x: m.x, z: m.z } : null, {}); },
    hit(m) { G.hud.hitmarker(m.k); G.audio.play(m.k === 'kill' ? 'kill' : m.k === 'head' ? 'hithead' : 'hit', { vol: m.k === 'kill' ? 0.6 : 0.5 }); M.stats.hits++; M.stats.damage += m.n; },
    kill(m) {
      if (!N.on) return; const P = G.player, v = who(m.id), s = m.by ? who(m.by) : null, w = arm(m.k), d = R.unvec(m.d), head = m.part === 'head' && !w.melee, S = M.stats; if (!v) return; const info = { w, part: m.part, dx: d[0], dy: d[1], dz: d[2], dist: m.dist, blast: !!m.blast, wall: !!m.wall }; G.hud.feed(s, v, w, head, info.wall);
      if (v === P) { if (!P.alive) return; P.hp = 0; P.alive = false; if (s) s.hp = m.hp; P.onDeath(s || P, info); S.deaths++; G.career.deaths++; P.respawnAt = m.wait < 0 ? Infinity : G.time + m.wait; if (m.wait < 0) watchAt = G.time + 3.4; G.hud.death(s, w, info); } else v.die(info);
      if (s === P && v !== P) { S.kills++; G.career.kills++; if (head) { S.heads++; G.career.headshots++; } G.hud.killed(v); }
    },
    pts(m) { M.give(m.n, m.l, !!m.b); }, medal(m) { M.medal(m.n, m.d); },
    str(m) { const P = G.player; P.streak = m.n; M.stats.best = Math.max(M.stats.best, m.n); G.career.bestStreak = Math.max(G.career.bestStreak, m.n); ready(m.r); if (m.f) { G.hud.streaks(m.f); G.audio.play('streak', { vol: 0.6 }); G.audio.say(m.f === 'uav' ? 'UAV ready.' : m.f === 'airstrike' ? 'Airstrike ready.' : 'Attack helicopter ready.', 'rdy' + m.f, 2); } },
    board(m) { for (const [id, k, d, a, s] of m.b) { const p = who(id); if (p) { p.kills = k; p.deaths = d; p.assists = a; p.score = s; } } },
    nade(m) { const s = who(m.id); if (!s) return; if (s.model) { s.model.j.flinch = 1; s.sound('pin', 0.6, 25); } C.throwNade(m.k, s, ...m.p, ...m.v, m.f, m.n); },
    boom(m) { const B = G.BLAST[m.k]; if (m.n) C.takeNade(m.n); if (m.b !== undefined) C.removeBarrel(G.level.barrels[m.b]); C.explode(...m.p, B.r, B.dmg, who(m.id), arm(m.k), B.scale); },
    flash(m) { C.takeNade(m.n); C.flash(...m.p, who(m.id) || { team: -1 }); },
    glass(m) { for (const i of m.i) { const g = G.level.glass[i]; if (G.level.breakGlass(g)) { G.fx.glassBreak(g, 0, 0, 0); G.audio.play('glass', { x: g.x, y: g.y, z: g.z, vol: 0.7 }); } } },
    burn(m) { burn(m.i); },
    uav(m) { const s = who(m.id); if (s) C.callUav(s.team, s); }, reveal() { C.setUav(0, Infinity); G.hud.banner('FINAL MINUTE', 'Everyone shows on the map', 'bad', 3); G.audio.music(true, 2); },
    air(m) { const s = who(m.id); if (s) C.callAirstrike(s, m.x, m.z, m.c); }, busy() { G.hud.banner('AIRSPACE BUSY', 'Another helicopter is up', 'bad', 2); },
    helo(m) { const s = who(m.id), foe = s && C.hostile(s, G.player); G.hud.banner(foe ? 'ENEMY ATTACK HELO' : 'ATTACK HELO INBOUND', foe ? 'Get under cover' : 'Friendly gunship on station', foe ? 'bad' : 'good'); G.audio.say(foe ? 'Enemy attack helicopter inbound.' : 'Attack helicopter is on station.', 'helo'); }, heloff() { C.netHelo(null, null); },
    drop(m) { C.drop(m.g, m.x, m.y, m.z, m.mag, m.res, m.n); const d = C.drops.find((q) => q.net === m.n); if (d && m.used) d.used = true; }, undrop(m) { const i = C.drops.findIndex((d) => d.net === m.n); if (i >= 0) C.removeDrop(i); }, used(m) { const d = C.drops.find((q) => q.net === m.n); if (d) d.used = true; },
    ammo(m) { const P = G.player; if (!P.alive) return; setAmmo(m.s); if (m.eq) { P.equip(0); P.dropNear = null; } }, res(m) { const P = G.player; m.add.forEach((n, i) => (P.slots[i].res += n)); G.audio.play('magIn', { vol: 0.35 }); G.hud.ammo(); },
    over(m) {
      if (!N.on || M.over) return; on.board(m); M.teamScore = scores(m.score); const P = G.player, c = M.cfg, win = c.ffa ? who(m.win) : null; if (c.ffa) M.winner = win ? win.name : ''; N.watching = null; G.hud.watching('');
      if (P.spec) { M.over = true; M.endT = 0; M.result = 'draw'; M.headline = 'Match over'; Object.assign(M.stats, { bonus: 0, before: G.career.xp }); G.audio.music(false); G.hud.banner(win ? win.name.toUpperCase() + ' WINS' : 'DRAW', '', 'mode', 5); return; } M.end(c.ffa ? (!win ? 'draw' : win === P ? 'win' : 'lose') : m.win < 0 ? 'draw' : m.win === team ? 'win' : 'lose'); if (win && win !== P) G.hud.note(`<b>${esc(win.name)}</b> wins the match`);
    },
  };

  /* ================= per step ================= */
  N.update = (dt) => { // takes the place of match.update online
    if (M.over) { M.endT += dt; return; } const P = G.player;
    if (M.frozen && M.hold) { /* others are still choosing a team */ } else if (M.frozen) { const a = M.intro; M.intro = Math.max(0.01, M.intro - dt); if (Math.ceil(a) !== Math.ceil(M.intro)) G.audio.play('beep', { vol: 0.35 }); } else { const c = M.clock; M.clock = Math.max(0, c - dt); if (c > 60 && M.clock <= 60) { if (!M.cfg.last) G.audio.say('One minute remaining.', '60', 0); G.audio.music(true, 2); } if (M.clock < 10 && Math.ceil(c) !== Math.ceil(M.clock)) G.audio.play('beep', { vol: 0.4 }); }
    for (const f of M.flags) { f.me = P.alive && Math.abs(P.y) < 2.4 && Math.hypot(P.x - f.x, P.z - f.z) < f.r; if (f.me && f.by === 0) { const q = Math.floor(f.prog * 8); if (q !== f.tick) { f.tick = q; G.audio.play('beep2', { vol: 0.18, rate: 0.9 + f.prog * 0.5 }); } } } if (watchAt && G.time > watchAt) { watchAt = 0; watch(); }
  };
  N.report = (dt) => { // tell the server where we are, stamped with simulation time so slow frames do not bunch up
    sim += dt * 1000; if (Math.abs(now() - sim) > 250) sim = now(); const P = G.player; if (!P.alive || M.over) return; acc += dt; if (acc < R.SEND - 1e-4) return; acc = Math.min(acc - R.SEND, R.SEND);
    const flags = (P.slide > 0 ? F.SLIDE : P.h < 1.5 ? F.CROUCH : 0) | (P.sprinting ? F.SPRINT : 0) | (P.ads > 0.5 ? F.ADS : 0) | (P.grounded ? F.GROUND : 0) | (P.reloadT > 0 ? F.RELOAD : 0) | (P.mantle ? F.MANTLE : 0) | (P.meleeT > 0 || P.throwT > 0 ? F.SWING : 0) | (P.meleeT > 0 ? F.STAB | (P.meleeN & 1 ? F.STAB2 : 0) : 0);
    send({ t: 's', a: R.pack(sim, seq, { x: P.x, y: P.y, z: P.z, yaw: P.yaw, pitch: P.pitch + P.recP, vx: P.vx, vy: P.vy, vz: P.vz, flags, gun: R.GUNS.indexOf(P.wp.id) }) });
  };
  N.touched = (t, src) => { if (t === G.player) return; if (t.model) t.model.j.flinch = 0.8; if (src === G.player) G.audio.play('flesh', { x: t.x, y: t.y + 1.2, z: t.z, vol: 0.55, max: 40 }); };
  N.fired = (e, shots) => { const h = []; shots.forEach((s, i) => { if (s.r.hit) h.push([i, s.r.hit.id, s.r.part, Math.round(s.r.hit.rt)]); }); send({ t: 'f', i: G.player.cur, o: [e.x, e.y, e.z].map((v) => Math.round(v * 1000)), d: shots.map((s) => R.vec(s.d)), h }); };
  N.reload = (k) => send({ t: 'r', k, i: G.player.cur });
  N.swung = (t, dx, dy, dz) => send({ t: 'm', id: t ? t.id : 0, d: R.vec([dx, dy, dz]), vt: t ? Math.round(t.rt) : 0 });
  N.threw = (k, x, y, z, vx, vy, vz, f) => { const n = ++nadeN; send({ t: 'n', k, n, p: [x, y, z], v: [vx, vy, vz], f }); return N.me + ':' + n; };
  N.streak = (k, x, z) => send({ t: 'k', k, x, z });
  N.pick = (d) => send({ t: 'p', n: d.net });
  N.swapGun = (d) => { if (now() - (d.asked || 0) < 500) return; d.asked = now(); send({ t: 'x', n: d.net }); };
  N.setMode = (id) => { N.error = ''; send({ t: 'mode', id }); }; N.setBots = (id) => { N.error = ''; send({ t: 'bots', id }); }; N.chooseTeam = (i) => send({ t: 'team', i }); N.start = () => { N.error = ''; send({ t: 'start' }); };
  N.finish = () => { N.on = false; N.watching = null; watchAt = 0; G.hud.watching(''); };

  /* ================= spectating ================= */
  const watch = () => { const list = G.bots.list.filter((r) => r.alive), i = list.indexOf(N.watching); N.watching = list.length ? list[(i + 1) % list.length] : N.watching || {}; N.goneT = 0; const P = G.player, t = N.watching; P.deathCam = null; G.hud.watching((t.name ? `Spectating <b>${esc(t.name)}</b>${list.length > 1 ? '<br>Click for the next player' : ''}` : 'Waiting for the next match') + (P.spec ? '<br>You play in the next match' : '')); };
  const v1 = new T.Vector3(), v2 = new T.Vector3(), m4 = new T.Matrix4(), q4 = new T.Quaternion();
  N.watchCam = (dt) => {
    const t = N.watching, I = G.input, cam = G.view.cam, u = G.view.fu, P = G.player; G.view.showGun = false; G.hud.scope(false); u.uAds.value = u.uBlur.value = 0; for (const k of ['uFlash', 'uHurt', 'uLow']) u[k].value = G.damp(u[k].value, 0, 4, dt); if (I.pressed.has('Fire') || I.pressed.has('Space')) return watch(); if (!t.alive) { N.goneT = (N.goneT || 0) + dt; if (N.goneT > 1.6 && G.bots.list.some((r) => r.alive)) return watch(); }
    if (t.name) { const eye = t.y + t.h - 0.2, c = Math.cos(t.pitch * 0.6), dx = Math.sin(t.yaw) * c, dy = -Math.sin(t.pitch * 0.6) + 0.12, dz = Math.cos(t.yaw) * c, l = Math.hypot(dx, dy, dz), h = G.level.world.ray(t.x, eye, t.z, dx / l, dy / l, dz / l, 3, G.MASK.SEE), r = h ? Math.max(0.5, h.t - 0.25) : 2.75; v1.set(t.x + (dx / l) * r, eye + (dy / l) * r + 0.12, t.z + (dz / l) * r); v2.set(t.x - dx * 6, eye - dy * 6 + 0.5, t.z - dz * 6); P.x = t.x; P.y = t.y; P.z = t.z; P.yaw = t.yaw; } else { v1.set(6, 24, 34); v2.set(0, 0, 0); }
    const far = cam.position.distanceTo(v1) > 12, k = far ? 1 : 1 - Math.exp(-12 * dt); cam.position.lerp(v1, k); m4.lookAt(cam.position, v2, new T.Vector3(0, 1, 0)); q4.setFromRotationMatrix(m4); cam.quaternion.slerp(q4, far ? 1 : 1 - Math.exp(-10 * dt)); if (Math.abs(cam.fov - 56) > 0.05) { cam.fov = 56; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
  };

  N.init = () => { setInterval(watchdog, 250); G.on('loadout', () => { if (N.room) send({ t: 'gun', id: G.settings.primary }); }); addEventListener('pagehide', (e) => { if (!e.persisted) send({ t: 'leave' }); }); };
})();
