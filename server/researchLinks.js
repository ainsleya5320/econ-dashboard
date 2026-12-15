// ============================================================================
// RESEARCH LINKS — /api/research-links: which tickers have a company page in
// the private Research Database, so the Stocks watchlist and the stock page can
// link to it. Nothing is kept here: the covered names are read from the
// Research Database each time (its research/index.json lists the written and
// pending notes, data/generated/positions.json the holdings, and
// data/curated/ticker-aliases.json the tickers that go by another symbol
// there). The names it covers are holdings, so no list of them belongs in this
// public repository and this route must not be baked into a static build.
//   pages     { TICKER: { key, status, reviewed } }: key is the page's address
//             in the app (<researchUrl>#<key>), status 'written' or 'pending'
//   running   whether the Research Database app answers at researchUrl right
//             now (checked at most every 20 seconds); a link to a stopped app
//             opens nothing, so the page says so
// ============================================================================

// BRK-B, BRK.B and BRKB are one ticker
export const plain = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '')

// The pages the Research Database has, keyed by its own tickers and by any alias that points at one.
export function buildPages({ index, positions, aliases } = {}) {
  const pages = {}
  for (const n of index?.notes || []) {
    if (n?.ticker) pages[n.ticker] = { key: n.ticker, status: n.status === 'researched' ? 'written' : 'pending', reviewed: n.lastReviewed || null }
  }
  for (const p of positions?.positions || []) {
    if (p?.ticker && !pages[p.ticker]) pages[p.ticker] = { key: p.ticker, status: 'pending', reviewed: null }
  }
  for (const [from, to] of Object.entries(aliases?.aliases || {})) {
    if (pages[to] && !pages[from]) pages[from] = pages[to]
  }
  return pages
}

// The page for a symbol as the dashboard writes it, or null.
export function pageFor(pages, symbol) {
  if (!pages || !symbol) return null
  const s = String(symbol).toUpperCase()
  if (pages[s]) return pages[s]
  const p = plain(s)
  return pages[p] || Object.entries(pages).find(([k]) => plain(k) === p)?.[1] || null
}

export function createResearchLinks({ research, fetchImpl = fetch }) {
  const { read, missing, researchUrl } = research
  let probe = { ts: 0, ok: false }

  async function running() {
    if (Date.now() - probe.ts < 20e3) return probe.ok
    let ok = false
    try { ok = (await fetchImpl(researchUrl, { signal: AbortSignal.timeout(1500) })).ok } catch { ok = false }
    probe = { ts: Date.now(), ok }
    return ok
  }

  async function get() {
    const index = await read(['research', 'index.json'])
    if (!index) return missing()
    if (!index.data) return missing('research index', ['research', 'index.json'])
    const [positions, aliases, up] = await Promise.all([
      read(['data', 'generated', 'positions.json']), read(['data', 'curated', 'ticker-aliases.json']), running(),
    ])
    const pages = buildPages({ index: index.data, positions: positions?.data, aliases: aliases?.data })
    return { available: true, researchUrl, running: up, source: index.source, n: new Set(Object.values(pages).map(p => p.key)).size, pages }
  }

  return { get }
}
