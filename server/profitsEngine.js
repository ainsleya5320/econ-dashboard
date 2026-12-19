// ============================================================================
// PROFITS ENGINE — the Kalecki-Levy profit equation from the national accounts
// (U.S. Economy → Growth → Profits engine, /api/kalecki).
//
// The saving-investment identity in NIPA Table 5.1, solved for profits:
//
//   profits after tax = net private investment + dividends
//                     − household saving
//                     + government deficit        (its net investment − its net saving)
//                     + current account balance   (negative when the U.S. borrows abroad)
//                     − statistical discrepancy
//
// Every term is a published series, so the equation closes to the dollar. The
// last term is the gap between GDP measured by spending and by income; it is
// computed here as what is left over and checked against BEA's own figure.
//
//   profits   CPATAX: after tax, with the inventory and depreciation
//             adjustments. This is the measure whose retained part is business
//             saving in Table 5.1, so it is the one the identity holds for.
//             CP (book profits, without the adjustments) is carried beside it
//             because the Tensions check on earnings forecasts uses CP.
//   equity    the market value of all U.S. corporations' shares, listed and
//             closely held (Fed Z.1), the population the profits belong to.
//             value ÷ GDP = profit share × (value ÷ profits).
//
// An identity, not a forecast: it says which flows profits rest on, not what
// they will do, and the flows move together (a wider deficit usually comes
// with more household saving).
// ============================================================================

export const SERIES = {
  profits: 'CPATAX',            // corporate profits after tax with IVA and CCAdj
  book: 'CP',                   // corporate profits after tax, book basis
  div: 'DIVIDEND',              // net dividends
  inv: 'A557RC1Q027SBEA',       // net domestic investment: private
  govInv: 'A889RC1Q027SBEA',    // net domestic investment: government
  hh: 'PSAVE',                  // personal saving
  govSave: 'TGDEF',             // net government saving
  row: 'NETFI',                 // balance on current account, NIPAs
  sd: 'A030RC1Q027SBEA',        // statistical discrepancy
  gdp: 'GDP',
  equity: 'BOGZ1LM883164105Q',  // all domestic sectors; corporate equities; liability, market value ($M)
}
export const DRIVERS = ['inv', 'div', 'gov', 'hh', 'row']
const H12 = 12 * 3600e3
const fin = v => v != null && Number.isFinite(v)
const r2 = v => (fin(v) ? Math.round(v * 100) / 100 : null)
const r3 = v => (fin(v) ? Math.round(v * 1000) / 1000 : null)
export const median = a => { const s = a.filter(fin).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null }
// share of the history at or below a value, 0-100
export const pctile = (a, v) => { const s = a.filter(fin); return s.length && fin(v) ? Math.round(s.filter(x => x <= v).length / s.length * 100) : null }

// series by name ([{ d, v }], $bn) → one row a quarter, every term in points of GDP, signed as it enters profits
export function decompose(s) {
  const m = k => new Map((s[k] || []).map(o => [o.d, o.v]))
  const P = m('profits'), B = m('book'), D = m('div'), I = m('inv'), GI = m('govInv'), H = m('hh'), GS = m('govSave'), R = m('row'), SD = m('sd'), Y = m('gdp')
  const need = [P, D, I, GI, H, GS, R]
  return [...Y.keys()].filter(d => Y.get(d) > 0 && need.every(x => fin(x.get(d)))).sort().map(d => {
    const y = Y.get(d), pp = v => v / y * 100
    const inv = pp(I.get(d)), div = pp(D.get(d)), hh = pp(-H.get(d)), gov = pp(GI.get(d) - GS.get(d)), row = pp(R.get(d)), actual = pp(P.get(d))
    const implied = inv + div + hh + gov + row
    return { d, inv, div, hh, gov, row, other: actual - implied, actual, implied, sd: fin(SD.get(d)) ? pp(-SD.get(d)) : null, book: fin(B.get(d)) ? pp(B.get(d)) : null,
      govSaving: pp(GS.get(d)), govInv: pp(GI.get(d)), gdp: y, profits: P.get(d) }
  })
}

