#!/usr/bin/env node
// ============================================================================
// ARTIFACT BUILD: the dashboard as a frozen, self-contained page.
//
// A claude.ai artifact is static files and cannot call other hosts, so this
// asks the running dev server for every answer the pages request, packs those
// answers into data/*.json beside the page, builds the client, and inlines a
// small layer (shim.js) that serves the app's /api requests from the packs.
// No source file of the app changes.
//
//   node scripts/artifact/build.mjs            (dev server must be running)
//   ARTIFACT_OUT=...   where the site is written   (default C:/tmp/econ-artifact/site)
//   ARTIFACT_ORIGIN=…  the running dashboard       (default http://localhost:5180)
//   ARTIFACT_REC=…     requests.jsonl from a recording crawl: {ref,url} per line.
//                      Optional. It only decides which answers share a file, so a
//                      view loads the files it needs and little else.
//   ARTIFACT_INCLUDE=personal,licensed   put back what is left out by default
//   --data-only / --site-only            run one half
//
// Left out by default: anything that names the watchlist or holdings, feeds
// kept for personal use under their terms, and everything that writes or needs
// a live model. Keys never reach the output: the client is built with a
// placeholder FRED key and no FMP key, and the output is scanned for every
// value in .env before the script reports success.
// ============================================================================
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { keyOf, looseOf } from './key.js'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(HERE, '..', '..')
const OUT = path.resolve(process.env.ARTIFACT_OUT || 'C:/tmp/econ-artifact/site')
const ORIGIN = process.env.ARTIFACT_ORIGIN || 'http://localhost:5180'
const REC_DEFAULT = 'C:/tmp/econ-artifact/rec/requests.jsonl'
const REC = process.env.ARTIFACT_REC || (fs.existsSync(REC_DEFAULT) ? REC_DEFAULT : '')
const INCLUDE = new Set((process.env.ARTIFACT_INCLUDE || '').split(',').map(s => s.trim()).filter(Boolean))
const ARGS = new Set(process.argv.slice(2))
const PACK_MAX = 1_200_000, SMALL = 40_000

// ── what is left out, and the sentence the page shows in its place ──
const LEFT_OUT = {
  always: {
    chat: 'the chat drawer needs a live model',
    'news-desk': 'the News Desk reads and triages live',
    'ideas/onepager': 'one-pagers are written on request',
    'fred-cache': 'a diagnostic of the live server',
    'aa-check': 'a diagnostic of the live server',
    'accounting-flags': 'stock pages need live data',
    'options-context': 'option chains are live',
    'corporate-bonds/watchlist': 'the bond watchlist can only be changed on the live dashboard',
  },
  personal: {
    tickers: 'the watchlist is personal',
    'research-links': 'links into the private research database',
    gurus: 'read from the private research database',
    'special-dealbook': 'the Deal Book is personal',
  },
  licensed: {
    cef: 'closed-end fund data is kept for personal use under its terms',
    'gpu-futures': 'exchange settlement data is kept for personal use under its terms',
    'corporate-bonds': 'the corporate bond tape is kept for personal use under its terms',
    'treasury-volume': 'the trading-volume feed is kept for personal use under its terms',
    'ai-credit': 'built on the corporate bond tape, kept for personal use under its terms',
  },
}
const leftOut = { ...LEFT_OUT.always, ...(INCLUDE.has('personal') ? {} : LEFT_OUT.personal), ...(INCLUDE.has('licensed') ? {} : LEFT_OUT.licensed) }
const routeOf = p => p.replace(/^\/api\//, '').replace(/\/+$/, '')
if (INCLUDE.has('personal')) delete leftOut['accounting-flags']   // the watchlist's own stock pages are held, so their checks are too
const isLeftOut = p => { const r = routeOf(p); return Object.keys(leftOut).some(x => r === x || r.startsWith(x + '/')) }

const log = (...a) => console.log('[artifact]', ...a)
const kb = n => (n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB')
const slug = s => s.replace(/^\/\??/, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'home'
async function pool(items, size, fn) { let i = 0; await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (i < items.length) { const n = i++; await fn(items[n], n) } })) }

