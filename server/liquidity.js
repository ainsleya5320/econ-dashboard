// ============================================================================
// LIQUIDITY — U.S. Economy → Rates & Fed → Liquidity: is money expanding or
// contracting, where, and how fast? Read from the source of money outward, in
// seven layers, each gauge graded expanding, neutral or contracting by a rule
// printed beside it, then one composite and its rate of change.
//   central bank   net liquidity (assets less the Treasury's account and all
//                  reverse repos), reserves as a share of bank assets, the
//                  reverse-repo buffer, the Treasury's account, the pace of
//                  runoff, and emergency facilities (discount window, standing
//                  repo, swap lines)
//   money markets  SOFR against the rate paid on reserves, the spread between
//                  the 99th and 1st percentile of repo rates, repo volume
//   money & credit M2 in real terms, bank loans, bank deposits, lending standards
//   Treasuries     the term premium, and realized 10-year volatility
//   credit         investment-grade, high-yield and Baa spreads; the Chicago
//                  Fed's financial conditions index
//   conditions     what the Fed reads besides the plumbing: its own financial
//                  conditions index (FCI-G), the OFR's daily stress index, the
//                  Chicago Fed's leverage and risk subindexes, the VIX, and
//                  hedge-fund leverage (Form PF, with the dealer survey)
//   global         the dollar, and the Fed, ECB and Bank of Japan balance
//                  sheets in dollars
// The composite is the average of the flow gauges' 13-week moves, each scored
// against its own past three years and signed so that + means easier; its
// 13-week change is the impulse. A lead test sets it against the S&P 500's
// next 13 and 26 weeks. Only data available at each week is used.
// Mostly FRED, through the shared cache (no keys beyond FRED's). Three public
// files that FRED does not carry are read once a day and kept in the
// gitignored liquidity-extra.json: the Fed's FCI-G (monthly csv), the Office of
// Financial Research's stress index (daily csv) and its Hedge Fund Monitor
// (quarterly Form PF and dealer-survey series). The S&P 500 is read from the
// Four markets price file when present, else FRED's SP500.
//
// A reading that has not been published for the newest week is carried for up
// to four weeks (tailFill) and graded on its last value, with `lag` saying how
// many weeks old it is; before this a holiday week or a cold cache left a
// third of the board ungraded. A build with more than three lagging gauges is
// kept ten minutes, not six hours, so the board recovers once FRED answers.
//
// `summary` is the Cockpit's read (ConditionsSummary.jsx), in the two senses of
// "liquidity": the plumbing (are reserves still ample: overnight rates against
// the Fed's own, the buffers, the backstops) and financial conditions (are
// markets extending credit and leverage). Each side counts its gauges; the
// plumbing is calm, tightening, tight or strained on the share reading scarce
// (a quarter, a half, three quarters), and
// conditions are read as a level (loose, average, tight) and a direction.
// `fci` splits the Fed's index into what rates did and what markets did.
// The Tightening monitor keeps its own board (auctions, foreign buyers) and
// links here; the net-liquidity chart lives here, moved from Fed balance sheet.
// ============================================================================
import fs from 'node:fs'
import path from 'node:path'
import { fridays, onWeeks, change, zscore } from './crossAsset.js'

const H = 3600e3
const START = '2000-01-07'
const fin = v => v != null && Number.isFinite(v)
const rnd = (v, d = 3) => (fin(v) ? Math.round(v * 10 ** d) / 10 ** d : null)
const mean = xs => { const v = xs.filter(fin); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null }
const median = xs => { const v = xs.filter(fin).sort((a, b) => a - b); if (!v.length) return null; const m = (v.length - 1) / 2; return (v[Math.floor(m)] + v[Math.ceil(m)]) / 2 }
const std = xs => { const v = xs.filter(fin); if (v.length < 2) return null; const m = mean(v); return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1)) }
const corr = (a, b) => { const p = a.map((x, i) => [x, b[i]]).filter(([x, y]) => fin(x) && fin(y)); if (p.length < 30) return null; const mx = mean(p.map(q => q[0])), my = mean(p.map(q => q[1])); let sxy = 0, sxx = 0, syy = 0; for (const [x, y] of p) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2 } return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null }

// series: FRED id → [how many observations to ask for, how stale a value may be when sampled weekly (days)]
const FRED = {
  WALCL: [1400, 10], WTREGEN: [1400, 10], WLRRAL: [1400, 10], WRESBAL: [1400, 10], TLAACBW027SBOG: [1400, 12], RRPONTSYD: [7000, 7],
  WSHOTSL: [1400, 10], WSHOMCB: [1400, 10], WLCFLPCL: [1400, 10], RPONTTLD: [7000, 7], SWPT: [1400, 10],
  SOFR: [2400, 7], IORB: [1500, 7], IOER: [4000, 7], SOFR1: [2400, 7], SOFR99: [2400, 7], SOFRVOL: [2400, 7],
  M2SL: [330, 80], CPIAUCSL: [330, 80], TOTLL: [1400, 12], DPSACBW027SBOG: [1400, 12], DRTSCILM: [140, 100],
  THREEFYTP10: [7000, 7], DGS10: [7000, 7], BAMLC0A0CM: [1200, 7], BAMLH0A0HYM2: [1200, 7], BAA10Y: [7000, 7], NFCI: [1400, 10],
  DTWEXBGS: [5500, 7], ECBASSETSW: [1400, 10], DEXUSEU: [7000, 7], JPNASSETS: [330, 80], DEXJPUS: [7000, 7], SP500: [2700, 7],
  EFFR: [2400, 7], WSHOBL: [1400, 10], NFCILEVERAGE: [1400, 10], NFCIRISK: [1400, 10], VIXCLS: [7000, 7],
}
// series FRED does not carry: name → how stale a value may be when sampled weekly (days). Form PF arrives about five months late.
// BIS: PBoC and BoE assets are monthly and about three months late; credit to the non-financial sector is quarterly and about six
const EXTRA = { FCIG: 120, OFRFSI: 7, HFLEV: 330, HFLEVCHG: 330, SCOOSHF: 220, PBOC: 130, BOE: 100, TCDEBT: 300 }
// which outside series a gauge reads, so its true date can be shown (these are carried for months)
const THROUGH = { fciG: 'FCIG', ofrFsi: 'OFRFSI', hfLeverage: 'HFLEV', dealerLeverage: 'SCOOSHF' }
const URL_FCIG = 'https://www.federalreserve.gov/econres/notes/feds-notes/fci_g_public_monthly_3yr.csv'
const URL_OFRFSI = 'https://www.financialresearch.gov/financial-stress-index/data/fsi.csv'
const URL_HF = 'https://data.financialresearch.gov/hf/v1/series/timeseries?mnemonic='
const HF = { HFLEV: 'FPF-ALLQHF_GAVN10_LEVERAGERATIO_AVERAGE', SCOOSHF: 'SCOOS-NET_HF_LEVERAGEUSE' }
// BIS central bank total assets (USD bn, market exchange rates) and total credit to the non-financial sector (USD bn, market value)
const URL_BIS_CB = 'https://stats.bis.org/api/v1/data/WS_CBTA/M.CN+GB.B.USD._Z.N?startPeriod=2000-01&format=csv'
const URL_BIS_TC = 'https://stats.bis.org/api/v1/data/WS_TC/Q.US+XM+JP+CN+GB.C.A.M.USD.A?startPeriod=2000&format=csv'
const TC_AREAS = ['US', 'XM', 'JP', 'CN', 'GB']
const MIL = 1 / 1000
// the idealized global liquidity cycle: Howell puts it at about 65 months, in weeks
export const CYCLE_WEEKS = Math.round(65 * 365.25 / 12 / 7)

