// ============================================================================
// Compute multipliers: do efficiency gains add to chip demand or replace it?
// A lab's prospectus presents algorithmic efficiency ("compute multipliers")
// as the thing that compounds, with hardware the input being multiplied. The
// same lab has contracted to pay for far more hardware than it uses today.
// Both can be true only if cheaper intelligence sells enough more of it:
//   chips = multiplier ^ (pass-through × elasticity − 1)
// This check does not measure the multiplier (nobody publishes it). It lists
// the readings that would look different if multipliers were replacing chips,
// each graded by a printed rule in server/computeMultipliers.js:
//   adds       the reading is what "efficiency adds to chip demand" predicts
//   replaces   the reading is what "efficiency replaces chips" would look like
//   mixed      the two readings of that row sit on either side of break-even
//   open       not measurable from what is on file
// Rows: elasticity against break-even in the open-weight market (pass-through
// taken as 1) and at the closed lab (pass-through computed from its filing);
// rent on older chips; what the lab has contracted to pay over the next twelve
// months against its bill today; suppliers' backlog. Capex-guidance revisions
// and tokens per task are listed and left open.
// The gap is the share of graded rows that read "replaces". A third or more
// is a tension with the view that chip demand keeps growing; two thirds or
// more means the data is describing chips being replaced.
// Input: the feed computeMultipliers (server/computeMultipliers.js).
// ============================================================================
import { fin } from '../lib.js'

const bn = v => (!fin(v) ? '—' : v >= 1e6 ? `$${(v / 1e6).toFixed(2)}T` : `$${(v / 1e3).toFixed(1)}B`)

