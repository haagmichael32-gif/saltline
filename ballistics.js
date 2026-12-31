// ballistics.js - how a bullet travels: its speed, its fall, what it goes through and where it stops. The server and the browser both use it,
// so a shot takes exactly the same path for everyone. The numbers of every gun are in gun-settings.js.
//
// The whole path is worked out when the shot is fired, as a row of short straight legs that follow the curve to within a few millimetres. Every leg is tested
// against the walls over its full length, and the next one starts where it ends, so even the fastest bullet cannot skip anything. People and zombies move while
// the bullet is on its way, so they are tested later, leg by leg, at the moment it gets there (combat.js on the screen, arena.js on the server).
(function () {
  const G = globalThis.G, SHOT = G.MASK.SHOT, OVER = 0.01; // legs look this much further than they reach, so nothing falls between two of them
  G.BULLET_RANGE = 420; // metres

  // How far it is to the way out of box c from a point inside it.
  const wayOut = (c, x, y, z, dx, dy, dz) => { let lx = x - c.x, lz = z - c.z, ex = dx, ez = dz; if (c.rot) { const a = lx * c.c - lz * c.s; lz = lx * c.s + lz * c.c; lx = a; const e = dx * c.c - dz * c.s; ez = dx * c.s + dz * c.c; ex = e; } const f = (p, h, d) => (Math.abs(d) < 1e-9 ? Infinity : ((d > 0 ? h : -h) - p) / d); return Math.min(f(lx, c.hx, ex), f(lz, c.hz, ez), dy > 1e-9 ? (c.y1 - y) / dy : dy < -1e-9 ? (c.y0 - y) / dy : Infinity); };
  // Returns the legs. t, T: when it starts and how long it takes. x..dz, len: the line. dist: metres flown before it. power: what is left of the damage. wall: has it been through one?
  // end: what is at its end. 'glass' and 'pass' (a thin wall) let it through, 'barrel' and 'stop' do not; without one it just flies on.
  G.flight = (W, ox, oy, oz, dx, dy, dz, w) => {
    const v = w.speed, g = w.gravity, vx = dx * v, vz = dz * v, vy = dy * v + 0.5 * g * (w.zero / v); // pointed up just enough to cross the line of the sights at w.zero metres
    const step = Math.min(0.05, Math.sqrt(0.03 / Math.max(g, 0.01))), out = []; let t = 0, x = ox, y = oy, z = oz, dist = 0, power = 1, went = 0;
    while (dist < G.BULLET_RANGE && out.length < 90) {
      const uy = vy - g * t, X = vx * step, Y = uy * step - 0.5 * g * step * step, Z = vz * step, l = Math.hypot(X, Y, Z), ex = X / l, ey = Y / l, ez = Z / l, sp = l / step;
      const r = W.ray(x, y, z, ex, ey, ez, l + OVER, SHOT), len = r ? r.t : l, L = { t, T: len / sp, x, y, z, dx: ex, dy: ey, dz: ez, len, dist, power, wall: went > 0 && power < 1, end: null }; out.push(L); dist += len; t += L.T;
      if (!r) { x += X; y += Y; z += Z; continue; }
      const h = { t: r.t, x: r.x, y: r.y, z: r.z, nx: r.nx, ny: r.ny, nz: r.nz, exit: r.exit, col: r.col, mat: r.mat }, ref = r.col && r.col.ref, ext = r.exit - r.t; let on = 0; L.end = { k: 'stop', h };
      if (ref && ref.kind === 'glass') { L.end.k = 'glass'; power *= 0.95; on = 0.05; } else if (ref && ref.kind === 'barrel') { L.end.k = 'barrel'; break; } else if (ref && ref.kind === 'bar') break; /* the bars of a railing stop it */
      else if (r.col && ext <= (G.THIN[r.mat] || 0) && power >= 0.4) { L.end.k = 'pass'; power *= 0.6; on = ext + 0.02; dist += ext; } else break;
      let c, solid = false; x = h.x + ex * on; y = h.y + ey * on; z = h.z + ez * on; // a thin wall may have something else right behind it: only thin things let it through, and the ground never does
      for (let i = 0; !solid && i < 4 && (c = W.inside(x, y, z, SHOT)); i++) { const far = wayOut(c, x, y, z, ex, ey, ez); if (c.ref && c.ref.kind === 'glass') break; if (far > (G.THIN[c.mat] || 0) || (c.ref && (c.ref.kind === 'barrel' || c.ref.kind === 'bar')) || i === 3) solid = true; else { on += far + 0.02; dist += far; x += ex * (far + 0.02); y += ey * (far + 0.02); z += ez * (far + 0.02); } }
      if (solid || y <= W.floor) { L.end.k = 'stop'; break; } if (++went > 3) { L.end.k = 'stop'; break; } t += on / sp; L.end.x = x; L.end.y = y; L.end.z = z;
    }
    return out;
  };

  // Moves bullet b on by dt seconds. b: { path, k: which leg, t: seconds since it was fired, clear: metres since the last wall }.
  // meet(L, from, len, back) looks for people on that part of the leg and returns true if the bullet ends there; `back` is how far behind it is still open,
  // because someone may have stepped onto the bullet since the last time. land(L) is told about every wall it reaches. Returns false once the bullet is gone.
  const BACK = 0.5;
  G.flyOn = (b, dt, meet, land) => {
    const T = b.t + dt;
    for (;;) {
      const L = b.path[b.k], sp = L.len / Math.max(L.T, 1e-9), from = Math.max(0, (b.t - L.t) * sp), to = T >= L.t + L.T ? L.len : (T - L.t) * sp;
      if (to > from || (L.len === 0 && T >= L.t)) { if (meet && meet(L, from, to - from, Math.min(BACK, b.clear))) return false; b.clear += to - from; }
      if (T < L.t + L.T) { b.t = T; return true; }
      b.t = L.t + L.T; if (L.end) { land(L); b.clear = 0; if (L.end.k === 'stop' || L.end.k === 'barrel') return false; } if (++b.k >= b.path.length) return false; if (b.path[b.k].t > T) { b.t = T; return true; }
    }
  };
  // Where a bullet is, t seconds after it was fired.
  G.bulletAt = (path, t, out) => { let L = path[0]; for (const q of path) { if (q.t > t) break; L = q; } const s = L.T > 0 ? Math.min(1, Math.max(0, (t - L.t) / L.T)) * L.len : L.len; out.x = L.x + L.dx * s; out.y = L.y + L.dy * s; out.z = L.z + L.dz * s; out.dx = L.dx; out.dy = L.dy; out.dz = L.dz; out.dist = L.dist + s; return out; };
  // How far a bullet is above (+) or below (-) the line of the sights after d metres.
  G.bulletDrop = (w, d) => { const t = d / w.speed; return 0.5 * w.gravity * t * (w.zero / w.speed - t); };
  // For AI soldiers: how much higher to aim to hit something d metres away, and how long the bullet takes to get there.
  G.holdOver = (w, d) => -G.bulletDrop(w, d); G.flightTime = (w, d) => d / w.speed;
})();
