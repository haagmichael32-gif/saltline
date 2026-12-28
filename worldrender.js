// worldrender.js - builds meshes, materials, sky, sea, lights and baked lighting for the map.
(function () {
  const G = globalThis.G, T = globalThis.THREE;
  const f3 = (a) => a.map((v) => v.toFixed(5)).join(',');
  const RANGE = G.LIGHT_RANGE.toFixed(2);
  const U = (G.uniforms = { tNoise: { value: null }, tLight: { value: null }, uTime: { value: 0 } });

  const SKY_GLSL = `
    const vec3 SUN = vec3(${f3(G.SUN.dir)});
    vec3 skyBase(vec3 d){ float m = max(0., dot(d, SUN)); float h = pow(1.-max(d.y,0.),4.); float g = pow(m,6.)*.45+pow(m,40.)*.8;
      return mix(vec3(.2,.4,.78), vec3(.95,.8,.68), h)*1.15 + g*vec3(1.5,.95,.5); }`;
  G.SKY_GLSL = SKY_GLSL;

  // Global fog: warm towards the sun, hazier near the ground.
  const C = T.ShaderChunk;
  C.fog_pars_vertex = C.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vFogPos;');
  C.fog_vertex = C.fog_vertex.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z; vFogPos = mvPosition.xyz;');
  C.fog_pars_fragment = C.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vFogPos;');
  C.fog_fragment = `#ifdef USE_FOG
    float fd = length(vFogPos); vec3 fdir = vFogPos/max(fd,1e-4);
    float fs = max(0., dot(fdir, normalize((viewMatrix*vec4(${f3(G.SUN.dir)},0.)).xyz)));
    float fogFactor = 1.0 - exp(-pow(fd*fogDensity,1.25));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + vec3(1.1,.62,.28)*(pow(fs,5.)*.45+pow(fs,24.)*.6), fogFactor);
  #endif`;

  const NORMALS = `
    #ifdef USE_NORMALMAP_TANGENTSPACE
      vec4 nrT = texture2D(normalMap, vNormalMapUv);
      vec3 mapN = vec3(nrT.xy*2.0-1.0, 0.0); mapN.z = sqrt(max(0.0, 1.0-dot(mapN.xy,mapN.xy))); mapN.xy *= normalScale;
      GROUND
      normal = normalize(tbn*mapN);
    #endif`;

  /* Material factory. kind: 'lm' atlas-lit box faces, 'vl' vertex-lit props, 'dyn' moving objects. */
  G.makeMat = (kind, texName, o = {}) => {
    const t = texName && G.tex[texName], ground = o.ground;
    const m = new T.MeshStandardMaterial({ color: o.color === undefined ? 0xffffff : o.color, metalness: o.metal || 0, roughness: o.rough === undefined ? 1 : o.rough, vertexColors: o.vc !== false, side: o.side || T.FrontSide, transparent: !!o.transparent, alphaTest: o.alphaTest || 0, depthWrite: o.depthWrite !== false });
    if (t) { m.map = t.map || t; if (t.nr) { m.normalMap = t.nr; m.normalScale.set(o.bump || 1, o.bump || 1); } }
    if (o.polygonOffset) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
    m.envMap = G.env; m.envMapIntensity = 1; m.shadowSide = T.DoubleSide;
    const hasNr = !!(t && t.nr);
    m.onBeforeCompile = (s) => {
      s.uniforms.tLight = U.tLight; s.uniforms.tNoise = U.tNoise; s.uniforms.uTime = U.uTime;
      const attr = kind === 'lm' ? 'attribute vec2 aLm; varying vec2 vLm;' : kind === 'vl' ? 'attribute vec3 aIrr; varying vec3 vIrr;' : '';
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + attr + ' varying vec3 vWp; varying vec3 vWn;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vWp = (modelMatrix*vec4(transformed,1.)).xyz; vWn = mat3(modelMatrix)*objectNormal;
          ${kind === 'lm' ? 'vLm = aLm;' : kind === 'vl' ? `vIrr = aIrr*aIrr*${RANGE};` : ''}`);
      let fs = s.fragmentShader.replace('#include <common>', `#include <common>
          uniform sampler2D tLight; uniform sampler2D tNoise; uniform float uTime; varying vec3 vWp; varying vec3 vWn; float gWet = 0.;
          ${kind === 'lm' ? 'varying vec2 vLm;' : kind === 'vl' ? 'varying vec3 vIrr;' : ''}`);
      if (kind !== 'dyn' && !o.noMacro) fs = fs.replace('#include <color_fragment>', `#include <color_fragment>
          { vec2 q = abs(vWn.y) > .6 ? vWp.xz : vec2(vWp.x+vWp.z, vWp.y);
            vec3 n1 = texture2D(tNoise, q*.021).rgb, n2 = texture2D(tNoise, q*.13+.3).rgb;
            diffuseColor.rgb *= .8 + .4*n1.r*(.6+.8*n2.g);
            if (abs(vWn.y) < .5) { float g = (1.-smoothstep(0., .55+n2.r*.9, vWp.y)); diffuseColor.rgb *= mix(vec3(1.), vec3(.56,.5,.43), g*.75); }
            ${ground ? `float w = smoothstep(.555,.64, n1.g*.55+n2.r*.45 + (texture2D(tNoise, vWp.xz*.5).b-.5)*.09); gWet = w; diffuseColor.rgb *= mix(1., .42, w);` : ''} }`);
      if (hasNr) {
        fs = fs.replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness*texture2D(normalMap, vNormalMapUv).b; roughnessFactor = mix(roughnessFactor, .06, smoothstep(.35,.9,gWet));`)
          .replace('#include <normal_fragment_maps>', NORMALS.replace('GROUND', ground ? 'mapN = normalize(mix(mapN, vec3(0.,0.,1.), smoothstep(.2,.7,gWet)));' : ''));
      }
      if (kind !== 'dyn') {
        const src = kind === 'lm' ? `vec3 bk = texture2D(tLight, vLm).rgb; bk = bk*bk*${RANGE};` : 'vec3 bk = vIrr;';
        fs = fs.replace('#include <lights_fragment_maps>', `
          #if defined(RE_IndirectDiffuse)
            ${src}
            bk *= 1. + 1.5*exp(-dot(bk,vec3(.34))*2.4); // lift deep shade, as an eye adapting would
            { vec3 L = normalize((viewMatrix*vec4(.3,.8,.35,0.)).xyz); float a = .62+.38*dot(geometryNormal,L), b = .62+.38*dot(nonPerturbedNormal,L); irradiance += bk*clamp(a/max(b,.1),.55,1.5); }
          #endif
          #if defined(RE_IndirectSpecular)
            radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness)*clamp(dot(bk,vec3(.34))*.42,0.,1.05);
          #endif`);
      }
      if (o.patch) fs = o.patch(fs);
      s.fragmentShader = fs;
    };
    m.customProgramCacheKey = () => [kind, ground ? 1 : 0, hasNr ? 1 : 0, o.noMacro ? 1 : 0, o.key || ''].join('|');
    return m;
  };

  const b64 = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };

  G.initWorld = async (scene, renderer, map) => {
    const L = G.lightData, atlas = G.buildFaces(map), W = (G.level = { map, world: map.world, glass: [], barrels: [] });
    const valid = L && L.w === atlas.w && L.h === atlas.h && L.faces === atlas.faces.length && L.props === G.propVertexCount(map);
    if (!valid) console.warn('Baked lighting is missing or stale - run: node bake.js');
    U.tNoise.value = G.tex.noise;
    // lightmap
    if (valid) {
      const img = new Image(); await new Promise((r, j) => { img.onload = r; img.onerror = j; img.src = L.atlas; });
      const t = new T.Texture(img); t.colorSpace = T.NoColorSpace; t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; U.tLight.value = t;
      W.probes = b64(L.probes);
    } else { const t = new T.DataTexture(new Uint8Array([140, 140, 140, 255]), 1, 1); t.needsUpdate = true; U.tLight.value = t; }

    /* sky */
    const skyMat = (cloudy) => new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { tNoise: U.tNoise, uTime: U.uTime },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform sampler2D tNoise; uniform float uTime; ${SKY_GLSL}
        void main(){ vec3 d = normalize(vD); vec3 c = skyBase(d);
        ${cloudy ? `float up = max(d.y, 0.); vec2 q = d.xz/(up+.16)*.085 + uTime*.0006;
          float n = texture2D(tNoise,q).r*.6 + texture2D(tNoise,q*2.7+.2).g*.28 + texture2D(tNoise,q*7.+.5).g*.12;
          float cl = smoothstep(.47,.74,n)*smoothstep(.015,.2,d.y); float n2 = texture2D(tNoise,q+SUN.xz*.022).r*.6 + .2;
          float lit = clamp(.62+(n-n2)*2.6,0.,1.); float m = max(0.,dot(d,SUN));
          vec3 cc = mix(vec3(.62,.58,.62), vec3(1.75,1.42,1.12), lit) + pow(m,14.)*vec3(1.5,1.,.55);
          c = mix(c, cc, cl*.82);
          c += vec3(1.,.86,.62)*smoothstep(.99945,.9997,dot(d,SUN))*60.*(1.-cl*.9);
          if (d.y < 0.) c = mix(c, vec3(.42,.42,.42), smoothstep(0.,-.05,d.y));` : `if (d.y < 0.) c = mix(vec3(.62,.52,.44), vec3(.24,.2,.17), smoothstep(0.,-.35,d.y));`}
        gl_FragColor = vec4(c,1.); }` });
    const dome = new T.Mesh(new T.SphereGeometry(900, 40, 24), skyMat(true)); dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome); W.dome = dome;
    const es = new T.Scene(); es.add(new T.Mesh(new T.SphereGeometry(50, 32, 20), skyMat(false)));
    const pm = new T.PMREMGenerator(renderer); G.env = pm.fromScene(es, 0.02, 0.1, 200).texture;
    scene.fog = new T.FogExp2(new T.Color(0.72, 0.66, 0.62), 0.0042);

    /* sun */
    const sun = (W.sun = new T.DirectionalLight(new T.Color(...G.SUN.color), G.SUN.power)), sd = new T.Vector3(...G.SUN.dir);
    sun.position.copy(sd).multiplyScalar(90); sun.target.position.set(0, 0, 0); scene.add(sun, sun.target); sun.castShadow = true;
    { const cam = sun.shadow.camera, m = new T.Matrix4().lookAt(sun.position, sun.target.position, new T.Vector3(0, 1, 0)).setPosition(sun.position).invert(), b = new T.Box3();
      for (const x of [-46.5, 46.5]) for (const z of [-32.5, 32.5]) for (const y of [0, 14]) b.expandByPoint(new T.Vector3(x, y, z).applyMatrix4(m));
      cam.left = b.min.x; cam.right = b.max.x; cam.bottom = b.min.y; cam.top = b.max.y; cam.near = -b.max.z - 15; cam.far = -b.min.z + 2; cam.updateProjectionMatrix();
      sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035; sun.shadow.radius = 1.6; }

    /* box faces, merged per material */
    const groups = {};
    for (const f of atlas.faces) { const k = f.mat; (groups[k] = groups[k] || []).push(f); }
    W.meshes = [];
    const lmMats = {}, matOpts = { asphalt: { ground: true, bump: 0.9 }, metal: { metal: 0.25, bump: 0.6 }, contain: { metal: 0.2, bump: 1.1 }, corr: { metal: 0.25, bump: 1.1 }, grate: { metal: 0.55, bump: 1 }, facade: { bump: 0.6 } };
    for (const k in groups) {
      const F = groups[k], n = F.length, pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), uv = new Float32Array(n * 8), lm = new Float32Array(n * 8), col = new Float32Array(n * 12), idx = new Uint32Array(n * 6), c = new T.Color(), s = (G.MATS[k] || { s: 12 }).s;
      F.forEach((f, i) => {
        c.set(f.tint);
        for (let v = 0; v < 4; v++) {
          const a = v & 1, b = v >> 1, p = i * 12 + v * 3, q = i * 8 + v * 2;
          for (let e = 0; e < 3; e++) { pos[p + e] = f.o[e] + f.eu[e] * a + f.ev[e] * b; nor[p + e] = f.n[e]; }
          col[p] = c.r; col[p + 1] = c.g; col[p + 2] = c.b;
          uv[q] = (f.u0 + f.lu * a) / s; uv[q + 1] = (f.v0 + f.lv * b) / s;
          lm[q] = (f.ax + 0.5 + a * (f.nu - 1)) / atlas.w; lm[q + 1] = (f.ay + 0.5 + b * (f.nv - 1)) / atlas.h;
        }
        idx.set([0, 1, 3, 0, 3, 2].map((j) => i * 4 + j), i * 6);
      });
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setAttribute('aLm', new T.BufferAttribute(lm, 2)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setIndex(new T.BufferAttribute(idx, 1));
      const m = new T.Mesh(g, (lmMats[k] = G.makeMat('lm', k, matOpts[k]))); m.castShadow = k !== 'asphalt' && k !== 'facade'; m.receiveShadow = k !== 'facade'; m.matrixAutoUpdate = false; m.name = k; scene.add(m); W.meshes.push(m);
    }
    /* props */
    const vb = valid ? b64(L.verts) : null; let off = 0;
    const pOpt = { metal: { tex: 'metal', metal: 0.3, bump: 0.4 }, rubber: { tex: 'gun', bump: 0.5, rough: 1 }, paint: { tex: 'metal', metal: 0.35, rough: 0.72, bump: 0.25 }, glassd: { tex: null, metal: 0.4, rough: 0.08, noMacro: true }, concrete: { tex: 'concrete' }, brick: { tex: 'brick' }, wood: { tex: 'wood' }, fabric: { tex: 'fabric', bump: 1 }, sign: { tex: 'sign', transparent: true, polygonOffset: true, depthWrite: false, noMacro: true, rough: 0.85 }, fence: { tex: 'fence', alphaTest: 0.35, side: T.DoubleSide, noMacro: true, metal: 0.4, rough: 0.5 }, leaf: { tex: 'leaf', alphaTest: 0.4, side: T.DoubleSide, noMacro: true, rough: 0.75 } };
    for (const k of Object.keys(map.props).sort()) {
      const P = map.props[k], n = P.pos.length / 3, g = new T.BufferGeometry(), o = pOpt[k];
      g.setAttribute('position', new T.Float32BufferAttribute(P.pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(P.nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(P.uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(P.col, 3)); g.setIndex(P.index);
      g.setAttribute('aIrr', new T.BufferAttribute(vb ? vb.slice(off * 3, (off + n) * 3) : new Uint8Array(n * 3).fill(140), 3, true)); off += n;
      const m = new T.Mesh(g, G.makeMat('vl', o.tex, o)); m.castShadow = k !== 'sign'; m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'p_' + k; if (k === 'sign') m.renderOrder = 1; scene.add(m); W.meshes.push(m);
    }
    /* light fixtures */
    { const gs = map.emissive.map((e) => { const g = new T.BoxGeometry(e.w, e.h, e.d).toNonIndexed(); if (e.ry) g.rotateY(e.ry); g.translate(e.x, e.y, e.z); const c = new T.Color(e.color).multiplyScalar(e.k), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; }); const m = new T.Mesh(T.mergeGeometries(gs), new T.MeshBasicMaterial({ vertexColors: true })); m.matrixAutoUpdate = false; scene.add(m); }

    /* sunbeams through the depot skylights */
    { const pos = [], uv = [], len = 7.9 / G.SUN.dir[1], sx = -G.SUN.dir[0] * len, sz = -G.SUN.dir[2] * len;
      const quad = (x0, z0, x1, z1, y) => { const a = [x0, y, z0], b = [x1, y, z1], c = [x1 + sx, y - 7.9, z1 + sz], d = [x0 + sx, y - 7.9, z0 + sz]; pos.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); };
      for (const s of map.shafts) { for (let i = 0; i < 12; i++) { const z = s.z - s.d / 2 + (i + 0.5) * s.d / 12; quad(s.x - s.w / 2, z, s.x + s.w / 2, z, s.y); } for (let i = 0; i < 3; i++) { const x = s.x - s.w / 2 + (i + 0.5) * s.w / 3; quad(x, s.z - s.d / 2, x, s.z + s.d / 2, s.y); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { tNoise: U.tNoise, uTime: U.uTime },
        vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying vec2 vUv; varying vec3 vW; uniform sampler2D tNoise; uniform float uTime; void main(){ float e = smoothstep(0.,.25,vUv.x)*smoothstep(1.,.75,vUv.x); float n = texture2D(tNoise, vW.xy*.06+vec2(uTime*.006,0.)).r*texture2D(tNoise, vW.zy*.11-vec2(uTime*.01,0.)).g; gl_FragColor = vec4(vec3(1.,.8,.55)*e*(1.-vUv.y*.75)*n*.34, 1.); }' }));
      m.renderOrder = 6; m.matrixAutoUpdate = false; scene.add(m); W.shaftMesh = m; }

    /* sea */
    { const g = new T.PlaneGeometry(1400, 620); g.rotateX(-Math.PI / 2); g.translate(0, -2.2, -344);
      const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { tNoise: U.tNoise, uTime: U.uTime }, vertexShader: 'varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec3 vW; uniform sampler2D tNoise; uniform float uTime; ${SKY_GLSL}
          void main(){ vec3 V = normalize(cameraPosition-vW); float dist = length(cameraPosition-vW); vec2 p = vW.xz; float t = uTime;
            vec2 n = (texture2D(tNoise,p*.031+vec2(t*.011,t*.006)).rg-.5)+(texture2D(tNoise,p*.083-vec2(t*.017,-t*.012)).gb-.5)*.8+(texture2D(tNoise,p*.26+vec2(-t*.03,t*.02)).br-.5)*.5;
            vec3 N = normalize(vec3(n.x, 2.6+dist*.012, n.y)); float f = .03+.97*pow(1.-max(dot(N,V),0.),5.); vec3 R = reflect(-V,N); R.y = abs(R.y);
            vec3 c = mix(vec3(.035,.1,.12), skyBase(R), clamp(f,0.,1.)); c += vec3(1.,.8,.5)*pow(max(dot(R,SUN),0.),420.)*26.;
            float fg = 1.-exp(-pow(dist*.0032,1.4)); vec3 h = skyBase(normalize(vec3(-V.x,.02,-V.z))); gl_FragColor = vec4(mix(c,h*.92,fg),1.); }` })); m.matrixAutoUpdate = false; scene.add(m); W.sea = m; }
    /* distant hills */
    { const pos = [], col = [], R = G.rng(4), n = 160, hh = []; for (let i = 0; i <= n; i++) hh.push(0); for (let o = 1; o < 6; o++) { const ph = R() * 9, fr = o * 2.3; for (let i = 0; i <= n; i++) hh[i] += Math.sin(i / n * 6.283 * Math.round(fr * 1.7) + ph) / o; }
      const c0 = new T.Color(0.62, 0.56, 0.56), c1 = new T.Color(0.8, 0.7, 0.62);
      for (let i = 0; i < n; i++) { const a0 = i / n * 6.283, a1 = (i + 1) / n * 6.283, h0 = 26 + hh[i] * 17, h1 = 26 + hh[(i + 1) % n] * 17, r = 760, p = (a, y) => [Math.cos(a) * r, y, Math.sin(a) * r]; pos.push(...p(a0, -4), ...p(a1, -4), ...p(a1, h1), ...p(a0, -4), ...p(a1, h1), ...p(a0, h0)); for (const c of [c1, c1, c0, c1, c0, c0]) col.push(c.r, c.g, c.b); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false })); m.matrixAutoUpdate = false; scene.add(m); }

    /* breakable windows */
    { const mat = new T.MeshStandardMaterial({ color: 0x9fb8bd, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.1, envMap: G.env, envMapIntensity: 1.3, depthWrite: false }), im = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), mat, map.glass.length), d = new T.Object3D(); im.renderOrder = 4; im.frustumCulled = false;
      map.glass.forEach((q, i) => { d.position.set(q.x, q.y + q.h / 2, q.z); d.scale.set(q.axis === 'x' ? q.w : 0.02, q.h, q.axis === 'x' ? 0.02 : q.w); d.updateMatrix(); im.setMatrixAt(i, d.matrix);
        const e = { ...q, i, kind: 'glass', broken: false, m: d.matrix.clone() }; e.col = map.world.add(G.glassBox(q, e)); W.glass.push(e); });
      scene.add(im); W.glassMesh = im; }
    W.breakGlass = (e) => { if (e.broken) return false; e.broken = true; e.col.on = false; W.glassMesh.setMatrixAt(e.i, new T.Matrix4().makeScale(0, 0, 0)); W.glassMesh.instanceMatrix.needsUpdate = true; return true; };

    W.mendGlass = (e) => { e.broken = false; e.col.on = true; W.glassMesh.setMatrixAt(e.i, e.m); W.glassMesh.instanceMatrix.needsUpdate = true; };

    /* explosive barrels */
    { const parts = [], add = (g, y, c) => { g = g.toNonIndexed(); g.translate(0, y, 0); const k = new T.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); parts.push(g); };
      add(new T.CylinderGeometry(0.29, 0.29, 0.88, 18), 0.44, 0xb02a1c); for (const y of [0.02, 0.3, 0.58, 0.86]) add(new T.CylinderGeometry(0.305, 0.305, 0.03, 18), y, 0x8f2115); add(new T.CylinderGeometry(0.294, 0.294, 0.13, 18, 1, true), 0.44, 0xe0c23a); add(new T.CylinderGeometry(0.05, 0.05, 0.03, 8), 0.9, 0x333333);
      const g = T.mergeGeometries(parts);
      map.barrels.forEach((q) => { const mat = G.makeMat('dyn', 'metal', { metal: 0.3, bump: 0.4 }), m = new T.Mesh(g, mat); m.position.set(q.x, q.y, q.z); m.castShadow = m.receiveShadow = true; mat.envMapIntensity = G.ambientAt(q.x, q.y + 0.6, q.z); scene.add(m); const e = { ...q, kind: 'barrel', mesh: m, hp: 60, dead: false, fuse: -1 }; e.col = map.world.add(G.barrelBox(q, e)); W.barrels.push(e); }); }

    W.reset = () => {
      for (const e of W.glass) { e.broken = false; e.col.on = true; W.glassMesh.setMatrixAt(e.i, e.m); } W.glassMesh.instanceMatrix.needsUpdate = true;
      for (const b of W.barrels) { b.dead = false; b.hp = 60; b.fuse = -1; b.col.on = true; b.mesh.visible = true; }
    };
    return W;
  };

  // Ambient level (1 = open sky) from the baked probe grid; drives lighting of anything that moves.
  const PR = G.PROBES;
  const ambient = (x, y, z) => {
    const p = G.level.probes; if (!p) return 1;
    const fx = G.clamp((x - PR.x0) / PR.step, 0, PR.nx - 1.001), fz = G.clamp((z - PR.z0) / PR.step, 0, PR.nz - 1.001), i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j;
    let l = 0; while (l < PR.ys.length - 2 && y > PR.ys[l + 1]) l++; const ty = G.clamp((y - PR.ys[l]) / (PR.ys[l + 1] - PR.ys[l]), 0, 1);
    const s = (a, b, c) => { const v = p[((c * PR.nz + b) * PR.nx + a) * 3 + 1] / 255; return v * v * G.LIGHT_RANGE; };
    const lay = (c) => (s(i, j, c) * (1 - tx) + s(i + 1, j, c) * tx) * (1 - tz) + (s(i, j + 1, c) * (1 - tx) + s(i + 1, j + 1, c) * tx) * tz;
    return G.clamp((lay(l) * (1 - ty) + lay(l + 1) * ty) / 2.3, 0.05, 1.35);
  };
  G.ambientAt = ambient;
  G.lit = (x, y, z) => { const s = G.SUN.dir; return !G.level.world.ray(x, y, z, s[0], s[1], s[2], 90, G.MASK.SEE); };
})();
