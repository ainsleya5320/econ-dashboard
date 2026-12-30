// Load every addressable view of the built snapshot in headless Edge and report what each one lacked.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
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

const EXPLORE = process.argv.includes('--explore')
// with the watchlist in the build, each of its names has a stock page worth holding
try { const idx = JSON.parse(fs.readFileSync('C:/tmp/econ-artifact/site/data/index.json', 'utf8')); if (idx.k['/api/tickers']) { const pack = fs.readFileSync('C:/tmp/econ-artifact/site/data/' + idx.p[idx.k['/api/tickers'][0]], 'utf8').split('\n')[idx.k['/api/tickers'][1] + 1].replace(/,$/, ''); const t = JSON.parse(pack); for (const x of (Array.isArray(t) ? t : t.tickers || [])) URLS.push('/?view=stocks&symbol=' + encodeURIComponent(typeof x === 'string' ? x : x.symbol || x.ticker)) } } catch {}
const fmpWanted = new Set(), apiWanted = new Set()
const MATCH = (process.argv.find(a => a.startsWith('--match=')) || '').slice(8)
const target0 = u => (u === '/ideas' ? BASE + 'ideas.html' : BASE + 'index.html' + u.replace(/^\//, ''))
const target = u => target0(u) + (EXPLORE ? '#snap-explore' : '')
const run = (u, slot) => new Promise(done => {
  let out = ''
  const p = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=C:\\tmp\\econ-artifact\\edge-s${slot}`, '--window-size=500,2400', `--virtual-time-budget=${EXPLORE ? 70000 : 40000}`, '--dump-dom', target(u)], { stdio: ['ignore', 'pipe', 'ignore'] })
  p.stdout.on('data', d => { out += d })
  const kill = setTimeout(() => { try { p.kill() } catch {} }, 150000)
  p.on('exit', () => {
    clearTimeout(kill)
    for (const w of ((out.match(/data-snap-fmp="([^"]*)"/) || [, ''])[1]).replace(/&amp;/g, '&').split(' ').filter(Boolean)) fmpWanted.add(w)
    const miss = (out.match(/data-snap-misses="([^"]*)"/) || [, ''])[1].split(' ').filter(k => k && !/tickers|fred-cache|cboe-api/.test(k))
    for (const m of miss) if (m.startsWith('/api/')) apiWanted.add(m.replace(/&amp;/g, '&'))
    const text = out.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, '\n')
    const bad = [...new Set(text.split('\n').map(l => l.trim()).filter(l => l.length < 140 && /unable to|failed|not in this snapshot|left out of this snapshot|could not|error loading|no data/i.test(l)))].slice(0, 5)
    done({ u, bytes: out.length, miss, bad })
  })
})
if (MATCH) { const keep = URLS.filter(u => u.includes(MATCH)); URLS.length = 0; URLS.push(...keep) }
const res = []
let i = 0
await Promise.all([0, 1, 2].map(async slot => { while (i < URLS.length) { const n = i++; res[n] = await run(URLS[n], slot) } }))
for (const r of res) if (r.miss.length || r.bad.length || r.bytes < 20000) console.log(r.u, '|', (r.bytes / 1000).toFixed(0) + 'k', '| miss:', r.miss.join(' ') || '-', '| text:', r.bad.join(' ; ') || '-')
if (fmpWanted.size) { const file = 'C:/tmp/econ-artifact/rec/fmp.txt'; const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split(/\s+/).filter(Boolean) : []; const all = [...new Set([...old, ...fmpWanted])]; fs.writeFileSync(file, all.join('\n') + '\n'); console.log('FMP requests not yet held:', fmpWanted.size, '| list now', all.length) }
if (apiWanted.size) { const file = 'C:/tmp/econ-artifact/rec/api-extra.txt'; const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split(/\s+/).filter(Boolean) : []; fs.writeFileSync(file, [...new Set([...old, ...apiWanted])].join('\n') + '\n') }
console.log('swept', res.length, 'views;', res.filter(r => !r.miss.length && !r.bad.length).length, 'clean')
