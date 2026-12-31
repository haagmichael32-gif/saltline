// server.js - serves the game and hosts online rooms, on one port. Usage: node server.js [port]
// Nothing to install: the WebSocket library is included as ws.bundle.js. Hosting services set PORT themselves.
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), os = require('os');
const root = __dirname, start = Number(process.argv[2] || process.env.PORT || 8080);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.md': 'text/plain; charset=utf-8', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary', '.webp': 'image/webp' };
const packed = new Map(); // compressed copies, so the game downloads quickly over the internet
const pack = (file, stamp, data) => { const old = packed.get(file); if (old && old.stamp === stamp) return old.data; const z = zlib.gzipSync(data); packed.set(file, { stamp, data: z }); return z; };
const server = http.createServer((req, res) => {
  let name; try { name = decodeURIComponent(req.url.split('?')[0]); } catch (e) { res.writeHead(400); return res.end('Bad request'); }
  if (name === '/health') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
  const file = path.join(root, path.basename(name === '/' ? 'index.html' : name)), type = types[path.extname(file)];
  if (!type) { res.writeHead(404); return res.end('Not found'); }
  fs.stat(file, (err, st) => {
    if (err) { res.writeHead(404); return res.end('Not found'); } const tag = '"' + st.size.toString(36) + '-' + Math.round(st.mtimeMs).toString(36) + '"', head = { 'Content-Type': type, 'Cache-Control': 'no-cache', ETag: tag, Vary: 'Accept-Encoding' };
    if (req.headers['if-none-match'] === tag) { res.writeHead(304, head); return res.end(); }
    fs.readFile(file, (err2, data) => { if (err2) { res.writeHead(404); return res.end('Not found'); } if (type !== 'audio/mpeg' && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { head['Content-Encoding'] = 'gzip'; data = pack(file, tag, data); } head['Content-Length'] = data.length; res.writeHead(200, head); res.end(data); });
  });
});
const online = require('./rooms.js')(server);
let port = start;
server.on('error', (e) => { if (e.code === 'EADDRINUSE' && port < start + 20 && !process.env.PORT) server.listen(++port); else { console.error(e.message); process.exit(1); } });
server.on('listening', () => {
  const p = server.address().port; console.log('Saltline is running: http://localhost:' + p);
  if (!process.env.PORT) for (const list of Object.values(os.networkInterfaces())) for (const a of list) if (a.family === 'IPv4' && !a.internal) console.log('Other computers on the same Wi-Fi: http://' + a.address + ':' + p);
});
server.listen(port);
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { online.stop(); server.close(); setTimeout(() => process.exit(0), 300); });
