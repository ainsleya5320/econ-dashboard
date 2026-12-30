// Recording proxy: forwards everything to the running dashboard and notes which page asked for which data URL.
import http from 'node:http'
import fs from 'node:fs'
const TARGET = { host: '127.0.0.1', port: 5180 }, PORT = 5190, LOG = 'C:/tmp/econ-artifact/rec/requests.jsonl'
http.createServer((req, res) => {
  const url = req.url || '/'
  if (req.method === 'GET' && /^\/(api|cboe-api)\//.test(url)) {
    let ref = ''
    try { const r = new URL(req.headers.referer || ''); ref = r.pathname + r.search } catch {}
    // keys ride on some request URLs; the log keeps the request's shape, never the key
    const safe = url.replace(/([?&](?:api_?key|token|key)=)[^&]*/gi, '$1x')
    fs.mkdirSync(LOG.slice(0, LOG.lastIndexOf('/')), { recursive: true })
    fs.appendFileSync(LOG, JSON.stringify({ ref, url: safe }) + '\n')
  }
  const up = http.request({ ...TARGET, path: url, method: req.method, headers: { ...req.headers, host: 'localhost:5180' } }, r => { res.writeHead(r.statusCode || 502, r.headers); r.pipe(res) })
  up.on('error', e => { res.statusCode = 502; res.end(String(e.message)) })
  req.pipe(up)
}).listen(PORT, '127.0.0.1', () => console.log('recording on', PORT))