// a CSV with quoted fields (BIS puts commas inside them) → objects keyed by the header
export function csvObjects(text) {
  const rows = [], s = String(text || '')
  let row = [], f = '', q = false
  for (let k = 0; k < s.length; k++) {
    const c = s[k]
    if (q) { if (c === '"') { if (s[k + 1] === '"') { f += '"'; k++ } else q = false } else f += c }
    else if (c === '"') q = true
    else if (c === ',') { row.push(f); f = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[k + 1] === '\n') k++; row.push(f); f = ''; if (row.length > 1 || row[0]) rows.push(row); row = [] }
    else f += c
  }
  if (f || row.length) { row.push(f); rows.push(row) }
  const head = rows[0] || []
  return rows.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])))
}
// a BIS period → the last day it covers: '2026-09' → '2026-09-30', '2026-Q2' → '2026-06-30'
export function periodEnd(p) {
  const q = /^(\d{4})-Q([1-4])$/.exec(p), m = /^(\d{4})-(\d{2})$/.exec(p)
  const [y, mo] = q ? [+q[1], +q[2] * 3] : m ? [+m[1], +m[2]] : [null, null]
  return y ? new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10) : null
}
// BIS rows → one series per area; `sumOf` adds the areas up, only for periods where all of them have reported
export function bisSeries(rows, areaKey, sumOf = null) {
  const by = {}
  for (const r of rows) { const d = periodEnd(r.TIME_PERIOD), v = Number(r.OBS_VALUE); if (d && r.OBS_VALUE !== '' && fin(v)) (by[r[areaKey]] ||= {})[d] = v }
  const out = Object.fromEntries(Object.entries(by).map(([a, o]) => [a, Object.keys(o).sort().map(d => ({ d, v: o[d] }))]))
  if (sumOf) out.SUM = [...new Set(sumOf.flatMap(a => Object.keys(by[a] || {})))].sort().filter(d => sumOf.every(a => fin(by[a]?.[d]))).map(d => ({ d, v: sumOf.reduce((s, a) => s + by[a][d], 0) }))
  return out
}
// the five largest central banks' assets in $bn: Fed, ECB and BoJ weekly or monthly from FRED, PBoC and BoE monthly from the BIS
const cb5 = w => w.WALCL.map((v, i) => (fin(v) && fin(w.ECBASSETSW[i]) && fin(w.DEXUSEU[i]) && fin(w.JPNASSETS[i]) && w.DEXJPUS[i] > 0 && fin(w.PBOC?.[i]) && fin(w.BOE?.[i])
  ? v * MIL + w.ECBASSETSW[i] * MIL * w.DEXUSEU[i] + (w.JPNASSETS[i] * 0.1) / w.DEXJPUS[i] + w.PBOC[i] + w.BOE[i] : null))

export const LAYERS = [
  ['central', 'Central bank', 'Where money is created: the Fed\'s balance sheet and what holds it back.'],
  ['money', 'Money markets', 'Where scarcity shows first: overnight funding between banks and dealers.'],
  ['credit-creation', 'Money and bank credit', 'Where the banking system turns reserves into loans and deposits.'],
  ['treasuries', 'Treasury market', 'Whether the deepest market in the world is absorbing supply smoothly.'],
  ['credit', 'Credit markets', 'What borrowers pay over Treasuries, and broad financial conditions.'],
  ['conditions', 'Financial conditions and leverage', 'What the Fed reads besides the plumbing: broad conditions, stress, and how much leverage markets are running.'],
  ['global', 'Global dollar', 'The dollar, the five largest central banks in dollars, and how much debt rests on them.'],
]

