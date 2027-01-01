// core.js - shared namespace, maths helpers, events and persisted settings.
// Every script attaches to the global `G`; no build step or module loader is needed.
(function () {
  const G = (globalThis.G = globalThis.G || {});

  G.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  G.lerp = (a, b, t) => a + (b - a) * t;
  // Frame-rate independent exponential approach.
  G.damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
  G.smooth = (a, b, v) => { const t = G.clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  G.wrapPi = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
  G.rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  G.randInt = (n) => (Math.random() * n) | 0;
  G.pick = (a) => a[(Math.random() * a.length) | 0];
  G.gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  G.net = { on: false }; // filled in by net.js; `on` is true during an online match
  G.dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

  // Deterministic generator: the map must be identical in the game and in the offline light baker.
  G.rng = (seed) => {
    let a = seed >>> 0;
    const f = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.range = (lo, hi) => lo + f() * (hi - lo);
    f.pick = (arr) => arr[(f() * arr.length) | 0];
    return f;
  };

  // Critically-damped-ish spring used by the weapon and camera animation.
  G.Spring = class {
    constructor(k = 120, d = 14) { this.k = k; this.d = d; this.x = 0; this.v = 0; this.t = 0; }
    step(dt) {
      // sub-step so low frame rates never make the spring explode
      let n = Math.ceil(dt / 0.008), h = dt / n;
      while (n-- > 0) { this.v += ((this.t - this.x) * this.k - this.v * this.d) * h; this.x += this.v * h; }
      return this.x;
    }
    kick(v) { this.v += v; }
    reset() { this.x = this.v = this.t = 0; }
  };

  const handlers = {};
  G.on = (n, f) => (handlers[n] = handlers[n] || []).push(f);
  G.emit = (n, ...a) => { const h = handlers[n]; if (h) for (const f of h) f(...a); };

  const KEY = 'saltline.v1';
  const defaults = {
    sens: 1, adsSens: 0.8, invert: false, fov: 80, master: 0.8, sfx: 1, music: 0.5, voice: true,
    quality: 'high', autoRes: true, shake: 1, toggleAds: false, toggleSprint: false, leanToggle: false, keys: {}, showFps: false,
    mode: 'tdm', difficulty: 'regular', primary: 'ar', lethal: 'frag', name: 'You', server: '',
  };
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { /* storage may be unavailable */ }
  G.settings = Object.assign({}, defaults, saved.settings);
  G.career = Object.assign({ xp: 0, kills: 0, deaths: 0, wins: 0, matches: 0, bestStreak: 0, headshots: 0 }, saved.career);
  G.save = () => {
    try { localStorage.setItem(KEY, JSON.stringify({ settings: G.settings, career: G.career })); } catch (e) { /* ignore */ }
  };
  G.levelFor = (xp) => {
    let lvl = 1, need = 800;
    while (xp >= need && lvl < 99) { xp -= need; lvl++; need = 800 + (lvl - 1) * 350; }
    return { level: lvl, into: xp, need, frac: xp / need };
  };
})();
