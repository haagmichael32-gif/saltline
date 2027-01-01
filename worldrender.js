// worldrender.js - builds meshes, materials, sky, lights and baked lighting for each map, and switches between them.
(function () {
  const G = globalThis.G, T = globalThis.THREE;
  const f3 = (a) => a.map((v) => v.toFixed(5)).join(',');
  const U = (G.uniforms = { tNoise: { value: null }, tLight: { value: null }, uTime: { value: 0 },
    uRange: { value: 1 }, uDark: { value: 0 },         // the brightest light the baked pictures can hold; 1 at night
    tLight2: { value: null }, uMains: { value: 0 },    // lamps that need the power (only at the Last Stop): their light, and how bright they are now
    uSunDir: { value: new T.Vector3(...G.SUN.dir) },   // towards the sun or the moon
    uFogGlow: { value: new T.Vector3() },              // colour the fog takes on around it
    uFogFar: { value: new T.Vector3() },               // colour of the fog far from the camera. (On Low the fog near by takes on the light of the lamps around the player; the horizon must not)
    uTorch: { value: 0 },                              // the player's flashlight
    tDetail: { value: null },                          // fine bumps seen from close by
    tMirror: { value: null }, uMirror: { value: new T.Vector4() }, // what puddles and shiny floors reflect; x: how strongly, y: height of that floor, z w: one pixel of the screen
    tRoof: { value: null }, uRoof: { value: new T.Vector4() }, uWet: { value: 0 }, // height of the topmost surface everywhere, seen from above; how wet the rain has made everything under the open sky
    uMist: { value: new T.Vector4(0, 0, 0, 0) }, uGrey: { value: 0 },   // weather: colour of the fog in front of the sky and how much of the sky it hides; how cloudy it is
    uRim: { value: new T.Vector3() } });               // thin light around soldiers and zombies
  /* ---------- shadows of soldiers and zombies in the light of lamps ----------
     The sun and the moon throw real shadows already. The light of the lamps is baked into the maps and knows nothing of what moves. So for the bodies near the camera a
     small picture is taken of how each one looks from the lamp that shines on it most; what lies behind it in that picture loses exactly the light of that lamp. Every body
     also darkens the ground a little right where it stands. How many there are at most is set in graphics-settings.js (BODY_SHADOWS); 0 leaves it all out. */
  const SH = { MAX: 8, SPOTS: 14, TILE: 256, R: 1.32, NEAR: 26 }, v4 = (n) => Array.from({ length: n }, () => new T.Vector4());
  Object.assign(U, { tBody: { value: null }, uBodyN: { value: new T.Vector2() }, uBodyAll: { value: new T.Vector3() }, uBodyAt: { value: v4(SH.MAX) }, uBodyLamp: { value: v4(SH.MAX) }, uBodyC: { value: v4(SH.MAX) }, uBodyM: { value: Array.from({ length: SH.MAX }, () => new T.Matrix4()) }, uBodySpot: { value: v4(SH.SPOTS) } });
  const BODIES = ['tBody', 'uBodyN', 'uBodyAll', 'uBodyAt', 'uBodyLamp', 'uBodyC', 'uBodyM', 'uBodySpot'];
  const BODY_GLSL = `uniform sampler2D tBody; uniform vec2 uBodyN; uniform vec3 uBodyAll; uniform vec4 uBodyAt[${SH.MAX}], uBodyLamp[${SH.MAX}], uBodyC[${SH.MAX}], uBodySpot[${SH.SPOTS}]; uniform mat4 uBodyM[${SH.MAX}];
    vec3 bodyShade(vec3 bk, vec3 p, vec3 n){
      for (int i=0;i<${SH.SPOTS};i++){ if (float(i) >= uBodyN.y) break; vec3 d = p-uBodySpot[i].xyz; if (dot(d,d) < .8) bk *= 1.-uBodySpot[i].w*exp(-dot(d,d)*9.)*(.45+.55*max(n.y,0.)); }
      vec3 full = bk;
      for (int i=0;i<${SH.MAX};i++){ if (float(i) >= uBodyN.x) break; vec3 d = p-uBodyAt[i].xyz; float far = uBodyAt[i].w; if (dot(d,d) > far*far) continue;
        vec3 l = uBodyLamp[i].xyz-p; float l2 = dot(l,l), ln = sqrt(l2); l /= ln; float c = dot(n,l); if (c <= 0.) continue;
        vec4 q = uBodyM[i]*vec4(p,1.); vec2 t = q.xy/q.w; if (q.w <= 0. || max(abs(t.x),abs(t.y)) > .94) continue;
        float along = dot(-d, normalize(uBodyLamp[i].xyz-uBodyAt[i].xyz)), soft = clamp(log2(1.+uBodyLamp[i].w*min(length(d+vec3(0.,.95,0.)), max(along,0.)+.35)), 0., 4.) /* sharp at the feet, softer further away */, o = exp2(soft)*.62/${SH.TILE.toFixed(1)}; if (along < -.75) continue;
        vec2 tile = vec2(mod(float(i),4.), floor(float(i)*.25)), uv = t*.5+.5; float m = 0.;
        for (int k=0;k<4;k++){ vec2 s = k==0 ? vec2(.38,.92) : k==1 ? vec2(-.92,.38) : k==2 ? vec2(-.38,-.92) : vec2(.92,-.38); m += textureLod(tBody, (tile+clamp(uv+s*o,.012,.988))*vec2(.25,.5), max(soft-.6,0.)).r; }
        bk -= uBodyC[i].rgb*(m*.25*c*max(.12,l.y)/max(l2,.15)*(1.-smoothstep(far*.6,far,length(d)))*smoothstep(-.75,-.45,along)); }
      return max(bk, full*.12); }`;
  const shadeOf = () => { // the pictures of the bodies, and which lamp each one stands in
    let rt = null, now = [], seen = new Map(), frame = 0; const mask = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, fog: false, toneMapped: false }), set = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, 0.05, 60), size = new T.Vector4(), black = new T.Color(0), was = new T.Color(), mid = new T.Vector3(), M = new T.Matrix4(); mask.onBeforeCompile = () => {}; set.overrideMaterial = mask; set.matrixWorldAutoUpdate = false; cam.matrixAutoUpdate = true;
    const lampsFor = (b, W) => { // the two lamps that light this body most, if they make up a good part of all the light there
      const night = W.dark, x = b.at.x, y = b.at.y, z = b.at.z, had = b.L; let a = null, c = null, ea = 0, ec = 0; for (const l of W.map.lamps) { if (l.night && !night) continue; const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 150 || d2 < 0.3) continue; const e = l.power * (l.color[0] + l.color[1] + l.color[2]) / 3 * Math.max(0.12, dy / Math.sqrt(d2)) / d2 * (l.mains ? W.mains : 1) * (l === had[0].lamp ? 1.3 : l === had[1].lamp ? 1.12 : 1);
        if (e > ec && W.world.clear(x, y + 0.45, z, l.x, l.y, l.z, G.MASK.SEE)) { if (e > ea) { c = a; ec = ea; a = l; ea = e; } else { c = l; ec = e; } } }
      const all = G.ambientAt(x, y, z) * 2.3 * 0.09; had[0].next = ea > all ? a : null; had[1].next = ec > all * 1.4 ? c : null;
      for (const q of had) if (q.next) { const l = q.next, dx = x - l.x, dy = y - l.y, dz = z - l.z, d = Math.hypot(dx, dy, dz) || 1, hit = W.world.ray(x, y + 0.5, z, dx / d, dy / d, dz / d, 6, G.MASK.SEE); q.want = G.clamp((hit ? hit.t : 6) + 0.9, 1.6, 6.5); } }; // how far its shadow may reach: not through the floor into the room below
    const body = (m) => { let b = seen.get(m); if (!b) seen.set(m, (b = { m, at: new T.Vector3(), L: [0, 1].map(() => ({ lamp: null, next: null, k: 0, reach: 3, want: 3 })), t: Math.random() * 0.2, seen: 0 })); return b; };
    return (V, dt) => {
      const most = V.preset.BODY_SHADOWS || 0, W = G.level; U.uBodyN.value.set(0, 0); if (!most || !W || !W.map.lamps) return; frame++; now.length = 0; const c = V.cam.position, e = V.cam.matrixWorld.elements;
      for (const m of G.casters) { if (!m.root.visible || !m.root.parent) continue; const o = m.bones[0].position, r = m.root.position; const dx = r.x + o.x - c.x, dz = r.z + o.z - c.z, d = Math.hypot(dx, dz); if (d > SH.NEAR) continue; const ahead = -(dx * e[8] + dz * e[10]); if (ahead < -5) continue; const b = body(m); b.at.set(r.x + o.x, r.y + o.y, r.z + o.z); b.d = d - Math.min(0, ahead) * 2; b.seen = frame; now.push(b); }
      if (frame % 200 === 0) for (const [m, b] of seen) if (frame - b.seen > 600) seen.delete(m);
      now.sort((a, b) => a.d - b.d); let n = 0, s = 0; const near = SH.NEAR;
      for (const b of now) { if (s >= SH.SPOTS) break; const g = W.world.ground(b.at.x, b.at.z, 0.2, b.at.y + 0.1), y = Number.isFinite(g) ? g : b.at.y - 0.95, up = b.at.y - y; U.uBodySpot.value[s++].set(b.at.x, y, b.at.z, 0.42 * (1 - G.smooth(near * 0.6, near, b.d)) * (1 - G.smooth(1, 1.9, up))); }
      const r = V.r; let open = false; for (const b of now.slice(0, most)) if ((b.t -= dt) <= 0) { b.t = 0.22; lampsFor(b, W); }
      for (const turn of [0, 1]) for (const b of now) { // first the strongest lamp of every body, then the second one while there is room
        if (n >= Math.min(most, SH.MAX)) break; const q = b.L[turn]; if (q.next !== q.lamp) { q.k -= dt * 6; if (q.k <= 0) { q.k = 0; q.lamp = q.next; q.reach = q.want; } } else if (q.lamp) { q.k = Math.min(1, q.k + dt * 5); q.reach = G.damp(q.reach, q.want, 6, dt); } if (!q.lamp || q.k <= 0) continue;
        const l = q.lamp, d = Math.max(0.6, b.at.distanceTo(mid.set(l.x, l.y, l.z))), k = 1.2 * q.k * (1 - G.smooth(near * 0.7, near, b.d)) * (l.mains ? W.mains : 1); if (k < 0.02) continue;
        if (!open) { open = true; if (!rt) { rt = new T.WebGLRenderTarget(SH.TILE * 4, SH.TILE * 2, { format: T.RedFormat, type: T.UnsignedByteType, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, depthBuffer: false }); U.tBody.value = rt.texture; } r.getClearColor(was); shadeOf.a = r.getClearAlpha(); shadeOf.s = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; shadeOf.ac = r.autoClear; r.autoClear = false; r.setClearColor(black, 1); rt.scissorTest = false; rt.viewport.set(0, 0, rt.width, rt.height); rt.texture.generateMipmaps = true; r.setRenderTarget(rt); r.clear(); }
        cam.position.set(l.x, l.y, l.z); if (Math.abs(b.at.x - l.x) + Math.abs(b.at.z - l.z) < 0.02) cam.position.x += 0.03; cam.up.set(0, 1, 0); cam.lookAt(b.at.x, b.at.y - 0.08, b.at.z); cam.fov = G.clamp(Math.atan(SH.R / d) * 114.6 * 1.06, 4, 150); cam.near = Math.max(0.04, d - 1.7); cam.far = d + 2; cam.aspect = 1; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        b.m.root.updateMatrixWorld(); const B = b.m.body, list = (set.children = []), back = []; if (B) { const e = B.meshes[Math.min(1, B.meshes.length - 1)]; back.push([e, e.visible]); e.visible = true; list.push(e); } else list.push(b.m.mesh); if (b.m.gunPivot && b.m.gunPivot.visible && b.m.gun) list.push(b.m.gun); for (const q of [b.m.blade, b.m.knife, b.m.nade]) if (q && q.visible && q.isObject3D) list.push(q);
        rt.viewport.set((n % 4) * SH.TILE, (n >> 2) * SH.TILE, SH.TILE, SH.TILE); rt.texture.generateMipmaps = false; r.setRenderTarget(rt); r.render(set, cam); for (const [q, v] of back) q.visible = v; set.children = [];
        U.uBodyAt.value[n].set(b.at.x, b.at.y, b.at.z, q.reach); U.uBodyLamp.value[n].set(l.x, l.y, l.z, 12 / d); U.uBodyC.value[n].set(l.color[0] * l.power * k, l.color[1] * l.power * k, l.color[2] * l.power * k, 0); U.uBodyM.value[n].multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); n++;
      }
      if (open) { set.children = []; rt.texture.generateMipmaps = true; rt.viewport.set(0, 0, 1, 1); r.setRenderTarget(rt); r.render(set, cam); /* nothing: this only makes the smaller copies of the picture */ r.setRenderTarget(null); r.setClearColor(was, shadeOf.a); r.shadowMap.autoUpdate = shadeOf.s; r.autoClear = shadeOf.ac; } { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const grow = (x, z, r) => { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); z0 = Math.min(z0, z - r); z1 = Math.max(z1, z + r); }; for (let i = 0; i < s; i++) { const v = U.uBodySpot.value[i]; grow(v.x, v.z, 0.7); } for (let i = 0; i < n; i++) { const v = U.uBodyAt.value[i]; grow(v.x, v.z, v.w * 0.75); } U.uBodyAll.value.set((x0 + x1) / 2, (z0 + z1) / 2, ((x1 - x0) ** 2 + (z1 - z0) ** 2) / 4); } // everything further away need not look
      U.uBodyN.value.set(n, s);
    };
  };

  // Every material gets the numbers that are the same everywhere.
  const SHARED = ['uSunDir', 'uFogGlow', 'uFogFar', 'uTorch'];
  G.shared = (s) => { for (const k of SHARED) s.uniforms[k] = U[k]; };
  T.Material.prototype.onBeforeCompile = function (s) { G.shared(s); };

  /* ---------- how each map looks from far away and through the air ---------- */
  // fog: colour and density. glow: added to it towards the sun or moon. exposure: of the whole picture. least: how dark moving things may get.
  const LOOK = (G.LOOK = {
    yard: { fog: [0.72, 0.66, 0.62], density: 0.0042, glow: [1.1, 0.62, 0.28], exposure: 1.02, least: 0.05 },
    yardNight: { fog: [0.045, 0.056, 0.082], density: 0.0056, glow: [0.03, 0.04, 0.06], exposure: 2.25, least: 0.12 },
    range: { fog: [0.72, 0.66, 0.62], density: 0.0011, glow: [1.1, 0.62, 0.28], exposure: 1.02, least: 0.05 }, // always clear, so that 300 metres can be seen
    stop: { fog: [0.05, 0.061, 0.08], density: 0.0135, glow: [0.03, 0.04, 0.06], exposure: 2.25, least: 0.12 },
  });

  const SKY_GLSL = `
    const vec3 SUN = vec3(${f3(G.SUN.dir)});
    vec3 skyBase(vec3 d){ float m = max(0., dot(d, SUN)); float h = pow(1.-max(d.y,0.),4.); float g = pow(m,6.)*.45+pow(m,40.)*.8;
      return mix(vec3(.2,.4,.78), vec3(.95,.8,.68), h)*1.15 + g*vec3(1.5,.95,.5); }`;
  G.SKY_GLSL = SKY_GLSL;
  // The night sky over Saltline Yard without clouds, moon and stars.
  const NIGHT_GLSL = `
    const vec3 MOON = vec3(${f3(G.LIGHTING.yardNight.sun.dir)});
    vec3 nightBase(vec3 d){ float up = max(d.y,0.), m = max(0., dot(d, MOON)); return mix(vec3(.009,.015,.034), vec3(.043,.054,.082), pow(1.-up,3.)) + vec3(.05,.03,.014)*pow(1.-up,12.) + vec3(.55,.7,1.)*(pow(m,9.)*.045+pow(m,70.)*.16); }`;

  // Global fog: warmer (or brighter) towards the sun or moon.
  const C = T.ShaderChunk;
  C.fog_pars_vertex = C.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vFogPos;');
  C.fog_vertex = C.fog_vertex.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z; vFogPos = mvPosition.xyz;');
  C.fog_pars_fragment = C.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vFogPos; uniform vec3 uSunDir, uFogGlow, uFogFar;');
  C.fog_fragment = `#ifdef USE_FOG
    float fd = length(vFogPos); vec3 fdir = vFogPos/max(fd,1e-4);
    float fs = max(0., dot(fdir, normalize((viewMatrix*vec4(uSunDir,0.)).xyz)));
    float fogFactor = 1.0 - exp(-pow(fd*fogDensity,1.25));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(fogColor, uFogFar, smoothstep(26., 70., fd)) + uFogGlow*(pow(fs,5.)*.45+pow(fs,24.)*.6), fogFactor);
  #endif`;
  // The flashlight: a cone of light from the camera, added to every lit surface. No shader has to be rebuilt to switch it on.
  C.lights_pars_begin = 'uniform float uTorch;\n' + C.lights_pars_begin;
  // Sun glints on smooth steel stay bright but can never blow up into a flash.
  C.lights_fragment_end += `
    reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(2.)); reflectedLight.indirectSpecular = min(reflectedLight.indirectSpecular, vec3(2.));
    if (uTorch > 0.) { float td = length(geometryPosition); vec3 tv = geometryPosition/max(td,1e-3); float tc = smoothstep(.76,.98, dot(tv, normalize(vec3(.05,-.04,-1.)))); tc = tc*.75+tc*tc*tc*.6;
      reflectedLight.directDiffuse += BRDF_Lambert(material.diffuseColor)*vec3(1.,.95,.84)*uTorch*2.6*tc*(.25+.75*max(dot(geometryNormal,-tv),0.))*smoothstep(.3,1.6,td)/(1.+td*td*.045); }`;

  const NORMALS = `
    #ifdef USE_NORMALMAP_TANGENTSPACE
      vec3 mapN = vec3(gNr.xy*2.0-1.0, 0.0); mapN.z = sqrt(max(0.0, 1.0-dot(mapN.xy,mapN.xy))); mapN.xy *= normalScale;
      GROUND
      gBump = mapN.xy;
      normal = normalize(tbn*mapN);
    #endif`;

  const DYN = []; // materials of moving things: they take on the surroundings of whichever map is in use
  G.followEnv = (m) => { DYN.push(new WeakRef(m)); return m; };
  let made = { two: false }; // the map being built

  /* Rain on the ground: rings that spread where drops land. Returns how far the surface leans. */
  const RINGS = `vec2 rings(vec2 p){ vec2 n = vec2(0.); for (int k=0;k<2;k++){ vec2 q = p*(3.1+float(k)*1.7)+float(k)*7.3, c = floor(q), f = fract(q)-.5; vec2 h = fract(sin(vec2(dot(c,vec2(127.1,311.7)),dot(c,vec2(269.5,183.3))))*43758.5453);
      float t = fract(uTime*(1.1+h.x*.6)+h.y); vec2 d = f-(h-.5)*.4; float l = length(d), w = smoothstep(.07,0.,abs(l-t*.42))*(1.-t)*(1.-t); n += d/max(l,.02)*w*sin((l-t*.42)*60.); } return n; }`;
  const f1 = (v) => Number(v).toFixed(4), v3 = (a) => 'vec3(' + a.map(f1).join(',') + ')';

  /* Material factory. kind: 'lm' atlas-lit box faces, 'vl' vertex-lit props, 'dyn' moving objects.
     bare: its paint wears down to grey steel. edge: worn round edges (numbers in graphics-settings.js). mirror: 'wet' puddles or 'shiny' floor. rim: gets a thin outline of light. */
  G.makeMat = (kind, texName, o = {}) => {
    const t = texName && G.tex[texName], ground = o.ground, RANGE = 'uRange', two = made.two && kind !== 'dyn';
    const m = new T.MeshStandardMaterial({ color: o.color === undefined ? 0xffffff : o.color, metalness: o.metal || 0, roughness: o.rough === undefined ? 1 : o.rough, vertexColors: o.vc !== false, side: o.side || T.FrontSide, transparent: !!o.transparent, alphaTest: o.alphaTest || 0, depthWrite: o.depthWrite !== false });
    if (t) { m.map = t.map || t; if (t.nr) { m.normalMap = t.nr; m.normalScale.set(o.bump || 1, o.bump || 1); } }
    if (o.polygonOffset) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
    m.envMap = G.env; m.envMapIntensity = 1; m.shadowSide = T.DoubleSide;
    const hasNr = !!(t && t.nr), still = kind !== 'dyn', fine = still && hasNr, E = kind === 'lm' && hasNr && G.GFX.EDGES[o.edge], MR = G.GFX.MIRROR;
    if (kind === 'dyn') G.followEnv(m);
    m.onBeforeCompile = (s) => {
      G.shared(s); if (two) { s.uniforms.tLight2 = U.tLight2; s.uniforms.uMains = U.uMains; }
      s.uniforms.tLight = U.tLight; s.uniforms.tNoise = U.tNoise; s.uniforms.uTime = U.uTime; if (still) for (const k of ['uRange', 'uDark', 'tDetail', 'tMirror', 'uMirror', 'tRoof', 'uRoof', 'uWet', ...BODIES]) s.uniforms[k] = U[k]; if (o.rim) s.uniforms.uRim = U.uRim;
      const attr = kind === 'lm' ? 'attribute vec2 aLm; varying vec2 vLm; attribute vec4 aEd; varying vec4 vEd;' : kind === 'vl' ? `uniform float uRange; attribute vec3 aIrr; varying vec3 vIrr; ${two ? 'attribute vec3 aIrr2; uniform float uMains;' : ''}` : '';
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + attr + ' varying vec3 vWp; varying vec3 vWn;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vWp = (modelMatrix*vec4(transformed,1.)).xyz; vWn = mat3(modelMatrix)*objectNormal;
          ${kind === 'lm' ? 'vLm = aLm; vEd = aEd;' : kind === 'vl' ? `vIrr = aIrr*aIrr*${RANGE}${two ? ` + aIrr2*aIrr2*${RANGE}*uMains` : ''};` : ''}`);
      let fs = s.fragmentShader.replace('#include <common>', `#include <common>
          uniform sampler2D tLight; uniform sampler2D tNoise; uniform float uTime; varying vec3 vWp; varying vec3 vWn; float gWet = 0., gOpen = 0.; vec4 gNr = vec4(.5,.5,1.,0.), gDet = vec4(.5); vec2 gBump = vec2(0.), gEdge = vec2(0.); float gWear = 0.; ${still ? 'uniform float uRange, uDark; uniform sampler2D tDetail, tMirror, tRoof; uniform vec4 uMirror, uRoof; uniform float uWet; ' + BODY_GLSL : ''} ${ground ? RINGS : ''} ${o.rim ? 'uniform vec3 uRim;' : ''} ${two ? 'uniform float uMains;' + (kind === 'lm' ? 'uniform sampler2D tLight2;' : '') : ''}
          ${kind === 'lm' ? 'varying vec2 vLm; varying vec4 vEd;' : kind === 'vl' ? 'varying vec3 vIrr;' : ''}`);
      if (hasNr) fs = fs.replace('#include <map_fragment>', `#include <map_fragment>
          gNr = texture2D(normalMap, vNormalMapUv);`).replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(metalness, .95, gNr.a);');
      if (hasNr && o.bare) fs = fs.replace('#include <color_fragment>', `#include <color_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5,.49,.47), gNr.a*.9);`);
      if (fine) fs = fs.replace('#include <map_fragment>', `#include <map_fragment>
          { vec3 an = abs(vWn); gDet = texture2D(tDetail, (an.y > .6 ? vWp.xz : an.x > an.z ? vWp.zy : vWp.xy)*1.9); diffuseColor.rgb *= .84+.32*gDet.a; }`);
      if (still && !o.noMacro) fs = fs.replace('#include <alphamap_fragment>', `
          { if (uWet > 0.) { vec3 wp = vWp+normalize(vWn)*.22; float rh = texture2D(tRoof, (wp.xz-uRoof.xy)*uRoof.zw).r; gOpen = uWet*smoothstep(rh-.3, rh-.08, wp.y); } // under the open sky?
            vec2 q = abs(vWn.y) > .6 ? vWp.xz : vec2(vWp.x+vWp.z, vWp.y);
            vec3 n1 = texture2D(tNoise, q*.021).rgb, n2 = texture2D(tNoise, q*.13+.3).rgb;
            diffuseColor.rgb *= .8 + .4*n1.r*(.6+.8*n2.g);
            if (abs(vWn.y) < .5) { float g = (1.-smoothstep(0., .55+n2.r*.9, vWp.y)); diffuseColor.rgb *= mix(vec3(1.), vec3(.56,.5,.43), g*.75); }
            ${E ? `{ vec4 fw = fwidth(vEd)*1.4+1e-5, w = max(vec4(${f1(E.W)}), fw), k = (1.-smoothstep(vec4(0.), w, vEd))*clamp(${f1(E.W)}/fw, 0., 1.); gEdge = vec2(k.y-k.x, k.w-k.z); // the corner turns towards the next side
                float far = min(min(vEd.x,vEd.y),min(vEd.z,vEd.w)), chew = texture2D(tNoise, q*.9).b*.6+gDet.a*.5+n2.g*.25, ww = ${f1(E.W)}*(.2+1.5*smoothstep(.62,.95,chew));
                gWear = ${f1(E.WEAR)}*smoothstep(.06,.34,min(vEd.x+vEd.y,vEd.z+vEd.w))*(1.-smoothstep(ww*.6, ww+fw.x, far))*smoothstep(.6,.85,chew)*clamp(${f1(E.W * 1.2)}/max(fw.x,fw.z),0.,1.); diffuseColor.rgb = mix(diffuseColor.rgb, ${v3(E.RGB)}*(.7+.6*gDet.a), gWear); }` : ''}
            ${ground ? `float w = smoothstep(.555-.085*gOpen,.64-.05*gOpen, n1.g*.55+n2.r*.45 + (texture2D(tNoise, vWp.xz*.5).b-.5)*.09); gWet = w; diffuseColor.rgb *= mix(1., .42, w);` : ''}
            diffuseColor.rgb *= 1.-.36*gOpen*(1.-gWet); }`);
      if (hasNr) {
        fs = fs.replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness*gNr.b${fine ? '*(.8+.4*gDet.b)' : ''}; roughnessFactor = mix(roughnessFactor, .06, smoothstep(.35,.9,gWet)); roughnessFactor = mix(roughnessFactor, vWn.y > .6 ? .2 : .34, gOpen*.75*(1.-gWet));`)
          .replace('#include <normal_fragment_maps>', NORMALS.replace('GROUND', `${fine ? 'mapN.xy += (gDet.rg*2.-1.)*.34; mapN.xy += gEdge*.95;' : ''}
            ${ground ? 'mapN = normalize(mix(mapN, vec3(0.,0.,1.), smoothstep(.2,.7,gWet))); if (gOpen > 0.) mapN.xy += rings(vWp.xz)*smoothstep(.3,.8,gWet)*gOpen*.5*(1.-smoothstep(8.,22.,length(vViewPosition)));' : ''}`));
        if (E && E.METAL) fs = fs.replace('mix(metalness, .95, gNr.a);', `mix(metalness, .95, max(gNr.a, gWear*${f1(E.METAL)}));`);
      }
      if (kind !== 'dyn') {
        const src = kind === 'lm' ? `vec3 bk = texture2D(tLight, vLm).rgb; bk = bk*bk*${RANGE};${two ? ` { vec3 b2 = texture2D(tLight2, vLm).rgb; bk += b2*b2*${RANGE}*uMains; }` : ''}` : `vec3 bk = clamp(vIrr, 0., ${RANGE});`;
        fs = fs.replace('#include <lights_fragment_maps>', `
          #if defined(RE_IndirectDiffuse)
            ${src}
            { float lift = 1. + 1.5*exp(-dot(bk,vec3(.34))*2.4); vec2 ba = vWp.xz-uBodyAll.xy; if (uBodyN.y > 0. && dot(ba,ba) < uBodyAll.z) bk = bodyShade(bk, vWp, normalize(vWn)); bk *= lift; } // lift deep shade, as an eye adapting would
            { vec3 L = normalize((viewMatrix*vec4(.3,.8,.35,0.)).xyz); float a = .62+.38*dot(geometryNormal,L), b = .62+.38*dot(nonPerturbedNormal,L); irradiance += bk*clamp(a/max(b,.1),.55,1.5); }
          #endif
          #if defined(RE_IndirectSpecular)
            radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness)*clamp(dot(bk,vec3(.34))*.42,0.,1.05)${ground ? '*(1.-.62*uDark*max(gWet,gOpen*.6))' : ''}; // at night a puddle without a mirror would look like snow
            ${o.mirror ? `{ float mk = uMirror.x*step(abs(vWp.y-uMirror.y), .07)*step(.7, vWn.y)*${o.mirror === 'wet' ? `smoothstep(.3,.8,max(gWet,gOpen*.45))*${f1(MR.PUDDLES)}` : `(1.-smoothstep(.34,.66,material.roughness))*${f1(MR.SHINY_FLOORS)}`};
              if (mk > .01) radiance = mix(radiance, textureLod(tMirror, vec2(1.-gl_FragCoord.x*uMirror.z, gl_FragCoord.y*uMirror.w) + gBump*${f1(MR.RIPPLE)}, sqrt(material.roughness)*5.5-1.).rgb*1.35, mk); }` : ''}
          #endif`);
      }
      if (o.rim) fs = fs.replace('#include <opaque_fragment>', `{ float rf = 1.-saturate(dot(${o.key === 'glb' ? 'nonPerturbedNormal' : 'normal'}, normalize(vViewPosition))); outgoingLight += uRim*rf*rf*rf*(.45+.55*normal.y)*(.35+.65*min(envMapIntensity,1.))${o.key === 'glb' ? '*(.25+.6*diffuseColor.rgb)' : ''}; }
#include <opaque_fragment>`);
      fs = fs.replace('#include <color_fragment>', T.ShaderChunk.color_fragment.replace(/vColor/g, 'saturate(vColor)')); // past the edge of a hair-thin triangle the values run wild
      if (o.patch) fs = o.patch(fs);
      s.fragmentShader = fs;
    };
    m.customProgramCacheKey = () => [kind, two ? 2 : 1, ground ? 1 : 0, hasNr ? 1 : 0, o.noMacro ? 1 : 0, o.bare ? 1 : 0, E ? o.edge : '', o.mirror || '', o.rim ? 1 : 0, o.key || ''].join('|');
    return m;
  };

  const b64 = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };

  /* Which edges of each side of a box can be seen as an edge (bits: left, right, bottom, top). Where the next box carries on, or something stands against it, there is no edge to wear down. */
  G.openEdges = (map, faces) => {
    const grid = new Map(), out = new Map(), S = 3, key = (x, z) => (Math.floor(x / S) + 500) * 2000 + Math.floor(z / S) + 500;
    for (const b of map.boxes) { const c = Math.cos(b.ry), s = Math.sin(b.ry), hx = (Math.abs(c) * b.w + Math.abs(s) * b.d) / 2, hz = (Math.abs(s) * b.w + Math.abs(c) * b.d) / 2, q = { b, c, s }; for (let i = Math.floor((b.x - hx) / S); i <= Math.floor((b.x + hx) / S); i++) for (let j = Math.floor((b.z - hz) / S); j <= Math.floor((b.z + hz) / S); j++) { const k = (i + 500) * 2000 + j + 500; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(q); } }
    const full = (x, y, z) => { const l = grid.get(key(x, z)); if (l) for (const { b, c, s } of l) { if (y < b.y || y > b.y + b.h) continue; const dx = x - b.x, dz = z - b.z; if (Math.abs(dx * c - dz * s) <= b.w / 2 && Math.abs(dx * s + dz * c) <= b.d / 2) return true; } return false; };
    const A = 0.012, B = 0.008;
    for (const f of faces) {
      let bits = 0; const du = f.eu.map((v) => v / f.lu), dv = f.ev.map((v) => v / f.lv), n = f.n;
      for (let e = 0; e < 4; e++) { const u = e < 2, end = e & 1, dir = u ? du : dv, sg = end ? 1 : -1, along = u ? f.ev : f.eu, base = [0, 1, 2].map((i) => f.o[i] + (end ? (u ? f.eu : f.ev)[i] : 0)); let open = 0;
        for (const t of [0.12, 0.5, 0.88]) { const p = [0, 1, 2].map((i) => base[i] + along[i] * t + dir[i] * sg * A); if (!full(p[0] - n[0] * B, p[1] - n[1] * B, p[2] - n[2] * B) && !full(p[0] + n[0] * B, p[1] + n[1] * B, p[2] + n[2] * B)) open++; }
        if (open > 1) bits |= 1 << e; }
      out.set(f, bits);
    }
    return out;
  };

  /* ---------- one map ---------- */
  const LEVELS = {}; let envNow = null;
  const script = (src) => new Promise((r, j) => { const s = document.createElement('script'); s.src = src; s.onload = r; s.onerror = () => j(new Error('could not load ' + src)); document.head.append(s); });
  const buildLevel = async (id, scene, renderer) => {
    const LV = G.LIGHTING[id]; if (!G[LV.data]) try { await script(LV.file); } catch (e) { console.warn(e.message); } // the light of the second map is fetched when it is first needed
    const look = LOOK[id], map = LV.build(), L = G[LV.data], SUN = LV.sun, two = LV.layers === 2, root = new T.Group(), atlas = G.buildFaces(map), day = id !== 'stop', W = { id, lookId: id === 'range' ? 'yard' : id, look, root, map, faces: atlas.faces, world: map.world, sunData: SUN, PR: LV.probes, range: LV.range, two, glass: [], barrels: [], dark: !day }, yard = id === 'yard'; root.name = id;
    const NV = yard && G.LIGHTING.yardNight, ND = NV && G[NV.data], fits = (D) => D && D.w === atlas.w && D.h === atlas.h && D.faces === atlas.faces.length && D.props === G.propVertexCount(map); // the same map at night
    const valid = fits(L), validN = fits(ND); if (yard && !validN) console.warn('Baked night lighting is missing or stale - run: node bake.js 128 yardNight');
    if (!valid) console.warn('Baked lighting is missing or stale - run: node bake.js 128 ' + id);
    U.tNoise.value = G.tex.noise; U.tDetail.value = G.tex.detail; if (!U.tMirror.value) { const t = (G.blankTex = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)); t.needsUpdate = true; U.tMirror.value = U.tRoof.value = t; }
    // lightmap
    const load = async (src) => { const img = new Image(); await new Promise((r, j) => { img.onload = r; img.onerror = j; img.src = src; });
      const t = new T.Texture(img); t.colorSpace = T.NoColorSpace; t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t; };
    if (valid) {
      W.light = await load(L.atlas); W.probes = b64(L.probes); if (two) { W.light2 = await load(L.atlas2); W.probes2 = b64(L.probes2); }
    } else { const t = new T.DataTexture(new Uint8Array([140, 140, 140, 255]), 1, 1); t.needsUpdate = true; W.light = W.light2 = t; }
    if (yard) { if (validN) { W.lightNight = await load(ND.atlas); W.probesNight = b64(ND.probes); } else { const t = new T.DataTexture(new Uint8Array([70, 74, 84, 255]), 1, 1); t.needsUpdate = true; W.lightNight = t; } }

    /* sky */
    const SKIN = 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position = p.xyww; }';
    // night: a moon behind drifting fog. The surroundings that things reflect are a plain soft light, because how bright they are comes from the baked light.
    const nightMat = (seen) => new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { tNoise: U.tNoise, uTime: U.uTime, uMist: U.uMist }, vertexShader: SKIN,
      fragmentShader: `varying vec3 vD; uniform sampler2D tNoise; uniform float uTime; uniform vec4 uMist; const vec3 SUN = vec3(${f3(SUN.dir)}); void main(){ vec3 d = normalize(vD);
        ${seen ? `float up = max(d.y,0.), h = pow(1.-up,2.6), m = max(0.,dot(d,SUN)); vec2 q = d.xz/(up+.2)*.06 + uTime*.0009; float n = texture2D(tNoise,q).r*.6 + texture2D(tNoise,q*2.7+.2).g*.28 + texture2D(tNoise,q*7.+.5).g*.12;
          vec3 c = mix(vec3(.012,.018,.034), vec3(${f3(look.fog)}), h); c += vec3(.55,.7,1.)*(pow(m,9.)*.05 + pow(m,70.)*.22 + smoothstep(.9982,.99905,dot(d,SUN))*1.1)*(.35+.9*smoothstep(.3,.62,n)); c += vec3(.02,.026,.036)*smoothstep(.45,.7,n)*(1.-h); c = mix(c, uMist.rgb, min(1.,uMist.a*1.8)*(1.-smoothstep(.0,.42,up))); /* the horizon sinks into the mist */`
        : 'float k = d.y*.5+.5; vec3 c = mix(vec3(.5,.47,.44), vec3(.78,.84,.98), smoothstep(.1,.9,k));'} gl_FragColor = vec4(c,1.); }` });
    const skyMat = !day ? nightMat : (cloudy) => new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { tNoise: U.tNoise, uTime: U.uTime, uMist: U.uMist, uGrey: U.uGrey },
      vertexShader: SKIN,
      fragmentShader: `varying vec3 vD; uniform sampler2D tNoise; uniform float uTime, uGrey; uniform vec4 uMist; ${SKY_GLSL}
        void main(){ vec3 d = normalize(vD); vec3 c = skyBase(d);
        ${cloudy ? `float up = max(d.y, 0.); vec2 q = d.xz/(up+.16)*.085 + uTime*.0006;
          float n = texture2D(tNoise,q).r*.6 + texture2D(tNoise,q*2.7+.2).g*.28 + texture2D(tNoise,q*7.+.5).g*.12;
          float cl = smoothstep(.47,.74,n)*smoothstep(.015,.2,d.y); float n2 = texture2D(tNoise,q+SUN.xz*.022).r*.6 + .2;
          float lit = clamp(.62+(n-n2)*2.6,0.,1.); float m = max(0.,dot(d,SUN));
          vec3 cc = mix(vec3(.62,.58,.62), vec3(1.75,1.42,1.12), lit) + pow(m,14.)*vec3(1.5,1.,.55);
          c = mix(c, cc, cl*.82);
          c += vec3(1.,.86,.62)*smoothstep(.99945,.9997,dot(d,SUN))*60.*(1.-cl*.9);
          c = mix(c, vec3(.5,.53,.57)*(.72+.75*n)*(1.-.25*up), uGrey*.95); c = mix(c, uMist.rgb, uMist.a*(1.-.45*smoothstep(.1,.9,up)));
          if (d.y < 0.) c = mix(c, mix(vec3(.42,.42,.42), uMist.rgb, uMist.a), smoothstep(0.,-.05,d.y));` : `if (d.y < 0.) c = mix(vec3(.62,.52,.44), vec3(.24,.2,.17), smoothstep(0.,-.35,d.y));`}
        gl_FragColor = vec4(c,1.); }` });
    // the same sky at night: stars, a moon and clouds that it lights up
    const yardNightMat = () => new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { tNoise: U.tNoise, uTime: U.uTime, uMist: U.uMist, uGrey: U.uGrey }, vertexShader: SKIN,
      fragmentShader: `varying vec3 vD; uniform sampler2D tNoise; uniform float uTime, uGrey; uniform vec4 uMist; ${NIGHT_GLSL}
        void main(){ vec3 d = normalize(vD); float up = max(d.y,0.), m = max(0.,dot(d,MOON)); vec3 c = nightBase(d);
          vec2 q = d.xz/(up+.16)*.085 + uTime*.0006; float n = texture2D(tNoise,q).r*.6 + texture2D(tNoise,q*2.7+.2).g*.28 + texture2D(tNoise,q*7.+.5).g*.12, cl = smoothstep(.47,.76,n)*smoothstep(.015,.2,d.y);
          vec3 s = d*190., i = floor(s), f = fract(s)-.5; float h = fract(sin(dot(i,vec3(127.1,311.7,74.7)))*43758.5453), st = step(.986,h)*smoothstep(.34,.05,length(f))*(.3+.7*fract(h*917.)); c += vec3(.8,.88,1.)*st*.5*smoothstep(.02,.3,d.y)*(1.-cl)*(1.-uGrey);
          vec3 mv = d-MOON*dot(d,MOON); float disc = smoothstep(.99868,.99884,dot(d,MOON)); c = mix(c, vec3(1.15,1.2,1.25)*(.72+.5*texture2D(tNoise,mv.xy*7.+.37).r), disc*(1.-cl*.8)*(1.-uGrey*.9));
          vec3 cc = mix(vec3(.028,.036,.056), vec3(.1,.125,.17), smoothstep(.5,.8,n)*.4+pow(m,10.)*.9); c = mix(c, cc, cl*.8);
          c = mix(c, vec3(.03,.036,.05)*(.6+.8*n)+vec3(.5,.62,.9)*pow(m,24.)*.06, uGrey*.95); c = mix(c, uMist.rgb, uMist.a*(1.-.35*smoothstep(.1,.9,up)));
          if (d.y < 0.) c = mix(c, mix(vec3(.02,.024,.032), uMist.rgb, uMist.a), smoothstep(0.,-.05,d.y)); gl_FragColor = vec4(c,1.); }` });
    const dome = new T.Mesh(new T.SphereGeometry(900, 40, 24), skyMat(true)); dome.frustumCulled = false; dome.renderOrder = -10; root.add(dome); W.dome = dome;
    const es = new T.Scene(); es.add(new T.Mesh(new T.SphereGeometry(50, 32, 20), skyMat(false)));
    const pm = new T.PMREMGenerator(renderer); W.env = pm.fromScene(es, 0.02, 0.1, 200).texture; if (yard) { es.children[0].material = nightMat(false); W.envNight = pm.fromScene(es, 0.02, 0.1, 200).texture; } pm.dispose(); const envWas = G.env; G.env = W.env; made = { two };

    /* sun */
    const sun = (W.sun = new T.DirectionalLight(new T.Color(...SUN.color), SUN.power));
    sun.target.position.set(0, 0, 0); root.add(sun, sun.target); sun.castShadow = true;
    const aim = (S) => { sun.color.setRGB(...S.color); sun.intensity = S.power; sun.position.set(...S.dir).multiplyScalar(90); const cam = sun.shadow.camera, m = new T.Matrix4().lookAt(sun.position, sun.target.position, new T.Vector3(0, 1, 0)).setPosition(sun.position).invert(), b = new T.Box3(), H = map.shade || { x0: -46.5, x1: 46.5, z0: -32.5, z1: 32.5, y0: map.floor || 0, y1: yard ? 14 : 9 };
      for (const x of [H.x0, H.x1]) for (const z of [H.z0, H.z1]) for (const y of [H.y0, H.y1]) b.expandByPoint(new T.Vector3(x, y, z).applyMatrix4(m));
      cam.left = b.min.x; cam.right = b.max.x; cam.bottom = b.min.y; cam.top = b.max.y; cam.near = -b.max.z - 15; cam.far = -b.min.z + 2; cam.updateProjectionMatrix(); }; aim(SUN);
    { sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035; sun.shadow.radius = 1.6; }

    /* box faces, merged per material */
    const groups = {};
    for (const f of atlas.faces) { const k = f.mat; (groups[k] = groups[k] || []).push(f); }
    W.meshes = []; W.details = []; const TILE = 24;
    const lmMats = {}, matOpts = { sand: { bump: 0.45 }, asphalt: { ground: true, bump: 0.9, mirror: 'wet' }, dirt: { ground: true, bump: 1.1, mirror: 'wet' }, tile: { bump: 0.7, mirror: 'shiny' }, floor: { mirror: 'shiny' }, metal: { metal: 0.12, bump: 0.6, bare: true }, contain: { metal: 0.12, bump: 1.1, bare: true }, corr: { metal: 0.1, bump: 1.1 }, grate: { metal: 0.3, bump: 1 }, facade: { bump: 0.6, key: 'homes', patch: (fs) => fs.replace('#include <emissivemap_fragment>', `if (uDark > .5 && abs(vWn.y) < .5) { // at night somebody is home here and there
          vec2 hc = floor(vMapUv*4.), hf = fract(vMapUv*4.); float hr = fract(sin(dot(hc+floor(vWn.xz*3.+vWp.xz*vec2(abs(vWn.x),abs(vWn.z))*.02), vec2(12.9898,78.233)))*43758.5453); if (hf.x > .27 && hf.x < .73 && hf.y > .22 && hf.y < .76 && hr > .74) totalEmissiveRadiance += mix(vec3(1.,.66,.32), vec3(.75,.85,1.), step(.95,hr))*(.1+.5*fract(hr*37.))*(.6+.4*hf.y); }`) } }, edges = G.openEdges(map, atlas.faces);
    for (const k in groups) {
      const F = groups[k], n = F.length, pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), uv = new Float32Array(n * 8), ed = new Float32Array(n * 16), lm = new Float32Array(n * 8), col = new Float32Array(n * 12), idx = new Uint32Array(n * 6), c = new T.Color(), s = (G.MATS[k] || { s: 12 }).s;
      F.forEach((f, i) => {
        c.set(f.tint);
        for (let v = 0; v < 4; v++) {
          const a = v & 1, b = v >> 1, p = i * 12 + v * 3, q = i * 8 + v * 2;
          for (let e = 0; e < 3; e++) { pos[p + e] = f.o[e] + f.eu[e] * a + f.ev[e] * b; nor[p + e] = f.n[e]; }
          col[p] = c.r; col[p + 1] = c.g; col[p + 2] = c.b;
          uv[q] = (f.u0 + f.lu * a) / s; uv[q + 1] = (f.v0 + f.lv * b) / s; { const e = edges.get(f), r = i * 16 + v * 4; ed[r] = f.lu * a + (e & 1 ? 0 : 50); ed[r + 1] = f.lu * (1 - a) + (e & 2 ? 0 : 50); ed[r + 2] = f.lv * b + (e & 4 ? 0 : 50); ed[r + 3] = f.lv * (1 - b) + (e & 8 ? 0 : 50); } // metres to each edge
          lm[q] = (f.ax + 0.5 + a * (f.nu - 1)) / atlas.w; lm[q + 1] = (f.ay + 0.5 + b * (f.nv - 1)) / atlas.h;
        }
        idx.set([0, 1, 3, 0, 3, 2].map((j) => i * 4 + j), i * 6);
      });
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setAttribute('aLm', new T.BufferAttribute(lm, 2)); g.setAttribute('aEd', new T.BufferAttribute(ed, 4)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setIndex(new T.BufferAttribute(idx, 1));
      const m = new T.Mesh(g, (lmMats[k] = G.makeMat('lm', k, { edge: k, ...matOpts[k] }))); m.castShadow = k !== 'asphalt' && k !== 'facade' && k !== 'dirt' && k !== 'sand'; m.receiveShadow = k !== 'facade'; m.matrixAutoUpdate = false; m.name = k; root.add(m); W.meshes.push(m);
    }
    /* props */
    const irr = (W.irr = []), vbN = validN ? b64(ND.verts) : null, vb = valid ? b64(L.verts) : null, vb2 = valid && two ? b64(L.verts2) : null; let off = 0;
    const pOpt = { metal: { tex: 'metal', metal: 0.2, bump: 0.4, bare: true }, rubber: { tex: 'gun', bump: 0.5, rough: 1 }, paint: { tex: 'metal', metal: 0.3, rough: 0.62, bump: 0.25, bare: true }, glassd: { tex: null, metal: 0.4, rough: 0.08, noMacro: true }, concrete: { tex: 'concrete' }, plaster: { tex: 'plaster' }, tile: { tex: 'tile' }, brick: { tex: 'brick' }, wood: { tex: 'wood' }, fabric: { tex: 'fabric', bump: 1 }, sign: { tex: 'sign', transparent: true, polygonOffset: true, depthWrite: false, noMacro: true, rough: 0.85 }, fence: { tex: 'fence', alphaTest: 0.35, side: T.DoubleSide, noMacro: true, metal: 0.4, rough: 0.5 }, leaf: { tex: 'leaf', alphaTest: 0.4, side: T.DoubleSide, noMacro: true, rough: 0.75 } };
    // the letters of neon signs give light themselves when the power is on
    if (two) { const S = G.SIGN_SIZE, inside = G.GLOW_SIGNS.map((k) => { const r = G.signRects[k]; return `step(${(r.x / S).toFixed(5)},vMapUv.x)*step(vMapUv.x,${((r.x + r.w) / S).toFixed(5)})*step(${(1 - (r.y + r.h) / S).toFixed(5)},vMapUv.y)*step(vMapUv.y,${(1 - r.y / S).toFixed(5)})`; }).join('+'); Object.assign(pOpt.sign, { key: 'neon', patch: (fs) => fs.replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb*(${inside})*uMains*1.35;`) }); }
    for (const k of Object.keys(map.props).sort()) {
      if (k === 'zcage') { const n = map.props[k].pos.length, cut = (a, v) => (a ? a.slice(off * 3, off * 3 + n) : new Uint8Array(n).fill(v)); // light measured around the vehicles
        G.drawVehicles(W, irr, { day: cut(vb, 140), night: yard ? cut(vbN, 72) : null, mains: two ? cut(vb2, 0) : null, dayRange: LV.range, nightRange: yard ? NV.range : 0 }, (m) => G.makeMat('vl', pOpt[m].tex, pOpt[m])); off += n / 3; continue; }
      if (k === 'zprops') { const n = map.props[k].pos.length, cut = (a, v) => (a ? a.slice(off * 3, off * 3 + n) : new Uint8Array(n).fill(v)); G.drawProps(W, irr, { day: cut(vb, 140), night: yard ? cut(vbN, 72) : null, mains: two ? cut(vb2, 0) : null }); off += n / 3; /* light measured around the models of props.glb (props.js) */
        if (W.propsMissing) for (const q in map.spare) { const P = map.spare[q], c = P.pos.length / 3, g = new T.BufferGeometry(); if (!c || !pOpt[q]) continue; for (const [a, b, s] of [['position', 'pos', 3], ['normal', 'nor', 3], ['uv', 'uv', 2], ['color', 'col', 3]]) g.setAttribute(a, new T.Float32BufferAttribute(P[b], s)); g.setAttribute('aIrr', new T.BufferAttribute(new Uint8Array(c * 3).fill(day ? 120 : 60), 3, true)); if (two) g.setAttribute('aIrr2', new T.BufferAttribute(new Uint8Array(c * 3).fill(60), 3, true)); const m = new T.Mesh(g, G.makeMat('vl', pOpt[q].tex, pOpt[q])); m.name = 'p_' + q; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; root.add(m); W.meshes.push(m); } continue; } // the file is missing: the older shapes
      const P = map.props[k], n = P.pos.length / 3, g = new T.BufferGeometry(), o = pOpt[k];
      g.setAttribute('position', new T.Float32BufferAttribute(P.pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(P.nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(P.uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(P.col, 3)); g.setIndex(P.index);
      g.setAttribute('aIrr', new T.BufferAttribute(vb ? vb.slice(off * 3, (off + n) * 3) : new Uint8Array(n * 3).fill(140), 3, true)); if (yard) irr.push({ a: g.attributes.aIrr, day: g.attributes.aIrr.array, night: vbN ? vbN.slice(off * 3, (off + n) * 3) : new Uint8Array(n * 3).fill(72) }); if (two) g.setAttribute('aIrr2', new T.BufferAttribute(vb2 ? vb2.slice(off * 3, (off + n) * 3) : new Uint8Array(n * 3), 3, true)); off += n;
      // The things themselves are one mesh. Trim and wear (map-details.js) come in tiles, so what is out of view or far away costs nothing.
      if (k === 'rubber') W.rubber = { attr: g.attributes.position, rest: P.pos }; // loose tyres are squashed in here when somebody bounces on them (effects.js)
      const mat = G.makeMat('vl', o.tex, o), add = (geo, detail) => { const m = new T.Mesh(geo, mat); m.castShadow = k !== 'sign' && !(detail && (k === 'leaf' || k === 'fabric')); m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'p_' + k; if (k === 'sign') m.renderOrder = 1; root.add(m); W.meshes.push(m); return m; }, all = P.index, cut = Math.min(P.base || 0, all.length);
      if (cut) { const b = g.clone(); for (const q in g.attributes) b.setAttribute(q, g.attributes[q]); b.setIndex(all.slice(0, cut)); add(b); }
      const tiles = new Map(); for (let i = cut; i < all.length; i += 3) { const a = all[i] * 3, key = Math.floor((P.pos[a] + 60) / TILE) + ',' + Math.floor((P.pos[a + 2] + 60) / TILE); let t = tiles.get(key); if (!t) tiles.set(key, (t = [])); t.push(all[i], all[i + 1], all[i + 2]); }
      for (const t of tiles.values()) { const b = new T.BufferGeometry(), box = new T.Box3(), v = new T.Vector3(); for (const q in g.attributes) b.setAttribute(q, g.attributes[q]); b.setIndex(t); for (const i of t) box.expandByPoint(v.fromArray(P.pos, i * 3)); b.boundingBox = box; b.boundingSphere = box.getBoundingSphere(new T.Sphere()); const m = add(b, true); m.userData.shade = m.castShadow; m.layers.set(1); W.details.push(m); }
    }
    /* light fixtures */
    const fixtures = (list) => { if (!list.length) return null; const gs = list.map((e) => { const g = new T.BoxGeometry(e.w, e.h, e.d).toNonIndexed(); if (e.ry) g.rotateY(e.ry); g.translate(e.x, e.y, e.z); const c = new T.Color(e.color).multiplyScalar(e.k), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; }); const m = new T.Mesh(T.mergeGeometries(gs), new T.MeshBasicMaterial({ vertexColors: true })); m.matrixAutoUpdate = false; root.add(m); return m; };
    fixtures(map.emissive.filter((e) => !e.mains && !e.night)); const nightLamps = fixtures(map.emissive.filter((e) => e.night)); if (nightLamps) nightLamps.visible = false; const lit = fixtures(map.emissive.filter((e) => e.mains && !e.neon)), neon = fixtures(map.emissive.filter((e) => e.mains && e.neon));
    // 0: no power, 1: all lamps on. Neon tubes flicker while it changes and now and then.
    W.mains = 0; W.setMains = (v, flick = 1) => { W.mains = v; if (G.level === W) U.uMains.value = v; if (lit) lit.material.color.setScalar(0.02 + 0.98 * v); if (neon) neon.material.color.setScalar(0.02 + 0.98 * v * flick); };

    /* sunbeams through the depot skylights */
    if (map.shafts.length) { const pos = [], uv = [], len = 7.9 / SUN.dir[1], sx = -SUN.dir[0] * len, sz = -SUN.dir[2] * len;
      const quad = (x0, z0, x1, z1, y) => { const a = [x0, y, z0], b = [x1, y, z1], c = [x1 + sx, y - 7.9, z1 + sz], d = [x0 + sx, y - 7.9, z0 + sz]; pos.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); };
      for (const s of map.shafts) { for (let i = 0; i < 12; i++) { const z = s.z - s.d / 2 + (i + 0.5) * s.d / 12; quad(s.x - s.w / 2, z, s.x + s.w / 2, z, s.y); } for (let i = 0; i < 3; i++) { const x = s.x - s.w / 2 + (i + 0.5) * s.w / 3; quad(x, s.z - s.d / 2, x, s.z + s.d / 2, s.y); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { tNoise: U.tNoise, uTime: U.uTime },
        vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying vec2 vUv; varying vec3 vW; uniform sampler2D tNoise; uniform float uTime; void main(){ float e = smoothstep(0.,.25,vUv.x)*smoothstep(1.,.75,vUv.x); float n = texture2D(tNoise, vW.xy*.06+vec2(uTime*.006,0.)).r*texture2D(tNoise, vW.zy*.11-vec2(uTime*.01,0.)).g; gl_FragColor = vec4(vec3(1.,.8,.55)*e*(1.-vUv.y*.75)*n*.34, 1.); }' }));
      m.renderOrder = 6; m.matrixAutoUpdate = false; root.add(m); W.shaftMesh = m; }

    /* sea */
    if (yard) { const g = new T.PlaneGeometry(1400, 620); g.rotateX(-Math.PI / 2); g.translate(0, -2.2, -344);
      const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { tNoise: U.tNoise, uTime: U.uTime, uMist: U.uMist, uGrey: U.uGrey, uDark: U.uDark }, vertexShader: 'varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec3 vW; uniform sampler2D tNoise; uniform float uTime, uGrey, uDark; uniform vec4 uMist; ${SKY_GLSL} ${NIGHT_GLSL}
          void main(){ vec3 V = normalize(cameraPosition-vW); float dist = length(cameraPosition-vW); vec2 p = vW.xz; float t = uTime;
            vec2 n = (texture2D(tNoise,p*.031+vec2(t*.011,t*.006)).rg-.5)+(texture2D(tNoise,p*.083-vec2(t*.017,-t*.012)).gb-.5)*.8+(texture2D(tNoise,p*.26+vec2(-t*.03,t*.02)).br-.5)*.5;
            vec3 N = normalize(vec3(n.x, 2.6+dist*.012, n.y)); float f = .03+.97*pow(1.-max(dot(N,V),0.),5.); vec3 R = reflect(-V,N); R.y = abs(R.y);
            vec3 c = mix(vec3(.035,.1,.12), skyBase(R), clamp(f,0.,1.)); c = mix(c, vec3(.2,.23,.25)+.25*f, uGrey*.85); c += vec3(1.,.8,.5)*pow(max(dot(R,SUN),0.),420.)*26.*(1.-uGrey);
            float fg = 1.-exp(-pow(dist*.0032,1.4)); vec3 h = skyBase(normalize(vec3(-V.x,.02,-V.z))); gl_FragColor = vec4(mix(mix(c,h*.92,fg*(1.-uGrey)), uMist.rgb, uMist.a*(1.-exp(-dist*.016))),1.);
            if (uDark > .5) { c = mix(vec3(.004,.008,.013), nightBase(R)*(1.-.4*uGrey), clamp(f,0.,1.)); c += vec3(.62,.78,1.)*(pow(max(dot(R,MOON),0.),260.)*2.2+pow(max(dot(R,MOON),0.),30.)*.05)*(1.-uGrey*.85); gl_FragColor.rgb = mix(mix(c, nightBase(normalize(vec3(-V.x,.02,-V.z))), fg*(1.-uGrey)), uMist.rgb, uMist.a*(1.-exp(-dist*.016))); } }` })); m.matrixAutoUpdate = false; root.add(m); W.sea = m; }
    /* distant hills */
    if (day) { const pos = [], col = [], R = G.rng(4), n = 160, hh = []; for (let i = 0; i <= n; i++) hh.push(0); for (let o = 1; o < 6; o++) { const ph = R() * 9, fr = o * 2.3; for (let i = 0; i <= n; i++) hh[i] += Math.sin(i / n * 6.283 * Math.round(fr * 1.7) + ph) / o; }
      const c0 = new T.Color(0.62, 0.56, 0.56), c1 = new T.Color(0.8, 0.7, 0.62);
      for (let i = 0; i < n; i++) { const a0 = i / n * 6.283, a1 = (i + 1) / n * 6.283, h0 = 26 + hh[i] * 17, h1 = 26 + hh[(i + 1) % n] * 17, r = 760, p = (a, y) => [Math.cos(a) * r, y, Math.sin(a) * r]; pos.push(...p(a0, -4), ...p(a1, -4), ...p(a1, h1), ...p(a0, -4), ...p(a1, h1), ...p(a0, h0)); for (const c of [c1, c1, c0, c1, c0, c0]) col.push(c.r, c.g, c.b); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); const hm = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false }), m = new T.Mesh(g, hm); hm.onBeforeCompile = (s) => { s.uniforms.uMist = U.uMist; s.uniforms.uGrey = U.uGrey; s.uniforms.uDark = U.uDark; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uMist; uniform float uGrey, uDark;').replace('#include <opaque_fragment>', 'outgoingLight = mix(mix(outgoingLight, vec3(.5,.52,.55), uGrey*.8), outgoingLight*vec3(.022,.032,.056), uDark); outgoingLight = mix(outgoingLight, uMist.rgb, min(1.,uMist.a*1.05));\n#include <opaque_fragment>'); }; m.matrixAutoUpdate = false; root.add(m); }

    /* breakable windows */
    { const mat = new T.MeshStandardMaterial({ color: 0x9fb8bd, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.1, envMap: G.env, envMapIntensity: 1.3, depthWrite: false }), im = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), mat, Math.max(1, map.glass.length)), d = new T.Object3D(); im.renderOrder = 4; im.frustumCulled = false;
      map.glass.forEach((q, i) => { d.position.set(q.x, q.y + q.h / 2, q.z); d.scale.set(q.axis === 'x' ? q.w : 0.02, q.h, q.axis === 'x' ? 0.02 : q.w); d.updateMatrix(); im.setMatrixAt(i, d.matrix);
        const e = { ...q, i, kind: 'glass', broken: false, m: d.matrix.clone() }; e.col = map.world.add(G.glassBox(q, e)); W.glass.push(e); });
      root.add(im); W.glassMesh = im; }
    W.breakGlass = (e) => { if (e.broken) return false; e.broken = true; e.col.on = false; W.glassMesh.setMatrixAt(e.i, new T.Matrix4().makeScale(0, 0, 0)); W.glassMesh.instanceMatrix.needsUpdate = true; return true; };

    W.mendGlass = (e) => { e.broken = false; e.col.on = true; W.glassMesh.setMatrixAt(e.i, e.m); W.glassMesh.instanceMatrix.needsUpdate = true; };

    /* explosive barrels */
    { const parts = [], add = (g, y, c) => { g = g.toNonIndexed(); g.translate(0, y, 0); const k = new T.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); parts.push(g); };
      add(new T.CylinderGeometry(0.29, 0.29, 0.88, 18), 0.44, 0xb02a1c); for (const y of [0.02, 0.3, 0.58, 0.86]) add(new T.CylinderGeometry(0.305, 0.305, 0.03, 18), y, 0x8f2115); add(new T.CylinderGeometry(0.294, 0.294, 0.13, 18, 1, true), 0.44, 0xe0c23a); add(new T.CylinderGeometry(0.05, 0.05, 0.03, 8), 0.9, 0x333333);
      const g = T.mergeGeometries(parts);
      map.barrels.forEach((q) => { const mat = G.makeMat('dyn', 'metal', { metal: 0.3, bump: 0.4 }), m = new T.Mesh(g, mat); m.position.set(q.x, q.y, q.z); m.castShadow = m.receiveShadow = true; mat.envMapIntensity = ambient(q.x, q.y + 0.6, q.z, W); root.add(m); const e = { ...q, kind: 'barrel', mesh: m, hp: 60, dead: false, fuse: -1 }; e.col = map.world.add(G.barrelBox(q, e)); W.barrels.push(e); }); }

    W.reset = () => {
      for (const e of W.glass) { e.broken = false; e.col.on = true; W.glassMesh.setMatrixAt(e.i, e.m); } W.glassMesh.instanceMatrix.needsUpdate = true;
      for (const b of W.barrels) { b.dead = false; b.hp = 60; b.fuse = -1; b.col.on = true; b.mesh.visible = true; }
    };
    W.setEnv = (tex) => { G.env = tex; if (W.envNow !== tex) { for (const m of W.meshes) if (m.material.envMap) m.material.envMap = tex; for (const m of [W.glassMesh]) m.material.envMap = tex; W.envNow = tex; } for (let i = DYN.length - 1; i >= 0; i--) { const m = DYN[i].deref(); if (m) m.envMap = tex; else DYN.splice(i, 1); } };
    // Day and night share everything but the light: the baked pictures, the sky, the sun or moon, and lamps that only burn at night.
    if (yard) { const day = { look, lookId: id, sunData: SUN, light: W.light, probes: W.probes, range: W.range, env: W.env, sky: dome.material }, night = { look: LOOK.yardNight, lookId: 'yardNight', sunData: NV.sun, light: W.lightNight, probes: W.probesNight, range: NV.range, env: W.envNight, sky: yardNightMat() };
      W.setNight = (on) => { if (W.dark === on) return; W.dark = on; const { sky, ...now } = on ? night : day; Object.assign(W, now); dome.material = sky; aim(W.sunData); for (const p of irr) { p.a.array = on ? p.night : p.day; p.a.needsUpdate = true; } if (nightLamps) nightLamps.visible = on; W.air = W.airAll.filter((l) => on || !l.night); for (const b of W.barrels) b.mesh.material.envMapIntensity = ambient(b.x, b.y + 0.6, b.z, W); if (G.fx && G.fx.night) G.fx.night(on); if (G.level === W) wear(W); }; }
    if (map.id === 'stop' && G.stopScenery) G.stopScenery(W); if (yard && G.yardScenery) G.yardScenery(W); // what lies beyond the walls (last-stop-out.js, yard-out.js)
    G.air.learn(W); root.updateMatrixWorld(true); root.visible = false; scene.add(root); G.env = envWas || W.env; made = { two: false };
    return (LEVELS[id] = W);
  };

  /* ---------- choosing the map ---------- */
  G.loadLevel = (id) => LEVELS[id] ? Promise.resolve(LEVELS[id]) : (LEVELS[id + '?'] = LEVELS[id + '?'] || buildLevel(id, G.view.scene, G.view.r));
  G.levelReady = (id) => !!LEVELS[id];
  // Hands the light of a map to everything that draws.
  const wear = (W) => { const V = G.view, k = W.look; G.SUN = W.sunData; G.env = W.env; U.tLight.value = W.light; U.tLight2.value = W.light2 || W.light; U.uRange.value = W.range; U.uDark.value = W.dark ? 1 : 0; U.uMains.value = W.mains; U.uSunDir.value.set(...W.sunData.dir); U.uFogGlow.value.set(...k.glow); V.fu.uExposure.value = k.exposure; V.mood(W.lookId); };
  G.useLevel = (id) => {
    const W = LEVELS[id]; if (!W || G.level === W) return W; if (G.level) G.level.root.visible = false; const V = G.view, was = G.level; G.level = W; W.root.visible = true; wear(W); U.uTorch.value = 0;
    if (!V.scene.fog) V.scene.fog = new T.FogExp2(0, 1);
    V.shade = shadeOf(); V.details = () => { const p = V.cam.position; if (G.level.vehicles) G.level.vehicles.update(p, V.cam.fov / 70); if (G.level.placed) G.level.placed.update(p, V.cam.fov / 70); const far = V.preset ? V.preset.DETAIL : 120, w = G.level, sh = !V.preset || V.preset.DETAIL_SHADOWS; for (const m of w.details) { m.castShadow = sh && m.userData.shade; const s = m.geometry.boundingBox; m.visible = Math.hypot(Math.max(s.min.x - p.x, 0, p.x - s.max.x), Math.max(s.min.z - p.z, 0, p.z - s.max.z)) < far; } };
    V.setFog = () => { const k = G.weather && G.weather.look, look = k ? { fog: k.FOG, density: k.THICK } : G.level.look; V.fogBase = look.fog; U.uFogFar.value.set(...look.fog); V.scene.fog.color.setRGB(...look.fog); V.scene.fog.density = look.density * (V.preset && !V.preset.LAMPS ? G.GFX.LOW_FOG : 1); U.uRim.value.set(0.75, 0.88, 1.1).multiplyScalar(G.GFX.GRADE[G.level.lookId].RIM * (V.preset && !V.preset.LAMPS ? G.GFX.RIM_ON_LOW : 1)); }; V.setFog();
    W.setEnv(W.env);
    if (V.fitShadow) V.fitShadow(); if (was && G.onLevel) for (const f of G.onLevel) f(W); return W;
  };
  G.casters = new Set(); // every soldier and zombie there is
  G.onLevel = []; // called after a change of map

  // Ambient level (1 = open sky) from the baked probe grid; drives lighting of anything that moves.
  const ambient = (x, y, z, L = G.level) => {
    const p = L.probes, p2 = L.mains > 0 ? L.probes2 : null, PR = L.PR, R = L.range; if (!p) return 1;
    const fx = G.clamp((x - PR.x0) / PR.step, 0, PR.nx - 1.001), fz = G.clamp((z - PR.z0) / PR.step, 0, PR.nz - 1.001), i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j;
    let l = 0; while (l < PR.ys.length - 2 && y > PR.ys[l + 1]) l++; const ty = G.clamp((y - PR.ys[l]) / (PR.ys[l + 1] - PR.ys[l]), 0, 1);
    const s = (a, b, c) => { const v = p[((c * PR.nz + b) * PR.nx + a) * 3 + 1] / 255; if (!p2) return v * v * R; const u = p2[((c * PR.nz + b) * PR.nx + a) * 3 + 1] / 255; return v * v * R + u * u * R * L.mains; };
    const lay = (c) => (s(i, j, c) * (1 - tx) + s(i + 1, j, c) * tx) * (1 - tz) + (s(i, j + 1, c) * (1 - tx) + s(i + 1, j + 1, c) * tx) * tz;
    return G.clamp((lay(l) * (1 - ty) + lay(l + 1) * ty) / 2.3, L.look.least, 1.35);
  };
  G.ambientAt = ambient;
  G.lit = (x, y, z) => { const s = G.SUN.dir; return !G.level.world.ray(x, y, z, s[0], s[1], s[2], 90, G.MASK.SEE); };
})();
