// ============================================================================
// WAFER ECONOMICS: what the hand-kept quarters in src/data/waferEconomics.json
// become on AI Economy → Supply Chain (src/tabs/ai/WaferEconomics.jsx).
//   per      net revenue per 12-inch-equivalent wafer shipped, US$. Net revenue
//            includes packaging, testing and mask-making, so it runs above the
//            price of a bare wafer.
//   lead     2nm and 3nm together, percent of wafer revenue
//   adv      7nm and below; old is the rest (16nm and older)
//   *Yoy     change on the same quarter a year earlier (four rows back)
// The company reports each node's share of wafer revenue but not wafers by
// node, so revenue per wafer cannot be split by node: the mix is the proxy.
// ============================================================================

const fin = v => typeof v === 'number' && Number.isFinite(v)

export function deriveWafer(quarters) {
  const rows = (quarters || []).map(r => {
    const lead = (r.n2 || 0) + (r.n3 || 0), adv = lead + (r.n5 || 0) + (r.n7 || 0)
    return { ...r, per: fin(r.revUsdBn) && r.wafersK > 0 ? (r.revUsdBn * 1e6) / r.wafersK : null, lead, adv, old: 100 - adv }
  })
  rows.forEach((r, i) => {
    const a = rows[i - 4], on = k => (a && fin(r[k]) && a[k] > 0 ? r[k] / a[k] - 1 : null)
    r.perYoy = on('per'); r.wafYoy = on('wafersK'); r.revYoy = on('revUsdBn')
  })
  return rows
}

// How much of the year's growth in dollar revenue came from revenue per wafer rather than from wafers shipped.
// Revenue = wafers × revenue per wafer, so the growth rates multiply and their logs add: this is the per-wafer
// log change over the revenue log change. Null unless all three rose, where a share of growth has no plain reading.
export function priceMixShare(r) {
  if (!r || !(r.revYoy > 0) || !(r.perYoy > 0) || !(r.wafYoy > 0)) return null
  return Math.log(1 + r.perYoy) / Math.log(1 + r.revYoy)
}
