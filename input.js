// input.js - keyboard, mouse (pointer lock with a no-lock fallback) and gamepad, and which key does what.
// The rest of the game never asks for a key. It asks for an action: G.input.keys has the actions held down, G.input.pressed the ones pressed since the last picture.
(function () {
  const G = globalThis.G, I = (G.input = { keys: new Set(), pressed: new Set(), dx: 0, dy: 0, fire: false, ads: false, wheel: 0, locked: false, free: false, pad: null, padUsed: 0 });

  /* ================= actions and their keys ================= */
  // [action, name in the menu, default key]. No two may have the same key.
  I.ACTIONS = [
    ['Moving', [['fwd', 'Move forward', 'KeyW'], ['back', 'Move back', 'KeyS'], ['left', 'Move left', 'KeyA'], ['right', 'Move right', 'KeyD'], ['jump', 'Jump, climb', 'Space'], ['sprint', 'Sprint', 'ShiftLeft'], ['slide', 'Slide, crouch', 'KeyC'], ['prone', 'Go prone', 'KeyZ'], ['leanl', 'Lean left', 'KeyQ'], ['leanr', 'Lean right', 'KeyE']]],
    ['Fighting', [['fire', 'Shoot', 'Mouse0'], ['aim', 'Aim', 'Mouse2'], ['reload', 'Reload', 'KeyR'], ['melee', 'Melee', 'KeyV'], ['frag', 'Grenade', 'KeyG'], ['flash', 'Flashbang', 'KeyX'], ['use', 'Use, buy, repair, pick up', 'KeyF']]],
    ['Guns', [['gun1', 'Gun 1', 'Digit1'], ['gun2', 'Gun 2', 'Digit2'], ['gun3', 'Gun 3', 'Digit3'], ['next', 'Next gun', 'WheelDown'], ['prev', 'Previous gun', 'WheelUp']]],
    ['Score streaks', [['uav', 'UAV', 'Digit4'], ['airstrike', 'Airstrike', 'Digit5'], ['gunship', 'Helicopter', 'Digit6']]],
    ['Other', [['board', 'Scoreboard', 'Tab'], ['torch', 'Flashlight (Zombies)', 'KeyT'], ['pause', 'Pause', 'Escape'], ['rack', 'Shooting Range: guns', 'KeyB'], ['reset', 'Shooting Range: reset targets', 'KeyH'], ['clear', 'Shooting Range: clear the wall', 'KeyN']]],
  ];
  const LIST = I.ACTIONS.flatMap((g) => g[1]), NAME = Object.fromEntries(LIST.map((a) => [a[0], a[1]])), FIRST = Object.fromEntries(LIST.map((a) => [a[0], a[2]]));
  // These work as well for as long as nothing else has been put on them.
  const SPARE = { ArrowUp: 'fwd', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right', ShiftRight: 'sprint' };
  // A wheel cannot be held. These actions stay on until it is turned the same way again; everything else counts as held for a moment.
  const STAYS = new Set(['aim', 'sprint', 'leanl', 'leanr', 'board']), MOMENT = 260;
  let binds = {}, back = {}; // action -> key, key -> action
  const index = () => { back = {}; for (const a in binds) back[binds[a]] = a; for (const k in SPARE) if (!back[k]) back[k] = SPARE[k]; };
  // Why a key cannot be used, or '' if it can.
  I.refuses = (code) => {
    if (!code || code === 'Unidentified') return 'The browser does not tell the game which key that was.'; if (/^Control/.test(code)) return 'Ctrl cannot be used: together with W the browser closes the game.'; if (/^Alt/.test(code)) return 'Alt cannot be used: it opens browser and Windows menus.'; if (/^(Meta|OS|ContextMenu)/.test(code)) return 'That key belongs to Windows or the Mac.';
    if (/^F(1|3|5|6|7|10|11|12)$/.test(code)) return `${code} is a browser shortcut${{ F5: ' (reload the page)', F11: ' (full screen)', F12: ' (developer tools)', F3: ' (search)', F1: ' (help)' }[code] || ''}.`; if (/^(CapsLock|NumLock|ScrollLock|PrintScreen|Pause|Fn|FnLock|Power|Sleep|WakeUp|Eject|Lang\d|Convert|NonConvert|KanaMode)$|^(Media|Audio|Volume|Browser|Launch|Brightness)/.test(code)) return 'That key belongs to the computer, not to the game.'; return '';
  };
  // Saved keys: only what differs from the defaults. Anything that makes no sense (a file from another version, two actions on one key) goes back to the default.
  const load = () => { binds = { ...FIRST }; const s = G.settings.keys, own = s && typeof s === 'object' ? s : {}; for (const a in own) if (a in FIRST && typeof own[a] === 'string' && !I.refuses(own[a]) && own[a] !== 'Escape') binds[a] = own[a]; const used = new Set(); for (const a in binds) { if (used.has(binds[a])) { binds = { ...FIRST }; break; } used.add(binds[a]); } index(); };
  const store = () => { const own = {}; for (const a in binds) if (binds[a] !== FIRST[a]) own[a] = binds[a]; G.settings.keys = own; G.save(); index(); I.letGo(); G.emit('binds'); };
  I.bound = (a) => binds[a]; I.changed = (a) => binds[a] !== FIRST[a]; I.nameOf = (a) => NAME[a]; I.first = (a) => FIRST[a]; I.actionOn = (code) => { for (const a in binds) if (binds[a] === code) return a; return null; };
  // Puts a key on an action. Says what stands in the way: { why } a key nobody can use, { taken } another action has it. swap: that one gets the key this action had.
  I.bind = (a, code, swap) => {
    const why = code === 'Escape' && a !== 'pause' ? 'Esc always opens the pause menu.' : code === 'Escape' ? '' : I.refuses(code); if (why) return { why }; const other = I.actionOn(code); if (other === a) return { ok: true };
    if (other) { if (binds[a] === 'Escape') return { why: `${I.label(code)} is used by "${NAME[other]}", and Esc cannot be given to it. Choose a free key.` }; if (!swap) return { taken: other }; binds[other] = binds[a]; } binds[a] = code; store(); return { ok: true };
  };
  I.resetAll = () => { binds = { ...FIRST }; store(); };
  // The name of a key as it is printed on this keyboard, where the browser can tell.
  let layout = null; if (navigator.keyboard && navigator.keyboard.getLayoutMap) navigator.keyboard.getLayoutMap().then((m) => { layout = m; G.emit('binds'); }, () => {});
  const NAMES = { Space: 'Space', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', Escape: 'Esc', Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Mouse3: 'Mouse back', Mouse4: 'Mouse forward', WheelUp: 'Scroll up', WheelDown: 'Scroll down', ArrowUp: 'Up arrow', ArrowDown: 'Down arrow', ArrowLeft: 'Left arrow', ArrowRight: 'Right arrow', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', IntlBackslash: '<', PageUp: 'Page Up', PageDown: 'Page Down', NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .', NumpadEnter: 'Num Enter' };
  I.label = (code) => { if (NAMES[code] && !/^(Backquote|Minus|Equal|Bracket|Backslash|Semicolon|Quote|Comma|Period|Slash|Intl)/.test(code)) return NAMES[code]; const p = layout && layout.get(code); if (p && p.trim()) return p.toUpperCase(); return NAMES[code] || code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num '); };
  // For everything on the screen that names a key: the player's own one, or the button on a phone.
  const BUTTON = { use: 'Use', melee: 'Knife', slide: 'Slide', prone: 'Prone', jump: 'Jump', reload: 'Reload', frag: 'Frag', flash: 'Flash', fire: 'Fire', aim: 'Aim', leanl: 'Lean left', leanr: 'Lean right', uav: 'UAV', airstrike: 'Strike', gunship: 'Helo', pause: 'Pause' };
  G.key = (a) => (I.touch && I.touch.on && BUTTON[a] ? BUTTON[a] : I.label(binds[a])); G.kbd = (...a) => `<kbd>${a.map(G.key).join(' ').replace(/[&<>]/g, (c) => '&#' + c.charCodeAt(0) + ';')}</kbd>`;
  G.keysIn = (t) => t.replace(/\{(\w+)\}/g, (m, a) => (a in FIRST ? G.key(a) : m)); // 'Press {use} to ...' in tips

  /* ================= from keys to actions ================= */
  const src = new Map(), late = new Set(), ends = new Map(); // key held -> its action, actions let go before the game has seen them, wheel actions and when they end
  const press = (a) => {
    I.keys.add(a); late.delete(a); I.pressed.delete(a); I.pressed.add(a); // in the order they were pressed
    if (a === 'fire') I.fire = true; else if (a === 'aim') I.ads = G.settings.toggleAds ? !I.ads : true; else if (a === 'next') I.wheel++; else if (a === 'prev') I.wheel--; G.emit('key', a);
  };
  const release = (a) => { I.keys.delete(a); if (a === 'fire') I.fire = false; else if (a === 'aim' && !G.settings.toggleAds) I.ads = false; };
  const free = (a) => { for (const v of src.values()) if (v === a) return; if (I.pressed.has(a)) late.add(a); /* pressed and let go within one picture still counts */ else release(a); };
  const down = (code) => { const a = back[code]; if (!a || src.has(code)) return; let on = false; for (const v of src.values()) if (v === a) on = true; src.set(code, a); if (!on) press(a); }, up = (code) => { const a = src.get(code); if (!a) return; src.delete(code); free(a); };
  const roll = (code) => { const a = back[code]; if (!a) return; if (a === 'next' || a === 'prev') { press(a); late.add(a); return; } if (STAYS.has(a)) { const S = G.settings; if (a === 'aim' ? S.toggleAds : a === 'sprint' ? S.toggleSprint : a !== 'board' && S.leanToggle) { press(a); late.add(a); } else if (src.has(code)) up(code); else down(code); return; } if (src.has(code)) { if (a !== 'fire' || ends.get(code) - performance.now() < MOMENT - 70) { I.pressed.delete(a); I.pressed.add(a); } } else down(code); ends.set(code, performance.now() + MOMENT); };
  // Nothing is held any more: after a pause, a click outside the game, a change of keys.
  I.letGo = () => { src.clear(); late.clear(); ends.clear(); I.keys.clear(); I.fire = I.ads = false; if (G.player) G.player.letGo(); };
  const playing = () => G.state === 'play';

  I.init = (el) => {
    I.el = el; const BIT = { Mouse0: 1, Mouse1: 4, Mouse2: 2, Mouse3: 8, Mouse4: 16 };
    addEventListener('keydown', (e) => {
      if (I.asking) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) I.answer(e.code || 'Unidentified'); return; } if (!playing()) { if (G.state === 'pause' && !e.repeat && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && back[e.code] === 'pause') G.emit('key', 'pause'); return; }
      const a = back[e.code]; if (a || !(e.ctrlKey || e.altKey || e.metaKey || /^F\d+$|^Escape$/.test(e.code))) e.preventDefault(); if (e.code === 'Escape') { G.emit('key', 'pause'); return; }
      if (!e.repeat) down(e.code); else if (a && !src.has(e.code)) { src.set(e.code, a); if (a === 'fire') I.fire = true; else if (a === 'aim' && !G.settings.toggleAds) I.ads = true; I.keys.add(a); } // held since before the game went on: it moves you again, but it is no new press
    }, true);
    addEventListener('keyup', (e) => { up(e.code); if (/^Shift/.test(e.code) && !e.shiftKey) { up('ShiftLeft'); up('ShiftRight'); } if (/^(Meta|OS)/.test(e.code)) I.letGo(); /* a Mac forgets to say what else was let go */ }, true);
    addEventListener('blur', I.letGo); document.addEventListener('visibilitychange', () => { if (document.hidden) I.letGo(); });
    addEventListener('mousedown', (e) => {
      const code = 'Mouse' + e.button; if (I.asking) { e.preventDefault(); e.stopImmediatePropagation(); I.eat = Infinity; I.answer(code); return; } if (!playing()) return; if (e.button) e.preventDefault(); if (!I.locked && !I.free) { I.lock(); return; } down(code);
    }, true);
    addEventListener('mouseup', (e) => { if (e.button > 2) e.preventDefault(); /* or the browser goes back a page */ if (I.eat) I.eat = performance.now() + 60;  up('Mouse' + e.button); }, true);
    for (const n of ['click', 'auxclick', 'contextmenu']) addEventListener(n, (e) => { if (performance.now() < I.eat) { e.preventDefault(); e.stopImmediatePropagation(); if (n !== 'contextmenu') I.eat = 0; } else if (n === 'contextmenu' && (playing() || e.target === el)) e.preventDefault(); }, true); // the click that chose a mouse button does nothing else
    addEventListener('mousemove', (e) => { if (!playing()) return; for (const k in BIT) if (src.has(k) && !(e.buttons & BIT[k])) up(k); /* let go outside the window */ if (I.locked || I.free) { if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) { I.dx += e.movementX; I.dy += e.movementY; } I.mx = e.clientX / innerWidth; I.my = e.clientY / innerHeight; } });
    let turned = 0; addEventListener('wheel', (e) => { if (!I.asking && !playing()) return; if (I.asking || e.ctrlKey) e.preventDefault(); if (!e.deltaY) return; const code = e.deltaY > 0 ? 'WheelDown' : 'WheelUp'; if (I.asking) { const t = performance.now(); if (t - turned > 250) I.answer(code); turned = t; return; } roll(code); }, { passive: false, capture: true });
    document.addEventListener('pointerlockchange', () => { const was = I.locked; I.locked = document.pointerLockElement === el; if (I.locked) { I.free = false; I.ever = true; } if (was && !I.locked) { I.letGo(); G.emit('unlock'); } });
    document.addEventListener('pointerlockerror', () => { if (!I.ever) I.free = true; });
  };
  // The menu asks for a key: the next key, mouse button or turn of the wheel goes to fn, or null for Esc.
  I.ask = (fn) => { I.asking = fn; }; I.answer = (code) => { const f = I.asking; I.asking = null; f(code === 'Escape' ? null : code); };
  // Pointer lock can be refused outright (embedded frames): the game then steers from raw mouse movement and
  // screen edges. Browsers also refuse it for about a second after Esc, so once it has worked we simply retry.
  I.lock = (again) => {
    const el = I.el; if (!el.requestPointerLock || (I.touch && I.touch.on)) { I.free = true; return; }
    const refused = (e) => { if (e && e.name === 'NotSupportedError') return ask(); if (!I.ever && again) I.free = true; else if (!again || I.ever) { clearTimeout(I.retry); I.retry = setTimeout(() => { if (!I.locked && !I.free && G.state === 'play') I.lock(true); }, 700); } };
    const ask = (o) => { try { const p = el.requestPointerLock(o); if (p && p.catch) p.catch(refused); } catch (e) { if (o) ask(); else refused(e); } }; ask({ unadjustedMovement: true });
  };
  I.unlock = () => { if (document.pointerLockElement) document.exitPointerLock(); I.letGo(); };
  const dz = (v) => { const a = Math.abs(v); return a < 0.14 ? 0 : Math.sign(v) * (a - 0.14) / 0.86; };
  let prev = [], low = 0;
  I.poll = (dt) => {
    if (ends.size) { const now = performance.now(); for (const [k, t] of ends) if (now > t) { ends.delete(k); up(k); } }
    I.pad = null; const list = navigator.getGamepads ? navigator.getGamepads() : []; for (const p of list) if (p && p.connected && p.mapping === 'standard') { I.pad = p; break; }
    if (I.free && I.mx !== undefined && G.state === 'play') { const e = (v) => (v < 0.04 ? -(0.04 - v) / 0.04 : v > 0.96 ? (v - 0.96) / 0.04 : 0); I.dx += e(I.mx) * 900 * dt; I.dy += e(I.my) * 500 * dt; }
    const r = (I.gp = { mx: 0, my: 0, lx: 0, ly: 0, fire: false, ads: false, sprint: false }); if (!I.pad) return; const p = I.pad, b = p.buttons.map((q) => q.value > 0.4); r.mx = dz(p.axes[0]); r.my = dz(p.axes[1]); r.lx = dz(p.axes[2]); r.ly = dz(p.axes[3]); r.fire = b[7]; r.ads = b[6]; r.sprint = b[10];
    const map = { 0: 'jump', 1: 'slide', 2: 'reload', 3: 'next', 4: 'flash', 5: 'frag', 8: 'board', 9: 'pause', 11: 'melee', 12: 'uav', 13: 'use', 14: 'airstrike', 15: 'gunship' };
    b.forEach((v, i) => { if (v && !prev[i]) { I.padUsed = performance.now(); if (i === 7) I.pressed.add('fire'); if (map[i]) { if (playing()) { src.set('Pad' + i, map[i]); press(map[i]); if (i === 3) late.add('next'); } else if (map[i] === 'pause') G.emit('key', 'pause'); } if (i === 1) low = performance.now(); } else if (!v && prev[i]) { up('Pad' + i); if (i === 1) low = 0; } }); prev = b; if (Math.abs(r.lx) + Math.abs(r.mx) > 0.2) I.padUsed = performance.now();
    if (low && performance.now() - low > 380) { low = 0; if (playing()) { press('prone'); late.add('prone'); } } // the crouch button held down: flat on the ground
  };
  load();
  I.end = () => { I.pressed.clear(); I.dx = I.dy = 0; I.wheel = 0; if (late.size) { for (const a of late) { let held = false; for (const v of src.values()) if (v === a) held = true; if (!held) release(a); } late.clear(); } };
})();

