import test from 'node:test'
import assert from 'node:assert/strict'
import { decompose, annual, norms, equityBridge, build, median, pctile, createProfitsEngine, SERIES } from '../server/profitsEngine.js'
import { whatIf, required, flowRoom, presets } from '../src/lib/profitBridge.js'

const near = (a, b, tol = 1e-9) => Math.abs(a - b) < tol
const one = (d, v) => ({ d, v })
// one made-up quarter that obeys NIPA Table 5.1: net saving + discrepancy = net investment + current account
//   investment 500 private + 100 government; current account −300; household saving 400; government saving −600; discrepancy −50
//   → retained profits = 600 − 300 − 400 + 600 + 50 = 550; dividends 450 → profits 1,000 on GDP of 10,000
const Q = { gdp: 10000, inv: 500, govInv: 100, row: -300, hh: 400, govSave: -600, sd: -50, div: 450, profits: 1000, book: 1100 }
const quarter = (d, over = {}) => Object.fromEntries(Object.entries({ ...Q, ...over }).map(([k, v]) => [k, [one(d, v)]]))
const join = (...qs) => Object.fromEntries(Object.keys(Q).map(k => [k, qs.flatMap(q => q[k])]))

test('profit equation: every term in points of GDP, signed as it enters profits, closing exactly', () => {
  const [r] = decompose(quarter('2026-07-01'))
  assert.deepEqual([r.inv, r.div, r.hh, r.gov, r.row].map(v => +v.toFixed(6)), [5, 4.5, -4, 7, -3])   // gov = its net investment 1 + its deficit 6
  assert.ok(near(r.implied, 9.5)); assert.ok(near(r.actual, 10)); assert.ok(near(r.book, 11))
  assert.ok(near(r.other, 0.5)); assert.ok(near(r.sd, 0.5))                                             // the leftover is BEA's discrepancy, sign flipped
  assert.ok(near(r.inv + r.div + r.hh + r.gov + r.row + r.other, r.actual))
})

test('profit equation: a quarter missing a term is left out, not guessed', () => {
  const s = join(quarter('2026-04-01'), quarter('2026-07-01'))
  s.hh = s.hh.slice(0, 1)
  assert.deepEqual(decompose(s).map(r => r.d), ['2026-04-01'])
  s.sd = []                                                                                             // the discrepancy series is only a cross-check
  assert.equal(decompose(s)[0].sd, null); assert.ok(near(decompose(s)[0].other, 0.5))
})

test('profit equation: medians, percentiles, year averages', () => {
  assert.equal(median([3, 1, 2]), 2); assert.equal(median([4, 1, 2, 3]), 2.5); assert.equal(median([]), null)
  assert.equal(pctile([1, 2, 3, 4], 3), 75); assert.equal(pctile([], 3), null)
  const rows = decompose(join(quarter('2025-01-01'), quarter('2025-04-01', { profits: 1200 }), quarter('2026-01-01', { hh: 200 })))
  const y = annual(rows)
  assert.deepEqual(y.map(r => [r.d, r.n]), [['2025', 2], ['2026', 1]])
  assert.ok(near(y[0].actual, 11))
  const n = norms(rows)
  assert.equal(n.hh.hi.d, '2026-01-01')                                                                 // least saving is the most supportive quarter
  assert.ok(near(n.hh.now, -2)); assert.ok(near(n.hh.median, -4))
  assert.equal(norms(rows, '2026-01-01').actual.pct, 100)
})

test('profit equation: equity value ÷ GDP = profit share × multiple, and the split of the gap sums to one', () => {
  const qs = Array.from({ length: 44 }, (_, i) => quarter(`${1980 + Math.floor(i / 4)}-${['01', '04', '07', '10'][i % 4]}-01`, i === 43 ? { profits: 1500, div: 950 } : {}))
  const rows = decompose(join(...qs))
  const eq = equityBridge(rows, rows.map((r, i) => one(r.d, (i === 43 ? 45000 : 12000) * 1000)))        // $M: 12× profits, then 30× at the end
  assert.ok(near(eq.now.multiple, 30)); assert.ok(near(eq.now.share, 15)); assert.ok(near(eq.now.mvGdp, 4.5))
  assert.ok(near(eq.now.mvGdp, eq.now.share / 100 * eq.now.multiple))
  assert.ok(near(eq.median.multiple, 12)); assert.ok(near(eq.reference, 1.2))
  assert.ok(near(eq.split.share + eq.split.multiple, 1))
  assert.ok(near(eq.split.share, Math.log(1.5) / Math.log(3.75)))
  assert.equal(equityBridge(rows.slice(0, 10), []), null)
})

