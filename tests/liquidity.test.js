import { test } from 'node:test'
import assert from 'node:assert/strict'
import { realizedVol, maxOver, buildLiquidity, leadTest, tailFill, summarize, fciSplit, GAUGES, LAYERS, csvObjects, periodEnd, bisSeries, cycleIndex, CYCLE_WEEKS } from '../server/liquidity.js'
import { fridays } from '../server/crossAsset.js'

test('realized volatility is the standard deviation of the last 20 daily changes, in basis points', () => {
  const daily = Array.from({ length: 40 }, (_, k) => ({ d: `2026-01-${String(k + 1).padStart(2, '0')}`.replace(/-(3\d|4\d)$/, m => `-${m.slice(1)}`), v: 4 + (k % 2 ? 0.05 : 0) }))
    .map((r, k) => ({ d: new Date(Date.UTC(2026, 0, 1 + k)).toISOString().slice(0, 10), v: r.v }))
  const v = realizedVol(daily, ['2026-01-10', '2026-02-09'])
  assert.equal(v[0], null)                                   // fewer than 20 changes so far
  assert.ok(Math.abs(v[1] - 5.13) < 0.05, `${v[1]}`)        // alternating ±5 bp
})

test('a facility drawn for a day still shows for four weeks', () => {
  const daily = [{ d: '2026-03-02', v: 0 }, { d: '2026-03-03', v: 30 }, { d: '2026-03-04', v: 0 }, { d: '2026-04-20', v: 0 }]
  assert.deepEqual(maxOver(daily, ['2026-03-06', '2026-03-27', '2026-04-24']), [30, 30, 0])
})

// a synthetic system where everything eases steadily, with some noise
function easing(n) {
  const wob = k => 1 + 0.01 * Math.sin(k * 1.7), up = k => 1 + k * 0.003, w = {}
  const series = (f) => Array.from({ length: n }, (_, k) => f(k))
  Object.assign(w, {
    WALCL: series(k => 7e6 * up(k) * wob(k)), WTREGEN: series(k => 7e5 / up(k) * wob(k)), WLRRAL: series(k => 3e5 / up(k) * wob(k)),
    WRESBAL: series(() => 3.5e6), TLAACBW027SBOG: series(() => 24000), RRPONTSYD: series(() => 400), WSHOTSL: series(k => 4e6 * up(k)), WSHOMCB: series(() => 2e6),
    WLCFLPCL: series(() => 1000), SWPT: series(() => 0), RPONTTLD_max4: series(() => 0), SOFR: series(() => 4), IORB: series(() => 4.1), IOER: series(() => null),
    SOFR1: series(k => 3.95), SOFR99: series(k => 4.2 - k * 0.0005 * wob(k)), SOFRVOL: series(k => 2000 * up(k) * wob(k)),
    M2SL: series(k => 20000 * (1 + k * 0.0015)), CPIAUCSL: series(k => 300 * (1 + k * 0.0004)), TOTLL: series(k => 12000 * (1 + k * 0.0012)), DPSACBW027SBOG: series(k => 17000 * (1 + k * 0.001)),
    DRTSCILM: series(() => -5), THREEFYTP10: series(k => 1 - k * 0.002 * wob(k)), rateVol: series(k => 6 - k * 0.01 * wob(k)),
    BAMLC0A0CM: series(k => 1.2 - k * 0.001 * wob(k)), BAMLH0A0HYM2: series(k => 4 - k * 0.003 * wob(k)), BAA10Y: series(k => 2 - k * 0.002 * wob(k)), NFCI: series(k => -0.3 - k * 0.002 * wob(k)),
    DTWEXBGS: series(k => 120 / up(k) * wob(k)), ECBASSETSW: series(k => 6e6 * up(k)), DEXUSEU: series(() => 1.1), JPNASSETS: series(k => 7e6 * up(k)), DEXJPUS: series(() => 150),
    EFFR: series(() => 4.02), WSHOBL: series(k => 2e5 * up(k)), NFCILEVERAGE: series(() => -0.4), NFCIRISK: series(() => -0.5), VIXCLS: series(() => 13),
    FCIG: series(() => -0.6), OFRFSI: series(() => -2), HFLEV: series(() => 20), HFLEVCHG: series(() => 2), SCOOSHF: series(() => 15),
    PBOC: series(k => 6000 * up(k)), BOE: series(k => 1000 * up(k)), TCDEBT: series(() => 200000),
  })
  return w
}

test('when every gauge eases, most grade expanding and the composite is positive', () => {
  const n = 260, weeks = fridays('2020-01-03', '2025-12-31').slice(0, n)
  const L = buildLiquidity(easing(n), weeks)
  assert.ok(L.composite[L.i] > 0.3, `composite ${L.composite[L.i]}`)
  const grades = Object.fromEntries(L.gauges.map(q => [q.g.id, q.gradeAt(L.i)]))
  assert.equal(grades.reserveShare, 'expanding')            // 3,500 / 24,000 = 14.6%
  assert.equal(grades.rrpBuffer, 'expanding')
  assert.equal(grades.sofrIorb, 'expanding')                // 10 bp under the reserve rate
  assert.equal(grades.standards, 'expanding')
  assert.equal(grades.facilities, 'expanding')
  assert.equal(grades.realM2, 'expanding')                  // money ~8% a year against prices ~2%
  for (const id of ['dollar', 'baa', 'nfci']) assert.notEqual(grades[id], 'contracting', id)
})