// twin-stick style controls for phones and tablets; feeds the same intents as a gamepad.
(function () {
  const G = globalThis.G, I = G.input, t = (I.touch = { on: false, mx: 0, my: 0, fire: false });
  const BTN = [['fire', 'Fire'], ['ads', 'Aim'], ['jump', 'Jump'], ['crouch', 'Slide'], ['prone', 'Prone'], ['reload', 'Reload'], ['swap', 'Swap'], ['frag', 'Frag'], ['flash', 'Flash'], ['knife', 'Knife'], ['use', 'Use'], ['pause', 'Pause'], ['leanl', 'Lean left'], ['leanr', 'Lean right'], ['uav', 'UAV'], ['airstrike', 'Strike'], ['gunship', 'Helo']];
  const MAP = { jump: 'jump', crouch: 'slide', prone: 'prone', reload: 'reload', frag: 'frag', flash: 'flash', knife: 'melee', use: 'use', uav: 'uav', airstrike: 'airstrike', gunship: 'gunship' }; // button -> action (input.js)
  I.initTouch = () => {
    if (!matchMedia('(pointer: coarse)').matches || matchMedia('(any-pointer: fine)').matches) return; t.on = true; I.free = true; document.body.classList.add('touch'); const root = document.getElementById('touch'); root.innerHTML = '<p id="turn">Turn your phone sideways to play</p><div id="stick"><i></i></div>' + BTN.map(([k, n]) => `<button id="t-${k}" type="button" aria-label="${n}">${n}</button>`).join('');
    const stick = document.getElementById('stick'), nub = stick.firstElementChild; let sid = null, lid = null, cid = null, uid = null, sx = 0, sy = 0, lx = 0, ly = 0;
    const down = (e) => { const b = e.target.closest('button'); if (b) { const k = b.id.slice(2); if (k === 'fire') { t.fire = true; I.fire = true; I.pressed.add('fire'); lid = e.pointerId; lx = e.clientX; ly = e.clientY; } else if (k === 'ads') { I.ads = !I.ads; b.classList.toggle('on', I.ads); } else if (k === 'swap') I.wheel++; else if (k === 'leanl' || k === 'leanr') G.player.leanTap(k === 'leanl' ? -1 : 1); else if (k === 'pause') G.emit('key', 'pause'); else if (k === 'crouch') { cid = e.pointerId; I.pressed.add('slide'); I.keys.add('slide'); } else if (k === 'use') { uid = e.pointerId; I.pressed.add('use'); I.keys.add('use'); } else { I.pressed.add(MAP[k]); I.keys.add(MAP[k]); setTimeout(() => I.keys.delete(MAP[k]), 260); } e.preventDefault(); return; } if (e.clientX < innerWidth * 0.42 && sid === null) { sid = e.pointerId; sx = e.clientX; sy = e.clientY; stick.style.cssText = `left:${sx}px;top:${sy}px;opacity:1`; } else if (lid === null) { lid = e.pointerId; lx = e.clientX; ly = e.clientY; } e.preventDefault(); };
    const move = (e) => { if (e.pointerId === sid) { let x = (e.clientX - sx) / 52, y = (e.clientY - sy) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } t.mx = x; t.my = y; nub.style.transform = `translate(${x * 34}px,${y * 34}px)`; } else if (e.pointerId === lid) { I.dx += (e.clientX - lx) * 2.3; I.dy += (e.clientY - ly) * 2.1; lx = e.clientX; ly = e.clientY; } };
    const up = (e) => { if (e.pointerId === cid) { cid = null; I.keys.delete('slide'); } if (e.pointerId === uid) { uid = null; I.keys.delete('use'); } if (e.pointerId === sid) { sid = null; t.mx = t.my = 0; nub.style.transform = ''; stick.style.opacity = 0.35; } if (e.pointerId === lid) { lid = null; if (t.fire) { t.fire = I.fire = false; } } };
    root.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); root.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  };
  const poll = I.poll; I.poll = (dt) => { const mx = I.mx; if (t.on) I.mx = undefined; poll(dt); if (t.on) { I.mx = mx; const g = I.gp; g.mx = t.mx; g.my = t.my; g.sprint = t.my < -0.92; I.pad = I.pad || 'touch'; const a = document.getElementById('t-ads'); if (a) a.classList.toggle('on', I.ads); const P = G.player; for (const [k, d] of [['l', -1], ['r', 1]]) document.getElementById('t-lean' + k).classList.toggle('on', !!P && P.leanKey === d); if (P && P.streakReady) for (const k in P.streakReady) document.getElementById('t-' + k).hidden = !P.streakReady[k]; } };
})();
