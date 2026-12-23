// ============================================================================
// COMPUTE MULTIPLIERS — /api/compute-multipliers (AI Economy → Compute →
// Efficiency: add or replace?; src/tabs/ai/ComputeMultipliers.jsx).
// Labs describe algorithmic efficiency gains ("compute multipliers") as a
// substitute for hardware. Whether a gain shrinks or grows the demand for
// chips comes down to one line (src/lib/multiplierModel.js):
//   chips = multiplier ^ (pass-through × elasticity − 1)
// so the question is whether pass-through × elasticity is above 1. Nobody
// publishes the multiplier. This module reads the other two terms, and the
// behaviour that would give the answer away, from feeds already on file:
//   elasticity   how token use answered price. Six readings, none of them
//                clean: OpenRouter's daily paid price (the Jevons tracker),
//                its list price by calendar quarter (the rankings archive; a
//                quarter whose price moved under 10% gives no reading),
//                business customers (Ramp), the gateway's cross-lab slope
//                (Vercel), and the year in OpenRouter's own report for
//                open-weight and closed models. Every one mixes "demand grew
//                anyway" with "demand answered price"; the year-long ones
//                most of all
//   pass-through open-weight market: taken as 1, because many providers serve
//                the same weights at prices near the GPU cost (Tokens → token
//                ladder). Closed lab: computed. Revenue per dollar of serving
//                compute is price ÷ cost per token, so
//                  cost ratio = price ratio ÷ (revenue per serving dollar, now ÷ a year ago)
//                  pass-through = ln(price ratio) ÷ ln(cost ratio)
//                with the price ratio borrowed from closed models on
//                OpenRouter (the lab does not publish its own). The band
//                shows the answer if its prices fell 30% or 75% instead
//   tells        what would look different if multipliers replaced chips:
//                elasticity against break-even in each market, rent on the
//                older chips, what the lab has contracted to pay next year
//                against its bill today, and suppliers' backlog. Each has a
//                printed rule; two more are listed as not measurable here
// Inputs: src/data/labFinancials.json (filed figures and commitments), the
// feeds tokenElasticity, jevonsTracker and computeBalance, and the report's
// figures in the Research Database (optional: its rows drop out without it).
// ============================================================================
import fs from 'node:fs'
import path from 'node:path'
import { arcElasticity, passThrough, breakEven, effect, freed } from '../src/lib/multiplierModel.js'

