// Chạy cả trang lẫn máy chủ đọc acc trên máy này: npm start → http://127.0.0.1:4700
// Chỉ nghe trên 127.0.0.1; chỉ trang này gọi được /api nên không cần khoá.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from '../supabase/functions/checkskin/core.js';

const PORT = 4700, ROOT = fileURLToPath(new URL('../docs', import.meta.url));
const HOSTS = [`127.0.0.1:${PORT}`, `localhost:${PORT}`];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

createServer(async (req, res) => {
  const reply = (status, type, body) => { res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(body); };
  try {
    if (!HOSTS.includes(req.headers.host)) return reply(403, 'text/plain', 'Forbidden');
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path === '/api') {
      let body = '';
      for await (const c of req) { body += c; if (body.length > 20000) return reply(413, 'application/json', '{"error":"Dữ liệu quá lớn."}'); }
      const r = await handle(new Request('http://local/api', { method: req.method, headers: { origin: req.headers.origin || '', 'x-shop-key': 'local' }, body: req.method === 'POST' ? body : undefined }),
        { SHOP_KEY: 'local', ALLOWED_ORIGINS: HOSTS.map((h) => `http://${h}`).join(',') });
      return reply(r.status, 'application/json; charset=utf-8', await r.text());
    }
    const file = normalize(join(ROOT, path === '/' ? 'index.html' : path));
    if (!file.startsWith(ROOT + sep)) return reply(403, 'text/plain', 'Forbidden');
    reply(200, TYPES[extname(file)] || 'application/octet-stream', await readFile(file));
  } catch { reply(404, 'text/plain', 'Not found'); }
}).listen(PORT, '127.0.0.1', () => console.log(`Mở http://127.0.0.1:${PORT}`));