test('every gauge belongs to a layer, and every layer has a gauge', () => {
  const layers = new Set(LAYERS.map(l => l[0]))
  for (const g of GAUGES) assert.ok(layers.has(g.layer), g.id)
  for (const l of layers) assert.ok(GAUGES.some(g => g.layer === l), l)
  for (const g of GAUGES.filter(g => g.kind === 'flow')) assert.ok([1, -1].includes(g.sign), g.id)
  for (const g of GAUGES.filter(g => g.kind === 'level')) assert.equal(typeof g.grade, 'function', g.id)
})

test('the lead test sorts forward returns by composite band', () => {
  const comp = Array.from({ length: 200 }, (_, k) => (k < 100 ? 1 : -1))
  const spx = Array.from({ length: 200 }, (_, k) => (k < 113 ? 100 * 1.01 ** k : 100 * 1.01 ** 113 * 0.995 ** (k - 113)))
  const t = leadTest(comp, spx, [13])[13]
  assert.equal(t.bands[0].label.startsWith('Easier'), true)
  assert.ok(t.bands[0].median > 0 && t.bands[2].median < 0)
  assert.equal(t.bands[1].weeks, 0)
})

test('a late release is carried four weeks at most, and only at the end of a series', () => {
  assert.deepEqual(tailFill([1, 2, null, null]), [1, 2, 2, 2])
  assert.deepEqual(tailFill([1, null, 3, null]), [1, null, 3, 3])                 // a gap in the middle is left alone
  assert.deepEqual(tailFill([1, null, null, null, null, null]), [1, null, null, null, null, null])   // five weeks: stopped, not late
  assert.deepEqual(tailFill([null, null]), [null, null])
  const x = [1, 2, 3]
  assert.equal(tailFill(x), x)                                                    // nothing to carry
})

test('the new gauges grade as their rules say, and a quarterly figure is graded on its change', () => {
  const n = 260, weeks = fridays('2020-01-03', '2025-12-31').slice(0, n), w = easing(n)
  let g = Object.fromEntries(buildLiquidity(w, weeks).gauges.map(q => [q.g.id, q.gradeAt(n - 1)]))
  assert.equal(g.effrIorb, 'expanding')                     // fed funds 8 bp under the reserve rate
  assert.deepEqual([g.fciG, g.ofrFsi, g.nfciLeverage, g.vix, g.dealerLeverage], ['expanding', 'expanding', 'expanding', 'expanding', 'expanding'])
  assert.equal(g.hfLeverage, 'expanding')                   // up two turns on the quarter
  w.HFLEVCHG = w.HFLEVCHG.map(() => -4.5); w.EFFR = w.EFFR.map(() => 4.09); w.VIXCLS = w.VIXCLS.map(() => 30)
  g = Object.fromEntries(buildLiquidity(w, weeks).gauges.map(q => [q.g.id, q.gradeAt(n - 1)]))
  assert.deepEqual([g.hfLeverage, g.effrIorb, g.vix], ['contracting', 'contracting', 'contracting'])   // same level of leverage, now a cut; fed funds 1 bp under
})

test('the Cockpit summary reads the plumbing and conditions separately', () => {
  const G = (id, grade) => ({ id, grade })
  const s = summarize([G('sofrIorb', 'contracting'), G('effrIorb', 'contracting'), G('repoDispersion', 'neutral'), G('reserveShare', 'neutral'), G('rrpBuffer', 'contracting'), G('facilities', 'contracting'), G('billBuying', 'expanding'), G('tga', 'neutral'),
    G('fciG', 'expanding'), G('ofrFsi', 'expanding'), G('nfciLeverage', 'neutral'), G('nfciRisk', 'expanding'), G('vix', 'neutral'),
    G('nfci', 'contracting'), G('hySpread', 'contracting'), G('igSpread', 'contracting'), G('dollar', 'contracting'), G('rateVol', 'contracting'), G('hfLeverage', 'contracting'), G('dealerLeverage', 'none')])
  assert.deepEqual([s.plumbing.verdict, s.plumbing.tight, s.plumbing.n], ['tight', 4, 8])              // half read scarce
  assert.deepEqual([s.conditions.level, s.conditions.direction], ['loose', 'tightening'])              // easy by level, tightening by direction
  assert.deepEqual(s.leverage, [{ id: 'hfLeverage', grade: 'contracting' }])                           // an ungraded gauge is left out
  assert.equal(summarize([G('sofrIorb', 'neutral'), G('effrIorb', 'expanding'), G('rrpBuffer', 'contracting'), G('reserveShare', 'neutral')]).plumbing.verdict, 'tightening')   // one in four
  assert.equal(summarize([G('sofrIorb', 'expanding'), G('effrIorb', 'expanding')]).plumbing.verdict, 'calm')
  assert.equal(summarize([G('sofrIorb', 'contracting'), G('effrIorb', 'contracting'), G('rrpBuffer', 'contracting'), G('reserveShare', 'contracting')]).plumbing.verdict, 'strained')
  assert.deepEqual([summarize([]).plumbing.verdict, summarize([]).conditions.level], ['unread', 'unread'])
})

