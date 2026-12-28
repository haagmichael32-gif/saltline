// render.js - renderer, post-processing chain and quality presets.
(function () {
  const G = globalThis.G, T = globalThis.THREE;
  const PRESET = {
    low: { pr: 0.75, shadow: 1536, samples: 0, bloom: false, ao: false, parts: 0.5 },
    medium: { pr: 1, shadow: 2048, samples: 2, bloom: true, ao: false, parts: 0.8 },
    high: { pr: 1.25, shadow: 4096, samples: 4, bloom: true, ao: false, parts: 1 },
    ultra: { pr: 2, shadow: 4096, samples: 4, bloom: true, ao: true, parts: 1 },
  };
  const FINAL = {
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uExposure: { value: 1.02 }, uHurt: { value: 0 }, uLow: { value: 0 }, uFlash: { value: 0 }, uAds: { value: 0 }, uFade: { value: 0 }, uAspect: { value: 1.6 }, uBlur: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,1.,1.); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTime,uExposure,uHurt,uLow,uFlash,uAds,uFade,uAspect,uBlur;
      vec3 aces(vec3 c){ // Stephen Hill's ACES fit
        c = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;
        vec3 a = c*(c+.0245786)-.000090537, b = c*(.983729*c+.4329510)+.238081; c = a/b;
        return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec2 d = vUv-.5; float r2 = dot(d*vec2(uAspect,1.)/1.3,d*vec2(uAspect,1.)/1.3);
        float ca = .0012*r2*4. + uHurt*.006*r2*4.; vec3 c;
        c.r = texture2D(tDiffuse,vUv-d*ca).r; c.g = texture2D(tDiffuse,vUv).g; c.b = texture2D(tDiffuse,vUv+d*ca).b;
        if (uBlur > .001) { vec3 s = c; for (int i=1;i<9;i++) s += texture2D(tDiffuse, vUv-d*uBlur*float(i)/8.*smoothstep(.02,.35,r2)).rgb; c = s/9.; }
        c = min(c, vec3(60.)); c *= uExposure; c = aces(c);
        c = pow(c, vec3(1./2.2));
        float l = dot(c,vec3(.299,.587,.114)); c = mix(vec3(l),c,1.06);            // grade: teal shadows, warm highlights
        c += (vec3(-.012,.004,.018)*(1.-l) + vec3(.022,.008,-.02)*l);
        c = mix(c, c*c*(3.-2.*c), .22);
        c *= 1.-r2*mix(.3,.8,uAds);
        c = mix(c, vec3(l*.92,l*.86,l*.84), uLow*.72); c = mix(c, vec3(.42,.02,.01), clamp(uHurt*smoothstep(.06,.5,r2),0.,.6)); c *= 1.-uLow*r2*1.1;
        c += (h(vUv+fract(uTime))-.5)*.028;
        c = mix(c, vec3(1.), uFlash); c *= 1.-uFade; gl_FragColor = vec4(c,1.); }`,
  };

  G.initRender = (canvas) => {
    const r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.outputColorSpace = T.LinearSRGBColorSpace; r.toneMapping = T.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.info.autoReset = false;
    G.maxAniso = Math.min(8, r.capabilities.getMaxAnisotropy());
    const V = (G.view = { r, scene: new T.Scene(), cam: new T.PerspectiveCamera(80, 1, 0.08, 1600), vscene: new T.Scene(), vcam: new T.PerspectiveCamera(58, 1, 0.01, 12), scale: 1, showGun: true });
    V.cam.rotation.order = 'YXZ'; V.vcam.rotation.order = 'YXZ';
    let comp, bloom, preset;
    V.final = new T.ShaderPass(new T.ShaderMaterial(FINAL)); V.fu = V.final.material.uniforms;
    class GunPass extends T.Pass { constructor() { super(); this.needsSwap = false; } render(rr, w, read) { if (!V.showGun) return; const a = rr.autoClear; rr.autoClear = false; rr.setRenderTarget(read); rr.clearDepth(); const s = rr.shadowMap.autoUpdate; rr.shadowMap.autoUpdate = false; rr.render(V.vscene, V.vcam); rr.shadowMap.autoUpdate = s; rr.autoClear = a; } }
    V.build = () => {
      preset = PRESET[G.settings.quality] || PRESET.high; V.preset = preset;
      if (comp) { comp.renderTarget1.dispose(); comp.renderTarget2.dispose(); for (const p of comp.passes) if (p !== V.final && p.dispose) p.dispose(); }
      const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: preset.samples });
      comp = new T.EffectComposer(r, rt); V.comp = comp;
      if (preset.ao && T.N8AOPass) { const p = new T.N8AOPass(V.scene, V.cam, 4, 4); p.configuration.gammaCorrection = false; p.configuration.aoRadius = 1.1; p.configuration.distanceFalloff = 1; p.configuration.intensity = 2.2; p.configuration.halfRes = true; p.setQualityMode && p.setQualityMode('Medium'); comp.addPass(p); } else comp.addPass(new T.RenderPass(V.scene, V.cam));
      comp.addPass(new GunPass());
      bloom = null; if (preset.bloom) { bloom = new T.UnrealBloomPass(new T.Vector2(4, 4), 0.22, 0.7, 1.6); comp.addPass(bloom); }
      comp.addPass(V.final);
      const sun = G.level && G.level.sun; if (sun && sun.shadow.mapSize.x !== preset.shadow) { sun.shadow.mapSize.set(preset.shadow, preset.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
      V.resize();
    };
    V.resize = () => {
      const w = Math.max(2, innerWidth), h = Math.max(2, innerHeight), pr = Math.min(devicePixelRatio || 1, preset.pr) * V.scale;
      r.setPixelRatio(pr); r.setSize(w, h, false); comp.setPixelRatio(pr); comp.setSize(w, h);
      V.cam.aspect = V.vcam.aspect = w / h; V.cam.updateProjectionMatrix(); V.vcam.updateProjectionMatrix(); V.fu.uAspect.value = w / h;
    };
    addEventListener('resize', () => V.resize());
    // Dynamic resolution keeps the frame rate up on slower GPUs.
    let acc = 0, n = 0, slow = 0;
    V.adapt = (dt) => {
      acc += dt; n++; if (acc < 1.5) return; const fps = n / acc; acc = n = 0; V.fps = fps;
      if (!G.settings.autoRes || document.hidden) return;
      const s = V.scale; if (fps < 48) V.scale = Math.max(0.5, s * 0.88); else if (fps > 57 && s < 1) V.scale = Math.min(1, s * 1.06);
      if (Math.abs(V.scale - s) > 0.01) V.resize();
      // Still slow at the lowest resolution: step the whole preset down once.
      slow = V.scale < 0.56 && fps < 40 ? slow + 1 : 0; const order = ['low', 'medium', 'high', 'ultra'], i = order.indexOf(G.settings.quality); if (slow >= 3 && i > 0) { slow = 0; V.scale = 0.8; G.settings.quality = order[i - 1]; G.save(); V.build(); }
    };
    V.render = () => { r.info.reset(); comp.render(); };
    return V;
  };
})();
