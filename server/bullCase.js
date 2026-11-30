// ============================================================================
// BULL CASE — the arithmetic of the most complete AI bull case on file (a fund
// letter, kept by hand in the Research Database with its sources), set beside
// what this dashboard already measures. Two pieces live here; the scorecard
// that grades the letter's claims is the Tensions check ai-bull-case.
//
//   glide      The letter starts from a combined run-rate for two labs in one
//              month and names where it "quite plausibly" ends 14 months
//              later, against what it says the buy-side expects. A run-rate
//              that must grow from A to B in n months has to compound at
//              (B/A)^(1/n) − 1 a month: that rate is the claim, restated as
//              something each new disclosure can be held against. Each path
//              is drawn month by month; the labs' disclosed run-rates (the
//              dollar ledger's lab rows, company-stated or press) are the
//              dots, summed by month with a lab's last figure carried at most
//              three months. `trailing` is the monthly rate the disclosed
//              figures actually compounded at over the latest stretch on file.
//              The same for the one lab the letter models alone.
//   intensity  The letter reaches the same total by spending per person. One
//              scale, dollars of AI spend per person per year, from what a
//              typical business pays (Ramp) up to a lab researcher, and for
//              each rung how many people at that rung make the target.
//
//   book       The fund's own latest 13F (the Research Database's guru tracker),
//              so the letter's thesis can be read against what it held: the
//              stock positions by weight, and the option lines by notional.
//              A 13F shows U.S.-listed longs and options at one quarter-end;
//              it shows no shorts, no private holdings and no foreign listings.
//
// Run-rates are annualised paces as each company states them, not revenue,
// and not on one basis. Nothing here forecasts: the paths are the letter's
// endpoints and the market's as the letter describes it, joined at a constant
// monthly rate.
// ============================================================================

