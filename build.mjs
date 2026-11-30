// node build.mjs — Orca's frame CSP allows only inline script, so everything is inlined into editor/index.html:
// every src/*.css, then *.html, then the 3D bundle (src3d/main.mjs → IIFE window.O3D, via esbuild, Three vendored in
// vendor/three), then every src/*.js in file-name order. All src/*.js share one global scope, so the joined script is
// syntax-checked (catches duplicate top-level const/let/function names across files) before anything is written.
// esbuild: $ESBUILD → ./node_modules/.bin/esbuild → `esbuild` on PATH (install: npm i -D esbuild).
import fs from 'node:fs'
import vm from 'node:vm'
import { execFileSync } from 'node:child_process'
const root = new URL('./', import.meta.url)
const dir = new URL('./src/', import.meta.url)
const read = (f) => fs.readFileSync(new URL(f, dir), 'utf8')
const files = fs.readdirSync(dir).sort()
const of = (ext) => files.filter((f) => f.endsWith(ext))
const js = of('.js').map((f) => `// ==== ${f} ====\n${read(f)}`).join('\n')
try { new vm.Script(js, { filename: 'editor/index.html <script>' }) } catch (e) {
  console.error(`build: lỗi cú pháp JS — ${e.message}\n${e.stack.split('\n').slice(0, 3).join('\n')}`)
  process.exit(1)
}

function findEsbuild() {
  if (process.env.ESBUILD) return process.env.ESBUILD
  const local = new URL('./node_modules/.bin/esbuild', import.meta.url).pathname
  if (fs.existsSync(local)) return local
  try { execFileSync('esbuild', ['--version'], { stdio: 'ignore' }); return 'esbuild' } catch {}
  console.error('build: không tìm thấy esbuild. Cài bằng `npm i -D esbuild` (trong thư mục plugin), hoặc đặt biến ESBUILD=<đường dẫn tới esbuild>.')
  process.exit(1)
}
const ESBUILD = findEsbuild()
let bundle
try {
  bundle = execFileSync(ESBUILD, ['src3d/main.mjs', '--bundle', '--format=iife', '--minify', '--target=es2020',
    '--alias:three=./vendor/three', '--legal-comments=none', '--log-level=warning'], { cwd: new URL(root).pathname, encoding: 'utf8', maxBuffer: 64 << 20 })
} catch (e) {
  console.error(`build: esbuild lỗi — ${e.stderr || e.message}`)
  process.exit(1)
}
bundle = bundle.replaceAll('</script', '<\\/script') // inline-safe
// The classic scripts share one global scope, so only whitespace/syntax are minified (top-level names stay).
let jsMin = js
try {
  jsMin = execFileSync(ESBUILD, ['--loader=js', '--minify-whitespace', '--minify-syntax', '--target=es2020', '--log-level=warning'],
    { input: js, encoding: 'utf8', maxBuffer: 64 << 20 }).replaceAll('</script', '<\\/script')
} catch (e) { console.error(`build: esbuild (minify src) lỗi — ${e.stderr || e.message}`); process.exit(1) }

// PLAN 10.17: default status-bubble pictures (made by Orches from the user's own images) → window.DEFAULT_BUBBLES
let defBub = 'null'
try { defBub = JSON.stringify(JSON.parse(fs.readFileSync(new URL('./src/assets/default-bubbles.json', import.meta.url), 'utf8'))) } catch {}
const html = `<style>\n${of('.css').map(read).join('\n')}</style>\n\n${of('.html').map(read).join('\n')}\n` +
  `<script>window.DEFAULT_BUBBLES = ${defBub.replaceAll('</', '<\\/')}</script>\n` +
  `<script>/* three.js r186 (MIT) + src3d — window.O3D */\n${bundle}</script>\n<script>\n${jsMin}</script>\n`
fs.writeFileSync(new URL('./editor/index.html', import.meta.url), html)
console.log(`editor/index.html: ${files.join(', ')} + 3D ${(bundle.length / 1024).toFixed(0)} KB (${html.length} bytes)`)
