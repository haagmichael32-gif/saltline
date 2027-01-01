// rooms.js - connections, room codes, the lobby, host hand-over and reconnecting. Matches themselves live in arena.js.
'use strict';
const crypto = require('crypto'), { WebSocketServer } = require('./ws.bundle.js'), { forMode, G } = require('./arena.js');
const N = G.NET, OPEN = 1, MAX_ROOMS = 300, QUIET = 3000, SHOW_RESULT = 8000;
const rooms = new Map(), now = () => performance.now();

const newCode = () => { for (;;) { let c = ''; for (let i = 0; i < N.CODE; i++) c += N.ALPHABET[crypto.randomInt(N.ALPHABET.length)]; if (!rooms.has(c)) return c; } };
const tell = (sock, obj) => { if (sock && sock.readyState === OPEN) sock.send(JSON.stringify(obj)); };
const refuse = (sock, code, msg) => tell(sock, { t: 'err', code, msg });

class Room {
  constructor() { this.code = newCode(); this.players = new Map(); this.host = 0; this.mode = 'tdm'; this.bots = 'regular'; this.state = 'lobby'; this.arena = null; this.nextId = 1; this.endAt = 0; this.dirty = false; this.votes = new Set(); /* who wants a rematch (1v1) */ rooms.set(this.code, this); }
  get max() { return N.MODES[this.mode].max; }
  send(id, obj) { const p = this.players.get(id); if (p) tell(p.sock, obj); }
  all(obj, except) { const s = JSON.stringify(obj); for (const p of this.players.values()) if (p.id !== except && p.sock && p.sock.readyState === OPEN) p.sock.send(s); }
  raw(id, text) { const p = this.players.get(id); if (p && p.sock && p.sock.readyState === OPEN && p.sock.bufferedAmount < 65536) p.sock.send(text); } // skip snapshots for a connection that cannot keep up
  news() { this.dirty = false; this.all({ t: 'room', code: this.code, state: this.state, mode: this.mode, host: this.host, max: this.max, bots: this.bots, again: this.votes.size ? [...this.votes] : undefined, players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, away: p.away, ping: p.ping })) }); }

  join(sock, name, primary) {
    const id = this.nextId++; let base = N.cleanName(name) || 'Player', nm = base, k = 2; const taken = new Set([...this.players.values()].map((p) => p.name.toLowerCase())); while (taken.has(nm.toLowerCase())) nm = base.slice(0, 11) + ' ' + k++;
    const p = { id, name: nm, primary: G.PRIMARIES.includes(primary) ? primary : 'ar', token: crypto.randomBytes(16).toString('hex'), sock, seen: now(), away: false, goneAt: 0, ping: 0 };
    this.all({ t: 'note', k: 'join', name: nm }); this.players.set(id, p); if (!this.host) this.host = id; this.attach(p, sock); this.news(); if (this.state === 'play') { this.arena.add(id, p.name, p.primary, true); if (this.state === 'play') tell(sock, this.arena.hello(id)); } return p;
  }
  attach(p, sock) { sock.room = this; sock.player = p; p.sock = sock; p.seen = now(); p.away = false; p.goneAt = 0; tell(sock, { t: 'joined', id: p.id, token: p.token, code: this.code }); }
  resume(sock, token) {
    const p = [...this.players.values()].find((q) => q.token === token); if (!p) return false; const old = p.sock; p.sock = null; if (old && old !== sock) { old.player = null; old.terminate(); }
    this.attach(p, sock); if (this.arena) this.arena.setAway(p.id, false); this.all({ t: 'note', k: 'back', name: p.name, id: p.id }, p.id); this.news(); if (this.state === 'play' && this.arena.actors.has(p.id)) tell(sock, this.arena.hello(p.id)); return true;
  }
  setAway(p) { if (p.away) return; p.away = true; p.goneAt = p.goneAt || now(); if (this.arena) this.arena.setAway(p.id, true); this.all({ t: 'note', k: 'lost', name: p.name, id: p.id }, p.id); this.dirty = true; }
  remove(p, why) {
    if (!this.players.delete(p.id)) return; this.votes.clear(); if (p.sock) { p.sock.player = null; p.sock.room = null; } if (this.arena && this.state === 'play') this.arena.remove(p.id); if (!this.players.size) { rooms.delete(this.code); return; }
    let host = null; if (this.host === p.id) { host = [...this.players.values()].find((q) => !q.away) || this.players.values().next().value; this.host = host.id; }
    this.all({ t: 'note', k: why, name: p.name, host: host ? host.name : undefined, hostId: host ? host.id : undefined }); this.news();
  }

  /* ---------- lobby ---------- */
  setMode(p, id) {
    const m = N.MODES[id]; if (p.id !== this.host) return refuse(p.sock, 'host', 'Only the host can pick the mode.'); if (this.state === 'play' || typeof id !== 'string' || !m || !Object.hasOwn(N.MODES, id)) return;
    if (this.players.size > m.max) { refuse(p.sock, 'toomany', `${m.name} takes at most ${m.max} players and ${this.players.size} are in this room, so the mode was not changed. ${this.players.size - m.max === 1 ? 'One player has' : this.players.size - m.max + ' players have'} to leave first.`); return this.news(); } this.mode = id; this.votes.clear(); this.news();
  }
  setBots(p, id) { if (p.id !== this.host) return refuse(p.sock, 'host', 'Only the host can change the bots.'); if (this.state === 'play' || !N.BOTS.includes(id)) return; this.bots = id; this.news(); }
  start(p) {
    const m = N.MODES[this.mode]; if (p.id !== this.host) return refuse(p.sock, 'host', 'Only the host can start the match.'); if (this.state !== 'lobby') return refuse(p.sock, 'busy', 'The last match is still finishing. Try again in a few seconds.');
    const list = [...this.players.values()].filter((q) => !q.away); if (list.length < m.min && this.bots === 'off') return refuse(p.sock, 'few', `${m.name} needs at least ${m.min} players, or bots.`); this.begin(list);
  }
  // A rematch starts as soon as everybody in the room has asked for one.
  again(p) {
    if (this.state === 'play' || !N.MODES[this.mode].duel) return; this.votes.add(p.id); const list = [...this.players.values()].filter((q) => !q.away); if (list.length < N.MODES[this.mode].min && this.bots === 'off') this.votes.clear(); else if (list.every((q) => this.votes.has(q.id))) return this.begin(list); this.news();
  }
  begin(list) {
    this.votes.clear(); this.state = 'play'; this.news(); const { Arena } = forMode(this.mode), arena = (this.arena = new Arena(this, this.mode, this.bots)), order = list.map((q) => [Math.random(), q]).sort((a, b) => a[0] - b[0]);
    for (const [, q] of order) arena.add(q.id, q.name, q.primary, false); for (const q of this.players.values()) if (!arena.actors.has(q.id)) { arena.add(q.id, q.name, q.primary, true); arena.setAway(q.id, true); } arena.fill(); for (const q of this.players.values()) this.send(q.id, arena.hello(q.id));
  }
  matchOver() { this.state = 'end'; this.endAt = now() + SHOW_RESULT; this.dirty = true; }

  message(p, m) {
    if (m.t === 'ping') { p.ping = Math.max(0, Math.min(9999, Math.round(Number(m.rtt) || 0))); return tell(p.sock, { t: 'pong', c: m.c, s: Math.round(now()) }); }
    if (m.t === 'mode') return this.setMode(p, m.id); if (m.t === 'bots') return this.setBots(p, m.id); if (m.t === 'start') return this.start(p); if (m.t === 'again') return this.again(p); if (m.t === 'leave') return this.remove(p, 'left');
    if (m.t === 'gun' && G.PRIMARIES.includes(m.id)) p.primary = m.id; if (this.arena && this.state === 'play') this.arena.message(p.id, m);
  }

  tick(t) {
    for (const p of [...this.players.values()]) {
      const quiet = t - p.seen; if (!p.away && quiet > QUIET) { p.goneAt = p.seen; this.setAway(p); } // no word for a while: the link may have dropped without closing
      if (p.away && p.sock && quiet < 1000) { p.away = false; p.goneAt = 0; if (this.arena) this.arena.setAway(p.id, false); this.all({ t: 'note', k: 'back', name: p.name, id: p.id }, p.id); this.dirty = true; } if (p.away && t - p.goneAt > N.GRACE) { const s = p.sock; this.remove(p, 'timeout'); if (s) { refuse(s, 'gone', 'You were disconnected for more than 10 seconds, so the room let you go.'); s.close(4000, 'timeout'); } }
    }
    if (!this.players.size) return; if (this.state === 'play') this.arena.tick(t); else if (this.state === 'end' && t > this.endAt) { this.state = 'lobby'; this.arena = null; this.dirty = true; } if (this.dirty) this.news();
  }
}

