// nav.js - walkable-grid navigation: multi-level nodes, A*, path smoothing and cover queries.
(function () {
  const G = globalThis.G;
  const CELL = 0.5, STEP = 0.46, R = 0.37, H = 1.78;

  G.buildNav = (world) => {
    const B = G.BOUNDS, x0 = B.x0 + 0.5, z0 = B.z0 + 0.5, nx = Math.floor((B.x1 - B.x0 - 1) / CELL), nz = Math.floor((B.z1 - B.z0 - 1) / CELL), MOVE = G.MASK.MOVE;
    const X = [], Y = [], Z = [], cols = Array.from({ length: nx * nz }, () => null);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + (i + 0.5) * CELL, z = z0 + (j + 0.5) * CELL, tops = [world.floor], near = [];
      world.near(x, z, R, (c, lx, lz) => { if (!(c.mask & MOVE)) return; near.push(c); if (Math.abs(lx) <= c.hx && Math.abs(lz) <= c.hz && c.y1 < 6.5 && !c.thin /* a handrail */) tops.push(c.y1); });
      tops.sort((a, b) => a - b);
      let list = null;
      for (let k = 0; k < tops.length; k++) {
        const y = tops[k]; if (k + 1 < tops.length && tops[k + 1] - y <= STEP) continue; // covered by a slightly higher surface
        let ok = true; for (const c of near) if (c.y0 < y + H && c.y1 > y + STEP) { ok = false; break; }
        if (ok) { (list = list || []).push(X.length); X.push(x); Y.push(y); Z.push(z); }
      }
      cols[j * nx + i] = list;
    }
    const n = X.length, DX = [1, 1, 0, -1, -1, -1, 0, 1], DZ = [0, 1, 1, 1, 0, -1, -1, -1], links = new Int32Array(n * 8).fill(-1);
    const col = (i, j) => (i < 0 || j < 0 || i >= nx || j >= nz ? null : cols[j * nx + i]);
    const ci = (x) => Math.floor((x - x0) / CELL), cj = (z) => Math.floor((z - z0) / CELL);
    const step = (a, i, j) => { const l = col(i, j); if (l) for (const b of l) if (Math.abs(Y[b] - Y[a]) <= STEP) return b; return -1; };
    for (let a = 0; a < n; a++) { const i = ci(X[a]), j = cj(Z[a]); for (let d = 0; d < 8; d += 2) links[a * 8 + d] = step(a, i + DX[d], j + DZ[d]); }
    for (let a = 0; a < n; a++) { const i = ci(X[a]), j = cj(Z[a]); for (let d = 1; d < 8; d += 2) { const p = links[a * 8 + d - 1], q = links[a * 8 + ((d + 1) & 7)]; if (p >= 0 && q >= 0) links[a * 8 + d] = step(a, i + DX[d], j + DZ[d]); } }
    // keep only the region connected to the street; drop isolated container roofs etc.
    const S = world.start || { x: -38, z: 3 }, reach = new Uint8Array(n); { let s = -1, bd = 1e9; for (let a = 0; a < n; a++) { const d = Math.hypot(X[a] - S.x, Z[a] - S.z) + Math.abs(Y[a]) * 5; if (d < bd) { bd = d; s = a; } } const st = [s]; reach[s] = 1; while (st.length) { const a = st.pop(); for (let d = 0; d < 8; d++) { const b = links[a * 8 + d]; if (b >= 0 && !reach[b]) { reach[b] = 1; st.push(b); } } } }
    // one-way drops off ledges
    const drops = new Map(); let nd = 0;
    for (let a = 0; a < n; a++) if (reach[a] && Y[a] > 1) { const i = ci(X[a]), j = cj(Z[a]); for (let d = 0; d < 8; d += 2) { if (links[a * 8 + d] >= 0) continue; for (let s = 2; s <= 3; s++) { const l = col(i + DX[d] * s, j + DZ[d] * s); if (!l) continue; let hit = -1; for (const b of l) if (reach[b] && Y[a] - Y[b] > STEP && Y[a] - Y[b] < 4.3) hit = b; if (hit < 0) continue; let clear = world.ground(X[hit], Z[hit], 0.2, Y[a] + 0.2) <= Y[hit] + STEP; /* not through a roof */ for (let t = 0.25; t <= s * CELL + 0.01; t += 0.2) if (!world.fits(X[a] + DX[d] * t, Y[a], Z[a] + DZ[d] * t, 0.3, H, 0.3)) { clear = false; break; } if (clear) { if (!drops.has(a)) drops.set(a, []); drops.get(a).push(hit); nd++; } break; } } }
    // wall proximity penalty and cover directions (bit d: low cover towards direction d; bit d+8: high cover)
    const pen = new Float32Array(n), cover = new Uint16Array(n), coverList = [];
    for (let a = 0; a < n; a++) {
      if (!reach[a]) continue; let miss = 0; for (let d = 0; d < 8; d++) if (links[a * 8 + d] < 0) miss++; pen[a] = miss ? 0.35 + miss * 0.06 : 0;
      if (!miss) continue;
      for (let d = 0; d < 8; d++) { const l = Math.hypot(DX[d], DZ[d]), ux = DX[d] / l, uz = DZ[d] / l; if (!world.clear(X[a], Y[a] + 0.75, Z[a], X[a] + ux * 1.15, Y[a] + 0.75, Z[a] + uz * 1.15)) { cover[a] |= 1 << d; if (!world.clear(X[a], Y[a] + 1.5, Z[a], X[a] + ux * 1.15, Y[a] + 1.5, Z[a] + uz * 1.15)) cover[a] |= 256 << d; } }
      if (cover[a] & 255) coverList.push(a);
    }

    // Places in a closed doorway. A map with doors sets these to 1 while the door is shut (see arena.js); everywhere else they stay 0.
    const shut = new Uint8Array(n);
    const inBox = (x, z, hx, hz, y0, y1) => { const l = []; for (let a = 0; a < n; a++) if (Math.abs(X[a] - x) <= hx && Math.abs(Z[a] - z) <= hz && Y[a] > y0 - 0.5 && Y[a] < y1) l.push(a); return l; };

    /* ---- queries ---- */
    const nearest = (x, y, z, rad = 6) => {
      const i = ci(x), j = cj(z); let best = -1, bd = 1e9;
      for (let r = 0; r <= rad; r++) { for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; const l = col(i + di, j + dj); if (l) for (const a of l) { if (!reach[a]) continue; const dy = Y[a] - y, d = (X[a] - x) ** 2 + (Z[a] - z) ** 2 + dy * dy * (dy > 0.6 ? 12 : 3); if (d < bd) { bd = d; best = a; } } } if (best >= 0 && r > 0 && bd < 2) break; }
      return best;
    };
    const gs = new Float32Array(n), from = new Int32Array(n), open = new Int32Array(n), closed = new Int32Array(n); let tick = 0;
    let heap = [], hf = [];
    const push = (v, f) => { let i = heap.length; heap.push(v); hf.push(f); while (i) { const p = (i - 1) >> 1; if (hf[p] <= f) break; heap[i] = heap[p]; hf[i] = hf[p]; i = p; } heap[i] = v; hf[i] = f; };
    const pop = () => { const r = heap[0], v = heap.pop(), f = hf.pop(), m = heap.length; if (m) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= m) break; if (c + 1 < m && hf[c + 1] < hf[c]) c++; if (hf[c] >= f) break; heap[i] = heap[c]; hf[i] = hf[c]; i = c; } heap[i] = v; hf[i] = f; } return r; };
    // bias: per-agent route preference so squads spread over the lanes
    const find = (a, b, bias = 0) => {
      if (a < 0 || b < 0) return null; tick++; heap.length = hf.length = 0; const hx = X[b], hy = Y[b], hz = Z[b], h = (q) => Math.hypot(X[q] - hx, (Y[q] - hy) * 1.3, Z[q] - hz);
      gs[a] = 0; from[a] = -1; open[a] = tick; push(a, h(a)); let it = 0;
      while (heap.length && it++ < 26000) {
        const c = pop(); if (c === b) { const p = []; for (let q = b; q >= 0; q = from[q]) p.push(q); return p.reverse(); }
        if (closed[c] === tick) continue; closed[c] = tick;
        const relax = (q, w) => { if (q < 0 || shut[q] || closed[q] === tick) return; const g = gs[c] + w; if (open[q] !== tick || g < gs[q]) { gs[q] = g; from[q] = c; open[q] = tick; push(q, g + h(q)); } };
        for (let d = 0; d < 8; d++) { const q = links[c * 8 + d]; if (q < 0) continue; let w = (d & 1 ? 0.7071 : 0.5) * (1 + pen[q]); if (bias) { const k = Math.sin(X[q] * 0.13 + bias * 5.1) * Math.sin(Z[q] * 0.17 + bias * 3.3); w *= 1.35 + k * 0.6; } relax(q, w); }
        const dr = drops.get(c); if (dr) for (const q of dr) relax(q, 2.5);
      }
      return null;
    };
    // walk the grid in a straight line; true if every cell crossed is linked
    const straight = (a, b) => {
      let c = a; const tx = X[b], tz = Z[b]; let guard = 0;
      while (c !== b && guard++ < 120) { const dx = tx - X[c], dz = tz - Z[c]; if (Math.abs(dx) < 0.01 && Math.abs(dz) < 0.01) return false; const m = Math.max(Math.abs(dx), Math.abs(dz)), sx = Math.round(dx / m), sz = Math.round(dz / m); // pick the neighbour closest to the ideal line
        const lx = tx - X[a], lz = tz - Z[a], L = Math.hypot(lx, lz); let bd = 1e9, bq = -1; for (let d = 0; d < 8; d++) { if (DX[d] * sx < 0 || DZ[d] * sz < 0 || DX[d] * lx + DZ[d] * lz <= 0) continue; const q = links[c * 8 + d], ex = X[c] + DX[d] * CELL - X[a], ez = Z[c] + DZ[d] * CELL - Z[a], e = Math.abs(ex * lz - ez * lx) / L; if (e < bd - 1e-6) { bd = e; bq = q; } } if (bq < 0 || shut[bq] || pen[bq] > 0.72) return false; c = bq; }
      return c === b;
    };
    const smooth = (p) => {
      const out = [p[0]]; let i = 0;
      while (i < p.length - 1) { let k = Math.min(p.length - 1, i + 26); for (; k > i + 1; k--) if (straight(p[i], p[k])) break; i = k; out.push(p[i]); }
      return out.map((q) => ({ x: X[q], y: Y[q], z: Z[q] }));
    };
    const path = (from3, to3, bias) => { const a = nearest(from3.x, from3.y, from3.z), b = nearest(to3.x, to3.y || 0, to3.z); const p = find(a, b, bias); return p && smooth(p); };
    // Steering for a crowd: how far every place is from the nearest of several targets, and which way to go next.
    // It is worked out a slice at a time (step), while the last finished answer (now) stays in use.
    const dropsTo = new Map(); for (const [a, l] of drops) for (const b of l) { if (!dropsTo.has(b)) dropsTo.set(b, []); dropsTo.get(b).push(a); }
    const flow = () => {
      const make = () => ({ d: new Float32Array(n).fill(Infinity), to: new Int32Array(n).fill(-1), who: new Int16Array(n).fill(-1), list: [] }); let work = make(), hv = [], hk = [], busy = false; const F = { now: make(), get busy() { return busy; } };
      const add = (v, k) => { let i = hv.length; hv.push(v); hk.push(k); while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hv[i] = hv[p]; hk[i] = hk[p]; i = p; } hv[i] = v; hk[i] = k; };
      const take = () => { const v = hv.pop(), k = hk.pop(), m = hv.length; if (m) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= m) break; if (c + 1 < m && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hv[i] = hv[c]; hk[i] = hk[c]; i = c; } hv[i] = v; hk[i] = k; } };
      F.start = (targets) => { work.d.fill(Infinity); work.to.fill(-1); work.who.fill(-1); work.list = targets; hv.length = hk.length = 0; busy = true; targets.forEach((t, i) => { const a = nearest(t.x, t.y, t.z); if (a >= 0 && work.d[a] > 0) { work.d[a] = 0; work.to[a] = a; work.who[a] = i; add(a, 0); } }); };
      F.step = (most) => { // true when a new answer is ready
        if (!busy) return false; const { d, to, who } = work, relax = (a, c, w) => { const g = Math.fround(w); if (g < d[a]) { d[a] = g; to[a] = c; who[a] = who[c]; add(a, g); } };
        while (hv.length && most > 0) { const c = hv[0], k = hk[0]; take(); if (k > d[c]) continue; most--; for (let q = 0; q < 8; q++) { const a = links[c * 8 + q]; if (a >= 0 && links[a * 8 + ((q + 4) & 7)] === c) relax(a, c, k + (q & 1 ? 0.7071 : 0.5) * (1 + pen[a])); } const l = dropsTo.get(c); if (l) for (const a of l) relax(a, c, k + 2.5); }
        if (hv.length) return false; busy = false; const was = F.now; F.now = work; work = was; return true;
      };
      return F;
    };
    const dirBits = (dx, dz) => { const a = Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) & 7; return a; };
    // best nearby spot shielded from (tx,tz); used when hurt or reloading
    const findCover = (x, y, z, tx, ty, tz, maxD, tries = 26) => {
      let best = null, bs = 1e9;
      for (let k = 0; k < tries * 6 && tries > 0; k++) { const a = coverList[(Math.random() * coverList.length) | 0], d = Math.hypot(X[a] - x, Z[a] - z); if (d > maxD || Math.abs(Y[a] - y) > 3) continue; const td = Math.hypot(tx - X[a], tz - Z[a]); if (td < 5) continue; const b = dirBits(tx - X[a], tz - Z[a]); if (!(cover[a] & (1 << b))) continue; tries--; const s = d + Math.abs(td - 16) * 0.25 + Math.random() * 4; if (s < bs && !world.clear(X[a], Y[a] + 0.8, Z[a], tx, ty, tz)) { bs = s; best = { x: X[a], y: Y[a], z: Z[a], high: !!(cover[a] & (256 << b)) }; } }
      return best;
    };
    const random = (x, z, rad) => { for (let k = 0; k < 60; k++) { const a = (Math.random() * n) | 0; if (reach[a] && (rad === undefined || Math.hypot(X[a] - x, Z[a] - z) < rad)) return { x: X[a], y: Y[a], z: Z[a] }; } return null; };
    return { X, Y, Z, n, links, reach, pen, shut, inBox, grid: { x0, z0, nx, nz, cols }, nearest, straight, flow, path, findCover, random, drops: nd, reachable: reach.reduce((s, v) => s + v, 0), at: (q) => ({ x: X[q], y: Y[q], z: Z[q] }) };
  };
})();