// a gauge: `x(w)` builds its weekly level; `kind` 'flow' grades the 13-week move (z-scored, signed by `sign`, + = more
// liquidity); 'level' grades the level by `grade(v)`; `composite` puts its signed flow into the composite
export const GAUGES = [
  { id: 'netLiquidity', layer: 'central', label: 'Net liquidity', unit: '$bn', kind: 'flow', sign: 1, composite: true, fmt: 'bn', chg: 'pct',
    x: w => w.WALCL.map((v, i) => (fin(v) && fin(w.WTREGEN[i]) && fin(w.WLRRAL[i]) ? (v - w.WTREGEN[i] - w.WLRRAL[i]) * MIL : null)),
    says: ['The part of the Fed\'s balance sheet left in the system is growing.', 'Little changed.', 'The part of the Fed\'s balance sheet left in the system is shrinking.'],
    home: 'here: the chart below' },
  { id: 'reserveShare', layer: 'central', label: 'Reserves as a share of bank assets', unit: '%', kind: 'level', fmt: 'pct',
    x: w => w.WRESBAL.map((v, i) => (fin(v) && w.TLAACBW027SBOG[i] > 0 ? (v * MIL) / w.TLAACBW027SBOG[i] * 100 : null)),
    grade: v => (v >= 13 ? 'expanding' : v < 11 ? 'contracting' : 'neutral'), rule: 'Over 13%: ample. Under 11%: approaching scarce, where funding rates start to jump. The lines are the dashboard\'s reading of where Fed officials have placed the edge of "ample".',
    says: ['Banks hold reserves well above what they need: runoff can continue painlessly.', 'Reserves are near the edge of ample: the Fed will be watching money-market rates.', 'Reserves are scarce enough that funding markets can seize: the 2019 repo spike happened here.'],
    home: 'Fed balance sheet' },
  { id: 'rrpBuffer', layer: 'central', label: 'Overnight reverse-repo buffer', unit: '$bn', kind: 'level', fmt: 'bn', x: w => w.RRPONTSYD,
    grade: v => (v >= 200 ? 'expanding' : v < 50 ? 'contracting' : 'neutral'), rule: 'Over $200bn: a buffer that absorbs runoff and Treasury bill issuance before reserves feel it. Under $50bn: drained, so both hit reserves directly.',
    says: ['Money-market funds still park cash at the Fed: a cushion between the Fed and the banks.', 'The cushion is thinning.', 'The cushion is gone: further runoff and bill issuance come straight out of bank reserves.'],
    home: 'Fed balance sheet' },
  { id: 'tga', layer: 'central', label: 'Treasury\'s cash account', unit: '$bn', kind: 'flow', sign: -1, composite: true, fmt: 'bn', chg: 'diff', scale: MIL, x: w => w.WTREGEN.map(v => (fin(v) ? v * MIL : null)),
    says: ['The Treasury is spending down its cash: money flows out to the economy.', 'Little changed.', 'The Treasury is building its cash pile, which drains reserves.'],
    home: 'Fed balance sheet' },
  { id: 'runoff', layer: 'central', label: 'Securities the Fed holds (runoff pace)', unit: '$bn', kind: 'flow', sign: 1, composite: false, fmt: 'bn', chg: 'diff',
    x: w => w.WSHOTSL.map((v, i) => (fin(v) && fin(w.WSHOMCB[i]) ? (v + w.WSHOMCB[i]) * MIL : null)),
    says: ['The Fed is adding securities.', 'Holdings are roughly steady.', 'The Fed is letting securities run off its balance sheet (quantitative tightening).'],
    home: 'Fed balance sheet' },
  { id: 'billBuying', layer: 'central', label: 'Treasury bills the Fed holds (reserve purchases)', unit: '$bn', kind: 'flow', sign: 1, composite: false, fmt: 'bn', chg: 'diff',
    x: w => w.WSHOBL.map(v => (fin(v) ? v * MIL : null)),
    says: ['The Fed is buying bills, which adds reserves.', 'Bill holdings are roughly steady.', 'The Fed\'s bill holdings are falling.'],
    home: 'Fed balance sheet' },
  { id: 'facilities', layer: 'central', label: 'Emergency facilities in use', unit: '$bn', kind: 'level', fmt: 'bn',
    x: w => w.WLCFLPCL.map((v, i) => { const parts = [fin(v) ? v * MIL : 0, fin(w.SWPT[i]) ? w.SWPT[i] * MIL : 0, fin(w.RPONTTLD_max4[i]) ? w.RPONTTLD_max4[i] : 0]; return fin(v) ? parts.reduce((s, x) => s + x, 0) : null }),
    grade: v => (v >= 25 ? 'contracting' : v >= 8 ? 'neutral' : 'expanding'), rule: 'Discount window, dollar swap lines and the largest standing-repo take-up of the past four weeks, added. Over $25bn: someone needs the lender of last resort. Under $8bn: background use.',
    says: ['Next to nothing is drawn: nobody needs the backstop.', 'Some use of the backstops: watch whether it grows.', 'Banks or foreign central banks are leaning on the Fed\'s backstops: funding stress.'],
    home: 'Fed balance sheet' },
  { id: 'sofrIorb', layer: 'money', label: 'SOFR against the rate paid on reserves', unit: 'bp', kind: 'level', fmt: 'bp',
    x: w => w.SOFR.map((v, i) => { const floor = fin(w.IORB[i]) ? w.IORB[i] : w.IOER[i]; return fin(v) && fin(floor) ? (v - floor) * 100 : null }),
    grade: v => (v <= -5 ? 'expanding' : v > 2 ? 'contracting' : 'neutral'), rule: 'Repo below the reserve rate by 5bp or more: cash is plentiful. Above it by more than 2bp: cash is scarce enough that lenders can charge more than the Fed pays.',
    says: ['Overnight cash is plentiful: it lends below what the Fed pays banks.', 'Overnight cash is close to the Fed\'s rate: balanced.', 'Overnight cash costs more than the Fed pays on reserves: reserves are getting scarce.'],
    home: 'Tightening monitor' },
  { id: 'effrIorb', layer: 'money', label: 'Fed funds against the rate paid on reserves', unit: 'bp', kind: 'level', fmt: 'bp',
    x: w => w.EFFR.map((v, i) => { const floor = fin(w.IORB[i]) ? w.IORB[i] : w.IOER[i]; return fin(v) && fin(floor) ? (v - floor) * 100 : null }),
    grade: v => (v <= -6 ? 'expanding' : v >= -3 ? 'contracting' : 'neutral'), rule: 'Fed funds 6bp or more under the reserve rate: banks have reserves to spare. Within 3bp of it: banks are bidding for reserves, the spillover from repo the Fed watches for (the gap closed this way in late 2019 and late 2025).',
    says: ['Fed funds trades well under the reserve rate: reserves are plentiful.', 'Fed funds is drifting up toward the reserve rate.', 'Fed funds has closed on the reserve rate: banks are bidding for reserves.'],
    home: 'here' },
  { id: 'repoDispersion', layer: 'money', label: 'Repo rate spread, 99th less 1st percentile', unit: 'bp', kind: 'flow', sign: -1, composite: true, fmt: 'bp', chg: 'diff',
    x: w => w.SOFR99.map((v, i) => (fin(v) && fin(w.SOFR1[i]) ? (v - w.SOFR1[i]) * 100 : null)),
    says: ['Repo rates are converging: every borrower pays about the same.', 'Little changed.', 'Repo rates are spreading out: some borrowers are paying up for cash.'],
    home: 'Rates' },
  { id: 'repoVolume', layer: 'money', label: 'Repo volume (SOFR)', unit: '$bn', kind: 'flow', sign: 1, composite: false, fmt: 'bn', chg: 'pct', x: w => w.SOFRVOL,
    says: ['More financing is flowing through repo: more leverage being funded.', 'Little changed.', 'Less financing is flowing through repo.'],
    home: 'Rates' },
  { id: 'realM2', layer: 'credit-creation', label: 'M2 money supply, after inflation', unit: '% a year', kind: 'level', fmt: 'pctpt', composite: true,
    x: w => w.M2SL.map((v, i) => (i >= 52 && fin(v) && fin(w.M2SL[i - 52]) && fin(w.CPIAUCSL[i]) && fin(w.CPIAUCSL[i - 52]) ? ((v / w.M2SL[i - 52]) / (w.CPIAUCSL[i] / w.CPIAUCSL[i - 52]) - 1) * 100 : null)),
    grade: v => (v >= 2 ? 'expanding' : v < 0 ? 'contracting' : 'neutral'), rule: 'Real growth over a year above 2%: money growing faster than prices. Below zero: money shrinking in real terms, as in 2022-23.',
    says: ['Money is growing faster than prices.', 'Money is growing roughly with prices.', 'Money is shrinking after inflation.'],
    home: 'Rates' },
  { id: 'loans', layer: 'credit-creation', label: 'Bank loans and leases', unit: '% a year', kind: 'level', fmt: 'pctpt', composite: true,
    x: w => w.TOTLL.map((v, i) => (i >= 52 && fin(v) && w.TOTLL[i - 52] > 0 ? (v / w.TOTLL[i - 52] - 1) * 100 : null)),
    grade: v => (v >= 5 ? 'expanding' : v < 2 ? 'contracting' : 'neutral'), rule: 'Growth over a year above 5%: banks are creating money by lending. Below 2%: lending is stalling.',
    says: ['Banks are lending freely: new loans create new deposits.', 'Bank lending is growing at a middling pace.', 'Bank lending is stalling.'],
    home: 'Credit → Banks' },
  { id: 'deposits', layer: 'credit-creation', label: 'Bank deposits', unit: '% a year', kind: 'level', fmt: 'pctpt',
    x: w => w.DPSACBW027SBOG.map((v, i) => (i >= 52 && fin(v) && w.DPSACBW027SBOG[i - 52] > 0 ? (v / w.DPSACBW027SBOG[i - 52] - 1) * 100 : null)),
    grade: v => (v >= 4 ? 'expanding' : v < 0 ? 'contracting' : 'neutral'), rule: 'Growth over a year above 4%: deposits growing. Below zero: deposits leaving the banks, as in 2022-23.',
    says: ['Deposits are growing.', 'Deposits are growing slowly.', 'Deposits are leaving the banking system.'],
    home: 'Credit → Banks' },
  { id: 'standards', layer: 'credit-creation', label: 'Banks tightening loan standards (net share)', unit: '%', kind: 'level', fmt: 'pctpt', x: w => w.DRTSCILM,
    grade: v => (v <= 0 ? 'expanding' : v >= 20 ? 'contracting' : 'neutral'), rule: 'Senior Loan Officer Survey, business loans. At or below zero: more banks easing than tightening. 20 or more: broad tightening, which has preceded most recessions.',
    says: ['More banks are easing their standards than tightening.', 'Banks are tightening modestly.', 'Banks are broadly tightening their standards.'],
    home: 'Credit → Banks' },
  { id: 'termPremium', layer: 'treasuries', label: '10-year term premium', unit: 'pp', kind: 'flow', sign: -1, composite: true, fmt: 'pp', chg: 'diff', x: w => w.THREEFYTP10,
    says: ['Investors are demanding less to hold long bonds.', 'Little changed.', 'Investors are demanding more to hold long bonds: duration is harder to place.'],
    home: 'Tightening monitor' },
  { id: 'rateVol', layer: 'treasuries', label: 'Realized 10-year yield volatility', unit: 'bp a day', kind: 'flow', sign: -1, composite: true, fmt: 'bpday', chg: 'diff', x: w => w.rateVol,
    says: ['The Treasury market is calming.', 'Little changed.', 'Treasury yields are swinging more: dealers widen spreads and liquidity thins.'],
    home: 'Rates' },
  { id: 'igSpread', layer: 'credit', label: 'Investment-grade spread', unit: 'pp', kind: 'flow', sign: -1, composite: false, fmt: 'pp', chg: 'diff', x: w => w.BAMLC0A0CM,
    says: ['Investment-grade borrowers are paying less over Treasuries.', 'Little changed.', 'Investment-grade borrowers are paying more over Treasuries.'],
    home: 'Credit → Corporate' },
  { id: 'hySpread', layer: 'credit', label: 'High-yield spread', unit: 'pp', kind: 'flow', sign: -1, composite: false, fmt: 'pp', chg: 'diff', x: w => w.BAMLH0A0HYM2,
    says: ['Junk borrowers are paying less over Treasuries.', 'Little changed.', 'Junk borrowers are paying more over Treasuries.'],
    home: 'Credit → Corporate' },
  { id: 'baa', layer: 'credit', label: 'Baa corporate spread', unit: 'pp', kind: 'flow', sign: -1, composite: true, fmt: 'pp', chg: 'diff', x: w => w.BAA10Y,
    says: ['Credit is getting cheaper.', 'Little changed.', 'Credit is getting dearer.'],
    home: 'Credit → Corporate' },
  { id: 'nfci', layer: 'credit', label: 'Chicago Fed financial conditions', unit: 'index', kind: 'flow', sign: -1, composite: true, fmt: 'idx', chg: 'diff', x: w => w.NFCI,
    says: ['Financial conditions are loosening.', 'Little changed.', 'Financial conditions are tightening.'],
    home: 'Tightening monitor' },
  { id: 'fciG', layer: 'conditions', label: 'The Fed\'s financial conditions index (FCI-G)', unit: 'pp of growth', kind: 'level', fmt: 'idx', x: w => w.FCIG,
    grade: v => (v <= -0.25 ? 'expanding' : v >= 0.25 ? 'contracting' : 'neutral'), rule: 'Fed staff\'s estimate of what financial conditions add to or take from GDP growth over the next year, in percentage points, from seven variables. Below −0.25: a tailwind. Above +0.25: a headwind. Monthly.',
    says: ['Financial conditions are a tailwind to growth.', 'Financial conditions are roughly neutral for growth.', 'Financial conditions are a headwind to growth.'],
    home: 'here' },
  { id: 'ofrFsi', layer: 'conditions', label: 'Market stress (OFR index)', unit: 'index', kind: 'level', fmt: 'idx', x: w => w.OFRFSI,
    grade: v => (v <= -1 ? 'expanding' : v >= 0.5 ? 'contracting' : 'neutral'), rule: 'Office of Financial Research, daily, from 33 market measures of credit, equity valuation, funding, safe assets and volatility. Zero is average stress. Below −1: calm. Above +0.5: stress is building.',
    says: ['Market stress is well below average.', 'Market stress is near average.', 'Market stress is above average.'],
    home: 'here' },
  { id: 'nfciLeverage', layer: 'conditions', label: 'Leverage conditions (Chicago Fed subindex)', unit: 'index', kind: 'level', fmt: 'idx', x: w => w.NFCILEVERAGE,
    grade: v => (v <= -0.25 ? 'expanding' : v >= 0.25 ? 'contracting' : 'neutral'), rule: 'The leverage part of the Chicago Fed index: debt and equity measures. Zero is average; below −0.25 leverage is easier to get than usual, above +0.25 harder.',
    says: ['Leverage is easier to come by than usual.', 'Leverage conditions are about average.', 'Leverage is harder to come by than usual.'],
    home: 'here' },
  { id: 'nfciRisk', layer: 'conditions', label: 'Risk conditions (Chicago Fed subindex)', unit: 'index', kind: 'level', fmt: 'idx', x: w => w.NFCIRISK,
    grade: v => (v <= -0.25 ? 'expanding' : v >= 0.25 ? 'contracting' : 'neutral'), rule: 'The risk part of the Chicago Fed index: volatility and funding risk in the financial sector. Zero is average; negative is calmer than usual.',
    says: ['Volatility and funding risk are below average.', 'Risk measures are about average.', 'Volatility and funding risk are above average.'],
    home: 'here' },
  { id: 'vix', layer: 'conditions', label: 'Stock volatility expected (VIX)', unit: 'index', kind: 'level', fmt: 'idx', x: w => w.VIXCLS,
    grade: v => (v < 16 ? 'expanding' : v > 24 ? 'contracting' : 'neutral'), rule: 'Under 16: calm, which lets leveraged investors carry more. Over 24: risk limits bind and positions get cut.',
    says: ['Volatility is low: risk limits are loose.', 'Volatility is in its usual range.', 'Volatility is high: risk limits are binding.'],
    home: 'Options' },
  { id: 'hfLeverage', layer: 'conditions', label: 'Leverage of the ten largest hedge funds', unit: '× net assets', kind: 'level', fmt: 'idx', x: w => w.HFLEV, basis: w => w.HFLEVCHG,
    grade: v => (v >= 1 ? 'expanding' : v <= -1 ? 'contracting' : 'neutral'), rule: 'Form PF, quarterly and about five months late: gross assets over net assets, averaged over the ten largest funds. Graded on the change from the quarter before: up a turn or more is leverage building, down a turn or more is deleveraging. The Fed sees this through the same fogged window.',
    says: ['The largest hedge funds added leverage in the latest quarter on file.', 'Little changed in the latest quarter on file.', 'The largest hedge funds cut leverage in the latest quarter on file.'],
    home: 'here' },
  { id: 'dealerLeverage', layer: 'conditions', label: 'Dealers seeing hedge funds use more leverage (net share)', unit: '%', kind: 'level', fmt: 'pctpt', x: w => w.SCOOSHF,
    grade: v => (v >= 10 ? 'expanding' : v <= -10 ? 'contracting' : 'neutral'), rule: 'The Fed\'s quarterly survey of dealers\' credit officers: the share reporting hedge funds used more leverage over the quarter, less the share reporting less. +10 or more: leverage building. −10 or less: deleveraging.',
    says: ['More dealers see hedge funds adding leverage than cutting it.', 'Dealers see little change in hedge-fund leverage.', 'More dealers see hedge funds cutting leverage than adding it.'],
    home: 'here' },
  { id: 'dollar', layer: 'global', label: 'Broad dollar', unit: 'index', kind: 'flow', sign: -1, composite: true, fmt: 'idx', chg: 'pct', x: w => w.DTWEXBGS,
    says: ['A weaker dollar eases dollar funding for the rest of the world.', 'Little changed.', 'A stronger dollar tightens dollar funding for the rest of the world.'],
    home: 'International' },
  { id: 'globalCB', layer: 'global', label: 'Five largest central banks\' assets, in dollars (Fed, ECB, BoJ, PBoC, BoE)', unit: '$bn', kind: 'flow', sign: 1, composite: true, fmt: 'bn', chg: 'pct', x: cb5,
    says: ['The five largest central banks are adding assets: global liquidity rising.', 'Little changed.', 'The five largest central banks are shrinking, or the dollar is up enough to shrink them in dollars.'],
    home: 'World' },
  { id: 'debtLiquidity', layer: 'global', label: 'Debt per dollar of central-bank assets (US, euro area, Japan, China, UK)', unit: '×', kind: 'flow', sign: -1, composite: false, fmt: 'idx', chg: 'pct',
    x: w => { const cb = cb5(w); return cb.map((v, i) => (fin(v) && v > 0 && fin(w.TCDEBT?.[i]) ? w.TCDEBT[i] / v : null)) },
    rule: 'Howell\'s refinancing test: BIS credit to households, companies and governments in the five economies (quarterly, about six months late, carried forward) over the five central banks\' assets. Most debt is rolled over, not repaid, so when debt outgrows central-bank money, refinancing gets harder. Graded on its 13-week % change against its own past three years: falling half a typical move or more is easier, rising tighter. Not in the composite: the debt side is too late.',
    says: ['Central-bank money is growing faster than the debt it has to refinance.', 'Little changed.', 'Debt is outgrowing central-bank money: refinancing is getting harder.'],
    home: 'here' },
]

