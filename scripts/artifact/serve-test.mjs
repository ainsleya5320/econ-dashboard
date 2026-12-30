// Serves the built site the way an artifact is served: under a nested path, with a content
// security policy that blocks other hosts, and with nothing at /api.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
const DIR = process.argv[2] || 'C:/tmp/econ-artifact/site', PORT = 5195, PREFIX = '/artifact/v1/'
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' }
const CSP = "default-src 'none'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com; font-src https://fonts.gstatic.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com data:; img-src 'self' data: blob:; media-src data: blob:; connect-src 'self'; worker-src 'self' blob:"
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x')
  if (!u.pathname.startsWith(PREFIX)) { res.statusCode = 404; res.end('nothing here'); return }
  const rel = decodeURIComponent(u.pathname.slice(PREFIX.length)) || 'index.html'
  const p = path.join(DIR, rel)
  if (!p.startsWith(path.resolve(DIR)) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.statusCode = 404; res.end('not found'); return }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream', 'content-security-policy': CSP, 'cache-control': 'no-store' })
  fs.createReadStream(p).pipe(res)
}).listen(PORT, '127.0.0.1', () => console.log('test server on', PORT))
