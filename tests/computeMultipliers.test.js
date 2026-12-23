import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { effect, breakEven, arcElasticity, passThrough, freed, presets } from '../src/lib/multiplierModel.js'
import { quarterArcs, labBlock, build } from '../server/computeMultipliers.js'
import check from '../server/tensions/checks/compute-multipliers.js'

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`)
const LAB = JSON.parse(fs.readFileSync(new URL('../src/data/labFinancials.json', import.meta.url), 'utf8')).labs[0]

test('a multiplier adds to chip demand only above the break-even', () => {
  // ten times the efficiency, fully passed on, elasticity 1.2: about 1.6 times the chips
  const full = effect({ m: 10, e: 1.2, s: 1 })
  near(full.chips, 10 ** 0.2); near(full.price, 0.1, 1e-9); near(full.revenue, 10 ** 0.2); assert.equal(full.reads, 'adds')
  // the same gain with half of it kept: fewer chips
  const half = effect({ m: 10, e: 1.2, s: 0.5 })
  near(half.chips, 10 ** -0.4); assert.equal(half.reads, 'replaces')
  // at the break-even nothing moves
  near(effect({ m: 7, e: breakEven(0.4), s: 0.4 }).chips, 1, 1e-9)
  assert.equal(effect({ m: 7, e: 2.5, s: 0.4 }).reads, 'even')
  assert.equal(breakEven(0), Infinity)
  // nothing passed on: price and tokens unchanged, chips fall by the whole multiplier, margin widens
  const kept = effect({ m: 4, e: 3, s: 0, margin: 0.6 })
  near(kept.chips, 0.25, 1e-9); near(kept.tokens, 1, 1e-9); near(kept.margin, 0.9, 1e-9)
  // fully passed on: the margin is unchanged
  near(effect({ m: 4, e: 3, s: 1, margin: 0.6 }).margin, 0.6, 1e-9)
  assert.equal(effect({ m: 0, e: 1, s: 1 }), null)
})

test('elasticity, pass-through and freed chips', () => {
  near(arcElasticity(1, 4, 1, 0.5), 2, 1e-9)
  assert.equal(arcElasticity(1, 2, 1, 0.97), null)          // the price barely moved
  near(arcElasticity(1, 2, 1, 0.97, 0.01), Math.log(2) / -Math.log(0.97), 1e-9)
  near(passThrough(0.5, 0.25), 0.5, 1e-9)                    // price halved, cost quartered
  assert.equal(passThrough(0.5, 1.2), null)                  // cost did not fall
  near(freed(0.5, 0.26), 0.13, 1e-9); assert.ok(freed(3, 0.26) < 0)
  assert.ok(presets({ e: 2, s: 0.3 }).every(p => effect(p)))
})

test('quarter arcs skip a quarter whose price barely moved and mark the running one', () => {
  const s = [
    { d: '2026-05-10', tokens: 10, price: 1.00 }, { d: '2026-06-09', tokens: 16, price: 0.95 },
    { d: '2026-09-28', tokens: 64, price: 0.475 }, { d: '2026-12-22', tokens: 128, price: 0.38 },
  ]
  const a = quarterArcs(s, '2026-12-23')
  assert.deepEqual(a.map(x => x.quarter), ['2026 Q2', '2026 Q3', '2026 Q4'])
  assert.equal(a[0].elasticity, null)                         // −5% is under the 10% floor
  near(a[1].elasticity, 2, 0.01); assert.equal(a[1].toDate, false)
  near(a[2].elasticity, Math.log(2) / -Math.log(0.8), 0.01); assert.equal(a[2].toDate, true)
  assert.deepEqual(quarterArcs([]), [])
})

test('the filed lab: ratios, the serving split and commitments against the bill', () => {
  const L = labBlock(LAB)
  const q = LAB.quarters, last = q.at(-1)
  near(L.span.revenue, last.revenue / q[0].revenue, 0.06); near(L.span.compute, last.compute / q[0].compute, 0.06)
  assert.equal(L.latest.label, last.label)
  assert.equal(L.serving.now.kind, L.serving.ago.kind)
  near(L.serving.ratio, (L.serving.now.revenue / L.serving.now.costOfRevenue) / (L.serving.ago.revenue / L.serving.ago.costOfRevenue), 0.01)
  const c = LAB.commitments
  // the filing's total is its table plus the four amounts it lists outside the table
  near((c.tableTotal + c.shortTerm + c.leasesNotCommenced + c.subsequent + c.subsequentShortTerm) / c.aggregate, 1, 0.001)
  assert.equal(c.total.reduce((a, b) => a + b, 0), c.tableTotal)
  c.years.forEach((_, i) => assert.equal(c.operatingLeases[i] + c.financeLeases[i] + c.purchase[i], c.total[i]))
  near(L.commitments.years, c.aggregate / (last.compute * 4), 0.06); near(L.commitments.next12Ratio, c.next12Months / (last.compute * 4), 0.01)
  assert.equal(labBlock({ quarters: [] }), null)
})

const FEEDS = (over = {}) => ({
  lab: LAB, today: '2026-12-23',
  elasticity: { series: [{ d: '2026-06-09', tokens: 10, price: 1 }, { d: '2026-09-28', tokens: 40, price: 0.5 }, { d: '2026-12-22', tokens: 100, price: 0.32 }], reads: [{ id: 'business', elasticity: -0.84, span: 'a month', n: '5 months' }, { id: 'gateway', elasticity: -0.45, span: 'x', n: '75 lab-periods' }] },
  jevons: { all: { beta: -0.76, r2: 0.45, from: '2026-10-26', to: '2026-12-21', days: 57, fitDays: 57 } },
  balance: { signals: [{ id: 'h100-contract', value: 0.3, reading: '+30%' }, { id: 'a100-contract', value: 0.21, reading: '+21%' }, { id: 'backlog', value: 1.32, reading: '+132%' }] },
  report: { jevons: { from: '2026-01-05', to: '2026-11-23', open: { tokensMultiple: 123, priceChange: -0.79 }, closed: { tokensMultiple: 15, priceChange: -0.58 } } },
  ...over,
})

test('build: readings sit on their market row, the lab pass-through is computed, tells follow their rules', () => {
  const o = build(FEEDS())
  assert.ok(o.readings.filter(r => r.row === 'open').every(r => r.passThrough === 1))
  const s = o.pass.lab.s
  assert.ok(s > 0.2 && s < 0.5, `lab pass-through ${s}`)
  assert.ok(o.pass.lab.band[0] < s && s < o.pass.lab.band[1])
  near(o.breakEven.lab, 1 / s, 0.06)
  for (const r of o.readings) near(r.product, r.passThrough * r.elasticity, 0.02)
  const tell = id => o.tells.find(t => t.id === id)
  assert.equal(tell('open-elasticity').read, 'mixed')         // 0.76 below 1, the latest quarter above
  assert.equal(tell('lab-elasticity').read, 'mixed')          // business below the lab's break-even, the year above
  assert.equal(tell('old-chips').read, 'adds'); assert.equal(tell('signed').read, 'adds'); assert.equal(tell('backlog').read, 'adds')
  assert.equal(tell('guidance').graded, false); assert.equal(tell('tokens-per-task').graded, false)
  assert.deepEqual(o.counts, { graded: 5, adds: 3, replaces: 0, mixed: 2 }); assert.equal(o.verdict, 'adds')
  assert.equal(o.missing.length, 0)
})

test('build: the grades flip when the readings do, and missing inputs drop rows instead of inventing them', () => {
  const glut = build(FEEDS({
    jevons: { all: { beta: -0.5, r2: 0.5, days: 57 } },
    elasticity: { series: [{ d: '2026-06-09', tokens: 10, price: 1 }, { d: '2026-09-28', tokens: 12, price: 0.5 }, { d: '2026-12-22', tokens: 14, price: 0.3 }], reads: [{ id: 'business', elasticity: -0.3 }] },
    balance: { signals: [{ id: 'a100-contract', value: -0.3, reading: '−30%' }, { id: 'backlog', value: 0.05, reading: '+5%' }] },
    report: { jevons: { open: { tokensMultiple: 2, priceChange: -0.79 }, closed: { tokensMultiple: 1.5, priceChange: -0.58 } } },
  }))
  const t = id => glut.tells.find(x => x.id === id).read
  assert.equal(t('open-elasticity'), 'replaces'); assert.equal(t('lab-elasticity'), 'replaces'); assert.equal(t('old-chips'), 'replaces'); assert.equal(t('backlog'), 'replaces')
  assert.equal(t('signed'), 'adds')                           // the filing has not changed
  assert.equal(glut.verdict, 'replaces')

  const bare = build(FEEDS({ report: null, balance: null }))
  assert.equal(bare.pass.lab.s, null); assert.equal(bare.breakEven.lab, null)
  assert.ok(bare.readings.every(r => !r.id.startsWith('report-')))
  assert.equal(bare.tells.find(x => x.id === 'lab-elasticity').graded, false)
  assert.equal(bare.tells.find(x => x.id === 'old-chips').read, 'open')
  assert.ok(bare.missing.length >= 2)
})

test('the Tensions check counts "replaces" rows and survives a missing feed', async () => {
  const run = feeds => check.compute({ today: '2026-12-23', source: async n => { if (n !== 'computeMultipliers' || !feeds) throw new Error('none'); return build(feeds) } })
  const ok = await run(FEEDS())
  assert.equal(ok.status, 'consistent'); assert.equal(ok.gap.value, 0); assert.equal(ok.implied.length, 7); assert.ok(ok.claims.length === 3)
  const bad = await run(FEEDS({ jevons: { all: { beta: -0.5, r2: 0.5, days: 57 } }, elasticity: { series: [{ d: '2026-06-09', tokens: 10, price: 1 }, { d: '2026-09-28', tokens: 12, price: 0.5 }, { d: '2026-12-22', tokens: 14, price: 0.3 }], reads: [{ id: 'business', elasticity: -0.3 }] }, balance: { signals: [{ id: 'a100-contract', value: -0.3, reading: '−30%' }, { id: 'backlog', value: 0.05, reading: '+5%' }] }, report: { jevons: { open: { tokensMultiple: 2, priceChange: -0.79 }, closed: { tokensMultiple: 1.5, priceChange: -0.58 } } } }))
  assert.equal(bad.status, 'contradiction'); near(bad.gap.value, 0.8)
  assert.equal((await run(null)).status, 'unavailable')
})