/* ---------- first message on a new connection: create, join or resume ---------- */
const enter = (sock, m) => {
  if (m.v !== N.VERSION) return refuse(sock, 'version', 'This page and the server are different versions. Reload the page and try again.');
  if (m.t === 'create') { if (rooms.size >= MAX_ROOMS) return refuse(sock, 'busy', 'The server is full of rooms right now. Try again later.'); new Room().join(sock, m.name, m.gun); return; }
  const code = N.cleanCode(m.code), room = rooms.get(code);
  if (m.t === 'resume') { if (!room || !room.resume(sock, m.token)) refuse(sock, 'gone', room ? 'You were disconnected for more than 10 seconds, so the room let you go.' : 'That room has closed.'); return; }
  if (m.t !== 'join') return;
  if (code.length !== N.CODE) return refuse(sock, 'code', `A room code has ${N.CODE} letters and numbers. Check it and try again.`); if (!room) return refuse(sock, 'none', `There is no room with the code ${code}. Check it with the host, or create a room.`);
  if (room.players.size >= room.max) return refuse(sock, 'full', `Room ${code} is full: ${room.players.size} of ${room.max} places are taken.`); room.join(sock, m.name, m.gun);
};

module.exports = (server) => {
  const wss = new WebSocketServer({ server, maxPayload: 8192, perMessageDeflate: false });
  wss.on('error', () => {}); // port errors are handled by the web server
  wss.on('connection', (sock) => {
    sock.player = sock.room = null; sock.allow = 300; sock.allowAt = sock.born = now(); const alive = () => { if (sock.player) sock.player.seen = now(); }; sock.on('pong', alive); sock.on('error', () => {});
    sock.on('message', (data, binary) => {
      const t = now(); sock.allow = Math.min(300, sock.allow + ((t - sock.allowAt) / 1000) * 150); sock.allowAt = t; if (binary || --sock.allow < 0) return sock.close(1008, 'too many messages'); let m; try { m = JSON.parse(data); } catch (e) { return; } if (!m || typeof m !== 'object') return; alive();
      try { if (sock.player) sock.room.message(sock.player, m); else enter(sock, m); } catch (e) { console.error('message failed:', e); }
    });
    sock.on('close', () => { const p = sock.player; if (p && p.sock === sock) { p.sock = null; p.goneAt = now(); sock.room.setAway(p); } });
  });
  const step = setInterval(() => { const t = now(); for (const room of [...rooms.values()]) { try { room.tick(t); } catch (e) { console.error('room ' + room.code + ' failed:', e); room.state = 'lobby'; room.arena = null; room.dirty = true; } } }, N.TICK);
  const beat = setInterval(() => { const t = now(); for (const s of wss.clients) { if (!s.player && t - s.born > 30000) s.terminate(); else if (s.readyState === OPEN) s.ping(); } }, 1000); // browsers answer these even in a background tab
  return { rooms, wss, stop() { clearInterval(step); clearInterval(beat); for (const s of wss.clients) { tell(s, { t: 'err', code: 'gone', msg: 'The server is restarting. Create a new room in a minute.' }); s.close(1012); } } };
};
