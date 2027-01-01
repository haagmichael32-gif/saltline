// last-stop-map.js - "Last Stop": the abandoned truck stop of the Zombies mode. Layout data only, made with the same building
// blocks as the first map (G.mapKit in map.js). Runs in the browser, on the server and in the light baker (bake.js).
//
//   north (-z)   +--------------------- RADIO YARD ---------------------+
//                |  bunker (below)      mast      tower   power house   |
//                +----- gate -----+-- alley --+------- gate ------------+
//                |     GARAGE     |   DINER   |          MOTEL          |
//                +----------------+-----------+-------------------------+
//   south (+z)                      the road, where the zombies come from
(function () {
  const G = globalThis.G, T = globalThis.THREE, FLOOR = -3.2; // FLOOR: the bunker, below the yard
  Object.assign(G.MATS, { dirt: { s: 4, a: [0.2, 0.17, 0.13] }, tile: { s: 2.4, a: [0.38, 0.36, 0.34] } });
  const S = globalThis.G.LAST_STOP, P = S ? S.PRICES : { DOORS: {} };

  // Which part of the truck stop a point belongs to. Rectangles: x0, x1, z0, z1
  const AREAS = (G.STOP_AREAS = {
    diner: { name: 'Diner', box: [-13, 13, 5, 20] },
    garage: { name: 'Garage', box: [-40, -13, -1, 21] },
    motel: { name: 'Motel', box: [13, 40, -1, 23] },
    yard: { name: 'Radio Yard', box: [-40, 40, -27, -1] },
  });
  // The map's limits: people stay inside the outer walls, a little away from them. Only zombies are ever on the other side.
  const inAny = (x, z) => { for (const k in AREAS) { const b = AREAS[k].box; if (x >= b[0] && x <= b[1] && z >= b[2] && z <= b[3]) return true; } return false; };
  G.stopInside = (x, z, room = 0.3) => inAny(x, z) && inAny(x - room, z) && inAny(x + room, z) && inAny(x, z - room) && inAny(x, z + room);
  G.stopArea = (x, z) => { for (const k in AREAS) { const b = AREAS[k].box; if (x > b[0] && x < b[1] && z > b[2] && z < b[3]) return k; } return null; };

  G.buildStop = () => {
    const R = G.rng(2093), world = new G.World(-54, -40, 108, 80, 2), { MOVE } = G.MASK; world.floor = FLOOR; world.within = G.stopInside; world.start = { x: 0, z: 15 };
    const kit = G.mapKit(world, R, { rails: true }), { boxes, props, lamps, glass, windows, barrels, shafts, emissive, box, clip, wall, rail, stairs, mat4, prop, cyl, sign, mark, lamp, container, crate, milCrate, pallet, goods, barrel, jersey, sandbags, tyres, cone, vehicles, vehicle, extinguisher, pipeRun, cable, ac, lampPost, rubble, weld, put, old } = kit;
    // The same building blocks with models on top. Boxes, places and sizes stay what they were, so cover and paths do too
    const crateM = (x, y, z, s, ry = 0) => { old(() => crate(x, y, z, s, ry), true); put('wcrate', x, y, z, ry, { s: s * 0.995 }); }, milM = (x, y, z, ry = 0) => { old(() => milCrate(x, y, z, ry), true); put('mil_wood', x, y, z, ry, { s: [1.05, 1.19, 1.25] }); };
    const barrelM = (x, z, c, y = 0) => { old(() => barrel(x, z, c, y)); put('drum_b', x, y, z, x * 3 + z, { s: [0.9, 0.95, 0.9], color: c }); }, jerseyM = (x, z, ry) => { old(() => jersey(x, z, ry)); put('barrier', x, 0, z, ry, { s: [1.55, 1.04, 0.9] }); }, bagsM = (x, z, ry, l, n) => { old(() => sandbags(x, z, ry, l, n)); put('sandbags', x, 0, z, ry, { s: [l / 2.75, 1, 1] }); }, coneM = (x, z) => { old(() => cone(x, z)); put('cone', x, 0.03, z, x); };
    const goodsM = (x, z, ry, h, tint) => { old(() => goods(x, z, ry, h, tint), true); put('pallet', x, 0, z, ry); const n = Math.max(1, Math.round(h / 0.38)); for (let i = 0; i < n; i++) put('cartons', x, 0.13 + (i * h) / n, z, ry + (i % 2 ? Math.PI : 0), { s: [i % 2 ? 0.985 : 1, h / n / 0.397, 1] }); };
    const tyresM = (x, z, n, y = 0) => { old(() => tyres(x, z, n, y)); for (let i = 0; i < n; i++) put('tyre', x + Math.sin(i * 2.4 + x) * 0.03, y + 0.106 + i * 0.21, z + Math.cos(i * 1.7 + z) * 0.03, i * 1.3 + z, { s: [0.92, 0.985, 0.92] }); };
    const emer = (x, y, z, nx, nz, power) => { put('emlamp', x, y, z, Math.atan2(nx, nz)); glow(x + nx * 0.06, y, z + nz * 0.06, nx ? 0.1 : 0.34, 0.16, nx ? 0.34 : 0.1, 0xff5030, 4, power, { ox: nx * 0.34, oz: nz * 0.34 }); }; // an emergency light in its cage. x, y, z: on the wall; nx, nz: where the wall looks
    const V = { col: false }, tinted = (c) => ({ tint: c }), seen = (c, o = {}) => ({ col: false, tint: c, ...o });
    // Lights made inside go out without power and during the blackout. All the others burn on batteries.
    const mains = (f) => { const a = lamps.length, b = emissive.length; f(); for (let i = a; i < lamps.length; i++) lamps[i].mains = true; for (let i = b; i < emissive.length; i++) emissive[i].mains = true; };
    const glow = (x, y, z, w, h, d, color, k, power, o = {}) => { emissive.push({ x, y, z, w, h, d, color, k, ry: o.ry || 0, neon: o.neon }); if (power) lamps.push({ x: x + (o.ox || 0), y: y + (o.oy || 0), z: z + (o.oz || 0), color: new T.Color(color).toArray(), power: power * 1.9 }); };
    const WALL = 0.3, TOP = 14;
    const bar = (axis, at, a0, a1, y) => (axis === 'x' ? clip((a0 + a1) / 2, y, at, a1 - a0, TOP - y, 0.3) : clip(at, y, (a0 + a1) / 2, 0.3, TOP - y, a1 - a0)); // nobody gets over a wall

    /* ================= GROUND, with holes for the bunker and the pool ================= */
    const HOLES = [[-32, -18, -22, -12], [-18, -13.2, -14.9, -13.1], [-36.8, -32, -20.9, -19.1], [19.5, 27.5, 8, 14]]; // bunker, its two stairs, pool
    const MATS_AT = [['dirt', -40, 40, -27, -1, 0xffffff], ['asphalt', 13, 40, -1, 23, 0xffffff], ['dirt', -54, -40, -40, 40], ['dirt', 40, 54, -40, 40], ['dirt', -54, 54, -40, -27]]; // what the ground is made of, by area
    { const xs = [...new Set([-54, 54, -40, 40, 13, ...HOLES.flatMap((h) => [h[0], h[1]])])].sort((a, b) => a - b), zs = [...new Set([-40, 40, -27, -1, 23, ...HOLES.flatMap((h) => [h[2], h[3]])])].sort((a, b) => a - b), cells = [];
      for (let i = 0; i < xs.length - 1; i++) { let run = null; for (let j = 0; j < zs.length - 1; j++) { const x = (xs[i] + xs[i + 1]) / 2, z = (zs[j] + zs[j + 1]) / 2, hole = HOLES.some((h) => x > h[0] && x < h[1] && z > h[2] && z < h[3]), m = hole ? null : (MATS_AT.find((a) => x > a[1] && x < a[2] && z > a[3] && z < a[4]) || ['asphalt'])[0]; if (run && run.m === m) run.z1 = zs[j + 1]; else { if (run) cells.push(run); run = { x0: xs[i], x1: xs[i + 1], z0: zs[j], z1: zs[j + 1], m }; } } cells.push(run); }
      for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) { const a = cells[i], b = cells[j]; if (a.m === b.m && a.x1 === b.x0 && a.z0 === b.z0 && a.z1 === b.z1) { a.x1 = b.x1; cells.splice(j, 1); j = i; } }
      for (const c of cells) if (c.m) box((c.x0 + c.x1) / 2, FLOOR, (c.z0 + c.z1) / 2, c.x1 - c.x0, -FLOOR, c.z1 - c.z0, c.m, { skip: 'px nx pz nz ny' }); }
    // THE LAND: the ground nobody reaches: a highway along the south, a side road in the east, fields all around, as far as the mist lets anyone see.
    // What stands on it is in last-stop-out.js.
    for (const [x0, x1, z0, z1, mat, tint] of [[-190, 190, 43, 57, 'asphalt', 0x9a9a9c], [-190, 190, 40, 43, 'dirt', 0xc9c4b4], [-190, 190, 57, 190, 'dirt', 0xc9c4b4], [-190, 58, -190, -40, 'dirt', 0xc9c4b4], [58, 65, -190, 40, 'asphalt', 0xa8a6a2], [65, 190, -190, 40, 'dirt', 0xc9c4b4], [-190, -54, -40, 40, 'dirt', 0xc9c4b4], [54, 58, -40, 40, 'dirt', 0xc9c4b4]])
      boxes.push({ x: (x0 + x1) / 2, y: -0.5, z: (z0 + z1) / 2, w: x1 - x0, h: 0.5, d: z1 - z0, mat, ry: 0, tint, mats: null, skip: 'px nx pz nz ny', off: 0, far: true });

    /* ================= THE WALLS, WITH WINDOWS THE ZOMBIES USE ================= */
    const SILL = 0.95, HEAD = 2.35, win = (a) => [a, a + 2.2, SILL, HEAD, 'boards'], door = (a, w, h) => [a, a + w, 0, h, 'door'];
    // diner
    const DIN = { tint: 0xd9c7a4, trim: 0x8a2b22, mats: { nz: 'plasterIn' } };
    wall('x', 20, -13, 13, 0, 3.6, WALL, 'plaster', [win(-9.6), win(-5), win(6.2)], DIN);
    wall('x', 5, -13, 13, 0, 3.6, WALL, 'brick', [win(3.6)], { tint: 0xc9b8a8, trim: 0x6a6f73, mats: { pz: 'plasterIn' } });
    // between diner and garage, diner and motel: taller, they are part of the bigger buildings
    wall('z', -13, -1, 21, 0, 5.4, WALL, 'brick', [door(13.2, 2, 2.4)], { tint: 0xb9a79a, trim: 0x54595c, mats: { px: 'plasterIn' } });
    wall('z', 13, -1, 23, 0, 3.6, WALL, 'plaster', [door(13.2, 2, 2.4)], { tint: 0xd2bfa0, trim: 0x8a2b22, mats: { nx: 'plasterIn' } });
    // garage
    const GAR = { tint: 0x8d9aa0, trim: 0x3f4447 };
    wall('x', -1, -40, -13, 0, 5.4, WALL, 'corr', [door(-28.6, 3.2, 3)], GAR);
    wall('x', 21, -40, -13, 0, 5.4, WALL, 'corr', [win(-31)], GAR);
    wall('z', -40, -1, 21, 0, 5.4, WALL, 'corr', [win(2.2), win(14.4)], GAR);
    // motel
    const MOT = { tint: 0x9fb0a4, trim: 0x46545a };
    wall('x', -1, 13, 40, 0, 3.6, WALL, 'concrete', [door(21.4, 3.2, 3)], { tint: 0xc4c0b4, trim: 0x54595c });
    wall('x', 23, 13, 40, 0, 3.6, WALL, 'concrete', [win(20.4)], { tint: 0xc4c0b4, trim: 0x54595c });
    wall('z', 40, -1, 23, 0, 6.2, WALL, 'plaster', [win(4.6), win(9.9), win(15.2)], { ...MOT, mats: { nx: 'plasterIn' } });
    // radio yard: concrete with holes torn in it, boarded up
    const YRD = { tint: 0xa9aaa4, trim: 0x54483a };
    wall('x', -27, -40, 40, 0, 3.4, WALL, 'concrete', [win(-27.2), win(-3.4), win(23.4)], YRD);
    wall('z', -40, -27, -1, 0, 3.4, WALL, 'concrete', [win(-13.4)], YRD); wall('z', 40, -27, -1, 0, 3.4, WALL, 'concrete', [win(-13.4)], YRD);
    wall('x', -1, -13, 13, 0, 3.6, WALL, 'brick', [], { tint: 0xb9a79a });
    // Nobody leaves: an unseen barrier on top of every outer wall, and one in every window that fills it from side to side and as deep as the wall is, boards or no boards.
    // It is there for people only: zombies climb through it, shots and grenades fly through it
    bar('x', -27, -40, 40, 3.4); bar('z', -40, -27, -1, 3.4); bar('z', 40, -27, -1, 3.4); bar('x', -1, -40, -13, 5.4); bar('x', -1, -13, 40, 3.6); bar('x', 23, 13, 40, 3.6); bar('z', 13, -1, 23, 3.6);
    windows.forEach((w, i) => { const m = (w.s0 + w.s1) / 2, at = (q) => (w.axis === 'x' ? [m, w.at + q] : [w.at + q, m]), a = G.stopArea(...at(1)), b = G.stopArea(...at(-1)); w.i = i; w.area = a || b; w.out = a ? -1 : 1;
      const h = w.head - w.sill, X = w.axis === 'x', L = w.s1 - w.s0; world.add({ x: X ? m : w.at, y: w.sill, z: X ? w.at : m, w: X ? L : WALL, h, d: X ? WALL : L, mask: MOVE, mat: 'glass', open: true }); });
    for (const x of [-45.8, 45.8]) clip(x, 0, 0, 0.4, 8, 64); for (const z of [-31.8, 31.8]) clip(0, 0, z, 92, 8, 0.4); // the far edge of the fog

    /* ================= DINER ================= */
    box(0, 0, 14.6, 25.7, 0.03, 10.5, 'tile', V); box(0, 0, 7.2, 25.7, 0.03, 4.1, 'tile', seen(0xc8ccc8));
    box(0, 3.6, 12.5, 26.4, 0.25, 15.6, 'roof', { mats: { ny: 'plasterIn' } }); for (const z of [20.35, 4.65]) box(0, 3.75, z, 26.6, 0.35, 0.3, 'metal', seen(0x8a2b22)); // roof and its red edge
    for (const [z, y] of [[20.17, 0.35], [20.17, 0.62]]) for (const [a, b] of [[-13, -9.7], [-7.3, -5.1], [-2.7, 6.1], [8.5, 13]]) box((a + b) / 2, y, z, b - a, 0.09, 0.03, 'metal', seen(0xb7bcc0)); // chrome strips outside
    wall('x', 9.3, -12.85, 12.85, 0, 3.6, 0.2, 'plasterIn', [[-11.6, -10.0, 0, 2.3, 'door'], [-3.3, -0.3, 0, 2.35, 'door'], [9, 10.6, 0, 2.3, 'door']], { trim: 0x8f9396, tint: 0xe3dccb });

    for (const [a, b] of [[-12.85, -11.7], [-9.9, -3.35], [-0.25, 8.9], [10.7, 12.85]]) { box((a + b) / 2, 0.03, 9.43, b - a, 1.0, 0.05, 'wood', seen(0x7c4a34)); box((a + b) / 2, 1.03, 9.44, b - a, 0.05, 0.08, 'metal', seen(0xb7bcc0)); }
    // counter with stools
    for (let i = 0; i < 6; i++) put('counter', -8.5 + 13 / 6 * (i + 0.5), 0.03, 11.7, 0, { s: [1, 1.006, 1] });
    old(() => { box(-2, 0.03, 11.7, 13, 1.0, 0.75, 'metal', tinted(0x9b2f26)); box(-2, 1.03, 11.75, 13.2, 0.06, 0.95, 'metal', seen(0xd8d5cc)); for (const y of [0.3, 0.6]) box(-2, y, 12.09, 13, 0.05, 0.04, 'metal', seen(0xc6cacd)); }, true);
    for (let i = 0; i < 8; i++) { const x = -7.8 + i * 1.65; if (i === 5) continue; put('stool', x, 0.03, 12.75, i * 0.7); old(() => { cyl('metal', x, 0.03, 12.75, 0.05, 0.62, 0xb7bcc0, { seg: 8 }); cyl('metal', x, 0.03, 12.75, 0.2, 0.04, 0xb7bcc0, { seg: 12 }); cyl('fabric', x, 0.65, 12.75, 0.2, 0.1, 0x8f2820, { seg: 14 }); }); clip(x, 0, 12.75, 0.3, 0.75, 0.3, 0, 7); }
    old(() => { for (const [x, c] of [[-6, 0xe8e4da], [-3.4, 0xc6cacd], [2.2, 0xe8e4da]]) { cyl('metal', x, 1.09, 11.7, 0.07, 0.17, c, { seg: 10 }); cyl('metal', x + 0.22, 1.09, 11.6, 0.03, 0.12, 0x8f2820, { seg: 8 }); }
    box(-8, 1.09, 11.65, 0.5, 0.42, 0.45, 'metal', seen(0x3b3f43)); box(-8, 1.3, 11.89, 0.36, 0.1, 0.02, 'metal', seen(0x9fd8a8)); }); put('till', -8, 1.09, 11.62, Math.PI);
    // booths along the front
    const booth = (x, z, turn) => { const o = turn ? { w: 0.5, d: 1.68 } : { w: 1.68, d: 0.5 }, at = (q) => (turn ? [x + q, z] : [x, z + q]); for (const q of [-1, 1]) put('booth', ...((p) => [p[0], 0.03, p[1]])(at(q * 0.86)), turn ? -q * Math.PI / 2 : q > 0 ? Math.PI : 0); put('btable', x, 0.03, z, turn ? Math.PI / 2 : 0, { s: [1, 0.966, 1] }); old(() => { for (const q of [-0.85, 0.85]) { const [bx, bz] = at(q); box(bx, 0.03, bz, o.w, 0.45, o.d, 'wood', tinted(0x5a3b2c)); box(bx, 0.48, bz, o.w - 0.02, 0.1, o.d - 0.02, 'fabric', seen(0x9a2c22)); const [cx, cz] = at(q + Math.sign(q) * 0.24); box(cx, 0.03, cz, turn ? 0.12 : 1.7, 1.12, turn ? 1.7 : 0.12, 'fabric', tinted(0x8f2820)); box(cx, 1.15, cz, turn ? 0.14 : 1.72, 0.04, turn ? 1.72 : 0.14, 'metal', seen(0xb7bcc0)); }
      box(x, 0.72, z, turn ? 0.7 : 1.6, 0.05, turn ? 1.6 : 0.7, 'metal', { tint: 0xd8d5cc }); cyl('metal', x, 0.03, z, 0.06, 0.7, 0xb7bcc0, { seg: 8 }); cyl('metal', x, 0.03, z, 0.26, 0.04, 0xb7bcc0, { seg: 12 }); }, true); };
    booth(-11.55, 18.0, false); booth(3.9, 18.9, true); booth(10.9, 18.0, false); booth(-1.2, 16.4, true);
    // the way out to the road, nailed shut
    put('ddoor', 0, 0.03, 19.84, Math.PI); for (const [y, r] of [[0.7, 0.05], [1.35, -0.07], [1.95, 0.04]]) put('plank', 0, y, 19.725, Math.PI, { rz: -r, s: [3.1 / 1.91, 1, 1.1] });
    old(() => { box(0, 0.03, 19.86, 2.6, 2.5, 0.1, 'metal', tinted(0x6d2a22)); for (const s of [-0.62, 0.62]) box(s, 0.9, 19.79, 1.0, 1.35, 0.03, 'metal', seen(0x1b2226)); for (const [y, r] of [[0.7, 0.05], [1.35, -0.07], [1.95, 0.04]]) prop('wood', new T.BoxGeometry(3.1, 0.2, 0.05), mat4(0, y, 19.763, 0, 0, r), 0x8a6d4b); }, true);
    // jukebox
    put('jukebox', 12.35, 0.03, 10.9, -Math.PI / 2); old(() => { box(12.35, 0.03, 10.9, 0.65, 1.45, 0.95, 'wood', tinted(0x6b3a22)); prop('wood', new T.CylinderGeometry(0.475, 0.475, 0.65, 16, 1, false, 0, Math.PI), mat4(12.35, 1.48, 10.9, 0, 0, Math.PI / 2), 0x6b3a22); }, true);
    // kitchen
    for (const q of [-0.85, 0.85]) put('range', -5.2 + q, 0.03, 5.65); put('hood', -5.2, 2.15, 5.6); put('sink', -1.4, 0.03, 5.6); put('fridge', 9.2, 0.03, 5.65);
    old(() => { box(-5.2, 0.03, 5.65, 3.4, 0.92, 0.85, 'metal', tinted(0xb9bdbf)); box(-5.2, 0.95, 5.65, 3.4, 0.03, 0.85, 'metal', seen(0x2b2e30)); for (let i = 0; i < 6; i++) cyl('metal', -6.5 + i * 0.52, 0.98, 5.65 + (i % 2 ? 0.18 : -0.18), 0.17, 0.025, 0x15171a, { seg: 12 }); box(-5.2, 2.15, 5.6, 3.6, 0.55, 1.1, 'metal', tinted(0x9da2a5));
    box(-1.4, 0.03, 5.6, 2.6, 0.9, 0.8, 'metal', tinted(0xa9aeb1)); box(-1.4, 0.93, 5.6, 2.6, 0.04, 0.82, 'metal', seen(0xc6cacd)); box(9.2, 0.03, 5.65, 1.9, 2.1, 0.9, 'metal', tinted(0xc6cacd)); box(8.72, 0.2, 6.115, 0.04, 1.7, 0.03, 'metal', seen(0x6a6f73)); box(9.68, 0.2, 6.115, 0.04, 1.7, 0.03, 'metal', seen(0x6a6f73)); }, true);
    old(() => { box(-10.9, 0.03, 5.7, 1.4, 1.9, 0.7, 'metal', tinted(0x8d9295)); for (const y of [0.5, 1.0, 1.5]) box(-10.9, y, 6.07, 1.3, 0.28, 0.03, 'wood', seen(0xb99b6b)); }, true);
    for (const q of [-0.355, 0.355]) put('rack', -10.9 + q, 0.03, 5.7, 0, { s: [0.76, 1, 1.12] });
    for (const [k, x, y, z, ry, s] of [['food_beans', -11.45, 1, 5.55, 0.3], ['food_beans', -11.34, 1, 5.62, 1.1], ['food_beans', -11.4, 1, 5.75, 2], ['food_tomato', -11.12, 1, 5.6, 0.2], ['food_tomato', -11.02, 1, 5.74, 0.9], ['food_milk', -10.72, 1, 5.55, 0.1], ['food_milk', -10.6, 1, 5.58, -0.2], ['jug', -10.36, 1, 5.65, 0.4], ['pot', -11.25, 2, 5.68, 0.3], ['pan', -10.8, 2, 5.72, 1.1], ['pot', -10.5, 2, 5.68, -0.5, 0.9], ['microwave', -10.55, 0, 5.72, 0, 0.92], ['cleaner_a', -11.44, 0, 5.62, 0.4], ['cleaner_b', -11.28, 0, 5.7, 1.2], ['cleaner_b', -11.16, 0, 5.6, 2.2], ['can_rusted', -11.36, 0, 5.88, 0], ['food_sardines', -11.05, 1, 5.92, 0.3], ['carton', -11.2, 3, 5.7, 0.12, 0.95], ['carton', -10.55, 3, 5.72, 1.62, 0.9]]) put(k, x, 0.03 + [0.435, 0.925, 1.415, 1.905][y], z, ry, { s: s || 1 });
    crateM(11.9, 0.03, 6.1, 0.8, 0.2); crateM(11.85, 0.83, 6.15, 0.6, 0.5); goodsM(-6.3, 8.5, 0, 0.6, 0xcfc9b8); // the way between the kitchen and the counter stays clear
    // lights
    for (const x of [-9, -2, 6]) mains(() => lamp(x, 3.52, 15, 1.6, 0.25, 0xffd2a0, 11, { k: 4 })); mains(() => { lamp(-6, 3.52, 7.2, 1.4, 0.25, 0xdfeaff, 7, { k: 4 }); lamp(6.5, 3.52, 7.2, 1.4, 0.25, 0xdfeaff, 7, { k: 4 }); });
    emer(-10.8, 3.2, 9.4, 0, 1, 3.4); emer(9.8, 3.2, 9.4, 0, 1, 3.4); put('lantern', 1.2, 1.09, 11.7, 0.5); glow(1.2, 1.22, 11.7, 0.07, 0.12, 0.07, 0xffb060, 3, 2, { oy: 0.3 }); // emergency lights and a lantern
    for (const s of [-1, 1]) glow(12.034, 0.83, 10.9 + s * 0.405, 0.012, 1.26, 0.026, 0xff8a3c, 2.6, s > 0 ? 2.4 : 0, { ox: -0.3, oz: -0.4 }); /* the two glass pipes of the jukebox */
    sign('lsmenu', -1.8, 2.93, 9.42, 3.4, 0.85); sign('poster2', -12.83, 1.7, 11.6, 0.7, 1.05, Math.PI / 2); sign('nosmoke', 12.83, 1.8, 17.6, 0.5, 0.5, -Math.PI / 2);
    for (const [x, z, w, r] of [[-7, 14.6, 1.9, 0.4], [7.6, 13.4, 1.5, 2.1], [2.2, 7.6, 1.7, 1.2], [-11.6, 13.6, 1.4, 3]]) mark('lsblood', x, z, w, w * 0.5, r, 0.045);

    /* ================= GARAGE ================= */
    box(-26.5, 0, 10, 26.7, 0.03, 21.7, 'concrete', seen(0x9a9c98)); box(-26.5, 5.4, 10, 27.4, 0.22, 22.4, 'roof', { mats: { ny: 'corr' } });
    for (const z of [2.5, 7.5, 12.5, 17.5]) { box(-26.5, 4.95, z, 26.6, 0.3, 0.14, 'metal', seen(0x54595c)); for (const x of [-39.7, -13.3]) box(x, 0, z, 0.24, 5.3, 0.24, 'metal', { tint: 0x54595c }); }
    const lift = (type, x, z, o) => { vehicle(type, x, z, Math.PI / 2, { ...o, up: 2.0, hang: true }); for (const s of [-1, 1]) put('liftpost', x + s * 1.55, 0, z, s > 0 ? 0 : Math.PI); old(() => { for (const s of [-1, 1]) { box(x + s * 1.55, 0, z, 0.3, 4.0, 0.42, 'metal', { tint: 0xc8a11e }); box(x + s * 1.55, 0, z, 0.62, 0.06, 0.8, 'metal', seen(0x3b3f43)); for (const q of [-1, 1]) prop('metal', new T.BoxGeometry(1.24, 0.1, 0.13), mat4(x + s * 1.03, 2.12, z + q * 0.55, Math.atan2(-q * 0.8, -s * 0.94)), 0x3b3f43); } }, true); box(x, 3.92, z, 3.4, 0.16, 0.3, 'metal', seen(0xc8a11e)); clip(x, 2.92, z, 3.9, 2.46, 5.2); /* nobody hides on top */ old(() => box(x - 1.55, 1.25, z + 0.26, 0.2, 0.35, 0.12, 'metal', seen(0x3b3f43))); };
    lift('hatch', -33, 9.2, { paint: 0x3f7a9a, rust: 0.45, dirt: 0.6 }); lift('pickup', -23.5, 9.2, { paint: 0x9a3a28, rust: 0.5, dirt: 0.6 });
    for (const x of [-33, -23.5]) for (const s of [-1.95, 1.95]) sign('hazard', x + s, 0.035, 9.2, 5.2, 0.16, 0, -Math.PI / 2, 0xffffff, Math.PI / 2);
    // benches, tools, shelves
    const bench = (x, z, w, side) => { for (const q of [-1, 1]) put('wbench', x + (q * w) / 4, 0, z, side > 0 ? 0 : Math.PI, { s: [w / 5, 1.0137, 1] }); old(() => { box(x, 0, z, w, 0.9, 0.75, 'wood', tinted(0x8a6d4b)); box(x, 0.9, z, w + 0.06, 0.06, 0.8, 'metal', seen(0x6a6f73)); box(x, 1.25, z + side * -0.36, w, 1.1, 0.04, 'wood', seen(0x6f5a40)); for (let i = 0; i < w * 3; i++) prop('metal', i % 3 ? new T.BoxGeometry(0.05, R.range(0.2, 0.42), 0.02) : new T.TorusGeometry(0.08, 0.018, 5, 10), mat4(x - w / 2 + 0.25 + i * 0.32, 1.85 + R.range(-0.2, 0.15), z + side * -0.32, 0, 0, R.range(-0.3, 0.3)), R.pick([0xb8bcbe, 0x8a2b22, 0x3f4447])); }, true); };
    bench(-34.6, -0.42, 5, 1); bench(-19.6, 20.5, 4.4, -1); for (const q of [-1.2, 0, 1.2]) put('tallcab', -37.2 + q, 0, 20.4, Math.PI, { color: 0x6f8494 }); old(() => { box(-37.2, 0, 20.4, 3.6, 2.4, 0.8, 'metal', tinted(0x5b6b78)); for (let i = 0; i < 9; i++) box(-38.6 + (i % 5) * 0.72, 0.5 + ((i / 5) | 0) * 0.9, 19.96, 0.5, 0.36, 0.1, 'wood', seen(R.pick([0xb99b6b, 0x8a2b22, 0x3f6b4d])));
    box(-32.3, 0.96, -0.5, 0.45, 0.34, 0.4, 'metal', seen(0x8a2b22)); box(-35.8, 0.96, -0.42, 0.55, 0.2, 0.3, 'metal', seen(0x3f4447)); }, true);
    for (const [x, z, n] of [[-14.1, 18.8, 5], [-14.1, 18.0, 4], [-14.9, 18.9, 3], [-39.0, 11.6, 5], [-39.0, 12.4, 3]]) tyresM(x, z, n); for (const [x, z, c] of [[-24.4, 20.2, 0x3d5f77], [-25.1, 20.3, 0x6b7a3a], [-14.0, 1.0, 0x8a2b22], [-14.0, 1.7, 0x3d5f77]]) barrelM(x, z, c);
    vehicle('pickup', -18.6, 4.3, 0.06, { paint: 0x8f979a, rust: 0.55, dirt: 0.7, flat: true }); milM(-29, 0, 4.2, 0.3); coneM(-27.2, 14.6); coneM(-20.4, 13.2); crateM(-28.2, 0, 17.4, 1.0, 0.3); crateM(-28.9, 0, 16.4, 0.8, 0.9);
    // the closed bay doors on the road side
    for (const x of [-22.2]) { put('baydoor', x, 0, 20.81, Math.PI); old(() => { box(x, 0, 20.82, 4.2, 3.6, 0.08, 'metal', seen(0x9aa0a3)); for (let i = 1; i < 8; i++) box(x, i * 0.45, 20.77, 4.2, 0.03, 0.03, 'metal', seen(0x54595c)); }); sign('hazard', x, 0.2, 20.745, 4.1, 0.26, Math.PI); }
    pipeRun(-39.6, 4.4, -0.7, -13.4, 4.4, -0.7, 0.07, 0x8a2b22); pipeRun(-39.6, 4.15, 20.7, -13.4, 4.15, 20.7, 0.05, 0x9aa0a3); for (const x of [-37, -16]) pipeRun(x, 0.1, 20.7, x, 4.15, 20.7, 0.05, 0x9aa0a3);
    for (const x of [-33, -23.5]) for (const z of [4.6, 15]) mains(() => { lamp(x, 4.86, z, 1.8, 0.3, 0xdfe9ff, 15, { k: 4 }); }); mains(() => lamp(-17, 4.86, 10, 0.3, 1.8, 0xdfe9ff, 11, { k: 4 }));
    for (const [x, z, dx, dz] of [[-33, 4.6, 0.7, 0], [-33, 15, 0.7, 0], [-23.5, 4.6, 0.7, 0], [-23.5, 15, 0.7, 0], [-17, 10, 0, 0.7]]) for (const s of [-1, 1]) pipeRun(x + dx * s, 4.93, z + dz * s, x + dx * s, 5.42, z + dz * s, 0.012, 0x54595c); // what they hang on
    emer(-13.15, 3.2, 15.6, -1, 0, 5); emer(-27, 3.3, -0.85, 0, 1, 5); emer(-39.85, 3.2, 8, 1, 0, 5); put('lantern', -36.2, 0.96, -0.45, 0.4); glow(-36.2, 1.09, -0.45, 0.12, 0.2, 0.12, 0xffb060, 3, 2, { oy: 0.3, oz: 0.3 });
    for (const [k, x, z, ry, y] of [['toolbox', -32.3, -0.5, 0.15, 0.96], ['jerry_metal', -35.75, -0.52, 0.2, 0.96], ['drill', -34.4, -0.3, 2.2, 0.96], ['oil_can', -33.9, -0.55, 0.6, 0.96], ['oil_tin', -36.75, -0.6, 0.3, 0.96], ['spray_a', -34.95, -0.62, 0, 0.96], ['spray_c', -35.08, -0.58, 1, 0.96], ['tape', -34.7, -0.52, 0.5, 0.96], ['boombox', -20.9, 20.55, 3.0, 0.96], ['jerry_metal', -18.1, 20.6, 2.8, 0.96], ['jerry_plastic', -17.75, 20.55, 3.4, 0.96], ['tool_chest', -19.5, 20.55, Math.PI, 0.96], ['oil_tin', -20.2, 20.6, 1, 0.96], ['welder', -31.3, -0.48, 0, 0.03], ['tool_cart', -24.4, -0.42, 0, 0.03], ['wrench_adj', -24.6, -0.4, 1.1, 0.955], ['hammer', -24.15, -0.35, 0.4, 0.955], ['trash_can', -13.85, 3.4, 0.4, 0.03]]) put(k, x, y, z, ry, { col: false });
    clip(-24.4, 0, -0.45, 1.2, 0.95, 0.7, 0, 7); clip(-31.3, 0, -0.5, 0.75, 1.2, 0.6, 0, 7); clip(-13.85, 0, 3.4, 0.5, 0.85, 0.5, 0, 7);
    sign('poster3', -13.17, 1.8, 11.2, 0.8, 1.2, -Math.PI / 2); sign('garage', -26.9, 3.75, -0.83, 3.2, 0.8); sign('warning', -30.2, 1.7, -0.83, 0.5, 0.5); for (const [x, z, s] of [[-33, 9, 2.2], [-22.6, 10.4, 1.8], [-18.6, 5.4, 2]]) mark('oil', x, z, s, s, 0.4, 0.04); mark('lsblood', -16.2, 14.4, 2.2, 1.1, 0.3, 0.045); mark('lsblood', -29.6, 1.8, 1.6, 0.8, 1.4, 0.045);

    /* ================= MOTEL ================= */
    // two floors of rooms along the east side
    const RX = 33, Z0 = 3, Z1 = 19, M1 = 8.33, M2 = 13.67; for (const [z, c] of [[5.7, 0x9a8a78], [11, 0x8a9088], [16.3, 0x9c8878]]) box(36.5, 0, z, 6.9, 0.03, 5.2, 'fabric', seen(c)); box(32, 0, 11, 1.95, 0.03, 16, 'concrete', V);
    wall('z', RX, Z0, Z1, 0, 2.85, 0.2, 'plaster', [[6.2, 7.6, 0, 2.2, 'door'], [11.4, 12.8, 0, 2.2, 'door'], [16.8, 18.2, 0, 2.2, 'door']], { ...MOT, mats: { px: 'plasterIn' } });
    for (const z of [M1, M2]) wall('x', z, RX, 39.85, 0, 2.85, 0.16, 'plasterIn', [[36, 37.5, 0, 2.2, 'door']], { trim: 0x6b4a34 }); wall('x', Z0, RX - 0.1, 40, 0, 6.0, 0.2, 'plaster', [], MOT); wall('x', Z1, RX - 0.1, 40, 0, 6.0, 0.2, 'plaster', [], MOT);
    box(35.45, 2.85, 11, 9.1, 0.18, 16.2, 'concrete', { mats: { ny: 'plasterIn' } }); box(35.5, 6.0, 11, 9.4, 0.22, 24.6, 'roof'); clip(35.5, 6.22, 11, 9.4, TOP - 6.22, 24.6); wall('z', RX, Z0, Z1, 3.03, 2.97, 0.2, 'plaster', [], MOT);
    for (const z of [-0.74, 3.15, 8.33, 13.67, 18.85, 22.74]) box(31.05, 0, z, 0.14, 6, 0.14, 'metal', { tint: 0x46545a });
    rail(31.05, 4.75, 31.05, 17.25, 3.03, 0x9a4a3a); rail(31.05, 3.1, 33, 3.1, 3.03, 0x9a4a3a); rail(31.05, 18.9, 33, 18.9, 3.03, 0x9a4a3a); stairs(26.6, 3.95, '+x', 0, 3.03, 4.28, 1.4, true); stairs(26.6, 18.05, '+x', 0, 3.03, 4.28, 1.4, true);
    for (const [z, n] of [[6.9, 'lsno1'], [12.1, 'lsno2'], [17.5, 'lsno3']]) sign(n, 32.88, 2.63, z, 0.3, 0.32, -Math.PI / 2);
    const winM = (y, z, sy = 1) => put('mwin', 32.876, y, z, -Math.PI / 2, { s: [1, sy, 1] });
    for (const z of [5, 10.4, 15.8]) { const z2 = z - 0.55 > 14 ? 15.0 : z - 0.75; put('mdoor', 32.88, 3.04, z, -Math.PI / 2, { color: 0x8a4032 }); winM(4.05, z + 1.6); winM(0.95, z2, 1.1); old(() => { box(32.87, 3.05, z, 0.05, 2.1, 1.0, 'wood', seen(0x7a3328)); box(32.87, 4.05, z + 1.6, 0.05, 1.0, 1.3, 'metal', seen(0x2b3134)); box(32.88, 0.95, z2, 0.05, 1.1, 1.3, 'metal', seen(0x2b3134)); }); }
    mains(() => { glow(32.883, 4.55, 6.6, 0.004, 0.9, 1.2, 0xffa860, 1.5, 1.6, { ox: -0.33 }); glow(32.883, 1.5, 9.65, 0.004, 0.99, 1.2, 0xffb870, 1.2, 1.4, { ox: -0.33 }); }); // two windows with a light on: it shines through between the curtains
    const bed = (x, z, c, ry = 0) => { put('bed', x, 0.03, z, ry, { color: new T.Color(c).multiplyScalar(1.9).getHex() }); old(() => { box(x, 0.03, z, 1.5, 0.35, 2.0, 'wood', tinted(0x5a4334)); box(x, 0.38, z, 1.46, 0.2, 1.96, 'fabric', seen(0xd2cbbb)); box(x, 0.46, z + 0.35, 1.5, 0.14, 1.3, 'fabric', seen(c)); box(x, 0.55, z - 0.72, 1.1, 0.12, 0.4, 'fabric', seen(0xe3ddd0)); }, true); };
    bed(34.0, 4.2, 0x6b4a52); bed(34.0, 9.51, 0x4a5f6b); bed(38.9, 17.82, 0x6b5a3a, Math.PI);
    old(() => { for (const [x, z] of [[39.3, 8.0], [39.3, 13.3], [33.6, 14.05]]) box(x, 0.03, z, 0.7, 0.75, 0.5, 'wood', tinted(0x6b4a34)); box(39.4, 0.78, 8.0, 0.5, 0.42, 0.45, 'metal', seen(0x26292c)); box(33.7, 0.78, 14.04, 0.42, 0.4, 0.36, 'metal', seen(0x26292c)); }, true);
    put('nightstand_a', 39.3, 0.03, 8.0, Math.PI, { s: [1.22, 1.07, 1.15] }); put('nightstand_b', 39.3, 0.03, 13.3, Math.PI, { s: [1.3, 1.21, 0.98] }); put('nightstand_a', 33.6, 0.03, 14.05, 0, { s: [1.22, 1.07, 1.15] }); put('tv_b', 39.4, 0.78, 8.0, Math.PI + 0.35); put('tv_b', 33.7, 0.78, 14.04, 0.3); put('tlamp', 39.3, 0.78, 13.3, 0.3); put('tlamp', 39.03, 0.78, 8.02, 1, { s: 0.75 });
    // office and laundry: the two ends of the building, as high as the rest of it, so that nobody can stand on top
    for (const z of [1.025, 20.975]) { box(36.375, 0, z, 6.95, 6.0, 3.75, 'plaster', { tint: MOT.tint, skip: 'py' }); winM(4.05, z); old(() => box(32.87, 4.05, z, 0.05, 1.0, 1.3, 'metal', seen(0x2b3134))); }
    put('mdoor', 32.88, 0.0, 1.3, -Math.PI / 2, { color: 0x8a4032 }); old(() => box(32.87, 0.05, 1.3, 0.05, 2.1, 1.0, 'wood', seen(0x7a3328))); sign('lsvac', 32.885, 2.55, 0.6, 2.2, 0.72, -Math.PI / 2); put('vendold', 32.6, 0, 20.6, -Math.PI / 2); put('icebox', 32.6, 0, 21.7, -Math.PI / 2); old(() => { box(32.6, 0, 20.6, 0.55, 1.9, 0.95, 'metal', tinted(0xb03a30)); box(32.6, 0, 21.7, 0.6, 1.35, 1.0, 'metal', tinted(0xc6cacd)); }, true);
    mains(() => glow(32.332, 1.82, 20.6, 0.012, 0.045, 0.84, 0xff8a70, 3, 2.6, { ox: -0.3, oy: -0.5 })); // a strip light over its front
    // the empty pool
    box(23.5, FLOOR, 11, 8, 2.0, 6, 'tile', { tint: 0x8fc4c8, skip: 'px nx pz nz ny' }); for (let i = 0; i < 3; i++) box(19.75 + i * 0.45, -1.2, 11, 0.5 + (i ? 0 : 0.0), 0.9 - i * 0.3, 6, 'tile', { tint: 0x8fc4c8 });
    for (const [x, z, w, d] of [[23.5, 8.02, 8, 0.04], [23.5, 13.98, 8, 0.04], [19.52, 11, 0.04, 6], [27.48, 11, 0.04, 6]]) box(x, -1.2, z, w, 1.2, d, 'tile', seen(0x7fb6bc)); for (const [x, z, w, d] of [[23.5, 7.8, 8.8, 0.4], [23.5, 14.2, 8.8, 0.4], [19.3, 11, 0.4, 6], [27.7, 11, 0.4, 6]]) box(x, 0, z, w, 0.05, d, 'concrete', seen(0xd8d8d0));
    for (const [x, z] of [[26.4, 9], [24.8, 12.8]]) tyresM(x, z, 1, -1.2); rubble(25.6, 11.4, 1.2, 0);
    for (const [x, z, r] of [[22, 15.6, 0.2], [25, 6.4, 3.0]]) { const c = Math.cos(r), s = Math.sin(r), leg = (lx, lz, y0, y1, lean = 0) => pipeRun(x + lx * c + (lz + lean) * s, y0, z - lx * s + (lz + lean) * c, x + lx * c + lz * s, y1, z - lx * s + lz * c, 0.02, 0xb7bcc0);
      put('lounger', x, 0, z, r); old(() => { for (const q of [-0.3, 0.3]) { leg(q, -0.62, 0, 0.33); leg(q, 0.62, 0, 0.33); leg(q, 0.98, 0, 0.62, 0.12); pipeRun(x + q * c - 0.76 * s, 0.32, z - q * s - 0.76 * c, x + q * c + 0.76 * s, 0.32, z - q * s + 0.76 * c, 0.02, 0xb7bcc0); } // a steel frame that stands on the ground
      prop('fabric', new T.BoxGeometry(0.65, 0.06, 1.5), mat4(x, 0.36, z, r), 0xb8b2a0); prop('fabric', new T.BoxGeometry(0.65, 0.06, 0.6), mat4(x + Math.sin(r) * 0.95, 0.6, z + Math.cos(r) * 0.95, r, -0.9), 0xb8b2a0); }); clip(x, 0, z, 0.65, 0.4, 1.7, r, 7); }
    vehicle('saloon', 16.4, 6.6, 1.45, { paint: 0x5f7f5c, rust: 0.55, dirt: 0.75, flat: true }); vehicle('pickup', 17.2, 19.6, 0.12, { paint: 0xa88f5c, rust: 0.6, dirt: 0.75, flat: true }); put('dumpster', 14.2, 0, 1.2, 0, { s: [0.98, 0.98, 1] }); old(() => { box(14.2, 0, 1.2, 1.7, 1.25, 1.1, 'metal', tinted(0x3f5a46)); box(14.2, 1.25, 1.2, 1.75, 0.06, 1.15, 'metal', seen(0x2b3f31)); }, true); put('trashbag', 15.55, 0, 0.62, 0.6); put('trashbag', 15.72, 0, 1.24, 2.3, { s: 0.86 });
    lampPost(18.6, 16.9, -0.3); lampPost(29.2, 6.6, 2.6); mains(() => { lamps.push({ x: 20.0, y: 6.1, z: 17.3, color: new T.Color(0xffc890).toArray(), power: 40 }, { x: 27.9, y: 6.1, z: 5.8, color: new T.Color(0xffc890).toArray(), power: 40 }); }); for (const e of emissive.slice(-6)) if (e.color === 0xffd6a0) e.mains = true;
    for (const z of [5.7, 11, 16.3]) mains(() => { lamp(36.6, 2.8, z, 0.5, 0.5, 0xffc080, 5, { k: 3 }); lamp(32, 2.8, z + 1.2, 0.3, 0.3, 0xffd6a0, 3.4, { k: 4 }); lamp(32, 5.95, z + 1.2, 0.3, 0.3, 0xffd6a0, 3.4, { k: 4 }); });
    emer(13.15, 2.75, 14.2, 1, 0, 4); emer(23, 3.25, -0.85, 0, 1, 4); emer(30.98, 2.2, 8.33, -1, 0, 3.4); put('lantern', 33.36, 0.78, 14.12, 0.3); glow(33.36, 0.91, 14.12, 0.07, 0.12, 0.07, 0xffb060, 3, 2, { oy: 0.3, oz: 0.2 }); put('lantern', 39.42, 1.19, 8.0, 0.2); glow(39.42, 1.32, 8.0, 0.07, 0.12, 0.07, 0xffb060, 3, 2, { oy: 0.2 });
    for (const [x, z, w, r] of [[24, 17.4, 2.2, 0.5], [30, 9.8, 1.8, 1.9], [35.8, 12.2, 1.5, 0.2]]) mark('lsblood', x, z, w, w * 0.5, r, 0.045); mark('crackd', 17, 11.5, 3.2, 3.2, 1); mark('oil2', 16.8, 7.8, 2, 2, 1); for (const z of [2.6, 9.6]) mark('line', 15.2, z, 4.2, 0.12, 0);

    /* ================= RADIO YARD ================= */
    // the sniper tower: a clad shaft with stairs up the west side and open edges to climb down (or up)
    const TX = 9, TZ = -17, TY = 5.6; box(TX, 0, TZ, 4, TY - 0.2, 4, 'corr', { tint: 0x74857e, skip: 'ny' }); box(TX, TY - 0.2, TZ, 4.1, 0.2, 4.1, 'wood', { tint: 0x9a8468 }); for (const a of [-1, 1]) for (const b of [-1, 1]) { box(TX + a * 1.96, 0, TZ + b * 1.96, 0.16, 8.3, 0.16, 'metal', { tint: 0x54595c }); }
    for (const y of [1.7, 3.5]) { box(TX, y, TZ + 2.03, 4, 0.12, 0.06, 'metal', seen(0x54595c)); box(TX, y, TZ - 2.03, 4, 0.12, 0.06, 'metal', seen(0x54595c)); box(TX + 2.03, y, TZ, 0.06, 0.12, 4, 'metal', seen(0x54595c)); box(TX - 2.03, y, TZ, 0.06, 0.12, 4, 'metal', seen(0x54595c)); }
    stairs(-1.4, TZ, '+x', 0, TY, 8.4, 1.5, true); box(TX, 8.3, TZ, 5, 0.12, 5, 'corr', { tint: 0x74857e, mats: { py: 'metal' } }); clip(TX, 8.42, TZ, 5, TOP - 8.42, 5);
    for (const s of [-1, 1]) { rail(TX - 2, TZ + s * 1.98, TX - 0.85, TZ + s * 1.98, TY, 0x8a8f86); rail(TX + 0.85, TZ + s * 1.98, TX + 2, TZ + s * 1.98, TY, 0x8a8f86); rail(TX + 1.98, TZ + s * 0.85, TX + 1.98, TZ + s * 2, TY, 0x8a8f86); rail(TX - 1.98, TZ + s * 0.8, TX - 1.98, TZ + s * 2, TY, 0x8a8f86); }
    prop('metal', new T.CylinderGeometry(0.3, 0.36, 0.5, 14), mat4(TX + 1.5, 8.75, TZ + 1.5, 0.6, 1.1), 0x3b3f43); mains(() => glow(TX, 8.18, TZ, 0.3, 0.06, 0.3, 0xffd2a0, 5, 6, { oy: -0.1 })); glow(TX - 1.96, 7.6, TZ + 1.7, 0.1, 0.14, 0.1, 0xff5030, 7, 2.4, { ox: -0.3 });
    // power house, right next to it: its roof is one way down
    const HX = 15.2, HZ = -17; wall('x', HZ - 3, HX - 3, HX + 3, 0, 2.9, 0.25, 'brick', [[HX - 0.8, HX + 0.8, 0, 2.2, 'door']], { tint: 0xb0a095, trim: 0x54595c, mats: { pz: 'plasterIn' } }); wall('x', HZ + 3, HX - 3, HX + 3, 0, 2.9, 0.25, 'brick', [[HX - 0.8, HX + 0.8, 0, 2.2, 'door']], { tint: 0xb0a095, trim: 0x54595c, mats: { nz: 'plasterIn' } });
    for (const s of [-1, 1]) wall('z', HX + s * 2.875, HZ - 2.875, HZ + 2.875, 0, 2.9, 0.25, 'brick', [], { tint: 0xb0a095, mats: { [s > 0 ? 'nx' : 'px']: 'plasterIn' } }); box(HX, 0, HZ, 5.5, 0.03, 5.8, 'concrete', V); box(HX, 2.9, HZ, 6.3, 0.18, 6.3, 'roof', { mats: { ny: 'concrete' } }); crateM(19.3, 0, -15.6, 1.35, 0.1); crateM(19.35, 0, -17.1, 0.9, 0.4);
    put('switchgear', 12.95, 0.03, HZ, Math.PI / 2, { s: [0.99, 1, 1] }); put('swpanel', 17.79, 0.7, HZ, -Math.PI / 2); old(() => { box(12.95, 0.03, HZ, 0.9, 1.7, 2.6, 'metal', tinted(0x5b6b58)); for (let i = 0; i < 5; i++) box(13.42, 0.5 + i * 0.2, HZ, 0.03, 0.06, 2.0, 'metal', seen(0x26292c)); box(17.79, 0.7, HZ, 0.34, 1.4, 1.1, 'metal', tinted(0x6a6f73)); box(17.6, 0.8, HZ, 0.04, 1.2, 0.9, 'metal', seen(0x3b3f43)); }, true); sign('lspower', 17.935, 2.44, HZ, 1.3, 0.62, -Math.PI / 2); sign('danger', 17.935, 1.7, HZ + 1.2, 0.45, 0.45, -Math.PI / 2); for (const z of [-19.2, -14.8]) pipeRun(17.65, 0.4, z, 17.65, 2.9, z, 0.05, 0x9aa0a3);
    put('emlamp', 17.95, 2.05, HZ - 0.95, -Math.PI / 2, { s: [0.62, 0.78, 0.8] }); glow(17.91, 2.05, HZ - 0.95, 0.08, 0.12, 0.2, 0xff5030, 4, 1.5, { ox: -0.9 }); mains(() => lamp(HX, 2.84, HZ, 1.2, 0.25, 0xffe0b0, 7, { k: 4 }));
    // the radio mast
    const MX = -3, MZ = -8; box(MX, 0, MZ, 2.4, 0.5, 2.4, 'concrete'); const leg = (y) => 0.85 - y * 0.024; for (let y = 0.5; y < 29; y += 1.9) { const a = leg(y), b = leg(y + 1.9); for (let i = 0; i < 4; i++) { const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i], q = [[-1, -1], [1, -1], [1, 1], [-1, 1]][(i + 1) % 4]; pipeRun(MX + p[0] * a, y, MZ + p[1] * a, MX + p[0] * b, y + 1.9, MZ + p[1] * b, 0.05, (y / 5.7 | 0) % 2 ? 0xd8d4ca : 0xb0392c); pipeRun(MX + p[0] * a, y, MZ + p[1] * a, MX + q[0] * b, y + 1.9, MZ + q[1] * b, 0.025, 0x8a8f92); } }
    clip(MX, 0.5, MZ, 1.7, 12, 1.7, 0, 1 | 2); glow(MX, 9.2, MZ + 0.75, 0.2, 0.24, 0.2, 0xff2418, 14, 0); glow(MX, 30.2, MZ, 0.34, 0.4, 0.34, 0xff2418, 16, 0); glow(MX, 3.1, MZ + 1.0, 0.16, 0.2, 0.12, 0xff3a26, 9, 7, { oz: 0.4 }); for (const [x, z] of [[-11, -20], [8, -2.2], [-14, -3]]) { cable(MX, 24, MZ, x, 0.4, z, 0.2, 0.02); box(x, 0, z, 0.5, 0.42, 0.5, 'concrete'); }
    const fence = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2)); for (let i = 0; i <= n; i++) cyl('metal', G.lerp(x0, x1, i / n), 0, G.lerp(z0, z1, i / n), 0.04, 2.3, 0x8a8f92, { seg: 6 }); const g = new T.PlaneGeometry(L, 2.1), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * L / 0.8, uv.getY(i) * 2.1 / 0.8); const ry = Math.atan2(-(z1 - z0), x1 - x0); prop('fence', g, mat4((x0 + x1) / 2, 1.12, (z0 + z1) / 2, ry), 0xb8bcbe); pipeRun(x0, 2.25, z0, x1, 2.25, z1, 0.03, 0x8a8f92); clip((x0 + x1) / 2, 0, (z0 + z1) / 2, L, 2.3, 0.08, ry, MOVE); };
    fence(-7, -11.6, -4.4, -11.6); fence(-1.6, -11.6, 1, -11.6); fence(-7, -11.6, -7, -4.6); fence(1, -11.6, 1, -4.6); fence(-7, -4.6, -4.4, -4.6); fence(-1.6, -4.6, 1, -4.6);
    // equipment, trucks, dish
    container(-20.5, -6.2, true, 0, 'teal', { brand: 'halcyon' }); container(27.5, -7.2, true, 0, 'grey', {}); container(28.4, -22.4, true, 0, 'orange', { flip: true, brand: 'norvik' }); container(33, -16.4, false, 0, 'blue', { open: true }); vehicle('lorry', 20.9, -7.2, Math.PI, { paint: 0x963a28, rust: 0.55, dirt: 0.7, flat: true });
    box(-9.8, 0, -23.4, 1.6, 1.0, 1.6, 'concrete'); put('dishbig', -9.8, 1.0, -23.4, Math.atan2(0.55, 0.8)); old(() => { cyl('metal', -9.8, 1.0, -23.4, 0.14, 1.5, 0x8a8f92, { seg: 10 }); kit.dish(-9.65, 2.52, -23.2, 0.55, 0.75, 0.8, 1.7, 0.82, 0xc6cacd); pipeRun(-9.8, 2.44, -23.4, -9.6, 2.6, -23.14, 0.1, 0x54595c); });
    for (const [x, z, r] of [[-12.5, -8.6, 0.1], [4.6, -7.4, 1.2], [21.4, -21.6, 0.6], [-37.4, -7.4, 1.5]]) jerseyM(x, z, r); for (const [x, z, r, l] of [[-9, -17.6, 0.2, 2.6], [24.2, -13.6, 1.3, 2.4], [6.2, -23.2, 0.05, 2.8]]) bagsM(x, z, r, l, 3); for (const [x, z, n] of [[-25.4, -8.4, 4], [35.6, -4.0, 5], [35.7, -4.8, 3], [-38.4, -25.4, 5]]) tyresM(x, z, n); goodsM(-34.6, -3.4, 0.2, 1.1, 0x8f8a78); goodsM(-36.4, -3.6, 0, 0.8, 0x8f8a78); for (const [x, z] of [[14.6, -11.4], [15.3, -11.6], [37.8, -25.2], [-24.2, -24.8]]) barrelM(x, z, R.pick([0x3d5f77, 0x6b7a3a, 0x8a5a2c])); milM(12.4, 0, -4.4, 0.4); milM(12.4, 0.55, -4.4, 0.5); crateM(-14.6, 0, -24.6, 1.2, 0.2); crateM(-13.3, 0, -25, 1.0, 0.5); crateM(37.4, 0, -9.6, 1.2, 0);
    lampPost(-12, -10.4, 0.8); lampPost(19.6, -11.6, 2.2); lampPost(-28.8, -25.2, -1.2); lampPost(34.4, -25.4, 2.4); mains(() => { for (const [x, z] of [[-10.95, -11.5], [18.7, -12.8], [-28.3, -23.8], [33.3, -26.4 + 0.0]]) lamps.push({ x, y: 6.1, z, color: new T.Color(0xffc890).toArray(), power: 44 }); }); for (const e of emissive.slice(-4)) if (e.color === 0xffd6a0) e.mains = true;
    for (const [x, z, w, r] of [[5, -13.4, 2, 0.7], [-24, -4.2, 1.8, 2], [24, -17, 2.2, 1.1]]) mark('lsblood', x, z, w, w * 0.5, r, 0.02);
    emer(-39.85, 2.9, -8, 1, 0, 5); emer(39.85, 2.9, -8, -1, 0, 5); emer(11, 2.9, -26.85, 0, 1, 5); emer(-17, 2.9, -26.85, 0, 1, 5);

    // the bunker under the yard: a room between two stairs
    const BX = -25, BZ = -17; box(BX, -0.35, BZ, 14, 0.35, 10, 'concrete', { mats: { py: 'dirt' }, skip: 'pz nz' }); /* its ends show above the two stairs */ boxes[boxes.length - 1].under = true; /* seen from below as well */ box(BX, FLOOR, BZ, 13.98, 0.02, 9.98, 'concrete', seen(0x8a8c88));
    for (const [x, z, w, d] of [[BX, -21.96, 14, 0.08], [BX, -12.04, 14, 0.08], [-31.96, -15.55, 0.08, 7.1], [-31.96, -21.45, 0.08, 1.1], [-18.04, -18.45, 0.08, 7.1], [-18.04, -12.55, 0.08, 1.1]]) box(x, FLOOR, z, w, -FLOOR - 0.35, d, 'concrete', seen(0xa6a89e)); // lining, up to the slab
    const shaft = (x0, x1, z) => { for (const s of [-1, 1]) box((x0 + x1) / 2, FLOOR, z + s * 0.875, x1 - x0, -FLOOR, 0.05, 'concrete', seen(0xa6a89e)); }; shaft(-18, -13.2, -14); shaft(-36.8, -32, -20); stairs(-18, -14, '+x', FLOOR, 0, 4.79, 1.7); stairs(-32, -20, '-x', FLOOR, 0, 4.79, 1.7);
    for (const s of [-1, 1]) { rail(-18, -14 + s * 0.98, -13.4, -14 + s * 0.98, 0, 0xc9a227); rail(-36.6, -20 + s * 0.98, -32, -20 + s * 0.98, 0, 0xc9a227); } rail(-18.06, -14.98, -18.06, -13.02, 0, 0xc9a227); rail(-31.94, -20.98, -31.94, -19.02, 0, 0xc9a227);
    for (const [x, z] of [[-28.4, -17], [-21.6, -17]]) { box(x, FLOOR, z, 0.5, 2.85, 0.5, 'concrete', { tint: 0x9a9c92 }); sign('hazard', x, FLOOR + 0.5, z + 0.26, 0.5, 0.12); }
    pipeRun(-31.8, -0.6, -12.4, -18.2, -0.6, -12.4, 0.08, 0x8a2b22); pipeRun(-31.8, -0.65, -12.75, -18.2, -0.65, -12.75, 0.05, 0x9aa0a3); pipeRun(-31.7, -0.6, -21.7, -18.2, -0.6, -21.7, 0.09, 0x5b6b58);
    put('rdesk', -30.9, FLOOR, -12.6, Math.PI); put('tallcab', -19, FLOOR, -21.2, 0, { s: [1.167, 0.79, 0.86], color: 0x5f6f5c });
    old(() => { box(-30.9, FLOOR, -12.6, 1.8, 0.85, 0.8, 'metal', tinted(0x5b6b58)); box(-30.9, FLOOR + 0.85, -12.45, 1.5, 0.75, 0.35, 'metal', tinted(0x3b423c)); box(-19.0, FLOOR, -21.2, 1.4, 1.9, 0.7, 'metal', tinted(0x4c5a4a)); }, true); milM(-20.9, FLOOR, -21.4, 0.05); milM(-20.9, FLOOR + 0.55, -21.4, -0.06); barrelM(-18.8, -16.4, 0x6b7a3a, FLOOR); barrelM(-18.8, -17.1, 0x3d5f77, FLOOR);
    glow(-31.3, FLOOR + 1.22, -12.6, 0.48, 0.38, 0.012, 0x66ff9a, 1.8, 1.8, { oz: -0.3 }); glow(-30.5, FLOOR + 1.22, -12.6, 0.48, 0.38, 0.012, 0x66ff9a, 1.5, 0); emer(-25, -0.95, -12.08, 0, -1, 5); emer(-31.92, -0.78, -16, 1, 0, 4); emer(-18.08, -0.78, -19, -1, 0, 4);
    mains(() => { lamp(-28.4, -0.4, -14.6, 1.5, 0.25, 0xe8f0ff, 7, { k: 4 }); lamp(-21.6, -0.4, -19.4, 1.5, 0.25, 0xe8f0ff, 7, { k: 4 }); }); sign('lsexit', -18.09, FLOOR + 2.35, -15.6, 0.9, 0.45, -Math.PI / 2); sign('lsexit', -31.91, FLOOR + 1.9, -18.4, 0.9, 0.45, Math.PI / 2); mark('lsblood', -24.4, -15.4, 1.9, 0.9, 0.6, FLOOR + 0.03);

    /* ================= THE ROAD: only the zombies get there ================= */
    // the big sign, pumps and lorries that show through the windows, over the walls and from the tower
    for (const x of [-7.4, 7.4]) box(x, 0, 25.2, 0.4, 4.4, 0.4, 'metal', { tint: 0xc6cacd }); box(0, 4.4, 25.2, 18, 0.5, 5.6, 'metal', { tint: 0xc9c5b8 }); box(0, 4.42, 28.03, 18.1, 0.46, 0.06, 'metal', seen(0x8a2b22)); for (const x of [-4.6, 4.6]) { box(x, 0, 25.2, 1.5, 0.16, 3.4, 'concrete'); for (const z of [24.3, 26.1]) { put('pump', x, 0.16, z, x < 0 === z < 25 ? 0 : Math.PI, { color: 0xa23a28, s: [0.84, 0.97, 0.86] }); old(() => box(x, 0.16, z, 0.75, 1.7, 0.5, 'metal', { tint: 0xb8432f })); } } mains(() => { for (const x of [-4.6, 4.6]) lamp(x, 4.36, 25.2, 1.0, 0.5, 0xeaf2ff, 14, { k: 4 }); });
    vehicle('lorry', -20.4, 28.2, 0, { paint: 0x44698a, rust: 0.5, dirt: 0.7, flat: true }); vehicle('flatbed', -28.4, 28.2, 0, { L: 11, paint: 0x4a4f50, rust: 0.55, dirt: 0.7 }); vehicle('boxbody', -28.4, 28.2, 0, { L: 11, up: 1.112, paint: 0xc9c5b8, rust: 0.5, dirt: 0.7 }); // the lorry and its trailer
    vehicle('coupe', 17.5, 26.4, 0.3, { paint: 0x7d2f2a, rust: 0.55, dirt: 0.75, flat: true }); vehicle('pickup', 30, 28, -0.2, { paint: 0x4a5257, rust: 0.6, dirt: 0.75, flat: true });
    box(12.2, 0, 24.4, 0.5, 9.4, 0.5, 'metal', { tint: 0x54595c }); box(12.2, 7.0, 24.4, 6.6, 2.2, 0.52, 'metal', seen(0x3a1512)); for (const s of [-1, 1]) sign('lsdiner', 12.2, 8.3, 24.4 + s * 0.27, 6.2, 0.95, s > 0 ? 0 : Math.PI, 0, 0xffffff); sign('lsfuel', 12.2, 7.4, 24.13, 1.6, 0.7, Math.PI);
    mains(() => { for (const y of [6.96, 9.2]) glow(12.2, y, 24.12, 6.6, 0.08, 0.06, 0xff3a5a, 5, y > 8 ? 8 : 0, { neon: 1, oz: -0.8 }); for (const x of [8.92, 15.48]) glow(x, 8.08, 24.12, 0.08, 2.3, 0.06, 0xff3a5a, 5, 0, { neon: 1 }); });
    // neon and names on the buildings, facing the places people walk
    box(-26.5, 5.62, -1.05, 12, 1.5, 0.2, 'metal', seen(0x26323a)); sign('lsgarage', -26.5, 6.37, -1.17, 9.6, 1.44, Math.PI); mains(() => { for (const y of [5.66, 7.1]) glow(-26.5, y, -1.2, 12, 0.07, 0.06, 0x46d8ff, 5, y > 6 ? 9 : 0, { oz: -0.8 }); /* these two burn steadily: no neon buzz */ });
    box(30.9, 6.2, 11, 0.25, 1.5, 11, 'metal', seen(0x2a2630)); sign('lsmotel', 30.76, 6.95, 11, 9.4, 1.4, -Math.PI / 2); mains(() => { for (const y of [6.24, 7.66]) glow(30.74, y, 11, 0.06, 0.07, 11, 0xff7ad0, 5, y > 7 ? 9 : 0, { neon: 1, ox: -0.8 }); glow(32.8, 2.98, 0.6, 0.05, 0.05, 2.3, 0x7dff9a, 5, 2.4, { neon: 1, ox: -0.4 }); glow(32.8, 2.12, 0.6, 0.05, 0.05, 2.3, 0x7dff9a, 5, 0, { neon: 1 }); });
    box(0, 3.6, -1.05, 9, 1.3, 0.16, 'metal', seen(0x2a2f33)); sign('lsradio', 0, 4.25, -1.15, 7.8, 1.17, Math.PI); mains(() => glow(0, 3.64, -1.18, 9, 0.06, 0.05, 0xffb03a, 5, 6, { neon: 1, oz: -0.8 })); sign('lsopen', 10.9, 2.9, 9.42, 1.3, 0.62); mains(() => glow(10.9, 2.55, 9.45, 1.3, 0.05, 0.04, 0xff3a5a, 6, 2.6, { neon: 1, oz: 0.4 }));
    // bare trees and poles at the edge of the light
    const tree = (x, z, h) => { let a = [x, 0, z]; const br = (p, dx, dy, dz, l, r, n) => { const q = [p[0] + dx * l, p[1] + dy * l, p[2] + dz * l]; pipeRunW(p, q, r); if (n) for (let i = 0; i < 3; i++) br(q, G.clamp(dx + R.range(-0.7, 0.7), -1, 1), dy * R.range(0.5, 0.95), G.clamp(dz + R.range(-0.7, 0.7), -1, 1), l * R.range(0.55, 0.75), r * 0.6, n - 1); }; br(a, R.range(-0.1, 0.1), 1, R.range(-0.1, 0.1), h * 0.4, 0.16, 3); };
    const pipeRunW = (p, q, r) => { const a = new T.Vector3(...p), b = new T.Vector3(...q), d = b.clone().sub(a), L = d.length(); prop('wood', new T.CylinderGeometry(r * 0.7, r, L, 5, 1, true), new T.Matrix4().compose(a.add(b).multiplyScalar(0.5), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()), new T.Vector3(1, 1, 1)), 0x4a4038); };
    for (const [x, z, h] of [[-52, 14, 9], [-50, -12, 11], [51, 6, 10], [50, -20, 9], [-30, -37, 10], [-6, -38, 12], [18, -36, 9], [37, -37, 11], [-40, 38, 10], [24, 38, 11], [44, 36, 9], [-12, 39, 12]]) old(() => tree(x, z, h));
    // the trees: some dead, some still with leaves. The second row stands outside the fence, where nobody gets
    { const H = { tree_a: 9, tree_b: 10.5, tree_c: 7.2, bare_a: 9.5, bare_b: 8 }; for (const [kind, x, z, h, ry] of [['tree_a', -52, 14, 9, 0.4], ['bare_a', -50, -12, 11, 2.1], ['tree_c', 51, 6, 8.6, 1.2], ['bare_b', 50, -20, 9, 0.3], ['tree_b', -30, -37, 10, 5.1], ['bare_a', -6, -38, 12, 4.0], ['tree_a', 18, -36, 9, 3.3], ['tree_c', 37, -37, 9, 0.2], ['bare_b', -40, 38, 10, 2.6], ['tree_b', 24, 38, 11, 1.0], ['bare_a', 44, 36, 9, 5.5], ['tree_a', -12, 39, 11, 2.2],
      ['tree_c', -49.8, 26, 8, 3.0], ['bare_a', -51, 31.5, 10, 1.1], ['tree_a', 50.6, 20.4, 9, 5.8], ['bare_b', 49.6, -8.4, 8, 4.4], ['tree_a', -44, -44, 10, 1.6], ['bare_a', -15, -42.5, 9, 3.6], ['tree_b', 30, -45, 10, 4.7], ['bare_b', 44.6, -42.6, 9, 1.9], ['tree_b', 13.4, 39.6, 9, 2.9], ['tree_c', -26, 40.4, 7, 5.0]]) put(kind, x, 0, z, ry, { s: h / H[kind] }); }

    /* ================= THINGS PEOPLE BUY AND USE ================= */
    // Everything here is drawn as part of the map. The rules and prices are in last-stop.js and last-stop-settings.js.
    const board = (x, y, z, ry) => { const c = Math.cos(ry), s = Math.sin(ry); for (let i = 0; i < 4; i++) put('plank', x, y + 0.094 + i * 0.1875, z, ry + (i % 2 ? Math.PI : 0), { s: [1.7 / 1.91, 0.91, 1.05] }); old(() => box(x, y, z, 1.7, 0.75, 0.05, 'wood', { ry, col: false, tint: 0x6b4a34, local: true })); for (const q of [-0.42, 0.42]) box(x + s * 0.05 + q * c, y + 0.36, z + c * 0.05 - q * s, 0.05, 0.05, 0.12, 'metal', { ry, col: false, tint: 0x54595c, local: true }); };
    const machine = (x, z, ry) => clip(x, 0, z, 1.15, 2.05, 0.8, ry, 7); // a vending machine: only what one bumps into. What it looks like is in last-stop-view.js
    // a battery lamp over each gun on the wall
    glow(7.0, 2.3, 9.53, 1.3, 0.05, 0.07, 0xffdca8, 3, 2.6, { oy: -0.12, oz: 0.25 }); glow(-20.5, 2.3, -0.73, 1.3, 0.05, 0.07, 0xffdca8, 3, 2.6, { oy: -0.12, oz: 0.25 }); glow(13.27, 2.3, 4.0, 0.07, 0.05, 1.3, 0xffdca8, 3, 2.6, { oy: -0.12, ox: 0.25 });
    board(7.0, 1.35, 9.46, 0); board(-20.5, 1.35, -0.8, 0); board(13.2, 1.35, 4.0, Math.PI / 2);
    machine(-39.35, 9.6, Math.PI / 2); machine(29.4, 22.4, Math.PI);
    // the upgrade machine: a press on a steel table, lit from inside
    { const x = -25, z = -21.3, y = FLOOR; put('overhaul', x, y, z); old(() => { box(x, y, z, 2.6, 0.95, 1.1, 'metal', { tint: 0x4a4f55 }); box(x, y + 0.95, z, 2.7, 0.07, 1.2, 'metal', seen(0x26292c)); for (const s of [-1, 1]) { box(x + s * 1.1, y + 1.02, z - 0.1, 0.35, 1.25, 0.6, 'metal', { tint: 0x5f4a86 }); for (let i = 0; i < 3; i++) cyl('metal', x + s * 1.1, y + 1.2 + i * 0.3, z - 0.1, 0.24, 0.1, 0xc9a227, { seg: 14 }); } box(x, y + 2.1, z - 0.1, 2.5, 0.3, 0.65, 'metal', { tint: 0x3a3f45 }); cyl('metal', x, y + 1.62, z - 0.1, 0.16, 0.5, 0xb8bcbe, { seg: 12 }); }, true); sign('lsup', x, y + 2.26, z + 0.24, 1.9, 0.24); }
    mains(() => { glow(-38.995, 1.834, 9.6, 0.008, 0.1, 0.9, 0x46d8ff, 1, 3.2, { ox: 0.675 }); glow(29.4, 1.834, 22.045, 0.9, 0.1, 0.008, 0xff4a4a, 1, 3.2, { oz: -0.685 }); /* the light of the two vending machines; the tubes are behind their name boards */ glow(-25, FLOOR + 1.08, -21.4, 1.5, 0.06, 0.5, 0xb060ff, 3.2, 4, { oy: 0.4, oz: 0.8 }); });
    const D = P.DOORS, use = [
      { id: 'garage', t: 'door', x: -13, y: 0, z: 14.2, axis: 'z', w: 2, h: 2.4, thick: 0.34, joins: ['diner', 'garage'], name: 'Garage' }, { id: 'motel', t: 'door', x: 13, y: 0, z: 14.2, axis: 'z', w: 2, h: 2.4, thick: 0.34, joins: ['diner', 'motel'], name: 'Motel' },
      { id: 'garageGate', t: 'door', x: -27, y: 0, z: -1, axis: 'x', w: 3.2, h: 3, thick: 0.34, joins: ['garage', 'yard'], name: 'Radio Yard' }, { id: 'motelGate', t: 'door', x: 23, y: 0, z: -1, axis: 'x', w: 3.2, h: 3, thick: 0.34, joins: ['motel', 'yard'], name: 'Radio Yard' },
      { id: 'ar', t: 'gun', x: 7.0, y: 1.7, z: 9.5, nx: 0, nz: 1 }, { id: 'shotgun', t: 'gun', x: -20.5, y: 1.7, z: -0.76, nx: 0, nz: 1 }, { id: 'smg', t: 'gun', x: 13.24, y: 1.7, z: 4.0, nx: 1, nz: 0 },
      { id: 'reload', t: 'perk', x: -38.9, y: 1.2, z: 9.6, nx: 1, nz: 0 }, { id: 'health', t: 'perk', x: 29.4, y: 1.2, z: 21.95, nx: 0, nz: -1 },
      { id: 'power', t: 'power', x: 17.55, y: 1.4, z: HZ, nx: -1, nz: 0 }, { id: 'upgrade', t: 'upgrade', x: -25, y: FLOOR + 1.2, z: -20.7, nx: 0, nz: 1 },
    ]; for (const u of use) if (u.t === 'door') { u.price = D[u.id]; u.nx = u.axis === 'z' ? 1 : 0; u.nz = u.axis === 'z' ? 0 : 1; }

    const spawns = [[-3, 14.4], [0.8, 14.2], [-8.6, 14.4], [5.4, 13.6], [8.6, 14.8], [-11, 14.8]].map(([x, z]) => ({ x, z, y: 0 }));
    const hot = [[-6, 14.5], [3, 14.5], [9, 12.5], [-3, 7.5], [8, 7.6], [-11, 10.6], [-28.3, 9], [-37, 5], [-37, 16.5], [-18.6, 14], [-28, 2.4], [17, 14], [22, 5], [30, 11], [36, 6.6], [36, 11], [36.5, 16], [32, 11, 3.03], [24, 20], [-28, -5], [-34, -14], [-12, -20], [-25, -15, FLOOR], [3, -20], [9, -17, TY], [15, -12.6], [24, -11], [36, -20], [23, -4], [0, -13]].map(([x, z, y]) => ({ x, z, y: y || 0 }));
    for (const k in props) props[k].base = props[k].pos.length / 3;
    extinguisher(3.2, 5.15, 0, 0.8); extinguisher(-13.15, 16.2, -Math.PI / 2, 0.8);
    if (G.dress) G.dress.stop(kit, { world, windows, emissive, floor: FLOOR }); // pipes, trim and wear, only to look at (map-details.js)
    for (const k in props) props[k] = weld(props[k]);
    props.zcage = G.vehicleCage(vehicles); props.zprops = G.propCage(kit.placed);
    return { id: 'stop', placed: kit.placed, spare: kit.spare, world, boxes, props, vehicles, lamps, glass, windows, barrels, shafts, emissive, flags: [], spawns, hot, use, floor: FLOOR };
  };
})();