export default {
  id: 'compute-multipliers',
  domain: 'ai',
  order: 6,
  title: 'Efficiency gains: more chips or fewer?',
  question: 'Labs say algorithms now multiply what each chip does. If so, do they need fewer chips, or does cheaper intelligence sell enough more to need more of them?',
  see: 'Charts: Compute → Efficiency: add or replace? (the map, the what-if, who kept the gain, what the lab has signed); Tokens → Jevons by lab, price trends; Models & Labs → lab economics.',
  labels: { claims: 'What is claimed', implied: 'What this dashboard reads', gives: 'How to read the pattern' },
  async compute(ctx) {
    let M = null
    try { M = await ctx.source('computeMultipliers') } catch { /* reported below */ }
    if (!M?.tells) return { status: 'unavailable', headline: 'The compute-multiplier readings could not be built just now.', asOf: ctx.today }
    const graded = M.tells.filter(t => t.graded && t.read !== 'open'), n = k => graded.filter(t => t.read === k).length
    if (!graded.length) return { status: 'unavailable', headline: 'None of the tells could be graded just now.', asOf: ctx.today }
    const gap = n('replaces') / graded.length
    const status = gap >= 2 / 3 ? 'contradiction' : gap >= 1 / 3 ? 'tension' : 'consistent'
    const L = M.lab, C = L?.commitments, sv = L?.serving, labS = M.pass?.lab
    const list = k => graded.filter(t => t.read === k).map(t => t.label.toLowerCase().replace(/\?$/, '')).join('; ')
    return {
      status, asOf: M.asOf || ctx.today,
      headline: `Of ${graded.length} tells, ${n('adds')} read that efficiency gains add to chip demand${n('adds') ? ` (${list('adds')})` : ''}, ${n('replaces')} that they replace it${n('replaces') ? ` (${list('replaces')})` : ''} and ${n('mixed')} are mixed${n('mixed') ? ` (${list('mixed')})` : ''}.`,
      claims: [
        L && { label: 'Efficiency compounds', display: 'size not disclosed', kind: 'claim', source: `${L.name} prospectus`, asOf: C?.asOf, note: 'The filing defines compute multipliers as algorithmic and methodological improvements that raise the output of a given amount of compute, says its researchers produce them at an accelerating pace, and gives no figure for their size.' },
        L && { label: 'Revenue outgrew compute', display: `${L.span.revenue}× against ${L.span.compute}×`, kind: 'filed', source: `${L.name} prospectus`, asOf: L.quarters.at(-1).end, note: `Quarterly revenue rose ${L.span.revenue} times and the compute bill ${L.span.compute} times between ${L.span.from} and ${L.span.to}. Revenue per compute dollar went from $${L.span.perCompute[0].toFixed(2)} to $${L.span.perCompute[1].toFixed(2)}. That ratio also holds pricing, customer mix and how fully the chips are used.` },
        C && { label: 'Compute contracted', display: bn(C.aggregate), kind: 'filed', source: `${L.name} prospectus`, asOf: C.asOf, note: `The filing's own total of contractual obligations, substantially all compute and infrastructure: ${C.years.toFixed(0)} years of the bill at its latest quarterly rate. ${bn(C.terminable)} of it can still be terminated or is conditional.` },
      ].filter(Boolean),
      implied: M.tells.map(t => ({ label: t.label, display: `${t.read}: ${t.display}`, note: `${t.note} Rule: ${t.rule}` })),
      gap: { label: 'Share of graded tells that read "replaces"', value: gap, display: `${n('replaces')} of ${graded.length}`, tension: 1 / 3, contradiction: 2 / 3, max: 1,
        note: 'Each row is a reading that would look different if software were replacing chips. "Replaces" on a row does not mean chip demand is falling; it means that reading is what falling demand would look like.' },
      gives: [
        { label: 'Two numbers decide it, and one is the lab\'s choice', note: `Chips rise when pass-through × elasticity is above 1. Pass-through is how much of a gain reaches the price.${fin(labS?.s) ? ` ${L.name} passes on about ${(labS.s * 100).toFixed(0)}% by this dashboard's rough reading, so its serving fleet grows only if elasticity is above ${M.breakEven.lab.toFixed(1)}.` : ''} In the open-weight market the gain reaches the price and the break-even is 1.` },
        { label: 'A lab that keeps the gain frees chips for research', note: `${sv ? `Only ${(sv.now.servingShare * 100).toFixed(0)}% of ${L.name}'s compute served customers in ${sv.now.label}. ` : ''}Efficiency in serving lowers what that part needs, and the rest is a race against rivals with the same tools. This is why the lab can describe hardware as the thing being multiplied and still sign for more of it.` },
        { label: 'What is signed is the reading to trust', note: 'Elasticity readings here disagree with each other by a factor of four and all of them mix growth with price response. Contracts, backlog and rent are decisions made with money. A deferral, a cut or a termination would show there first.' },
        { label: 'What cannot be seen from here', note: 'The size of any multiplier; tokens needed per task; what the lab charges per token; and guidance revisions. A model that does the same job in fewer tokens would show up as weak token growth.' },
      ],
      watch: [
        C && { label: 'The next filed commitments total', display: bn(C.aggregate), note: `It rose from ${C.history.map(h => `${bn(h.aggregate)} (${h.form})`).join(' to ')}. A total that falls, or a larger share marked terminable, is the tell.` },
        L && { label: 'Revenue per compute dollar', display: `$${L.latest.perCompute.toFixed(2)} in ${L.latest.label}`, note: `It was $${fin(L.latest.prior) ? L.latest.prior.toFixed(2) : '—'} in ${L.latest.priorLabel}. Compute delivered ahead of revenue lowers it for a quarter; a run of declines would mean the gain is no longer being kept.` },
        { label: 'Rent on older chips', display: M.tells.find(t => t.id === 'old-chips')?.display || '—', note: 'Falling rent on the oldest chips while new ones stay tight is what software substituting for hardware would look like first.' },
        { label: 'The latest quarter\'s elasticity at list price', display: M.arcs.filter(a => fin(a.elasticity)).map(a => `${a.quarter} ${a.elasticity.toFixed(1)}`).join(', ') || '—', note: 'Below 1 for two quarters running in the open-weight market would turn the first row to "replaces".' },
      ].filter(Boolean),
      math: [
        'chips = m^(s·e − 1): m the multiplier, s pass-through, e elasticity. Break-even at s·e = 1.',
        fin(labS?.s) ? `Lab pass-through: price ratio ${labS.priceRatio} ÷ revenue-per-serving-dollar ratio ${labS.marginRatio} = cost ratio ${labS.costRatio}; ln(${labS.priceRatio}) ÷ ln(${labS.costRatio}) = ${labS.s} (band ${labS.band.join(' to ')}).` : 'Lab pass-through: not computable without a price change for closed models.',
        `Graded rows: ${graded.map(t => `${t.label} = ${t.read}`).join('; ')}.`,
        `Gap = ${n('replaces')} replaces ÷ ${graded.length} graded = ${gap.toFixed(2)}.`,
      ],
      sources: M.sources,
      note: M.notes?.[1],
    }
  },
}
