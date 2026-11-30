import test from 'node:test'
import assert from 'node:assert/strict'
import { gapOf, readGap, memoryGaps, gpuGaps, statedGaps, verdict } from '../server/scarcityRelay.js'
import { bucketOf, readApps } from '../server/beyondCoding.js'
import { bookOf } from '../server/bullCase.js'

test('scarcity relay: a gap is spot over contract, read as tight, easing or balanced', () => {
  assert.equal(gapOf(4.03, 3.47), 0.161)
  assert.equal(gapOf(1, 0), null)
  assert.deepEqual([0.161, -0.2, 0.05, -0.1, null].map(g => readGap(g)), ['tight', 'easing', 'balanced', 'easing', null])
})

test('scarcity relay: a chip\'s spot price is matched to the chip\'s contract, never a module\'s', () => {
  const mem = {
    rows: [{ n: 'DDR4 16Gb (2Gx8) 3200', avg: 76.125 }, { n: 'DDR4 16Gb (2Gx8) eTT', avg: 12.2 }, { n: 'MLC 64Gb 8GBx8', avg: 44.7 }],
    contracts: [{ n: 'DDR4 16GB SO-DIMM', avg: 310, period: '2H Oct' }, { n: 'DDR4 16Gb 2Gx8', avg: 54, period: '2H Oct' }, { n: 'NAND 64Gb 8Gx8 MLC', avg: 23.528, period: '2H Oct' }],
  }
  const g = memoryGaps(mem)
  assert.deepEqual(g.map(x => [x.input, x.spot, x.contract, x.gap, x.read]), [['hbm', 76.125, 54, 0.41, 'tight'], ['nand', 44.7, 23.528, 0.9, 'tight']])
  assert.equal(g[0].contractPeriod, '2H Oct')
  assert.deepEqual(memoryGaps({ rows: [], contracts: [] }), [])
})

test('scarcity relay: GPU gaps need both prices; a stated gap keeps its source', () => {
  const ge = { chips: [{ name: 'B200', rental: { spot: { v: 10 }, contract: { v: 6.35 } } }, { name: 'GB200', rental: { spot: null, contract: null } }, { name: 'A100', rental: { spot: { v: 1.01 }, contract: { v: 1.67 } } }] }
  assert.deepEqual(gpuGaps(ge).map(x => [x.label, x.gap, x.read]), [['B200, per hour', 0.575, 'tight'], ['A100, per hour', -0.395, 'easing']])
  const s = statedGaps([{ input: 'nand', part: 'wafers', gap: -0.2, bound: 'more than', statedBy: 'TrendForce', asOf: '2026-11-18', text: 't' }, { input: 'nand', part: 'a change, not a gap', change: -0.23 }])
  assert.deepEqual(s.map(x => [x.label, x.read, x.stated, x.source]), [['wafers', 'easing', true, 'TrendForce, 2026-11-18']])
})

test('scarcity relay: one easing gap beside a tight one is a split; nothing priced both ways is said so', () => {
  const tight = { label: 'new', gap: 0.5, read: 'tight' }, easing = { label: 'old', gap: -0.3, read: 'easing' }, flat = { label: 'mid', gap: 0.02, read: 'balanced' }
  assert.equal(verdict([tight, easing]).status, 'splitting')
  assert.deepEqual(verdict([easing, flat]), { status: 'easing', why: 'old: spot 30% below contract' })
  assert.deepEqual(verdict([flat, tight]), { status: 'tight', why: 'new: spot 50% above contract' })
  assert.equal(verdict([flat]).status, 'balanced')
  assert.equal(verdict([]).status, 'not measured')
})

test('beyond coding: an app is a coding tool, a general agent, another use, or unlabelled', () => {
  assert.equal(bucketOf(['cli-agent']), 'coding')
  assert.equal(bucketOf(['ide-extension', 'programming-app']), 'coding')
  assert.equal(bucketOf(['personal-agent', 'cli-agent']), 'agents')            // a personal agent first, whatever else it is
  assert.equal(bucketOf(['game']), 'other')
  assert.equal(bucketOf([]), 'unlabelled')
  const w = readApps([
    { app_id: 1, total_tokens: '600', app: { title: 'Coder', categories: ['cli-agent'] } }, { app_id: 2, total_tokens: '300', app: { title: 'Helper', categories: ['personal-agent', 'cli-agent'] } },
    { app_id: 3, total_tokens: '100', app: { title: 'Mystery', categories: [] } }, { app_id: 4, total_tokens: '0', app: { title: 'Idle', categories: ['game'] } },
  ], 4000)
  assert.deepEqual(w.buckets.map(b => [b.id, b.share, b.apps]), [['coding', 0.6, 1], ['agents', 0.3, 1], ['other', 0, 0], ['unlabelled', 0.1, 1]])
  assert.deepEqual([w.tokens, w.coverage, w.apps.length], [1000, 0.25, 3])
  assert.equal(readApps([]), null)
})

test('bull case: a 13F record becomes the lines to set beside a thesis', () => {
  const b = bookOf({ firm: 'Fund LP', filed: '2026-11-16', book: 500, detail: { period: '2026-09-30', positions: [{ k: 'AAA', name: 'Alpha', w: 0.8, v: 400, act: 'add' }, { k: 'BBB', v: 100, w: 0.2, act: 'trim' }, { k: 'GONE', name: 'Gone Co', v: null, act: 'exit' }],
    options: [{ k: 'CCC', name: 'Gamma', kind: 'call', v: 900, act: 'new', reading: 'calls with no stock', themes: [['ai-power', 'ticker']] }, { k: 'DDD', kind: 'put', v: 0, act: 'exit' }] } })
  assert.deepEqual(b.positions.map(p => [p.name, p.weight]), [['Alpha', 0.8], ['BBB', 0.2]])
  assert.deepEqual(b.options.map(o => [o.name, o.kind, o.themes]), [['Gamma', 'call', ['ai-power']]])
  assert.deepEqual([b.period, b.filed, b.exits], ['2026-09-30', '2026-11-16', ['Gone Co']])
  assert.equal(bookOf({}), null)
})