// a flow gauge's 13-week move: a % change ('pct') or a difference ('diff')
const move13 = (x, how) => change(x, 13, how === 'pct' ? 'log' : 'diff')

// realized volatility of the 10-year yield: the standard deviation of daily changes over the past 20 trading days, in bp
export function realizedVol(daily, weeks) {
  const ch = []
  for (let k = 1; k < daily.length; k++) if (fin(daily[k].v) && fin(daily[k - 1].v)) ch.push({ d: daily[k].d, v: (daily[k].v - daily[k - 1].v) * 100 })
  const out = new Array(weeks.length).fill(null)
  let j = -1
  for (let i = 0; i < weeks.length; i++) {
    while (j + 1 < ch.length && ch[j + 1].d <= weeks[i]) j++
    if (j >= 19) out[i] = std(ch.slice(j - 19, j + 1).map(c => c.v))
  }
  return out
}

// the largest value in the past n days at each week (for a facility drawn for a day or two)
export function maxOver(daily, weeks, days = 28) {
  const out = new Array(weeks.length).fill(null)
  for (let i = 0, a = 0; i < weeks.length; i++) {
    const from = new Date(Date.parse(weeks[i]) - days * 864e5).toISOString().slice(0, 10)
    while (a < daily.length && daily[a].d < from) a++
    let m = null
    for (let k = a; k < daily.length && daily[k].d <= weeks[i]; k++) if (fin(daily[k].v)) m = Math.max(m ?? -Infinity, daily[k].v)
    out[i] = m
  }
  return out
}

