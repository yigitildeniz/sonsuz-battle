// Oyun sunucusu: dist/ klasörünü ve /ws WebSocket ucunu tek portta sunar.
// Ortam: PORT (8787), SB_DEBUG=1 (çark sıfırlama), SB_DATA (veri dosyası)
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Lobby } from './lobby.js';
import { Store } from './store.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(ROOT, 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

export function startServer({ port = 8787, dataFile = join(ROOT, 'server/data/db.json'), debug = false, now } = {}) {
  const store = new Store(dataFile), lobby = new Lobby(store, { debug, now });

  const http = createServer((req, res) => {
    let path;
    try { path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); } catch { res.writeHead(400).end(); return; }
    if (path === `${sep}` || path === `${sep}index.html`) {
      if (!existsSync(join(DIST, 'index.html'))) { res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' }).end('Önce "npm run build" çalıştır.'); return; }
      const html = readFileSync(join(DIST, 'index.html'), 'utf8').replace('<head>', '<head><script>window.SONSUZ_CONFIG={wsUrl:"same-origin"}</script>');
      res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-cache' }).end(req.method === 'HEAD' ? undefined : html);
      return;
    }
    const file = join(DIST, path);
    if (!file.startsWith(DIST + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': path.includes('assets') ? 'public, max-age=31536000, immutable' : 'no-cache' });
    createReadStream(file).pipe(res);
  });

  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 4096 });
  wss.on('connection', (ws) => {
    let budget = 240, alive = true;
    const refill = setInterval(() => {
      budget = Math.min(240, budget + 120); // saniyede 120 mesaj, patlama payıyla
    }, 1000);
    const beat = setInterval(() => { if (!alive) { ws.terminate(); return; } alive = false; ws.ping(); }, 10000);
    const conn = lobby.connection(
      // Yavaş istemcide anlık görüntü biriktirme; bir sonraki zaten günceldir.
      (o) => { if (ws.readyState === 1 && !(o.t === 's' && !o.e.length && ws.bufferedAmount > 65536)) ws.send(JSON.stringify(o)); },
      () => ws.close(4001, 'başka oturum'),
    );
    ws.on('pong', () => { alive = true; });
    ws.on('message', (raw) => {
      if (--budget < 0) { ws.close(1008, 'çok fazla mesaj'); return; }
      let m;
      try { m = JSON.parse(raw); } catch { return; }
      conn.message(m);
    });
    ws.on('error', () => {});
    ws.on('close', () => { clearInterval(refill); clearInterval(beat); conn.close(); });
  });

  return new Promise((ok, fail) => {
    http.once('error', fail);
    http.listen(port, () => ok({
      port: http.address().port, lobby, store,
      close: () => new Promise((done) => { lobby.stop(); store.flush(); for (const c of wss.clients) c.terminate(); wss.close(); http.close(done); }),
    }));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await startServer({ port: Number(process.env.PORT) || 8787, debug: process.env.SB_DEBUG === '1', ...(process.env.SB_DATA && { dataFile: process.env.SB_DATA }) });
  console.log(`Sonsuz Battle sunucusu: http://localhost:${s.port}`);
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { await s.close(); process.exit(0); });
}
