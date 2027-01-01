// range-map.js - the Shooting Range: a covered firing line, six lanes with targets from 10 to 300 metres, and a wall that shows bullet holes.
// Everything solid is here. The targets, dummies, signs and buttons are in range.js. You shoot towards +Z; the firing line is at z = 0, so z is the distance.
(function () {
  const G = globalThis.G;
  // distance: metres from the firing line. x: middle of the lane.
  G.RANGE = {
    LANES: [10, 25, 50, 100, 200, 300].map((distance, i) => ({ distance, x: 12.5 - i * 7 })), LANE_WIDTH: 7,
    WALL: { x: 22, z: 15, w: 9, h: 6 },                     // the wall that shows bullet holes: its middle, distance, width and height
    KNIFE: [{ x: 26.2, z: -3.2, kind: 'player' }, { x: 26.2, z: -5.6, kind: 'zombie' }, { x: 26.0, z: -1.3, kind: 'tank' }], // three dummies next to the players, for the knife. The Tank is there for the fire axe
    MELEE: [[22.1, -5.0], [21.9, -4.1], [21.9, -5.9], [21.4, -3.5], [21.4, -6.5], [23.5, -4.5], [23.5, -5.5]].map(([x, z]) => ({ x, z })), // a group of zombies in a half circle for the melee weapons. From its middle (20.2, -5.0) five of them are in reach
    SPAWN: { x: 5.5, y: 0.12, z: -1.9, yaw: Math.PI },
    SIDE: 28, END: 322, BACK: -9,
  };

  G.buildRange = () => {
    const S = G.RANGE, R = G.rng(90210), world = new G.World(-36, -16, 72, 352, 2), kit = G.mapKit(world, R);
    const { boxes, props, lamps, glass, windows, barrels, shafts, emissive, box, wall, lamp, container, crate, milCrate, goods, jersey, sandbags, tyres, cone, lampPost, vehicles, extinguisher, weld } = kit;
    const X = S.SIDE, END = S.END, edge = (i) => 16 - i * S.LANE_WIDTH; // borders between the lanes: 16, 9, 2 ... -26

    /* ================= GROUND ================= */
    boxes.push({ x: 0, y: -0.5, z: (END + 10 - 12) / 2, w: 68, h: 0.5, d: END + 22, mat: 'sand', ry: 0, tint: 0xf4e6c6, mats: null, skip: 'px nx pz nz ny', off: 0 });

    /* ================= THE FIRING LINE ================= */
    box(0, 0, -4.1, X * 2, 0.12, 9.8, 'pave', { tint: 0xd8d3c6 });
    const cream = 0xe9d7b4, green = 0x3f5a4c;
    wall('x', S.BACK, -X, X, 0.12, 3.6, 0.3, 'plaster', [[-20, -17.6, 1.1, 2.4, 'none'], [-9, -6.6, 1.1, 2.4, 'none'], [6.6, 9, 1.1, 2.4, 'none'], [17.6, 20, 1.1, 2.4, 'none']], { tint: cream, mats: { pz: 'plasterIn' } });
    for (const x of [-18.8, -7.8, 7.8, 18.8]) { box(x, 1.22, S.BACK, 2.4, 1.3, 0.1, 'metal', { tint: 0x5b6d70 }); for (let i = 0; i < 6; i++) box(x, 1.3 + i * 0.2, S.BACK + 0.08, 2.3, 0.05, 0.08, 'metal', { tint: 0x7d8d8e, col: false }); } // shutters
    for (const s of [-1, 1]) { wall('z', s * (X - 0.15), S.BACK + 0.15, 0.6, 0.12, 3.6, 0.3, 'plaster', [], { tint: cream, mats: { [s > 0 ? 'nx' : 'px']: 'plasterIn' } }); }
    box(0, 0.12, S.BACK + 0.22, X * 2 - 0.6, 1.05, 0.1, 'wood', { tint: 0x9a7b56, skip: 'nz' }); box(0, 1.17, S.BACK + 0.24, X * 2 - 0.6, 0.06, 0.16, 'wood', { tint: 0x6d5238, col: false });
    // roof on posts, with beams under it
    box(0, 3.72, -4, X * 2 + 0.8, 0.22, 11.2, 'corr', { tint: 0x8fa39b, mats: { ny: 'plasterIn' }, under: true }); box(0, 3.38, 1.35, X * 2 + 0.76, 0.62, 0.16, 'wood', { tint: 0x6d5238 });
    for (let i = 0; i <= 6; i++) { const x = i < 6 ? edge(i) : -26; box(x, 0.12, 0.98, 0.24, 3.6, 0.24, 'wood', { tint: 0x7d6044 }); box(x, 3.5, -4, 0.18, 0.22, 10, 'wood', { tint: 0x7d6044, col: false }); }
    for (const x of [27.6, -27.6]) box(x, 0.12, 0.98, 0.24, 3.6, 0.24, 'wood', { tint: 0x7d6044 });
    for (let x = -24; x <= 24; x += 8) { for (const z of [-1.4, -4.4, -7.2]) lamp(x + 1.5, 3.36, z, 1.5, 0.22, 0xfff0d8, 15, { k: 3.2 }); }
    // a counter for every lane; between them you can walk out onto the field
    const counter = (x, w) => { box(x, 0.12, 0.62, w, 0.86, 0.5, 'wood', { tint: 0x8d6d4a }); box(x, 0.98, 0.6, w + 0.12, 0.06, 0.66, 'wood', { tint: 0xb8946a }); box(x, 0.12, 0.62, w + 0.04, 0.1, 0.54, 'metal', { tint: 0x3a3d40, col: false }); };
    for (const l of S.LANES) counter(l.x, 4.4); counter(S.WALL.x, 7.4);
    for (let i = 0; i < 6; i++) box(edge(i + 1), 0.12, -0.55, 0.1, 1.9, 1.5, 'wood', { tint: green }); // screens between the places
    box(edge(0), 0.12, -0.55, 0.1, 1.9, 1.5, 'wood', { tint: green });
    // things along the back wall
    for (const [x, t] of [[-23, 0x5c6b46], [-13, 0x6b5a3c], [13, 0x5c6b46]]) { milCrate(x, 0.12, -8.1, 0, t); milCrate(x + 0.2, 0.56, -8.1, 0.06, t); milCrate(x + 1.7, 0.12, -8.05, -0.05, t); }
    for (const x of [-3.5, 3.6]) { box(x, 0.12, -7.6, 2.6, 0.44, 0.5, 'wood', { tint: 0xa07d55 }); box(x, 0.56, -7.6, 2.7, 0.05, 0.56, 'wood', { tint: 0xb8946a, col: false }); }
    // the table the guns lie on
    box(0, 0.12, -5.1, 4.6, 0.8, 1.1, 'wood', { tint: 0x8d6d4a }); box(0, 0.92, -5.1, 4.8, 0.06, 1.3, 'fabric', { tint: 0x4f5f4a });

    /* ================= THE FIELD ================= */
    // kerbs between the lanes, and a white line at every distance
    for (let i = 0; i <= 6; i++) { const far = Math.min(END - 2, Math.max(i ? S.LANES[i - 1].distance : 16, i < 6 ? S.LANES[i].distance : 0) + 6); box(edge(i), 0, (2 + far) / 2, 0.14, 0.1, far - 2, 'concrete', { tint: 0xd9d4c8 }); }
    const across = (l) => { const w = S.LANE_WIDTH - 0.3; // two posts and a beam: the board with the distance stands on it, and the moving target hangs from it
      for (const s of [-1, 1]) { box(l.x + s * 3.2, 0, l.distance + 0.5, 0.18, 4, 0.18, 'wood', { tint: 0x6d5238 }); box(l.x + s * 3.2, 0, l.distance + 0.5, 0.5, 0.3, 0.5, 'concrete', { tint: 0xc9c4b8 }); }
      box(l.x, 3.82, l.distance + 0.5, w, 0.18, 0.2, 'wood', { tint: 0x6d5238 }); box(l.x, 3.72, l.distance + 0.42, w - 0.5, 0.1, 0.08, 'metal', { tint: 0x3a3d40, col: false });
      const W = G.rangeBoard(l), bw = W.w, bh = W.h; for (const s of [-1, 1]) box(l.x + s * bw * 0.36, 4, l.distance + 0.6, 0.14, bh + 0.1, 0.12, 'wood', { tint: 0x6d5238 }); box(l.x, 4.08, l.distance + 0.5, bw, bh, 0.08, 'wood', { tint: 0xf2efe4, skip: 'nz' });
      box(l.x + 2.4, 0, l.distance, 0.62, 0.16, 0.4, 'concrete', { tint: 0xc9c4b8 }); box(l.x - 2.4, 0, l.distance - 0.42, 0.9, 0.34, 0.12, 'wood', { tint: 0x8d6d4a }); for (const s of [-1.2, 1.2]) box(l.x + s, 0, l.distance, 0.7, 0.06, 0.7, 'metal', { tint: 0x4a4e50 }); };
    for (const l of S.LANES) across(l);
    // the wall for bullet holes. Its front is drawn by range.js
    { const w = S.WALL; box(w.x, 0, w.z + 0.25, w.w, w.h, 0.5, 'concrete', { tint: 0xc9c4b8, skip: 'nz' }).ref = { kind: 'holes' }; for (const s of [-1, 1]) { box(w.x + s * (w.w / 2 + 0.16), 0, w.z + 0.25, 0.32, w.h + 0.2, 0.7, 'concrete', { tint: 0xa9a498 }); box(w.x + s * (w.w / 2 - 0.6), 0, w.z + 1.1, 0.4, w.h * 0.6, 1.2, 'concrete', { tint: 0xa9a498 }); } box(w.x, w.h, w.z + 0.25, w.w, 0.2, 0.7, 'concrete', { tint: 0xa9a498 }); }
    sandbags(22, 12.2, 0, 7.6, 2);
    // walls along both sides, a wall of railway sleepers at the end
    for (const s of [-1, 1]) for (let z = 0.6; z < END; z += 20) { const d = Math.min(20, END - z); box(s * (X + 0.2), 0, z + d / 2, 0.4, 3.4, d, 'concrete', { tint: 0xcfc8b8 }); box(s * (X + 0.2), 3.4, z + d / 2, 0.6, 0.16, d, 'concrete', { tint: 0xa9a498 }); box(s * (X - 0.08), 0, z + 0.3, 0.3, 3.6, 0.5, 'concrete', { tint: 0xa9a498 }); }
    for (let i = 0; i < 7; i++) { const x = -24 + i * 8; box(x, 0, END + 0.5, 8, 9, 1, 'wood', { tint: [0x8a7053, 0x7d6549, 0x94795a][i % 3] }); box(x - 4, 0, END - 0.1, 0.5, 9.6, 0.5, 'wood', { tint: 0x5d4833 }); } box(28, 0, END - 0.1, 0.5, 9.6, 0.5, 'wood', { tint: 0x5d4833 });
    // two fire extinguishers to shoot at: one behind the firing line, one on the left wall 20 m out
    extinguisher(10.6, S.BACK + 0.15, 0, 1.3); extinguisher(-(X - 0.23), 20.9, Math.PI / 2, 1.1);
    // odds and ends on the field, all of them beside the lines of fire
    for (const s of [-1, 1]) for (let z = 40; z < 300; z += 52) { lampPost(s * (X - 0.9), z, s > 0 ? Math.PI : 0, false); }
    container(23.6, 46, false, 0, 'green'); container(23.8, 72, false, 0, 'blue'); container(23.7, 78.4, false, 0, 'red'); container(23.8, 75, false, 1, 'grey', { lift: 0.03 }); container(23.8, 150, false, 0, 'orange'); container(23.5, 176, true, 0, 'green'); container(23.6, 232, false, 0, 'blue');
    for (const z of [30, 34.4, 104, 108.4, 200]) jersey(24, z, Math.PI / 2 + R.range(-0.1, 0.1)); for (const [x, z, n] of [[26.6, 58, 5], [26.3, 60, 3], [25.6, 124, 6], [26.6, 126, 4], [18.6, 30, 3]]) tyres(x, z, n);
    for (const [x, z] of [[22.4, 36], [23.9, 37.2], [22.3, 90], [23.8, 91.5], [22.6, 210]]) crate(x, 0, z, 1.1, R.range(-0.4, 0.4)); crate(22.7, 1.11, 90.3, 0.9, 0.3); goods(25, 118, 0.1, 1.3); goods(22.6, 132, -0.2, 1.1, 0x8f9fa6); for (const [x, z] of [[18, 4], [26, 4], [18, 11], [26, 11]]) cone(x, z);
    for (const k in props) props[k].base = props[k].pos.length / 3; for (const k in props) props[k] = weld(props[k]); props.zcage = G.vehicleCage(vehicles); props.zprops = G.propCage(kit.placed);
    world.within = (x, z) => Math.abs(x) < X && z > S.BACK && z < END;
    return { id: 'range', placed: kit.placed, spare: kit.spare, world, boxes, props, vehicles, lamps, glass, windows, barrels, shafts, emissive, flags: [], spawns: [S.SPAWN], hot: [], shade: { x0: -29, x1: 29, z0: -10, z1: 56, y0: 0, y1: 5 } };
  };
  G.MATS.sand = { s: 4, a: [0.3, 0.25, 0.18] };
  // Size of the board with the distance on it: bigger further away, so it can be read from the firing line.
  G.rangeBoard = (l) => { const w = Math.min(6.6, 1.9 + l.distance * 0.03); return { w, h: w * 0.42 }; };
})();
