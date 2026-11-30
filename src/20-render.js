// Chủ sở hữu: Design-Agent.
// Hợp đồng cung cấp: poly(pts, fill, stroke), box(x, y, w, d, h, color, z0?), label(x, y, text, color),
// drawBubble(sx, sy, text, kind, img?, id?) — sx,sy = world px của đáy bong bóng (hx,hy từ drawMascot); img = ảnh bong bóng 10.16.

function poly(pts, fill, stroke) {
  g.beginPath()
  for (let i = 0; i < pts.length; i++) i ? g.lineTo(pts[i][0], pts[i][1]) : g.moveTo(pts[i][0], pts[i][1])
  g.closePath()
  g.fillStyle = fill; g.fill()
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.lineJoin = 'round'; g.stroke() }
}

/** Iso box on tiles (x..x+w, y..y+d) from z0 to z0+h px: front, side, top + soft outline + top-edge highlight. */
function box(x, y, w, d, h, color, z0 = 0) {
  const z1 = z0 + h
  const [ax, ay] = iso(x, y + d, z0), [bx, by] = iso(x + w, y + d, z0), [cx, cy] = iso(x + w, y, z0)
  const [tax, tay] = iso(x, y + d, z1), [tbx, tby] = iso(x + w, y + d, z1), [tcx, tcy] = iso(x + w, y, z1), [tdx, tdy] = iso(x, y, z1)
  g.lineJoin = 'round'
  g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(tbx, tby); g.lineTo(tax, tay); g.closePath()
  g.fillStyle = shade(color, 0.8); g.fill()
  g.beginPath(); g.moveTo(bx, by); g.lineTo(cx, cy); g.lineTo(tcx, tcy); g.lineTo(tbx, tby); g.closePath()
  g.fillStyle = shade(color, 0.64); g.fill()
  g.beginPath(); g.moveTo(tax, tay); g.lineTo(tbx, tby); g.lineTo(tcx, tcy); g.lineTo(tdx, tdy); g.closePath()
  g.fillStyle = shade(color, 1.06); g.fill()
  // outline of the silhouette
  g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(cx, cy); g.lineTo(tcx, tcy); g.lineTo(tdx, tdy); g.lineTo(tax, tay); g.closePath()
  g.moveTo(tbx, tby); g.lineTo(bx, by)
  g.strokeStyle = '#2d243366'; g.lineWidth = 1; g.stroke()
  g.beginPath(); g.moveTo(tax, tay); g.lineTo(tbx, tby); g.lineTo(tcx, tcy)
  g.strokeStyle = '#ffffff70'; g.lineWidth = 1.2; g.stroke()
}

const ds_labelCache = new Map() // text → { t: fitted text, w }
/** Name pill under a character; dy = extra px downward (Feature stacks overlapping labels). */
function label(x, y, text, color, dy = 0) {
  const [sx, sy0] = iso(x, y), sy = sy0 + dy
  g.font = '600 11.5px system-ui'; g.textAlign = 'left'; g.textBaseline = 'middle'
  let L = ds_labelCache.get(text)
  if (!L) {
    let t = String(text)
    const max = 150
    if (g.measureText(t).width > max) { while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); t += '…' }
    L = { t, w: g.measureText(t).width + 26 }
    if (ds_labelCache.size > 300) ds_labelCache.clear()
    ds_labelCache.set(text, L)
  }
  const x0 = sx - L.w / 2, y0 = sy + 5
  g.fillStyle = '#00000030'; g.beginPath(); g.roundRect(x0, y0 + 1.5, L.w, 19, 9.5); g.fill()
  g.fillStyle = '#1f1a26e6'; g.beginPath(); g.roundRect(x0, y0, L.w, 19, 9.5); g.fill()
  g.strokeStyle = '#ffffff22'; g.lineWidth = 1; g.stroke()
  g.fillStyle = color; g.beginPath(); g.arc(x0 + 10, y0 + 9.5, 4, 0, Math.PI * 2); g.fill()
  g.fillStyle = '#fff'; g.fillText(L.t, x0 + 18, y0 + 10)
}

const ds_bubState = new Map() // id → { cur, prev, t } for image crossfades
const ds_bubPlaced = [] // screen-space rects of bubbles drawn this frame (pushed apart like labels)
let ds_bubFrame = -1
/** Light level 0 day … 1 night (Animation's O3D.lightLevel(), else theme.light, missing = night). */
function ds_lightLevel() {
  const v = window.O3D?.lightLevel?.()
  if (Number.isFinite(v)) return v
  return office?.config?.theme?.light === 'day' ? 0 : 1
}
/**
 * Speech bubble with a tail pointing down to (sx, sy). kind 'alert' → red outline + gentle pulse.
 * img (HTMLImageElement, optional, PLAN 10.16): picture bubble ≈ 64 px long side in SCREEN px (independent of zoom),
 * radius 12, thin border, background by light level, aspect kept, 200 ms crossfade when the image changes (needs id).
 * Overlapping bubbles in the same frame are nudged upward.
 */
