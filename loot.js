// loot.js - Zombies: what zombies leave behind (guns, power-ups, ammo and grenades on the ground), as seen on this screen.
// The odds are in zombie-settings.js and the server decides what drops and who gets it (horde.js). This file only shows it.
(function () {
  const G = globalThis.G, T = window.THREE, S = G.ZOMBIES, C = G.combat, TAU = Math.PI * 2, { rand: rnd } = G, L = (G.loot = {});
  const nuke = (() => { let s = 'M12 9.800a2.200 2.200 0 1 0 0 4.400a2.200 2.200 0 1 0 0-4.400z'; for (let k = 0; k < 3; k++) { const p = (r, d) => { const a = ((-90 + k * 120 + d) * Math.PI) / 180; return (12 + Math.cos(a) * r).toFixed(2) + ' ' + (12 + Math.sin(a) * r).toFixed(2); }; s += `M${p(3.6, -30)}L${p(10.8, -30)}A10.800 10.800 0 0 1 ${p(10.8, 30)}L${p(3.6, 30)}A3.600 3.600 0 0 0 ${p(3.6, -30)}z`; } return s; })();
  const ICON = {
    ammo: 'M3.500 21V10c0-3 1-5.500 2.700-7.500C8 4.500 9 7 9 10v11zM9.250 21V10c0-3 1-5.500 2.750-7.500 1.750 2 2.750 4.500 2.750 7.500v11zM15 21V10c0-3 1-5.500 2.800-7.500C19.500 4.500 20.500 7 20.500 10v11z',
    double: 'M2 9.500C2 6 4.200 3.700 7.500 3.700s5.300 2 5.300 5.100c0 2.500-1.500 4.200-3.500 6.200L6.800 17.500h6.200v2.800H2v-2.600l5.300-5.500c1.500-1.500 2.200-2.300 2.200-3.300 0-1.300-.8-2.100-2.100-2.100s-2.100 1-2.100 2.700zM14 11.300l1.700-1.700 2.300 2.300 2.300-2.300 1.700 1.700-2.300 2.300 2.300 2.300-1.700 1.700-2.300-2.300-2.300 2.300-1.700-1.700 2.300-2.300z',
    insta: 'M12 1.500a8.500 8.500 0 0 0-8.500 8.500c0 3.200 1.500 5.300 3.200 6.400v4.400h2.200v-2.200h1.500v2.200h3.200v-2.200h1.500v2.200h2.200v-4.400c1.700-1.100 3.200-3.200 3.200-6.400A8.500 8.500 0 0 0 12 1.500zM8.300 13.300a2.200 2.200 0 1 1 0-4.400 2.200 2.200 0 0 1 0 4.400zm7.400 0a2.200 2.200 0 1 1 0-4.400 2.200 2.200 0 0 1 0 4.400z',
    health: 'M8.700 2.500h6.600v6.200h6.200v6.600h-6.200v6.200H8.700v-6.200H2.500V8.700h6.200z', nuke,
  };
  const HUE = { ammo: [0.25, 0.75, 2.2], double: [2.2, 1.5, 0.15], insta: [2.4, 0.18, 0.14], health: [0.25, 2, 0.45], nuke: [2.4, 0.75, 0.08], mags: [1.35, 1.9, 0.12], nade: [1.7, 1.7, 1.6] }, css = (c) => 'rgb(' + c.map((v) => Math.round(255 * Math.min(1, Math.pow(v / 2.4, 0.45)))).join(',') + ')';
  const RARE = { stark: [2.4, 0.4, 0.2], zapotron: [0.3, 1.5, 2.4], sniper: [1.3, 0.5, 2.2], lmg: [1.3, 0.5, 2.2] }; for (const id of G.MELEE) { const r = G.meleeRank(id); if (r >= 2) RARE[id] = r > 2 ? RARE.zapotron : RARE.sniper; } /* melee weapons shine like the guns that are as rare */ const hue = (d) => (d.power || d.supply ? HUE[d.id] : RARE[d.id] || [0.55, 0.95, 1.25]);
  L.svg = (k) => `<svg viewBox="0 0 24 24" style="fill:${css(HUE[k])}"><path d="${ICON[k]}"/></svg>`; L.css = (k) => css(HUE[k]);

  /* ---------- models ---------- */
  let geo = null; const mats = new Map(), tokens = {};
  const glow = (c) => { // the light around a drop: a soft pool on the ground and a fading column
    const key = c.join(); if (mats.has(key)) return mats.get(key); const mk = (frag) => new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { c: { value: new T.Color(...c) }, uTime: G.uniforms.uTime }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 c; uniform float uTime; varying vec2 v; void main(){ ' + frag + ' }' });
    const m = { disc: mk('float r = length(v*2.-1.); float a = smoothstep(1.,.1,r)*.34 + smoothstep(.07,.0,abs(r-.72-.05*sin(uTime*3.)))*.6; gl_FragColor = vec4(c*a, a);'), beam: mk('float a = pow(1.-v.y,1.7)*.3*(.85+.15*sin(uTime*4.+v.y*9.)); gl_FragColor = vec4(c*a, a);'), rim: new T.MeshBasicMaterial({ color: new T.Color(...c).multiplyScalar(1.3), toneMapped: false }) }; mats.set(key, m); return m;
  };
  const token = (k) => { // a spinning coin with the power-up's sign on both sides
    if (tokens[k]) return tokens[k].clone(); const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#0b1214'; g.fillRect(0, 0, 128, 128); g.translate(64, 64); g.scale(3.5, 3.5); g.translate(-12, -12); g.fillStyle = css(HUE[k]); g.fill(new Path2D(ICON[k])); const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 4;
    const face = new T.MeshBasicMaterial({ map: tx, color: new T.Color(1.7, 1.7, 1.7), toneMapped: false }), o = new T.Group(), a = new T.Mesh(geo.face, face), b = a.clone(); a.position.z = 0.032; b.position.z = -0.032; b.rotation.y = Math.PI; o.add(a, b, new T.Mesh(geo.rim, glow(HUE[k]).rim), new T.Mesh(geo.side, glow(HUE[k]).rim)); return (tokens[k] = o).clone();
  };
  const shapes = () => { if (!geo) geo = { disc: new T.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), beam: new T.CylinderGeometry(0.2, 0.26, 2.3, 20, 1, true).translate(0, 1.15, 0), face: new T.CircleGeometry(0.235, 32), rim: new T.TorusGeometry(0.245, 0.028, 8, 36), side: new T.CylinderGeometry(0.236, 0.236, 0.06, 32, 1, true).rotateX(Math.PI / 2) }; };
  // Ammo is an open box with three magazines standing in it, a grenade is a big one with its pin.
  const supply = (id) => { if (!tokens[id]) tokens[id] = id === 'mags' ? G.ammoBox() : G.fragModel(); const m = tokens[id].clone(); if (id === 'nade') m.scale.setScalar(4.2); m.castShadow = true; return m; };
  // A melee weapon turns about its own middle, tipped up a little.
  const MID = { crowbar: 0.2, bat: 0.26, machete: 0.24, axe: 0.06, sledge: 0.08, katana: 0.26, livewire: 0.28 }, blade = (id, up) => { const m = G.meleeModel(id, true, null, up), g = new T.Group(); m.position.z = MID[id]; g.add(m); g.rotation.x = 0.35; g.live = m.live; return g; };
  L.model = (id, power, other, up) => { shapes(); const m = new T.Group(), g = glow(hue({ id, power: power || other })), body = power ? token(id) : other ? supply(id) : G.meleeRank(id) >= 0 ? blade(id, up) : G.worldGun(id), disc = new T.Mesh(geo.disc, g.disc), beam = new T.Mesh(geo.beam, g.beam); disc.position.y = 0.03; disc.renderOrder = 5; beam.renderOrder = 6; const spin = new T.Group(); if (!power && !other) body.rotation.z = 0.12; m.live = body.live; spin.add(body); m.add(spin, disc, beam); m.spin = spin; return m; };

  /* ---------- drops ---------- */
  L.drop = (m) => {
    const power = !!m.w, supply = !!m.u, id = m.w || m.u || m.g, o = L.model(id, power, supply, m.p), old = C.drops.findIndex((d) => d.net === m.n); if (old >= 0) C.removeDrop(old); o.position.set(m.x, m.y, m.z); G.view.scene.add(o);
    C.drops.push({ loot: true, power, supply, id, x: m.x, y: m.y, z: m.z, m: o, t: m.l, end: G.net.at + m.l, h: m.l > S.DROPS.STAYS - 1 ? 1.1 : 0, vh: 1.6, age: 0, mag: m.mag, reserve: m.res, up: !!m.p, land: true, net: m.n, spark: 0 });
    if (m.l > S.DROPS.STAYS - 1) G.audio.play(power ? 'lpower' : RARE[id] ? 'lrare' : 'lgun', { x: m.x, y: m.y + 0.5, z: m.z, vol: power || RARE[id] ? 1 : 0.7, ref: 5, max: 60, wet: 0.3 });
  };
  L.gone = (n) => { const i = C.drops.findIndex((d) => d.net === n); if (i < 0) return; const d = C.drops[i], c = hue(d); if (d.t > 0.4) for (let k = 0; k < 14; k++) { const a = rnd(TAU); G.fx.glow.emit({ x: d.x, y: d.y + 0.5, z: d.z, vx: Math.cos(a) * rnd(0.6, 2), vy: rnd(0.5, 2.6), vz: Math.sin(a) * rnd(0.6, 2), life: rnd(0.3, 0.6), size: 0.07, size1: 0.01, cell: 8, r: c[0] * 2, g: c[1] * 2, b: c[2] * 2, drag: 2 }); } C.removeDrop(i); };
  L.update = (d, dt) => {
    d.t = d.end - G.net.at; d.age += dt; if (d.h > 0 || d.vh > 0) { d.vh -= 11 * dt; d.h += d.vh * dt; if (d.h <= 0) { d.h = 0; d.vh = d.vh < -2 ? -d.vh * 0.3 : 0; } }
    d.m.spin.position.y = (d.power ? 0.62 : 0.5) + d.h + Math.sin(d.age * 2.2) * 0.035; d.m.spin.rotation.y = d.age * (d.power ? 1.9 : 1.1); d.m.visible = d.t > S.DROPS.BLINKS || Math.sin((S.DROPS.BLINKS - d.t) * (9 + (S.DROPS.BLINKS - d.t) * 2.2)) > -0.25; // the blinking gets faster
    if (d.m.live) d.m.live(dt, 0.3); const c = hue(d); d.spark -= dt; if (d.spark <= 0 && d.m.visible) { d.spark = RARE[d.id] && !d.power ? 0.09 : 0.3; const a = rnd(TAU), r = rnd(0.15, 0.5); G.fx.glow.emit({ x: d.x + Math.cos(a) * r, y: d.y + 0.1, z: d.z + Math.sin(a) * r, vy: rnd(0.4, 1.1), life: rnd(0.6, 1.2), size: 0.035, size1: 0.01, cell: 8, r: c[0] * 1.6, g: c[1] * 1.6, b: c[2] * 1.6 }); }
  };
  // Can this player use the ammo or grenade lying there? The server asks the same (horde.js supply).
  L.useful = (d, P) => { if (d.id === 'nade') return P.lethal < S.DROPS.GRENADE.most; const s = G.ammoFor(P.slots, P.chosen, P.found); return !!s && s.res < s.w.reserve; };
  L.got = (id, text) => { G.audio.play(id === 'nade' ? 'tnade' : 'tmags', { vol: 0.75 }); G.hud.weaponName(text); };
  // Which found gun gives way when a third is picked up: the one in hand, or with the pistol out the one used last. The server uses the same rule.
  L.givesWay = (P) => (P.slots.length < 3 ? -1 : P.chosen > 0 ? P.chosen : P.found || 2);
  L.power = (k, by) => {
    const P = G.player, c = HUE[k]; G.audio.play(k === 'nuke' ? 'lnuke' : 'ltake', { vol: k === 'nuke' ? 1.3 : 0.8, wet: 0.4 }); if (k === 'nuke') { P.shake(1.4); P.flashT = Math.max(P.flashT || 0, 0.9); }
    for (const a of G.actors) if (a.alive && a.team === P.team && !a.zed) for (let i = 0; i < 12; i++) { const q = (i / 12) * TAU; G.fx.glow.emit({ x: a.x + Math.cos(q) * 0.5, y: a.y + 0.1, z: a.z + Math.sin(q) * 0.5, vx: -Math.sin(q) * 1.2, vy: rnd(1.4, 2.6), vz: Math.cos(q) * 1.2, life: rnd(0.5, 0.9), size: 0.08, size1: 0.01, cell: 8, r: c[0] * 2, g: c[1] * 2, b: c[2] * 2 }); }
  };

  /* ---------- sounds ---------- */
  const chime = (K, notes, step, len, o = {}) => K.make(notes.length * step + len, (d, n) => { notes.forEach((f, j) => { const s0 = Math.floor(j * step * K.sr); for (let i = s0; i < n; i++) { const t = (i - s0) / K.sr; d[i] += (Math.sin(TAU * f * t) + (o.bell || 0.35) * Math.sin(TAU * f * 2.76 * t) * Math.exp(-t * 9) + (o.saw || 0) * (((f * t) % 1) * 2 - 1)) * Math.min(1, t / 0.004) * Math.exp(-t / (o.decay || 0.22)) * 0.3; } }); });
  G.audio.more.push((B, K) => Object.assign(B, {
    // taking ammo: a handful of loose rounds and two magazines slapped home. Taking a grenade: a dull steel body, the lever and the ring
    tmags: K.click([[0, 5200, 0.012, 0.35, 0.2], [0.03, 6300, 0.01, 0.3, 0.2], [0.055, 4700, 0.014, 0.35, 0.2], [0.1, 520, 0.022, 0.9, 0.55], [0.106, 1900, 0.01, 0.5, 0.6], [0.22, 430, 0.026, 1, 0.5], [0.226, 2300, 0.012, 0.6, 0.6]], 0.42),
    tnade: K.make(0.6, (d, n) => { for (const [t0, f, dec, a] of [[0, 210, 0.05, 1], [0, 560, 0.03, 0.5], [0.13, 1750, 0.045, 0.5], [0.13, 2620, 0.03, 0.35], [0.21, 3900, 0.09, 0.4], [0.215, 5850, 0.06, 0.25]]) for (let i = Math.floor(t0 * K.sr); i < n; i++) { const t = i / K.sr - t0; d[i] += Math.sin(TAU * f * t) * Math.exp(-t / dec) * Math.min(1, t * 900) * a; } }),
    lgun: chime(K, [392, 587], 0.07, 0.5), lrare: chime(K, [523, 659, 784, 1047, 1319], 0.075, 1.1, { decay: 0.4 }), lpower: chime(K, [659, 880, 1109], 0.09, 0.9, { decay: 0.35, bell: 0.6 }), ltake: chime(K, [440, 554, 659, 880], 0.055, 0.8, { decay: 0.28, saw: 0.12 }),
    lnuke: K.make(3.4, (d, n) => { let a = 0, b = 0, ph = 0; for (let i = 0; i < n; i++) { const t = i / K.sr, w = Math.random() * 2 - 1; ph += (TAU * (26 + 70 * Math.exp(-t / 0.12))) / K.sr; a += (w - a) * (0.02 + 0.5 * Math.exp(-t / 0.09)); b += (w - b) * 0.012; d[i] = Math.tanh((Math.sin(ph) * Math.exp(-t / 0.5) * 1.4 + a * 3 * Math.exp(-t / 0.5) + b * 9 * Math.exp(-t / 1.1)) * 1.5); } }),
  }));
})();
