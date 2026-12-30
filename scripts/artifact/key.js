// One request, one key. Shared by the build (node) and the page (inlined into shim.js), so the two cannot drift.
// Parameters that only bust a cache or carry a credential are dropped; a FRED series is keyed by its id alone.
const DROP = new Set(['api_key', 'apikey', 'force', 'refresh', 'file_type', 'sort_order', '_', 't'])
const FMP_HOST = 'financialmodelingprep.com'
const order = q => q.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0))
const join = (p, q) => p + (q.length ? '?' + q.map(([k, v]) => k + '=' + v).join('&') : '')
export function keyOf(u) {
  const p = u.pathname.replace(/\/+$/, '')
  let q = [...u.searchParams].filter(([k]) => !DROP.has(k))
  if (u.hostname === FMP_HOST) {
    // the page asks FMP for "the last 180 days": the dates move every day, the length does not
    const from = q.find(([k]) => k === 'from'), to = q.find(([k]) => k === 'to')
    const day = s => Math.round(Date.parse(s) / 86400000)
    if (from && to && !isNaN(day(from[1])) && !isNaN(day(to[1]))) q = [...q.filter(([k]) => k !== 'from' && k !== 'to'), ['span', String(day(to[1]) - day(from[1]))]]
    return 'fmp:' + join(p.replace(/^\/stable/, ''), order(q))
  }
  if (p === '/api/fred') { const id = q.find(([k]) => k === 'series_id'); return 'fred:' + (id ? id[1] : '') }
  return join(p, order(q))
}
// A second, looser key for FMP: the same request whatever its dates. Used when the exact one is not held.
export function looseOf(u) {
  if (u.hostname !== FMP_HOST) return ''
  const q = [...u.searchParams].filter(([k]) => !DROP.has(k) && k !== 'from' && k !== 'to')
  return 'fmp~' + join(u.pathname.replace(/\/+$/, '').replace(/^\/stable/, ''), order(q))
}
