// ============================================================================
// CAPABILITY PACE — AI Economy → Models & Labs: how fast the frontier is
// moving, in the unit a bull-case letter forecasts in.
//
// The letter's whole chain hangs on one number: it expects about three "2024s"
// of capability progress during 2027 (20th to 80th percentile 1.8 to 6.2),
// says overall progress is already 1.5 to 2 times faster, and reads the market
// as pricing 0.3 to 0.6. Its yardstick is the Epoch Capabilities Index (ECI),
// one score per model that Epoch AI fits across many benchmarks, and its
// forecast is for one lab's internal frontier. Epoch publishes the index for
// released models (epoch.ai/data/eci_scores.csv, CC BY 4.0), so the public
// frontier can be measured in the same unit:
//   frontier   the running best ECI by release date, as steps
//   unit       the frontier's gain during calendar 2024
//   pace       a period's frontier gain per year ÷ the unit: 1.0 is a year
//              like 2024. Given for each calendar year, the year to date
//              (annualised), and the trailing twelve months; `series` is the
//              trailing-twelve-month pace month by month.
//   fit        the same ratio from least-squares slopes through every frontier
//              step in the window, which is less hostage to one release date
//   needs      where the public frontier would stand at the end of next year
//              at each of the letter's three paces
// What it cannot say: the letter forecasts a lab's internal models, which run
// ahead of what is released; a frontier of releases moves in jumps, so any one
// reading swings with the date of the last big launch; and ECI is Epoch's
// model of benchmark scores, not a measure of economic usefulness.
// ============================================================================
import fs from 'node:fs'
import path from 'node:path'
import { parseCsv } from './qualityPrice.js'

const H = 3600e3, DAY = 864e5, YEAR = 365.25 * DAY
const URL_ECI = 'https://epoch.ai/data/eci_scores.csv'
const LETTER = ['data', 'curated', 'sa-letter-q3-2026.json']
const fin = v => v != null && Number.isFinite(v)
const rnd = (v, d = 2) => (fin(v) ? Math.round(v * 10 ** d) / 10 ** d : null)
const T = d => Date.parse(`${d}T00:00:00Z`)

// Epoch's rows → dated scores
export function scores(rows) {
  return (rows || []).map(r => ({ model: r['Display name'] || r.Model, eci: Number(r.eci), d: r.date, org: r.Organization || null }))
    .filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r.d || '') && fin(r.eci)).sort((a, b) => a.d.localeCompare(b.d) || a.eci - b.eci)
}

// the running best score by release date
export function frontier(list) {
  const steps = []
  for (const r of list) if (!steps.length || r.eci > steps.at(-1).eci) { if (steps.length && steps.at(-1).d === r.d) steps.pop(); steps.push(r) }
  return steps
}
export const frontierAt = (steps, d) => steps.filter(s => s.d <= d).at(-1)?.eci ?? null

// the frontier's gain between two dates, per year
export function gain(steps, from, to) {
  const a = frontierAt(steps, from), b = frontierAt(steps, to)
  return fin(a) && fin(b) ? { from, to, gain: rnd(b - a, 2), perYear: rnd(((b - a) * YEAR) / (T(to) - T(from)), 2) } : null
}

// least-squares slope, points per year, through the frontier steps in a window (with the level carried in at its start)
export function slope(steps, from, to) {
  const pts = [[from, frontierAt(steps, from)], ...steps.filter(s => s.d > from && s.d <= to).map(s => [s.d, s.eci]), [to, frontierAt(steps, to)]].filter(p => fin(p[1])).map(([d, v]) => [(T(d) - T(from)) / YEAR, v])
  if (pts.length < 3) return null
  const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, my = pts.reduce((a, p) => a + p[1], 0) / pts.length
  const sxx = pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0), sxy = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0)
  return sxx > 0 ? rnd(sxy / sxx, 2) : null
}

const back = (d, months) => { const t = new Date(T(d)); t.setUTCMonth(t.getUTCMonth() - months); return t.toISOString().slice(0, 10) }

