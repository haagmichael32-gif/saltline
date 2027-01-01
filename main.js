// main.js - boot sequence, menu scene, main loop and state changes.
(function () {
  const G = globalThis.G, T = globalThis.THREE, $ = (id) => document.getElementById(id), L = {};
  const tick = () => new Promise((r) => { let d = false; const f = () => { if (!d) { d = true; r(); } }; requestAnimationFrame(() => setTimeout(f, 0)); setTimeout(f, 60); });

  /* ---------- the loading screen ---------- */
  // ART: which picture of art.webp belongs to a mode. The bar only ever shows work that is really done.
  const ART = { boot: 0, tdm: 1, dom: 2, ffa: 3, duel: 3, one: 4, stop: 5, range: 6 }, MAPS = { yard: 'The Warehouse', stop: 'The Last Stop', range: 'Shooting Range' };
  const TIPS = {
    any: ['Sprint, then press {slide} to slide.', 'Hold {jump} in the air to climb onto ledges, crates and containers.', 'Bullets drop over distance. Aim a little above targets that are far away.', 'Every gun kicks in its own pattern. The Shooting Range shows you all of them.', 'Shoot a fire extinguisher to fill the room with smoke. For 8 seconds nobody sees through it, bots included.', 'Reloading before the magazine is empty is faster.', 'Hold {frag} to cook a grenade before you throw it.', 'Lean round a corner with {leanl} and {leanr}. Only your head and gun show.', 'Every key can be changed: Menu, Controls.'],
    fight: ['An enemy attack helicopter has ' + G.HELICOPTER.HEALTH + ' health. Shoot it together and it comes down.', 'Kills without dying earn a radar sweep, an airstrike and a helicopter.', 'Red barrels explode. So do the enemies standing next to them.'],
    dom: ['Holding two of the three flags wins the match. You do not need all of them.'],
    duel: ['Both of you always have the same gun. It changes every 2 rounds.', 'You start on opposite sides and swap after every round, so each gun is played once from both.', 'For the last 20 seconds of a round you both see where the other is.', 'If time runs out, whoever has more health wins the round.', 'You have one grenade in every round.'],
    one: ['Any hit kills, even in the arm or the leg.', 'You jump twice as high here and float down slowly. So does everyone else.', 'Jump to see over the containers. Remember that everyone sees you floating up there.'],
    stop: ['Turn the power on first: the drink machines and the upgrade machine need it.', 'Hold {use} at a broken window to nail boards back on. Every board earns points.', 'Kills with a melee weapon earn 30% more points.', 'Hold {melee} at the upgrade machine to upgrade your melee weapon. {use} upgrades your gun.', '{torch} turns your flashlight on and off.', 'The Livewire throws lightning at zombies standing close together.', 'A sledgehammer knocks normal zombies down for a moment. Use it to get away.', 'Going down does not cost you your weapons.', 'Fire extinguisher smoke does not stop zombies. They smell you.'],
    range: ['Press {rack} for any gun or melee weapon, upgraded ones too.', 'The board on the left shows the damage, distance and bullet drop of every hit.'],
  };
  const loading = (G.loading = { on: 0, drawn: 0, inside: false });
  loading.tell = (p, text) => { $('bar').style.setProperty('--v', p); $('loadpc').textContent = Math.round(p * 100) + '%'; if (text) $('loadlab').textContent = text; };
  const hint = () => { const l = loading.tips, e = $('tip'); if (!l) return; let t; do t = G.pick(l); while (t === hint.last && l.length > 1); e.textContent = G.keysIn(t); hint.last = t; e.classList.remove('new'); void e.offsetWidth; e.classList.add('new'); };
  const show = (art, name, mode, tips) => { const e = $('load'); loading.tips = tips; e.style.setProperty('--k', ART[art]); $('loadmap').textContent = name; $('loadmode').textContent = mode; const b = $('bar').firstElementChild; b.style.transition = 'none'; loading.tell(0, 'Loading'); void b.offsetWidth; b.style.transition = ''; hint(); clearInterval(loading.turn); loading.turn = setInterval(hint, 6000); e.classList.add('on'); };
  loading.open = (id) => { const M = G.NET.MODES[id] || G.match.MODES[id], rules = M.rules || id, map = M.map || 'yard'; loading.on = performance.now(); loading.drawn = 0; loading.inside = false; show(M.one ? 'one' : rules, MAPS[map], id === 'range' ? 'Practice' : M.name, [...TIPS.any, ...(M.one ? TIPS.one : map === 'yard' && !M.duel ? TIPS.fight : []), ...(TIPS[rules] || [])]); };
  loading.close = () => { loading.on = 0; clearInterval(loading.turn); $('load').classList.remove('on', 'boot'); };
  loading.ready = async (id, from = 0.06, to = 0.8) => { const map = (G.NET.MODES[id] || G.match.MODES[id]).map || 'yard'; await tick(); loading.tell(from, 'Loading the map'); await tick(); await G.prepareMap(map, (p, t) => loading.tell(from + (to - from) * p, t)); loading.tell(to + 0.04, 'Setting the light and the weather'); await tick(); };
  // The match is running behind the screen: wait until its first pictures have been drawn, those take the longest.
  loading.frame = () => { if (!loading.inside) return; const n = ++loading.drawn; if (n < 5) loading.tell(0.84 + n * 0.035, 'Taking positions'); else if (performance.now() - loading.on > 900) { loading.inside = false; loading.tell(1, 'Go'); setTimeout(() => { if (!loading.inside) loading.close(); }, 320); } };
  const step = async (p, label) => { loading.tell(p, label); await tick(); };
  G.state = 'loading'; G.MAP_NAMES = { yard: 'the Warehouse', stop: 'the Last Stop', range: 'the Shooting Range' };
  // Builds a map if that has not been done yet. tell(how much of it is done, what is being done). Whoever asks while it is being built already is told too: the scene behind the menu may have started it.
  const jobs = {}; G.prepareMap = (id, tell) => { const j = jobs[id] || (jobs[id] = { tells: new Set(), p: 0, t: '' }), all = (p, t) => { j.p = p; j.t = t; for (const f of j.tells) f(p, t); }; if (tell) { j.tells.add(tell); if (j.p && j.p < 1) tell(j.p, j.t); } return Promise.resolve(id === 'stop' ? G.stop.prepare(all) : id === 'range' ? G.shootingRange.prepare(all) : G.loadLevel(id)).finally(() => j.tells.delete(tell)); };

  /* ---------- the scene behind the menu ---------- */
  // Every mode has its own: where it is, who stands there and how it is lit. at: [x, z, facing] on the map. cam: how far away, how high, how high it looks, how far to the side the group stands.
  // swing: the middle and the size of the slow camera move, in radians.
  // Figures: x (to the left of the picture is plus) and z (away from the camera) in metres, turn, and what they hold; no gun: the player's own choice. Zombies wander between two spots.
  // lamps: up to three of them, from the front and from behind [x, y, z, colour, strength].
  const COLD = 0x7fb4ff, WARM = 0xffb466, MATES = [{ x: 0.1, z: 0, turn: 0.34 }, { x: -1.05, z: 0.85, turn: 0.05, gun: 'smg' }, { x: 1.15, z: 1.2, turn: 0.55, gun: 'lmg' }, { x: -2.15, z: 1.9, turn: 0.15, gun: 'shotgun' }];
  const YARD = { map: 'yard', night: true, cam: [3.6, 1.12, 1.2, 0.78], lamps: [[2.6, 2.5, -1.9, WARM, 7], [-2.7, 2.6, 2.6, COLD, 26], [2.9, 2.4, 3.2, COLD, 14]] };
  const SCENES = {
    tdm: { ...YARD, at: [17, 6, 4.71], swing: [0.12, 0.2], cast: [...MATES, { team: 1, x: 2.2, z: 8.6, turn: 0.1 }, { team: 1, x: 3.3, z: 9.6, turn: 0.25, gun: 'smg' }, { team: 1, x: 3.9, z: 10.5, turn: -0.1, gun: 'lmg' }] },
    dom: { ...YARD, at: [-25, 9, 2.09], flag: [-1.6, 6.4], cast: [{ x: 0.1, z: 0, turn: 0.35 }, { x: -3, z: 3.7, turn: -0.75, gun: 'smg', aim: true }, { x: 1.35, z: 1.6, turn: 0.9, gun: 'lmg', aim: true, crouch: 1 }, { x: 0.7, z: 6, turn: 1.7, gun: 'ar', aim: true }] },
    ffa: { ...YARD, at: [21.5, -7.5, 5.76], swing: [-0.1, 0.2], cast: [{ x: 0, z: 0, turn: 0.4 }, { team: 1, x: -1.7, z: 2.4, turn: -0.9, gun: 'smg', aim: true }, { team: 1, x: 1.6, z: 4.4, turn: 1.5, gun: 'shotgun', aim: true }, { team: 1, x: -0.9, z: 7.4, turn: -0.3, gun: 'lmg', aim: true }] },
    duel: { ...YARD, at: [21.5, -7.5, 5.76], swing: [-0.1, 0.2], cast: [{ x: 0.1, z: 0, turn: 0.42 }, { team: 1, x: -1.9, z: 3.4, turn: -0.2 }] },
    stop: { map: 'stop', night: true, at: [-19, -21, 1.05], cam: [3.6, 1.12, 1.2, 0.78], lamps: [[2.6, 2.5, -1.9, WARM, 7], [-2.7, 2.6, 2.6, 0xff3a28, 30], [-0.6, 3.3, 3.2, 0xff7a4a, 34]], cast: [{ x: 0.1, z: 0, turn: 0.34, gun: 'ar' }, { x: -1.05, z: 0.85, turn: 0.05, gun: 'shotgun' }, { x: 1.15, z: 1.2, turn: 0.55, gun: 'smg' }, { x: -2.15, z: 1.9, turn: 0.15, gun: 'pistol' },
      { zed: 'walker', look: 0, x: -1.9, z: 5.2, to: [-1.2, 6.8], v: 0.45 }, { zed: 'walker', look: 1, x: 0.6, z: 5, to: [0.2, 7.2], v: 0.5 }, { zed: 'walker', look: 2, x: -0.8, z: 8.2, to: [-0.4, 10.5], v: 0.6 }, { zed: 'tank', look: 0, x: -1.5, z: 10, to: [-2.4, 12.5], v: 0.6 }, { zed: 'walker', look: 3, x: 2.8, z: 5.2, to: [1.6, 6.4], v: 0.5 }, { zed: 'runner', look: 0, x: 3.8, z: 5.3, to: [5.2, 4.8], v: 0.9 }, { zed: 'exploder', look: 0, x: -2.6, z: 9.8, to: [-1, 9.4], v: 0.55 }, { zed: 'walker', look: 4, x: 0.3, z: 12, to: [-0.9, 13.5], v: 0.6 }] },
    range: { map: 'range', night: false, at: [3.6, -2.9, 0], cam: [3.6, 1.12, 1.2, 0.78], lamps: [[2.6, 2.5, -1.9, WARM, 4], [-2.7, 2.6, 2.6, 0xcfe4ff, 6]], cast: [{ x: 0.1, z: 0, turn: 0.34 }, { x: -1, z: 1.4, turn: -0.2, gun: 'sniper' }] },
  };
  const lobby = { t: 0, sets: SCENES, cast: {}, now: '' };
  // One Shot: nothing but sniper rifles, in the street with the crates.
  { const A = { ...YARD, at: [-12.1, -7, 5.76] }, front = [{ x: 0, z: 0, turn: 0.34 }, { x: 1.35, z: 1.5, turn: 0.95, aim: true, crouch: 1 }, { x: -2.2, z: 1.9, turn: 0.1 }], far = [{ team: 1, x: 0.7, z: 8.7, turn: 0.1 }, { team: 1, x: -0.9, z: 10.7, turn: -0.2, aim: true }], sniper = (l) => l.map((f) => ({ ...f, gun: 'sniper' }));
    SCENES.ostdm = { ...A, cast: sniper([...front, ...far]) }; SCENES.osdom = { ...A, flag: [0.4, 7.4], cast: sniper(front) }; SCENES.osffa = { ...A, cast: sniper([front[0], ...front.slice(1).map((f) => ({ ...f, team: 1 })), ...far]) }; }
  const wanted = () => { const id = G.net.room ? G.net.room.mode : G.settings.mode; return SCENES[id] ? id : 'tdm'; }, mapReady = (id) => (id === 'stop' ? G.stop.ready : id === 'range' ? G.shootingRange.built : G.levelReady(id));
  lobby.at = (x, z, A = lobby.set.at) => { const c = Math.cos(A[2]), s = Math.sin(A[2]); return [A[0] + x * c + z * s, A[1] - x * s + z * c]; };
  const cast = (id) => lobby.cast[id] || (lobby.cast[id] = SCENES[id].cast.map((l) => ({ l, m: l.zed ? new G.ZedModel(l.zed, l.look || 0) : new G.Soldier(l.team || 0, l.gun || G.settings.primary), ph: Math.random() * 6 })));
  // Puts up the scene for a mode. The map must be there already.
  const stage = (id) => {
    if (lobby.set && lobby.set.flag) G.zones.set([]); for (const k in lobby.cast) for (const f of lobby.cast[k]) f.m.root.visible = false; const S = (lobby.set = SCENES[id]); lobby.now = id; G.useLevel(S.map); G.weather.set([0, 0], S.night, 'lobby'); if (S.map === 'stop') G.stop.look(1);
    if (!lobby.on) return; for (const f of cast(id)) { f.m.root.visible = true; if (!f.l.zed && !f.l.gun) f.m.setGun(G.settings.primary); } if (S.flag) { const [x, z] = lobby.at(...S.flag); G.zones.set([{ x, z, owner: 0, prog: 0, by: -1 }]); } lobby.fresh = true; G.view.showGun = false;
  };
  const curtain = (down, text) => { $('view').classList.toggle('dim', down); $('setting').textContent = text || ''; $('setting').classList.toggle('on', !!text); };
  // Another mode was chosen: fade out, get its map ready if this is the first time, fade in.
  const change = async (id) => {
    if (lobby.busy) return; lobby.busy = true; const map = SCENES[id].map, had = mapReady(map); curtain(true, had ? '' : 'Loading ' + G.MAP_NAMES[map]); await new Promise((r) => setTimeout(r, 380));
    try { if (!had && lobby.on) await G.prepareMap(map); } catch (e) { console.error(e); SCENES[id] = { ...SCENES.tdm }; } lobby.busy = false; if (lobby.on) stage(mapReady(SCENES[id].map) ? id : 'tdm'); curtain(false);
  };
  lobby.show = (on) => { lobby.on = on; if (on) { const id = wanted(); stage(mapReady(SCENES[id].map) ? id : lobby.now || 'tdm'); G.audio.music(true, 0); } else { if (lobby.set && lobby.set.flag) G.zones.set([]); for (const k in lobby.cast) for (const f of lobby.cast[k]) f.m.root.visible = false; curtain(false); } };
  // Where a wandering zombie is: it walks to the other spot, turns round and comes back.
  const wander = (f, t) => { const l = f.l, dx = l.to[0] - l.x, dz = l.to[1] - l.z, far = Math.hypot(dx, dz), walk = far / l.v, turn = 2.2, T = (walk + turn) * 2; let q = (t + f.ph * 3) % T, back = q >= T / 2; if (back) q -= T / 2; const k = Math.min(1, q / walk), s = back ? 1 - k : k, ease = G.smooth(0, 1, G.clamp((q - walk) / turn, 0, 1)), go = Math.atan2(-dx, -dz); return { x: l.x + dx * s, z: l.z + dz * s, yaw: go + (back ? Math.PI : 0) + ease * Math.PI, v: q < walk ? l.v : 0, dx: (dx / far) * (back ? -1 : 1), dz: (dz / far) * (back ? -1 : 1) }; };
  lobby.update = (dt) => {
    if (wanted() !== lobby.now) change(wanted()); lobby.t += dt; const t = lobby.t, W = G.level.world, S = lobby.set, V = G.view, cam = V.cam, A = S.at, warm = lobby.fresh;
    for (const f of cast(lobby.now)) {
      const l = f.l, w = l.zed ? wander(f, t) : l, [x, z] = lobby.at(w.x, w.z), y = l.y !== undefined ? l.y : W.ground(x, z, 0.2, 1.5), h = warm ? 0.05 : dt; if (!l.zed && !l.gun && f.m.gunId !== G.settings.primary) f.m.setGun(G.settings.primary);
      for (let i = warm ? 40 : 1; i > 0; i--) if (l.zed) { const c = Math.cos(A[2]), s = Math.sin(A[2]); f.m.animate({ x, y, z, yaw: A[2] + w.yaw, vx: (w.dx * c + w.dz * s) * w.v, vz: (w.dz * c - w.dx * s) * w.v, act: 0, dt: h }); } else f.m.animate({ x, y: y + Math.sin(t * 1.4 + f.ph) * 0.004, z, yaw: A[2] + l.turn + Math.sin(t * 0.35 + f.ph) * 0.05, pitch: Math.sin(t * 0.5 + f.ph) * 0.03 - 0.02, vx: 0, vz: 0, crouch: l.crouch || 0, aiming: !!l.aim, grounded: true, look: Math.sin(t * 0.27 + f.ph * 2) * (l.aim ? 0.08 : 0.35), dt: h }); if (warm) f.m.light(x, y, z, 0.1, true); if (S.night) for (const m of [...f.m.mats, f.m.gmat, f.m.kmat]) if (m && m.envMapIntensity !== undefined) m.envMapIntensity *= 0.6; // the three lamps do the rest
    } lobby.fresh = false;
    // the camera circles the group slowly, comes a little closer and draws back again
    const wide = innerWidth / innerHeight > 1.2, sx = G.input.menuX || 0, sy = G.input.menuY || 0, [far, high, eye, side] = S.cam, [ahead, swing] = S.swing || [0, 0.24], a = ahead + Math.sin(t * 0.075) * swing + sx * 0.03, d = (wide ? far : far + 0.9) + Math.sin(t * 0.052 + 1) * 0.35, off = wide ? side : 0, c = Math.cos(a), s = Math.sin(a), mid = 0.8, at = (u, v) => lobby.at(u * c + v * s, mid - u * s + v * c), [cx, cz] = at(off, -d - mid), [lx, lz] = at(off, 0);
    cam.position.set(cx, high + Math.sin(t * 0.11) * 0.14 - sy * 0.06, cz); cam.lookAt(lx, eye, lz); const fov = 40; if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
    S.lamps.forEach((l, i) => { const [x, z] = lobby.at(l[0], l[2]); G.fx.lamp(i, x, W.ground(x, z, 0.2, 1.5) + l[1], z, l[3], l[4] * (1 + Math.sin(t * 0.7 + i * 2) * 0.05), 11); }); // front and back light
    lobby.haze = (lobby.haze || 0) - dt; if (warm) for (let i = 0; i < 14; i++) mist(Math.random() * 9); else if (lobby.haze <= 0) { lobby.haze = 0.7; mist(0); }
    const u = V.fu; u.uHurt.value = u.uLow.value = u.uFlash.value = u.uBlur.value = 0; u.uAds.value = 0.25;
  }; G.lobby = lobby;
  // low fog that drifts over the ground between the figures
  const mist = (age) => { const S = lobby.set; if (!S.night) return; const [x, z] = lobby.at(Math.random() * 9 - 4.5, 0.5 + Math.random() * 9), y = G.level.world.ground(x, z, 0.2, 1.5), c = S.map === 'stop' ? [0.2, 0.12, 0.13] : [0.17, 0.2, 0.26]; G.fx.smoke.emit({ x, y: y + 0.35, z, vx: 0.16, vy: 0.012, vz: 0.05, life: 11 - age, size: 1.5, size1: 3.2, cell: Math.random() * 4 | 0, r: c[0], g: c[1], b: c[2], a: 0.1 }); };

  /* ---------- state changes ---------- */
  const enter = (mode) => { if (!loading.on) loading.open(mode || G.settings.mode); loading.inside = true; lobby.show(false); G.menu.close(); G.online.closeTeams(); G.state = 'play'; $('hud').classList.add('on'); G.input.end(); G.input.letGo(); };
  const deploy = async () => {
    if (G.net.room || L.wait) return; if (G.net.local) G.net.finish(); G.input.lock(); const mode = G.settings.mode; L.wait = true; loading.open(mode);
    try { await loading.ready(mode); if (G.net.room) return loading.close(); if (G.NET.MODES[mode] && (G.NET.MODES[mode].zombies || G.NET.MODES[mode].duel)) G.net.solo(G.NET.MODES[mode].duel ? G.settings.difficulty : 'hardened', mode); else { enter(mode); G.match.start(mode, G.settings.difficulty); G.hud.alive(); } } catch (e) { console.error(e); loading.close(); G.input.unlock(); } finally { L.wait = false; }
  };
  const home = () => { G.stop.end(); G.shootingRange.end(); }; // the scene behind the menu is put up by lobby.show
  const pause = (tab) => { if (G.state !== 'play') return; G.state = 'pause'; G.input.unlock(); G.menu.open('pause', G.range ? (tab === 'rack' || !tab ? 'rack' : tab) : undefined); if (!G.net.on || G.net.local) G.audio.pause && G.audio.pause(true); };
  const resume = () => { if (G.state !== 'pause') return; G.menu.close(); G.state = 'play'; G.input.end(); G.input.lock(); G.audio.pause && G.audio.pause(false); };
  const quit = (tab) => { const online = tab === 'online' || !!G.net.room; if (online) G.net.leave(); else if (G.net.local) G.net.finish(); G.audio.pause && G.audio.pause(false); G.match.over = true; G.combat.reset(); G.bots.clear(); G.zones.set([]); $('hud').classList.remove('on'); G.online.closeTeams(); G.input.unlock(); G.state = 'menu'; home(); lobby.show(true); G.menu.open('main', online ? 'online' : undefined); };
  const finish = () => { G.state = 'end'; G.input.unlock(); if (G.net.on) G.net.finish(); $('hud').classList.remove('on'); G.combat.reset(); const keep = G.actors.slice(); G.menu.end(); G.bots.clear(); G.zones.set([]); G.actors = keep; home(); lobby.show(true); };
  const toRoom = () => { if (G.state === 'play' || G.state === 'pause') { G.match.over = true; G.combat.reset(); G.bots.clear(); G.zones.set([]); G.audio.music(false); G.input.unlock(); } $('hud').classList.remove('on'); G.online.closeTeams(); G.state = 'menu'; home(); lobby.show(true); G.menu.open('main', 'online'); };
  const pick = () => { // choosing a team comes before entering the match
    if (G.state === 'play' || G.state === 'pause') { G.combat.reset(); G.bots.clear(); G.zones.set([]); G.audio.music(false); G.input.unlock(); $('hud').classList.remove('on'); } if (G.state !== 'pick') { G.menu.close(); document.body.classList.remove('play'); G.state = 'pick'; home(); lobby.show(true); } G.online.showTeams();
  };
  G.flow = { enter, quit, toRoom, pick };
  G.on('deploy', () => { G.audio.pause && G.audio.pause(false); deploy(); }); G.on('resume', resume); G.on('rack', () => pause('rack')); G.on('quit', () => quit()); G.on('unlock', () => { if (G.state === 'play' && !G.match.over) pause(); }); G.on('quality', () => { G.view.build(); G.view.resize(); });
  G.on('key', (a) => { if (a !== 'pause') return; if (G.state === 'play') { if (!G.match.over) pause(); } else if (G.state === 'pause' && G.input.bound('pause') !== 'Escape') resume(); }); // browsers do not give the mouse back after Esc without a click
  addEventListener('blur', () => { if (G.state === 'play' && !G.input.locked && !G.input.free) pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') pause(); });
  addEventListener('mousemove', (e) => { if (G.state !== 'play') { G.input.menuX = (e.clientX / innerWidth) * 2 - 1; G.input.menuY = (e.clientY / innerHeight) * 2 - 1; } });

  /* ---------- simulation ---------- */
  G.tick = (dt) => { // one step of the match; also used on its own by automated tests
    const M = G.match, net = G.net.on; G.time += dt; if (net) G.net.update(dt); else M.update(dt); G.player.update(dt); G.ownShadow(dt); if (net) G.net.report(dt); if (!M.frozen || net) G.bots.update(dt); else for (const b of G.bots.list) if (b.alive) b.model.animate({ x: b.x, y: b.y, z: b.z, yaw: b.yaw, pitch: 0, vx: 0, vz: 0, crouch: 0, aiming: false, grounded: true, dt }); G.combat.update(dt); if (M.over && M.endT > 2.4 && (G.state === 'play' || (net && G.state === 'pause'))) finish();
  };
  let last = 0;
  const frame = (now) => {
    requestAnimationFrame(frame); const raw = Math.min(0.25, (now - last) / 1000 || 0.016); last = now; if (G.hold || (loading.on && !loading.inside && now - loading.on > 500)) return; /* nothing can be seen behind the loading screen, so the map gets all the time */ const V = G.view, dt = Math.min(raw, 0.05), I = G.input; if (raw < 0.2) V.adapt(raw); I.poll(dt); G.uniforms.uTime.value += dt; V.fu.uTime.value += dt; let sim = 0;
    const live = () => G.state === 'play' || (G.state === 'pause' && G.net.on && !G.net.local), away = G.state === 'pause'; // an online match keeps running behind the pause menu
    if (live()) { // sub-step so slow machines still run at real-time speed
      if (away) { I.letGo(); I.end(); I.gp = { mx: 0, my: 0, lx: 0, ly: 0 }; } const n = Math.max(1, Math.ceil(Math.min(raw, 0.2) / 0.05)), h = Math.min(raw, 0.2) / n; for (let i = 0; i < n && live(); i++) { if (i) { I.pressed.clear(); I.dx = I.dy = I.wheel = 0; } const d = h * (G.match.over ? 0.35 : 1); sim += d; G.tick(d); } if (live()) G.hud.update(h * n); V.fu.uFade.value = G.player.fade = Math.max(0, (G.player.fade || 0) - dt * 2.6); } else { I.pressed.clear(); G.ownShadow(0); if (lobby.on) { sim = dt; lobby.update(dt); } V.fu.uFade.value = Math.max(0, V.fu.uFade.value - dt * 2); }
    if (sim) { G.fx.update(sim, live()); if (G.zones.list.length) G.zones.update(lobby.on ? lobby.t : G.time); } G.weather.update(dt); G.audio.listen(V.cam); V.render(); I.end(); if (loading.on) loading.frame();
  };

  /* ---------- boot ---------- */
  const boot = async () => {
    try {
      loading.tips = [...TIPS.any, ...TIPS.fight, ...TIPS.stop.slice(0, 5)]; hint(); loading.turn = setInterval(hint, 6000); await step(0.3, 'Loading fonts'); try { await Promise.race([Promise.all(['500', '600', '700', '800'].map((w) => document.fonts.load(w + ' 40px "Barlow Condensed"'))), new Promise((r) => setTimeout(r, 2500))]); } catch (e) { /* system font fallback */ }
      const V = G.initRender($('view')); G.input.init($('view')); G.input.initTouch(); if (G.input.touch.on && !localStorageHas()) G.settings.quality = 'low';
      let far = 0, tell = null; const models = G.models.load((p) => { far = p; if (tell) tell(p); }); /* downloads while the surfaces are painted */ await step(0.36, 'Painting surfaces'); await G.buildTextures((p) => step(0.36 + p * 0.3, 'Painting surfaces')); V.scene.add(V.cam); { let t = 0; const show = (p) => { const n = performance.now(); if (n - t > 60 || p === 1) { t = n; loading.tell(0.66 + p * 0.1); } }; await step(0.66, 'Loading soldiers, zombies and weapons'); tell = show; show(far); await models; } await step(0.76, 'Building the Warehouse'); await step(0.78, 'Placing light'); await G.loadLevel('yard'); G.useLevel('yard'); await step(0.82, 'Mapping routes'); G.navs = { yard: (G.nav = G.buildNav(G.level.world)) }; await step(0.88, 'Issuing weapons'); G.initEffects(V.scene); G.initZones(V.scene); G.makeIcons(V.r); G.warmSoldiers(); V.build(); G.player = new G.Player(); G.hud.init(); G.menu.init(); G.net.init(); await step(0.93, 'Synthesising sound'); G.audio.prep(); await step(0.94, 'Warming up'); warm(); { const map = SCENES[wanted()].map; if (!mapReady(map)) await G.prepareMap(map, (p, t) => loading.tell(0.95 + p * 0.04, t)); } lobby.show(true); lobby.update(0.016); V.resize(); V.render(); await step(1, 'Ready'); loading.close(); G.state = 'menu'; V.fu.uFade.value = 1; G.menu.open('main', G.online.start()); requestAnimationFrame(frame); G.ready = true;
    } catch (e) { console.error(e); $('loadlab').textContent = /webgl/i.test(e.message) ? 'This game needs WebGL 2. Turn on hardware acceleration in your browser settings, then reload.' : 'The game could not start: ' + e.message; $('load').classList.add('bad'); }
  };
  const localStorageHas = () => { try { return !!localStorage.getItem('saltline.v1'); } catch (e) { return false; } };
  // Compile every shader before the first match so nothing hitches mid-fight.
  const warm = () => { const V = G.view, P = G.player; for (const id in G.WEAPONS) P.rig(id).root.visible = true; P.hand.visible = true; P.mf.visible = true; V.vscene.add(P.mf); G.zones.set(G.level.map.flags.map((f) => ({ ...f, owner: -1, prog: 0, by: -1 }))); G.fx.prewarm(); const Z = G.warmZombies(), D = G.POWERS && [...Object.keys(G.POWERS).map((k) => [k, true]), ['pistol', false], ['mags', false, true], ['nade', false, true]].map(([k, p, u]) => { const m = G.loot.model(k, p, u); V.scene.add(m); return m; }); const n = [new G.Soldier(1, 'ar')]; n[0].animate({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, crouch: 0, aiming: true, grounded: true, dt: 0.02 }); V.showGun = true; V.cam.position.set(0, 1.6, 4); V.cam.updateMatrixWorld(); G.weather.ready(); V.r.compile(V.scene, V.cam); V.r.compile(V.vscene, V.vcam); V.render(); Z(); for (const m of D) V.scene.remove(m); n[0].root.visible = false; G.bots.free[1].push(n[0]); for (const id in G.WEAPONS) P.rig(id).root.visible = false; P.hand.visible = false; P.mf.visible = false; G.zones.set([]); V.showGun = false; };
  addEventListener('resize', () => { if (G.view && G.ready) { G.view.resize(); G.hud.resize(); } }); boot();
})();
