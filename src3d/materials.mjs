// Chủ sở hữu: Design-Agent. makeMaterials(theme) → bảng vật liệu PBR dùng chung (engine không dispose các khoá cấp 1).
// Texture thủ tục vẽ bằng canvas (không tải file): bê tông, gỗ, vải, nỉ, giấy; màn hình emissive động; thành phố đêm.
// UV của sàn/tường được Design nhân theo kích thước (lặp mỗi 2 ô), nên texture dùng RepeatWrapping.
import * as THREE from 'three'

const OLD_FLOOR = new Set(['#d8c6a5', '#5d535b', '#77695f']), OLD_WALL = new Set(['#8fa3b8', '#4a4552', '#5f5452'])

function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')] }
let seed = 12345
const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) % 100000) / 100000
function tex(c, rep = true, srgb = true) {
  const t = new THREE.CanvasTexture(c)
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  t.userData.shared = true // engine dispose() keeps shared textures
  return t
}

/** Cold start: a texture whose canvas is painted on first GPU upload (three reads source.data then), cached by key
 *  (kind + colour) across theme changes. Wrap / colour space are set up front because three reads them before the image. */
const LAZY = new Map()
function lazy(key, rep, srgb, make) {
  let t = LAZY.get(key)
  if (t) return t
  t = new THREE.Texture()
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8; t.userData.shared = true
  let img = null
  Object.defineProperty(t.source, 'data', { get: () => (img ??= make()), set: (v) => { img = v }, configurable: true })
  t.needsUpdate = true
  LAZY.set(key, t); t.userData.paint = () => t.source.data; idlePaint()
  return t
}
/** Paint pending lazy textures right after the first frame, one per animation frame (≤ ~30 ms each), so the first frame
 *  is not blocked and the textures are ready before the scene reaches full quality. */
