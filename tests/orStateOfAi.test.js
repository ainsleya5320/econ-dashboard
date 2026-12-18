import test from 'node:test'
import assert from 'node:assert/strict'
import { weekSum, weeksOf, typicalPrice, splitAmong, reading, decomposition, build, createOrStateOfAi } from '../server/orStateOfAi.js'

const near = (a, b, tol = 1e-6) => Math.abs(a - b) < tol
// made-up daily series: `n` days from `from`, tokens and spend per day by week index
const days = (from, weeks) => weeks.flatMap(([tokens, spend], w) => Array.from({ length: 7 }, (_, i) => ({ d: new Date(Date.parse(`${from}T00:00:00Z`) + (w * 7 + i) * 86400e3).toISOString().slice(0, 10), tokens, spend })))

test('state of ai: a week is seven whole days from its Monday, or nothing', () => {
  const s = days('2026-03-02', [[10, 1], [20, 3]])
  assert.deepEqual(weekSum(s, '2026-03-02'), { week: '2026-03-02', tokens: 70, spend: 7, price: 7 / 70 * 1e6 })
  assert.equal(weekSum(s.slice(0, 6), '2026-03-02'), null)                 // six days is not a week
  assert.deepEqual(weeksOf(s.slice(3)).map(w => w.week), ['2026-03-09'])   // starts mid-week: the first whole week is the next Monday's
  assert.deepEqual(weeksOf([]), [])
})

test('state of ai: the price of a typical token at a cache share and an input-to-output ratio', () => {
  const list = { input: 2, output: 10, cacheRead: 0.2 }
  assert.ok(near(typicalPrice(list, { cached: 0, inputPerOutput: 9 }), 0.1 * 10 + 0.9 * 2))                       // 2.80
  assert.ok(near(typicalPrice(list, { cached: 0.5, inputPerOutput: 9 }), 0.1 * 10 + 0.9 * (0.5 * 2 + 0.5 * 0.2))) // 1.99
  assert.ok(near(typicalPrice({ input: 2, output: 10 }, { cached: 0.5, inputPerOutput: 9 }), 2.8))                // no cache price: cached costs the same
  assert.equal(typicalPrice(list, { cached: 0.5, inputPerOutput: 0 }), null)
  assert.equal(typicalPrice(null, { inputPerOutput: 9 }), null)
})

test('state of ai: a venue\'s spend split among named labs only, matched by name or key', () => {
  const rows = [{ key: 'alpha', name: 'Alpha', spend: 30 }, { key: 'betaco', name: 'Beta Co', spend: 10 }, { key: 'other', name: 'Other', spend: 60 }]
  assert.deepEqual(splitAmong(rows, ['Alpha', 'BetaCo', 'Gamma']), { Alpha: 0.75, BetaCo: 0.25, Gamma: null })
  assert.equal(splitAmong(rows, ['Gamma']), null)
  assert.equal(splitAmong(null, ['Alpha']), null)
})

test('state of ai: agreement is within 10% for a level and five points for a share', () => {
  assert.deepEqual(reading(100, 109), { gap: 0.09, read: 'agrees' })
  assert.equal(reading(100, 111).read, 'differs')
  assert.equal(reading(0.78, 0.82, 'share').read, 'agrees')
  assert.equal(reading(0.78, 0.52, 'share').read, 'differs')
  assert.equal(reading(null, 1), null)
})

test('state of ai: the price decline keeps its unstated remainder as a part of its own', () => {
  const d = decomposition({ total: -84, parts: [{ id: 'a', label: 'A', points: -33 }, { id: 'b', label: 'B', points: -47 }], unstated: 'why' })
  assert.deepEqual(d.parts.map(p => [p.id, p.points, p.stated]), [['a', -33, true], ['b', -47, true], ['unstated', -4, false]])
  assert.equal(decomposition({ total: -80, parts: [{ id: 'a', points: -80 }] }).parts.length, 1)   // nothing left over: no extra part
  assert.equal(decomposition({}), null)
})

