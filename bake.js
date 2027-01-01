// bake.js - offline global-illumination baker (developer tool, not needed to play).
//   node bake.js [raysPerSample] [yard|yardNight|stop|range]
// Path-traces sky light, bounced sunlight and lamps for every lightmap texel, prop vertex and light
// probe, then writes lightdata.js (yard), night-light.js (yardNight: the same map at night) last-stop-light.js (stop) or range-light.js (range). Re-run it after changing map.js, last-stop-map.js, map-details.js, range-map.js, props.js or the shapes in vehicles.js.
// The Last Stop gets two layers: the light that is always there, and the lamps that need the power.
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib');
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
globalThis.window = globalThis;
for (const f of ['three.bundle.js', 'core.js', 'physics.js', 'vehicles.js', 'props.js', 'map.js', 'map-details.js', 'last-stop-map.js', 'range-map.js']) vm.runInThisContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), f);
const G = globalThis.G, WHICH = process.argv[3] || (workerData && workerData.which) || 'yard', LV = G.LIGHTING[WHICH], TWO = LV.layers === 2, map = LV.build(), W = map.world, atlas = G.buildFaces(map), PR = LV.probes, LOW = W.floor || 0;
const nTex = atlas.w * atlas.h, propKeys = Object.keys(map.props).sort(), nProp = G.propVertexCount(map);
const nProbe = PR.nx * PR.nz * PR.ys.length, total = nTex + nProp + nProbe;
const RAYS = +(process.argv[2] || (workerData && workerData.rays) || 128);
// Corners of props that lie within 3 cm of each other and look the same way share one sample: same[i] is the corner that is really traced.
const same = new Int32Array(nProp); let nReal = 0; { const seen = new Map(); let i = 0; for (const k of propKeys) { const P = map.props[k]; for (let j = 0; j < P.pos.length; j += 3, i++) { const q = (v, s) => Math.round(v / s), key = q(P.pos[j], 0.03) + ',' + q(P.pos[j + 1], 0.03) + ',' + q(P.pos[j + 2], 0.03) + ',' + q(P.nor[j], 0.34) + ',' + q(P.nor[j + 1], 0.34) + ',' + q(P.nor[j + 2], 0.34), s = seen.get(key); if (s === undefined) { seen.set(key, i); same[i] = i; nReal++; } else same[i] = s; } } }