export function buildPace(list, today, unitYear = 2024) {
  const steps = frontier(list), asOf = list.at(-1)?.d
  if (!steps.length || !asOf) return null
  const yr = y => gain(steps, `${y - 1}-12-31`, `${y}-12-31`)
  const unit = yr(unitYear), unitFit = slope(steps, `${unitYear - 1}-12-31`, `${unitYear}-12-31`)
  if (!unit || !(unit.gain > 0)) return null
  const pace = g => (g ? { ...g, pace: rnd(g.perYear / unit.perYear, 2) } : null), now = asOf < today ? asOf : today
  const thisYear = +now.slice(0, 4), years = []
  for (let y = unitYear; y < thisYear; y++) { const g = pace(yr(y)); if (g) years.push({ year: y, ...g, fit: fin(unitFit) && unitFit > 0 ? rnd(slope(steps, `${y - 1}-12-31`, `${y}-12-31`) / unitFit, 2) : null }) }
  const ytd = pace(gain(steps, `${thisYear - 1}-12-31`, now)), t12 = pace(gain(steps, back(now, 12), now))
  const series = []
  for (let t = new Date(Date.UTC(unitYear + 1, 0, 1)); t.toISOString().slice(0, 10) <= now; t.setUTCMonth(t.getUTCMonth() + 1)) { const d = t.toISOString().slice(0, 10), g = pace(gain(steps, back(d, 12), d)); if (g) series.push({ d, pace: g.pace }) }
  if (t12 && series.at(-1)?.d !== now) series.push({ d: now, pace: t12.pace })
  const byOrg = {}
  for (const r of list) if (r.org && (!byOrg[r.org] || r.eci > byOrg[r.org].eci)) byOrg[r.org] = r
  return {
    asOf: now, models: list.length, steps, unit: { year: unitYear, ...unit, fit: unitFit }, years, ytd: ytd && { ...ytd, year: thisYear },
    trailing: t12 && { ...t12, fit: fin(unitFit) && unitFit > 0 ? rnd(slope(steps, back(now, 12), now) / unitFit, 2) : null }, series,
    leader: steps.at(-1), orgs: Object.values(byOrg).sort((a, b) => b.eci - a.eci).slice(0, 6).map(r => ({ org: r.org, model: r.model, eci: r.eci, d: r.d })),
  }
}

// where the public frontier would end next year at each pace the letter gives
export function needs(P, forecast, year) {
  if (!P || !forecast) return []
  const start = frontierAt(P.steps, P.asOf)
  return [['20th percentile', forecast.p20], ['median', forecast.median], ['80th percentile', forecast.p80]].filter(([, u]) => fin(u))
    .map(([label, units]) => ({ label, units, gain: rnd(units * P.unit.gain, 1), level: rnd(start + units * P.unit.gain, 1), year }))
}

export function createCapabilityPace({ dir, research, UA = 'econ-dashboard (personal research)', now = () => Date.now() }) {
  const FILE = path.join(dir, 'epoch-eci.json')
  const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')) } catch { return { fetched: 0, rows: [] } } }
  let cache = null
  async function rows() {
    const store = load()
    if (store.rows.length && now() - store.fetched < 24 * H) return { list: store.rows, fetched: store.fetched, stale: false }
    try {
      const r = await fetch(URL_ECI, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) })
      if (!r.ok) throw new Error(`Epoch answered ${r.status}`)
      const list = scores(parseCsv(await r.text()))
      if (list.length < 20) throw new Error('Epoch\'s file had too few rows')
      fs.writeFileSync(FILE, JSON.stringify({ fetched: now(), rows: list }))
      return { list, fetched: now(), stale: false }
    } catch (e) { if (store.rows.length) return { list: store.rows, fetched: store.fetched, stale: true, error: String(e.message || e) }; throw e }
  }
  return {
    async get() {
      if (cache && now() - cache.ts < 6 * H) return cache.out
      const src = await rows(), today = new Date(now()).toISOString().slice(0, 10), P = buildPace(src.list, today)
      if (!P) throw new Error('the capability index has no usable frontier')
      const L = await Promise.resolve(research?.read(LETTER)).catch(() => null), pr = L?.data?.progress || null, nextYear = +P.asOf.slice(0, 4) + 1
      const out = {
        available: true, built: new Date(now()).toISOString(), fetched: new Date(src.fetched).toISOString(), stale: src.stale, error: src.error || null, ...P,
        letter: pr && { ...pr, title: L.data.letter?.title, basis: L.data.letter?.basis }, needs: needs(P, pr?.forecast2027, nextYear),
        notes: [
          `One unit is the public frontier's gain during ${P.unit.year}: ${P.unit.gain} ECI points. A pace of 1.0 is a year like ${P.unit.year}.`,
          'The frontier is the best released model by release date, so it moves in jumps: a reading can change by a third the day a major model ships. The fitted pace uses every step in the window and moves less.',
          'The letter\'s forecast is for one lab\'s internal frontier, which this cannot see. The public frontier is what customers can buy, which is what revenue depends on.',
          'The Epoch Capabilities Index is Epoch AI\'s model of many benchmark scores on one scale. It measures benchmark capability, not how much work a model can be trusted with.',
        ],
        source: 'Epoch AI, Epoch Capabilities Index (epoch.ai/benchmarks/eci, CC BY 4.0); the letter\'s figures from the Research Database',
      }
      cache = { ts: now(), out }
      return out
    },
  }
}
