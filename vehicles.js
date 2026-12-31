// vehicles.js - every car, lorry and trailer: which ones there are, what of them stops players and bullets, and how they are drawn.
// The shapes come from vehicles.glb (made in Blender). The server and the light baker load this file too, but only use its first half.
// Positions: the front of a vehicle is at +x, its wheels stand on y = 0.
(function () {
  const G = globalThis.G, T = globalThis.THREE, PI = Math.PI, clamp = G.clamp;

  /* ================= the kinds =================
     set: which pictures it uses. hull: solid steps [from x, to x, from y, to y, half width, middle z] measured from the model. wheels: [x, distance from the middle, radius, 1 = double tyres].
     lamps: [front x, y, z, back x, y, z]. native: half the length of a trailer as it was modelled; the game stretches its middle. */
  const K = (G.VEHICLES = {
    saloon: { set: 'A', x: [-2.28, 2.26], H: 1.43, W: 0.79, under: 0.39, wheels: [[1.277, 0.722, 0.342], [-1.208, 0.722, 0.342]], lamps: [2.24, 0.66, 0.56, -2.27, 0.7, 0.58],
      hull: [[-2.28, 2.26, 0.39, 0.66, 0.77], [-2.17, 2.1, 0.66, 0.92, 0.77], [-1.42, 0.72, 0.92, 1.06, 0.74], [-1.26, 0.55, 1.06, 1.2, 0.7], [-1.1, 0.38, 1.2, 1.34, 0.65], [-1.0, 0.22, 1.34, 1.43, 0.6]] },
    hatch: { set: 'A', x: [-2.14, 2.13], H: 1.42, W: 0.8, under: 0.22, wheels: [[1.342, 0.691, 0.293], [-1.283, 0.691, 0.293]], lamps: [2.05, 0.62, 0.56, -2.05, 0.78, 0.6],
      hull: [[-2.14, 2.13, 0.22, 0.66, 0.78], [-2.03, 1.9, 0.66, 0.85, 0.78], [-1.98, 1.42, 0.85, 0.97, 0.78], [-1.88, 0.9, 0.97, 1.1, 0.71], [-1.65, 0.68, 1.1, 1.23, 0.66], [-1.44, 0.47, 1.23, 1.34, 0.6], [-1.15, 0.25, 1.34, 1.42, 0.55]] },
    coupe: { set: 'A', x: [-2.2, 2.17], H: 1.32, W: 0.82, under: 0.16, wheels: [[-1.252, 0.745, 0.321], [1.424, 0.745, 0.321]], lamps: [2.1, 0.55, 0.6, -2.17, 0.72, 0.6],
      hull: [[-2.2, 2.17, 0.16, 0.6, 0.8], [-2.14, 1.95, 0.6, 0.77, 0.8], [-2.08, 1.3, 0.77, 0.9, 0.8], [-1.74, 0.9, 0.9, 1.03, 0.65], [-1.32, 0.68, 1.03, 1.14, 0.58], [-1.12, 0.45, 1.14, 1.24, 0.53], [-0.88, 0.22, 1.24, 1.32, 0.48], [-2.08, -1.9, 0.9, 1.05, 0.6]] },
    pickup: { set: 'A', x: [-2.48, 2.47], H: 1.69, W: 0.82, under: 0.3, wheels: [[1.542, 0.752, 0.331], [-1.3, 0.752, 0.331]], lamps: [2.42, 0.82, 0.6, -2.46, 0.85, 0.68], bed: [-2.3, -0.8, 0.77],
      hull: [[-2.48, 2.47, 0.3, 0.77, 0.79], [-0.8, 2.36, 0.77, 1.1, 0.79], [-0.8, 1.55, 1.1, 1.24, 0.77], [-0.79, 1.04, 1.24, 1.4, 0.7], [-0.77, 0.74, 1.4, 1.55, 0.64], [-0.73, 0.42, 1.55, 1.69, 0.57],
        [-2.38, -0.8, 0.77, 1.17, 0.035, 0.735], [-2.38, -0.8, 0.77, 1.17, 0.035, -0.735], [-2.38, -2.28, 0.77, 1.17, 0.7]] },
    lorry: { set: 'B', x: [-4.02, 1.5], H: 2.95, W: 1.2, under: 0.42, wheels: [[0.2, 1, 0.5], [-1.9, 1, 0.5, 1], [-3.1, 1, 0.5, 1]], lamps: [1.48, 0.8, 0.85, -4.05, 0.72, 0.95], cab: [-1.1, 1.45],
      hull: [[-1.1, 1.47, 0.42, 1.3, 1.17], [-1.1, 1.42, 1.3, 1.95, 1.1], [-1.1, 1.3, 1.95, 2.7, 1.08], [-1.08, 1.1, 2.7, 2.95, 1.02], [-1.3, -1.1, 0.62, 2.9, 0.75], [-4.02, -1.1, 0.62, 0.88, 0.47], [-4.02, -3.94, 0.62, 0.86, 1.15]] },
    flatbed: { set: 'B', native: 5, L: 10, H: 1.1, W: 1.24, under: 0.93, axles: 2, hull: [[-9, 9, 0.93, 1.1, 1.24], [-9, 9, 0.7, 0.93, 0.5]] },
    boxbody: { set: 'C', native: 5.5, L: 11, H: 2.7, W: 1.25, under: 0, hull: [[-9, 9, 0, 2.7, 1.25]] },
    // Only seen from far away, outside the walls.
    longnose: { set: 'B', x: [-4.27, 3.1], H: 3.0, W: 1.1, under: 0.44, wheels: [[2.05, 1, 0.5], [-2.3, 1, 0.5, 1], [-3.4, 1, 0.5, 1]], lamps: [2.98, 1.02, 0.9, -4.3, 0.72, 0.95] },
    tank: { set: 'C', native: 3.5, L: 7, H: 2.0, W: 1.2, under: 0 },
    estate: { set: 'C', x: [-2.28, 2.26], H: 1.6, W: 0.79, under: 0.39, wheels: [[1.277, 0.722, 0.342], [-1.208, 0.722, 0.342]], lamps: [2.24, 0.66, 0.56, -2.27, 0.7, 0.58] },
    van: { set: 'C', x: [-2.45, 2.45], H: 2.0, W: 0.97, under: 0.3, wheels: [[-1.5, 0.774, 0.377], [1.479, 0.774, 0.377]], lamps: [2.36, 0.72, 0.7, -2.45, 0.9, 0.8] },
    offroad: { set: 'C', x: [-2.03, 2.21], H: 1.76, W: 0.9, under: 0.4, wheels: [[1.47, 0.7, 0.36], [-1.097, 0.7, 0.36]], lamps: [2.05, 0.84, 0.55, -2.0, 0.8, 0.7] },
    covered: { set: 'C', x: [-2.19, 2.19], H: 1.41, W: 0.89, under: 0.2 },
    camper: { set: 'C', x: [-2.87, 2.87], H: 2.72, W: 1.08, under: 0.3 },
    coach: { set: 'C', x: [-5.2, 5.38], H: 3.12, W: 1.26, under: 0.4, wheels: [[2.776, 1.026, 0.473], [-2.504, 1.026, 0.473]], lamps: [5.25, 0.85, 0.95, -5.2, 1.1, 1.0] },
    // Not vehicles for the road, but made and drawn the same way. Seventh number of a step: 1 = stops only people, 2 = only bullets, 3 = both, but no light and no view.
    forklift: { set: 'D', x: [-1.47, 2.24], H: 2.1, W: 0.56, under: 0, wheels: [[0.53, 0.515, 0.285], [-1.25, 0.54, 0.23]], skin: 0.005,
      hull: [/* weight at the back, hood, floor, dashboard, seat */ [-1.46, -1.02, 0.16, 0.97, 0.55], [-1.02, -0.42, 0.16, 0.8, 0.55], [-0.42, -0.25, 0.16, 0.62, 0.55], [-0.25, 0.72, 0.16, 0.43, 0.44], [0.3, 0.37, 0.43, 1.07, 0.5], [-0.02, 0.3, 0.43, 1.05, 0.11], [-0.98, -0.5, 0.8, 0.96, 0.24], [-0.98, -0.84, 0.96, 1.34, 0.22],
        /* roll cage: posts and roof bars, bullets fly between them */ [-1.14, -1.03, 0.95, 1.93, 0.03, 0.54, 2], [-1.14, -1.03, 0.95, 1.93, 0.03, -0.54, 2], [0.238, 0.388, 0.6, 0.925, 0.05, 0.52, 2], [0.238, 0.388, 0.6, 0.925, 0.05, -0.52, 2], [0.143, 0.293, 0.925, 1.25, 0.05, 0.52, 2], [0.143, 0.293, 0.925, 1.25, 0.05, -0.52, 2], [0.048, 0.198, 1.25, 1.575, 0.05, 0.52, 2], [0.048, 0.198, 1.25, 1.575, 0.05, -0.52, 2], [-0.047, 0.103, 1.575, 1.9, 0.05, 0.52, 2], [-0.047, 0.103, 1.575, 1.9, 0.05, -0.52, 2], [-1.135, -1.065, 1.93, 1.985, 0.58, 0, 2], [-0.015, 0.055, 1.93, 1.985, 0.58, 0, 2], [-1.07, -0.01, 1.93, 1.985, 0.028, 0.565, 2], [-1.07, -0.01, 1.93, 1.985, 0.028, -0.565, 2], [-1.07, -0.01, 1.944, 1.98, 0.016, 0.115, 2], [-1.07, -0.01, 1.944, 1.98, 0.016, -0.115, 2], [-1.07, -0.01, 1.944, 1.98, 0.016, 0.23, 2], [-1.07, -0.01, 1.944, 1.98, 0.016, -0.23, 2], [-1.07, -0.01, 1.944, 1.98, 0.016, 0.345, 2], [-1.07, -0.01, 1.944, 1.98, 0.016, -0.345, 2], [-1.07, -0.01, 1.944, 1.98, 0.016, 0.455, 2], [-1.07, -0.01, 1.944, 1.98, 0.016, -0.455, 2], [-1.07, -0.01, 1.944, 1.98, 0.016, 0, 2],
        /* mast */ [0.735, 0.87, 0.1, 2.15, 0.045, 0.285, 2], [0.735, 0.87, 0.1, 2.15, 0.045, -0.285, 2], [0.77, 0.83, 0.16, 2.1, 0.03, 0.175, 2], [0.77, 0.83, 0.16, 2.1, 0.03, -0.175, 2], [0.72, 0.86, 0.1, 0.22, 0.3, 0, 2], [0.72, 0.75, 1, 1.1, 0.31, 0, 2], [0.735, 0.85, 2.05, 2.16, 0.31, 0, 2],
        /* load guard */ [0.93, 0.98, 0.14, 0.23, 0.49, 0, 2], [0.93, 0.98, 0.56, 0.67, 0.49, 0, 2], [0.94, 0.975, 1.15, 1.185, 0.495, 0, 2], [0.935, 0.975, 0.14, 1.17, 0.017, 0.478, 2], [0.935, 0.975, 0.14, 1.17, 0.017, -0.478, 2], [0.944, 0.966, 0.63, 1.15, 0.011, 0.12, 2], [0.944, 0.966, 0.63, 1.15, 0.011, -0.12, 2], [0.944, 0.966, 0.63, 1.15, 0.011, 0.24, 2], [0.944, 0.966, 0.63, 1.15, 0.011, -0.24, 2], [0.944, 0.966, 0.63, 1.15, 0.011, 0.36, 2], [0.944, 0.966, 0.63, 1.15, 0.011, -0.36, 2], [0.944, 0.966, 0.63, 1.15, 0.011, 0, 2],
        /* forks */ [1.005, 1.05, 0.1, 0.77, 0.08, 0.3, 3], [1.005, 1.05, 0.1, 0.77, 0.08, -0.3, 3], [1.005, 2.24, 0.105, 0.16, 0.08, 0.3, 3], [1.005, 2.24, 0.105, 0.16, 0.08, -0.3, 3],
        /* for people only: nobody crawls below it or squeezes through the cage */ [-1.4, 0.72, 0, 0.16, 0.5, 0, 1], [-1.14, 0.36, 0.16, 1.985, 0.59, 0, 1], [0.36, 0.72, 0.43, 1.985, 0.495, 0, 1], [0.72, 1.05, 0, 1.185, 0.495, 0, 1], [0.72, 0.87, 1.185, 2.16, 0.33, 0, 1]] },
    // The electric hoist in the depot. y = 0 is the lowest point of its hook, and it rolls on a steel beam whose underside is 2.694 m higher.
    hoist: { set: 'W', x: [-0.95, 0.98], H: 2.96, W: 0.25, under: 0, skin: 0.002,
      hull: [/* hook, pulley block */ [-0.31, -0.09, 0, 0.3, 0.024], [-0.34, -0.02, 0.3, 0.69, 0.12], /* drum and motor, trolley */ [-0.91, 0.8, 2.2, 2.4, 0.21], [-0.94, 0.98, 2.4, 2.6, 0.24], [-0.72, 0.78, 2.6, 2.96, 0.2]] },
    // Hangs on a wall: the wall is at x = 0, its label looks to +x.
    extinguisher: { set: 'D', x: [0, 0.21], H: 0.6, W: 0.13, under: 0, small: true, skin: 0.003,
      hull: [/* bottle */ [0.0265, 0.21, 0.015, 0.43, 0.037, 0, 2], [0.052, 0.184, 0.015, 0.43, 0.065, 0, 2], [0.08, 0.157, 0.015, 0.43, 0.09, 0, 2], [0.052, 0.186, 0.43, 0.46, 0.048, 0, 2], [0.08, 0.16, 0.43, 0.46, 0.073, 0, 2], [0.065, 0.17, 0.46, 0.475, 0.043, 0, 2],
        /* valve, gauge, the two handles */ [0.09, 0.153, 0.475, 0.5, 0.024, 0, 2], [0.105, 0.16, 0.5, 0.54, 0.022, 0, 2], [0.072, 0.11, 0.54, 0.56, 0.015, 0, 2], [0.109, 0.133, 0.502, 0.528, 0.05, -0.065, 2], [0.109, 0.133, 0.502, 0.528, 0.042, 0.06, 2], [0.108, 0.132, 0.54, 0.572, 0.024, -0.004, 2], [0.108, 0.132, 0.566, 0.59, 0.024, -0.05, 2], [0.108, 0.132, 0.58, 0.598, 0.018, -0.086, 2],
        /* hose and holder */ [0.109, 0.133, 0.28, 0.5, 0.013, 0.113, 2], [0.109, 0.14, 0.095, 0.28, 0.012, 0.104, 2], [0, 0.03, 0.03, 0.44, 0.04, 0, 2], /* for people */ [0, 0.21, 0, 0.6, 0.1, 0, 1]] },
  });

  // Everything about one vehicle that is standing somewhere. o: paint, rust (0-1), dirt (0-1), burnt, flat (tyres without air), up (height), hang (nothing below it, as on a lift), L (length of a trailer), sy (how high it is, 1 = as modelled), bare (no wheels), rx, rz (leaning), on (how far it stands above that place, along its own upright)
  const one = (type, x, z, ry, o = {}) => {
    const k = K[type], L = k.native ? o.L || k.L : 0, sy = o.sy || 1, sink = o.burnt ? 0.085 : o.flat ? 0.05 : 0, v = { type, k, x, y: (o.up || 0) - sink, on: o.on || 0, z, ry, rx: o.rx || 0, rz: o.rz || 0, L, sy, sink, paint: o.paint === undefined ? 0x8b8f90 : o.paint, rust: o.rust === undefined ? 0.2 : o.rust, dirt: o.dirt === undefined ? 0.35 : o.dirt, burnt: !!o.burnt, hang: !!o.hang, seed: Math.abs(x * 0.37 + z * 0.71) % 1 };
    v.x0 = k.native ? -L / 2 : k.x[0]; v.x1 = k.native ? L / 2 : k.x[1]; v.H = k.H * sy; v.W = k.W;
    const r = v.burnt ? 0.75 : 1; v.wheels = (o.bare ? [] : k.wheels || []).map(([wx, t, q, two]) => [wx, t, q * r, two]); if (k.axles) for (const a of [1.15, 2.35]) v.wheels.push([-L / 2 + a, 1, 0.5 * sy, 1]);
    v.wheelY = (i) => v.wheels[i][2] + (v.burnt ? sink : 0); // height of the hub over the ground the body is measured from
    v.hull = (k.hull || []).map(([a, b, c, d, w, mid = 0, only = 0]) => [Math.max(a, v.x0), Math.min(b, v.x1), c * sy, d * sy, w, mid, only]); return v;
  };

  /* ================= what stops players and bullets =================
     The body in steps that follow bonnet, windscreen and roof, every wheel, and below the body a part that only stops people: nobody crawls under a car, but bullets pass. */
  G.putVehicle = (world, type, x, z, ry, o) => {
    const v = one(type, x, z, ry, o), c = Math.cos(ry), s = Math.sin(ry), { MOVE, SHOT, SEE } = G.MASK, tone = [16, 8, 0].map((b) => Math.pow(((v.paint >> b) & 255) / 255, 2.2) * 0.7 + 0.03), cols = (v.cols = []);
    const add = (lx, ly, lz, w, h, d, mask, mat = 'metal', open) => { const q = world.add({ x: x + lx * c + lz * s, y: v.y + ly, z: z - lx * s + lz * c, w, h, d, ry, mask, mat, open, alb: mat === 'metal' ? tone : null }); q.car = v; cols.push(q); return q; };
    for (const [a, b, y0, y1, w, mid, only] of v.hull) add((a + b) / 2, y0, mid, b - a, y1 - y0, w * 2, only ? (only & 1 ? MOVE : 0) | (only & 2 ? SHOT : 0) : MOVE | SHOT | SEE, 'metal', only === 1);
    for (let i = 0; i < v.wheels.length; i++) { const [wx, t, q, two] = v.wheels[i], hub = v.wheelY(i), n = q > 0.4 ? 5 : 4, half = q > 0.4 ? (two ? 0.245 : 0.155) : 0.115; for (const e of [-1, 1]) for (let j = 0; j < n; j++) { const y0 = -q + (j * 2 * q) / n, m = y0 + q / n, w = 2 * Math.sqrt(Math.max(0.01, q * q - m * m)); add(wx, hub + y0, e * (two ? t - 0.09 : t), w, (2 * q) / n, half * 2, MOVE | SHOT | SEE, 'rubber'); } }
    if (!v.hang && k0(v) > 0.05) for (const [a, b, w] of v.type === 'lorry' ? [[-1.1, 1.45, 1.15], [-4.02, -1.1, 1.13]] : [[v.x0 + 0.05, v.x1 - 0.05, v.W - 0.05]]) add((a + b) / 2, v.sink, 0, b - a, k0(v) + 0.02 - v.sink, w * 2, MOVE, 'metal', true);
    if (v.type === 'flatbed') for (const e of [-1, 1]) add(v.x1 - 1.9, 0, e * 0.72, 0.13, 0.95 * v.sy, 0.13, MOVE | SHOT | SEE);
    return v;
  };
  const k0 = (v) => (v.type === 'lorry' ? 0.6 : v.k.under * v.sy);

  /* ================= light =================
     The baked light of a vehicle is measured at points on a cage around it (bake.js traces them like any other corner), and every corner of the model takes its light from the nearest ones.
     So the same model can stand anywhere, and none of its three versions needs light of its own. */
  const cage = (v) => { // sides of the cage: the axis it looks along, in which direction, and a net of points [first axis values, second axis values]
    if (v.cage) return v.cage; const n = Math.max(3, Math.round((v.x1 - v.x0) / 0.75)), xs = Array.from({ length: n + 1 }, (_, i) => v.x0 + 0.04 + ((v.x1 - v.x0 - 0.08) * i) / n), zs = [-0.62, 0, 0.62].map((q) => q * v.W), ys = [0.12, 0.45, 0.88].map((q) => q * v.H), side = [];
    const top = (x) => { let h = 0; for (const [a, b, , y1, w, mid] of v.hull) if (x >= a - 0.02 && x <= b + 0.02 && !mid && w > 0.3) h = Math.max(h, y1); return h || v.H; };
    for (const e of [1, -1]) side.push({ axis: 0, sign: e, u: ys, w: zs, at: (y, z) => [(e > 0 ? v.x1 : v.x0) + e * 0.03, y, z] }, { axis: 1, sign: e, u: xs, w: zs, at: (x, z) => [x, e > 0 ? top(x) + 0.03 : 0.1, z] }, { axis: 2, sign: e, u: xs, w: ys, at: (x, y) => [x, y, e * (v.W + 0.03)] });
    let i = 0; for (const q of side) { q.first = i; i += q.u.length * q.w.length; } v.cage = side; side.n = i; return side;
  };
  const matrix = (v) => { const m = new T.Matrix4().compose(new T.Vector3(v.x, v.y, v.z), new T.Quaternion().setFromEuler(new T.Euler(v.rx, v.ry, v.rz, 'YXZ')), new T.Vector3(1, 1, 1)); return v.on ? m.multiply(new T.Matrix4().makeTranslation(0, v.on, 0)) : m; };
  const points = (v, f) => { const m = matrix(v), p = new T.Vector3(), n = new T.Vector3(); for (const q of cage(v)) for (const a of q.u) for (const b of q.w) { p.fromArray(q.at(a, b)).applyMatrix4(m); n.set(0, 0, 0).setComponent(q.axis, q.sign).transformDirection(m); f(p, n); } };
  // The points of all vehicles of a map, in the form of a group of props. Nothing of it is drawn.
  G.vehicleCage = (list) => { const P = { pos: [], nor: [], uv: [], col: [], index: [], base: 0 }; for (const v of list) { v.first = P.pos.length / 3; points(v, (p, n) => { P.pos.push(p.x, p.y, p.z); P.nor.push(n.x, n.y, n.z); }); } return P; };
  const span = (l, x) => { let i = 0; while (i < l.length - 2 && x > l[i + 1]) i++; return [i, clamp((x - l[i]) / (l[i + 1] - l[i]), 0, 1)]; };
  // Light on a point of the vehicle (in its own directions). E: the light at the points of its cage, three numbers each
  const lightAt = (v, E, x, y, z, nx, ny, nz, out) => {
    out[0] = out[1] = out[2] = 0; const c = cage(v), n = [nx, ny, nz], P = [x, y, z];
    for (const q of c) { const a = n[q.axis] * q.sign; if (a <= 0.02) continue; const k = a * a, u = P[q.axis === 0 ? 1 : 0], w = P[q.axis === 2 ? 1 : 2], [i, s] = span(q.u, u), [j, t] = span(q.w, w), W = q.w.length, o = q.first; for (let e = 0; e < 3; e++) { const g = (a, b) => E[(o + a * W + b) * 3 + e]; out[e] += k * ((g(i, j) * (1 - t) + g(i, j + 1) * t) * (1 - s) + (g(i + 1, j) * (1 - t) + g(i + 1, j + 1) * t) * s); } }
    return out;
  };

  if (typeof document === 'undefined') return; // the rest is only for the screen

  /* ================= shapes ================= */
  // The attack helicopter, made of separate parts: body, tail, chin gun, hub with four blades, tail rotor. The nose looks to -z, 0 is the middle of the cabin.
  let helo = null; G.makeHelo = () => {
    const A = G.models && G.models.get('helo'); if (!A) return null; if (!helo) {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 6, 64, 64, 63); g.addColorStop(0, 'rgba(255,255,255,.1)'); g.addColorStop(0.75, 'rgba(255,255,255,.5)'); g.addColorStop(0.93, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const blur = new T.CanvasTexture(c);
      const beam = new T.CylinderGeometry(0.1, 3.1, 24, 32, 1, true).translate(0, -12, 0);
      helo = { mat: G.models.mat(A.mats[0]), burnt: G.models.mat(A.mats[0]), disc: new T.MeshBasicMaterial({ color: 0x15171a, alphaMap: blur, map: blur, transparent: true, opacity: 0.3, depthWrite: false, side: T.DoubleSide }), beam, light: new T.ShaderMaterial({ transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, vertexShader: 'varying float vD; varying vec3 vN, vV; void main(){ vD = -position.y/24.; vec4 p = modelViewMatrix*vec4(position,1.); vV = -p.xyz; vN = normalMatrix*normal; gl_Position = projectionMatrix*p; }', fragmentShader: 'varying float vD; varying vec3 vN, vV; void main(){ float e = abs(dot(normalize(vN),normalize(vV))), k = pow(1.-vD,1.7)*(1.+.5*exp(-vD*9.))*smoothstep(0.,.75,e)*e; gl_FragColor = vec4(vec3(.2,.185,.15)*k,1.); }' }) }; helo.burnt.color.setScalar(0.13); }
    const g = new T.Group(), part = (n, to = g, m = helo.mat) => { const p = new T.Mesh(A.geo[n], m); to.add(p); return p; }, disc = (r, to, flat) => { const p = new T.Mesh(new T.CircleGeometry(r, 36), helo.disc); if (flat) p.rotation.x = -PI / 2; else p.rotation.y = PI / 2; p.renderOrder = 7; to.add(p); return p; };
    const r = new T.Group(), t = new T.Group(), gun = new T.Group(); part('body'); part('tail'); part('hub', r); for (let i = 0; i < 4; i++) { const b = part('blade', r); b.rotation.set(0, i * PI / 2, 0.035, 'YXZ'); } disc(5.65, r, true).position.y = 0.1; r.position.set(0, 2.4, 0); part('trot', t); disc(1.08, t); t.position.set(0.27, 1.86, 7.6); part('gun', gun); gun.position.set(0, -1.12, -2.75); gun.rotation.order = 'YXZ'; const lamp = new T.Mesh(helo.beam, helo.light); lamp.position.set(0, -1.18, -3.55); lamp.rotation.x = 0.55; lamp.renderOrder = 7; g.add(r, t, gun, lamp);
    g.userData = { r, t, gun,
      look(dark, spin) { helo.mat.envMapIntensity = dark ? 0.55 : 1.05; helo.burnt.envMapIntensity = dark ? 0.4 : 0.8; lamp.visible = dark && spin === 1; }, // the searchlight is on at night
      wreck() { // what is left of it: [mesh, height of its middle when it lies on the ground, how it lies]
        const out = [], add = (m, h, lie, far) => { m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 0.6); out.push({ m, h, lie, far }); }; for (let i = 0; i < 4; i++) { const b = new T.Group(), q = part('blade', b, helo.burnt); q.position.x = -3; b.scale.x = 0.5 + Math.random() * 0.5; add(b, 0.05, 0, true); }
        const tail = new T.Group(); part('tail', tail, helo.burnt).position.set(0, -0.6, -5.4); add(tail, 0.45, 0.25, false); const hub = new T.Group(); part('hub', hub, helo.burnt); add(hub, 0.3, 0.4, false); const q = new T.Group(); part('gun', q, helo.burnt); add(q, 0.25, 2.6, true);
        for (let i = 0; i < 9; i++) { const s = 0.35 + Math.random() * 0.9, m = new T.Mesh(helo.sheet || (helo.sheet = sheet()), helo.burnt); m.scale.set(s, s, s * (0.6 + Math.random() * 0.8)); add(m, 0.08, 0, true); } return out; } }; return g;
  };
  // A fire extinguisher that has burst: the torn bottle in place of the good one, and white powder on the wall and the floor. show(false) puts the good one back.
  let dustPic = null; const PAT = [[0, 0], [1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]];
  G.burstOf = (v) => {
    const q = G.level.vehicles && G.level.vehicles.find((o) => o.v === v), A = G.models && G.models.get('extburst'), g = new T.Group(), W = G.level.world, root = G.level.root, at = matrix(v), dir = new T.Vector3(1, 0, 0).transformDirection(at), amb = Math.max(0.12, G.ambientAt(v.x + dir.x * 0.6, v.y + 0.4, v.z + dir.z * 0.6)); if (q && A) { const m = G.models.mat(A.mats[0]), I = q.lods[0] && q.lods[0].geometry.attributes.aIrr, t = [0, 0, 0]; if (I) for (let i = 0; i < I.count * 3; i++) t[i % 3] += Math.pow(I.array[i] / 255, 2); const s = (t[0] * 0.3 + t[1] * 0.6 + t[2] * 0.1) || 1; if (I) m.color.setRGB(...t.map((c) => 0.62 + 0.38 * G.clamp(c / s, 0.5, 1.5))); m.envMapIntensity = amb * 1.65; for (const [n, near] of [['near', true], ['far', false]]) { const p = new T.Mesh(A.geo[n], m); p.receiveShadow = true; p.userData.near = near; g.add(p); } at.decompose(g.position, g.quaternion, g.scale); q.gone = true; for (const l of q.lods) if (l) l.visible = false; root.add(g); }
    if (!dustPic) { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), R = G.rng(77); for (let i = 0; i < 900; i++) { const a = R() * 6.283, d = Math.pow(R(), 0.8) * 118, r = (2 + R() * 22) * (1 - d / 150), k = x.createRadialGradient(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 0, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d, r); k.addColorStop(0, `rgba(255,255,255,${0.02 + 0.16 * R() * (1 - d / 125)})`); k.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = k; x.fillRect(0, 0, 256, 256); } dustPic = new T.CanvasTexture(c); }
    const splat = (x, y, z, n, size) => { // as big as the flat place there is
      const u = Math.abs(n.y) > 0.5 ? new T.Vector3(1, 0, 0) : new T.Vector3(-n.z, 0, n.x), w = new T.Vector3().crossVectors(n, u); for (; size > 0.25; size *= 0.8) if (PAT.every(([a, b]) => { const X = x + n.x * 0.3 + (u.x * a + w.x * b) * size, Y = y + n.y * 0.3 + (u.y * a + w.y * b) * size, Z = z + n.z * 0.3 + (u.z * a + w.z * b) * size, h = W.ray(X, Y, Z, -n.x, -n.y, -n.z, 0.6, G.MASK.SEE); return h ? Math.abs(h.t - 0.3) < 0.02 && !(h.col && h.col.k) : n.y > 0.5 && Math.abs(y) < 0.03; })) break; if (size <= 0.25) return;
      const m = new T.Mesh(new T.PlaneGeometry(size * 2.1, size * 2.1), new T.MeshBasicMaterial({ map: dustPic, transparent: true, depthWrite: false, color: new T.Color().setScalar(Math.min(1, amb * 1.5)), polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.position.set(x + n.x * 0.006, y + n.y * 0.006, z + n.z * 0.006); m.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), n); m.rotateZ(Math.random() * 6); m.renderOrder = 2; root.add(m); dust.push(m); }, dust = [];
    const up = new T.Vector3(0, 1, 0), wall = { ...W.ray(v.x + dir.x * 0.6, v.y + 0.75, v.z + dir.z * 0.6, -dir.x, 0, -dir.z, 0.9, G.MASK.SEE) }, fl = W.ray(v.x + dir.x * 0.55, v.y + 0.3, v.z + dir.z * 0.55, 0, -1, 0, 5, G.MASK.SEE); const fy = fl ? fl.y : 0; if (wall.t) splat(wall.x, v.y + 0.35, wall.z, dir, 0.95); splat(v.x + dir.x * 0.6, fy, v.z + dir.z * 0.6, up, 1.3);
    return { near(p) { const d = Math.hypot(v.x - p.x, v.y - p.y, v.z - p.z); for (const c of g.children) c.visible = d < 60 && c.userData.near === d < 7; }, end() { root.remove(g); for (const m of dust) { root.remove(m); m.geometry.dispose(); m.material.dispose(); } if (q) { q.gone = false; q.now = -1; } } };
  };
  // A torn, bent piece of its skin.
  const sheet = () => { const g = new T.PlaneGeometry(1, 1, 4, 4).rotateX(-PI / 2), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), e = Math.max(Math.abs(x), Math.abs(z)) > 0.45 ? 0.16 : 0.03; p.setXYZ(i, x + (Math.random() - 0.5) * e, 0.22 * x * x + 0.1 * Math.sin(z * 5), z + (Math.random() - 0.5) * e); u.setXY(i, 0.3 + x * 0.05, 0.3 + z * 0.05); } g.computeVertexNormals(); const back = g.index.array.slice().reverse(); g.setIndex([...g.index.array, ...back]); return g; };
  const have = () => G.models && G.models.get('v_saloon'), stretch = (v) => { const a = v.k.native, d = v.L / 2 - a; return (x) => (a && Math.abs(x) > a - 2.8 ? x + Math.sign(x) * d : x); };
  // One vehicle at one level of detail: corners in its own directions. Vehicles of a kind that look alike share it.
  const made = new Map(), shape = (v, lod) => {
    const id = [v.type, lod, v.L, v.sy, v.sink, v.burnt, v.wheels.length].join(); if (made.has(id)) return made.get(id); const M = G.models, body = M.get('v_' + v.type), S = { pos: [], nor: [], uv: [], solid: [], glass: [] }; if (!body) return null;
    const part = (g, f, flip) => { // f: moves a corner; flip: the mirrored half
      if (!g) return; const p = g.attributes.position, n = g.attributes.normal, q = g.attributes.uv, { lo, size } = g.userData.extras, base = S.pos.length / 3, a = [0, 0, 0], b = [0, 0, 0];
      for (let i = 0; i < p.count; i++) { a[0] = p.getX(i) * size[0] + lo[0]; a[2] = -(p.getY(i) * size[1] + lo[1]); a[1] = p.getZ(i) * size[2] + lo[2]; b[0] = n.getX(i); b[2] = -n.getY(i); b[1] = n.getZ(i); if (flip) { a[2] = -a[2]; b[2] = -b[2]; } f(a, b); S.pos.push(a[0], a[1], a[2]); S.nor.push(b[0], b[1], b[2]); S.uv.push(q.getX(i), q.getY(i)); }
      const ix = g.index.array, run = (from, n, to) => { for (let i = from; i < from + n; i += 3) if (flip) to.push(base + ix[i], base + ix[i + 2], base + ix[i + 1]); else to.push(base + ix[i], base + ix[i + 1], base + ix[i + 2]); }; if (g.groups.length) for (const r of g.groups) run(r.start, r.count, r.materialIndex ? S.glass : S.solid); else run(0, ix.length, S.solid);
    };
    const longer = stretch(v), whole = (a) => { a[0] = longer(a[0]); a[1] *= v.sy; }; part(body.geo['h' + lod], whole); part(body.geo['h' + lod], whole, true); part(body.geo['s' + lod], whole);
    v.wheels.forEach(([wx, t, r, two], i) => { const big = r > 0.42 || v.k.set === 'B', w = M.get('v_' + v.k.set + (big ? '_truck' : '_car')), R = big ? 0.5 : 0.335, turn = i * 1.7 + wx, c = Math.cos(turn), s = Math.sin(turn), hub = v.wheelY(i), floor = v.sink;
      for (const e of [-1, 1]) for (const off of two && lod < 2 ? [t, t - 0.33] : [t]) part(w && w.geo['s' + lod], (a, b) => { const [x, y, z] = a, k = r / R, out = -z * e; a[0] = wx + (x * c - y * s) * k; a[1] = hub + (x * s + y * c) * k; a[2] = e * off + out; const [p, q, o] = b; b[0] = p * c - q * s; b[1] = p * s + q * c; b[2] = -o * e; if (e > 0) { a[0] = 2 * wx - a[0]; b[0] = -b[0]; } // turned round, not mirrored
        if (floor && !v.burnt) { const low = a[1] - floor; if (low < 0.12) { a[2] += Math.sign(a[2] - e * off) * 0.035 * (1 - Math.max(0, low) / 0.12) * (Math.abs(a[2] - e * off) > 0.05 ? 1 : 0); if (low < 0.003) a[1] = floor + 0.003; } } }); });
    const o = { n: S.pos.length / 3, pos: new Float32Array(S.pos), nor: new Float32Array(S.nor), uv: new Float32Array(S.uv), solid: S.solid, glass: S.glass }; made.set(id, o); return o;
  };

  /* ================= surfaces ================= */
  // The pictures hold the colour (its alpha: where the paint of the car goes), the bumps with roughness and metal, and a third one: in which order it rusts, where dirt gathers, and how little light reaches it.
  const MIX = (glass) => `gNr = texture2D(normalMap, vNormalMapUv); { vec3 wr = texture2D(tWear, vMapUv).rgb; gAo = wr.b; float n = texture2D(tNoise, vMapUv*6.+vWear.a*7.).r, m = texture2D(tNoise, vMapUv*1.7+vWear.a*3.).g;
      vec3 c = mix(sampledDiffuseColor.rgb, sampledDiffuseColor.rgb*vPaint, sampledDiffuseColor.a); float k = smoothstep(vWear.r+.03, vWear.r-.05, wr.r)*step(.004, vWear.r), d = wr.g*vWear.g, f = vWear.b;
      c = mix(c, mix(vec3(.055,.018,.008), vec3(.24,.085,.03), n), k); c = mix(c, vec3(.16,.125,.09), d); c = mix(c, mix(vec3(.012,.011,.01), vec3(.085,.036,.018), smoothstep(.42,.68,m)), f*.96);
      gNr.b = mix(mix(gNr.b, .85, k), .92, max(d, f)); gNr.a *= (1.-k)*(1.-d)*(1.-f); diffuseColor.rgb = c; ${glass ? 'diffuseColor.a = clamp(.72+d*.6+f, 0., 1.);' : ''} }`;
  const paper = (W, set, glass) => {
    const id = set + (glass ? 'g' : ''), have = (W.carPaint = W.carPaint || {}); if (have[id]) return have[id]; const q = G.models.get({ A: 'v_saloon', B: 'v_lorry', C: 'v_van', D: 'v_forklift', W: 'v_hoist' }[set]).mats[0], tex = 'veh' + set; G.tex[tex] = { map: q.map, nr: q.normal };
    const m = G.makeMat('vl', tex, { vc: false, side: glass ? T.FrontSide : T.DoubleSide, transparent: glass, depthWrite: !glass, key: glass ? 'carglass' : 'car', patch: (fs) => fs.replace('#include <common>', '#include <common>\nuniform sampler2D tWear; varying vec3 vPaint; varying vec4 vWear; float gAo = 1.;').replace('gNr = texture2D(normalMap, vNormalMapUv);', MIX(glass)).replace('(gDet.rg*2.-1.)*.34', '(gDet.rg*2.-1.)*.05').replace('vec3 bk = clamp(vIrr, 0., uRange);', 'vec3 bk = clamp(vIrr, 0., uRange)*mix(1., gAo, .92);') }), was = m.onBeforeCompile;
    m.onBeforeCompile = (s) => { was(s); s.uniforms.tWear = { value: q.orm }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aPaint; attribute vec4 aWear; varying vec3 vPaint; varying vec4 vWear;').replace('#include <project_vertex>', '#include <project_vertex>\nvPaint = pow(aPaint, vec3(2.2)); vWear = aWear;'); };
    if (!glass) for (const t of [q.map, q.normal, q.orm]) t.anisotropy = 8; return (have[id] = m);
  };
  const fill = (n, l) => { const a = new Uint8Array(n * l.length); for (let i = 0; i < a.length; i++) a[i] = l[i % l.length]; return a; }, coat = (v) => [[(v.paint >> 16) & 255, (v.paint >> 8) & 255, v.paint & 255], [v.rust * 255, v.dirt * 255, v.burnt ? 255 : 0, v.seed * 255].map(Math.round)];
  const pack = (range, i, out, to) => { for (let e = 0; e < 3; e++) to[i * 3 + e] = Math.round(255 * Math.sqrt(clamp(out[e] / range, 0, 1))); };

  /* ================= vehicles inside the walls =================
     Each is drawn on its own, in one of three versions, depending on how far away it is. */
  const NEAR = { low: [6, 17], medium: [9, 26], high: [12, 34] };
  G.drawVehicles = (W, irr, bake, propMat) => { // bake: { day, night, mains, dayRange, nightRange }: what bake.js measured at the points of the cages, as stored
    const list = (W.vehicles = []), lamps = (a, v, range) => { const n = cage(v).n * 3, E = new Float32Array(n); for (let i = 0; i < n; i++) { const q = a[v.first * 3 + i] / 255; E[i] = q * q * range; } return E; }, sun = { pos: [], idx: [] }, out = [0, 0, 0];
    const dress = (g, v, n, at) => { // at: gives corner number i as [x, y, z, nx, ny, nz] in the directions of the vehicle
      const day = new Uint8Array(n * 3), other = bake.night ? new Uint8Array(n * 3) : bake.mains ? new Uint8Array(n * 3) : null, A = lamps(bake.day, v, bake.dayRange), B = other && lamps(bake.night || bake.mains, v, bake.night ? bake.nightRange : bake.dayRange); for (let i = 0; i < n; i++) { const p = at(i); pack(bake.dayRange, i, lightAt(v, A, ...p, out), day); if (B) pack(bake.night ? bake.nightRange : bake.dayRange, i, lightAt(v, B, ...p, out), other); }
      const a = new T.BufferAttribute(day, 3, true); g.setAttribute('aIrr', a); if (bake.night) irr.push({ a, day, night: other }); if (bake.mains) g.setAttribute('aIrr2', new T.BufferAttribute(other, 3, true)); };
    const add = (g, mat, name) => { const m = new T.Mesh(g, mat); m.name = name; m.matrixAutoUpdate = false; m.receiveShadow = true; W.root.add(m); W.meshes.push(m); return m; };
    for (const v of W.map.vehicles || []) {
      if (!have() || !G.models.get('v_' + v.type)) { // vehicles.glb is missing: the older cars drawn by code
        const back = matrix(v).invert(), turn = new T.Matrix3().getNormalMatrix(back), p = new T.Vector3(), q = new T.Vector3(), P = v.old ? v.old() : {}; for (const k in P) { const g = new T.BufferGeometry(), n = P[k].pos.length / 3; for (const [a, b, c] of [['position', 'pos', 3], ['normal', 'nor', 3], ['uv', 'uv', 2], ['color', 'col', 3]]) g.setAttribute(a, new T.Float32BufferAttribute(P[k][b], c)); dress(g, v, n, (i) => { p.fromArray(P[k].pos, i * 3).applyMatrix4(back); q.fromArray(P[k].nor, i * 3).applyMatrix3(turn).normalize(); return [p.x, p.y, p.z, q.x, q.y, q.z]; }); add(g, propMat(k), 'v_' + v.type).castShadow = true; } continue; }
      const m = matrix(v), [paint, wear] = coat(v), lods = [0, 1, 2].map((lod) => { const s = shape(v, lod); if (!s || !s.solid.length) return null; const g = new T.BufferGeometry(); if (!s.attr) { s.attr = { position: new T.BufferAttribute(s.pos, 3), normal: new T.BufferAttribute(s.nor, 3), uv: new T.BufferAttribute(s.uv, 2) }; s.index = new T.BufferAttribute(new (s.n > 65535 ? Uint32Array : Uint16Array)(s.solid.concat(s.glass)), 1); } for (const k in s.attr) g.setAttribute(k, s.attr[k]); g.setIndex(s.index);
        g.setAttribute('aPaint', new T.BufferAttribute(fill(s.n, paint), 3, true)); g.setAttribute('aWear', new T.BufferAttribute(fill(s.n, wear), 4, true)); dress(g, v, s.n, (i) => [s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2], s.nor[i * 3], s.nor[i * 3 + 1], s.nor[i * 3 + 2]]); if (s.glass.length) { g.addGroup(0, s.solid.length, 0); g.addGroup(s.solid.length, s.glass.length, 1); }
        const x = add(g, s.glass.length ? [paper(W, v.k.set), paper(W, v.k.set, true)] : paper(W, v.k.set), `v_${v.type}_${lod}`); x.matrix.copy(m); x.matrixWorldNeedsUpdate = true; x.visible = false; return x; });
      { const s = shape(v, 1), p = new T.Vector3(), base = sun.pos.length / 3, k = v.k.skin || 0.018; for (let i = 0; i < s.n; i++) { p.set(s.pos[i * 3] - s.nor[i * 3] * k, s.pos[i * 3 + 1] - s.nor[i * 3 + 1] * k, s.pos[i * 3 + 2] - s.nor[i * 3 + 2] * k).applyMatrix4(m); sun.pos.push(p.x, p.y, p.z); } for (const i of s.solid) sun.idx.push(base + i); }
      list.push({ v, lods, now: -1, back: m.clone().invert(), m });
    }
    // Shadows: all vehicles together as one plain shape, a finger's width smaller than what is seen. It is only there for the sun.
    if (sun.idx.length) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(sun.pos, 3)); g.setIndex(sun.idx); const m = new T.Mesh(g, new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); m.material.shadowSide = T.DoubleSide; m.name = 'v_shadow'; m.castShadow = true; m.matrixAutoUpdate = false; m.frustumCulled = false; m.onBeforeRender = () => g.setDrawRange(0, 0); m.onAfterRender = () => g.setDrawRange(0, Infinity); W.root.add(m); }
    list.update = (p, zoom) => { const all = NEAR[G.settings && G.settings.quality] || NEAR.high, few = all.map((x) => x * 0.42); for (const q of list) { if (q.gone) continue; const far = q.v.k.small ? few : all, d = Math.max(0, Math.hypot(q.v.x - p.x, q.v.y - p.y, q.v.z - p.z) - (q.v.x1 - q.v.x0) * 0.35) * zoom; let l = d < far[0] ? 0 : d < far[1] ? 1 : 2; if (l > q.now && q.now >= 0 && d < far[q.now] * 1.1) l = q.now; /* no flickering back and forth at the border */ while (l < 2 && !q.lods[l]) l++; if (q.v.k.small && d > 55) l = 3; /* a dot by then */ if (l === q.now) continue; if (q.now >= 0 && q.now < 3) q.lods[q.now].visible = false; if (l < 3) q.lods[l].visible = true; q.now = l; } };
    list.update({ x: 0, y: 2, z: 0 }, 1); return list;
  };
  // Where a bullet that hit one of the solid steps really touches the body: a point and the way it faces, or null when there is nothing there.
  const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
  G.vehicleSkin = (v, x, y, z, dx, dy, dz) => {
    const q = G.level && G.level.vehicles && G.level.vehicles.find((o) => o.v === v || (o.v.x === v.x && o.v.z === v.z && o.v.y === v.y)); if (!q) return null; const s = shape(q.v, 1), o = new T.Vector3(x - dx * 0.5, y - dy * 0.5, z - dz * 0.5).applyMatrix4(q.back), d = new T.Vector3(dx, dy, dz).transformDirection(q.back); let best = 1.3, n = null; const P = s.pos, I = s.solid;
    for (let i = 0; i < I.length; i += 3) { const A = I[i] * 3, B = I[i + 1] * 3, C = I[i + 2] * 3; for (let e = 0; e < 3; e++) { a[e] = P[A + e]; b[e] = P[B + e] - a[e]; c[e] = P[C + e] - a[e]; } const px = d.y * c[2] - d.z * c[1], py = d.z * c[0] - d.x * c[2], pz = d.x * c[1] - d.y * c[0], det = b[0] * px + b[1] * py + b[2] * pz; if (Math.abs(det) < 1e-9) continue; const tx = o.x - a[0], ty = o.y - a[1], tz = o.z - a[2], u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue; const qx = ty * b[2] - tz * b[1], qy = tz * b[0] - tx * b[2], qz = tx * b[1] - ty * b[0], w = (d.x * qx + d.y * qy + d.z * qz) / det; if (w < 0 || u + w > 1) continue; const t = (c[0] * qx + c[1] * qy + c[2] * qz) / det; if (t < 0.05 || t >= best) continue; best = t; n = [b[1] * c[2] - b[2] * c[1], b[2] * c[0] - b[0] * c[2], b[0] * c[1] - b[1] * c[0]]; }
    if (!n) return null; const N = new T.Vector3(...n).normalize(); if (N.dot(d) > 0) N.negate(); const p = o.addScaledVector(d, best).applyMatrix4(q.m); N.transformDirection(q.m); return { x: p.x, y: p.y, z: p.z, nx: N.x, ny: N.y, nz: N.z };
  };

  /* ================= vehicles outside the walls =================
     They never move and nobody gets near them: they are put together into a few big shapes, one for each side of the map and each set of pictures. */
  // light(x, y, z, nx, ny, nz, first, second): fills in the light there. second: at night (night = true), or from lamps that need the power
  G.outsideVehicles = (W, irr, { side, light, close, night, range, range2 }) => {
    if (!have()) return null; const bags = new Map(), out = [0, 0, 0], L1 = [0, 0, 0], L2 = [0, 0, 0], two = !!night || W.two;
    return {
      put(type, x, z, ry, o) { const v = one(type, x, z, ry, o), lod = close(x, z) ? 1 : 2, s = shape(v, lod); if (!s) return v; const m = matrix(v), key = side(x, z) + '|' + v.k.set; let b = bags.get(key); if (!b) bags.set(key, (b = { set: v.k.set, pos: [], nor: [], uv: [], idx: [], paint: [], wear: [], a: [], b: [] }));
        const E1 = [], E2 = []; points(v, (p, n) => { light(p.x, Math.max(p.y, 0.05), p.z, n.x, n.y, n.z, L1, L2); E1.push(...L1); E2.push(...L2); }); const p = new T.Vector3(), base = b.pos.length / 3, [paint, wear] = coat(v), q = [0, 0, 0];
        for (let i = 0; i < s.n; i++) { const j = i * 3, x = s.pos[j], y = s.pos[j + 1], z = s.pos[j + 2], nx = s.nor[j], ny = s.nor[j + 1], nz = s.nor[j + 2]; p.set(x, y, z).applyMatrix4(m); b.pos.push(p.x, p.y, p.z); p.set(nx, ny, nz).transformDirection(m); b.nor.push(p.x, p.y, p.z); b.uv.push(s.uv[i * 2], s.uv[i * 2 + 1]); b.paint.push(...paint); b.wear.push(...wear); pack(range, 0, lightAt(v, E1, x, y, z, nx, ny, nz, out), q); b.a.push(...q); if (two) { pack(range2 || range, 0, lightAt(v, E2, x, y, z, nx, ny, nz, out), q); b.b.push(...q); } }
        for (const i of s.solid) b.idx.push(base + i); for (const i of s.glass) b.idx.push(base + i); return v; },
      done(root) { let n = 0; for (const [name, b] of bags) { const g = new T.BufferGeometry(); for (const [k, a, c] of [['position', b.pos, 3], ['normal', b.nor, 3], ['uv', b.uv, 2]]) g.setAttribute(k, new T.Float32BufferAttribute(a, c)); g.setAttribute('aPaint', new T.BufferAttribute(new Uint8Array(b.paint), 3, true)); g.setAttribute('aWear', new T.BufferAttribute(new Uint8Array(b.wear), 4, true)); const day = new Uint8Array(b.a), other = new Uint8Array(b.b), A = new T.BufferAttribute(day, 3, true); g.setAttribute('aIrr', A); if (night) irr.push({ a: A, day, night: other }); else if (two) g.setAttribute('aIrr2', new T.BufferAttribute(other, 3, true)); g.setIndex(b.idx); g.computeBoundingSphere();
        const m = new T.Mesh(g, paper(W, b.set)); m.name = 'out_cars_' + name; m.matrixAutoUpdate = false; m.receiveShadow = false; m.layers.set(1); root.add(m); W.meshes.push(m); n += b.idx.length / 3; } return n; },
    };
  };
})();
