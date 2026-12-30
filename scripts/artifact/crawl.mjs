// Load each addressable view once in headless Edge, through the recording proxy.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', BASE = 'http://localhost:5190'
const econ = ['dashboard','regional','labor','consumer','inflation','growth','credit','rates','fiscal','machine','tensions']
const ai = ['pulse','tokens','compute','silicon','memory','models','buildout','dark','tensions']
const sections = ['balance','multipliers','prices','economics','tokens','power','forecasts']
const stocks = ['overview','screener','book','people','special','cef','sin','buybacks']
export const URLS = [
  '/', '/?view=regime', '/?view=regime&sub=analogs',
  ...econ.map(s => `/?view=economy&sub=${s}`), '/?view=economy&sub=growth&v=profits',
  ...ai.map(s => `/?view=ai&sub=${s}`), ...sections.map(s => `/?view=ai&sub=compute&section=${s}`),
  ...stocks.map(s => `/?view=stocks&sub=${s}`),
  '/?view=realestate', '/?view=world', '/?view=intl', '/?view=commodities', '/?view=options',
  ...['treasuries','corporates','rates','credit'].map(s => `/?view=bonds&sub=${s}`),
  '/?view=forecasts', '/?view=history', '/?view=gurus', '/?view=news', '/ideas',
]
const only = process.argv.slice(2)
const list = only.length ? only : URLS
const run = (u, slot) => new Promise(done => {
  const t0 = Date.now()
  const p = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=C:\\tmp\\econ-artifact\\edge-${slot}`, '--window-size=390,2400',
    '--virtual-time-budget=40000', `--screenshot=C:\\tmp\\econ-artifact\\rec\\shot-${slot}.png`, BASE + u], { stdio: 'ignore' })
  const kill = setTimeout(() => { try { p.kill() } catch {} }, 150000)
  p.on('exit', () => { clearTimeout(kill); console.log(`${((Date.now() - t0) / 1000).toFixed(0)}s  ${u}`); done() })
})
let i = 0
await Promise.all([0, 1, 2].map(async slot => { while (i < list.length) { const u = list[i++]; await run(u, slot) } }))
const lines = fs.readFileSync('C:/tmp/econ-artifact/rec/requests.jsonl', 'utf8').trim().split('\n')
console.log('recorded', lines.length, 'requests;', new Set(lines.map(l => JSON.parse(l).url)).size, 'distinct')
