// main.js - boot sequence, menu scene, main loop and state changes.
(function () {
  const G = globalThis.G, T = globalThis.THREE, $ = (id) => document.getElementById(id), L = {};
  const tick = () => new Promise((r) => { let d = false; const f = () => { if (!d) { d = true; r(); } }; requestAnimationFrame(() => setTimeout(f, 0)); setTimeout(f, 60); });
  const step = async (p, label) => { $('bar').style.setProperty('--v', p); $('loadlab').textContent = label; await tick(); };
  G.state = 'loading';

  /* ---------- squad line-up behind the menu ---------- */
  const lobby = { t: 0, squad: [] };
  const LINE = [{ x: 0, z: 0, yaw: 0.32, gun: null, aim: false }, { x: -1.2, z: 0.95, yaw: 0.1, gun: 'smg', aim: false }, { x: 1.05, z: 1.05, yaw: 0.5, gun: 'lmg', aim: false }, { x: -2.35, z: 1.9, yaw: 0.2, gun: 'shotgun', aim: false }];
  const BASE = lobby.base = { x: 20, z: -4, yaw: 1.2 };
  lobby.show = (on) => { if (on && !lobby.squad.length) lobby.squad = LINE.map((l) => ({ l, m: new G.Soldier(0, l.gun || G.settings.primary), ph: Math.random() * 6 })); for (const s of lobby.squad) s.m.root.visible = on; lobby.on = on; if (on) { G.audio.music(true, 0); G.view.showGun = false; lobby.fresh = true; } };
  lobby.at = (l) => { const c = Math.cos(BASE.yaw), s = Math.sin(BASE.yaw); return [BASE.x + l.x * c + l.z * s, BASE.z - l.x * s + l.z * c]; };
  lobby.update = (dt) => {
    lobby.t += dt; const t = lobby.t, W = G.level.world, cam = G.view.cam; if (lobby.squad[0].m.gunId !== G.settings.primary) lobby.squad[0].m.setGun(G.settings.primary);
    for (const s of lobby.squad) { const [x, z] = lobby.at(s.l), y = W.ground(x, z, 0.2, 1.5); const n = lobby.fresh ? 40 : 1; for (let i = 0; i < n; i++) s.m.animate({ x, y: y + Math.sin(t * 1.4 + s.ph) * 0.004, z, yaw: BASE.yaw + s.l.yaw + Math.sin(t * 0.35 + s.ph) * 0.05, pitch: Math.sin(t * 0.5 + s.ph) * 0.03 - 0.02, vx: 0, vz: 0, crouch: 0, aiming: false, grounded: true, look: Math.sin(t * 0.27 + s.ph * 2) * 0.35, dt: lobby.fresh ? 0.05 : dt }); if (lobby.fresh) s.m.light(x, y, z, 0.1, true); } lobby.fresh = false;
    const wide = innerWidth / innerHeight, sx = G.input.menuX || 0, sy = G.input.menuY || 0, off = wide > 1.2 ? 0.86 : 0, d = wide > 1.2 ? 3.7 : 4.6, [cx, cz] = lobby.at({ x: off + Math.sin(t * 0.13) * 0.16 + sx * 0.12, z: -d }), [lx, lz] = lobby.at({ x: off + sx * 0.05, z: 1 }); cam.position.set(cx, 1.42 + Math.sin(t * 0.21) * 0.05 - sy * 0.06, cz); cam.lookAt(lx, 1.28, lz); if (cam.fov !== 40) { cam.fov = 40; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); const u = G.view.fu; u.uHurt.value = u.uLow.value = u.uFlash.value = u.uBlur.value = 0; u.uAds.value = 0.25;
  }; G.lobby = lobby;

  /* ---------- state changes ---------- */
  const enter = () => { lobby.show(false); G.menu.close(); G.online.closeTeams(); G.state = 'play'; $('hud').classList.add('on'); G.input.end(); G.input.keys.clear(); };
  const deploy = () => { if (G.net.room) return; if (G.net.local) G.net.finish(); G.input.lock(); const mode = G.settings.mode; if (G.NET.MODES[mode] && G.NET.MODES[mode].zombies) G.net.solo('hardened', mode); else { const go = () => { enter(); G.match.start(mode, G.settings.difficulty); G.hud.alive(); }, W = G.shootingRange; if (mode !== 'range' || W.built) go(); else if (!L.wait) { L.wait = true; W.prepare().then(go, (e) => { console.error(e); G.input.unlock(); }).finally(() => { L.wait = false; }); } } L.lockWait = performance.now(); };
  const home = () => { G.stop.end(); G.shootingRange.end(); G.useLevel('yard'); G.weather.clear(); }; // menus stand in front of the yard
  const pause = (tab) => { if (G.state !== 'play') return; G.state = 'pause'; G.input.unlock(); G.menu.open('pause', G.range ? (tab === 'rack' || !tab ? 'rack' : tab) : undefined); if (!G.net.on || G.net.local) G.audio.pause && G.audio.pause(true); };
  const resume = () => { if (G.state !== 'pause') return; G.menu.close(); G.state = 'play'; G.input.end(); G.input.lock(); G.audio.pause && G.audio.pause(false); };
  const quit = (tab) => { const online = tab === 'online' || !!G.net.room; if (online) G.net.leave(); else if (G.net.local) G.net.finish(); G.audio.pause && G.audio.pause(false); G.match.over = true; G.combat.reset(); G.bots.clear(); G.zones.set([]); $('hud').classList.remove('on'); G.online.closeTeams(); G.input.unlock(); G.state = 'menu'; home(); lobby.show(true); G.menu.open('main', online ? 'online' : undefined); };
  const finish = () => { G.state = 'end'; G.input.unlock(); if (G.net.on) G.net.finish(); $('hud').classList.remove('on'); G.combat.reset(); const keep = G.actors.slice(); G.menu.end(); G.bots.clear(); G.zones.set([]); G.actors = keep; home(); lobby.show(true); };
  const toRoom = () => { if (G.state === 'play' || G.state === 'pause') { G.match.over = true; G.combat.reset(); G.bots.clear(); G.zones.set([]); G.audio.music(false); G.input.unlock(); } $('hud').classList.remove('on'); G.online.closeTeams(); G.state = 'menu'; home(); if (!lobby.on) lobby.show(true); G.menu.open('main', 'online'); };
  const pick = () => { // choosing a team comes before entering the match
    if (G.state === 'play' || G.state === 'pause') { G.combat.reset(); G.bots.clear(); G.zones.set([]); G.audio.music(false); G.input.unlock(); $('hud').classList.remove('on'); } if (G.state !== 'pick') { G.menu.close(); document.body.classList.remove('play'); G.state = 'pick'; home(); if (!lobby.on) lobby.show(true); } G.online.showTeams();
  };
  G.flow = { enter, quit, toRoom, pick };
  G.on('deploy', () => { G.audio.pause && G.audio.pause(false); deploy(); }); G.on('resume', resume); G.on('rack', () => pause('rack')); G.on('quit', () => quit()); G.on('unlock', () => { if (G.state === 'play' && !G.match.over) pause(); }); G.on('quality', () => { G.view.build(); G.view.resize(); });
  G.on('key', (k) => { if ((k === 'KeyP' || k === 'Escape') && G.state === 'play' && !G.match.over) pause(); else if (k === 'KeyP' && G.state === 'pause') resume(); });
  addEventListener('blur', () => { if (G.state === 'play' && !G.input.locked && !G.input.free) pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') pause(); });
  addEventListener('mousemove', (e) => { if (G.state !== 'play') { G.input.menuX = (e.clientX / innerWidth) * 2 - 1; G.input.menuY = (e.clientY / innerHeight) * 2 - 1; } });

  /* ---------- simulation ---------- */
  G.tick = (dt) => { // one step of the match; also used on its own by automated tests
    const M = G.match, net = G.net.on; G.time += dt; if (net) G.net.update(dt); else M.update(dt); G.player.update(dt); if (net) G.net.report(dt); if (!M.frozen || net) G.bots.update(dt); else for (const b of G.bots.list) if (b.alive) b.model.animate({ x: b.x, y: b.y, z: b.z, yaw: b.yaw, pitch: 0, vx: 0, vz: 0, crouch: 0, aiming: false, grounded: true, dt }); G.combat.update(dt); if (M.over && M.endT > 2.4 && (G.state === 'play' || (net && G.state === 'pause'))) finish();
  };
  let last = 0;
  const frame = (now) => {
    requestAnimationFrame(frame); const raw = Math.min(0.25, (now - last) / 1000 || 0.016); last = now; if (G.hold) return; const V = G.view, dt = Math.min(raw, 0.05), I = G.input; if (raw < 0.2) V.adapt(raw); I.poll(dt); G.uniforms.uTime.value += dt; V.fu.uTime.value += dt; let sim = 0;
    const live = () => G.state === 'play' || (G.state === 'pause' && G.net.on && !G.net.local), away = G.state === 'pause'; // an online match keeps running behind the pause menu
    if (live()) { // sub-step so slow machines still run at real-time speed
      if (away) { I.keys.clear(); I.end(); I.fire = I.ads = false; I.gp = { mx: 0, my: 0, lx: 0, ly: 0 }; } const n = Math.max(1, Math.ceil(Math.min(raw, 0.2) / 0.05)), h = Math.min(raw, 0.2) / n; for (let i = 0; i < n && live(); i++) { if (i) { I.pressed.clear(); I.dx = I.dy = I.wheel = 0; } const d = h * (G.match.over ? 0.35 : 1); sim += d; G.tick(d); } if (live()) G.hud.update(h * n); V.fu.uFade.value = G.player.fade = Math.max(0, (G.player.fade || 0) - dt * 2.6); } else { I.pressed.clear(); if (lobby.on) { sim = dt; lobby.update(dt); } V.fu.uFade.value = Math.max(0, V.fu.uFade.value - dt * 2); }
    if (sim) { G.fx.update(sim, live()); if (G.zones.list.length) G.zones.update(G.time); } G.weather.update(dt); G.audio.listen(V.cam); V.render(); I.end();
  };

  /* ---------- boot ---------- */
  const boot = async () => {
    try {
      await step(0.3, 'Loading fonts'); try { await Promise.race([Promise.all(['500', '600', '700', '800'].map((w) => document.fonts.load(w + ' 40px "Barlow Condensed"'))), new Promise((r) => setTimeout(r, 2500))]); } catch (e) { /* system font fallback */ }
      const V = G.initRender($('view')); G.input.init($('view')); G.input.initTouch(); if (G.input.touch.on && !localStorageHas()) G.settings.quality = 'low';
      let far = 0, tell = null; const models = G.models.load((p) => { far = p; if (tell) tell(p); }); /* downloads while the surfaces are painted */ await step(0.36, 'Painting surfaces'); await G.buildTextures((p) => step(0.36 + p * 0.3, 'Painting surfaces')); V.scene.add(V.cam); { let t = 0; const show = (p) => { const n = performance.now(); if (n - t > 60 || p === 1) { t = n; $('bar').style.setProperty('--v', 0.66 + p * 0.1); } }; await step(0.66, 'Loading soldiers, zombies and weapons'); tell = show; show(far); await models; } await step(0.76, 'Building Saltline Yard'); await step(0.78, 'Placing light'); await G.loadLevel('yard'); G.useLevel('yard'); await step(0.82, 'Mapping routes'); G.navs = { yard: (G.nav = G.buildNav(G.level.world)) }; await step(0.88, 'Issuing weapons'); G.initEffects(V.scene); G.initZones(V.scene); G.makeIcons(V.r); G.warmSoldiers(); V.build(); G.player = new G.Player(); G.hud.init(); G.menu.init(); G.net.init(); await step(0.93, 'Synthesising sound'); G.audio.prep(); await step(0.96, 'Warming up'); warm(); lobby.show(true); lobby.update(0.016); V.resize(); V.render(); await step(1, 'Ready'); $('load').classList.add('done'); setTimeout(() => $('load') && $('load').remove(), 900); G.state = 'menu'; V.fu.uFade.value = 1; G.menu.open('main', G.online.start()); requestAnimationFrame(frame); G.ready = true;
    } catch (e) { console.error(e); $('loadlab').textContent = /webgl/i.test(e.message) ? 'This game needs WebGL 2. Turn on hardware acceleration in your browser settings, then reload.' : 'The game could not start: ' + e.message; $('load').classList.add('bad'); }
  };
  const localStorageHas = () => { try { return !!localStorage.getItem('saltline.v1'); } catch (e) { return false; } };
  // Compile every shader before the first match so nothing hitches mid-fight.
  const warm = () => { const V = G.view, P = G.player; for (const id in G.WEAPONS) P.rig(id).root.visible = true; P.hand.visible = true; P.mf.visible = true; V.vscene.add(P.mf); G.zones.set(G.level.map.flags.map((f) => ({ ...f, owner: -1, prog: 0, by: -1 }))); G.fx.prewarm(); const Z = G.warmZombies(), D = G.POWERS && [...Object.keys(G.POWERS).map((k) => [k, true]), ['pistol', false], ['mags', false, true], ['nade', false, true]].map(([k, p, u]) => { const m = G.loot.model(k, p, u); V.scene.add(m); return m; }); const n = [new G.Soldier(1, 'ar')]; n[0].animate({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, crouch: 0, aiming: true, grounded: true, dt: 0.02 }); V.showGun = true; V.cam.position.set(0, 1.6, 4); V.cam.updateMatrixWorld(); G.weather.ready(); V.r.compile(V.scene, V.cam); V.r.compile(V.vscene, V.vcam); V.render(); Z(); for (const m of D) V.scene.remove(m); n[0].root.visible = false; G.bots.free[1].push(n[0]); for (const id in G.WEAPONS) P.rig(id).root.visible = false; P.hand.visible = false; P.mf.visible = false; G.zones.set([]); V.showGun = false; };
  addEventListener('resize', () => { if (G.view && G.ready) { G.view.resize(); G.hud.resize(); } }); boot();
})();