if (!isMainThread) {
  const out = new Float32Array(workerData.buf), rnd = G.rng(99 + workerData.id * 977), SEE = G.MASK.SEE;
  const SUN = LV.sun.dir, SC = LV.sun.color.map((v) => v * LV.sun.power), off2 = total * 3, sky = [0, 0, 0], GA = G.MATS.asphalt.a;
  // lamps bucketed for speed
  const near = (x, z) => map.lamps.filter((l) => LV.night || !l.night).filter((l) => Math.hypot(l.x - x, l.z - z) < 13);
  const cache = new Map(), lampsAt = (x, z) => { const k = Math.floor(x / 3) + ',' + Math.floor(z / 3); let v = cache.get(k); if (!v) cache.set(k, (v = near(x, z))); return v; };
  const direct = (x, y, z, nx, ny, nz, sun, o, near = 0.15) => { // irradiance from sun (optional) and lamps; 3-5: from lamps that need the power
    o[0] = o[1] = o[2] = o[3] = o[4] = o[5] = 0;
    if (sun) { const c = nx * SUN[0] + ny * SUN[1] + nz * SUN[2]; if (c > 0 && !W.ray(x, y, z, SUN[0], SUN[1], SUN[2], 120, SEE)) for (let i = 0; i < 3; i++) o[i] += SC[i] * c; }
    for (const l of lampsAt(x, z)) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2), c = (dx * nx + dy * ny + dz * nz) / d;
      if (c <= 0) continue; const down = Math.max(0.12, dy / d), e = l.power * c * down / Math.max(d2, near);
      if (e > 0.004 && W.clear(x, y, z, l.x, l.y, l.z, SEE)) for (let i = 0; i < 3; i++) o[i + (TWO && l.mains ? 3 : 0)] += l.color[i] * e;
    }
  };
  const D = [0, 0, 0], dirOut = [0, 0, 0, 0, 0, 0];
  const cosDir = (nx, ny, nz, u, v) => {
    const r = Math.sqrt(u), a = v * 6.2831853, lx = r * Math.cos(a), ly = r * Math.sin(a), lz = Math.sqrt(1 - u);
    const s = nz >= 0 ? 1 : -1, p = -1 / (s + nz), q = nx * ny * p; // Duff et al. basis
    D[0] = lx * (1 + s * nx * nx * p) + ly * q + lz * nx; D[1] = lx * s * q + ly * (s + ny * ny * p) + lz * ny; D[2] = -lx * s * nx - ly * ny + lz * nz;
  };
  const trace = (x, y, z, dx, dy, dz, acc) => {
    let tr = 1, tg = 1, tb = 1;
    for (let b = 0; b < 4; b++) {
      const h = W.ray(x, y, z, dx, dy, dz, 160, SEE);
      if (!h) { LV.sky(dx, dy, dz, sky); acc[0] += tr * sky[0]; acc[1] += tg * sky[1]; acc[2] += tb * sky[2]; return; }
      const a = h.col && h.col.alb ? h.col.alb : h.col ? (G.MATS[h.col.mat] || G.MATS.metal).a : GA, nx = h.nx, ny = h.ny, nz = h.nz;
      x = h.x + nx * 0.004; y = h.y + ny * 0.004; z = h.z + nz * 0.004; tr *= a[0]; tg *= a[1]; tb *= a[2];
      direct(x, y, z, nx, ny, nz, true, dirOut);
      acc[0] += tr * dirOut[0] / Math.PI; acc[1] += tg * dirOut[1] / Math.PI; acc[2] += tb * dirOut[2] / Math.PI;
      if (TWO) { acc[3] += tr * dirOut[3] / Math.PI; acc[4] += tg * dirOut[4] / Math.PI; acc[5] += tb * dirOut[5] / Math.PI; }
      cosDir(nx, ny, nz, rnd(), rnd()); dx = D[0]; dy = D[1]; dz = D[2];
    }
  };
  const S = Math.ceil(Math.sqrt(RAYS)), first = [0, 0, 0, 0, 0, 0];
  const OUT = []; for (const r of [0.04, 0.09, 0.16]) for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]]) OUT.push([a * r, b * r, c * r]);
  const sample = (i, x, y, z, nx, ny, nz, allowInside) => {
    x += nx * 0.012; y += ny * 0.012; z += nz * 0.012;
    if (allowInside && W.inside(x, y, z, SEE)) for (const [a, b, c] of OUT) if (y + b > LOW && !W.inside(x + a, y + b, z + c, SEE)) { x += a; y += b; z += c; break; } // a bracket set into a wall is lit like the air in front of it
    if (!allowInside && (W.inside(x, y, z, SEE) || y < LOW)) { out[i * 3] = -1; if (TWO) out[off2 + i * 3] = -1; return; }
    const acc = [0, 0, 0, 0, 0, 0];
    for (let a = 0; a < S; a++) for (let b = 0; b < S; b++) { cosDir(nx, ny, nz, (a + rnd()) / S, (b + rnd()) / S); trace(x, y, z, D[0], D[1], D[2], acc); }
    direct(x, y, z, nx, ny, nz, false, first, allowInside ? 0.7 : 0.15); // thin wires right next to a lamp would sparkle
    for (let k = 0; k < 3; k++) { out[i * 3 + k] = acc[k] * Math.PI / (S * S) + first[k]; if (TWO) out[off2 + i * 3 + k] = acc[k + 3] * Math.PI / (S * S) + first[k + 3]; }
  };
  let job = 0; const mine = (n) => (n % workerData.n) === workerData.id;
  for (const f of atlas.faces) for (let v = 0; v < f.nv; v++) {
    if (!mine(job++)) continue;
    for (let u = 0; u < f.nu; u++) {
      const ia = Math.min(0.02, f.lu * 0.2) / f.lu, ib = Math.min(0.02, f.lv * 0.2) / f.lv, a = G.clamp(u / (f.nu - 1), ia, 1 - ia), b = G.clamp(v / (f.nv - 1), ib, 1 - ib);
      sample((f.ay + v) * atlas.w + f.ax + u, f.o[0] + f.eu[0] * a + f.ev[0] * b, f.o[1] + f.eu[1] * a + f.ev[1] * b, f.o[2] + f.eu[2] * a + f.ev[2] * b, f.n[0], f.n[1], f.n[2]);
    }
  }
  let q = nTex, turn = 0;
  for (const k of propKeys) { const P = map.props[k]; for (let i = 0; i < P.pos.length / 3; i++, q++) if (same[q - nTex] === q - nTex && mine(turn++ >> 4)) { const n = [P.nor[i * 3], P.nor[i * 3 + 1], P.nor[i * 3 + 2]], l = Math.hypot(...n) || 1; sample(q, P.pos[i * 3], Math.max(P.pos[i * 3 + 1], LOW + 0.01), P.pos[i * 3 + 2], n[0] / l, n[1] / l, n[2] / l, true); } }
  for (let l = 0; l < PR.ys.length; l++) for (let j = 0; j < PR.nz; j++) for (let i = 0; i < PR.nx; i++, q++) {
    if (!mine(q)) continue;
    const x = PR.x0 + i * PR.step, z = PR.z0 + j * PR.step, y = PR.ys[l];
    if (W.inside(x, y, z, SEE)) { out[q * 3] = -1; if (TWO) out[off2 + q * 3] = -1; continue; }
    const acc = [0, 0, 0, 0, 0, 0], n = 160; for (let k = 0; k < n; k++) { const t = 1 - 2 * (k + 0.5) / n, a = k * 2.39996, r = Math.sqrt(1 - t * t); trace(x, y, z, r * Math.cos(a), t, r * Math.sin(a), acc); }
    for (const s of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]]) { direct(x, y, z, ...s, false, first); for (let k = 0; k < 6; k++) acc[k] += first[k] / Math.PI * n / 6; }
    for (let k = 0; k < 3; k++) { out[q * 3 + k] = acc[k] * Math.PI / n; if (TWO) out[off2 + q * 3 + k] = acc[k + 3] * Math.PI / n; }
  }
  parentPort.postMessage('done');
} else {
  const N = require('os').cpus().length, buf = new SharedArrayBuffer(total * 12 * (TWO ? 2 : 1)), all = new Float32Array(buf); all.fill(-1);
  console.log(`atlas ${atlas.w}x${atlas.h}, ${atlas.faces.length} faces, ${nProp} prop vertices (${nReal} traced), ${nProbe} probes, ${RAYS} rays, ${N} workers`);
  console.time('bake'); let left = N;
  for (let id = 0; id < N; id++) new Worker(__filename, { workerData: { id, n: N, buf, rays: RAYS, which: WHICH } }).on('message', () => { if (--left === 0) finish(); }).on('error', (e) => { throw e; });
  const tidy = (out) => {
    // fill samples that started inside geometry from their valid neighbours, within each face
    for (const f of atlas.faces) for (let pass = 0; pass < 24; pass++) {
      const fix = []; let bad = 0;
      for (let v = 0; v < f.nv; v++) for (let u = 0; u < f.nu; u++) {
        const i = ((f.ay + v) * atlas.w + f.ax + u) * 3; if (out[i] >= 0) continue; bad++;
        let n = 0, r = 0, g = 0, b = 0;
        for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const uu = u + a, vv = v + c; if (uu < 0 || vv < 0 || uu >= f.nu || vv >= f.nv) continue; const j = ((f.ay + vv) * atlas.w + f.ax + uu) * 3; if (out[j] >= 0) { n++; r += out[j]; g += out[j + 1]; b += out[j + 2]; } }
        if (n) fix.push([i, r / n, g / n, b / n]);
      }
      for (const [i, r, g, b] of fix) { out[i] = r; out[i + 1] = g; out[i + 2] = b; }
      if (!bad || !fix.length) break;
    }
    // light 3x3 smoothing inside each face to hide Monte-Carlo noise
    for (const f of atlas.faces) { if (f.nu < 3 && f.nv < 3) continue; const c = []; for (let v = 0; v < f.nv; v++) for (let u = 0; u < f.nu; u++) { const s = [0, 0, 0]; let w = 0; for (let dv = -1; dv <= 1; dv++) for (let du = -1; du <= 1; du++) { const uu = u + du, vv = v + dv; if (uu < 0 || vv < 0 || uu >= f.nu || vv >= f.nv) continue; const j = ((f.ay + vv) * atlas.w + f.ax + uu) * 3, k = (du ? 1 : 2) * (dv ? 1 : 2); if (out[j] < 0) continue; w += k; for (let q = 0; q < 3; q++) s[q] += out[j + q] * k; } c.push(w ? s.map((q) => q / w) : [0, 0, 0]); } let n = 0; for (let v = 0; v < f.nv; v++) for (let u = 0; u < f.nu; u++) { const i = ((f.ay + v) * atlas.w + f.ax + u) * 3, q = c[n++]; out[i] = q[0]; out[i + 1] = q[1]; out[i + 2] = q[2]; } }
    const p0 = nTex + nProp, ix = (l, j, i) => (p0 + (l * PR.nz + j) * PR.nx + i) * 3;
    for (let pass = 0; pass < 6; pass++) for (let l = 0; l < PR.ys.length; l++) for (let j = 0; j < PR.nz; j++) for (let i = 0; i < PR.nx; i++) { const q = ix(l, j, i); if (out[q] >= 0) continue; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= PR.nx || jj >= PR.nz) continue; const k = ix(l, jj, ii); if (out[k] >= 0) { out[q] = out[k]; out[q + 1] = out[k + 1]; out[q + 2] = out[k + 2]; break; } } }
    const enc = (v) => Math.round(Math.sqrt(G.clamp(v / LV.range, 0, 1)) * 255);
    const rgb = (from, n) => { const b = Buffer.alloc(n * 3); for (let i = 0; i < n * 3; i++) b[i] = enc(Math.max(0, out[from * 3 + i])); return b; };
    const crcT = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
    const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
    const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(b)); return Buffer.concat([l, b, c]); };
    const png = (w, h, px) => { // Paeth-filtered RGB PNG
      const raw = Buffer.alloc((w * 3 + 1) * h);
      for (let y = 0; y < h; y++) { const o = y * (w * 3 + 1); raw[o] = 4; for (let i = 0; i < w * 3; i++) { const p = y * w * 3 + i, a = i >= 3 ? px[p - 3] : 0, b = y ? px[p - w * 3] : 0, c = i >= 3 && y ? px[p - w * 3 - 3] : 0, e = a + b - c, pa = Math.abs(e - a), pb = Math.abs(e - b), pc = Math.abs(e - c); raw[o + 1 + i] = (px[p] - (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255; } }
      const hd = Buffer.alloc(13); hd.writeUInt32BE(w); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 2;
      return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
    };
    return { atlas: 'data:image/png;base64,' + png(atlas.w, atlas.h, rgb(0, nTex)).toString('base64'), verts: rgb(nTex, nProp).toString('base64'), probes: rgb(p0, nProbe).toString('base64') };
  };
  const finish = () => {
    console.timeEnd('bake'); for (let o = 0; o < (TWO ? 2 : 1); o++) for (let i = 0; i < nProp; i++) if (same[i] !== i) for (let k = 0; k < 3; k++) all[(o * total + nTex + i) * 3 + k] = all[(o * total + nTex + same[i]) * 3 + k];
    const data = { w: atlas.w, h: atlas.h, faces: atlas.faces.length, props: nProp, ...tidy(all.subarray(0, total * 3)) }; if (TWO) { const two = tidy(all.subarray(total * 3)); for (const k in two) data[k + '2'] = two[k]; }
    const js = `// Generated by bake.js - baked lighting for ${WHICH === 'yard' ? 'map.js' : WHICH === 'yardNight' ? 'map.js at night' : WHICH === 'range' ? 'range-map.js' : 'last-stop-map.js'}. Do not edit by hand.\nglobalThis.G.${LV.data} = ` + JSON.stringify(data) + ';\n';
    fs.writeFileSync(path.join(__dirname, LV.file), js); console.log(LV.file, (js.length / 1024 | 0) + ' KB');
  };
}