// a small made-up report and matching feeds
const REPORT = {
  reviewed: '2026-12-18', caveat: 'one router', report: { title: 'T', publisher: 'P', author: 'A', url: 'u', read: '2026-12-18', basis: 'b', covers: { from: '2025-12-01', to: '2026-11-30' } },
  compare: { twoLabs: ['Alpha', 'Beta'], frontierLabs: ['Alpha', 'Beta', 'Gamma'] },
  year: { fig: 'I.1', tokens: 3e15, tokensMultiple: 24, weeks: [{ week: '2026-11-23', tokens: 700e6 }, { week: '2025-12-01', tokens: 5e6 }] },
  jevons: { fig: 'II.1', from: '2026-01-05', to: '2026-11-23', paidTokensMultiple: 52, paidSpendMultiple: 8.4, price: [0.88, 0.10], priceChange: -0.84, open: {}, closed: {},
    stall: { spendMultiple: [{ week: '2026-10-05', value: 8 }, { week: '2026-11-16', value: 7.6 }, { week: '2026-11-23', value: 8.4 }], tokensMultiple: [{ week: '2026-10-05', value: 30 }, { week: '2026-11-16', value: 45 }], precedents: 'p', reportReading: 'r' } },
  priceDecomposition: { fig: 'II.2', total: -84, parts: [{ id: 'cache', label: 'Cache', points: -33 }, { id: 'newer', label: 'Newer', points: -47 }], cachedShareOfPaidInput: [0.28, 0.85] },
  tokenShape: { fig: 'II.3', inputPerOutput: { all: [11.5, 49], human: 9, agentic: [61, 99] } },
  agents: { fig: 'III.1', shareNov2026: { tokens: 0.79, spend: 0.54, keys: 0.42, requests: 0.21 }, shareDec2025: { tokens: 0.19 }, cachedShareOfInput: { chartLabelNov: { agentic: 0.9, human: 0.3 } },
    byLab: [{ lab: 'Late', dec2025: 0.1, nov2026: 0.4, firstMonthAtHalf: null }, { lab: 'Early', dec2025: 0.2, nov2026: 0.9, firstMonthAtHalf: '2026-01' }, { lab: 'Mid', dec2025: 0.1, nov2026: 0.7, firstMonthAtHalf: '2026-05' }] },
  open: { fig: 'IV.1', tokenShare: [{ week: '2025-12-01', value: 0.31 }, { week: '2026-11-23', value: 0.78 }], spendShare: { latest: 0.26 } },
  frontier: { fig: 'IV.3', basis: 'x', points: [{ period: '2026-10', Alpha: 0.5 }, { period: 'week of 2026-11-23', Beta: 0.2 }], ranges: { Alpha: { low: 0.4, high: 0.55, span: 'since October' } } },
  labPrices: { average: { span: 'Oct', rows: [{ lab: 'Alpha', price: 0.9 }, { lab: 'Zeta', price: 0.1 }] } },
}
// four flat weeks at 10 a day, then the report's last week flat, then two weeks 20% higher
const FEEDS = {
  jevons: { all: { series: days('2026-10-26', [[100e6, 10], [100e6, 10], [100e6, 10], [150e6, 10], [100e6, 10], [100e6, 12], [100e6, 12]]) } },
  elasticity: { router: { from: '2026-05-10', to: '2026-12-17', volumeMultiple: 15, spendMultiple: 5.6, priceChange: -0.63, spendUpWhilePriceDown: true }, series: [{ d: '2026-12-17', openShare: 0.8 }] },
  market: { outputShare: 0.02, usage: { twoLabs: { input: 2, output: 10, cacheRead: 0.2, models: 8 } }, ladder: [{ id: 'realized', all: 0.5, note: 'n' }] },
  gateway: { window: ['2026-12-12', '2026-12-18'], open: { tokens: 52, spend: 19 }, labs: [{ key: 'alpha', name: 'Alpha', spend: 45 }, { key: 'beta', name: 'Beta', spend: 15 }, { key: 'z', name: 'Zeta', spend: 40 }] },
}

