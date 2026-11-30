// Chủ sở hữu: Design-Agent.
// Hợp đồng cung cấp: PALETTE, colorOf(id), shade(hex, f), mix(a, b, k), icon(name).

/** Warm, readable on Orca's dark and light backgrounds; hue order, used for shirts/accents. */
const PALETTE = ['#ef6f5e', '#f59e42', '#f2c84b', '#9bcf53', '#4fbf8f', '#3fb6c4',
  '#4a90e2', '#7a7ff0', '#a874e0', '#e46aa8', '#c98a5a', '#6f8a9a']

function ds_hash(s) { // FNV-1a 32 bit
  s = String(s)
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  return h >>> 0
}
function ds_hsl(h, s, l) { // -> '#rrggbb'
  s /= 100; l /= 100
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l)
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))))
  return '#' + ((1 << 24) | (f(0) << 16) | (f(8) << 8) | f(4)).toString(16).slice(1)
}

const ds_colorCache = new Map()
/** Members get golden-angle hues by their order (6 neighbours always clearly apart); others by hash. */
function colorOf(id) {
  id = String(id)
  const idx = office?.config?.members?.indexOf(id) ?? -1, key = idx + '|' + id
  let c = ds_colorCache.get(key)
  if (!c) {
    const h = ds_hash(id)
    const hue = idx >= 0 ? (18 + idx * 137.508) % 360 : ((h % 997) * 137.508) % 360
    // yellow/green hues look washed out at the same lightness: pull them down a little
    const l = hue > 40 && hue < 160 ? 48 : 58
    c = ds_hsl(hue, 68, l)
    if (ds_colorCache.size > 500) ds_colorCache.clear()
    ds_colorCache.set(key, c)
  }
  return c
}

// ---------- colour math (string results cached: called every frame) ----------
const ds_rgbCache = new Map()
function ds_rgb(c) {
  let v = ds_rgbCache.get(c)
  if (v) return v
  const s = String(c).trim()
  if (s[0] === '#') {
    const x = s.length === 4 ? s.slice(1).split('').map((ch) => ch + ch).join('') : s.slice(1, 7)
    const n = parseInt(x, 16)
    v = [n >> 16, (n >> 8) & 255, n & 255]
  } else if (s.startsWith('hsl')) {
    const m = s.match(/[\d.]+/g).map(Number)
    v = ds_rgb(ds_hsl(m[0], m[1], m[2]))
  } else {
    const m = s.match(/[\d.]+/g)
    v = m ? m.slice(0, 3).map(Number) : [128, 128, 128]
  }
  if (ds_rgbCache.size > 800) ds_rgbCache.clear()
  ds_rgbCache.set(c, v)
  return v
}
const ds_hex = (r, g2, b) => '#' + ((1 << 24) | (Math.max(0, Math.min(255, Math.round(r))) << 16) |
  (Math.max(0, Math.min(255, Math.round(g2))) << 8) | Math.max(0, Math.min(255, Math.round(b)))).toString(16).slice(1)

const ds_mixCache = new Map()
/** Multiplies the colour by f (f < 1 darker, f > 1 lighter). Accepts #hex, rgb(), hsl(). */
function shade(hex, f) {
  const key = hex + '*' + f
  let v = ds_mixCache.get(key)
  if (!v) {
    const [r, g2, b] = ds_rgb(hex)
    v = f <= 1 ? ds_hex(r * f, g2 * f, b * f)
      : ds_hex(r + (255 - r) * (f - 1), g2 + (255 - g2) * (f - 1), b + (255 - b) * (f - 1))
    if (ds_mixCache.size > 2000) ds_mixCache.clear()
    ds_mixCache.set(key, v)
  }
  return v
}
/** Linear blend a → b by k (0..1). */
function mix(a, b, k) {
  const key = a + '>' + b + '@' + k
  let v = ds_mixCache.get(key)
  if (!v) {
    const p = ds_rgb(a), q = ds_rgb(b)
    v = ds_hex(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k)
    if (ds_mixCache.size > 2000) ds_mixCache.clear()
    ds_mixCache.set(key, v)
  }
  return v
}

