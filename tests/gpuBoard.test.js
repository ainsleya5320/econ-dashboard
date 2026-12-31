import test from 'node:test'
import assert from 'node:assert/strict'
import { buildLadder, buildBoard, boardReading, drawerSummaries, yearOutMonth, semiOf, money } from '../src/lib/gpuBoard.js'

// made-up feeds in the shapes the endpoints return; two chips, one of them thin
const feeds = () => ({
  pulse: { gpu: {
    vast: [{ gpu: 'H100 SXM', n: 18, median: 2.4, min: 1.7 }, { gpu: 'RTX 4090', n: 50, median: 0.4, min: 0.1 }],
    runpod: { 'H100 80GB': 2.7, 'RTX 4090': 0.34 },
    ornn: { latest: { h100: { current: 2.8, chg30: -10 }, b200: { current: 7.8, chg30: -16 } } },
    semi: { h100Contract: 3.6, series: [{ date: '2026-12-01', h100: 3.5, a100: 1.6, b200: 7.0 }] },
  } },
  semi: { latest: { h100: 3.7, a100: null, b200: 7.4 } },
  hyp: { byGpu: { H100: { awsSpotMin: 2.5, awsSpotMedian: 3.1, awsOd: 6.9, awsRatioMedian: 0.4, azureOd: 16, azureSpot: 2.95, azure1y: 10, azure3y: 7 }, GB200: { awsOd: null, azureOd: 33.8 } } },
  mkt: {
    shadeform: { byGpu: { H100: { rows: 50, available: 7, share: 0.14, listMedian: 3.2 }, B200: { rows: 10, available: 0, share: 0, listMedian: 7 } } },
    getdeploying: {
      termStructure: { H100: [{ months: 0, median: 4.0, n: 51 }, { months: 12, median: 3.1, n: 14 }], B200: [{ months: 0, median: 9.0, n: 30 }], GB200: [{ months: 0, median: 14, n: 5 }] },
      yoy: { H100: { now: 4.0, yearAgo: 2.5, chg: 60 }, B200: { now: 9.0, yearAgo: 6.0, chg: 50 }, GB200: { now: 14, first: 12, chgSinceFirst: 16.7, firstWeek: '2026-07-20' } },
      weekly: [{ kind: 'spot', gpu: 'B200', week: '2026-12-21', median: 5.0 }, { kind: 'spot', gpu: 'B200', week: '2026-12-28', median: 4.5 }],
    },
    resale: { series: [{ month: '2025-08', index: 90 }, { month: '2026-08', index: 75 }] },
  },
  fut: { latest: { tradeDate: '2026-12-30', curves: { H100: [{ month: '2027-01', label: 'Jan 27', settle: 3.1, volume: 0 }, { month: '2027-12', label: 'Dec 27', settle: 3.0, volume: 0 }] } } },
  neb: { byGpu: [{ gpu: 'H100', median: 2.45, min: 2.3, cheapest: 'eu-north1' }] },
  pol: { chips: [{ id: 'h100', label: 'H100', months: [{ month: '2026-12', implied: 2.75 }, { month: '2027-12', implied: 2.6, band: [2.2, 3.0] }, { month: '2028-12', implied: 2.0 }] }] },
})
const TODAY = '2026-12-31'
const row = (b, g) => b.rows.find(r => r.gpu === g)

test('the ladder holds every price by lane, and names the SemiAnalysis series a composite', () => {
  const l = buildLadder(feeds())
  const h = l.find(r => r.gpu === 'H100').points
  assert.ok(h.some(p => p.lane === 'spot' && p.label.startsWith('Nebius') && p.v === 2.45))
  assert.ok(h.some(p => p.lane === 'list' && p.label.startsWith('Ornn') && p.v === 2.8))
  const semi = h.find(p => p.label.startsWith('SemiAnalysis'))
  assert.match(semi.label, /composite/)
  assert.doesNotMatch(semi.label, /contract index/)
  assert.equal(semi.v, 3.7)                                   // the feed's latest reading wins over the pulse copy
  assert.ok(!l.some(r => r.gpu === 'RTX 4090'))               // chips outside the list are left out
  assert.ok(!h.some(p => !(p.v > 0)))
})

test('the SemiAnalysis reading falls back to the pulse series when the feed has none', () => {
  const f = feeds()
  assert.equal(semiOf(f, 'A100'), 1.6)
  assert.equal(semiOf({ pulse: f.pulse }, 'H100'), 3.6)
  assert.equal(semiOf(f, 'H200'), null)
})