test('state of ai: checks pair the report with the feeds, and only testable ones are tallied', () => {
  const o = build(REPORT, FEEDS, Date.parse('2026-12-18T12:00:00Z'))
  const by = id => o.checks.find(c => c.id === id)
  assert.equal(by('week-2026-11-23').read, 'agrees')                       // 700 million against 7 × 100 million
  assert.equal(by('week-2025-12-01'), undefined)                           // the archive does not reach that week: no row, not a guess
  assert.equal(by('price-paid').read, 'agrees')                            // 70 spent on 700 million tokens is 0.10 a million
  assert.equal(by('stall').read, 'agrees')                                 // spend flat, tokens up 50%
  assert.equal(by('stall-end').read, 'differs')                            // the report has +11% in its last week; the feed is flat
  assert.equal(by('open-tokens').read, 'agrees')
  assert.equal(by('open-gateway').read, 'different venue')
  assert.equal(by('long-run').read, 'same direction')
  assert.equal(by('ladder').read, 'explains')
  assert.equal(o.tally.tested, o.tally.agree + o.tally.differ)
  assert.equal(o.tally.tested + o.tally.other, o.checks.length)
})

test('state of ai: weeks after the report\'s last week are measured against the stall\'s level', () => {
  const { since } = build(REPORT, FEEDS)
  assert.equal(since.level, 70)                                            // four weeks to Nov 16, 7 × 10 each
  assert.deepEqual(since.weeks.map(w => w.after), [false, false, false, false, false, true, true])
  assert.equal(since.weeksAfter, 2)
  assert.ok(near(since.latest.vsLevel, 0.2))
})

test('state of ai: the ladder reprices list at each mix; frontier shares come from the report and the gateway', () => {
  const o = build(REPORT, FEEDS)
  const rung = id => o.ladder.rungs.find(r => r.id === id).price
  assert.ok(near(rung('list'), +typicalPrice(FEEDS.market.usage.twoLabs, { cached: 0, inputPerOutput: 49 }).toFixed(3)))
  assert.ok(rung('platform') < rung('list') && rung('agentic') < rung('platform'))
  assert.deepEqual(o.ladder.reported, [{ lab: 'Alpha', price: 0.9 }])      // only the two named labs
  const f = Object.fromEntries(o.frontier.labs.map(l => [l.lab, l]))
  assert.equal(f.Alpha.gateway, 0.75); assert.equal(f.Beta.gateway, 0.25); assert.equal(f.Gamma.gateway, null)
  assert.equal(f.Alpha.report.low, 0.4); assert.equal(f.Beta.report.value, 0.2); assert.equal(f.Gamma.report, null)
  assert.deepEqual(o.agents.byLab.map(l => l.lab), ['Early', 'Mid', 'Late'])   // by the month each crossed half, never-crossed last
})

test('state of ai: with no feeds the report still loads; with no file it says so', async () => {
  const bare = build(REPORT, {})
  assert.equal(bare.checks.length, 0); assert.equal(bare.since, null); assert.equal(bare.ladder, null)
  assert.equal(bare.decomposition.parts.at(-1).id, 'unstated')
  const none = createOrStateOfAi({ research: { read: async () => null, missing: (what) => ({ available: false, reason: `No ${what}.` }) } })
  assert.deepEqual(await none.get(), { available: false, reason: 'No OpenRouter State of AI figures.' })
  let reads = 0
  const some = createOrStateOfAi({ research: { read: async () => { reads++; return { data: REPORT } } }, feeds: { jevons: async () => { throw new Error('down') } } })
  const out = await some.get()
  assert.equal(out.available, true); assert.ok(out.missing.includes('Jevons tracker'))
  await some.get(); assert.equal(reads, 2)                                 // a thin answer is not cached
})
