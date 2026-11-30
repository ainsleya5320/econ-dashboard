// ============================================================================
// KWH LADDER — AI Economy → Compute → GPU economics: what one kilowatt-hour
// earns at each layer of the stack, and who keeps it.
//
// A bull-case letter argues that owners of short-term GPU capacity will be
// able to raise prices because a kilowatt-hour of inference now earns the lab
// about $11 on a leading model against about $2.40 on an older one. That is a
// claim about a split: of what the lab earns from a kWh, how much goes to the
// power company, the data center, the GPU owner, and how much stays with the
// lab. This dashboard already holds every layer but the last, so the split
// can be drawn chip by chip and watched.
//
// Per chip (those with both a rental price and a measured throughput), using
// the GPU economics panel's assumptions (PUE, power price, hosting, hours sold):
//   kW at the wall   chip power × PUE
//   electricity      kW × the power price                       per GPU-hour
//   hosting          the data center's charge                   per GPU-hour
//   rent             the one-year contract index, and marketplace spot
//   owner's take     rent − electricity − hosting: what is left for the
//                    hardware, its financing and the owner's margin
//   open-model       tokens an hour at the measured throughput × hours sold ×
//   revenue          the market price of the open reference model
// Everything is then divided by kW to give dollars per kWh, so chips of
// different sizes share one scale with the letter's two figures.
//   rentShare        rent per kWh ÷ the letter's lab revenue per kWh: the
//                    share of the lab's take that the GPU owner already gets
//   series           the contract index over time, as rent per kWh
//   forward          where prediction markets put the rental index by month
//                    (the Polymarket medians), as rent per kWh
//   implied          the letter's $ per kWh ÷ what a lab's tokens actually
//                    sell for (the Jevons tracker's price paid): the millions
//                    of tokens a kWh must serve for the figure to hold, beside
//                    the most an open 120B model has been measured to serve
//
// What this cannot say: the letter's figure is modelled lab revenue over the
// energy used for inference, for closed models whose throughput is not public;
// whether it is per kWh of chip power or of the whole facility is not stated
// (facility power is used here, which makes the rent shares conservative).
// ============================================================================

const H = 3600e3
const LETTER = ['data', 'curated', 'sa-letter-q3-2026.json']
const fin = v => v != null && Number.isFinite(v)
const rnd = (v, d = 2) => (fin(v) ? Math.round(v * 10 ** d) / 10 ** d : null)

// one chip's GPU-hour, layer by layer, in dollars an hour and dollars per kWh at the wall
export function chipLadder(chip, A, pricePerM) {
  const kw = (chip.tdpW * A.pue) / 1000, contract = chip.rental?.contract?.v, spot = chip.rental?.spot?.v, tps = chip.throughput?.max?.tps
  if (!(kw > 0) || !fin(contract)) return null
  const electricity = kw * A.electricityUsdPerKwh, hosting = A.hostingUsdPerGpuHour
  const tokensHourM = fin(tps) ? (tps * 3600 * A.utilization) / 1e6 : null, tokenRevenue = fin(tokensHourM) && fin(pricePerM) ? tokensHourM * pricePerM : null
  const hour = { electricity, hosting, rentContract: contract, rentSpot: fin(spot) ? spot : null, ownerTake: contract - electricity - hosting, tokenRevenue, sellerSpread: fin(tokenRevenue) ? tokenRevenue - contract : null }
  const per = Object.fromEntries(Object.entries(hour).map(([k, v]) => [k, fin(v) ? rnd(v / kw, 3) : null]))
  return { key: chip.key, name: chip.name, launch: chip.launch, kw: rnd(kw, 3), perHour: Object.fromEntries(Object.entries(hour).map(([k, v]) => [k, rnd(v, 3)])), perKwh: per,
    tokensPerKwhM: fin(tps) ? rnd((tps * 3600) / 1e6 / kw, 1) : null, throughputDate: chip.throughput?.date || null }
}

// the letter's two figures against a chip's rent: the share of the lab's revenue per kWh that rent already takes
export const rentShare = (rentPerKwh, letter) => (fin(rentPerKwh) && letter ? { older: fin(letter.older) ? rnd(rentPerKwh / letter.older, 3) : null, recent: fin(letter.recent) ? rnd(rentPerKwh / letter.recent, 3) : null } : null)

// dated contract prices → rent per kWh by chip
export function rentSeries(semi, kwByKey) {
  return (semi || []).map(r => { const row = { d: r.date }; for (const [k, kw] of Object.entries(kwByKey)) if (fin(r[k]) && kw > 0) row[k] = rnd(r[k] / kw, 2); return row }).filter(r => Object.keys(r).length > 1)
}

