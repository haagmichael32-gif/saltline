// physics.js - collision world made of upright boxes (optionally yawed), with a uniform grid
// broadphase. Provides ray casts, a cylinder character mover and point queries.
(function () {
  const G = globalThis.G;
  const MOVE = 1, SHOT = 2, SEE = 4, THROW = 8; // THROW: stops grenades. Everything solid has it, except the unseen barriers in the windows of Last Stop
  G.MASK = { MOVE, SHOT, SEE, ALL: 7 };
  const EPS = 1e-9;
  let keys = 0; const key = (e) => (typeof e.id === 'number' ? e.id : e.bodyKey || (e.bodyKey = ++keys + 0.5)); // settles who goes which way when two people are equal in everything else

  class World {
    constructor(x0, z0, w, d, cell = 2) {
      this.x0 = x0; this.z0 = z0; this.cell = cell;
      this.nx = Math.ceil(w / cell); this.nz = Math.ceil(d / cell);
      this.cells = Array.from({ length: this.nx * this.nz }, () => []);
      this.within = null; // the map's limits for people, for maps that have them: (x, z) => is someone allowed to be there?
      this.floor = 0; // where the ground is when nothing else is there. A map with rooms below ground sets it lower
      this.list = []; this.stamp = 0; this.crowd = []; this.lim = []; this.sub = { x: 0, z: 0 }; this.dir = { x: 1, z: 0, d: 0 };
      this.hit = { t: 0, nx: 0, ny: 0, nz: 0, x: 0, y: 0, z: 0, exit: 0, col: null, mat: 'asphalt' };
    }

    // o: {x,y,z (base centre), w,h,d, ry, mat, mask, ref, slope}. slope: how much it climbs per metre along its width, like a handrail (see stairs in map.js).
    // y0 and y1 of a sloping one are its height at the place near() was last asked about; b0 and b1 are its height in the middle and never change.
    add(o) {
      const ry = o.ry || 0;
      const c = {
        x: o.x, z: o.z, y0: o.y, y1: o.y + o.h, hx: o.w / 2, hz: o.d / 2,
        c: Math.cos(ry), s: Math.sin(ry), rot: Math.abs(ry) > 1e-6, mat: o.mat || 'concrete',
        mask: o.mask === undefined ? 7 | THROW : o.mask & MOVE && !o.open ? o.mask | THROW : o.mask, on: true, stamp: 0, k: o.slope || 0, b0: o.y, b1: o.y + o.h, ref: o.ref || null, alb: o.alb || null, id: this.list.length,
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
      if (dy < -EPS) { const t = (this.floor - oy) / dy; if (t >= 0 && t < best) { best = t; ground = true; bny = 1; bexit = t + 100; } }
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
            let ly = oy, ldy = dy, y0 = c.y0, y1 = c.y1; if (c.k) { ly -= c.k * lx; ldy -= c.k * ldx; y0 = c.b0; y1 = c.b1; } // a sloping one: level it, and the ray with it
            let tn = -Infinity, tf = Infinity, ax = 0, sg = 0;
            if (Math.abs(ldx) > EPS) {
              let a = (-c.hx - lx) / ldx, b = (c.hx - lx) / ldx, s = -1; if (a > b) { const q = a; a = b; b = q; s = 1; }
              if (a > tn) { tn = a; ax = 0; sg = s; } if (b < tf) tf = b;
            } else if (lx < -c.hx || lx > c.hx) continue;
            if (Math.abs(ldz) > EPS) {
              let a = (-c.hz - lz) / ldz, b = (c.hz - lz) / ldz, s = -1; if (a > b) { const q = a; a = b; b = q; s = 1; }
              if (a > tn) { tn = a; ax = 2; sg = s; } if (b < tf) tf = b;
            } else if (lz < -c.hz || lz > c.hz) continue;
            if (Math.abs(ldy) > EPS) {
              let a = (y0 - ly) / ldy, b = (y1 - ly) / ldy, s = -1; if (a > b) { const q = a; a = b; b = q; s = 1; }
              if (a > tn) { tn = a; ax = 1; sg = s; } if (b < tf) tf = b;
            } else if (ly < y0 || ly > y1) continue;
            if (tn > tf || tn < 0 || tn >= best) continue; // rays that start inside a box ignore it
            best = tn; bc = c; ground = false; bexit = tf;
            if (ax === 1) { bnx = 0; bny = sg; bnz = 0; if (c.k) { const l = 1 / Math.hypot(1, c.k), n = -sg * c.k * l; bny = sg * l; bnx = n * c.c; bnz = -n * c.s; } }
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
        if (!c.on || !(c.mask & mask) || (!c.k && (y <= c.y0 - pad || y >= c.y1 + pad))) continue;
        let lx = x - c.x, lz = z - c.z;
        if (c.rot) { const a = lx * c.c - lz * c.s; lz = lx * c.s + lz * c.c; lx = a; }
        if (c.k && (y - c.k * lx <= c.b0 - pad || y - c.k * lx >= c.b1 + pad)) continue;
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
          const ddx = lx - qx, ddz = lz - qz; if (c.k) { c.y0 = c.b0 + c.k * qx; c.y1 = c.b1 + c.k * qx; }
          if (ddx * ddx + ddz * ddz < r * r && fn(c, lx, lz, ddx, ddz)) return true;
        }
      }
      return false;
    }

    // Highest support under a disc, not above feet+step.
    ground(x, z, r, limit) {
      let g = this.floor; this._mat = 'asphalt'; this._tire = null;
      this.near(x, z, r, (c) => { if ((c.mask & MOVE) && c.y1 <= limit && c.y1 > g) { g = c.y1; this._mat = c.mat; this._tire = c.tire || null; } });
      return g;
    }
    // Is there room for a cylinder standing at y?
    fits(x, y, z, r, h, step = 0.02) {
      return !this.near(x, z, r, (c) => (c.mask & MOVE) && c.y0 < y + h && c.y1 > y + step);
    }

    // Move a body {x,y,z,vx,vy,vz,r,h,step,grounded} with sliding, stepping and gravity.
    // others: the match's characters. Living ones are solid too, see "people" below.
    move(e, dt, gravity, others) {
      const crowd = others ? this._crowd(e, others, dt) : 0; e.bump = null; if (crowd) this._brace(e);
      const s = this.sub; s.x = e.vx * dt; s.z = e.vz * dt;
      const n = Math.max(1, Math.ceil(Math.hypot(s.x, s.z) / 0.18));
      s.x /= n; s.z /= n; e.blocked = false;
      for (let q = 0; q < n; q++) {
        const x0 = e.x, z0 = e.z; if (crowd) this._limits(e);
        e.x += s.x; e.z += s.z; this._walls(e, s);
        if (!crowd) continue;
        let free = false; for (let it = 0; it < 3 && !free; it++) { free = !this._apart(e, s); if (!free) this._walls(e, s); }
        if (!free && !this._held(e)) { e.x = x0; e.z = z0; } // wedged between a person and a wall: stay put
      }
      if (crowd) this._ease(e, dt);
      // vertical
      const was = e.grounded;
      e.vy -= gravity * dt;
      let ny = e.y + e.vy * dt;
      if (e.vy > 0) {
        this.near(e.x, e.z, e.r * 0.8, (c) => {
          if ((c.mask & MOVE) && c.y0 >= e.y + e.h - 0.05 && c.y0 < ny + e.h) { ny = c.y0 - e.h - 0.001; e.vy = 0; }
        });
      }
      if (crowd) ny = this._heads(e, ny, dt);
      const g = this.ground(e.x, e.z, e.r * 0.75, Math.max(e.y, ny) + e.step);
      e.landV = 0; e.tire = null;
      if (e.vy <= 0 && (ny <= g + 1e-4 || (was && ny - g < e.step))) {
        if (!was) e.landV = -e.vy;
        e.y = g; e.vy = 0; e.grounded = true; e.floorMat = this._mat; e.tire = this._tire; // the loose tyres they stand on, if any: see N.TIRE in rules.js
      } else { e.y = ny; e.grounded = false; }
    }
    // Whoever gets past the limits of the map all the same is put back where they last were inside them.
    keep(e) {
      if (!this.within) return false; if (this.within(e.x, e.z)) { e.inX = e.x; e.inY = e.y; e.inZ = e.z; return false; }
      if (e.inX === undefined) return false; e.x = e.inX; e.y = e.inY; e.z = e.inZ; e.vx = e.vy = e.vz = 0; return true;
    }
    // Push a body out of the walls it touches; s is the rest of its step, which loses the part that points into them.
    _walls(e, s) {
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
          const mn = s.x * nx + s.z * nz; if (mn < 0) { s.x -= mn * nx; s.z -= mn * nz; }
          moved = true;
          return true; // restart with the corrected position
        });
        if (!moved) break;
      }
    }

    /* ---------- people ----------
       Characters are solid to each other: upright cylinders with a rounded top, so nobody can stand on a head.
       A body only ever moves itself, never the other person, and walls always have the last word, so nobody can be
       pushed through anything. If two overlap anyway (lag, someone standing up), neither can go deeper and both ease apart. */
    // Everyone near enough to matter during this step. Only the living count: the dead, spectators and players who left never block.
    _crowd(e, others, dt) {
      const L = this.crowd; L.length = 0; const v = Math.hypot(e.vx, e.vz) * dt + 0.1;
      for (const o of others) {
        if (o === e || !o.alive || Math.abs(o.y - e.y) > 2.4) continue; const legs = o.pr > 0.7 && G.NET.legs(o); if (legs) for (const q of legs) { const x = e.x - q.x, z = e.z - q.z, r = e.r + q.r + v; if (x * x + z * z < r * r) L.push(q); } // somebody lying down is as long as they look
        const dx = e.x - o.x, dz = e.z - o.z, r = e.r + o.r + v + (o.lead ? Math.hypot(o.vx, o.vz) * o.lead : 0);
        if (dx * dx + dz * dz < r * r) L.push(o);
      }
      return L.length;
    }
    // How close to each person e may get in this step: touching, or as close as they already were.
    _limits(e) { const L = this.crowd; for (let i = 0; i < L.length; i++) this.lim[i] = Math.min(G.bodyGap(e, L[i]), Math.hypot(e.x - L[i].x, e.z - L[i].z)); }
    _held(e) { const L = this.crowd; for (let i = 0; i < L.length; i++) if (Math.hypot(e.x - L[i].x, e.z - L[i].z) < this.lim[i] - 1e-3) return false; return true; }
    // Direction from person o to e. Two people on the very same spot pick opposite ways.
    _away(e, o) {
      const a = this.dir; let dx = e.x - o.x, dz = e.z - o.z, d = Math.hypot(dx, dz);
      if (d < 1e-3) { const sp = Math.hypot(e.vx, e.vz); if (sp > 0.5) { dx = e.vx; dz = e.vz; } else { e.spin = (e.spin || 0) + 1; const q = (key(e) > key(o) ? 0 : Math.PI) + (e.spin >> 3) * 0.8; dx = Math.cos(q); dz = Math.sin(q); } a.d = d; d = Math.hypot(dx, dz); } else a.d = d;
      a.x = dx / d; a.z = dz / d; return a;
    }
    // Keep e out of everyone it would walk into, keeping only the part of its speed that goes round them.
    _apart(e, s) {
      let moved = false; const L = this.crowd;
      for (let i = 0; i < L.length; i++) {
        const o = L[i], lim = this.lim[i]; if (Math.hypot(e.x - o.x, e.z - o.z) >= lim - 1e-5) continue;
        const a = this._away(e, o); e.x = o.x + a.x * lim; e.z = o.z + a.z * lim; e.bump = o; moved = true;
        const vo = Math.min(0, o.vx * a.x + o.vz * a.z), vn = e.vx * a.x + e.vz * a.z; if (vn < vo) { e.vx += (vo - vn) * a.x; e.vz += (vo - vn) * a.z; } // someone walking ahead is followed at their pace
        const mn = s.x * a.x + s.z * a.z; if (mn < 0) { s.x -= mn * a.x; s.z -= mn * a.z; }
      }
      return moved;
    }
    // Already overlapping: drift apart at a slow walk, or as fast as the other person is coming. Online players (o.lead) are drawn late, so a deep overlap with them closes a little quicker (o.mx, o.mz: how they are really being drawn).
    _ease(e, dt) {
      const L = this.crowd, x0 = e.x, z0 = e.z; let sx = 0, sz = 0, most = 0, was = 0;
      for (const o of L) { const a = this._away(e, o), deep = G.bodyGap(e, o) - a.d; if (deep < 0.004) continue; was += deep * deep; const v = Math.min(deep, G.clamp(Math.max(o.vx * a.x + o.vz * a.z, (o.mx || 0) * a.x + (o.mz || 0) * a.z), 1.5 + (o.lead ? deep * 3 : 0), 9.5) * dt); most = Math.max(most, v); sx += a.x * v; sz += a.z * v; }
      if (!was) return; const l = Math.hypot(sx, sz), k = l > most ? most / l : 1; e.x += sx * k; e.z += sz * k; const s = this.sub; s.x = s.z = 0; this._walls(e, s);
      let left = 0; for (const o of L) { const deep = G.bodyGap(e, o) - Math.hypot(e.x - o.x, e.z - o.z); if (deep > 0) left += deep * deep; } if (left > was) { e.x = x0; e.z = z0; } // only ever towards more room
    }
    // Online, other players are drawn a moment late. Someone running at you is really closer than they look, so stop
    // running into them early enough that they never appear to pass through you. o.lead = how late, in seconds.
    _brace(e) {
      for (const o of this.crowd) {
        const sp = o.lead ? Math.hypot(o.vx, o.vz) : 0; if (sp < 1.5) continue; const rx = e.x - o.x, rz = e.z - o.z, d = Math.hypot(rx, rz), gap = G.bodyGap(e, o); if (gap < 0.2 || d <= gap) continue;
        const ux = o.vx / sp, uz = o.vz / sp, along = rx * ux + rz * uz, t = Math.min(along, sp * o.lead); if (along <= 0 || Math.hypot(rx - ux * t, rz - uz * t) >= gap) continue;
        const vn = (e.vx * rx + e.vz * rz) / d; if (vn < 0 && this.clear(e.x, e.y + 0.6, e.z, o.x, o.y + 0.6, o.z, MOVE)) { e.vx -= vn * rx / d; e.vz -= vn * rz / d; e.bump = o; }
      }
    }
    // Heads: coming down on someone slides you off to the side, and jumping up under someone's feet stops you.
    _heads(e, ny, dt) {
      let on = false;
      for (const o of this.crowd) {
        const R = e.r + o.r, a = this._away(e, o); if (a.d >= R) continue; const cap = Math.sqrt(R * R - a.d * a.d) - R;
        if (e.y + e.h / 2 >= o.y + o.h / 2) {
          if (e.grounded || e.y <= o.y + o.h - R || e.headT > 0.9) continue; const top = Math.min(o.y + o.h + cap, e.y); if (ny >= top) continue;
          on = true; ny = top; if (e.vy < 0) e.vy = 0; let nx = a.x, nz = a.z;
          if (e.blocked && nx * e.bnx + nz * e.bnz < -0.2) { const k = -e.bnz * nx + e.bnx * nz, q = Math.abs(k) > 0.05 ? Math.sign(k) : key(e) & 1 ? 1 : -1; nx = -e.bnz * q; nz = e.bnx * q; } // a wall is in the way: go along it
          const want = 2.8 + G.clamp(o.vx * nx + o.vz * nz, 0, 2), vn = e.vx * nx + e.vz * nz; if (vn < want) { const most = Math.max(want, Math.hypot(e.vx, e.vz)); e.vx += (want - vn) * nx; e.vz += (want - vn) * nz; const k = most / Math.hypot(e.vx, e.vz); if (k < 1) { e.vx *= k; e.vz *= k; } }
        } else if (e.vy > 0 && o.y > e.y + e.h - R) { const top = Math.max(o.y - e.h - cap, e.y); if (ny > top) { ny = top; e.vy = 0; } }
      }
      e.headT = on ? (e.headT || 0) + dt : e.grounded ? 0 : e.headT || 0; return ny;
    }
  }
  G.World = World;

  // How far apart two characters' centres must be at their present heights: both radii, less near the top of a head, 0 when one is above the other.
  G.bodyGap = (a, b) => {
    const R = a.r + b.r, up = a.y + a.h / 2 >= b.y + b.h / 2 ? a : b, low = up === a ? b : a, k = up.y - (low.y + low.h - R);
    return k <= 0 ? R : k >= R ? 0 : Math.sqrt(R * R - k * k);
  };
  // Is a character's place free of everyone else?
  G.roomAt = (others, who, x, y, z, room = 0.75) => { for (const o of others) if (o !== who && o.alive && Math.abs(o.y - y) < 1.9 && Math.hypot(o.x - x, o.z - z) < room) return false; return true; };

  // A free place on or next to a spawn spot, never inside someone who is already there.
  G.spawnAt = (W, s, others) => {
    for (let i = 0; i < 24; i++) { const r = i < 12 ? 0.4 : 1.1, x = s.x + G.rand(-r, r), z = s.z + G.rand(-r, r); if (G.roomAt(others, null, x, s.y, z, 1) && W.fits(x, s.y, z, 0.34, 1.78, 0.46) && Math.abs(W.ground(x, z, 0.25, s.y + 0.46) - s.y) < 0.2) return { x, z }; }
    return { x: s.x, z: s.z };
  };

  // Bots look a step ahead and go round people instead of into them. w = {x, z, s} is where the bot wants to go (direction, speed) and is
  // changed in place. Returns the person in the way once that has not worked for a while, so the bot can pick another way.
  G.giveWay = (W, e, others, w, dt) => {
    const going = w.s > 0.3, rx = -w.z, rz = w.x; let ax = 0, az = 0, s = 0, way = null;
    const spot = (x, z, r) => W.fits(e.x + x * r, e.y, e.z + z * r, 0.33, 1.7, 0.46) && W.ground(e.x + x * r, e.z + z * r, 0.2, e.y + 0.46) > e.y - 0.7, open = (x, z) => spot(x, z, 0.45) || spot(x, z, 0.2);
    for (const o of others) {
      if (o === e || !o.alive || Math.abs(o.y - e.y) > 1.5) continue; const dx = o.x - e.x, dz = o.z - e.z, d = Math.hypot(dx, dz); if (d > 1.9 || d < 1e-3) continue;
      if (going) {
        const f = dx * w.x + dz * w.z, l = dx * rx + dz * rz; if (f < 0.05 || Math.abs(l) > 0.74) continue;
        if (o.vx * w.x + o.vz * w.z > w.s * 0.8) continue; // ahead of us and going the same way
        if (!(e.sideT > 0)) { e.side = l > 0.3 ? -1 : 1; e.sideT = 0.5; } // both keep right unless the other is clearly on that side
        if (!open(rx * e.side, rz * e.side)) { if (open(-rx * e.side, -rz * e.side)) { e.side = -e.side; e.sideT = 0.5; } else { way = o; continue; } }
        const k = e.side * G.clamp((1.9 - d) / 0.9, 0.15, 1.1); ax += rx * k; az += rz * k; way = o;
      } else { // standing about: step aside for someone coming this way, and do not crowd anyone
        const sp = Math.hypot(o.vx, o.vz), c = -(o.vx * dx + o.vz * dz) / d;
        const px = -o.vz / sp, pz = o.vx / sp, l = -dx * px - dz * pz; if (c > 1 && Math.abs(l) < 0.85) { let q = Math.sign(l) || 1; if (!open(px * q, pz * q)) q = -q; ax += px * q; az += pz * q; s = Math.max(s, 2.4); } else if (d < 0.9) { ax -= dx / d; az -= dz / d; s = Math.max(s, 1.5 * (0.9 - d) / 0.22); }
      }
    }
    e.sideT = (e.sideT || 0) - dt;
    if (going) {
      const slow = way && e.bump && Math.hypot(e.vx, e.vz) < w.s * 0.35, was = e.jamT || 0; e.jamT = slow ? was + dt : Math.max(0, was - dt * 1.5); if (e.jamT > 0.45 && was <= 0.45) { e.side = Math.random() < 0.5 ? 1 : -1; e.sideT = 0.7; }
      if (ax || az) { const x = w.x + ax, z = w.z + az, l = Math.hypot(x, z) || 1; w.x = x / l; w.z = z / l; }
    } else { e.jamT = 0; const l = Math.hypot(ax, az); if (l > 0.01) { w.x = ax / l; w.z = az / l; w.s = Math.min(2.4, s); } }
    if (going && way && e.jamT > (key(e) < key(way) || Math.hypot(way.vx, way.vz) < 0.3 ? 0.9 : 1.8)) { e.jamT = 0; return way; }
    return null;
  };
  // Somewhere a few steps back with room for others to get by, away from the person in the way.
  G.sideRoom = (nav, W, e, o) => {
    let best = null, bs = -1e9; const dx = o.x - e.x, dz = o.z - e.z, d = Math.hypot(dx, dz) || 1;
    for (let i = 0; i < 16; i++) { const a = i * 0.785 + (i > 7 ? 0.39 : 0), r = i > 7 ? 4.5 : 2.4, x = e.x + Math.cos(a) * r, z = e.z + Math.sin(a) * r, n = nav.nearest(x, e.y, z, 1); if (n < 0 || Math.abs(nav.Y[n] - e.y) > 1.2 || Math.hypot(nav.X[n] - x, nav.Z[n] - z) > 0.9) continue;
      const back = -(Math.cos(a) * dx + Math.sin(a) * dz) / d; if (back < -0.3 || !W.clear(e.x, e.y + 0.6, e.z, nav.X[n], nav.Y[n] + 0.6, nav.Z[n], MOVE)) continue; let free = 0; for (let k = 0; k < 8; k++) if (nav.links[n * 8 + k] >= 0) free++; const s = free * 2 + back * 2 - r * 0.5; if (s > bs) { bs = s; best = nav.at(n); } }
    return best;
  };

  // One physics step of a thrown grenade {x,y,z,vx,vy,vz,rest}. The online server runs the same code.
  G.nadeStep = (W, n, dt, onGlass, onBounce) => {
    let left = dt; n.vy -= 11.5 * dt;
    for (let k = 0; k < 3 && left > 1e-4; k++) {
      const sp = Math.hypot(n.vx, n.vy, n.vz); if (sp < 0.01) break; const h = W.ray(n.x, n.y, n.z, n.vx / sp, n.vy / sp, n.vz / sp, sp * left + 0.05, THROW | SHOT);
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

// how a bullet travels: its speed, its fall, what it goes through and where it stops. The server and the browser both use it,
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
