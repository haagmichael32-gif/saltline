// lightgeo.js - turns the map's boxes into quads, assigns each quad a slice of the lightmap atlas,
// and defines how baked light is encoded. Shared by the game and the offline baker.
(function () {
  const G = globalThis.G;
  G.LIGHT_RANGE = 9;           // irradiance represented by a texel value of 1.0 (stored as sqrt)
  G.PROBES = { x0: -46, z0: -32, step: 2, nx: 47, nz: 33, ys: [1.0, 2.8, 4.8, 7.0] };

  const DENSITY = 4, ATLAS_W = 1024;
  G.buildFaces = (map) => {
    const faces = [];
    for (const b of map.boxes) {
      const c = Math.cos(b.ry), s = Math.sin(b.ry), hx = b.w / 2, hz = b.d / 2, rot = Math.abs(b.ry) > 1e-6, loc = rot || b.local;
      const P = (lx, ly, lz) => [b.x + lx * c + lz * s, b.y + ly, b.z - lx * s + lz * c];
      const D = (lx, ly, lz) => [lx * c + lz * s, ly, -lx * s + lz * c];
      const add = (k, o, eu, ev, n, lu, lv, u0, v0) => {
        if (b.skip.includes(k) || (k === 'ny' && b.y <= 0.001)) return;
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