// carry the last reading over a gap at the END of a series, at most `max` weeks (a release that is late, not a series that stopped)
export function tailFill(x, max = 4) {
  let k = x.length - 1
  while (k >= 0 && !fin(x[k])) k--
  if (k < 0 || k === x.length - 1 || x.length - 1 - k > max) return x
  const out = x.slice()
  for (let j = k + 1; j < out.length; j++) out[j] = x[k]
  return out
}
const lastIdxOf = x => { for (let k = x.length - 1; k >= 0; k--) if (fin(x[k])) return k; return -1 }

const PLUMBING = ['sofrIorb', 'effrIorb', 'repoDispersion', 'reserveShare', 'rrpBuffer', 'facilities', 'billBuying', 'tga']
const CONDITIONS = { level: ['fciG', 'ofrFsi', 'nfciLeverage', 'nfciRisk', 'vix'], direction: ['nfci', 'hySpread', 'igSpread', 'dollar', 'rateVol'], leverage: ['hfLeverage', 'dealerLeverage'] }
// the Cockpit's two reads from graded gauges ('contracting' is scarce / tight, 'expanding' ample / loose)
export function summarize(gauges) {
  const by = Object.fromEntries(gauges.map(g => [g.id, g])), pick = ids => ids.map(id => by[id]).filter(g => g && g.grade !== 'none')
  const tally = gs => ({ n: gs.length, tight: gs.filter(g => g.grade === 'contracting').length, easy: gs.filter(g => g.grade === 'expanding').length })
  const p = tally(pick(PLUMBING)), lv = tally(pick(CONDITIONS.level)), dr = tally(pick(CONDITIONS.direction)), lev = pick(CONDITIONS.leverage)
  const plumbing = !p.n ? 'unread' : p.tight / p.n >= 0.75 ? 'strained' : p.tight / p.n >= 0.5 ? 'tight' : p.tight / p.n >= 0.25 ? 'tightening' : 'calm'
  const level = !lv.n ? 'unread' : lv.tight > lv.easy && lv.tight / lv.n >= 0.4 ? 'tight' : lv.easy > lv.tight && lv.easy / lv.n >= 0.4 ? 'loose' : 'average'
  const direction = !dr.n ? 'unread' : dr.tight - dr.easy >= 2 ? 'tightening' : dr.easy - dr.tight >= 2 ? 'loosening' : 'steady'
  return { plumbing: { verdict: plumbing, ...p, ids: PLUMBING.filter(id => by[id]) }, conditions: { level, direction, levelCount: lv, directionCount: dr, ids: [...CONDITIONS.level, ...CONDITIONS.direction, ...CONDITIONS.leverage].filter(id => by[id]) },
    leverage: lev.map(g => ({ id: g.id, grade: g.grade })) }
}

// the Fed's index, latest month: what the rate terms contribute and what the market terms do
export function fciSplit(rows) {
  const r = (rows || []).filter(x => fin(x.total)).at(-1)
  if (!r) return null
  const rates = ['FFR', '10Yr Treasury', 'Mortgage Rate'], parts = Object.entries(r.parts).filter(([, v]) => fin(v))
  const sum = keep => rnd(parts.filter(([k]) => keep(k)).reduce((a, [, v]) => a + v, 0), 3)
  return { d: r.d, total: rnd(r.total, 3), rates: sum(k => rates.includes(k)), markets: sum(k => !rates.includes(k)), parts: Object.fromEntries(parts.map(([k, v]) => [k, rnd(v, 3)])) }
}

