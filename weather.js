// weather.js - shows the weather of the match: fog, clouds, falling rain, splashes, wet ground and the sound of it. The numbers are in weather-settings.js.
// Rain and wetness follow a height map of the level: the topmost surface at every spot, seen from above. Below it nothing is ever wet and no drop is drawn.
(function () {
  const G = globalThis.G, T = globalThis.THREE, S = G.WEATHER, R = S.RAIN, U = G.uniforms, w = (G.weather = { fog: 0, rain: 0, night: 0, look: null });
  const X0 = -54, Z0 = -40, WIDE = 108, DEEP = 80, NX = 864, NZ = 640; // the area of the map and how finely it is measured (12.5 cm)

  /* ---------- the height map ---------- */
  const measure = (L) => {
    const r = G.view.r, sc = new T.Scene(), cam = new T.OrthographicCamera(-WIDE / 2, WIDE / 2, DEEP / 2, -DEEP / 2, 0.1, 90), rt = new T.WebGLRenderTarget(NX, NZ, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
    cam.position.set(0, 50, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    sc.overrideMaterial = new T.ShaderMaterial({ side: T.DoubleSide, vertexShader: 'varying float vY; void main(){ vec4 p = vec4(position,1.);\n#ifdef USE_INSTANCING\np = instanceMatrix*p;\n#endif\np = modelMatrix*p; vY = p.y; gl_Position = projectionMatrix*viewMatrix*p; }', fragmentShader: 'varying float vY; void main(){ gl_FragColor = vec4(vY,0.,0.,1.); }' });
    const hidden = [], home = L.root.parent, vis = L.root.visible, cc = r.getClearColor(new T.Color()), ca = r.getClearAlpha(); L.root.traverse((o) => { if (o.visible && ((o.isMesh && (/^p_(leaf|fence|sign)$|^b_/.test(o.name) || o.layers.mask !== 1)) || o === L.dome || o === L.sea || o === L.shaftMesh || o.isLight)) { hidden.push(o); o.visible = false; } });
    L.root.visible = true; sc.add(L.root); r.setClearColor(new T.Color(-20, 0, 0), 1); const sh = r.shadowMap.enabled; r.shadowMap.enabled = false; r.setRenderTarget(rt); r.clear(); r.render(sc, cam); const px = new Uint16Array(NX * NZ * 4); r.readRenderTargetPixels(rt, 0, 0, NX, NZ, px); r.setRenderTarget(null); r.shadowMap.enabled = sh; r.setClearColor(cc, ca); home.add(L.root); L.root.visible = vis; for (const o of hidden) o.visible = true; rt.dispose(); sc.overrideMaterial.dispose();
    let h = new Float32Array(NX * NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) h[(NZ - 1 - j) * NX + i] = T.DataUtils.fromHalfFloat(px[(j * NX + i) * 4]); // the picture is stored upside down
    for (const s of L.map.shafts) for (let j = Math.floor((s.z - s.d / 2 - Z0) / DEEP * NZ) - 1; j <= Math.ceil((s.z + s.d / 2 - Z0) / DEEP * NZ) + 1; j++) for (let i = Math.floor((s.x - s.w / 2 - X0) / WIDE * NX) - 1; i <= Math.ceil((s.x + s.w / 2 - X0) / WIDE * NX) + 1; i++) h[j * NX + i] = Math.max(h[j * NX + i], s.y); // skylights keep the rain out
    // shrink, then grow by one more step: wires disappear, roofs keep their shape and reach a hand further, so nothing drips down the inside of a wall
    const pass = (a, n, big) => { // the smallest (or biggest) height within n steps, first along the rows, then along the columns
      for (const step of [1, NX]) { const b = new Float32Array(a.length), m = step === 1 ? NX : NZ, lines = step === 1 ? NZ : NX, jump = step === 1 ? NX : 1; for (let l = 0; l < lines; l++) for (let i = 0, k = l * jump; i < m; i++, k += step) { let v = a[k]; for (let q = i < n ? -i : -n, e = i + n >= m ? m - 1 - i : n; q <= e; q++) { const u = a[k + q * step]; if (big ? u > v : u < v) v = u; } b[k] = v; } a = b; } return a; };
    const n = Math.max(1, Math.round(R.EDGE / 2 / WIDE * NX)); h = pass(pass(h, n, false), n + 1, true);
    const half = new Uint16Array(NX * NZ); for (let i = 0; i < half.length; i++) half[i] = T.DataUtils.toHalfFloat(h[i]); const tex = new T.DataTexture(half, NX, NZ, T.RedFormat, T.HalfFloatType); tex.minFilter = tex.magFilter = T.NearestFilter; tex.needsUpdate = true; return { h, tex };
  };
  w.roof = (x, z, L = G.level) => { const m = L.roof; if (!m) return -20; const i = Math.floor((x - X0) / WIDE * NX), j = Math.floor((z - Z0) / DEEP * NZ); return i < 0 || j < 0 || i >= NX || j >= NZ ? -20 : m.h[j * NX + i]; }; // height of whatever keeps the rain off at this spot

  /* ---------- drops and splashes ---------- */
  const seeds = (n) => { const a = new Float32Array(n * 4), r = G.rng(91); for (let i = 0; i < a.length; i++) a[i] = r(); return new T.InstancedBufferAttribute(a, 4); };
  const quad = (n) => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aSeed', seeds(n)); g.instanceCount = n; return g; };
  const LIT = 6, V3 = () => Array.from({ length: LIT }, () => new T.Vector3()), box = new T.Vector3(...R.AROUND), vel = new T.Vector3(R.WIND[0], -R.SPEED, R.WIND[1]);
  const common = { tRoof: U.tRoof, uRoof: U.uRoof, uTime: U.uTime, uCol: { value: new T.Vector3() }, uA: { value: 0 }, uWide: { value: 1 }, uL: { value: V3() }, uC: { value: V3() }, uFade: { value: 0 }, uMid: { value: new T.Vector3() }, uMove: { value: new T.Vector3() } };
  const HEAD = `attribute vec4 aSeed; uniform sampler2D tRoof; uniform vec4 uRoof; uniform float uTime, uA, uWide, uFade; uniform vec3 uCol, uL[${LIT}], uC[${LIT}], uMid, uMove; varying vec2 vQ; varying vec4 vC; varying float vS;
    float roof(vec2 p){ return textureLod(tRoof, (p-uRoof.xy)*uRoof.zw, 0.).r; }
    vec3 lit(vec3 p){ vec3 c = uCol; for (int i=0;i<${LIT};i++){ vec3 d = uL[i]-p; c += uC[i]/(1.2+dot(d,d)); } return c; }`;
  const mat = (vs, fs) => new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: common, side: T.DoubleSide, vertexShader: HEAD + vs, fragmentShader: 'varying vec2 vQ; varying vec4 vC; varying float vS; ' + fs });
  let drops = null, splashes = null; const f = (v) => Number(v).toFixed(4);
  const build = () => {
    drops = new T.Mesh(quad(R.DROPS), mat(`void main(){ const vec3 B = vec3(${R.AROUND.map(f).join()}); vec3 p = mod(aSeed.xyz*B+uMove-uMid+B*.5, B)+uMid-B*.5; float r = roof(p.xz); vec3 to = p-cameraPosition; float d = length(to), k = step(r, p.y)*smoothstep(.5,1.6,d)*(1.-smoothstep(${f(R.AROUND[0] * 0.36)},${f(R.AROUND[0] * 0.52)},d));
        vec3 ax = normalize(vec3(${f(vel.x)},${f(vel.y)},${f(vel.z)})), sd = normalize(cross(ax,to)); float wd = max(${f(R.WIDTH)}, d*.0009)*uWide; vec3 q = p-ax*position.y*${f(R.LENGTH)}*(.7+.6*aSeed.w)+sd*position.x*wd;
        vQ = position.xy; vS = 0.; vC = vec4(lit(p), uA*k*(.5+.5*aSeed.w)*exp(-d*uFade)); gl_Position = k > 0. ? projectionMatrix*viewMatrix*vec4(q,1.) : vec4(2.,2.,2.,1.); }`,
      'void main(){ float a = max(0., 1.-vQ.x*vQ.x)*smoothstep(0.,.25,vQ.y)*smoothstep(1.,.45,vQ.y); gl_FragColor = vec4(max(vC.rgb, 0.), clamp(vC.a*a, 0., 1.)); }'));
    splashes = new T.Mesh(quad(R.SPLASHES), mat(`float h1(float n){ return fract(sin(n)*43758.5453); }
      void main(){ float t = uTime/${f(R.SPLASH_TIME)}+aSeed.x*7., n = mod(floor(t), 997.), k = fract(t); const float B = ${f(R.SPLASH_REACH * 2)}; vec2 s = vec2(h1(n*1.37+aSeed.y*91.7), h1(n*2.11+aSeed.z*57.3)), g = mod(s*B-uMid.xz+B*.5, vec2(B))+uMid.xz-B*.5;
        float y = roof(g), e = max(max(abs(roof(g+vec2(.14,0.))-y),abs(roof(g-vec2(.14,0.))-y)),max(abs(roof(g+vec2(0.,.14))-y),abs(roof(g-vec2(0.,.14))-y))); vec3 p = vec3(g.x, y+.004, g.y); float d = distance(p,cameraPosition), a = step(e,.12)*step(-6.,y)*(1.-smoothstep(${f(R.SPLASH_REACH * 0.6)},${f(R.SPLASH_REACH)},d))*smoothstep(.4,1.,d);
        vec3 rt = vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); float z = ${f(R.SPLASH_SIZE)}*(.6+.8*aSeed.w); vec3 q = p+rt*position.x*z*(.45+.55*k)+vec3(0.,1.,0.)*position.y*z*1.15;
        vQ = position.xy; vS = k; vC = vec4(lit(p), uA*2.3*a*(1.-k)*exp(-d*uFade)); gl_Position = a > 0. ? projectionMatrix*viewMatrix*vec4(q,1.) : vec4(2.,2.,2.,1.); }`,
      // a small crown: a ring at the foot and droplets thrown up
      `void main(){ float a = smoothstep(.22,0.,abs(length(vec2(vQ.x,(vQ.y-.06)*3.4))-.25-.6*vS))*.4; for (int i=0;i<3;i++){ float s = (float(i)-1.)*.5, y = (.9-.3*abs(float(i)-1.))*4.*vS*(1.-vS)*.85, x = abs(vQ.x-s*(.3+.9*vS)*clamp(vQ.y/max(y,.05),0.,1.)); a += smoothstep(.12,.0,x)*smoothstep(y+.08,y-.12,vQ.y)*(.25+.75*vQ.y)*.8; } gl_FragColor = vec4(max(vC.rgb, 0.), clamp(vC.a*min(a,1.), 0., 1.)); }`));
    for (const m of [drops, splashes]) { m.frustumCulled = false; m.layers.set(1); m.renderOrder = 7; m.visible = false; m.matrixAutoUpdate = false; G.view.scene.add(m); }
  };

  /* ---------- switching ---------- */
  // Grey clouds light things differently, so shiny things get a grey sky to reflect.
  const greySky = (L) => { if (L.envGrey || L.id !== 'yard' || L.dark) return L.dark ? L.env : L.envGrey || L.env; const es = new T.Scene(); es.add(new T.Mesh(new T.SphereGeometry(50, 32, 20), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 vD; void main(){ float y = normalize(vD).y; gl_FragColor = vec4(y < 0. ? mix(vec3(.4,.4,.39), vec3(.16,.16,.16), smoothstep(0.,-.4,y)) : mix(vec3(.6,.62,.64), vec3(.8,.84,.9), smoothstep(0.,.8,y)), 1.); }' }))); const pm = new T.PMREMGenerator(G.view.r); L.envGrey = pm.fromScene(es, 0.03, 0.1, 200).texture; pm.dispose(); return L.envGrey; };
  // Everything rain needs on a map. Done while the map loads, so a rainy match starts without a hitch.
  w.ready = (L = G.level) => { if (!L.roof) L.roof = measure(L); if (!L.wetSpots) L.wetSpots = G.air.spots(L, (x, y, z) => w.roof(x, z, L) < y + 0.2); greySky(L); if (!drops) build(); };
  // what: [fog, rain], each 0 or 1. night: 0 or 1; The Last Stop is always at night. The map must be in use already.
  w.set = (what, night, scene) => { // scene: another entry of LOOK, for the picture behind the menu
    const L = G.level, V = G.view; if (L.setNight) L.setNight(!!night); w.night = L.dark ? 1 : 0; const fog = what && what[0] ? 1 : 0, rain = what && what[1] ? 1 : 0; w.fog = fog; w.rain = rain; const k = (w.look = scene && S.LOOK[L.lookId] && S.LOOK[L.lookId][scene] ? S.LOOK[L.lookId][scene] : fog && rain ? S.LOOK[L.lookId].both : fog ? S.LOOK[L.lookId].fog : rain ? S.LOOK[L.lookId].rain : null), base = L.look;
    L.sun.intensity = L.sunData.power * (k ? k.SUN : 1); if (L.shaftMesh) L.shaftMesh.visible = !k && !L.dark; U.uGrey.value = k ? k.GREY : 0; U.uMist.value.set(...(k ? k.FOG : base.fog), k ? k.HIDE : 0); U.uFogGlow.value.set(...(k ? k.GLOW : base.glow)); V.fu.uExposure.value = base.exposure * (k ? k.BRIGHT : 1); G.air.thick = k ? k.LAMPS : 1; L.setEnv(k && k.GREY > 0.5 ? greySky(L) : L.env);
    if (rain) { w.ready(L); U.tRoof.value = L.roof.tex; U.uRoof.value.set(X0, Z0, 1 / WIDE, 1 / DEEP); } else U.tRoof.value = G.blankTex; if (L.drySpots === undefined) L.drySpots = L.spots; L.spots = rain ? L.wetSpots : L.drySpots;
    U.uWet.value = rain; if (drops) drops.visible = splashes.visible = !!rain; w.fit(); V.setFog(); if (!rain && G.audio.rain) G.audio.rain(0, 0, 0);
  };
  w.clear = () => { if (w.look || w.rain || w.night) w.set([0, 0], 0); };
  w.fit = () => { if (!drops || !w.rain) return; const p = G.view.preset ? G.view.preset.PARTICLES : 1; drops.geometry.instanceCount = Math.round(R.DROPS * p); splashes.geometry.instanceCount = Math.round(R.SPLASHES * p); common.uWide.value = 1 / p; };
  G.onLevel.push(() => { w.look = null; w.fog = w.rain = 0; w.set([0, 0], 0); });

  /* ---------- every frame ---------- */
  let cover = 1, heard = 0; const fw = new T.Vector3(), near = [];
  let sides = 0; w.covered = (x, y, z) => { let n = 0; for (let i = 0; i < 9; i++) if (w.roof(x + ((i % 3) - 1) * 2, z + (((i / 3) | 0) - 1) * 2) > y + 0.3) n++; return n / 9; }; // 0: in the open, 1: well inside
  // How much of the rain outside comes in through doors, windows and open sides: looks in 8 directions for a spot in the rain that nothing solid blocks.
  w.openSides = (x, y, z) => { let n = 0; for (let i = 0; i < 8; i++) { const a = i * 0.7854, dx = Math.sin(a), dz = Math.cos(a), h = G.level.world.ray(x, y, z, dx, 0, dz, 10, G.MASK.SHOT), far = h ? h.t - 0.2 : 10; for (let d = 1.5; d <= far; d += 1.5) if (w.roof(x + dx * d, z + dz * d) < y) { n += 1 - d / 14; break; } } return n / 8; };
  w.update = (dt, live) => {
    if (!w.rain) return; const c = G.view.cam, p = c.position, L = G.level, u = common, t = U.uTime.value; fw.set(0, 0, -1).applyQuaternion(c.quaternion); u.uMid.value.set(p.x + fw.x * R.AROUND[0] * 0.26, p.y + 1.5 + fw.y * 3, p.z + fw.z * R.AROUND[2] * 0.26); u.uMove.value.set((vel.x * t) % box.x, (vel.y * t) % box.y, (vel.z * t) % box.z);
    const k = R.COLOUR[L.lookId], dark = L.dark; u.uCol.value.set(k[0], k[1], k[2]); u.uA.value = R.STRENGTH[L.lookId]; u.uFade.value = G.view.scene.fog.density * 1.4;
    near.length = 0; if (L.air) for (const l of L.air) { const pw = l.power * (l.mains ? L.mains : 1), d = Math.hypot(l.x - u.uMid.value.x, l.z - u.uMid.value.z); if (pw > 0.05 && d < 24) near.push([pw / (4 + d * d * 0.1), l, pw * G.smooth(24, 17, d)]); } near.sort((a, b) => b[0] - a[0]);
    for (let i = 0; i < LIT; i++) { const e = near[i]; if (!e) { u.uC.value[i].set(0, 0, 0); continue; } const q = e[2] * (dark ? 0.16 : 0.1); u.uL.value[i].set(e[1].x, e[1].y, e[1].z); u.uC.value[i].set(e[1].color[0] * q, e[1].color[1] * q, e[1].color[2] * q); }
    heard -= dt; if (heard <= 0 && G.audio.rain) { heard = 0.12; cover += (w.covered(p.x, p.y, p.z) - cover) * 0.45; sides += ((cover > 0.05 ? w.openSides(p.x, p.y, p.z) : 1) - sides) * 0.45; const o = Math.max(1 - cover, Math.min(0.85, sides * 1.1)), over = cover > 0.05 ? G.clamp(1.25 - (w.roof(p.x, p.z) - p.y) * 0.06, 0.35, 1) : 0; G.audio.rain(R.SOUND * o + R.SOUND_INSIDE * (1 - o), R.SOUND_ON_ROOF * cover * over, o); }
  };
})();