// prediction-market medians by month → rent per kWh
export function forwardPerKwh(pol, kwByKey) {
  const out = {}
  for (const c of pol?.chips || []) {
    const kw = kwByKey[c.id]
    if (!(kw > 0) || !c.months?.length) continue
    out[c.id] = { now: c.index ? { d: c.index.d, perKwh: rnd(c.index.v / kw, 2), perHour: c.index.v } : null,
      months: c.months.filter(m => fin(m.implied)).map(m => ({ month: m.month, perHour: m.implied, perKwh: rnd(m.implied / kw, 2), band: m.band ? m.band.map(v => rnd(v / kw, 2)) : null })) }
  }
  return out
}

// the letter's revenue per kWh ÷ a lab's price actually paid per million tokens = millions of tokens a kWh must serve
export function impliedTokens(letter, labs) {
  return (labs || []).filter(l => fin(l.avgPrice) && l.avgPrice > 0).map(l => ({ lab: l.name, pricePerM: l.avgPrice, older: fin(letter?.older) ? rnd(letter.older / l.avgPrice, 1) : null, recent: fin(letter?.recent) ? rnd(letter.recent / l.avgPrice, 1) : null }))
}

export function createKwhLadder({ research, feeds = {}, now = () => Date.now() }) {
  let cache = null
  return {
    async get() {
      if (cache && now() - cache.ts < H) return cache.out
      const ge = await feeds.gpuEconomics()
      const [L, pol, jev] = await Promise.all([research.read(LETTER).catch(() => null), Promise.resolve(feeds.polymarket?.()).catch(() => null), Promise.resolve(feeds.jevons?.()).catch(() => null)])
      const letter = L?.data?.kwh || null, A = ge.assumptions, price = ge.price?.perMOutput
      const chips = (ge.chips || []).map(c => chipLadder(c, A, price)).filter(Boolean).map(c => ({ ...c, rentShare: rentShare(c.perKwh.rentContract, letter), spotShare: rentShare(c.perKwh.rentSpot, letter) }))
      const kwByKey = Object.fromEntries((ge.chips || []).map(c => [c.key, (c.tdpW * A.pue) / 1000]))
      const want = L?.data?.revenue?.labs || [], labs = (jev?.labs || []).filter(l => want.includes(l.name))
      const best = chips.filter(c => fin(c.tokensPerKwhM)).sort((a, b) => b.tokensPerKwhM - a.tokensPerKwhM)[0] || null
      const out = {
        available: chips.length > 0, built: new Date(now()).toISOString(),
        assumptions: { pue: A.pue, electricityUsdPerKwh: A.electricityUsdPerKwh, hostingUsdPerGpuHour: A.hostingUsdPerGpuHour, utilization: A.utilization, referenceModel: A.referenceModel, pricePerM: price },
        chips, letter: letter && { ...letter, title: L.data.letter?.title, basis: L.data.letter?.basis },
        series: rentSeries(ge.semiSeries, Object.fromEntries(Object.entries(kwByKey).filter(([k]) => chips.some(c => c.key === k)))),
        forward: forwardPerKwh(pol, kwByKey),
        implied: impliedTokens(letter, labs), best: best && { name: best.name, tokensPerKwhM: best.tokensPerKwhM, model: A.referenceModel },
        notes: [
          `Power is priced at $${A.electricityUsdPerKwh} per kWh with a PUE of ${A.pue}, hosting at $${A.hostingUsdPerGpuHour} a GPU-hour and ${Math.round(A.utilization * 100)}% of hours sold: the GPU economics panel's assumptions.`,
          'The owner\'s take is rent less power and hosting. It has to cover the hardware, its financing and replacement before any of it is profit.',
          'The open-model row prices measured throughput at the market price of one open 120B model. Closed frontier models sell for far more per token and run slower; their throughput is not public, which is why the letter\'s figure cannot be rebuilt here, only compared.',
          'Rent is the one-year contract index; marketplace spot is shown beside it. Prediction-market months are medians for a different, marketplace-based index.',
        ],
        source: 'this dashboard\'s GPU economics (SemiAnalysis InferenceX throughput, SemiAnalysis contract index, Vast.ai spot, OpenRouter price), Polymarket GPU price markets, the Jevons tracker; the letter\'s figures from the Research Database',
      }
      cache = { ts: now(), out }
      return out
    },
  }
}
