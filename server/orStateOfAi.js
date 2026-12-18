// ============================================================================
// OPENROUTER'S YEAR — the router's State of AI 2026 report (Dec 2025 to Nov
// 2026) set beside what this dashboard measures from the same router, from
// the Vercel gateway and from Ramp. AI Economy → Tokens, /api/or-state-of-ai.
//
// The report's figures are kept by hand in the Research Database
// (data/curated/openrouter-state-of-ai-2026.json, each block naming its
// figure); lab names come from that file, so this public repo names none.
//
//   checks    one row per claim the dashboard can test: the report's figure,
//             the dashboard's own, and a reading. "agrees" means within 10%
//             for a volume or price and within five points for a share;
//             "different venue" and "different measure" are not disagreement.
//   since     the report closes on Nov 30 in the middle of a six-week stall in
//             spend. The Jevons tracker's daily series (tokens and the price
//             actually paid) runs on, so the weeks after the report are here.
//   ladder    the token ladder prices a typical token at list with no cache.
//             The report says how much input is read from cache and how much
//             input there is per output token; repricing the two labs' list
//             prices at that mix is set against what Ramp customers pay.
//   frontier  the four closed frontier labs' split of spend on OpenRouter (the
//             report) and on the Vercel gateway (latest week).
//   agents, decomposition, adds
//             what the dashboard cannot measure at all: who sends the tokens,
//             why the price fell, and the rest of the report's findings.
//
// Nothing here is fetched: the feeds are the dashboard's own routes.
// ============================================================================

const FILE = ['data', 'curated', 'openrouter-state-of-ai-2026.json']
const H = 3600e3, DAY = 86400e3
const fin = v => v != null && Number.isFinite(v)
const rnd = (v, d = 2) => (fin(v) ? Math.round(v * 10 ** d) / 10 ** d : null)
const plain = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')
const iso = t => new Date(t).toISOString().slice(0, 10)

// a daily series → the seven days starting on `monday`; null unless all seven are there
export function weekSum(series, monday) {
  const t0 = Date.parse(`${monday}T00:00:00Z`)
  const rows = (series || []).filter(p => { const t = Date.parse(`${p.d}T00:00:00Z`); return t >= t0 && t < t0 + 7 * DAY })
  if (rows.length < 7) return null
  const tokens = rows.reduce((a, p) => a + (p.tokens || 0), 0), spend = rows.reduce((a, p) => a + (p.spend || 0), 0)
  return { week: monday, tokens, spend, price: tokens > 0 ? spend / tokens * 1e6 : null }
}

// every complete Monday-to-Sunday week the daily series holds
export function weeksOf(series) {
  const days = (series || []).map(p => p.d).sort()
  if (!days.length) return []
  let t = Date.parse(`${days[0]}T00:00:00Z`)
  while (new Date(t).getUTCDay() !== 1) t += DAY
  const out = []
  for (; t <= Date.parse(`${days.at(-1)}T00:00:00Z`); t += 7 * DAY) { const w = weekSum(series, iso(t)); if (w) out.push(w) }
  return out
}

// the price of a typical token, per million: `inputPerOutput` input tokens for each output token, `cached` of the input read from cache
export function typicalPrice(list, { cached = 0, inputPerOutput }) {
  if (!list || !fin(list.input) || !fin(list.output) || !fin(inputPerOutput) || inputPerOutput <= 0) return null
  const o = 1 / (1 + inputPerOutput), read = fin(list.cacheRead) ? list.cacheRead : list.input
  return o * list.output + (1 - o) * ((1 - cached) * list.input + cached * read)
}

// shares of a group's spend among `labs` only (a venue's lab rows carry each lab's percent of all spend)
export function splitAmong(rows, labs, field = 'spend') {
  const want = new Map(labs.map(l => [plain(l), l])), got = {}
  for (const r of rows || []) { const l = want.get(plain(r.name)) || want.get(plain(r.key)); if (l && fin(r[field])) got[l] = (got[l] || 0) + r[field] }
  const sum = Object.values(got).reduce((a, v) => a + v, 0)
  return sum > 0 ? Object.fromEntries(labs.map(l => [l, fin(got[l]) ? got[l] / sum : null])) : null
}

