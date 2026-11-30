import test from 'node:test'
import assert from 'node:assert/strict'
import { monthsBetween, addMonths, monthlyRate, labHistory, combined, trailing, glidePaths, against, intensity } from '../server/bullCase.js'
import { chipLadder, rentShare, rentSeries, forwardPerKwh, impliedTokens } from '../server/kwhLadder.js'

const near = (a, b, tol = 1e-3) => Math.abs(a - b) < tol

test('bull case: months, and the monthly rate that joins two run-rates', () => {
  assert.equal(monthsBetween('2026-10', '2027-12'), 14)
  assert.equal(addMonths('2026-10', 3), '2027-01')
  assert.ok(near(monthlyRate(136, 1000, 14), 0.1532))          // (1000 ÷ 136)^(1/14) − 1
  assert.ok(near(monthlyRate(100, 200, 12), 2 ** (1 / 12) - 1))
  assert.equal(monthlyRate(0, 10, 3), null)
})

test('bull case: lab history keeps one figure a month, the company\'s own over press; the sum carries a lab three months at most', () => {
  const rows = [
    { entity: 'A', asOf: '2026-05', usd: 47e9, sourceType: 'company' }, { entity: 'A', asOf: '2026-05', usd: 50e9, sourceType: 'press' },
    { entity: 'A', asOf: '2026-07', usd: 65e9, sourceType: 'press' }, { entity: 'A', asOf: '2026-10', usd: 81e9, sourceType: 'company' },
    { entity: 'B', asOf: '2025-12', usd: 20e9, sourceType: 'company' }, { entity: 'B', asOf: '2026-08', usd: 40e9, sourceType: 'press' }, { entity: 'B', asOf: '2026-10', usd: 50e9, sourceType: 'press' },
    { entity: 'C', asOf: '2026-10', usd: 9e9, sourceType: 'company' },
  ]
  const h = labHistory(rows, ['A', 'B'])
  assert.deepEqual(h.A.map(p => [p.d, p.v]), [['2026-05', 47], ['2026-07', 65], ['2026-10', 81]])
  const sum = combined(h, ['A', 'B'])
  // May and July have no B figure within three months (December is five and seven months back); August carries A from July
  assert.deepEqual(sum.map(p => [p.d, p.v, p.carried]), [['2026-08', 105, true], ['2026-10', 131, false]])
  const t = trailing(sum)
  assert.deepEqual([t.from, t.to, t.months], ['2026-08', '2026-10', 2])
  assert.ok(near(t.monthly, Math.sqrt(131 / 105) - 1))
  // a stale start is passed over: with August's A figure three months old, there is no fresh point to measure from
  assert.equal(trailing([{ d: '2026-08', v: 105, parts: { A: { d: '2026-05' }, B: { d: '2026-08' } } }, { d: '2026-10', v: 131, parts: { A: { d: '2026-10' }, B: { d: '2026-10' } } }]), null)
})

test('bull case: each path is the endpoints joined at a constant rate, and a later figure is read against it', () => {
  const start = { d: '2026-10', v: 136 }
  const [band, base] = glidePaths(start, '2027-12', [{ id: 'buy', low: 200, high: 300 }, { id: 'base', value: 1000 }])
  assert.equal(base.points.length, 15)
  assert.deepEqual([base.points[0], base.points.at(-1)], [{ d: '2026-10', v: 136 }, { d: '2027-12', v: 1000 }])
  assert.ok(near(base.points[7].v, Math.sqrt(136 * 1000), 0.1))                // halfway in months is the geometric mean
  assert.ok(near(band.monthlyLow, 0.0279) && near(band.monthlyHigh, 0.0581))
  assert.equal(against({ d: '2026-10', v: 131 }, start, base, '2027-12'), null) // nothing disclosed after the start yet
  assert.ok(near(against({ d: '2027-05', v: 300 }, start, base, '2027-12'), 300 / Math.sqrt(136 * 1000)))
})