// calendar-year averages of the quarterly rows; `n` says how many quarters the year has so far
export function annual(rows) {
  const by = new Map()
  for (const r of rows) { const y = r.d.slice(0, 4); if (!by.has(y)) by.set(y, []); by.get(y).push(r) }
  const avg = (q, k) => { const v = q.map(r => r[k]).filter(fin); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null }
  return [...by].map(([y, q]) => ({ d: y, n: q.length, ...Object.fromEntries([...DRIVERS, 'other', 'actual', 'book'].map(k => [k, avg(q, k)])) }))
}

// where each term stands in its own history: now, median, the most and least supportive quarters
export function norms(rows, since = null) {
  const h = since ? rows.filter(r => r.d >= since) : rows, last = rows.at(-1)
  return Object.fromEntries([...DRIVERS, 'other', 'actual'].map(k => {
    const hi = h.reduce((a, b) => (b[k] > a[k] ? b : a)), lo = h.reduce((a, b) => (b[k] < a[k] ? b : a))
    return [k, { now: last[k], median: median(h.map(r => r[k])), pct: pctile(h.map(r => r[k]), last[k]), hi: { v: hi[k], d: hi.d }, lo: { v: lo[k], d: lo.d } }]
  }))
}

// equity value ÷ GDP = profit share × (value ÷ profits); `equity` is [{ d, v }] in $M
export function equityBridge(rows, equity) {
  const E = new Map((equity || []).map(o => [o.d, o.v / 1000]))
  const series = rows.filter(r => fin(E.get(r.d)) && r.profits > 0).map(r => ({ d: r.d, value: E.get(r.d), mvGdp: E.get(r.d) / r.gdp, multiple: E.get(r.d) / r.profits, share: r.actual }))
  if (series.length < 40) return null
  const now = series.at(-1), med = { mvGdp: median(series.map(x => x.mvGdp)), multiple: median(series.map(x => x.multiple)), share: median(series.map(x => x.share)) }
  // the reference is median share × median multiple, so the two parts of the log gap sum to the whole
  const ref = med.share / 100 * med.multiple, total = Math.log(now.mvGdp / ref), fromShare = Math.log(now.share / med.share), fromMultiple = Math.log(now.multiple / med.multiple)
  return { now, median: med, from: series[0].d, reference: ref,
    pct: { mvGdp: pctile(series.map(x => x.mvGdp), now.mvGdp), multiple: pctile(series.map(x => x.multiple), now.multiple), share: pctile(series.map(x => x.share), now.share) },
    split: Math.abs(total) > 1e-9 ? { total, share: fromShare / total, multiple: fromMultiple / total } : null, series }
}

const word = { inv: 'private investment', div: 'dividends', gov: 'the government deficit', hh: 'household saving', row: 'the current account' }

