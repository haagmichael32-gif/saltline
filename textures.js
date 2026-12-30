// textures.js - every surface in the game is painted here at load time (no image files). All of it is original work made for this game.
// Each surface has a colour picture and a second picture with its bumps (red, green), roughness (blue) and how much of it is bare metal (alpha).
(function () {
  const G = globalThis.G, T = globalThis.THREE;
  const N = 512, M = N - 1;
  const X = (G.tex = {});

  /* ---- tileable noise fields ---- */
  const field = (cells, oct, seed, gain = 0.5) => {
    const out = new Float32Array(N * N), r = G.rng(seed); let amp = 1, sum = 0;
    for (let o = 0; o < oct; o++) {
      const c = cells << o, g = new Float32Array(c * c); for (let i = 0; i < g.length; i++) g[i] = r();
      const lut = new Float32Array(N), li = new Int32Array(N); for (let i = 0; i < N; i++) { const f = (i / N) * c, k = Math.floor(f), t = f - k; li[i] = k; lut[i] = t * t * (3 - 2 * t); }
      for (let y = 0; y < N; y++) { const j0 = (li[y] % c) * c, j1 = ((li[y] + 1) % c) * c, ty = lut[y]; for (let x = 0; x < N; x++) { const i0 = li[x] % c, i1 = (li[x] + 1) % c, tx = lut[x]; const a = g[j0 + i0] + (g[j0 + i1] - g[j0 + i0]) * tx, b = g[j1 + i0] + (g[j1 + i1] - g[j1 + i0]) * tx; out[y * N + x] += (a + (b - a) * ty) * amp; } }
      sum += amp; amp *= gain;
    }
    for (let i = 0; i < out.length; i++) out[i] /= sum;
    return out;
  };
  const F = {};
  const at = (f, x, y) => f[((y & M) << 9) | (x & M)];
  const ss = G.smooth;

  const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const tex = (c, srgb, rep = true) => { const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = G.maxAniso || 4; return t; };

  const data = (d, n) => { const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = G.maxAniso || 4; t.needsUpdate = true; return t; };
  // paint(x,y,o): o.h height, o.r roughness, o.m bare metal, o.c [r,g,b] in 0..255 sRGB
  const surface = (paint, bump = 2) => {
    const H = new Float32Array(N * N), a = canvas(N), ac = a.getContext('2d'), ai = ac.createImageData(N, N), nd = new Uint8Array(N * N * 4), o = { h: 0, r: 0.8, m: 0, c: [0, 0, 0] };
    const R = new Uint8Array(N * N), B = new Uint8Array(N * N);
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { o.r = 0.85; o.m = 0; paint(x, y, o); H[i] = o.h; R[i] = G.clamp(o.r, 0.02, 1) * 255; B[i] = G.clamp(o.m, 0, 1) * 255; ai.data[i * 4] = o.c[0]; ai.data[i * 4 + 1] = o.c[1]; ai.data[i * 4 + 2] = o.c[2]; ai.data[i * 4 + 3] = 255; }
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
      const dx = (at(H, x - 1, y) - at(H, x + 1, y)) * bump, dy = (at(H, x, y + 1) - at(H, x, y - 1)) * bump, l = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const j = ((M - y) * N + x) * 4; nd[j] = (dx * l * 0.5 + 0.5) * 255; nd[j + 1] = (dy * l * 0.5 + 0.5) * 255; nd[j + 2] = R[i]; nd[j + 3] = B[i];
    }
    ac.putImageData(ai, 0, 0);
    return { map: tex(a, true), nr: data(nd, N) };
  };
  const mix3 = (o, a, b, t) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; };
  const mul = (o, k) => { o[0] *= k; o[1] *= k; o[2] *= k; };

  const DEF = {
    asphalt: () => surface((x, y, o) => {
      const g = at(F.fine, x, y), s = at(F.grain, x, y), l = at(F.low, x, y), m = at(F.mid, x + 90, y);
      const crack = Math.pow(1 - Math.abs(2 * at(F.mid, x + 40, y + 11) - 1), 26) * ss(0.45, 0.62, at(F.low, x + 200, y));
      const e = at(F.cell, x, y), id = at(F.cellId, x, y), stone = ss(0.06, 0.4, e), pale = id > 0.86 ? 1.34 : id < 0.12 ? 0.78 : 1; // stones set in tar
      const v = (66 + (id - 0.5) * 16 + (s - 0.5) * 20 + (g - 0.5) * 16 + (l - 0.5) * 30 + (m - 0.5) * 14) * (0.88 + 0.15 * stone) * (1 + (pale - 1) * stone * 0.6); o.c[0] = v * 1.02; o.c[1] = v; o.c[2] = v * 0.97;
      mul(o.c, 1 - crack * 0.45); o.h = stone * 0.7 + s * 0.4 + g * 0.5 - crack * 2; o.r = 0.9 - stone * 0.14 - (l - 0.5) * 0.25;
    }, 0.8),
    pave: () => surface((x, y, o) => {
      const c = 128, tx = x % c, ty = y % c, e = Math.min(tx, ty, c - 1 - tx, c - 1 - ty), id = ((x >> 7) * 7 + (y >> 7) * 13) % 11, g = at(F.fine, x, y), s = at(F.grain, x, y), l = at(F.low, x, y);
      const j = 1 - ss(1, 4, e), v = 158 + (id - 5) * 3.4 + (g - 0.5) * 46 + (s - 0.5) * 26 + (l - 0.5) * 40; o.c[0] = v; o.c[1] = v * 0.965; o.c[2] = v * 0.9; mul(o.c, 1 - j * 0.55); o.h = (1 - j) * 4 + g * 1.2 + s * 0.5; o.r = 0.82;
    }, 0.8),
    concrete: () => surface((x, y, o) => {
      const g = at(F.fine, x, y), s = at(F.grain, x, y), l = at(F.low, x, y), m = at(F.mid, x + 77, y + 31), st = at(F.streak, x, y);
      const sy = y % 256, sx = x % 256, seam = 1 - ss(0.6, 2.4, Math.min(sy, 256 - sy)), seam2 = 1 - ss(0.6, 2, Math.min(sx, 256 - sx));
      let hole = 0; const hx = (x % 128) - 64, hy = (y % 128) - 64, hd = Math.hypot(hx, hy); hole = (((x >> 7) + (y >> 7)) & 1) ? 1 - ss(2, 3.4, hd) : 0;
      const pit = ss(0.8, 0.86, at(F.fine, x + 9, y)) * 0.7, v = 168 + (l - 0.5) * 54 + (m - 0.5) * 26 + (g - 0.5) * 16 + (s - 0.5) * 9 - st * 26;
      o.c[0] = v; o.c[1] = v * 0.975; o.c[2] = v * 0.93; const d = Math.max(seam * 0.45, seam2 * 0.3, hole * 0.6, pit * 0.3); mul(o.c, 1 - d); o.h = m * 1.6 + g * 0.6 + s * 0.2 - d * 2.6; o.r = 0.86 - (m - 0.5) * 0.2;
      const hair = Math.pow(1 - Math.abs(2 * at(F.mid, x + 140, y + 71) - 1), 60) * ss(0.5, 0.6, at(F.low, x + 90, y + 40)), air = at(F.cellId, x + 5, y) > 0.93 ? 1 - ss(0.05, 0.4, 1 - at(F.cell, x + 5, y)) : 0, damp = ss(0.56, 0.7, at(F.low, x + 33, y + 120) * 0.7 + at(F.fine, x, y) * 0.3);
      mul(o.c, 1 - hair * 0.45 - air * 0.3); mix3(o.c, o.c, [o.c[0] * 0.78, o.c[1] * 0.76, o.c[2] * 0.7], damp); o.h -= hair * 3 + air * 3; o.r -= damp * 0.12;
    }, 1.1),
    plaster: () => surface((x, y, o) => {
      const g = at(F.fine, x, y), s = at(F.grain, x, y), l = at(F.low, x + 150, y + 60), m = at(F.mid, x, y), st = at(F.streak, x + 60, y);
      const peel = ss(0.665, 0.69, l * 0.62 + m * 0.38), rim = ss(0.64, 0.665, l * 0.62 + m * 0.38) - peel;
      const crack = Math.pow(1 - Math.abs(2 * at(F.mid, x + 40, y + 200) - 1), 40) * ss(0.45, 0.6, at(F.low, x, y + 100));
      const v = 226 + (m - 0.5) * 26 + (g - 0.5) * 16 - st * 22; o.c[0] = v; o.c[1] = v * 0.99; o.c[2] = v * 0.965; mix3(o.c, o.c, [148 + g * 40, 122 + g * 34, 98 + g * 26], peel); mul(o.c, 1 - crack * 0.26 + rim * 0.06);
      o.h = m * 1.4 + g * 1.3 + s * 0.3 - peel * 5 + (peel ? g * 3 : 0) - crack * 3; o.r = 0.9;
    }, 0.9),
    plasterIn: () => surface((x, y, o) => {
      const g = at(F.fine, x, y), l = at(F.low, x, y), m = at(F.mid, x, y + 50), scuff = ss(0.62, 0.78, m) * 0.06, v = 218 + (l - 0.5) * 30 + (g - 0.5) * 10; o.c[0] = v; o.c[1] = v * 0.995; o.c[2] = v * 0.96; mul(o.c, 1 - scuff); o.h = m * 0.8 + g * 0.6; o.r = 0.88;
    }, 0.7),
    brick: () => surface((x, y, o) => {
      const bh = 32, row = (y / bh) | 0, bw = 85.333, xx = (x + (row & 1 ? bw / 2 : 0)) % N, col = (xx / bw) | 0, bx = xx - col * bw, by = y - row * bh, g = at(F.fine, x, y), s = at(F.grain, x, y), l = at(F.low, x, y);
      const w = (at(F.mid, x * 2, y * 2) - 0.5) * 4, e = Math.min(bx, by, bw - bx, bh - by) + w, j = 1 - ss(1.5, 4.5, e), id = ((row * 37 + col * 101) * 7919) % 97 / 97;
      o.c[0] = 142 + id * 42 + (g - 0.5) * 50; o.c[1] = 78 + id * 26 + (g - 0.5) * 36; o.c[2] = 60 + id * 18 + (g - 0.5) * 30; if (id > 0.86) mul(o.c, 0.66); mix3(o.c, o.c, [166 + s * 26, 158 + s * 24, 144 + s * 22], j); mul(o.c, 0.86 + l * 0.26); o.h = (1 - j) * 5 + g * 1.6 + s * 0.6; o.r = 0.88;
    }, 0.9),
    corr: () => surface((x, y, o) => {
      const p = (x % 32) / 32, w = Math.sin(p * Math.PI * 2) * 0.5 + 0.5, g = at(F.fine, x, y), l = at(F.low, x, y), st = at(F.streak, x, y), rust = ss(0.6, 0.76, st * 0.6 + l * 0.5), seam = 1 - ss(1, 3, Math.min(y % 256, 256 - (y % 256)));
      const v = 196 + (l - 0.5) * 26 + (g - 0.5) * 12; o.c[0] = v; o.c[1] = v * 1.0; o.c[2] = v * 0.99; mix3(o.c, o.c, [140, 82, 48], rust * 0.75); mul(o.c, 1 - seam * 0.4); let bolt = 0; if (y % 128 < 10 && x % 64 > 26 && x % 64 < 36) bolt = 1 - ss(2.5, 4.5, Math.hypot((x % 64) - 31, (y % 128) - 5)); mul(o.c, 1 - bolt * 0.35); o.h = w * 9 + g * 0.4 + rust * 0.8 + bolt * 3 - seam * 2; const sp = at(F.cellId, x >> 1, y >> 1); mul(o.c, 1 + (sp - 0.5) * 0.1 * (1 - rust)); o.r = 0.42 + rust * 0.48 + (g - 0.5) * 0.2 + (sp - 0.5) * 0.12; o.m = (1 - rust) * 0.55; // zinc crystals
    }, 0.75),
    contain: () => surface((x, y, o) => {
      const p = (x % 64) / 64, w = p < 0.14 ? p / 0.14 : p < 0.5 ? 1 : p < 0.64 ? 1 - (p - 0.5) / 0.14 : 0, g = at(F.fine, x, y), s = at(F.grain, x, y), l = at(F.low, x, y), st = at(F.streak, x + 31, y), m = at(F.mid, x, y);
      const rust = ss(0.63, 0.72, st * 0.45 + m * 0.35 + l * 0.3), scr = ss(0.78, 0.84, at(F.mid, x * 4, y)) * 0.25, v = 222 + (l - 0.5) * 40 + (g - 0.5) * 16 - st * 26; o.c[0] = v; o.c[1] = v; o.c[2] = v; mix3(o.c, o.c, [118 + s * 40, 66 + s * 24, 38 + s * 14], rust * 0.85); mul(o.c, 1 - scr); o.h = w * 12 + g * 0.6 + rust * 1.5; o.r = 0.5 + rust * 0.4 + (m - 0.5) * 0.18; const cut = at(F.scratch, x, y) * ss(0.4, 0.62, m); mix3(o.c, o.c, [178, 174, 168], cut * 0.8); o.m = cut * 0.85; o.r -= cut * 0.12;
    }, 0.8),
    wood: () => surface((x, y, o) => {
      const pw = 64, id = (x / pw) | 0, px = x % pw, off = id * 131, e = Math.min(px, pw - px), j = 1 - ss(0.8, 3, e), gr = at(F.grainV, x * 2 + off, y + off), g2 = at(F.grainV, x + off * 3, y), s = at(F.grain, x, y);
      const tone = ((id * 47) % 13) / 13, v = 0.72 + tone * 0.24 + (gr - 0.5) * 0.5 + (g2 - 0.5) * 0.3 + (s - 0.5) * 0.08; o.c[0] = 196 * v; o.c[1] = 158 * v; o.c[2] = 110 * v; mul(o.c, 1 - j * 0.6); o.h = gr * 2.4 + (1 - j) * 4; o.r = 0.8 - (gr - 0.5) * 0.16;
      const ky = (id * 173 + 60) & M, kx = 20 + (id * 29) % 26, kd = Math.hypot((px - kx) * 1.5, (((y - ky + 256) & M) - 256) * 0.7), knot = 1 - ss(3, 8, kd), ringK = ss(14, 8, kd) * (0.5 + 0.5 * Math.sin(kd * 1.9)); mul(o.c, 1 - knot * 0.5 - ringK * 0.16);
      const nail = 1 - ss(1.6, 2.6, Math.hypot(Math.min(Math.abs(px - 14), Math.abs(px - 50)), ((y + 12) & 255) - 12)); if (nail > 0) { mix3(o.c, o.c, [92, 84, 78], nail); o.m = nail * 0.7; o.h -= nail * 2; o.r = 0.55; }
    }, 0.8),
    metal: () => surface((x, y, o) => {
      const g = at(F.fine, x, y), s = at(F.grain, x, y), l = at(F.low, x, y), m = at(F.mid, x + 20, y), chip = ss(0.7, 0.735, m * 0.6 + g * 0.42), v = 226 + (l - 0.5) * 34 + (g - 0.5) * 12; o.c[0] = o.c[1] = o.c[2] = v; mix3(o.c, o.c, [112 + s * 50, 84 + s * 34, 66 + s * 24], chip * 0.8); o.h = g * 0.5 + s * 0.2 - chip * 1.6; o.r = 0.44 + (m - 0.5) * 0.25 + chip * 0.35;
      const core = ss(0.735, 0.775, m * 0.6 + g * 0.42), cut = Math.max(core, 0.7 * at(F.scratch, x, y) * ss(0.45, 0.65, l + (g - 0.5) * 0.3)); mix3(o.c, o.c, [186, 182, 176], cut * 0.85); o.m = cut * 0.92; o.r = o.r * (1 - cut) + 0.36 * cut; // worn down to the steel
    }, 0.9),
    grate: () => surface((x, y, o) => {
      const q = 32, cx = (x % q) - 16, cy = (y % q) - 16, f = (((x / q) | 0) + ((y / q) | 0)) & 1, a = f ? cx + cy : cx - cy, b = f ? cx - cy : cx + cy, d = Math.hypot(a / 3.6, b / 15), bump = 1 - ss(0.75, 1.05, d), g = at(F.fine, x, y), l = at(F.low, x, y), v = 138 + (l - 0.5) * 50 + (g - 0.5) * 26 + bump * 34; o.c[0] = v; o.c[1] = v; o.c[2] = v * 1.01; o.h = bump * 5 + g * 0.6; const dirty = ss(0.5, 0.75, l * 0.6 + g * 0.4); o.m = 0.85 - dirty * 0.6; o.r = 0.46 + (g - 0.5) * 0.3 - bump * 0.12 + dirty * 0.3;
    }, 0.8),
    floor: () => surface((x, y, o) => {
      const c = 64, id = (((x / c) | 0) + ((y / c) | 0)) & 1, tx = x % c, ty = y % c, j = 1 - ss(0.5, 1.8, Math.min(tx, ty, c - tx, c - ty)), g = at(F.fine, x, y), l = at(F.low, x, y), m = at(F.mid, x, y), v = (id ? 196 : 148) + (l - 0.5) * 46 + (g - 0.5) * 18 - ss(0.58, 0.7, m) * 26; o.c[0] = v; o.c[1] = v * 0.98; o.c[2] = v * 0.93; mul(o.c, 1 - j * 0.45); o.h = (1 - j) * 1.6 + g * 0.3; o.r = 0.44 + ss(0.45, 0.65, m) * 0.36;
    }, 0.8),
    roof: () => surface((x, y, o) => {
      const s = at(F.grain, x, y), g = at(F.fine, x, y), l = at(F.low, x, y), seam = 1 - ss(1, 4, Math.min(x % 256, 256 - (x % 256))), v = 118 + (s - 0.5) * 60 + (l - 0.5) * 34; o.c[0] = v; o.c[1] = v * 0.98; o.c[2] = v * 0.95; mul(o.c, 1 - seam * 0.3); o.h = s * 1.6 + g + seam * 2; o.r = 0.92;
    }, 0.9),
    fabric: () => surface((x, y, o) => {
      const a = Math.sin(x * Math.PI / 4), b = Math.sin(y * Math.PI / 4), w = (((x >> 2) + (y >> 2)) & 1 ? a * a : b * b), g = at(F.fine, x, y), l = at(F.low, x, y), v = 206 + (w - 0.5) * 44 + (g - 0.5) * 34 + (l - 0.5) * 44; o.c[0] = v; o.c[1] = v * 0.985; o.c[2] = v * 0.95; o.h = w * 1.6 + g * 1.4; o.r = 0.96;
    }, 0.8),
    dirt: () => surface((x, y, o) => { // trodden earth with gravel and old wheel ruts
      const g = at(F.fine, x, y), s = at(F.grain, x, y), l = at(F.low, x, y), m = at(F.mid, x + 60, y + 20), stone = ss(0.7, 0.8, at(F.fine, x * 2 + 31, y * 2)) * ss(0.42, 0.6, m), rut = ss(0.62, 0.8, at(F.streak, y, x) + l * 0.25);
      const v = 0.72 + (l - 0.5) * 0.5 + (g - 0.5) * 0.36 + (s - 0.5) * 0.3; o.c[0] = 122 * v; o.c[1] = 106 * v; o.c[2] = 84 * v; mix3(o.c, o.c, [138 + s * 40, 132 + s * 38, 122 + s * 36], stone * 0.8); mul(o.c, 1 - rut * 0.22); o.h = m * 5 + g * 2.4 + s * 0.8 + stone * 4 - rut * 2.5; o.r = 0.93 - stone * 0.15;
    }, 0.8),
    tile: () => surface((x, y, o) => { // a worn checked floor, two tiles across
      const c = 128, tx = x % c, ty = y % c, id = ((x >> 7) + (y >> 7)) & 1, one = (((x >> 7) * 5 + (y >> 7) * 11) % 7) / 7, j = 1 - ss(1, 3.4, Math.min(tx, ty, c - 1 - tx, c - 1 - ty)), g = at(F.fine, x, y), l = at(F.low, x, y), m = at(F.mid, x, y), dirt = ss(0.5, 0.75, m * 0.6 + l * 0.45), v = (id ? 214 : 92) + one * 12 + (l - 0.5) * 30 + (g - 0.5) * 10;
      const crack = Math.pow(1 - Math.abs(2 * at(F.mid, x + 40, y + 11) - 1), 40) * ss(0.5, 0.66, at(F.low, x + 200, y)); o.c[0] = v; o.c[1] = v * 0.985; o.c[2] = v * 0.95; mix3(o.c, o.c, [96, 84, 66], dirt * 0.42 + j * 0.5); mul(o.c, 1 - crack * 0.5); o.h = (1 - j) * 2.6 + g * 0.3 - crack * 2; o.r = 0.26 + dirt * 0.42 + j * 0.3 + (g - 0.5) * 0.08;
    }, 0.8),
    camoA: () => camo([[96, 98, 74], [122, 116, 84], [66, 72, 54], [48, 50, 42]]),
    camoB: () => camo([[122, 98, 72], [146, 120, 90], [92, 66, 50], [58, 46, 40]]),
    gun: () => surface((x, y, o) => { const g = at(F.fine, x, y), s = at(F.grain, x, y), m = at(F.mid, x, y), v = 232 + (s - 0.5) * 24 + (m - 0.5) * 22; o.c[0] = o.c[1] = o.c[2] = v; o.h = s * 0.8 + g * 0.3; o.r = 0.72 + (g - 0.5) * 0.3 + (m - 0.5) * 0.3; }, 0.6),
    facade: () => surface((x, y, o) => {
      const cx = x % 128, cy = y % 128, win = cx > 34 && cx < 94 && cy > 30 && cy < 100, fr = !win && cx > 29 && cx < 99 && cy > 25 && cy < 105, g = at(F.fine, x, y), l = at(F.low, x, y), st = at(F.streak, x, y), id = ((x >> 7) * 5 + (y >> 7) * 3) % 7, v = 214 + (l - 0.5) * 44 + (g - 0.5) * 18 - st * 36; o.c[0] = v; o.c[1] = v * 0.98; o.c[2] = v * 0.94; o.r = 0.9; o.h = 4;
      if (fr) mul(o.c, 0.8); if (win) { const k = 30 + id * 7 + (cy - 30) * 0.4; o.c[0] = k; o.c[1] = k * 1.1; o.c[2] = k * 1.25; if (id === 3 && cy > 60) { o.c[0] = 150; o.c[1] = 140; o.c[2] = 120; } if (Math.abs(cx - 64) < 2) { o.c[0] = o.c[1] = o.c[2] = 110; } o.r = 0.18; o.h = 0; }
    }, 0.6),
  };
  const camo = (p) => surface((x, y, o) => {
    const a = at(F.camo1, x, y), b = at(F.camo1, x + 170, y + 90), c = at(F.camo2, x, y), w = ((x & 3) < 2 ? 1 : 0) ^ ((y & 3) < 2 ? 1 : 0), g = at(F.fine, x, y);
    const k = a > 0.56 ? p[1] : b > 0.57 ? p[2] : c > 0.62 ? p[3] : p[0], v = 0.92 + w * 0.08 + (g - 0.5) * 0.24; o.c[0] = k[0] * v; o.c[1] = k[1] * v; o.c[2] = k[2] * v; o.h = w * 1.2 + at(F.mid, x, y) * 5; o.r = 0.95;
  }, 0.7);

  /* ---- painted atlas of signs and decals ---- */
  const FONT = '"Barlow Condensed","Arial Narrow",Impact,sans-serif';
  const signAtlas = () => {
    const c = canvas(G.SIGN_SIZE), g = c.getContext('2d'), R = G.rng(5), r = G.signRects;
    const on = (k, f) => { const q = r[k]; g.save(); g.beginPath(); g.rect(q.x, q.y, q.w, q.h); g.clip(); g.translate(q.x, q.y); f(q.w, q.h); g.restore(); };
    const text = (s, x, y, px, col = '#fff', wt = 800, al = 'center', sp = 2, maxW = 0) => { g.font = `${wt} ${px}px ${FONT}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillStyle = col; try { g.letterSpacing = sp + 'px'; } catch (e) { /* optional */ } g.fillText(s, x, y, maxW || undefined); };
    const wear = (w, h, n, s = 7) => { g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { g.globalAlpha = R() * 0.8; g.beginPath(); g.ellipse(R() * w, R() * h, R() * s, R() * s * 0.6, R() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
    on('customs', (w, h) => { text('SALTLINE CUSTOMS HOUSE', w / 2, h / 2 + 4, 108, '#fff', 800, 'center', 2, w - 30); wear(w, h, 160, 5); });
    on('depot', (w, h) => { text('FREIGHT DEPOT  04', w / 2, h / 2 + 4, 124, '#fff', 800, 'center', 2, w - 30); wear(w, h, 160, 5); });
    for (const [k, s] of [['norvik', 'NORVIK'], ['halcyon', 'HALCYON'], ['ortus', 'ORTUS LINE'], ['blueport', 'BLUEPORT']]) on(k, (w, h) => { text(s, w / 2 + 44, h / 2 + 5, 112, '#fff', 800, 'center', 4, w - 110); g.strokeStyle = '#fff'; g.lineWidth = 10; g.beginPath(); g.moveTo(14, h - 30); g.lineTo(48, 26); g.lineTo(82, h - 30); g.stroke(); wear(w, h, 130, 6); });
    on('hazard', (w, h) => { g.fillStyle = '#d9a514'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b1b1b'; for (let x = -64; x < w; x += 64) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 32, h); g.lineTo(x + 96, 0); g.lineTo(x + 64, 0); g.fill(); } wear(w, h, 160, 9); });
    on('line', (w, h) => { g.fillStyle = 'rgba(226,222,208,.8)'; g.fillRect(0, 0, w, h); wear(w, h, 160, 9); });
    on('crosswalk', (w, h) => { g.fillStyle = 'rgba(226,222,208,.8)'; for (let x = 0; x < w; x += 73) g.fillRect(x, 0, 42, h); wear(w, h, 520, 12); });
    on('arrow', (w, h) => { g.fillStyle = 'rgba(226,222,208,.85)'; g.beginPath(); g.moveTo(64, 8); g.lineTo(118, 96); g.lineTo(80, 96); g.lineTo(80, 250); g.lineTo(48, 250); g.lineTo(48, 96); g.lineTo(10, 96); g.fill(); wear(w, h, 140, 9); });
    const blot = (w, h, col, n, a) => { for (let i = 0; i < n; i++) { const an = R() * 6.28, d = R() * R() * w * 0.3, x = w / 2 + Math.cos(an) * d, y = h / 2 + Math.sin(an) * d, s = w * (0.05 + R() * 0.17), gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(0, 0, w, h); } };
    on('oil', (w, h) => blot(w, h, '12,11,10', 26, 0.32)); on('oil2', (w, h) => blot(w, h, '34,26,18', 22, 0.26));
    for (const [k, s] of [['bay1', '01'], ['bay2', '02'], ['bay3', '03']]) on(k, (w, h) => { text(s, w / 2, h / 2 + 10, 240, '#fff', 800, 'center', 0); wear(w, h, 120, 7); });
    for (const k of ['A', 'B', 'C']) on('zone' + k, (w, h) => { g.strokeStyle = 'rgba(232,226,205,.75)'; g.lineWidth = 12; g.strokeRect(14, 14, w - 28, h - 28); text(k, w / 2, h / 2 + 10, 190, 'rgba(232,226,205,.75)', 800, 'center', 0); wear(w, h, 340, 9); });
    const plate = (w, h, bg, fg) => { g.fillStyle = bg; g.fillRect(4, 4, w - 8, h - 8); g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(12, 12, w - 24, h - 24); };
    on('danger', (w, h) => { plate(w, h, '#e6e2d6', '#a32318'); g.fillStyle = '#a32318'; g.fillRect(12, 12, w - 24, 56); text('DANGER', w / 2, 43, 48, '#fff'); text('HIGH', w / 2, 98, 42, '#222'); text('PRESSURE', w / 2, 142, 42, '#222'); wear(w, h, 60, 4); });
    on('nosmoke', (w, h) => { plate(w, h, '#e6e2d6', '#a32318'); g.strokeStyle = '#a32318'; g.lineWidth = 13; g.beginPath(); g.arc(w / 2, h / 2, 60, 0, 7); g.stroke(); g.fillStyle = '#222'; g.fillRect(56, 90, 80, 13); g.beginPath(); g.moveTo(54, 54); g.lineTo(138, 138); g.stroke(); wear(w, h, 50, 4); });
    on('warning', (w, h) => { g.fillStyle = '#d9a514'; g.beginPath(); g.moveTo(w / 2, 8); g.lineTo(w - 6, h - 16); g.lineTo(6, h - 16); g.fill(); g.strokeStyle = '#1b1b1b'; g.lineWidth = 9; g.beginPath(); g.moveTo(w / 2, 28); g.lineTo(w - 24, h - 27); g.lineTo(24, h - 27); g.closePath(); g.stroke(); text('!', w / 2, 118, 110, '#1b1b1b'); wear(w, h, 50, 4); });
    on('fuel', (w, h) => { text('ANCHOR FUEL', w / 2, h / 2 + 5, 108, '#fff', 800, 'center', 2, w - 24); }); on('garage', (w, h) => { g.fillStyle = '#263238'; g.fillRect(0, 0, w, h); text('MOTOR REPAIR', w / 2, h / 2 + 5, 92, '#e8d9a8', 800, 'center', 2, w - 30); wear(w, h, 120, 6); });
    on('keep', (w, h) => { g.fillStyle = '#263238'; g.fillRect(0, 0, w, h); text('PIER 9 · AUTHORISED TRAFFIC ONLY', w / 2, h / 2 + 4, 42, '#e8e2cf', 700, 'center', 1, w - 24); wear(w, h, 90, 5); });
    on('slow', (w, h) => { g.fillStyle = '#e6e2d6'; g.fillRect(4, 4, w - 8, h - 8); g.fillStyle = '#b8431f'; g.fillRect(4, 4, w - 8, 62); text('CHECKPOINT', w / 2, 38, 46, '#fff'); text('STOP', w / 2, 128, 92, '#222'); wear(w, h, 90, 5); });
    const post = (k, a, b, s1, s2, f) => on(k, (w, h) => { g.fillStyle = a; g.fillRect(4, 4, w - 8, h - 8); g.fillStyle = b; f(w, h); text(s1, w / 2, h - 66, 42, b, 800, 'center', 1, w - 24); text(s2, w / 2, h - 32, 22, b, 600, 'center', 1, w - 30); wear(w, h, 90, 5); });
    post('poster1', '#1f3f4e', '#e8d9a8', 'SAFE HANDS', 'SAFE HARBOUR', (w) => { g.beginPath(); g.arc(w / 2, 96, 62, 0, 7); g.fill(); g.fillStyle = '#1f3f4e'; g.fillRect(w / 2 - 8, 46, 16, 100); g.fillRect(w / 2 - 34, 62, 68, 12); g.beginPath(); g.arc(w / 2, 110, 38, 0.2, 2.9); g.lineWidth = 12; g.strokeStyle = '#1f3f4e'; g.stroke(); });
    post('poster2', '#b8431f', '#f0e4c4', 'LIFT SMART', 'BEND YOUR KNEES', (w) => { g.fillRect(40, 96, 112, 74); g.beginPath(); g.moveTo(w / 2, 20); g.lineTo(w / 2 + 44, 74); g.lineTo(w / 2 - 44, 74); g.fill(); });
    post('poster3', '#d8c79a', '#2a3b33', 'MERIDIAN', 'COASTAL RAIL', (w) => { for (let i = 0; i < 6; i++) g.fillRect(20, 30 + i * 26, w - 40, 8 + i * 2); g.beginPath(); g.arc(w / 2, 80, 34, 0, 7); g.fill(); });
    const spray = (k, s, col) => on(k, (w, h) => { g.save(); g.translate(w / 2, h / 2); g.rotate(-0.05); g.shadowColor = col; g.shadowBlur = 16; text(s, 0, 0, 118, col, 900, 'center', -2); g.restore(); for (let i = 0; i < 9; i++) { g.fillStyle = col; g.fillRect(60 + R() * (w - 120), h * 0.62, 3, 20 + R() * 60); } wear(w, h, 200, 4); });
    spray('tag1', 'NO TIDE', '#2f8f9d'); spray('tag2', 'HOLD FAST', '#c23b2a');
    const drip = (k, col) => on(k, (w, h) => { for (let i = 0; i < 22; i++) { const x = 14 + R() * (w - 28), l = h * (0.3 + R() * 0.68), gr = g.createLinearGradient(0, 0, 0, l); gr.addColorStop(0, `rgba(${col},${0.12 + R() * 0.22})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(x, 0, 2 + R() * 12, l); } });
    drip('leak', '46,34,24'); drip('leak2', '92,52,26');
    on('trash', (w, h) => { for (let i = 0; i < 17; i++) { g.save(); g.translate(30 + R() * (w - 60), 30 + R() * (h - 60)); g.rotate(R() * 6); g.fillStyle = R.pick(['#c9c2ae', '#a89f86', '#8a7a5c', '#6d7a80', '#d8d3c4']); g.fillRect(0, 0, 8 + R() * 22, 6 + R() * 15); g.restore(); } });
    on('crackd', (w, h) => { g.strokeStyle = 'rgba(14,13,12,.75)'; const br = (x, y, a, l, lw) => { if (l < 6) return; for (let i = 0; i < l; i += 9) { a += (R() - 0.5) * 0.9; const nx = x + Math.cos(a) * 9, ny = y + Math.sin(a) * 9; g.lineWidth = lw * (1 - i / l) + 0.4; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; if (R() < 0.14) br(x, y, a + (R() < 0.5 ? 0.9 : -0.9), l - i - 20, lw * 0.6); } }; for (let i = 0; i < 4; i++) br(w / 2, h / 2, i * 1.7 + R(), 110, 2.6); });
    /* The Last Stop. The ones listed in G.GLOW_SIGNS shine when the power is on. */
    const neon = (k, s, col, px, core = '#fff', bg) => on(k, (w, h) => { if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.shadowColor = col; g.shadowBlur = px * 0.16; for (let i = 0; i < 2; i++) text(s, w / 2, h / 2 + px * 0.04, px, col, 700, 'center', px * 0.05, w - px * 0.5); g.shadowBlur = 0; g.lineWidth = px * 0.035; g.strokeStyle = core; g.strokeText(s, w / 2, h / 2 + px * 0.04, w - px * 0.5); });
    neon('lsdiner', 'THE LAST STOP', '#ff3f68', 132, '#ffd0d8'); neon('lsmotel', 'STARLITE MOTEL', '#ff6fd0', 128, '#ffe0f4'); neon('lsgarage', 'DUSTY\u2019S GARAGE', '#39cdf5', 128, '#d8f6ff'); neon('lsradio', 'RADIO YARD', '#ffab35', 128, '#ffeccb');
    neon('lsopen', 'OPEN', '#ff4058', 104, '#ffd6dc'); neon('lsvac', 'VACANCY', '#6cff92', 104, '#e0ffe8'); neon('lsup', 'OVERHAUL', '#b36bff', 104, '#ecdcff', '#17121f'); neon('lsperk1', 'QUICK HANDS', '#45d4ff', 84, '#e2f8ff', '#0f2230'); neon('lsperk2', 'IRON HEART', '#ff5a52', 84, '#ffe1df', '#2b1010');
    on('lspower', (w, h) => { plate(w, h, '#d9a514', '#1b1b1b'); text('MAIN POWER', w / 2, h / 2 + 3, 50, '#1b1b1b', 800, 'center', 1, w - 40); wear(w, h, 60, 4); }); on('lsexit', (w, h) => { g.fillStyle = '#0d3b24'; g.fillRect(0, 0, w, h); text('EXIT', w / 2, h / 2 + 4, 96, '#8dffba'); });
    on('lsfuel', (w, h) => { text('FUEL · FOOD', w / 2, 40, 54, '#ffd58a', 800, 'center', 1, w - 16); text('REST', w / 2, 94, 54, '#ffd58a', 800, 'center', 1, w - 16); }); for (let i = 1; i < 4; i++) on('lsno' + i, (w, h) => { g.fillStyle = '#c9a44a'; g.fillRect(6, 6, w - 12, h - 12); text(String(i), w / 2, h / 2 + 5, 96, '#2a2118'); wear(w, h, 30, 4); });
    on('lsmenu', (w, h) => { g.fillStyle = '#151d1a'; g.fillRect(0, 0, w, h); text('TODAY', w / 2, 22, 28, '#ffcf7a', 700); [['EGGS & HASH', '3.50'], ['CHILI BOWL', '4.25'], ['PEACH PIE', '2.75'], ['BOTTOMLESS COFFEE', '1.00'], ['TRUCKER PLATE', '6.50'], ['MILKSHAKE', '2.90']].forEach(([a, b], i) => { const x = i < 3 ? 14 : w / 2 + 12, y = 52 + (i % 3) * 27; text(a, x, y, 22, '#e8e2cf', 600, 'left', 1, w / 2 - 80); text(b, x + w / 2 - 28, y, 22, '#ffcf7a', 600, 'right', 1); }); wear(w, h, 60, 4); });
    on('lsblood', (w, h) => { for (let i = 0; i < 90; i++) { const d = Math.pow(R(), 1.5), a = R() * 6.28, x = w / 2 + Math.cos(a) * d * w * 0.44, y = h / 2 + Math.sin(a) * d * h * 0.42, s = (1.1 - d) * 17 * R() + 2; g.fillStyle = `rgba(${52 + R() * 34 | 0},7,6,${0.45 + R() * 0.4})`; g.beginPath(); g.ellipse(x, y, s * 1.5, s, a, 0, 7); g.fill(); } });
    return tex(c, true, false);
  };

  const fence = () => { const c = canvas(128), g = c.getContext('2d'); g.strokeStyle = '#aab0b2'; g.lineWidth = 4; for (let i = -1; i < 3; i++) for (const s of [1, -1]) for (const o of [0, 64]) { g.beginPath(); g.moveTo(i * 128 + o, s > 0 ? 0 : 128); g.lineTo(i * 128 + o + 128, s > 0 ? 128 : 0); g.stroke(); } const t = tex(c, true); t.repeat.set(5, 5); return t; };
  const leaf = () => { const c = canvas(512, 128), g = c.getContext('2d'); g.translate(0, 64); g.strokeStyle = '#7d8f4a'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 0); g.lineTo(505, 0); g.stroke(); const R = G.rng(3); for (let x = 26; x < 500; x += 6) { const l = 60 * Math.sin(Math.min(1, (x + 30) / 220) * 1.57) * (1 - Math.pow(x / 512, 5)); for (const s of [-1, 1]) { g.strokeStyle = R.pick(['#8aa152', '#71893f', '#9db162', '#64783a']); g.lineWidth = 4.2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 24, s * l); g.stroke(); } } const t = tex(c, true, false); return t; };

  /* ---- particle and decal atlases (4x4 cells) ---- */
  const cellAtlas = (px, cells) => { const c = canvas(px * 4), g = c.getContext('2d'); cells.forEach((f, i) => { g.save(); g.translate((i % 4) * px, ((i / 4) | 0) * px); g.beginPath(); g.rect(0, 0, px, px); g.clip(); f(g, px); g.restore(); }); return tex(c, false, false); };
  const radial = (g, x, y, r, stops) => { const q = g.createRadialGradient(x, y, 0, x, y, r); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
  const particles = () => {
    const R = G.rng(21);
    const smoke = (g, s) => { for (let i = 0; i < 26; i++) { const a = R() * 6.28, d = R() * s * 0.22, r = s * (0.1 + R() * 0.16), v = 150 + R() * 105 | 0; radial(g, s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, r, [[0, `rgba(${v},${v},${v},.3)`], [1, `rgba(${v},${v},${v},0)`]]); } };
    const flame = (g, s) => { for (let i = 0; i < 20; i++) { const a = R() * 6.28, d = R() * s * 0.2; radial(g, s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, s * (0.08 + R() * 0.16), [[0, 'rgba(255,255,255,.4)'], [0.5, 'rgba(210,210,210,.18)'], [1, 'rgba(120,120,120,0)']]); } };
    const star = (n) => (g, s) => { radial(g, s / 2, s / 2, s * 0.3, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']]); g.translate(s / 2, s / 2); for (let i = 0; i < n; i++) { g.rotate(6.283 / n + (R() - 0.5) * 0.3); const l = s * (0.28 + R() * 0.2), w = s * 0.045, q = g.createLinearGradient(0, 0, l, 0); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(0, -w); g.lineTo(l, 0); g.lineTo(0, w); g.fill(); } };
    const dot = (g, s) => radial(g, s / 2, s / 2, s / 2, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.8)'], [1, 'rgba(255,255,255,0)']]);
    const streak = (g, s) => { const q = g.createLinearGradient(0, 0, s, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.85, 'rgba(255,255,255,1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; for (let i = 0; i < 5; i++) { g.globalAlpha = 0.45; g.fillRect(0, s / 2 - s * (0.03 + i * 0.03), s, s * (0.06 + i * 0.06)); } };
    const chip = (g, s) => { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28, r = s * (0.2 + R() * 0.25); g.lineTo(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r); } g.fill(); };
    const ring = (g, s) => { g.strokeStyle = '#fff'; radial(g, s / 2, s / 2, s / 2, [[0, 'rgba(255,255,255,0)'], [0.7, 'rgba(255,255,255,0)'], [0.86, 'rgba(255,255,255,.8)'], [1, 'rgba(255,255,255,0)']]); };
    const drops = (g, s) => { for (let i = 0; i < 26; i++) { const a = R() * 6.28, d = Math.pow(R(), 0.7) * s * 0.42; g.globalAlpha = 0.9 - d / s; g.fillStyle = '#fff'; g.beginPath(); g.arc(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, s * (0.015 + R() * 0.05), 0, 7); g.fill(); } };
    const feather = (g, s) => { g.strokeStyle = '#fff'; g.lineWidth = s * 0.07; g.beginPath(); g.moveTo(s * 0.1, s * 0.5); g.quadraticCurveTo(s * 0.3, s * 0.35, s * 0.5, s * 0.52); g.quadraticCurveTo(s * 0.7, s * 0.35, s * 0.9, s * 0.5); g.stroke(); };
    return cellAtlas(128, [smoke, smoke, smoke, smoke, flame, flame, star(5), star(7), dot, streak, chip, ring, drops, drops, feather, star(4)]);
  };
  const decals = () => {
    const R = G.rng(77);
    const hole = (rim, core, chips) => (g, s) => { for (let i = 0; i < chips; i++) { const a = R() * 6.28, r = s * (0.14 + R() * 0.18); g.fillStyle = `rgba(${rim},${0.3 + R() * 0.4})`; g.beginPath(); g.moveTo(s / 2, s / 2); g.lineTo(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r); g.lineTo(s / 2 + Math.cos(a + 0.5) * r * 0.9, s / 2 + Math.sin(a + 0.5) * r * 0.9); g.fill(); } radial(g, s / 2, s / 2, s * 0.24, [[0, `rgba(${core},.9)`], [1, `rgba(${core},0)`]]); g.fillStyle = 'rgba(6,6,6,1)'; g.beginPath(); g.ellipse(s / 2, s / 2, s * 0.075, s * 0.07, 0, 0, 7); g.fill(); };
    const metal = (g, s) => { radial(g, s / 2, s / 2, s * 0.24, [[0, 'rgba(210,205,195,.95)'], [0.5, 'rgba(160,155,146,.8)'], [1, 'rgba(120,110,100,0)']]); g.fillStyle = '#060606'; g.beginPath(); g.arc(s / 2, s / 2, s * 0.08, 0, 7); g.fill(); };
    const scorch = (g, s) => { for (let i = 0; i < 60; i++) { const a = R() * 6.28, d = R() * s * 0.24; radial(g, s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, s * (0.06 + R() * 0.15), [[0, 'rgba(10,9,8,.2)'], [1, 'rgba(10,9,8,0)']]); } g.translate(s / 2, s / 2); for (let i = 0; i < 34; i++) { g.rotate(R() * 6); g.fillStyle = 'rgba(10,9,8,.16)'; g.beginPath(); g.moveTo(0, -s * 0.03); g.lineTo(s * (0.3 + R() * 0.17), 0); g.lineTo(0, s * 0.03); g.fill(); } };
    const blood = (g, s) => { for (let i = 0; i < 60; i++) { const a = R() * 6.28, d = Math.pow(R(), 1.6) * s * 0.44; g.fillStyle = `rgba(${70 + R() * 40 | 0},6,5,${0.55 + R() * 0.4})`; g.beginPath(); g.ellipse(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, s * (0.012 + (1 - d / s * 2) * 0.09 * R()), s * (0.012 + (1 - d / s * 2) * 0.09 * R()), a, 0, 7); g.fill(); } };
    const glass = (g, s) => { g.strokeStyle = 'rgba(235,245,250,.8)'; for (let i = 0; i < 16; i++) { const a = R() * 6.28, l = s * (0.15 + R() * 0.33); g.lineWidth = 1.4; g.beginPath(); g.moveTo(s / 2, s / 2); g.lineTo(s / 2 + Math.cos(a) * l, s / 2 + Math.sin(a) * l); g.stroke(); } g.fillStyle = '#0a0a0a'; g.beginPath(); g.arc(s / 2, s / 2, s * 0.05, 0, 7); g.fill(); };
    const con = hole('196,188,174', '60,56,50', 12), con2 = hole('180,172,160', '54,50,46', 9), wood = hole('214,176,120', '50,34,20', 9), cloth = hole('80,72,60', '30,26,22', 4), brick = hole('206,130,100', '70,40,30', 11);
    const t = cellAtlas(128, [con, con2, con, brick, metal, metal, wood, wood, cloth, glass, blood, blood, blood, scorch, scorch, blood]); t.colorSpace = T.SRGBColorSpace; return t;
  };

  // Stones: distance from the edge of the nearest one, and a random number for each
  const cells = (n, seed) => {
    const d = new Float32Array(N * N), id = new Float32Array(N * N), r = G.rng(seed), px = new Float32Array(n * n), py = new Float32Array(n * n), v = new Float32Array(n * n), s = N / n; for (let i = 0; i < n * n; i++) { px[i] = r(); py[i] = r(); v[i] = r(); }
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const cx = (x / s) | 0, cy = (y / s) | 0, fx = x / s, fy = y / s; let a = 9, b = 9, k = 0; for (let j = -1; j < 2; j++) for (let q = -1; q < 2; q++) { const o = ((cy + j + n) % n) * n + ((cx + q + n) % n), e = Math.hypot(cx + q + px[o] - fx, cy + j + py[o] - fy); if (e < a) { b = a; a = e; k = o; } else if (e < b) b = e; } d[i] = b - a; id[i] = v[k]; }
    return [d, id];
  };
  // Thin scratches in every direction
  const scratches = (count, seed) => { const f = new Float32Array(N * N), r = G.rng(seed); for (let i = 0; i < count; i++) { let x = r() * N, y = r() * N, a = r() * 6.283; const n = 10 + r() * r() * r() * 130, k = 0.35 + r() * 0.65, turn = (r() - 0.5) * 0.012; for (let j = 0; j < n; j++) { const q = ((y & M) << 9) | (x & M); f[q] = Math.max(f[q], k * Math.sin((j / n) * 3.1416)); x += Math.cos(a); y += Math.sin(a); a += turn; } } return f; };
  // The close-up layer: fine bumps (red, green), roughness (blue) and shade (alpha), laid over every surface many times smaller
  const detail = () => { const n = 256, d = new Uint8Array(n * n * 4), h = new Float32Array(n * n), q = (x, y) => h[((y & 255) << 8) | (x & 255)]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[(y << 8) | x] = at(F.fine, x * 2, y * 2) * 1.4 + at(F.grain, x * 2, y * 2) * 0.8 - at(F.scratch, x * 2, y * 2) * 0.9; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = ((255 - y) * n + x) * 4; d[i] = G.clamp(128 + (q(x - 1, y) - q(x + 1, y)) * 150, 0, 255); d[i + 1] = G.clamp(128 + (q(x, y + 1) - q(x, y - 1)) * 150, 0, 255); d[i + 2] = G.clamp(128 + (at(F.fine, x * 2 + 80, y * 2) - 0.5) * 260, 0, 255); d[i + 3] = G.clamp(128 + (q(x, y) - 1.1) * 110, 0, 255); } return data(d, n); };

  G.buildTextures = async (progress) => {
    const defs = [['low', 4, 4, 1], ['mid', 12, 4, 2], ['fine', 48, 3, 3], ['grain', 170, 1, 4], ['camo1', 7, 2, 8], ['camo2', 14, 3, 9]];
    for (const [k, c, o, s] of defs) F[k] = field(c, o, s);
    { const a = F.fine, b = F.mid, s = new Float32Array(N * N), v = new Float32Array(N * N), rr = G.rng(12), col = new Float32Array(N); for (let i = 0; i < N; i++) col[i] = rr(); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let q = 0; for (let k = -3; k <= 3; k++) q += col[(x + k) & M]; s[y * N + x] = Math.max(0, q / 7 - 0.42) * 2.2 * at(b, x, y >> 2) * 1.4; v[y * N + x] = at(a, x * 3, (y >> 4)) * 0.55 + at(b, x * 4, y >> 2) * 0.45; } F.streak = s; F.grainV = v; }
    [F.cell, F.cellId] = cells(116, 31); F.scratch = scratches(260, 32); X.detail = detail();
    const keys = Object.keys(DEF);
    for (let i = 0; i < keys.length; i++) { X[keys[i]] = DEF[keys[i]](); if (progress) await progress(i / keys.length); }
    X.sign = signAtlas(); X.fence = fence(); X.leaf = leaf(); X.particles = particles(); X.decals = decals();
    // low-frequency noise reused by shaders for macro variation, puddles, clouds and water
    const c = canvas(256), g = c.getContext('2d'), im = g.createImageData(256, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const i = (y * 256 + x) * 4; im.data[i] = at(F.low, x * 2, y * 2) * 255; im.data[i + 1] = at(F.mid, x * 2, y * 2) * 255; im.data[i + 2] = at(F.fine, x * 2, y * 2) * 255; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); X.noise = tex(c, false);
  };
})();
