// last-stop-view.js - the Zombies mode ("Last Stop") as seen on this screen: doors, window boards, guns on the walls, the power
// lever, prompts with prices, perks, the blackout with its flashlight, and the look of upgraded guns.
// It decides nothing. What happens is decided in last-stop.js by the server (or right here in single-player).
(function () {
  const G = globalThis.G, T = globalThis.THREE, L = G.LAST_STOP, S = (G.stop = {}), U = G.uniforms, rnd = G.rand, TAU = Math.PI * 2, clamp = G.clamp;
  const LOOK = L.LOOKS, B = L.WINDOWS;
  const box = (w, h, d, x, y, z, c, o = {}) => { const g = new T.BoxGeometry(w, h, d); if (o.rx) g.rotateX(o.rx); if (o.rz) g.rotateZ(o.rz); if (o.ry) g.rotateY(o.ry); g.translate(x, y, z); return G.paintGeo(g, c, o.uv || 2); };

  /* ================= upgraded guns ================= */
  // The same gun in dark violet steel, with light running through it.
  const VEINS = { key: 'overhaul', patch: (fs) => fs.replace('#include <emissivemap_fragment>', `{ vec2 q = vMapUv*.9; float t = uTime*.05, a = texture2D(tNoise, q*.55+vec2(t,-t*.6)).r, b = texture2D(tNoise, q*1.3-vec2(t*.7,t)).g, v = 1.-abs(a*.65+b*.35-.5)*2.; totalEmissiveRadiance += vec3(.62,.16,1.)*(pow(v,26.)*2.4 + pow(v,7.)*.16)*(.75+.25*sin(uTime*2.6+a*14.)); }`) };
  const steel = (id) => { const kit = G.gunModel(id).kit, m = kit ? G.gunMat(id, VEINS) : G.makeMat('dyn', 'gun', { metal: 0.85, rough: 0.42, bump: 0.35, ...VEINS }); if (kit) m.color.setRGB(1.05, 0.72, 1.75); else m.color.setRGB(0.62, 0.42, 1.05); return m; }, shared = {};
  G.upgradedRig = (id) => { const r = G.viewRig(id), plain = r.mats[0], m = steel(id); r.mats[0] = m; r.root.traverse((o) => { if (o.material === plain) o.material = m; }); return r; };
  G.upgradedGun = (id) => G.worldGun(id, (shared[id] = shared[id] || steel(id)));

  /* ================= what stands in the map ================= */
  let built = null;
  const plate = (lines, w, h, color) => { // a small painted price plate that can be read in the dark
    const c = document.createElement('canvas'), H = Math.round((512 * h) / w); c.width = 512; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#14181a'; g.fillRect(0, 0, 512, H); g.strokeStyle = color; g.lineWidth = 9; g.strokeRect(9, 9, 494, H - 18); g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach(([t, size, k], i) => { g.font = `800 ${Math.round(H * size)}px "Barlow Condensed",sans-serif`; g.fillStyle = i ? '#f0ead8' : color; g.fillText(t, 256, H * k, 470); }); /* size and place are parts of the plate's height */ const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, color: new T.Color(0.34, 0.34, 0.34) }));
  };
  const place = (m, x, y, z, ry) => { m.position.set(x, y, z); m.rotation.y = ry; return m; };
  const build = (W) => {
    const root = new T.Group(), map = W.map, lit = [], doors = {}, guns = {}; W.root.add(root); const shine = (mat, x, y, z) => { lit.push([mat, x, y, z]); return mat; };

    for (const u of map.use) if (u.t === 'door') {
      const g = place(new T.Group(), u.x, u.y, u.z, u.axis === 'z' ? Math.PI / 2 : 0), gate = u.h > 2.6, half = u.w / 2, leaves = [], mat = shine(G.makeMat('dyn', 'metal', { metal: 0.45, rough: 0.7, bump: 0.5 }), u.x, u.y + 1.4, u.z), wire = gate && shine(G.makeMat('dyn', 'fence', { alphaTest: 0.35, side: T.DoubleSide, metal: 0.4, rough: 0.5 }), u.x, u.y + 1.4, u.z);
      for (const s of [-1, 1]) { // two leaves, each turning around its outer edge
        const p = new T.Group(), a = [], w = half - 0.03, at = (x) => -s * x, h = u.h - 0.06; p.position.set(s * half, 0.03, 0); // x runs from the hinge to the middle
        if (gate) { for (const x of [0.05, w - 0.05]) a.push(box(0.09, h, 0.09, at(x), h / 2, 0, 0x7c8285)); for (const y of [0.06, h / 2, h - 0.05]) a.push(box(w, 0.08, 0.08, at(w / 2), y, 0, 0x7c8285)); for (const k of [-1, 1]) a.push(box(0.05, Math.hypot(w, h / 2) - 0.16, 0.05, at(w / 2), h / 2 + (k * h) / 4, 0, 0x656b6e, { rz: Math.atan2(w, h / 2) * k * s })); const f = new T.PlaneGeometry(w - 0.1, h - 0.1), uv = f.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * w * 1.25, uv.getY(i) * h * 1.25); f.translate(at(w / 2), h / 2, 0); const m = new T.Mesh(G.paintGeo(f, 0xb8bcbe), wire); f.attributes.uv && (m.castShadow = true); p.add(m); }
        else { const c = u.id === 'garage' ? 0x4b6a78 : 0x7d3a34; a.push(box(w, h, 0.07, at(w / 2), h / 2, 0, c)); for (const z of [-0.045, 0.045]) { a.push(box(w - 0.24, 0.7, 0.03, at(w / 2), 0.55, z, c)); a.push(box(w - 0.24, 0.75, 0.03, at(w / 2), 1.72, z, c)); a.push(box(0.05, 0.4, 0.07, at(w - 0.12), 1.1, z * 1.5, 0xb7bcc0)); a.push(box(w - 0.06, 0.16, 0.02, at(w / 2), 0.12, z, 0x8f9598)); } }
        const m = new T.Mesh(T.mergeGeometries(a), mat); m.castShadow = m.receiveShadow = true; p.add(m); g.add(p); leaves.push([p, s]);
      }
      const bar = new T.Group(), wood = shine(G.makeMat('dyn', gate ? 'metal' : 'wood', { rough: 0.9 }), u.x, u.y + 1.4, u.z), bits = []; // what keeps it shut: two planks across a door, a chain on a gate
      if (gate) for (let i = 0; i < 9; i++) for (const z of [-0.09, 0.09]) bits.push(box(0.055, 0.085, 0.035, -0.18 + i * 0.045, 1.35 + Math.sin(i * 0.8) * 0.02, z, 0xa9afb2, { rz: i & 1 ? 0.8 : -0.8 })); else for (const z of [-0.09, 0.09]) for (const [y, r] of [[0.95, 0.09], [1.62, -0.12]]) bits.push(box(u.w - 0.1, 0.17, 0.045, 0, y, z, 0x8a6a48, { rz: r }));
      bar.add(new T.Mesh(T.mergeGeometries(bits), wood)); g.add(bar); for (const s of [-1, 1]) { const q = plate([[String(u.price), 0.62, 0.38], [('TO ' + u.name).toUpperCase(), 0.27, 0.79]], gate ? 0.9 : 0.72, gate ? 0.6 : 0.48, '#ffc24a'); q.position.set(0, gate ? 2.0 : 1.98, s * 0.125); if (s < 0) q.rotation.y = Math.PI; bar.add(q); } root.add(g);
      const x = u.axis === 'x', col = W.world.add({ x: u.x, y: u.y, z: u.z, w: x ? u.w : u.thick, h: u.h, d: x ? u.thick : u.w, mat: 'metal' }); col.door = true; doors[u.id] = { u, leaves, bar, col, k: 0, open: false };
    } else if (u.t === 'gun') {
      const w = G.WEAPONS[u.id], gm = G.gunMat(u.id), m = G.worldGun(u.id, gm), q = plate([[w.name, 0.4, 0.31], [L.PRICES.GUNS[u.id] + '  ·  AMMO ' + L.PRICES.GUNS[u.id] * L.PRICES.AMMO, 0.36, 0.7]], 0.95, 0.3, '#8fd6ff'), ry = Math.atan2(u.nx, u.nz); m.position.set(u.x + u.nx * 0.1, u.y + 0.06, u.z + u.nz * 0.1); m.rotation.y = ry + Math.PI / 2; gm.envMapIntensity = 1.15; /* lit by the lamp over the board */ root.add(m, place(q, u.x + u.nx * 0.05, u.y - 0.52, u.z + u.nz * 0.05, ry)); guns[u.id] = m;
    } else if (u.t === 'perk') { const P = L.PERKS[u.id], ry = Math.atan2(u.nx, u.nz); root.add(place(plate([[P.text.toUpperCase(), 0.27, 0.27], [String(L.PRICES.PERK), 0.48, 0.67]], 0.72, 0.3, u.id === 'reload' ? '#5fdcff' : '#ff7a70'), u.x + u.nx * 0.03, 1.08, u.z + u.nz * 0.03, ry)); }
    else if (u.t === 'upgrade') { const ry = Math.atan2(u.nx, u.nz); root.add(place(plate([['UPGRADE THE GUN IN HAND', 0.25, 0.27], [String(L.PRICES.UPGRADE), 0.48, 0.67]], 0.9, 0.34, '#c79bff'), u.x, u.y - 0.5, u.z + 0.02, ry)); }

    // the power lever: up is off, down is on
    const pu = map.use.find((u) => u.t === 'power'), lever = new T.Group(), hm = shine(G.makeMat('dyn', 'metal', { metal: 0.5, rough: 0.5 }), pu.x - 0.4, pu.y, pu.z); { const a = [box(0.05, 0.62, 0.07, -0.02, 0.31, -0.2, 0xb8bcbe), box(0.05, 0.62, 0.07, -0.02, 0.31, 0.2, 0xb8bcbe), box(0.09, 0.09, 0.62, -0.03, 0.62, 0, 0xc4302a)]; const m = new T.Mesh(T.mergeGeometries(a), hm); m.castShadow = true; lever.add(m); } lever.position.set(pu.x - 0.03, pu.y - 0.1, pu.z); root.add(lever);
    const lamp = new T.Mesh(new T.BoxGeometry(0.05, 0.12, 0.12), new T.MeshBasicMaterial({ color: 0xff2a1a })); lamp.position.set(pu.x - 0.02, pu.y + 0.62, pu.z - 0.32); root.add(lamp);
    { const q = plate([['PULL FOR POWER', 0.6, 0.53]], 0.72, 0.16, '#ffd23f'); root.add(place(q, pu.x - 0.03, pu.y - 0.52, pu.z, -Math.PI / 2)); }

    // boards on the windows, nailed on from the inside
    const wins = map.windows, n = wins.length * B.BOARDS, wm = G.makeMat('dyn', 'wood', { rough: 0.95, bump: 1.2 }), geo = G.paintGeo(new T.BoxGeometry(1, 1, 1), 0xffffff), im = new T.InstancedMesh(geo, wm, n), R = G.rng(77), planks = []; { const uv = geo.attributes.uv, flip = (i) => uv.setXY(i, uv.getY(i) * 0.16, uv.getX(i) * 1.1); for (let i = 0; i < uv.count; i++) flip(i); }
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; root.add(im);
    wins.forEach((w, i) => { const m = (w.s0 + w.s1) / 2, z = -w.out * 0.205, X = w.axis === 'x', step = (w.head - w.sill) / B.BOARDS; for (let k = 0; k < B.BOARDS; k++) planks.push({ i, k, x: X ? m : w.at + z, y: w.sill + step * (k + 0.5), z: X ? w.at + z : m, ry: X ? 0 : Math.PI / 2, rz: R.range(-0.09, 0.09), w: w.s1 - w.s0 + R.range(0.16, 0.34), h: step * R.range(0.62, 0.8), out: w.out, axis: w.axis, tone: R.range(0.75, 1.1), on: true, t: 9, mode: 0 }); });
    built = { W, root, lit, doors, guns, lever, lamp, planks, im, lightT: 0, moving: new Set(planks) }; tone(); return built;
  };
  const tone = () => { // things that stand still take the light of the place they stand in, whenever it changes
    const b = built, c = new T.Color(); for (const [m, x, y, z] of b.lit) m.envMapIntensity = G.ambientAt(x, y, z, b.W) * 1.7 + 0.12; b.planks.forEach((p, i) => { const a = (G.ambientAt(p.x - (p.axis === 'x' ? 0 : p.out * 0.4), p.y, p.z - (p.axis === 'x' ? p.out * 0.4 : 0), b.W) * 1.7 + 0.12) * p.tone; b.im.setColorAt(i, c.setRGB(1.5 * a, 1.12 * a, 0.78 * a)); }); b.im.instanceColor.needsUpdate = true;
  };
  const o3 = new T.Object3D(), poseWood = (dt) => { // boards are pulled off and drop inside, or are held up and hammered on
    const b = built; if (!b.moving.size) return; for (const p of b.moving) {
      p.t += dt; const t = p.t, X = p.axis === 'x', inX = X ? 0 : -p.out, inZ = X ? -p.out : 0; o3.position.set(p.x, p.y, p.z); o3.rotation.set(0, p.ry, p.rz, 'YXZ'); o3.scale.set(p.w, p.h, 0.045); let done = true;
      if (!p.on) { const f = Math.max(-p.y + 0.06, -4.9 * t * t + 0.7 * t), g = f > -p.y + 0.07 ? 1 : 0; if (t < 2.6) { done = false; const q = Math.min(t, 0.62); o3.position.set(p.x + inX * q * 1.4, p.y + f, p.z + inZ * q * 1.4); o3.rotation.set(Math.min(1.57, t * 3), p.ry + q * p.rz * 6, p.rz + q * 0.8, 'YXZ'); if (t > 2) o3.scale.multiplyScalar(Math.max(0, (2.6 - t) / 0.6)); if (!g && !p.fell) { p.fell = true; G.audio.play('step_wood', { x: p.x, y: 0.1, z: p.z, vol: 0.7, rate: 0.7, max: 24 }); } } else o3.scale.set(0, 0, 0); }
      else if (p.mode === 1 && t < 0.3) { done = false; const k = 1 - G.smooth(0, 0.24, t); o3.position.x += inX * k * 0.5; o3.position.z += inZ * k * 0.5; o3.position.y -= k * 0.35; o3.rotation.z += k * 0.6; }
      o3.updateMatrix(); b.im.setMatrixAt(b.planks.indexOf(p), o3.matrix); if (done) b.moving.delete(p);
    } b.im.instanceMatrix.needsUpdate = true;
  };
  const setWood = (i, n, show) => { for (const p of built.planks) if (p.i === i && p.on !== p.k < n) { p.on = p.k < n; p.t = show ? 0 : 9; p.mode = 1; p.fell = !show; built.moving.add(p); if (show) { const a = p.x, y = p.y, z = p.z; G.audio.play(p.on ? 'lshammer' : 'lscrack', { x: a, y, z, vol: p.on ? 0.9 : 1.1, ref: 4, max: 45 }); G.fx.dust(a, y - 0.1, z, p.on ? 2 : 4, 0.5); } } S.wood[i] = n; };
  const setDoor = (id, on, show) => { const d = built.doors[id]; if (!d) return; d.open = on; d.col.on = !on; if (!show) d.k = on ? 1 : 0; pose(d); if (on) S.open.add(id); };
  const pose = (d) => { const k = d.k * d.k * (3 - 2 * d.k); for (const [p, s] of d.leaves) p.rotation.y = s * 1.78 * k; d.bar.visible = d.k < 0.02 && !d.open; };

  /* ================= state ================= */
  S.ready = false; const fresh = () => Object.assign(S, { on: false, open: new Set(), mains: false, wood: [], darkTill: 0, cash: 0, perks: {}, planks: 0, near: null, win: -1, hold: 0, asked: 0, torch: false, light: 0, msg: null }); fresh();
  // How bright the powered lamps should be right now.
  const glowNow = () => (S.dark ? LOOK.LIGHT_BLACKOUT : S.mains ? 1 : LOOK.LIGHT_NO_POWER);
  Object.defineProperty(S, 'dark', { get: () => S.on && G.net.at < S.darkTill });
  // Before the first game: make the map ready while a message is on screen.
  S.prepare = async () => { await new Promise((r) => setTimeout(r, 40)); /* let the note show first */ const W = await G.loadLevel('stop'); if (!built) { build(W); const V = G.view, was = G.level.id, v = W.root.visible; for (const id of ['pistol']) G.player.rig(id, true); for (const id in L.PERKS) for (const k of ['map', 'normalMap', 'roughnessMap']) { const t = G.player.sipper.soda(id).mat[k]; if (t) V.r.initTexture(t); } G.useLevel('stop'); V.cam.position.set(0, 1.6, 15); V.cam.rotation.set(0, 0, 0); V.cam.updateMatrixWorld(); G.weather.ready(); V.r.compile(V.scene, V.cam); V.r.compile(V.vscene, V.vcam); V.render(); G.useLevel(was); W.root.visible = v; } S.ready = true; return W; };
  S.begin = (h, me) => { fresh(); if (!built) build(G.level); Object.assign(S, { on: true, mains: !!h.mains, wood: h.wood.slice(), darkTill: h.dark ? G.net.at + h.dark : 0, cash: me.cash || 0 }); for (const k of me.perks || []) S.perks[k] = true; h.wood.forEach((n, i) => setWood(i, n)); for (const id in built.doors) setDoor(id, h.open.includes(id)); S.light = glowNow(); G.level.setMains(S.light); built.lever.rotation.z = lever(); built.lamp.material.color.set(S.mains ? 0x35ff6a : 0xff2a1a); tone(); G.player.maxHp = me.maxHp || L.TEAM.HEALTH; S.pending = h.drinks || []; };
  // Back in the match: whoever was in the middle of a can goes on drinking.
  S.resume = () => { for (const [id, p, l] of S.pending || []) if (l > 0.05) S.take.drink({ id, p, l }); S.pending = null; };
  S.end = () => { cans.splice(0).forEach(sweep); S.on = false; U.uTorch.value = 0; };
  const lever = () => (S.mains ? 2.5 : 0.25);

  /* ================= messages ================= */
  const say = (t, key) => G.audio.say(t, key, 0), who = (id) => { const p = id === G.net.me ? G.player : G.net.byId.get(id); return p && p !== G.player ? p.name : ''; }, useOf = (id) => built.W.map.use.find((u) => u.id === id);
  S.take = {
    wood: (m) => { setWood(m.i, m.n, true); if (m.id === G.net.me) S.planks++; },
    door: (m) => { const u = useOf(m.id), by = who(m.by); setDoor(m.id, true, true); G.audio.play(u.h > 2.6 ? 'lsgate' : 'lsdoor', { x: u.x, y: 1.4, z: u.z, vol: 1.2, ref: 7, wet: 0.3, max: 90 }); G.hud.banner(u.name.toUpperCase() + ' OPEN', by ? 'Paid for by ' + by : '', 'good', 2); say(u.name + ' is open.', 'door' + m.id); },
    mains: (m) => { S.mains = true; S.flick = 2.2; const u = useOf('power'), by = who(m.by); built.lamp.material.color.set(0x35ff6a); G.audio.play('lslever', { x: u.x, y: u.y, z: u.z, vol: 1, ref: 6, max: 60 }); G.audio.play('lspower', { vol: 0.75, delay: 0.25 }); G.hud.banner('POWER ON', by ? by + ' pulled the lever' : 'Perks and the upgrade machine work now', 'good', 2.6); say('The power is on.', 'mains'); },
    dark: (m) => { if (m.on) { S.darkTill = G.net.at + m.l; S.flick = 1.1; G.audio.play('lsdown', { vol: 1.1 }); setTimeout(() => { if (S.dark) { G.hud.banner('BLACKOUT', 'Kills are worth double. They are faster in the dark', 'bad', 3.2); say('Blackout. Watch the dark.', 'dark'); } }, 3200); } else { S.darkTill = 0; S.flick = 1.6; G.audio.play('lspower', { vol: 0.6 }); G.hud.banner('LIGHTS ARE BACK', '', 'good', 2); } },
    bought: (m) => { const u = useOf(m.id); if (m.price) G.hud.spent(m.price); if (m.what === 'gun' || m.what === 'ammo' || m.what === 'perk') G.audio.play('lsbuy', { vol: 0.7 }); if (m.what === 'upgrade') { G.audio.play('lsupgrade', { vol: 1 }); G.player.shake(0.5); const p = u; for (let i = 0; i < 26; i++) { const a = rnd(TAU); G.fx.glow.emit({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * rnd(0.5, 2.4), vy: rnd(0.6, 3), vz: Math.sin(a) * rnd(0.5, 2.4), life: rnd(0.4, 0.9), size: 0.08, size1: 0.01, cell: 8, r: 2.4, g: 0.6, b: 5, drag: 1.6 }); } } },
    // Someone took a can from a perk machine and drinks it. l: how long that takes. The perk itself comes with 'perks', once the can is empty
    drink: (m) => { if (m.id === G.net.me) { if (G.player.alive) G.player.startDrink(m.p, m.l); return; } const s = G.net.byId.get(m.id); if (s && s.model && s.alive) s.model.drink(m.p, m.l); },
    refund: (m) => { G.hud.refund(m.n); }, // died before the can was empty
    no: (m) => { const t = { points: 'NOT ENOUGH POINTS', power: 'NO POWER', have: 'ALREADY YOURS', full: 'AMMO FULL', done: 'ALREADY UPGRADED', gone: '' }[m.why]; G.audio.play('lsno', { vol: 0.6 }); if (t) S.msg = { t, till: G.time + 1.4 }; },
    perks: (m) => { const had = S.perks; S.perks = {}; for (const k of m.p) S.perks[k] = true; const P = G.player; P.maxHp = L.TEAM.HEALTH * (S.perks.health ? L.PERKS.health.health : 1); if (S.perks.health && !had.health) P.hp = P.maxHp; else P.hp = Math.min(P.hp, P.maxHp); for (const k of m.p) if (!had[k]) { G.audio.play('lsperk', { vol: 0.8 }); G.hud.medal(L.PERKS[k].name, L.PERKS[k].text); } },
  };
  S.switchTime = () => (S.on && S.perks.reload && L.PERKS.reload.noSwitchDelay ? 0 : G.NET.GUN_SWITCH_TIME);
  S.reloadTime = () => (S.on && S.perks.reload ? L.PERKS.reload.reloadTime : 1);

  /* ================= using things ================= */
  const key = () => `<kbd>${G.input.touch && G.input.touch.on ? 'Use' : 'F'}</kbd>`, num = (n) => n.toLocaleString('en-US');
  const find = (P) => { // the thing in reach that is most in view
    let best = null, bs = -1e9; const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw); for (const u of G.level.map.use) { const dx = u.x - P.x, dz = u.z - P.z, d = Math.hypot(dx, dz); if (!G.stopReach(P, u, 0)) continue; const see = (dx * fx + dz * fz) / (d || 1); if (d > 0.9 && see < 0.25) continue; const o = G.stopOffer(u, { slots: P.slots, perks: S.perks }, { open: S.open, power: S.mains }, P.slots[P.chosen]); if (!o) continue; const s = see * 1.5 - d * 0.4; if (s > bs) { bs = s; best = { u, o }; } } return best;
  };
  const text = (P, { u, o }) => {
    const poor = !o.no && S.cash < o.price, w = u.t === 'gun' && G.WEAPONS[u.id], cost = o.price ? `<b class="cost">${num(o.price)}</b>` : '<b class="cost">Free</b>', ask = (t) => `<span class="buy${poor ? ' poor' : ''}">${poor ? '' : key() + ' '}${t} ${cost}${poor ? `<small>Not enough points. You have ${num(S.cash)}</small>` : ''}</span>`, note = (t) => `<span class="buy off">${t}</span>`;
    if (o.what === 'door') return ask(`Open to <b>${u.name}</b>`); if (o.what === 'power') return ask('Turn on the <b>power</b>'); if (o.no === 'full') return note(`<b>${w.name}</b>: ammo is full`); if (o.what === 'gun') return ask(`Buy <b>${w.name}</b>`); if (o.what === 'ammo') return ask(`Ammo for <b>${w.name}</b>`);
    if (o.no === 'power') return note(`<b>${u.t === 'perk' ? L.PERKS[u.id].name : 'UPGRADE MACHINE'}</b> needs power. Find the switch in the Radio Yard`); if (o.what === 'perk') return o.no ? note(`You have <b>${L.PERKS[u.id].name}</b>`) : ask(`<b>${L.PERKS[u.id].name}</b>: ${L.PERKS[u.id].text.toLowerCase()}`); return o.no ? note(`<b>${P.slots[P.chosen].w.name}</b> is upgraded`) : ask(`Upgrade <b>${P.slots[P.chosen].w.name}</b>: double damage, bigger magazine`);
  };
  S.prompt = () => {
    const P = G.player; if (S.msg && G.time < S.msg.till) return `<span class="buy poor"><b>${S.msg.t}</b></span>`; if (S.near) return text(P, S.near); if (S.win < 0) return '';
    const left = Math.max(0, L.POINTS.BOARDS_MOST_A_ROUND - S.planks * L.POINTS.BOARD); return `<span class="buy">${S.hold > 0 ? `<i class="bar" style="--v:${Math.min(1, S.hold / B.REPAIR_EVERY).toFixed(2)}"></i>` : ''}Hold ${key()} Repair window <b class="cost">${left ? '+' + L.POINTS.BOARD : 'no more points this round'}</b></span>`;
  };
  S.interact = () => { if (!S.near) return S.win >= 0; const { u, o } = S.near, t = performance.now(), P = G.player; if (t - S.asked < 300 || (u.t === 'perk' && (P.meleeT > 0 || P.throwT > 0 || P.mantle))) return true; S.asked = t; if (!o.no && S.cash < o.price) { S.take.no({ why: 'points' }); return true; } G.net.use(u.id); return true; };

  /* ================= empty cans ================= */
  // They fly from the hand, bounce, lie about for a while and are gone. Only for looking at, so every screen works out its own.
  const cans = [], LIES = 14, LYING = 0.033, qa = new T.Quaternion(), qb = new T.Quaternion(), V3 = (x, y, z) => new T.Vector3(x, y, z), va = V3(0, 0, 0), UPW = V3(0, 1, 0);
  S.litter = (perk, at, q, vx, vy, vz) => {
    const g = G.canModel(perk); g.open(1, 1); g.position.set(at.x, at.y, at.z); g.quaternion.copy(q); g.traverse((o) => { o.castShadow = o.receiveShadow = true; }); G.view.scene.add(g); const n = { x: at.x, y: at.y, z: at.z, vx, vy, vz, acc: 0, t: 0, g, spin: V3(rnd(-1, 1), rnd(-0.4, 0.4), rnd(-1, 1)).normalize(), w: rnd(9, 14), flat: 0 };
    g.mat.envMapIntensity = G.ambientAt(n.x, n.y, n.z) * 1.5 + 0.22; cans.push(n); if (cans.length > 12) sweep(cans.shift());
  };
  const sweep = (n) => { G.view.scene.remove(n.g); n.g.mat.dispose(); };
  const roll = (dt) => {
    for (let i = cans.length - 1; i >= 0; i--) {
      const n = cans[i], W = G.level.world; n.t += dt; if (n.t > LIES || n.y < -9) { cans.splice(i, 1); sweep(n); continue; }
      if (!n.rest) for (n.acc += dt; n.acc >= 1 / 60 && !n.rest; n.acc -= 1 / 60) G.nadeStep(W, n, 1 / 60, () => { n.vx *= -0.3; n.vz *= -0.3; }, (hit) => { n.w *= 0.55; n.flat = Math.max(n.flat, 0.35); G.audio.play('canHit', { x: n.x, y: n.y, z: n.z, vol: Math.min(0.55, 0.14 * hit), ref: 2, max: 30 }); });
      if (n.rest && n.flat >= 1 && n.t < LIES - 0.5) continue; if (n.flat < 1) n.g.quaternion.premultiply(qa.setFromAxisAngle(n.spin, n.w * dt * (1 - n.flat))); if (n.flat > 0) { // tips over onto its side
        n.flat = Math.min(1, n.flat + dt * (n.rest ? 5 : 0.8)); va.copy(UPW).applyQuaternion(n.g.quaternion); qb.setFromUnitVectors(va, V3(va.x, 0, va.z + 1e-4).normalize()); n.g.quaternion.premultiply(qa.identity().slerp(qb, n.flat >= 1 ? 1 : Math.min(1, dt * 14 * n.flat))); }
      n.g.position.set(n.x, n.y - (0.05 - LYING) * n.flat, n.z); if (n.t > LIES - 0.5) n.g.scale.setScalar(Math.max(0.01, (LIES - n.t) / 0.5));
    }
  };

  /* ================= every frame ================= */
  S.update = (dt) => {
    if (!S.on) return; const P = G.player, I = G.input, b = built; poseWood(dt); roll(dt); for (const id in b.doors) { const d = b.doors[id]; if (d.open && d.k < 1) { d.k = Math.min(1, d.k + dt / 0.9); pose(d); } } b.lever.rotation.z = G.damp(b.lever.rotation.z, lever(), 7, dt);
    // lamps: fade to where they should be, stuttering on the way
    const want = glowNow(), was = S.light; S.flick = Math.max(0, (S.flick || 0) - dt); S.light = S.flick > 0 ? clamp(want * (Math.random() < 0.3 ? rnd(0.1, 0.6) : 1) + (S.dark && Math.random() < 0.25 * S.flick ? 0.7 : 0), 0, 1) : G.damp(S.light, want, 5, dt); if (Math.abs(S.light - want) < 0.004) S.light = want;
    S.buzz = (S.buzz || 0) - dt; if (S.buzz < -0.12) S.buzz = rnd(1.5, 7); const flick = S.buzz < 0 && Math.random() < 0.6 ? 0.35 : 1; if (S.light !== was || flick !== S.flicked) { S.flicked = flick; G.level.setMains(S.light, flick); } b.lightT -= dt; if (b.lightT <= 0 && S.light !== b.toned) { b.lightT = 0.25; b.toned = S.light; tone(); }
    if (I.pressed.has('KeyT') && P.alive) { S.torch = !S.torch; G.audio.play('dry', { vol: 0.4, rate: 1.4 }); } const beam = P.alive && (S.dark || S.torch) ? LOOK.FLASHLIGHT : 0; U.uTorch.value = Math.abs(U.uTorch.value - beam) < 0.01 ? beam : G.damp(U.uTorch.value, beam, 12, dt);
    // what is in reach, and holding the key to repair a window
    const free = P.alive && P.drinkT <= 0; S.near = free && !G.match.over ? find(P) : null; const w = free && !S.near && !G.match.over ? G.stopWindowNear(P, G.level.map.windows) : -1; S.win = w >= 0 && S.wood[w] < B.BOARDS && !P.dropNear ? w : -1; const down = I.keys.has('KeyF') || I.keys.has('KeyE');
    if (S.win >= 0 && down && P.meleeT <= 0 && P.throwT <= 0) { S.hold += dt; if (S.hold >= B.REPAIR_EVERY) { S.hold = 0.001; G.net.plank(S.win); } } else S.hold = 0;
  };

  /* ================= on the map in the corner ================= */
  S.marks = (g, tx, dpr) => { const dot = (x, z, c, t) => { const [a, b] = tx(x, z); g.fillStyle = c; g.beginPath(); g.arc(a, b, 5.5 * dpr, 0, 6.3); g.fill(); g.fillStyle = '#10181a'; g.font = `800 ${8.5 * dpr}px "Barlow Condensed",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, a, b + 0.4 * dpr); }; for (const u of G.level.map.use) { if (u.t === 'door') { if (S.open.has(u.id)) continue; const h = u.w / 2, [a, b] = tx(u.x - (u.axis === 'x' ? h : 0), u.z - (u.axis === 'x' ? 0 : h)), [c, d] = tx(u.x + (u.axis === 'x' ? h : 0), u.z + (u.axis === 'x' ? 0 : h)); g.strokeStyle = '#ffb02e'; g.lineWidth = 3.4 * dpr; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); } else if (u.t === 'power') { if (!S.mains) dot(u.x, u.z, '#ffd23f', 'P'); } else if (u.t === 'perk') dot(u.x, u.z, u.id === 'reload' ? '#5fdcff' : '#ff7a70', u.id === 'reload' ? 'Q' : 'H'); else if (u.t === 'upgrade') dot(u.x, u.z, '#c79bff', 'U'); else dot(u.x, u.z, '#d9e2df', 'G'); } };
  S.darkIcon = '<svg viewBox="0 0 24 24" style="fill:#ff7a4a"><path d="M12 2a7 7 0 0 1 4 12.700V18H8v-3.300A7 7 0 0 1 12 2zM8.500 19.500h7V21l-2 1.500h-3L8.500 21z"/></svg>';
  S.icons = () => (S.perks.reload ? `<div class="perk" style="--c:#5fdcff" title="${L.PERKS.reload.name}">${PIC.reload}</div>` : '') + (S.perks.health ? `<div class="perk" style="--c:#ff7a70" title="${L.PERKS.health.name}">${PIC.health}</div>` : '');
  const PIC = { reload: '<svg viewBox="0 0 24 24"><path d="M8 3h7v13l-2 5H6l2-5zM17 4l5 4-5 4V9.500h-1v-3h1z"/></svg>', health: '<svg viewBox="0 0 24 24"><path d="M12 21C5 15.500 2 12 2 8a5 5 0 0 1 10-1.500A5 5 0 0 1 22 8c0 4-3 7.500-10 13z"/></svg>' };

  /* ================= sounds, all computed ================= */
  G.audio.more.push((X, K) => {
    const mix = (len, f) => K.make(len, (d, n) => f(d, n, K.sr)), hit = (d, sr, t0, fs, dec, a, noise = 0) => { for (let i = Math.floor(t0 * sr), t; i < d.length; i++) { t = i / sr - t0; if (t > dec * 8) break; let v = 0; for (const f of fs) v += Math.sin(TAU * f * t) / fs.length; d[i] += (v + K.noise() * noise * Math.exp(-t / (dec * 0.4))) * Math.exp(-t / dec) * Math.min(1, t * 1500) * a; } };
    Object.assign(X, {
      lshammer: [0, 1].map((v) => mix(0.62, (d, n, sr) => { for (const [t, a] of [[0.02, 0.8], [0.24, 1]]) { hit(d, sr, t, [196 + v * 20, 311, 463], 0.045, a, 0.8); hit(d, sr, t, [2310, 3420], 0.02, a * 0.35); } })),
      lscrack: [0, 1, 2].map((v) => mix(0.8, (d, n, sr) => { let l = 0; for (let k = 0; k < 9; k++) hit(d, sr, 0.02 + Math.pow(k / 9, 1.4) * 0.3 + Math.random() * 0.02, [260 + v * 40 + Math.random() * 300, 620 + Math.random() * 500], 0.012 + Math.random() * 0.02, 0.9 - k * 0.07, 1.4); for (let i = 0; i < n; i++) { const t = i / sr; l += (K.noise() - l) * 0.22; d[i] += l * Math.exp(-t / 0.09) * 0.8; } })),
      lsdoor: mix(1.5, (d, n, sr) => { let ph = 0; hit(d, sr, 0, [140, 220, 390], 0.08, 1, 1); hit(d, sr, 0.09, [170, 300], 0.06, 0.7, 0.8); for (let i = 0; i < n; i++) { const t = i / sr, e = Math.exp(-Math.pow((t - 0.6) / 0.28, 2)); ph += (TAU * (310 + 90 * Math.sin(t * 7) + 160 * e)) / sr; d[i] += Math.sign(Math.sin(ph)) * Math.pow(Math.abs(Math.sin(ph)), 6) * e * 0.28 * (0.6 + 0.4 * Math.sin(t * 160)); } hit(d, sr, 1.0, [92, 140], 0.12, 0.9, 0.5); }),
      lsgate: mix(1.9, (d, n, sr) => { for (let k = 0; k < 16; k++) hit(d, sr, k * 0.035 + Math.random() * 0.03, [900 + Math.random() * 1600, 2100 + Math.random() * 1800], 0.03 + Math.random() * 0.04, 0.35 * Math.random() + 0.1); let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr, e = Math.exp(-Math.pow((t - 0.85) / 0.3, 2)); ph += (TAU * (520 + 180 * Math.sin(t * 5.2))) / sr; d[i] += Math.pow(Math.abs(Math.sin(ph)), 8) * Math.sign(Math.sin(ph)) * e * 0.3; } hit(d, sr, 1.3, [180, 410, 655, 1210], 0.22, 0.9, 0.4); }),
      lslever: mix(0.9, (d, n, sr) => { hit(d, sr, 0.03, [310, 820], 0.04, 0.7, 0.8); hit(d, sr, 0.22, [96, 151, 243], 0.13, 1.2, 1); hit(d, sr, 0.24, [1240, 2870], 0.05, 0.4); for (let i = 0; i < n; i++) { const t = i / sr - 0.25; if (t > 0 && t < 0.3 && Math.random() < 0.02) d[i] += K.noise() * 1.2; } }),
      lspower: mix(3.6, (d, n, sr) => { let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / sr, up = G.smooth(0, 1.6, t), e = Math.min(1, t * 3) * Math.exp(-Math.max(0, t - 2) / 0.5); a += (TAU * (30 + 30 * up)) / sr; b += (TAU * (60 + 180 * up)) / sr; d[i] = (Math.sin(a) * 0.8 + Math.sin(a * 2) * 0.5 + ((b / TAU) % 1 - 0.5) * 0.18 * up) * e; if (t < 1.3 && Math.random() < 0.0016) hit(d, sr, t, [3100 * Math.random() + 900], 0.01, 0.4, 1); } }),
      lsdown: mix(4, (d, n, sr) => { let a = 0, b = 0, l = 0; hit(d, sr, 0, [60, 88], 0.35, 1.3, 1.4); for (let i = 0; i < n; i++) { const t = i / sr, k = Math.exp(-t / 0.9); a += (TAU * (24 + 96 * k)) / sr; b += (TAU * (40 + 420 * k)) / sr; l += (K.noise() - l) * 0.01; d[i] += (Math.sin(a) * 0.9 + (((b / TAU) % 1) - 0.5) * 0.22 * k + l * 3) * Math.min(1, t * 8) * Math.exp(-t / 1.5); } }),
      lsbuy: mix(0.7, (d, n, sr) => { hit(d, sr, 0, [420, 880], 0.02, 0.6, 1); hit(d, sr, 0.09, [523, 1046], 0.09, 0.5); hit(d, sr, 0.17, [784, 1568, 2352], 0.16, 0.6); }),
      lsno: mix(0.34, (d, n, sr) => { for (let i = 0; i < n; i++) { const t = i / sr, g = t < 0.12 || (t > 0.17 && t < 0.3) ? 1 : 0; d[i] = (((118 * t) % 1) - 0.5) * 0.7 * g; } }),
      lsperk: mix(1.7, (d, n, sr) => { [392, 494, 587, 784, 988].forEach((f, i) => hit(d, sr, i * 0.11, [f, f * 2.01, f * 3], 0.3, 0.45)); }),
      canOut: mix(0.7, (d, n, sr) => { hit(d, sr, 0, [96, 210, 520], 0.05, 0.9, 0.9); hit(d, sr, 0.13, [640, 1490, 2380], 0.035, 0.5, 0.7); hit(d, sr, 0.21, [760, 1720], 0.03, 0.35, 0.5); hit(d, sr, 0.27, [880, 2050], 0.02, 0.2, 0.3); }),
      canOpen: mix(0.85, (d, n, sr) => { let l = 0, h = 0; hit(d, sr, 0, [1850, 3100, 4700], 0.008, 0.7, 1.6); hit(d, sr, 0.05, [1240, 2650, 5200], 0.018, 0.85, 1.3); for (let i = 0; i < n; i++) { const t = i / sr - 0.05; if (t < 0) continue; const w = K.noise(); h = w - l; l += (w - l) * 0.45; d[i] += h * (0.5 * Math.exp(-t / 0.07) + 0.1 * Math.exp(-t / 0.3)) * Math.min(1, t * 400); if (Math.random() < 0.012 * Math.exp(-t / 0.3)) d[i] += K.noise() * 0.35; } }),
      canSip: mix(0.75, (d, n, sr) => { let l = 0, m = 0; for (const [t0, f] of [[0.04, 1], [0.23, 0.93], [0.42, 1.06]]) { let ph = 0; for (let i = Math.floor(t0 * sr); i < n; i++) { const t = i / sr - t0; if (t > 0.17) break; const fr = f * (150 + 330 * G.smooth(0, 0.06, t) - 190 * G.smooth(0.06, 0.15, t)); ph += (TAU * fr) / sr; d[i] += (Math.sin(ph) * 0.75 + Math.sin(ph * 2.02) * 0.22) * Math.max(0, Math.sin(Math.min(1, t / 0.17) * 3.1416)) ** 1.5 * 0.8; } hit(d, sr, t0, [190 * f], 0.02, 0.5, 0.5); } for (let i = 0; i < n; i++) { const t = i / sr; l += (K.noise() - l) * 0.12; m += (l - m) * 0.03; d[i] += (l - m) * 0.32 * Math.sin(Math.min(1, t / 0.6) * 3.1416) * (0.55 + 0.45 * Math.sin(t * 71)); } }),
      canHit: [0, 1, 2].map((v) => mix(0.3, (d, n, sr) => { hit(d, sr, 0, [1130 + v * 120, 2480 + v * 170, 3960], 0.03, 0.8, 0.7); hit(d, sr, 0.004, [420 + v * 40], 0.02, 0.4); })),
      lsupgrade: mix(2.6, (d, n, sr) => { let a = 0; hit(d, sr, 0.05, [70, 112, 190], 0.25, 1.3, 1.2); hit(d, sr, 0.75, [64, 105, 171], 0.3, 1.3, 1.2); for (let i = 0; i < n; i++) { const t = i / sr, e = Math.exp(-Math.pow((t - 1.1) / 0.5, 2)); a += (TAU * (180 + 900 * G.smooth(0.2, 1.7, t))) / sr; d[i] += Math.sin(a + 3 * Math.sin(a * 0.501)) * e * 0.34; } [659, 988, 1319].forEach((f, i) => hit(d, sr, 1.55 + i * 0.08, [f, f * 2.76], 0.35, 0.5)); }),
    });
  });
})();
