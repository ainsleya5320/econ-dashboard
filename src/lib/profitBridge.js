// ============================================================================
// From the profit equation to share prices (U.S. Economy → Growth → Profits
// engine). Pure arithmetic on what /api/kalecki returns:
//
//   whatIf     a change in the flows, all else equal, in points of GDP:
//              profits move one for one, so does equity value at an unchanged
//              multiple; or the multiple that keeps today's value.
//   required   the Tensions check "Do earnings forecasts assume profits
//              outgrow the economy?" ends with a profit share on book profits
//              (CP). Its end ÷ base ratio is carried to the adjusted measure
//              the equation uses, giving the rise the flows must supply.
//   flowRoom   each flow today, its median since 1990 and its most supportive
//              quarter on record.
//   presets    a few mechanical cases to try.
//
// Signs follow ordinary speech: a bigger deficit, more investment and a
// smaller current-account gap add to profits; more household saving subtracts.
// ============================================================================

const fin = v => v != null && Number.isFinite(v)

// d = { deficit, saving, investment, external } in points of GDP; base = { share, multiple, mvGdp }
export function whatIf(base, d = {}) {
  if (!base || !fin(base.share) || base.share <= 0) return null
  const delta = (d.deficit || 0) - (d.saving || 0) + (d.investment || 0) + (d.external || 0)
  const share = base.share + delta, change = share / base.share - 1
  return { delta, share, change, mvGdp: fin(base.mvGdp) ? base.mvGdp * (1 + change) : null, multipleToHold: fin(base.multiple) && share > 0 ? base.multiple * base.share / share : null }
}

// figures = the check's numbers ({ baseYear, endYear, baseShare, endShare, ... }); engine = /api/kalecki
export function required(engine, figures) {
  if (!engine?.latest || !figures || !fin(figures.baseShare) || !fin(figures.endShare) || figures.baseShare <= 0) return null
  const ratio = figures.endShare / figures.baseShare
  const year = (engine.annual || []).find(r => r.d === String(figures.baseYear) && r.n === 4)
  const base = fin(year?.actual) ? year.actual : engine.avg4?.actual
  if (!fin(base)) return null
  const end = base * ratio, now = engine.latest.actual
  return { baseYear: figures.baseYear, endYear: figures.endYear, baseIsYear: fin(year?.actual), ratio, base, end, now, rise: end - now, record: engine.norms?.actual?.hi?.v ?? null,
    earningsGrowth: figures.earningsGrowth, profitGrowth: figures.profitGrowth, gdpGrowth: figures.gdpGrowth, allowance: figures.allowance, keepsRecordGrowth: figures.keepsRecordGrowth ?? null, book: { base: figures.baseShare, end: figures.endShare } }
}

export const FLOWS = [
  { key: 'gov', label: 'Government deficit', natural: 1, say: 'a bigger deficit adds' },
  { key: 'hh', label: 'Household saving', natural: -1, say: 'more saving subtracts' },
  { key: 'inv', label: 'Net private investment', natural: 1, say: 'more investment adds' },
  { key: 'row', label: 'Current account balance', natural: 1, say: 'a smaller gap with the world adds' },
  { key: 'div', label: 'Dividends', natural: 1, say: 'paid out and spent, they come back as revenue' },
]

// each flow in its natural sign (saving as a positive number): now, median since 1990, most supportive quarter, and the room to it in profit points
export function flowRoom(engine) {
  if (!engine?.norms || !engine?.recent) return []
  return FLOWS.map(f => {
    const n = engine.norms[f.key], rec = engine.recent[f.key]
    if (!n) return null
    return { ...f, now: n.now * f.natural, median: fin(rec?.median) ? rec.median * f.natural : null, best: n.hi.v * f.natural, bestDate: n.hi.d, room: n.hi.v - n.now, toMedian: fin(rec?.median) ? rec.median - n.now : null }
  }).filter(Boolean)
}

export function presets(engine) {
  const n = engine?.norms, rec = engine?.recent
  if (!n || !rec) return []
  const deficit = rec.gov.median - n.gov.now, saving = -(rec.hh.median - n.hh.now), external = -n.row.now / 2
  return [
    { id: 'deficit', label: 'Deficit back to its median since 1990', d: { deficit } },
    { id: 'saving', label: 'Household saving back to its median', d: { saving } },
    { id: 'both', label: 'Both at once', d: { deficit, saving } },
    { id: 'capex', label: 'Net investment up 2 points', d: { investment: 2 } },
    { id: 'trade', label: 'Current account gap halves', d: { external } },
  ]
}