test('profit equation: the built answer keeps the fields its other readers use', async () => {
  const qs = Array.from({ length: 100 }, (_, i) => quarter(`${2002 + Math.floor(i / 4)}-${['01', '04', '07', '10'][i % 4]}-01`, i >= 95 ? { govSave: -700, profits: 1100 } : {}))   // 25 years: the engine only caches a long history
  const s = join(...qs)
  const o = build({ ...s, equity: s.gdp.map(x => one(x.d, 2e7)) }, Date.parse('2026-12-19T00:00:00Z'))
  assert.equal(o.latest.actual, 11); assert.equal(o.latest.gov, 8); assert.equal(o.latest.resid, o.latest.other)
  assert.equal(o.impulse, 0)                                                                            // same deficit and saving as four quarters ago
  assert.equal(o.verdict.label, 'Profit Engines Neutral'); assert.match(o.verdict.color, /^#/)
  assert.equal(o.largest, 'gov'); assert.equal(o.pct, 100); assert.equal(o.quarterly.length, 16)
  assert.equal(o.identity.closesWithin, 0)                                                              // leftover = published discrepancy in every quarter
  assert.equal(o.annual.at(-1).n, 4); assert.equal(o.avg4.actual, 11)
  assert.equal(build({ gdp: [] }).error, 'insufficient data')
  let calls = 0
  const eng = createProfitsEngine({ fred: async id => { calls++; return id === SERIES.equity ? [] : s[Object.keys(SERIES).find(k => SERIES[k] === id)] } })
  const a = await eng.get(); await eng.get()
  assert.equal(a.equity, null); assert.equal(calls, Object.keys(SERIES).length)                         // second call served from cache
  await eng.get({ refresh: true }); assert.equal(calls, 2 * Object.keys(SERIES).length)
})

test('profit bridge: a change in the flows moves profits one for one, all else equal', () => {
  const base = { share: 12, multiple: 27, mvGdp: 3.24 }
  const w = whatIf(base, { deficit: -2, saving: 1 })
  assert.equal(w.delta, -3); assert.equal(w.share, 9); assert.ok(near(w.change, -0.25))
  assert.ok(near(w.mvGdp, 2.43)); assert.ok(near(w.multipleToHold, 36))
  assert.equal(whatIf(base).change, 0)
  assert.equal(whatIf(base, { deficit: -12 }).multipleToHold, null)                                     // no profits left: no multiple holds the value
  assert.equal(whatIf(null), null)
})

test('profit bridge: the earnings path is carried to the adjusted measure by its end ÷ base ratio', () => {
  const engine = { latest: { actual: 12 }, avg4: { actual: 11.6 }, annual: [{ d: '2025', n: 4, actual: 11 }, { d: '2026', n: 3, actual: 11.8 }], norms: { actual: { hi: { v: 12 } } } }
  const r = required(engine, { baseYear: 2025, endYear: 2030, baseShare: 10, endShare: 15 })
  assert.ok(near(r.ratio, 1.5)); assert.ok(near(r.base, 11)); assert.ok(near(r.end, 16.5)); assert.ok(near(r.rise, 4.5)); assert.equal(r.baseIsYear, true)
  const part = required(engine, { baseYear: 2026, endYear: 2031, baseShare: 10, endShare: 15 })         // base year not complete: the last four quarters stand in
  assert.ok(near(part.base, 11.6)); assert.equal(part.baseIsYear, false)
  assert.equal(required(engine, null), null); assert.equal(required(engine, { baseShare: 0, endShare: 1 }), null)
})

test('profit bridge: flows in everyday signs, and the preset cases', () => {
  const engine = { norms: { gov: { now: 7.4, hi: { v: 25.9, d: '2020-04-01' } }, hh: { now: -2.9, hi: { v: -1.3, d: '2005-07-01' } }, inv: { now: 4.8, hi: { v: 13.4, d: '1950-10-01' } }, row: { now: -4.4, hi: { v: 4, d: '1947-07-01' } }, div: { now: 6.7, hi: { v: 8.2, d: '2021-10-01' } } },
    recent: { gov: { median: 5.6 }, hh: { median: -4.3 }, inv: { median: 4.8 }, row: { median: -2.8 }, div: { median: 5 } } }
  const rows = Object.fromEntries(flowRoom(engine).map(f => [f.key, f]))
  assert.ok(near(rows.hh.now, 2.9)); assert.ok(near(rows.hh.median, 4.3)); assert.ok(near(rows.hh.best, 1.3))   // saving shown as a positive number
  assert.ok(near(rows.hh.room, 1.6)); assert.ok(near(rows.hh.toMedian, -1.4))                                    // back to median costs profits 1.4 points
  assert.ok(near(rows.gov.toMedian, -1.8))
  const p = Object.fromEntries(presets(engine).map(x => [x.id, x.d]))
  assert.ok(near(p.deficit.deficit, -1.8)); assert.ok(near(p.saving.saving, 1.4)); assert.ok(near(p.trade.external, 2.2))
  const base = { share: 12, multiple: 27, mvGdp: 3.24 }
  assert.ok(near(whatIf(base, p.both).delta, -3.2))
  assert.deepEqual(presets(null), []); assert.deepEqual(flowRoom({}), [])
})
