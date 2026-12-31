// weather-settings.js - every number of the weather. Used by the server (it picks the weather) and by the browser (it shows it).
// Weather changes only how things look and sound. Movement, aiming, bots and zombies never look at it.
(function () {
  const G = globalThis.G;
  G.WEATHER = {
    // Picked once when a match starts, and kept until it ends. Fog and rain are two separate draws, so both can happen together. 0.25 = 25%.
    NORMAL_MODES: { FOG_CHANCE: 0.25, RAIN_CHANCE: 0.25 },   // Team Deathmatch, Domination, Free-for-All
    ZOMBIE_MODES: { FOG_CHANCE: 1, RAIN_CHANCE: 0.25 },      // Zombies: always foggy

    // Chance that a match is played at night. Also picked once when a match starts, and separate from fog and rain, so they can come together. 0.25 = 25%.
    // It counts for every mode in Saltline Yard. Zombies at The Last Stop is always at night.
    NIGHT_CHANCE: 0.25,

    /* How each kind of weather looks on each map (yardNight: Saltline Yard at night).
       FOG: colour of the air. THICK: how fast things fade with distance. SUN: how much of the sun (or moon) is left. GREY: how much cloud covers the sky.
       HIDE: how much of the sky, the sea and the hills the fog swallows. BRIGHT: brightness of the whole picture. GLOW: light around the sun. LAMPS: how much more lamps light up the air. */
    LOOK: {
      yard: {
        fog: { FOG: [0.6, 0.61, 0.6], THICK: 0.0185, SUN: 0.35, GREY: 0.7, HIDE: 0.92, BRIGHT: 1.08, GLOW: [0.34, 0.26, 0.17], LAMPS: 2.6 },
        rain: { FOG: [0.47, 0.5, 0.53], THICK: 0.0078, SUN: 0.16, GREY: 1, HIDE: 0.45, BRIGHT: 1.12, GLOW: [0.06, 0.06, 0.05], LAMPS: 1.7 },
        both: { FOG: [0.5, 0.52, 0.54], THICK: 0.0195, SUN: 0.12, GREY: 1, HIDE: 0.94, BRIGHT: 1.12, GLOW: [0.05, 0.05, 0.05], LAMPS: 2.6 },
      },
      yardNight: {
        fog: { FOG: [0.078, 0.092, 0.122], THICK: 0.0185, SUN: 0.75, GREY: 0.35, HIDE: 0.92, BRIGHT: 1, GLOW: [0.03, 0.04, 0.06], LAMPS: 1.3 },
        rain: { FOG: [0.055, 0.067, 0.09], THICK: 0.0095, SUN: 0.55, GREY: 1, HIDE: 0.45, BRIGHT: 1.05, GLOW: [0.012, 0.016, 0.025], LAMPS: 1.15 },
        lobby: { FOG: [0.07, 0.085, 0.115], THICK: 0.0165, SUN: 0.9, GREY: 0.1, HIDE: 0.6, BRIGHT: 1.05, GLOW: [0.03, 0.04, 0.06], LAMPS: 1.6 }, // behind the menu
        both: { FOG: [0.074, 0.088, 0.116], THICK: 0.0195, SUN: 0.55, GREY: 1, HIDE: 0.94, BRIGHT: 1.05, GLOW: [0.015, 0.02, 0.03], LAMPS: 1.3 },
      },
      stop: {
        fog: { FOG: [0.078, 0.092, 0.117], THICK: 0.0185, SUN: 0.8, GREY: 0, HIDE: 0.55, BRIGHT: 1, GLOW: [0.03, 0.04, 0.06], LAMPS: 1.25 },
        rain: { FOG: [0.06, 0.072, 0.093], THICK: 0.0145, SUN: 0.6, GREY: 0, HIDE: 0.4, BRIGHT: 1.05, GLOW: [0.015, 0.02, 0.03], LAMPS: 1.1 },
        lobby: { FOG: [0.075, 0.088, 0.112], THICK: 0.022, SUN: 0.9, GREY: 0, HIDE: 0.6, BRIGHT: 1.05, GLOW: [0.03, 0.04, 0.06], LAMPS: 1.4 },
        both: { FOG: [0.074, 0.088, 0.112], THICK: 0.019, SUN: 0.6, GREY: 0, HIDE: 0.6, BRIGHT: 1.05, GLOW: [0.015, 0.02, 0.03], LAMPS: 1.25 },
      },
    },

    // Rain. DROPS and SPLASHES are for High; the other settings draw a share of them (PARTICLES in graphics-settings.js) but wider ones, so rain hides equally little everywhere.
    RAIN: {
      DROPS: 7000, SPLASHES: 900,
      SPEED: 11, WIND: [1.5, 0.7],            // metres per second, down and sideways
      LENGTH: 0.55, WIDTH: 0.0075,            // of one streak, in metres
      AROUND: [26, 15, 26],                   // the box around the camera that is filled with rain
      STRENGTH: { yard: 0.2, yardNight: 0.2, stop: 0.2 },    // how visible a streak is
      COLOUR: { yard: [0.95, 1, 1.05], yardNight: [0.34, 0.39, 0.47], stop: [0.34, 0.39, 0.47] },
      SPLASH_SIZE: 0.075, SPLASH_TIME: 0.32, SPLASH_REACH: 15,
      EDGE: 0.35,                             // how closely the edge of a roof is followed; thinner things than this (cables, wires) keep nothing dry
      SOUND: 0.3, SOUND_ON_ROOF: 0.17, SOUND_INSIDE: 0.07, // loudness in the open, of drops on the roof overhead, and of the rain outside heard from inside
    },
  };
  // zombies: is it the Zombies mode? chance: gives a number from 0 to 1. Returns [fog, rain], each 0 or 1.
  G.pickWeather = (zombies, chance = Math.random) => { const W = G.WEATHER, C = zombies ? W.ZOMBIE_MODES : W.NORMAL_MODES; return [chance() < C.FOG_CHANCE ? 1 : 0, chance() < C.RAIN_CHANCE ? 1 : 0]; };
  // cfg: the mode (rules.js). Returns 1 for a night match, 0 for a day match.
  G.pickNight = (cfg, chance = Math.random) => (cfg.map === 'stop' || chance() < G.WEATHER.NIGHT_CHANCE ? 1 : 0);
})();