const H = 3600e3
const LETTER = ['data', 'curated', 'sa-letter-q3-2026.json'], DOLLARS = ['data', 'curated', 'ai-dollars.json']
const fin = v => v != null && Number.isFinite(v)
const rnd = (v, d = 2) => (fin(v) ? Math.round(v * 10 ** d) / 10 ** d : null)
const ym = d => String(d || '').slice(0, 7)
export const monthsBetween = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7))
export const addMonths = (d, k) => { const n = +d.slice(0, 4) * 12 + (+d.slice(5, 7) - 1) + k; return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}` }
export const monthlyRate = (v0, v1, months) => (v0 > 0 && v1 > 0 && months > 0 ? (v1 / v0) ** (1 / months) - 1 : null)

// run-rate rows → per lab, one figure a month in $ billions (a company's own statement beats press for the same month)
export function labHistory(rows, labs) {
  const out = Object.fromEntries(labs.map(l => [l, new Map()]))
  for (const r of rows || []) {
    if (!out[r.entity] || !fin(r.usd) || !/^\d{4}-\d{2}/.test(r.asOf || '')) continue
    const m = ym(r.asOf), had = out[r.entity].get(m), mine = { d: m, v: rnd(r.usd / 1e9, 2), by: r.sourceType || null }
    if (!had || (had.by !== 'company' && mine.by === 'company') || (had.by === mine.by && mine.v > had.v)) out[r.entity].set(m, mine)
  }
  return Object.fromEntries(labs.map(l => [l, [...out[l].values()].sort((a, b) => a.d.localeCompare(b.d))]))
}

// the labs summed by month: a month counts when every lab has a figure no more than `carry` months old
export function combined(history, labs, carry = 3) {
  const months = [...new Set(labs.flatMap(l => history[l].map(p => p.d)))].sort()
  return months.map(m => {
    const parts = {}
    for (const l of labs) { const p = history[l].filter(x => x.d <= m).at(-1); if (!p || monthsBetween(p.d, m) > carry) return null; parts[l] = { v: p.v, d: p.d } }
    return { d: m, v: rnd(labs.reduce((a, l) => a + parts[l].v, 0), 2), parts, carried: labs.some(l => parts[l].d !== m) }
  }).filter(Boolean)
}

// the monthly rate the series compounded at over its latest stretch of at least `months`, starting from a month whose
// figures are no more than `maxStale` months old (a sum built on a lab's stale figure would overstate the growth since)
export function trailing(series, months = 2, maxStale = 1) {
  const fresh = p => Object.values(p.parts || {}).every(x => monthsBetween(x.d, p.d) <= maxStale)
  const b = series.at(-1), a = b && [...series].reverse().find(p => monthsBetween(p.d, b.d) >= months && fresh(p))
  if (!a) return null
  const n = monthsBetween(a.d, b.d)
  return { from: a.d, to: b.d, months: n, monthly: rnd(monthlyRate(a.v, b.v, n), 4), fromV: a.v, toV: b.v }
}

// a starting run-rate and the endpoints named for a later month → each path's required monthly rate and its points
export function glidePaths(start, targetDate, paths) {
  const n = monthsBetween(start.d, targetDate)
  const line = v => Array.from({ length: n + 1 }, (_, k) => ({ d: addMonths(start.d, k), v: rnd(start.v * (v / start.v) ** (k / n), 1) }))
  return (paths || []).map(p => fin(p.value)
    ? { ...p, monthly: rnd(monthlyRate(start.v, p.value, n), 4), points: line(p.value) }
    : { ...p, monthlyLow: rnd(monthlyRate(start.v, p.low, n), 4), monthlyHigh: rnd(monthlyRate(start.v, p.high, n), 4), pointsLow: line(p.low), pointsHigh: line(p.high) })
}

// where the newest disclosed figure sits against a path: the figure ÷ the path's value that month (null before the start)
export function against(latest, start, path, targetDate) {
  const n = monthsBetween(start.d, targetDate), k = latest ? monthsBetween(start.d, latest.d) : -1
  if (k <= 0 || k > n) return null
  const at = v => start.v * (v / start.v) ** (k / n)
  return fin(path.value) ? rnd(latest.v / at(path.value), 3) : rnd(latest.v / at((path.low + path.high) / 2), 3)
}

function glide(spec, history, labs, startV) {
  const series = combined(history, labs), start = { d: spec.asOf, v: startV }, latest = series.at(-1) || null
  const paths = glidePaths(start, spec.targetDate, spec.paths).map(p => ({ ...p, ratio: against(latest, start, p, spec.targetDate) }))
  return { labs, start, targetDate: spec.targetDate, months: monthsBetween(start.d, spec.targetDate), series, history: Object.fromEntries(labs.map(l => [l, history[l]])), latest,
    disclosedAtStart: series.find(p => p.d === start.d)?.v ?? null, paths, trailing: trailing(series), sinceStart: latest ? monthsBetween(start.d, latest.d) : null }
}

// dollars of AI spend per person per year, rung by rung, and the people it takes at each rung to reach `target`
export function intensity(I, ramp, target = 1e12) {
  const rung = (label, low, high, source, note) => ({ label, low, high, mid: Math.sqrt(low * high), people: { low: Math.round(target / high), high: Math.round(target / low) }, source, note: note || null })
  const t = ramp?.table || {}, per = k => { const row = Object.entries(t).find(([name]) => name.toLowerCase().includes(k)); return row && fin(row[1].latest) ? row[1].latest * 12 : null }
  const rampRungs = [['median firm', 'Ramp: the median business paying for AI'], ['top 10%', 'Ramp: a top-10% business'], ['top 1%', 'Ramp: a top-1% business']]
    .map(([k, label]) => { const v = per(k); return fin(v) ? rung(label, v, v, 'Ramp', 'AI spend per employee, a month × 12; all AI vendors, firms that pay for AI at all') : null }).filter(Boolean)
  const letter = (I?.perPersonYear || []).map(r => rung(r.label, r.low, r.high, 'letter', r.note))
  const nonPayroll = Object.entries(t).find(([name]) => /share of business spend/i.test(name))?.[1]?.latest
  return {
    target, rungs: [...rampRungs, ...letter].sort((a, b) => a.mid - b.mid),
    routes: I ? [
      { label: `${Math.round(I.shareOfWagesForTrillion * 100)}% of the white-collar wage pool`, usd: I.wagePool * I.shareOfWagesForTrillion, how: `$${I.wagePool / 1e12} trillion of wages × ${Math.round(I.shareOfWagesForTrillion * 100)}%` },
      { label: `${I.users.toLocaleString('en-US')} people at $${I.perUserYear / 1e6} million a year`, usd: I.users * I.perUserYear, how: 'heavy users alone' },
    ] : [],
    opex: [...(I?.shareOfOpex || []).map(r => ({ ...r, source: 'letter' })), ...(fin(nonPayroll) ? [{ label: 'Ramp customers (share of non-payroll spend, a narrower base)', share: nonPayroll / 100, bound: 'about', source: 'Ramp' }] : [])].sort((a, b) => a.share - b.share),
  }
}

// a guru-tracker manager record → the lines worth setting beside a thesis
export function bookOf(m) {
  const d = m?.detail
  if (!d?.positions) return null
  const line = p => ({ ticker: p.k, name: p.name || p.k, weight: fin(p.w) ? p.w : null, usd: fin(p.v) ? p.v : null, act: p.act || null, themes: (p.themes || []).map(t => t[0]) })
  return { firm: m.firm || m.filer || null, period: d.period, filed: m.filed || d.filings?.[0]?.filed || null, usd: m.book ?? null,
    positions: d.positions.filter(p => fin(p.v) && p.v > 0).sort((a, b) => b.v - a.v).map(line),
    options: (d.options || []).filter(o => fin(o.v) && o.v > 0).sort((a, b) => b.v - a.v).map(o => ({ ...line(o), kind: o.kind, reading: o.reading || null })),
    exits: d.positions.filter(p => p.act === 'exit').map(p => p.name || p.k).slice(0, 12) }
}

export function createBullCase({ research, feeds = {}, now = () => Date.now() }) {
  let cache = null
  return {
    async get() {
      if (cache && now() - cache.ts < H) return cache.out
      const f = await research.read(LETTER)
      if (!f?.data?.revenue) return research.missing('bull-case letter', LETTER)
      const L = f.data, dollars = await research.read(DOLLARS).catch(() => null), ramp = await Promise.resolve(feeds.ramp?.()).catch(() => null)
      const book = L.fund?.guruSlug ? bookOf(await Promise.resolve(feeds.guru?.(L.fund.guruSlug)).catch(() => null)) : null
      const rows = (dollars?.data?.rows || []).filter(r => r.tier === 'labs' && r.use === 'run-rate').map(r => ({ entity: r.entity, asOf: r.asOf, usd: r.value, sourceType: r.sourceType }))
      const labs = L.revenue.labs, history = labHistory(rows, labs), A = L.revenue.anthropic
      const out = {
        available: true, built: new Date(now()).toISOString(), reviewed: L.reviewed, letter: L.letter, claims: L.claims || [],
        glide: {
          combined: { ...glide(L.revenue, history, labs, L.revenue.combined), pages: L.revenue.pages, basis: L.revenue.basisNote, byProgressUnits: L.revenue.byProgressUnits, adoptionHalfLifeMonths: L.revenue.adoptionHalfLifeMonths, frontierFit: L.revenue.frontierFit },
          single: A ? { ...glide({ asOf: A.asOf, targetDate: L.revenue.targetDate, paths: A.paths }, history, ['Anthropic'], A.runRate), pages: A.page, recognised: A.recognised, recognisedNote: A.recognisedNote } : null,
        },
        intensity: { ...intensity(L.intensity, ramp), pages: L.intensity?.pages, rampAsOf: ramp?.asOf || null },
        book, fund: L.fund || null,
        notes: [
          'A run-rate is a recent month or quarter annualised, as each company states it. It is not a year of revenue, and the labs do not count sales through the clouds the same way.',
          'A path is the two endpoints joined at a constant monthly rate. Real growth is lumpy; the required rate is a yardstick for the average, not a forecast of any month.',
          'The market paths are the letter\'s description of what investors expect, not a survey.',
          'The top rungs of the intensity scale value a lab\'s own use of its models at list price. Nobody paid those bills; they show what heavy use looks like, not what a customer will spend.',
        ],
        source: 'the Research Database\'s copy of the letter\'s figures (taken from published summaries, not the letter) and its AI dollar ledger; Ramp AI Index',
      }
      cache = { ts: now(), out }
      return out
    },
  }
}
