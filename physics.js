// physics.js - collision world made of upright boxes (optionally yawed), with a uniform grid
// broadphase. Provides ray casts, a cylinder character mover and point queries.
(function () {
  const G = globalThis.G;
  const MOVE = 1, SHOT = 2, SEE = 4;
  G.MASK = { MOVE, SHOT, SEE, ALL: 7 };
  const EPS = 1e-9;

  class World {
    constructor(x0, z0, w, d, cell = 2) {
      this.x0 = x0; this.z0 = z0; this.cell = cell;
      this.nx = Math.ceil(w / cell); this.nz = Math.ceil(d / cell);
      this.cells = Array.from({ length: this.nx * this.nz }, () => []);
      this.list = []; this.stamp = 0;
      this.hit = { t: 0, nx: 0, ny: 0, nz: 0, x: 0, y: 0, z: 0, exit: 0, col: null, mat: 'asphalt' };
    }

    // o: {x,y,z (base centre), w,h,d, ry, mat, mask, ref}
    add(o) {
      const ry = o.ry || 0;
      const c = {
        x: o.x, z: o.z, y0: o.y, y1: o.y + o.h, hx: o.w / 2, hz: o.d / 2,
        c: Math.cos(ry), s: Math.sin(ry), rot: Math.abs(ry) > 1e-6, mat: o.mat || 'concrete',
        mask: o.mask === undefined ? 7 : o.mask, on: true, stamp: 0, ref: o.ref || null, alb: o.alb || null, id: this.list.length,
      };
      if (c.rot) {
        c.ex = Math.abs(c.hx * c.c) + Math.abs(c.hz * c.s);
        c.ez = Math.abs(c.hx * c.s) + Math.abs(c.hz * c.c);
      } else { c.ex = c.hx; c.ez = c.hz; }
      this.list.push(c);
      const a = this.ci(c.x - c.ex), b = this.ci(c.x + c.ex), e = this.cj(c.z - c.ez), f = this.cj(c.z + c.ez);
      for (let j = e; j <= f; j++) for (let i = a; i <= b; i++) this.cells[j * this.nx + i].push(c);
      return c;
    }
    ci(x) { return G.clamp(Math.floor((x - this.x0) / this.cell), 0, this.nx - 1); }
    cj(z) { return G.clamp(Math.floor((z - this.z0) / this.cell), 0, this.nz - 1); }

    // Closest hit along a unit ray; returns the shared hit record or null.
    ray(ox, oy, oz, dx, dy, dz, max, mask = SHOT) {
      const h = this.hit;
      let best = max, bc = null, bnx = 0, bny = 0, bnz = 0, bexit = 0, ground = false;
      if (dy < -EPS) { const t = -oy / dy; if (t >= 0 && t < best) { best = t; ground = true; bny = 1; bexit = t + 100; } }
      const cell = this.cell, nx = this.nx, nz = this.nz;
      // clip to the grid
      let t0 = 0, t1 = best;
      const gx0 = this.x0, gx1 = this.x0 + nx * cell, gz0 = this.z0, gz1 = this.z0 + nz * cell;
      if (Math.abs(dx) > EPS) { let a = (gx0 - ox) / dx, b = (gx1 - ox) / dx; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b; } else if (ox < gx0 || ox > gx1) t1 = -1;
      if (Math.abs(dz) > EPS) { let a = (gz0 - oz) / dz, b = (gz1 - oz) / dz; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b; } else if (oz < gz0 || oz > gz1) t1 = -1;
      if (t0 <= t1) {
        const st = ++this.stamp;
        const px = ox + dx * (t0 + 1e-6), pz = oz + dz * (t0 + 1e-6);
        let i = this.ci(px), j = this.cj(pz);
        const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
        const tdx = Math.abs(dx) > EPS ? cell / Math.abs(dx) : Infinity, tdz = Math.abs(dz) > EPS ? cell / Math.abs(dz) : Infinity;
        let tx = Math.abs(dx) > EPS ? (gx0 + (i + (dx > 0 ? 1 : 0)) * cell - ox) / dx : Infinity;
        let tz = Math.abs(dz) > EPS ? (gz0 + (j + (dz > 0 ? 1 : 0)) * cell - oz) / dz : Infinity;
        for (;;) {
          const cl = this.cells[j * nx + i];
          for (let k = 0; k < cl.length; k++) {
            const c = cl[k];
            if (c.stamp === st || !c.on || !(c.mask & mask)) continue;
            c.stamp = st;
            let lx = ox - c.x, lz = oz - c.z, ldx = dx, ldz = dz;
            if (c.rot) {
              const a = lx * c.c - lz * c.s, b = lx * c.s + lz * c.c; lx = a; lz = b;
              const e = dx * c.c - dz * c.s, f = dx * c.s + dz * c.c; ldx = e; ldz = f;
            }
            let tn = -Infinity, tf = Infinity, ax = 0, sg = 0;
            if (Math.abs(ldx) > EPS) {
              let a = (-c.hx - lx) / ldx, b = (c.hx - lx) / ldx, s = -1; if (a > b) { const q = a; a = b; b = q; s = 1; }
              if (a > tn) { tn = a; ax = 0; sg = s; } if (b < tf) tf = b;
            } else if (lx < -c.hx || lx > c.hx) continue;
            if (Math.abs(ldz) > EPS) {
              let a = (-c.hz - lz) / ldz, b = (c.hz - lz) / ldz, s = -1; if (a > b) { const q = a; a = b; b = q; s = 1; }
              if (a > tn) { tn = a; ax = 2; sg = s; } if (b < tf) tf = b;
            } else if (lz < -c.hz || lz > c.hz) continue;
            if (Math.abs(dy) > EPS) {
              let a = (c.y0 - oy) / dy, b = (c.y1 - oy) / dy, s = -1; if (a > b) { const q = a; a = b; b = q; s = 1; }
              if (a > tn) { tn = a; ax = 1; sg = s; } if (b < tf) tf = b;
            } else if (oy < c.y0 || oy > c.y1) continue;
            if (tn > tf || tn < 0 || tn >= best) continue; // rays that start inside a box ignore it
            best = tn; bc = c; ground = false; bexit = tf;
            if (ax === 1) { bnx = 0; bny = sg; bnz = 0; }
            else {
              const nlx = ax === 0 ? sg : 0, nlz = ax === 2 ? sg : 0;
              bny = 0;
              if (c.rot) { bnx = nlx * c.c + nlz * c.s; bnz = -nlx * c.s + nlz * c.c; } else { bnx = nlx; bnz = nlz; }
            }
          }
          const tn = tx < tz ? tx : tz;
          if (tn > t1 || tn >= best) break;
          if (tx < tz) { i += si; tx += tdx; if (i < 0 || i >= nx) break; } else { j += sj; tz += tdz; if (j < 0 || j >= nz) break; }
        }
      }
      if (!bc && !ground) return null;
      h.t = best; h.nx = bnx; h.ny = bny; h.nz = bnz; h.col = bc; h.exit = bexit;
      h.x = ox + dx * best; h.y = oy + dy * best; h.z = oz + dz * best;
      h.mat = bc ? bc.mat : 'asphalt';
      return h;
    }

    // True when nothing in `mask` blocks the segment.
    clear(ax, ay, az, bx, by, bz, mask = SEE) {
      const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz);
      if (l < 1e-5) return true;
      return !this.ray(ax, ay, az, dx / l, dy / l, dz / l, l - 0.01, mask);
    }

    inside(x, y, z, mask = 7, pad = 0) {
      const cl = this.cells[this.cj(z) * this.nx + this.ci(x)];
      for (const c of cl) {
        if (!c.on || !(c.mask & mask) || y <= c.y0 - pad || y >= c.y1 + pad) continue;
        let lx = x - c.x, lz = z - c.z;
        if (c.rot) { const a = lx * c.c - lz * c.s; lz = lx * c.s + lz * c.c; lx = a; }
        if (Math.abs(lx) < c.hx + pad && Math.abs(lz) < c.hz + pad) return c;
      }
      return null;
    }

    // Visit colliders whose footprint is within r of (x,z). fn returns true to stop.
    near(x, z, r, fn) {
      const a = this.ci(x - r), b = this.ci(x + r), e = this.cj(z - r), f = this.cj(z + r), st = ++this.stamp;
      for (let j = e; j <= f; j++) for (let i = a; i <= b; i++) {
        const cl = this.cells[j * this.nx + i];
        for (let k = 0; k < cl.length; k++) {
          const c = cl[k];
          if (c.stamp === st || !c.on) continue;
          c.stamp = st;
          let lx = x - c.x, lz = z - c.z;
          if (c.rot) { const p = lx * c.c - lz * c.s; lz = lx * c.s + lz * c.c; lx = p; }
          const qx = G.clamp(lx, -c.hx, c.hx), qz = G.clamp(lz, -c.hz, c.hz);
          const ddx = lx - qx, ddz = lz - qz;
          if (ddx * ddx + ddz * ddz < r * r && fn(c, lx, lz, ddx, ddz)) return true;
        }
      }
      return false;
    }

    // Highest support under a disc, not above feet+step.
    ground(x, z, r, limit) {
      let g = 0; this._mat = 'asphalt';
      this.near(x, z, r, (c) => { if ((c.mask & MOVE) && c.y1 <= limit && c.y1 > g) { g = c.y1; this._mat = c.mat; } });
      return g;
    }
    // Is there room for a cylinder standing at y?
    fits(x, y, z, r, h, step = 0.02) {
      return !this.near(x, z, r, (c) => (c.mask & MOVE) && c.y0 < y + h && c.y1 > y + step);
    }

    // Move a body {x,y,z,vx,vy,vz,r,h,step,grounded} with sliding, stepping and gravity.
    move(e, dt, gravity) {
      let mx = e.vx * dt, mz = e.vz * dt;
      const n = Math.max(1, Math.ceil(Math.hypot(mx, mz) / 0.18));
      mx /= n; mz /= n; e.blocked = false;
      for (let q = 0; q < n; q++) {
        e.x += mx; e.z += mz;
        for (let it = 0; it < 3; it++) {
          let moved = false;
          this.near(e.x, e.z, e.r, (c, lx, lz, ddx, ddz) => {
            if (!(c.mask & MOVE) || c.y1 <= e.y + e.step || c.y0 >= e.y + e.h) return;
            let nx, nz, pen;
            const d = Math.hypot(ddx, ddz);
            if (d > 1e-6) { nx = ddx / d; nz = ddz / d; pen = e.r - d; }
            else { // centre is inside: leave through the nearest face
              const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz);
              if (px < pz) { nx = lx < 0 ? -1 : 1; nz = 0; pen = px + e.r; } else { nx = 0; nz = lz < 0 ? -1 : 1; pen = pz + e.r; }
            }
            if (c.rot) { const a = nx * c.c + nz * c.s; nz = -nx * c.s + nz * c.c; nx = a; }
            e.x += nx * (pen + 1e-4); e.z += nz * (pen + 1e-4);
            const vn = e.vx * nx + e.vz * nz;
            if (vn < 0) { e.vx -= vn * nx; e.vz -= vn * nz; e.blocked = true; e.bnx = nx; e.bnz = nz; }
            const mn = mx * nx + mz * nz; if (mn < 0) { mx -= mn * nx; mz -= mn * nz; }
            moved = true;
            return true; // restart with the corrected position
          });
          if (!moved) break;
        }
      }
      // vertical
      const was = e.grounded;
      e.vy -= gravity * dt;
      let ny = e.y + e.vy * dt;
      if (e.vy > 0) {
        this.near(e.x, e.z, e.r * 0.8, (c) => {
          if ((c.mask & MOVE) && c.y0 >= e.y + e.h - 0.05 && c.y0 < ny + e.h) { ny = c.y0 - e.h - 0.001; e.vy = 0; }
        });
      }
      const g = this.ground(e.x, e.z, e.r * 0.75, Math.max(e.y, ny) + e.step);
      e.landV = 0;
      if (e.vy <= 0 && (ny <= g + 1e-4 || (was && ny - g < e.step))) {
        if (!was) e.landV = -e.vy;
        e.y = g; e.vy = 0; e.grounded = true; e.floorMat = this._mat;
      } else { e.y = ny; e.grounded = false; }
    }
  }
  G.World = World;

  // One physics step of a thrown grenade {x,y,z,vx,vy,vz,rest}. The online server runs the same code.
  G.nadeStep = (W, n, dt, onGlass, onBounce) => {
    let left = dt; n.vy -= 11.5 * dt;
    for (let k = 0; k < 3 && left > 1e-4; k++) {
      const sp = Math.hypot(n.vx, n.vy, n.vz); if (sp < 0.01) break; const h = W.ray(n.x, n.y, n.z, n.vx / sp, n.vy / sp, n.vz / sp, sp * left + 0.05, MOVE | SHOT);
      if (!h) { n.x += n.vx * left; n.y += n.vy * left; n.z += n.vz * left; break; }
      const ref = h.col && h.col.ref; if (ref && ref.kind === 'glass' && sp > 5) { onGlass(ref, h, sp); n.vx *= 0.8; n.vz *= 0.8; continue; }
      const t = Math.max(0, h.t - 0.05) / sp; n.x += n.vx * t; n.y += n.vy * t; n.z += n.vz * t; left -= t + 1e-4; const vn = n.vx * h.nx + n.vy * h.ny + n.vz * h.nz;
      if (vn < 0) { const e = 1.42; n.vx = (n.vx - e * vn * h.nx) * 0.72; n.vy = (n.vy - e * vn * h.ny) * 0.78; n.vz = (n.vz - e * vn * h.nz) * 0.72; if (-vn > 0.9 && onBounce) onBounce(-vn); }
      if (h.ny > 0.7 && Math.hypot(n.vx, n.vz) < 0.35 && Math.abs(n.vy) < 0.6) { n.rest = true; break; }
    }
  };
  // Solid shapes of breakable windows and barrels, used by the level and by the online server.
  G.glassBox = (q, ref) => ({ x: q.x, y: q.y, z: q.z, w: q.axis === 'x' ? q.w : 0.06, h: q.h, d: q.axis === 'x' ? 0.06 : q.w, mat: 'glass', mask: MOVE | SHOT, ref });
  G.barrelBox = (q, ref) => ({ x: q.x, y: q.y, z: q.z, w: 0.54, h: 0.88, d: 0.54, mat: 'metal', ref });

  // Ray against a capsule (a-b, radius r). Returns distance or -1.
  G.rayCapsule = (ox, oy, oz, dx, dy, dz, ax, ay, az, bx, by, bz, r) => {
    const bax = bx - ax, bay = by - ay, baz = bz - az, oax = ox - ax, oay = oy - ay, oaz = oz - az;
    const baba = bax * bax + bay * bay + baz * baz, bard = bax * dx + bay * dy + baz * dz;
    const baoa = bax * oax + bay * oay + baz * oaz, rdoa = dx * oax + dy * oay + dz * oaz;
    const oaoa = oax * oax + oay * oay + oaz * oaz;
    const a = baba - bard * bard; let b = baba * rdoa - baoa * bard; let c = baba * oaoa - baoa * baoa - r * r * baba;
    let h = b * b - a * c;
    if (h >= 0) {
      const t = a > 1e-8 ? (-b - Math.sqrt(h)) / a : -1; const y = baoa + t * bard;
      if (a > 1e-8 && y > 0 && y < baba) return t;
      const top = a > 1e-8 ? y > 0 : bard < 0;
      const cx = top ? ox - bx : oax, cy = top ? oy - by : oay, cz = top ? oz - bz : oaz;
      b = dx * cx + dy * cy + dz * cz; c = cx * cx + cy * cy + cz * cz - r * r; h = b * b - c;
      if (h > 0) return -b - Math.sqrt(h);
    }
    return -1;
  };
})();
