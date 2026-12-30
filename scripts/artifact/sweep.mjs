// Load every addressable view of the built snapshot in headless Edge and report what each one lacked.
import { spawn } from 'node:child_process'
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', BASE = 'http://localhost:5195/artifact/v1/'
const econ = ['dashboard','regional','labor','consumer','inflation','growth','credit','rates','fiscal','machine','tensions']
const ai = ['pulse','tokens','compute','silicon','memory','models','buildout','dark','tensions']
const sections = ['balance','multipliers','prices','economics','tokens','power','forecasts']
const stocks = ['overview','screener','book','people','special','cef','sin','buybacks']
const URLS = [
  '/', '/?view=regime', '/?view=regime&sub=analogs',
  ...econ.map(s => `/?view=economy&sub=${s}`), '/?view=economy&sub=growth&v=profits',
  ...ai.map(s => `/?view=ai&sub=${s}`), ...sections.map(s => `/?view=ai&sub=compute&section=${s}`),
  ...stocks.map(s => `/?view=stocks&sub=${s}`),
  '/?view=realestate', '/?view=world', '/?view=intl', '/?view=commodities', '/?view=options',
  ...['treasuries','corporates','rates','credit'].map(s => `/?view=bonds&sub=${s}`),
  '/?view=forecasts', '/?view=history', '/?view=gurus', '/?view=news', '/ideas',
]

const target = u => (u === '/ideas' ? BASE + 'ideas.html' : BASE + 'index.html' + u.replace(/^\//, ''))
const run = (u, slot) => new Promise(done => {
  let out = ''
  const p = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=C:\\tmp\\econ-artifact\\edge-s${slot}`, '--window-size=500,2400', '--virtual-time-budget=40000', '--dump-dom', target(u)], { stdio: ['ignore', 'pipe', 'ignore'] })
  p.stdout.on('data', d => { out += d })
  const kill = setTimeout(() => { try { p.kill() } catch {} }, 150000)
  p.on('exit', () => {
    clearTimeout(kill)
    const miss = (out.match(/data-snap-misses="([^"]*)"/) || [, ''])[1].split(' ').filter(k => k && !/tickers|fred-cache|cboe-api/.test(k))
    const text = out.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, '\n')
    const bad = [...new Set(text.split('\n').map(l => l.trim()).filter(l => l.length < 140 && /unable to|failed|not in this snapshot|left out of this snapshot|could not|error loading|no data/i.test(l)))].slice(0, 5)
    done({ u, bytes: out.length, miss, bad })
  })
})
const res = []
let i = 0
await Promise.all([0, 1, 2].map(async slot => { while (i < URLS.length) { const n = i++; res[n] = await run(URLS[n], slot) } }))
for (const r of res) if (r.miss.length || r.bad.length || r.bytes < 20000) console.log(r.u, '|', (r.bytes / 1000).toFixed(0) + 'k', '| miss:', r.miss.join(' ') || '-', '| text:', r.bad.join(' ; ') || '-')
console.log('swept', res.length, 'views;', res.filter(r => !r.miss.length && !r.bad.length).length, 'clean')
