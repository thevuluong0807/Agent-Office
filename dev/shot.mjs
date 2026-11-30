// node dev/shot.mjs [name] [fixture] [width] [height] [waitMs]
// Builds editor/index.html, wraps it with a stub `window.orca` fed from the fixture (message
// `ageMs` becomes `at = now - ageMs`), and screenshots it with headless Chrome to dev/out/<name>.png.
// Optional dev/out/<name>.js is appended to the page, e.g. to click or open panels before the shot.
// 3D: WebGL2 via SwiftShader (no GPU needed). NO3D=1 forces the 2D fallback; Q=0..3 pins the 3D quality tier; GLASS=0 forces cheap glass; YAW=deg sets the camera yaw (default 45).
// waitMs defaults to 6000 so shaders have time to compile under SwiftShader.
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
const [name = 'shot', fixture = 'dev/fixture.office', w = '1280', h = '760', wait = '6000'] = process.argv.slice(2)
execFileSync('node', ['build.mjs'], { stdio: 'inherit' })
fs.mkdirSync('dev/out', { recursive: true })
const doc = fs.readFileSync(fixture, 'utf8')
const extra = fs.existsSync(`dev/out/${name}.js`) ? `<script>${fs.readFileSync(`dev/out/${name}.js`, 'utf8')}</script>` : ''
const stub = `<script>
window.O3D_DISABLE = ${!!process.env.NO3D}; ${process.env.Q ? `window.O3D_QUALITY = ${+process.env.Q};` : ''} ${process.env.GLASS ? `window.O3D_GLASS = ${+process.env.GLASS};` : ''} ${process.env.YAW ? `window.O3D_YAW = ${+process.env.YAW};` : ''} ${process.env.NOWARM ? 'window.O3D_NOWARM = true;' : ''} ${process.env.COMPILE_MS ? `window.O3D_COMPILE_MS = ${+process.env.COMPILE_MS};` : ''}
const __D = ${doc};
for (const m of __D.live?.messages ?? []) if (m.ageMs !== undefined) m.at = Date.now() - m.ageMs
__D.live && (__D.live.updatedAt = Date.now())
let __v = 1
window.orca = { on() {}, document: {
  onDidChange(f) { setTimeout(() => f({ version: __v, readOnly: false, content: { kind: 'text', text: JSON.stringify(__D) } }), 0) },
  applyEdit: async (e) => { __v++; console.log('applyEdit', e.content.text.length) },
  get: async () => ({ version: __v, readOnly: false, content: { kind: 'text', text: JSON.stringify(__D) } }) } }
</script>`
const page = `<!doctype html><meta charset=utf-8>${stub}${fs.readFileSync('editor/index.html', 'utf8')}${extra}`
fs.writeFileSync(`dev/out/${name}.html`, page)
const out = `${process.cwd()}/dev/out/${name}.png`
execFileSync('google-chrome', ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--hide-scrollbars',
  `--window-size=${w},${h}`, `--virtual-time-budget=${wait}`, `--screenshot=${out}`, `file://${process.cwd()}/dev/out/${name}.html`],
  { stdio: 'ignore', timeout: 240000 }) // SwiftShader under load is slow
console.log(out)
