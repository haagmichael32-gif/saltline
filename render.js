// render.js - renderer, post-processing chain and colour grading. The numbers are in graphics-settings.js.
(function () {
  const G = globalThis.G, T = globalThis.THREE;
  const X = G.GFX, PRESET = X.PRESETS;
  const FINAL = {
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uExposure: { value: 1.02 }, uHurt: { value: 0 }, uLow: { value: 0 }, uFlash: { value: 0 }, uAds: { value: 0 }, uFade: { value: 0 }, uAspect: { value: 1.6 }, uBlur: { value: 0 },
      uShade: { value: new T.Vector3() }, uLight: { value: new T.Vector3() }, uTint: { value: new T.Vector3(1, 1, 1) }, uMood: { value: new T.Vector3(1.06, 0.22, 0.3) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,1.,1.); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTime,uExposure,uHurt,uLow,uFlash,uAds,uFade,uAspect,uBlur; uniform vec3 uShade,uLight,uTint,uMood;
      vec3 aces(vec3 c){ // Stephen Hill's ACES fit
        c = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;
        vec3 a = c*(c+.0245786)-.000090537, b = c*(.983729*c+.4329510)+.238081; c = a/b;
        return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec2 d = vUv-.5; float r2 = dot(d*vec2(uAspect,1.)/1.3,d*vec2(uAspect,1.)/1.3);
        float ca = .0012*r2*4. + uHurt*.006*r2*4.; vec3 c;
        c.r = texture2D(tDiffuse,vUv-d*ca).r; c.g = texture2D(tDiffuse,vUv).g; c.b = texture2D(tDiffuse,vUv+d*ca).b;
        if (uBlur > .001) { vec3 s = c; for (int i=1;i<9;i++) s += texture2D(tDiffuse, vUv-d*uBlur*float(i)/8.*smoothstep(.02,.35,r2)).rgb; c = s/9.; }
        c = min(c, vec3(60.)); c *= uExposure*uTint; c = aces(c);
        c = pow(c, vec3(1./2.2));
        float l = dot(c,vec3(.299,.587,.114)); c = mix(vec3(l),c,uMood.x);         // the mood of the map: colour, dark parts, bright parts, contrast
        c += uShade*(1.-l)*smoothstep(0.,.08,l) + uLight*l; c = max(c, 0.);
        c = mix(c, c*c*(3.-2.*c), uMood.y);
        c *= 1.-r2*mix(uMood.z,.8,uAds);
        c = mix(c, vec3(l*.92,l*.86,l*.84), uLow*.72); c = mix(c, vec3(.42,.02,.01), clamp(uHurt*smoothstep(.06,.5,r2),0.,.6)); c *= 1.-uLow*r2*1.1;
        c += (h(vUv+fract(uTime))-.5)*.028;
        c = mix(c, vec3(1.), uFlash); c *= 1.-uFade; gl_FragColor = vec4(c,1.); }`,
  };

  G.initRender = (canvas) => {
    const r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.outputColorSpace = T.LinearSRGBColorSpace; r.toneMapping = T.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.info.autoReset = false;
    G.maxAniso = Math.min(8, r.capabilities.getMaxAnisotropy());
    const V = (G.view = { r, scene: new T.Scene(), cam: new T.PerspectiveCamera(80, 1, 0.08, 1600), vscene: new T.Scene(), vcam: new T.PerspectiveCamera(58, 1, 0.01, 12), scale: 1, showGun: true });
    V.cam.layers.enable(1); V.cam.rotation.order = 'YXZ'; // layer 1: trim and wear, which reflections leave out
    V.vcam.rotation.order = 'YXZ';
    let comp, bloom, preset;
    V.final = new T.ShaderPass(new T.ShaderMaterial(FINAL)); V.fu = V.final.material.uniforms;
    class GunPass extends T.Pass { constructor() { super(); this.needsSwap = false; } render(rr, w, read) { if (!V.showGun) return; const a = rr.autoClear; rr.autoClear = false; rr.setRenderTarget(read); rr.clearDepth(); const s = rr.shadowMap.autoUpdate; rr.shadowMap.autoUpdate = false; rr.render(V.vscene, V.vcam); rr.shadowMap.autoUpdate = s; rr.autoClear = a; } }
    V.mood = (id) => { const g = X.GRADE[id], u = V.fu; u.uShade.value.set(...g.SHADOWS); u.uLight.value.set(...g.LIGHTS); u.uTint.value.set(...g.TINT); u.uMood.value.set(g.COLOUR, g.CONTRAST, g.EDGE_DARK); };
    V.build = () => {
      if (!PRESET[G.settings.quality]) G.settings.quality = 'high'; preset = PRESET[G.settings.quality]; V.preset = preset; if (G.models) G.models.reach = { low: 0.45, medium: 0.7, high: 1.1 }[G.settings.quality];
      if (comp) { comp.renderTarget1.dispose(); comp.renderTarget2.dispose(); for (const p of comp.passes) if (p !== V.final && p.dispose) p.dispose(); }
      const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: preset.SMOOTH, depthTexture: preset.LAMPS ? new T.DepthTexture(4, 4) : null });
      comp = new T.EffectComposer(r, rt); V.comp = comp;
      comp.addPass(new T.RenderPass(V.scene, V.cam));
      if (preset.LAMPS) comp.addPass(G.air.pass(V.scene, V.cam, preset.LAMPS, preset.FOG_SIZE)); // light in the fog, behind the gun
      comp.addPass(new GunPass());
      bloom = null; if (preset.BLOOM) { bloom = new T.UnrealBloomPass(new T.Vector2(4, 4), X.BLOOM.STRENGTH, X.BLOOM.RADIUS, X.BLOOM.THRESHOLD); comp.addPass(bloom); }
      comp.addPass(V.final);
      G.air.mirror(preset.MIRROR); if (V.setFog) V.setFog(); if (G.weather) G.weather.fit(); V.fitShadow(); V.resize();
    };
    V.fitShadow = () => { const sun = G.level && G.level.sun; if (preset && sun && sun.shadow.mapSize.x !== preset.SHADOW) { sun.shadow.mapSize.set(preset.SHADOW, preset.SHADOW); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } };
    V.resize = () => {
      const w = Math.max(2, innerWidth), h = Math.max(2, innerHeight), pr = Math.min(devicePixelRatio || 1, preset.PIXELS) * V.scale;
      r.setPixelRatio(pr); r.setSize(w, h, false); comp.setPixelRatio(pr); comp.setSize(w, h);
      V.cam.aspect = V.vcam.aspect = w / h; V.cam.updateProjectionMatrix(); V.vcam.updateProjectionMatrix(); V.fu.uAspect.value = w / h;
    };
    addEventListener('resize', () => V.resize());
    // Dynamic resolution keeps the frame rate up on slower GPUs.
    let acc = 0, n = 0, slow = 0;
    V.adapt = (dt) => {
      acc += dt; n++; if (acc < 1.5) return; const fps = n / acc; acc = n = 0; V.fps = fps;
      if (!G.settings.autoRes || document.hidden) return;
      const s = V.scale; if (fps < X.AUTO.SLOW_FPS) V.scale = Math.max(X.AUTO.SMALLEST, s * 0.88); else if (fps > X.AUTO.FAST_FPS && s < 1) V.scale = Math.min(1, s * 1.06);
      if (Math.abs(V.scale - s) > 0.01) V.resize();
      // Still slow at the lowest resolution: step the whole preset down once.
      slow = V.scale < X.AUTO.SMALLEST + 0.06 && fps < X.AUTO.STEP_DOWN_FPS ? slow + 1 : 0; const order = ['low', 'medium', 'high'], i = order.indexOf(G.settings.quality); if (slow >= 3 && i > 0) { slow = 0; V.scale = 0.8; G.settings.quality = order[i - 1]; G.save(); V.build(); }
    };
    let last = 0; V.render = () => { r.info.reset(); if (G.models) G.models.frame(); const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; if (V.details) V.details(); if (V.shade) V.shade(V, dt); if (G.level && !preset.LAMPS) G.air.plain(V, dt); G.air.reflect(V, dt); comp.render(); };
    return V;
  };
})();

// light in the air and on the ground: lamps that shine into the fog, drifting fog banks, and reflections in puddles and shiny floors.
// All numbers are in graphics-settings.js. Low uses neither: there the plain fog of worldrender.js does all the work.
(function () {
  const G = globalThis.G, T = globalThis.THREE, X = G.GFX, F = X.FOG_LIGHT, M = X.MIRROR, A = (G.air = { drawn: 0 });
  const ss = G.smooth, mean = (a) => a[0] * 0.3 + a[1] * 0.55 + a[2] * 0.15;

  /* ---------- how far the light of a lamp gets before it meets a wall: one box per lamp ---------- */
  const roomOf = (w, l) => {
    const SEE = G.MASK.SEE, far = (dx, dy, dz, at) => { const d = at.map(([x, y, z]) => { const h = w.ray(l.x + x, l.y + y, l.z + z, dx, dy, dz, F.REACH, SEE); return h ? h.t : F.REACH; }).sort((p, q) => p - q); return d[d.length >> 1]; };
    const sx = [[0, -0.3, 0], [0, -1, 0.5], [0, -1, -0.5], [0, -0.4, 1], [0, -0.4, -1]], sz = sx.map(([, y, a]) => [a, y, 0]), sy = [[0, 0, 0], [0.4, 0, 0], [-0.4, 0, 0], [0, 0, 0.4], [0, 0, -0.4]];
    return { lo: [l.x - far(-1, 0, 0, sx), l.y - far(0, -1, 0, sy), l.z - far(0, 0, -1, sz)], hi: [l.x + far(1, 0, 0, sx), l.y + Math.min(3, far(0, 1, 0, sy)), l.z + far(0, 0, 1, sz)] };
  };

  /* ---------- where the floor can mirror something ---------- */
  let img = null; const noise = (u, v, c) => { // the same noise picture the ground is painted with
    if (!img) { const s = G.tex.noise.image; img = s.getContext('2d').getImageData(0, 0, 256, 256).data; }
    const x = (u - Math.floor(u)) * 256 - 0.5, y = (1 - (v - Math.floor(v))) * 256 - 0.5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, at = (p, q) => img[((q & 255) * 256 + (p & 255)) * 4 + c] / 255;
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
  A.puddle = (x, z, wet = 0) => ss(0.555 - 0.085 * wet, 0.64 - 0.05 * wet, noise(x * 0.021, z * 0.021, 1) * 0.55 + noise(x * 0.13 + 0.3, z * 0.13 + 0.3, 0) * 0.45 + (noise(x * 0.5, z * 0.5, 2) - 0.5) * 0.09); // how much of a puddle there is
  const SHINY = { tile: 1, floor: 1 }, WET = { asphalt: 1, dirt: 1 };
  A.spots = (W, open) => { /* open(x, y, z): is this spot rained on? */ const out = []; for (const f of W.faces) { if (f.n[1] < 0.9 || !(SHINY[f.mat] || WET[f.mat]) || f.lu * f.lv < 0.6) continue; const nu = Math.max(1, Math.round(f.lu / 1.2)), nv = Math.max(1, Math.round(f.lv / 1.2));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const p = [0, 1, 2].map((k) => f.o[k] + f.eu[k] * (i + 0.5) / nu + f.ev[k] * (j + 0.5) / nv); if (Math.abs(p[0]) > 46 || Math.abs(p[2]) > 32) continue;
      if (SHINY[f.mat] || (open && open(p[0], p[1], p[2])) || A.puddle(p[0], p[2]) > 0.5) out.push({ x: p[0], y: Math.round(p[1] * 100) / 100, z: p[2] }); } } return out; };

  // Everything this file needs to know about a map; called once when the map is made
  A.learn = (W) => { W.airAll = W.map.lamps.map((l) => { const power = l.power * (l.haze === undefined ? 1 : l.haze); return { ...l, power, ...roomOf(W.world, l), b: mean(l.color) * power }; }); W.air = W.airAll.filter((l) => !l.night); /* some lamps are only on at night */ W.spots = A.spots(W); };

  /* ---------- the fog picture ---------- */
  const QUAD = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,1.,1.); }';
  const DEPTH = 'uniform sampler2D tDepth; uniform vec2 uNear; float viewZ(vec2 u){ float d = texture2D(tDepth,u).x; return uNear.x*uNear.y/(uNear.y-d*(uNear.y-uNear.x)); }'; // metres straight ahead
  const fogMat = (n) => new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tDepth: { value: null }, tNoise: G.uniforms.tNoise, uTime: G.uniforms.uTime, uNear: { value: new T.Vector2() }, uTan: { value: new T.Vector2() }, uCam: { value: new T.Vector3() }, uRot: { value: new T.Matrix3() }, uK: { value: 1 }, uBank: { value: 0 },
    uL: { value: Array.from({ length: n }, () => new T.Vector3()) }, uC: { value: Array.from({ length: n }, () => new T.Vector3()) }, uLo: { value: Array.from({ length: n }, () => new T.Vector3()) }, uHi: { value: Array.from({ length: n }, () => new T.Vector3()) } },
    vertexShader: QUAD, fragmentShader: `varying vec2 vUv; ${DEPTH} uniform sampler2D tNoise; uniform float uTime, uK, uBank; uniform vec2 uTan; uniform vec3 uCam, uL[${n}], uC[${n}], uLo[${n}], uHi[${n}]; uniform mat3 uRot;
      float puff(vec3 p){ vec2 w = vec2(uTime*${F.WIND.toFixed(3)}, uTime*${(F.WIND * 0.6).toFixed(3)}); vec2 a = (p.xz+p.y*.6)*.028+w*.16, b = (p.zx*vec2(1.,-1.)-p.y*.9)*.06-w*.31; return texture2D(tNoise,a).r*.6+texture2D(tNoise,b).g*.5; }
      void main(){ vec3 r = vec3((vUv*2.-1.)*uTan,-1.); float len = length(r), far = min(viewZ(vUv)*len, 70.); vec3 d = uRot*(r/len), inv = 1./(d+vec3(equal(d,vec3(0.)))*1e-5), sum = vec3(0.);
        for (int i=0;i<${n};i++){ if (uC[i].g+uC[i].r+uC[i].b <= 0.) continue; vec3 a = (uLo[i]-uCam)*inv, b = (uHi[i]-uCam)*inv, n0 = min(a,b), n1 = max(a,b); float t0 = max(max(n0.x,n0.y),max(n0.z,0.)), t1 = min(min(n1.x,n1.y),min(n1.z,far)); if (t1 <= t0) continue;
          vec3 m = uL[i]-uCam; float c = dot(m,d), D = sqrt(max(dot(m,m)-c*c,0.)+${(F.SOFT * F.SOFT).toFixed(3)}), I = (atan((t1-c)/D)-atan((t0-c)/D))/D; // all the light along the line of sight, added up exactly
          float tc = clamp(c,t0,t1); vec3 p = uCam+d*tc, v = p-uL[i]; float q = length(v); I *= mix(.35,1.,smoothstep(-.4,.5,-v.y/(q+.3)))*max(0.,1.-q/${F.REACH.toFixed(1)});
          sum += uC[i]*I*mix(1., smoothstep(.1,.95,puff(p))*1.8, ${F.WISPS.toFixed(2)}); }
        float bank = 0.; for (int i=0;i<3;i++){ float t = min(far, 6.+float(i)*9.); vec3 p = uCam+d*t; bank += step(t+.01, far+.02)*smoothstep(.5,.8,puff(p*.8))*exp(-max(p.y,0.)*.3); }
        gl_FragColor = vec4(sum*uK, min(bank*.45,1.)*uBank); }` });
  const mixMat = () => new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, tFog: { value: null }, uNear: { value: new T.Vector2() }, uSmall: { value: new T.Vector2() }, uFog: { value: new T.Color() } }, vertexShader: QUAD,
    fragmentShader: `varying vec2 vUv; ${DEPTH} uniform sampler2D tDiffuse, tFog; uniform vec2 uSmall; uniform vec3 uFog;
      void main(){ vec2 p = vUv*uSmall-.5, i = floor(p), f = p-i; float z = viewZ(vUv), W = 0.; vec4 s = vec4(0.); // the small fog picture, enlarged without spilling over edges
        for (int k=0;k<4;k++){ vec2 o = vec2(k&1, k>>1), u = (i+o+.5)/uSmall; float w = mix(1.-f.x,f.x,o.x)*mix(1.-f.y,f.y,o.y)/(.02+abs(viewZ(u)-z)/z); s += texture2D(tFog,u)*w; W += w; } s /= max(W,1e-5);
        vec4 c = texture2D(tDiffuse,vUv); gl_FragColor = vec4(mix(c.rgb, uFog, s.a)+s.rgb, c.a); }` });

  class FogPass extends T.Pass {
    constructor(scene, cam, n, size) { super(); this.scene = scene; this.cam = cam; this.n = n; this.size = size; this.fog = fogMat(n); this.mix = mixMat(); this.q = new T.FullScreenQuad(this.fog); this.rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false }); this.f = new T.Vector3(); }
    setSize(w, h) { this.rt.setSize(Math.max(2, Math.round(w * this.size)), Math.max(2, Math.round(h * this.size))); this.mix.uniforms.uSmall.value.set(this.rt.width, this.rt.height); }
    dispose() { this.rt.dispose(); this.fog.dispose(); this.mix.dispose(); this.q.dispose(); }
    pick() { // the lamps that matter most from here; the last ones fade so nothing pops
      const L = G.level, c = this.cam, u = this.fog.uniforms, p = c.position, fw = this.f.set(0, 0, -1).applyQuaternion(c.quaternion), all = [], k = F.STRENGTH[L.lookId], dark = L.mains; let n = 0;
      for (const l of L.air) { const pw = l.mains ? dark : 1; if (pw <= 0.01) continue; const x = l.x - p.x, y = l.y - p.y, z = l.z - p.z, d = Math.hypot(x, y, z); if (d > F.SEE_FROM) continue; const ahead = x * fw.x + y * fw.y + z * fw.z; if (ahead < -F.REACH) continue; const s = l.b * pw / (3 + d) * (ahead < 0 && d > 5 ? 0.4 : 1) * ss(F.SEE_FROM, F.SEE_FROM * 0.7, d); all.push([s, l, pw, ss(F.SEE_FROM, F.SEE_FROM * 0.7, d)]); }
      all.sort((a, b) => b[0] - a[0]); const cut = all[this.n] ? all[this.n][0] : 0;
      for (; n < this.n; n++) { const e = all[n]; if (!e) { u.uC.value[n].set(0, 0, 0); continue; } const l = e[1], q = e[2] * e[3] * l.power * k * (cut ? G.clamp((e[0] / cut - 1) * 2.5, 0, 1) : 1); u.uL.value[n].set(l.x, l.y, l.z); u.uC.value[n].set(l.color[0] * q, l.color[1] * q, l.color[2] * q); u.uLo.value[n].set(...l.lo); u.uHi.value[n].set(...l.hi); }
      A.lamps = Math.min(all.length, this.n);
    }
    render(r, write, read) {
      const c = this.cam, u = this.fog.uniforms, m = this.mix.uniforms, L = G.level; this.pick(); const t = Math.tan(c.fov * Math.PI / 360) / c.zoom; u.uTan.value.set(t * c.aspect, t); u.uCam.value.copy(c.position); u.uRot.value.setFromMatrix4(c.matrixWorld); u.uNear.value.set(c.near, c.far); m.uNear.value.copy(u.uNear.value);
      u.tDepth.value = m.tDepth.value = read.depthTexture; u.uK.value = A.thick || 1; u.uBank.value = F.BANKS[L.lookId] * Math.min(2, A.thick || 1); this.q.material = this.fog; r.setRenderTarget(this.rt); this.q.render(r);
      m.tDiffuse.value = read.texture; m.tFog.value = this.rt.texture; m.uFog.value.copy(this.scene.fog.color); this.q.material = this.mix; r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r);
    }
  }
  A.pass = (scene, cam, n, size) => new FogPass(scene, cam, n, size);

  // Low has no fog picture. There the plain fog takes on the light of the lamps instead: the same light, worked out for nine lines of sight and
  // spread evenly, so a hazy room hides as much on Low as it does on High.
  const haze = [0, 0, 0], ray = new T.Vector3(); let hazeOf = null;
  A.plain = (V, dt) => {
    const L = G.level, c = V.cam, p = c.position, k = F.STRENGTH[L.lookId] * (A.thick || 1) * F.ON_LOW, rho = V.scene.fog.density, t = Math.tan(c.fov * Math.PI / 360), S = [0, 0, 0]; let f = 0; if (hazeOf !== L) haze.fill(0);
    for (let i = 0; i < 9; i++) { ray.set(((i % 3) - 1) * 0.6 * t * c.aspect, (((i / 3) | 0) - 1) * 0.45 * t, -1).normalize().applyQuaternion(c.quaternion); const h = L.world.ray(p.x, p.y, p.z, ray.x, ray.y, ray.z, 30, G.MASK.SEE), far = h ? h.t : 30; f += 1 - Math.exp(-Math.pow(far * rho, 1.25));
      for (const l of L.air) { const pw = l.mains ? L.mains : 1; if (pw < 0.01) continue; const mx = l.x - p.x, my = l.y - p.y, mz = l.z - p.z; if (mx * mx + mz * mz > 1600) continue; let t0 = 0, t1 = far; const m = [mx, my, mz], d = [ray.x, ray.y, ray.z], o = [p.x, p.y, p.z]; for (let a = 0; a < 3 && t1 > t0; a++) { const q = Math.abs(d[a]) < 1e-5 ? 1e-5 : d[a], u = (l.lo[a] - o[a]) / q, w = (l.hi[a] - o[a]) / q; t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w)); } if (t1 <= t0) continue;
        const e = mx * d[0] + my * d[1] + mz * d[2], D = Math.sqrt(Math.max(mx * mx + my * my + mz * mz - e * e, 0) + F.SOFT * F.SOFT), tc = G.clamp(e, t0, t1), vx = d[0] * tc - mx, vy = d[1] * tc - my, vz = d[2] * tc - mz, q = Math.hypot(vx, vy, vz), I = (Math.atan((t1 - e) / D) - Math.atan((t0 - e) / D)) / D * (0.35 + 0.65 * ss(-0.4, 0.5, -vy / (q + 0.3))) * Math.max(0, 1 - q / F.REACH) * l.power * pw * k; for (let a = 0; a < 3; a++) S[a] += l.color[a] * I; } }
    const look = V.fogBase, w = hazeOf === L ? 1 - Math.exp(-dt * 4) : 1; hazeOf = L; for (let a = 0; a < 3; a++) haze[a] += (S[a] / Math.max(f, 0.05) - haze[a]) * w; V.scene.fog.color.setRGB(look[0] + haze[0], look[1] + haze[1], look[2] + haze[2]);
  };

  /* ---------- reflections ---------- */
  const cam2 = new T.PerspectiveCamera(), U = () => G.uniforms, plane = new T.Plane(), clip = new T.Vector4(), q4 = new T.Vector4(), v = new T.Vector3(), up = new T.Vector3(), at = new T.Vector3(); let rt = null, size = 0, planeY = 0, seen = 0, k = 0, votes = {};
  A.mirror = (s) => { size = s; if (rt) { rt.dispose(); rt = null; } k = 0; if (U().uMirror) { U().uMirror.value.x = 0; U().tMirror.value = G.blankTex || U().tMirror.value; } };
  // Is there a puddle or a shiny floor in view, and on which height? A few random looks per frame are enough.
  const look = (c, dt) => {
    const L = G.level, p = c.position, w = L.world, e = c.matrixWorld.elements, tv = Math.tan(c.fov * Math.PI / 360) / c.zoom, th = tv * c.aspect, near = []; for (const y in votes) votes[y] *= Math.exp(-dt * 5);
    for (const s of L.spots) { const x = s.x - p.x, y = s.y - p.y, z = s.z - p.z, d2 = x * x + y * y + z * z; if (y > -0.15 || d2 > M.REACH * M.REACH) continue; const f = -(x * e[8] + y * e[9] + z * e[10]); if (f > -0.4 && Math.abs(x * e[0] + y * e[1] + z * e[2]) < f * th + 0.6 && Math.abs(x * e[4] + y * e[5] + z * e[6]) < f * tv + 0.6) near.push(s, Math.sqrt(d2)); }
    for (let i = 0; i < M.LOOKS_PER_FRAME && near.length; i++) { const j = ((Math.random() * near.length) >> 1) * 2, s = near[j]; if (w.clear(p.x, p.y, p.z, s.x, s.y + 0.06, s.z, G.MASK.SEE)) { votes[s.y] = (votes[s.y] || 0) + 1 / (2 + near[j + 1]); seen = M.HOLD; } }
    let best = null; for (const y in votes) if (votes[y] > 0.02 && +y < p.y - 0.1 && (best === null || votes[y] > votes[best] * (+best === planeY ? 1.4 : 1) || (+y === planeY && votes[y] * 1.4 > votes[best]))) best = y; return best === null ? null : +best;
  };
  A.reflect = (V, dt) => {
    A.mirrorOn = false; const u = U(); if (!size || !G.level) return; const c = V.cam; c.updateMatrixWorld(); seen -= dt; const y = look(c, dt); let want = seen > 0 && y !== null ? 1 : 0;
    if (want && y !== planeY) { if (k > 0.05) want = 0; else planeY = y; } k = G.clamp(k + Math.sign(want - k) * Math.min(Math.abs(want - k), dt * 7), 0, 1); u.uMirror.value.x = k; if (k < 0.02 || c.position.y < planeY + 0.05) { u.uMirror.value.x = 0; return; }
    const r = V.r, s = r.getDrawingBufferSize(new T.Vector2()), w = Math.max(16, Math.round(s.x * size)), h = Math.max(16, Math.round(s.y * size)); if (!rt) rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); else if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    // the same camera, upside down under the floor
    cam2.near = c.near; cam2.far = 400; cam2.fov = c.fov; cam2.aspect = c.aspect; cam2.zoom = c.zoom; cam2.updateProjectionMatrix(); cam2.position.set(c.position.x, 2 * planeY - c.position.y, c.position.z); at.set(0, 0, -1).applyQuaternion(c.quaternion); at.y *= -1; up.set(0, 1, 0).applyQuaternion(c.quaternion); up.y *= -1; cam2.up.copy(up); cam2.lookAt(at.add(cam2.position)); cam2.updateMatrixWorld();
    plane.normal.set(0, 1, 0); plane.constant = -(planeY + 0.004); plane.applyMatrix4(cam2.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const P = cam2.projectionMatrix, e = P.elements; q4.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(q4)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w; cam2.projectionMatrixInverse.copy(P).invert(); // nothing below the floor
    u.tMirror.value = G.blankTex; const x = u.uMirror.value.x; u.uMirror.value.set(0, planeY, 0, 0); const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(rt); r.render(V.scene, cam2); r.setRenderTarget(null); r.shadowMap.autoUpdate = sh; u.tMirror.value = rt.texture; u.uMirror.value.set(x, planeY, 1 / s.x, 1 / s.y); A.mirrorOn = true; A.drawn++;
  };
  A.state = () => ({ on: A.mirrorOn, y: planeY, k, w: rt && rt.width, lamps: A.lamps });
})();
