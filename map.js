// map.js - "Saltline Yard": layout data only (boxes, props, colliders, lamps, markers).
// Runs in the browser and in Node (bake.js), so nothing here touches the DOM or materials.
(function () {
  const G = globalThis.G, T = globalThis.THREE;

  // metres covered by one texture repeat, and mean albedo used for bounced light
  G.MATS = {
    asphalt: { s: 5, a: [0.13, 0.13, 0.135] }, pave: { s: 3, a: [0.36, 0.34, 0.31] },
    concrete: { s: 4, a: [0.42, 0.4, 0.37] }, plaster: { s: 5, a: [0.62, 0.55, 0.45] },
    plasterIn: { s: 4, a: [0.55, 0.54, 0.5] }, brick: { s: 2.4, a: [0.4, 0.23, 0.17] },
    corr: { s: 3, a: [0.4, 0.42, 0.43] }, contain: { s: 2.4, a: [0.5, 0.5, 0.5] },
    wood: { s: 1.6, a: [0.42, 0.29, 0.17] }, metal: { s: 2, a: [0.4, 0.4, 0.4] },
    grate: { s: 1.5, a: [0.3, 0.3, 0.31] }, floor: { s: 3.2, a: [0.36, 0.35, 0.32] },
    roof: { s: 4, a: [0.2, 0.2, 0.2] }, fabric: { s: 1, a: [0.42, 0.36, 0.25] },
  };
  G.SUN = { dir: [-0.62, 0.56, -0.44], color: [1.0, 0.8, 0.58], power: 9.5 };
  (function () { const d = G.SUN.dir, l = Math.hypot(d[0], d[1], d[2]); G.SUN.dir = d.map((v) => v / l); })();
  // Analytic sky; mirrored in GLSL by worldrender.js so baked and displayed skies agree.
  G.skyColor = (x, y, z, out) => {
    const s = G.SUN.dir, m = Math.max(0, x * s[0] + y * s[1] + z * s[2]);
    const h = Math.pow(1 - Math.max(y, 0), 4), g = Math.pow(m, 6) * 0.45 + Math.pow(m, 40) * 0.8;
    out[0] = (0.2 + (0.95 - 0.2) * h) * 1.15 + g * 1.5;
    out[1] = (0.4 + (0.8 - 0.4) * h) * 1.15 + g * 0.95;
    out[2] = (0.78 + (0.68 - 0.78) * h) * 1.15 + g * 0.5;
    return out;
  };

  // Atlas of painted signs / decals: name -> [width,height] in pixels, packed in rows.
  const SIGNS = {
    customs: [1024, 150], depot: [1024, 150], norvik: [512, 128], halcyon: [512, 128], ortus: [512, 128], blueport: [512, 128],
    hazard: [512, 64], line: [512, 32], crosswalk: [512, 256], arrow: [128, 256], oil: [256, 256], oil2: [256, 256],
    bay1: [256, 256], bay2: [256, 256], bay3: [256, 256], zoneA: [256, 256], zoneB: [256, 256], zoneC: [256, 256],
    danger: [192, 192], nosmoke: [192, 192], warning: [192, 192], fuel: [512, 160], garage: [512, 128],
    poster1: [192, 288], poster2: [192, 288], poster3: [192, 288], tag1: [512, 256], tag2: [512, 256],
    leak: [128, 256], leak2: [128, 256], keep: [512, 96], slow: [256, 192], trash: [256, 256], crackd: [256, 256],
  };
  const SIGNS2 = {
    lsdiner: [1000, 150], lsmotel: [1000, 150], lsgarage: [1000, 150], lsradio: [1000, 150],
    lsup: [512, 128], lsperk1: [400, 128], lsperk2: [400, 128], lsvac: [384, 128], lsopen: [256, 128],
    lsmenu: [512, 128], lspower: [256, 128], lsexit: [256, 128], lsfuel: [256, 128], lsblood: [256, 128], lsno1: [120, 128], lsno2: [120, 128], lsno3: [120, 128],
  };
  G.SIGN_SIZE = 2048;
  G.GLOW_SIGNS = ['lsdiner', 'lsmotel', 'lsgarage', 'lsradio', 'lsup', 'lsperk1', 'lsperk2', 'lsvac', 'lsopen']; // shine when the power is on
  G.signRects = (() => {
    const r = {}; let x = 0, y = 0, rowH = 0;
    for (const k of Object.keys(SIGNS).sort((a, b) => SIGNS[b][1] - SIGNS[a][1])) {
      const [w, h] = SIGNS[k];
      if (x + w + 4 > G.SIGN_SIZE) { x = 0; y += rowH + 4; rowH = 0; }
      r[k] = { x, y, w, h }; x += w + 4; rowH = Math.max(rowH, h);
    }
    // The signs of the truck stop (last-stop-map.js) are packed below these, so nothing above ever moves.
    x = 0; y += rowH + 4; rowH = 0;
    for (const k in SIGNS2) { const [w, h] = SIGNS2[k]; if (x + w + 4 > G.SIGN_SIZE) { x = 0; y += rowH + 4; rowH = 0; } r[k] = { x, y, w, h }; x += w + 4; rowH = Math.max(rowH, h); }
    return r;
  })();

  G.BOUNDS = { x0: -46, x1: 46, z0: -32, z1: 32 };
  G.MAP_NAME = 'SALTLINE YARD';

  // Merge identical vertices so baked per-vertex light stays small.
  const weld = (P) => {
    const seen = new Map(), idx = [], out = { pos: [], nor: [], uv: [], col: [], index: idx, base: P.base || 0 }, q = (v) => Math.round(v * 500);
    for (let i = 0; i < P.pos.length / 3; i++) {
      const a = i * 3, b = i * 2;
      const k = q(P.pos[a]) + ',' + q(P.pos[a + 1]) + ',' + q(P.pos[a + 2]) + ',' + Math.round(P.nor[a] * 40) + ',' + Math.round(P.nor[a + 1] * 40) + ',' + Math.round(P.nor[a + 2] * 40) + ',' + q(P.uv[b]) + ',' + q(P.uv[b + 1]) + ',' + P.col[a].toFixed(3);
      let j = seen.get(k);
      if (j === undefined) {
        j = out.pos.length / 3; seen.set(k, j);
        for (let c = 0; c < 3; c++) { out.pos.push(P.pos[a + c]); out.nor.push(P.nor[a + c]); out.col.push(P.col[a + c]); }
        out.uv.push(P.uv[b], P.uv[b + 1]);
      }
      idx.push(j);
    }
    return out;
  };

  // The building blocks every map is made of. R: its own random numbers. The second map (last-stop-map.js) uses the same ones.
  // opt.rails: railings and handrails are solid bar by bar. People cannot get through them anywhere, bullets and grenades only through the gaps. 'stairs' = only the sloping handrails of the metal stairs.
  G.mapKit = (world, R, opt = {}) => {
    const boxes = [], props = {}, lamps = [], glass = [], windows = [], barrels = [], shafts = [], emissive = [], flagsPts = [];
    const { MOVE, SHOT, SEE } = G.MASK;

    /* ---------- builders ---------- */
    // Box with base centre (x,y,z). opt: ry, tint, mats{px,nx,py,ny,pz,nz}, col(false = visual), mask, skip
    const box = (x, y, z, w, h, d, mat, o = {}) => {
      if (olden) { if (olden > 1 && o.col !== false) { const c = new T.Color(o.tint === undefined ? 0xffffff : o.tint), a = G.MATS[mat].a; world.add({ x, y, z, w, h, d, ry: o.ry, mat: o.hit || mat, mask: o.mask, alb: [a[0] * c.r, a[1] * c.g, a[2] * c.b] }); } return prop(mat, new T.BoxGeometry(w, h, d), mat4(x, y + h / 2, z, o.ry || 0), o.tint); }
      boxes.push({ x, y, z, w, h, d, mat, ry: o.ry || 0, tint: o.tint === undefined ? 0xffffff : o.tint, mats: o.mats || null, skip: o.skip || '', off: o.off || 0, local: !!o.local });
      if (o.col !== false) {
        const c = new T.Color(o.tint === undefined ? 0xffffff : o.tint), a = G.MATS[mat].a;
        return world.add({ x, y, z, w, h, d, ry: o.ry, mat: o.hit || mat, mask: o.mask, alb: [a[0] * c.r, a[1] * c.g, a[2] * c.b] });
      }
    };
    const clip = (x, y, z, w, h, d, ry = 0, mask = MOVE, mat = 'metal') => world.add({ x, y, z, w, h, d, ry, mask, mat });

    // Straight wall with openings. axis 'x' runs along X at fixed z; ops: [from,to,sill,head,kind]
    const wall = (axis, fixed, a0, a1, y, h, t, mat, ops = [], o = {}) => {
      const put = (s0, s1, y0, hh, extra) => {
        if (s1 - s0 < 0.01 || hh < 0.01) return;
        const c = (s0 + s1) / 2;
        const oo = Object.assign({}, o, extra);
        if (axis === 'x') box(c, y0, fixed, s1 - s0, hh, t, mat, oo); else box(fixed, y0, c, t, hh, s1 - s0, mat, oo);
      };
      ops = ops.slice().sort((p, q) => p[0] - q[0]);
      let cur = a0;
      for (const [s0, s1, sill, head, kind] of ops) {
        if (sill > 0.3 && head - sill > 1.1 && kind !== 'none') windows.push({ axis, at: fixed, s0, s1, sill: y + sill, head: y + head, t }); // big enough to climb through
        put(cur, s0, y, h);
        if (sill > 0) put(s0, s1, y, sill);
        if (head < h) put(s0, s1, y + head, h - head);
        cur = s1;
        if (kind === 'none') continue;
        // painted frame
        const f = 0.09, ft = t + 0.08, tint = o.trim || 0x5b6066, m = 'metal';
        const fr = (s, yy, sw, hh) => (axis === 'x' ? box(s, yy, fixed, sw, hh, ft, m, { col: false, tint }) : box(fixed, yy, s, ft, hh, sw, m, { col: false, tint }));
        fr(s0 + f / 2, y + sill, f, head - sill); fr(s1 - f / 2, y + sill, f, head - sill); fr((s0 + s1) / 2, y + head - f, s1 - s0, f);
        if (sill > 0) {
          fr((s0 + s1) / 2, y + sill - 0.05, s1 - s0 + 0.12, 0.09);
          if (kind === 'glass') {
            const n = Math.max(1, Math.round((s1 - s0) / 1.3)), pw = (s1 - s0 - f * 2) / n;
            for (let i = 0; i < n; i++) {
              const c = s0 + f + pw * (i + 0.5);
              glass.push({ x: axis === 'x' ? c : fixed, y: y + sill + 0.04, z: axis === 'x' ? fixed : c, w: pw - 0.04, h: head - sill - f - 0.04, axis });
              if (i) fr(s0 + f + pw * i, y + sill, 0.05, head - sill);
            }
          }
        }
      }
      put(cur, a1, y, h);
    };

    // One bar of a railing, for bullets and grenades. No marks are left on it: they would be wider than the bar.
    const BAR = { kind: 'bar' }, bar = (x, y, z, w, h, d, ry = 0, slope = 0) => world.add({ x, y, z, w, h, d, ry, slope, mask: SHOT, mat: 'metal', ref: BAR });
    // Railing between two points: visible bars, blocks movement but not bullets (with opt.rails the bars stop those too).
    const rail = (x0, z0, x1, z1, y, tint = 0xc9a227) => {
      const L = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      const o = { ry, tint, col: false };
      box(cx, y + 1.0, cz, L, 0.06, 0.06, 'metal', o); box(cx, y + 0.52, cz, L, 0.04, 0.04, 'metal', o); box(cx, y, cz, L, 0.12, 0.03, 'metal', o);
      const n = Math.max(1, Math.round(L / 1.4));
      for (let i = 0; i <= n; i++) { const t = i / n; box(x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, 0.05, 1.03, 0.05, 'metal', { tint, col: false }); }
      if (G.dress) G.dress.railing({ prop, mat4 }, x0, z0, x1, z1, y, tint);
      if (opt.rails !== true) { clip(cx, y, cz, L, 1.05, 0.08, ry); return; }
      world.add({ x: cx, y, z: cz, w: L, h: 1.05, d: 0.08, ry, mask: MOVE, mat: 'metal', open: true });
      bar(cx, y + 1.0, cz, L, 0.06, 0.06, ry); bar(cx, y + 0.52, cz, L, 0.04, 0.04, ry); bar(cx, y, cz, L, 0.12, 0.03, ry); for (let i = 0; i <= n; i++) { const t = i / n; bar(x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, 0.05, 1.03, 0.05); }
    };

    // Stairs climbing from (x,z) along dir; origin is the centre of the bottom edge.
    const stairs = (x, z, dir, y0, y1, run, width, metal, o = {}) => {
      const n = Math.ceil((y1 - y0) / 0.21), rise = (y1 - y0) / n, step = run / n;
      const dx = dir === '+x' ? 1 : dir === '-x' ? -1 : 0, dz = dir === '+z' ? 1 : dir === '-z' ? -1 : 0;
      for (let i = 0; i < n; i++) {
        const c = (i + 0.5) * step, top = y0 + rise * (i + 1) - (i === n - 1 ? 0.004 : 0) /* never level with the floor it leads to */, bx = x + dx * c, bz = z + dz * c;
        const w = dx ? step + 0.02 : width, d = dz ? step + 0.02 : width;
        if (metal) box(bx, top - 0.07, bz, w, 0.07, d, 'grate', o); else box(bx, y0, bz, w, top - y0, d, 'concrete', o);
      }
      if (metal) { // stringers and handrails
        const L = Math.hypot(run, y1 - y0), ang = Math.atan2(y1 - y0, run);
        for (const s of [-1, 1]) {
          const g = new T.BoxGeometry(L, 0.24, 0.05), m = new T.Matrix4();
          const ry = dx > 0 ? 0 : dx < 0 ? Math.PI : dz > 0 ? -Math.PI / 2 : Math.PI / 2;
          const ox = dz ? s * width / 2 : 0, oz = dx ? s * width / 2 : 0;
          const e = new T.Matrix4().makeRotationY(ry).multiply(new T.Matrix4().makeRotationZ(ang));
          m.makeTranslation(x + dx * run / 2 + ox, (y0 + y1) / 2 - 0.05, z + dz * run / 2 + oz).multiply(e);
          prop('metal', g, m, 0xc9a227);
          for (const hh of [1.0, 0.55]) prop('metal', new T.BoxGeometry(L, 0.05, 0.05), new T.Matrix4().makeTranslation(x + dx * run / 2 + ox, (y0 + y1) / 2 + hh, z + dz * run / 2 + oz).multiply(e), 0xc9a227);
          for (let i = 0; i <= 4; i++) { const t = i / 4; prop('metal', new T.BoxGeometry(0.05, 1.0, 0.05), mat4(x + dx * run * t + ox, y0 + (y1 - y0) * t + 0.5, z + dz * run * t + oz), 0xc9a227); }
          if (!opt.rails) continue;
          // Solid along the slope: for people from the beam under the steps up to the handrail, for bullets the beam, the two bars and the posts themselves.
          const k = (y1 - y0) / run, up = 1 / Math.cos(ang), hx = x + dx * run / 2 + ox, hz = z + dz * run / 2 + oz, my = (y0 + y1) / 2, low = my - 0.05 - 0.12 * up;
          world.add({ x: hx, y: low, z: hz, w: run, h: my + 1.0 + 0.025 * up - low, d: 0.06, ry, slope: k, mask: MOVE, mat: 'metal', open: true }).thin = true;
          bar(hx, low, hz, run, 0.24 * up, 0.05, ry, k); for (const hh of [1.0, 0.55]) bar(hx, my + hh - 0.025 * up, hz, run, 0.05 * up, 0.05, ry, k);
          for (let i = 0; i <= 4; i++) { const t = i / 4; bar(x + dx * run * t + ox, y0 + (y1 - y0) * t, z + dz * run * t + oz, 0.05, 1.0, 0.05); }
        }
      }
    };

    const mat4 = (x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
      new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), new T.Vector3(sx, sy, sz));

    // Arbitrary geometry merged per material, coloured and lit per vertex.
    let into = props; // where props go
    // Models from props.glb (props.js). What a model replaces is still drawn by code into 'spare', in case the file is missing; it also keeps every random number after it as it was.
    const placed = [], put = G.propKit(world, placed), spare = {}; let olden = 0; const old = (f, solid) => { const was = into, w2 = olden; into = spare; olden = solid ? 2 : 1; f(); into = was; olden = w2; }; /* what a model stands in for now: only drawn when the model's file is missing. solid: its boxes still stop people and bullets, the model has the same size */
    const prop = (mat, geo, m, color = 0xffffff, uvScale = 1) => {
      let g = geo.index ? geo.toNonIndexed() : geo.clone();
      if (m) g.applyMatrix4(m);
      const n = g.attributes.position.count, c = new T.Color(color), P = into[mat] || (into[mat] = { pos: [], nor: [], uv: [], col: [] });
      const p = g.attributes.position.array, q = g.attributes.normal.array, u = g.attributes.uv ? g.attributes.uv.array : new Float32Array(n * 2);
      for (let i = 0; i < n * 3; i++) { P.pos.push(p[i]); P.nor.push(q[i]); }
      for (let i = 0; i < n; i++) { P.uv.push(u[i * 2] * uvScale, u[i * 2 + 1] * uvScale); P.col.push(c.r, c.g, c.b); }
    };
    const cyl = (mat, x, y, z, r, h, color, o = {}) => prop(mat, new T.CylinderGeometry(o.rt === undefined ? r : o.rt, r, h, o.seg || 14, 1, !!o.open), mat4(x, y + h / 2, z, o.ry || 0, o.rx || 0, o.rz || 0), color, o.uv || 1);

    // Painted sign / decal quad facing +Z before rotation.
    const sign = (name, x, y, z, w, h, ry = 0, rx = 0, color = 0xffffff, rz = 0) => {
      const r = G.signRects[name], S = G.SIGN_SIZE, g = new T.PlaneGeometry(w, h), uv = g.attributes.uv;
      for (let i = 0; i < 4; i++) uv.setXY(i, (r.x + 1 + uv.getX(i) * (r.w - 2)) / S, 1 - (r.y + 1 + (1 - uv.getY(i)) * (r.h - 2)) / S);
      prop('sign', g, new T.Matrix4().makeTranslation(x, y, z).multiply(new T.Matrix4().makeRotationY(ry)).multiply(new T.Matrix4().makeRotationX(rx)).multiply(new T.Matrix4().makeRotationZ(rz)), color);
    };
    const mark = (name, x, z, w, h, rot = 0, y = 0.012) => sign(name, x, y, z, w, h, 0, -Math.PI / 2, 0xffffff, rot);

    // Fixture + baked point light
    const lamp = (x, y, z, w, d, color, power, o = {}) => {
      if (!o.bare) box(x, y, z, w + 0.1, 0.09, d + 0.1, 'metal', { col: false, tint: 0x3a3d40 });
      emissive.push({ x, y: y - 0.03, z, w, h: 0.05, d, color, k: o.k || 6 });
      lamps.push({ x, y: y - 0.12, z, color: new T.Color(color).toArray(), power: power * 1.9 });
    };

    /* ---------- reusable props ---------- */
    const CONT = { red: 0x9c3a2c, blue: 0x2f5f86, green: 0x3f6b4d, orange: 0xc26a2a, grey: 0x7f8688, yellow: 0xc79a35, white: 0xc9c9c2, teal: 0x2c7a78 };
    // Shipping container 6.06 x 2.6 x 2.44. alongX, open = walk-through
    const container = (x, z, alongX, level, color, o = {}) => {
      const L = 6.06, W = 2.44, H = 2.6, y = level * H + (o.lift || 0), tint = CONT[color], w = alongX ? L : W, d = alongX ? W : L;
      const ends = alongX ? [1, 0] : [0, 1];
      if (o.open) {
        const t = 0.08, fl = { tint: 0x8a6d4b };
        box(x, y, z, w, 0.14, d, 'wood', fl);
        box(x, y + H - 0.1, z, w, 0.1, d, 'contain', { tint, hit: 'metal', mats: { py: 'metal' } });
        for (const s of [-1, 1]) box(x + (alongX ? 0 : s * (W / 2 - t / 2)), y + 0.14, z + (alongX ? s * (W / 2 - t / 2) : 0), alongX ? L : t, H - 0.24, alongX ? t : L, 'contain', { tint, hit: 'metal' });
        for (const s of [-1, 1]) for (const q of [-1, 1]) { // doors folded back along the sides
          const px = x + ends[0] * s * (L / 2 + 0.55) + (alongX ? 0 : q * (W / 2 + 0.03)), pz = z + ends[1] * s * (L / 2 + 0.55) + (alongX ? q * (W / 2 + 0.03) : 0);
          box(px, y + 0.1, pz, alongX ? 1.1 : 0.06, H - 0.2, alongX ? 0.06 : 1.1, 'contain', { tint, hit: 'metal' });
        }
        if (level === 0) lamp(x, y + H - 0.2, z, alongX ? 1 : 0.12, alongX ? 0.12 : 1, 0xffd9a0, 5, { k: 4 });
      } else box(x, y, z, w, H, d, 'contain', { tint, hit: 'metal', mats: { py: 'metal' } });
      // corner posts and rails
      const ct = new T.Color(tint).multiplyScalar(0.72).getHex(), p = 0.12, e = 0.025, UP = 0.012; // UP: the frame starts a little above the one of the container below, which sticks out 1 cm at the top
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(x + sx * (w / 2 - p / 2 + e), y + UP, z + sz * (d / 2 - p / 2 + e), p, H + 0.01 - UP, p, 'metal', { col: false, tint: ct });
      for (const yy of [0, H - 0.13]) for (const s of [-1, 1]) {
        const up = yy ? 0 : UP, hh = (o.open && !yy ? 0.115 : 0.14) - up; // under the edge of a floor people walk on, never level with it
        box(x, y + yy + up, z + s * (d / 2 - p / 2 + e * 0.7), w - p, hh, p, 'metal', { col: false, tint: ct });
        box(x + s * (w / 2 - p / 2 + e * 0.7), y + yy + up, z, p, hh, d - p, 'metal', { col: false, tint: ct });
      }
      if (!o.open) { // door hardware on one end
        const s = o.flip ? -1 : 1;
        for (const q of [-0.75, -0.3, 0.3, 0.75]) {
          const bx = x + ends[0] * s * (L / 2 + 0.05) + ends[1] * q, bz = z + ends[1] * s * (L / 2 + 0.05) + ends[0] * q;
          cyl('metal', bx, y + 0.12, bz, 0.022, H - 0.25, 0xb8bcbe, { seg: 6 });
          box(bx, y + 1.05, bz, ends[1] ? 0.26 : 0.03, 0.04, ends[0] ? 0.26 : 0.03, 'metal', { col: false, tint: 0xb8bcbe });
        }
      }
      if (G.dress) G.dress.container({ prop, mat4 }, x, y, z, alongX, tint, o.flip, o.open); // small parts, only to look at (map-details.js)
      const brand = o.brand;
      if (brand) for (const s of [-1, 1]) {
        if (alongX) sign(brand, x + 0.3, y + 1.55, z + s * (W / 2 + 0.035), 3.6, 0.9, s > 0 ? 0 : Math.PI, 0, 0xe8e6de);
        else sign(brand, x + s * (W / 2 + 0.035), y + 1.55, z + 0.3, 3.6, 0.9, s * Math.PI / 2, 0, 0xe8e6de);
      }
    };

    const crate = (x, y, z, s, ry = 0, tint = 0xffffff, hh) => {
      const rim = 0.014; // the frame stands this far above the lid. Level with it, the two flicker
      const h = hh || s;
      box(x, y, z, s, h, s, 'wood', { ry, tint, local: true });
      const f = 0.09, t = new T.Color(tint).multiplyScalar(0.8).getHex();
      const c = Math.cos(ry), q = Math.sin(ry), at = (lx, ly, lz, w, hy, d) => box(x + lx * c + lz * q, y + ly, z - lx * q + lz * c, w, hy, d, 'wood', { ry, tint: t, col: false, local: true });
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        at(a * (s / 2 - f / 2 + 0.02), 0, b * (s / 2 - f / 2 + 0.02), f, h, f);
        at(0, a > 0 ? h - f + rim : 0, b * (s / 2 - f / 2 + 0.018), s, f, f); at(b * (s / 2 - f / 2 + 0.018), a > 0 ? h - f + rim * 0.5 : 0, 0, f, f, s);
      }
    };
    const milCrate = (x, y, z, ry = 0, tint = 0x5c6b46) => { // long ammo-style case
      box(x, y, z, 1.3, 0.55, 0.65, 'metal', { ry, tint, local: true });
      box(x, y + 0.4, z, 1.34, 0.05, 0.69, 'metal', { ry, tint: 0x3f4a31, col: false, local: true });
    };
    const pallet = (x, y, z, ry = 0) => {
      const c = Math.cos(ry), q = Math.sin(ry), at = (lx, ly, lz, w, h, d) => box(x + lx * c + lz * q, y + ly, z - lx * q + lz * c, w, h, d, 'wood', { ry, col: false, tint: 0xd8c4a0, local: true });
      for (const o of [-0.5, 0, 0.5]) at(0, 0, o * 0.9, 1.2, 0.1, 0.1);
      for (let i = 0; i < 6; i++) at(-0.52 + i * 0.208, 0.1, 0, 0.15, 0.03, 1.0);
      clip(x, y, z, 1.2, 0.13, 1.0, ry, 7, 'wood');
    };
    const goods = (x, z, ry = 0, h = 1.2, tint = 0xb99b6b) => { // wrapped goods on a pallet
      pallet(x, 0, z, ry); box(x, 0.13, z, 1.1, h, 0.92, 'fabric', { ry, tint, hit: 'wood', local: true });
      box(x, 0.13 + h * 0.5, z, 1.12, 0.05, 0.94, 'metal', { ry, tint: 0x222222, col: false });
    };
    const barrel = (x, z, color = 0x3d5f77, y = 0) => {
      cyl('metal', x, y, z, 0.29, 0.88, color, { seg: 16 });
      for (const yy of [0.02, 0.3, 0.58, 0.85]) cyl('metal', x, y + yy, z, 0.305, 0.03, color, { seg: 16 });
      if (G.dress) G.dress.barrel({ prop, mat4, cyl }, x, y, z, color);
      clip(x, y, z, 0.54, 0.88, 0.54, 0, 7);
    };
    const jersey = (x, z, ry = 0, tint = 0xffffff, L = 2.4) => {
      const s = new T.Shape([[-0.3, 0], [0.3, 0], [0.3, 0.12], [0.16, 0.32], [0.1, 0.86], [-0.1, 0.86], [-0.16, 0.32], [-0.3, 0.12]].map((p) => new T.Vector2(p[0], p[1])));
      const g = new T.ExtrudeGeometry(s, { depth: L, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1, steps: 1 }); g.translate(0, 0, -L / 2);
      prop('concrete', g, mat4(x, 0, z, ry + Math.PI / 2), tint, 0.4);
      clip(x, 0, z, L, 0.87, 0.36, ry, 7, 'concrete');
    };
    const bagGeo = (() => { const g = new T.SphereGeometry(0.5, 8, 6); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = (v) => Math.sign(v) * Math.pow(Math.abs(v) * 2, 0.62) / 2; p.setXYZ(i, f(p.getX(i)), f(p.getY(i)), f(p.getZ(i))); } g.computeVertexNormals(); return g; })();
    const sandbags = (x, z, ry, len, rows) => {
      const c = Math.cos(ry), q = Math.sin(ry), n = Math.round(len / 0.55);
      for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
        const lx = -len / 2 + (i + 0.5 + (r % 2 ? 0.25 : -0.1)) * (len / n), lz = R.range(-0.04, 0.04);
        const col = new T.Color(0xa8946a).multiplyScalar(R.range(0.8, 1.08)).getHex();
        prop('fabric', bagGeo, mat4(x + lx * c + lz * q, 0.11 + r * 0.2, z - lx * q + lz * c, ry + R.range(-0.12, 0.12), R.range(-0.05, 0.05), 0, 0.6, 0.23, 0.4), col, 2);
      }
      clip(x, 0, z, len, rows * 0.2 + 0.05, 0.4, ry, 7, 'fabric');
    };
    const tyreGeo = new T.TorusGeometry(0.27, 0.115, 7, 16);
    const tyres = (x, z, n, y = 0) => { for (let i = 0; i < n; i++) prop('rubber', tyreGeo, mat4(x + R.range(-0.04, 0.04), y + 0.11 + i * 0.21, z + R.range(-0.04, 0.04), R() * 3, Math.PI / 2), 0x2a2a2a); const c = clip(x, y, z, 0.68, n * 0.21, 0.68, 0, 7, 'fabric'), L = (world.tires = world.tires || []); c.tire = { i: L.length, x, y, z, n, top: y + n * 0.21 }; L.push(c.tire); }; // loose tyres: people bounce on them
    const cone = (x, z) => { cyl('rubber', x, 0, z, 0.2, 0.03, 0x222222, { seg: 8 }); cyl('metal', x, 0.03, z, 0.14, 0.5, 0xd9571c, { rt: 0.025, seg: 10 }); cyl('metal', x, 0.27, z, 0.088, 0.09, 0xe8e8e8, { rt: 0.066, seg: 10 }); };
    const wheel = (x, y, z, r, ry) => { prop('rubber', new T.CylinderGeometry(r, r, 0.24, 16), mat4(x, y, z, ry, 0, Math.PI / 2), 0x232323); prop('metal', new T.CylinderGeometry(r * 0.58, r * 0.58, 0.26, 10), mat4(x, y, z, ry, 0, Math.PI / 2), 0x9a9da0); };
    const profile = (pts, width, bevel = 0.05) => {
      const g = new T.ExtrudeGeometry(new T.Shape(pts.map((p) => new T.Vector2(p[0], p[1]))), { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, steps: 1 });
      g.translate(0, 0, -width / 2 + bevel); return g;
    };
    const place = (ox, oz, ry) => (lx, ly, lz, r2 = 0) => mat4(ox + lx * Math.cos(ry) + lz * Math.sin(ry), ly, oz - lx * Math.sin(ry) + lz * Math.cos(ry), ry + r2);
    // Vehicles are models of their own (vehicles.js). The two below are the older ones drawn by code: only used when vehicles.glb cannot be loaded.
    const vehicles = [], vehicle = (type, x, z, ry, o = {}) => { const v = G.putVehicle(world, type, x, z, ry, o); vehicles.push(v);
      v.old = () => { const was = into, P = (into = {}), c = v.paint, up = v.y; if (type === 'lorry') truckCab(x, z, ry, c); else if (type === 'forklift') forkliftBox(x, z, ry); else if (type === 'extinguisher') bottle(x, up, z, ry); else if (v.k.native) { prop('metal', new T.BoxGeometry(v.L, v.H - (v.k.under * v.sy || 0), v.W * 2), mat4(x, up + (v.H + v.k.under * v.sy) / 2, z, ry), c); for (const [wx, t, r] of v.wheels) for (const e of [-1, 1]) prop('rubber', new T.CylinderGeometry(r, r, 0.3, 18), place(x, z, ry)(wx, up + r, e * t).multiply(new T.Matrix4().makeRotationX(Math.PI / 2)), 0x232323); } else car(x, z, ry, c, type === 'pickup', up); into = was; return P; };
      return v; };
    // Saloon / pickup, long axis X
    const car = (x, z, ry, color, pickup, up = 0) => { // up: how high it stands, for one on a lift
      const at0 = place(x, z, ry), at = (lx, ly, lz) => at0(lx, ly + up, lz), P = (m, g, lx, ly, lz, c) => prop(m, g, at(lx, ly, lz), c);
      if (pickup) {
        P('paint', profile([[-2.35, 0.42], [2.3, 0.42], [2.35, 0.75], [2.25, 0.98], [0.95, 1.06], [-2.35, 1.06]], 1.8, 0.06), 0, 0, 0, color);
        P('glassd', profile([[-0.75, 1.05], [1.05, 1.05], [0.42, 1.62], [-0.62, 1.64]], 1.56, 0.05), 0, 0, 0, 0x11161a);
        P('paint', profile([[-0.7, 1.6], [0.45, 1.6], [0.38, 1.69], [-0.62, 1.7]], 1.5, 0.04), 0, 0, 0, color);
        P('metal', new T.BoxGeometry(1.35, 0.04, 1.5), -1.55, 1.1, 0, 0x26282a);
      } else {
        P('paint', profile([[-2.15, 0.38], [2.15, 0.38], [2.2, 0.7], [2.05, 0.86], [1.0, 0.95], [-1.7, 0.98], [-2.15, 0.92]], 1.74, 0.07), 0, 0, 0, color);
        P('glassd', profile([[-1.5, 0.95], [1.05, 0.93], [0.35, 1.38], [-0.95, 1.4]], 1.5, 0.06), 0, 0, 0, 0x11161a);
        P('paint', profile([[-0.98, 1.37], [0.36, 1.36], [0.22, 1.44], [-0.85, 1.45]], 1.42, 0.03), 0, 0, 0, color);
      }
      for (const a of [-1.4, 1.42]) for (const s of [-1, 1]) { const m = at(a, 0.33, s * 0.8); prop('rubber', new T.CylinderGeometry(0.33, 0.33, 0.24, 16), m.clone().multiply(new T.Matrix4().makeRotationX(Math.PI / 2)), 0x232323); prop('metal', new T.CylinderGeometry(0.19, 0.19, 0.27, 10), m.clone().multiply(new T.Matrix4().makeRotationX(Math.PI / 2)), 0x9a9da0); }
      for (const s of [-0.62, 0.62]) { P('metal', new T.BoxGeometry(0.06, 0.13, 0.34), 2.24, 0.7, s, 0xf2efe0); P('metal', new T.BoxGeometry(0.06, 0.13, 0.3), -2.24, 0.75, s, 0x8a1512); }
      P('rubber', new T.BoxGeometry(0.12, 0.2, 1.7), 2.24, 0.46, 0, 0x1d1f21); P('rubber', new T.BoxGeometry(0.12, 0.2, 1.7), -2.24, 0.46, 0, 0x1d1f21); if (G.dress) G.dress.car(P, pickup, color);
    };
    const truckCab = (x, z, ry, color) => {
      const at = place(x, z, ry), P = (m, g, lx, ly, lz, c) => prop(m, g, at(lx, ly, lz), c);
      P('paint', profile([[-1.1, 0.7], [1.3, 0.7], [1.35, 1.5], [1.15, 2.75], [-1.1, 2.95]], 2.3, 0.08), 0, 0, 0, color);
      P('glassd', profile([[1.2, 1.65], [1.42, 1.65], [1.22, 2.55], [1.05, 2.55]], 2.0, 0.03), 0, 0, 0, 0x11161a);
      for (const s of [-1, 1]) P('glassd', new T.BoxGeometry(0.9, 0.75, 0.04), 0.45, 2.05, s * 1.16, 0x11161a);
      P('rubber', new T.BoxGeometry(2.6, 0.5, 2.1), 0, 0.55, 0, 0x1d1f21);
      P('metal', new T.BoxGeometry(0.08, 0.5, 1.7), 1.42, 1.0, 0, 0x3b3f43);
      for (const s of [-0.85, 0.85]) P('metal', new T.BoxGeometry(0.08, 0.2, 0.4), 1.43, 1.0, s, 0xf2efe0);
      for (const a of [0.75, -1.9, -3.1]) for (const s of [-1, 1]) { const m = at(a, 0.5, s * 0.98).multiply(new T.Matrix4().makeRotationX(Math.PI / 2)); prop('rubber', new T.CylinderGeometry(0.5, 0.5, 0.3, 18), m, 0x232323); prop('metal', new T.CylinderGeometry(0.28, 0.28, 0.33, 10), m, 0x9a9da0); }
      P('rubber', new T.BoxGeometry(3.4, 0.3, 1.0), -2.3, 0.75, 0, 0x26282a); if (G.dress) G.dress.cab(P, color);
      clip(x + 0.1 * Math.cos(ry), 0.0, z - 0.1 * Math.sin(ry), 2.6, 2.95, 2.3, ry, 7);
    };
    // The same for a forklift and a fire extinguisher (hanging on a wall: x is the way it looks)
    const forkliftBox = (x, z, ry) => {
      const at = place(x, z, ry), P = (m, g, lx, ly, lz, c) => prop(m, g, at(lx, ly, lz), c), Y = 0xd8a11e, K = 0x222427;
      P('paint', profile([[-1.2, 0.25], [0.7, 0.25], [0.7, 0.75], [0.1, 0.8], [-0.35, 1.05], [-1.2, 1.15]], 1.1, 0.06), 0, 0, 0, Y);
      P('rubber', new T.BoxGeometry(0.5, 0.12, 0.6), -0.35, 1.1, 0, K); P('rubber', new T.BoxGeometry(0.1, 0.5, 0.6), -0.65, 1.35, 0, K);
      for (const s of [-1, 1]) { P('metal', new T.BoxGeometry(0.06, 1.4, 0.06), 0.5, 1.45, s * 0.48, K); P('metal', new T.BoxGeometry(0.06, 1.05, 0.06), -0.95, 1.62, s * 0.48, K); P('metal', new T.BoxGeometry(0.1, 2.5, 0.12), 0.9, 1.3, s * 0.35, K); P('metal', new T.BoxGeometry(1.1, 0.05, 0.13), 1.5, 0.12, s * 0.3, 0x55595c); }
      P('metal', new T.BoxGeometry(1.55, 0.05, 1.05), -0.22, 2.16, 0, K); P('metal', new T.BoxGeometry(0.06, 0.5, 0.95), 1.0, 0.4, 0, K);
      for (const a of [-0.8, 0.45]) for (const s of [-1, 1]) prop('rubber', new T.CylinderGeometry(0.28, 0.28, 0.22, 14), at(a, 0.28, s * 0.5).multiply(new T.Matrix4().makeRotationX(Math.PI / 2)), 0x1c1c1c); if (G.dress) G.dress.forklift(P);
    };
    const bottle = (x, y, z, ry) => { const at = place(x, z, ry), P = (m, g, lx, ly, lz, c) => prop(m, g, at(lx, y + ly, lz), c); P('metal', new T.BoxGeometry(0.02, 0.3, 0.12), 0.012, 0.2, 0, 0x2b2e31); P('paint', new T.CylinderGeometry(0.09, 0.09, 0.48, 14), 0.118, 0.24, 0, 0xb3241a); P('metal', new T.CylinderGeometry(0.028, 0.028, 0.07, 10), 0.118, 0.51, 0, 0x2b2e31); P('metal', new T.BoxGeometry(0.03, 0.02, 0.14), 0.118, 0.56, -0.05, 0x2b2e31); P('rubber', new T.CylinderGeometry(0.013, 0.013, 0.38, 8), 0.118, 0.33, 0.112, 0x17191b); P('fabric', new T.BoxGeometry(0.004, 0.11, 0.1), 0.209, 0.28, 0, 0xe8e4da); };
    const forklift = (x, z, ry, up = 0) => vehicle('forklift', x, z, ry, { up, paint: 0xd8a11e, rust: 0.3, dirt: 0.42 }), extinguisher = (x, z, ry, y) => vehicle('extinguisher', x, z, ry - Math.PI / 2, { up: y, rust: 0.1, dirt: 0.22 }); // ry of an extinguisher: 0 = it looks to +z
    const palm = (x, z, h, planter, kind = 'palm_a', ry = 0) => {
      put(kind, x, 0, z, ry, { s: h / { palm_a: 6.6, palm_b: 6.2, palm_c: 7 }[kind] }); old(() => {
      const lean = R.range(-0.5, 0.5), lean2 = R.range(-0.5, 0.5), seg = 7;
      let px = x, pz = z;
      for (let i = 0; i < seg; i++) {
        const t0 = i / seg, t1 = (i + 1) / seg, x0 = x + lean * t0 * t0, x1 = x + lean * t1 * t1, z0 = z + lean2 * t0 * t0, z1 = z + lean2 * t1 * t1;
        const g = new T.CylinderGeometry(0.17 - t1 * 0.05, 0.2 - t0 * 0.05, h / seg + 0.03, 8, 1, true), v = new T.Vector3(x1 - x0, h / seg, z1 - z0).normalize();
        prop('wood', g, new T.Matrix4().compose(new T.Vector3((x0 + x1) / 2, h * (t0 + t1) / 2, (z0 + z1) / 2), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v), new T.Vector3(1, 1, 1)), i % 2 ? 0x8f7f69 : 0x7c6d59); px = x1; pz = z1;
      }
      for (let i = 0; i < 15; i++) {
        const g = new T.PlaneGeometry(2.9, 0.8, 7, 2), p = g.attributes.position, drop = R.range(0.55, 1.5);
        g.translate(1.45, 0, 0);
        for (let k = 0; k < p.count; k++) { const t = p.getX(k) / 2.9, w = p.getY(k); p.setXYZ(k, p.getX(k) * (1 - t * 0.18), Math.sin(t * 2.2) * 0.55 - t * t * drop * 1.5 - Math.abs(w) * 0.45, w); }
        g.computeVertexNormals();
        prop('leaf', g, mat4(px, h - 0.05, pz, i * 2.399 + R.range(-0.2, 0.2), 0, R.range(-0.1, 0.35)), new T.Color(0x9db36a).multiplyScalar(R.range(0.75, 1.1)).getHex());
      }
      });
      { const w = kind === 'palm_b' ? 0.42 : 0.34; world.add({ x, y: 0, z, w, h, d: w, mat: 'wood', mask: 3 }); } clip(x, h, z, 0.4, 16, 0.4); // nobody stands on top of it: One Shot jumps reach that high
      if (planter) { box(x, 0, z, 1.7, 0.55, 1.7, 'concrete'); }
    };
    const pipeRun = (x0, y0, z0, x1, y1, z1, r, color) => { const a = new T.Vector3(x0, y0, z0), b = new T.Vector3(x1, y1, z1), d = b.clone().sub(a), L = d.length(); prop('metal', new T.CylinderGeometry(r, r, L, 10, 1), new T.Matrix4().compose(a.add(b).multiplyScalar(0.5), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()), new T.Vector3(1, 1, 1)), color); };
    const cable = (x0, y0, z0, x1, y1, z1, sag, r = 0.025) => { const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new T.Vector3(G.lerp(x0, x1, t), G.lerp(y0, y1, t) - sag * 4 * t * (1 - t), G.lerp(z0, z1, t))); } prop('rubber', new T.TubeGeometry(new T.CatmullRomCurve3(pts), 10, r, 5), null, 0x1b1b1b); };
    const ac = (x, y, z, ry = 0) => { box(x, y, z, 1.1, 0.85, 0.8, 'metal', { ry, tint: 0xc6c8c4, local: true }); prop('metal', new T.CylinderGeometry(0.3, 0.3, 0.04, 16), mat4(x, y + 0.87, z), 0x2b2e30); };
    const redBarrel = (x, z, y = 0) => barrels.push({ x, y, z });
    const lampPost = (x, z, ry, on = true) => { put('lamppost', x, 0, z, ry); const c = Math.cos(ry), s = -Math.sin(ry); old(() => { cyl('metal', x, 0, z, 0.09, 6.2, 0x54595c, { rt: 0.06, seg: 8 }); cyl('metal', x, 0, z, 0.16, 0.5, 0x54595c, { seg: 8 }); pipeRun(x, 6.15, z, x + c * 1.4, 6.35, z + s * 1.4, 0.045, 0x54595c); box(x + c * 1.5, 6.28, z + s * 1.5, 0.6, 0.12, 0.25, 'metal', { ry, col: false, tint: 0x3f4447 }); if (G.dress) G.dress.lampPost({ prop, mat4, cyl }, x, z); }); if (on) emissive.push({ x: x + c * 1.52, y: 6.249, z: z + s * 1.52, w: 0.45, h: 0.012, d: 0.18, ry, color: 0xffd6a0, k: 3 }); };
    const rubble = (x, z, r, n) => { for (let i = 0; i < n; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * r, s = R.range(0.06, 0.32) * (1.2 - d / r * 0.7); prop(R() > 0.35 ? 'concrete' : 'brick', new T.DodecahedronGeometry(s, 0), mat4(x + Math.cos(a) * d, s * 0.35, z + Math.sin(a) * d, R() * 6, R() * 6, R() * 6, 1, R.range(0.5, 0.9), R.range(0.7, 1.2)), new T.Color(0xffffff).multiplyScalar(R.range(0.65, 1)).getHex()); } };

    // A lamp that is off during the day: what glows, and the light it gives (at x, y, z). haze: how much it lights up the air compared with other lamps.
    const nightLamp = (x, y, z, w, h, d, color, k, power, o = {}) => { emissive.push({ x, y, z, w, h, d, color, k, ry: o.ry || 0, night: true }); lamps.push({ x: x + (o.ox || 0), y: y - 0.1, z: z + (o.oz || 0), color: new T.Color(color).toArray(), power, haze: o.haze, night: true }); };
    // A satellite dish seen from both sides. x, y, z: the middle of its back. (dx, dy, dz): where it points. r: how curved, open: how much of the curve (radians)
    const dish = (x, y, z, dx, dy, dz, r, open, color) => {
      const l = Math.hypot(dx, dy, dz), d = new T.Vector3(dx / l, dy / l, dz / l), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, -1, 0), d), back = new T.SphereGeometry(r, 20, 6, 0, 6.2832, 0, open), front = back.clone(), id = front.index, n = front.attributes.normal;
      for (let i = 0; i < id.count; i += 3) { const a = id.getX(i); id.setX(i, id.getX(i + 1)); id.setX(i + 1, a); } for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
      for (const [g, off] of [[back, 0], [front, 0.02]]) prop('metal', g, new T.Matrix4().compose(new T.Vector3(x, y, z).addScaledVector(d, r + off), q, new T.Vector3(1, 1, 1)), color);
      const end = [x + d.x * r * 0.62, y + d.y * r * 0.62, z + d.z * r * 0.62], side = new T.Vector3(1, 0, 0).applyQuaternion(q), up = new T.Vector3(0, 0, 1).applyQuaternion(q), rim = r * Math.sin(open), deep = r * (1 - Math.cos(open));
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, p = new T.Vector3(x, y, z).addScaledVector(d, deep).addScaledVector(side, Math.cos(a) * rim).addScaledVector(up, Math.sin(a) * rim); pipeRun(p.x, p.y, p.z, ...end, 0.014 + r * 0.004, 0x54595c); } // arms that hold the receiver
      prop('metal', new T.CylinderGeometry(r * 0.06, r * 0.045, r * 0.14, 10), new T.Matrix4().compose(new T.Vector3(...end), q, new T.Vector3(1, 1, 1)), 0x3b3f43);
    };
    return { put, placed, old, spare, dish, nightLamp, boxes, props, lamps, glass, windows, barrels, shafts, emissive, flagsPts, box, clip, wall, rail, stairs, mat4, prop, cyl, sign, mark, lamp, CONT, container, crate, milCrate, pallet, goods, barrel, jersey, bagGeo, sandbags, tyreGeo, tyres, cone, wheel, profile, place, vehicles, vehicle, forklift, extinguisher, palm, pipeRun, cable, ac, redBarrel, lampPost, rubble, weld };
  };

  G.buildMap = () => {
    const R = G.rng(7741);
    const world = new G.World(-54, -40, 108, 80, 2), { MOVE, SHOT, SEE } = G.MASK, KIT = G.mapKit(world, R, { rails: 'stairs' });
    const { put, old, nightLamp, boxes, props, lamps, glass, windows, barrels, shafts, emissive, flagsPts, box, clip, wall, rail, stairs, mat4, prop, cyl, sign, mark, lamp, CONT, container, crate, milCrate, pallet, goods, barrel, jersey, bagGeo, sandbags, tyreGeo, tyres, cone, wheel, profile, place, vehicles, vehicle, forklift, extinguisher, palm, pipeRun, cable, ac, redBarrel, lampPost, rubble } = KIT;

    /* ================= GROUND ================= */
    const B = G.BOUNDS;
    boxes.push({ x: 0, y: -0.5, z: 0, w: 92, h: 0.5, d: 64, mat: 'asphalt', ry: 0, tint: 0xffffff, mats: null, skip: 'px nx pz nz ny', off: 0 });
    // kerbed pavements around the customs house
    const kerb = (x, z, w, d) => box(x, 0, z, w, 0.12, d, 'pave');
    kerb(0, -7.85, 23.4, 1.4); kerb(0, 7.85, 23.4, 1.4); kerb(-10.95, 0, 1.6, 14.3); kerb(10.95, 0, 1.6, 14.3);

    /* ================= CUSTOMS HOUSE (centre) ================= */
    const cream = 0xe9d7b4, tE = 0.3, inn = 'plasterIn';
    const CI = (m) => ({ tint: cream, trim: 0x37505a, mats: m });
    box(0, 0, 0, 19.7, 0.12, 13.7, 'floor', { tint: 0xd9cdb9 });
    wall('z', -9.85, -7, 7, 0, 3.6, tE, 'plaster', [[-4.6, -2.4, 0, 2.6, 'door'], [1.2, 4.6, 1.05, 2.45, 'glass']], CI({ px: inn }));
    wall('z', 9.85, -7, 7, 0, 3.6, tE, 'plaster', [[2.4, 4.6, 0, 2.6, 'door'], [-4.6, -1.4, 1.05, 2.45, 'glass']], CI({ nx: inn }));
    wall('x', -6.85, -9.7, 9.7, 0, 3.6, tE, 'plaster', [[-7.2, -5, 0, 2.6, 'door'], [-3.4, 0, 1.05, 2.45, 'glass']], CI({ pz: inn }));
    wall('x', 6.85, -9.7, 9.7, 0, 3.6, tE, 'plaster', [[-3.4, -1.2, 0, 2.6, 'door'], [-8.6, -5.4, 1.05, 2.45, 'glass'], [1.8, 5.2, 1.05, 2.45, 'glass']], CI({ nz: inn }));
    // interior partitions, ground floor
    const pin = { tint: 0xcfd6d2, trim: 0x6b4a32 };
    wall('z', -2.5, -6.7, 6.7, 0.12, 3.23, 0.2, inn, [[-3.6, -1.4, 0, 2.4, 'door'], [2.3, 4.5, 0, 2.4, 'door']], pin);
    wall('x', 0, -2.4, 9.7, 0.12, 3.23, 0.2, inn, [[2, 4.2, 0, 2.4, 'door']], pin);
    // stairwell along the north wall, upper slab around it
    stairs(1.4, -5.85, '+x', 0.12, 3.6, 5.6, 1.6, false, { tint: 0xd8d4ca });
    const slab = (x0, x1, z0, z1, y, mat, tint, th = 0.25, under) => box((x0 + x1) / 2, y - th, (z0 + z1) / 2, x1 - x0, th, z1 - z0, mat, { tint, mats: { ny: under || inn } });
    slab(-9.7, 1.4, -6.7, 6.7, 3.6, 'floor', 0xc9b79a); slab(1.4, 7, -5.05, 6.7, 3.6, 'floor', 0xc9b79a); slab(7, 9.7, -6.7, 6.7, 3.6, 'floor', 0xc9b79a);
    rail(1.4, -5.0, 6.9, -5.0, 3.6, 0x37505a); rail(1.35, -6.65, 1.35, -5.0, 3.6, 0x37505a);
    // first floor walls
    wall('z', -9.85, -7, 7, 3.6, 3.6, tE, 'plaster', [[-5, -2.4, 1.0, 2.45, 'glass'], [1.2, 4.4, 1.0, 2.45, 'win']], CI({ px: inn }));
    wall('z', 9.85, -7, 7, 3.6, 3.6, tE, 'plaster', [[-4.2, -1.4, 1.0, 2.45, 'win'], [1.4, 4.6, 1.0, 2.45, 'glass']], CI({ nx: inn }));
    wall('x', -6.85, -9.7, 9.7, 3.6, 3.6, tE, 'plaster', [[-6.6, -4.6, 0, 2.5, 'door'], [2, 5.4, 1.0, 2.45, 'glass']], CI({ pz: inn }));
    wall('x', 6.85, -9.7, 9.7, 3.6, 3.6, tE, 'plaster', [[-8.4, -5.4, 1.0, 2.45, 'glass'], [-3, 0, 1.0, 2.45, 'win'], [5, 7, 0, 2.5, 'door']], CI({ nz: inn }));
    wall('z', -1, -6.7, 6.7, 3.6, 3.6, 0.2, inn, [[-4.6, -2.6, 0, 2.4, 'door'], [2.6, 4.8, 0, 2.4, 'door']], pin);
    // balcony over the north street
    slab(-8.6, -2.6, -8.7, -7, 3.6, 'concrete', 0xd8cbb0, 0.22, 'concrete');
    rail(-8.6, -8.62, -2.6, -8.62, 3.6, 0x37505a); rail(-8.55, -8.62, -8.55, -7.05, 3.6, 0x37505a); rail(-2.65, -8.62, -2.65, -7.05, 3.6, 0x37505a);
    for (const x of [-8, -3.2]) box(x, 0.12, -8.4, 0.25, 3.26, 0.25, 'plaster', { tint: cream });
    // roof + parapet + cornice
    slab(-10, 10, -7, 7, 7.45, 'roof', 0xffffff, 0.25);
    for (const s of [-1, 1]) { box(0, 7.45, s * 6.88, 20, 0.7, 0.24, 'plaster', { tint: cream }); box(s * 9.88, 7.45, 0, 0.24, 0.7, 13.5, 'plaster', { tint: cream }); }
    for (const [y, e, h] of [[3.45, 0.09, 0.2], [7.15, 0.16, 0.28], [8.12, 0.1, 0.09]]) for (const s of [-1, 1]) { const end = 10 + e, gap = y > 4 ? null : s > 0 ? [4.87, 7.13] : [-8.6, -2.6]; /* the lower one stops at the bridge and at the balcony: it used to run through their doorways, just above the floor */ for (const [a, b] of gap ? [[-end, gap[0]], [gap[1], end]] : [[-end, end]]) box((a + b) / 2, y, s * (7 + e / 2), b - a, h, e, 'plaster', { tint: 0xf5ead2, col: false }); box(s * (10 + e / 2), y, 0, e, h, 14, 'plaster', { tint: 0xf5ead2, col: false }); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(sx * 10.02, 0, sz * 7.02, 0.5, 7.2, 0.5, 'plaster', { tint: 0xf5ead2, col: false });
    ac(-5, 7.45, 1.5); ac(-3.4, 7.45, 1.5); ac(4, 7.45, -2, 0.1); cyl('metal', 7.5, 7.45, 4.5, 0.05, 5, 0x8a8f92, { seg: 6 }); for (const y of [10.5, 11.2, 11.9]) box(7.5, y, 4.5, 1.3 - (y - 10.5) * 0.4, 0.03, 0.03, 'metal', { col: false, tint: 0x8a8f92 });
    sign('customs', -10.03, 6.45, 0, 7.4, 1.08, -Math.PI / 2, 0, 0x37505a); sign('customs', 0, 6.45, -7.03, 7.4, 1.08, Math.PI, 0, 0x37505a); sign('customs', 10.03, 6.45, 0, 7.4, 1.08, Math.PI / 2, 0, 0x37505a);
    for (const [x, z, y] of [[-6, -3.5, 3.33], [-6, 3.5, 3.33], [3.5, -2.4, 3.33], [3.8, 3.4, 3.33], [-5.5, -2, 7.18], [-5.5, 3, 7.18], [4.4, -3.4, 7.18], [4.4, 3, 7.18]]) lamp(x, y - 0.06, z, 1.3, 0.24, 0xfff1d6, 11);
    // furniture: ground floor
    /* A desk and what lies on it. The things are given as [model, along the desk, towards the front, turn, options]; 'wire' is a cable that hangs down behind it. */
    const desk = (kind, x, y, z, ry, things) => { const c = Math.cos(ry), s = Math.sin(ry), top = { desk_wood: 0.752, desk_metal: 0.758, desk_work: 0.752 }[kind], at = (a, b) => [x + a * c + b * s, z - a * s + b * c]; put(kind, x, y, z, ry);
      for (const [k, a, b, r = 0, o = {}] of things) { if (k === 'wire') { const p = at(a, b), q = at(a + 0.12, -0.42), e = at(a + 0.3, -0.44); cable(p[0], y + top + 0.012, p[1], q[0], y + top + 0.004, q[1], 0, 0.006); cable(q[0], y + top, q[1], e[0], y + 0.012, e[1], 0.03, 0.006); continue; } const p = at(a, b); put(k, p[0], y + (o.floor ? 0 : top) + (o.up || 0), p[1], ry + r, o); } };
    const SCREEN = [['monitor', -0.12, -0.1, 0.14], ['wire', -0.16, -0.34], ['keyboard', -0.2, 0.19, 0.05]];
    const cabinet = (x, y, z, ry = 0, t = 0x66706c) => { put('cabinet', x, y, z, ry, { color: t }); old(() => box(x, y, z, 0.95, 1.85, 0.45, 'metal', { ry, tint: t })); };
    box(-6.6, 0.12, 1.2, 0.7, 1.05, 4.4, 'wood', { tint: 0x8a6a48 }); box(-6.6, 1.17, 1.2, 0.85, 0.06, 4.6, 'wood', { tint: 0x5c4430 });
    cabinet(-9.4, 0.12, -6, Math.PI / 2); cabinet(-9.4, 0.12, 5.8, Math.PI / 2, 0x7a5c44); cabinet(-3.2, 0.12, 6.4, Math.PI);
    desk('desk_wood', 6.6, 0.12, 1.1, 0, [...SCREEN, ['phone', 0.55, -0.12, -0.35], ['tray', -0.6, -0.08, 0.08], ['mug', 0.36, 0.14, 1.2], ['clipboard', 0.5, 0.2, 0.3], ['paper_a', 0.24, -0.02, -0.3], ['pc', -0.93, -0.05, 0, { floor: true }]]); desk('desk_metal', 8.4, 0.12, 5.7, Math.PI, [['desk_lamp', 0.66, -0.2, -0.6], ['binder_open', 0, 0.1, 0.1], ['pencils', 0.4, -0.18, 0.5], ['paper_b', -0.42, 0.12, 0.25], ['paper_c', -0.36, 0.05, -0.2, { up: 0.002 }], ['paper_stack', -0.62, -0.15, 0.1], ['mug', 0.42, 0.18, 2.6]]); crate(0, 0.12, 5.5, 1.1, 0.2); crate(-1.6, 0.12, 6.0, 0.75, 0.5); crate(8.9, 0.12, -1.0, 1.0); crate(8.9, 1.12, -1.0, 0.7, 0.4); milCrate(-0.9, 0.12, -4.6, 1.5); milCrate(-0.9, 0.67, -4.6, 1.55);
    // furniture: first floor
    desk('desk_wood', -8.6, 3.6, -0.4, Math.PI / 2, [...SCREEN, ['desk_lamp', 0.66, -0.2, -0.6], ['binder', 0.42, -0.1, 0.4], ['binder', 0.43, -0.09, 0.9, { up: 0.031 }], ['paper_b', 0.32, 0.18, 0.2], ['mug', -0.52, 0.22, 0.4], ['pc', -0.93, -0.05, 0, { floor: true }]]); cabinet(-5.2, 3.6, 6.4, Math.PI); cabinet(-4.1, 3.6, 6.4, Math.PI, 0x7a5c44); crate(-3, 3.6, -5.9, 1.0, 0.1); desk('desk_metal', 3.4, 3.6, 0.6, 0, [['tray', -0.6, -0.08, 0.08], ['phone', 0.55, -0.12, -0.35], ['desk_lamp', -0.3, -0.24, 0.5], ['paper_a', 0, 0.12, 0.1], ['paper_c', 0.1, 0.06, -0.25, { up: 0.002 }], ['pad_yellow', 0.3, 0.17, 0.15], ['pencils', 0.32, -0.2, 0.3], ['mug', 0.36, 0.14, 1.2]]); cabinet(0.2, 3.6, 6.4, Math.PI, 0x54616a); crate(8.6, 3.6, 0.1, 1.05, 0.15); milCrate(2.6, 3.6, 5.9); desk('desk_work', 8.3, 3.6, 6.0, Math.PI, [['radio', 0.42, -0.12, -0.25, { s: 0.8 }], ['toolbox', -0.45, -0.05, 0.2], ['paper_a', 0.02, 0.15, 0.3], ['paper_b', -0.1, 0.05, -0.1, { up: 0.002 }], ['clipboard', 0.16, -0.1, -0.5, { up: 0.002 }], ['mug', -0.12, 0.26, 1]]);
    sign('poster1', -2.62, 1.75, 0.4, 0.75, 1.12, -Math.PI / 2); sign('poster2', 9.68, 1.8, 6.0, 0.75, 1.12, -Math.PI / 2); sign('poster3', -1.12, 5.35, 0, 0.75, 1.12, -Math.PI / 2); sign('nosmoke', 1.0, 1.9, -0.12, 0.5, 0.5, Math.PI);

    /* ================= BRIDGE customs <-> depot ================= */
    // Steel thresholds in the doorways up here. Without them the broken plaster on top of the wall below shows between the two floors.
    for (const [x, s] of [[6, 1], [-5.6, -1]]) { prop('metal', new T.BoxGeometry(2, 0.012, 0.33), mat4(x, 3.606, s * 6.85), 0x7f878b); for (const q of [-0.85, -0.3, 0.3, 0.85]) for (const r of [-0.12, 0.12]) cyl('metal', x + q, 3.612, s * 6.85 + r, 0.014, 0.004, 0x4d5357, { seg: 8 }); }
    slab(4.9, 7.1, 7, 14.85, 3.6, 'grate', 0xffffff, 0.12, 'metal');
    rail(4.95, 7.05, 4.95, 14.8, 3.6); rail(7.05, 7.05, 7.05, 14.8, 3.6);
    for (const x of [4.95, 7.05]) box(x, 3.22, 10.95, 0.14, 0.3, 7.8, 'metal', { tint: 0x6b6f72 });
    sign('keep', 4.87, 3.4, 10.9, 3.2, 0.34, -Math.PI / 2); sign('keep', 7.13, 3.4, 10.9, 3.2, 0.34, Math.PI / 2);

    /* ================= FREIGHT DEPOT (south) ================= */
    const DUCTS = [[-19.84, 30.3, 3.6, 30.3, 5.7, 0.62, 0.5], [3.3, 29.99, 3.3, 24.2, 5.7, 0.5, 0.42]]; // air ducts: from x, z to x, z, height, width, how tall
    const steel = 0xc3ced2, wo = { tint: steel, trim: 0xb8431f, hit: 'metal' }, wl = { tint: 0xd6d2c8 };
    // plinth 0..1.2 concrete, corrugated above; openings are repeated per band
    const band = (axis, f, a0, a1, ops) => {
      wall(axis, f, a0, a1, 0, 1.2, 0.34, 'concrete', ops.filter((o) => o[2] === 0).map((o) => [o[0], o[1], 0, 1.2, 'none']), wl);
      wall(axis, f, a0, a1, 1.2, 6.8, 0.26, 'corr', ops.map((o) => [o[0], o[1], Math.max(0, o[2] - 1.2), o[3] - 1.2, 'none']), wo);
      for (const o of ops) { // door trims
        const w = o[1] - o[0], c = (o[0] + o[1]) / 2, t = 0.44, tint = o[4] || 0xb8431f;
        const p = (s, y, sw, h) => (axis === 'x' ? box(s, y, f, sw, h, t, 'metal', { tint, col: false }) : box(f, y, s, t, h, sw, 'metal', { tint, col: false }));
        p(o[0] + 0.08, o[2], 0.16, o[3] - o[2]); p(o[1] - 0.08, o[2], 0.16, o[3] - o[2]); p(c, o[3] - 0.02, w, 0.2); if (o[2] > 1.3) p(c, o[2] - 0.1, w, 0.14);
      }
    };
    box(0, 0, 23.4, 39.6, 0.06, 16.6, 'concrete', { tint: 0xb9b4aa });
    band('z', -20, 15, 32, [[20.3, 25.5, 0, 4.4]]);
    band('z', 20, 15, 32, [[19.6, 24.8, 0, 4.4]]);
    band('x', 15, -20.1, 20.1, [[-13.4, -10.2, 0, 3.1], [12.2, 15, 0, 3.0], [4.9, 7.1, 3.6, 6.1], [-18.5, -4, 5.6, 7, 0x54616a], [9, 18.5, 5.6, 7, 0x54616a]]);
    band('x', 31.9, -20.1, 20.1, [[-17, -6, 5.6, 7, 0x54616a], [6, 17, 5.6, 7, 0x54616a]]);
    // roof with open skylights
    const sky = [-10, 0, 10]; let rx = -20.2;
    for (const s of [...sky, null]) { const e = s === null ? 20.2 : s - 0.9; box((rx + e) / 2, 8, 23.45, e - rx, 0.18, 17.4, 'corr', { tint: 0x9aa4a6, mats: { py: 'metal' }, hit: 'metal' }); if (s !== null) { box(s, 8, 16.6, 1.8, 0.18, 3.6, 'metal', { tint: 0x9aa4a6 }); box(s, 8, 30.8, 1.8, 0.18, 2.6, 'metal', { tint: 0x9aa4a6 }); for (const q of [-0.95, 0.95]) box(s + q, 7.985, 23.95, 0.12, 0.465, 11.2, 'metal', { tint: 0x6b6f72, col: false }); for (let z = 18.4; z < 30; z += 1.85) box(s, 8.05, z, 1.8, 0.08, 0.08, 'metal', { tint: 0x6b6f72, col: false }); shafts.push({ x: s, z: 23.95, w: 1.8, d: 11, y: 8 }); rx = s + 0.9; } }
    // portal frames
    for (const x of [-15, -5, 5, 15]) { for (const z of [15.45, 31.5]) box(x, 0, z, 0.32, 7.6, 0.42, 'metal', { tint: 0x55656b }); box(x, 7.45, 23.45, 0.28, 0.5, 16.4, 'metal', { tint: 0x55656b, col: false }); }
    for (const z of [19, 23.5, 28]) box(0, 7.72, z, 39.6, 0.2, 0.14, 'metal', { tint: 0x55656b, col: false });
    // mezzanine with two metal stairs
    slab(1, 19.7, 15.2, 19.3, 3.6, 'grate', 0xffffff, 0.14, 'metal');
    for (const x of [1.2, 7.4, 13.2, 19.4]) box(x, 0.06, 19.1, 0.2, 3.4, 0.2, 'metal', { tint: 0x55656b });
    box(10.35, 3.2, 19.1, 18.6, 0.26, 0.16, 'metal', { tint: 0xc9a227, col: false });
    rail(1.05, 19.25, 14.3, 19.25, 3.6); rail(16.3, 19.25, 19.65, 19.25, 3.6); rail(1.05, 17.35, 1.05, 19.25, 3.6);
    stairs(-4.7, 16.4, '+x', 0.06, 3.6, 5.7, 1.7, true); stairs(15.3, 25.0, '-z', 0.06, 3.6, 5.7, 1.7, true);
    // mezzanine office + cover
    crate(9.4, 3.6, 18.4, 1.1, 0.05); crate(10.6, 3.6, 18.3, 0.8, 0.3); milCrate(3.0, 3.6, 18.6); milCrate(12.8, 3.6, 15.8, 0.05); cabinet(8.4, 3.6, 15.6); desk('desk_metal', 17.6, 3.6, 15.9, 0, [...SCREEN, ['phone', 0.55, -0.12, -0.35], ['paper_stack', -0.62, -0.1, 0.15], ['binder', -0.6, 0.18, -0.3], ['paper_c', 0.4, 0.18, 0.3], ['mug', 0.36, 0.14, 1.2]]);
    // pallet racking, west half
    const rack = (x, z0, z1) => {
      const L = z1 - z0, zc = (z0 + z1) / 2, blue = 0x2f5f86, org = 0xc26a2a;
      for (let z = z0; z <= z1 + 0.01; z += L / 3) for (const s of [-0.5, 0.5]) box(x + s, 0.06, z, 0.09, 5.2, 0.09, 'metal', { tint: blue, col: false });
      for (const y of [1.75, 3.45]) { for (const s of [-0.5, 0.5]) box(x + s, y, zc, 0.06, 0.13, L, 'metal', { tint: org, col: false }); box(x, y + 0.13, zc, 1.05, 0.04, L, 'wood', { tint: 0xb9a07a }); }
      for (let i = 0; i < 3; i++) for (let l = 0; l < 3; l++) {
        const z = z0 + L / 6 + (L / 3) * i, y = l === 0 ? 0.06 : l === 1 ? 1.92 : 3.62; if (l > 0 && R() < 0.22) continue;
        const h = l === 0 ? 1.45 : R.range(0.7, 1.3), k = R();
        if (k < 0.45) box(x, y, z, 1.0, h, L / 3 - 0.35, 'wood', { tint: 0xd9c19a, local: true });
        else if (k < 0.75) box(x, y, z, 1.0, h, L / 3 - 0.4, 'fabric', { tint: R.pick([0x8a8f80, 0xb99b6b, 0x5d7280]), local: true, hit: 'wood' });
        else for (const q of [-0.5, 0.5]) box(x, y, z + q * (L / 6), 0.95, h, L / 6 - 0.15, 'fabric', { tint: R.pick([0xc2a878, 0x9b8157]), local: true, hit: 'wood' });
      }
    };
    rack(-15.6, 20.2, 28.4); rack(-11.2, 20.6, 28.8); rack(-6.6, 21.4, 29.6);
    // the electric hoist: it hangs from a steel beam that is bolted to the crossbars of the roof
    { const Y = 7.345, HOIST = { tint: 0xb98a1e }; box(0, Y, 23.6, 0.24, 0.018, 9.5, 'metal', HOIST); box(0, Y + 0.018, 23.6, 0.02, 0.339, 9.5, 'metal', HOIST); box(0, Y + 0.357, 23.6, 0.2, 0.018, 9.5, 'metal', HOIST); for (const z of [18.84, 28.36]) box(0, Y - 0.05, z, 0.26, 0.42, 0.02, 'metal', HOIST); vehicle('hoist', 0, 26, Math.PI / 2, { up: Y - 2.694, hang: true, paint: 0xffffff, rust: 0, dirt: 0.25 }); }
    // the air ducts, as solid as they look. Their sheet metal, brackets and rods are drawn in map-details.js
    for (const [x0, z0, x1, z1, y, w, h] of DUCTS) clip((x0 + x1) / 2, y, (z0 + z1) / 2, Math.abs(x1 - x0) || w, h, Math.abs(z1 - z0) || w, 0, MOVE | SHOT | SEE);
    // parked trailer without its lorry: the white container lies flat on the bed
    vehicle('flatbed', 8.4, 28.2, Math.PI, { L: 9.6, sy: 0.9, up: 0.06, paint: 0x3b4147, rust: 0.3, dirt: 0.4 }); container(8.4, 28.2, true, 0, 'white', { brand: 'halcyon', lift: 1.05 });
    forklift(0.6, 21.6, 0.5, 0.06); crate(3.6, 0.06, 23.4, 1.3, 0.1); crate(4.9, 0.06, 23.7, 1.0, 0.5); crate(3.7, 1.36, 23.4, 0.9, 0.35); goods(10.6, 22.4, 0.1, 1.15); goods(11.9, 22.6, 0.05, 0.85, 0x7e8c86); goods(-1.8, 27.4, 0.2, 1.3, 0x8a8f80); goods(-1.7, 25.8, 0, 0.9);
    barrel(18.9, 27.6); barrel(18.3, 28.1, 0x5c6b46); barrel(19.1, 28.4); redBarrel(6.4, 20.4); redBarrel(-18.8, 29.2); redBarrel(-18.1, 29.6); tyres(18.8, 17.0, 5); tyres(18.1, 17.6, 3); cabinet(-19.4, 0.06, 17.4, Math.PI / 2, 0xb8431f); desk('desk_work', -17.6, 0.06, 16.1, 0, [['toolbox', -0.5, -0.02, 0.15], ['tape', 0.02, -0.12, 0.6], ['clipboard', 0.14, 0.12, -0.2], ['carton', 0.5, -0.08, 1.7, { s: 0.85 }], ['wrench_comb', -0.12, 0.2, 0, { rx: -Math.PI / 2, up: 0.012 }], ['torch', 0.3, 0.2, 1.4]]);
    milCrate(8.6, 0.06, 16.4, 0.1); milCrate(8.7, 0.61, 16.4, 0.05); crate(-8.2, 0.06, 18.2, 1.2, 0.2);
    for (const [x, z] of [[-13, 24.5], [-8.8, 25], [0, 20.5], [4, 26], [14, 26.5], [-17.6, 19]]) lamp(x, 7.0, z, 0.5, 0.5, 0xffdca8, 38, { k: 8 });
    for (const x of [4.2, 10.4, 16.6]) lamp(x, 3.3, 17.2, 1.3, 0.2, 0xe8f2ff, 10);
    sign('depot', 0, 6.9, 14.82, 9.6, 1.4, Math.PI, 0, 0x223a44); sign('bay1', -14.6, 3.2, 14.82, 1.5, 1.5, Math.PI, 0, 0xb8431f); sign('bay2', 11.2, 2.2, 14.82, 1.5, 1.5, Math.PI, 0, 0xb8431f); sign('depot', -20.16, 6.2, 23, 7.4, 1.08, -Math.PI / 2, 0, 0x223a44); sign('depot', 20.16, 6.2, 22.4, 7.4, 1.08, Math.PI / 2, 0, 0x223a44);
    mark('hazard', -18.6, 22.9, 5.2, 0.6, Math.PI / 2, 0.075); mark('hazard', 18.6, 22.2, 5.2, 0.6, Math.PI / 2, 0.075); mark('line', -9, 19.4, 16, 0.18, 0, 0.075); mark('oil', 2.5, 22, 2.6, 2.6, 0.4, 0.07);
    // gutter pipes and wall lamps outside
    for (const x of [-19.6, -2, 9.4, 19.6]) pipeRun(x, 0, 14.76, x, 7.9, 14.76, 0.07, 0x7b8486);
    pipeRun(-20, 4.9, 14.7, -2, 4.9, 14.7, 0.09, 0x9b5a36); pipeRun(-20, 5.15, 14.7, -2, 5.15, 14.7, 0.06, 0x7b8486);

    /* ================= CONTAINER YARD (north) ================= */
    container(-26, -16.2, true, 0, 'blue', { brand: 'blueport' }); container(-26.4, -16.2, true, 1, 'grey');
    container(-26, -21.6, true, 0, 'orange', { brand: 'norvik', flip: true });
    container(-29.8, -27.2, false, 0, 'green'); container(-27.2, -27.2, false, 0, 'red', { brand: 'ortus' }); container(-27.2, -27.4, false, 1, 'white', { brand: 'halcyon' });
    container(-18.2, -15.2, false, 0, 'teal', { flip: true });
    container(-17.4, -24.6, true, 0, 'red', { brand: 'ortus' }); container(-17.4, -24.6, true, 1, 'blue', { brand: 'blueport' }); container(-17.2, -28.4, true, 0, 'yellow');
    container(-8, -17.6, true, 0, 'orange', { open: true });
    container(-8, -22.4, true, 0, 'green', { brand: 'norvik' }); container(-8.6, -26.6, true, 0, 'grey', { brand: 'halcyon' }); container(-8.4, -26.6, true, 1, 'red');
    container(1, -22.4, false, 0, 'blue', { brand: 'blueport' }); container(3.7, -26.6, false, 0, 'white', { brand: 'ortus' });
    container(3.2, -15.2, true, 0, 'yellow', { brand: 'norvik' });
    container(10.4, -23.2, true, 0, 'teal', { brand: 'halcyon' }); container(12, -17.4, true, 0, 'red', { open: true }); container(12.2, -28.6, true, 0, 'orange'); container(12.2, -28.6, true, 1, 'grey', { brand: 'norvik' });
    container(20.6, -15.4, true, 0, 'green', { brand: 'ortus' }); container(21.2, -15.4, true, 1, 'yellow', { brand: 'blueport' });
    container(20.8, -26.6, false, 0, 'blue', { flip: true }); container(24.6, -22.4, false, 0, 'grey', { brand: 'blueport' }); container(27.2, -22.0, false, 0, 'orange'); container(27.2, -22.2, false, 1, 'teal', { brand: 'halcyon' });
    // raised route: stairs - container tops - planks - stairs
    stairs(-15.2, -21.9, '+x', 0, 2.6, 4.15, 1.3, true);
    const plank = (x0, x1, z) => { box((x0 + x1) / 2, 2.6, z, x1 - x0, 0.07, 1.1, 'wood', { tint: 0xc9b088 }); for (const s of [-1, 1]) box((x0 + x1) / 2, 2.505, z + s * 0.5, x1 - x0 + 0.5, 0.1, 0.09, 'metal', { tint: 0x6b6f72, col: false }); };
    plank(-5.4, 0.2, -22.4); plank(1.9, 7.8, -22.9);
    stairs(17.55, -23.2, '-x', 0, 2.6, 4.1, 1.3, true);
    crate(-9.6, 2.6, -23.0, 0.95, 0.1); crate(1.4, 2.6, -24.6, 0.9, 0.2); milCrate(10.2, 2.6, -22.4, 0.1); milCrate(10.2, 3.15, -22.4, 0.14); milCrate(-6.4, 2.6, -21.8, 0.05);
    // loose cover
    crate(-22.0, 0, -12.9, 1.2, 0.2); crate(-21.0, 0, -13.6, 0.9, 0.6); crate(-12.6, 0, -13.4, 1.25, 0.1); crate(-12.5, 1.25, -13.5, 0.8, 0.5); goods(-3.2, -19.4, 0.3, 1.1); goods(16.6, -19.8, 0.1, 1.2, 0x7e8c86); barrel(-12.6, -20.2); barrel(-13.2, -19.8, 0x5c6b46); barrel(6.4, -19.0); barrel(16.8, -25.4, 0x8a6b2f); redBarrel(-4.3, -14.4); redBarrel(7.5, -20.2); redBarrel(-22.4, -19.2); redBarrel(17.6, -13.6); tyres(-1.6, -12.7, 4); tyres(-22.4, -25.3, 4); tyres(15.6, -30.4, 5);
    crate(-0.6, 0, -29.6, 1.3, 0.05); crate(-13.0, 0, -30.4, 1.2, 0.3); pallet(8.1, 0, -30.2, 0.2); pallet(8.1, 0.13, -30.2, 0.3); pallet(8.12, 0.26, -30.2, 0.1); goods(-22.3, -29.8, 0.1, 1.2, 0x5d7280);
    forklift(-3.4, -25.0, 2.0);
    for (const [ex, ez, er, ey] of [[-2.6, 1.6, -Math.PI / 2, 0.6], [-0.9, 1.8, Math.PI / 2, 4.2], [-15.6, 31.73, Math.PI, 0.75], [19.83, 26.2, -Math.PI / 2, 0.75], [-1.4, 15.17, 0, 0.75], [-31.7, 1.6, Math.PI / 2, 0.6], [24.3, 4.02, Math.PI / 2, 0.7]]) extinguisher(ex, ez, er, ey);
    // gantry crane straddling the yard. Every part is solid to bodies and shots; HARD leaves out SEE, which
    // the light bake and sun test use, so the finished lighting stays exactly as it was.
    { const Y = 0xb8431f, h = 13.5, HARD = MOVE | SHOT;
      const rope = (x0, y0, z0, x1, y1, z1) => { // slanted, so its collider is a stack of short upright pieces: fine ones for shots, tall ones for bodies (too tall to climb like steps)
        pipeRun(x0, y0, z0, x1, y1, z1, 0.03, 0x222222);
        for (const [n, mask] of [[14, SHOT], [7, MOVE]]) for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, s = (y0 - y1) / n; clip(G.lerp(x0, x1, t), y0 - (i + 1) * s, G.lerp(z0, z1, t), 0.07, s, 0.07, 0, mask); } };
      for (const x of [-22.6, 22.9]) for (const z of [-30.6, -11.2]) { box(x, 0, z, 0.7, h, 0.7, 'metal', { tint: Y }); box(x, 0, z, 1.3, 0.5, 1.3, 'concrete'); }
      for (const x of [-22.6, 22.9]) { box(x, h - 0.6, -20.9, 0.8, 1.0, 20.4, 'metal', { tint: Y, mask: HARD }); box(x, 5.4, -20.9, 0.3, 0.3, 19, 'metal', { tint: Y, mask: HARD }); }
      for (const z of [-22.4, -19.6]) box(0.15, h + 0.4, z, 50, 1.2, 0.7, 'metal', { tint: Y, mask: HARD });
      box(-6, h - 0.6, -21, 3, 1.0, 3.4, 'metal', { tint: 0x44494c, mask: HARD }); box(-3.6, h - 2.4, -19.4, 1.8, 2.2, 1.8, 'metal', { tint: 0xd8d3c4, mask: HARD });
      for (const a of [-1, 1]) for (const b of [-1, 1]) rope(-6 + a, h - 0.6, -21 + b, -6 + a * 2.6, 9.4, -21 + b * 1.1);
      box(-6, 9.15, -21, 6.06, 0.25, 2.44, 'metal', { tint: 0xc9a227, mask: HARD }); box(-6, 6.5, -21, 6.06, 2.6, 2.44, 'contain', { tint: CONT.blue, hit: 'metal' }); sign('blueport', -6, 7.9, -19.74, 3.6, 0.9);
      for (const x of [-15.5, 4.5, 14.5]) { box(x, h + 0.22, -21, 0.7, 0.16, 0.5, 'metal', { tint: 0x3f4447, col: false }); box(x, h + 0.36, -21, 0.08, 0.1, 2.6, 'metal', { tint: 0x3f4447, col: false }); nightLamp(x, h + 0.2, -21, 0.56, 0.05, 0.38, 0xdfeaff, 12, 190, { haze: 0.22 }); } }

    /* ================= GATEHOUSE (west) ================= */
    const w2 = { tint: 0xd98e63, trim: 0x3d4a3f };
    const wm = (m) => Object.assign({ mats: m }, w2);
    box(-28, 0, 0, 7.7, 0.12, 9.7, 'floor', { tint: 0xc4c9c2 });
    wall('z', -31.85, -5, 5, 0, 3.38, tE, 'plaster', [[-1.2, 1.2, 0, 2.6, 'door'], [2.4, 4.2, 1.05, 2.3, 'glass']], wm({ px: inn }));
    wall('z', -24.15, -5, 5, 0, 3.38, tE, 'plaster', [[1.6, 4, 0, 2.6, 'door'], [-3.8, -0.8, 1.05, 2.35, 'win']], wm({ nx: inn }));
    wall('x', -4.85, -31.7, -24.3, 0, 3.38, tE, 'plaster', [], wm({ pz: inn }));
    wall('x', 4.85, -31.7, -24.3, 0, 3.38, tE, 'plaster', [[-30, -27, 1.05, 2.35, 'glass']], wm({ nz: inn }));
    slab(-32, -24, -5, 5, 3.6, 'roof', 0xd8d2c8, 0.22);
    for (const [x, z, w, d] of [[-28, 4.88, 8, 0.24], [-31.88, 0, 0.24, 9.52], [-24.12, 0, 0.24, 9.52]]) box(x, 3.6, z, w, 0.95, d, 'plaster', { tint: w2.tint });
    box(-26.35, 3.6, -4.88, 4.7, 0.95, 0.24, 'plaster', { tint: w2.tint }); box(-31.2, 3.6, -4.88, 1.6, 0.95, 0.24, 'plaster', { tint: w2.tint });
    for (const s of [[-28, 5.04, 8.16, 0.09], [-28, -5.04, 8.16, 0.09]]) box(s[0], 3.35, s[1], s[2], 0.2, s[3], 'plaster', { tint: 0xe9b48f, col: false });
    slab(-30.4, -28.7, -6.6, -5, 3.6, 'concrete', 0xffffff, 0.2, 'concrete'); stairs(-23.1, -5.85, '-x', 0, 3.6, 5.6, 1.5, false); rail(-30.4, -6.55, -23.6, -6.55, 0, 0x3d4a3f); rail(-30.35, -6.5, -30.35, -5.0, 3.6, 0x3d4a3f); rail(-30.4, -6.55, -28.75, -6.55, 3.6, 0x3d4a3f);
    box(-29.55, 0, -6.45, 1.7, 3.38, 0.2, 'concrete'); box(-30.3, 0, -5.8, 0.2, 3.38, 1.4, 'concrete');
    desk('desk_wood', -29.2, 0.12, -3.6, 0, [['desk_lamp', 0.66, -0.2, -0.6], ['phone', 0.55, -0.12, -0.35], ['radio', -0.45, -0.12, 0.25, { s: 0.8 }], ['binder_open', 0.02, 0.12, -0.08], ['paper_b', -0.4, 0.2, 0.3], ['clipboard', 0.4, 0.2, -0.2], ['mug', -0.05, -0.2, 1]]); cabinet(-31.3, 0.12, -3.4, Math.PI / 2); cabinet(-26.4, 0.12, -4.4); box(-28.3, 0.12, 1.4, 0.6, 1.05, 3.4, 'wood', { tint: 0x8a6a48 }); crate(-25.2, 0.12, -4.0, 1.0, 0.1); milCrate(-30.6, 0.12, 4.2);
    ac(-30.4, 3.6, 2.8); crate(-26.2, 3.6, -1.6, 1.1, 0.2); milCrate(-28.4, 3.6, 3.8); lamp(-28, 3.3, -2, 1.3, 0.24, 0xfff1d6, 9); lamp(-28, 3.3, 2.6, 1.3, 0.24, 0xfff1d6, 9);
    sign('danger', -23.97, 2.1, 4.5, 0.6, 0.6, Math.PI / 2);

    /* ================= GARAGE (east) ================= */
    const br = { tint: 0xffffff, trim: 0x4a5a66 }, bm = (m) => Object.assign({ mats: m }, br);
    box(28.5, 0, -0.5, 8.7, 0.08, 10.7, 'concrete', { tint: 0x9d988e });
    // the walls end where the roof begins (3.58): 2 cm higher, and bricks and the edge of the roof would flicker in the same place
    wall('z', 24.15, -6, 5, 0, 3.58, tE, 'brick', [[-5.2, -1.8, 0, 2.9, 'door'], [0.4, 3.8, 0, 2.9, 'door']], bm({ px: inn }));
    wall('z', 32.85, -6, 5, 0, 3.58, tE, 'brick', [[-1.2, 1.2, 0, 2.6, 'door'], [2.4, 4.2, 1.1, 2.3, 'glass']], bm({ nx: inn }));
    wall('x', -5.85, 24.3, 32.7, 0, 3.58, tE, 'brick', [[26.4, 29.6, 1.1, 2.4, 'glass']], bm({ pz: inn }));
    wall('x', 4.85, 24.3, 32.7, 0, 3.58, tE, 'brick', [[26, 28, 1.1, 2.4, 'win']], bm({ nz: inn }));
    slab(24, 33, -6, 5, 3.8, 'roof', 0xffffff, 0.22);
    for (const [x, z, w, d] of [[28.5, -5.88, 9, 0.24], [24.12, -0.5, 0.24, 10.5], [32.88, -0.5, 0.24, 10.5]]) box(x, 3.8, z, w, 0.9, d, 'brick');
    box(26.6, 3.8, 4.88, 5.2, 0.9, 0.24, 'brick'); box(32.0, 3.8, 4.88, 1.8, 0.9, 0.24, 'brick');
    box(28.5, 4.7, -5.88, 9.1, 0.08, 0.34, 'concrete', { col: false }); box(24.12, 4.7, -0.5, 0.34, 0.08, 10.9, 'concrete', { col: false }); box(32.88, 4.7, -0.5, 0.34, 0.08, 10.9, 'concrete', { col: false });
    slab(29.4, 31.1, 5, 6.6, 3.8, 'concrete', 0xffffff, 0.2, 'concrete'); stairs(23.6, 5.85, '+x', 0, 3.8, 5.8, 1.5, false); rail(29.4, 6.55, 31.1, 6.55, 3.8, 0x4a5a66); rail(31.05, 5, 31.05, 6.5, 3.8, 0x4a5a66);
    box(30.3, 0, 6.45, 1.6, 3.58, 0.2, 'concrete'); box(31.0, 0, 5.8, 0.2, 3.58, 1.4, 'concrete');
    vehicle('saloon', 28.8, -3.5, 0.02, { up: 0.08, paint: 0x8a2a22, rust: 0.12, dirt: 0.25 }); tyres(31.9, 4.0, 5); tyres(31.2, 4.2, 3); cabinet(25.0, 0.08, 4.5, Math.PI, 0xa8281c); cabinet(26.0, 0.08, 4.5, Math.PI, 0xa8281c); put('jerry_metal', 24.85, 1.93, 4.5, 2.9); put('oil_tin', 25.2, 1.93, 4.42, 2.4); put('jerry_plastic', 25.95, 1.93, 4.52, 0.4); desk('desk_work', 29.4, 0.08, 4.2, Math.PI, [['vice', 0.6, 0.2, 0, { up: -0.098 }], ['drill', 0.22, 0.02, 0.5, { rz: Math.PI / 2, up: 0.06 }], ['oil_can', -0.05, -0.18, 0.4], ['wrench_adj', 0.02, 0.2, 0, { rx: -Math.PI / 2, up: 0.015 }], ['hammer', -0.22, 0.14, 0, { rx: -Math.PI / 2, up: 0.012 }], ['toolbox', -0.55, -0.08, -0.12], ['paintcan_c', 0.34, -0.2, 2, { color: 0x8a2f22 }], ['spray_a', 0.16, -0.24, 0.4], ['spray_b', 0.08, -0.22, 1.4]]); barrel(32.2, -5.2); barrel(31.6, -5.3, 0x8a6b2f); milCrate(28.0, 0.08, 1.4, 0.2); redBarrel(24.9, -5.3);
    ac(31.4, 3.8, -3.4); crate(26.0, 3.8, 0.4, 1.1, 0.15); milCrate(29.4, 3.8, -4.6); lamp(28.5, 3.45, -3.2, 1.6, 0.24, 0xeaf4ff, 12); lamp(28.5, 3.45, 2, 1.6, 0.24, 0xeaf4ff, 12);
    sign('garage', 23.97, 3.1, -0.7, 2.4, 0.6, -Math.PI / 2); sign('warning', 23.97, 1.8, -0.7, 0.7, 0.7, -Math.PI / 2);

    /* ================= STREETS ================= */
    // west approach
    lamps.push({ x: -13.9, y: 1.5, z: 1.1, color: [1, 0.5, 0.18], power: 9, haze: 0.8, night: true }); // the fire in the drum
    jersey(-20.6, -9.6, 0.1); jersey(-17.8, -9.8, -0.06); sandbags(-19.8, 2.2, 1.2, 3.2, 5); jersey(-15.8, -4.2, 1.45); vehicle('hatch', -16.4, 4.6, 0.35, { paint: 0x6f8890, rust: 0.34, dirt: 0.5, flat: true }); crate(-14.2, 0, -8.6, 1.15, 0.3); redBarrel(-21.9, 5.2); cone(-13.7, 5.8); cone(-13.4, 7.3); barrel(-13.4, 0.6); barrel(-13.9, 1.1, 0x5c6b46);
    // north street
    jersey(-6.8, -10.6, 0.05); sandbags(1.4, -10.4, 0.15, 3.3, 5); vehicle('pickup', 7.6, -10.4, 3.0, { paint: 0xb09250, rust: 0.3, dirt: 0.5 }); jersey(14.4, -8.4, 0.4); jersey(-12.8, -10.4, 1.2);
    // south street
    vehicle('pickup', -7.8, 11.6, 0.08, { paint: 0x8a3f26, rust: 0.42, dirt: 0.55, flat: true }); jersey(-1.6, 12.4, 0.2); jersey(1.0, 9.9, -0.25); sandbags(9.8, 11.6, 1.35, 3.0, 5); crate(16.6, 0, 9.4, 1.25, 0.25); crate(17.6, 0, 10.6, 1.0, 0.6); crate(16.7, 1.25, 9.4, 0.85, 0.7); goods(-14.8, 9.2, 0.3, 1.2); goods(-15.9, 10.2, 0.1, 0.9, 0x7e8c86); redBarrel(2.8, 13.9); barrel(-4.2, 14.2); barrel(-3.6, 14.3, 0x8a6b2f);
    // east approach
    vehicle('lorry', 17.6, 2.8, Math.PI * 0.94, { paint: 0xd0cab6, rust: 0.28, dirt: 0.45 }); jersey(16.4, -4.6, 1.3); jersey(20.4, -8.8, 0.12); jersey(17.6, -9.0, -0.1); sandbags(20.6, 8.0, 0.1, 3.3, 5); cone(14.4, 6.4); cone(14.0, 7.6);

    /* ================= FUEL STOP (south-west) ================= */
    box(-32.5, 0, 21, 9, 0.12, 6.4, 'concrete', { tint: 0xcfcac0 });
    for (const x of [-35.8, -29.2]) for (const z of [18.9, 23.1]) box(x, 0.12, z, 0.32, 4.6, 0.32, 'metal', { tint: 0xe3e0d6 });
    box(-32.5, 4.7, 21, 9.6, 0.6, 7.0, 'metal', { tint: 0x9c998f, mats: { ny: 'plasterIn' } }); box(-32.5, 4.82, 21, 9.7, 0.28, 7.1, 'metal', { tint: 0xb8431f, col: false });
    for (const [x, ry, z] of [[-32.5, 0, 24.56], [-32.5, Math.PI, 17.44]]) sign('fuel', x, 4.98, z, 2.4, 0.5, ry); 
    for (const x of [-34.2, -30.8]) { put('pump', x, 0.12, 21, Math.PI / 2, { color: 0xc04a26 }); old(() => { box(x, 0.12, 21, 0.6, 1.75, 0.95, 'metal', { tint: 0xb8431f }); box(x, 1.2, 21, 0.62, 0.45, 0.7, 'metal', { tint: 0x1a1c1e }); cable(x + 0.3, 1.5, 21.3, x + 0.3, 1.1, 20.6, 0.4, 0.02); }); box(x, 0.12, 21, 1.0, 0.16, 1.8, 'concrete', { tint: 0xd8c23a }); }
    for (const x of [-34.2, -30.8]) lamp(x, 4.62, 21, 1.4, 0.5, 0xfff4e0, 14, { bare: true });
    // kiosk
    box(-41.6, 0, 27.6, 5.6, 3.3, 5.2, 'plaster', { tint: 0xc7d2c8 }); box(-41.6, 3.3, 27.6, 6.1, 0.25, 5.7, 'concrete'); box(-38.77, 0.9, 27.2, 0.06, 1.5, 2.6, 'metal', { tint: 0x16202a, col: false }); box(-38.76, 0, 29.4, 0.06, 2.3, 1.1, 'metal', { tint: 0x3d4a3f, col: false }); sign('keep', -38.72, 2.75, 27.6, 3.2, 0.5, Math.PI / 2); ac(-41.6, 3.55, 27.2);
    vehicle('coupe', -26.0, 14.9, 0.1, { paint: 0x2f5f86, rust: 0.16, dirt: 0.35 }); vehicle('saloon', -36.8, 14.4, -0.25, { paint: 0xc4b99c, rust: 0.38, dirt: 0.5, flat: true }); vehicle('pickup', -32.4, 28.2, 1.4, { paint: 0x3d5249, rust: 0.2, dirt: 0.4 }); jersey(-24.6, 25.8, 1.5); jersey(-24.4, 28.6, 1.62); crate(-27.4, 0, 27.4, 1.3, 0.2); crate(-26.3, 0, 28.3, 1.0, 0.5); redBarrel(-28.0, 24.6); redBarrel(-37.6, 23.6); tyres(-38.2, 18.4, 4); sandbags(-23.0, 19.4, 1.5, 3.0, 5); goods(-23.6, 11.0, 0.3, 1.2, 0x5d7280); palm(-43.6, 17.6, 6.6, true); barrel(-29.4, 30.6); barrel(-30.0, 30.9, 0x5c6b46);
    mark('zoneA', -27.6, 21, 3, 3, 0);

    /* ================= LOADING COURT (south-east) ================= */
    vehicle('lorry', 25.4, 17.6, Math.PI + 0.04, { paint: 0x2f6494, rust: 0.2, dirt: 0.4 }); vehicle('flatbed', 31.2, 17.4, Math.PI + 0.04, { L: 7.6, paint: 0x3b4147, rust: 0.3, dirt: 0.45 }); box(31.6, 1.1, 17.4, 6.06, 2.6, 2.44, 'contain', { tint: CONT.red, hit: 'metal', ry: 0.04, local: true });
    container(39.6, 14.2, false, 0, 'green', { brand: 'norvik' }); container(29.6, 26.8, true, 0, 'orange', { open: true }); container(38.6, 28.8, true, 0, 'blue', { brand: 'blueport' }); container(38.2, 28.8, true, 1, 'yellow', { brand: 'halcyon' });
    crate(24.4, 0, 22.8, 1.3, 0.1); crate(24.5, 1.3, 22.8, 0.9, 0.4); crate(25.7, 0, 23.3, 1.0, 0.5); goods(34.8, 22.8, 0.2, 1.2); goods(36.0, 23.2, 0.05, 1.0, 0x8a8f80); sandbags(29.8, 21.6, 0.1, 3.4, 5); jersey(23.0, 12.4, 0.15); jersey(35.4, 11.6, -0.2); redBarrel(33.4, 24.4); redBarrel(22.6, 28.4); barrel(43.6, 24.4); barrel(43.0, 24.9, 0x8a6b2f); barrel(23.0, 30.6); tyres(26.0, 30.6, 5); crate(43.4, 0, 19.4, 1.3, 0.2); palm(44.0, 10.6, 7.2, true, 'palm_c', 2.6);
    // generator
    box(24.2, 0, 27.8, 1.3, 1.5, 2.6, 'metal', { tint: 0x5c6b46, local: true }); box(24.2, 1.5, 27.8, 1.1, 0.12, 2.3, 'metal', { tint: 0x333a2b, col: false }); cyl('metal', 24.2, 1.6, 28.6, 0.07, 0.7, 0x333333, { seg: 8 });

    /* ================= NORTH-EAST TANKS / NORTH-WEST PIPES ================= */
    for (const [x, z] of [[37.4, -26.4], [37.4, -19.6]]) { cyl('metal', x, 0, z, 2.7, 5.4, 0xd4d1c6, { seg: 32, uv: 4 }); cyl('metal', x, 5.4, z, 2.7, 0.5, 0xc4c1b6, { rt: 0.4, seg: 32 }); for (const y of [0.05, 1.8, 3.6, 5.3]) cyl('metal', x, y, z, 2.76, 0.1, 0x9b9a92, { seg: 32 }); clip(x, 0, z, 5.3, 5.8, 2.6, 0, 7); clip(x, 0, z, 2.6, 5.8, 5.3, 0, 7); clip(x, 0, z, 4.0, 5.8, 4.0, 0, 7); clip(x, 0, z, 3.9, 5.8, 3.9, Math.PI / 4, 7); }
    pipeRun(37.4, 1.0, -23.7, 37.4, 1.0, -22.3, 0.16, 0xb8431f); // the pipe between the two, solid: three boxes make its round shape, more for the flanges and the valve on top (map-details.js)
    for (const [w, h] of [[0.32, 0.13], [0.24, 0.24], [0.13, 0.32]]) { clip(37.4, 1 - h / 2, -23, w, h, 1.5, 0, 7); for (const z of [-23.4, -22.6]) clip(37.4, 1 - h * 0.719, z, w * 1.4375, h * 1.4375, 0.05, 0, 7); } clip(37.4, 1.14, -23, 0.05, 0.2, 0.05, 0, 7); clip(37.4, 1.34, -23, 0.3, 0.04, 0.3, 0, 7);
    sign('danger', 34.66, 2.3, -19.6, 1.0, 1.0, -Math.PI / 2); sign('nosmoke', 34.66, 2.3, -26.4, 0.9, 0.9, -Math.PI / 2);
    jersey(33.0, -15.6, 0.15); jersey(30.2, -14.2, -0.2); crate(31.6, 0, -18.2, 1.25, 0.15); crate(32.7, 0, -18.8, 0.95, 0.5); redBarrel(33.6, -22.8); redBarrel(42.2, -23.0); goods(42.4, -16.2, 0.2, 1.2); sandbags(28.0, -12.2, 0.05, 3.3, 5); crate(43.0, 0, -28.8, 1.3, 0.1);
    mark('zoneC', 29.6, -18.0, 3, 3, 0); mark('zoneB', 0.2, 11.0, 3, 3, 0);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++) { const z = -24.4 + j * 1.46 + i * 0.73, y = 0.705 + i * 1.195 /* so that they lie on each other */; for (const [a, b] of [[0.7, false], [0.56, true]]) { const g = new T.CylinderGeometry(a, a, 4.4, 20, 1, true); if (b) { const ix = g.index.array; for (let k = 0; k < ix.length; k += 3) { const q = ix[k]; ix[k] = ix[k + 1]; ix[k + 1] = q; } const nn = g.attributes.normal; for (let k = 0; k < nn.count; k++) nn.setXYZ(k, -nn.getX(k), -nn.getY(k), -nn.getZ(k)); } prop('concrete', g, mat4(-39.4, y, z, 0, 0, Math.PI / 2), 0xd8d4ca, 1); } for (const s of [-1, 1]) prop('concrete', new T.RingGeometry(0.56, 0.7, 20), mat4(-39.4 + s * 2.2, y, z, s * Math.PI / 2), 0xd8d4ca); }
    clip(-39.4, 0, -22.94, 4.4, 1.4, 4.4, 0, 7, 'concrete'); clip(-39.4, 1.4, -22.94, 4.4, 1.2, 2.9, 0, 7, 'concrete'); clip(-39.4, 2.6, -22.94, 4.4, 1.2, 1.45, 0, 7, 'concrete');
    crate(-34.6, 0, -18.4, 1.3, 0.1); crate(-33.5, 0, -19.1, 1.0, 0.5); goods(-35.2, -28.6, 0.2, 1.2); jersey(-34.2, -13.4, 0.2); jersey(-31.0, -11.4, -0.1); redBarrel(-42.6, -17.6); sandbags(-33.6, -23.6, 1.5, 3.0, 5); tyres(-43.4, -28.4, 5); barrel(-42.6, -29.4);

    /* ================= SPAWN LANES ================= */
    jersey(-36.4, -6.2, 1.5); jersey(-36.2, 5.8, 1.65); crate(-37.4, 0, 0.6, 1.3, 0.1); goods(-41.4, -9.6, 0.1, 1.2); palm(-43.8, -11.8, 7.0, true, 'palm_b', 1.1); vehicle('pickup', -41.6, 7.6, 1.5, { paint: 0x64774c, rust: 0.24, dirt: 0.45 });
    jersey(37.0, -6.6, 1.45); jersey(37.2, 5.0, 1.6); crate(38.2, 0, -0.8, 1.3, 0.15); goods(42.0, 5.6, 0.1, 1.2); vehicle('hatch', 41.2, -9.4, 1.6, { paint: 0xc9a02e, rust: 0.14, dirt: 0.35 }); palm(44.0, -12.4, 6.4, true, 'palm_a', 3.7); tyres(36.4, 9.4, 4);
    for (const [x, z, r] of [[-22.6, 9.4, 0], [-12.6, -12.2, -Math.PI / 2], [21.6, 11.6, Math.PI], [12.6, 14.0, Math.PI / 2], [-34.4, 10.6, 0], [35.2, -11.4, Math.PI], [35.8, 24.6, Math.PI / 2]]) { lampPost(x, z, r, false); nightLamp(x + Math.cos(r) * 1.52, 6.249, z - Math.sin(r) * 1.52, 0.455, 0.014, 0.185, 0xffc890, 9, 46, { ry: r }); }
    cable(-22.6, 6.2, 9.4, -10, 7, 6, 0.8); cable(21.6, 6.2, 11.6, 10, 7, 6, 0.8); cable(-34.4, 6.2, 10.6, -22.6, 6.2, 9.4, 0.7); cable(21.6, 6.2, 11.6, 35.8, 6.2, 24.6, 0.9); cable(10, 6.9, -6, 22.9, 10, -11.2, 1.0);

    /* ================= PERIMETER ================= */
    const pw = { tint: 0xd9d3c6 };
    box(-46.2, 0, 0, 0.4, 4.4, 64.8, 'concrete', pw); box(46.2, 0, 0, 0.4, 4.4, 64.8, 'concrete', pw);
    box(-33.2, 0, 32.2, 26.4, 4.4, 0.4, 'concrete', pw); box(33.2, 0, 32.2, 26.4, 4.4, 0.4, 'concrete', pw);
    for (const x of [-46, 46]) for (let z = -32; z <= 32; z += 8) box(x, 0, z, 0.55, 4.6, 0.55, 'concrete', { col: false, tint: 0xc4beb1 });
    for (const s of [-1, 1]) for (let x = 20.3; x <= 46; x += 6.4) box(s * x, 0, 32.05, 0.55, 4.6, 0.55, 'concrete', { col: false, tint: 0xc4beb1 });
    box(0, 0, -32.2, 92.4, 0.9, 0.4, 'concrete', pw); // quay parapet, chain-link above
    { const g = new T.PlaneGeometry(92, 2.6); const uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * 92, uv.getY(i) * 2.6); prop('fence', g, mat4(0, 2.2, -32.2), 0xffffff); for (let x = -46; x <= 46; x += 3.07) cyl('metal', x, 0.9, -32.2, 0.035, 2.7, 0x8b9092, { seg: 6 }); pipeRun(-46, 3.5, -32.2, 46, 3.5, -32.2, 0.03, 0x8b9092); }
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) cable(s * 46.2, 4.75 + i * 0.22, -32, s * 46.2, 4.75 + i * 0.22, 32, 0.05, 0.015);
    clip(-47, 0, 0, 1.2, 24, 70); clip(47, 0, 0, 1.2, 24, 70); clip(0, 0, 33, 100, 24, 1.2); clip(0, 0, -33, 100, 24, 1.2);
    clip(-13.1, 0, 32.24, 14.2, 24, 0.34, 0, MOVE); clip(13.1, 0, 32.24, 14.2, 24, 0.34, 0, MOVE); clip(0, 0, 32.24, 12, 24, 0.34, 0, MOVE); // the narrow gap behind the back wall: nobody gets wedged in there
    clip(44, 7.2, 10.6, 0.4, 16, 0.4, 0, MOVE); // nobody stands on top of the palm (One Shot jumps reach it)
    // solid blocks above roof edges are not wanted: keep players off the depot and customs roofs
    clip(0, 8.15, 0, 20.4, 14, 14.4); clip(0, 8.6, 23.5, 40.6, 14, 17.4);
    // gates closing the spawn streets
    for (const [x, s] of [[-45.95, 1], [45.95, -1]]) { box(x, 0, 0, 0.16, 3.6, 7, 'corr', { tint: 0x5f7a80, hit: 'metal' }); for (const z of [-3.5, 0, 3.5]) box(x + s * 0.06, 0, z, 0.2, 3.8, 0.2, 'metal', { tint: 0x3a4a4e, col: false }); sign('slow', x + s * 0.12, 2.0, 1.7, 1.6, 1.2, s * Math.PI / 2); }

    /* ================= ROAD MARKINGS, STAINS, GRAFFITI ================= */
    for (let x = -42; x <= 42; x += 6) { if (Math.abs(x) > 12) mark('line', x, 0.2, 3, 0.16); mark('line', x, -9.4, 2.4, 0.14); mark('line', x, 11.2, 2.4, 0.14); }
    mark('crosswalk', -13.2, 0, 6, 2.6, Math.PI / 2); mark('crosswalk', 13.2, 0, 6, 2.6, Math.PI / 2); mark('arrow', -35, -2.4, 1, 2.2, -Math.PI / 2); mark('arrow', 35, 2.8, 1, 2.2, Math.PI / 2);
    const oils = [[-16, 5, 3], [-26, 15, 3], [7, -10.4, 3], [-31, 21.8, 2.4], [26, 17.6, 3.4], [-8, 11.4, 2.6], [41, -9, 2.8], [18, 2.6, 3.4], [-20, -12, 2.2], [9, -13, 2.6], [32, 12, 2.2], [-38, -4, 2.6]];
    oils.forEach(([x, z, s], i) => mark(i % 2 ? 'oil' : 'oil2', x, z, s, s, i * 1.3, 0.008));
    for (let i = 0; i < 16; i++) mark('crackd', R.range(-44, 44), R.pick([R.range(-30, -13), R.range(-1, 1) * 5 - 40, R.range(8, 14)]) || 0, 3, 3, R() * 6, 0.006);
    for (const [x, z] of [[-24, 7.6], [13.8, -6.4], [35, 27], [-36, -9], [-13, 13.8], [23, 9]]) mark('trash', x, z, 1.6, 1.6, R() * 6, 0.01);
    sign('tag1', -45.98, 2.0, 15, 4.4, 2.2, Math.PI / 2); sign('tag2', 45.98, 2.0, -20, 4.4, 2.2, -Math.PI / 2); sign('tag2', -27, 2.0, 31.98, 4.4, 2.2, Math.PI); sign('tag1', 30, 2.1, 31.98, 4.0, 2.0, Math.PI);
    for (const [x, y, z, ry] of [[-10.02, 2.4, 6, -Math.PI / 2], [10.02, 2.6, -6, Math.PI / 2], [6.8, 5.6, -7.02, Math.PI], [-9, 5.6, 7.02, 0], [8.8, 2.6, 7.02, 0], [-31.98, 2.2, -3, -Math.PI / 2], [-24.6, 2.4, 5.02, 0]]) sign(R() > 0.5 ? 'leak' : 'leak2', x, y, z, 1.1, 2.2, ry);
    for (let z = -28; z < 30; z += 7) { sign('leak', -45.97, 3.2, z, 1.2, 2.4, Math.PI / 2); sign('leak2', 45.97, 3.2, z + 3, 1.2, 2.4, -Math.PI / 2); }
    rubble(-22.8, -7.6, 1.3, 26); rubble(12.6, 6.6, 1.1, 22); rubble(34.2, 7.2, 1.4, 26); rubble(-34.6, 8.4, 1.0, 18); rubble(-3.4, 14.2, 0.8, 14); rubble(22.6, -9.8, 1.2, 20); rubble(6.8, -12.6, 0.9, 14);

    /* ================= OUTSIDE THE WALLS (only to look at; the rest of it is in yard-out.js) ================= */
    for (let i = 0; i < 6; i++) { const K = ['palm_a', 'palm_c', 'palm_b']; palm(-52 + R.range(-1, 1), -24 + i * 10, R.range(6.5, 9), false, K[i % 3], i * 2.1); palm(52 + R.range(-1, 1), -20 + i * 9.5, R.range(6.5, 9), false, K[(i + 1) % 3], i * 1.7 + 1); }
    // water tower
    for (const a of [-1, 1]) for (const b of [-1, 1]) pipeRun(-30 + a * 2.4, 0, 42 + b * 2.4, -30 + a * 1.6, 15, 42 + b * 1.6, 0.16, 0x6d6257);
    cyl('metal', -30, 15, 42, 3, 4.6, 0xa8553a, { seg: 20 }); cyl('metal', -30, 19.6, 42, 3.1, 1.3, 0x8a4630, { rt: 0.2, seg: 20 });
    // quay cranes and a berthed freighter to the north
    const sbox = (x, y, z, w, h, d, c, ry = 0) => prop('metal', new T.BoxGeometry(w, h, d), mat4(x, y + h / 2, z, ry), c);
    for (const x of [-52, 34, 62]) { const c = 0x3f6b86; for (const a of [-5, 5]) for (const b of [-6, 6]) sbox(x + a, -1, -52 + b, 1, 30, 1, c); sbox(x, 28, -52, 12, 1.6, 14, c); sbox(x, 29, -64, 2.4, 1.8, 58, c); sbox(x, 29, -52, 1, 11, 1, c); const k = [[x, 40, -52], [x, 31, -90]]; pipeRun(...k[0], ...k[1], 0.14, c); pipeRun(x, 40, -52, x, 31, -38, 0.14, c); }
    { const s = new T.Shape([[-52, 0], [46, 0], [56, 9], [-54, 9]].map((p) => new T.Vector2(p[0], p[1]))); const g = new T.ExtrudeGeometry(s, { depth: 14, bevelEnabled: false }); prop('metal', g, mat4(2, -3, -88), 0x7a2f28); sbox(2, 5.4, -81, 104, 1.0, 14.2, 0xd8d4ca); sbox(-42, 6, -81, 9, 16, 12, 0xdad6ca); sbox(-42, 19, -81, 10, 2.2, 15, 0xdad6ca); sbox(-45, 22, -81, 3, 6, 4, 0xb8431f);
      const cs = [0x9c3a2c, 0x2f5f86, 0x3f6b4d, 0xc26a2a, 0x7f8688, 0xc79a35, 0x2c7a78]; for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) { const n = 1 + (R() * 4 | 0); for (let l = 0; l < n; l++) sbox(-30 + i * 6.5, 6.4 + l * 2.6, -86 + j * 2.6, 6.06, 2.55, 2.44, R.pick(cs)); } }

    /* ================= GAMEPLAY MARKERS ================= */
    const flags = [{ id: 'A', x: -27.6, z: 21.0 }, { id: 'B', x: 0.2, z: 11.0 }, { id: 'C', x: 29.6, z: -18.0 }];
    // spawn candidates cover the whole map; the match picks the safest one
    const spawns = [[-43, -3], [-43, 3.4], [-40, -13], [-41, 12.5], [-40.4, 22.4], [-35, 31], [-44, -24], [-31, -31], [-34.5, -8], [-33.6, 8.4], [43.4, -3.4], [43, 2], [40, -13.6], [39.6, 9], [42.6, 31], [35, 31], [33, -31], [43.4, -31], [35, 8.2], [35.4, -8.6],
      [-19, 30.8], [17, 30.4], [-21.6, 12], [22.6, 9.6], [-13, -30.6], [6.2, -30.6], [18.6, -30.4], [-22.4, -22.6], [31, -29.6], [22, 31]].map(([x, z]) => ({ x, z, y: 0 }));
    // places the AI likes to visit
    const hot = [[-6, -3.4], [3.4, 3.5], [3.5, -3], [-5, 3], [-5.5, -3, 3.6], [4, 3, 3.6], [-6, -7.8, 3.6], [6, 11, 3.6], [8, 17.2, 3.6], [17, 17.2, 3.6], [-13.2, 24], [-9, 26], [2, 26], [15, 22], [-17, 22.5], [17.4, 22.4], [-8, -17.6, 0.14], [-7, -22.4, 2.6], [1, -22, 2.6], [10, -23.6, 2.6], [12, -17.4, 0.14], [-22, -18.8], [-2.4, -16.2], [7.2, -26], [16.6, -22], [30, -18], [-28, 2, 0.12], [-29.5, 0, 3.6], [28, 1, 0.08], [28.5, 1.6, 3.8], [-20, -4], [-18, 9], [0, -9.4], [0, 11], [16, -7], [14, 4], [22, 0], [-27.6, 21], [-32, 25.8], [29, 22.6], [29.6, 26.8, 0.14], [36, 18], [-34, -16], [34, -13], [-21, 0]].map(([x, z, y]) => ({ x, z, y: y || 0 }));
    for (const k in props) props[k].base = props[k].pos.length / 3; // where the real things end and the trim begins
    if (G.dress) G.dress.yard(KIT, { world, windows, ducts: DUCTS }); // pipes, trim and wear, only to look at (map-details.js)
    for (const k in props) props[k] = weld(props[k]);
    props.zcage = G.vehicleCage(vehicles); props.zprops = G.propCage(KIT.placed); // where the light on vehicles and models is measured. Their names put them behind all other props
    return { placed: KIT.placed, spare: KIT.spare, world, boxes, props, vehicles, lamps, glass, windows, barrels, shafts, emissive, flags, spawns, hot };
  };
})();

