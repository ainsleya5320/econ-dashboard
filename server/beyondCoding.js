// ============================================================================
// BEYOND CODING — AI Economy → Tokens: how much of AI use is still software.
//
// A bull-case letter's revenue path needs adoption to spread from coding to
// wider office work (it puts office work 12 to 18 months behind software, so
// next year). Two public reads of where usage is today, which do not measure
// the same thing and are kept apart:
//   apps    OpenRouter's twenty largest apps by tokens routed in the last
//           week (openrouter.ai/api/frontend/v1/rankings/apps), each with the
//           categories OpenRouter gives it. Bucketed here: coding tools
//           (command-line and cloud agents, IDE extensions, programming apps),
//           general agents (anything tagged personal-agent, even where it is
//           also a command-line tool), other uses (chat, games, roleplay,
//           writing, video), and unlabelled. Shares are of the twenty's
//           tokens; `coverage` says how much of all OpenRouter tokens the
//           twenty are. One reading a day is kept in
//           openrouter-apps-daily.json (gitignored) so the coding share
//           becomes a line; OpenRouter serves no history.
//   chat    Anthropic's Economic Index: the share of Claude chat usage by job
//           category for its latest period (data/ai/anthropic-economic-
//           index.json, hand-kept, CC BY 4.0). One period, no trend.
// API tokens are dominated by agents that run all day; chat counts
// conversations. A falling coding share of tokens is the thing to watch for.
// ============================================================================
import fs from 'node:fs'
import path from 'node:path'

const H = 3600e3
const URL_APPS = 'https://openrouter.ai/api/frontend/v1/rankings/apps'
const LETTER = ['data', 'curated', 'sa-letter-q3-2026.json']
const fin = v => v != null && Number.isFinite(v)
const rnd = (v, d = 4) => (fin(v) ? Math.round(v * 10 ** d) / 10 ** d : null)

export const BUCKETS = [
  { id: 'coding', label: 'Coding tools' }, { id: 'agents', label: 'General agents' }, { id: 'other', label: 'Other uses' }, { id: 'unlabelled', label: 'Unlabelled' },
]
const CODING = new Set(['cli-agent', 'ide-extension', 'programming-app', 'cloud-agent'])

export function bucketOf(categories) {
  const c = categories || []
  if (!c.length) return 'unlabelled'
  if (c.includes('personal-agent')) return 'agents'
  return c.some(x => CODING.has(x)) ? 'coding' : 'other'
}

// OpenRouter's app rows → the apps with a bucket each, and each bucket's share of their tokens
export function readApps(rows, total = null) {
  const apps = (rows || []).map(a => ({ title: a.app?.title || `app ${a.app_id}`, tokens: Number(a.total_tokens) || 0, requests: a.total_requests || 0, categories: a.app?.categories || [], bucket: bucketOf(a.app?.categories), url: a.app?.main_url || null }))
    .filter(a => a.tokens > 0).sort((x, y) => y.tokens - x.tokens)
  const sum = apps.reduce((s, a) => s + a.tokens, 0)
  if (!(sum > 0)) return null
  return { apps: apps.map(a => ({ ...a, share: rnd(a.tokens / sum) })), tokens: sum, coverage: total > 0 ? rnd(Math.min(1, sum / total)) : null,
    buckets: BUCKETS.map(b => { const t = apps.filter(a => a.bucket === b.id).reduce((s, a) => s + a.tokens, 0); return { ...b, tokens: t, share: rnd(t / sum), apps: apps.filter(a => a.bucket === b.id).length } }) }
}

export function createBeyondCoding({ dir, research, feeds = {}, UA = 'econ-dashboard (personal research)', now = () => Date.now() }) {
  const FILE = path.join(dir, 'openrouter-apps-daily.json')
  const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')) } catch { return { days: {} } } }
  let cache = null
  return {
    async get() {
      if (cache && now() - cache.ts < 6 * H) return cache.out
      const errors = [], store = load(), today = new Date(now()).toISOString().slice(0, 10)
      let week = null
      try {
        const r = await fetch(URL_APPS, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) })
        if (!r.ok) throw new Error(`OpenRouter answered ${r.status}`)
        const total = await Promise.resolve(feeds.weekTokens?.()).catch(() => null)
        week = readApps((await r.json()).data?.week, total)
        if (week) { store.days[today] = Object.fromEntries([...week.buckets.map(b => [b.id, b.share]), ['tokens', week.tokens], ['coverage', week.coverage]]); fs.writeFileSync(FILE, JSON.stringify(store)) }
      } catch (e) { errors.push(`OpenRouter apps: ${String(e.message || e).slice(0, 80)}`) }
      let chat = null
      try { chat = JSON.parse(fs.readFileSync(path.join(dir, 'data', 'ai', 'anthropic-economic-index.json'), 'utf8')) } catch { errors.push('the Economic Index snapshot could not be read') }
      const L = await Promise.resolve(research?.read(LETTER)).catch(() => null)
      const series = Object.entries(store.days).sort().map(([d, v]) => ({ d, coding: v.coding, agents: v.agents, other: v.other, unlabelled: v.unlabelled }))
      const codingChat = chat?.categories?.find(c => c.name === chat.coding)?.pct ?? null
      const out = {
        available: !!(week || chat), built: new Date(now()).toISOString(), errors, week, series,
        chat: chat && { period: chat.period, published: chat.published, read: chat.read, url: chat.url, license: chat.license, covers: chat.covers, headline: chat.headline, coding: chat.coding, codingShare: codingChat, categories: chat.categories },
        letter: L?.data?.diffusion ? { ...L.data.diffusion, title: L.data.letter?.title, basis: L.data.letter?.basis } : null,
        notes: [
          'The app read covers only OpenRouter\'s twenty largest apps, and only tokens sent through OpenRouter. Most use of the big labs\' own products never touches it.',
          'An app tagged as a personal agent is counted as a general agent even when it is also a command-line tool; much of what such agents do is still code.',
          'The chat read counts conversations matched to job tasks, not tokens and not money, for one lab\'s chat product. Its publisher says it is a single period and cannot show a share rising or falling.',
          'The two reads differ because agents that run for hours burn far more tokens than a conversation: chat can be broad while the tokens, and the revenue, stay in coding.',
        ],
        source: 'OpenRouter app rankings (this dashboard\'s daily archive); Anthropic Economic Index (CC BY 4.0)',
      }
      cache = { ts: now(), out }
      return out
    },
  }
}
