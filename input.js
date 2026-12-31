// input.js - keyboard, mouse (pointer lock with a no-lock fallback) and gamepad.
(function () {
  const G = globalThis.G, I = (G.input = { keys: new Set(), pressed: new Set(), dx: 0, dy: 0, fire: false, ads: false, wheel: 0, locked: false, free: false, pad: null, padUsed: 0 });
  const GAME = new Set(['Space', 'Tab', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyF', 'KeyG', 'KeyQ', 'KeyE', 'KeyV', 'KeyC', 'KeyZ', 'KeyX', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft']);
  I.init = (el) => {
    I.el = el;
    addEventListener('keydown', (e) => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && G.state !== 'play') return; if (G.state === 'play' && GAME.has(e.code)) e.preventDefault(); if (!e.repeat) { I.keys.add(e.code); I.pressed.delete(e.code); I.pressed.add(e.code); /* in the order they were pressed */ G.emit('key', e.code, e); } });
    addEventListener('keyup', (e) => { I.keys.delete(e.code); });
    addEventListener('blur', () => { I.keys.clear(); I.fire = I.ads = false; });
    addEventListener('mousedown', (e) => { if (G.state !== 'play') return; if (!I.locked && !I.free) { I.lock(); return; } if (e.button === 0) { I.fire = true; I.pressed.add('Fire'); } if (e.button === 2) { I.ads = G.settings.toggleAds ? !I.ads : true; I.pressed.add('Ads'); } if (e.button === 1) { I.pressed.add('KeyV'); e.preventDefault(); } });
    addEventListener('mouseup', (e) => { if (e.button === 0) I.fire = false; if (e.button === 2 && !G.settings.toggleAds) I.ads = false; });
    addEventListener('contextmenu', (e) => { if (G.state === 'play' || e.target === el) e.preventDefault(); });
    addEventListener('mousemove', (e) => { if (G.state !== 'play') return; if (I.locked || I.free) { if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) { I.dx += e.movementX; I.dy += e.movementY; } I.mx = e.clientX / innerWidth; I.my = e.clientY / innerHeight; } });
    addEventListener('wheel', (e) => { if (G.state === 'play') I.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { const was = I.locked; I.locked = document.pointerLockElement === el; if (I.locked) { I.free = false; I.ever = true; } if (was && !I.locked) { I.fire = I.ads = false; G.emit('unlock'); } });
    document.addEventListener('pointerlockerror', () => { if (!I.ever) I.free = true; });
  };
  // Pointer lock can be refused outright (embedded frames): the game then steers from raw mouse movement and
  // screen edges. Browsers also refuse it for about a second after Esc, so once it has worked we simply retry.
  I.lock = (again) => {
    const el = I.el; if (!el.requestPointerLock || (I.touch && I.touch.on)) { I.free = true; return; }
    const refused = (e) => { if (e && e.name === 'NotSupportedError') return ask(); if (!I.ever && again) I.free = true; else if (!again || I.ever) { clearTimeout(I.retry); I.retry = setTimeout(() => { if (!I.locked && !I.free && G.state === 'play') I.lock(true); }, 700); } };
    const ask = (o) => { try { const p = el.requestPointerLock(o); if (p && p.catch) p.catch(refused); } catch (e) { if (o) ask(); else refused(e); } }; ask({ unadjustedMovement: true });
  };
  I.unlock = () => { if (document.pointerLockElement) document.exitPointerLock(); I.fire = I.ads = false; };
  const dz = (v) => { const a = Math.abs(v); return a < 0.14 ? 0 : Math.sign(v) * (a - 0.14) / 0.86; };
  let prev = [];
  I.poll = (dt) => {
    I.pad = null; const list = navigator.getGamepads ? navigator.getGamepads() : []; for (const p of list) if (p && p.connected && p.mapping === 'standard') { I.pad = p; break; }
    if (I.free && I.mx !== undefined && G.state === 'play') { const e = (v) => (v < 0.04 ? -(0.04 - v) / 0.04 : v > 0.96 ? (v - 0.96) / 0.04 : 0); I.dx += e(I.mx) * 900 * dt; I.dy += e(I.my) * 500 * dt; }
    const r = (I.gp = { mx: 0, my: 0, lx: 0, ly: 0, fire: false, ads: false, sprint: false }); if (!I.pad) return; const p = I.pad, b = p.buttons.map((q) => q.value > 0.4); r.mx = dz(p.axes[0]); r.my = dz(p.axes[1]); r.lx = dz(p.axes[2]); r.ly = dz(p.axes[3]); r.fire = b[7]; r.ads = b[6]; r.sprint = b[10];
    const map = { 0: 'Space', 1: 'KeyC', 2: 'KeyR', 3: 'Wheel', 4: 'KeyQ', 5: 'KeyG', 8: 'Tab', 9: 'KeyP', 11: 'KeyV', 12: 'Digit3', 14: 'Digit4', 15: 'Digit5', 13: 'KeyF' }; b.forEach((v, i) => { if (v && !prev[i]) { I.padUsed = performance.now(); if (i === 7) I.pressed.add('Fire'); if (map[i]) { if (map[i] === 'Wheel') I.wheel++; else { I.pressed.add(map[i]); I.keys.add(map[i]); G.emit('key', map[i]); } } } else if (!v && prev[i] && map[i]) I.keys.delete(map[i]); }); prev = b; if (Math.abs(r.lx) + Math.abs(r.mx) > 0.2) I.padUsed = performance.now();
  };
  I.end = () => { I.pressed.clear(); I.dx = I.dy = 0; I.wheel = 0; };
})();