// how two figures compare: `kind` level (relative) or share (points)
export function reading(report, ours, kind = 'level') {
  if (!fin(report) || !fin(ours)) return null
  const gap = kind === 'share' ? ours - report : ours / report - 1
  return { gap: rnd(gap, 3), read: Math.abs(gap) <= (kind === 'share' ? 0.05 : 0.1) ? 'agrees' : 'differs' }
}

// the report's stated parts of the price decline plus whatever it left unstated
export function decomposition(D) {
  if (!D?.parts?.length || !fin(D.total)) return null
  const stated = D.parts.reduce((a, p) => a + p.points, 0), rest = rnd(D.total - stated, 1)
  return { total: D.total, parts: [...D.parts.map(p => ({ ...p, stated: true })), ...(Math.abs(rest) >= 0.5 ? [{ id: 'unstated', label: 'Not broken out (includes list-price cuts)', points: rest, stated: false, note: D.unstated || null }] : [])] }
}

const T = v => `${(v / 1e12).toFixed(v >= 1e14 ? 0 : 1)} trillion`
const usdM = v => `$${v >= 0.1 ? v.toFixed(2) : +v.toPrecision(2)}`
const pc = (v, d = 0) => `${v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(d)}%`
const spc = (v, d = 0) => `${v > 0 ? '+' : ''}${pc(v, d)}`
const mult = v => `${v >= 10 ? Math.round(v) : v.toFixed(1)}×`
const day = d => { const [, m, dd] = d.split('-'); return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m - 1]} ${+dd}` }

export function build(R, feeds = {}, now = Date.now()) {
  const { jevons, elasticity, market, gateway, coding } = feeds
  const daily = jevons?.all?.series || [], weeks = weeksOf(daily), wk = m => weeks.find(w => w.week === m) || null
  const J = R.jevons || {}, Y = R.year || {}, checks = []
  const add = c => { if (c) checks.push(c) }
  const here = { jevons: 'Jevons by lab (this tab)', elasticity: 'The elasticity test (this tab)', ladder: 'The token ladder (this tab)', gateway: 'Managed inference (this tab)', coding: 'Beyond coding (this tab)' }

  // ── scale: the report's stated weeks against the dashboard's count of the same weeks
  for (const w of Y.weeks || []) {
    const mine = wk(w.week); if (!mine) continue
    add({ id: `week-${w.week}`, topic: 'Scale', claim: `Tokens routed in the week of ${day(w.week)}`, report: { value: w.tokens, text: T(w.tokens), fig: Y.fig },
      ours: { value: mine.tokens, text: T(mine.tokens), basis: 'each model\'s daily tokens from its OpenRouter page, summed', where: here.jevons }, ...reading(w.tokens, mine.tokens) })
  }

  // ── the price actually paid in the report's last week
  const lastW = wk(J.to)
  if (lastW && fin(J.price?.[1])) add({ id: 'price-paid', topic: 'Price', claim: `Price paid per million tokens, week of ${day(J.to)}`, report: { value: J.price[1], text: usdM(J.price[1]), fig: J.fig },
    ours: { value: rnd(lastW.price, 3), text: usdM(lastW.price), basis: 'spend ÷ tokens at OpenRouter\'s effective prices, free tokens included', where: here.jevons }, ...reading(J.price[1], lastW.price) })

  // ── the long run: the report's eleven months against the dashboard's shorter, list-priced archive
  const E = elasticity?.router
  if (E && fin(J.paidTokensMultiple)) add({ id: 'long-run', topic: 'Jevons', claim: 'Tokens, spend and price over the year',
    report: { text: `tokens ${mult(J.paidTokensMultiple)}, spend ${mult(J.paidSpendMultiple)}, price ${pc(J.priceChange)}`, period: `${day(J.from)} to ${day(J.to)}, paid traffic at prices paid`, fig: J.fig },
    ours: { text: `tokens ${mult(E.volumeMultiple)}, spend ${mult(E.spendMultiple)}, price ${pc(E.priceChange)}`, period: `${day(E.from)} to ${day(E.to)}, all traffic at list prices`, where: here.elasticity },
    read: E.spendUpWhilePriceDown ? 'same direction' : 'differs', note: 'The dashboard\'s archive starts four months later and prices tokens at list, so its multiples are smaller. Both show spending rising as price fell.' })

  // ── the autumn stall, and what came after the report closed
  const st = J.stall, s0 = st?.spendMultiple?.[0], s1 = st?.spendMultiple?.[1], t0 = st?.tokensMultiple?.[0], t1 = st?.tokensMultiple?.[1]
  let since = null
  if (weeks.length >= 3 && s0 && s1) {
    const first = weeks[0], atStallEnd = wk(s1.week), stall = weeks.filter(w => w.week <= s1.week), level = stall.length ? stall.reduce((a, w) => a + w.spend, 0) / stall.length : null
    const lastCovered = J.to || s1.week, after = weeks.filter(w => w.week > lastCovered), latest = weeks.at(-1), inReport = wk(lastCovered), s2 = st.spendMultiple?.[2]
    if (atStallEnd && first.week < s1.week) add({ id: 'stall', topic: 'Jevons', claim: 'Spend stalled in the autumn while tokens kept growing',
      report: { text: `spend ${spc(s1.value / s0.value - 1)}, tokens ${spc(t1.value / t0.value - 1)}`, period: `week of ${day(s0.week)} to week of ${day(s1.week)}`, fig: J.fig },
      ours: { text: `spend ${spc(atStallEnd.spend / first.spend - 1)}, tokens ${spc(atStallEnd.tokens / first.tokens - 1)}`, period: `week of ${day(first.week)} to week of ${day(s1.week)}`, where: here.jevons },
      read: Math.abs(atStallEnd.spend / first.spend - 1) <= 0.1 && atStallEnd.tokens > first.tokens * 1.1 ? 'agrees' : 'differs', note: 'The dashboard\'s daily archive begins three weeks into the stall, so it sees the flat stretch but not its start.' })
    // the report has spend passing its October level in its last week; say so when the dashboard's count does not
    if (inReport && atStallEnd && s2 && fin(level)) add({ id: 'stall-end', topic: 'Jevons', claim: `Spend in the report's last week, the week of ${day(lastCovered)}`,
      report: { value: rnd(s2.value / s1.value - 1, 3), text: `${spc(s2.value / s1.value - 1)} on the week before`, fig: J.fig },
      ours: { value: rnd(inReport.spend / atStallEnd.spend - 1, 3), text: `${spc(inReport.spend / atStallEnd.spend - 1)} on the week before`, where: here.jevons },
      read: Math.abs((s2.value / s1.value) - (inReport.spend / atStallEnd.spend)) <= 0.05 ? 'agrees' : 'differs', note: 'The report has spend passing its October level in this week. The dashboard\'s count is flat here and steps up a week later. The cause of the one-week difference is not known.' })
    if (fin(level) && latest) since = { level: rnd(level, 0), levelWeeks: stall.length, levelSpan: stall.length ? [stall[0].week, stall.at(-1).week] : null, reportEnds: R.report.covers.to,
      weeks: weeks.map(w => ({ week: w.week, tokens: w.tokens, spend: rnd(w.spend, 0), price: rnd(w.price, 4), vsLevel: rnd(w.spend / level - 1, 3), after: w.week > lastCovered })),
      latest: { week: latest.week, spend: rnd(latest.spend, 0), vsLevel: rnd(latest.spend / level - 1, 3), tokens: latest.tokens, price: rnd(latest.price, 4) }, weeksAfter: after.length, lastCovered, precedents: st.precedents, reportReading: st.reportReading }
  }

  // ── the mix: output share and open-weight share
  const ipo = R.tokenShape?.inputPerOutput?.all?.[1]
  if (fin(ipo) && fin(market?.outputShare)) add({ id: 'output-share', topic: 'Mix', claim: 'Output tokens as a share of all tokens', report: { value: rnd(1 / (1 + ipo), 4), text: pc(1 / (1 + ipo), 1), period: `${ipo} input tokens per output token, paid traffic, late November`, fig: R.tokenShape.fig },
    ours: { value: market.outputShare, text: pc(market.outputShare, 1), basis: 'OpenRouter\'s rankings, latest week', where: here.ladder }, ...reading(1 / (1 + ipo), market.outputShare, 'share') })
  const openR = R.open?.tokenShare?.at(-1), openE = elasticity?.series?.at(-1)
  if (openR && fin(openE?.openShare)) add({ id: 'open-tokens', topic: 'Mix', claim: 'Open-weight models\' share of tokens on OpenRouter', report: { value: openR.value, text: pc(openR.value), period: `week of ${day(openR.week)}`, fig: R.open.fig },
    ours: { value: openE.openShare, text: pc(openE.openShare), period: `week to ${day(openE.d)}`, basis: 'models with published weights, from the rankings archive', where: here.elasticity }, ...reading(openR.value, openE.openShare, 'share') })
  if (openR && fin(gateway?.open?.tokens)) add({ id: 'open-gateway', topic: 'Mix', claim: 'The same share on the Vercel gateway', report: { value: openR.value, text: pc(openR.value), period: 'OpenRouter', fig: R.open.fig },
    ours: { value: gateway.open.tokens / 100, text: pc(gateway.open.tokens / 100), period: `${day(gateway.window[0])} to ${day(gateway.window[1])}`, basis: 'labs whose main models are open, managed traffic', where: here.gateway }, gap: rnd(gateway.open.tokens / 100 - openR.value, 3), read: 'different venue',
    note: 'OpenRouter\'s customers route far more of their traffic to open-weight models than the Vercel gateway\'s do.' })
  if (fin(R.open?.spendShare?.latest) && fin(gateway?.open?.spend)) add({ id: 'open-spend', topic: 'Mix', claim: 'Open-weight models\' share of spend', report: { value: R.open.spendShare.latest, text: `about ${pc(R.open.spendShare.latest)}`, period: 'OpenRouter; closed models "nearly three-quarters"', fig: R.open.fig },
    ours: { value: gateway.open.spend / 100, text: pc(gateway.open.spend / 100), period: 'Vercel gateway, latest week', where: here.gateway }, gap: rnd(gateway.open.spend / 100 - R.open.spendShare.latest, 3), read: 'different venue' })

  // ── software's share: two measures that are not the same thing
  const soft = (R.tasks?.softwareShareByLab || []).map(r => r.software).filter(fin).sort((a, b) => a - b), codingB = coding?.week?.buckets?.find(b => b.id === 'coding')
  if (soft.length && fin(codingB?.share)) add({ id: 'software', topic: 'Use', claim: 'How much of the traffic is software work', report: { text: `${pc(soft[0])} to ${pc(soft.at(-1))} of a lab's tokens (median ${pc(soft[Math.floor(soft.length / 2)])})`, period: `${soft.length} labs, tokens classified by task`, fig: R.tasks.fig },
    ours: { value: codingB.share, text: pc(codingB.share), basis: 'tokens through coding tools among the twenty largest apps', where: here.coding }, read: 'different measure', note: 'The report classifies each request by task; the dashboard can only label the app that sent it.' })

  // ── the ladder repriced at the report's mix
  let ladder = null
  const two = market?.usage?.twoLabs, realized = market?.ladder?.find(r => r.id === 'realized'), cachedAll = R.priceDecomposition?.cachedShareOfPaidInput?.[1], ag = R.agents || {}
  if (two && fin(cachedAll) && fin(ipo)) {
    const agCached = ag.cachedShareOfInput?.chartLabelNov?.agentic, agIpo = R.tokenShape.inputPerOutput.agentic?.[1], hIpo = R.tokenShape.inputPerOutput.human, hCached = ag.cachedShareOfInput?.chartLabelNov?.human
    const rungs = [
      { id: 'list', label: 'At list, nothing cached', cached: 0, inputPerOutput: ipo, basis: 'what the token ladder shows' },
      fin(hCached) && fin(hIpo) && { id: 'human', label: 'At the mix of a human key', cached: hCached, inputPerOutput: hIpo, basis: `${pc(hCached)} of input cached, ${hIpo} input per output` },
      { id: 'platform', label: 'At the mix of all paid traffic', cached: cachedAll, inputPerOutput: ipo, basis: `${pc(cachedAll)} of input cached, ${ipo} input per output` },
      fin(agCached) && fin(agIpo) && { id: 'agentic', label: 'At the mix of an agentic key', cached: agCached, inputPerOutput: agIpo, basis: `${pc(agCached)} of input cached, ${agIpo} input per output` },
    ].filter(Boolean).map(r => ({ ...r, price: rnd(typicalPrice(two, r), 3) }))
    const labs = R.compare?.twoLabs || [], said = (R.labPrices?.average?.rows || []).filter(r => labs.some(l => plain(l) === plain(r.lab)))
    ladder = { list: { input: two.input, output: two.output, cacheRead: two.cacheRead, models: two.models }, rungs, realized: realized ? { price: realized.all, note: realized.note } : null,
      reported: said.map(r => ({ lab: r.lab, price: r.price })), reportedSpan: R.labPrices?.average?.span || null,
      caveat: 'The cache share and the input-to-output ratio are OpenRouter\'s platform-wide figures, which lean to open-weight agent traffic; the two labs\' own mix is not published. Ramp\'s customers and OpenRouter\'s are different populations.' }
    const plat = ladder.rungs.find(r => r.id === 'platform'), list = ladder.rungs.find(r => r.id === 'list')
    if (plat && realized && fin(realized.all)) add({ id: 'ladder', topic: 'Price', claim: 'Why businesses pay a fraction of list', report: { text: `${pc(cachedAll)} of paid input is read from cache`, fig: R.priceDecomposition.fig },
      ours: { text: `list ${usdM(list.price)} → ${usdM(plat.price)} at that mix; Ramp customers pay ${usdM(realized.all)}`, where: here.ladder }, read: 'explains', note: `Caching and the input-heavy mix take the two labs' list price down ${pc(1 - plat.price / list.price)}; what Ramp measures is ${pc(realized.all / plat.price)} of the repriced figure, against ${pc(realized.all / list.price)} of list.` })
  }

  // ── the four closed frontier labs, two venues
  let frontier = null
  const F = R.frontier, labs4 = R.compare?.frontierLabs || []
  if (F?.points?.length && labs4.length) {
    const latest = {}
    for (const p of F.points) for (const l of labs4) if (fin(p[l])) latest[l] = { value: p[l], period: p.period }
    for (const l of labs4) if (!latest[l] && F.ranges?.[l]) latest[l] = { low: F.ranges[l].low, high: F.ranges[l].high, value: (F.ranges[l].low + F.ranges[l].high) / 2, period: F.ranges[l].span }
    for (const l of labs4) if (F.ranges?.[l] && latest[l]) Object.assign(latest[l], { low: F.ranges[l].low, high: F.ranges[l].high, span: F.ranges[l].span })
    const gw = splitAmong(gateway?.labs, labs4)
    frontier = { basis: F.basis, fig: F.fig, labs: labs4.map(l => ({ lab: l, report: latest[l] || null, gateway: gw ? rnd(gw[l], 3) : null })), gatewayWindow: gateway?.window || null, points: F.points, yearChange: F.yearChange || null,
      note: 'The report\'s figures are from different weeks and so do not sum to 100%. The gateway column is one week of Vercel\'s managed traffic, split among the same four labs.' }
  }

  const A = ag.shareNov2026 ? { definition: ag.definition, fig: ag.fig, share: [['tokens', 'Tokens'], ['spend', 'Spend'], ['keys', 'API keys'], ['requests', 'Requests']].map(([k, label]) => ({ id: k, label, value: ag.shareNov2026[k], yearAgo: ag.shareDec2025?.[k] ?? null })),
    crossover: ag.crossover, perRequest: ag.tokensPerRequest, behaviour: ag.behaviour, cached: ag.cachedShareOfInput, pricePaid: ag.pricePaid, keys: ag.keys, gap: ag.agentOverHumanTokens,
    byLab: [...(ag.byLab || [])].sort((a, b) => (a.firstMonthAtHalf || '9999').localeCompare(b.firstMonthAtHalf || '9999') || b.nov2026 - a.nov2026) } : null

  const M = R.models || {}, P = R.providers || {}, O = R.organizations || {}, C = R.coding || {}, age = M.tokensByModelAge
  const adds = [
    age && { topic: 'Model turnover', value: pc(age.underThreeMonths.at(-1).value), text: `of November's tokens went to models less than three months old, up from ${pc(age.underThreeMonths[0].value)} a year earlier. Models older than six months fell from ${pc(age.overSixMonths[0])} to ${pc(age.overSixMonths[1])}.`, fig: M.fig, bears: 'The pace of progress (Models & Labs): a model\'s commercial life is now about a quarter.' },
    M.modelsPerLargeAccount && { topic: 'Switching', value: `${M.modelsPerLargeAccount.october} models`, text: `used on average by ${M.modelsPerLargeAccount.threshold} in October, up from ${M.modelsPerLargeAccount.june} in June. No lab kept more than ${pc(M.retentionMonthSix.best)} of its month-one accounts to month six.`, fig: M.fig, bears: 'Lab economics: customers at this router show little lock-in.' },
    C.openLabsShareOfCodingSpend && { topic: 'Coding spend', value: pc(C.openLabsShareOfCodingSpend.at(-1).value), text: `of coding spend went to three open-weight labs in the week of ${day(C.openLabsShareOfCodingSpend.at(-1).week)}, up from ${pc(C.openLabsShareOfCodingSpend[0].value)} a year earlier; the leading closed lab's share fell from ${pc(C.leadingClosedLabShareOfCodingSpend[0].value)} to ${pc(C.leadingClosedLabShareOfCodingSpend.at(-1).value)}.`, fig: C.fig, bears: 'The bull case (Models & Labs): coding is the best-established market, and it is the one being contested on price.' },
    R.open?.chinaShareOfOpenTokens && { topic: 'Where open models come from', value: pc(R.open.chinaShareOfOpenTokens.lastEightWeeks), text: `of open-weight tokens in the last eight weeks went to models from labs based in China (${pc(R.open.chinaShareOfOpenTokens.year)} over the year); ${R.open.chinaShareOfOpenTokens.labsInTopTen} of the ten largest open-weight labs are Chinese. Where a model was built is not where it runs.`, fig: R.open.fig, bears: 'Managed inference (this tab) and the token ladder\'s provider list.' },
    P.servingTraffic && { topic: 'Inference providers', value: `${P.servingTraffic[0]} → ${P.servingTraffic[1]}`, text: `providers served traffic. Weighted by tokens, the average open-weight model went from ${P.perOpenModel.tokenWeighted[0]} providers to ${P.perOpenModel.tokenWeighted[1]}; the most-used one had ${P.oneModel.providers}, at prices from ${usdM(P.oneModel.priceLow)} to ${usdM(P.oneModel.priceHigh)} per million (${P.oneModel.range}×).`, fig: P.fig, bears: 'The token ladder: the same weights do not sell at one price, so its cheapest-provider rung is a floor, not the market.' },
    P.agenticCache && { topic: 'Caching by providers', value: `${pc(P.agenticCache.medianRate[0])} → ${pc(P.agenticCache.medianRate[1])}`, text: `median share of agentic input that open-weight providers served from cache, ${P.agenticCache.span}; ${P.agenticCache.providersMeasured[1]} providers now carry meaningful agent traffic, up from ${P.agenticCache.providersMeasured[0]}.`, fig: P.fig, bears: 'GPU economics (Compute): a cached token costs the provider almost nothing to serve, so revenue per GPU-hour falls less than the price per token.' },
    O.enterprises && { topic: 'Enterprise budgets', value: pc(O.enterprises.ofThoseSpendFlatOrDown), text: `of the enterprise accounts that sent more tokens in November than in June spent the same or less (${pc(O.enterprises.moreTokens)} of ${O.enterprises.accounts.toLocaleString('en-US')} tracked accounts sent more).`, fig: O.fig, bears: 'What businesses pay (this tab, Ramp): usage can grow without spend growing.' },
    O.spendLimits && { topic: 'Spend limits', value: pc(O.spendLimits.keysThatHitLimit), text: `of keys under a spend limit hit it in October; ${pc(O.spendLimits.keysBelow80PercentOfLimit)} stayed below 80% of their ceiling. The limits work as circuit breakers, so they do not explain the stall.`, fig: O.fig, bears: 'The stall above.' },
    R.tasks?.media && { topic: 'Media', value: pc(R.tasks.media.shareOfClassifiedSpend), text: `of classified spend is image, video and speech work on about ${pc(R.tasks.media.shareOfTokens)} of tokens: ${Object.entries(R.tasks.media.prices).map(([k, v]) => `${k.toLowerCase()} ${usdM(v)}`).join(', ')} per million, against ${usdM(R.tasks.textBand[0])} to ${usdM(R.tasks.textBand[1])} for most text work.`, fig: R.tasks.fig, bears: 'Token counts understate media, which this dashboard does not track.' },
  ].filter(Boolean)

  const agree = checks.filter(c => c.read === 'agrees').length, differ = checks.filter(c => c.read === 'differs').length, tested = checks.filter(c => c.read === 'agrees' || c.read === 'differs').length
  return {
    available: true, built: new Date(now).toISOString(), reviewed: R.reviewed, report: R.report, caveat: R.caveat,
    year: Y, tally: { tested, agree, differ, other: checks.length - tested }, checks, since, ladder, frontier, agents: A, decomposition: decomposition(R.priceDecomposition), cachedShare: R.priceDecomposition?.cachedShareOfPaidInput || null,
    priceRatios: R.tokenShape?.priceRatios || null, jevons: { from: J.from, to: J.to, tokens: J.paidTokensMultiple, spend: J.paidSpendMultiple, price: J.price, priceChange: J.priceChange, open: J.open, closed: J.closed }, adds,
    notes: [
      'The report and the dashboard read the same router, so agreement shows the dashboard\'s archive is counting correctly; it is not independent confirmation of the market.',
      'A week is Monday to Sunday, named by its Monday. The dashboard\'s weekly figures sum each model\'s daily tokens and price them at what was paid that day; they cover about 99.5% of tokens and include free ones, which the report\'s "paid" figures leave out.',
      'Figures are the ones the report prints. Its charts\' weekly series were not extracted, so nothing here interpolates between two stated points.',
    ],
    source: 'OpenRouter, State of AI 2026 (figures kept in the Research Database); this dashboard\'s Jevons tracker, rankings archive and token ladder; Vercel AI Gateway leaderboards (CC BY 4.0); Ramp AI Index',
  }
}

export function createOrStateOfAi({ research, feeds = {}, now = () => Date.now() }) {
  let cache = null
  const safe = async f => { try { return await f?.() } catch { return null } }
  return {
    async get() {
      if (cache && now() - cache.ts < H) return cache.out
      const f = await research.read(FILE)
      if (!f?.data?.report) return research.missing('OpenRouter State of AI figures', FILE)
      const [jevons, elasticity, market, gateway, coding] = await Promise.all([safe(feeds.jevons), safe(feeds.elasticity), safe(feeds.market), safe(feeds.gateway), safe(feeds.coding)])
      const out = build(f.data, { jevons, elasticity, market, gateway, coding }, now())
      out.missing = Object.entries({ 'Jevons tracker': jevons?.all?.series?.length, 'elasticity test': elasticity?.router, 'token ladder': market?.usage, 'gateway shares': gateway?.labs, 'beyond coding': coding?.week }).filter(([, v]) => !v).map(([k]) => k)
      // a feed still warming up would freeze a thin answer for an hour
      if (!out.missing.length) cache = { ts: now(), out }
      return out
    },
  }
}