// turns the map's boxes into quads, assigns each quad a slice of the lightmap atlas,
// and defines how baked light is encoded. Shared by the game and the offline baker.
(function () {
  const G = globalThis.G;
  G.LIGHT_RANGE = 9;           // irradiance represented by a texel value of 1.0 (stored as sqrt)
  G.PROBES = { x0: -46, z0: -32, step: 2, nx: 47, nz: 33, ys: [1.0, 2.8, 4.8, 7.0] };

  /* The light of each map. sun: direction towards it, colour and strength. sky(x, y, z, out): brightness of the sky in a direction.
     Saltline Yard is lit by a low sun, and at night (yardNight, a second set of light for the same map) by the moon and by lamps that are off during the day (night: true in map.js and map-details.js). The Last Stop is lit by the moon, by lamps on batteries, and by lamps that need the power
     (mains: true in last-stop-map.js), which are baked as a second layer so the game can fade them in and out. */
  G.LIGHTING = {
    yard: { build: () => G.buildMap(), file: 'lightdata.js', data: 'lightData', sun: G.SUN, sky: G.skyColor, range: G.LIGHT_RANGE, probes: G.PROBES },
    yardNight: {
      build: () => G.buildMap(), file: 'night-light.js', data: 'lightNight', night: true, range: 4.5, probes: G.PROBES,
      sun: { dir: [0.34, 0.6, -0.72].map((v) => v / Math.hypot(0.34, 0.6, 0.72)), color: [0.56, 0.7, 1.0], power: 0.8 },
      sky: (x, y, z, out) => { const h = Math.pow(1 - Math.max(0, y), 3), s = G.LIGHTING.yardNight.sun.dir, m = Math.pow(Math.max(0, x * s[0] + y * s[1] + z * s[2]), 8) * 0.14; out[0] = 0.034 + 0.05 * h + m * 0.6; out[1] = 0.046 + 0.052 * h + m * 0.75; out[2] = 0.078 + 0.05 * h + m; if (y < 0) { out[0] *= 0.4; out[1] *= 0.4; out[2] *= 0.4; } },
    },
    range: { build: () => G.buildRange(), file: 'range-light.js', data: 'lightRange', sun: G.SUN, sky: G.skyColor, range: G.LIGHT_RANGE, probes: { x0: -28, z0: -9, step: 4, nx: 15, nz: 84, ys: [1.0, 2.8, 5.0] } }, // the Shooting Range lies in the same sunshine
    stop: {
      build: () => G.buildStop(), file: 'last-stop-light.js', data: 'lightStop', layers: 2, range: 4.5, probes: { ...G.PROBES, ys: [-2.0, 1.0, 2.8, 5.0, 7.2] },
      sun: { dir: [0.4, 0.8, -0.45].map((v) => v / Math.hypot(0.4, 0.8, 0.45)), color: [0.56, 0.7, 1.0], power: 0.62 },
      sky: (x, y, z, out) => { const h = Math.pow(1 - Math.max(0, y), 3), s = G.LIGHTING.stop.sun.dir, m = Math.pow(Math.max(0, x * s[0] + y * s[1] + z * s[2]), 8) * 0.12; out[0] = 0.030 + 0.042 * h + m * 0.6; out[1] = 0.040 + 0.045 * h + m * 0.75; out[2] = 0.066 + 0.042 * h + m; if (y < 0) { out[0] *= 0.4; out[1] *= 0.4; out[2] *= 0.4; } },
    },
  };

  const DENSITY = 4, ATLAS_W = 1024;
  G.buildFaces = (map) => {
    const faces = [];
    for (const b of map.boxes) {
      const c = Math.cos(b.ry), s = Math.sin(b.ry), hx = b.w / 2, hz = b.d / 2, rot = Math.abs(b.ry) > 1e-6, loc = rot || b.local;
      const P = (lx, ly, lz) => [b.x + lx * c + lz * s, b.y + ly, b.z - lx * s + lz * c];
      const D = (lx, ly, lz) => [lx * c + lz * s, ly, -lx * s + lz * c];
      const add = (k, o, eu, ev, n, lu, lv, u0, v0) => {
        if (b.skip.includes(k) || (k === 'ny' && b.y <= 0.001 && !b.under)) return;
        const mat = (b.mats && b.mats[k]) || b.mat, dens = b.far ? 0.2 : DENSITY;
        const f = { mat, tint: b.tint, o: P(...o), eu: D(...eu), ev: D(...ev), n: D(...n), lu, lv, u0, v0,
          nu: G.clamp(Math.ceil(lu * dens) + 1, 2, 600), nv: G.clamp(Math.ceil(lv * dens) + 1, 2, 600), ax: 0, ay: 0 };
        // interior plaster keeps its own neutral tint
        if (mat === 'plasterIn' && b.mat !== 'plasterIn') f.tint = 0xe4e2d8;
        faces.push(f);
      };
      // origin, u-edge, v-edge, normal, lengths, then texture-space origin (world aligned when unrotated)
      const X = b.x, Z = b.z, Y = b.y, w = b.w, h = b.h, d = b.d;
      add('px', [hx, 0, hz], [0, 0, -d], [0, h, 0], [1, 0, 0], d, h, loc ? 0 : -(Z + hz), loc ? 0 : Y);
      add('nx', [-hx, 0, -hz], [0, 0, d], [0, h, 0], [-1, 0, 0], d, h, loc ? 0 : Z - hz, loc ? 0 : Y);
      add('pz', [-hx, 0, hz], [w, 0, 0], [0, h, 0], [0, 0, 1], w, h, loc ? 0 : X - hx, loc ? 0 : Y);
      add('nz', [hx, 0, -hz], [-w, 0, 0], [0, h, 0], [0, 0, -1], w, h, loc ? 0 : -(X + hx), loc ? 0 : Y);
      add('py', [-hx, h, hz], [w, 0, 0], [0, 0, -d], [0, 1, 0], w, d, loc ? 0 : X - hx, loc ? 0 : -(Z + hz));
      add('ny', [-hx, 0, -hz], [w, 0, 0], [0, 0, d], [0, -1, 0], w, d, loc ? 0 : X - hx, loc ? 0 : Z - hz);
    }
    // shelf packing
    const order = faces.map((_, i) => i).sort((a, b) => faces[b].nv - faces[a].nv || faces[b].nu - faces[a].nu || a - b);
    let x = 0, y = 0, rowH = 0;
    for (const i of order) {
      const f = faces[i];
      if (x + f.nu > ATLAS_W) { x = 0; y += rowH; rowH = 0; }
      f.ax = x; f.ay = y; x += f.nu; rowH = Math.max(rowH, f.nv);
    }
    return { faces, w: ATLAS_W, h: Math.ceil((y + rowH) / 4) * 4 };
  };
  G.propVertexCount = (map) => Object.keys(map.props).sort().reduce((n, k) => n + map.props[k].pos.length / 3, 0);
})();