const gradeFlow = z => (!fin(z) ? 'none' : z >= 0.5 ? 'expanding' : z <= -0.5 ? 'contracting' : 'neutral')

// all weekly inputs → each gauge's history, grades and the composite
export function buildLiquidity(w, weeks) {
  const n = weeks.length, i = n - 1
  const gauges = GAUGES.map(g => {
    const raw = g.x(w), x = tailFill(raw), last = lastIdxOf(raw)
    const mv = g.kind === 'flow' ? move13(x, g.chg) : null
    const zs = g.kind === 'flow' ? zscore(mv).map(v => (fin(v) ? v * g.sign : null)) : null
    // a level gauge enters the composite through its 13-week change in level (a year-on-year rate rising is easing)
    const compZ = g.composite ? (g.kind === 'flow' ? zs : zscore(change(x, 13, 'diff'))) : null
    // a level gauge is graded on its own value, or on `basis` where it names one (a quarterly figure graded on its change)
    const basis = g.basis ? tailFill(g.basis(w)) : x
    const gradeAt = k => (g.kind === 'flow' ? gradeFlow(zs[k]) : fin(basis[k]) ? g.grade(basis[k]) : 'none')
    return { g, x, mv, zs, compZ, gradeAt, basis: g.basis ? basis : null, last, lag: last >= 0 ? n - 1 - last : null }
  })
  const composite = weeks.map((_, k) => { const v = gauges.filter(q => q.compZ).map(q => q.compZ[k]).filter(fin); return v.length >= 5 ? mean(v) : null })
  const impulse = composite.map((v, k) => (k >= 13 && fin(v) && fin(composite[k - 13]) ? v - composite[k - 13] : null))
  return { gauges, composite, impulse, i }
}

// does the composite lead stocks? correlation with the next h weeks of the S&P 500, and returns by composite band
export function leadTest(composite, spx, horizons = [13, 26]) {
  const out = {}
  for (const h of horizons) {
    const fwd = spx.map((v, k) => (k + h < spx.length && fin(v) && fin(spx[k + h]) && v > 0 ? spx[k + h] / v - 1 : null))
    const bands = [['Easier (above +0.5)', v => v > 0.5], ['Middle', v => v >= -0.5 && v <= 0.5], ['Tighter (below −0.5)', v => v < -0.5]].map(([label, f]) => {
      const r = composite.map((v, k) => (fin(v) && f(v) ? fwd[k] : null)).filter(fin)
      return { label, weeks: r.length, median: rnd(median(r), 4), up: r.length ? rnd(r.filter(x => x > 0).length / r.length, 3) : null }
    })
    out[h] = { corr: rnd(corr(composite, fwd), 3), bands }
  }
  return out
}