test('a board row carries each way the hour is sold', () => {
  const b = buildBoard(feeds(), TODAY), r = row(b, 'H100')
  assert.equal(r.spot.v, 2.45); assert.match(r.spot.src, /Nebius/); assert.equal(r.spot.n, 3)
  assert.deepEqual(r.market, { v: 2.4, n: 18, min: 1.7 })
  assert.deepEqual(r.index, { v: 2.8, chg30: -10 })
  assert.deepEqual(r.sd, { v: 3.1, label: 'Jan 27', traded: false })
  assert.equal(r.composite.v, 3.7)
  assert.equal(r.neocloud.v, 4.0)
  assert.deepEqual(r.bigCloud, { v: 6.9, src: 'AWS' })
  assert.deepEqual(r.term, { v: 3.1, n: 14 })                 // the posted 12-month reservation, never the composite
  assert.equal(r.forward.v, 2.6); assert.equal(r.forward.month, '2027-12'); assert.equal(r.forward.cme, 3.0)
  assert.equal(r.yoy.chg, 60)
  assert.deepEqual(r.launch, { share: 14, available: 7, rows: 50 })
  assert.equal(r.lo, 2.4); assert.equal(r.hi, 6.9)
  assert.equal(b.forwardMonth, '2027-12'); assert.equal(b.sdLabel, 'Jan 27')
})

test('missing pieces are null, Azure stands in for AWS, and a young chip is marked', () => {
  const b = buildBoard(feeds(), TODAY), g = row(b, 'GB200'), b2 = row(b, 'B200')
  assert.deepEqual(g.bigCloud, { v: 33.8, src: 'Azure' })
  assert.equal(g.yoy.since, '2026-07-20')
  assert.equal(g.market, null); assert.equal(g.index, null); assert.equal(g.forward, null); assert.equal(g.launch, null)
  assert.equal(b2.spot.v, 4.5)                                // the latest week of the spot median only
  assert.equal(b2.term, null); assert.equal(b2.sd, null)
  assert.equal(b2.launch.share, 0)
  assert.deepEqual(buildBoard({}, TODAY).rows, [])
  assert.deepEqual(buildBoard(undefined, TODAY).rows, [])
})

test('the year-out month is the listed month nearest twelve months ahead, within three', () => {
  const ms = [{ month: '2027-03', implied: 1 }, { month: '2027-09', implied: 2 }, { month: '2027-12', implied: 3 }, { month: '2028-06', implied: 4 }]
  assert.equal(yearOutMonth(ms, '2026-12-31').month, '2027-12')
  assert.equal(yearOutMonth(ms, '2027-01-02').month, '2027-12')   // January 2028 is not listed; December is a month off
  assert.equal(yearOutMonth(ms, '2026-07-15').month, '2027-09')   // July 2027 not listed; September is two off
  assert.equal(yearOutMonth([{ month: '2027-03', implied: 1 }], '2026-12-31'), null)
  assert.equal(yearOutMonth([{ month: '2027-12', implied: null }], '2026-12-31'), null)
  assert.equal(yearOutMonth(ms, undefined), null)
})

test('the reading states the spread, the two directions and what is sold out', () => {
  const txt = boardReading(buildBoard(feeds(), TODAY).rows)
  assert.match(txt, /The same H100 hour costs \$2\.40 on a marketplace and \$6\.90 at AWS's list price, a 2\.9× spread \(B200 2\.0×\)\./)
  assert.match(txt, /fallen over 30 days for all 2 chips \(by 10% to 16%\), while posted list prices stand 50% to 60% above a year ago\./)
  assert.match(txt, /No B200 can be launched right now/)
  assert.equal(boardReading([]), '')
  // mixed directions are counted, not averaged
  const rows = buildBoard(feeds(), TODAY).rows
  row({ rows }, 'B200').index.chg30 = 5
  assert.match(boardReading(rows), /down over 30 days for 1 of 2 chips/)
})

test('each closed drawer gets a one-line summary, and none when its feed is missing', () => {
  const f = feeds(), s = drawerSummaries(f, buildBoard(f, TODAY), TODAY)
  assert.match(s.ladder, /prices across 4 chips · H100 from \$2\.40 to \$16\.0/)   // H100, B200, GB200 and the A100 composite
  assert.equal(s.history, 'on-demand list medians on a year ago: B200 +50%, H100 +60%')
  assert.equal(s.forward, 'Polymarket H100 Dec 2027 $2.60, Dec 2028 $2.00 · CME H100 $3.10 for Jan 27, $3.00 for Dec 27')
  assert.equal(s.availability, 'nothing launchable for B200 · H100 14%')
  assert.equal(s.spot, 'Nebius auction H100 $2.45 · AWS spot at 40% of its list price')
  assert.equal(s.resale, 'used-GPU resale index 75 (2026-08), −17% since 2025-08')
  assert.deepEqual(drawerSummaries({}, buildBoard({}, TODAY), TODAY), {})
  assert.equal(money(12.34), '$12.3'); assert.equal(money(null), '—')
})
