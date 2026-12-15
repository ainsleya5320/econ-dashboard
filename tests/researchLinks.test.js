import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildPages, pageFor, plain, createResearchLinks } from '../server/researchLinks.js'

// made-up tickers: the real covered names live in the Research Database, not here
const index = { notes: [
  { ticker: 'AAAA', status: 'researched', lastReviewed: '2026-09-24' },
  { ticker: 'BBBB', status: 'stub' },
  { ticker: 'CCCB', status: 'researched', lastReviewed: '2026-10-01' },
] }
const positions = { positions: [{ ticker: 'AAAA' }, { ticker: 'DDDD' }] }
const aliases = { aliases: { AAA: 'AAAA', ZZZ: 'NOPE' } }

test('every note and every holding has a page, and an alias points at an existing one', () => {
  const p = buildPages({ index, positions, aliases })
  assert.deepEqual(p.AAAA, { key: 'AAAA', status: 'written', reviewed: '2026-09-24' })
  assert.deepEqual(p.BBBB, { key: 'BBBB', status: 'pending', reviewed: null })
  assert.deepEqual(p.DDDD, { key: 'DDDD', status: 'pending', reviewed: null })       // held, no note yet
  assert.equal(p.AAA, p.AAAA)                                                          // the alias opens the same page
  assert.equal(p.ZZZ, undefined)                                                       // an alias to a page that does not exist is dropped
  assert.deepEqual(buildPages(), {})
})

test('a symbol finds its page whatever its punctuation, and an uncovered one finds nothing', () => {
  const p = buildPages({ index, positions, aliases })
  assert.equal(plain('ccc-b'), 'CCCB')
  assert.equal(pageFor(p, 'CCC-B').key, 'CCCB')
  assert.equal(pageFor(p, 'CCC.B').key, 'CCCB')
  assert.equal(pageFor(p, 'aaa').key, 'AAAA')
  assert.equal(pageFor(p, 'EEEE'), null)
  assert.equal(pageFor(null, 'AAAA'), null)
  assert.equal(pageFor({ 'FFF.A': { key: 'FFF.A' } }, 'FFFA').key, 'FFF.A')           // punctuation on the database's side too
})

test('the route says what is covered and whether the app is up, and says so when there is no checkout', async () => {
  const files = { 'research/index.json': index, 'data/generated/positions.json': positions }
  const research = {
    researchUrl: 'http://localhost:5050/app/',
    read: async parts => ({ data: files[parts.join('/')] ?? null, source: 'local' }),
    missing: (what = 'guru summary') => ({ available: false, reason: `No ${what}.` }),
  }
  const up = await createResearchLinks({ research, fetchImpl: async () => ({ ok: true }) }).get()
  assert.deepEqual([up.available, up.running, up.n, Object.keys(up.pages).sort().join(',')], [true, true, 4, 'AAAA,BBBB,CCCB,DDDD'])   // no alias file is fine
  const down = await createResearchLinks({ research, fetchImpl: async () => { throw new Error('refused') } }).get()
  assert.equal(down.running, false)
  const none = await createResearchLinks({ research: { ...research, read: async () => null } }).get()
  assert.equal(none.available, false)
  const empty = await createResearchLinks({ research: { ...research, read: async () => ({ data: null }) } }).get()
  assert.match(empty.reason, /research index/)
})
