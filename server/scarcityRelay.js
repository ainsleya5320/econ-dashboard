// ============================================================================
// SCARCITY RELAY — AI Economy → Compute → Shortage or glut: which input is
// the bottleneck now, and where spot has broken from contract.
//
// A bull-case letter reads the AI build-out as a relay: the scarce input, and
// with it the pricing power, moved from GPUs (2023) to power equipment (2024)
// to high-bandwidth memory (2025) to frontier models (2026), and it names
// where it expects the baton next. It also sold three of its ideas while
// their shortages were still real, because the return was already in the
// price. That makes the useful question, input by input: is it still tight,
// and what is the earliest sign that it is not?
//
// The earliest sign this dashboard can measure is the gap between spot and
// contract. Contract prices are set for months; spot clears today. When spot
// sits above contract, buyers are paying up for supply they could not sign
// for; when spot falls below contract, the next contract round follows it
// down. gapOf: spot ÷ contract − 1, read as
//   tight     spot at least 10% above contract
//   easing    spot at least 10% below contract
//   balanced  in between
// Gaps on file: GPUs, marketplace spot against the one-year contract index,
// chip by chip; DRAM and legacy NAND chips, TrendForce spot against its last
// published contract for the same part (whose period is shown, because that
// page lags); NAND wafers, TrendForce's own statement of the gap, hand-kept in
// the Research Database. Around each gap sit the readings the Compute Balance
// board and the Memory tab already make. A stage with nothing measured here
// says so.
// ============================================================================

const H = 3600e3
const LETTER = ['data', 'curated', 'sa-letter-q3-2026.json'], MEMORY = ['data', 'curated', 'ai-memory-prices.json']
const fin = v => v != null && Number.isFinite(v)
const rnd = (v, d = 3) => (fin(v) ? Math.round(v * 10 ** d) / 10 ** d : null)
export const RULES = { tight: 0.1, easing: -0.1 }

export const readGap = (g, R = RULES) => (!fin(g) ? null : g >= R.tight ? 'tight' : g <= R.easing ? 'easing' : 'balanced')
export const gapOf = (spot, contract) => (fin(spot) && fin(contract) && contract > 0 ? rnd(spot / contract - 1) : null)

// the same part on TrendForce's spot table and its contract table (case matters: "16Gb" is a chip, "16GB" a module)
const PAIRS = [
  { input: 'hbm', label: 'DDR4 16Gb chip (conventional DRAM, not HBM)', spot: /^DDR4 16Gb.*3200/, contract: /^DDR4 16Gb 2Gx8/ },
  { input: 'hbm', label: 'DDR4 8Gb chip (conventional DRAM, not HBM)', spot: /^DDR4 8Gb.*3200/, contract: /^DDR4 8Gb 1Gx8/ },
  { input: 'nand', label: 'NAND 64Gb MLC chip (a legacy part)', spot: /^MLC 64Gb/, contract: /^NAND 64Gb/ },
  { input: 'nand', label: 'NAND 32Gb MLC chip (a legacy part)', spot: /^MLC 32Gb/, contract: /^NAND 32Gb/ },
]
export function memoryGaps(mem) {
  return PAIRS.map(p => { const s = (mem?.rows || []).find(r => p.spot.test(r.n)), c = (mem?.contracts || []).find(r => p.contract.test(r.n))
    return s && c ? { input: p.input, label: p.label, spot: s.avg, contract: c.avg, gap: gapOf(s.avg, c.avg), read: readGap(gapOf(s.avg, c.avg)), contractPeriod: c.period || null, source: 'TrendForce spot against its last published contract' } : null }).filter(Boolean)
}
export function gpuGaps(ge) {
  return (ge?.chips || []).filter(c => fin(c.rental?.spot?.v) && fin(c.rental?.contract?.v)).map(c => ({ input: 'gpu', label: `${c.name}, per hour`, spot: c.rental.spot.v, contract: c.rental.contract.v, gap: gapOf(c.rental.spot.v, c.rental.contract.v), read: readGap(gapOf(c.rental.spot.v, c.rental.contract.v)), source: 'marketplace spot against the one-year contract index' }))
}
// a stated gap from the hand-kept file, in the same shape
export const statedGaps = rows => (rows || []).filter(r => fin(r.gap)).map(r => ({ input: r.input, label: r.part, gap: r.gap, bound: r.bound || null, read: readGap(r.gap), asOf: r.asOf, source: `${r.statedBy}, ${r.asOf}`, text: r.text, url: r.url || null, stated: true }))

// the gaps for one input → one word, and why: any easing gap outweighs a tight one, since it is the early sign
export function verdict(gaps) {
  const g = gaps.filter(x => x.read)
  if (!g.length) return { status: 'not measured', why: 'nothing on this dashboard prices it both ways' }
  const easing = g.filter(x => x.read === 'easing'), tight = g.filter(x => x.read === 'tight')
  if (easing.length && tight.length) return { status: 'splitting', why: `${easing[0].label}: spot below contract; ${tight[0].label}: spot above` }
  if (easing.length) return { status: 'easing', why: `${easing[0].label}: spot ${Math.round(Math.abs(easing[0].gap) * 100)}% below contract` }
  if (tight.length) { const top = [...tight].sort((a, b) => b.gap - a.gap)[0]; return { status: 'tight', why: `${top.label}: spot ${Math.round(top.gap * 100)}% above contract` } }
  return { status: 'balanced', why: 'spot within 10% of contract' }
}

const sig = (bal, id) => (bal?.signals || []).find(s => s.id === id)
const line = (s, label) => (s && s.reading ? { label: label || s.label, reading: s.reading, grade: s.grade || null } : null)

