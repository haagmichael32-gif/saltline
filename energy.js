// energy.js - the two energy guns that only zombies drop: numbers, models, hands, firing effects and sounds.
// Their names, damage, fire rates and ammo are set in zombie-settings.js. Model space is the same as in guns.js.
(function () {
  const G = globalThis.G, T = globalThis.THREE, S = G.ZOMBIES.GUNS, K = G.gunKit;

  /* ================= numbers =================
     modes: how the gun fires. The energy rifle has 0 hip and 1 aimed, the Zapotron 0 tap and 1 charged. The number travels with every shot, so the
     server uses the same damage, fire rate and ammo cost as the player's own screen. */
  const add = (id, s, more, modes) => {
    const w = { id, name: s.name, short: s.short, cls: 'ENERGY WEAPON', energy: true, range: s.range, head: s.headshot, mag: s.magazine, reserve: s.spare, reload: s.reload, reloadE: s.reloadEmpty, blurb: '', bars: [90, 80, 90, 60], ai: { burst: [2, 6], pause: [0.3, 0.8], ideal: 20 }, ...more };
    Object.assign(w, { dmg: modes[0].damage, rpm: modes[0].rpm }); w.modes = modes.map((m, q) => ({ ...w, q, dmg: m.damage, rpm: m.rpm, ammo: m.ammo || 1, pierce: m.pierces || 0, modes: null })); G.WEAPONS[id] = w;
  };
  add('stark', S.stark, { auto: true, steady: S.stark.firstShotAfter, ads: 0.23, hip: 1.5, adsSpread: 0.12, zoom: 1.45, mob: 0.95, fov: 50 }, [S.stark.hip, S.stark.aim]);
  add('zapotron', S.zapotron, { auto: false, charge: S.zapotron.charged.hold, ads: 0.32, hip: 4.2, adsSpread: 0, zoom: 4, scope: true, mob: 0.9, fov: 50 }, [S.zapotron.tap, { ...S.zapotron.charged, rpm: S.zapotron.tap.rpm }]);

  /* ================= models ================= */
  const BLK = 0x141518, DK = 0x24262a, MT = 0x3a3d41, RED = 0xb0121a, RED2 = 0x7d0d14, GOLD = 0xc9962f, SIL = 0xb9bec4, SIL2 = 0x8d9399, GLASS = 0x06080b;
  const hot = (r, g, b) => new T.Color(r, g, b), CORE = hot(0.28, 1.5, 5.5), CORE2 = hot(3.5, 5.5, 7), ARC = hot(0.12, 2, 3.2), ARC2 = hot(2, 6, 7);
  const mirror = (pts, u) => pts.map(([f, v]) => [f, 2 * u - v]);
  const hose = (k, pts, r, color) => { const c = new T.CatmullRomCurve3(pts.map(([x, u, f]) => new T.Vector3(x, u, -f))); return k.push(new T.TubeGeometry(c, 26, r, 9, false), color); };

  /* Stark Industries Energy Rifle: red body and shroud, brass struts, round glowing core, fat black under-barrel, squared muzzle, open black stock. */
  K.BUILD.stark = (k) => {
    // receiver: the lower half and the grip match the KV-4, so the hand sits the same way
    k.ext([[-0.1, -0.006], [0.15, -0.006], [0.15, 0.034], [-0.115, 0.034], [-0.115, 0.012]], 0.034, RED2).ext([[-0.13, 0.03], [0.168, 0.03], [0.172, 0.066], [0.13, 0.082], [0.02, 0.082], [-0.035, 0.094], [-0.098, 0.094], [-0.135, 0.07]], 0.038, RED, { b: 0.006 });
    K.grip(k, 0.004, -0.004, 0.115, RED); K.guard(k, -0.002, 0.056, -0.004); K.trigger(k, 0.022, -0.004);
    k.ext([[0.052, -0.004], [0.142, -0.004], [0.146, -0.05], [0.064, -0.044]], 0.034, BLK, { b: 0.005 }); // magazine well
    for (const s of [-1, 1]) {
      // the core, on both sides
      k.x(0.034, 0.046, s * 0.0185, 0.0265, 0.007, DK, 26); k.torus(0.034, 0.046, s * 0.0225, 0.0225, 0.0034, GOLD, 'x'); k.torus(0.034, 0.046, s * 0.0225, 0.0135, 0.0014, MT, 'x'); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.52; k.box(0.034 + Math.cos(a) * 0.0165, 0.046 + Math.sin(a) * 0.0165, s * 0.0224, 0.0052, 0.0052, 0.003, MT, { sharp: 1 }); }
      // brass struts: over the magazine well, and where the stock meets the receiver
      k.ext([[0.066, 0.07], [0.082, 0.074], [0.15, 0.03], [0.166, -0.012], [0.153, -0.018], [0.138, 0.018]], 0.007, GOLD, { b: 0.0022, x: s * 0.0205 }); k.ext([[-0.06, 0.03], [-0.05, 0.018], [-0.118, -0.006], [-0.15, -0.036], [-0.162, -0.028], [-0.128, 0.01]], 0.007, GOLD, { b: 0.0022, x: s * 0.0185 });
      k.box(-0.055, 0.064, s * 0.019, 0.062, 0.015, 0.003, BLK); k.box(0.118, 0.06, s * 0.0193, 0.04, 0.012, 0.003, BLK); k.x(-0.098, 0.046, s * 0.0185, 0.0042, 0.004, GOLD);
    }
    // barrel: fat black under-barrel with a red shroud on top
    k.z(0.15, 0.49, 0.012, 0.0242, BLK, { seg: 24 }); for (const f of [0.168, 0.385, 0.475]) k.z(f, f + 0.007, 0.012, 0.0256, DK, { seg: 24 }); k.z(0.49, 0.504, 0.012, 0.0242, BLK, { r2: 0.017, seg: 24 });
    k.box(0.37, 0.041, 0, 0.42, 0.026, 0.034, BLK); k.ext([[0.165, 0.046], [0.545, 0.046], [0.545, 0.084], [0.53, 0.0935], [0.19, 0.0935], [0.165, 0.08]], 0.048, RED, { b: 0.0095 });
    for (const f of [0.27, 0.4]) k.box(f, 0.0695, 0, 0.006, 0.0485, 0.0493, BLK, { sharp: 1 }); for (const s of [-1, 1]) { k.box(0.335, 0.062, s * 0.0238, 0.1, 0.009, 0.003, BLK); k.box(0.468, 0.062, s * 0.0238, 0.11, 0.009, 0.003, BLK); } k.box(0.35, 0.0948, 0, 0.27, 0.004, 0.012, BLK);
    // squared muzzle with red cheeks and a glowing mouth
    k.ext([[0.515, 0.024], [0.612, 0.013], [0.645, 0.022], [0.65, 0.05], [0.65, 0.092], [0.628, 0.107], [0.535, 0.105], [0.515, 0.092]], 0.058, BLK, { b: 0.008 }); for (const s of [-1, 1]) { k.ext([[0.536, 0.052], [0.624, 0.052], [0.624, 0.09], [0.548, 0.093]], 0.005, RED, { b: 0.0018, x: s * 0.0292 }); k.box(0.585, 0.034, s * 0.0292, 0.06, 0.008, 0.003, DK); }
    k.z(0.648, 0.656, 0.0585, 0.0205, DK, { seg: 20 }); k.torus(0.656, 0.0585, 0, 0.0165, 0.0032, MT);
    // open stock with a red top edge
    k.ext([[-0.118, 0.07], [-0.325, 0.056], [-0.342, 0.046], [-0.342, -0.078], [-0.322, -0.086], [-0.296, -0.074], [-0.196, -0.012], [-0.118, 0.008]], 0.03, BLK, { b: 0.006, hole: [[-0.165, 0.038], [-0.215, 0.006], [-0.3, -0.042], [-0.306, 0.03]] }); k.ext([[-0.12, 0.078], [-0.322, 0.064], [-0.33, 0.05], [-0.12, 0.062]], 0.033, RED, { b: 0.005 }); k.box(-0.347, -0.016, 0, 0.012, 0.126, 0.033, DK); k.ext([[-0.3, -0.03], [-0.312, -0.03], [-0.236, 0.038], [-0.222, 0.038]], 0.012, GOLD, { b: 0.002 });
    // low rear sight: a small red-framed lens
    const u = 0.1255; k.box(-0.03, 0.0985, 0, 0.07, 0.012, 0.03, BLK); k.box(-0.052, 0.107, 0, 0.022, 0.01, 0.034, DK); for (const s of [-1, 1]) k.ext([[-0.034, 0.1], [0.0, 0.1], [-0.006, 0.146], [-0.028, 0.146]], 0.0045, RED, { b: 0.0015, x: s * 0.0225 }); k.box(-0.017, 0.147, 0, 0.026, 0.0045, 0.0495, RED); k.box(-0.017, 0.1045, 0, 0.03, 0.005, 0.043, BLK); k.optic = { f: -0.017, u, w: 0.0405, h: 0.038 };
    k.to('glow'); for (const s of [-1, 1]) { k.x(0.034, 0.046, s * 0.0222, 0.0215, 0.0012, CORE, 24); k.x(0.034, 0.046, s * 0.0232, 0.0105, 0.0016, CORE2, 18); k.box(0.468, 0.062, s * 0.0255, 0.09, 0.0026, 0.0006, CORE, { sharp: 1 }); } k.z(0.6565, 0.6575, 0.0585, 0.0125, CORE, { seg: 18 });
    k.to('bolt').box(0.075, 0.0845, 0, 0.07, 0.007, 0.024, BLK); for (let i = 0; i < 4; i++) k.box(0.052 + i * 0.015, 0.0885, 0, 0.006, 0.003, 0.021, GOLD, { sharp: 1 });
    k.to('mag').ext([[0.07, -0.026], [0.134, -0.028], [0.147, -0.09], [0.166, -0.158], [0.108, -0.174], [0.087, -0.098]], 0.026, BLK, { b: 0.005 }); for (const s of [-1, 1]) k.ext([[0.1, -0.07], [0.124, -0.072], [0.144, -0.146], [0.122, -0.152]], 0.003, DK, { b: 0.001, x: s * 0.0132 }); k.box(0.139, -0.165, 0, 0.056, 0.008, 0.029, RED, { tilt: 0.27 });
    return { muzzle: [0.66, 0.0585], eject: [0.03, 0.055], sight: u, eye: 0.255, left: [0.3, 0.014, 0.026], mag: [0.118, -0.12], dot: [0.4, 5, 8], travel: 0.012, still: true, hip: [0.124, -0.152, -0.335, 0.05] };
  };

  /* Zapotron: silver and black, a big dark energy cylinder, two hooked prongs round a cone emitter, hoses looping underneath, and a scope. */
  K.BUILD.zapotron = (k) => {
    const C = 0.06; // height of the centre line
    k.ext([[-0.1, -0.006], [0.15, -0.006], [0.15, 0.034], [-0.115, 0.034], [-0.115, 0.012]], 0.034, DK).ext([[-0.125, 0.03], [0.15, 0.03], [0.15, 0.092], [0.09, 0.1], [-0.09, 0.094], [-0.125, 0.076]], 0.04, SIL2, { b: 0.006 }); K.grip(k, 0.004, -0.004, 0.115, BLK); K.guard(k, -0.002, 0.056, -0.004); K.trigger(k, 0.022, -0.004);
    k.ext([[0.056, -0.004], [0.142, -0.004], [0.142, -0.042], [0.06, -0.04]], 0.037, BLK, { b: 0.005 }); for (const s of [-1, 1]) { k.ext([[-0.085, 0.04], [0.1, 0.04], [0.118, 0.056], [0.1, 0.078], [-0.07, 0.074]], 0.004, BLK, { b: 0.0015, x: s * 0.0205 }); for (let i = 0; i < 6; i++) k.box(-0.05 + i * 0.024, 0.058, s * 0.023, 0.011, 0.022, 0.004, DK, { sharp: 1 }); k.x(0.118, 0.018, s * 0.0185, 0.006, 0.004, SIL); k.x(-0.085, 0.016, s * 0.0185, 0.005, 0.004, SIL); }
    // the cylinder: dark glass between silver bands
    k.z(0.145, 0.172, C, 0.034, SIL2, { r2: 0.05, seg: 28 }); k.z(0.172, 0.196, C, 0.05, SIL, { seg: 28 }); k.z(0.196, 0.385, C, 0.0455, GLASS, { seg: 28 }); k.z(0.385, 0.412, C, 0.05, SIL, { seg: 28 }); for (const f of [0.2, 0.379]) k.torus(f, C, 0, 0.0462, 0.0028, SIL2); k.torus(0.184, C, 0, 0.0502, 0.0022, BLK); k.torus(0.4, C, 0, 0.0502, 0.0022, BLK);
    for (const a of [0.62, 2.52]) k.push(new T.BoxGeometry(0.013, 0.006, 0.2).translate(0, 0.0475, 0).rotateZ(a - 1.571).translate(0, C, -0.29), SIL, 0.4); // two straps along the top edges
    k.ext([[0.158, 0.026], [0.3, 0.022], [0.3, 0.006], [0.29, 0.0], [0.165, 0.0], [0.158, 0.008]], 0.036, BLK, { b: 0.006 }); for (let i = 0; i < 6; i++) k.box(0.178 + i * 0.021, 0.0, 0, 0.009, 0.004, 0.03, DK, { sharp: 1 }); // fore-end
    // black machinery on top, between the receiver and the cylinder
    k.ext([[0.075, 0.09], [0.185, 0.1], [0.24, 0.112], [0.24, 0.118], [0.2, 0.122], [0.1, 0.119], [0.075, 0.11]], 0.03, BLK, { b: 0.005 }); for (let i = 0; i < 4; i++) k.box(0.172 + i * 0.016, 0.1225, 0, 0.008, 0.007, 0.024, DK, { sharp: 1 }); k.ext([[0.21, 0.104], [0.33, 0.106], [0.345, 0.12], [0.3, 0.13], [0.25, 0.13]], 0.014, BLK, { b: 0.004 });
    // nose, cone emitter
    k.z(0.412, 0.446, C, 0.05, SIL2, { r2: 0.036, seg: 28 }); k.z(0.446, 0.456, C, 0.039, BLK, { seg: 24 }); k.z(0.456, 0.472, C, 0.034, SIL, { seg: 24 }); k.z(0.472, 0.48, C, 0.029, BLK, { seg: 24 }); k.z(0.48, 0.494, C, 0.029, SIL, { r2: 0.025, seg: 24 }); k.z(0.494, 0.501, C, 0.0215, BLK, { seg: 24 }); k.z(0.501, 0.53, C, 0.022, SIL, { r2: 0.011, seg: 24 });
    // the two prongs, above and below the emitter; a part of their own, because they turn
    k.to('spin');
    const arm = [[0.39, 0.108], [0.432, 0.117], [0.484, 0.151], [0.562, 0.155], [0.606, 0.14], [0.59, 0.119], [0.552, 0.128], [0.503, 0.125], [0.462, 0.1], [0.43, 0.092], [0.39, 0.094]], claw = [[0.572, 0.156], [0.618, 0.142], [0.662, 0.1], [0.672, 0.078], [0.65, 0.083], [0.606, 0.11], [0.568, 0.123]], pad = [[0.452, 0.112], [0.491, 0.141], [0.548, 0.144], [0.548, 0.136], [0.496, 0.133], [0.462, 0.109]];
    for (const m of [(p) => p, (p) => mirror(p, C)]) { k.ext(m(arm), 0.036, SIL, { b: 0.006 }); k.ext(m(claw), 0.031, BLK, { b: 0.006 }); k.ext(m(pad), 0.0395, BLK, { b: 0.001 }); } for (const u of [0.138, 2 * C - 0.138]) for (const s of [-1, 1]) k.x(0.574, u, s * 0.0185, 0.006, 0.004, SIL2);
    k.to('body');
    // hoses with silver joints, clear of the turning prongs
    for (const s of [-1, 1]) { hose(k, [[s * 0.022, 0.012, 0.296], [s * 0.029, -0.033, 0.308], [s * 0.03, -0.06, 0.332], [s * 0.029, -0.052, 0.356], [s * 0.025, -0.018, 0.37], [s * 0.019, 0.018, 0.371]], 0.0072, BLK); for (const [u, f, a] of [[-0.02, 0.303, 1.3], [-0.0605, 0.336, 0], [-0.03, 0.367, 1.4]]) k.push(new T.CylinderGeometry(0.0098, 0.0098, 0.016, 12).rotateX(1.571 - a).translate(s * (u < -0.05 ? 0.03 : 0.026), u, -f), SIL, 0.3); }
    // stock: silver over black
    k.ext([[-0.118, 0.066], [-0.325, 0.052], [-0.345, 0.044], [-0.345, -0.074], [-0.325, -0.08], [-0.205, -0.018], [-0.118, 0.002]], 0.036, SIL, { b: 0.008 }); for (const s of [-1, 1]) k.ext([[-0.15, 0.04], [-0.315, 0.026], [-0.32, -0.05], [-0.215, -0.004], [-0.15, 0.016]], 0.004, BLK, { b: 0.0015, x: s * 0.0185 }); k.box(-0.351, -0.016, 0, 0.014, 0.12, 0.037, BLK); k.box(-0.232, 0.0605, 0, 0.12, 0.012, 0.026, BLK, { tilt: 0.068 });
    // scope: short and fat, silver rings, cyan glass
    const u = 0.1465; for (const f of [-0.03, 0.055]) { k.box(f, u - 0.032, 0, 0.022, 0.036, 0.02, BLK); k.z(f - 0.01, f + 0.01, u, 0.0195, SIL, { seg: 22 }); } k.z(-0.085, 0.1, u, 0.0155, BLK, { seg: 22 }); k.z(0.1, 0.12, u, 0.0155, BLK, { r2: 0.0225, seg: 22 }); k.z(0.12, 0.158, u, 0.0225, BLK, { seg: 24 }); k.torus(0.156, u, 0, 0.0213, 0.0023, SIL); k.z(-0.085, -0.098, u, 0.0155, BLK, { r2: 0.0195, seg: 22 }); k.z(-0.098, -0.128, u, 0.0195, BLK, { seg: 22 }); k.torus(-0.127, u, 0, 0.0182, 0.0019, SIL2); k.y(0.012, u + 0.02, 0, 0.009, 0.014, SIL2, 14); k.x(0.012, u, -0.02, 0.009, 0.014, SIL2, 14); k.z(-0.128, -0.1295, u, 0.0168, 0x0f3d4c, { seg: 20 });
    // light: coils seen through the glass, the emitter tip and the front of the scope
    k.to('glow'); for (let i = 0; i < 7; i++) k.torus(0.214 + i * 0.0255, C, 0, 0.0455, 0.0012, ARC); k.push(new T.SphereGeometry(0.0095, 14, 10).translate(0, C, -0.534), ARC2); k.torus(0.4755, C, 0, 0.0288, 0.0012, ARC); k.z(0.1575, 0.1585, u, 0.0195, hot(0.12, 0.9, 1.3), { seg: 22 }); for (const s of [-1, 1]) k.box(0.02, 0.0865, s * 0.0203, 0.12, 0.003, 0.0008, ARC, { sharp: 1 });
    k.to('bolt').box(0.1, 0.067, -0.0225, 0.03, 0.017, 0.005, SIL); k.box(0.1, 0.067, -0.0255, 0.018, 0.009, 0.004, BLK);
    k.to('mag').ext([[0.066, -0.03], [0.134, -0.03], [0.134, -0.118], [0.124, -0.128], [0.076, -0.128], [0.066, -0.118]], 0.03, DK, { b: 0.006 }); k.box(0.1, -0.062, 0, 0.0715, 0.014, 0.0335, SIL); k.box(0.1, -0.108, 0, 0.0715, 0.012, 0.0335, SIL); for (const s of [-1, 1]) k.box(0.1, -0.085, s * 0.0152, 0.036, 0.018, 0.0016, ARC, { sharp: 1 });
    return { muzzle: [0.56, C], eject: [0.05, 0.062], sight: u, eye: 0.29, left: [0.225, -0.004, 0.026], mag: [0.1, -0.085], travel: 0.006, still: true, hip: [0.155, -0.2, -0.38, 0.09] };
  };

  /* ================= hands (see HOLD and LEFT in guns.js: fitted to these shapes, so a change of shape needs the hands fitted again) ================= */
  K.HOLD.stark = { R: [47.3, -23.9, -4.9, 38.4, -15.4, 30.9, 15.7, -20.7, 36.4, -4, -18.3, 37.4, 47.3, -44, -8.8, 13.8, -48.5, 14.4, -13.2, -48.4, 14, -29.5, -45.9, 1, 47.3, -64.2, -12.6, 14.1, -68, 7.5, -10.8, -68.3, 9, -27.1, -66.1, -2.5, 47.3, -84.3, -16.5, 19.6, -86.9, -2.8, 1.6, -88.6, 5.8, -14.8, -87.2, -1.5, 30.4, -21.6, -52.4, 5.2, -22.9, -83.2, -24.8, -24.7, -64, -28.1, -17.7, -40.2, 47.3, -54.1, -10.7, 26.3, -43.1, -68, 33.2, -40, -84, 0.941, 0.064, -0.333, 0.361, -0.401, -0.842] };
  K.LEFT.stark = {
    L: { k: [2.5, -27.5, 300], d: [0.827, 0.0578, 0.5592], n: [-0.0698, 0.9976, 0], f: [4.6, 39.1, 23.5, 13.3, 55.9, 33.5, 27.1, 55, 33, 52.1, 33.5, 20.1], t: [48.8, 40.6, 7.4, 12, -25], arm: [-0.72, -0.407, -0.562] },
    mag: { k: [-30.1, -125, 148], d: [0, 0.3489, 0.9371], n: [1, 0, 0], f: [25.2, 72.6, 43.6, 24.6, 80.5, 48.3, 26.4, 77.4, 46.4, 35.1, 60.7, 36.4], t: [47.3, 2.1, 8.6, 9, -8], arm: [-0.422, -0.422, -0.803] },
    rack: { k: [-41.4, 55, 100], d: [0, 0.4229, 0.9062], n: [1, 0, 0], f: [33.3, 48.2, 28.9, 9, 2.5, 1.5, 3.3, 3.2, 1.9, -1, 12, 7.2], t: [40.1, 15.6, 17, 19, -0.5], arm: [-0.449, -0.419, -0.789] },
  };
  K.HOLD.zapotron = { R: [47.3, -23.9, -4.9, 38.4, -15.4, 30.9, 15.7, -20.7, 36.4, -4, -18.3, 37.4, 47.3, -44, -8.8, 13.8, -48.5, 14.4, -13.2, -48.4, 14, -29.5, -45.9, 1, 47.3, -64.2, -12.6, 14.1, -68, 7.5, -10.8, -68.3, 9, -27.1, -66.1, -2.5, 47.3, -84.3, -16.5, 19.6, -86.9, -2.8, 1.6, -88.6, 5.8, -14.8, -87.2, -1.5, 30.4, -21.6, -52.4, 5.2, -22.9, -83.2, -24.8, -24.7, -64, -28.1, -17.7, -40.2, 47.3, -54.1, -10.7, 26.3, -43.1, -68, 33.2, -40, -84, 0.941, 0.064, -0.333, 0.361, -0.401, -0.842] };
  K.LEFT.zapotron = {
    L: { k: [0.8, -21.1, 222], d: [0.846, 0.0592, 0.5299], n: [-0.0698, 0.9976, 0], f: [-6, 54, 32.4, -3.5, 59, 35.4, 21.5, 33.5, 20.1, 44, 12, 7.2], t: [66.9, 45, 9.8, 19, 42.6], arm: [-0.739, -0.407, -0.537] },
    mag: { k: [4.6, -148.6, 100], d: [0.8966, 0.0627, 0.4384], n: [-0.0698, 0.9976, 0], f: [28.3, 44.9, 26.9, 15.8, 67, 40.2, 30.8, 58.2, 34.9, 59.6, 29.4, 17.6], t: [40.8, 51.9, 10.2, 8.2, 43.4], arm: [-0.696, -0.469, -0.544] },
    rack: { k: [-46.5, 60, 75], d: [0, 0.3522, 0.9359], n: [1, 0, 0], f: [14, 2.5, 1.5, 11.5, 0, 0, -1, 0, 0, -3.5, 5, 3], t: [39.5, 18.8, 10.6, 17.4, -25], arm: [-0.449, -0.419, -0.789], via: [-110, -20, 20] },
  };

  /* ================= firing effects =================
     Beams and lightning are thin ribbons that always face the camera, drawn together in one call. */
  const E = (G.energy = {}), rnd = (a, b) => a + Math.random() * (b - a), CAP = 420;
  const RING = 11, STAR = 6, DOT = 8, STREAK = 9;
  let geo = null, live = [];
  const build = () => {
    const q = new T.PlaneGeometry(1, 1), A = (n) => { const a = new T.InstancedBufferAttribute(new Float32Array(CAP * n), n); a.setUsage(T.DynamicDrawUsage); return a; }; geo = new T.InstancedBufferGeometry(); geo.index = q.index; geo.setAttribute('position', q.attributes.position); geo.setAttribute('uv', q.attributes.uv); for (const [k, n] of [['iA', 4], ['iB', 4], ['iC', 4]]) geo.setAttribute(k, A(n)); geo.instanceCount = 0;
    const m = new T.Mesh(geo, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
      vertexShader: 'attribute vec4 iA,iB,iC; varying vec2 vUv; varying vec4 vC; void main(){ vec3 a = (viewMatrix*vec4(iA.xyz,1.)).xyz, b = (viewMatrix*vec4(iB.xyz,1.)).xyz, p = mix(a,b,uv.x), s = normalize(cross(b-a,p)+vec3(0.,1e-5,0.)); p += s*(uv.y-.5)*iA.w; vUv = uv; vC = iC; gl_Position = projectionMatrix*vec4(p,1.); }',
      fragmentShader: 'varying vec2 vUv; varying vec4 vC; void main(){ float v = abs(vUv.y*2.-1.), e = exp(-v*v*7.)*(1.-v), c = exp(-v*v*90.); gl_FragColor = vec4(vC.rgb*e+vec3(c)*dot(vC.rgb,vec3(.33)), vC.a); }' })); m.frustumCulled = false; m.renderOrder = 9; G.view.scene.add(m);
  };
  const line = (x, y, z, X, Y, Z, w, c, life, grow = 0) => { if (live.length < CAP) live.push({ x, y, z, X, Y, Z, w, c, life, t: 0, grow }); };
  // a crooked arc between two points
  const bolt = (x, y, z, X, Y, Z, w, c, life, amp) => { const d = Math.hypot(X - x, Y - y, Z - z), n = Math.min(26, Math.max(4, Math.round(d / 1.3))); let a = [x, y, z]; for (let i = 1; i <= n; i++) { const t = i / n, k = i === n ? 0 : amp * Math.min(1, t * 4, (1 - t) * 6 + 0.3), b = [x + (X - x) * t + rnd(-k, k), y + (Y - y) * t + rnd(-k, k), z + (Z - z) * t + rnd(-k, k)]; line(...a, ...b, w, c, life * rnd(0.6, 1)); a = b; } };
  const spark = (x, y, z, n, sp, r, g, b, nx = 0, ny = 0, nz = 0) => { for (let i = 0; i < n; i++) G.fx.glow.emit({ x, y, z, vx: nx * sp * 0.6 + rnd(-sp, sp), vy: ny * sp * 0.6 + rnd(-sp * 0.4, sp), vz: nz * sp * 0.6 + rnd(-sp, sp), life: rnd(0.18, 0.45), size: 0.03, stretch: 0.13, cell: STREAK, r, g, b, grav: 9, drag: 1.5 }); };
  const ring = (x, y, z, size, life, r, g, b, delay = 0) => G.fx.glow.emit({ x, y, z, life, size: size * 0.15, size1: size, cell: RING, r, g, b, a: 0.8, delay });

  /* The pinchers of the Zapotron turn round the middle of the barrel (AXIS high) while it charges, faster and faster with k (0..1).
     Let go, they run on and come to rest upright: the way left is always a number of half turns, and half a turn looks the same. */
  const AXIS = 0.06;
  E.turn = (m, s, k, dt) => {
    s.a = s.a || 0; s.v = s.v || 0;
    if (k > 0) { s.run = null; s.v += (4 + 27 * Math.pow(k, 1.5) - s.v) * (1 - Math.exp(-9 * dt)); s.a += s.v * dt; } else if (s.v > 0) {
      if (!s.run) { const end = Math.ceil((s.a + s.v * 0.35) / Math.PI) * Math.PI, way = end - s.a; s.run = { end, way, time: (3 * way) / s.v, t: 0 }; }
      const r = s.run, q = Math.max(0, 1 - (r.t += dt) / r.time); s.a = r.end - r.way * q * q * q; s.v = ((3 * r.way) / r.time) * q * q; if (!q) { s.a = s.v = 0; s.run = null; }
    }
    if (m) { m.rotation.z = -s.a; m.position.set(-AXIS * Math.sin(s.a), AXIS * (1 - Math.cos(s.a)), 0); }
  };
  E.LOUD = { stark: 0.88, stark1: 0.82, zapotron: 1.05, zapotron1: 1.25 }; // how loud each shot is in the hands of the player who fires it
  // The sound of charging. It starts as far in as the trigger has been held, keeps exact time, and stays on its last second at full charge until it is hushed.
  E.HEARD = 0.14; // seconds the trigger is held before it counts as charging: a tap makes no charging sound
  E.whine = (at) => { const s = G.audio.play('zap_charge', { exact: true, from: E.HEARD, ...at }), up = S.zapotron.charged.hold; if (s) { s.loop = true; s.loopStart = up; s.loopEnd = up + 1; } return s; };
  E.flash = (x, y, z, w, far) => {
    if (w.id === 'stark') { G.fx.light(x, y, z, 0x5ab4ff, w.q ? 20 : 13, 0.06, 9); if (far) G.fx.glow.emit({ x, y, z, life: 0.06, size: 0.3, size1: 0.42, cell: STAR, r: 1.6, g: 5, b: 9 }); return; }
    G.fx.light(x, y, z, 0x60e0ff, w.q ? 34 : 18, w.q ? 0.3 : 0.12, w.q ? 20 : 12); if (far) G.fx.glow.emit({ x, y, z, life: 0.14, size: 0.5, size1: w.q ? 1.6 : 0.8, cell: STAR, r: 2, g: 7, b: 9 }); if (w.q && far) ring(x, y, z, 1.8, 0.35, 0.8, 4, 5);
  };
  E.trail = (x, y, z, X, Y, Z, w, near) => {
    const d = Math.hypot(X - x, Y - y, Z - z); if (d < 0.3) return; const dx = (X - x) / d, dy = (Y - y) / d, dz = (Z - z) / d;
    if (w.id === 'stark') { // a quick blue-white pulse with a faint line behind it
      const sp = 190, k = near ? Math.min(1.6, d * 0.3) : 0.4; line(x, y, z, X, Y, Z, w.q ? 0.05 : 0.032, [0.25, 1.1, 3.2], w.q ? 0.11 : 0.07); if (d > 3) G.fx.glow.emit({ x: x + dx * k, y: y + dy * k, z: z + dz * k, vx: dx * sp, vy: dy * sp, vz: dz * sp, life: Math.max(0.02, (d - k) / sp), size: w.q ? 0.12 : 0.085, stretch: Math.min(w.q ? 4.5 : 3, d * 0.4), cell: STREAK, r: 2.4, g: 6, b: 10 }); return;
    }
    const k = near ? 1 / (1 + G.player.ads * 2.2) : 1, c = (r, g, b) => [r * (k + 1) / 2, g * (k + 1) / 2, b * (k + 1) / 2]; // through the scope everything is magnified, so the shooter gets a finer beam
    if (!w.q) { line(x, y, z, X, Y, Z, 0.09 * k, c(0.3, 2.6, 3.8), 0.2, 0.6); bolt(x, y, z, X, Y, Z, 0.045 * k, c(0.8, 3.4, 5), 0.16, 0.13 * k); return; }
    line(x, y, z, X, Y, Z, 0.3 * k, c(0.4, 2.8, 4.2), 0.4, 1); line(x, y, z, X, Y, Z, 0.09 * k, c(4, 7, 8), 0.26); for (let i = 0; i < 3; i++) bolt(x, y, z, X, Y, Z, 0.065 * k, c(1, 3.6, 5.5), 0.4, 0.32 * k); for (let s = near ? 7 : 2.5, i = 0; s < d - 1 && i < 14; s += 3.4, i++) ring(x + dx * s, y + dy * s, z + dz * s, 0.9 * k, 0.4, 0.3, 1.7, 2.3, i * 0.012);
  };
  // where a shot meets the world, and where it meets a body
  E.hit = (h, w) => {
    const { x, y, z, nx, ny, nz } = h, zap = w.id !== 'stark', big = w.q && zap ? 2.4 : zap ? 1.4 : w.q ? 1 : 0.75; if (!(h.col && h.col.ref)) G.fx.decal(x, y, z, nx, ny, nz, 4, 0.13 * big + 0.05);
    const o = 0.05, X = x + nx * o, Y = y + ny * o, Z = z + nz * o; G.fx.glow.emit({ x: X, y: Y, z: Z, life: 0.13, size: 0.34 * big, size1: 0.5 * big, cell: STAR, r: 1.2, g: zap ? 6 : 4, b: 8 }); G.fx.glow.emit({ x: X, y: Y, z: Z, life: 0.6, size: 0.12 * big, size1: 0.05, cell: DOT, r: 0.4, g: zap ? 2.6 : 1.6, b: 3.4 }); ring(X, Y, Z, 0.7 * big, 0.25, 0.4, zap ? 3 : 2, 4); spark(X, Y, Z, Math.round(5 * big), 3, 1, zap ? 5 : 3.6, 7, nx, ny, nz);
    if (zap) { for (let i = 0; i < (w.q ? 7 : 3); i++) { const a = rnd(0, 6.28), r = rnd(0.3, 0.7) * big, u = Math.abs(ny) > 0.7 ? [Math.cos(a), 0, Math.sin(a)] : [-nz * Math.cos(a), Math.sin(a), nx * Math.cos(a)]; bolt(X, Y, Z, X + u[0] * r, Y + u[1] * r, Z + u[2] * r, 0.03, [0.7, 3.4, 5], 0.3, 0.09); } G.fx.light(X, Y, Z, 0x60e0ff, 14 * big, 0.16, 8); }
    G.audio.play('imp_energy', { x, y, z, vol: zap ? 0.8 : 0.4, max: 45, rate: zap ? 0.75 : 1.1 });
  };
  E.flesh = (x, y, z, w) => {
    const zap = w.id !== 'stark', big = w.q && zap ? 2 : zap ? 1.3 : 0.8; G.fx.glow.emit({ x, y, z, life: 0.12, size: 0.35 * big, size1: 0.55 * big, cell: STAR, r: 1, g: zap ? 5 : 3.6, b: 8 }); spark(x, y, z, Math.round(6 * big), 2.6, 0.9, zap ? 4.6 : 3.4, 7);
    if (zap) for (let i = 0; i < 5 * big; i++) { const a = rnd(0, 6.28), r = rnd(0.12, 0.34); bolt(x + Math.cos(a) * r, y + rnd(-0.6, 0.5), z + Math.sin(a) * r, x - Math.cos(a) * r, y + rnd(-0.7, 0.4), z - Math.sin(a) * r, 0.026, [0.8, 3.6, 5.4], rnd(0.2, 0.5), 0.1); }
  };
  /* ---------- melee weapons (Zombies and the Shooting Range) ---------- */
  // A hit: blood in the direction of the blow, the sound of this weapon, and for the Livewire a burst of sparks. b: who was hit, (dx, dz): the way the blow went
  E.struck = (w, b, x, y, z, dx, dz) => { if (b.bleed) b.bleed(x, y, z, dx, 0, dz); else G.fx.blood(x, y, z, dx, 0, dz); G.audio.play('mh_' + w.id, { x, y, z, vol: 0.95, ref: 3, max: 34, wet: 0.12 }); if (w.jumps) E.zapAt(x, y, z, 1); };
  E.zapAt = (x, y, z, k) => { E.flesh(x, y, z, { id: 'zapotron' }); G.fx.light(x, y, z, 0x60e0ff, 16 * k, 0.16, 8); };
  // Lightning jumps from the zombie that was struck to others, and holds them for a moment.
  E.jump = (from, list) => {
    if (!from) return; const h = (b) => b.y + Math.min(1.2, (b.h || 1.75) * 0.68); for (const b of list) { const y = h(b); for (let i = 0; i < 3; i++) bolt(from.x + rnd(-0.12, 0.12), h(from) + rnd(-0.2, 0.2), from.z + rnd(-0.12, 0.12), b.x + rnd(-0.12, 0.12), y + rnd(-0.3, 0.3), b.z + rnd(-0.12, 0.12), i ? 0.03 : 0.055, i ? [0.6, 3, 4.8] : [1.4, 4.6, 6.5], 0.34, 0.2); E.flesh(b.x, y, b.z, { id: 'zapotron' }); G.fx.light(b.x, y, b.z, 0x60e0ff, 12, 0.2, 7); if (b.model && b.model.j) b.model.j.zap = 1; b.zapped = G.time + 1; G.audio.play('mh_arc', { x: b.x, y, z: b.z, vol: 0.8, ref: 3, max: 34 }); }
  };
  // While it is held, small arcs crawl over it.
  E.crawl = (b, dt) => { if (Math.random() > dt * 16) return; const a = rnd(0, 6.28), r = 0.26, y = b.y + rnd(0.2, (b.h || 1.75) * 0.95); bolt(b.x + Math.cos(a) * r, y, b.z + Math.sin(a) * r, b.x + Math.cos(a + 1.6) * r, y + rnd(-0.35, 0.35), b.z + Math.sin(a + 1.6) * r, 0.022, [0.7, 3.4, 5.2], rnd(0.08, 0.18), 0.09); };
  E.update = (dt) => {
    if (!geo) build(); const A = geo.attributes.iA, B = geo.attributes.iB, C = geo.attributes.iC; let n = 0;
    for (let i = 0; i < live.length; i++) { const p = live[i]; p.t += dt; if (p.t >= p.life) continue; live[n] = p; const k = 1 - p.t / p.life, f = k * k; A.setXYZW(n, p.x, p.y, p.z, p.w * (1 + p.grow * (1 - k))); B.setXYZW(n, p.X, p.Y, p.Z, 0); C.setXYZW(n, p.c[0] * f, p.c[1] * f, p.c[2] * f, 1); n++; }
    live.length = n; geo.instanceCount = n; if (n) for (const a of [A, B, C]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  };

  /* ================= sounds, all made here from scratch ================= */
  if (G.audio) /* audio.js has to be loaded before this file, or both guns are silent */ G.audio.more.push((B, { make, click, noise, sr }) => {
    const arcs = (d, n, from, to, dens, amp) => { let e = 0, lp = 0; for (let i = (from * sr) | 0; i < Math.min(n, (to * sr) | 0); i++) { if (Math.random() < dens / sr) e = rnd(0.4, 1); e *= 0.9962; const w = noise(); lp += (w - lp) * 0.6; d[i] += lp * e * amp * (1 - (i / sr - from) / (to - from)); } };
    // A short energy shot: a snap, a tone that falls fast, a thump underneath, a light mains hum and a little air.
    // f0/f1: where the tone starts and ends, fd: how fast it falls, bd/pd/hd/td: how long tone, thump, hum and air last, p0/p1: pitch of the thump
    const HUM = [[1, 0.55], [2, 1], [3, 0.5], [4, 0.6], [6, 0.35], [8, 0.22], [10, 0.14], [14, 0.08]];
    const bolt1 = (len, o) => make(len, (d, n) => {
      let a = 0, m = 0, p = 0, h = 0, l1 = 0, l2 = 0, hp = 0, tl = 0, tl2 = 0; for (let i = 0; i < n; i++) {
        const t = i / sr, w = noise(), f = o.f1 + (o.f0 - o.f1) * Math.exp(-t / o.fd), on = Math.min(1, t * 2500); m += (6.2832 * f * o.ratio) / sr; a += (6.2832 * f) / sr; p += (6.2832 * (o.p1 + (o.p0 - o.p1) * Math.exp(-t / 0.018))) / sr; h += (6.2832 * o.hum) / sr;
        l1 += (w - l1) * 0.55; l2 += (l1 - l2) * 0.16; hp = l1 - l2; const c = o.t1 + (o.t0 - o.t1) * Math.exp(-t / o.td); tl += (w - tl) * (1 - Math.exp((-6.2832 * c) / sr)); tl2 += (tl - tl2) * 0.02; let hum = 0; for (const [k, v] of HUM) hum += Math.sin(h * k) * v;
        const tone = Math.sin(a + Math.sin(m) * o.fm * Math.exp(-t / o.fmd)), snap = hp * Math.exp(-t / 0.0045) * o.snap;
        d[i] = Math.tanh((tone * Math.exp(-t / o.bd) * o.body * on + Math.sin(p) * Math.exp(-t / o.pd) * o.punch * on + snap + (tl - tl2) * Math.exp(-t / o.td) * o.air) * o.drive) + hum * Math.exp(-t / o.hd) * (1 - Math.exp(-t / 0.012)) * o.buzz;
      } });
    B.shot_stark = [0, 1, 2, 3].map((v) => bolt1(0.3, { f0: 2300 + v * 70, f1: 430 + v * 9, fd: 0.02, ratio: 1.5, fm: 1.1, fmd: 0.035, bd: 0.052, body: 0.95, p0: 260, p1: 88, pd: 0.042, punch: 1.05, snap: 2.6, t0: 6500, t1: 1200, td: 0.045, air: 1.3, hum: 120, hd: 0.075, buzz: 0.055, drive: 1.5 }));
    B.shot_stark1 = [0, 1, 2, 3].map((v) => bolt1(0.5, { f0: 1750 + v * 45, f1: 270 + v * 5, fd: 0.028, ratio: 1.5, fm: 1.5, fmd: 0.055, bd: 0.085, body: 1.05, p0: 210, p1: 62, pd: 0.075, punch: 1.35, snap: 3, t0: 5600, t1: 900, td: 0.085, air: 1.6, hum: 100, hd: 0.13, buzz: 0.06, drive: 1.75 }));
    // echo: the sound comes back from far walls, each time later, softer and duller
    const echo = (d, n, list) => { const s = Float32Array.from(d); for (const [t, g, cut] of list) { const k = (t * sr) | 0, q = 1 - Math.exp((-6.2832 * cut) / sr); let l = 0, m = 0; for (let i = 0; i + k < n; i++) { l += (s[i] - l) * q; m += (l - m) * q; d[i + k] += m * g; } } };
    const blast = (len, o) => make(len, (d, n) => {
      let a = 0, m = 0, p = 0, x = 0, y = 0, l1 = 0, l2 = 0; for (let i = 0; i < n; i++) {
        const t = i / sr, w = noise(), on = Math.min(1, t * 1800), f = o.f1 + (o.f0 - o.f1) * Math.exp(-t / o.fd); m += (6.2832 * f * 2.41) / sr; a += (6.2832 * f) / sr; p += (6.2832 * (o.p1 + (o.p0 - o.p1) * Math.exp(-t / o.pf))) / sr;
        const c = o.t1 + (o.t0 - o.t1) * Math.exp(-t / o.td), q = 1 - Math.exp((-6.2832 * c) / sr); x += (w - x) * q; y += (x - y) * q; l1 += (w - l1) * 0.5; l2 += (l1 - l2) * 0.12;
        d[i] = Math.tanh((Math.sin(a + Math.sin(m) * o.fm * Math.exp(-t / o.fmd)) * Math.exp(-t / o.bd) * o.body * on + (Math.sin(p) + 0.35 * Math.sin(2 * p) + 0.2 * Math.sin(3 * p)) * Math.exp(-t / o.pd) * o.punch * on + (l1 - l2) * Math.exp(-t / 0.007) * o.snap + y * Math.exp(-t / o.nd) * o.air) * o.drive);
      } arcs(d, n, o.arcs[0], o.arcs[1], o.arcs[2], o.arcs[3]); if (o.echo) echo(d, n, o.echo); });
    B.shot_zapotron = [0, 1, 2].map((v) => blast(1, { f0: 2700 + v * 140, f1: 150, fd: 0.036, fm: 1.7, fmd: 0.12, bd: 0.12, body: 0.95, p0: 190, p1: 62, pf: 0.03, pd: 0.12, punch: 1.1, snap: 2.8, t0: 6000, t1: 500, td: 0.12, nd: 0.13, air: 2.2, drive: 1.6, arcs: [0.02, 0.6, 130, 0.4] }));
    B.shot_zapotron1 = [0].map(() => blast(3.4, { f0: 3200, f1: 62, fd: 0.1, fm: 2.6, fmd: 0.3, bd: 0.36, body: 1.05, p0: 170, p1: 37, pf: 0.09, pd: 0.55, punch: 1.7, snap: 3.6, t0: 7500, t1: 260, td: 0.3, nd: 0.42, air: 3.4, drive: 1.9, arcs: [0.04, 1.5, 100, 0.45], echo: [[0.23, 0.5, 2600], [0.47, 0.34, 1700], [0.78, 0.22, 1100], [1.16, 0.13, 800]] }));
    // The charge: the pitch climbs over exactly the time a charge takes, and the power with it. From there on a steady second that repeats without a seam, because every pitch in it is a whole number.
    const up = S.zapotron.charged.hold; B.zap_charge = make(up + 1.02, (d, n) => {
      let a = 0, b = 0, c = 0, e = 0, h = 0, tr = 0, x = 0, y = 0; for (let i = 0; i < n; i++) {
        const t = i / sr, k = Math.min(1, t / up), f = 80 * Math.pow(9, Math.pow(k, 1.35)), pw = 0.1 + 0.9 * Math.pow(k, 1.6), r = 9 + 15 * k; a += (6.2832 * f) / sr; b += (6.2832 * f * 1.5) / sr; c += (6.2832 * f * 2) / sr; e += (6.2832 * f * 3) / sr; h += (6.2832 * 60) / sr; tr += (6.2832 * r) / sr; const w = noise(); x += (w - x) * (0.02 + 0.3 * k); y += (x - y) * 0.03;
        d[i] = Math.tanh((Math.sin(a + Math.sin(b) * (0.5 + 0.9 * k)) * 0.62 + Math.sin(c) * 0.24 * k + Math.sin(e + Math.sin(a) * 0.6) * 0.2 * k * k + (Math.sin(h) + Math.sin(2 * h) * 0.6 + Math.sin(3 * h) * 0.3) * 0.3 * (1 - 0.4 * k) + (x - y) * 0.5 * k) * pw * (1 - 0.22 * k * (0.5 - 0.5 * Math.cos(tr))) * 1.35);
      } arcs(d, n, up * 0.45, up + 1.02, 30, 0.22); });
    /* melee weapons: sw_ is the swing (loudest at the moment it lands), mh_ is the hit */
    const TAU = 6.2832, ring = (d, n, t0, fs, dec, amp) => { for (let i = (t0 * sr) | 0; i < n; i++) { const t = i / sr - t0; if (t > dec * 9) break; let v = 0; for (let k = 0; k < fs.length; k++) v += Math.sin(TAU * fs[k] * t) * Math.exp(-t * k * 9) / (1 + k * 0.4); d[i] += v * Math.exp(-t / dec) * Math.min(1, t * 2500) * amp; } };
    // air pushed aside: noise through a filter that opens while the weapon is fast. at: when it is fastest, w: for how long, lo/hi: how dull it starts and how bright it gets, body: the low part of a thick, slow weapon
    const air = (d, n, at, w, lo, hi, body, amp = 1) => { let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { const t = i / sr, e = Math.exp(-Math.pow((t - at) / (t < at ? w : w * 0.7), 2)), q = noise(), f = 1 - Math.exp((-TAU * (lo + (hi - lo) * e)) / sr); a += (q - a) * f; b += (a - b) * f; c += (b - c) * (1 - Math.exp((-TAU * lo * 0.7) / sr)); d[i] += ((b - c) * 1.6 + c * body) * Math.pow(e, 1.3) * amp; } };
    // a dull blow: a low note that falls, with a wet part. f0/f1: pitch, dec: how long, wet: how much flesh, cut: how bright
    const blow = (d, n, t0, f0, f1, dec, wet, cut, amp) => { let p = 0, l = 0, m = 0; const q = 1 - Math.exp((-TAU * cut) / sr); for (let i = (t0 * sr) | 0; i < n; i++) { const t = i / sr - t0; p += (TAU * (f1 + (f0 - f1) * Math.exp(-t / 0.018))) / sr; l += (noise() - l) * q; m += (l - m) * 0.06; d[i] += (Math.sin(p) * Math.exp(-t / dec) + (l - m) * wet * (Math.exp(-t / (dec * 0.45)) + 0.35 * Math.exp(-Math.pow((t - 0.07) / 0.03, 2)))) * amp; } };
    const crunch = (d, n, t0, len, count, amp) => { for (let k = 0; k < count; k++) { const at = t0 + Math.pow(Math.random(), 1.5) * len, f = 500 + Math.random() * 1900, q = 0.002 + Math.random() * 0.006, v = amp * (0.4 + Math.random() * 0.6); for (let i = (at * sr) | 0, e = Math.min(n, i + q * 7 * sr); i < e; i++) { const t = i / sr - at; d[i] += (Math.sin(TAU * f * t) * 0.6 + noise() * 0.7) * Math.exp(-t / q) * v; } } };
    const two = (len, f) => [0, 1, 2].map((v) => make(len, (d, n) => f(d, n, 1 + (v - 1) * 0.06)));
    B.sw_crowbar = two(0.5, (d, n, r) => { air(d, n, 0.24, 0.075, 500, 3200 * r, 0.4); ring(d, n, 0.2, [1460 * r, 2210 * r], 0.03, 0.02); });
    B.sw_bat = two(0.6, (d, n, r) => air(d, n, 0.27, 0.095, 240, 1500 * r, 1.1));
    B.sw_machete = two(0.42, (d, n, r) => { air(d, n, 0.19, 0.055, 900, 6200 * r, 0.15); ring(d, n, 0.17, [3900 * r, 5650 * r], 0.05, 0.025); });
    B.sw_axe = two(0.85, (d, n, r) => { air(d, n, 0.44, 0.11, 260, 2100 * r, 1); ring(d, n, 0.4, [880 * r], 0.05, 0.02); });
    B.sw_sledge = two(1.1, (d, n, r) => { air(d, n, 0.64, 0.15, 130, 850 * r, 1.9); air(d, n, 0.2, 0.09, 300, 900, 0.3, 0.16); });
    B.sw_katana = two(0.5, (d, n, r) => { air(d, n, 0.17, 0.045, 1500, 9000 * r, 0.05); ring(d, n, 0.12, [4300 * r, 6840 * r, 8900 * r], 0.13, 0.07); });
    B.sw_livewire = two(0.55, (d, n, r) => { air(d, n, 0.24, 0.08, 420, 2600 * r, 0.5); let h = 0; for (let i = 0; i < n; i++) { const t = i / sr, e = Math.exp(-Math.pow((t - 0.25) / 0.12, 2)); h += (TAU * 120 * r * (1 + 0.5 * e)) / sr; let v = 0; for (const [k, a] of HUM) v += Math.sin(h * k) * a; d[i] += v * (0.03 + 0.1 * e) * Math.min(1, t * 20) * Math.min(1, (0.55 - t) * 9); } arcs(d, n, 0.05, 0.5, 90, 0.3); });
    B.mh_crowbar = two(0.6, (d, n, r) => { blow(d, n, 0, 210 * r, 72, 0.055, 1.5, 2300, 1); ring(d, n, 0, [1180 * r, 1975 * r, 3320 * r, 4710 * r], 0.075, 0.42); crunch(d, n, 0.01, 0.05, 6, 0.4); });
    B.mh_bat = two(0.45, (d, n, r) => { ring(d, n, 0, [690 * r, 1130 * r, 1840 * r], 0.03, 0.85); blow(d, n, 0, 240 * r, 82, 0.06, 1.1, 1700, 0.95); crunch(d, n, 0.004, 0.04, 5, 0.35); });
    B.mh_machete = two(0.42, (d, n, r) => { air(d, n, 0.015, 0.02, 1800, 8000 * r, 0, 1.1); blow(d, n, 0.008, 170 * r, 80, 0.04, 2.6, 3400, 0.75); ring(d, n, 0.004, [3150 * r, 5020 * r], 0.05, 0.14); });
    B.mh_axe = two(0.7, (d, n, r) => { blow(d, n, 0, 190 * r, 56, 0.085, 2.3, 2100, 1.1); crunch(d, n, 0.005, 0.11, 16, 0.6); ring(d, n, 0, [820 * r, 1510 * r, 2630 * r], 0.06, 0.24); });
    B.mh_sledge = two(0.95, (d, n, r) => { blow(d, n, 0, 150 * r, 38, 0.17, 1.5, 1300, 1.5); blow(d, n, 0.018, 92 * r, 46, 0.12, 0.6, 700, 0.8); crunch(d, n, 0.006, 0.17, 26, 0.7); ring(d, n, 0, [460 * r, 905 * r], 0.05, 0.3); });
    B.mh_katana = two(0.75, (d, n, r) => { air(d, n, 0.02, 0.026, 2600, 11000 * r, 0, 1.2); blow(d, n, 0.02, 150 * r, 85, 0.03, 2.1, 4200, 0.5); ring(d, n, 0.006, [2870 * r, 4660 * r, 7240 * r], 0.17, 0.2); });
    B.mh_livewire = two(0.75, (d, n, r) => { blow(d, n, 0, 230 * r, 64, 0.07, 0.9, 1800, 0.9); let a = 0; for (let i = 0; i < n; i++) { const t = i / sr; a += (TAU * (190 + 2300 * Math.exp(-t / 0.035)) * r) / sr; d[i] += Math.sin(a + 2.2 * Math.sin(a * 1.5)) * Math.exp(-t / 0.09) * 0.8; } arcs(d, n, 0, 0.6, 260, 1); });
    B.mh_arc = two(0.6, (d, n, r) => { let a = 0; for (let i = 0; i < n; i++) { const t = i / sr; a += (TAU * (260 + 3100 * Math.exp(-t / 0.025)) * r) / sr; d[i] += Math.sin(a + 1.8 * Math.sin(a * 1.5)) * Math.exp(-t / 0.05) * 0.7; } arcs(d, n, 0, 0.55, 220, 1); });
    B.mh_draw = click([[0, 620, 0.016, 0.7, 0.6], [0.06, 1900, 0.03, 0.45, 0.35], [0.075, 2900, 0.05, 0.25, 0.2]], 0.4);
    B.zap_ready = make(0.4, (d, n) => { for (const [t0, f] of [[0, 1180], [0.07, 1770]]) for (let i = (t0 * sr) | 0; i < n; i++) { const t = i / sr - t0; d[i] += (Math.sin(6.283 * f * t) + Math.sin(6.283 * f * 2.01 * t) * 0.35) * Math.exp(-t / 0.09) * Math.min(1, t * 500); } });
    B.imp_energy = [0, 1, 2].map((v) => make(0.3, (d, n) => { let p = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += (6.283 * (300 + 1500 * Math.exp(-t / 0.03) + v * 40)) / sr; d[i] = Math.sin(p + Math.sin(p * 2.3)) * Math.exp(-t / 0.05) + noise() * Math.exp(-t / 0.03) * 0.7; } arcs(d, n, 0.02, 0.25, 160, 0.4); }));
    const hum = (f0, f1, len, base) => make(len, (d, n) => { const c = click(base, len).getChannelData(0); let p = 0; for (let i = 0; i < n; i++) { const t = i / sr, k = t / len; p += (6.283 * (f0 + (f1 - f0) * k)) / sr; d[i] = c[i] * 0.9 + Math.sin(p + Math.sin(p * 1.5) * 0.8) * 0.3 * Math.min(1, t * 30) * (1 - k); } });
    Object.assign(B, { cellOut: hum(520, 90, 0.5, [[0, 900, 0.014, 0.9, 0.5], [0.06, 380, 0.03, 0.8, 0.5]]), cellIn: hum(140, 420, 0.45, [[0, 480, 0.02, 0.9, 0.55], [0.07, 260, 0.03, 1, 0.4], [0.08, 2300, 0.01, 0.6, 0.5]]), cellOn: hum(260, 980, 0.5, [[0, 1700, 0.012, 0.8, 0.5], [0.05, 700, 0.02, 0.6, 0.5]]) });
  });
})();
