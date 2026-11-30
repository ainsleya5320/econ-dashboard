// ============================================================================
// The bull case, claim by claim: does this dashboard's own data agree?
// One fund letter is the most complete statement of the AI bull case on file.
// Its figures are kept by hand in the Research Database (from published
// summaries; the letter itself is not public), and each of its testable claims
// now has a panel somewhere on the AI tabs. This scorecard puts the claims in
// one list with the reading beside each and one word for which way it leans:
//   with      the reading is what the claim predicts
//   against   the reading is what the claim's failure would look like
//   mixed     it leans both ways, or sits between the letter and the market
//   open      one reading, no trend, or no way to grade it here
// Rows and their rules:
//   revenue    the monthly rate the two labs' disclosed run-rates compounded
//              at lately, against the rate the letter's path needs and the
//              buy-side's: at or above the letter's is with, at or below the
//              buy-side's top is against, between is mixed
//   progress   the released frontier's trailing-twelve-month pace in 2024s
//              per year, against the letter's "already 1.5 to 2 times": at or
//              above 1.5 with, at or below 1.1 against
//   spot       where prediction markets put GPU rent at their furthest month
//              against today: down more than 10% is against, up more than 10%
//              with; today's spot premium is reported, not graded
//   nand       the scarcity relay's read of NAND (tight / splitting / easing)
//   memory     the relay's read of DRAM
//   spending   the Jevons tracker's all-labs row: price down and spend up is
//              with, price down and spend down is against
//   kwh        the share of the letter's lab revenue per kWh that contract
//              rent already takes on the newest chip (reported, not graded)
//   diffusion  the coding share of the largest apps' tokens (one reading)
//   intensity  the spend per head of a top-1% business against the letter's
//              route (reported, not graded)
//   book       the fund's own 13F (reported, not graded)
// The gap is the share of graded rows that read against. A third or more is a
// tension; two thirds or more means the dashboard's data and the letter cannot
// both be describing the same year.
// Inputs: the feeds bullCase, capabilityPace, kwhLadder, beyondCoding,
// scarcityRelay, jevons, polymarketGpu (server/*.js of the same names).
// ============================================================================
import { fin } from '../lib.js'

