// =====================================================================================================
//  ZOMBIES ("LAST STOP") SETTINGS
//  Every price, point, round number, timer and odd of the Zombies mode is in this one file.
//  Change a number, save, and restart the server (or reload the page for single-player).
//
//  Times are in seconds.  Distances are in metres.  Speeds are in metres per second.
//  Health, damage, voices, climbing and drops that are not listed here are the ones in zombie-settings.js.
//  Nothing in here changes the other modes.
// =====================================================================================================
globalThis.G.LAST_STOP = {

  // ---------------------------------------------------------------------------------------------------
  //  1. THE TEAM
  // ---------------------------------------------------------------------------------------------------
  TEAM: {
    ONLINE_PLACES: 4,        // people + bots in an online game. Bots fill every place no person has taken
    SOLO_PLACES: 4,          // you + bots in single-player
    START_POINTS: 500,
    START_GRENADES: 2,
    HEALTH: 100,
  },

  // ---------------------------------------------------------------------------------------------------
  //  2. POINTS
  // ---------------------------------------------------------------------------------------------------
  POINTS: {
    HIT: 10,                 // every hit that does not kill
    KILL: 60,                // the killing shot gives only this...
    HEADSHOT_KILL: 100,      // ...or this
    BOARD: 10,               // each board put back on a window...
    BOARDS_MOST_A_ROUND: 100, // ...up to this many points for each player in one round
    NUKE: 400,               // for everyone, when someone picks up a Nuke
  },

  // ---------------------------------------------------------------------------------------------------
  //  3. PRICES
  // ---------------------------------------------------------------------------------------------------
  PRICES: {
    DOORS: { garage: 750, motel: 1000, garageGate: 1250, motelGate: 1250 },
    GUNS: { ar: 1000, shotgun: 1200, smg: 1000 },
    AMMO: 0.5,               // ammo for a gun you own costs this part of its price
    PERK: 2500,
    UPGRADE: 5000,
    POWER: 0,                // the power switch is free
  },
  USE_WITHIN: 2.3,           // how close you must stand to buy or use something

  // ---------------------------------------------------------------------------------------------------
  //  4. PERKS AND THE UPGRADE MACHINE (nothing here works before the power is on)
  // ---------------------------------------------------------------------------------------------------
  PERKS: {
    reload: { name: 'QUICK HANDS', text: 'Reload 30% faster and change guns with no delay', reloadTime: 0.7, noSwitchDelay: true },   // reloads take 70% of the time; the delay itself is GUN_SWITCH_TIME in rules.js
    health: { name: 'IRON HEART', text: '50% more health', health: 1.5 },
  },
  DRINK_TIME: 2,             // seconds to take the can, open it, drink it and throw it away. The perk starts at the end; until then no shooting, reloading or changing guns. Dying first gives the points back
  UPGRADE: { damage: 2, magazine: 1.5, suffix: 'OVERHAUL' },           // each gun can be upgraded once

  // ---------------------------------------------------------------------------------------------------
  //  5. WINDOWS
  // ---------------------------------------------------------------------------------------------------
  WINDOWS: {
    BOARDS: 5,               // on every window
    TEAR_EVERY: 1.35,        // one zombie needs this long for each board...
    TEAR_DOG: 0.8, TEAR_TANK: 0.45, // ...a dog or a Tank this long
    REPAIR_EVERY: 0.75,      // hold the key this long for each board
    REPAIR_WITHIN: 2.1,
  },

  // ---------------------------------------------------------------------------------------------------
  //  6. ROUNDS
  // ---------------------------------------------------------------------------------------------------
  ROUNDS: {
    FIRST_ROUND_AFTER: 6,
    BREAK: 9,                // between two rounds
    ZOMBIES_IN_ROUND_1: 6,
    MORE_EACH_ROUND: 4,
    MORE_PER_EXTRA_PERSON: 0.25, // each extra human player makes the round 25% bigger. Bots do not count
    MOST_ALIVE: 24,          // on the map at once. The rest arrive as others die
    MORE_ALIVE_AT_START: 7, MORE_ALIVE_EACH_ROUND: 2, // round 1 allows this many at once, and every round this many more
    HEALTH_EACH_ROUND: 0.15, // of the health a zombie has in round 1
    SPAWN_EVERY: 2.0, SPAWN_FASTEST: 0.45, SPAWN_FASTEST_FROM: 12, // seconds between two zombies, in round 1 and from round 12

    // How fast the ordinary zombies move
    PACE: [
      { fromRound: 1, name: 'walk', speed: 1.9 },
      { fromRound: 5, name: 'jog', speed: 3.3 },
      { fromRound: 10, name: 'sprint', speed: 4.9 },
    ],
    NOT_USED: ['runner'],    // kinds that never come. The rest keep the first rounds and limits of zombie-settings.js
    TANKS: { firstRound: 11, everyRounds: 5, count: 1, laterFrom: 21, laterCount: 2 }, // round 11, 16, then 2 from round 21
  },

  // ---------------------------------------------------------------------------------------------------
  //  7. DOG ROUNDS
  // ---------------------------------------------------------------------------------------------------
  DOGS: {
    EVERY: 5,                // every 5th round has only dogs
    MOST_ALIVE: 12,
    SPAWN_EVERY: 1.1,
    LAST_ONE_DROPS: 'ammo',  // Max Ammo
  },
  DOG: { name: 'Zombie dog', firstWave: Infinity, health: 70, speed: 6.1, damage: 22, reach: 1.3, windup: 0.28, every: 1.0 }, // Infinity: it only comes in dog rounds

  // ---------------------------------------------------------------------------------------------------
  //  8. THE BLACKOUT
  // ---------------------------------------------------------------------------------------------------
  BLACKOUT: {
    EVERY: 7,                // every 7th round. If that is a dog round it comes one round later
    TIME: 60,
    ZOMBIE_SPEED: 1.25,      // they move this much faster while it lasts
    POINTS: 2,               // kills are worth this much more. Never on top of the Double Points power-up
  },

  // How bright the powered lamps are: 1 is full power. The red emergency lamps always burn.
  LOOKS: {
    LIGHT_NO_POWER: 0.45, LIGHT_BLACKOUT: 0,
    FLASHLIGHT: 1,           // strength. It comes on by itself in a blackout, and T switches it at any time
  },

  // ---------------------------------------------------------------------------------------------------
  //  9. WHERE ZOMBIES COME FROM
  // ---------------------------------------------------------------------------------------------------
  SPAWNING: {
    AT_WINDOWS: 0.7,         // this part of them comes to a window, the rest digs its way up in an opened area
    WINDOW_WITHIN: 34,       // only windows this close to a player are used, if there are any
    GROUND_CLOSEST: 9, GROUND_FARTHEST: 30,
  },
};

// Dogs are a kind of zombie like any other, but only this mode ever sends them.
globalThis.G.ZOMBIES.TYPES.dog = globalThis.G.LAST_STOP.DOG;