let idleOn = false
function idlePaint() {
  if (idleOn || typeof requestAnimationFrame !== 'function') return
  idleOn = true
  const step = () => {
    if (!(window.O3D?.bootTimes?.()?.first > 0)) return requestAnimationFrame(step) // wait for the first frame
    const t = [...LAZY.values()].find((x) => !x.userData.painted)
    if (!t) { idleOn = false; return }
    t.userData.painted = true; t.userData.paint(); requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}
const once = (f) => { let v; return () => (v ??= f()) }

/** Concrete: base tone, soft blotches, fine speckle, faint trowel streaks (+ matching bump). */
function concrete(base) {
  seed = 7
  const [c, g] = cv(512, 512), [b, gb] = cv(512, 512)
  g.fillStyle = base; g.fillRect(0, 0, 512, 512); gb.fillStyle = '#808080'; gb.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 26; i++) {
    const x = rnd() * 512, y = rnd() * 512, r = 40 + rnd() * 120, light = rnd() < 0.5
    for (const [ctx, a] of [[g, 0.07], [gb, 0.12]]) {
      const gr = ctx.createRadialGradient(x, y, 0, x, y, r)
      gr.addColorStop(0, light ? `rgba(255,240,225,${a})` : `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = gr
      for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) { ctx.save(); ctx.translate(dx, dy); ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore() }
    }
  }
  for (let i = 0; i < 9000; i++) {
    const x = rnd() * 512, y = rnd() * 512, v = rnd(), s = rnd() < 0.92 ? 1 : 2
    g.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.05 + v * 0.12})` : `rgba(255,245,235,${(v - 0.5) * 0.12})`; g.fillRect(x, y, s, s)
    gb.fillStyle = v < 0.5 ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.2)'; gb.fillRect(x, y, s, s)
  }
  g.strokeStyle = 'rgba(255,255,255,0.025)'; g.lineWidth = 6
  for (let i = 0; i < 10; i++) { const y = rnd() * 512; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(170, y + 20, 340, y - 20, 512, y); g.stroke() }
  return [tex(c), tex(b, true, false)]
}
/** Wood: warm base, long wavy grain lines along U, a few knots. */
function wood(base, dark) {
  seed = 99
  const [c, g] = cv(512, 256)
  g.fillStyle = base; g.fillRect(0, 0, 512, 256)
  for (let i = 0; i < 70; i++) {
    const y = rnd() * 256, a = 0.04 + rnd() * 0.12
    g.strokeStyle = rnd() < 0.6 ? `rgba(${dark},${a})` : `rgba(255,230,200,${a * 0.6})`; g.lineWidth = 0.6 + rnd() * 2.2
    g.beginPath(); g.moveTo(0, y)
    for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x / 70 + i) * 3 + Math.sin(x / 23 + i * 2) * 1.2)
    g.stroke()
  }
  for (let i = 0; i < 3; i++) { const x = rnd() * 512, y = rnd() * 256; g.fillStyle = `rgba(${dark},0.25)`; g.beginPath(); g.ellipse(x, y, 10, 4, 0, 0, 7); g.fill() }
  return tex(c)
}
/** Woven fabric (sofa, chair seat, rug): fine crosshatch + noise. */
function fabric(base) {
  seed = 3
  const [c, g] = cv(256, 256)
  g.fillStyle = base; g.fillRect(0, 0, 256, 256)
  for (let y = 0; y < 256; y += 2) { g.fillStyle = y % 4 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)'; g.fillRect(0, y, 256, 1) }
  for (let x = 0; x < 256; x += 2) { g.fillStyle = x % 4 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.03)'; g.fillRect(x, 0, 1, 256) }
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.08})`; g.fillRect(rnd() * 256, rnd() * 256, 1, 1) }
  return tex(c)
}

// ---------- screens (PLAN 10.15): 10 work modes, each a 6-frame loop painted ONCE into a vertical atlas (256×160 per frame);
// screens animate by moving the texture offset (~4 frames/s). Desks use texture clones (shared image, own offset/phase). ----------
export const SCREEN_MODES = ['code', 'search', 'doc', 'design', 'term', 'chat', 'review', 'alert', 'idle', 'off', 'slides', 'meeting', 'movie', 'game'] // PLAN 10.18: TV modes
const MODE_ALIAS = { web: 'search' }
export const SCREEN_FR = 6
const SW = 256, SH = 160, atlases = {}
function paintFrame(mode, x, i, F) {
  const W = SW, H = SH, k = i / F
  const ln = (y, w, c, x0 = 14) => { x.fillStyle = c; x.fillRect(x0, y, w, 4) }
  switch (mode) {
    case 'off': x.fillStyle = '#05070c'; x.fillRect(0, 0, W, H); return
    case 'idle': {
      x.fillStyle = '#0a0d16'; x.fillRect(0, 0, W, H)
      const cx = 60 + Math.sin(k * 6.28) * 40 + 70, cy = 80 + Math.cos(k * 6.28) * 22
      x.fillStyle = '#2a3554'; x.beginPath(); x.arc(cx, cy, 16, 0, 7); x.fill(); x.fillStyle = '#4a6fb3'; x.beginPath(); x.arc(cx, cy, 7, 0, 7); x.fill(); return
    }
    case 'code': {
      x.fillStyle = '#0c1426'; x.fillRect(0, 0, W, H); x.fillStyle = '#111c33'; x.fillRect(0, 0, W, 12); x.fillStyle = '#3d7bff'; x.fillRect(4, 3, 40, 6)
      const cols = ['#ff79c6', '#8be9fd', '#f1fa8c', '#50fa7b', '#bd93f9', '#7aa2ff'], n = 8 + i
      for (let l = 0; l < Math.min(n, 13); l++) {
        const y = 18 + l * 10, ind = ((l * 3) % 4) * 10
        x.fillStyle = '#3a4566'; x.fillRect(4, y, 6, 4)
        ln(y, 16 + (l * 7) % 18, cols[l % 6], 16 + ind); ln(y, 20 + (l * 13) % 46, '#c8d0e8', 38 + ind + (l * 7) % 18)
      }
      if (i % 2 === 0) { x.fillStyle = '#e8eefc'; x.fillRect(40 + (i * 9) % 60, 18 + Math.min(n, 13) * 10 - 10, 2, 7) }
      return
    }
    case 'search': {
      x.fillStyle = '#f3f6fb'; x.fillRect(0, 0, W, H); x.fillStyle = '#dfe5ee'; x.fillRect(0, 0, W, 14); x.fillStyle = '#fff'; x.fillRect(30, 3, W - 44, 8)
      x.fillStyle = '#fff'; x.strokeStyle = '#3d7bff'; x.lineWidth = 2; x.fillRect(40, 24, 176, 16); x.strokeRect(40, 24, 176, 16)
      x.fillStyle = '#334'; x.fillRect(46, 30, 12 + i * 14, 4); if (i % 2) x.fillRect(48 + 12 + i * 14, 28, 2, 8)
      for (let r = 0; r < 5; r++) { const y = 52 + r * 20, hl = r === i % 5; x.fillStyle = hl ? '#e6efff' : '#f3f6fb'; x.fillRect(30, y - 3, 200, 17); ln(y, 90, '#1a5fd0', 36); ln(y + 7, 150, '#8a93a8', 36) }
      x.fillStyle = '#c9d1de'; x.fillRect(W - 8, 18, 4, H - 22); x.fillStyle = '#8a93a8'; x.fillRect(W - 8, 18 + k * 90, 4, 30); return
    }
    case 'doc': {
      x.fillStyle = '#e9eef7'; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; x.fillRect(40, 6, 176, H - 6)
      x.fillStyle = '#1f2a44'; x.fillRect(54, 16, 110, 8)
      for (let l = 0; l < 9 + i; l++) { if (l > 12) break; ln(32 + l * 9, l % 4 === 3 ? 80 : 140, '#8a93a8', 54) }
      if (i % 2 === 0) { x.fillStyle = '#1f2a44'; x.fillRect(54 + ((i * 23) % 120), 32 + Math.min(9 + i, 13) * 9 - 9, 2, 6) }
      return
    }
    case 'design': {
      x.fillStyle = '#1e2029'; x.fillRect(0, 0, W, H); x.fillStyle = '#272a35'; x.fillRect(0, 0, 50, H); x.fillRect(W - 46, 0, 46, H)
      for (let l = 0; l < 7; l++) { x.fillStyle = l === i % 7 ? '#3d7bff' : '#3a3e4c'; x.fillRect(6, 8 + l * 14, 38, 9) }
      x.fillStyle = '#f4f1ea'; x.fillRect(58, 10, 146, 140)
      x.fillStyle = '#f2a25c'; x.fillRect(70, 22, 50, 36); x.fillStyle = '#6f9bff'; x.beginPath(); x.arc(160, 50, 22, 0, 7); x.fill(); x.fillStyle = '#7ad08a'; x.fillRect(74, 82, 118, 18); x.fillStyle = '#c0c4ce'; x.fillRect(74, 108, 80, 6); x.fillRect(74, 118, 100, 6)
      const sel = [[68, 20, 54, 40], [136, 26, 48, 48], [72, 80, 122, 22], [72, 106, 104, 20]][i % 4]
      x.strokeStyle = '#3d7bff'; x.lineWidth = 2; x.strokeRect(...sel); x.fillStyle = '#3d7bff'; for (const [a, b2] of [[0, 0], [1, 0], [0, 1], [1, 1]]) x.fillRect(sel[0] + a * sel[2] - 3, sel[1] + b2 * sel[3] - 3, 6, 6)
      for (let l = 0; l < 6; l++) { x.fillStyle = '#3a3e4c'; x.fillRect(W - 40, 10 + l * 16, 34, 8) }
      return
    }
    case 'term': {
      x.fillStyle = '#060b08'; x.fillRect(0, 0, W, H)
      for (let l = 0; l < 11; l++) { const lineNo = l + i * 2; ln(8 + l * 11, ((lineNo * 7) % 11 + 4) / 15 * 200, lineNo % 5 === 0 ? '#e9c46a' : '#3ddc84', 8) }
      x.strokeStyle = '#3ddc84'; x.strokeRect(8, H - 16, 200, 8); x.fillStyle = '#3ddc84'; x.fillRect(9, H - 15, 198 * ((i + 1) / F), 6); return
    }
    case 'chat': {
      x.fillStyle = '#12151f'; x.fillRect(0, 0, W, H)
      const msgs = [[0, 110], [1, 150], [0, 80], [1, 170], [0, 130], [1, 100]]
      let y = 10
      for (let m = 0; m < Math.min(3 + i, msgs.length); m++) { const [me, w] = msgs[m]; x.fillStyle = me ? '#3d7bff' : '#2a2f3f'; x.beginPath(); x.roundRect(me ? W - w - 10 : 10, y, w, 18, 8); x.fill(); y += 24 }
      x.fillStyle = '#2a2f3f'; x.fillRect(10, H - 18, W - 20, 12); return
    }
    case 'review': {
      x.fillStyle = '#0f1420'; x.fillRect(0, 0, W, H)
      for (let l = 0; l < 13; l++) { const t = (l + i * 2) % 7, y = 6 + l * 12; x.fillStyle = t === 2 ? '#3a1820' : t === 4 || t === 5 ? '#163322' : '#0f1420'; x.fillRect(0, y - 2, W, 11); ln(y + 1, 40 + (l * 37) % 140, t === 2 ? '#ff8a8a' : t === 4 || t === 5 ? '#7fe0a0' : '#8a93a8', 20) }
      return
    }
    case 'slides': { // presentation: chart slide (bars grow) → bullet slide (bullets appear)
      x.fillStyle = '#f7f5f0'; x.fillRect(0, 0, W, H); x.fillStyle = '#1f2a44'; x.fillRect(16, 14, 120, 10); x.fillStyle = '#3d7bff'; x.fillRect(16, 28, 36, 3)
      if (i < 3) {
        const hs = [0.45, 0.7, 0.55, 0.9, 0.65], g2 = (i + 1) / 3
        x.fillStyle = '#c9ced8'; x.fillRect(30, 140, 196, 2)
        hs.forEach((h, b) => { x.fillStyle = b === 3 ? '#3d7bff' : '#9fb3d9'; const bh = h * 90 * g2; x.fillRect(40 + b * 38, 140 - bh, 26, bh) })
      } else for (let b = 0; b < i - 1; b++) { x.fillStyle = '#3d7bff'; x.beginPath(); x.arc(24, 54 + b * 26, 4, 0, 7); x.fill(); ln(52 + b * 26, 150 - b * 24, '#5a6275', 36) }
      x.fillStyle = '#c9ced8'; x.fillRect(W - 30, H - 12, 18, 4); return
    }
    case 'meeting': { // video call: 3×2 tiles with avatars, the speaker's tile outlined
      x.fillStyle = '#101218'; x.fillRect(0, 0, W, H)
      const cols = ['#e07a5f', '#3d7bff', '#81b29a', '#f2cc8f', '#b388eb', '#5fb3c4']
      for (let t = 0; t < 6; t++) {
        const tx = 6 + (t % 3) * 82, ty = 6 + Math.floor(t / 3) * 70
        x.fillStyle = '#1d2230'; x.fillRect(tx, ty, 78, 64)
        x.fillStyle = cols[t]; x.beginPath(); x.arc(tx + 39, ty + 28, 15, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,0.85)'; x.fillRect(tx + 6, ty + 52, 30, 5)
        if (t === i % 6) { x.strokeStyle = '#4ade80'; x.lineWidth = 3; x.strokeRect(tx + 1.5, ty + 1.5, 75, 61) }
      }
      x.fillStyle = '#e5484d'; x.beginPath(); x.roundRect(W / 2 - 14, H - 14, 28, 10, 5); x.fill(); return
    }
    case 'movie': { // slow cinematic gradient scene, letterboxed (TV plays it at a slower rate)
      const hue = 20 + i * 6, gr = x.createLinearGradient(0, 0, 0, H)
      gr.addColorStop(0, `hsl(${hue + 200},45%,${22 + i * 3}%)`); gr.addColorStop(0.6, `hsl(${hue},70%,${55 - i * 2}%)`); gr.addColorStop(1, `hsl(${hue - 10},60%,30%)`)
      x.fillStyle = gr; x.fillRect(0, 0, W, H)
      x.fillStyle = `hsla(45,100%,85%,0.9)`; x.beginPath(); x.arc(60 + i * 26, 92 - i * 4, 14, 0, 7); x.fill()
      x.fillStyle = '#1a1420'; x.beginPath(); x.moveTo(0, 120); for (let k = 0; k <= 8; k++) x.lineTo(k * 32, 110 - ((k * 37 + 11) % 23) - (k % 2) * 10); x.lineTo(W, H); x.lineTo(0, H); x.fill()
      x.fillStyle = '#000'; x.fillRect(0, 0, W, 16); x.fillRect(0, H - 16, W, 16); return
    }
    case 'game': { // pixel platformer: hero runs, coin blinks
      x.fillStyle = '#5c94fc'; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; for (const [cx, cy] of [[40, 30], [150, 22], [220, 40]]) x.fillRect(cx - (i * 4) % 30, cy, 28, 8)
      x.fillStyle = '#c84c0c'; for (let k = 0; k < 16; k++) x.fillRect(k * 16, 136, 15, 15); x.fillStyle = '#00a800'; x.fillRect(176, 104, 32, 32); x.fillStyle = '#005800'; x.fillRect(176, 104, 32, 6)
      x.fillStyle = '#c84c0c'; for (let k = 0; k < 4; k++) x.fillRect(80 + k * 16, 80, 15, 15); x.fillStyle = '#fac000'; x.fillRect(112, 80, 15, 15)
      if (i % 2) { x.fillStyle = '#fac000'; x.fillRect(118, 60, 6, 12) }
      const hx = 20 + i * 24, hy = i === 3 ? 100 : 112; x.fillStyle = '#e52521'; x.fillRect(hx, hy, 14, 8); x.fillStyle = '#ffcc99'; x.fillRect(hx + 2, hy + 8, 10, 8); x.fillStyle = '#2038ec'; x.fillRect(hx, hy + 16, 14, 8)
      x.fillStyle = '#fff'; x.fillRect(8, 6, 40, 6); return
    }
    case 'alert': {
      x.fillStyle = '#1a0c10'; x.fillRect(0, 0, W, H); x.fillStyle = '#2a1318'; x.fillRect(48, 34, 160, 92)
      x.strokeStyle = i % 2 ? '#ff5a5f' : '#7a2a30'; x.lineWidth = 4; x.strokeRect(48, 34, 160, 92)
      x.fillStyle = '#ff5a5f'; x.fillRect(58, 44, 60, 8); x.fillStyle = '#c99'; x.fillRect(58, 62, 130, 4); x.fillRect(58, 72, 100, 4)
      x.fillStyle = i % 2 ? '#ff5a5f' : '#a33'; x.fillRect(130, 100, 66, 16); x.fillStyle = '#444'; x.fillRect(60, 100, 60, 16); return
    }
  }
}
/** Atlas texture for a mode (built once). Frame i shows with offset.y = 1 − (i + 1) / FR. */
function screenAtlas(mode) {
  mode = MODE_ALIAS[mode] ?? mode
  if (!SCREEN_MODES.includes(mode)) mode = 'code'
  if (atlases[mode]) return atlases[mode]
  const t = lazy('screen|' + mode, true, true, () => {
    const [c, x] = cv(SW, SH * SCREEN_FR)
    for (let i = 0; i < SCREEN_FR; i++) { x.save(); x.translate(0, i * SH); x.beginPath(); x.rect(0, 0, SW, SH); x.clip(); paintFrame(mode, x, i, SCREEN_FR); x.restore() }
    return c
  })
  t.repeat.set(1, 1 / SCREEN_FR); t.offset.y = 1 - 1 / SCREEN_FR; t.anisotropy = 4
  return (atlases[mode] = t)
}
export const screenFrameOffset = (i) => 1 - ((((i % SCREEN_FR) + SCREEN_FR) % SCREEN_FR) + 1) / SCREEN_FR
/** Per-screen material for a mode: a texture clone (shares the image, no re-upload) with its own offset. */
export function screenMaterial(mode) {
  const t = screenAtlas(mode).clone(); t.userData.shared = false
  return new THREE.MeshBasicMaterial({ map: t, toneMapped: false, color: mode === 'off' ? '#555' : '#ffffff' })
}
let screenT = -1
/** Advances the shared screen materials (coffee machine, arcade, tablet…) one frame every 250 ms. */
export function tickScreens(t) {
  if (screenT >= 0 && t - screenT < 250) return
  screenT = t
  const f = Math.floor(t / 250)
  for (const m of SCREEN_MODES) { const a = atlases[m]; if (a) a.offset.y = screenFrameOffset(f) }
}

/** Night city for big windows (baked once). */
function cityTexture() {
  seed = 42
  const [c, g] = cv(512, 256)
  const sky = g.createLinearGradient(0, 0, 0, 256); sky.addColorStop(0, '#0b1033'); sky.addColorStop(0.55, '#2a2766'); sky.addColorStop(1, '#4b3c84')
  g.fillStyle = sky; g.fillRect(0, 0, 512, 256)
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * 0.8})`; g.fillRect(rnd() * 512, rnd() * 90, 1, 1) }
  for (const layer of [0, 1]) {
    let x = -4
    while (x < 512) {
      const bw = 18 + rnd() * 40, bh = 256 * (layer ? 0.3 + rnd() * 0.45 : 0.5 + rnd() * 0.4)
      g.fillStyle = layer ? '#0a0c22' : '#151a42'; g.fillRect(x, 256 - bh, bw, bh)
      for (let wy = 256 - bh + 6; wy < 252; wy += 7) for (let wx = x + 4; wx < x + bw - 4; wx += 6)
        if (rnd() < (layer ? 0.35 : 0.2)) { g.fillStyle = rnd() < 0.8 ? '#ffc977' : '#8fc7ff'; g.globalAlpha = layer ? 0.95 : 0.6; g.fillRect(wx, wy, 2.5, 3); g.globalAlpha = 1 }
      x += bw + (layer ? 2 : 8)
    }
  }
  return tex(c, false)
}
/** Whiteboard doodles / pinboard notes / paper. */
function boardTexture(kind) {
  seed = kind === 'pin' ? 5 : 8
  const [c, g] = cv(256, 160)
  if (kind === 'pin') {
    g.fillStyle = '#a8794e'; g.fillRect(0, 0, 256, 160)
    for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(60,30,10,${rnd() * 0.25})`; g.fillRect(rnd() * 256, rnd() * 160, 1.5, 1.5) }
    const cols = ['#f2e9c9', '#f6c453', '#9fd3c7', '#f3a6a0', '#ffffff']
    for (let i = 0; i < 9; i++) {
      g.save(); g.translate(20 + (i % 5) * 46 + rnd() * 8, 22 + Math.floor(i / 5) * 70 + rnd() * 10); g.rotate((rnd() - 0.5) * 0.25)
      g.fillStyle = cols[i % 5]; g.fillRect(-16, -16, 34, 32); g.fillStyle = '#9aa3b5'; for (let k = 0; k < 3; k++) g.fillRect(-12, -6 + k * 7, 24 - k * 5, 2)
      g.fillStyle = ['#d9534f', '#3d7bff', '#3ddc84'][i % 3]; g.beginPath(); g.arc(0, -13, 3, 0, 7); g.fill(); g.restore()
    }
  } else {
    g.fillStyle = '#f4f6fa'; g.fillRect(0, 0, 256, 160); g.lineWidth = 3; g.lineCap = 'round'
    g.strokeStyle = '#3d7bff'; g.beginPath(); g.moveTo(20, 120); g.lineTo(60, 80); g.lineTo(90, 100); g.lineTo(140, 40); g.stroke()
    g.strokeStyle = '#d9534f'; g.beginPath(); g.arc(190, 70, 28, 0, 7); g.stroke()
    g.fillStyle = '#f2c84b'; g.fillRect(200, 110, 34, 34)
  }
  return tex(c, false)
}

function stoneTex() { // warm grey stone with fine speckle and soft veins
  seed = 21
  const [c, g] = cv(512, 512)
  g.fillStyle = '#b9b3ab'; g.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 7000; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '60,55,50' : '255,255,250'},${rnd() * 0.25})`; g.fillRect(rnd() * 512, rnd() * 512, 1.5, 1.5) }
  g.strokeStyle = 'rgba(90,85,80,0.18)'; g.lineWidth = 2
  for (let i = 0; i < 6; i++) { g.beginPath(); let x = rnd() * 512, y = 0; g.moveTo(x, y); while (y < 512) { x += (rnd() - 0.5) * 60; y += 40; g.lineTo(x, y) } g.stroke() }
  return tex(c)
}
function mossTex() {
  seed = 33
  const [c, g] = cv(256, 256)
  g.fillStyle = '#3e5a32'; g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 2600; i++) { const r = 2 + rnd() * 6; g.fillStyle = `hsl(${85 + rnd() * 30},${35 + rnd() * 20}%,${18 + rnd() * 22}%)`; g.beginPath(); g.arc(rnd() * 256, rnd() * 256, r, 0, 7); g.fill() }
  return tex(c)
}
function pingTex() {
  const [c, g] = cv(512, 296)
  g.fillStyle = '#23465a'; g.fillRect(0, 0, 512, 296); g.strokeStyle = '#f2f2f2'; g.lineWidth = 6
  g.strokeRect(4, 4, 504, 288); g.lineWidth = 3; g.beginPath(); g.moveTo(0, 148); g.lineTo(512, 148); g.stroke()
  return tex(c, false)
}
function doodleTex() {
  const [c, g] = cv(256, 160)
  g.lineCap = 'round'; g.lineWidth = 3
  g.strokeStyle = 'rgba(61,123,255,0.9)'; g.beginPath(); g.moveTo(20, 120); g.lineTo(60, 70); g.lineTo(95, 95); g.lineTo(140, 40); g.stroke()
  g.strokeStyle = 'rgba(217,83,79,0.9)'; g.strokeRect(160, 40, 70, 46)
  g.fillStyle = 'rgba(242,200,75,0.9)'; g.fillRect(170, 100, 26, 26); g.fillStyle = 'rgba(159,211,199,0.9)'; g.fillRect(204, 100, 26, 26)
  g.fillStyle = 'rgba(40,40,46,0.85)'; for (let i = 0; i < 3; i++) g.fillRect(20, 20 + i * 9, 90 - i * 20, 3)
  return tex(c, false)
}

