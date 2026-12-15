import test from 'node:test'
import assert from 'node:assert/strict'
import { FILTERS, counts, view, finding } from '../src/lib/buybackView.js'

// made-up companies; pctCap is the authorisation as a percent of market cap
const TODAY = '2026-12-15'
const rows = [
  { cik: 1, ticker: 'AAA', filed: '2026-12-10', pctCap: 12, verify: false, asr: false, insiders: { buyers30: 3 } },
  { cik: 2, ticker: 'BBB', filed: '2026-11-01', pctCap: 6, verify: false, asr: true, insiders: null },
  { cik: 3, ticker: 'CCC', filed: '2026-12-14', pctCap: 2, verify: false, asr: false, insiders: null },
  { cik: 4, ticker: 'DDD', filed: '2026-12-01', pctCap: 80, verify: true, asr: false, insiders: null },   // a size that needs checking
  { cik: 5, ticker: 'EEE', filed: '2026-12-12', pctCap: null, verify: false, asr: false, insiders: { buyers30: 1 } },
]

test('counts: each filter counts its own rows; a flagged size is not counted as large', () => {
  assert.deepEqual(counts(rows, TODAY), { big: 2, new: 4, insiders: 2, asr: 1, all: 5 })
})

test('the 14-day filter includes day 14 and excludes day 15', () => {
  const r = d => [{ cik: 9, filed: d, pctCap: 1 }]
  assert.equal(counts(r('2026-12-01'), TODAY).new, 1)
  assert.equal(counts(r('2026-11-30'), TODAY).new, 0)
})

test('view: largest first, sizes to check and missing sizes last', () => {
  assert.deepEqual(view(rows, { filter: 'all', sort: 'size', today: TODAY }).map(r => r.ticker), ['AAA', 'BBB', 'CCC', 'EEE', 'DDD'])
  assert.deepEqual(view(rows, { filter: 'big', today: TODAY }).map(r => r.ticker), ['AAA', 'BBB'])
})

test('view: newest first on request, and it does not reorder the caller\'s list', () => {
  const before = rows.map(r => r.ticker)
  assert.deepEqual(view(rows, { filter: 'all', sort: 'newest', today: TODAY }).map(r => r.ticker), ['CCC', 'EEE', 'AAA', 'DDD', 'BBB'])
  assert.deepEqual(rows.map(r => r.ticker), before)
})

test('an unknown filter falls back to the first one', () => {
  assert.equal(view(rows, { filter: 'nope', today: TODAY }).length, counts(rows, TODAY)[FILTERS[0].id])
})

test('finding: one sentence from the counts, and a plain line when there is nothing', () => {
  assert.equal(finding(rows, TODAY), '2 of 5 new authorisations are worth 5% or more of the company; 4 were filed in the last two weeks, and 2 also had insiders buying stock in the past 30 days.')
  assert.equal(finding([], TODAY), 'No new buyback authorisations in the last 60 days.')
})
