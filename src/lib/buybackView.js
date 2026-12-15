// The filters and orderings of the Stocks home buyback tracker
// (src/tabs/stocks/Buybacks.jsx). Pure, so they can be tested without a page.
// A row is one 8-K announcing a share repurchase authorisation, as
// server/specialSituations.js builds it: pctCap is the authorisation as a
// percent of market cap, verify flags a size that looks like a parse error
// (over half the company), insiders the open-market purchases of the past 30 days.

export const fin = v => v != null && isFinite(v)
const DAY = 86400e3
const daysAgo = (iso, today) => (iso ? Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${iso}T00:00:00Z`)) / DAY) : null)

export const FILTERS = [
  { id: 'big', label: '5%+ of market cap', test: r => fin(r.pctCap) && r.pctCap >= 5 && !r.verify },
  { id: 'new', label: 'Filed in the last 14 days', test: (r, today) => { const d = daysAgo(r.filed, today); return d != null && d <= 14 } },
  { id: 'insiders', label: 'Insiders buying too', test: r => !!r.insiders && r.insiders.buyers30 >= 1 },
  { id: 'asr', label: 'Accelerated', test: r => !!r.asr },
  { id: 'all', label: 'All', test: () => true },
]

// largest share of the company first; sizes that need checking, and rows with no size, go last
const bySize = (a, b) => (a.verify ? 1 : 0) - (b.verify ? 1 : 0) || (fin(b.pctCap) ? 1 : 0) - (fin(a.pctCap) ? 1 : 0)
  || (b.pctCap ?? 0) - (a.pctCap ?? 0) || String(b.filed).localeCompare(String(a.filed))
const byNewest = (a, b) => String(b.filed).localeCompare(String(a.filed)) || bySize(a, b)

export function counts(rows, today) {
  const out = {}
  for (const f of FILTERS) out[f.id] = (rows || []).filter(r => f.test(r, today)).length
  return out
}

export function view(rows, { filter = 'big', sort = 'size', today } = {}) {
  const f = FILTERS.find(x => x.id === filter) || FILTERS[0]
  return (rows || []).filter(r => f.test(r, today)).sort(sort === 'newest' ? byNewest : bySize)
}

// the one sentence above the table
export function finding(rows, today) {
  const c = counts(rows, today), n = (rows || []).length
  if (!n) return 'No new buyback authorisations in the last 60 days.'
  return `${c.big} of ${n} new authorisations are worth 5% or more of the company; ${c.new} were filed in the last two weeks`
    + `${c.insiders ? `, and ${c.insiders} also had insiders buying stock in the past 30 days` : ''}.`
}