test('bull case: the intensity ladder turns spend per person into people needed for the target', () => {
  const I = { wagePool: 30e12, shareOfWagesForTrillion: 0.03, users: 50000, perUserYear: 20e6, perPersonYear: [{ label: 'route', low: 20e6, high: 20e6 }, { label: 'measured', low: 3.6e6, high: 4.8e6 }], shareOfOpex: [{ label: 'big', share: 0.54 }, { label: 'small', share: 0.001 }] }
  const ramp = { table: { 'AI spend per employee per month: Median firm paying for AI': { latest: 16.32 }, 'AI spend per employee per month: Top 1% of firms paying for AI': { latest: 10199.2 }, 'AI share of business spend (excluding payroll)': { latest: 5.43 } } }
  const r = intensity(I, ramp)
  assert.deepEqual(r.rungs.map(x => x.source), ['Ramp', 'Ramp', 'letter', 'letter'])        // sorted by spend
  assert.equal(Math.round(r.rungs[0].low), 196)                                              // $16.32 × 12
  assert.equal(r.rungs.at(-1).people.low, 50000)
  assert.deepEqual(r.rungs[2].people, { low: 208333, high: 277778 })                         // a range of spend is a range of people
  assert.deepEqual(r.routes.map(x => x.usd), [0.9e12, 1e12])
  assert.deepEqual(r.opex.map(x => x.label.slice(0, 5)), ['small', 'Ramp ', 'big'])
  assert.equal(intensity(I, null).rungs.length, 2)                                           // without Ramp the letter's rungs stand alone
})

test('kwh ladder: a GPU-hour splits into power, hosting and the owner\'s take, per hour and per kWh at the wall', () => {
  const A = { pue: 1.3, electricityUsdPerKwh: 0.08, hostingUsdPerGpuHour: 0.25, utilization: 0.7 }
  const c = chipLadder({ key: 'b200', name: 'B200', tdpW: 1000, rental: { contract: { v: 6.35 }, spot: { v: 10 } }, throughput: { max: { tps: 9802 } } }, A, 0.3)
  assert.equal(c.kw, 1.3)
  assert.deepEqual([c.perHour.electricity, c.perHour.hosting, c.perHour.ownerTake], [0.104, 0.25, 5.996])
  assert.deepEqual([c.perKwh.rentContract, c.perKwh.rentSpot, c.perKwh.electricity], [4.885, 7.692, 0.08])
  assert.equal(c.perHour.tokenRevenue, 7.41)                                    // 9,802 tokens/s × 3,600 × 70% ÷ 1e6 × $0.30
  assert.equal(c.tokensPerKwhM, 27.1)                                           // flat out: 35.3M tokens an hour ÷ 1.3 kW
  assert.deepEqual(rentShare(c.perKwh.rentContract, { older: 2.4, recent: 11 }), { older: 2.035, recent: 0.444 })
  assert.equal(chipLadder({ key: 'x', tdpW: 700, rental: { spot: { v: 3 } } }, A, 0.3), null)   // no contract price: no row
  const noRun = chipLadder({ key: 'a100', name: 'A100', tdpW: 400, rental: { contract: { v: 1.67 } } }, A, 0.3)
  assert.deepEqual([noRun.perKwh.tokenRevenue, noRun.tokensPerKwhM], [null, null])
})

test('kwh ladder: rent over time and forward, and the tokens the letter\'s figure implies', () => {
  assert.deepEqual(rentSeries([{ date: '2026-11-29', h100: 3.47, b200: 6.35 }, { date: '2026-11-30' }], { h100: 0.91, b200: 1.3 }), [{ d: '2026-11-29', h100: 3.81, b200: 4.88 }])
  const f = forwardPerKwh({ chips: [{ id: 'h100', index: { d: '2026-11-29', v: 3.2 }, months: [{ month: '2026-12', implied: 3.12, band: [2.8, 3.3] }, { month: '2027-01', implied: null }] }, { id: 'zz', months: [{ month: '2026-12', implied: 1 }] }] }, { h100: 0.91 })
  assert.deepEqual(Object.keys(f), ['h100'])
  assert.deepEqual(f.h100.months, [{ month: '2026-12', perHour: 3.12, perKwh: 3.43, band: [3.08, 3.63] }])
  assert.deepEqual(impliedTokens({ older: 2.4, recent: 11 }, [{ name: 'Lab', avgPrice: 0.8257 }, { name: 'Free', avgPrice: 0 }]), [{ lab: 'Lab', pricePerM: 0.8257, older: 2.9, recent: 13.3 }])
})
