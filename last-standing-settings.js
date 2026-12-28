// =====================================================================================================
//  LAST STANDING - ZOMBIE SURVIVAL SETTINGS
//  Every odd, wave number, health, damage and timer of the Last Standing mode is in this one file.
//  Change a number, save, and restart the server (or reload the page for single-player).
//
//  Times are in seconds.  Distances are in metres.  Speeds are in metres per second.
//  For comparison: a player has 100 health, jogs at about 4.6 and sprints at 7.3 metres per second.
//  Nothing in here changes Team Deathmatch, Domination or Free For All.
// =====================================================================================================
globalThis.G.ZOMBIES = {

  // ---------------------------------------------------------------------------------------------------
  //  1. THE TEAM
  // ---------------------------------------------------------------------------------------------------
  TEAM: {
    ONLINE_PLACES: 8,        // people + bots in an online game. Bots fill every place no person has taken
    SOLO_PLACES: 4,          // you + bots in single-player
    BOT_DAMAGE: 0.45,        // how hard bots hit zombies, compared with a person (1 = the same)
    BOT_COUNTS_AS: 0.5,      // for the size of a wave, a bot counts as this much of a person
    BOT_TAKES_GUN_AFTER: 12, // a bot only picks up a gun that has been lying there this long
    BOT_TAKES_POWER_AFTER: 4, // the same for power-ups (they help the whole team either way)
  },

  // ---------------------------------------------------------------------------------------------------
  //  2. WAVES
  // ---------------------------------------------------------------------------------------------------
  WAVES: {
    FIRST_WAVE_AFTER: 4,     // quiet time before wave 1
    BREAK: 10,               // break after every wave

    ZOMBIES_IN_WAVE_1: 6,    // for one player
    MORE_EACH_WAVE: 3,       // added every wave
    MORE_PER_PLAYER: 0.4,    // each extra teammate makes the wave this much bigger (0.4 = 40%)
    MOST_IN_ONE_WAVE: 180,   // no wave is ever bigger than this

    MOST_ALIVE: 24,          // zombies on the map at once. The rest arrive as others die
    MORE_ALIVE_AT_START: 8,  // wave 1 allows this many at once...
    MORE_ALIVE_EACH_WAVE: 2, // ...and every wave this many more, up to MOST_ALIVE

    SPAWN_EVERY: 1.5,        // seconds between two zombies in wave 1
    SPAWN_FASTEST: 0.4,      // and from wave SPAWN_FASTEST_FROM on
    SPAWN_FASTEST_FROM: 14,

    // Zombies get tougher every wave: 0.10 means +10% of the starting value per wave, up to the limit.
    HEALTH_EACH_WAVE: 0.10,  HEALTH_LIMIT: 8,
    DAMAGE_EACH_WAVE: 0.03,  DAMAGE_LIMIT: 1.8,
    SPEED_EACH_WAVE: 0.015,  SPEED_LIMIT: 1.25,

    HURRY_LAST: 3,           // when this few are left, they stop dawdling...
    HURRY_SPEED: 1.35,       // ...and move this much faster, so a wave never drags on
  },

  // ---------------------------------------------------------------------------------------------------
  //  3. WHERE ZOMBIES APPEAR, AND WHAT HAPPENS WHEN ONE GETS STUCK
  // ---------------------------------------------------------------------------------------------------
  SPAWNING: {
    CLOSEST: 13,             // never nearer to a living player than this
    FARTHEST: 38,            // and normally not farther than this
    STUCK_AFTER: 4,          // no progress for this long: pick another way round
    MOVE_AFTER: 9,           // still no progress: move it to a new hidden place
  },

  // ---------------------------------------------------------------------------------------------------
  //  4. THE ZOMBIES
  //     firstWave   the first wave it can appear in
  //     share       the most it can be of a wave (0.25 = 25%). Walkers are the rest of every wave
  //     maxAlive    the most of this type on the map at once
  //     reach       how close it must be to hit.   windup = time to dodge.   every = time between hits
  // ---------------------------------------------------------------------------------------------------
  TYPES: {
    walker: {
      name: 'Walker', firstWave: 1,
      health: 100, speed: 1.9, damage: 26, reach: 1.25, windup: 0.5, every: 1.5, points: 100,
    },
    runner: {
      name: 'Runner', firstWave: 4, share: 0.25,
      health: 55, speed: 5.7, damage: 18, reach: 1.25, windup: 0.32, every: 1.0, points: 120,
    },
    crawler: {
      name: 'Crawler', firstWave: 6, share: 0.10,
      health: 75, speed: 2.7, damage: 20, reach: 1.2, windup: 0.4, every: 1.2, points: 130,
    },
    spitter: {
      name: 'Spitter', firstWave: 8, share: 0.08, maxAlive: 3,
      health: 90, speed: 2.7, damage: 18, reach: 1.25, windup: 0.5, every: 1.6, points: 150,
      spitFrom: 5, spitTo: 20,      // it spits between these distances
      spitEvery: 3.4, spitWindup: 0.8, // time between spits, and the warning before each
      spitSpeed: 15,                // how fast the acid flies. Lower = easier to dodge
      spitDamage: 28,               // a direct hit
      puddleSize: 1.7, puddleTime: 4.5, puddleDamage: 12, // the puddle it leaves: size, time, damage per second
    },
    tank: {
      name: 'Tank', firstWave: 10, everyWaves: 5, count: 1, countFrom: 20, countLater: 2, // wave 10, 15, then 2 from 20
      health: 950, speed: 2.5, damage: 58, reach: 1.9, windup: 0.75, every: 2.1, points: 1000,
      bulletArmour: 0.7,            // bullets to the body do 70%. Headshots and energy guns do full damage
    },
    exploder: {
      name: 'Exploder', firstWave: 11, share: 0.08, maxAlive: 3,
      health: 120, speed: 3.6, damage: 0, reach: 2.1, windup: 0.75, every: 9, points: 160,
      blastSize: 4.6, blastDamage: 80, blastToZombies: 260, // it hurts other zombies too
    },
    screamer: {
      name: 'Screamer', firstWave: 13, share: 0.03, maxAlive: 1,
      health: 150, speed: 3.4, damage: 18, reach: 1.25, windup: 0.4, every: 1.3, points: 250,
      screamFrom: 22, screamEvery: 8, screamWindup: 0.7, // it screams when a player is within this distance
      buffSize: 15, buffTime: 6, buffSpeed: 1.3, buffDamage: 1.3, // nearby zombies: how far, how long, how much
    },
  },

  // ---------------------------------------------------------------------------------------------------
  //  5. POINTS (for score only)
  // ---------------------------------------------------------------------------------------------------
  POINTS: { HEADSHOT: 25, KNIFE: 30, ASSIST: 40, WAVE_SURVIVED: 100 },

  // ---------------------------------------------------------------------------------------------------
  //  6. DROPS - rolled once for every zombie killed. Each list must add up to 100
  // ---------------------------------------------------------------------------------------------------
  DROPS: {
    CHANCE: { gun: 5, power: 3, nothing: 92 },

    // If a line has several guns, one of them is picked at random.
    GUNS: [
      { kind: 'SMG',                          odds: 34, guns: ['smg'] },
      { kind: 'Shotgun',                      odds: 30, guns: ['shotgun'] },
      { kind: 'Assault rifle',                odds: 22, guns: ['ar'] },
      { kind: 'Sniper',                       odds: 8,  guns: ['sniper'] },
      { kind: 'LMG',                          odds: 4,  guns: ['lmg'] },
      { kind: 'Zapotron',                     odds: 1,  guns: ['zapotron'] },
      { kind: 'Stark Industries Energy Rifle', odds: 1, guns: ['stark'] },
    ],

    POWERS: [
      { id: 'ammo',   name: 'MAX AMMO',      odds: 30, text: 'Every gun refilled' },
      { id: 'double', name: 'DOUBLE POINTS', odds: 25, text: 'Points count twice', time: 30 },
      { id: 'insta',  name: 'INSTA-KILL',    odds: 20, text: 'One hit kills',      time: 20 },
      { id: 'health', name: 'FULL HEALTH',   odds: 18, text: 'Everyone healed' },
      { id: 'nuke',   name: 'NUKE',          odds: 7,  text: 'Every zombie on the map' },
    ],

    STAYS: 30,               // a drop disappears after this long...
    BLINKS: 5,               // ...and blinks for the last few seconds
  },

  // ---------------------------------------------------------------------------------------------------
  //  7. THE TWO SPECIAL GUNS (only ever dropped by zombies)
  //     damage: [close, far]   range: [full damage up to, lowest damage from]   rpm: shots per minute
  // ---------------------------------------------------------------------------------------------------
  GUNS: {
    stark: {
      name: 'STARK INDUSTRIES ENERGY RIFLE', short: 'STARK RIFLE',
      magazine: 40, spare: 240, reload: 2.1, reloadEmpty: 2.6,
      range: [40, 85], headshot: 1.5,
      hip: { damage: [31, 23], rpm: 900 },   // from the hip: faster, weaker
      aim: { damage: [50, 38], rpm: 540 },   // aiming down the sights: slower, stronger
      firstShotAfter: 0.4,   // after this long without firing, the next shot is perfectly accurate
    },
    zapotron: {
      name: 'ZAPOTRON', short: 'ZAPOTRON',
      magazine: 12, spare: 48, reload: 2.7, reloadEmpty: 3.2,
      range: [70, 120], headshot: 2,
      tap: { damage: [180, 160], rpm: 75, ammo: 1 },
      charged: { damage: [1100, 1000], ammo: 4, pierces: 8, hold: 1.1 }, // hold the trigger this long, then let go
    },
  },
};