function drawBubble(sx, sy, text, kind, img, id) {
  const alert = kind === 'alert', now = performance.now()
  if (now - ds_bubFrame > 4) ds_bubPlaced.length = 0
  ds_bubFrame = now
  const m = g.getTransform(), k0 = Math.hypot(m.a, m.b) / (window.devicePixelRatio || 1) || 1 // world → css px
  let st = null
  if (img && id != null) {
    st = ds_bubState.get(id)
    if (!st) ds_bubState.set(id, st = { cur: img, prev: null, t: -1e9 })
    else if (st.cur !== img) { st.prev = st.cur; st.cur = img; st.t = now }
    if (ds_bubState.size > 400) ds_bubState.clear()
  }
  const ready = (im) => im && im.complete && im.naturalWidth
  const pic = ready(img) ? img : null
  // size in css px
  let w, h, r
  if (pic) {
    const L = 64, ar = pic.naturalWidth / pic.naturalHeight, iw = ar >= 1 ? L : L * ar, ih = ar >= 1 ? L / ar : L
    w = iw + 10; h = ih + 10; r = 12
  } else { w = 34.5; h = 29; r = 11.5 } // emoji: +15 %
  const s = pic ? 1 / k0 : 1 // picture bubbles stay a fixed screen size; emoji ones keep scaling with the scene
  const pulse = alert ? 1 + Math.sin(now / 160) * 0.06 : 1
  // push apart (screen space)
  const scr = [m.a * sx + m.c * sy + m.e, m.b * sx + m.d * sy + m.f], dpr = window.devicePixelRatio || 1
  const ws = w * (pic ? 1 : k0), hs = (h + 7) * (pic ? 1 : k0)
  let lift = 0
  for (let n = 0; n < 6; n++) {
    const x0 = scr[0] / dpr - ws / 2, y0 = scr[1] / dpr - hs - lift
    const hit = ds_bubPlaced.find((q) => x0 < q[0] + q[2] && q[0] < x0 + ws && y0 < q[1] + q[3] && q[1] < y0 + hs)
    if (!hit) { ds_bubPlaced.push([x0, y0, ws, hs]); break }
    lift += y0 + hs + 2 - hit[1] // move so our bottom sits just above the one we hit
    if (lift > hs * 2.2 || n === 5) { lift = Math.min(lift, hs * 2.2); ds_bubPlaced.push([x0, scr[1] / dpr - hs - lift, ws, hs]); break } // stay near the head
  }
  g.save(); g.translate(sx, sy - lift / k0); g.scale(s * pulse, s * pulse)
  const y0 = -h - 7
  const path = () => {
    g.beginPath(); g.moveTo(-w / 2 + r, y0); g.arcTo(w / 2, y0, w / 2, y0 + h, r); g.arcTo(w / 2, y0 + h, -w / 2, y0 + h, r)
    g.lineTo(4, y0 + h); g.quadraticCurveTo(2, y0 + h + 4, -1, y0 + h + 7); g.quadraticCurveTo(-1, y0 + h + 3, -4, y0 + h)
    g.arcTo(-w / 2, y0 + h, -w / 2, y0, r); g.arcTo(-w / 2, y0, w / 2, y0, r); g.closePath()
  }
  const night = pic && ds_lightLevel() >= 0.5
  g.translate(0, 2); path(); g.fillStyle = '#00000030'; g.fill(); g.translate(0, -2)
  path(); g.fillStyle = alert ? '#fff0ef' : night ? 'rgba(22,24,32,0.88)' : '#ffffff'; g.fill()
  g.strokeStyle = alert ? '#e5484d' : night ? '#ffffff38' : '#2d243355'; g.lineWidth = alert ? 2 : 1.1; g.lineJoin = 'round'; g.stroke()
  if (pic) {
    const fit = (im, a) => {
      if (!ready(im) || a <= 0) return
      const ar = im.naturalWidth / im.naturalHeight, bw = w - 10, bh = h - 10, iw = ar >= bw / bh ? bw : bh * ar, ih = ar >= bw / bh ? bw / ar : bh
      g.save(); g.globalAlpha *= a; g.beginPath(); g.roundRect(-bw / 2, y0 + 5, bw, bh, 8); g.clip()
      g.drawImage(im, -iw / 2, y0 + 5 + (bh - ih) / 2, iw, ih); g.restore()
    }
    const a = st ? Math.min(1, (now - st.t) / 200) : 1
    if (st && a < 1) fit(st.prev, 1 - a)
    fit(pic, a)
  } else {
    g.font = '17px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#222'
    g.fillText(text, 0, y0 + h / 2 + 1)
  }
  g.restore()
}

/** Compact marker under a character when its label is hidden: coloured dot with a light ring + soft shadow. */
function labelDot(x, y, color) {
  const [sx, sy] = iso(x, y)
  g.fillStyle = '#00000040'; g.beginPath(); g.ellipse(sx, sy + 7.5, 6, 3, 0, 0, Math.PI * 2); g.fill()
  g.fillStyle = '#1f1a26e6'; g.beginPath(); g.arc(sx, sy + 6, 5.2, 0, Math.PI * 2); g.fill()
  g.fillStyle = color; g.beginPath(); g.arc(sx, sy + 6, 3.4, 0, Math.PI * 2); g.fill()
  g.strokeStyle = '#ffffff55'; g.lineWidth = 1; g.beginPath(); g.arc(sx, sy + 6, 5.2, 0, Math.PI * 2); g.stroke()
}
