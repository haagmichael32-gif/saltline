// effects.js - particles, decals, tracers, casings, dynamic lights and ambient life.
(function () {
  const G = globalThis.G, T = globalThis.THREE;
  const S = { PUFF: 0, FLAME: 4, STAR: 6, DOT: 8, STREAK: 9, CHIP: 10, RING: 11, DROPS: 12, FEATHER: 14, STAR4: 15 };

  class Pool { // camera-facing quads updated on the CPU, drawn with one call
    constructor(scene, cap, add) {
      this.cap = cap; this.n = 0; this.add = add; const q = new T.PlaneGeometry(1, 1), g = new T.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
      const A = (n) => { const a = new T.InstancedBufferAttribute(new Float32Array(cap * n), n); a.setUsage(T.DynamicDrawUsage); return a; };
      this.aP = A(4); this.aC = A(4); this.aV = A(4); this.aR = A(2); g.setAttribute('iP', this.aP); g.setAttribute('iC', this.aC); g.setAttribute('iV', this.aV); g.setAttribute('iR', this.aR); g.instanceCount = 0; this.g = g;
      this.p = Array.from({ length: cap }, () => ({}));
      const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending, uniforms: { t: { value: G.tex.particles } },
        vertexShader: `attribute vec4 iP,iC,iV; attribute vec2 iR; varying vec2 vUv; varying vec4 vC;
          void main(){ vec4 mv = viewMatrix*vec4(iP.xyz,1.); vec2 c = position.xy*iP.w;
            if (iV.w > 0.) { vec2 d = (viewMatrix*vec4(iV.xyz,0.)).xy; float l = length(d); d = l>1e-4 ? d/l : vec2(1.,0.); vec3 vd=(viewMatrix*vec4(iV.xyz,0.)).xyz; vec2 s = vec2(position.x*iV.w*max(.12,l/max(length(vd),1e-4)), c.y); mv.xy += d*s.x + vec2(-d.y,d.x)*s.y; mv.z += position.x*iV.w*vd.z/max(length(vd),1e-4); }
            else { float a = iR.x, k = cos(a), s = sin(a); mv.xy += vec2(c.x*k-c.y*s, c.x*s+c.y*k); }
            gl_Position = projectionMatrix*mv; float cell = iR.y; vUv = (vec2(mod(cell,4.), 3.-floor(cell/4.)) + uv*.96+.02)/4.; vC = iC; }`,
        fragmentShader: 'uniform sampler2D t; varying vec2 vUv; varying vec4 vC; void main(){ vec4 c = texture2D(t,vUv)*vC; if (c.a < .004) discard; gl_FragColor = c; }' });
      this.mesh = new T.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 9 : 8; scene.add(this.mesh);
    }
    emit(o) {
      if (this.n >= this.cap) return null; const p = this.p[this.n++];
      p.x = o.x; p.y = o.y; p.z = o.z; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0; p.age = -(o.delay || 0); p.life = o.life || 1; p.s0 = o.size || 0.2; p.s1 = o.size1 === undefined ? p.s0 : o.size1;
      p.rot = o.rot === undefined ? Math.random() * 6.28 : o.rot; p.spin = o.spin || 0; p.r = o.r === undefined ? 1 : o.r; p.g = o.g === undefined ? p.r : o.g; p.b = o.b === undefined ? p.g : o.b; p.a = o.a === undefined ? 1 : o.a; p.cell = o.cell || 0; p.drag = o.drag || 0; p.grav = o.grav || 0; p.fin = o.fin || 0; p.st = o.stretch || 0; p.floor = o.floor; p.cool = o.cool || 0; p.ride = o.ride || null; return p;
    }
    update(dt) {
      const P = this.aP.array, C = this.aC.array, V = this.aV.array, R = this.aR.array; let i = 0;
      while (i < this.n) {
        const p = this.p[i], r = p.ride; p.age += dt; if (r) { if (r.over) p.age = p.life; else { p.age = 1e-4; p.x = r.px; p.y = r.py; p.z = r.pz; p.vx = r.vx; p.vy = r.vy; p.vz = r.vz; p.st = r.stretch; p.s0 = p.s1 = r.size; } } // carried along by a bullet
        if (p.age >= p.life) { const l = this.p[--this.n]; this.p[this.n] = p; this.p[i] = l; continue; }
        const live = p.age > 0;
        if (live && !r) { p.vy -= p.grav * dt; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt; if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vy *= -0.3; p.vx *= 0.5; p.vz *= 0.5; p.spin *= 0.4; } }
        const t = Math.max(0, p.age) / p.life, e = 1 - (1 - t) * (1 - t), fade = (p.fin ? Math.min(1, t / p.fin) : 1) * (1 - t * t), k = p.cool ? 1 - t * p.cool : 1;
        P[i * 4] = p.x; P[i * 4 + 1] = p.y; P[i * 4 + 2] = p.z; P[i * 4 + 3] = live ? p.s0 + (p.s1 - p.s0) * e : 0; C[i * 4] = p.r; C[i * 4 + 1] = p.g * k; C[i * 4 + 2] = p.b * k * k; C[i * 4 + 3] = live ? p.a * fade : 0; V[i * 4] = p.vx; V[i * 4 + 1] = p.vy; V[i * 4 + 2] = p.vz; V[i * 4 + 3] = p.st; R[i * 2] = p.rot; R[i * 2 + 1] = p.cell; i++;
      }
      this.g.instanceCount = this.n; for (const a of [this.aP, this.aC, this.aV, this.aR]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
    }
  }

  G.initEffects = (scene) => {
    const W = { ground: (...a) => G.level.world.ground(...a), ray: (...a) => G.level.world.ray(...a) }, fx = (G.fx = {}), smoke = new Pool(scene, 700, false), glow = new Pool(scene, 700, true), rnd = G.rand;
    const q = () => (G.view.preset ? G.view.preset.PARTICLES : 1);
    fx.smoke = smoke; fx.glow = glow;

    /* the thick smoke of fire extinguishers. Always all of it, whatever the graphics setting: what it hides has to be hidden for everybody (rules.js) */
    const NS = 9 * G.EXTINGUISHER.PUFFS, sg = new T.InstancedBufferGeometry(), sq = new T.PlaneGeometry(2, 2); sg.index = sq.index; sg.attributes.position = sq.attributes.position; const sP = new T.InstancedBufferAttribute(new Float32Array(NS * 4), 4), sC = new T.InstancedBufferAttribute(new Float32Array(NS * 4), 4), sR = new T.InstancedBufferAttribute(new Float32Array(NS * 3), 3); sg.setAttribute('iP', sP); sg.setAttribute('iC', sC); sg.setAttribute('iR', sR); sg.instanceCount = 0;
    const cloudPic = (() => { const n = 128, R = G.rng(5), d = new Uint8Array(n * n * 4), g = []; for (let o = 0; o < 4; o++) { const s = 4 << o, a = new Float32Array(s * s); for (let i = 0; i < a.length; i++) a[i] = R(); g.push([s, a]); } const at = (s, a, x, y) => { const i = Math.floor(x * s), j = Math.floor(y * s), f = x * s - i, h = y * s - j, u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h), q = (p, r) => a[((r + s) % s) * s + ((p + s) % s)]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; };
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) / n, y = (j + 0.5) / n; let v = 0, w = 0.5; for (const [s, a] of g) { v += at(s, a, x, y) * w; w *= 0.55; } v /= 1; const r = Math.hypot(x - 0.5, y - 0.5) * 2, k = (j * n + i) * 4, e = G.clamp((1 - r) * 2.3 + (v - 0.5) * 1.5 * Math.min(1, r * 1.6), 0, 1); d[k] = d[k + 1] = d[k + 2] = 255 * G.clamp(0.72 + (v - 0.45) * 0.85, 0, 1); d[k + 3] = 255 * (r > 0.98 ? 0 : e * e * (3 - 2 * e)) * 0.9; } const t = new T.DataTexture(d, n, n); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; })(), cloudAll = cloudPic.clone(); cloudAll.wrapS = cloudAll.wrapT = T.RepeatWrapping; cloudAll.needsUpdate = true;
    const cloudM = new T.Mesh(sg, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: cloudPic } }, vertexShader: `attribute vec4 iP, iC; attribute vec3 iR; varying vec2 vUv, vN; varying vec4 vC; varying float vY, vT, vD;
      void main(){ vec4 mv = viewMatrix*vec4(iP.xyz,1.); vD = -mv.z; float a = iR.x, k = cos(a), s = sin(a); vec2 c = position.xy; mv.xy += c*iP.w; mv.z += min(iP.w*.4, vD*.5); vN = c; vUv = vec2(c.x*k-c.y*s, c.x*s+c.y*k)*.5+.5; vC = iC; vec3 up = vec3(viewMatrix[1][0], viewMatrix[1][1], viewMatrix[1][2]); vT = iP.y + dot(vec3(c,0.), up)*iP.w; vY = vT - iR.y; vT = iR.z - vT; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D t; varying vec2 vUv, vN; varying vec4 vC; varying float vY, vT, vD; void main(){ vec4 c = texture2D(t, vUv); float a = c.a*vC.a*smoothstep(-.1, .3, vY)*smoothstep(-.02, .4, vT)*smoothstep(.15, .9, vD); if (a < .004) discard; gl_FragColor = vec4(vC.rgb*c.r*(.86+.2*vN.y), a); }` })); cloudM.frustumCulled = false; cloudM.renderOrder = 20; /* over lamps, flashes and tracers, or they would show through */ cloudM.visible = false; scene.add(cloudM);
    const veil = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { c: { value: new T.Color() }, a: { value: 0 }, t: { value: cloudAll }, o: { value: new T.Vector4() } }, vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform vec3 c; uniform float a; uniform sampler2D t; uniform vec4 o; varying vec2 v; void main(){ vec2 p = v*vec2(1.6,.9); float n = texture2D(t, p*.11 + o.xy).r*.6 + texture2D(t, p*.19 + o.zw + .3).r*.55; gl_FragColor = vec4(c*(.2+.9*n), a*clamp(.9+.3*(n-.8),0.,1.)); }' })); veil.frustumCulled = false; veil.renderOrder = 60; veil.visible = false; scene.add(veil); // for somebody who stands in it
    const order = [], SP = {}; fx.clouds = (list, dt) => {
      const now = G.time, eye = G.view.cam.position, EX = G.EXTINGUISHER; order.length = 0; let deep = 0, tone = 0, most = 0; for (const c of list) {
        const age = now - c.at, k = G.smokeThick(age); if (!k) continue; if (c.v && age < 1.6 && dt > 0) { // the powder shoots out of the hole
          c.jet = (c.jet || 0) + dt * 70 * (1 - age / 1.6); const x = Math.cos(c.v.ry), z = -Math.sin(c.v.ry), l = lum(c.x, c.y, c.z); while (c.jet > 1) { c.jet--; const s = rnd(4, 9) * (1 - age / 2.2); smoke.emit({ x: c.v.x + x * 0.24, y: c.v.y + 0.27, z: c.v.z + z * 0.24, vx: x * s + rnd(-1.4, 1.4), vy: rnd(-1, 1.6), vz: z * s + rnd(-1.4, 1.4), life: rnd(0.35, 0.8), size: 0.07, size1: rnd(0.5, 1.1), cell: G.randInt(4), r: l, g: l, b: l * 0.98, a: 0.8, drag: 3.2, spin: rnd(-2, 2) }); } }
        for (const p of c.puffs) { if (p.l === undefined) p.l = Math.min(1.05, lum(p.x, p.y + 0.3, p.z) * 1.15); G.smokePuff(c, p, age, SP); const w = now * 0.35 + p.i * 1.7, x = SP.x + Math.sin(w) * 0.1, y = SP.y + Math.sin(w * 0.8 + 2) * 0.06, z = SP.z + Math.cos(w * 1.1) * 0.1, d = Math.hypot(x - eye.x, y - eye.y, z - eye.z); order.push([d, x, y, z, SP.r * (1.12 + (k < 1 ? (1 - k) * 0.35 : 0)), p, k]); const q = 1 - d / (SP.r * 1.05); if (q > 0) { const u = Math.min(1, q * 1.8) * k; deep += u; tone += p.l * u; } }
      }
      const n = Math.min(NS, order.length); cloudM.visible = n > 0; sg.instanceCount = n; if (n) { order.sort((a, b) => b[0] - a[0]); for (let i = 0; i < n; i++) { const [, x, y, z, r, p, k] = order[i]; sP.setXYZW(i, x, y, z, r); sC.setXYZW(i, p.l, p.l, p.l * 0.985, k); sR.setXYZ(i, p.i * 2.1 + now * (p.i % 2 ? 0.12 : -0.1), p.f, p.top); } for (const a of [sP, sC, sR]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } }
      veil.visible = deep > 0.02; if (deep > 0.02) { veil.material.uniforms.a.value = 0.97 * (1 - Math.exp(-deep * 1.1)); veil.material.uniforms.c.value.setScalar(tone / deep * 0.86); const r = G.view.cam.rotation; veil.material.uniforms.o.value.set(-r.y * 0.5 + now * 0.012, r.x * 0.5 + now * 0.01, -r.y * 0.9 - now * 0.017, r.x * 0.9 + now * 0.014); }
    };

    /* decals */
    const ND = 320, dg = new T.PlaneGeometry(1, 1), dc = new T.InstancedBufferAttribute(new Float32Array(ND * 2), 2); dg.setAttribute('iD', dc);
    const dm = new T.InstancedMesh(dg, new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { t: { value: G.tex.decals } }, vertexShader: 'attribute vec2 iD; varying vec2 vUv; varying float vL; void main(){ vUv = (vec2(mod(iD.x,4.),3.-floor(iD.x/4.))+uv*.98+.01)/4.; vL = iD.y; gl_Position = projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'uniform sampler2D t; varying vec2 vUv; varying float vL; void main(){ vec4 c = texture2D(t,vUv); if (c.a<.01) discard; gl_FragColor = vec4(c.rgb*vL,c.a); }' }), ND);
    dm.frustumCulled = false; dm.renderOrder = 3; scene.add(dm); for (let i = 0; i < ND; i++) dm.setMatrixAt(i, new T.Matrix4().makeScale(0, 0, 0)); let di = 0; const o3 = new T.Object3D(), v3 = new T.Vector3();
    fx.decal = (x, y, z, nx, ny, nz, cell, size) => {
      const i = di++ % ND; o3.position.set(x + nx * 0.012, y + ny * 0.012, z + nz * 0.012); o3.up.set(0, 1, 0); if (Math.abs(ny) > 0.9) o3.up.set(1, 0, 0); o3.lookAt(v3.set(x + nx * 2, y + ny * 2, z + nz * 2)); o3.rotateZ(Math.random() * 6.28); o3.scale.setScalar(size); o3.updateMatrix(); dm.setMatrixAt(i, o3.matrix); dm.instanceMatrix.needsUpdate = true;
      const s = G.SUN.dir, nl = Math.max(0, nx * s[0] + ny * s[1] + nz * s[2]), sun = nl > 0 && G.lit(x + nx * 0.05, y + ny * 0.05, z + nz * 0.05) ? nl * G.SUN.power * 0.8 : 0; dc.setXY(i, cell, (sun + G.ambientAt(x, y, z) * 2.6 + 0.25) / Math.PI); dc.needsUpdate = true;
    };
    fx.clearDecals = () => { for (let i = 0; i < ND; i++) dm.setMatrixAt(i, new T.Matrix4().makeScale(0, 0, 0)); dm.instanceMatrix.needsUpdate = true; };

    /* pooled point lights (constant count so shaders never recompile) */
    const lights = Array.from({ length: 3 }, () => { const l = new T.PointLight(0xffffff, 0, 14, 1.8); l.userData = { t: 0, d: 0, p: 0 }; scene.add(l); return l; });
    fx.lamp = (i, x, y, z, color, power, range) => { const l = lights[i]; l.position.set(x, y, z); l.color.set(color); l.distance = range; l.intensity = l.userData.p = power; l.userData.t = l.userData.d = 0.25; }; // the same lamp again every frame: for the scene behind the menu
    fx.light = (x, y, z, color, power, dur, range = 12) => { let b = lights[0]; for (const l of lights) if (l.intensity < b.intensity) b = l; if (b.intensity > power) return; b.position.set(x, y, z); b.color.set(color); b.intensity = power; b.distance = range; b.userData.t = b.userData.d = dur; b.userData.p = power; };

    /* brass */
    const NC = 48, cm = new T.InstancedMesh(new T.CylinderGeometry(0.0055, 0.0065, 0.034, 7), G.followEnv(new T.MeshStandardMaterial({ color: 0xd8a24a, metalness: 0.9, roughness: 0.35, envMap: G.env })), NC); cm.frustumCulled = false; scene.add(cm); const cs = []; for (let i = 0; i < NC; i++) { cs.push({ t: 0 }); cm.setMatrixAt(i, new T.Matrix4().makeScale(0, 0, 0)); } let ci = 0;
    fx.casing = (x, y, z, vx, vy, vz, big) => { const c = cs[ci++ % NC]; Object.assign(c, { x, y, z, vx, vy, vz, rx: rnd(6), ry: rnd(6), sx: rnd(-22, 22), sy: rnd(-22, 22), t: 2.6, s: big || 1, hit: 0, f: W.ground(x, z, 0.02, y) }); };

    /* ---- composite effects ---- */
    const lum = (x, y, z) => G.clamp(0.18 + G.ambientAt(x, y, z) * 0.75, 0.15, 1.1);
    // the streak of a bullet on its way (l: its place and direction, kept up to date by combat.js), and of one that arrived at once
    fx.ride = (l, enemy) => glow.emit({ x: l.px, y: l.py, z: l.pz, vx: l.vx, vy: l.vy, vz: l.vz, life: 1, size: l.size, stretch: l.stretch, cell: S.STREAK, r: enemy ? 7 : 6, g: enemy ? 2.6 : 4.4, b: enemy ? 1.2 : 1.8, a: 0.9, ride: l });
    fx.tracer = (x, y, z, tx, ty, tz, enemy, near, sp = 230) => {
      const dx = tx - x, dy = ty - y, dz = tz - z, d = Math.hypot(dx, dy, dz); if (d < 4) return; const k = near ? Math.min(2.5, d * 0.3) : 0.6; glow.emit({ x: x + dx / d * k, y: y + dy / d * k, z: z + dz / d * k, vx: dx / d * sp, vy: dy / d * sp, vz: dz / d * sp, life: Math.max(0.02, (d - k) / sp), size: 0.05, stretch: Math.min(7, d * 0.4), cell: S.STREAK, r: enemy ? 7 : 6, g: enemy ? 2.6 : 4.4, b: enemy ? 1.2 : 1.8, a: 0.9 });
    };
    fx.muzzle = (x, y, z, dx, dy, dz, big = 1) => {
      glow.emit({ x: x + dx * 0.1, y: y + dy * 0.1, z: z + dz * 0.1, life: 0.05, size: 0.32 * big, size1: 0.46 * big, cell: S.STAR + (Math.random() * 2 | 0), r: 9, g: 5.4, b: 2.2 }); glow.emit({ x: x + dx * 0.3, y: y + dy * 0.3, z: z + dz * 0.3, life: 0.045, size: 0.3 * big, cell: S.FLAME, r: 7, g: 3.6, b: 1.2 });
      const l = lum(x, y, z); if (Math.random() < 0.6) smoke.emit({ x: x + dx * 0.2, y: y + dy * 0.2, z: z + dz * 0.2, vx: dx * 1.6, vy: dy * 1.6 + 0.3, vz: dz * 1.6, life: 0.6, size: 0.14, size1: 0.6, cell: G.randInt(4), r: l, g: l, b: l, a: 0.16, drag: 2.5 });
    };
    const CELL = { concrete: 0, pave: 2, plaster: 0, plasterIn: 2, asphalt: 2, floor: 2, roof: 2, brick: 3, metal: 4, contain: 5, corr: 5, grate: 4, wood: 6, fabric: 8, glass: 9 };
    fx.impact = (h, dx, dy, dz, power = 1) => {
      const m = h.mat, { x, y, z, nx, ny, nz } = h, metal = m === 'metal' || m === 'contain' || m === 'corr' || m === 'grate', l = lum(x + nx * 0.2, y + ny * 0.2, z + nz * 0.2), k = q();
      let at = h; if (h.col && h.col.car && m === 'metal') at = G.vehicleSkin(h.col.car, x, y, z, dx, dy, dz); /* on the bodywork itself, not on the simple shape that stopped the bullet */
      if (at && !(h.col && h.col.ref)) fx.decal(at.x, at.y, at.z, at.nx, at.ny, at.nz, CELL[m] === undefined ? 0 : CELL[m] + (m === 'wood' && Math.random() < 0.5 ? 1 : 0), metal ? rnd(0.1, 0.14) : rnd(0.13, 0.22));
      const dn = dx * nx + dy * ny + dz * nz, rx = dx - 2 * dn * nx, ry = dy - 2 * dn * ny, rz = dz - 2 * dn * nz;
      const col = metal ? [0.6, 0.6, 0.6] : m === 'wood' ? [0.72, 0.56, 0.38] : m === 'brick' ? [0.7, 0.42, 0.32] : m === 'fabric' ? [0.72, 0.62, 0.44] : m === 'asphalt' || m === 'roof' ? [0.42, 0.41, 0.4] : [0.8, 0.75, 0.67];
      if (metal || Math.random() < 0.25) for (let i = 0; i < (metal ? 7 : 3) * k; i++) glow.emit({ x, y, z, vx: rx * rnd(2, 7) + rnd(-2.4, 2.4), vy: ry * rnd(2, 7) + rnd(-1.4, 3), vz: rz * rnd(2, 7) + rnd(-2.4, 2.4), life: rnd(0.15, 0.5), size: 0.016, stretch: 0.17, cell: S.STREAK, r: 8, g: 4.6, b: 1.8, grav: 9, cool: 0.7 });
      if (metal) glow.emit({ x: x + nx * 0.03, y: y + ny * 0.03, z: z + nz * 0.03, life: 0.05, size: 0.3, cell: S.STAR4, r: 6, g: 4, b: 2 });
      else for (let i = 0; i < 4 * k; i++) smoke.emit({ x, y, z, vx: nx * rnd(1, 3.4) + rnd(-1.2, 1.2), vy: ny * rnd(1, 3.4) + rnd(0, 2), vz: nz * rnd(1, 3.4) + rnd(-1.2, 1.2), life: rnd(0.4, 0.9), size: rnd(0.02, 0.05), cell: S.CHIP, r: col[0] * l, g: col[1] * l, b: col[2] * l, grav: 9.8, spin: rnd(-9, 9) });
      for (let i = 0; i < (metal ? 1 : 3); i++) smoke.emit({ x: x + nx * 0.05, y: y + ny * 0.05, z: z + nz * 0.05, vx: nx * rnd(0.6, 2.4) + rnd(-0.3, 0.3), vy: ny * rnd(0.6, 2.4) + rnd(0, 0.5), vz: nz * rnd(0.6, 2.4) + rnd(-0.3, 0.3), life: rnd(0.5, 1.1), size: 0.08 * power, size1: rnd(0.4, 0.75) * power, cell: G.randInt(4), r: col[0] * l, g: col[1] * l, b: col[2] * l, a: metal ? 0.16 : 0.42, drag: 3.4, spin: rnd(-1, 1) });
    };
    fx.blood = (x, y, z, dx, dy, dz, head) => {
      const l = lum(x, y, z), n = head ? 5 : 3; for (let i = 0; i < n; i++) smoke.emit({ x, y, z, vx: dx * rnd(0.4, 2.2) + rnd(-0.5, 0.5), vy: dy * 1.2 + rnd(-0.2, 0.7), vz: dz * rnd(0.4, 2.2) + rnd(-0.5, 0.5), life: rnd(0.25, 0.5), size: 0.08, size1: rnd(0.28, 0.5) * (head ? 1.3 : 1), cell: i ? S.DROPS + (i & 1) : G.randInt(4), r: 0.42 * l, g: 0.03 * l, b: 0.025 * l, a: 0.75, drag: 2.5, grav: 3 });
      const h = W.ray(x, y, z, dx, dy - 0.15, dz, 3.2, G.MASK.SHOT); if (h && !(h.col && h.col.ref) && Math.random() < 0.7) fx.decal(h.x, h.y, h.z, h.nx, h.ny, h.nz, 10 + G.randInt(3), rnd(0.35, 0.8));
    };
    // tint: colour of a zombie's blood
    fx.gore = (x, y, z, dx, dy, dz, tint, n = 4, red = true) => {
      const l = lum(x, y, z), k = red ? l : Math.max(l, 0.5); for (let i = 0; i < n; i++) smoke.emit({ x, y, z, vx: dx * rnd(0.4, 2.6) + rnd(-0.9, 0.9), vy: dy * 1.2 + rnd(-0.2, 1.3), vz: dz * rnd(0.4, 2.6) + rnd(-0.9, 0.9), life: rnd(0.25, 0.6), size: 0.08, size1: rnd(0.3, 0.55), cell: i & 1 ? S.DROPS + ((i >> 1) & 1) : G.randInt(4), r: tint[0] * k, g: tint[1] * k, b: tint[2] * k, a: 0.8, drag: 2.5, grav: 4 });
      if (red && Math.random() < 0.45) { const h = W.ray(x, y, z, dx, dy - 0.2, dz, 3, G.MASK.SHOT); if (h && !(h.col && h.col.ref)) fx.decal(h.x, h.y, h.z, h.nx, h.ny, h.nz, 10 + G.randInt(3), rnd(0.35, 0.8)); }
    };
    fx.pool = (x, y, z) => fx.decal(x, y + 0.004, z, 0, 1, 0, 15, rnd(1.0, 1.5));
    fx.dust = (x, y, z, n = 3, s = 0.5) => { const l = lum(x, y + 0.3, z); for (let i = 0; i < n * q(); i++) smoke.emit({ x: x + rnd(-0.2, 0.2), y: y + 0.05, z: z + rnd(-0.2, 0.2), vx: rnd(-0.8, 0.8), vy: rnd(0.1, 0.5), vz: rnd(-0.8, 0.8), life: rnd(0.5, 1), size: 0.12, size1: s, cell: G.randInt(4), r: 0.72 * l, g: 0.66 * l, b: 0.58 * l, a: 0.24, drag: 2 }); };
    fx.glassBreak = (e, dx, dy, dz) => { const l = lum(e.x, e.y, e.z) * 1.4; for (let i = 0; i < 26 * q(); i++) { const a = rnd(-e.w / 2, e.w / 2), y = e.y + rnd(e.h); smoke.emit({ x: e.x + (e.axis === 'x' ? a : 0), y, z: e.z + (e.axis === 'x' ? 0 : a), vx: dx * rnd(0.4, 3) + rnd(-0.7, 0.7), vy: rnd(-0.5, 1.2), vz: dz * rnd(0.4, 3) + rnd(-0.7, 0.7), life: rnd(0.7, 1.5), size: rnd(0.03, 0.13), cell: S.CHIP, r: 0.75 * l, g: 0.88 * l, b: 0.92 * l, a: 0.7, grav: 9.8, spin: rnd(-12, 12), floor: e.y - 1.1 }); } };
    fx.lum = lum; fx.explosion = (x, y, z, s = 1, inAir) => { // inAir: leaves no mark on the ground
      const k = q(), l = lum(x, y + 1, z); const hot = 1 / Math.max(1, s * s); fx.light(x, y + 0.8, z, 0xffa04a, 210, 0.5, 20 * s);
      glow.emit({ x, y: y + 0.4, z, life: 0.09, size: 4 * s, size1: 5 * s, cell: S.DOT, r: 6 * hot, g: 4 * hot, b: 2 * hot }); glow.emit({ x, y: y + 0.2, z, life: 0.28, size: 1 * s, size1: 9 * s, cell: S.RING, r: 1.2, g: 0.9, b: 0.6, a: 0.5 });
      for (let i = 0; i < 16 * k; i++) { const a = rnd(6.28), u = rnd(0.1, 1), v = rnd(1.5, 6) * s; glow.emit({ x, y: y + 0.3, z, vx: Math.cos(a) * v, vy: u * v, vz: Math.sin(a) * v, life: rnd(0.4, 0.95), size: 0.8 * s, size1: rnd(1.6, 2.8) * s, cell: S.FLAME + G.randInt(2), r: 4.4, g: 2.1, b: 0.65, a: 0.8, drag: 3.6, spin: rnd(-2, 2), cool: 0.85 }); }
      for (let i = 0; i < 20 * k; i++) { const a = rnd(6.28), v = rnd(0.8, 4.4) * s, c = rnd(0.1, 0.42) * l; smoke.emit({ x: x + Math.cos(a) * 0.3, y: y + 0.3, z: z + Math.sin(a) * 0.3, vx: Math.cos(a) * v, vy: rnd(0.8, 4) * s, vz: Math.sin(a) * v, life: rnd(1.4, 3.4), size: 0.7 * s, size1: rnd(2.2, 4.2) * s, cell: G.randInt(4), r: c * 1.05, g: c, b: c * 0.95, a: 0.62, drag: 2.2, grav: -0.35, spin: rnd(-0.6, 0.6), delay: rnd(0, 0.12) }); }
      for (let i = 0; i < 16 * k; i++) { const a = (i / (16 * k)) * 6.28 + rnd(0.3), v = rnd(6, 10) * s, c = l * rnd(0.5, 0.72); smoke.emit({ x: x + Math.cos(a) * 0.6, y: y + 0.12, z: z + Math.sin(a) * 0.6, vx: Math.cos(a) * v, vy: rnd(0.2, 0.9), vz: Math.sin(a) * v, life: rnd(0.9, 2), size: 0.5 * s, size1: rnd(1.6, 2.8) * s, cell: G.randInt(4), r: c, g: c * 0.92, b: c * 0.8, a: 0.4, drag: 3.2, spin: rnd(-0.6, 0.6) }); }
      for (let i = 0; i < 24 * k; i++) { const a = rnd(6.28), v = rnd(5, 17) * s; glow.emit({ x, y: y + 0.3, z, vx: Math.cos(a) * v, vy: rnd(2, 12) * s, vz: Math.sin(a) * v, life: rnd(0.4, 1.1), size: 0.03, stretch: 0.45, cell: S.STREAK, r: 8, g: 4, b: 1.2, grav: 12, cool: 0.8 }); }
      for (let i = 0; i < 18 * k; i++) { const a = rnd(6.28), v = rnd(2, 9) * s, c = rnd(0.2, 0.5) * l; smoke.emit({ x, y: y + 0.2, z, vx: Math.cos(a) * v, vy: rnd(3, 10) * s, vz: Math.sin(a) * v, life: rnd(1, 2.2), size: rnd(0.05, 0.2), cell: S.CHIP, r: c, g: c * 0.95, b: c * 0.88, grav: 12, spin: rnd(-14, 14), floor: 0.04 }); }
      if (!inAir) fx.decal(x, W.ground(x, z, 0.1, y + 0.6), z, 0, 1, 0, 13 + G.randInt(2), 4.2 * s);
    };
    fx.flashbang = (x, y, z) => { fx.light(x, y + 0.4, z, 0xffffff, 420, 0.3, 26); glow.emit({ x, y, z, life: 0.14, size: 4, size1: 7, cell: S.DOT, r: 14, g: 14, b: 14 }); for (let i = 0; i < 16; i++) glow.emit({ x, y, z, vx: rnd(-9, 9), vy: rnd(0, 9), vz: rnd(-9, 9), life: rnd(0.3, 0.7), size: 0.03, stretch: 0.4, cell: S.STREAK, r: 9, g: 9, b: 9, grav: 12 }); };
    fx.smokeTrail = (x, y, z, s = 1, c = 0.7) => smoke.emit({ x, y, z, life: rnd(0.6, 1.2), size: 0.12 * s, size1: 0.7 * s, cell: G.randInt(4), r: c, g: c, b: c, a: 0.3, vy: 0.3 });

    /* ---- ambience: motes, gulls, burning drum, horizon smoke ---- */
    let gulls = null, motes = null, sky = 1; // sky: how much light the smoke in the distance gets
    { const n = 260, p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = Math.random() * 18; const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3));
      const m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uTime: G.uniforms.uTime, uS: { value: 1 } }, vertexShader: 'uniform float uTime, uS; varying float vA; void main(){ vec3 b = position + vec3(uTime*.22, sin(uTime*.4+position.x)*.3 - uTime*.05, uTime*.1+cos(uTime*.3+position.y)*.3); vec3 p = mod(b-cameraPosition+9.,18.)-9.; vec4 mv = viewMatrix*vec4(p+cameraPosition,1.); vA = smoothstep(9.,4.,length(p))*smoothstep(.4,1.4,length(p))*(.4+.6*sin(uTime*1.3+position.z*9.))*uS; gl_PointSize = clamp(9./-mv.z,1.,4.); gl_Position = projectionMatrix*mv; }', fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord-.5); gl_FragColor = vec4(vec3(1.,.82,.58)*max(vA,0.)*smoothstep(.5,.1,d)*.5,1.); }' })); m.frustumCulled = false; m.renderOrder = 7; G.level.root.add(m); motes = m.material.uniforms.uS; }
    { const pos = [], id = []; for (let i = 0; i < 14; i++) { const v = [[0, 0, -0.3], [0.9, 0, 0.12], [0, 0, 0.22], [0, 0, -0.3], [0, 0, 0.22], [-0.9, 0, 0.12]]; for (const p of v) { pos.push(...p); id.push(i); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('id', new T.Float32BufferAttribute(id, 1));
      const m = new T.Mesh(g, new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { uTime: G.uniforms.uTime }, vertexShader: 'attribute float id; uniform float uTime; varying float vS; void main(){ float r = 16.+mod(id*7.3,34.), sp = (.13+mod(id,3.)*.02), a = uTime*sp+id*2.1; vec3 c = vec3(mod(id*13.,60.)-30., 19.+mod(id*3.7,14.)+sin(uTime*.4+id)*1.5, -24.+mod(id*11.,30.)-15.); vec3 p = position; p.y += abs(p.x)*sin(uTime*(5.+mod(id,2.))+id)*.45*step(.2,sin(uTime*.35+id)); float k = -a; p = vec3(p.x*cos(k)-p.z*sin(k), p.y, p.x*sin(k)+p.z*cos(k)); vS = abs(position.x); gl_Position = projectionMatrix*viewMatrix*vec4(c+vec3(cos(a)*r,0.,sin(a)*r)+p*.8,1.); }', fragmentShader: 'varying float vS; void main(){ gl_FragColor = vec4(mix(vec3(1.05,.95,.86),vec3(.2),smoothstep(.65,.85,vS)),1.); }' })); m.frustumCulled = false; G.level.root.add(m); gulls = m; }
    // At night the gulls are asleep, dust hardly shows and distant smoke is dark, also what is in the air already.
    fx.night = (on) => { const k = on ? 0.09 : 1; for (let i = 0; i < smoke.n; i++) { const p = smoke.p[i]; p.r *= k / sky; p.g *= k / sky; p.b *= k / sky; } sky = k; gulls.visible = !on; motes.value = on ? 0.16 : 1; }; fx.night(G.level.dark);
    let et = 0, ht = 0;
    /* Loose tyres give way under whoever bounces on them, bulge out, and swing back. They are part of one big mesh, so only their own points in it are moved. */
    const pressed = new Set(); fx.tire = (t) => { t.at = 0; pressed.add(t); };
    const squash = (dt) => { const M = G.level && G.level.rubber; if (!M) { pressed.clear(); return; } const A = M.attr.array, R = M.rest;
      for (const t of pressed) {
        if (!t.pts) { t.pts = []; for (let i = 0; i < R.length; i += 3) if (Math.abs(R[i] - t.x) < 0.5 && Math.abs(R[i + 2] - t.z) < 0.5 && R[i + 1] > t.y - 0.05 && R[i + 1] < t.top + 0.06) t.pts.push(i); }
        t.at += dt; const over = t.at > 0.7, k = over ? 0 : Math.exp(-t.at * 7) * Math.cos(t.at * 21) * Math.min(1, t.at * 40) * (t.n > 1 ? 0.34 : 0.42), w = 1 + k * 0.4; let a = 1e9, b = 0;
        for (const i of t.pts) { A[i] = t.x + (R[i] - t.x) * w; A[i + 1] = t.y + (R[i + 1] - t.y) * (1 - k); A[i + 2] = t.z + (R[i + 2] - t.z) * w; if (i < a) a = i; if (i > b) b = i; }
        if (b) { M.attr.addUpdateRange(a, b - a + 3); M.attr.needsUpdate = true; } if (over) pressed.delete(t);
      } };
    fx.update = (dt, sim) => { if (pressed.size) squash(dt);
      smoke.update(dt); glow.update(dt); G.energy.update(dt);
      for (const l of lights) { const u = l.userData; if (l.intensity > 0) { u.t -= dt; l.intensity = u.t > 0 ? u.p * (u.t / u.d) : 0; } }
      for (let i = 0; i < NC; i++) { const c = cs[i]; if (c.t <= 0) continue; c.t -= dt; c.vy -= 9.8 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.rx += c.sx * dt; c.ry += c.sy * dt; if (c.y < c.f + 0.01) { c.y = c.f + 0.01; if (c.vy < -0.6 && c.hit++ < 2 && G.audio) G.audio.play('casing', { x: c.x, y: c.y, z: c.z, vol: 0.25 }); c.vy *= -0.35; c.vx *= 0.55; c.vz *= 0.55; c.sx *= 0.4; c.sy *= 0.4; } o3.position.set(c.x, c.y, c.z); o3.rotation.set(c.rx, c.ry, 0); o3.scale.setScalar(c.t > 0 ? c.s : 0); o3.updateMatrix(); cm.setMatrixAt(i, o3.matrix); } cm.instanceMatrix.needsUpdate = true;
      if (G.level.id !== 'yard') return; // the rest belongs to Saltline Yard
      et -= dt; if (et <= 0) { et = 0.09; glow.emit({ x: -13.9 + rnd(-0.12, 0.12), y: 0.95, z: 1.1 + rnd(-0.12, 0.12), vy: rnd(0.7, 1.5), life: rnd(0.35, 0.7), size: 0.34, size1: 0.1, cell: S.FLAME + G.randInt(2), r: 4, g: 1.7, b: 0.45, spin: rnd(-2, 2), cool: 0.5 }); if (Math.random() < 0.5) smoke.emit({ x: -13.9, y: 1.4, z: 1.1, vx: 0.35, vy: rnd(0.9, 1.5), vz: 0.2, life: rnd(2, 3.4), size: 0.25, size1: 1.6, cell: G.randInt(4), r: 0.16 * Math.max(sky, 0.25), g: 0.15 * Math.max(sky, 0.25), b: 0.15 * Math.max(sky, 0.25), a: 0.3, fin: 0.2, spin: rnd(-0.5, 0.5) }); }
      ht -= dt; if (ht <= 0) { ht = 0.55; for (const [x, z, y] of [[-78, 66, 14], [84, 48, 10]]) smoke.emit({ x: x + rnd(-1, 1), y, z, vx: 1.6, vy: rnd(3, 4.2), vz: 0.6, life: 17, size: 5, size1: 26, cell: G.randInt(4), r: 0.2 * sky, g: 0.18 * sky, b: 0.18 * sky, a: 0.5, fin: 0.06, spin: rnd(-0.1, 0.1) }); }
    };
    fx.prewarm = () => { for (let i = 0; i < 160; i++) fx.update(0.1); };
    return fx;
  };
})();
