// lightgeo.js - turns the map's boxes into quads, assigns each quad a slice of the lightmap atlas,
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