export function createScarcityRelay({ research, feeds = {}, now = () => Date.now() }) {
  let cache = null
  return {
    async get() {
      if (cache && now() - cache.ts < H) return cache.out
      const [L, M, bal, ge, mem, pol] = await Promise.all([research.read(LETTER).catch(() => null), research.read(MEMORY).catch(() => null),
        ...['computeBalance', 'gpuEconomics', 'memoryPrices', 'polymarket'].map(k => Promise.resolve(feeds[k]?.()).catch(() => null))])
      const relay = L?.data?.relay
      const gaps = [...gpuGaps(ge), ...memoryGaps(mem), ...statedGaps(M?.data?.gaps)]
      const q = mem?.contractTable, qi = q ? q.quarters.indexOf(mem.now) : -1, cell = seg => { const c = q?.rows.find(r => r.segment === seg)?.cells; const pick = i => (c?.[i] ? { ...c[i], q: q.quarters[i] } : null); return { now: qi >= 0 ? pick(qi) : null, next: qi >= 0 ? pick(qi + 1) : null } }
      const fc = c => (c ? `${c.q.replace('-', ' ')} ${c.low === c.high ? `${c.mid > 0 ? '+' : ''}${c.mid}%` : `${c.low > 0 ? '+' : ''}${c.low}% to ${c.high > 0 ? '+' : ''}${c.high}%`}${c.kind === 'forecast' ? ' (forecast)' : ''}` : null)
      const fwd = id => { const c = (pol?.chips || []).find(x => x.id === id), last = c?.months?.filter(m => fin(m.implied)).at(-1); return c?.index && last ? { label: `${c.label}: prediction-market median for ${last.month}`, reading: `$${last.implied.toFixed(2)} against $${c.index.v.toFixed(2)} now (${last.implied < c.index.v ? '−' : '+'}${Math.abs(Math.round((last.implied / c.index.v - 1) * 100))}%)` } : null }
      const nandSpot = (mem?.rows || []).find(r => /^512Gb TLC/i.test(r.n)), drop = (M?.data?.gaps || []).find(r => fin(r.change))
      const evidence = {
        gpu: [line(sig(bal, 'h100-contract')), line(sig(bal, 'a100-contract')), line(sig(bal, 'resale')), line(sig(bal, 'launchable'))],
        power: [line(sig(bal, 'backlog'), 'Suppliers\' backlog of signed, undelivered orders (the AI supply chain, not power alone)')],
        hbm: [line(sig(bal, 'memory')), cell('conventional DRAM').now && { label: 'Conventional DRAM contract, quarter on quarter', reading: [fc(cell('conventional DRAM').now), fc(cell('conventional DRAM').next)].filter(Boolean).join('; ') }],
        models: [line(sig(bal, 'revenue-per-compute'))],
        nand: [nandSpot && { label: '512Gb TLC wafer, spot', reading: `$${nandSpot.avg.toFixed(2)}${drop ? `; ${drop.text}` : ''}` }, cell('overall NAND Flash').now && { label: 'NAND contract, quarter on quarter', reading: [fc(cell('overall NAND Flash').now), fc(cell('overall NAND Flash').next)].filter(Boolean).join('; ') },
          cell('enterprise SSD').now && { label: 'Enterprise SSD contract (the data-center part)', reading: fc(cell('enterprise SSD').now) }, cell('client SSD').now && { label: 'Client SSD contract (the consumer part)', reading: fc(cell('client SSD').now) }],
        spot: [line(sig(bal, 'spot-contract')), line(sig(bal, 'spot-auction')), line(sig(bal, 'futures-curve')), fwd('h100'), fwd('b200')],
      }
      const gapsFor = key => (key === 'spot' ? gaps.filter(g => g.input === 'gpu') : gaps.filter(g => g.input === key))
      const stage = (s, role) => { const gs = gapsFor(s.key), ev = (evidence[s.key] || []).filter(Boolean); return { ...s, role, gaps: gs, evidence: ev, ...(gs.length || ev.length ? verdict(gs) : { status: 'not tracked', why: 'this dashboard has no series for it' }) } }
      const past = (relay?.past || []).map(s => stage({ ...s, ...(relay.candidates.find(c => c.key === s.key) || {}), year: s.year, input: s.input }, 'past'))
      const pastKeys = new Set(past.map(s => s.key)), next = (relay?.candidates || []).filter(c => !pastKeys.has(c.key)).map(s => stage(s, 'candidate'))
      const out = {
        available: past.length + next.length > 0 || gaps.length > 0, built: new Date(now()).toISOString(), rules: RULES, past, next, gaps,
        letter: relay ? { title: L.data.letter?.title, pages: relay.pages, lesson: relay.lesson, pastNote: relay.pastNote, basis: L.data.letter?.basis } : null,
        counts: ['tight', 'easing', 'splitting', 'balanced'].map(k => ({ status: k, n: [...past, ...next].filter(s => s.status === k).length })),
        notes: [
          'Spot above contract means buyers are paying up for supply they could not sign for; spot below contract is the first sign a shortage is ending, because the next contract round follows spot.',
          'TrendForce\'s public contract page lags (its period is shown beside each figure), so a memory chip\'s gap compares today\'s spot with a contract that may be two months old.',
          'A marketplace GPU price is a small, volatile market for single machines; the contract index is a survey. A gap between them is a signal, not an arbitrage.',
          'A tight input is not a recommendation to own it: the letter sold three of its own ideas while they were still tight.',
        ],
        source: 'this dashboard\'s Compute Balance board, GPU economics, Memory tab and Polymarket feed; the relay and the stated NAND gap from the Research Database',
      }
      cache = { ts: now(), out }
      return out
    },
  }
}
