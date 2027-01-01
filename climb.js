// climb.js - the ways only zombies use: up the sides of containers, crates and roofs, across gaps, off edges and through windows.
// They lie on top of the ordinary walking map (nav.js), which bots and every other mode keep using unchanged.
// First half: finding those ways once, from the map itself. Second half: moving a zombie along one, for horde.js.
(function () {
  const G = globalThis.G, S = G.ZOMBIES, C = S.CLIMBING, MOVE = G.MASK.MOVE, CELL = 0.5, STEP = 0.46, TALL = 1.78, clamp = G.clamp;
  const DX = [1, 1, 0, -1, -1, -1, 0, 1], DZ = [0, 1, 1, 1, 0, -1, -1, -1];
  G.ZED_HANG = (kind) => (kind === 'crawler' || kind === 'dog' ? 0.8 : 1.25); // how far below the edge the feet are when the hands have a good hold on it
  const GRIP = 0.55; // height gained with each pull of an arm. zombies.js moves the arms to match
  G.ZED_GRIP = GRIP;
  const curve = (t, k) => { if (t <= k[0][0]) return k[0][1]; for (let i = 0; i < k.length - 1; i++) if (t < k[i + 1][0]) return G.lerp(k[i][1], k[i + 1][1], G.smooth(k[i][0], k[i + 1][0], t)); return k[k.length - 1][1]; };
  // How a climber holds itself, from where the edge is: u above its feet, e in front of it (negative once it is over). p: 0 on the wall, 1 on top.
  // bend: how far the trunk leans over the edge. hips: their height, as a part of standing. Both the picture and the shots use this.
  // skull, trunk: where shots can hit it, as in G.ZED (horde.js).
  const BODY = { walker: [0.93, 0.57], runner: [0.91, 0.55], crawler: [0.6, 0.57], spitter: [0.97, 0.62], tank: [1.02, 0.86], exploder: [0.82, 0.6], screamer: [1.08, 0.6], dog: [0.56, 0.5] }; // height of the hips and length of the trunk, as in zombies.js
  G.zedHold = (kind, u, e, sill) => { const f = 0.5 * clamp((0.42 - e) / 0.84, 0, 1), p = 0.5 * (e < 0.1 ? 1 : clamp(1 - u / G.ZED_HANG(kind), 0, 1)) + (sill ? Math.min(f, 0.27) + (e < 0.1 ? 0.23 * clamp(u / 0.75, 0, 1) : 0) : f); /* in a window it stays down until it steps off the sill */ const bend = curve(p, [[0, 0.04], [0.2, 0.2], [0.45, 0.95], [0.75, 1.1], [1, 0.15]]), hips = curve(p, [[0, 0.95], [0.25, 0.8], [0.5, 0.58], [0.78, 0.5], [1, 0.95]]), wall = clamp(1 - p * 2.4, 0, 1), [hip, long] = BODY[kind], up = (q, a, d) => [q[0] + Math.sin(a) * d, q[1] + Math.cos(a) * d];
    const low = [0.09 * wall, hip * hips], chest = up(up(low, bend * 0.75, long * 0.23), bend, long * 0.35), neck = up(chest, bend * 1.1, long * 0.42); return { u, e, p, bend, hips, wall, skull: up(neck, bend * 0.35 - 0.5 * wall, kind === 'tank' ? 0.12 : 0.1), trunk: [[low[0], low[1] * 0.55], up(chest, bend * 1.1, long * 0.42 + 0.05 - G.ZED[kind].trunk[2])] }; }; // the head stays clear of it

  /* ================= finding the ways ================= */
  // windows: the openings listed by map.js. glass: the panes in them.
  G.buildClimb = (W, nav, windows, glass) => {
    const base = W.floor, shut = nav.shut, g0 = nav.grid, rim = 2, x0 = g0.x0 - rim * CELL, z0 = g0.z0 - rim * CELL, nx = g0.nx + rim * 2, nz = g0.nz + rim * 2, X = Array.from(nav.X), Y = Array.from(nav.Y), Z = Array.from(nav.Z), cols = Array.from({ length: nx * nz }, () => null); g0.cols.forEach((l, k) => { if (l) cols[(Math.floor(k / g0.nx) + rim) * nx + (k % g0.nx) + rim] = l.slice(); }); // a little wider than the walking map, to take in the outer walls
    const ci = (x) => Math.floor((x - x0) / CELL), cj = (z) => Math.floor((z - z0) / CELL), col = (i, j) => (i < 0 || j < 0 || i >= nx || j >= nz ? null : cols[j * nx + i]);
    // The walking map leaves out ledges too narrow for a squad, such as the top of a wall. A zombie can follow someone there.
    // low: high up with too little headroom to stand. A zombie only hangs on the edge of such a place and claws at whoever hides in it.
    const low = [], beside = (i, j, x, y, z) => { for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const l = col(i + p, j + q); if (l) for (const a of l) if (a < nav.n && nav.reach[a] && Math.abs(Y[a] - y) < STEP && Math.hypot(X[a] - x, Z[a] - z) < 0.8 && W.clear(X[a], y + 0.7, Z[a], x, y + 0.7, z, MOVE)) return true; } return false; }; // the walking map already leads right up to it
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const cx = x0 + (i + 0.5) * CELL, cz = z0 + (j + 0.5) * CELL, tops = []; W.near(cx, cz, 0.45, (c) => { if (c.mask & MOVE && !c.thin /* nobody stands on a handrail */ && c.y1 > base + 0.5 && c.y1 < 9 && !tops.includes(c.y1)) tops.push(c.y1); });
      for (const y of tops) { const l = cols[j * nx + i]; if (l && l.some((a) => Math.abs(Y[a] - y) < 0.3)) continue; for (const [ox, oz] of [[0, 0], [0.125, 0], [-0.125, 0], [0, 0.125], [0, -0.125], [0.24, 0], [-0.24, 0], [0, 0.24], [0, -0.24], [0.2, 0.2], [-0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]]) { const x = cx + ox, z = cz + oz; if (!W.fits(x, y, z, 0.33, 1.15, STEP) || Math.abs(W.ground(x, z, 0.25, y + STEP) - y) > 1e-6) continue; const tight = !W.fits(x, y, z, 0.33, TALL, STEP); if (tight && y < 2.2) continue; if (!tight && beside(i, j, x, y, z)) break; if (tight) low[X.length] = 1; (cols[j * nx + i] = l || []).push(X.length); X.push(x); Y.push(y); Z.push(z); break; } }
    }
    // is there floor all the way between two neighbouring places? Up here there can be a gap in between
    const firm = (a, b) => { if (a < nav.n && b < nav.n && nav.reach[a] && nav.reach[b]) return true; for (const t of [0.25, 0.5, 0.75]) if (W.ground(G.lerp(X[a], X[b], t), G.lerp(Z[a], Z[b], t), 0.18, Math.max(Y[a], Y[b]) + 0.1) < Math.min(Y[a], Y[b]) - 0.3 || !W.fits(G.lerp(X[a], X[b], t), Math.max(Y[a], Y[b]), G.lerp(Z[a], Z[b], t), 0.29, 1.7, STEP)) return false; return true; };
    const n = X.length, links = new Int32Array(n * 8).fill(-1), step = (a, i, j) => { const l = col(i, j); if (l && !low[a]) for (const b of l) if (Math.abs(Y[b] - Y[a]) <= STEP && !low[b] && firm(a, b)) return b; return -1; };
    for (let a = 0; a < n; a++) { const i = ci(X[a]), j = cj(Z[a]); for (let d = 0; d < 8; d += 2) links[a * 8 + d] = step(a, i + DX[d], j + DZ[d]); for (let d = 1; d < 8; d += 2) if (links[a * 8 + d - 1] >= 0 && links[a * 8 + ((d + 1) & 7)] >= 0) links[a * 8 + d] = step(a, i + DX[d], j + DZ[d]); }
    const pen = new Float32Array(n), edge = new Uint8Array(n); for (let a = 0; a < n; a++) { let miss = 0; for (let d = 0; d < 8; d++) if (links[a * 8 + d] < 0) miss++; edge[a] = miss ? 1 : 0; pen[a] = a < nav.n && nav.reach[a] ? nav.pen[a] : miss ? 0.35 + miss * 0.06 : 0; }
    const part = new Int32Array(n).fill(-1); let parts = 0; for (let s = 0; s < n; s++) if (part[s] < 0) { const st = [s]; part[s] = parts; while (st.length) { const a = st.pop(); for (let d = 0; d < 8; d++) { const b = links[a * 8 + d]; if (b >= 0 && part[b] < 0) { part[b] = parts; st.push(b); } } } parts++; } // which places hang together on foot

    const ways = [], spots = new Map(), at = (x, y, z, rad = 0.75, dy = 0.3) => { let best = -1, bd = rad; const i = ci(x), j = cj(z); for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) { const l = col(i + p, j + q); if (l) for (const a of l) { const d = Math.hypot(X[a] - x, Z[a] - z); if (d < bd && Math.abs(Y[a] - y) < dy) { bd = d; best = a; } } } return best; };
    const free = (x, y, z, r, h, lift = 0.02) => !W.near(x, z, r, (c) => c.mask & MOVE && c.mat !== 'glass' && c.y0 < y + h && c.y1 > y + lift); // room, not counting window panes
    // something to hold on to all the way up, apart from short gaps such as the one under a trailer
    const wall = (sx, sz, nx, nz, y0, y1) => { let gap = 0; for (let y = y0 + 0.55; y < y1 - 0.08; y += 0.25) { const h = W.ray(sx, y, sz, -nx, 0, -nz, 0.8, MOVE); if (h && h.col && h.col.mat !== 'glass') gap = 0; else if ((gap += 0.25) > 0.8) return false; } return true; };
    const add = (w) => { const m = w.kind === 'up' ? 0.4 : 0.8, k = Math.round(w.sx / m) + ',' + Math.round(w.sz / m) + ',' + Math.round(w.yc * 2) + w.kind + (w.kind === 'across' ? part[w.b] : w.kind === 'off' ? w.nx + ',' + w.nz : ''); if (w.kind !== 'window' && spots.has(k)) return; spots.set(k, 1); w.i = ways.length; w.users = 0; ways.push(w); };

    // Up: every edge of every surface, if the side below it is a wall and there is floor at its foot.
    const up = (b, d, leap) => {
      const y = Y[b], ux = DX[d], uz = DZ[d], h = W.ray(X[b] + ux * 1.35, y - 0.12, Z[b] + uz * 1.35, -ux, 0, -uz, 1.9, MOVE); if (!h || !h.col || h.col.y1 > y + 0.03) return; const ex = h.x, ez = h.z, ax = h.nx, az = h.nz; if (ax * ux + az * uz < 0.6 || Math.hypot(ex - X[b], ez - Z[b]) > 0.95) return;
      const sx = ex + ax * 0.42, sz = ez + az * 0.42; let tx = ex - ax * 0.42, tz = ez - az * 0.42; if (low[b]) { tx = X[b]; tz = Z[b]; } else if (!W.fits(tx, y, tz, 0.3, 1.7, STEP)) { tx = ex - ax * 0.2; tz = ez - az * 0.2; if (!W.fits(tx, y, tz, 0.3, 1.7, STEP)) { tx = X[b]; tz = Z[b]; } } if (Math.hypot(tx - X[b], tz - Z[b]) > 0.85 || Math.abs(W.ground(tx, tz, 0.25, y + 0.2) - y) > 0.05) return;
      if (!low[b]) for (let t = 0; t <= 1.001; t += 0.1) { const x = G.lerp(sx, tx, t), z = G.lerp(sz, tz, t); if (W.near(x, z, 0.22, (c) => c.mask & MOVE && c.y0 < y + (t > 0.7 ? 1.5 : 1) && c.y1 > y + 0.08)) return; } // a wall stands on that edge: no way over it
      if (leap) return grab(b, { sx, sz, tx, tz, nx: ax, nz: az, ex, ez, yc: y, y1: y });
      const y0 = W.ground(sx, sz, 0.28, y - 0.47), high = y - y0; if (high < 0.47 || high > 9 || !W.fits(sx, y0, sz, 0.31, high + (low[b] ? 0.5 : 1.6), STEP)) return; const a = at(sx, y0, sz); if (a < 0 || !W.clear(X[a], y0 + 0.6, Z[a], sx, y0 + 0.6, sz, MOVE) || !wall(sx, sz, ax, az, y0, y)) return;
      add({ kind: 'up', a, b, sx, sz, tx, tz, nx: ax, nz: az, ex, ez, y0, yc: y, y1: y, low: !!low[b], cost: 1.6 + high * 1.25 });
    };
    // Where the side has no foot to start from: a jump from something near by, to catch the edge with the hands.
    const grab = (b, w) => { let best = -1, bd = 2.6; const i = ci(w.sx), j = cj(w.sz), y = w.yc - 1.25; for (let q = -5; q <= 5; q++) for (let p = -5; p <= 5; p++) { const l = col(i + p, j + q); if (l) for (const a of l) { const d = Math.hypot(X[a] - w.sx, Z[a] - w.sz), up = w.yc - Y[a]; if (!can[a] || low[a] || part[a] === part[b] || up < 0.47 || up > 2.7 || d >= bd) continue; let ok = true; for (let t = 0; t <= 1.001 && ok; t += 0.125) ok = W.fits(G.lerp(X[a], w.sx, t), G.lerp(Y[a], y, t) + 4 * t * (1 - t) * 0.45, G.lerp(Z[a], w.sz, t), 0.26, 1.7, 0.1 + STEP * (t === 0 ? 1 : 0)); if (ok) { bd = d; best = a; } } } if (best >= 0) add({ ...w, kind: 'up', grab: true, a: best, b, y0: Y[best], sx: w.sx, sz: w.sz, fx: X[best], fz: Z[best], low: !!low[b], cost: 3 + bd * 1.3 }); };
    // Off: down over an edge. Across: over a gap to the next container.
    const off = (a, d) => { for (let s = 2; s <= 3; s++) { const i = ci(X[a]), j = cj(Z[a]), l = col(i + DX[d] * s, j + DZ[d] * s); if (!l) continue; let b = -1; for (const q of l) if (Y[a] - Y[q] > STEP && Y[a] - Y[q] < 9 && (b < 0 || Y[q] > Y[b])) b = q; if (b < 0) continue; let ok = W.ground(X[b], Z[b], 0.2, Y[a] + 0.2) <= Y[b] + STEP && W.fits(X[b], Y[b], Z[b], 0.3, Y[a] - Y[b] + 1.7, STEP), e = 0; for (let t = 0.1; t <= s * CELL + 0.01 && ok; t += 0.1) { const x = X[a] + DX[d] * t, z = Z[a] + DZ[d] * t; if (!W.fits(x, Y[a], z, 0.3, TALL, 0.3)) ok = false; if (W.ground(x, z, 0.12, Y[a] + 0.2) > Y[a] - 0.3) e = t; } if (ok) { add({ kind: 'off', a, b, sx: X[a], sz: Z[a], tx: X[b], tz: Z[b], nx: -DX[d], nz: -DZ[d], y0: Y[a], yc: Y[a], y1: Y[b], e: Math.min(e + 0.12, s * CELL - 0.2), cost: 2.5 }); return; } } };
    const across = (a) => {
      const best = new Map(); for (let k = 0; k < 16; k++) { const ux = Math.cos(k * 0.3927), uz = Math.sin(k * 0.3927); for (let s = 0.9; s <= C.WIDEST_JUMP; s += 0.25) { const l = col(ci(X[a] + ux * s), cj(Z[a] + uz * s)); if (!l) continue; let b = -1; for (const q of l) if (part[q] !== part[a] && Y[q] - Y[a] < 0.55 && Y[a] - Y[q] < 1.4 && (b < 0 || Y[q] > Y[b])) b = q; if (b < 0) continue; const q = Math.hypot(X[b] - X[a], Z[b] - Z[a]), o = best.get(part[b]); if (!o || q < o.q - 0.01) best.set(part[b], { b, q }); break; } }
      for (const { b, q } of best.values()) { const top = Math.max(Y[a], Y[b]), ux = (X[b] - X[a]) / q, uz = (Z[b] - Z[a]) / q; let ok = true; for (let t = 0; t <= q && ok; t += 0.25) ok = W.fits(X[a] + ux * t, top + 0.1, Z[a] + uz * t, 0.3, TALL + 0.3, 0.1); if (ok) add({ kind: 'across', a, b, sx: X[a], sz: Z[a], tx: X[b], tz: Z[b], nx: -ux, nz: -uz, y0: Y[a], yc: top, y1: Y[b], len: q, cost: 1 + q * 1.3 }); }
    };
    const can = new Uint8Array(n), from = Array.from({ length: n }, () => null), into = Array.from({ length: n }, () => null);
    for (let a = 0; a < n; a++) if (edge[a] && Y[a] > base + 0.45 && Y[a] < 9) { if (low[a]) { for (let d = 0; d < 8; d += 2) up(a, d); continue; } for (let d = 0; d < 8; d += 2) if (links[a * 8 + d] < 0) { up(a, d); off(a, d); } across(a); }

    // Through: every window, both ways, in lanes side by side. The sill is climbed like the edge of a crate, with the head kept low.
    const panes = (w, s) => glass.filter((g) => g.axis === w.axis && Math.abs((w.axis === 'x' ? g.z : g.x) - w.at) < 0.05 && Math.abs((w.axis === 'x' ? g.x : g.z) - s) < g.w / 2 + 0.33 && g.y > w.sill - 0.1 && g.y < w.head);
    const holes = windows.map((w, i) => { const wide = w.s1 - w.s0 - 0.18, lanes = Math.max(1, Math.floor((wide - 0.2) / 0.8)), h = { ...w, i, wide, on: 0, ways: [] }; for (let k = 0; k < lanes; k++) for (const side of [1, -1]) {
      const s = w.s0 + 0.09 + (wide * (k + 0.5)) / lanes, X1 = w.axis === 'x', p = (q) => (X1 ? [s, w.at + side * q] : [w.at + side * q, s]), [sx, sz] = p(w.t / 2 + 0.42), [ex, ez] = p(w.t / 2), [mx, mz] = p(0), ax = X1 ? 0 : side, az = X1 ? side : 0; if (!free(mx, w.sill, mz, 0.22, 1.15)) continue;
      for (const far of [0.45, 0.6, 0.8, 1.1]) { const [tx, tz] = p(-w.t / 2 - far), y0 = W.ground(sx, sz, 0.25, w.sill - 0.25), y1 = W.ground(tx, tz, 0.25, w.sill + 0.05); if (!free(sx, y0, sz, 0.3, w.sill - y0 + 1.2, STEP) || !free(tx, y1, tz, 0.3, Math.max(1.6, w.sill - y1 + 1.15), STEP)) continue; const a = at(sx, y0, sz, 0.8, STEP), b = at(tx, y1, tz, 0.8, STEP); if (a < 0 || b < 0 || (w.sill - y0 > 1.5 && !wall(sx, sz, ax, az, y0, w.sill))) continue;
        add({ kind: 'window', hole: h, a, b, sx, sz, tx, tz, nx: ax, nz: az, ex, ez, y0, yc: w.sill, y1, t: w.t, panes: panes(w, s), cost: 2 + Math.max(0, w.sill - y0 - 1.1) * 1.25 }); h.ways.push(ways[ways.length - 1]); break; }
    } return h; });

    // what can be reached from the street, and the ways sorted for quick use
    let sorted = 0; const spread = (st) => { for (; sorted < ways.length; sorted++) { const w = ways[sorted]; (from[w.a] = from[w.a] || []).push(w); (into[w.b] = into[w.b] || []).push(w); if (can[w.a]) st.push(w.a); } while (st.length) { const a = st.pop(), go = (b) => { if (b >= 0 && !can[b]) { can[b] = 1; st.push(b); } }; for (let d = 0; d < 8; d++) { const b = links[a * 8 + d]; if (b >= 0 && links[b * 8 + ((d + 4) & 7)] === a) go(b); } if (from[a]) for (const w of from[a]) go(w.b); } };
    { const st = []; for (let a = 0; a < nav.n; a++) if (nav.reach[a]) { can[a] = 1; st.push(a); } spread(st); } for (let k = 0, was = -1; k < 4 && was !== ways.length; k++) { was = ways.length; for (let b = 0; b < n; b++) if (!can[b] && edge[b] && Y[b] > base + 1 && Y[b] < 9) for (let d = 0; d < 8; d += 2) if (links[b * 8 + d] < 0) up(b, d, true); spread([]); }
    const sets = new Map(); for (const w of ways) { const k = w.kind === 'window' ? 'w' + w.hole.i + (w.nx + w.nz > 0 ? '+' : '-') : w.kind + part[w.b]; if (!sets.has(k)) sets.set(k, []); sets.get(k).push(w); w.set = sets.get(k); } const by = new Map(), cell = (w, p = 0, q = 0) => (Math.floor(w.sx) + p) * 1000 + Math.floor(w.sz) + q; for (const w of ways) { w.near = []; if (w.kind === 'up' || w.kind === 'window') { const k = cell(w); if (!by.has(k)) by.set(k, []); by.get(k).push(w); } } for (const l of by.values()) for (const w of l) for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (const o of by.get(cell(w, p, q)) || []) if (o !== w && o.set === w.set && Math.hypot(o.sx - w.sx, o.sz - w.sz) < 0.75 && Math.abs(o.y0 - w.y0) < 4) w.near.push(o); // too close to be used at the same moment

    const nearest = (x, y, z, rad = 6) => {
      const i = ci(x), j = cj(z); let best = -1, bd = 1e9;
      for (let r = 0; r <= rad; r++) { for (let q = -r; q <= r; q++) for (let p = -r; p <= r; p++) { if (Math.max(Math.abs(p), Math.abs(q)) !== r) continue; const l = col(i + p, j + q); if (l) for (const a of l) { if (!can[a]) continue; const dy = Y[a] - y, d = (X[a] - x) ** 2 + (Z[a] - z) ** 2 + dy * dy * (dy > 0.6 ? 12 : 3); if (d < bd) { bd = d; best = a; } } } if (best >= 0 && r > 0 && bd < 2) break; }
      return best;
    };
    // walk the grid in a straight line; true if every cell crossed is linked (as in nav.js, but on this map)
    const straight = (a, b) => {
      let c = a, guard = 0; const lx = X[b] - X[a], lz = Z[b] - Z[a], L = Math.hypot(lx, lz);
      while (c !== b && guard++ < 120) { const dx = X[b] - X[c], dz = Z[b] - Z[c]; if (Math.abs(dx) < 0.01 && Math.abs(dz) < 0.01) return false; const m = Math.max(Math.abs(dx), Math.abs(dz)), sx = Math.round(dx / m), sz = Math.round(dz / m); let bd = 1e9, bq = -1; for (let d = 0; d < 8; d++) { if (DX[d] * sx < 0 || DZ[d] * sz < 0 || DX[d] * lx + DZ[d] * lz <= 0) continue; const ex = X[c] + DX[d] * CELL - X[a], ez = Z[c] + DZ[d] * CELL - Z[a], e = Math.abs(ex * lz - ez * lx) / L; if (e < bd - 1e-6) { bd = e; bq = links[c * 8 + d]; } } if (bq < 0 || shut[bq] || (pen[bq] > 0.72 && Y[bq] < 0.5)) return false; c = bq; }
      return c === b;
    };
    // How far every place is from the nearest player, and which way to go next (see nav.js flow). big: for a Tank, who climbs slowly and avoids windows
    const flow = (big) => {
      const make = () => ({ d: new Float32Array(n).fill(Infinity), to: new Int32Array(n).fill(-1), via: new Int32Array(n).fill(-1), who: new Int16Array(n).fill(-1), list: [] }); let work = make(), hv = [], hk = [], busy = false; const F = { now: make(), get busy() { return busy; } };
      const push = (v, k) => { let i = hv.length; hv.push(v); hk.push(k); while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hv[i] = hv[p]; hk[i] = hk[p]; i = p; } hv[i] = v; hk[i] = k; }, take = () => { const v = hv.pop(), k = hk.pop(), m = hv.length; if (m) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= m) break; if (c + 1 < m && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hv[i] = hv[c]; hk[i] = hk[c]; i = c; } hv[i] = v; hk[i] = k; } };
      const under = (a, t, s) => W.clear(X[a], Y[a] + 0.4, Z[a], s.x, t.y + 0.3, s.z) || W.clear(X[a], Y[a] + 1.1, Z[a], s.x, t.y + 0.3, s.z);
      F.start = (targets) => { work.d.fill(Infinity); work.to.fill(-1); work.via.fill(-1); work.who.fill(-1); work.list = targets; hv.length = hk.length = 0; busy = true; const seed = (a, i, k) => { k = Math.fround(k); /* as stored in d */ if (k < work.d[a]) { work.d[a] = k; work.to[a] = a; work.via[a] = -1; work.who[a] = i; push(a, k); } };
        targets.forEach((t, i) => { const a = nearest(t.x, t.y, t.z); if (a < 0) return; if (Math.abs(Y[a] - t.y) < 0.6 && Math.hypot(X[a] - t.x, Z[a] - t.z) < 0.9 && (t.pr > 0.5 ? under(a, t, t) : W.clear(X[a], Y[a] + 1, Z[a], t.x, t.y + 1, t.z))) return seed(a, i, 0); let any = false; // nobody can stand right there: anywhere within arm's length will do, or failing that a step further
          if (t.pr > 0.5) { // lying down, perhaps under something: next to any part of the body, with a free way to it low down
            for (const far of [0.9, 1.3, 1.9, 2.6]) if (!any) for (let q = -7; q <= 7; q++) for (let p = -7; p <= 7; p++) { const l = col(ci(t.x) + p, cj(t.z) + q); if (l) for (const b of l) { const s = G.NET.nearest(t, X[b], Z[b]), d = Math.hypot(X[b] - s.x, Z[b] - s.z), up = t.y - Y[b]; if (can[b] && d < far && up < 2 && up > -1.3 && under(b, t, s)) { seed(b, i, d + Math.abs(up) * 0.5); any = true; } } }
          }
          for (const far of [1.15, 1.75]) if (!any) for (let q = -4; q <= 4; q++) for (let p = -4; p <= 4; p++) { const l = col(ci(t.x) + p, cj(t.z) + q); if (l) for (const b of l) { const d = Math.hypot(X[b] - t.x, Z[b] - t.z), up = t.y - Y[b]; if (can[b] && d < far && up < 2 && up > -1.3 && W.clear(X[b], Y[b] + 1.4, Z[b], t.x, t.y + 1.1, t.z)) { seed(b, i, d + Math.abs(up) * 0.5); any = true; } } } if (!any) seed(a, i, 0); }); };
      F.step = (most) => { if (!busy) return false; const { d, to, via, who } = work, relax = (a, c, k, w) => { k = Math.fround(k); if (k < d[a]) { d[a] = k; to[a] = c; via[a] = w; who[a] = who[c]; push(a, k); } };
        while (hv.length && most > 0) { const c = hv[0], k = hk[0]; take(); if (k > d[c]) continue; most--; for (let q = 0; q < 8; q++) { const a = links[c * 8 + q]; if (a >= 0 && !shut[a] && links[a * 8 + ((q + 4) & 7)] === c) relax(a, c, k + (q & 1 ? 0.7071 : 0.5) * (1 + pen[a]), -1); } const l = into[c]; if (l) for (const w of l) if (can[w.a]) relax(w.a, c, k + cost(w, big), w.i); }
        if (hv.length) return false; busy = false; const was = F.now; F.now = work; work = was; return true; };
      return F;
    };
    const cost = (w, big) => (w.kind === 'window' ? w.cost + (big ? C.TANK_AVOIDS_WINDOWS : (w.hole.boards || 0) * 1.2 + Math.max(0, w.hole.on - 1) * 1.5 + (w.panes.some((g) => g.col.on) ? 1.5 : 0)) : w.kind === 'up' && big ? w.cost * 1.8 : w.cost);
    return { X, Y, Z, n, links, pen, part, can, ways, holes, into, from, cost, low, nearest, straight, flow, at: (q) => ({ x: X[q], y: Y[q], z: Z[q] }) };
  };

  /* ================= moving along them ================= */
  // Methods for the Horde class. A zombie with a plan walks to the foot of a way; one that is on it has z.go.
  G.climbing = ({ W, nav, routes: R }) => ({
    climbSpeed(z) { return clamp(this.speedOf(z) * C.SPEED, C.SLOWEST, C.FASTEST) * (z.zed === 'tank' ? C.TANK : 1); },
    mapFor(z) { return (z.zed === 'tank' && this.bigFlow.now.list.length ? this.bigFlow : this.flow).now; },
    countUsers() { for (const w of this.used) { w.users = 0; if (w.hole) w.hole.on = 0; } this.used.length = 0; for (const z of this.list.values()) { const w = (z.go || z.plan || {}).w; if (w) { w.users++; this.used.push(w); } } for (const z of this.list.values()) if (z.go && z.go.w.hole) z.go.w.hole.on++; },

    // Which of the ways into the same place this zombie takes: near, and not where the others are going.
    choose(z, n, w, walk) {
      const D = this.mapFor(z), T = this.A.time, big = z.zed === 'tank'; if (z.plan && T < z.plan.until && z.plan.w.set === w.set && D.d[z.plan.w.b] < 1e6) return; let best = null, bs = 1e9, line = false;
      for (const v of w.set) { const q = Math.hypot(v.sx - z.x, v.sz - z.z); if ((q > 9 && v !== w) || Math.abs(v.y0 - R.Y[n]) > 1.2 || !(D.d[v.b] < 1e6)) continue; const s = R.straight(n, v.a); let crowd = v.users; for (const o of v.near) crowd += o.users * 0.7; const c = (s ? q : v === w ? walk : q * 1.3 + 2.5) + R.cost(v, big) + D.d[v.b] + crowd * C.SPREAD + Math.random() * 1.2 + (z.skip === v && T < z.skipT ? 6 : 0); if (c < bs) { bs = c; best = v; line = s; } }
      if (!best) best = w; let route = null; if (!line && best !== w) { route = best.a < nav.n && nav.reach[best.a] && n < nav.n && nav.reach[n] ? nav.path(z, R.at(best.a)) : null; if (!route) best = w; else route.shift(); } z.plan = { w: best, until: T + 5, route }; best.users++; this.used.push(best);
    },
    // Where to walk to get to the foot of it. null: as the map of distances says.
    toward(z, n) { const p = z.plan, w = p.w, x = w.grab ? w.fx : w.sx, q = w.grab ? w.fz : w.sz; if (Math.hypot(x - z.x, q - z.z) < 0.9 || R.straight(n, w.a)) return { x, z: q, foot: true }; if (p.route) { while (p.route.length > 1 && Math.hypot(p.route[0].x - z.x, p.route[0].z - z.z) < 0.6) p.route.shift(); if (p.route.length) return p.route[0]; } return null; },
    // At the foot of it. True once it is on its way; otherwise it waits a moment for whoever is in front, then looks for another.
    board(z, dt) {
      const w = z.plan.w, T = this.A.time; let full = w.hole && [...this.list.values()].filter((o) => o.go && o.go.w.hole === w.hole).length >= C.WINDOW_AT_ONCE; if (!full) for (const o of this.crowd) if (o !== z && o.alive && o.go && (o.go.w === w || w.near.includes(o.go.w)) && (w.kind === 'up' ? o.y - z.y < 1.5 : w.kind === 'window' ? o.go.t < 0.55 : o.go.t < 0.35)) { full = true; break; }
      if (full) { z.wait = (z.wait || 0) + dt; if (z.wait > C.WAITS) { z.wait = 0; z.skip = w; z.skipT = T + 3; z.plan = null; z.think = 0; } return false; }
      z.wait = 0; z.go = { w, step: w.grab ? 'spring' : w.kind === 'up' || w.kind === 'window' ? 'wall' : w.kind, t: 0, x: z.x, z: z.z, y: z.y, held: 0, look: 0 }; z.plan = null; z.vx = z.vy = z.vz = 0; z.act = 0; z.idleT = 0; return true;
    },
    letGo(z) { z.go = null; z.act = 0; z.actT = 0; z.crest = undefined; z.think = 0; z.vx = z.vz = z.vy = 0; z.idleT = 0; z.slow = 0; z.near = undefined; z.px = z.x; z.pz = z.z; },
    land(z, x, y, zz) { z.x = x; z.y = y; z.z = zz; z.grounded = true; this.letGo(z); },
    // Up on something, nobody is pushed or backs off over the edge: getting down is a way of its own.
    mind(z, dt) { const ok = (vx, vz) => W.ground(z.x + vx * dt, z.z + vz * dt, 0.2, z.y + 0.3) > z.y - STEP; if (ok(z.vx, z.vz) || !ok(0, 0)) return; z.rim = this.A.time; if (ok(z.vx, 0)) z.vz = 0; else if (ok(0, z.vz)) z.vx = 0; else z.vx = z.vz = 0; },
    // Who is in the way at the top? Players are clawed at from the edge, other zombies are given a moment to move on.
    landing(z, w) { let who = null; for (const a of this.targets) if (a.alive && Math.hypot(a.x - w.tx, a.z - w.tz) < 0.62 && Math.abs(a.y - w.y1) < 1.3) return a; for (const o of this.crowd) if (o !== z && o.alive && (o.go ? o.go.step === 'over' && Math.hypot(o.go.w.tx - w.tx, o.go.w.tz - w.tz) < 0.6 : Math.hypot(o.x - w.tx, o.z - w.tz) < 0.5 && Math.abs(o.y - w.y1) < 0.8)) who = o; return who; },

    // Where to come down from a high window: straight below it, or next to whoever stands there.
    beside(w) {
      const p = this.targets.find((t) => t.alive && Math.hypot(t.x - w.tx, t.z - w.tz) < 0.8 && Math.abs(t.y - w.y1) < 1.6); let best = { x: w.tx, z: w.tz }, far = p ? 0.7 : 1e9;
      if (p) for (const [a, b] of [[0, 0.9], [0, -0.9], [-0.9, 0], [-0.6, 0.7], [-0.6, -0.7]]) { const x = w.tx + w.nx * a + w.nz * b, z = w.tz + w.nz * a - w.nx * b, d = Math.hypot(p.x - x, p.z - z); if (d > far && W.fits(x, w.y1 + 0.02, z, 0.34, 1.7) && Math.abs(W.ground(x, z, 0.25, w.y1 + 0.3) - w.y1) < 0.3 && W.clear(w.tx, w.y1 + 1, w.tz, x, w.y1 + 1, z, 1)) { far = d; best = { x, z }; } }
      return best;
    },

    ride(z, dt, now) {
      const A = this.A, ACT = G.ZED_ACT, g = z.go, w = g.w, T = A.time, K = z.K, tank = z.zed === 'tank', k = (T < z.jolt ? 0 : T < z.stun ? 0.15 : 1) * dt, face = Math.atan2(w.nx, w.nz); g.t += k; z.vx = z.vz = z.vy = 0; z.yaw = G.wrapPi(z.yaw + clamp(G.wrapPi(face - z.yaw), -10 * dt, 10 * dt));
      const D = this.mapFor(z); if (z.act && z.act !== ACT.HOP) z.actT -= dt;
      if (g.step === 'spring') { const to = w.yc - G.ZED_HANG(z.zed), s = clamp((g.t - 0.1) / 0.45, 0, 1); z.act = ACT.HOP; z.x = G.lerp(g.x, w.sx, s); z.z = G.lerp(g.z, w.sz, s); z.y = G.lerp(g.y, to, s) + 4 * s * (1 - s) * 0.45; if (s >= 1) { g.step = 'wall'; g.t = 0.3; z.act = 0; } }
      else if (g.step === 'wall') { // hand over hand up the side
        const hang = G.ZED_HANG(z.zed), top = w.grab ? w.yc - hang : Math.max(w.y0, w.yc - hang), s = G.smooth(0, 0.25, g.t); if (g.t < 0.3) { z.x = G.lerp(g.x, w.sx, s); z.z = G.lerp(g.z, w.sz, s); } else { z.x = w.sx; z.z = w.sz; } z.crest = w.yc; if (!z.act) z.act = ACT.CLIMB;
        const glass = !!w.panes && w.panes.some((p) => p.col.on); if (glass && z.y > top - 0.5) { if (!g.smash) g.smash = g.t + 0.3; if (g.t > g.smash) A.smash(w.panes); } // a pane in the way is broken first
        const shut = !!this.wood && w.kind === 'window' && this.blocked(w); // boards (only in the Zombies mode, see last-stop.js)
        let clear = true; for (const o of this.crowd) if (o !== z && o.alive && o.go && (o.go.w === w || w.near.includes(o.go.w)) && o.y > z.y + 0.01 && o.y - z.y < 1.35 && o.go.step !== 'over') { clear = false; break; }
        if (z.y < top - 0.001) {
          if (clear && g.t > 0.12) { const v = this.climbSpeed(z) * (1 + 0.75 * Math.cos((z.y / GRIP) * 6.2832)) * 1.35; z.y = Math.min(top, z.y + Math.max(0.12, v) * k); } // in pulls, not evenly
          g.look -= dt; if (g.look <= 0) { g.look = 0.3; if (D.d[w.a] + 2.5 < D.d[w.b]) { this.letGo(z); z.grounded = false; this.mark(z, now); return; } } // whoever was up there has gone: down again
        } else if (g.t > 0.22 && shut) this.tear(z, k, T); else if (g.t > 0.22 && !glass) this.atEdge(z, dt, T);
      } else if (g.step === 'over') { // over the edge or the sill
        g.o += k / g.time; const q = Math.min(1, g.o), F = Math.hypot(w.tx - w.sx, w.tz - w.sz), win = w.kind === 'window', deep = win && w.yc - w.y1 > 1.6, f = win ? curve(q, [[0, 0], [0.3, 0.12], [0.75, 0.8], [1, 1]]) : curve(q, [[0, 0], [0.45, 0.1], [0.85, 0.85], [1, 1]]); z.x = G.lerp(w.sx, w.tx, f); z.z = G.lerp(w.sz, w.tz, f); z.act = win ? ACT.VAULT : ACT.OVER;
        z.y = q < (win ? 0.4 : 0.8) || deep ? g.y + (w.yc - g.y) * (win ? G.smooth(0, 0.4, q) : curve(q, [[0, 0], [0.5, 0.72], [0.8, 1]])) : G.lerp(w.yc, w.y1, win ? G.smooth(0.62, 0.98, q) : 1); if (q >= 1) { if (deep) { g.step = 'fall'; g.v = 0; g.by = this.beside(w); z.crest = undefined; } else this.land(z, w.tx, w.y1, w.tz); }
      } else if (g.step === 'fall') { z.act = ACT.HOP; g.v += 14 * dt; z.y -= g.v * dt; const b = g.by, q = clamp((w.yc - z.y) / (w.yc - w.y1), 0, 1); z.x = G.lerp(w.tx, b.x, q); z.z = G.lerp(w.tz, b.z, q); if (z.y <= w.y1) this.land(z, b.x, w.y1, b.z); }
      else if (g.step === 'across') { const time = 0.3 + w.len * 0.16, q = Math.min(1, g.t / time); z.act = ACT.HOP; const s = Math.max(0, (q - 0.12) / 0.88); z.x = G.lerp(g.x, w.tx, s); z.z = G.lerp(g.z, w.tz, s); z.y = G.lerp(g.y, w.y1, s) + 4 * s * (1 - s) * (0.3 + w.len * 0.09 + Math.max(0, w.yc - Math.max(g.y, w.y1))); if (q >= 1) this.land(z, w.tx, w.y1, w.tz); }
      else if (g.step === 'off') { // a step over the edge, then down
        const L = Math.hypot(w.tx - g.x, w.tz - g.z) || 0.01, drop = w.y0 - w.y1, time = Math.sqrt((2 * drop) / 14), out = Math.max(0, L - (Math.hypot(w.tx - w.sx, w.tz - w.sz) - w.e)); g.d = g.d || 0; if (g.d < out) g.d += Math.max(2.2, this.speedOf(z) * 0.8) * k; else { z.act = ACT.HOP; g.v = (g.v || 0) + 14 * dt; z.y -= g.v * dt; g.d = Math.min(L, g.d + (L - out) / time * dt); } z.x = g.x + ((w.tx - g.x) / L) * g.d; z.z = g.z + ((w.tz - g.z) / L) * g.d; if (z.y <= w.y1) this.land(z, w.tx, w.y1, w.tz);
      }
      this.mark(z, now);
    },
    // Hands on the edge: claw at whoever stands there, wait for room, or pull itself over.
    atEdge(z, dt, T) {
      const A = this.A, ACT = G.ZED_ACT, g = z.go, w = g.w, K = z.K, who = this.landing(z, w), can = (t) => Math.hypot(t.x - z.x, t.z - z.z) < K.reach + 0.45 && Math.abs(t.y - w.yc) < 1.4, at = who && !who.zed && can(who) ? who : null; // a player right below a high window is out of reach: down it goes, next to them
      if (z.act === ACT.CLAW) { if (!z.done && z.actT <= 0) { z.done = true; z.actT = 0.3; for (const t of this.targets) if (t === z.prey && t.alive && can(t)) this.bite(z, t); } else if (z.done && z.actT <= 0) { z.act = ACT.CLIMB; z.next = T + K.every - K.windup - 0.3; } return; }
      if (z.act === ACT.FUSE) { if (z.actT <= 0) this.burst(z, null); return; }
      if (T < z.stun) return; const near = at || this.targets.find((t) => t.alive && Math.hypot(t.x - z.x, t.z - z.z) < K.reach + 0.1 && t.y - w.yc < 1.2 && t.y - w.yc > -0.6);
      if (near && z.zed === 'exploder') { this.doing(z, ACT.FUSE, K.windup); return; } if (near && T > z.next && (at || w.kind === 'window')) { z.prey = near; this.doing(z, ACT.CLAW, K.windup); return; }
      if (at) return; if (w.low) { g.held += dt; if (g.held > 1.5) { this.letGo(z); z.grounded = false; } return; } if (who && who.zed) { g.held += dt; if (g.held < 2) return; } // nobody waits for ever
      g.step = 'over'; g.o = 0; g.y = z.y; const slow = z.zed === 'tank', v = this.speedOf(z); g.time = w.kind === 'window' ? (slow ? C.TANK_IN_WINDOW : clamp(2.1 / v, 0.5, 1.15)) : (slow ? 1.9 : clamp(2.1 / v, 0.55, 1.2));
    },
  });
})();
