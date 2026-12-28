// match.js - game modes, spawning, scoring, medals, streak rewards and match flow.
(function () {
  const G = globalThis.G, C = G.combat, M = (G.match = { over: true, frozen: false, stats: {} });
  M.MODES = {
    tdm: { id: 'tdm', name: 'Team Deathmatch', short: 'TDM', brief: 'Eliminate the enemy team', blurb: 'Six against six. First team to 75 kills takes the yard.', team: 6, foes: 6, limit: 75, time: 600, respawn: 3.2 },
    dom: { id: 'dom', name: 'Domination', short: 'DOM', brief: 'Capture and hold the flags', blurb: 'Hold A, B and C. Every flag you own scores while you fight.', team: 6, foes: 6, limit: 200, time: 600, respawn: 3.6 },
    ffa: { id: 'ffa', name: 'Free-for-All', short: 'FFA', brief: 'Everyone is hostile', blurb: 'No friends. First to 25 kills wins.', team: 1, foes: 8, limit: 25, time: 600, respawn: 2.6, ffa: true },
    wave: { id: 'wave', name: 'Last Stand', short: 'WAVES', brief: 'Survive each assault', blurb: 'You and two squadmates against endless waves. Three lives.', team: 3, foes: 0, limit: 0, time: 0, respawn: 4, wave: true },
  };
  const WIN_XP = 1000; let spots = null, feedFirst = false, lastWarn = 0;

  const prepSpots = () => { const W = G.level.world; spots = G.level.map.spawns.map((s) => { let best = 0, by = 0; for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283, dx = -Math.sin(a), dz = -Math.cos(a), h = W.ray(s.x, (s.y || 0) + 1.3, s.z, dx, 0, dz, 26, G.MASK.SEE), d = h ? h.t : 26, l = Math.hypot(s.x, s.z) || 1, q = d + ((dx * -s.x + dz * -s.z) / l) * 7; if (q > best) { best = q; by = a; } } const n = G.nav.nearest(s.x, s.y || 0, s.z, 3), p = n >= 0 ? G.nav.at(n) : s; return { x: p.x, y: p.y, z: p.z, yaw: by, used: -99 }; }); };

  M.pickSpawn = (who) => {
    if (!spots) prepSpots(); const W = G.level.world; let best = null, bs = -1e9; const opening = G.time < 1; const wave = M.cfg.wave && who.team === 1;
    for (const s of spots) {
      let sc = Math.random() * 7 - Math.max(0, 9 - (G.time - s.used)) * 6;
      if (opening && !M.cfg.ffa && !wave) sc += (who.team === 0 ? -s.x : s.x) * 2.2;
      for (const a of G.actors) { if (!a.alive || a === who) continue; const d = Math.hypot(a.x - s.x, a.z - s.z); if (d < 1.7) sc -= 1e5; if (C.hostile(who, a)) { if (d < 30) sc -= (30 - d) * (d < 14 ? 5 : 2.1); else if (d > 48) sc -= (d - 48) * 0.7; if (d < 46 && W.clear(a.x, a.y + 1.6, a.z, s.x, s.y + 1.4, s.z)) sc -= 55; } else if (!M.cfg.wave) sc += d < 22 && d > 3 ? 4 : 0; }
      if (M.cfg.id === 'dom' && !opening) for (const f of M.flags) { const d = Math.hypot(f.x - s.x, f.z - s.z); if (f.owner === who.team && d < 30) sc += (30 - d) * 0.7; else if (f.owner >= 0 && f.owner !== who.team && d < 24) sc -= 14; }
      if (wave && G.player.alive) { const d = Math.hypot(G.player.x - s.x, G.player.z - s.z); sc -= Math.abs(d - 38) * 1.2; }
      if (sc > bs) { bs = sc; best = s; }
    }
    best.used = G.time; return { ...G.spawnAt(W, best, G.actors.filter((a) => a !== who)), y: best.y, yaw: best.yaw };
  };

  /* ---------- where the AI wants to be ---------- */
  M.goalFor = (b) => {
    const hot = G.level.map.hot, P = G.player;
    if (M.cfg.id === 'dom') { let best = null, bs = -1e9; for (const f of M.flags) { const d = Math.hypot(f.x - b.x, f.z - b.z), mates = M.near(f, b.team, 9, b); let s = -d * 0.5 + Math.random() * 22 - mates * 9; if (f.owner !== b.team) s += 24; if (f.owner === b.team && f.prog > 0) s += 18; if (s > bs) { bs = s; best = f; } } const a = Math.random() * 6.28, r = Math.random() * 2.6, n = G.nav.nearest(best.x + Math.cos(a) * r, 0, best.z + Math.sin(a) * r, 3); b.flag = best; return n >= 0 ? G.nav.at(n) : best; }
    b.flag = null; const foes = G.actors.filter((a) => a.alive && C.hostile(b, a)); let aim = null;
    if (M.cfg.wave && b.team === 1) aim = P.alive ? P : foes.length ? G.pick(foes) : null; else if (M.cfg.wave) aim = Math.random() < 0.6 && P.alive ? P : foes.length ? G.pick(foes) : null; else if (foes.length && Math.random() < 0.55) aim = b.team !== P.team && P.alive && Math.random() < 0.38 ? P : G.pick(foes);
    let best = null, bs = -1e9; for (const h of hot) { const d = Math.hypot(h.x - b.x, h.z - b.z); if (d < 7) continue; let s = Math.random() * 16 - Math.abs(d - 22) * 0.25; if (aim) { const q = Math.hypot(h.x - aim.x, h.z - aim.z); s -= q * (M.cfg.wave ? 1.3 : 0.75); } if (s > bs) { bs = s; best = h; } } if (M.cfg.wave && b.team === 1 && aim && Math.hypot(aim.x - b.x, aim.z - b.z) < 20) return { x: aim.x, y: aim.y, z: aim.z }; return best;
  };
  // Losing teams shoot slightly straighter and leaders slightly worse, which keeps matches close.
  M.edge = (team) => { if (M.cfg.wave || M.cfg.ffa || !M.cfg.limit) return 1; const d = (M.teamScore[team] - M.teamScore[1 - team]) / M.cfg.limit; return 1 + G.clamp(d * 1.6, -0.35, 0.5); };
  M.holdTime = (b) => (M.cfg.id === 'dom' && b.flag ? (b.flag.owner === b.team ? G.rand(3, 8) : 9) : G.rand(0.4, 2.2));
  M.near = (f, team, r, skip) => { let n = 0; for (const a of G.actors) if (a.alive && a !== skip && a.team === team && Math.abs(a.y - (f.y || 0)) < 2.4 && Math.hypot(a.x - f.x, a.z - f.z) < r) n++; return n; };
  M.canRespawn = (b) => !M.cfg.wave || b.team === 0;

  /* ---------- score ---------- */
  M.give = (pts, label, big) => { const P = G.player; P.score += pts; M.stats.xp += pts; G.hud.score(pts, label, big); };
  M.medal = (name, desc) => { M.stats.medals.push(name); G.hud.medal(name, desc); G.audio.play('medal', { vol: 0.5 }); };
  M.teamScore = [0, 0];
  M.onKill = (t, src, info) => {
    const P = G.player, w = info.w || {}, air = w === C.AIR || w === C.HELO || !!info.air; t.deaths++; const st = t.streak; t.streak = 0; const self = !src || src === t; if (!self) { src.kills++; if (!air) src.streak++; if (!src.isPlayer) src.score += 100; }
    if (t.damagers) for (const [a, tm] of t.damagers) if (a !== src && G.time - tm < 6 && a.team !== t.team) { a.assists++; if (a.isPlayer) M.give(40, 'ASSIST'); else a.score += 40; }
    if (!self && (M.cfg.id === 'tdm')) M.teamScore[src.team]++; G.hud.feed(self ? null : src, t, w, info.part === 'head' && !w.melee, info.wall);
    if (src === P && t !== P) {
      const S = M.stats; S.kills++; G.career.kills++; const heads = info.part === 'head' && !w.melee; if (heads) { S.heads++; G.career.headshots++; } M.give(heads ? 125 : 100, heads ? 'HEADSHOT' : w.melee ? 'KNIFE KILL' : info.blast ? 'BLOWN UP' : info.wall ? 'WALLBANG' : 'ENEMY KILLED', true); G.hud.killed(t);
      P.combo = G.time - (P.lastKill || -9) < 3.2 ? P.combo + 1 : 1; P.lastKill = G.time; const multi = { 2: 'DOUBLE KILL', 3: 'TRIPLE KILL', 4: 'QUAD KILL', 5: 'RAMPAGE', 6: 'UNSTOPPABLE' }[P.combo]; if (multi) { M.give(50 * (P.combo - 1), ''); M.medal(multi, P.combo + ' rapid kills'); }
      if (!feedFirst) M.medal('FIRST BLOOD', 'Drew first blood'); if (info.dist > 38 && !info.blast && !w.melee && w.id) M.medal('LONGSHOT', Math.round(info.dist) + ' m'); else if (info.dist < 2.6 && w.id) M.medal('POINT BLANK', ''); if (P.nemesis === t) { P.nemesis = null; M.medal('PAYBACK', 'Killed ' + t.name); M.give(25, ''); } if (st >= 4) M.medal('SHUTDOWN', 'Ended a ' + st + ' streak'); if (P.comeback) { P.comeback = false; M.medal('COMEBACK', 'Broke a losing run'); } if (P.hp < 22) M.medal('SURVIVOR', 'Killed on the brink'); if (info.wall) M.medal('PENETRATOR', 'Through cover');
      if (M.cfg.id === 'dom') for (const f of M.flags) if (Math.hypot(f.x - t.x, f.z - t.z) < 7) { M.give(50, f.owner === 0 ? 'DEFEND ' + f.id : 'ASSAULT ' + f.id); break; } S.best = Math.max(S.best, P.streak); G.career.bestStreak = Math.max(G.career.bestStreak, P.streak);
      const loop = air ? 0 : ((P.streak - 1) % 8) + 1; for (const k of C.streakOrder) if (C.streaks[k].kills === loop) { P.streakReady[k]++; G.hud.streaks(k); G.audio.play('streak', { vol: 0.6 }); G.audio.say(C.streaks[k].name === 'UAV' ? 'UAV ready.' : k === 'airstrike' ? 'Airstrike ready.' : 'Attack helicopter ready.', 'rdy' + k, 2); } const named = { 5: 'KILLING SPREE', 10: 'MERCILESS', 15: 'RUTHLESS', 20: 'RELENTLESS', 25: 'NUCLEAR' }[P.streak]; if (named && !air) M.medal(named, P.streak + ' kills without dying'); G.hud.streaks();
    }
    feedFirst = true;
    if (t === P) { M.stats.deaths++; G.career.deaths++; P.nemesis = self ? null : src; P.dry = P.kills === P.lastDeathKills ? (P.dry || 0) + 1 : 0; P.comeback = P.dry >= 2; P.lastDeathKills = P.kills; P.respawnAt = G.time + M.respawnDelay; if (M.cfg.wave) { M.lives--; if (M.lives <= 0) P.respawnAt = Infinity; } G.hud.death(self ? null : src, w, info); G.hud.streaks(); }
    if (!self && !air && src.isPlayer === false && !M.cfg.ffa && !M.cfg.wave && src.streak === 4 && !C.uavFor(src.team) && G.time - (M.botUav || -99) > 55) { M.botUav = G.time; C.callUav(src.team, src); }
    if (M.cfg.wave && t.team === 1) { G.actors.splice(G.actors.indexOf(t), 1); G.bots.list.splice(G.bots.list.indexOf(t), 1); }
    M.check();
  };

  /* ---------- flow ---------- */
  M.start = (modeId, diffId) => {
    M.cfg = M.MODES[modeId] || M.MODES.tdm; M.diff = G.DIFF[diffId] || G.DIFF.regular; M.diffId = diffId; C.reset(); G.bots.clear(); G.fx.clearDecals && G.fx.clearDecals(); G.level.reset(); G.time = 0; G.actors.length = 0; feedFirst = false; lastWarn = 0; M.botUav = -99; for (const s of spots || []) s.used = -99;
    Object.assign(M, { over: false, frozen: true, hold: 0, headline: '', winner: '', intro: 4, clock: M.cfg.time, teamScore: [0, 0], respawnDelay: M.cfg.respawn, wave: 0, lives: 3, gap: 0, queue: 0, flags: [], result: null, endT: 0, slow: 1, domT: 0, lead: 0, stats: { shots: 0, shotsHit: 0, hits: 0, kills: 0, deaths: 0, heads: 0, damage: 0, best: 0, xp: 0, caps: 0, medals: [] } });
    const P = G.player; P.reset(); P.team = 0; P.spec = false; P.nemesis = null; P.dry = 0; P.lastKill = -9; P.lastDeathKills = -1; P.name = G.settings.name || 'You'; G.actors.push(P);
    if (M.cfg.id === 'dom') M.flags = G.level.map.flags.map((f) => ({ ...f, y: 0, r: 3.4, owner: -1, prog: 0, by: -1 })); G.zones && G.zones.set(M.flags);
    P.spawn(M.pickSpawn(P)); P.fade = 1; for (let i = 1; i < M.cfg.team; i++) G.bots.add(0, M.cfg.wave ? G.DIFF.hardened : allySkill()).respawn = 0; for (let i = 0; i < M.cfg.foes; i++) G.bots.add(M.cfg.ffa ? 10 + i : 1, M.diff).respawn = 0;
    for (const b of G.bots.list) b.spawn(M.pickSpawn(b)); G.hud.reset(); G.hud.banner(M.cfg.name.toUpperCase(), M.cfg.brief, 'mode', 3.6); G.audio.say(M.cfg.name + '. ' + M.cfg.brief + '.', 'start', 0); G.audio.music(true, 1);
  };
  const allySkill = () => M.diff;

  // Early waves are sloppy and slow to react; they sharpen until roughly wave fourteen.
  const waveSkill = () => { const k = Math.min(1, (M.wave - 1) / 13), d = M.diff; return { ...d, react: d.react * G.lerp(1.8, 0.9, k), err: d.err * G.lerp(1.9, 0.95, k), dmg: d.dmg, nade: d.nade * G.lerp(0.15, 1, k), head: d.head * G.lerp(0.2, 1, k), pause: d.pause * G.lerp(1.7, 0.95, k), wdmg: G.lerp(0.55, 1, k) }; };
  const waveSpawn = () => { const n = M.wave, b = G.bots.add(1, waveSkill()), heavy = M.heavies > 0 && Math.random() < 0.35; if (heavy || (M.heavies > 0 && M.queue <= M.heavies)) { M.heavies--; b.maxHp = 320 + n * 12; b.forceGun = 'lmg'; b.name = 'HEAVY ' + b.name; } else if (n < 3) b.forceGun = Math.random() < 0.6 ? 'smg' : 'ar'; b.spawn(M.pickSpawn(b)); M.queue--; };
  const updateWaves = (dt) => {
    const alive = G.bots.list.filter((b) => b.team === 1).length;
    if (M.gap > 0) { const g = M.gap; M.gap -= dt; if (Math.ceil(g) !== Math.ceil(M.gap) && M.gap < 3 && M.gap > 0) G.audio.play('beep', { vol: 0.3 }); if (M.gap <= 0) { M.wave++; M.queue = Math.round(3 + M.wave * 2); M.heavies = M.wave >= 3 ? Math.floor(M.wave / 3) : 0; M.spawnT = 0; G.hud.banner('WAVE ' + M.wave, M.heavies ? 'Heavy infantry spotted' : M.queue + ' hostiles inbound', 'bad'); G.audio.say('Wave ' + M.wave + '. Hostiles inbound.', 'wave', 0); G.audio.play('warn', { vol: 0.5 }); G.career.bestWave = Math.max(G.career.bestWave || 0, M.wave); } return; }
    if (M.queue > 0) { M.spawnT -= dt; if (M.spawnT <= 0 && alive < Math.min(3 + M.wave, 11)) { waveSpawn(); M.spawnT = G.rand(0.6, 2.2); } } else if (alive === 0 && M.wave > 0) { M.gap = 9; const P = G.player; M.give(150 + M.wave * 50, 'WAVE ' + M.wave + ' CLEARED', true); G.hud.banner('WAVE CLEARED', 'Ammo and equipment restocked', 'good'); G.audio.sting && G.audio.play('capture', { vol: 0.6 }); if (P.alive) { P.slots.forEach((s) => { s.res = s.w.reserve; }); P.lethal = P.tactical = 2; G.hud.ammo(); G.hud.loadout(); } if (M.wave % 5 === 0) { M.lives++; G.hud.banner('EXTRA LIFE', 'Lives: ' + M.lives, 'good'); } }
  };
  const updateDom = (dt) => {
    for (const f of M.flags) {
      const a = M.near(f, 0, f.r), b = M.near(f, 1, f.r); f.contest = a > 0 && b > 0; const t = a > b ? 0 : b > a ? 1 : -1, P = G.player, me = P.alive && Math.abs(P.y) < 2.4 && Math.hypot(P.x - f.x, P.z - f.z) < f.r; f.me = me;
      if (!f.contest && t >= 0 && t !== f.owner) { if (f.by !== t && f.prog > 0) f.prog = Math.max(0, f.prog - dt * 0.4); else { if (f.prog === 0 && f.owner === 0 && t === 1 && G.time - (f.warn || -99) > 12) { f.warn = G.time; G.hud.banner('LOSING ' + f.id, '', 'bad', 1.6); G.audio.say('We are losing ' + f.id + '.', 'lose' + f.id, 10); } f.by = t; const n = Math.min(3, t === 0 ? a : b); f.prog += dt * (0.075 + n * 0.055); if (me && t === 0) { const q = Math.floor(f.prog * 8); if (q !== f.tick) { f.tick = q; G.audio.play('beep2', { vol: 0.18, rate: 0.9 + f.prog * 0.5 }); } } } if (f.prog >= 1) { const was = f.owner; f.owner = t; f.prog = 0; f.by = -1; G.zones && G.zones.color(f); if (t === 0) { G.audio.play('capture', { vol: 0.6 }); if (me) { M.give(was === 1 ? 200 : 150, 'CAPTURED ' + f.id, true); M.stats.caps++; } G.hud.banner('SECURED ' + f.id, '', 'good', 1.8); G.audio.say('We have taken ' + f.id + '.', 'cap' + f.id, 4); } else { G.audio.play('lost', { vol: 0.55 }); G.hud.banner('LOST ' + f.id, '', 'bad', 1.8); G.audio.say('Enemy has taken ' + f.id + '.', 'lost' + f.id, 4); } for (const k of G.actors) if (!k.isPlayer && k.alive && k.team === t && Math.hypot(k.x - f.x, k.z - f.z) < f.r) k.score += 150; } } else if (t < 0 && !f.contest || t === f.owner) f.prog = Math.max(0, f.prog - dt * 0.25);
    }
    M.domT += dt; if (M.domT >= 3) { M.domT -= 3; for (const f of M.flags) if (f.owner >= 0) M.teamScore[f.owner]++; M.check(); }
  };
  M.check = () => {
    if (M.over) return; const P = G.player, c = M.cfg; if (c.wave) { if (M.lives <= 0 && !P.alive) M.end('lose'); return; }
    if (c.ffa) { const top = [...G.actors].sort((a, b) => b.kills - a.kills)[0]; if (top && top.kills >= c.limit) M.end(top === P ? 'win' : 'lose'); return; }
    const [a, b] = M.teamScore; if (a >= c.limit || b >= c.limit) { M.end(a > b ? 'win' : a < b ? 'lose' : 'draw'); return; } const lead = Math.sign(a - b); if (lead && lead !== M.lead && a + b > 5) { M.lead = lead; G.audio.say(lead > 0 ? 'We have taken the lead.' : 'We have lost the lead.', 'lead', 14); } const near = c.limit * 0.9; if (lastWarn < 1 && Math.max(a, b) >= near) { lastWarn = 1; G.audio.say(a > b ? 'Victory is close. Finish this.' : 'We are about to lose this. Push!', 'near', 0); G.audio.music(true, 2); }
  };
  M.end = (res) => {
    if (M.over) return; M.over = true; M.result = res; M.endT = 0; const P = G.player, S = M.stats, k = M.cfg; if (k.wave) res = M.result = 'over'; const bonus = res === 'win' ? WIN_XP : k.wave ? M.wave * 150 : 400; S.bonus = bonus; S.before = G.career.xp; G.career.xp += S.xp + bonus; G.career.matches++; if (res === 'win') G.career.wins++; G.save(); G.audio.music(false); G.audio.sting(res === 'win'); G.audio.say(res === 'win' ? 'Mission success. Outstanding work.' : k.wave ? 'Your position has been overrun.' : res === 'draw' ? 'Match drawn.' : 'Mission failed. We will get them next time.', 'end', 0); G.hud.banner(res === 'win' ? 'VICTORY' : res === 'draw' ? 'DRAW' : k.wave ? 'OVERRUN' : 'DEFEAT', k.wave ? 'You reached wave ' + M.wave : k.ffa ? '' : M.teamScore.join(' – '), res === 'win' ? 'win' : 'lose', 5); G.emit('matchover', res);
  };
  M.update = (dt) => {
    if (M.over) { M.endT += dt; return; } const P = G.player; if (M.frozen) { const a = M.intro; M.intro -= dt; if (Math.ceil(a) !== Math.ceil(M.intro) && M.intro > 0) { G.audio.play('beep', { vol: 0.35 }); } if (M.intro <= 0) { M.frozen = false; G.audio.play('beep2', { vol: 0.45 }); G.audio.music(true, 0); if (M.cfg.wave) M.gap = 4; } return; }
    if (M.cfg.time) { const c = M.clock; M.clock = Math.max(0, M.clock - dt); if (c > 60 && M.clock <= 60) { G.audio.say('One minute remaining.', '60', 0); G.audio.music(true, 2); } if (M.clock < 10 && Math.ceil(c) !== Math.ceil(M.clock)) G.audio.play('beep', { vol: 0.4 }); if (M.clock <= 0) { if (M.cfg.ffa) { const top = [...G.actors].sort((a, b) => b.kills - a.kills)[0]; M.end(top === P ? 'win' : 'lose'); } else M.end(M.teamScore[0] > M.teamScore[1] ? 'win' : M.teamScore[0] < M.teamScore[1] ? 'lose' : 'draw'); return; } }
    if (M.cfg.id === 'dom') updateDom(dt); if (M.cfg.wave) updateWaves(dt);
    if (!P.alive && G.time > P.respawnAt) { P.spawn(M.pickSpawn(P)); P.fade = 1; G.hud.alive(); }
  };
  M.ranking = () => G.actors.filter((a) => !a.spec).sort((a, b) => (M.cfg.last ? b.alive - a.alive : 0) || b.kills - a.kills || b.score - a.score);
})();