// ── 1. the list of requests ──
async function collect() {
  const jobs = new Map(), want = new Map()
  const FRED_CAP = 6000   // the relay's FRED_MAX_OBS
  const add = (url, group) => {
    let u; try { u = new URL(url, ORIGIN) } catch { return }
    if (!/^\/api\//.test(u.pathname) || isLeftOut(u.pathname)) return   // /cboe-api (live option chains) is not baked
    const key = keyOf(u)
    if (!key || key === 'fred:') return
    if (key.startsWith('fred:')) { const l = Math.min(FRED_CAP, parseInt(u.searchParams.get('limit') || '', 10) || FRED_CAP); want.set(key, Math.max(want.get(key) || 0, l)) }
    if (jobs.has(key)) return
    jobs.set(key, { key, url: key, group })
  }
  // a) what each view was seen to ask for, home first, so the set every page loads lands in the first files
  if (REC && fs.existsSync(REC)) {
    const rows = fs.readFileSync(REC, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
    const order = new Map(); for (const r of rows) if (!order.has(r.ref)) order.set(r.ref, order.size)
    order.set('/', -1)
    rows.sort((a, b) => order.get(a.ref) - order.get(b.ref))
    for (const r of rows) add(r.url, 'v-' + slug(r.ref))
    log(`recording: ${rows.length} requests on ${order.size} pages`)
  }
  // b) every route the client names, asked plainly
  const names = new Set()
  const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(jsx?|mjs)$/.test(f.name)) for (const m of fs.readFileSync(p, 'utf8').matchAll(/["'`](\/api\/[A-Za-z0-9_/-]+)/g)) names.add(m[1].replace(/\/+$/, '')) } }
  walk(path.join(ROOT, 'src'))
  for (const n of [...names].sort()) add(n, 'r-' + slug(routeOf(n)))
  // c) routes with a small, known set of parameters
  const imp = f => import(pathToFileURL(path.join(ROOT, 'server', f)).href)
  const soft = async (label, fn) => { try { await fn() } catch (e) { log(`  note: ${label} not enumerated (${e.message.slice(0, 80)})`) } }
  for (const d of ['ai', 'economy']) add(`/api/tensions?domain=${d}`, 'r-tensions-' + d)
  add('/api/tensions?domain=economy&only=profits-vs-gdp', 'r-tensions-economy')
  for (const l of ['state', 'metro', 'county']) add(`/api/market-map/${l}`, 'r-market-map-' + l)
  await soft('cities', async () => { for (const c of (await imp('municipalities.js')).CITIES) add(`/api/municipality?city=${c.id}`, 'r-municipality-' + c.id) })
  await soft('metros', async () => { for (const m of (await imp('realEstateFeeds.js')).METROS) { add(`/api/re-metro?code=${m.code}`, 'r-re-metro'); add(`/api/re-metro-employment?code=${m.code}`, 'r-re-metro') } })
  await soft('states', async () => { for (const s of (await imp('marketMapSeed.js')).STATES) add(`/api/market-map/history/${s[0]}`, 'r-market-map-history') })
  // requests the sweep saw the built page make and miss (sub-tabs, stock pages of watchlist names)
  const extra = path.join(path.dirname(OUT), 'rec', 'api-extra.txt')
  if (fs.existsSync(extra)) for (const l of fs.readFileSync(extra, 'utf8').split(/\s+/).filter(Boolean)) add(l, 'x-extra')
  // the detail pages behind the lists that are left out by default
  const ask = async p => { const r = await fetch(ORIGIN + p, { signal: AbortSignal.timeout(120_000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json() }
  if (INCLUDE.has('personal')) await soft('guru managers', async () => { for (const m of (await ask('/api/gurus')).managers || []) if (m.slug) add(`/api/gurus/manager?slug=${encodeURIComponent(m.slug)}`, 'x-guru-managers') })
  if (INCLUDE.has('licensed')) await soft('funds', async () => { for (const x of (await ask('/api/cef')).funds || []) if (x.t) add(`/api/cef?fund=${encodeURIComponent(x.t)}`, 'x-cef-funds') })
  // d) every FRED series the server has ever been asked for
  const cacheFile = path.join(ROOT, 'fred-cache.json')
  const fred = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, 'utf8')) : {}
  for (const id of Object.keys(fred).sort()) if (/^[A-Za-z0-9_.-]{1,64}$/.test(id)) { const k = 'fred:' + id; if (!jobs.has(k)) add(`/api/fred?series_id=${id}`, 'fred-rest') }
  for (const j of jobs.values()) if (j.key.startsWith('fred:')) j.url = `/api/fred?series_id=${encodeURIComponent(j.key.slice(5))}&limit=${want.get(j.key) || FRED_CAP}`
  return { jobs: [...jobs.values()], fred }
}

// ── 1b. what the page asks FMP for directly (watchlist quotes, statements, stock pages) ──
// The sweep (sweep.mjs) notes each such request the built page made and could not answer; this asks FMP for
// them with the key from .env, one at a time. The key is used here only and the output is scanned for it.
async function fetchFmp() {
  const listFile = process.env.ARTIFACT_FMP || path.join(path.dirname(OUT), 'rec', 'fmp.txt')
  if (!INCLUDE.has('personal') || !fs.existsSync(listFile)) return { jobs: [], failed: [] }
  const env = fs.existsSync(path.join(ROOT, '.env')) ? fs.readFileSync(path.join(ROOT, '.env'), 'utf8') : ''
  const key = (env.match(/^\s*VITE_FMP_KEY\s*=\s*["']?([^"'\r\n]+)/m) || [])[1]
  if (!key) { log('  note: no FMP key in .env, the watchlist will have no quotes'); return { jobs: [], failed: [] } }
  const wanted = [...new Set(fs.readFileSync(listFile, 'utf8').split(/\s+/).filter(l => l.startsWith('/stable/')))]
  const cacheFile = path.join(path.dirname(OUT), 'rec', 'fmp-answers.json')      // same-day answers are reused: FMP meters requests
  let cache = {}; try { const c = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); if (c.day === built.slice(0, 10)) cache = c.a } catch {}
  const jobs = [], failed = []
  let asked = 0
  for (const w of wanted) {
    const u = new URL('https://financialmodelingprep.com' + w), k = keyOf(u)
    if (jobs.some(j => j.key === k)) continue
    let body = cache[w]
    if (body == null) {
      const full = new URL(u); full.searchParams.set('apikey', key)
      try {
        if (asked++) await new Promise(r => setTimeout(r, 420))
        let r = await fetch(full, { signal: AbortSignal.timeout(30_000) })
        if (r.status === 429) { await new Promise(res => setTimeout(res, 20_000)); r = await fetch(full, { signal: AbortSignal.timeout(30_000) }) }
        const text = await r.text()
        if (!r.ok) throw new Error('HTTP ' + r.status)
        body = JSON.stringify(JSON.parse(text))
        if (body.includes(key)) throw new Error('answer echoes the key')
        cache[w] = body
      } catch (e) { failed.push({ key: k, error: 'FMP ' + e.message.slice(0, 60) }); continue }
      if (asked % 100 === 0) log(`  ${asked} asked of FMP`)
    }
    jobs.push({ key: k, alias: looseOf(u), url: w, group: 'x-fmp', body })
  }
  fs.writeFileSync(cacheFile, JSON.stringify({ day: built.slice(0, 10), a: cache }))
  log(`FMP: ${jobs.length} answers held (${asked} asked now), ${failed.length} refused`)
  return { jobs, failed }
}

// ── 2. ask the running server ──
async function fetchAll(jobs, fred) {
  const failed = []
  let done = 0, bytes = 0
  const one = async (job, timeout) => {
    const r = await fetch(ORIGIN + job.url, { signal: AbortSignal.timeout(timeout) })
    const text = await r.text()
    if (!r.ok) throw new Error(`HTTP ${r.status} ${text.slice(0, 100)}`)
    let j; try { j = JSON.parse(text) } catch { throw new Error('not JSON: ' + text.slice(0, 60)) }
    if (j && typeof j === 'object' && !Array.isArray(j) && j.error && Object.keys(j).length <= 2) throw new Error('error answer: ' + String(j.error).slice(0, 100))
    return JSON.stringify(j)                      // one line, so a pack can hold one answer per line
  }
  const run = async (list, size, timeout) => pool(list, size, async job => {
    try { job.body = await one(job, timeout); bytes += job.body.length } catch (e) { job.error = e.message }
    if (++done % 200 === 0) log(`  ${done} answered, ${kb(bytes)}`)
  })
  const isFred = j => j.key.startsWith('fred:')
  await run(jobs.filter(j => !isFred(j)), 3, 300_000)
  await run(jobs.filter(isFred), 4, 60_000)
  // one unhurried retry: sources that rate-limit fail in a crowd and answer alone
  for (const job of jobs.filter(j => j.error && !isFred(j))) { delete job.error; try { job.body = await one(job, 300_000) } catch (e) { job.error = e.message } }
  // a FRED series the relay could not refresh keeps the copy in the server's cache file
  for (const job of jobs.filter(j => j.error && isFred(j))) {
    const hit = fred[job.key.slice(5)]
    if (hit?.obs?.length) { const n = Number(new URL(job.url, ORIGIN).searchParams.get('limit')) || 6000; job.body = JSON.stringify({ observations: hit.obs.slice(-n).reverse().map(o => ({ date: o.d, value: String(o.v) })) }); job.stale = true; delete job.error }
  }
  for (const job of jobs) if (job.error && !(job.group.startsWith('r-') && /HTTP 400|not JSON: <!DOCTYPE|No SEC filer/.test(job.error))) failed.push({ key: job.key, error: job.error })
  return failed
}

// A top-level array of thousands of like objects repeats every key in every row (the OpenRouter
// rankings archive is 46 MB that way). Stored by column it is a sixth of that, and the page rebuilds
// the same objects. Nothing is dropped: a key a row lacks stays absent.
const MISSING = '\u0000'
function compact(body) {
  if (body.length < 2_000_000 || body[0] !== '{') return body
  const j = JSON.parse(body), cols = {}
  for (const [name, rows] of Object.entries(j)) {
    if (!Array.isArray(rows) || rows.length < 1000 || !rows.every(r => r && typeof r === 'object' && !Array.isArray(r))) continue
    const keys = []; const seen = new Set()
    for (const r of rows) for (const k of Object.keys(r)) if (!seen.has(k)) { seen.add(k); keys.push(k) }
    const c = keys.map(k => {
      const v = rows.map(r => (k in r ? r[k] : MISSING))
      if (v.every(x => typeof x === 'string')) { const d = [...new Set(v)]; if (d.length < v.length / 2) { const at = new Map(d.map((x, i) => [x, i])); return { d, i: v.map(x => at.get(x)) } } }
      return v
    })
    cols[name] = { k: keys, n: rows.length, c }
    delete j[name]
  }
  if (!Object.keys(cols).length) return body
  const out = JSON.stringify({ __snapCols: cols, ...j })
  return out.length < body.length * 0.8 ? out : body
}

// ── 3. pack: one JSON array per file, one answer per line ──
function pack(jobs, dataDir) {
  const groups = new Map()
  for (const j of jobs) {
    if (j.body == null) continue
    // a path on this computer tells a reader nothing and names its user
    if (!j.key.startsWith('fred:')) j.body = j.body.replace(/[A-Za-z]:(?:\\\\|\/)Users(?:\\\\|\/)[^"]*/g, 'this computer')
    j.body = compact(j.body)
    const g = j.group.startsWith('r-') && j.body.length < SMALL ? 'r-small' : j.group
    if (!groups.has(g)) groups.set(g, [])
    groups.get(g).push(j)
  }
  fs.rmSync(dataDir, { recursive: true, force: true }); fs.mkdirSync(dataDir, { recursive: true })
  const names = [], keys = {}
  let total = 0
  for (const [g, list] of groups) {
    const max = g === 'fred-rest' ? PACK_MAX / 2 : PACK_MAX
    let cur = [], size = 0, n = 0
    const flush = () => {
      if (!cur.length) return
      const name = `${g}${n ? '-' + (n + 1) : ''}.json`; n++
      const text = '[\n' + cur.map(j => j.body).join(',\n') + '\n]\n'
      fs.writeFileSync(path.join(dataDir, name), text)
      cur.forEach((j, i) => { keys[j.key] = [names.length, i]; if (j.alias && !keys[j.alias]) keys[j.alias] = [names.length, i] })
      names.push(name); total += text.length; cur = []; size = 0
    }
    for (const j of list) {
      if (j.body.length > max / 2) { const held = cur, heldSize = size; cur = [j]; flush(); cur = held; size = heldSize; continue }
      if (size + j.body.length > max && cur.length) flush()
      cur.push(j); size += j.body.length
    }
    flush()
  }
  return { names, keys, total }
}

// ── 3b. files the dev server passes through whole (Zillow's research CSVs), kept as files ──
async function passThrough(dataDir) {
  const found = new Set()
  const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(jsx?|mjs)$/.test(f.name)) for (const m of fs.readFileSync(p, 'utf8').matchAll(/["'`](\/zillow-csv\/[A-Za-z0-9_./-]+\.csv)/g)) found.add(m[1]) } }
  walk(path.join(ROOT, 'src'))
  const dir = path.join(dataDir, 'zillow'); fs.mkdirSync(dir, { recursive: true })
  let bytes = 0; const failed = []
  for (const u of found) {
    try {
      const r = await fetch(ORIGIN + u, { signal: AbortSignal.timeout(120_000) })
      const t = await r.text()
      if (!r.ok || t.length < 200 || /^\s*</.test(t)) throw new Error('HTTP ' + r.status)
      fs.writeFileSync(path.join(dir, u.split('/').pop()), t); bytes += t.length
    } catch (e) { failed.push({ key: u, error: e.message }) }
  }
  log(`${found.size - failed.length} pass-through files, ${kb(bytes)}`)
  return failed
}

// ── 3c. files the page fetches from a CDN (map outlines): an artifact may load scripts from there, not data ──
async function externals(dataDir) {
  const found = new Set()
  const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(jsx?|mjs)$/.test(f.name)) for (const m of fs.readFileSync(p, 'utf8').matchAll(/https:\/\/(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)\/[A-Za-z0-9@._\/-]+\.json/g)) found.add(m[0]) } }
  walk(path.join(ROOT, 'src'))
  const dir = path.join(dataDir, 'ext'); fs.mkdirSync(dir, { recursive: true })
  const map = {}, failed = []
  let n = 0, bytes = 0
  for (const url of [...found].sort()) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60_000) })
      const t = await r.text()
      if (!r.ok) throw new Error('HTTP ' + r.status)
      JSON.parse(t)
      const name = `${++n}-${url.split('/').pop()}`
      fs.writeFileSync(path.join(dir, name), t); bytes += t.length
      const u = new URL(url); map[u.origin + u.pathname] = 'ext/' + name
    } catch (e) { failed.push({ key: url, error: e.message }) }
  }
  log(`${Object.keys(map).length} CDN data files held, ${kb(bytes)}`)
  return { map, failed }
}

// ── 4. the client, built with no credentials ──
async function buildSite(built) {
  const envDir = fs.mkdtempSync(path.join(os.tmpdir(), 'artifact-env-'))
  // with the watchlist included the page is given a stand-in FMP key, so it asks; the answers come from data/
  fs.writeFileSync(path.join(envDir, '.env'), `VITE_FRED_KEY=snapshot\nVITE_FMP_KEY=${INCLUDE.has('personal') ? 'snapshot' : ''}\n`)
  for (const k of Object.keys(process.env)) if (k.startsWith('VITE_')) delete process.env[k]
  const keep = path.join(os.tmpdir(), 'artifact-data-' + Date.now())
  const dataDir = path.join(OUT, 'data')
  if (fs.existsSync(dataDir)) fs.renameSync(dataDir, keep)
  const { build } = await import(pathToFileURL(path.join(ROOT, 'node_modules', 'vite', 'dist', 'node', 'index.js')).href)
  await build({ root: ROOT, configFile: path.join(ROOT, 'vite.config.js'), mode: 'production', base: './', envDir, logLevel: 'warn', build: { outDir: OUT, emptyOutDir: true } })
  if (fs.existsSync(keep)) fs.renameSync(keep, dataDir)
  fs.rmSync(envDir, { recursive: true, force: true })

  const keyJs = fs.readFileSync(path.join(HERE, 'key.js'), 'utf8').replace(/^export /gm, '')
  const shim = fs.readFileSync(path.join(HERE, 'shim.js'), 'utf8').replace('/*KEYOF*/', keyJs.trim().split('\n').join('\n  ')).replace('__BUILT__', built)
  const css = '#snap-note{position:fixed;left:8px;bottom:calc(8px + env(safe-area-inset-bottom,0px));z-index:9999;padding:4px 9px;border-radius:999px;font:500 10.5px/1.4 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.04em;color:#cbd5e1;background:rgba(15,23,42,.86);border:1px solid rgba(148,163,184,.35);pointer-events:auto}html[data-theme=light] #snap-note{color:#334155;background:rgba(255,255,255,.92);border-color:rgba(100,116,139,.4)}@media print{#snap-note{display:none}}'
  const about = 'Ledger is an economic dashboard, shown here as a frozen snapshot. It covers United States and world macro data, interest rates, housing, commodities, markets and the AI economy as charts, tables and scorecards. Move between sections from the navigation bar; every figure is as of the snapshot date and nothing updates. Dense, dark, terminal-style layout that works on a phone or a desktop.'
  for (const f of ['index.html', 'ideas.html']) {
    const p = path.join(OUT, f)
    if (!fs.existsSync(p)) continue
    let h = fs.readFileSync(p, 'utf8')
    if (!/<meta name="claude:search"/.test(h)) h = h.replace(/(<title>[^<]*<\/title>)/, m => `${m}\n    <meta name="claude:search" content="${about}" />`)
    // after the charset, title and description, ahead of the app's module script
    h = h.replace(/(<meta name="claude:search"[^>]*>)/, m => `${m}\n    <style>${css}</style>\n    <script>\n${shim}\n    </script>`)
    fs.writeFileSync(p, h)
  }
}

// ── 5. nothing secret in the output ──
function scan() {
  const envFile = path.join(ROOT, '.env')
  const secrets = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8').split(/\r?\n/).map(l => l.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/)).filter(Boolean).map(m => [m[1], m[2].trim().replace(/^["']|["']$/g, '')]).filter(([, v]) => v.length >= 8 && !/^https?:\/\/(localhost|127\.0\.0\.1)/.test(v)) : []
  const home = os.homedir().replace(/\\/g, '/'), user = path.basename(os.homedir())
  const hits = [], files = []
  const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); f.isDirectory() ? walk(p) : files.push(p) } }
  walk(OUT)
  for (const p of files) {
    const t = fs.readFileSync(p, 'utf8'), flat = t.replace(/\\\\/g, '/').replace(/\\/g, '/')
    for (const [name, v] of secrets) if (t.includes(v)) hits.push(`${name} in ${path.relative(OUT, p)}`)
    if (flat.includes(home) || new RegExp(`Users/${user}\\b`).test(flat)) hits.push(`a local path in ${path.relative(OUT, p)}`)
    if (/[A-Za-z0-9._%+-]+@gmail\.com/.test(t)) hits.push(`an email address in ${path.relative(OUT, p)}`)
  }
  return { hits, files, checked: secrets.length }
}

