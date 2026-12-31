// GPU rental board: one row per chip, one column per way the hour is sold
// (AI Economy → Compute → GPU prices, src/tabs/ai/GpuPrices.jsx). Pure, so it
// can be tested without a page. Every number is dollars per GPU-hour.
//
// Feeds, each the JSON its endpoint returns (any may be null while loading):
//   pulse  /api/ai-pulse           Vast.ai asks, RunPod, the Ornn index, SemiAnalysis
//   semi   /api/semi-h100          the SemiAnalysis composite's latest reading
//   hyp    /api/gpu-hyperscalers   AWS and Azure spot, list and reservations
//   mkt    /api/gpu-market-data    Shadeform availability, GetDeploying medians, resale
//   fut    /api/gpu-futures        CME futures on the Silicon Data index
//   neb    /api/nebius-spot        a neocloud's spot auction
//   pol    /api/polymarket-gpu     Polymarket's monthly contracts on the Ornn index
//
// The columns run from the least commitment to the most, because that is the
// order in which the same hour gets dearer or cheaper for a reason:
//   spot       reclaimable capacity; the cheapest median among the spot sources
//   market     Vast.ai's median on-demand ask (unmanaged hosts)
//   index      the Ornn rental index (completed on-demand rentals), with its
//              30-day change
//   sd         the Silicon Data index as CME's front-month futures mark
//   composite  the SemiAnalysis spot-contract composite. The dashboard long
//              called this a one-year contract index; SemiAnalysis's own page
//              labels the series a composite of scraped prices and contract
//              surveys, and prints the one-year contract range separately
//   neocloud   the median posted on-demand price across ~40 providers
//   bigCloud   AWS's on-demand list price (Azure's where AWS has none)
//   term       the median posted 12-month reservation price
//   forward    what Polymarket expects the Ornn index to average about a year out
//   yoy        the neocloud list median against a year ago
//   launch     the share of Shadeform listings that can be launched right now

export const GPUS = ['GB300', 'B300', 'GB200', 'B200', 'H200', 'H100', 'MI355X', 'MI300X', 'A100']
export const MAIN_GPUS = ['B300', 'B200', 'H200', 'H100', 'A100']
export const LANES = [['spot', 'Spot / preemptible'], ['list', 'On-demand & marketplace'], ['term', 'Reserved, contract & futures']]

