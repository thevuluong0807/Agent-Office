// node --experimental-websocket dev/cdp.mjs <url> <waitMs> [port] — PRE="js" runs before the page's own scripts; — REAL-time headless run (no virtual time: --dump-dom + virtual time starves rAF). EXPR="js" prints its value; SHOT=path.png saves a screenshot; WS=1280,760.
import { spawn } from 'node:child_process'
const [url, wait = '17000', port = '9333'] = process.argv.slice(2)
const gpu = process.env.GPU ? ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] // GPU=1: real GPU (Intel iGPU here)
const ch = spawn('google-chrome', ['--headless=new', ...gpu, '--no-sandbox', `--window-size=${process.env.WS ?? '640,400'}`, `--remote-debugging-port=${port}`, `--user-data-dir=/tmp/claude-1000/cdp-${port}`, 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let tabs
for (let i = 0; i < 50; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break } catch { await sleep(300) } }
const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl)
await new Promise((r) => ws.addEventListener('open', r))
let id = 0; const pending = new Map()
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } })
const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
if (process.env.PRE) { await send('Page.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: process.env.PRE }) }
if (process.env.PROF) { await send('Profiler.enable'); await send('Profiler.setSamplingInterval', { interval: 500 }); await send('Profiler.start') }
await send('Page.navigate', { url })
await sleep(+wait)
const r = await send('Runtime.evaluate', { expression: process.env.EXPR ?? 'document.title' })
console.log(r.result?.result?.value)
if (process.env.SHOT) { const sh = await send('Page.captureScreenshot', { format: 'png' }); (await import('node:fs')).writeFileSync(process.env.SHOT, Buffer.from(sh.result.data, 'base64')) }
if (process.env.PROF) { // PROF=a,b,c: self time per function (top 12) in each window [0,a] [a,b] … ms after the first sample
  const { profile: P } = (await send('Profiler.stop')).result, byId = new Map(P.nodes.map((n) => [n.id, n])), cuts = process.env.PROF.split(',').map(Number)
  const win = cuts.map(() => new Map())
  let t = P.startTime
  P.samples.forEach((sid, i) => { t += P.timeDeltas[i]; const ms = (t - P.startTime) / 1000, w = cuts.findIndex((c) => ms <= c); if (w < 0) return; const f = byId.get(sid).callFrame, k = `${f.functionName || '(anon)'} :${f.lineNumber + 1}:${f.columnNumber}`; win[w].set(k, (win[w].get(k) ?? 0) + P.timeDeltas[i]) })
  win.forEach((m, w) => { console.log(`-- ${w ? cuts[w - 1] : 0}–${cuts[w]} ms`); for (const [k, v] of [...m].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log((v / 1000).toFixed(0).padStart(6), 'ms', k) })
}
ws.close(); ch.kill()
