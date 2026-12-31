// =====================================================================================================
//  ZOMBIE SETTINGS
//  What the zombies of the Zombies mode are like: health, damage, climbing, voices, drops and the two energy guns.
//  Rounds, points, prices and everything else about that mode are in last-stop-settings.js.
//  Change a number, save, and restart the server (or reload the page for single-player).
//
//  Times are in seconds.  Distances are in metres.  Speeds are in metres per second.
//  For comparison: a player has 100 health, jogs at about 4.6 and sprints at 7.3 metres per second.
//  Nothing in here changes Team Deathmatch, Domination or Free For All.
// =====================================================================================================
globalThis.G.ZOMBIES = {

  // ---------------------------------------------------------------------------------------------------
  //  1. BOTS ON THE TEAM
  // ---------------------------------------------------------------------------------------------------
  TEAM: {
    BOT_DAMAGE: 0.45,        // how hard bots hit zombies, compared with a person (1 = the same)
    BOT_TAKES_GUN_AFTER: 12, // a bot only picks up a gun that has been lying there this long
    BOT_TAKES_POWER_AFTER: 4, // the same for power-ups (they help the whole team either way)
    BOT_TAKES_SUPPLIES_AFTER: 8, // the same for ammo and grenades
  },

  // ---------------------------------------------------------------------------------------------------
  //  2. HOW THEY GET TOUGHER
  // ---------------------------------------------------------------------------------------------------
  WAVES: {
    // 0.03 means +3% of the starting value every round, up to the limit. (Health and the speed of Walkers: ROUNDS in last-stop-settings.js)
    DAMAGE_EACH_WAVE: 0.03,  DAMAGE_LIMIT: 1.8,
    SPEED_EACH_WAVE: 0.015,  SPEED_LIMIT: 1.25,

    HURRY_LAST: 3,           // when this few are left, they stop dawdling...
    HURRY_SPEED: 1.35,       // ...and move this much faster, so a round never drags on
  },

  // ---------------------------------------------------------------------------------------------------
  //  3. WHAT HAPPENS WHEN ONE GETS STUCK
  // ---------------------------------------------------------------------------------------------------
  SPAWNING: {
    STUCK_AFTER: 4,          // no progress for this long: pick another way round
    MOVE_AFTER: 9,           // still no progress: move it to a new hidden place
  },

  // ---------------------------------------------------------------------------------------------------
  //  4. THE ZOMBIES
  //     firstWave   the first round it can appear in. The Tank has its own rounds: TANKS in last-stop-settings.js
  //     share       the most it can be of a round (0.25 = 25%). Walkers are the rest of every round
  //     maxAlive    the most of this type on the map at once
  //     reach       how close it must be to hit.   windup = time to dodge.   every = time between hits
  // ---------------------------------------------------------------------------------------------------
  TYPES: {
    walker: {
      name: 'Walker', firstWave: 1,
      health: 100, speed: 1.9, damage: 26, reach: 1.25, windup: 0.5, every: 1.5,
    },
    runner: {
      name: 'Runner', firstWave: 4, share: 0.25,
      health: 55, speed: 5.7, damage: 18, reach: 1.25, windup: 0.32, every: 1.0,
    },
    crawler: {
      name: 'Crawler', firstWave: 6, share: 0.10,
      health: 75, speed: 2.7, damage: 20, reach: 1.2, windup: 0.4, every: 1.2,
    },
    spitter: {
      name: 'Spitter', firstWave: 8, share: 0.08, maxAlive: 3,
      health: 90, speed: 2.7, damage: 18, reach: 1.25, windup: 0.5, every: 1.6,
      spitFrom: 5, spitTo: 20,      // it spits between these distances
      spitEvery: 3.4, spitWindup: 0.8, // time between spits, and the warning before each
      spitSpeed: 15,                // how fast the acid flies. Lower = easier to dodge
      spitDamage: 28,               // a direct hit
      puddleSize: 1.7, puddleTime: 4.5, puddleDamage: 12, // the puddle it leaves: size, time, damage per second
    },
    tank: {
      name: 'Tank',
      health: 950, speed: 2.5, damage: 58, reach: 1.9, windup: 0.75, every: 2.1,
      bulletArmour: 0.7,            // bullets to the body do 70%. Headshots and energy guns do full damage
    },
    exploder: {
      name: 'Exploder', firstWave: 11, share: 0.08, maxAlive: 3,
      health: 120, speed: 3.6, damage: 0, reach: 2.1, windup: 0.75, every: 9,
      blastSize: 4.6, blastDamage: 80, blastToZombies: 260, // it hurts other zombies too
    },
    screamer: {
      name: 'Screamer', firstWave: 13, share: 0.03, maxAlive: 1,
      health: 150, speed: 3.4, damage: 18, reach: 1.25, windup: 0.4, every: 1.3,
      screamFrom: 22, screamEvery: 8, screamWindup: 0.7, // it screams when a player is within this distance
      buffSize: 15, buffTime: 6, buffSpeed: 1.3, buffDamage: 1.3, // nearby zombies: how far, how long, how much
    },
  },

  // ---------------------------------------------------------------------------------------------------
  //  5. CLIMBING, WINDOWS AND VOICES
  // ---------------------------------------------------------------------------------------------------
  // Zombies climb onto anything a player can stand on, jump over gaps between containers, and come in through windows.
  CLIMBING: {
    SPEED: 0.8,              // how fast they climb, compared with how fast they walk...
    SLOWEST: 1.2,            // ...but never slower or faster than this (metres per second)
    FASTEST: 3.2,
    TANK: 0.55,              // the Tank climbs at this part of that speed
    WIDEST_JUMP: 3,          // metres between two containers they can still jump
    SPREAD: 6,               // higher: they use more sides at once instead of following each other up
    WINDOW_AT_ONCE: 2,       // how many can be in the same window
    WAITS: 0.9,              // seconds one waits behind others before it looks for another way
    TANK_AVOIDS_WINDOWS: 40, // the Tank walks up to this many metres further to use a door instead...
    TANK_IN_WINDOW: 3.4,     // ...and needs this many seconds to squeeze through if there is none
  },

  // What the zombies sound like. The voices are in the zombie-*.mp3 files, which you can also open and listen to.
  SOUNDS: {
    LOUDNESS: 1,             // zombie voices: 0.5 = half as loud, 0 = none
    MOST_AT_ONCE: 7,         // voices at the same moment, however many zombies there are...
    MOST_GROWLING: 4,        // ...of which this many may be just growling. Attacks, pain and deaths come first
    GROWL_EVERY: [2.5, 7],   // seconds between two growls of the same zombie, at random
    PITCH_CHANGE: 0.09,      // each sound is played up to this much higher or lower, so none repeats exactly
    CHASE_WITHIN: 13,        // metres: closer than this it snarls at you, further away it moans
  },

  // ---------------------------------------------------------------------------------------------------
  //  6. DROPS - rolled once for every zombie killed. Each list must add up to 100
  // ---------------------------------------------------------------------------------------------------
  DROPS: {
    CHANCE: { gun: 5, power: 3, nothing: 92 },

    // Which weapon it is, when a zombie leaves one. If a line has several, one of them is picked at random.
    // Nobody is given the melee weapon they already have, or a less rare one: they get one of the five regular guns instead.
    GUNS: [
      { kind: 'SMG',                          odds: 27.06, guns: ['smg'] },
      { kind: 'Shotgun',                      odds: 23.88, guns: ['shotgun'] },
      { kind: 'Assault rifle',                odds: 17.51, guns: ['ar'] },
      { kind: 'Sniper',                       odds: 6.37,  guns: ['sniper'] },
      { kind: 'LMG',                          odds: 3.18,  guns: ['lmg'] },
      { kind: 'Zapotron',                     odds: 1,     guns: ['zapotron'] },
      { kind: 'Stark Industries Energy Rifle', odds: 1,    guns: ['stark'] },
      { kind: 'Crowbar',                      odds: 6,     guns: ['crowbar'] },
      { kind: 'Baseball bat',                 odds: 5,     guns: ['bat'] },
      { kind: 'Machete',                      odds: 3.5,   guns: ['machete'] },
      { kind: 'Fire axe',                     odds: 2.5,   guns: ['axe'] },
      { kind: 'Sledgehammer',                 odds: 1.5,   guns: ['sledge'] },
      { kind: 'Katana',                       odds: 1,     guns: ['katana'] },
      { kind: 'Livewire',                     odds: 0.5,   guns: ['livewire'] },
    ],

    POWERS: [
      { id: 'ammo',   name: 'MAX AMMO',      odds: 30, text: 'Every gun refilled' },
      { id: 'double', name: 'DOUBLE POINTS', odds: 25, text: 'Points count twice', time: 30 },
      { id: 'insta',  name: 'INSTA-KILL',    odds: 20, text: 'One hit kills',      time: 20 },
      { id: 'health', name: 'FULL HEALTH',   odds: 18, text: 'Everyone healed' },
      { id: 'nuke',   name: 'NUKE',          odds: 7,  text: 'Every zombie on the map' },
    ],

    // Ammo and grenades. Each has its own roll on every kill, on top of the table above, so one zombie can
    // leave a gun, ammo and a grenade at once. A nuke's kills leave neither.
    AMMO: {
      chance: 12,            // percent of kills (about 1 in 8)
      chanceWhenLow: 30,     // percent, while the player who got the kill is running out...
      lowBelow: 1,           // ...which means: fewer than this many magazines left, loaded and spare together
      gives: 2,              // magazines, never more than the gun can carry
    },
    GRENADE: {
      chance: 4,             // percent of kills (about 1 in 25)
      gives: 1,
      most: 4,               // and can carry this many
    },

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
      magazine: 60, spare: 360, reload: 2.1, reloadEmpty: 2.6,
      range: [40, 85], headshot: 1.5,
      hip: { damage: [60, 48], rpm: 900 },   // from the hip: faster, weaker
      aim: { damage: [110, 90], rpm: 540 },   // aiming down the sights: slower, stronger
      firstShotAfter: 0.4,   // after this long without firing, the next shot is perfectly accurate
    },
    zapotron: {
      name: 'ZAPOTRON', short: 'ZAPOTRON',
      magazine: 16, spare: 64, reload: 2.7, reloadEmpty: 3.2,
      range: [70, 120], headshot: 2,
      tap: { damage: [400, 360], rpm: 75, ammo: 1 },
      charged: { damage: [2400, 2200], ammo: 4, pierces: 8, hold: 0.9 }, // hold the trigger this long, then let go
    },
  },

  // ---------------------------------------------------------------------------------------------------
  //  8. MELEE WEAPONS (Zombies and the Shooting Range only). One of these takes the place of the knife
  //     damage: to each zombie it hits, wherever it lands     swing: seconds from one swing to the next
  //     reach: metres, from you to the middle of the zombie    hits: the most zombies one swing can hit
  // ---------------------------------------------------------------------------------------------------
  MELEE: {
    RARITY: ['common', 'uncommon', 'rare', 'ultra rare'], // from the least rare up
    WEAPONS: {
      crowbar:  { name: 'CROWBAR',      rarity: 'common',     damage: 200, swing: 0.60, reach: 2.6, hits: 1 },
      bat:      { name: 'BASEBALL BAT', rarity: 'common',     damage: 180, swing: 0.65, reach: 2.8, hits: 2,
        knocksBack: 2 },       // metres
      machete:  { name: 'MACHETE',      rarity: 'uncommon',   damage: 260, swing: 0.50, reach: 2.7, hits: 2 },
      axe:      { name: 'FIRE AXE',     rarity: 'uncommon',   damage: 450, swing: 0.95, reach: 2.8, hits: 3 },
      sledge:   { name: 'SLEDGEHAMMER', rarity: 'rare',       damage: 900, swing: 1.30, reach: 2.9, hits: 4,
        knocksDown: 1.5, downKinds: ['walker', 'runner'] }, // seconds on the ground, and who that works on: the normal zombies
      katana:   { name: 'KATANA',       rarity: 'rare',       damage: 380, swing: 0.45, reach: 3.2, hits: 3 },
      livewire: { name: 'LIVEWIRE',     rarity: 'ultra rare', damage: 800, swing: 0.60, reach: 2.8, hits: 1,
        jumps: 4, jumpWithin: 5, jumpDamage: 400, stuns: 1 }, // lightning: how many other zombies, how far, how hard, and how long it stops them
    },
    UPGRADE: { damage: 2, hits: 1, jumps: 1 }, // at the upgrade machine, for the price of a gun: damage times 2, and 1 more zombie (for the Livewire 1 more jump)
    KILL_POINTS: 1.3,        // a kill with any melee weapon, the knife too, gives this many times the points of a normal kill
    UPGRADE_HOLD: 0.5,       // hold the melee key this long at the upgrade machine
  },
};
