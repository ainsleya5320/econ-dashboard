// One request, one key. Shared by the build (node) and the page (inlined into shim.js), so the two cannot drift.
// Parameters that only bust a cache or carry a credential are dropped; a FRED series is keyed by its id alone.
const DROP = new Set(['api_key', 'apikey', 'force', 'refresh', 'file_type', 'sort_order', '_', 't'])
export function keyOf(u) {
  const p = u.pathname.replace(/\/+$/, '')
  const q = [...u.searchParams].filter(([k]) => !DROP.has(k))
  if (p === '/api/fred') { const id = q.find(([k]) => k === 'series_id'); return 'fred:' + (id ? id[1] : '') }
  q.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0))
  return p + (q.length ? '?' + q.map(([k, v]) => k + '=' + v).join('&') : '')
}