/** Shared material table. theme.floor / theme.wall override (old defaults count as unset). */
export function makeMaterials(theme = {}) {
  const floorC = theme.floor && !OLD_FLOOR.has(theme.floor) ? theme.floor : '#6f6460'
  const wallC = theme.wall && !OLD_WALL.has(theme.wall) ? theme.wall : '#46434a'
  const C = once(() => concrete(floorC)), conc = lazy('conc|' + floorC, true, true, () => C()[0].image), concBump = lazy('concB|' + floorC, true, false, () => C()[1].image)
  const std = (o) => new THREE.MeshStandardMaterial(o)
  const woodT = lazy('wood|' + '#8a5f43' + '60,35,20', true, true, () => wood('#8a5f43', '60,35,20').image), woodLight = lazy('wood|' + '#b99a7c' + '90,60,40', true, true, () => wood('#b99a7c', '90,60,40').image)
  const mats = {
    vc: std({ vertexColors: true, roughness: 0.5, metalness: 0.15, side: THREE.DoubleSide }), // merged plain-colour parts (PLAN 10.10 perf)
    floor: std({ map: conc, bumpMap: concBump, bumpScale: 0.6, roughness: 0.86, metalness: 0 }),
    slab: std({ color: '#1e1d24', roughness: 0.9 }),
    wall: std({ color: wallC, roughness: 0.92 }),
    wallCap: std({ color: '#2a272d', roughness: 0.7 }),
    baseboard: std({ color: '#1a191e', roughness: 0.6 }),
    gray: std({ color: '#8a8f99', roughness: 0.7 }),
    door: std({ map: lazy('wood|' + '#3b2a22' + '20,12,8', true, true, () => wood('#3b2a22', '20,12,8').image), roughness: 0.55 }),
    // ponytail: no transmission (an extra full scene pass, too slow under SwiftShader); clear-coated transparent glass still reflects the env
    glass: new THREE.MeshPhysicalMaterial({ color: '#cfe0ff', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.2, depthWrite: false, side: THREE.DoubleSide }),
    frame: std({ color: '#17181d', roughness: 0.42, metalness: 0.65 }),
    metal: std({ color: '#9aa0ab', roughness: 0.3, metalness: 0.9 }),
    chrome: std({ color: '#dfe3ea', roughness: 0.12, metalness: 1 }),
    wood: std({ map: woodT, roughness: 0.58 }),
    woodLight: std({ map: woodLight, roughness: 0.5 }),
    deskTop: std({ color: '#a99d90', roughness: 0.45, metalness: 0.02 }),
    pedestal: std({ color: '#2a2b31', roughness: 0.55, metalness: 0.2 }),
    plasticBlack: std({ color: '#141519', roughness: 0.38, metalness: 0.05 }),
    plasticWhite: std({ color: '#e9eaee', roughness: 0.35 }),
    keycap: std({ color: '#2b2d35', roughness: 0.5 }),
    keycapHit: std({ color: '#5a7dd6', roughness: 0.4, emissive: '#3060ff', emissiveIntensity: 0.6 }),
    chairFabric: std({ color: '#26272d', roughness: 0.95 }), // plain → merges with the rest of the chair (1 draw per chair)
    chairMesh: std({ color: '#1b1c21', roughness: 0.8 }),
    sofa: std({ map: lazy('fab|' + '#3f6b46', true, true, () => fabric('#3f6b46').image), roughness: 0.95 }),
    sofaDark: std({ map: lazy('fab|' + '#355b3b', true, true, () => fabric('#355b3b').image), roughness: 0.95 }),
    pillowA: std({ map: lazy('fab|' + '#d9a441', true, true, () => fabric('#d9a441').image), roughness: 0.95 }),
    pillowB: std({ map: lazy('fab|' + '#e8e2d0', true, true, () => fabric('#e8e2d0').image), roughness: 0.95 }),
    rug: std({ map: lazy('fab|' + '#4b4250', true, true, () => fabric('#4b4250').image), roughness: 1 }),
    carpet: std({ map: lazy('fab|' + '#2c2a31', true, true, () => fabric('#2c2a31').image), roughness: 1 }),
    partition: std({ map: lazy('fab|' + '#7d776f', true, true, () => fabric('#7d776f').image), roughness: 0.95 }),
    ceramic: std({ color: '#ecebe7', roughness: 0.32 }),
    potGray: std({ color: '#8d9096', roughness: 0.6 }),
    soil: std({ color: '#2b1f18', roughness: 1 }),
    leaf: std({ color: '#3f7a4a', roughness: 0.55, side: THREE.DoubleSide }),
    leafDark: std({ color: '#2b5c35', roughness: 0.55, side: THREE.DoubleSide }),
    paper: std({ color: '#f2efe8', roughness: 0.8 }),
    book: std({ color: '#ffffff', roughness: 0.7 }), // per-instance colours
    shade: std({ color: '#f3dfb5', roughness: 0.7, emissive: '#ffcf8a', emissiveIntensity: 0.9, side: THREE.DoubleSide }),
    bulb: new THREE.MeshBasicMaterial({ color: '#fff3d6' }),
    city: new THREE.MeshBasicMaterial({ map: lazy('city', false, true, () => cityTexture().image), toneMapped: false }),
    whiteboard: std({ map: lazy('board|' + 'wb', false, true, () => boardTexture('wb').image), roughness: 0.25 }),
    cork: std({ map: lazy('board|' + 'pin', false, true, () => boardTexture('pin').image), roughness: 0.9 }),
    coffeeLiquid: std({ color: '#3b2216', roughness: 0.2 }),
  }
  // PLAN 10.10 premium palette: oak, stone, matte black metal, felt, moss, one restrained neon
  Object.assign(mats, {
    oak: std({ map: lazy('wood|' + '#b08a62' + '95,62,35', true, true, () => wood('#b08a62', '95,62,35').image), roughness: 0.5 }),
    stone: std({ map: lazy('stone', true, true, () => stoneTex().image), roughness: 0.35, metalness: 0 }),
    matteBlack: std({ color: '#1a1b1f', roughness: 0.62, metalness: 0.45 }),
    felt: std({ map: lazy('fab|' + '#6e6359', true, true, () => fabric('#6e6359').image), roughness: 1 }),
    feltDark: std({ map: lazy('fab|' + '#3d3a40', true, true, () => fabric('#3d3a40').image), roughness: 1 }),
    feltSage: std({ map: lazy('fab|' + '#6f7d68', true, true, () => fabric('#6f7d68').image), roughness: 1 }),
    leather: std({ color: '#5a3f2e', roughness: 0.45 }),
    tableGreen: std({ color: '#2f5a4a', roughness: 0.6 }),
    tableBlue: std({ map: lazy('ping', false, true, () => pingTex().image), roughness: 0.5 }),
    moss: std({ map: lazy('moss', true, true, () => mossTex().image), bumpMap: lazy('moss', true, true, () => mossTex().image), bumpScale: 2, roughness: 1 }),
    neon: new THREE.MeshBasicMaterial({ color: '#8fb4ff', toneMapped: false }),
    acrylic: new THREE.MeshPhysicalMaterial({ color: '#f2f4f8', roughness: 0.35, transparent: true, opacity: 0.55, clearcoat: 0.6 }),
    glassDoodle: new THREE.MeshBasicMaterial({ map: lazy('doodle', false, true, () => doodleTex().image), transparent: true, depthWrite: false }),
  })
  // PLAN 10.18 premium plain colours (plain ⇒ merge into the one vertex-coloured mesh per item)
  Object.assign(mats, {
    walnut: std({ color: '#4a3326', roughness: 0.5 }),
    walnutLight: std({ color: '#7a5a42', roughness: 0.5 }),
    inox: std({ color: '#c3c7cd', roughness: 0.28, metalness: 0.85 }),
    brass: std({ color: '#b08d57', roughness: 0.32, metalness: 0.9 }),
    quartz: std({ color: '#e8e5df', roughness: 0.28 }),
    satinWhite: std({ color: '#efede9', roughness: 0.4 }),
    gloss: std({ color: '#0b0c0f', roughness: 0.12, metalness: 0.3 }),
    clothGreen: std({ color: '#1e5a47', roughness: 0.95 }),
    clothWine: std({ color: '#5a1f2b', roughness: 0.95 }),
    rattan: std({ color: '#b98d5a', roughness: 0.8 }),
    cushion: std({ color: '#e6dfd3', roughness: 0.95 }),
    leafMon: std({ color: '#2d6a3c', roughness: 0.5, side: THREE.DoubleSide }),
    leafFig: std({ color: '#3a7a3e', roughness: 0.45, side: THREE.DoubleSide }),
    leafSnake: std({ color: '#2c4f33', roughness: 0.5, side: THREE.DoubleSide }),
    leafEdge: std({ color: '#b9b25e', roughness: 0.5, side: THREE.DoubleSide }),
    ball: std({ color: '#ffffff', roughness: 0.12 }), // per-instance colours (billiard balls)
    ringGlow: std({ color: '#f4e6cf', roughness: 0.4, emissive: '#ffc98a', emissiveIntensity: 2 }), // driven by lightLevel in tickLights
    bottle: new THREE.MeshPhysicalMaterial({ color: '#8cc8ff', roughness: 0.1, transparent: true, opacity: 0.55, clearcoat: 1 }),
  })
  for (const m of [...SCREEN_MODES, 'web']) mats['screen_' + m] = new THREE.MeshBasicMaterial({ map: screenAtlas(m), toneMapped: false, color: m === 'off' ? '#555' : '#ffffff' })
  return mats
}

