import test from 'node:test'
import assert from 'node:assert/strict'
import { scores, frontier, frontierAt, gain, slope, buildPace, needs } from '../server/capabilityPace.js'

// a frontier that gains 20 points in 2024, 10 in 2025 and 20 in the first half of 2026
const list = scores([
  { 'Display name': 'A', eci: '100', date: '2023-06-01', Organization: 'One' },
  { 'Display name': 'B', eci: '110', date: '2024-07-01', Organization: 'Two' },
  { 'Display name': 'weak', eci: '90', date: '2024-08-01', Organization: 'Three' },
  { 'Display name': 'C', eci: '120', date: '2024-12-01', Organization: 'One' },
  { 'Display name': 'D', eci: '130', date: '2025-09-01', Organization: 'Two' },
  { 'Display name': 'E', eci: '150', date: '2026-06-01', Organization: 'One' },
  { 'Display name': 'bad', eci: 'n/a', date: '2026-06-02', Organization: 'One' },
])

test('capability pace: the frontier is the running best by release date', () => {
  assert.equal(list.length, 6)                                              // the unscored row is dropped
  const steps = frontier(list)
  assert.deepEqual(steps.map(s => s.model), ['A', 'B', 'C', 'D', 'E'])       // a weaker model does not move it
  assert.equal(frontierAt(steps, '2024-11-30'), 110)
  assert.equal(frontierAt(steps, '2023-01-01'), null)
  // two models on one day: the better one is the step
  assert.deepEqual(frontier([{ d: '2025-01-01', eci: 5, model: 'x' }, { d: '2025-01-01', eci: 7, model: 'y' }]).map(s => s.model), ['y'])
})

test('capability pace: a period\'s gain per year, and a slope that uses every step', () => {
  const steps = frontier(list)
  assert.deepEqual(gain(steps, '2023-12-31', '2024-12-31'), { from: '2023-12-31', to: '2024-12-31', gain: 20, perYear: 19.96 })   // 366 days
  assert.equal(gain(steps, '2022-01-01', '2024-12-31'), null)                // no frontier yet at the start
  assert.ok(slope(steps, '2023-12-31', '2024-12-31') > 15)
  assert.equal(slope(steps, '2025-10-01', '2025-12-31'), null)               // nothing moved: two points are not a trend
})

test('capability pace: pace is each period against the unit year', () => {
  const P = buildPace(list, '2026-07-01')
  assert.deepEqual([P.unit.year, P.unit.gain, P.asOf], [2024, 20, '2026-06-01'])   // the last scored model's date
  assert.deepEqual(P.years.map(y => [y.year, y.pace]), [[2024, 1], [2025, 0.5]])
  assert.equal(P.trailing.gain, 30)                                          // 120 a year earlier, 150 now
  assert.equal(P.trailing.pace, 1.5)
  assert.ok(P.ytd.pace > 2.3 && P.ytd.pace < 2.5)                            // 20 points in five months, annualised
  assert.equal(P.series.at(-1).pace, 1.5)
  assert.deepEqual(P.orgs.map(o => [o.org, o.eci]), [['One', 150], ['Two', 130], ['Three', 90]])
  assert.equal(buildPace(list.slice(0, 1), '2026-07-01'), null)              // no gain in the unit year: nothing to measure against
})

test('capability pace: what the letter\'s paces would need from the released frontier', () => {
  const P = buildPace(list, '2026-07-01')
  assert.deepEqual(needs(P, { p20: 1.8, median: 3, p80: 6.2 }, 2027).map(n => [n.label, n.gain, n.level]), [['20th percentile', 36, 186], ['median', 60, 210], ['80th percentile', 124, 274]])
  assert.deepEqual(needs(P, null, 2027), [])
})
