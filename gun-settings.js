// =====================================================================================================
//  GUN SETTINGS - how every gun's bullets fly and how it kicks
//  Change a number, save, and restart the server (or reload the page for single-player).
//  Damage, magazines and fire rates are not here: they are at the top of guns.js and in zombie-settings.js.
//
//  BULLETS
//    speed    metres per second
//    drop     how far the bullet has fallen after 100 metres, in metres
//    zero     the distance, in metres, at which it hits exactly where the sights point.
//             Nearer than that it is at most a few centimetres high, further away it falls below the sights.
//
//  RECOIL (angles in degrees)
//    up       how far one shot throws the view up
//    side     how far one shot can push it sideways
//    first    the first shot of a burst kicks this many times as hard
//    pattern  one [sideways, up] pair for every shot of a burst, as parts of `side` and `up`. Minus is left.
//             It is the same every time, so you can learn it. After the last pair it goes on from pair number `again`
//    random   how much of each kick is luck (0.1 = 10%)
//    recover  how fast the view comes back when you stop firing. Higher is quicker
//    returns  how much of the climb comes back (1 = all of it)
//    snap     how suddenly a kick arrives. Low numbers feel like a push, high ones like a hit
//    rest     seconds without a shot after which the pattern starts again from the first pair
//    aiming, crouching   what is left of the recoil when you do that
//    gun      how the gun itself moves in your hands: back, lift (the muzzle rises), tilt (it leans over), turn, shake (the whole view)
// =====================================================================================================
(function () {
  const G = globalThis.G;
  const FEEL = (G.GUN_FEEL = {

    // Assault rifle: climbs straight up for seven shots, then drifts right, then swings back left.
    ar: {
      bullet: { speed: 560, drop: 0.24, zero: 50 },
      recoil: {
        up: 0.6, side: 0.42, first: 1.35, random: 0.1, recover: 8, returns: 0.94, snap: 26, rest: 0.22, aiming: 0.74, crouching: 0.82, again: 12,
        pattern: [[0, 1], [0.1, 1], [-0.1, 1], [0.05, 1], [0.1, 0.95], [0.25, 0.9], [0.5, 0.8], [0.85, 0.65], [1, 0.5], [1, 0.42], [0.9, 0.38], [0.6, 0.36], [0.1, 0.4], [-0.5, 0.4], [-0.9, 0.36], [-1, 0.34], [-1, 0.34], [-0.8, 0.36], [-0.3, 0.4], [0.3, 0.42], [0.8, 0.38], [1, 0.34], [1, 0.34], [0.7, 0.36]],
        gun: { back: 1, lift: 0.9, tilt: 0.8, turn: 0.4, shake: 1 },
      },
    },

    // Submachine gun: light, but it rattles from side to side on every shot.
    smg: {
      bullet: { speed: 330, drop: 0.85, zero: 25 },
      recoil: {
        up: 0.34, side: 0.44, first: 1.1, random: 0.2, recover: 11, returns: 0.96, snap: 34, rest: 0.18, aiming: 0.78, crouching: 0.86, again: 4,
        pattern: [[-0.5, 1], [0.7, 1.1], [-0.9, 0.9], [0.8, 1], [-1, 0.9], [0.55, 0.8], [0.75, 0.7], [-1, 0.9], [0.6, 0.6], [-0.95, 0.8], [0.9, 0.7], [0.3, 0.6], [-0.9, 0.8]],
        gun: { back: 0.62, lift: 0.55, tilt: 1.7, turn: 1.3, shake: 1.5 },
      },
    },

    // Light machine gun: the first eight shots are heavy and throw it left and right. Hold on and it steadies.
    lmg: {
      bullet: { speed: 510, drop: 0.36, zero: 60 },
      recoil: {
        up: 0.92, side: 0.62, first: 1.5, random: 0.12, recover: 5.5, returns: 0.9, snap: 20, rest: 0.4, aiming: 0.72, crouching: 0.62, again: 10,
        pattern: [[-0.3, 1], [-0.7, 1], [-0.9, 0.95], [-0.4, 0.9], [0.4, 0.85], [0.9, 0.75], [1, 0.62], [0.5, 0.5], [-0.1, 0.38], [-0.35, 0.3], [-0.3, 0.24], [-0.15, 0.22], [0.1, 0.22], [0.3, 0.24], [0.3, 0.24], [0.1, 0.22]],
        gun: { back: 1.35, lift: 0.75, tilt: 1.1, turn: 0.7, shake: 1.6 },
      },
    },

    // Pump shotgun: one big kick, up and to the right.
    shotgun: {
      bullet: { speed: 215, drop: 2.3, zero: 12 },
      recoil: {
        up: 5.4, side: 1.3, first: 1, random: 0.12, recover: 5.2, returns: 0.97, snap: 22, rest: 1.2, aiming: 0.8, crouching: 0.8, again: 0,
        pattern: [[0.55, 1], [0.85, 0.94], [0.35, 1.05], [0.7, 1]],
        gun: { back: 2.7, lift: 2.3, tilt: 1.2, turn: 0.8, shake: 3 },
      },
    },

    // Sniper rifle: one very big kick, almost straight up, and slow to come back.
    sniper: {
      bullet: { speed: 820, drop: 0.07, zero: 100 },
      recoil: {
        up: 6.6, side: 0.7, first: 1, random: 0.08, recover: 3.8, returns: 0.98, snap: 18, rest: 1.6, aiming: 0.62, crouching: 0.7, again: 0,
        pattern: [[-0.5, 1], [0.35, 1], [-0.2, 1.04]],
        gun: { back: 3.2, lift: 2.8, tilt: 0.7, turn: 0.4, shake: 3.2 },
      },
    },

    // Pistol: a quick snap up that is gone again just as quickly.
    pistol: {
      bullet: { speed: 280, drop: 1.3, zero: 20 },
      recoil: {
        up: 1.7, side: 0.45, first: 1, random: 0.14, recover: 17, returns: 1, snap: 46, rest: 0.35, aiming: 0.7, crouching: 0.86, again: 1,
        pattern: [[0.3, 1], [-0.6, 1.05], [0.5, 1], [0.8, 0.95], [-0.9, 1]],
        gun: { back: 1, lift: 3.2, tilt: 0.7, turn: 0.4, shake: 0.8 },
      },
    },

    // Stark Industries Energy Rifle: no hits, just a smooth pull that glides left, sinks, and comes round in a slow circle.
    // `aim` is for shots down the sights, which hit harder.
    stark: {
      bullet: { speed: 1500, drop: 0.008, zero: 100 }, aim: { speed: 1750, drop: 0.006, zero: 100, kick: 1.5 },
      recoil: {
        up: 0.36, side: 0.4, first: 0.6, random: 0.04, recover: 6.5, returns: 1, snap: 8, rest: 0.45, aiming: 0.8, crouching: 0.85, again: 2,
        pattern: [[0, 0.8], [-0.2, 1], [-0.5, 1], [-0.8, 0.85], [-1, 0.6], [-1, 0.25], [-0.85, -0.1], [-0.5, -0.35], [0, -0.45], [0.5, -0.35], [0.85, -0.05], [1, 0.3], [1, 0.65], [0.8, 0.9], [0.45, 1], [0.1, 1]],
        gun: { back: 0.55, lift: 0.35, tilt: 0.5, turn: 1, shake: 0.4 },
      },
    },

    // Zapotron: a long, soft shove up and to the left. `charged` is for the big shot.
    zapotron: {
      bullet: { speed: 2200, drop: 0.004, zero: 150 }, charged: { speed: 2700, drop: 0.0025, zero: 150, kick: 1.7 },
      recoil: {
        up: 3.4, side: 1.6, first: 1, random: 0.05, recover: 2.6, returns: 1, snap: 6, rest: 1.4, aiming: 0.6, crouching: 0.75, again: 0,
        pattern: [[-1, 1], [-0.6, 1.1], [-0.85, 0.9]],
        gun: { back: 2.1, lift: 1.2, tilt: 2.4, turn: 1.4, shake: 1.2 },
      },
    },
  });

  // Guns from the upgrade machine: faster bullets, so less drop, and a softer kick whose pattern is the other way round.
  G.GUN_FEEL_UPGRADED = { speed: 1.12, kick: 0.88, mirrored: true };
  // The gun of the attack helicopter.
  const HELO = { speed: 480, drop: 0.3, zero: 40 };

  /* ---------- hand the numbers to the guns ---------- */
  const fly = (w, b, k = 1) => { w.speed = b.speed * k; w.zero = b.zero; w.gravity = 2 * b.drop * (b.speed / 100) ** 2; return w; }; // the same pull at any speed: a faster bullet has less time to fall
  G.setFeel = (w, up) => {
    const F = FEEL[w.id], U = up ? G.GUN_FEEL_UPGRADED : { speed: 1, kick: 1 }, R = F.recoil, second = F.aim || F.charged;
    const kick = (k) => { const q = U.kick * k, m = U.mirrored ? -1 : 1, gun = {}; for (const n in R.gun) gun[n] = R.gun[n] * q; return { ...R, up: R.up * q, side: R.side * q * m, gun }; }; fly(w, F.bullet, U.speed); w.recoil = kick(1);
    if (w.modes) w.modes.forEach((m, i) => { fly(m, i ? second : F.bullet, U.speed); m.recoil = kick(i ? second.kick : 1); }); return w;
  };
  // What shot number n of a burst does (0 = the first), in degrees: { side, up, lean }. luck: false leaves the randomness out.
  G.recoilOf = (R, n, luck = true) => { const P = R.pattern, i = n < P.length ? n : R.again + ((n - R.again) % (P.length - R.again)), k = n ? 1 : R.first, r = () => (luck ? (Math.random() * 2 - 1) * R.random : 0), [x, y] = P[i]; return { side: (x * k + r()) * R.side, up: (y * (1 + r()) * k) * R.up, lean: Math.sign(R.side) * x }; };
  for (const id in FEEL) G.setFeel(G.WEAPONS[id]);
  fly(G.HELO, HELO);
})();
