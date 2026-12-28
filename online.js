// online.js - the Online tab: create a room, join one with a code, and the lobby.
(function () {
  const G = globalThis.G, N = G.net, R = G.NET, U = (G.online = {}), $ = (id) => document.getElementById(id), esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  let draft = '', copied = '';
  const invited = () => { try { return R.cleanCode(new URLSearchParams(location.search).get('room')).slice(0, R.CODE); } catch (e) { return ''; } };
  // Which tab the menu opens on: an invite link goes straight to the join form.
  U.start = () => { draft = invited(); return draft ? 'online' : undefined; };
  const link = () => N.address().replace(/^ws/, 'http') + '/?room=' + N.room.code;

  const door = () => {
    const busy = N.phase === 'connecting', off = busy ? ' disabled' : '';
    return `<div class="sets"><label for="s-name"><span>Your name</span><input id="s-name" maxlength="14" value="${esc(G.settings.name === 'You' ? '' : G.settings.name)}" placeholder="Player" autocomplete="off" spellcheck="false"></label></div>
      <button type="button" class="cta wide" data-net="create"${off}>Create room</button>
      <form class="joinrow" id="o-join"><label for="o-code">Have a code?</label><input id="o-code" maxlength="${R.CODE * 3}" value="${esc(draft)}" placeholder="${'·'.repeat(R.CODE)}" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="o-msg"${off}><button type="submit" data-net="join"${off}>Join room</button></form>
      <p id="o-msg" role="alert"${N.error ? ' class="bad"' : ''}>${esc(N.error) || esc(N.info) || (busy ? 'Connecting' : '')}</p>${busy ? '<button type="button" class="plain" data-net="cancel">Cancel</button>' : ''}
      <details class="srv"${G.settings.server || /^file/.test(location.protocol) ? ' open' : ''}><summary>Game server address</summary><input id="o-server" value="${esc(G.settings.server || '')}" placeholder="${/^http/.test(location.protocol) ? esc(location.host) + ' (this page)' : 'my-game.example.com'}" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="Game server address"${off}><p class="note">Leave this empty to use the server this page came from.</p></details>`;
  };
  const lobby = () => {
    const r = N.room, m = R.MODES[r.mode], host = r.host === N.me, boss = r.players.find((p) => p.id === r.host), rows = []; for (let i = 0; i < r.max; i++) { const p = r.players[i]; rows.push(p ? `<li class="${p.id === N.me ? 'me' : ''}${p.away ? ' away' : ''}"><b>${esc(p.name)}</b><span>${[p.id === N.me ? 'You' : '', p.id === r.host ? 'Host' : '', p.away ? 'Reconnecting' : ''].filter(Boolean).join(', ')}</span></li>` : `<li class="open">${r.bots === 'off' ? 'Open slot' : 'Open, bot plays'}</li>`); }
    const bots = { off: 'Off', recruit: 'Recruit', regular: 'Regular', hardened: 'Hardened', veteran: 'Veteran' }, few = r.bots === 'off' && r.players.filter((p) => !p.away).length < m.min;
    return `<div class="roomhead"><div><span>Room code</span><b id="o-room">${esc(r.code)}</b></div><button type="button" data-net="code">${copied === 'code' ? 'Copied' : 'Copy code'}</button><button type="button" data-net="link">${copied === 'link' ? 'Copied' : 'Copy invite link'}</button></div>
      ${host ? `<div class="seg two" role="radiogroup" aria-label="Mode">${Object.values(R.MODES).map((q) => `<button type="button" role="radio" aria-checked="${q.id === r.mode}" data-net="mode" data-id="${q.id}">${q.name}</button>`).join('')}</div>` : `<h2 class="modename">${m.name}</h2>`}<p class="blurb">${m.blurb}</p>
      ${host ? `<h3 class="count">Bots in open slots</h3><div class="seg bots" role="radiogroup" aria-label="Bots in open slots">${R.BOTS.map((q) => `<button type="button" role="radio" aria-checked="${q === r.bots}" data-net="bots" data-id="${q}">${bots[q]}</button>`).join('')}</div>` : `<p class="blurb">Bots in open slots: ${bots[r.bots]}</p>`}
      ${r.state === 'end' ? '<p class="wait">The last match is finishing</p>' : host ? `<button type="button" class="cta wide" data-net="start"${few ? ' disabled' : ''}>Start match</button>${few ? `<p class="note">${m.name} needs at least ${m.min} players, or bots.</p>` : ''}` : `<p class="wait">Waiting for ${esc(boss ? boss.name : 'the host')} to start</p>`}
      <p id="o-msg" role="alert"${N.error ? ' class="bad"' : ''}>${N.error ? esc(N.error) : N.info}</p>
      <h3 class="count">${r.players.length} of ${r.max} players</h3><ol class="slots">${rows.join('')}</ol><button type="button" class="plain" data-net="leave">Leave room</button>`;
  };
  U.panel = () => (N.room ? lobby() : door());

  const copy = (text, what) => {
    const done = () => { copied = what; G.menu.refresh(); setTimeout(() => { copied = ''; G.menu.refresh(); }, 1800); };
    const old = () => { const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); try { if (document.execCommand('copy')) done(); } catch (e) { /* the code is on screen anyway */ } t.remove(); };
    if (navigator.clipboard && isSecureContext) navigator.clipboard.writeText(text).then(done, old); else old(); // plain http addresses have no clipboard API
  };
  const join = () => { const c = R.cleanCode(draft); if (c.length !== R.CODE) { N.error = c ? `A room code has ${R.CODE} letters and numbers. You typed ${c.length}.` : 'Type the room code first.'; G.menu.refresh(); const e = $('o-code'); if (e) e.focus(); return; } N.enter({ t: 'join', code: c }); };
  U.click = (b, d) => { // buttons marked data-net
    const k = d.net; if (k === 'create') N.enter({ t: 'create' }); else if (k === 'join') return; else if (k === 'cancel') N.cancel(); else if (k === 'mode') N.setMode(d.id); else if (k === 'bots') N.setBots(d.id); else if (k === 'start') N.start(); else if (k === 'leave') { N.leave(); G.menu.refresh(); } else if (k === 'code') copy(N.room.code, k); else if (k === 'link') copy(link(), k);
  };
  document.addEventListener('submit', (e) => { if (e.target.id !== 'o-join') return; e.preventDefault(); draft = $('o-code').value; join(); });
  document.addEventListener('input', (e) => { const t = e.target; if (t.id === 'o-code') { const c = R.cleanCode(t.value).slice(0, R.CODE); if (c !== t.value) t.value = c; draft = c; } else if (t.id === 'o-server') { G.settings.server = t.value.trim(); G.save(); } });
  G.on('room', () => { draft = N.room.code; });
})();