test('the Fed\'s index splits into what rates did and what markets did', () => {
  const f = fciSplit([{ d: '2026-09-30', total: -0.5, parts: {} }, { d: '2026-10-30', total: -0.669, parts: { FFR: -0.022, '10Yr Treasury': -0.003, 'Mortgage Rate': 0.117, BBB: -0.016, 'Stock Market': -0.643, 'House Prices': -0.007, Dollar: -0.095 } }])
  assert.deepEqual([f.d, f.total, f.rates, f.markets], ['2026-10-30', -0.669, 0.092, -0.761])
  assert.equal(fciSplit([]), null)
})

test('BIS csv: quoted fields with commas, periods to the day they end, areas summed only when all report', () => {
  const rows = csvObjects('REF_AREA,TITLE,TIME_PERIOD,OBS_VALUE\r\nCN,"China, assets ""total""",2026-09,7532.2\nGB,"UK, assets",2026-09,1078.6\nCN,"China",2026-10,\n')
  assert.equal(rows.length, 3)
  assert.equal(rows[0].TITLE, 'China, assets "total"')
  assert.equal(periodEnd('2026-09'), '2026-09-30')
  assert.equal(periodEnd('2024-02'), '2024-02-29')
  assert.equal(periodEnd('2026-Q2'), '2026-06-30')
  const s = bisSeries(rows, 'REF_AREA', ['CN', 'GB'])
  assert.deepEqual(s.CN, [{ d: '2026-09-30', v: 7532.2 }])            // a blank value is not a zero
  assert.deepEqual(s.SUM, [{ d: '2026-09-30', v: 7532.2 + 1078.6 }])
})

test('the five-bank total adds the PBoC and BoE, and the refinancing ratio is debt over it', () => {
  const n = 260, weeks = fridays('2020-01-03', '2025-12-31').slice(0, n)
  const L = buildLiquidity(easing(n), weeks), q = id => L.gauges.find(g => g.g.id === id)
  const cb = q('globalCB').x[L.i]
  const three = 7e6 * (1 + (n - 1) * 0.003) * (1 + 0.01 * Math.sin((n - 1) * 1.7)) / 1000 + 6e6 * (1 + (n - 1) * 0.003) / 1000 * 1.1 + 7e6 * (1 + (n - 1) * 0.003) * 0.1 / 150
  assert.ok(Math.abs(cb - three - 7000 * (1 + (n - 1) * 0.003)) < 1, `${cb}`)
  assert.ok(Math.abs(q('debtLiquidity').x[L.i] - 200000 / cb) < 1e-9)
  assert.equal(q('debtLiquidity').gradeAt(L.i), 'expanding')          // flat debt, growing central banks
  assert.equal(q('debtLiquidity').g.composite, false)
})

test('the cycle index is 0-100 without hindsight, and the fitted wave finds a planted cycle', () => {
  const n = 1200, weeks = fridays('2000-01-07', '2030-12-31').slice(0, n), P = CYCLE_WEEKS
  const wave = k => Math.sin((2 * Math.PI * k) / P)
  const L = { gauges: [
    { g: { id: 'globalCB', layer: 'global' }, zs: weeks.map((_, k) => wave(k)), compZ: weeks.map((_, k) => wave(k)) },
    { g: { id: 'dollar', layer: 'global' }, zs: weeks.map((_, k) => wave(k)), compZ: null },
    ...['money', 'credit', 'treasuries'].map(layer => ({ g: { id: layer, layer }, compZ: weeks.map((_, k) => wave(k) + 0.1 * Math.sin(k)) })),
  ] }
  const out = cycleIndex(L, weeks)
  const vals = out.history.map(r => r[1]).filter(v => v != null)
  assert.ok(vals.every(v => v >= 0 && v <= 100))
  assert.equal(out.history.find(r => r[1] != null)[0], weeks[25 + 156])   // 26 weeks to smooth, three years to rank against
  assert.ok(out.cycle.r2 > 0.6, `r2 ${out.cycle.r2}`)
  assert.equal(out.cycle.periodWeeks, P)
  // the planted wave (lagged ~13 weeks by smoothing) peaks a quarter cycle after each zero crossing
  const kPeak = n - 1 + out.cycle.weeksToPeak, phase = (((kPeak - 13) % P) + P) % P
  assert.ok(Math.abs(phase - P / 4) <= 8, `peak phase ${phase}`)
  // the projection runs past the last week
  assert.ok(out.history.at(-1)[0] > weeks.at(-1) && out.history.at(-1)[1] === null)
})