// a Howell-style global liquidity index, 0–100, built only from the gauges above: three parts, each a 13-week move scored
// against its own past three years (+ = easier), averaged equally: central banks (the five-bank total), private credit and
// collateral (the composite's money-market, bank-credit, Treasury-market, credit and conditions gauges) and the dollar.
// The blend is averaged over 26 weeks and placed in its own history to that date (no hindsight), after three years of it;
// 50 is the median week so far. Then an idealized cycle of fixed length is fitted to it by least squares.
const PRIVATE_LAYERS = new Set(['money', 'credit-creation', 'treasuries', 'credit', 'conditions'])
export function cycleIndex(L, weeks, { period = CYCLE_WEEKS, burn = 156, project = 104, smoothWeeks = 26 } = {}) {
  const n = weeks.length, q = id => L.gauges.find(g => g.g.id === id)
  const cbZ = q('globalCB')?.zs || [], dollarZ = q('dollar')?.zs || []
  const priv = L.gauges.filter(g => g.compZ && PRIVATE_LAYERS.has(g.g.layer))
  const privZ = weeks.map((_, k) => { const v = priv.map(g => g.compZ[k]).filter(fin); return v.length >= 3 ? mean(v) : null })
  // before the broad dollar index starts (2006) the blend is the other two parts
  const blend = weeks.map((_, k) => (fin(cbZ[k]) && fin(privZ[k]) ? mean([cbZ[k], privZ[k], dollarZ[k]]) : null))
  const smooth = blend.map((x, k) => { if (k < smoothWeeks - 1 || !fin(x)) return null; const v = blend.slice(k - smoothWeeks + 1, k + 1).filter(fin); return v.length >= smoothWeeks * 0.75 ? mean(v) : null })
  // percentile in its own past: the share of earlier weeks at or below this one
  const seen = [], index = smooth.map(v => {
    if (!fin(v)) return null
    const out = seen.length >= burn ? (100 * seen.filter(x => x <= v).length) / seen.length : null
    seen.push(v); return out
  })
  // fit index ≈ a + b·sin(ωt) + c·cos(ωt) over the weeks it exists
  const w0 = (2 * Math.PI) / period, pts = index.map((v, k) => [k, v]).filter(p => fin(p[1]))
  let fit = null
  if (pts.length >= period) {
    const X = pts.map(([k]) => [1, Math.sin(w0 * k), Math.cos(w0 * k)]), y = pts.map(p => p[1])
    const A = [0, 1, 2].map(r => [0, 1, 2].map(c => X.reduce((s, x) => s + x[r] * x[c], 0))), b = [0, 1, 2].map(r => X.reduce((s, x, j) => s + x[r] * y[j], 0))
    const sol = solve3(A, b)
    if (sol) {
      const [a0, bs, bc] = sol, amp = Math.hypot(bs, bc), phi = Math.atan2(bc, bs)     // a0 + amp·sin(ωk + φ)
      const f = k => a0 + amp * Math.sin(w0 * k + phi), my = mean(y)
      const ssr = pts.reduce((s, [k, v]) => s + (v - f(k)) ** 2, 0), sst = y.reduce((s, v) => s + (v - my) ** 2, 0)
      const k0 = n - 1, ang = (((w0 * k0 + phi) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
      const ahead = target => { const d = (target - ang + 2 * Math.PI) % (2 * Math.PI); return Math.round(d / w0) }
      const dateIn = wk => new Date(Date.parse(weeks[k0]) + wk * 7 * 864e5).toISOString().slice(0, 10)
      const toPeak = ahead(Math.PI / 2), toTrough = ahead((3 * Math.PI) / 2)
      fit = { f, period, mean: rnd(a0, 1), amplitude: rnd(amp, 1), r2: rnd(sst ? 1 - ssr / sst : null, 2), rising: Math.cos(w0 * k0 + phi) > 0,
        nextPeak: dateIn(toPeak), nextTrough: dateIn(toTrough), weeksToPeak: toPeak, weeksToTrough: toTrough, projectWeeks: project, dateIn }
    }
  }
  const last = [...index.keys()].reverse().find(k => fin(index[k])) ?? -1
  const history = weeks.map((d, k) => [d, rnd(index[k], 1), fit ? rnd(fit.f(k), 1) : null, rnd(cbZ[k], 2), rnd(privZ[k], 2), rnd(dollarZ[k], 2)]).filter(r => fin(r[1]))
  if (fit) for (let j = 1; j <= project; j++) history.push([fit.dateIn(j), null, rnd(fit.f(n - 1 + j), 1), null, null, null])
  return {
    value: last >= 0 ? rnd(index[last], 1) : null, asOf: last >= 0 ? weeks[last] : null,
    change13: last >= 13 && fin(index[last - 13]) ? rnd(index[last] - index[last - 13], 1) : null,
    parts: last >= 0 ? { centralBanks: rnd(cbZ[last], 2), privateCredit: rnd(privZ[last], 2), dollar: rnd(dollarZ[last], 2) } : null,
    cycle: fit ? { periodWeeks: fit.period, periodMonths: 65, mean: fit.mean, amplitude: fit.amplitude, r2: fit.r2, rising: fit.rising,
      nextPeak: fit.nextPeak, nextTrough: fit.nextTrough, weeksToPeak: fit.weeksToPeak, weeksToTrough: fit.weeksToTrough } : null,
    history,
  }
}
function solve3(A, b) {
  const M = A.map((r, i) => [...r, b[i]])
  for (let c = 0; c < 3; c++) {
    let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    if (Math.abs(M[p][c]) < 1e-12) return null
    ;[M[c], M[p]] = [M[p], M[c]]
    for (let r = 0; r < 3; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k < 4; k++) M[r][k] -= f * M[c][k] }
  }
  return M.map((r, i) => r[3] / r[i])
}

export function createLiquidity({ dir, fred, now = () => Date.now() }) {
  let cache = null, inflight = null
  const spyFromFourMarkets = () => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'cross-asset-prices.json'), 'utf8'))?.symbols?.SPY || null } catch { return null } }

  const EXTRA_FILE = path.join(dir, 'liquidity-extra.json')
  const csv = text => String(text || '').trim().split(/\r?\n/).map(l => l.split(','))
  // the files FRED does not carry, once a day; whatever was read last stands in when one cannot be reached
  async function extra() {
    let store = { fetched: 0, series: {}, fci: [], stress: null }
    try { store = JSON.parse(fs.readFileSync(EXTRA_FILE, 'utf8')) } catch { /* first run */ }
    if (store.fetched && now() - store.fetched < 24 * H && store.series?.PBOC) return store
    const text = async url => { const r = await fetch(url, { headers: { 'User-Agent': 'econ-dashboard (personal research)' }, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`${r.status}`); return r.text() }
    const errors = []
    await Promise.all([
      text(URL_FCIG).then(t => { const rows = csv(t), head = rows[0]; store.fci = rows.slice(1).filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r[0])).map(r => ({ d: r[0], total: Number(r[1]), parts: Object.fromEntries(head.slice(2).map((k, i) => [k.trim(), Number(r[i + 2])])) })); store.series.FCIG = store.fci.map(r => ({ d: r.d, v: r.total })) }).catch(e => errors.push(`FCI-G ${e.message}`)),
      text(URL_OFRFSI).then(t => { const rows = csv(t), head = rows[0].map(k => k.trim()), body = rows.slice(1).filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r[0])); store.series.OFRFSI = body.map(r => ({ d: r[0], v: Number(r[1]) })).filter(p => fin(p.v)); const l = body.at(-1); store.stress = l ? { d: l[0], total: Number(l[1]), parts: Object.fromEntries(head.slice(2, 7).map((k, i) => [k, Number(l[i + 2])])) } : null }).catch(e => errors.push(`OFR stress index ${e.message}`)),
      text(URL_BIS_CB).then(t => { const s = bisSeries(csvObjects(t), 'REF_AREA'); if (!s.CN?.length || !s.GB?.length) throw new Error('no rows'); store.series.PBOC = s.CN; store.series.BOE = s.GB }).catch(e => errors.push(`BIS central bank assets ${e.message}`)),
      text(URL_BIS_TC).then(t => { const s = bisSeries(csvObjects(t), 'BORROWERS_CTY', TC_AREAS); if (!s.SUM?.length) throw new Error('no rows'); store.series.TCDEBT = s.SUM }).catch(e => errors.push(`BIS total credit ${e.message}`)),
      ...Object.entries(HF).map(([name, m]) => text(URL_HF + m).then(t => { store.series[name] = JSON.parse(t).filter(p => fin(p[1])).map(p => ({ d: p[0], v: p[1] })) }).catch(e => errors.push(`${name} ${e.message}`))),
    ])
    if (store.series.HFLEV?.length) store.series.HFLEVCHG = store.series.HFLEV.slice(1).map((p, k) => ({ d: p.d, v: rnd(p.v - store.series.HFLEV[k].v, 3) }))
    store.errors = errors
    if (errors.length < 4) { store.fetched = now(); try { fs.writeFileSync(EXTRA_FILE, JSON.stringify(store)) } catch { /* keep going without the file */ } }
    return store
  }

  async function build() {
    const ids = Object.keys(FRED), [X, ...got] = await Promise.all([extra().catch(() => ({ series: {}, fci: [], stress: null, errors: ['the outside files could not be read'] })), ...ids.map(id => fred(id, FRED[id][0]).catch(() => []))])
    const F = Object.fromEntries(ids.map((id, k) => [id, got[k] || []]))
    const end = [F.WALCL.at(-1)?.d, F.DGS10.at(-1)?.d].filter(Boolean).sort().at(-1)
    const weeks = fridays(START, end)
    const w = {}
    for (const id of ids) w[id] = onWeeks(F[id], weeks, FRED[id][1])
    for (const [name, stale] of Object.entries(EXTRA)) w[name] = onWeeks(X.series?.[name] || [], weeks, stale)
    w.rateVol = realizedVol(F.DGS10, weeks)
    w.RPONTTLD_max4 = maxOver(F.RPONTTLD, weeks)
    const L = buildLiquidity(w, weeks), i = L.i
    const spyDaily = spyFromFourMarkets(), spx = spyDaily?.length ? onWeeks(spyDaily, weeks) : w.SP500
    const lead = leadTest(L.composite, spx)

    const fmtAsOf = (id) => F[id]?.at(-1)?.d || null
    const gauges = L.gauges.map(({ g, x, mv, zs, gradeAt, basis, last, lag }) => {
      const grade = gradeAt(i), lastIdx = last
      const shown = k => rnd(x[k], g.fmt === 'bn' ? 1 : 3)
      return { id: g.id, layer: g.layer, label: g.label, unit: g.unit, kind: g.kind, fmt: g.fmt, chgHow: g.chg || null,
        value: lastIdx >= 0 ? shown(lastIdx) : null, asOf: lastIdx >= 0 ? weeks[lastIdx] : null,
        change13: basis ? rnd(basis[lastIdx], 3) : g.kind === 'flow' ? rnd(mv[lastIdx], 4) : lastIdx >= 13 && fin(x[lastIdx - 13]) ? rnd(x[lastIdx] - x[lastIdx - 13], 3) : null,
        changeOver: basis ? 'the quarter before' : '13 weeks', through: THROUGH[g.id] ? X.series?.[THROUGH[g.id]]?.at(-1)?.d || null : null,
        change52: lastIdx >= 52 && fin(x[lastIdx - 52]) ? (g.chg === 'pct' && x[lastIdx - 52] > 0 ? rnd(x[lastIdx] / x[lastIdx - 52] - 1, 4) : rnd(x[lastIdx] - x[lastIdx - 52], 3)) : null,
        z: g.kind === 'flow' ? rnd(zs[lastIdx], 2) : null, grade, lag, composite: !!g.composite,
        says: grade === 'none' ? null : g.says[grade === 'expanding' ? 0 : grade === 'neutral' ? 1 : 2],
        rule: g.rule || (g.kind === 'flow' ? `Graded on the 13-week ${g.chg === 'pct' ? 'percentage change' : 'change'} against its own past three years: half a typical move or more ${g.sign > 0 ? 'up' : 'down'} is expanding, the same the other way contracting.` : null),
        home: g.home, series: weeks.slice(-156).map((d, k) => [d, shown(i - 155 + k)]),
        grades: weeks.slice(-26).map((d, k) => gradeAt(i - 25 + k)) }
    })
    const layers = LAYERS.map(([id, label, reads]) => {
      const mine = gauges.filter(g => g.layer === id && g.grade !== 'none'), c = k => mine.filter(g => g.grade === k).length
      const net = c('expanding') - c('contracting')
      return { id, label, reads, expanding: c('expanding'), neutral: c('neutral'), contracting: c('contracting'), verdict: !mine.length ? 'no data' : net > 0 ? 'expanding' : net < 0 ? 'contracting' : 'mixed' }
    })
    const all = gauges.filter(g => g.grade !== 'none'), cnt = k => all.filter(g => g.grade === k).length
    const comp = L.composite[i], imp = L.impulse[i]
    const verdict = !fin(comp) ? 'no data' : comp >= 0.5 ? 'Expanding' : comp > 0.15 ? 'Leaning easier' : comp <= -0.5 ? 'Contracting' : comp < -0.15 ? 'Leaning tighter' : 'Balanced'
    // net liquidity, weekly in $bn, for the chart moved here from Fed balance sheet
    const net = L.gauges.find(q => q.g.id === 'netLiquidity').x
    const gli = cycleIndex(L, weeks)
    const cb = cb5(w), ratio = L.gauges.find(q => q.g.id === 'debtLiquidity').x
    const refi = weeks.map((d, k) => [d, rnd(ratio[k], 3), rnd(w.TCDEBT[k], 0), rnd(cb[k], 0)]).filter(r => fin(r[1]))
    return {
      built: new Date(now()).toISOString(), asOf: weeks[i], verdict, composite: rnd(comp, 3), impulse: rnd(imp, 3),
      counts: { expanding: cnt('expanding'), neutral: cnt('neutral'), contracting: cnt('contracting'), graded: all.length },
      layers, gauges, lagging: gauges.filter(g => g.lag > 0).length,
      summary: summarize(gauges), fci: fciSplit(X.fci), stress: X.stress || null, extraErrors: X.errors || [],
      history: weeks.map((d, k) => [d, rnd(L.composite[k], 3), rnd(L.impulse[k], 3), rnd(spx[k], 2)]).filter(r => fin(r[1]) || fin(r[3])),
      netLiquidity: weeks.map((d, k) => [d, rnd(net[k], 1), rnd(w.WRESBAL[k] * MIL, 1), rnd(w.WTREGEN[k] * MIL, 1), rnd(w.WLRRAL[k] * MIL, 1), rnd(w.WALCL[k] * MIL, 1)]).filter(r => fin(r[1])),
      gli, refi, lead, spxSource: spyDaily?.length ? 'SPY closes (Four markets price file)' : 'FRED SP500 (ten years)',
      asOfBy: { fed: fmtAsOf('WALCL'), sofr: fmtAsOf('SOFR'), m2: fmtAsOf('M2SL'), loans: fmtAsOf('TOTLL'), standards: fmtAsOf('DRTSCILM'), boj: fmtAsOf('JPNASSETS'), pboc: X.series?.PBOC?.at(-1)?.d || null, boe: X.series?.BOE?.at(-1)?.d || null, debt: X.series?.TCDEBT?.at(-1)?.d || null },
      method: [
        'Flow gauges are graded on their 13-week move divided by their typical 13-week move over the prior three years, signed so that + means more liquidity: +0.5 or more is expanding, −0.5 or less contracting. Level gauges are graded by the thresholds printed beside them.',
        'The composite averages the flow gauges in it and the 13-week change of the money and lending growth rates, each on that same scale, from at least five; the impulse is its change over 13 weeks. Runoff pace, repo volume and the two ICE spreads are shown but not in the composite (runoff is already in net liquidity; ICE spreads have only three years on FRED).',
        'Net liquidity is the Fed\'s total assets less the Treasury\'s account and all reverse repos (overnight and foreign), the same definition the Fed balance sheet page used.',
        'Repo spread before 2021 uses the rate on excess reserves, the reserve rate\'s predecessor. Bank of Japan assets are monthly and carried forward; ECB and BoJ are converted at each week\'s exchange rate, so a dollar rally shrinks them.',
        'The lead test is correlation and returns by band over overlapping windows since the composite starts: suggestive, not proof.',
        'The global cycle index follows Michael Howell\'s idea (CrossBorder Capital, Capital Wars) with public data only: three parts, central banks (the five-bank total), private credit and collateral (the composite\'s money-market, bank-credit, Treasury, credit and conditions gauges) and the dollar, each a 13-week move scored as above, weighted equally, averaged over 26 weeks and ranked against its own history to that week (after three years of it), so 50 is the median week so far and no week uses later data. Before the broad dollar index starts in 2006 it averages the other two parts. It is not his index: his weights and private-sector data are proprietary.',
        `The cycle is a ${CYCLE_WEEKS}-week (about 65-month) wave fitted to the index by least squares; its R² says how much of the index it explains. Its dates are where an idealized wave would turn, not a forecast.`,
        'PBoC and BoE assets are BIS monthly figures in dollars at market exchange rates, about three months late and carried forward until the next one; the five-bank total therefore moves with the Fed, ECB, BoJ and dollar between them. Credit to the non-financial sector is the BIS quarterly series at market value in dollars for the US, euro area, Japan, China and the UK.',
      ],
      source: 'FRED: Federal Reserve H.4.1 and H.8, New York Fed reference rates, Treasury, ICE BofA, Moody\'s, Chicago Fed, Cboe, ECB, Bank of Japan, BLS; Federal Reserve Board (FCI-G); Office of Financial Research (Financial Stress Index, Hedge Fund Monitor: Form PF and the dealer survey); BIS (central bank total assets, total credit to the non-financial sector)',
    }
  }

  async function get() {
    // a build made while releases were late or the FRED cache was cold is kept ten minutes, so the board recovers
    if (cache && now() - cache.ts < (cache.out.lagging > 3 ? H / 6 : 6 * H)) return cache.out
    if (!inflight) inflight = build().then(out => { cache = { ts: now(), out }; return out }).finally(() => { inflight = null })
    return inflight
  }
  return { get }
}