const H = 3600e3
const REPORT = ['data', 'curated', 'openrouter-state-of-ai-2026.json']
const fin = v => typeof v === 'number' && Number.isFinite(v)
const rnd = (v, dp = 2) => (fin(v) ? Math.round(v * 10 ** dp) / 10 ** dp : null)
const pct = (v, dp = 0) => (fin(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(dp)}%` : '—')
const qOf = d => `${d.slice(0, 4)} Q${Math.floor((+d.slice(5, 7) - 1) / 3) + 1}`
const qEnd = q => { const y = +q.slice(0, 4), n = +q.slice(-1); return new Date(Date.UTC(y, n * 3, 0)).toISOString().slice(0, 10) }

// Elasticity by calendar quarter from dated snapshots of { d, tokens, price }: from the last snapshot before the
// quarter (or its first, when the series starts inside it) to its last. No reading where the price moved under 10%:
// a ratio over a move that small is noise (one such month reads above 8). `toDate` marks the quarter still running.
export function quarterArcs(series = [], today = '', floor = 0.1) {
  const rows = series.filter(r => r?.d && fin(r.tokens) && fin(r.price) && r.tokens > 0 && r.price > 0).sort((a, b) => a.d.localeCompare(b.d))
  const out = []
  for (const q of [...new Set(rows.map(r => qOf(r.d)))]) {
    const inQ = rows.filter(r => qOf(r.d) === q), before = rows.filter(r => r.d < inQ[0].d).at(-1), a = before || inQ[0], b = inQ.at(-1)
    if (a === b) continue
    const days = (Date.parse(b.d) - Date.parse(a.d)) / 864e5
    if (days < 28) continue
    out.push({ quarter: q, from: a.d, to: b.d, tokens: rnd(b.tokens / a.tokens), price: rnd(b.price / a.price - 1, 3), elasticity: rnd(arcElasticity(a.tokens, b.tokens, a.price, b.price, floor)), days: Math.round(days), toDate: !!today && today <= qEnd(q) })
  }
  return out
}

// the filed lab: revenue per compute dollar by quarter, the serving split by period, and the commitments against the bill
export function labBlock(lab) {
  if (!lab?.quarters?.length) return null
  const q = lab.quarters.map(r => ({ label: r.label, end: r.end, revenue: r.revenue, compute: r.compute, perCompute: rnd(r.revenue / r.compute) }))
  const first = q[0], last = q.at(-1), prev = q.at(-2)
  const periods = (lab.periods || []).filter(p => fin(p.costOfRevenue) && p.costOfRevenue > 0).map(p => ({
    label: p.label, kind: p.kind, revenue: p.revenue, costOfRevenue: p.costOfRevenue, compute: p.compute,
    perServing: rnd(p.revenue / p.costOfRevenue), gross: rnd(1 - p.costOfRevenue / p.revenue, 3), servingShare: rnd(p.costOfRevenue / p.compute, 3),
  }))
  // the latest part-year against the same months a year earlier (the filing prints both)
  const now = periods.at(-1), ago = now && periods.filter(p => p.kind === now.kind && p !== now).at(-1)
  const c = lab.commitments, runRate = last.compute * 4
  return {
    name: lab.name, source: lab.source, quarters: q,
    span: { from: first.label, to: last.label, revenue: rnd(last.revenue / first.revenue, 1), compute: rnd(last.compute / first.compute, 1), perCompute: [first.perCompute, last.perCompute] },
    latest: { label: last.label, perCompute: last.perCompute, prior: prev?.perCompute ?? null, priorLabel: prev?.label, computeGrowth: prev ? rnd(last.compute / prev.compute - 1, 3) : null, revenueGrowth: prev ? rnd(last.revenue / prev.revenue - 1, 3) : null },
    periods, serving: now && ago ? { now, ago, ratio: rnd(now.perServing / ago.perServing) } : null,
    commitments: c ? {
      asOf: c.asOf, aggregate: c.aggregate, runRate, runRateLabel: `${last.label} × 4`, years: rnd(c.aggregate / runRate, 1),
      next12: c.next12Months, next12Ratio: rnd(c.next12Months / runRate), terminable: c.terminable, terminableShare: rnd(c.terminable / c.aggregate, 3),
      leasesNotCommenced: c.leasesNotCommenced, unfixed: c.unfixed, history: c.history || [],
      schedule: c.years.map((y, i) => ({ year: y, total: c.total[i], purchase: c.purchase[i], leases: c.operatingLeases[i] + c.financeLeases[i] })),
      notes: [['The total', c.aggregateNote], ['Leases not yet commenced', c.leasesNote], ['Can still be ended', c.terminableNote], ['No fixed amount', c.unfixedNote]].filter(([, n]) => n).map(([k, n]) => `${k}: ${n}`),
    } : null,
    facts: lab.facts || [],
  }
}

const grade = (v, hi, lo) => (!fin(v) ? 'open' : v >= hi ? 'adds' : v <= lo ? 'replaces' : 'mixed')
// two readings against one break-even: both above adds, both below replaces, split is mixed
const both = (xs, be) => { const v = xs.filter(fin); return v.length < 2 ? (v.length ? 'mixed' : 'open') : v.every(x => x > be) ? 'adds' : v.every(x => x < be) ? 'replaces' : 'mixed' }

export function build({ lab, elasticity, jevons, balance, report, today }) {
  const L = labBlock(lab), R = report?.jevons || null
  const arcs = quarterArcs(elasticity?.router?.series || elasticity?.series || [], today)
  const read = id => (elasticity?.reads || []).find(r => r.id === id)
  const yearArc = x => (x && fin(x.tokensMultiple) && fin(x.priceChange) ? rnd(arcElasticity(1, x.tokensMultiple, 1, 1 + x.priceChange)) : null)
  const span = R ? `${R.from} to ${R.to}` : null

  // ---- elasticity readings, each on the row of the market it describes
  const readings = []
  const J = jevons?.all
  if (J && fin(J.beta)) readings.push({ id: 'paid-daily', row: 'open', label: 'OpenRouter, price actually paid', elasticity: rnd(-J.beta), span: `${J.from} to ${J.to}`, basis: `daily fit over ${J.fitDays || J.days} days, R² ${fin(J.r2) ? J.r2.toFixed(2) : '—'}`, weak: fin(J.r2) && J.r2 < 0.2, current: true, home: 'Tokens → Jevons by lab' })
  for (const a of arcs) if (fin(a.elasticity)) readings.push({ id: `list-${a.quarter.replace(' ', '')}`, row: 'open', label: `OpenRouter, list price, ${a.quarter}${a.toDate ? ' to date' : ''}`, elasticity: a.elasticity, span: `${a.from} to ${a.to}`, basis: `tokens ${a.tokens.toFixed(1)}× as the price changed ${pct(a.price)}`, current: a === arcs.filter(x => fin(x.elasticity)).at(-1), home: 'Tokens → price trends' })
  if (yearArc(R?.open) != null) readings.push({ id: 'report-open', row: 'open', label: 'Open-weight models, the year', elasticity: yearArc(R.open), span, basis: `tokens ${R.open.tokensMultiple}× as the price paid changed ${pct(R.open.priceChange)} (OpenRouter's report)`, long: true, home: 'Tokens → OpenRouter\'s year' })
  const biz = read('business'), gw = read('gateway')
  if (biz && fin(biz.elasticity)) readings.push({ id: 'business', row: 'lab', label: 'Business customers', elasticity: rnd(-biz.elasticity), span: biz.span, basis: `Ramp customers, realised price (${biz.n})`, current: true, home: 'Tokens → price trends' })
  if (yearArc(R?.closed) != null) readings.push({ id: 'report-closed', row: 'lab', label: 'Closed models, the year', elasticity: yearArc(R.closed), span, basis: `tokens ${R.closed.tokensMultiple}× as the price paid changed ${pct(R.closed.priceChange)} (OpenRouter's report)`, long: true, home: 'Tokens → OpenRouter\'s year' })
  if (gw && fin(gw.elasticity)) readings.push({ id: 'gateway', row: 'lab', label: 'Across labs on a gateway', elasticity: rnd(-gw.elasticity), span: gw.span, basis: `Vercel gateway, ${gw.n}`, weak: true, home: 'Tokens → price trends' })

  // ---- pass-through
  const priceRatio = fin(R?.closed?.priceChange) ? 1 + R.closed.priceChange : null
  const sv = L?.serving
  const sAt = pr => (sv && fin(pr) ? passThrough(pr, pr / sv.ratio) : null)
  const labS = sAt(priceRatio)
  const pass = {
    open: { s: 1, basis: 'assumed', note: 'Many providers serve the same open weights and price near what the GPUs cost (Tokens → token ladder), so the whole of a gain is taken to reach the price.' },
    lab: labS != null ? {
      s: rnd(labS), band: [rnd(sAt(0.7)), rnd(sAt(0.25))], basis: 'computed', priceRatio: rnd(priceRatio, 3), marginRatio: sv.ratio, costRatio: rnd(priceRatio / sv.ratio, 3),
      note: `${L.name} took in $${sv.ago.perServing.toFixed(2)} per dollar of compute serving customers in ${sv.ago.label} and $${sv.now.perServing.toFixed(2)} in ${sv.now.label}, ${sv.ratio.toFixed(1)} times as much. If its prices fell like closed models on OpenRouter (${pct(R.closed.priceChange)}, ${span}), its cost of serving a token fell to ${(priceRatio / sv.ratio * 100).toFixed(0)}% of what it was, and the price gave up ${(labS * 100).toFixed(0)}% of that. The band is the answer had its prices fallen 30% or 75% instead.`,
      caveat: 'Rough. The price is every closed model on one marketplace, the two windows are not the same months, and the cost ratio also contains fuller use of the chips and a changing mix of customers, not algorithms alone.',
    } : (sv ? { s: null, basis: 'missing', note: 'Needs a price change for closed models; the OpenRouter report figures are not in the Research Database copy this dashboard can read.', marginRatio: sv.ratio } : null),
  }
  const be = { open: 1, lab: fin(pass.lab?.s) ? rnd(breakEven(pass.lab.s)) : null }
  for (const r of readings) { const s = pass[r.row]?.s; r.passThrough = fin(s) ? s : null; r.product = fin(s) ? rnd(s * r.elasticity) : null; r.reads = !fin(s) ? 'open' : r.product > 1.05 ? 'adds' : r.product < 0.95 ? 'replaces' : 'even' }

  // ---- who kept the gain
  const sig = id => (balance?.signals || []).find(g => g.id === id)
  const h100 = sig('h100-contract'), a100 = sig('a100-contract'), backlog = sig('backlog')
  const kept = [
    fin(R?.open?.priceChange) && { who: 'Users of open-weight models', measure: 'price paid per token', change: R.open.priceChange, display: pct(R.open.priceChange), span, note: 'OpenRouter\'s report' },
    fin(R?.closed?.priceChange) && { who: 'Users of closed models', measure: 'price paid per token', change: R.closed.priceChange, display: pct(R.closed.priceChange), span, note: 'OpenRouter\'s report' },
    sv && { who: `${L.name}`, measure: 'revenue per dollar of serving compute', change: sv.ratio - 1, display: `${sv.ratio.toFixed(1)}×`, span: `${sv.ago.label} to ${sv.now.label}`, note: `gross margin ${(sv.ago.gross * 100).toFixed(0)}% to ${(sv.now.gross * 100).toFixed(0)}%` },
    fin(h100?.value) && { who: 'Owners of chips', measure: 'H100 rent, one-year contract', change: h100.value, display: pct(h100.value), span: 'on a year ago', note: h100.reading },
    fin(a100?.value) && { who: 'Owners of older chips', measure: 'A100 rent, one-year contract', change: a100.value, display: pct(a100.value), span: 'on a year ago', note: a100.reading },
  ].filter(Boolean)

  // ---- the tells
  const cur = row => readings.filter(r => r.row === row && r.current && !r.weak).map(r => r.elasticity)
  const lng = row => readings.filter(r => r.row === row && r.long).map(r => r.elasticity)
  const openE = cur('open'), labE = [...cur('lab'), ...lng('lab')]
  const C = L?.commitments
  const tells = [
    { id: 'open-elasticity', label: 'Open-weight market: does cheaper buy more?', read: both(openE, 1), display: openE.length ? openE.map(v => v.toFixed(2)).join(' and ') : '—', graded: true,
      rule: 'The two current readings (daily paid price, latest quarter at list) against a break-even of 1. Both above: adds. Both below: replaces. Split: mixed.',
      note: 'With the gain passed on in full, chips rise only if use grows faster than the price falls.' },
    { id: 'lab-elasticity', label: 'Closed lab: does cheaper buy enough more?', read: fin(be.lab) ? both(labE, be.lab) : 'open', display: labE.length && fin(be.lab) ? `${labE.map(v => v.toFixed(2)).join(' and ')} against ${be.lab.toFixed(1)}` : '—', graded: fin(be.lab),
      rule: 'Business customers and the closed-model year against the lab\'s own break-even (1 ÷ its pass-through). Both above: adds. Both below: replaces. Split: mixed.',
      note: 'A lab that keeps most of a gain needs a much stronger response to price before its serving fleet grows. Chips it frees can go to research instead, which the last row is about.' },
    { id: 'old-chips', label: 'Rent on older chips', read: grade(a100?.value, 0.1, -0.1), display: a100?.reading || '—', graded: fin(a100?.value),
      rule: 'A100 one-year contract rent on a year ago. Up more than 10%: adds. Down more than 10%: replaces.',
      note: 'If software made each chip do more work and nobody wanted the extra, the oldest chips would lose their rent first.' },
    { id: 'signed', label: 'What the lab has contracted to pay', read: grade(C?.next12Ratio, 1.25, 1), display: C ? `${C.next12Ratio.toFixed(2)}× its bill today` : '—', graded: !!C,
      rule: 'Payments contracted for the next twelve months against the latest quarter\'s compute bill × 4. At 1.25 or more: adds. At 1 or less: replaces.',
      note: C ? `$${(C.next12 / 1000).toFixed(1)}B is due in the twelve months after ${C.asOf}, against a bill running at $${(C.runRate / 1000).toFixed(1)}B a year (${C.runRateLabel}). The filing's total is $${(C.aggregate / 1000).toFixed(1)}B, ${C.years.toFixed(0)} years of that bill; ${(C.terminableShare * 100).toFixed(0)}% of it can still be terminated or is conditional.` : 'No commitments on file.' },
    { id: 'backlog', label: 'What suppliers have booked', read: grade(backlog?.value, 0.4, 0.1), display: backlog?.reading || '—', graded: fin(backlog?.value),
      rule: 'Median backlog growth on the year across the suppliers on file. Above 40%: adds. Under 10%: replaces.',
      note: 'Orders already placed for hardware and capacity. Shown on Compute → Shortage or glut as well; here it is read for direction only.' },
    { id: 'guidance', label: 'Capex guidance revisions', read: 'open', display: 'not on file', graded: false, rule: 'Not graded.',
      note: 'Capex as reported is on Build-Out, but no history of what each company guided to. A cut or a deferral in guidance would be the earliest sign.' },
    { id: 'tokens-per-task', label: 'Tokens per task', read: 'open', display: 'not measured', graded: false, rule: 'Not graded.',
      note: 'A model that does the same job in fewer tokens is a multiplier that never shows in the price of a token. It would appear here as weak token growth, and be misread as weak demand.' },
  ]
  const graded = tells.filter(t => t.graded && t.read !== 'open'), n = k => graded.filter(t => t.read === k).length
  const verdict = !graded.length ? 'open' : n('adds') > graded.length / 2 ? 'adds' : n('replaces') > graded.length / 2 ? 'replaces' : 'split'

  // ---- defaults for the what-if: the latest current readings, the lab's own margin and serving share
  const latestList = readings.filter(r => r.id.startsWith('list-')).at(-1)
  const model = { e: latestList?.elasticity ?? readings[0]?.elasticity ?? 1.2, s: pass.lab?.s ?? 0.35, margin: sv?.now.gross ?? null, servingShare: sv?.now.servingShare ?? null, eSource: latestList?.label || readings[0]?.label || 'default' }
  const at = (m, e, s) => { const x = effect({ m, e, s, margin: model.margin }); return x && { m, e, s, chips: rnd(x.chips), price: rnd(x.price, 3), revenue: rnd(x.revenue), margin: rnd(x.margin, 3), freed: rnd(freed(x.chips, model.servingShare), 3) } }
  const cases = [fin(be.lab) && { id: 'lab', label: 'Closed lab, as measured', ...at(10, model.e, pass.lab.s) }, { id: 'open', label: 'Open-weight market', ...at(10, model.e, 1) }].filter(Boolean)

  const openRow = readings.filter(r => r.row === 'open'), labRow = readings.filter(r => r.row === 'lab' && fin(r.product))
  const nAbove = xs => xs.filter(r => r.reads === 'adds').length
  const note = [
    `Of ${graded.length} tells that can be graded, ${n('adds')} read that efficiency gains add to chip demand, ${n('replaces')} that they replace it and ${n('mixed')} are mixed.`,
    openRow.length ? `In the open-weight market, where the gain reaches the price, ${nAbove(openRow)} of ${openRow.length} elasticity readings ${nAbove(openRow) === 1 ? 'is' : 'are'} above the break-even of 1.` : '',
    fin(be.lab) ? `${L.name} passes on about ${(pass.lab.s * 100).toFixed(0)}% of its gain, so it needs an elasticity above ${be.lab.toFixed(1)}; ${nAbove(labRow)} of ${labRow.length} readings clear${nAbove(labRow) === 1 ? 's' : ''} that.` : '',
    sv ? `Only ${(sv.now.servingShare * 100).toFixed(0)}% of its compute serves customers; the rest is research, which the equation does not cover.` : '',
  ].filter(Boolean).join(' ')

  return {
    available: true, asOf: today, verdict, note, counts: { graded: graded.length, adds: n('adds'), replaces: n('replaces'), mixed: n('mixed') },
    readings, pass, breakEven: be, arcs, kept, tells, model, cases, lab: L,
    missing: [!report && 'OpenRouter report figures (Research Database)', !elasticity && 'elasticity test', !jevons?.all && 'Jevons tracker', !balance?.signals && 'compute balance'].filter(Boolean),
    notes: [
      'The multiplier itself is not disclosed: the filing defines the term and gives no size, so nothing here estimates it.',
      'Every elasticity reading mixes two things: demand that would have grown at any price, and demand answering a lower price. Year-long readings carry the most of the first, which is why they sit highest. Read the spread, not one number.',
      'The equation covers compute that serves customers. Research compute is not sold by the token; a lab races on it against rivals, and the commitments row is the only reading of it here.',
    ],
    sources: ['Company prospectus (SEC EDGAR)', 'OpenRouter (rankings archive, daily activity, State of AI 2026)', 'Ramp AI Index', 'Vercel AI Gateway', 'SemiAnalysis H100 index and GPU contract rates'],
  }
}

export function createComputeMultipliers({ dir, research, feeds = {}, now = () => Date.now() }) {
  let cache = null
  const safe = async f => { try { return await f?.() } catch { return null } }
  return {
    async get() {
      if (cache && now() - cache.ts < H) return cache.out
      let lab = null
      try { lab = (JSON.parse(fs.readFileSync(path.join(dir, 'src/data/labFinancials.json'), 'utf8')).labs || []).filter(l => l.commitments || (l.quarters || []).length >= 3).sort((a, b) => b.quarters.at(-1).end.localeCompare(a.quarters.at(-1).end))[0] || null } catch { /* no filed lab: the market rows still stand */ }
      const [elasticity, jevons, balance, file] = await Promise.all([safe(feeds.elasticity), safe(feeds.jevons), safe(feeds.balance), safe(() => research?.read(REPORT))])
      const out = build({ lab, elasticity, jevons, balance, report: file?.data || null, today: new Date(now()).toISOString().slice(0, 10) })
      // a feed still warming up would freeze a thin answer for an hour
      if (elasticity && jevons?.all && balance?.signals) cache = { ts: now(), out }
      return out
    },
  }
}