const t0 = Date.now()
const built = new Date().toISOString()
let report = null
if (!ARGS.has('--site-only')) {
  const { jobs, fred } = await collect()
  log(`${jobs.length} requests to answer (${jobs.filter(j => j.key.startsWith('fred:')).length} FRED series)`)
  const failed = await fetchAll(jobs, fred)
  const fmp = await fetchFmp()
  jobs.push(...fmp.jobs)
  const tmpData = path.join(OUT, 'data')
  const { names, keys, total } = pack(jobs, tmpData)
  const ext = await externals(tmpData)
  failed.push(...ext.failed)
  fs.writeFileSync(path.join(tmpData, 'index.json'), JSON.stringify({ built, p: names, k: keys, x: leftOut, e: ext.map }))
  failed.push(...await passThrough(tmpData))
  report = { built, answered: Object.keys(keys).length, files: names.length, bytes: total, stale: jobs.filter(j => j.stale).map(j => j.key), failed, fmpRefused: fmp.failed, leftOut: Object.keys(leftOut) }
  log(`${report.answered} answers in ${names.length} files, ${kb(total)}; ${failed.length} failed, ${report.stale.length} FRED series from the cache file`)
  for (const f of failed.slice(0, 40)) log(`  FAILED ${f.key}  ${f.error.slice(0, 90)}`)
}
if (!ARGS.has('--data-only')) {
  const idx = path.join(OUT, 'data', 'index.json')
  await buildSite(fs.existsSync(idx) ? JSON.parse(fs.readFileSync(idx, 'utf8')).built : built)
}
const s = scan()
const list = s.files.map(p => ({ as: path.relative(OUT, p).replace(/\\/g, '/'), path: p.replace(/\\/g, '/'), bytes: fs.statSync(p).size })).sort((a, b) => a.as.localeCompare(b.as))
const outDir = path.dirname(OUT)
for (const f of fs.readdirSync(outDir)) if (/^publish(-\d+)?\.json$/.test(f)) fs.rmSync(path.join(outDir, f))
{ // the page and its code first, then data; each batch under the publisher's limits (256 files, 64 MiB)
  const rank = f => (/\.html$/.test(f.as) ? 0 : f.as.startsWith('assets/') ? 1 : f.as === 'data/index.json' ? 2 : 3)
  const ordered = list.slice().sort((a, b) => rank(a) - rank(b) || a.as.localeCompare(b.as))
  const batches = [[]]; let size = 0
  for (const f of ordered) { if (batches.at(-1).length >= 200 || size + f.bytes > 48_000_000) { batches.push([]); size = 0 } batches.at(-1).push(f); size += f.bytes }
  batches.forEach((b, i) => fs.writeFileSync(path.join(outDir, `publish-${i + 1}.json`), JSON.stringify(b.map(({ as, path: p }) => ({ as, path: p })))))
  log(`publish lists: ${batches.map((b, i) => `#${i + 1} ${b.length} files ${kb(b.reduce((a, f) => a + f.bytes, 0))}`).join(', ')}`)
}
if (report) fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2))
log(`${list.length} files, ${kb(list.reduce((a, f) => a + f.bytes, 0))}; largest ${list.slice().sort((a, b) => b.bytes - a.bytes).slice(0, 4).map(f => `${f.as} ${kb(f.bytes)}`).join(', ')}`)
log(`secret scan: ${s.checked} values checked, ${s.hits.length} hits`)
for (const h of [...new Set(s.hits)].slice(0, 30)) log('  HIT ' + h)
log(`done in ${Math.round((Date.now() - t0) / 1000)}s → ${OUT}`)
if (s.hits.length) process.exit(2)