const pc = (v, dp = 1) => (fin(v) ? `${(v * 100).toFixed(dp)}%` : '—')
const signed = v => (fin(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(0)}%` : '—')
const bn = v => (!fin(v) ? '—' : v >= 1000 ? `$${(v / 1000).toFixed(1)}T` : `$${Math.round(v)}B`)
const safe = async fn => { try { return await fn() } catch { return null } }
const relayRead = s => (s === 'tight' ? 'with' : s === 'easing' ? 'against' : s === 'splitting' || s === 'balanced' ? 'mixed' : 'open')

export default {
  id: 'ai-bull-case',
  domain: 'ai',
  order: 5,
  title: 'The bull case, claim by claim',
  question: 'A fund letter argues AI revenue, compute and memory are about to run far ahead of what is priced. Which of its claims does this dashboard\'s own data support?',
  see: 'Charts: Models & Labs → pace of progress, revenue glide path; Compute → scarcity relay, who keeps a kWh; Tokens → Jevons by lab, intensity ladder, beyond coding.',
  labels: { claims: 'What the letter claims', implied: 'What this dashboard reads', gives: 'How to read the pattern' },
  async compute(ctx) {
    const [B, P, K, C, R, J, M] = await Promise.all(['bullCase', 'capabilityPace', 'kwhLadder', 'beyondCoding', 'scarcityRelay', 'jevons', 'polymarketGpu'].map(n => safe(() => ctx.source(n))))
    if (!B?.available) return { status: 'unavailable', headline: 'The letter\'s figures are not in the Research Database copy this dashboard can read.', asOf: ctx.today }
    const claim = id => B.claims.find(c => c.id === id), rows = []
    const add = (id, label, read, display, note, graded = true) => rows.push({ id, label, read, display, note, graded: graded && read !== 'open', pages: claim(id)?.pages })

    const g = B.glide.combined, base = g.paths.find(p => p.id === 'base'), buy = g.paths.find(p => p.who === 'market')
    if (g.trailing && base && buy) {
      const t = g.trailing.monthly, read = t >= base.monthly ? 'with' : t <= buy.monthlyHigh ? 'against' : 'mixed'
      add('revenue', 'Lab revenue pace', read, `${pc(t)} a month`, `The two labs' disclosed run-rates compounded at ${pc(t)} a month from ${g.trailing.from} to ${g.trailing.to} (${bn(g.trailing.fromV)} to ${bn(g.trailing.toV)}). The letter's path to ${bn(base.value)} needs ${pc(base.monthly)} a month for ${g.months} months; the buy-side's, as the letter describes it, ${pc(buy.monthlyLow)} to ${pc(buy.monthlyHigh)}.${B.glide.single?.trailing ? ` ${B.glide.single.labs[0]} alone: ${pc(B.glide.single.trailing.monthly)} a month over its last ${B.glide.single.trailing.months} months.` : ''}`)
    }
    if (P?.trailing) {
      const t = P.trailing.pace, lo = P.letter?.alreadyFaster?.overall?.[0] ?? 1.5, read = t >= lo ? 'with' : t <= 1.1 ? 'against' : 'mixed'
      add('progress', 'Pace of progress', read, `${t.toFixed(2)}× 2024`, `The best released model gained ${P.trailing.gain} points on Epoch's capability index in the last twelve months, ${t.toFixed(2)} times its gain in ${P.unit.year} (${fin(P.trailing.fit) ? P.trailing.fit.toFixed(2) : '—'} fitted). The letter says overall progress is already ${P.letter?.alreadyFaster?.overall?.join(' to ') || '1.5 to 2'} times faster and forecasts ${P.letter?.forecast2027?.median ?? 3} for next year, but for one lab's internal models, which this cannot see.`)
    }
    const fw = (M?.chips || []).map(c => { const last = c.months?.filter(m => fin(m.implied)).at(-1); return c.index && last ? { label: c.label, month: last.month, ch: last.implied / c.index.v - 1, now: c.index.v, then: last.implied } : null }).filter(Boolean)
    if (fw.length) {
      const avg = fw.reduce((a, x) => a + x.ch, 0) / fw.length, read = avg <= -0.1 ? 'against' : avg >= 0.1 ? 'with' : 'mixed', spot = (R?.gaps || []).filter(x => x.input === 'gpu' && fin(x.gap))
      add('spot', 'Spot compute reprices upward', read, `${signed(avg)} priced by ${fw[0].month.slice(0, 4)}`, `Prediction markets put the rental index at ${fw.map(x => `${x.label} $${x.then.toFixed(2)} for ${x.month} against $${x.now.toFixed(2)} now (${signed(x.ch)})`).join('; ')}. ${spot.some(x => x.gap > 0) ? `Today's spot market: ${spot.filter(x => x.gap > 0).map(x => `${x.label.replace(', per hour', '')} ${Math.round(x.gap * 100)}% above contract`).join(', ')}${spot.some(x => x.gap < 0) ? `; ${spot.filter(x => x.gap < 0).map(x => `${x.label.replace(', per hour', '')} ${Math.round(-x.gap * 100)}% below`).join(', ')}` : ''}. ` : ''}The row grades the forward price, not today's premium.`)
    }
    const stage = k => [...(R?.past || []), ...(R?.next || [])].find(s => s.key === k)
    const nand = stage('nand'), hbm = stage('hbm')
    if (nand) add('nand', 'NAND as agent cache', relayRead(nand.status), nand.status, `${nand.why}. ${nand.evidence.map(e => `${e.label}: ${e.reading}`).join('. ')}.`)
    if (hbm) add('memory', 'Memory stays short', relayRead(hbm.status), hbm.status, `${hbm.why}. ${hbm.evidence.map(e => `${e.label}: ${e.reading}`).join('. ')}. This tests whether memory is short, not the letter's figure for AI's share of wafers, which nothing here measures.`)
    if (J?.all && fin(J.all.dPrice) && fin(J.all.dSpend)) {
      const read = J.all.dPrice < 0 ? (J.all.dSpend > 0 ? 'with' : 'against') : 'open'
      add('intensity', 'Spending rises as tokens get cheaper', read, `spend ${signed(J.all.dSpend)}`, `Across the model-variants carrying ${pc(J.coverage, 1)} of OpenRouter's tokens, the price paid changed ${signed(J.all.dPrice)} and spending ${signed(J.all.dSpend)} between the first and last week of ${J.all.days} days (β ${fin(J.all.beta) ? J.all.beta.toFixed(2) : '—'}). One router, one window: a small part of the labs' sales, weighted to cheap open models.`)
    }
    const lead = K?.chips?.length ? [...K.chips].sort((a, b) => (b.launch || '').localeCompare(a.launch || ''))[0] : null
    if (lead?.rentShare && K.letter) add('kwh', 'What a kWh earns', 'open', `rent takes ${pc(lead.rentShare.recent, 0)}`, `A ${lead.name} on a one-year contract rents for $${lead.perKwh.rentContract.toFixed(2)} per kWh it draws, ${pc(lead.rentShare.recent, 0)} of the $${K.letter.recent} the letter says a lab earns from a kWh on a leading model${fin(lead.spotShare?.recent) ? ` (${pc(lead.spotShare.recent, 0)} at spot)` : ''}. Its older-model figure, $${K.letter.older}, is below what any chip here rents for per kWh. The letter's number cannot be rebuilt from public data, only compared.`, false)
    const cod = C?.week?.buckets?.find(b => b.id === 'coding'), ag = C?.week?.buckets?.find(b => b.id === 'agents')
    if (cod) add('diffusion', 'Adoption broadens beyond coding', 'open', `${pc(cod.share, 0)} coding`, `Coding tools carried ${pc(cod.share, 0)} of the tokens OpenRouter's twenty largest apps routed last week${ag ? `, general agents ${pc(ag.share, 0)}` : ''}${fin(C.chat?.codingShare) ? `; in Claude's chat product, computer and maths tasks were ${C.chat.codingShare}% of usage` : ''}. One reading: the claim is about next year, and the test is this share falling while volume grows.`, false)
    const top = B.intensity?.rungs?.filter(r => r.source === 'Ramp').at(-1), route = B.intensity?.rungs?.at(-1)
    if (top && route) rows.push({ id: 'route', label: 'Spend per person on the heavy-user route', read: 'open', display: `${Math.round(route.mid / top.mid)}× a top-1% firm`, graded: false, pages: claim('intensity')?.pages, note: `The letter's route is ${route.people.low.toLocaleString('en-US')} people at $${(route.mid / 1e6).toFixed(0)} million a year each. A top-1% business in Ramp's data spends about $${Math.round(top.mid / 1000)}k per employee a year. The upper figure is a lab's own use at list price.` })
    if (B.book) rows.push({ id: 'book', label: 'The fund\'s own book', read: 'open', display: `13F, ${B.book.period}`, graded: false, pages: claim('book')?.pages, note: `Stock positions at ${B.book.period} (filed ${B.book.filed}): ${B.book.positions.slice(0, 4).map(p => `${p.name} ${fin(p.weight) ? pc(p.weight, 0) : ''}`.trim()).join(', ')}. Option lines by notional: ${B.book.options.slice(0, 4).map(o => `${o.name} ${o.kind}s`).join(', ') || 'none'}. A 13F shows U.S.-listed longs and options only: no shorts, no private stakes, no foreign listings, and the quarter ended after the fund had sold half its public longs.` })

    const graded = rows.filter(r => r.graded), against = graded.filter(r => r.read === 'against'), withIt = graded.filter(r => r.read === 'with'), mixed = graded.filter(r => r.read === 'mixed')
    if (!graded.length) return { status: 'unavailable', headline: 'None of the letter\'s claims could be read against a feed just now.', asOf: ctx.today }
    const gap = against.length / graded.length
    const status = gap >= 2 / 3 ? 'contradiction' : gap >= 1 / 3 ? 'tension' : 'consistent'
    const list = xs => xs.map(r => r.label.toLowerCase()).join(', ')
    return {
      status, asOf: ctx.today,
      headline: `Of ${graded.length} claims this dashboard can grade, ${withIt.length} read with the letter${withIt.length ? ` (${list(withIt)})` : ''}, ${against.length} against${against.length ? ` (${list(against)})` : ''} and ${mixed.length} mixed${mixed.length ? ` (${list(mixed)})` : ''}.`,
      claims: B.claims.map(c => ({ label: rows.find(r => r.id === c.id)?.label || c.id, display: `pp. ${c.pages}`, kind: 'forecast', source: B.letter.title, asOf: B.letter.dated, note: c.claim })),
      implied: rows.map(r => ({ label: r.label, display: `${r.read}: ${r.display}`, note: r.note })),
      gap: { label: 'Share of graded claims the data reads against', value: gap, display: `${against.length} of ${graded.length}`, tension: 1 / 3, contradiction: 2 / 3, max: 1,
        note: 'Each graded row is one of the letter\'s claims set beside a reading made elsewhere on these tabs. "Against" means the reading is what the claim failing would look like; it does not mean the claim is false, since most are forecasts for next year.' },
      gives: [
        { label: 'The present and the path are different claims', note: 'Rows about the shortage as it stands (memory, the spot premium on new chips) test how the letter describes the market. Rows about pace (revenue compounding, capability arriving, rents still rising) test its forecast. It can be right on the first and early, or wrong, on the second.' },
        { label: 'Against does not mean false', note: 'Most of these claims are about next year. A row reads against when the latest measurement is what the claim failing would look like so far.' },
        { label: 'The letter and the market can both be wrong', note: 'Revenue growing between the two paths is a miss for both. A row labelled mixed is usually that.' },
        { label: 'What cannot be seen from here', note: 'The letter rests on what happens inside one lab: agent-hours per researcher, internal models, tokens valued at list price. None of that is public, so those rows stay open.' },
      ],
      watch: [
        g.trailing && base && { label: 'The next disclosed run-rate', display: `needs ${pc(base.monthly)} a month`, note: `Each new figure lands on the revenue glide path. ${bn(g.start.v)} growing ${pc(base.monthly)} a month is ${bn(g.start.v * (1 + base.monthly) ** 3)} three months on.` },
        P?.needs?.length && { label: 'The next frontier model', display: `index ${Math.round(P.leader.eci)} now`, note: `At the letter's median pace the released frontier ends ${P.needs[1]?.year} near ${Math.round(P.needs[1]?.level)}. A release that moves the index by ten points or more in one step is what acceleration would look like from outside.` },
        fw.length && { label: 'Prediction-market rent for the furthest month', display: fw.map(x => `${x.label} ${signed(x.ch)}`).join(', '), note: 'If the letter is right about spot compute, these curves have to turn up.' },
        nand && { label: 'NAND wafers: spot against contract', display: nand.status, note: 'The cache thesis needs the data-center part of NAND to stay tight while the consumer part clears. Enterprise SSD contracts falling would be the break.' },
      ].filter(Boolean),
      math: [`Graded rows: ${graded.map(r => `${r.label} = ${r.read}`).join('; ')}.`, `Gap = ${against.length} against ÷ ${graded.length} graded = ${gap.toFixed(2)}.`],
      sources: [B.letter.title, ...(B.letter.sources || []).map(s => s.name), 'Epoch AI (capability index)', 'Polymarket', 'OpenRouter', 'TrendForce', 'Ramp AI Index'],
      note: B.letter.basis,
    }
  },
}