export const fin = v => typeof v === 'number' && Number.isFinite(v)
export const money = v => (fin(v) ? `$${v < 10 ? v.toFixed(2) : v.toFixed(1)}` : '—')
const pct = v => (fin(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(0)}%` : '—')
const median = xs => { const v = xs.filter(fin).sort((a, b) => a - b); if (!v.length) return null; const m = (v.length - 1) / 2; return (v[Math.floor(m)] + v[Math.ceil(m)]) / 2 }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const monLabel = m => (m ? `${MON[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}` : '')

const VAST = { 'H100 SXM': 'H100', H200: 'H200', B200: 'B200', 'A100 SXM4': 'A100' }
const ORNN = { B300: 'b300', B200: 'b200', H200: 'h200', H100: 'h100', A100: 'a100' }
const SEMI = { H100: 'h100', A100: 'a100', B200: 'b200' }

// ── every price we hold, by chip and by how the hour is sold ─────────────────
// the SemiAnalysis composite for a chip: the feed's latest reading, else the last one in the pulse series
export function semiOf({ semi, pulse } = {}, g) {
  const k = SEMI[g]
  if (!k) return null
  if (fin(semi?.latest?.[k])) return semi.latest[k]
  if (g === 'H100' && fin(pulse?.gpu?.semi?.h100Contract)) return pulse.gpu.semi.h100Contract
  const rows = pulse?.gpu?.semi?.series || []
  for (let i = rows.length - 1; i >= 0; i--) if (fin(rows[i]?.[k])) return rows[i][k]
  return null
}

export function buildLadder({ neb, hyp, mkt, fut, pulse, semi } = {}) {
  const by = {}
  const add = (gpu, lane, label, v, note, stale) => { if (!gpu || !fin(v) || v <= 0) return; (by[gpu] ||= []).push({ lane, label, v, note: note || '', stale: !!stale }) }
  for (const g of neb?.byGpu || []) add(g.gpu, 'spot', 'Nebius spot (median of regions)', g.median, `cheapest ${money(g.min)} in ${g.cheapest}`)
  for (const [g, v] of Object.entries(hyp?.byGpu || {})) {
    add(g, 'spot', 'AWS spot (median of regions)', v.awsSpotMedian, fin(v.awsSpotMin) ? `cheapest region ${money(v.awsSpotMin)}` : '')
    add(g, 'spot', 'Azure spot (median of regions)', v.azureSpot)
    add(g, 'list', 'AWS on-demand', v.awsOd)
    add(g, 'list', 'Azure on-demand', v.azureOd)
    add(g, 'term', 'Azure 1-year reserved', v.azure1y)
    add(g, 'term', 'Azure 3-year reserved', v.azure3y)
  }
  for (const v of pulse?.gpu?.vast || []) add(VAST[v.gpu], 'list', 'Vast.ai on-demand median', v.median, `${v.n} offers${fin(v.min) ? `, cheapest ${money(v.min)}` : ''}`)
  for (const [k, v] of Object.entries(pulse?.gpu?.runpod || {})) {
    const g = GPUS.find(x => k.toUpperCase().includes(x)), p = typeof v === 'number' ? v : v?.secure
    if (g && fin(p)) add(g, 'list', `RunPod ${typeof v === 'number' ? '' : 'secure '}${k}`.trim(), p)
  }
  for (const [g, k] of Object.entries(ORNN)) add(g, 'list', 'Ornn rental index (completed on-demand rentals)', pulse?.gpu?.ornn?.latest?.[k]?.current)
  for (const g of Object.keys(SEMI)) add(g, 'list', 'SemiAnalysis spot-contract composite', semiOf({ semi, pulse }, g), 'a blend of scraped prices and contract surveys; hyperscalers weighted up', true)
  for (const [g, s] of Object.entries(mkt?.shadeform?.byGpu || {})) add(g, 'list', 'Shadeform list median (18 clouds)', s.listMedian, `${Math.round((s.share || 0) * 100)}% of ${s.rows} launchable now`)
  for (const [g, ts] of Object.entries(mkt?.getdeploying?.termStructure || {})) {
    for (const t of ts.filter(t => [0, 1, 12, 36].includes(t.months))) add(g, t.months === 0 ? 'list' : 'term', t.months === 0 ? 'GetDeploying on-demand median (~40 providers)' : `GetDeploying ${t.months}-month reservation median`, t.median)
  }
  const gdSpot = (mkt?.getdeploying?.weekly || []).filter(w => w.kind === 'spot')
  const lastWeek = gdSpot.reduce((m, w) => (w.week > m ? w.week : m), '')
  for (const w of gdSpot.filter(w => w.week === lastWeek)) add(w.gpu, 'spot', 'GetDeploying spot median', w.median, `week of ${w.week}`)
  for (const [g, curve] of Object.entries(fut?.latest?.curves || {})) {
    const front = curve.find(c => fin(c.settle))
    if (front) add(g, 'term', `CME futures, ${front.label} contract`, front.settle, `settlement ${fut.latest.tradeDate}${front.volume ? '' : ', no trades yet (a mark)'}`)
  }
  return GPUS.filter(g => (by[g] || []).length).map(g => ({ gpu: g, points: by[g] }))
}

// the contract month nearest twelve months after `today` (YYYY-MM-DD), at most
// three months off; null when the venue lists nothing that close
export function yearOutMonth(months, today) {
  if (!today) return null
  const want = (+today.slice(0, 4) + 1) * 12 + (+today.slice(5, 7) - 1)
  let best = null
  for (const m of months || []) {
    if (!fin(m?.implied) || !m.month) continue
    const d = Math.abs(+m.month.slice(0, 4) * 12 + (+m.month.slice(5, 7) - 1) - want)
    if (d <= 3 && (!best || d < best.d)) best = { d, m }
  }
  return best ? best.m : null
}

// ── the board ────────────────────────────────────────────────────────────────
export function buildBoard(feeds = {}, today) {
  const { hyp, mkt, fut, pulse, pol } = feeds
  const ladder = buildLadder(feeds)
  const vast = Object.fromEntries((pulse?.gpu?.vast || []).filter(v => VAST[v.gpu]).map(v => [VAST[v.gpu], v]))
  const ornn = pulse?.gpu?.ornn?.latest || {}
  const rows = ladder.map(({ gpu, points }) => {
    const spots = points.filter(p => p.lane === 'spot')
    const cheapest = spots.reduce((m, p) => (!m || p.v < m.v ? p : m), null)
    const hb = hyp?.byGpu?.[gpu] || {}, ts = mkt?.getdeploying?.termStructure?.[gpu] || []
    const od = ts.find(t => t.months === 0), r12 = ts.find(t => t.months === 12)
    const o = ornn[ORNN[gpu]], comp = semiOf(feeds, gpu)
    const front = (fut?.latest?.curves?.[gpu] || []).find(c => fin(c.settle))
    const chip = (pol?.chips || []).find(c => c.label === gpu || c.id === gpu.toLowerCase())
    const fm = yearOutMonth(chip?.months, today)
    const y = mkt?.getdeploying?.yoy?.[gpu], sf = mkt?.shadeform?.byGpu?.[gpu]
    const row = {
      gpu,
      spot: cheapest ? { v: cheapest.v, src: cheapest.label, n: spots.length } : null,
      market: fin(vast[gpu]?.median) ? { v: vast[gpu].median, n: vast[gpu].n, min: vast[gpu].min } : null,
      index: fin(o?.current) ? { v: o.current, chg30: fin(o.chg30) ? o.chg30 : null } : null,
      neocloud: fin(od?.median) ? { v: od.median, n: od.n } : null,
      bigCloud: fin(hb.awsOd) ? { v: hb.awsOd, src: 'AWS' } : fin(hb.azureOd) ? { v: hb.azureOd, src: 'Azure' } : null,
      sd: front ? { v: front.settle, label: front.label, traded: !!front.volume } : null,
      composite: fin(comp) ? { v: comp } : null,
      term: fin(r12?.median) ? { v: r12.median, n: r12.n } : null,
      forward: fm ? { v: fm.implied, month: fm.month, band: fm.band || null, cme: (fut?.latest?.curves?.[gpu] || []).find(c => c.month === fm.month)?.settle ?? null } : null,
      yoy: fin(y?.chg) ? { chg: y.chg, now: y.now, yearAgo: y.yearAgo } : fin(y?.chgSinceFirst) ? { chg: y.chgSinceFirst, now: y.now, yearAgo: y.first, since: y.firstWeek } : null,
      launch: sf?.rows ? { share: Math.round((sf.share || 0) * 100), available: sf.available, rows: sf.rows } : null,
    }
    // the hour's range across the ways it is sold with no term commitment
    const hourly = [row.spot, row.market, row.index, row.neocloud, row.bigCloud].map(c => c?.v).filter(fin)
    row.lo = hourly.length ? Math.min(...hourly) : null
    row.hi = hourly.length ? Math.max(...hourly) : null
    return row
  })
  return { rows, ladder, forwardMonth: mostCommon(rows.map(r => r.forward?.month).filter(Boolean)), sdLabel: mostCommon(rows.map(r => r.sd?.label).filter(Boolean)) }
}
const mostCommon = xs => { const n = {}; let best = null; for (const x of xs) { n[x] = (n[x] || 0) + 1; if (!best || n[x] > n[best]) best = x } return best }

// ── the reading: what the table says across chips ───────────────────────────
const WAYS = [['spot', 'at the cheapest spot price'], ['market', 'on a marketplace'], ['index', 'on the rental index'], ['neocloud', 'at the median neocloud list price'], ['bigCloud', null]]
const wayOf = (r, v) => { const w = WAYS.find(([k]) => r[k]?.v === v); return w ? (w[1] || `at ${r.bigCloud.src}'s list price`) : '' }
const spread = r => (fin(r?.lo) && fin(r?.hi) && r.lo > 0 && r.hi > r.lo ? r.hi / r.lo : null)
const span = xs => { const a = xs.map(x => Math.abs(Math.round(x))), lo = Math.min(...a), hi = Math.max(...a); return lo === hi ? `${lo}%` : `${lo}% to ${hi}%` }
const list = (xs, and = 'and') => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${and} ${xs.at(-1)}`)

export function boardReading(rows, lead = 'H100') {
  const main = (rows || []).filter(r => MAIN_GPUS.includes(r.gpu))
  const out = []
  const r = main.find(x => x.gpu === lead) || main.find(x => spread(x))
  if (r && spread(r)) {
    const others = main.filter(x => x !== r && spread(x)).map(x => `${x.gpu} ${spread(x).toFixed(1)}×`)
    out.push(`The same ${r.gpu} hour costs ${money(r.lo)} ${wayOf(r, r.lo)} and ${money(r.hi)} ${wayOf(r, r.hi)}, a ${spread(r).toFixed(1)}× spread${others.length ? ` (${others.join(', ')})` : ''}.`)
  }
  const idx = main.filter(x => fin(x.index?.chg30)), down = idx.filter(x => x.index.chg30 < 0), up = idx.filter(x => x.index.chg30 > 0)
  const yoy = main.filter(x => fin(x.yoy?.chg) && !x.yoy.since), yUp = yoy.filter(x => x.yoy.chg > 0)
  const a = !idx.length ? null
    : down.length === idx.length ? `The rental index has fallen over 30 days for ${idx.length === 1 ? idx[0].gpu : `all ${idx.length} chips`} (by ${span(idx.map(x => x.index.chg30))})`
    : up.length === idx.length ? `The rental index has risen over 30 days for ${idx.length === 1 ? idx[0].gpu : `all ${idx.length} chips`} (by ${span(idx.map(x => x.index.chg30))})`
    : `The rental index is down over 30 days for ${down.length} of ${idx.length} chips`
  const b = !yoy.length ? null
    : yUp.length === yoy.length ? `posted list prices stand ${span(yoy.map(x => x.yoy.chg))} above a year ago`
    : !yUp.length ? `posted list prices stand ${span(yoy.map(x => x.yoy.chg))} below a year ago`
    : `posted list prices are above a year ago for ${yUp.length} of ${yoy.length} chips`
  if (a || b) out.push(a && b ? `${a}, while ${b}.` : `${a || b[0].toUpperCase() + b.slice(1)}.`)
  const gone = main.filter(x => x.launch && x.launch.share === 0).map(x => x.gpu)
  if (gone.length) out.push(`No ${list(gone, 'or')} can be launched right now on the clouds the availability feed sees.`)
  return out.join(' ')
}

// ── the one-line summary each closed drawer shows ────────────────────────────
export function drawerSummaries(feeds = {}, board, today) {
  const { hyp, mkt, fut, neb, pol } = feeds
  const out = {}
  const ladder = board?.ladder || []
  const nPrices = ladder.reduce((a, r) => a + r.points.length, 0)
  if (nPrices) {
    const h = ladder.find(r => r.gpu === 'H100')?.points.map(p => p.v) || []
    out.ladder = `${nPrices} prices across ${ladder.length} chips${h.length > 1 ? ` · H100 from ${money(Math.min(...h))} to ${money(Math.max(...h))}` : ''}`
  }
  const yoy = mkt?.getdeploying?.yoy || {}
  const yy = MAIN_GPUS.filter(g => fin(yoy[g]?.chg)).map(g => `${g} ${pct(yoy[g].chg)}`)
  if (yy.length) out.history = `on-demand list medians on a year ago: ${yy.join(', ')}`
  const pm = (pol?.chips || []).find(c => c.label === 'H100')?.months?.filter(m => fin(m.implied)) || []
  const cme = fut?.latest?.curves?.H100?.filter(c => fin(c.settle)) || []
  const fw = [
    pm.length ? `Polymarket H100 ${[yearOutMonth(pm, today) || pm[0], pm.at(-1)].filter((m, i, a) => a.indexOf(m) === i).map(m => `${monLabel(m.month)} ${money(m.implied)}`).join(', ')}` : null,
    cme.length ? `CME H100 ${money(cme[0].settle)} for ${cme[0].label}, ${money(cme.at(-1).settle)} for ${cme.at(-1).label}` : null,
  ].filter(Boolean)
  if (fw.length) out.forward = fw.join(' · ')
  const sf = mkt?.shadeform?.byGpu || {}
  const listed = GPUS.filter(g => sf[g]?.rows >= 5)
  if (listed.length) {
    const out0 = listed.filter(g => !sf[g].share), some = listed.filter(g => sf[g].share)
    out.availability = [out0.length ? `nothing launchable for ${out0.join(', ')}` : null, ...some.map(g => `${g} ${Math.round(sf[g].share * 100)}%`)].filter(Boolean).join(' · ')
  }
  const nb = (neb?.byGpu || []).slice(0, 3).map(g => `${g.gpu} ${money(g.median)}`)
  const ratios = Object.values(hyp?.byGpu || {}).map(v => v.awsRatioMedian).filter(fin)
  const sp = [nb.length ? `Nebius auction ${nb.join(', ')}` : null, ratios.length ? `AWS spot at ${span(ratios.map(x => x * 100))} of its list price` : null].filter(Boolean)
  if (sp.length) out.spot = sp.join(' · ')
  const rs = mkt?.resale?.series || []
  if (rs.length) out.resale = `used-GPU resale index ${rs.at(-1).index.toFixed(0)} (${rs.at(-1).month})${rs.length > 1 ? `, ${pct((rs.at(-1).index / rs[0].index - 1) * 100)} since ${rs[0].month}` : ''}`
  return out
}
export { median }
