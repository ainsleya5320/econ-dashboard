// Snapshot layer for the artifact build. Inlined into the page ahead of the app.
// The app is unchanged: it still asks for /api/..., and this answers from the packed files in data/.
// An artifact page cannot reach other hosts, so anything live gets a clean "not in this snapshot" answer.
(() => {
  /*KEYOF*/
  const BUILT = '__BUILT__'
  const real = window.fetch.bind(window)
  const docBase = new URL(document.baseURI)
  const root = new URL('.', docBase)                 // the folder the page's files sit in
  const data = new URL('data/', root)
  const OPEN_HOSTS = /(^|\.)(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)$/

  // storage can be missing or throw inside the viewer's frame; the app expects it to work
  for (const name of ['localStorage', 'sessionStorage']) {
    let ok = false
    try { const s = window[name]; s.setItem('__snap', '1'); s.removeItem('__snap'); ok = true } catch {}
    if (!ok) {
      const m = new Map()
      const mem = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)) }, removeItem: k => { m.delete(k) }, clear: () => m.clear(), key: i => [...m.keys()][i] ?? null, get length() { return m.size } }
      try { Object.defineProperty(window, name, { value: mem, configurable: true }) } catch {}
    }
  }
  const ss = { get: k => { try { return sessionStorage.getItem(k) } catch { return null } }, set: (k, v) => { try { sessionStorage.setItem(k, v); return true } catch { return false } }, del: k => { try { sessionStorage.removeItem(k) } catch {} } }

  // a view is addressed by its query string (?view=ai&sub=compute). The app reads it once, at load.
  // Moving between views by link therefore reloads the page: remember the address the frame was given,
  // go back to exactly that, and put the wanted query on it before the app starts.
  const fileOf = u => (u.pathname.split('/').pop() || 'index.html')
  const here = fileOf(docBase)
  const homeKey = 'snap.home:' + here
  if (!ss.get(homeKey)) ss.set(homeKey, location.href)
  const wanted = ss.get('snap.q')
  if (wanted != null) { ss.del('snap.q'); try { history.replaceState(null, '', wanted || location.pathname) } catch {} }
  for (const fn of ['pushState', 'replaceState']) {
    const orig = history[fn].bind(history)
    history[fn] = (...a) => { try { return orig(...a) } catch {} }
  }
  const go = (file, search) => {
    const home = ss.get('snap.home:' + file)
    let to
    if (home) to = home
    else { const u = new URL(file, ss.get(homeKey) || location.href); to = u.href }
    if (ss.set('snap.q', search || '')) location.assign(to)
    else { const u = new URL(to); u.search = search || ''; location.assign(u.href) }
  }
  document.addEventListener('click', e => {
    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null
    if (!a || e.defaultPrevented) return
    const raw = a.getAttribute('href') || ''
    if (raw.startsWith('#')) return
    let u; try { u = new URL(raw, location.href) } catch { return }
    if (u.origin !== docBase.origin && u.origin !== location.origin) return      // another site: the viewer opens it outside
    let file = null
    if (raw.startsWith('?')) file = here
    else if (/^\/ideas\/?$/.test(u.pathname)) file = 'ideas.html'
    else if (u.pathname === '/' || /\/index\.html$/.test(u.pathname)) file = 'index.html'
    else if (/\/ideas\.html$/.test(u.pathname)) file = 'ideas.html'
    if (!file) return
    e.preventDefault()
    go(file, u.search)
  })   // bubble phase: links the app handles itself have already called preventDefault

  // ---- data ----
  let index = null
  const loadIndex = () => (index ||= real(new URL('index.json', data)).then(r => { if (!r.ok) throw new Error('snapshot index ' + r.status); return r.json() }))
  const packs = new Map()
  const loadPack = name => {
    if (!packs.has(name)) packs.set(name, real(new URL(name, data)).then(r => { if (!r.ok) throw new Error(name + ' ' + r.status); return r.text() }).then(t => t.split('\n')).catch(e => { packs.delete(name); throw e }))
    return packs.get(name)
  }
  const wide = new Map()
  const expand = j => {
    const out = {}
    for (const [name, t] of Object.entries(j.__snapCols)) {
      const cols = t.c.map(c => (Array.isArray(c) ? c : c.i.map(i => c.d[i]))), rows = new Array(t.n)
      for (let r = 0; r < t.n; r++) { const o = {}; for (let k = 0; k < t.k.length; k++) { const v = cols[k][r]; if (v !== '\u0000') o[t.k[k]] = v } rows[r] = o }
      out[name] = rows
    }
    for (const [k, v] of Object.entries(j)) if (k !== '__snapCols') out[k] = v
    return out
  }
  const misses = (window.__snapshotMisses = new Map())
  const wantFmp = new Set()
  const answer = (obj, status) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } })

  window.fetch = async (input, init) => {
    let u
    try { u = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url, docBase) } catch { return real(input, init) }
    const local = u.origin === docBase.origin || u.origin === location.origin
    const api = /^\/(api|cboe-api)\//.test(u.pathname)
    // files the dev server passes through from their publisher are stored whole beside the page
    const file = local && u.pathname.match(/^\/zillow-csv\/(?:.*\/)?([^/]+\.csv)$/)
    if (file) return real(new URL('zillow/' + file[1], data))
    if (local && !api) return real(input, init)                                   // the page's own files
    // map outlines and the like, which the page fetches from a CDN: an artifact may not, so they are held beside the page
    if (!local) { let held = null; try { held = ((await loadIndex()).e || {})[u.origin + u.pathname] } catch {} if (held) return real(new URL(held, data)) }
    if (!local && OPEN_HOSTS.test(u.hostname)) return real(input, init)
    const fmp = !local && u.hostname === 'financialmodelingprep.com'       // quotes and statements, held when the watchlist is included
    if (!local && !fmp) return answer({ error: 'This snapshot cannot reach live sources.', snapshot: BUILT }, 503)
    const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase()
    if (method !== 'GET') return answer({ error: 'This snapshot is read-only.', snapshot: BUILT }, 405)
    let idx
    try { idx = await loadIndex() } catch (e) { return answer({ error: String(e.message || e) }, 503) }
    const key = keyOf(u)
    const hit = idx.k[key] || (fmp && idx.k[looseOf(u)])
    if (!hit) {
      misses.set(key, (misses.get(key) || 0) + 1)
      if (fmp) { const q = new URLSearchParams(u.search); q.delete('apikey'); wantFmp.add(u.pathname + (q.size ? '?' + q : '')); document.documentElement.dataset.snapFmp = [...wantFmp].join(' ') }
      else document.documentElement.dataset.snapMisses = [...misses.keys()].filter(k => !k.startsWith('fmp:')).join(' ')   // visible to anyone inspecting the page
      if (fmp) return answer({ error: 'Not in this snapshot.', snapshot: BUILT }, 404)
      const route = u.pathname.replace(/^\/api\//, '')
      const why = Object.keys(idx.x || {}).find(r => route === r || route.startsWith(r + '/'))
      return answer({ error: why ? 'Left out of this snapshot: ' + idx.x[why] : 'Not in this snapshot.', snapshot: BUILT }, 404)
    }
    let body
    try { const lines = await loadPack(idx.p[hit[0]]); body = lines[hit[1] + 1] || '' } catch (e) { return answer({ error: String(e.message || e) }, 503) }
    if (body.endsWith(',')) body = body.slice(0, -1)
    if (body.startsWith('{"__snapCols":')) {
      // a table stored by column: hand the app the objects, without building a multi-megabyte string first
      if (!wide.has(key)) wide.set(key, JSON.parse(body))
      const make = () => expand(wide.get(key))
      const res = new Response('null', { status: 200, headers: { 'content-type': 'application/json' } })
      res.json = async () => make(); res.text = async () => JSON.stringify(make()); res.clone = () => res
      return res
    }
    if (key.startsWith('fred:')) {
      const limit = parseInt(u.searchParams.get('limit') || '100', 10) || 100
      try { const j = JSON.parse(body); if (j.observations && j.observations.length > limit) { j.observations = j.observations.slice(0, limit); body = JSON.stringify(j) } } catch {}
    }
    return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } })
  }

  // say plainly that this is a frozen copy
  const label = () => {
    if (document.getElementById('snap-note')) return
    const d = new Date(BUILT)
    const when = isNaN(d) ? BUILT : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
    const el = document.createElement('div')
    el.id = 'snap-note'
    el.textContent = 'Snapshot · ' + when + ' · not live'
    el.title = 'A frozen copy of the dashboard. Figures are as of this date and do not update.'
    document.body.appendChild(el)
  }
  // the header's "Live" badge and the chat button belong to the running app, not to a frozen copy
  const tidy = () => {
    for (const el of document.querySelectorAll('.ledger-sidebar span')) {
      if (el.children.length === 0 && /^(live|sample)$/i.test(el.textContent.trim())) { el.textContent = 'Snapshot'; el.style.color = '#F59E0B'; el.style.background = 'rgba(245,158,11,0.12)' }
    }
    for (const b of document.querySelectorAll('button')) if (b.style.position === 'fixed' && b.style.bottom === '24px' && b.style.right === '24px') b.style.display = 'none'
  }
  // #snap-explore: used by the build's sweep, never by a reader. Presses each control in the page body once,
  // so requests that only a tab or a toggle makes are seen and can be held in the next build.
  const explore = async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms))
    const skip = /^(refresh|↻|show|hide|light mode|dark mode|reset|add|save|delete|remove|clear|export|print|×|✕|\+|−|-)$/i
    const pressed = new Set()
    await wait(5000)
    for (let n = 0; n < 28; n++) {
      const b = [...document.querySelectorAll('button')].find(x => !x.closest('.ledger-sidebar') && x.offsetParent && !x.disabled && x.textContent.trim().length > 1 && x.textContent.trim().length < 28 && !skip.test(x.textContent.trim()) && !pressed.has(x.textContent.trim()))
      if (!b) break
      pressed.add(b.textContent.trim())
      try { b.click() } catch {}
      await wait(1300)
    }
    document.documentElement.dataset.snapExplored = String(pressed.size)
  }
  const start = () => { label(); tidy(); setInterval(tidy, 1500); if (location.hash === '#snap-explore') explore() }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start()
})()
