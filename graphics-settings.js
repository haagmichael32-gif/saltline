// graphics-settings.js - every number of the graphics in one place. Change them here, nothing else needs to be touched.
(function () {
  const G = globalThis.G;
  G.GFX = {
    /* The three choices in Settings.
       PIXELS: how many real pixels per screen pixel at most. SHADOW: size of the sun's shadow picture. SMOOTH: edge smoothing (MSAA samples).
       BLOOM: glow around bright things. LAMPS: how many lamps light up the fog at once (0: plain fog only). FOG_SIZE: size of the fog picture (1 = full screen).
       MIRROR: size of the reflection picture (0: no reflections). PARTICLES: share of dust, sparks and rain drops.
       BODY_SHADOWS: how many soldiers and zombies near by throw a shadow in the light of lamps, at most 8 (0: only the sun and the moon throw shadows). */
    PRESETS: {
      low: { PIXELS: 0.75, SHADOW: 1536, SMOOTH: 0, BLOOM: false, LAMPS: 0, FOG_SIZE: 0, MIRROR: 0, PARTICLES: 0.5, DETAIL: 26, DETAIL_SHADOWS: false, BODY_SHADOWS: 0 },
      medium: { PIXELS: 1, SHADOW: 2048, SMOOTH: 2, BLOOM: true, LAMPS: 8, FOG_SIZE: 0.5, MIRROR: 0.35, PARTICLES: 0.8, DETAIL: 48, DETAIL_SHADOWS: false, BODY_SHADOWS: 5 },
      high: { PIXELS: 1.5, SHADOW: 4096, SMOOTH: 4, BLOOM: true, LAMPS: 14, FOG_SIZE: 0.5, MIRROR: 0.6, PARTICLES: 1, DETAIL: 120, DETAIL_SHADOWS: true, BODY_SHADOWS: 8 },
    },
    AUTO: { SLOW_FPS: 48, FAST_FPS: 57, SMALLEST: 0.5, STEP_DOWN_FPS: 40 }, // "Auto resolution": below SLOW_FPS the picture gets smaller, down to SMALLEST

    // Glow around bright things. Only what is brighter than THRESHOLD glows, so it never washes out the picture.
    BLOOM: { STRENGTH: 0.24, RADIUS: 0.62, THRESHOLD: 1.45 },

    // Fog that lamps shine into. The plain fog under it is the same on every setting, so nobody sees further than anybody else.
    FOG_LIGHT: {
      STRENGTH: { yard: 0.0009, yardNight: 0.0018, stop: 0.0022 },  // how brightly lamps show up in the air
      ON_LOW: 0.4,                               // Low spreads the same light evenly through its plain fog; more = hazier
      REACH: 11,                                 // metres around a lamp that it lights up at most (walls stop it sooner)
      SEE_FROM: 46,                              // lamps further away than this are left out
      SOFT: 0.55,                                // size of the bright heart around the lamp, metres
      WISPS: 0.5,                               // 0: even fog, 1: drifting banks
      WIND: 0.05,                                // how fast the banks drift
      BANKS: { yard: 0.03, yardNight: 0.06, stop: 0.12 },         // how much a drifting bank hides at most
    },
    // The plain fog on Low hides a little more, to make up for the banks and glow it does not have.
    LOW_FOG: 1.06,

    // Reflections in puddles and shiny floors. Drawn only while one is really in view.
    MIRROR: { REACH: 22, SHINY_FLOORS: 0.5, PUDDLES: 1, RIPPLE: 0.035, HOLD: 0.35, LOOKS_PER_FRAME: 14 },

    // Rounded, worn edges on every box of the maps. W: width in metres. WEAR: how much of the edge is worn. RGB: colour under the paint. METAL: 1 if that is bare metal.
    EDGES: {
      metal: { W: 0.014, WEAR: 0.6, RGB: [0.52, 0.51, 0.5], METAL: 0.9 }, contain: { W: 0.02, WEAR: 0.7, RGB: [0.45, 0.36, 0.3], METAL: 0.6 }, corr: { W: 0.012, WEAR: 0.5, RGB: [0.5, 0.46, 0.42], METAL: 0.6 }, grate: { W: 0.01, WEAR: 0.4, RGB: [0.6, 0.6, 0.6], METAL: 0.9 },
      wood: { W: 0.014, WEAR: 0.5, RGB: [0.62, 0.48, 0.32], METAL: 0 }, concrete: { W: 0.03, WEAR: 0.6, RGB: [0.6, 0.58, 0.54], METAL: 0 }, plaster: { W: 0.024, WEAR: 0.65, RGB: [0.62, 0.55, 0.46], METAL: 0 }, brick: { W: 0.022, WEAR: 0.4, RGB: [0.5, 0.33, 0.26], METAL: 0 },
      fabric: { W: 0.03, WEAR: 0, RGB: [0.5, 0.5, 0.5], METAL: 0 }, pave: { W: 0.03, WEAR: 0.6, RGB: [0.6, 0.58, 0.54], METAL: 0 }, plasterIn: { W: 0.012, WEAR: 0.3, RGB: [0.66, 0.62, 0.55], METAL: 0 },
    },

    /* The mood of each map. SHADOWS and LIGHTS: colour added to dark and bright parts. TINT: colour of everything. COLOUR: 1 = as it is, 0 = black and white.
       CONTRAST: 0 = soft. EDGE_DARK: how dark the corners of the screen get. RIM: a thin light around soldiers and zombies, so they stand out from the background. */
    RIM_ON_LOW: 1.8, // Low has no glow around eyes and lamps, so its enemies get a slightly stronger outline of light instead
    GRADE: {
      yard: { SHADOWS: [-0.014, 0.004, 0.022], LIGHTS: [0.026, 0.009, -0.022], TINT: [1.01, 1, 0.985], COLOUR: 1.03, CONTRAST: 0.26, EDGE_DARK: 0.3, RIM: 0.1 },     // late sun: warm lights, sea-blue shadows
      yardNight: { SHADOWS: [-0.006, 0.004, 0.022], LIGHTS: [0.016, 0.005, -0.008], TINT: [0.97, 1, 1.03], COLOUR: 1.1, CONTRAST: 0.2, EDGE_DARK: 0.3, RIM: 0.6 }, // the same yard under the moon
      stop: { SHADOWS: [-0.006, 0.006, 0.02], LIGHTS: [0.016, 0.004, -0.006], TINT: [0.97, 1, 1.03], COLOUR: 1.12, CONTRAST: 0.2, EDGE_DARK: 0.34, RIM: 0.34 },   // night: cold blue, warm lamps
    },
  };
})();