// ---------- icons: 24×24 stroke paths, rendered 18 px in currentColor ----------
const ds_ICONS = {
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.2 14.8c1.8.8 2.9 2.5 3.3 5.2"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.3-1-1.6-1-2.7 0-1 .8-1.6 1.8-1.6H17a4 4 0 0 0 4-4C21 6.5 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="14.5" cy="7" r="1.2"/>',
  layout: '<rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M3 9.5h18M9.5 9.5V21"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
  rotate: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/>',
  room: '<path d="M3 20V8.5L12 3l9 5.5V20"/><path d="M3 20h18M9.5 20v-6h5v6"/>',
  merge: '<path d="M6 3v4.5c0 2.2 1.3 3.5 3.5 4.5L12 13l2.5-1c2.2-1 3.5-2.3 3.5-4.5V3"/><path d="M12 13v8M9 18l3 3 3-3"/>',
  split: '<path d="M12 3v8"/><path d="M12 11c0 2.5-1.5 4-4 5l-2 1v4M12 11c0 2.5 1.5 4 4 5l2 1v4"/><path d="M9 6l3-3 3 3"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="9.5" r="1.8"/><path d="M21 16l-5.5-5.5L5 20"/>',
  'zoom-in': '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.8-4.8M10.5 7.5v6M7.5 10.5h6"/>',
  'zoom-out': '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.8-4.8M7.5 10.5h6"/>',
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><rect x="8.5" y="8.5" width="7" height="7" rx="1.2"/>',
  filter: '<path d="M3.5 5h17l-6.5 7.5V19l-4 1.5v-8z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
  auto: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17" /><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M4.5 12.5l5 5 10-11"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  move: '<path d="M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5"/>',
  smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.5c1.8 2 5.2 2 7 0"/><path d="M9 9.5v.5M15 9.5v.5"/>',
  door: '<path d="M5 21V4.5L14 3v18M14 5h5v16M3 21h18"/><path d="M11 12.5v.5"/>',
  logout: '<path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14"/><path d="M10 8l-4 4 4 4M6 12h10"/>',
}
/** Inline SVG string (18 px, stroke currentColor). Unknown name → empty string. */
function icon(name) {
  const p = ds_ICONS[name]
  return p ? `<svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>` : ''
}

// ---------- collapsible bars (user request): chevron per bar, H toggles both; state in memory, saved via Feature's ft_saveUi if present ----------
const ds_bars = { top: false, bottom: false, touched: false }
const ds_chevSvg = '<svg class="ico" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>'
const ds_reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
/** Collapse/expand one bar in place: children animate max-width (inline start value → class value), then leave the flow. */
function ds_setBar(el, collapsed) {
  if (!el || el.classList.contains('ds-c') === collapsed) return
  const kids = [...el.children], dur = ds_reduced() ? 0 : 220
  clearTimeout(el._dsT)
  if (collapsed) {
    kids.forEach((k) => { k.style.maxWidth = k.offsetWidth + 'px' })
    void el.offsetWidth
    el.classList.add('ds-c')
    el._dsT = setTimeout(() => { el.classList.add('ds-cdone'); kids.forEach((k) => { k.style.maxWidth = '' }) }, dur)
  } else {
    el.classList.remove('ds-cdone'); void el.offsetWidth
    kids.forEach((k) => { k.style.maxWidth = (k.scrollWidth + 26) + 'px' })
    el.classList.remove('ds-c')
    el._dsT = setTimeout(() => kids.forEach((k) => { k.style.maxWidth = '' }), dur)
  }
  const b = el.querySelector(':scope > .ds-chev')
  if (b) { b.setAttribute('aria-expanded', String(!collapsed)); b.title = (collapsed ? 'Mở rộng thanh' : 'Thu gọn thanh') + ' (H)' }
}
function ds_applyBars(save) {
  ds_setBar(document.getElementById('bar'), ds_bars.top)
  ds_setBar(document.getElementById('ft-view'), ds_bars.bottom)
  if (save && typeof ft_saveUi === 'function') ft_saveUi({ topCollapsed: ds_bars.top, bottomCollapsed: ds_bars.bottom }) // REQ Feature: persist to config.ui
}
function ds_toggleBar(which) { ds_bars.touched = true; ds_bars[which] = !ds_bars[which]; ds_applyBars(true) }
function ds_addChev(el, which) {
  if (!el || el.querySelector(':scope > .ds-chev')) return
  const b = document.createElement('button'); b.className = 'btn btn-icon ds-chev'; b.innerHTML = ds_chevSvg
  b.addEventListener('click', () => ds_toggleBar(which)); el.append(b)
  if (ds_bars[which]) ds_setBar(el, true)
  b.setAttribute('aria-expanded', String(!ds_bars[which])); b.title = (ds_bars[which] ? 'Mở rộng thanh' : 'Thu gọn thanh') + ' (H)'
}
function ds_initBars() {
  const top = document.getElementById('bar'), bot = document.getElementById('ft-view')
  ds_addChev(top, 'top')
  // the bottom bar is filled by Feature after boot (and may be rebuilt): keep our chevron as its last child
  if (bot) { const fix = () => { if (bot.children.length && !bot.querySelector(':scope > .ds-chev')) ds_addChev(bot, 'bottom') }; fix(); new MutationObserver(fix).observe(bot, { childList: true }) }
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || !/^[hH]$/.test(e.key)) return
    const t = e.target; if (/^(INPUT|SELECT|TEXTAREA)$/.test(t?.tagName) || t?.isContentEditable) return
    const any = !ds_bars.top || !ds_bars.bottom
    ds_bars.touched = true; ds_bars.top = ds_bars.bottom = any; ds_applyBars(true); e.preventDefault()
  })
  // document config.ui (optional) wins until the user toggles in this session
  const sync = setInterval(() => {
    const ui = typeof office !== 'undefined' ? office?.config?.ui : null
    if (ds_bars.touched) return clearInterval(sync)
    if (ui && (!!ui.topCollapsed !== ds_bars.top || !!ui.bottomCollapsed !== ds_bars.bottom)) { ds_bars.top = !!ui.topCollapsed; ds_bars.bottom = !!ui.bottomCollapsed; ds_applyBars(false) }
  }, 500)
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ds_initBars); else setTimeout(ds_initBars, 0)
