// props.js - furniture, tools, lamp posts, fuel pumps, trees and everything else that is a model from props.glb or stop-props.glb and stands still.
// The first half places them (browser, server and light baker); the second half draws them. How to place one: put('desk_wood', x, y, z, turn, { color, s: size, rx, rz, col: false }).
(function () {
  const G = globalThis.G, T = globalThis.THREE;
  // Every model: which picture page it is on, and the two corners of the box it fits in (metres; its front looks to +z, 0 0 0 is the middle of its foot). Written by the packing tool.
  const K = (G.PROPS = {
    desk_wood: ['A', -0.8, 0, -0.375, 0.8, 0.754, 0.435], desk_work: ['A', -0.8, 0, -0.378, 0.8, 0.768, 0.381], desk_metal: ['A', -0.8, 0, -0.374, 0.8, 0.756, 0.374],
    monitor: ['A', -0.192, -0.001, -0.274, 0.192, 0.4, 0.142], keyboard: ['A', -0.22, -0.003, -0.193, 0.44, 0.034, 0.1], pc: ['A', -0.098, 0, -0.22, 0.098, 0.42, 0.232],
    phone: ['A', -0.127, -0.005, -0.172, 0.127, 0.13, 0.114], tray: ['A', -0.127, 0, -0.162, 0.127, 0.132, 0.167], mug: ['A', -0.04, 0, -0.04, 0.073, 0.094, 0.04],
    desk_lamp: ['A', -0.073, 0, -0.221, 0.073, 0.643, 0.221], paper_a: ['A', -0.105, 0, -0.145, 0.105, 0, 0.145], paper_b: ['A', -0.105, 0, -0.145, 0.105, 0, 0.145],
    clipboard: ['A', -0.114, 0, -0.168, 0.114, 0.042, 0.168], binder: ['A', -0.111, 0, -0.13, 0.111, 0.033, 0.13], binder_open: ['A', -0.219, 0, -0.12, 0.219, 0.021, 0.12],
    pencils: ['A', -0.038, 0, -0.038, 0.038, 0.182, 0.038], cabinet: ['A', -0.48, 0, -0.225, 0.48, 1.854, 0.242], lamppost: ['A', -0.21, 0, -0.21, 1.805, 6.458, 0.21],
    pump: ['A', -0.475, 0, -0.385, 0.475, 1.815, 0.385], wall_clock: ['A', -0.16, -0.16, 0, 0.16, 0.16, 0.035], chair_wood: ['A', -0.216, 0, -0.27, 0.216, 0.956, 0.27],
    paper_c: ['A', -0.105, 0, -0.145, 0.105, 0, 0.145], paper_stack: ['A', -0.105, 0, -0.145, 0.105, 0.01, 0.145], pad_yellow: ['A', -0.112, 0, -0.154, 0.112, 0.01, 0.154],
    radio: ['A', -0.287, 0, -0.207, 0.287, 0.434, 0.207], paintcan_a: ['B', -0.096, 0, -0.088, 0.096, 0.199, 0.104],
    paintcan_b: ['B', -0.096, 0, -0.093, 0.096, 0.316, 0.104], paintcan_c: ['B', -0.096, 0, -0.088, 0.096, 0.2, 0.104],
    paintkit: ['B', -0.3, 0.002, -0.26, 0.235, 0.104, 0.17], pegboard: ['B', -0.753, -0.477, -0.001, 0.753, 0.477, 0.023],
    shelf: ['B', -0.55, -0.135, 0, 0.55, 0.027, 0.271], hammer: ['B', -0.05, -0.15, -0.012, 0.05, 0.15, 0.012],
    hammer_wood: ['B', -0.056, -0.14, -0.012, 0.056, 0.14, 0.012], pliers: ['B', -0.028, -0.09, -0.009, 0.028, 0.09, 0.009],
    pliers_big: ['B', -0.031, -0.122, -0.007, 0.031, 0.122, 0.007], saw_hack: ['B', -0.248, -0.055, -0.016, 0.248, 0.055, 0.016],
    saw_hand: ['B', -0.316, -0.083, -0.02, 0.316, 0.083, 0.02], screw_a: ['B', -0.014, -0.105, -0.013, 0.014, 0.105, 0.013],
    screw_b: ['B', -0.015, -0.131, -0.015, 0.015, 0.131, 0.015], screw_c: ['B', -0.014, -0.135, -0.014, 0.014, 0.135, 0.014],
    screw_d: ['B', -0.014, -0.11, -0.014, 0.014, 0.11, 0.014], wrench_adj: ['B', -0.034, -0.127, -0.015, 0.034, 0.127, 0.015],
    wrench_comb: ['B', -0.028, -0.168, -0.011, 0.028, 0.168, 0.011], wrench_pipe: ['B', -0.042, -0.202, -0.017, 0.042, 0.202, 0.017],
    wrench_ratchet: ['B', -0.022, -0.123, -0.022, 0.022, 0.123, 0.022], drill: ['B', -0.11, 0, -0.031, 0.11, 0.222, 0.031],
    tape: ['B', -0.02, 0, -0.085, 0.02, 0.073, 0.085], toolbox: ['B', -0.22, 0, -0.149, 0.22, 0.335, 0.149], tool_chest: ['B', -0.343, 0, -0.204, 0.343, 0.652, 0.204],
    vice: ['B', -0.115, 0, -0.228, 0.115, 0.328, 0.228], oil_can: ['B', -0.133, 0, -0.052, 0.133, 0.237, 0.052], oil_tin: ['B', -0.057, 0, -0.077, 0.057, 0.205, 0.077],
    jerry_metal: ['B', -0.175, 0, -0.086, 0.175, 0.455, 0.086], jerry_plastic: ['B', -0.134, 0, -0.17, 0.134, 0.318, 0.17],
    spray_a: ['B', -0.033, 0, -0.033, 0.033, 0.229, 0.033], spray_b: ['B', -0.033, 0, -0.033, 0.033, 0.229, 0.033], spray_c: ['B', -0.038, 0, -0.038, 0.038, 0.217, 0.038],
    drill_press: ['B', -0.177, 0, -0.299, 0.177, 0.901, 0.299], broom: ['B', -0.245, 0, -0.056, 0.245, 1.454, 0.056],
    hand_truck: ['B', -0.297, 0, -0.346, 0.297, 1.403, 0.346], trash_can: ['B', -0.323, 0, -0.274, 0.323, 0.906, 0.274],
    trashbag: ['B', -0.264, 0, -0.231, 0.264, 0.575, 0.231], torch: ['B', -0.048, 0, -0.15, 0.048, 0.144, 0.15], hose: ['B', -0.233, -0.279, 0, 0.233, 0.279, 0.25],
    fan: ['B', -0.731, -0.516, -0.731, 0.731, 0, 0.731], suitcase: ['B', -0.347, 0, -0.12, 0.347, 0.568, 0.12], crate_b: ['B', -0.253, 0, -0.203, 0.253, 0.254, 0.203],
    box_a: ['B', -0.26, 0, -0.216, 0.26, 1.12, 0.216], box_b: ['B', -0.46, 0, -0.216, 0.46, 1.12, 0.216], carton: ['B', -0.194, 0, -0.258, 0.194, 0.342, 0.258],
    wood_box: ['B', -0.413, 0, -0.204, 0.413, 0.35, 0.204], palm_a: ['T', -2.894, -0.006, -2.563, 2.025, 8.965, 2.305],
    palm_b: ['T', -2.178, -0.003, -2.11, 2.35, 8.48, 2.335], palm_c: ['T', -1.696, -0.007, -2.065, 3.852, 9.667, 3.344],
    tree_a: ['T', -3.864, -0.032, -4.16, 4.256, 9.367, 4.268], tree_b: ['T', -2.868, -0.043, -1.937, 4.152, 11.287, 3.888],
    tree_c: ['T', -5.894, -0.057, -8.364, 6.544, 8.927, 5.734], bare_a: ['T', -1.833, -0.062, -4.644, 3.74, 10.177, 3.956],
    bare_b: ['T', -4.729, -0.168, -1.963, 2.308, 8.715, 4.093], counter: ['C', -1.083, 0, -0.458, 1.083, 1.054, 0.488], stool: ['C', -0.207, 0, -0.207, 0.207, 0.754, 0.207],
    booth: ['C', -0.861, 0, -0.3, 0.861, 1.21, 0.27], btable: ['C', -0.806, 0, -0.358, 0.806, 0.766, 0.358], jukebox: ['C', -0.477, 0, -0.32, 0.477, 1.947, 0.315],
    condiments: ['C', -0.14, 0, -0.075, 0.245, 0.19, 0.05], plate: ['C', -0.132, 0, -0.131, 0.132, 0.078, 0.131], coffee: ['C', -0.22, -0.002, -0.205, 0.302, 0.566, 0.22],
    piecase: ['C', -0.37, 0, -0.2, 0.37, 0.37, 0.2], ceilfan: ['C', -0.78, -0.68, -0.78, 0.78, 0, 0.78], ddoor: ['C', -1.3, 0, -0.07, 1.3, 2.5, 0.089],
    range: ['C', -0.85, 0, -0.43, 0.85, 1.14, 0.467], hood: ['C', -1.8, -0.009, -0.555, 1.8, 0.55, 0.555], sink: ['C', -1.3, 0, -0.41, 1.3, 1.344, 0.41],
    fridge: ['C', -0.955, 0.02, -0.45, 0.955, 2.1, 0.498], till: ['C', -0.255, 0, -0.265, 0.255, 0.528, 0.265], rack: ['C', -0.458, 0, -0.3, 0.458, 1.9, 0.3],
    pan: ['C', -0.096, 0, -0.225, 0.096, 0.053, 0.225], pot: ['C', -0.158, 0, -0.108, 0.158, 0.214, 0.108], microwave: ['C', -0.322, 0, -0.224, 0.322, 0.315, 0.224],
    can_cond: ['C', -0.033, 0, -0.033, 0.033, 0.064, 0.033], can_fish: ['C', -0.037, 0, -0.037, 0.037, 0.032, 0.037],
    can_rusted: ['C', -0.062, 0, -0.062, 0.062, 0.151, 0.062], food_beans: ['C', -0.044, 0, -0.044, 0.044, 0.148, 0.044],
    food_milk: ['C', -0.05, 0, -0.036, 0.05, 0.238, 0.036], food_sardines: ['C', -0.066, 0, -0.04, 0.066, 0.028, 0.04],
    food_tomato: ['C', -0.057, 0, -0.057, 0.057, 0.119, 0.057], bun: ['C', -0.052, 0, -0.057, 0.052, 0.063, 0.057], jug: ['C', -0.098, 0, -0.098, 0.098, 0.288, 0.098],
    salt: ['C', -0.023, 0, -0.019, 0.023, 0.119, 0.019], cleaner_a: ['C', -0.078, 0, -0.059, 0.078, 0.32, 0.059], cleaner_b: ['C', -0.044, 0, -0.045, 0.044, 0.229, 0.045],
    wet_sign: ['C', -0.15, 0, -0.179, 0.15, 0.63, 0.179], emlamp: ['C', -0.23, -0.135, 0, 0.23, 0.23, 0.124], lantern: ['C', -0.079, 0, -0.063, 0.079, 0.302, 0.063],
    bed: ['D', -0.81, 0, -1.058, 0.81, 1.02, 1], tlamp: ['D', -0.201, 0, -0.146, 0.147, 0.407, 0.146], mdoor: ['D', -0.5, 0, -0.025, 0.5, 2.1, 0.088],
    mwin: ['D', -0.71, -0.045, -0.02, 0.71, 1, 0.12], vendold: ['D', -0.475, 0, -0.27, 0.475, 1.88, 0.258], icebox: ['D', -0.5, 0.02, -0.3, 0.5, 1.35, 0.33],
    lounger: ['D', -0.354, 0, -0.812, 0.354, 0.932, 1.151], dumpster: ['D', -0.885, 0.005, -0.552, 0.885, 1.407, 0.6], curtain: ['D', -0.179, 0, -0.03, 0.179, 1.821, 0.03],
    frame_a: ['D', -0.4, -0.25, 0.001, 0.4, 0.25, 0.031], frame_b: ['D', -0.4, -0.25, 0.001, 0.4, 0.25, 0.031], tv_a: ['D', -0.3, 0, -0.235, 0.3, 0.457, 0.235],
    tv_b: ['D', -0.2, 0, -0.175, 0.2, 0.411, 0.175], nightstand_a: ['D', -0.284, 0, -0.212, 0.284, 0.7, 0.212], nightstand_b: ['D', -0.252, 0, -0.254, 0.252, 0.616, 0.254],
    aircon: ['D', -0.4, 0, -0.187, 0.4, 0.928, 0.187], wbench: ['D', -1.25, 0, -0.37, 1.25, 0.947, 0.389], tallcab: ['D', -0.6, 0, -0.4, 0.6, 2.4, 0.419],
    baydoor: ['D', -2.118, 0, -0.03, 2.118, 3.584, 0.065], liftpost: ['D', -1.128, 0, -1.041, 0.31, 4, 1.041], sandbags: ['E', -1.385, 0, -0.231, 1.46, 0.636, 0.227],
    cone: ['E', -0.18, 0, -0.18, 0.18, 0.552, 0.18], switchgear: ['E', -1.31, 0, -0.455, 1.31, 1.76, 0.485], swpanel: ['E', -0.55, 0, -0.165, 0.55, 1.4, 0.28],
    dishbig: ['E', -1.722, 0, -0.47, 1.722, 3.234, 1.76], rdesk: ['E', -0.9, 0, -0.4, 0.9, 1.61, 0.4], cpanel: ['E', -0.5, 0, 0, 0.5, 1.27, 0.235],
    overhaul: ['E', -1.35, 0, -0.6, 1.35, 2.58, 0.601], dleaf: ['E', -0.489, 0, -0.085, 0.485, 2.34, 0.085], plank: ['E', -0.957, -0.102, -0.026, 0.956, 0.103, 0.026],
    tyre: ['E', -0.386, -0.106, -0.386, 0.386, 0.106, 0.386], wcrate: ['E', -0.501, 0.001, -0.501, 0.501, 1.013, 0.501],
    pallet: ['E', -0.603, 0, -0.509, 0.604, 0.129, 0.509], cartons: ['E', -0.548, 0.002, -0.456, 0.541, 0.397, 0.456],
    tool_cart: ['E', -0.637, 0, -0.377, 0.637, 0.965, 0.377], barrier: ['E', -0.773, 0, -0.319, 0.773, 0.831, 0.319], mil_wood: ['E', -0.621, 0, -0.26, 0.621, 0.465, 0.26],
    drum_b: ['E', -0.317, 0, -0.319, 0.317, 0.93, 0.319], welder: ['E', -0.419, 0, -0.327, 0.419, 1.563, 0.327], propane: ['E', -0.169, 0, -0.169, 0.169, 0.554, 0.169],
    boombox: ['E', -0.362, 0, -0.093, 0.362, 0.47, 0.093], lever: ['E', -0.235, -0.03, -0.01, 0.235, 0.724, 0.106]
  });
  // What stops people and bullets: boxes [x from, x to, y from, y to, z from, z to, material]. A model that is not in this list can be walked through (small things on tables and walls).
  const SOLID = (G.PROP_SOLID = {
    desk_wood: [[-0.8, 0.8, 0.7, 0.752, -0.375, 0.375, 'wood'], [-0.77, -0.35, 0, 0.7, -0.34, 0.35, 'wood'], [0.35, 0.77, 0, 0.7, -0.34, 0.35, 'wood'], [-0.35, 0.35, 0.24, 0.66, -0.31, -0.29, 'wood', 2]],
    desk_metal: [[-0.8, 0.8, 0.69, 0.758, -0.375, 0.375, 'metal'], [-0.78, -0.39, 0.17, 0.69, -0.35, 0.35, 'metal'], [0.39, 0.78, 0.17, 0.69, -0.35, 0.35, 'metal'], [-0.39, 0.39, 0.2, 0.69, -0.35, -0.33, 'metal', 2]],
    desk_work: [[-0.8, 0.8, 0.7, 0.752, -0.375, 0.38, 'wood'], [-0.77, -0.72, 0, 0.7, -0.335, -0.285], [0.72, 0.77, 0, 0.7, -0.335, -0.285], [-0.77, -0.72, 0, 0.7, 0.285, 0.335], [0.72, 0.77, 0, 0.7, 0.285, 0.335], [0.255, 0.685, 0.425, 0.7, -0.28, 0.345], [-0.72, 0.72, 0.14, 0.18, -0.31, 0.07, 'wood']],
    cabinet: [[-0.475, 0.475, 0, 1.85, -0.225, 0.225, 'metal']],
    lamppost: [[-0.1, 0.1, 0, 6, -0.1, 0.1, 'metal']],
    pump: [[-0.475, 0.475, 0, 1.755, -0.3, 0.3, 'metal']],
  });
  const MARK = 0.1; // the light is measured this far in from the corners of the box

  const list3 = (s) => (Array.isArray(s) ? s : [s || 1, s || 1, s || 1]), matrix = (v) => new T.Matrix4().compose(new T.Vector3(v.x, v.y, v.z), new T.Quaternion().setFromEuler(new T.Euler(v.rx, v.ry, v.rz, 'YXZ')), new T.Vector3(...v.s));
  // Placing. Returns the function that a map uses, and the list of all that stands on the map.
  G.propKit = (world, list) => (kind, x, y, z, ry = 0, o = {}) => {
    const k = K[kind]; if (!k) throw new Error('No model called ' + kind); const v = { kind, x, y, z, ry, rx: o.rx || 0, rz: o.rz || 0, s: list3(o.s), color: o.color === undefined ? 0xffffff : o.color }; list.push(v);
    if (o.col !== false && SOLID[kind]) { const c = Math.cos(ry), s = Math.sin(ry), [a, b, e] = v.s; for (const [x0, x1, y0, y1, z0, z1, mat = 'metal', mask = 7] of SOLID[kind]) { const lx = ((x0 + x1) / 2) * a, lz = ((z0 + z1) / 2) * e; world.add({ x: x + lx * c + lz * s, y: y + y0 * b, z: z - lx * s + lz * c, w: (x1 - x0) * a, h: (y1 - y0) * b, d: (z1 - z0) * e, ry, mask, mat }); } }
    return v;
  };
  /* The baked light of a prop is measured at 24 points: near the four corners of each side of its box. bake.js traces them like the corners of anything else, and every corner of the model
     takes its light from the points of the sides it faces. So a model can stand anywhere and all its versions for the distance share the same light. Nothing of these points is drawn. */
  G.propCage = (list) => {
    const P = { pos: [], nor: [], uv: [], col: [], index: [], base: 0 }, p = new T.Vector3(), n = new T.Vector3();
    for (const v of list) {
      const k = K[v.kind], lo = k.slice(1, 4), hi = k.slice(4, 7), m = matrix(v), at = [0, 0, 0]; v.first = P.pos.length / 3;
      for (let a = 0; a < 3; a++) for (const e of [1, -1]) for (const t of [0, 1]) for (const s of [0, 1]) {
        const q = a === 0 ? [1, 2] : a === 1 ? [0, 2] : [0, 1], under = a === 1 && e < 0, put = (i, f) => (at[i] = lo[i] + (hi[i] - lo[i]) * (under ? (f ? 1 : 0) : f ? 1 - MARK : MARK) + (under ? (f ? 0.04 : -0.04) : 0)); put(q[0], s); put(q[1], t); at[a] = under ? lo[1] + Math.min(0.1, (hi[1] - lo[1]) * 0.5) : (e > 0 ? hi[a] : lo[a]) + e * 0.04;
        p.fromArray(at).applyMatrix4(m); n.set(0, 0, 0).setComponent(a, e).applyEuler(new T.Euler(v.rx, v.ry, v.rz, 'YXZ')); P.pos.push(p.x, p.y, p.z); P.nor.push(n.x, n.y, n.z);
      }
    } return P;
  };

  if (typeof document === 'undefined') return; // the rest is only for the screen

  // Models with open edges, where the inside can be seen: both sides of their faces are drawn. All others are closed all around, so only the outside is.
  const OPEN = new Set('overhaul spray_a torch switchgear screw_b oil_can spray_b hand_truck fan wood_box binder hammer_wood mwin welder desk_metal mug binder_open paintcan_a paintcan_c pliers saw_hand plate can_cond cleaner_b wrench_adj tool_chest can_fish cone cartons drill_press stool boombox box_b microwave lounger tool_cart mil_wood saw_hack curtain radio paintcan_b tv_b tyre drill tlamp tv_a nightstand_b wall_clock paper_b paper_a paper_c toolbox box_a aircon nightstand_a plank till'.split(' '));
  const COL = 32, clamp = G.clamp, TREE = (page) => page.endsWith('T');
  // How far away each version is used, for a thing one metre across: up close, middle; and from where on it is left out. FIX is added to each.
  const NEAR = { low: [2, 5.5, 30], medium: [3, 8, 55], high: [5.5, 14, 90] }, FIX = { low: [1.6, 5, 11], medium: [2, 6, 16], high: [3, 9, 24] };
  const MOVE = `{ float ph = batchingMatrix[3].x*.7+batchingMatrix[3].z*.4, up = aBox.y*aBox.y; vec2 sw = vec2(sin(uTime*.8+ph)+.45*sin(uTime*2.1+ph*1.7), cos(uTime*.67+ph)*.8)*.045*up;
      transformed.xz += sw; vec3 fl = vec3(sin(uTime*2.7+position.y*1.7+ph), sin(uTime*3.3+position.x*1.9+position.z*2.3), cos(uTime*2.3+position.x*1.3+ph)); transformed += fl*vec3(.035,.05,.035)*aBox.w; }`; // trees in the wind: the crown leans, leaves and fronds nod
  const LIGHT = `uniform sampler2D tLamp, tLampB, tTone; attribute vec4 aBox; varying vec3 vTone;
      vec3 lampAt(sampler2D t, float id, vec3 b, vec3 n){ vec2 o = vec2(mod(id,${COL}.)*12., floor(id/${COL}.)*2.)+.5, z = 1./vec2(textureSize(t,0)); vec3 k = n*n; b = clamp((b-${MARK})/${(1 - 2 * MARK).toFixed(2)}, 0., 1.);
        vec3 x = vec3(0.), y = x, w = x; k *= step(.03, k); /* a side it hardly faces is not looked up */ if (k.x > 0.) x = textureLod(t, (o+vec2(n.x>0.?0.:2.,0.)+b.yz)*z, 0.).rgb; if (k.y > 0.) y = textureLod(t, (o+vec2(n.y>0.?4.:6.,0.)+b.xz)*z, 0.).rgb; if (k.z > 0.) w = textureLod(t, (o+vec2(n.z>0.?8.:10.,0.)+b.xy)*z, 0.).rgb; return (x*x*k.x+y*y*k.y+w*w*k.z)/max(k.x+k.y+k.z,.001); }`;
  const paint = (W, page, tex, open) => { // the material of a page
    const tree = TREE(page), A = G.models.get('page' + page).mats[0], name = 'prop' + page; G.tex[name] = { map: A.map, nr: A.normal }; A.map.anisotropy = A.normal.anisotropy = 4;
    const m = G.makeMat('vl', name, { vc: false, side: tree || open ? T.DoubleSide : T.FrontSide, key: tree ? 'tree' : 'prop', alphaTest: tree ? 0.36 : 0, noMacro: tree, patch: (fs) => {
      fs = fs.replace('#include <common>', '#include <common>\nvarying vec3 vTone;').replace('(gDet.rg*2.-1.)*.34', '(gDet.rg*2.-1.)*.07');
      return tree ? fs.replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')).replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vTone;') // a leaf is lit the same from both sides
        : fs.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vTone, sampledDiffuseColor.a); diffuseColor.a = 1.;'); } }), was = m.onBeforeCompile, two = !!tex.b;
    m.onBeforeCompile = (s) => { was(s); s.uniforms.tLamp = { value: tex.a }; s.uniforms.tLampB = { value: tex.b || tex.a }; s.uniforms.tTone = { value: tex.tone };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + LIGHT + (tree ? ' uniform float uTime;' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (tree ? MOVE : ''))
        .replace('vWp = (modelMatrix*vec4(transformed,1.)).xyz;', 'vWp = (modelMatrix*batchingMatrix*vec4(transformed,1.)).xyz;').replace('vWn = mat3(modelMatrix)*objectNormal;', `vWn = mat3(modelMatrix)*mat3(batchingMatrix)*objectNormal; float pid = getIndirectIndex(gl_DrawID); vec3 lampN = normalize(objectNormal); vTone = texelFetch(tTone, ivec2(int(pid),0), 0).rgb; vTone *= vTone;`)
        .replace(/vIrr = aIrr\*aIrr\*uRange/, 'vIrr = lampAt(tLamp, pid, aBox.xyz, lampN)*uRange').replace(/aIrr2\*aIrr2\*uRange/, 'lampAt(tLampB, pid, aBox.xyz, lampN)*uRange'); };
    if (tree) { const d = new T.MeshDepthMaterial({ side: T.DoubleSide }); d.onBeforeCompile = (s) => { s.uniforms.uTime = G.uniforms.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aBox; uniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + MOVE); }; d.customProgramCacheKey = () => 'treedepth'; m.userData.depth = d; }
    return m;
  };
  const unpack = (page, kind, lod, geo) => { // one version of a model out of the page's shapes, in metres
    const E = page.extras, [part, v0, n, i0, ni] = E.kinds[kind][lod], g = page.geo[part], P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, k = K[kind], pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), uv = new Uint16Array(n * 2), box = new Uint8Array(n * 4), tree = TREE(k[0]);
    for (let i = 0; i < n; i++) { for (let e = 0; e < 3; e++) { const v = (P.array[(v0 + i) * P.itemSize + e] / 65535) * E.size[e] + E.lo[e]; pos[i * 3 + e] = v; box[i * 4 + e] = clamp(Math.round(((v - k[1 + e]) / Math.max(1e-4, k[4 + e] - k[1 + e])) * 255), 0, 255); nor[i * 4 + e] = N.array[(v0 + i) * N.itemSize + e]; } uv[i * 2] = U.array[(v0 + i) * U.itemSize]; uv[i * 2 + 1] = U.array[(v0 + i) * U.itemSize + 1];
      if (tree) box[i * 4 + 3] = Math.round(255 * clamp((Math.hypot(pos[i * 3], pos[i * 3 + 2]) - 0.35) / 2.2, 0, 1) * clamp(pos[i * 3 + 1] / 2 - 0.6, 0, 1)); }
    geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 4, true)); geo.setAttribute('uv', new T.BufferAttribute(uv, 2, true)); geo.setAttribute('aBox', new T.BufferAttribute(box, 4, true)); geo.setIndex(new T.BufferAttribute(g.index.array.slice(i0, i0 + ni), 1)); return geo;
  };
  // One model by itself, for things that move (doors, boards on the windows). Its light is set by whoever uses it, as with every moving thing. null: its file is not there.
  G.propMesh = (kind, o = {}) => {
    const k = K[kind], A = k && G.models && G.models.get('page' + k[0]); if (!A) return null; const name = 'prop' + k[0]; G.tex[name] = G.tex[name] || { map: A.mats[0].map, nr: A.mats[0].normal };
    const m = G.makeMat('dyn', name, { vc: false, side: T.DoubleSide, key: 'propdyn', patch: (fs) => fs.replace('(gDet.rg*2.-1.)*.34', '(gDet.rg*2.-1.)*.07').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(sampledDiffuseColor.rgb, diffuseColor.rgb, sampledDiffuseColor.a); diffuseColor.a = 1.;') }); if (o.color !== undefined) m.color.set(o.color);
    const g = new T.Mesh(unpack(A, kind, Math.min(o.lod || 0, A.extras.kinds[kind].length - 1), new T.BufferGeometry()), m); g.castShadow = g.receiveShadow = true; return g;
  };
  // Can the sun or the moon ever shine on it? What always stands in the shade of a roof throws no shadow of its own, so it is left out when the shadows are drawn.
  const inSun = (W, c, r, box, m) => { const suns = W.map.id === 'stop' ? ['stop'] : W.map.id === 'range' ? ['range'] : ['yard', 'yardNight'], p = new T.Vector3();
    for (const s of suns) { const d = G.LIGHTING[s].sun.dir, off = r * 2 + 0.05; for (let i = 0; i < 9; i++) { if (i === 8) p.copy(c); else p.set(box[i & 1 ? 3 : 0], box[i & 2 ? 4 : 1], box[i & 4 ? 5 : 2]).applyMatrix4(m); const x = p.x + d[0] * off, y = p.y + d[1] * off, z = p.z + d[2] * off; if (!W.map.world.inside(x, y, z, G.MASK.SEE) && !W.map.world.ray(x, y, z, d[0], d[1], d[2], 90, G.MASK.SEE)) return true; } } return false; };
  // Puts everything of a map on the screen. bake: { day, night, mains } what bake.js measured at the points, as stored.
  G.drawProps = (W, irr, bake) => {
    const list = W.map.placed || [], pages = {}, out = (W.placed = []), up = new T.Color(); for (const v of list) { const k = K[v.kind][0] + (OPEN.has(v.kind) ? '/' : ''); (pages[k] = pages[k] || []).push(v); }
    if (Object.keys(pages).some((p) => !(G.models && G.models.get('page' + p.replace('/', ''))))) { W.propsMissing = true; out.update = () => {}; return out; } // a file is missing: the whole map shows the simple shapes
    for (const id in pages) {
      const page = id.replace('/', '');
      const A = G.models.get('page' + page), all = pages[id], kinds = [...new Set(all.map((v) => v.kind))], n = all.length, rows = Math.ceil(n / COL), w = COL * 12, h = rows * 2, shape = {}; let nv = 0, ni = 0;
      for (const k of kinds) shape[k] = A.extras.kinds[k].map((q, l) => { nv += q[2]; ni += q[4]; return unpack(A, k, l, new T.BufferGeometry()); });
      const sheet = (from) => { const a = new Uint8Array(w * h * 4).fill(255); all.forEach((v, id) => { const x0 = (id % COL) * 12, y0 = ((id / COL) | 0) * 2; for (let j = 0; j < 24; j++) { const f = j >> 2, s = j & 1, t = (j >> 1) & 1, d = ((y0 + t) * w + x0 + f * 2 + s) * 4; for (let e = 0; e < 3; e++) a[d + e] = from[(v.first + j) * 3 + e]; } }); return a; };
      const pic = (a, x, y) => { const t = new T.DataTexture(a, x, y); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t; }, tone = new Uint8Array(n * 4); all.forEach((v, i) => { up.set(v.color); tone.set([Math.sqrt(up.r) * 255, Math.sqrt(up.g) * 255, Math.sqrt(up.b) * 255, 255], i * 4); });
      const day = sheet(bake.day), tex = { a: pic(day, w, h), b: bake.mains ? pic(sheet(bake.mains), w, h) : null, tone: pic(tone, n, 1) }; tex.tone.minFilter = tex.tone.magFilter = T.NearestFilter;
      if (bake.night) irr.push({ a: { set array(v) { tex.a.image.data = v; }, set needsUpdate(v) { tex.a.needsUpdate = v; } }, day, night: sheet(bake.night) });
      const mat = paint(W, page, tex, page !== id), B = new T.BatchedMesh(n, nv, ni, mat); B.name = 'b_' + id; B.sortObjects = false; B.castShadow = B.receiveShadow = true; B.matrixAutoUpdate = false; if (mat.userData.depth) B.customDepthMaterial = mat.userData.depth;
      const ids = {}; for (const k of kinds) ids[k] = shape[k].map((g) => B.addGeometry(g)); for (const v of all) { const id = B.addInstance(ids[v.kind][0]), k = K[v.kind], big = Math.max(v.s[0], v.s[1], v.s[2]); B.setMatrixAt(id, matrix(v)); const c = new T.Vector3((k[1] + k[4]) / 2, (k[2] + k[5]) / 2, (k[3] + k[6]) / 2).applyMatrix4(matrix(v)); out.push({ v, B, id, geo: ids[v.kind], now: 0, on: true, c, r: Math.hypot(k[4] - k[1], k[5] - k[2], k[6] - k[3]) * big }); }
      const shade = out.filter((o) => o.B === B && !inSun(W, o.c, o.r / 2, K[o.v.kind].slice(1), matrix(o.v))), cast = B.onBeforeShadow; if (shade.length === n) B.castShadow = false; else if (shade.length) B.onBeforeShadow = function (...a) { for (const o of shade) if (o.on && !o.gone) B.setVisibleAt(o.id, false); cast.apply(this, a); for (const o of shade) if (o.on && !o.gone) B.setVisibleAt(o.id, true); }; B.userData.shade = shade.length;
      W.root.add(B); W.meshes.push(B);
    }
    out.update = (p, zoom) => { const q = (G.settings && G.settings.quality) || 'high', a = NEAR[q] || NEAR.high, b = FIX[q] || FIX.high; for (const o of out) { if (o.gone) continue; const r = Math.min(o.r, 2.6), d = Math.max(0, Math.hypot(o.c.x - p.x, o.c.y - p.y, o.c.z - p.z) - o.r * 0.3) * zoom, k = d < a[0] * r + b[0] ? 0 : d < a[1] * r + b[1] ? 1 : 2; let l = Math.min(k, o.geo.length - 1); if (l > o.now && d < (a[o.now] * r + b[o.now]) * 1.1) l = o.now; if (l !== o.now) { o.now = l; o.B.setGeometryIdAt(o.id, o.geo[l]); } const on = o.r > 2.2 || d < a[2] * o.r + b[2]; if (on !== o.on) { o.on = on; o.B.setVisibleAt(o.id, on); } } };
    out.update({ x: 0, y: 2, z: 0 }, 1); return out;
  };
})();