/** Glass by quality tier (PLAN 10.9): tier 3 on a real GPU → physical transmission with light roughness; lower tiers or
 *  window.O3D_GLASS === 0 (headless captures) → the cheap transparent clear-coat glass. Call every frame; changes only on switch. */
let glassTier = -1
export function tickGlass(mats) {
  const q = window.O3D?.stats?.().quality ?? 0, want = q >= 3 && window.O3D_GLASS !== 0 ? 1 : 0, g = mats.glass
  if (want === glassTier || !g) return
  glassTier = want
  if (want) Object.assign(g, { transmission: 0.95, thickness: 0.03, ior: 1.45, roughness: 0.1, opacity: 1, transparent: true })
  else Object.assign(g, { transmission: 0, roughness: 0.04, opacity: 0.16, transparent: true })
  g.needsUpdate = true
}
if (typeof window !== 'undefined') window.__dsScreen = { screenMaterial, screenFrameOffset, SCREEN_MODES } // used by dev/out/screens.js

// ---------- fast rounded box (cold start): same output as three's RoundedBoxGeometry, but the per-vertex normalize/angleTo work
// depends only on the segment count, so it is done once per count; each size is then plain arithmetic. ----------
const RB_TPL = new Map()
function rbTemplate(seg) {
  let t = RB_TPL.get(seg)
  if (t) return t
  const T = seg * 2 + 1, base = new THREE.BoxGeometry(1, 1, 1, T, T, T), g = base.toNonIndexed(), P = g.attributes.position.array, n = P.length / 3
  const sgn = new Float32Array(n * 3), nor = new Float32Array(n * 3), ua = new Float32Array(n), up = new Uint8Array(n), va = new Float32Array(n), vp = new Uint8Array(n), half = 0.5 / T
  const v = new THREE.Vector3(), q = new THREE.Vector3(), face = new THREE.Vector3(), faceTris = P.length / 6
  const arc = (uvAxis, projAxis) => { q.copy(v); q[projAxis] = 0; q.normalize(); return [1.0 - q.angleTo(face) / (Math.PI / 4), Math.sign(q[uvAxis]) === 1 ? 1 : 0] }
  const SPEC = [[[1, 0, 0], 'z', 'y', 'y', 'z'], [[-1, 0, 0], 'z', 'y', 'y', 'z'], [[0, 1, 0], 'x', 'z', 'z', 'x'], [[0, -1, 0], 'x', 'z', 'z', 'x'], [[0, 0, 1], 'x', 'y', 'y', 'x'], [[0, 0, -1], 'x', 'y', 'y', 'x']]
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]
    sgn[i * 3] = Math.sign(x); sgn[i * 3 + 1] = Math.sign(y); sgn[i * 3 + 2] = Math.sign(z)
    v.set(x - Math.sign(x) * half, y - Math.sign(y) * half, z - Math.sign(z) * half).normalize()
    nor[i * 3] = v.x; nor[i * 3 + 1] = v.y; nor[i * 3 + 2] = v.z
    const s = SPEC[Math.floor(i * 3 / faceTris)]; face.set(...s[0])
    ;[ua[i], up[i]] = arc(s[1], s[2]); [va[i], vp[i]] = arc(s[3], s[4])
  }
  t = { n, sgn, nor, ua, up, va, vp, faceTris, groups: base.groups.map((g2) => ({ ...g2 })) }
  base.dispose(); g.dispose()
  RB_TPL.set(seg, t)
  return t
}
/** Rounded box like RoundedBoxGeometry(w, h, d, seg, r) (non-indexed, same positions, normals and UVs). */
export function roundedBox(w, h, d, seg = 2, r = 0.1) {
  r = Math.min(w / 2, h / 2, d / 2, r)
  const t = rbTemplate(seg), n = t.n, pos = new Float32Array(n * 3), nrm = new Float32Array(t.nor), uv = new Float32Array(n * 2)
  const bx = w / 2 - r, by = h / 2 - r, bz = d / 2 - r, tot = 2 * Math.PI * r / 4
  const U = (ratio, positive, side) => { const c = Math.max(side - 2 * r, 0), a = 0.5 * tot / (tot + c); return positive ? ratio * a : c / (tot + c) + a + a * (1.0 - ratio) }
  // per face: [u side, u flipped, v side, v flipped] (as in RoundedBoxGeometry)
  const F = [[d, false, h, true], [d, true, h, true], [w, true, d, false], [w, true, d, true], [w, true, h, true], [w, false, h, true]]
  for (let i = 0; i < n; i++) {
    const i3 = i * 3
    pos[i3] = bx * t.sgn[i3] + t.nor[i3] * r; pos[i3 + 1] = by * t.sgn[i3 + 1] + t.nor[i3 + 1] * r; pos[i3 + 2] = bz * t.sgn[i3 + 2] + t.nor[i3 + 2] * r
    const f = F[Math.floor(i3 / t.faceTris)], u = U(t.ua[i], t.up[i], f[0]), vv = U(t.va[i], t.vp[i], f[2])
    uv[i * 2] = f[1] ? 1.0 - u : u; uv[i * 2 + 1] = f[3] ? 1.0 - vv : vv
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  for (const gr of t.groups) g.addGroup(gr.start, gr.count, gr.materialIndex)
  g.type = 'RoundedBoxGeometry'; g.parameters = { width: w, height: h, depth: d, segments: seg, radius: r }
  return g
}
