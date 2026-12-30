import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { deriveWafer, priceMixShare } from '../src/lib/waferEconomics.js'

const data = JSON.parse(fs.readFileSync(new URL('../src/data/waferEconomics.json', import.meta.url), 'utf8'))
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`)

test('wafer economics: revenue per wafer is net revenue over wafers shipped, and growth is on the year', () => {
  const q = (n, revUsdBn, wafersK) => ({ q: `Q${n}`, revUsdBn, wafersK, n2: null, n3: 20, n5: 30, n7: 10 })
  const rows = deriveWafer([q(1, 10, 2000), q(2, 11, 2000), q(3, 12, 2000), q(4, 13, 2000), q(5, 15, 2400)])
  assert.equal(rows[0].per, 5000)                       // $10bn over 2,000 thousand wafers
  assert.equal(rows[0].perYoy, null)                    // no quarter a year earlier
  near(rows[4].per, 6250, 1e-9)
  near(rows[4].perYoy, 0.25, 1e-9)
  near(rows[4].wafYoy, 0.2, 1e-9)
  near(rows[4].revYoy, 0.5, 1e-9)
  assert.deepEqual([rows[0].lead, rows[0].adv, rows[0].old], [20, 60, 40])   // a node not broken out counts as nothing
})

test('wafer economics: the share of growth from price and mix is the per-wafer log change over the revenue one', () => {
  near(priceMixShare({ revYoy: 0.5, perYoy: 0.25, wafYoy: 0.2 }), Math.log(1.25) / Math.log(1.5), 1e-12)
  assert.equal(priceMixShare({ revYoy: 0.1, perYoy: 0.2, wafYoy: -0.08 }), null)   // wafers fell: no plain share of growth
  assert.equal(priceMixShare(null), null)
})

test('wafer economics: the hand-kept quarters agree with themselves', () => {
  const rows = data.quarters
  assert.ok(rows.length >= 5)
  rows.forEach((r, i) => {
    // quarters run in order with none missing, so four rows back is a year earlier
    if (i) { const [y, n] = rows[i - 1].q.split('-Q').map(Number); assert.equal(r.q, n === 4 ? `${y + 1}-Q1` : `${y}-Q${n + 1}`) }
    // NT$ revenue over US$ revenue is the average rate the same report gives
    near(r.revNtBn / r.revUsdBn, r.fx, 0.02)
    const adv = (r.n2 || 0) + r.n3 + r.n5 + r.n7
    assert.ok(adv > 0 && adv <= 100 && r.hpc > 0 && r.hpc <= 100, r.q)
  })
  assert.equal(rows.at(-1).q, data.asOf)
  for (const p of data.packaging) assert.match(p.source_url, /^https:\/\//)
  for (const s of data.sources) assert.match(s.url, /^https:\/\/investor\.tsmc\.com\//)
})