export function build(s, now = Date.now()) {
  const q = decompose(s)
  if (q.length < 40) return { error: 'insufficient data' }
  const last = q.at(-1), yrAgo = q.at(-5) || q[0], yrs = annual(q)
  const avg4 = k => q.slice(-4).reduce((a, r) => a + r[k], 0) / Math.min(4, q.length)
  // the two flows that policy and households set: the deficit and saving. Their change over four quarters, in points of GDP
  const impulse = Math.round(((last.gov + last.hh) - (yrAgo.gov + yrAgo.hh)) * 10) / 10, totalChg = last.actual - yrAgo.actual
  const pct = pctile(q.map(r => r.actual), last.actual), from = q[0].d.slice(0, 4), record = q.every(r => r.actual <= last.actual)
  const largest = DRIVERS.filter(k => k !== 'div').reduce((a, k) => (last[k] > last[a] ? k : a), 'inv')
  const verdict = impulse >= 0.5 ? { label: 'Profit Tailwind — Fiscal & Household Engines Pushing', color: '#4ade80' }
    : impulse <= -0.5 ? { label: 'Profit Headwind — The Top-Down Engines Are Reversing', color: '#ef4444' } : { label: 'Profit Engines Neutral', color: '#fbbf24' }
  verdict.note = `Corporate profits after tax are ${last.actual.toFixed(1)}% of GDP, ${record ? `the highest quarter since ${from}` : `higher than in ${pct}% of quarters since ${from}`}. Over the past year the government deficit and household saving together ${impulse >= 0 ? 'added' : 'took'} ${Math.abs(impulse).toFixed(1)} points of GDP ${impulse >= 0 ? 'to' : 'from'} profits, and the profit share moved ${totalChg >= 0 ? '+' : '−'}${Math.abs(totalChg).toFixed(1)} points. The largest support is ${word[largest]}, at ${last[largest].toFixed(1)}% of GDP.`
  const round = r => ({ d: r.d, ...Object.fromEntries([...DRIVERS, 'other', 'actual', 'implied', 'book'].map(k => [k, r2(r[k])])) })
  const sdGap = q.filter(r => fin(r.sd)).map(r => Math.abs(r.other - r.sd))
  const eq = equityBridge(q, s.equity)
  // the quarter of the largest deficit on record, whole: the flows offset one another
  const peak = q.reduce((a, b) => (b.gov > a.gov ? b : a))
  return {
    verdict, impulse, pct, record, since: from, largest,
    latest: { ...round(last), resid: r2(last.other), govSaving: r2(last.govSaving), govInv: r2(last.govInv), gdp: last.gdp, profits: last.profits },
    yrAgo: round(yrAgo), atDeficitPeak: round(peak), avg4: { actual: r2(avg4('actual')), book: r2(avg4('book')) },
    quarterly: q.slice(-16).map(round), annual: yrs.map(r => ({ ...round(r), n: r.n })),
    norms: Object.fromEntries(Object.entries(norms(q)).map(([k, v]) => [k, { now: r2(v.now), median: r2(v.median), pct: v.pct, hi: { v: r2(v.hi.v), d: v.hi.d }, lo: { v: r2(v.lo.v), d: v.lo.d } }])),
    recent: Object.fromEntries(Object.entries(norms(q, '1990-01-01')).map(([k, v]) => [k, { median: r2(v.median), pct: v.pct }])),
    equity: eq && { asOf: eq.now.d, from: eq.from, now: { value: Math.round(eq.now.value), mvGdp: r3(eq.now.mvGdp), multiple: r2(eq.now.multiple), share: r2(eq.now.share) },
      median: { mvGdp: r3(eq.median.mvGdp), multiple: r2(eq.median.multiple), share: r2(eq.median.share) }, pct: eq.pct, reference: r3(eq.reference),
      split: eq.split && { share: r3(eq.split.share), multiple: r3(eq.split.multiple) }, series: eq.series.map(x => ({ d: x.d, mvGdp: r3(x.mvGdp), multiple: r2(x.multiple), share: r2(x.share) })) },
    // how closely the leftover term matches BEA's published statistical discrepancy (points of GDP)
    identity: { medianResidual: r2(median(q.slice(-40).map(r => Math.abs(r.other)))), closesWithin: sdGap.length ? r3(Math.max(...sdGap.slice(-40))) : null,
      note: 'The five flows plus the statistical discrepancy equal profits exactly. The discrepancy is the gap between GDP measured by spending and by income.' },
    series: SERIES, updated: new Date(now).toISOString(),
  }
}

export function createProfitsEngine({ fred, now = () => Date.now() }) {
  let cache = null
  return {
    async get({ refresh = false } = {}) {
      if (!refresh && cache && now() - cache.ts < H12) return cache.out
      const keys = Object.keys(SERIES)
      const got = await Promise.all(keys.map(k => fred(SERIES[k], 330).catch(() => [])))
      const out = build(Object.fromEntries(keys.map((k, i) => [k, got[i]])), now())
      if (!out.error && out.annual.length > 20) cache = { ts: now(), out }
      return out
    },
  }
}
