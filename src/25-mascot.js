// Chủ sở hữu: Design-Agent.
// Hợp đồng cung cấp: PERSONALITIES, personalityOf(agent), mascotTraits(agent, override),
// drawMascot(x, y, agent, pose, t, opt) → { sx, sy, hx, hy, r, hand:{x,y} }.
// Toạ độ nội bộ: px tại scale 1, gốc = giữa hai bàn chân, y âm là lên trên. Mặt nhìn 3/4 về phía người xem,
// `face` lật ngang. Tay 'R' = tay ở phía +x nội bộ (bên phải màn hình khi face=1).
// pose.squash > 0 = bẹp (rộng ra, thấp xuống); pose.bob > 0 = xuống (như bản cũ), âm = bật lên.
// Ngồi (act sit|lean|feetUp|spin): nhân vật TỰ VẼ ghế xoay dưới mình (xoay theo pose.chairRot, ngả theo act lean).

/** ≥ 17 tính cách. eyes/brows/mouth = khuôn mặt gốc; accent = dấu hiệu nhận dạng luôn hiện;
 *  amp = độ phóng đại biểu cảm; intensity 0..1 cho Animation (≥ 0.6 mới được đập bàn/ném giấy). */
const PERSONALITIES = [
  { id: 'cheerful', vi: 'Vui vẻ', eyes: 'sparkle', brows: 'raised', mouth: 'smile', blush: true, idleExpr: 'happy', accent: 'freckles', amp: 1.1, intensity: 0.5, tint: '#ffb347' },
  { id: 'grumpy', vi: 'Cáu kỉnh', eyes: 'narrow', brows: 'angry', mouth: 'frown', blush: false, idleExpr: 'angry', accent: 'crease', amp: 1.1, intensity: 0.85, tint: '#e0533d' },
  { id: 'stoic', vi: 'Lầm lì', eyes: 'dot', brows: 'thick', mouth: 'line', blush: false, idleExpr: 'neutral', accent: 'scar', amp: 0.6, intensity: 0.1, tint: '#7d8794' },
  { id: 'witty', vi: 'Hóm hỉnh', eyes: 'round', brows: 'quirk', mouth: 'cat', blush: false, idleExpr: 'smug', accent: 'ahoge', amp: 1, intensity: 0.45, tint: '#4fbf8f' },
  { id: 'cheeky', vi: 'Cợt nhả', eyes: 'wink', brows: 'raised', mouth: 'tongue', blush: true, idleExpr: 'happy', accent: 'bandaid', amp: 1.15, intensity: 0.65, tint: '#f59e42' },
  { id: 'sad', vi: 'Buồn bã', eyes: 'droopy', brows: 'worried', mouth: 'wobble', blush: false, idleExpr: 'sad', accent: 'tearmole', amp: 1, intensity: 0.2, tint: '#6aa0e0' },
  { id: 'lethargic', vi: 'Thiếu sức sống', eyes: 'halflid', brows: 'flat', mouth: 'flat', blush: false, idleExpr: 'tired', accent: 'eyebags', amp: 0.7, intensity: 0.15, tint: '#9aa29a' },
  { id: 'scheming', vi: 'Mưu mô', eyes: 'sly', brows: 'sly', mouth: 'grin', blush: false, idleExpr: 'scheme', accent: 'shadow', amp: 1.1, intensity: 0.6, tint: '#a874e0' },
  { id: 'anxious', vi: 'Lo âu', eyes: 'wide', brows: 'worried', mouth: 'wavy', blush: false, idleExpr: 'neutral', accent: 'sweat', amp: 1.1, intensity: 0.35, tint: '#7fb3c8' },
  { id: 'smug', vi: 'Tự mãn', eyes: 'side', brows: 'raised', mouth: 'smirk', blush: true, idleExpr: 'smug', accent: 'mole', amp: 1, intensity: 0.55, tint: '#e46aa8' },
  { id: 'chaotic', vi: 'Hỗn loạn', eyes: 'swirl', brows: 'mixed', mouth: 'grin', blush: true, idleExpr: 'laugh', accent: 'scribble', amp: 1.35, intensity: 1, tint: '#ef6f5e' },
  { id: 'diligent', vi: 'Chăm chỉ', eyes: 'round', brows: 'determined', mouth: 'small', blush: false, idleExpr: 'focus', accent: 'headband', amp: 0.9, intensity: 0.4, tint: '#4a90e2' },
  { id: 'dramatic', vi: 'Làm quá', eyes: 'sparkle', brows: 'arched', mouth: 'o', blush: true, idleExpr: 'proud', accent: 'lashes', amp: 1.45, intensity: 0.9, tint: '#c95fd6' },
  { id: 'sleepy', vi: 'Buồn ngủ', eyes: 'closed', brows: 'flat', mouth: 'o', blush: true, idleExpr: 'tired', accent: 'nightcap', amp: 0.8, intensity: 0.1, tint: '#8b9be8' },
  { id: 'zen', vi: 'Bình thản', eyes: 'calm', brows: 'soft', mouth: 'gentle', blush: true, idleExpr: 'neutral', accent: 'sprout', amp: 0.6, intensity: 0.05, tint: '#7cc47a' },
  { id: 'nerdy', vi: 'Mọt sách', eyes: 'round', brows: 'raised', mouth: 'buck', blush: false, idleExpr: 'focus', accent: 'bigglasses', amp: 1, intensity: 0.3, tint: '#3fb6c4' },
  { id: 'hyper', vi: 'Tăng động', eyes: 'star', brows: 'raised', mouth: 'open', blush: true, idleExpr: 'laugh', accent: 'zap', amp: 1.3, intensity: 0.95, tint: '#f2c84b' },
]
const ds_PBY = new Map(PERSONALITIES.map((p) => [p.id, p]))

/** config.mascot[id].personality nếu hợp lệ, ngược lại băm id (ổn định). */
function personalityOf(agent) {
  const want = office?.config?.mascot?.[agent?.id]?.personality
  if (want && ds_PBY.has(want)) return want
  return PERSONALITIES[(ds_hash(agent?.id ?? '') >>> 5) % PERSONALITIES.length].id
}

/** 10 loài GỐC (vòng 2, PLAN 9.2) — chỉ lấy tinh thần biểu cảm của bộ mẫu, không vẽ lại nhân vật có bản quyền.
 *  parts.ears: 'flop'|'up'|'round'|null, parts.tail: 'curl'|'flat'|'thin'|'round'|null. head = [rx, ry];
 *  muzzle = [rx, ry, y] (mõm sáng màu); eyes/mouth = khuôn mặt gốc của loài; alt = biến thể màu (skin lẻ). */
const SPECIES = {
  // PLAN 10.14: default mascot — original cute box robot, coloured by colorOf (pal filled per agent in mascotTraits)
  robot: { vi: 'Robot', robot: true, parts: { ears: null, tail: null }, head: [19, 17], eyes: 'dot', mouth: 'small',
    palette: { fur: '#7aa2ff', shade: '#5b82d9', belly: '#9ab8ff', paw: '#5b82d9', nose: null, inner: null } },
  dog: { vi: 'Chó lười', real: true, parts: { ears: 'flop', tail: 'curl' }, head: [18, 15.5], muzzle: [7.6, 5.6, 6], eyes: 'dot', mouth: 'cat',
    palette: { fur: '#efd49a', shade: '#d4b06c', belly: '#f8e7c4', muzzle: '#f8e7c4', nose: '#3a2a22', inner: '#d9b36d', paw: '#f8e7c4' } },
  frog: { vi: 'Ếch', parts: { ears: null, tail: null }, head: [19.5, 13.5], eyes: 'frog', mouth: 'small', eyeX: 8.4, eyeY: -10.5,
    palette: { fur: '#93cc78', shade: '#71a85c', belly: '#ddf0bd', nose: null, inner: null, paw: '#addc93' } },
  chihuahua: { vi: 'Chihuahua', real: true, parts: { ears: 'up', tail: 'thin' }, head: [17, 15], muzzle: [6.4, 4.8, 6.6], eyes: 'bulgeDiv', mouth: 'chiSmile', eyeY: -2,
    palette: { fur: '#5a3322', shade: '#3e2217', belly: '#7a4a33', muzzle: '#7d4c35', nose: '#160d0a', inner: '#a5705a', paw: '#7d4c35' } },
  pig: { vi: 'Heo ngầu', real: true, parts: { ears: 'flop', tail: 'curl' }, head: [17.5, 15], snout: true, shades: true, eyes: 'round', mouth: 'smirk', fuzz: '#fff1d6aa',
    palette: { fur: '#f3cdb6', shade: '#e0a68d', belly: '#f8dcca', muzzle: '#f09ca2', nose: null, inner: '#e88d9c', paw: '#f0b7a4' } },
  mochi: { vi: 'Bánh mochi', parts: { ears: null, tail: null }, head: [19, 16.5], eyes: 'dot', mouth: 'small', blush: true,
    palette: { fur: '#fcf8f0', shade: '#e8dfcf', belly: '#fcf8f0', nose: null, inner: null, paw: '#fcf8f0' } },
  beaver: { vi: 'Hải ly', parts: { ears: 'round', tail: 'flat' }, head: [17, 15], muzzle: [8, 6, 6.2], eyes: 'sly', mouth: 'teeth',
    palette: { fur: '#c98551', shade: '#a6693e', belly: '#f1d1a8', muzzle: '#f1d1a8', nose: '#5a3422', inner: '#8f5a35', paw: '#8f5a35' } },
  bear: { vi: 'Gấu', parts: { ears: 'round', tail: 'round' }, head: [17.5, 15.5], muzzle: [7, 5.2, 6.5], eyes: 'dot', mouth: 'cat',
    palette: { fur: '#bb8a5e', shade: '#9a6c45', belly: '#ead2b2', muzzle: '#eedcc4', nose: '#3d2a20', inner: '#ead2b2', paw: '#ead2b2' },
    alt: { fur: '#f4ebde', shade: '#ddcdb6', belly: '#fffaf2', muzzle: '#fffaf2', nose: '#3d2a20', inner: '#f4c9c0', paw: '#fffaf2' } },
  screamcat: { vi: 'Mèo hét', real: true, parts: { ears: 'up', tail: 'thin' }, head: [17.5, 15], eyes: 'arc', mouth: 'scream', mark: 'patch', whiskers: true,
    palette: { fur: '#f7f5f0', shade: '#d8d2c8', belly: '#ffffff', nose: '#e98f9a', inner: '#f2aab3', paw: '#ffffff', patch: '#1e1a1a' } },
  smugcat: { vi: 'Mèo cam', real: true, parts: { ears: 'up', tail: 'thin' }, head: [20, 15.4], round: 2.2, muzzle: [7.8, 5.2, 6.6], eyes: 'smuglid', mouth: 'smirk', mark: 'stripes', cheeks: true, whiskers: true,
    palette: { fur: '#e89a4e', shade: '#c4762f', belly: '#f8dcb6', muzzle: '#f6d2a4', nose: '#d98a86', inner: '#f2b48c', paw: '#f6d2a4', patch: '#b3621f' } },
  blob: { vi: 'Bánh bao xám', parts: { ears: null, tail: null }, head: [19, 16.5], eyes: 'droopy', mouth: 'wobble', mark: 'tuft', tears: true,
    palette: { fur: '#a9b7a2', shade: '#8b9b85', belly: '#c5d1be', nose: null, inner: null, paw: '#bac6b3' } },
}
const ds_SPECIES_OF = { lethargic: 'dog', zen: 'dog', sleepy: 'dog', sad: 'blob', anxious: 'chihuahua', dramatic: 'chihuahua',
  smug: 'pig', cheeky: 'pig', scheming: 'beaver', cheerful: 'mochi', hyper: 'mochi', diligent: 'bear', nerdy: 'bear',
  chaotic: 'screamcat', grumpy: 'screamcat', witty: 'smugcat', stoic: 'frog' }

/** config.mascot[id].species → config.defaultSpecies → 'robot' (PLAN 10.14; animals are optional avatars). */
function speciesOf(agent) {
  const want = office?.config?.mascot?.[agent?.id]?.species
  if (want && SPECIES[want]) return want
  const def = office?.config?.defaultSpecies
  return def && SPECIES[def] ? def : 'robot'
}

const ds_TOPS = ['#ef6f5e', '#f59e42', '#4fbf8f', '#4a90e2', '#a874e0', '#e46aa8']
const ds_ACCS = ['none', 'glasses', 'headphones', 'cap', 'scarf']
const ds_traitCache = new Map()

/** Ngoại hình xác định theo id + agentType; override = config.mascot[id] (species/personality/top/acc/skin/hair). */
function mascotTraits(agent, override) {
  const id = String(agent?.id ?? ''), type = agent?.agentType ?? ''
  const hit = ds_traitCache.get(id), ov = override ?? {}
  const pers = ds_PBY.has(ov.personality) ? ov.personality : personalityOf(agent)
  const dsp = office?.config?.defaultSpecies, sp = SPECIES[ov.species] ? ov.species : SPECIES[dsp] ? dsp : 'robot'
  if (hit && hit.ov === override && hit.type === type && hit.pers === pers && hit.sp === sp) return hit.v
  const h = ds_hash(id + '#m')
  const pick = (k, n, sh) => Number.isInteger(ov[k]) ? ((ov[k] % n) + n) % n : (h >>> sh) % n
  const skin = pick('skin', 4, 4), hair = pick('hair', 5, 0)
  const acc = ds_ACCS.includes(ov.acc) ? ov.acc : ds_ACCS[(h >>> 12) % 9] ?? 'none' // ~55 % không phụ kiện
  const top = Number.isInteger(ov.top) ? ((ov.top % 6) + 6) % 6 : null
  const S = SPECIES[sp]
  let pal = S.alt && skin % 2 ? S.alt : S.palette
  if (S.robot) { const c = top === null ? colorOf(id) : ds_TOPS[top]; pal = { ...pal, fur: c, shade: shade(c, 0.8), belly: shade(c, 1.12), paw: shade(c, 0.78) } }
  const v = {
    hair, top: top ?? 0, acc, skin, personality: pers, species: sp, type,
    colors: { top: top === null ? colorOf(id) : ds_TOPS[top], skin: pal.fur, hair: pal.shade, fur: pal.fur }, pal,
  }
  if (ds_traitCache.size > 300) ds_traitCache.clear()
  ds_traitCache.set(id, { ov: override, type, pers, sp, v })
  return v
}

// ---------- expression table: null field = keep the personality's own feature ----------
const ds_EXPR = {
  neutral: {},
  happy: { mouth: 'smile', blush: true },
  laugh: { eyes: 'arc', mouth: 'open', brows: 'raised', blush: true },
  angry: { eyes: 'narrow', brows: 'angry', mouth: 'frown', extra: 'vein' },
  rage: { eyes: 'tight', brows: 'angry', mouth: 'shout', extra: 'vein', tint: 'rage' },
  sad: { eyes: 'droopy', brows: 'worried', mouth: 'frown' },
  cry: { eyes: 'cry', brows: 'worried', mouth: 'wail' },
  tired: { eyes: 'halflid', brows: 'flat', mouth: 'flat', extra: 'eyebags' },
  sleep: { eyes: 'closed', brows: 'flat', mouth: 'o', extra: 'snot' },
  smug: { eyes: 'side', brows: 'raised', mouth: 'smirk', blush: true },
  scheme: { eyes: 'sly', brows: 'sly', mouth: 'grin', extra: 'shadow' },
  shock: { eyes: 'bulge', brows: 'raised', mouth: 'O', extra: 'lines' },
  focus: { eyes: 'focus', brows: 'determined', mouth: 'small' },
  proud: { eyes: 'arc', brows: 'raised', mouth: 'smile', blush: true, extra: 'sparkle' },
}

const ds_SCALE = 1.3 // mascot size vs furniture (PLAN 9.7)
let ds_baking = false // true while a head sprite is baked: animated face bits are skipped there and drawn live
let ds_g = null // drawing context: the main canvas, or an offscreen one while baking sprites
const ds_OL = '#4a3428', ds_LW = 1.8, ds_TAU = Math.PI * 2
const ds_M = new Float64Array(6), ds_U = new Float64Array(6) // lower body / upper body matrices (local → world)
const ds_gradCache = new Map()

function ds_mSet(m, a, b, c, d, e, f) { m[0] = a; m[1] = b; m[2] = c; m[3] = d; m[4] = e; m[5] = f }
function ds_mMul(m, a, b, c, d, e, f) { // m = m · n
  const [A, B, C, D, E, F] = m
  m[0] = A * a + C * b; m[1] = B * a + D * b; m[2] = A * c + C * d; m[3] = B * c + D * d
  m[4] = A * e + C * f + E; m[5] = B * e + D * f + F
}
const ds_mx = (m, x, y) => m[0] * x + m[2] * y + m[4]
const ds_my = (m, x, y) => m[1] * x + m[3] * y + m[5]

/** Radial "flat + one soft shade" fill, in local coords (cache: valid under any transform). */
function ds_soft(color, cx, cy, r, k = 0.8) {
  const key = color + cx + ',' + cy + ',' + r + ',' + k
  let gr = ds_gradCache.get(key)
  if (!gr) {
    gr = ds_g.createRadialGradient(cx - r * 0.25, cy - r * 0.3, r * 0.15, cx, cy, r * 1.05)
    gr.addColorStop(0, shade(color, 1.06)); gr.addColorStop(0.55, color); gr.addColorStop(1, shade(color, k))
    if (ds_gradCache.size > 400) ds_gradCache.clear()
    ds_gradCache.set(key, gr)
  }
  return gr
}
function ds_fillStroke(fill, lw = ds_LW) {
  ds_g.fillStyle = fill; ds_g.fill()
  ds_g.lineWidth = lw * 0.55; ds_g.strokeStyle = '#2a1d1680'; ds_g.stroke()
}
function ds_ell(x, y, rx, ry, fill, lw) { ds_g.beginPath(); ds_g.ellipse(x, y, rx, ry, 0, 0, ds_TAU); lw === 0 ? (ds_g.fillStyle = fill, ds_g.fill()) : ds_fillStroke(fill, lw) }
function ds_line(x1, y1, x2, y2, color, lw) { ds_g.beginPath(); ds_g.moveTo(x1, y1); ds_g.lineTo(x2, y2); ds_g.strokeStyle = color; ds_g.lineWidth = lw; ds_g.stroke() }
function ds_curve(x1, y1, cx, cy, x2, y2, color, lw) { ds_g.beginPath(); ds_g.moveTo(x1, y1); ds_g.quadraticCurveTo(cx, cy, x2, y2); ds_g.strokeStyle = color; ds_g.lineWidth = lw; ds_g.stroke() }

// ---------- 2.5D volumes (PLAN 9.10B): light from upper-left (warm), cool rim light from the screens on the facing side ----------
const ds_TURN = 0.42 // 3/4 yaw of the canonical SE view
/** Point on the head surface at longitude phi (0 = face centre): screen x and horizontal foreshortening. */
function ds_turn(phi, rx) { const a = phi + ds_TURN; return [Math.sin(a) * rx * 0.9, Math.max(0.28, Math.cos(a))] }
/** Rounded-box (superellipse) path, the vinyl-toy silhouette. */
function ds_blob(cx, cy, rx, ry, n = 2.5) {
  ds_g.beginPath()
  for (let i = 0; i < 36; i++) {
    const a = i / 36 * ds_TAU, c = Math.cos(a), s = Math.sin(a)
    const x = cx + Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * rx, y = cy + Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * ry
    i ? ds_g.lineTo(x, y) : ds_g.moveTo(x, y)
  }
  ds_g.closePath()
}
/** Spherical shading: bright top-left, mid body, dark lower-right edge (cached; local coords). */
function ds_sph(color, cx, cy, r) {
  const key = 'S' + color + cx + ',' + cy + ',' + r
  let gr = ds_gradCache.get(key)
  if (!gr) {
    gr = ds_g.createRadialGradient(cx - r * 0.38, cy - r * 0.45, r * 0.05, cx - r * 0.1, cy - r * 0.1, r * 1.25)
    gr.addColorStop(0, shade(color, 1.3)); gr.addColorStop(0.3, shade(color, 1.08)); gr.addColorStop(0.68, color); gr.addColorStop(1, shade(color, 0.6))
    if (ds_gradCache.size > 600) ds_gradCache.clear()
    ds_gradCache.set(key, gr)
  }
  return gr
}
/** Fill the current path as a lit volume + cool rim on the +x side + 1 px darker edge. */
function ds_vol(color, cx, cy, rx, ry, rim = 1) {
  ds_g.fillStyle = ds_sph(color, cx, cy, Math.max(rx, ry)); ds_g.fill()
  if (rim) {
    ds_g.save(); ds_g.clip()
    const key = 'R' + cx + ',' + rx
    let gr = ds_gradCache.get(key)
    if (!gr) { gr = ds_g.createLinearGradient(cx + rx, 0, cx + rx * 0.45, 0); gr.addColorStop(0, 'rgba(120,175,255,0.55)'); gr.addColorStop(1, 'rgba(120,175,255,0)'); ds_gradCache.set(key, gr) }
    ds_g.globalAlpha *= rim; ds_g.fillStyle = gr; ds_g.fillRect(cx - rx - 2, cy - ry - 2, rx * 2 + 4, ry * 2 + 4); ds_g.globalAlpha /= rim
    ds_g.restore()
  }
  ds_g.lineWidth = 0.9; ds_g.strokeStyle = shade(color, 0.5); ds_g.stroke()
}
function ds_ao(x, y, rx, ry, a = 0.35) { // soft ambient-occlusion blot
  ds_g.save(); ds_g.translate(x, y); ds_g.scale(rx, ry)
  let gr = ds_gradCache.get('AO')
  if (!gr) { gr = ds_g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); ds_gradCache.set('AO', gr) }
  ds_g.fillStyle = gr; ds_g.globalAlpha *= a
  ds_g.beginPath(); ds_g.arc(0, 0, 1, 0, ds_TAU); ds_g.fill(); ds_g.restore()
}
/** Two-bone arm (shoulder → elbow → paw) by IK; the elbow bends outward/down. flat = paw pressed on a surface. */
const ds_armSeg = [0, 0]
function ds_elbow(x0, y0, x1, y1, a = 8.6, b = 8.6) {
  const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || 0.001
  if (d >= a + b - 0.01) { ds_armSeg[0] = x0 + dx * a / (a + b); ds_armSeg[1] = y0 + dy * a / (a + b); return ds_armSeg }
  const al = Math.acos(Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)))), base = Math.atan2(dy, dx)
  const e1x = x0 + Math.cos(base + al) * a, e1y = y0 + Math.sin(base + al) * a, e2x = x0 + Math.cos(base - al) * a, e2y = y0 + Math.sin(base - al) * a
  const out = (ex, ey) => Math.abs(ex) * 1 + ey * 0.6 // prefer outward, then lower
  const one = out(e1x, e1y) >= out(e2x, e2y)
  ds_armSeg[0] = one ? e1x : e2x; ds_armSeg[1] = one ? e1y : e2y
  return ds_armSeg
}
function ds_arm(x0, y0, x1, y1, fur, paw, bend, flat) {
  const [ex, ey] = ds_elbow(x0, y0, x1, y1)
  ds_g.beginPath(); ds_g.moveTo(x0, y0); ds_g.lineTo(ex, ey); ds_g.lineTo(x1, y1)
  ds_g.lineJoin = 'round'; ds_g.lineCap = 'round'
  ds_g.strokeStyle = shade(fur, 0.55); ds_g.lineWidth = 6.4; ds_g.stroke()
  ds_g.strokeStyle = fur; ds_g.lineWidth = 5; ds_g.stroke()
  ds_g.save(); ds_g.translate(-0.7, -0.9); ds_g.strokeStyle = shade(fur, 1.22); ds_g.lineWidth = 1.5; ds_g.stroke(); ds_g.restore()
  ds_paw(x1, y1, paw, flat, Math.atan2(y1 - ey, x1 - ex))
}
function ds_paw(x, y, paw, flat, ang) {
  ds_g.save(); ds_g.translate(x, y); if (flat) ds_g.rotate(ang)
  ds_g.beginPath(); ds_g.ellipse(flat ? 0.8 : 0, 0, flat ? 4 : 3.4, flat ? 2.5 : 3.2, 0, 0, ds_TAU); ds_vol(paw, 0, 0, 3.6, 3, 0.4)
  if (flat) for (const k of [-1, 0, 1]) ds_line(2.6, k * 1.1, 4.4, k * 1.2, shade(paw, 0.6), 0.6)
  ds_g.restore()
}
/** Paws (+ forearms) recorded by drawMascot for hands resting on a desk drawn AFTER the sitter (desk facing −1). */
const ds_handRec = new Map()
function ds_drawHandsOver(id, t) {
  const r = ds_handRec.get(id)
  if (!r || r.t !== t) return
  ds_g = g; g.save(); g.globalAlpha *= r.alpha
  for (const h of r.h) {
    g.beginPath(); g.moveTo(h[0], h[1]); g.lineTo(h[2], h[3]); g.lineCap = 'round'
    g.strokeStyle = shade(r.fur, 0.55); g.lineWidth = 6.4 * r.s; g.stroke(); g.strokeStyle = r.fur; g.lineWidth = 5 * r.s; g.stroke()
    g.save(); g.translate(h[2], h[3]); g.scale(r.s, r.s); ds_paw(0, 0, r.paw, true, Math.atan2(h[3] - h[1], h[2] - h[0])); g.restore()
  }
  g.restore()
}



// ---------- held props (local coords, at the hand) ----------
function ds_prop(kind, x, y, t, pose) {
  if (kind === 'doc') {
    ds_g.save(); ds_g.translate(x, y); ds_g.rotate(-0.18)
    ds_g.beginPath(); ds_g.roundRect(-6, -8, 12, 15, 1.5); ds_fillStroke('#fbfaf5', 1.2)
    ds_g.fillStyle = '#f0c24b'; ds_g.fillRect(-6, -8, 12, 3)
    for (let i = 0; i < 3; i++) ds_line(-3.5, -2 + i * 2.8, 3.8 - (i === 2) * 3, -2 + i * 2.8, '#9aa3b5', 1)
    ds_g.restore()
  } else if (kind === 'cup') {
    ds_g.beginPath(); ds_g.moveTo(-3.6 + x, -4 + y); ds_g.lineTo(3.6 + x, -4 + y); ds_g.lineTo(3 + x, 4 + y); ds_g.quadraticCurveTo(x, 5.4 + y, -3 + x, 4 + y); ds_g.closePath()
    ds_fillStroke('#f4f1ea', 1.2)
    ds_g.beginPath(); ds_g.arc(4.5 + x, y, 2.4, -1.2, 1.2); ds_g.strokeStyle = ds_OL; ds_g.lineWidth = 1.2; ds_g.stroke()
    ds_ell(x, y - 4, 3.4, 1, '#7a4a2a', 0)
    for (let i = 0; i < 2; i++) {
      const p = ((t / 900 + i * 0.5) % 1)
      ds_g.globalAlpha *= 1 - p
      ds_curve(x - 1 + i * 2, y - 6, x - 3 + i * 2 + Math.sin(t / 200 + i) * 2, y - 9 - p * 5, x + i * 2, y - 12 - p * 6, '#ffffff', 1.2)
      ds_g.globalAlpha /= 1 - p || 1
    }
  } else if (kind === 'ball') {
    ds_ell(x, y - 1, 5, 4.6, '#f2f0e8', 1.3)
    ds_curve(x - 3, y - 2, x - 1, y - 4, x + 2, y - 2, '#b9b4a6', 1); ds_curve(x - 2, y + 1.5, x + 1, y, x + 3, y + 1.8, '#b9b4a6', 1)
  } else if (kind === 'phone') {
    ds_g.save(); ds_g.translate(x, y); ds_g.rotate(-0.15)
    ds_g.beginPath(); ds_g.roundRect(-3.3, -6.5, 6.6, 11, 1.6); ds_fillStroke('#2b2d3a', 1.2)
    ds_g.fillStyle = (t / 400 | 0) % 2 ? '#8fe3ff' : '#7fd1ff'; ds_g.fillRect(-2.3, -5.3, 4.6, 7.6)
    ds_g.restore()
  } else if (kind === 'pen') {
    ds_line(x - 1, y + 5, x + 3, y - 7, ds_OL, 3.2); ds_line(x - 1, y + 5, x + 3, y - 7, '#3a7bd5', 1.8)
    ds_ell(x + 3.1, y - 7.2, 1, 1, '#f2c84b', 0)
  } else if (kind === 'book') {
    // open book held in front, a page flips right → left with pose.page
    const pg = pose?.page ?? ((t / 1600) % 1)
    ds_g.beginPath(); ds_g.moveTo(x, y - 4); ds_g.quadraticCurveTo(x - 6, y - 7, x - 12, y - 5); ds_g.lineTo(x - 12, y + 5); ds_g.quadraticCurveTo(x - 6, y + 3, x, y + 6)
    ds_g.quadraticCurveTo(x + 6, y + 3, x + 12, y + 5); ds_g.lineTo(x + 12, y - 5); ds_g.quadraticCurveTo(x + 6, y - 7, x, y - 4); ds_g.closePath()
    ds_fillStroke('#fdfbf3', 1.3)
    ds_line(x, y - 4, x, y + 6, '#c9bfa8', 1)
    for (let i = 0; i < 3; i++) { ds_line(x - 9.5, y - 2 + i * 2.4, x - 2.5, y - 1.5 + i * 2.4, '#b3b8c6', 0.9); ds_line(x + 2.5, y - 1.5 + i * 2.4, x + 9.5, y - 2 + i * 2.4, '#b3b8c6', 0.9) }
    const k = Math.cos(pg * Math.PI) // 1 = right side, -1 = left side
    ds_g.beginPath(); ds_g.moveTo(x, y - 4); ds_g.quadraticCurveTo(x + 6 * k, y - 8 - (1 - Math.abs(k)) * 4, x + 12 * k, y - 5 - (1 - Math.abs(k)) * 3)
    ds_g.lineTo(x + 12 * k, y + 5 - (1 - Math.abs(k)) * 3); ds_g.quadraticCurveTo(x + 6 * k, y + 3, x, y + 6); ds_g.closePath()
    ds_fillStroke(Math.abs(k) < 0.35 ? '#eee7d4' : '#fffdf6', 1.1)
    // cover
    ds_curve(x - 12.5, y + 5.5, x - 6, y + 4.2, x, y + 7, '#c0504d', 2); ds_curve(x, y + 7, x + 6, y + 4.2, x + 12.5, y + 5.5, '#c0504d', 2)
  } else if (kind === 'notebook') {
    ds_g.save(); ds_g.translate(x, y); ds_g.rotate(0.12)
    ds_g.beginPath(); ds_g.roundRect(-7, -5, 14, 10, 1.5); ds_fillStroke('#fffdf4', 1.2)
    ds_g.fillStyle = '#4fbf8f'; ds_g.fillRect(-7, -5, 2.4, 10)
    for (let i = 0; i < 3; i++) ds_line(-3, -2 + i * 2.6, 5.5, -2 + i * 2.6, '#a9b6c9', 0.9)
    ds_g.restore()
  } else if (kind === 'mouse') {
    ds_ell(x, y + 1, 3.2, 2.2, '#e9ecf2', 1.2)
  }
}

// ---------- face ----------
function ds_lid(x, y, level, slant, side, skin) {
  // covers the eye above a line; slant > 0 lowers the inner corner (angry), < 0 raises it (sad)
  const inner = -side // inner corner is toward the face centre
  const yi = y + level + slant, yo = y + level - slant * 0.3
  const xi = x + inner * 4.6, xo = x - inner * 4.6
  ds_g.beginPath(); ds_g.moveTo(xo, y - 7); ds_g.lineTo(xi, y - 7); ds_g.lineTo(xi, yi); ds_g.lineTo(xo, yo); ds_g.closePath()
  ds_g.fillStyle = skin; ds_g.fill()
  ds_line(xi, yi, xo, yo, ds_OL, 1.6)
}
function ds_eye(x, y, style, side, P, t, lx, ly, skin) {
  const ink = ds_OL
  switch (style) {
    case 'dot': ds_ell(x + lx * 0.6, y + ly * 0.6, 2, 2.2, ink, 0); ds_ell(x + lx * 0.6 - 0.6, y + ly * 0.6 - 0.8, 0.65, 0.65, '#fff', 0); return
    case 'arc': ds_curve(x - 3.4, y + 1.2, x, y - 3.6, x + 3.4, y + 1.2, ink, 1.9); return
    case 'closed': ds_curve(x - 3.2, y - 0.4, x, y + 2.8, x + 3.2, y - 0.4, ink, 1.8); return
    case 'calm': ds_curve(x - 3.4, y + 0.6, x, y + 2.2, x + 3.4, y + 0.6, ink, 1.6); ds_line(x - 3.4, y + 0.6, x - 4.4, y - 0.2, ink, 1.2); return
    case 'tight': case 'cry': {
      const d = side // '>' on left eye, '<' on right eye
      ds_g.beginPath(); ds_g.moveTo(x - 2.6 * d, y - 2.6); ds_g.lineTo(x + 2.4 * d, y); ds_g.lineTo(x - 2.6 * d, y + 2.6)
      ds_g.strokeStyle = ink; ds_g.lineWidth = 1.9; ds_g.stroke()
      if (style === 'cry') {
        const w = 1.3 + Math.sin(t / 120 + side) * 0.3
        ds_g.beginPath(); ds_g.moveTo(x - 2, y + 2.5); ds_g.quadraticCurveTo(x - 3 * side, y + 9, x - 1.5 * side, y + 14)
        ds_g.lineTo(x + 1.5 * side + w, y + 14); ds_g.quadraticCurveTo(x, y + 9, x + 2, y + 2.5); ds_g.closePath()
        ds_g.fillStyle = '#8fd0ffcc'; ds_g.fill()
      }
      return
    }
    case 'wink':
      if (side > 0) { ds_curve(x - 3.4, y + 1.2, x, y - 3.4, x + 3.4, y + 1.2, ink, 1.9); return }
      break
    case 'swirl':
      if (side > 0) {
        if (ds_baking) return
        ds_g.beginPath()
        for (let a = 0; a < 11; a += 0.5) { const r = 0.4 + a * 0.38, an = a + t / 300; ds_g.lineTo(x + Math.cos(an) * r, y + Math.sin(an) * r * 1.1) }
        ds_g.strokeStyle = ink; ds_g.lineWidth = 1.3; ds_g.stroke(); return
      }
      ds_ell(x + lx, y + ly, 4.2, 4.6, '#fff', 1.4); ds_ell(x + lx * 1.4, y + ly * 1.4, 1.2, 1.2, ink, 0); return
    case 'bulge': { // big glossy bulging eye (shock / chihuahua)
      ds_ell(x, y, 5, 5.4, '#fffdf8', 1.5)
      ds_ell(x + lx * 0.8, y + ly * 0.8 + 0.4, 3.6, 3.9, ink, 0)
      ds_ell(x + lx * 0.8 - 1.3, y + ly * 0.8 - 1, 1.5, 1.5, '#fff', 0); ds_ell(x + lx * 0.8 + 1.4, y + ly * 0.8 + 1.6, 0.7, 0.7, '#fff', 0)
      return
    }
    case 'bulgeDiv': { // chihuahua: huge wet bulging eyes, white rim, pupils looking slightly apart
      ds_g.beginPath(); ds_g.ellipse(x, y, 5.6, 5.8, 0, 0, ds_TAU); ds_g.fillStyle = ds_sph('#f4ede4', x, y, 5.8); ds_g.fill(); ds_g.strokeStyle = '#2a1610'; ds_g.lineWidth = 1; ds_g.stroke()
      const px = x + side * 0.9 + lx * 0.6, py = y + 0.2 + ly * 0.6
      ds_g.beginPath(); ds_g.ellipse(px, py, 4.3, 4.5, 0, 0, ds_TAU); ds_g.fillStyle = ds_sph('#2b1a12', px, py, 4.5); ds_g.fill()
      ds_ell(px - 1.5, py - 1.7, 1.8, 1.5, '#ffffff', 0); ds_ell(px + 1.6, py + 1.8, 0.8, 0.7, '#ffffffcc', 0)
      ds_curve(x - 4.8, y + 3.6, x, y + 6.4, x + 4.8, y + 3.6, '#2a161066', 0.8)
      return
    }
    case 'squinty': { // scream cat: eyes squeezed half shut, a little lopsided
      const lvl = side < 0 ? 0.9 : -0.3
      ds_ell(x + lx * 0.5, y + 0.6, 3, 2.6, '#3a3a3a', 0); ds_ell(x + lx * 0.5 - 0.8, y, 0.7, 0.6, '#ffffffaa', 0)
      ds_lid(x, y, lvl, 0.6, side, skin); ds_curve(x - 3.2, y + 2.6, x, y + 3.6, x + 3.2, y + 2.6, '#00000055', 0.8)
      return
    }
    case 'smuglid': { // smug cat: heavy half lids looking down, lower lids pushed up
      ds_ell(x + lx * 0.6, y + 1.2, 3.1, 3, ink, 0); ds_ell(x + lx * 0.6 - 0.9, y + 1.6, 0.7, 0.6, '#ffffffcc', 0)
      ds_lid(x, y, 0.5, -0.5, side, skin); ds_curve(x - 3.4, y + 3.4, x, y + 2.4, x + 3.4, y + 3.4, ink, 1.1)
      return
    }
    case 'squint': ds_curve(x - 3.2, y + 0.4, x, y - 1.8, x + 3.2, y + 0.4, ink, 1.8); ds_line(x + side * 3.2, y + 0.4, x + side * 4.2, y - 0.6, ink, 1.2); return
    case 'frog': // heavy-lidded round eye inside the dome
      ds_ell(x, y, 4.6, 4.6, '#fffdf8', 1.3); ds_ell(x + lx * 0.7, y + 0.8 + ly * 0.5, 2.3, 2.3, ink, 0); ds_ell(x + lx * 0.7 - 0.7, y + 0.1, 0.8, 0.8, '#fff', 0)
      ds_g.beginPath(); ds_g.arc(x, y, 4.6, Math.PI * 1.02, Math.PI * 1.98); ds_g.lineTo(x + 4.6, y - 0.3); ds_g.quadraticCurveTo(x, y + 0.6, x - 4.6, y - 0.3); ds_g.closePath()
      ds_g.fillStyle = skin; ds_g.fill(); ds_line(x - 4.6, y - 0.3, x + 4.6, y - 0.3, ink, 1.5); return
    case 'wide': case 'blank':
      ds_ell(x, y, 4.2, 4.8, style === 'blank' ? '#fff6d8' : '#fff', 1.4)
      if (style === 'wide') ds_ell(x + lx * 1.2, y + ly * 1.2, 1.5, 1.6, ink, 0)
      return
    case 'star': {
      ds_g.beginPath()
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 2.1 : 5, a = -Math.PI / 2 + i * Math.PI / 5; ds_g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) }
      ds_g.closePath(); ds_fillStroke('#ffd23f', 1.2); ds_ell(x - 1, y - 1.2, 0.8, 0.8, '#fff', 0)
      return
    }
  }
  // glossy chibi eye (round family)
  const big = style === 'sparkle' ? 1.18 : 1
  const ex = x + lx, ey = y + ly, rx = 3.2 * big, ry = 4.3 * big
  ds_ell(ex, ey, rx, ry, ink, 0)
  ds_g.beginPath(); ds_g.ellipse(ex, ey + ry * 0.45, rx * 0.72, ry * 0.38, 0, 0, ds_TAU); ds_g.fillStyle = P.tint; ds_g.globalAlpha *= 0.85; ds_g.fill(); ds_g.globalAlpha /= 0.85
  ds_ell(ex - rx * 0.36, ey - ry * 0.4, 1.35 * big, 1.45 * big, '#fff', 0)
  ds_ell(ex + rx * 0.38, ey + ry * 0.3, 0.7, 0.7, '#fff', 0)
  if (style === 'sparkle' && !ds_baking) { // extra 4-point twinkle
    const s = 1 + Math.sin(t / 250 + side) * 0.25
    ds_g.beginPath(); ds_g.moveTo(ex + 0.9, ey - 3.6 * s); ds_g.lineTo(ex + 1.4, ey - 1.6); ds_g.lineTo(ex + 3.2 * s, ey - 1.1); ds_g.lineTo(ex + 1.4, ey - 0.6); ds_g.lineTo(ex + 0.9, ey + 1.4 * s); ds_g.lineTo(ex + 0.4, ey - 0.6); ds_g.lineTo(ex - 1.4 * s, ey - 1.1); ds_g.lineTo(ex + 0.4, ey - 1.6); ds_g.closePath()
    ds_g.fillStyle = '#fff'; ds_g.fill()
  }
  if (style === 'narrow') ds_lid(x, y, -1.4, 2.6, side, skin)
  else if (style === 'halflid' || style === 'side') ds_lid(x, y, -0.2, 0, side, skin)
  else if (style === 'sly') ds_lid(x, y, -0.8, 1.7, side, skin)
  else if (style === 'droopy') ds_lid(x, y, -2.8, -2.4, side, skin)
  else if (style === 'focus') { ds_lid(x, y, -2.2, 1, side, skin); ds_line(x - 3, y + 3.6, x + 3, y + 3.6, skin, 2.4) }
}

function ds_brow(x, y, style, side, color) {
  const inner = -side
  let a = 0, b = 0, lw = 1.7, curve = 0 // a = inner end dy, b = outer end dy
  switch (style) {
    case 'none': return
    case 'raised': a = -1.2; b = -0.6; curve = -1.6; break
    case 'arched': a = -0.5; b = 0.8; curve = -3; lw = 1.5; break
    case 'angry': a = 2.6; b = -1.4; lw = 2; break
    case 'determined': a = 1.6; b = -0.4; lw = 2.3; break
    case 'worried': a = -2.4; b = 1.2; curve = -0.6; break
    case 'flat': break
    case 'soft': curve = -1; lw = 1.3; break
    case 'thick': a = 0.8; lw = 3.4; break
    case 'quirk': if (side > 0) { a = -2.4; b = -2; curve = -1.8 } break
    case 'sly': side < 0 ? (a = 2.4, b = -1) : (a = -1.6, b = -1.6, curve = -1.2); break
    case 'mixed': side < 0 ? (a = -2.6, b = -1) : (a = 2.4, b = -1.2); break
  }
  const xi = x + inner * 3.2, xo = x - inner * 3.2
  ds_g.lineCap = 'round'
  ds_curve(xo, y + b, (xi + xo) / 2, y + (a + b) / 2 + curve, xi, y + a, color, lw)
}

function ds_mouth(style, x, y, k, t, skin) {
  const ink = ds_OL
  ds_g.save(); ds_g.translate(x, y); ds_g.scale(k, k)
  switch (style) {
    case 'smile': ds_curve(-3.4, -0.6, 0, 3.2, 3.4, -0.6, ink, 1.6); break
    case 'gentle': ds_curve(-2.4, 0, 0, 1.8, 2.4, 0, ink, 1.4); break
    case 'small': ds_line(-1.6, 0.4, 1.6, 0.4, ink, 1.5); break
    case 'line': ds_line(-2.8, 0.4, 2.8, 0.4, ink, 1.6); break
    case 'flat': ds_curve(-2.2, 0.8, 0, 0.2, 2.2, 0.8, ink, 1.4); break
    case 'frown': ds_curve(-3.2, 2, 0, -1.4, 3.2, 2, ink, 1.6); break
    case 'wobble': case 'wavy':
      ds_g.beginPath(); ds_g.moveTo(-3.6, 1)
      for (let i = 1; i <= 6; i++) ds_g.lineTo(-3.6 + i * 1.2, 1 + (i % 2 ? -1 : 0.4) * (style === 'wavy' ? 1 : 0.7))
      ds_g.strokeStyle = ink; ds_g.lineWidth = 1.4; ds_g.stroke(); break
    case 'cat': // ω
      ds_g.beginPath(); ds_g.moveTo(-3.6, -0.4); ds_g.quadraticCurveTo(-1.8, 2.8, 0, 0); ds_g.quadraticCurveTo(1.8, 2.8, 3.6, -0.4)
      ds_g.strokeStyle = ink; ds_g.lineWidth = 1.5; ds_g.stroke(); break
    case 'smirk': ds_curve(-2.6, 0.8, 0.6, 1.8, 3.4, -1.4, ink, 1.6); break
    case 'o': ds_ell(0, 1, 1.8, 2.1, '#7a2f3a', 1.3); break
    case 'scream': { // huge pink scream with a big tongue
      ds_g.beginPath(); ds_g.moveTo(-5.4, -1.2); ds_g.quadraticCurveTo(0, -2.6, 5.4, -1.2); ds_g.bezierCurveTo(5.8, 6, 3, 9.6, 0, 9.8); ds_g.bezierCurveTo(-3, 9.6, -5.8, 6, -5.4, -1.2); ds_g.closePath()
      ds_g.fillStyle = '#7d2633'; ds_g.fill(); ds_g.save(); ds_g.clip()
      ds_g.beginPath(); ds_g.ellipse(0.4, 8, 4.2, 4.4, 0, 0, ds_TAU); ds_g.fillStyle = ds_sph('#f27f93', 0, 7, 4.4); ds_g.fill(); ds_line(0.4, 5, 0.5, 9.5, '#c9566a', 0.8)
      ds_g.restore(); ds_g.strokeStyle = '#3a1218'; ds_g.lineWidth = 1; ds_g.stroke()
      ds_g.fillStyle = '#fff'; ds_g.beginPath(); ds_g.moveTo(-4.4, -0.8); ds_g.lineTo(-3.3, 1.6); ds_g.lineTo(-2.4, -1.2); ds_g.fill(); ds_g.beginPath(); ds_g.moveTo(4.4, -0.8); ds_g.lineTo(3.3, 1.6); ds_g.lineTo(2.4, -1.2); ds_g.fill()
      break
    }
    case 'chiSmile': // chihuahua's wrinkly grin
      ds_curve(-4, -0.4, 0, 2.8, 4.2, -0.6, ink, 1.4)
      ds_curve(-4, -0.4, -5.2, -1.2, -5.6, -2.6, ink, 0.9); ds_curve(4.2, -0.6, 5.4, -1.4, 5.8, -2.8, ink, 0.9)
      ds_curve(-2, 2.2, 0, 3.6, 2.2, 2.2, '#00000040', 0.8)
      break
    case 'O': ds_ell(0, 1.8, 3.4, 4, '#7a2f3a', 1.5); ds_ell(0, 3.4, 2, 1.4, '#ef8d9a', 0); break
    case 'open': case 'grin': case 'shout': case 'wail': case 'tongue': case 'buck': {
      const wide = style === 'grin' ? 4.6 : style === 'shout' || style === 'wail' ? 4.2 : 3.8
      const deep = style === 'grin' ? 3.4 : style === 'shout' || style === 'wail' ? 5.4 : 4.2
      ds_g.beginPath()
      if (style === 'wail' || style === 'shout') { // jagged/open downward trapezoid
        ds_g.moveTo(-wide * 0.6, -1); ds_g.lineTo(wide * 0.6, -1); ds_g.quadraticCurveTo(wide * 1.05, deep, 0, deep + 0.6); ds_g.quadraticCurveTo(-wide * 1.05, deep, -wide * 0.6, -1)
      } else { ds_g.moveTo(-wide, -0.8); ds_g.quadraticCurveTo(0, 0.4, wide, -0.8); ds_g.quadraticCurveTo(wide * 0.7, deep, 0, deep); ds_g.quadraticCurveTo(-wide * 0.7, deep, -wide, -0.8) }
      ds_g.closePath(); ds_g.fillStyle = '#7a2f3a'; ds_g.fill()
      ds_g.save(); ds_g.clip()
      if (style === 'grin' || style === 'shout' || style === 'buck') { ds_g.fillStyle = '#fff'; ds_g.fillRect(-wide, -1.2, wide * 2, style === 'grin' ? 1.9 : 1.6) }
      if (style !== 'grin') ds_ell(0, deep - 0.2, wide * 0.55, 1.8, '#ef8d9a', 0)
      ds_g.restore()
      ds_g.strokeStyle = ink; ds_g.lineWidth = 1.5; ds_g.stroke()
      if (style === 'grin') ds_line(-wide + 1, 0.6, wide - 1, 0.6, '#d9cfd2', 0.6)
      if (style === 'buck') { ds_g.beginPath(); ds_g.rect(-1.7, -0.6, 1.6, 2.2); ds_g.rect(0.1, -0.6, 1.6, 2.2); ds_fillStroke('#fff', 0.8) }
      if (style === 'tongue') {
        ds_g.beginPath(); ds_g.moveTo(-0.4, 1.2); ds_g.quadraticCurveTo(-0.6, 6.6, 2, 6.6); ds_g.quadraticCurveTo(4.4, 6.6, 3.6, 1.2); ds_g.closePath()
        ds_fillStroke('#f27a8c', 1.2); ds_line(1.6, 2, 1.7, 4.8, '#c95466', 0.8)
      }
      break
    }
  }
  ds_g.restore()
}

/** Personal mark that stays on every expression (what makes each personality recognisable). */
function ds_accentFace(a, P, t, skin, hairC, lag) {
  switch (a) {
    case 'freckles': for (const s of [-1, 1]) for (let i = 0; i < 3; i++) ds_ell(s * (9 + i * 1.4) + 1, 4.4 + (i % 2) * 1.2, 0.6, 0.6, '#b0734d', 0); break
    case 'crease': ds_line(0.2, -10.2, 0.5, -7.4, shade(skin, 0.7), 1); ds_line(2.4, -10, 2.2, -7.6, shade(skin, 0.7), 1); break
    case 'scar': ds_line(8.6, -1.5, 11.8, 2.4, '#c97a6a', 1.3); ds_line(9.2, 0.9, 10.6, -0.4, '#c97a6a', 1); ds_line(10.2, 2, 11.5, 0.8, '#c97a6a', 1); break
    case 'bandaid':
      ds_g.save(); ds_g.translate(-9, 3.6); ds_g.rotate(-0.5)
      ds_g.beginPath(); ds_g.roundRect(-3.8, -1.5, 7.6, 3, 1.4); ds_fillStroke('#f2c79b', 1); ds_line(-0.8, -1.4, -0.8, 1.4, '#d8a878', 0.7); ds_line(0.8, -1.4, 0.8, 1.4, '#d8a878', 0.7)
      ds_g.restore(); break
    case 'tearmole': ds_ell(8.8, 3.2, 0.75, 0.75, '#4a3340', 0); break
    case 'eyebags': for (const s of [-1, 1]) ds_curve(s * 6.6 - 1.8 + 1.5, 3.6, s * 6.6 + 1.5, 5.4, s * 6.6 + 1.8 + 1.5, 3.6, '#9a7fa8', 1.1); break
    case 'mole': ds_ell(5.6, 8.6, 0.7, 0.7, '#4a3340', 0); break
    case 'sweat': {
      if (ds_baking) break
      const y = -6 + ((t / 1400) % 1) * 4
      ds_g.beginPath(); ds_g.moveTo(14.4, y - 4); ds_g.quadraticCurveTo(17.4, y + 0.5, 14.4, y + 1.6); ds_g.quadraticCurveTo(11.4, y + 0.5, 14.4, y - 4)
      ds_fillStroke('#a9dcff', 1); break
    }
    case 'scribble':
      for (const s of [-1, 1]) { ds_g.beginPath(); for (let a = 0; a < 9; a += 0.6) ds_g.lineTo(s * 10 + 1 + Math.cos(a) * a * 0.22, 4.4 + Math.sin(a) * a * 0.18); ds_g.strokeStyle = '#ff7a8a'; ds_g.lineWidth = 0.9; ds_g.stroke() }
      break
    case 'zap':
      for (const s of [-1, 1]) { ds_g.beginPath(); ds_g.moveTo(s * 9 + 1, 2.4); ds_g.lineTo(s * 10.6 + 1, 4.2); ds_g.lineTo(s * 9.2 + 1, 4.6); ds_g.lineTo(s * 11 + 1, 6.6); ds_g.strokeStyle = '#ff6a3d'; ds_g.lineWidth = 1.2; ds_g.stroke() }
      break
    case 'lashes':
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) ds_line(s * 6.5 + 1.5 + s * 2.6, -3.6 + i * 1.4, s * 6.5 + 1.5 + s * (4.6 + i * 0.3), -5 + i * 1.6, ds_OL, 1.1)
      break
  }
}

const ds_lookV = [0, 0]
function ds_look(pose) {
  let lx = 0, ly = 0
  const look = pose?.look
  if (look === 'screen' || look === 'up') ly = look === 'up' ? -1.8 : -1.1
  else if (look === 'book') ly = 1.4
  else if (look === 'side') lx = 1.4
  else if (look && typeof look === 'object') { const dx = (look.dx - look.dy) * 2, dy = (look.dx + look.dy), n = Math.hypot(dx, dy) || 1; lx = dx / n * 1.4 * (pose.face ?? 1); ly = dy / n * 1.1 }
  ds_lookV[0] = lx; ds_lookV[1] = ly
  return ds_lookV
}
/** Eye style actually drawn for (personality, species, expression); hide = pig shades cover the eyes. */
function ds_eyeStyle(P, tr, exprName, eyesOver) {
  const S = SPECIES[tr.species] ?? SPECIES.mochi, E = ds_EXPR[exprName] ?? ds_EXPR.neutral
  const iconic = P.eyes === 'star' || P.eyes === 'sparkle' || P.eyes === 'swirl' || P.eyes === 'wink'
  let eyes = eyesOver ?? E.eyes ?? (iconic && !S.real ? P.eyes : S.eyes)
  if (exprName === 'happy' && (eyes === 'narrow' || eyes === 'halflid' || eyes === 'frog')) eyes = tr.species === 'frog' ? 'frog' : 'arc'
  if (tr.species === 'frog' && (eyes === 'round' || eyes === 'halflid' || eyes === 'droopy' || eyes === 'narrow')) eyes = 'frog'
  const hide = !!S.shades && !['shock', 'cry', 'rage', 'sleep'].includes(exprName) && !eyesOver
  return hide ? null : eyes
}
/** Animated face bits kept out of the head sprite (twinkle, swirl, sweat drop, snot bubble) — head-local, live, front view only. */
function ds_faceLive(P, tr, exprName, t, pose, eyesOver) {
  const S = SPECIES[tr.species] ?? SPECIES.mochi, E = ds_EXPR[exprName] ?? ds_EXPR.neutral, rx = S.head[0]
  const eyes = ds_eyeStyle(P, tr, exprName, eyesOver), ey = S.eyeY ?? -1.5, [lx, ly] = ds_look(pose)
  for (const side of [-1, 1]) {
    const [px, k] = ds_turn(side * 0.4, rx), x = lx, y = ey + ly
    ds_g.save(); ds_g.translate(px, 0); ds_g.scale(k, 1)
    if (eyes === 'sparkle') {
      const q = 1 + Math.sin(t / 250 + side) * 0.3
      ds_g.beginPath(); ds_g.moveTo(x + 0.9, y - 3.6 * q); ds_g.lineTo(x + 1.4, y - 1.6); ds_g.lineTo(x + 3.2 * q, y - 1.1); ds_g.lineTo(x + 1.4, y - 0.6); ds_g.lineTo(x + 0.9, y + 1.4 * q); ds_g.lineTo(x + 0.4, y - 0.6); ds_g.lineTo(x - 1.4 * q, y - 1.1); ds_g.lineTo(x + 0.4, y - 1.6); ds_g.closePath()
      ds_g.fillStyle = '#fff'; ds_g.fill()
    }
    if (eyes === 'swirl' && side > 0) {
      ds_g.beginPath(); for (let a = 0; a < 11; a += 0.5) { const r = 0.4 + a * 0.38, an = a + t / 300; ds_g.lineTo(Math.cos(an) * r, ey + Math.sin(an) * r * 1.1) }
      ds_g.strokeStyle = ds_OL; ds_g.lineWidth = 1.3; ds_g.stroke()
    }
    ds_g.restore()
  }
  if (P.accent === 'sweat') { ds_g.save(); ds_g.translate(rx * 0.15, 0); ds_g.scale(0.85, 1); ds_accentFace('sweat', P, t, tr.pal.fur, tr.pal.shade, 0); ds_g.restore() }
  if (E.extra === 'snot') { const [mx] = ds_turn(0, rx), my = S.muzzle ? S.muzzle[2] : 5, r = 1.5 + (Math.sin(t / 500) + 1) * 1.4; ds_ell(mx - 2, my + 1, r, r, '#bfe6ff99', 0.8) }
}

/** Head in head-local coords: volume, marks, muzzle, face on the curved surface (front 3/4) or nape (back). Ears drawn separately. */
function ds_drawHead(P, tr, exprName, t, pose, small, avatar, eyesOver, back) {
  const S = SPECIES[tr.species] ?? SPECIES.mochi, pal = tr.pal ?? S.palette, E = ds_EXPR[exprName] ?? ds_EXPR.neutral
  const [rx, ry] = S.head, n = S.round ?? 2.5
  if (tr.species === 'frog') for (const sd of back ? [1, -1] : [-1, 1]) { // eye domes on top
    const [px, k] = ds_turn(sd * 0.4, rx); ds_g.beginPath(); ds_g.ellipse(back ? -px : px, -10.5, 7.2 * Math.max(0.7, k), 7, 0, 0, ds_TAU); ds_vol(pal.fur, back ? -px : px, -11, 7.2, 7, 0.6)
  }
  if (S.mark === 'tuft') { ds_g.beginPath(); ds_g.moveTo(-1.5, -ry + 1); ds_g.bezierCurveTo(-4, -ry - 7, 4, -ry - 9, 3, -ry - 4); ds_g.bezierCurveTo(2, -ry - 2, 1, -ry, 1.5, -ry + 1); ds_vol(pal.shade, 0, -ry - 4, 4, 5, 0) }
  ds_blob(0, 0, rx, ry, n)
  if (avatar) { ds_g.save(); ds_g.clip(); ds_g.drawImage(avatar, -rx, -ry, rx * 2, ry * 2); ds_g.restore(); ds_g.lineWidth = 1; ds_g.strokeStyle = '#0006'; ds_g.stroke(); return }
  ds_vol(pal.fur, 0, 0, rx, ry)
  if (S.fuzz) { ds_g.save(); ds_blob(0, 0, rx, ry, n); ds_g.clip(); ds_g.strokeStyle = S.fuzz; ds_g.lineWidth = 0.6; for (let i = 0; i < 14; i++) { const x = -rx + (i * 7.3) % (rx * 2), y = -ry + (i * 5.1) % (ry * 0.9); ds_line(x, y, x + 1.2, y - 2, S.fuzz, 0.6) } ds_g.restore() }
  // species marks (clipped to the head)
  ds_g.save(); ds_blob(0, 0, rx, ry, n); ds_g.clip()
  const [cx0] = back ? [0] : ds_turn(0, rx)
  if (S.mark === 'patch') { // black "hair" cap on the crown with a ragged fringe
    const base = -ry * (back ? 0.05 : 0.4)
    ds_g.beginPath(); ds_g.moveTo(-rx - 2, base - 3)
    for (let i = 0; i < 6; i++) { const x0 = -rx - 2 + i * (rx * 2 + 4) / 6, x1 = x0 + (rx * 2 + 4) / 6, dip = Math.abs((x0 + x1) / 2 - cx0) < 7 ? 4.5 : 2.6; ds_g.quadraticCurveTo((x0 + x1) / 2, base + dip, x1, base - (i === 5 ? 3 : 0.5)) }
    ds_g.lineTo(rx + 2, -ry - 2); ds_g.lineTo(-rx - 2, -ry - 2); ds_g.closePath(); ds_vol(pal.patch, 0, -ry * 0.6, rx, ry * 0.5, 0.4)
  }
  if (S.mark === 'stripes') for (let i = -1; i <= 1; i++) { const x = cx0 * (back ? 0 : 0.8) + i * 4; ds_curve(x, -ry + 0.5, x + 0.5, -ry + 5, x - 0.5, -ry + 8.5, pal.patch, 2.4) }
  if (E.tint === 'rage' && !back) { ds_g.fillStyle = '#ff3b3b40'; ds_g.fillRect(-rx, -ry, rx * 2, ry * 2) }
  if (!back && (P.accent === 'shadow' || E.extra === 'shadow')) { ds_g.globalAlpha *= 0.3; ds_g.fillStyle = '#3a2450'; ds_g.fillRect(-rx, -ry, rx * 2, ry * 0.75); ds_g.globalAlpha /= 0.3 }
  if (back) ds_ao(0, ry * 0.75, rx * 0.7, ry * 0.35, 0.28) // nape
  ds_g.restore()
  if (back) return
  // ---- face on the curved front, 3/4 ----
  const [mx, mk] = ds_turn(0, rx), my = S.muzzle ? S.muzzle[2] : 5
  if (S.cheeks) for (const sd of [-1, 1]) { const [px, k] = ds_turn(sd * 0.85, rx); ds_g.beginPath(); ds_g.ellipse(px, ry * 0.42, 6.5 * k, 5, 0, 0, ds_TAU); ds_g.fillStyle = shade(pal.fur, 1.08); ds_g.globalAlpha *= 0.7; ds_g.fill(); ds_g.globalAlpha /= 0.7 }
  if (S.muzzle) { ds_g.beginPath(); ds_g.ellipse(mx, S.muzzle[2], S.muzzle[0] * mk, S.muzzle[1], 0, 0, ds_TAU); ds_g.fillStyle = ds_sph(pal.muzzle, mx, S.muzzle[2], S.muzzle[0]); ds_g.fill() }
  if (S.snout) { // upturned snout: a short cylinder seen from the front
    ds_g.beginPath(); ds_g.ellipse(mx, 4.2, 6.8 * mk, 5.2, 0, 0, ds_TAU); ds_vol(pal.muzzle, mx, 4.2, 6.8, 5.2, 0.5)
    ds_ell(mx - 2.4 * mk, 4.6, 1.3 * mk, 2, '#8a3f4a', 0); ds_ell(mx + 2.4 * mk, 4.6, 1.3 * mk, 2, '#8a3f4a', 0)
    ds_ell(mx - 1.5 * mk, 2.2, 2.2 * mk, 0.9, '#ffffff55', 0)
  } else if (pal.nose) {
    const ny = S.muzzle ? my - 2.6 : 2.6, cat = tr.species.endsWith('cat'), w = (cat ? 1.9 : 2.9) * mk
    ds_g.beginPath(); ds_g.moveTo(mx - w, ny - 1.2); ds_g.quadraticCurveTo(mx, ny - (cat ? 2 : 2.6), mx + w, ny - 1.2); ds_g.quadraticCurveTo(mx, ny + (cat ? 1.4 : 2.2), mx - w, ny - 1.2)
    ds_g.fillStyle = pal.nose; ds_g.fill()
    ds_ell(mx - 0.8 * mk, ny - 1.4, 0.9 * mk, 0.5, '#ffffff99', 0)
  }
  if (S.whiskers) for (const sd of [-1, 1]) { const [px] = ds_turn(sd * 0.55, rx); for (let i = 0; i < 2; i++) ds_curve(px, my + i * 1.6, px + sd * 5, my - 0.5 + i * 2, px + sd * 9, my - 1 + i * 2.8, '#ffffffcc', 0.6) }
  // eyes
  const ey = S.eyeY ?? -1.5, [lx, ly] = ds_look(pose)
  const eyes = ds_eyeStyle(P, tr, exprName, eyesOver) ?? 'round', hideEyes = ds_eyeStyle(P, tr, exprName, eyesOver) === null
  const at = (sd, fn) => { const [px, k] = ds_turn(sd * 0.4, rx); ds_g.save(); ds_g.translate(px, 0); ds_g.scale(k, 1); fn(k); ds_g.restore() }
  if (!hideEyes) for (const side of [-1, 1]) at(side, () => ds_eye(0, ey, eyes, side, P, t, lx + (eyes === 'side' ? 1.6 : 0), ly, pal.fur))
  if (P.accent === 'shadow' && !hideEyes && eyes !== 'arc' && eyes !== 'closed') for (const side of [-1, 1]) at(side, () => ds_ell(1.6, ey - 1, 0.6, 0.6, '#ffe36b', 0))
  if (S.tears && eyes !== 'cry') for (const side of [-1, 1]) at(side, () => { ds_g.beginPath(); const x = side * 3.4; ds_g.moveTo(x, ey + 2); ds_g.quadraticCurveTo(x + side * 1.8, ey + 5.5, x, ey + 6.5); ds_g.quadraticCurveTo(x - side * 1.8, ey + 5.5, x, ey + 2); ds_g.fillStyle = '#9fd8ff'; ds_g.fill() })
  const brows = E.brows ?? (P.brows === 'thick' ? 'thick' : null)
  if (brows) for (const side of [-1, 1]) at(side, () => ds_brow(0, ey - (tr.species === 'frog' ? 7.5 : 7), brows, side, shade(pal.shade, 0.55)))
  if (P.blush || E.blush || S.blush) for (const sd of [-1, 1]) { const [px, k] = ds_turn(sd * 0.7, rx); ds_ell(px, 4.6, 3.4 * k, 2, '#ff8a9a66', 0) }
  if (!S.real && !['bigglasses', 'headband', 'nightcap', 'sprout', 'ahoge'].includes(P.accent)) { ds_g.save(); ds_g.translate(rx * 0.15, 0); ds_g.scale(0.85, 1); ds_accentFace(P.accent, P, t, pal.fur, pal.shade, 0); ds_g.restore() }
  if (E.extra === 'eyebags' && P.accent !== 'eyebags') { ds_g.save(); ds_g.translate(rx * 0.15, 0); ds_g.scale(0.85, 1); ds_accentFace('eyebags', P, t, pal.fur, pal.shade, 0); ds_g.restore() }
  // mouth
  let mouth = E.mouth ?? (!S.real && ['tongue', 'buck', 'o', 'open', 'wavy'].includes(P.mouth) ? P.mouth : S.mouth)
  if (P.amp < 0.7 && !S.real && (mouth === 'open' || mouth === 'smile')) mouth = 'gentle'
  if (P.amp < 0.7 && !S.real && (mouth === 'shout' || mouth === 'wail')) mouth = 'frown'
  const mY = S.snout ? 10.4 : S.muzzle ? my + 2.6 : 6.6
  ds_g.save(); ds_g.translate(mx, 0); ds_g.scale(mk, 1)
  if (mouth === 'teeth') ds_curve(-3.4, mY - 0.6, 0, mY + 1.6, 3.4, mY - 0.6, ds_OL, 1.5)
  else ds_mouth(mouth, 0, mY, Math.min(1.3, 0.75 + P.amp * 0.3), t, pal.fur)
  if (tr.species === 'beaver' && !['open', 'O', 'shout', 'wail', 'grin', 'tongue', 'scream'].includes(mouth)) { ds_g.beginPath(); ds_g.rect(-3.1, mY + 0.2, 3, 4.8); ds_g.rect(0.1, mY + 0.2, 3, 4.8); ds_g.fillStyle = '#fffdf6'; ds_g.fill(); ds_g.strokeStyle = '#0005'; ds_g.lineWidth = 0.7; ds_g.stroke() }
  ds_g.restore()
  if (S.shades) { // round black lenses, thin bronze rims; pushed up on the forehead when the eyes are needed
    const up = !hideEyes, y = up ? -11 : ey, r = up ? 4.4 : 5.8
    const lens = []
    for (const sd of [-1, 1]) { const [px, k] = ds_turn(sd * 0.4, rx); lens.push([px, k]); ds_g.beginPath(); ds_g.ellipse(px, y, r * k, r, 0, 0, ds_TAU); ds_g.fillStyle = ds_sph('#1a1920', px, y, r); ds_g.fill(); ds_g.strokeStyle = '#b8894a'; ds_g.lineWidth = 0.9; ds_g.stroke(); ds_curve(px - 2 * k, y - 2.4, px, y - 3.6, px + 2.2 * k, y - 2.8, '#ffffffaa', 0.9) }
    ds_curve(lens[0][0] + r * lens[0][1], y - 0.4, (lens[0][0] + lens[1][0]) / 2, y - 1.8, lens[1][0] - r * lens[1][1], y - 0.4, '#b8894a', 0.9)
    ds_line(lens[0][0] - r * lens[0][1], y - 0.5, -rx + 0.5, y - 1.5, '#b8894a', 0.9)
  }
  if (P.accent === 'headband' && !small) {
    ds_g.beginPath(); ds_g.moveTo(-rx + 0.4, -6.5); ds_g.quadraticCurveTo(0, -9.8, rx - 0.4, -6.5); ds_g.lineTo(rx - 0.2, -3.4); ds_g.quadraticCurveTo(0, -6.6, -rx + 0.2, -3.4); ds_g.closePath()
    ds_vol('#e0533d', 0, -5, rx, 3, 0.4); const [hx] = ds_turn(0, rx); ds_ell(hx, -6.6, 2 * mk, 2, '#fff', 0)
  }
}

/** Ears — e = pose.ear −1 droop … 1 perk. Head-local coords; back = seen from behind (no pink inside). */
function ds_ears(sp, pal, e, front, back) {
  const S = SPECIES[sp] ?? SPECIES.mochi, kind = S.parts.ears
  if (!kind || (kind === 'flop') !== front) return
  const [rx, ry] = S.head
  for (const sd of [-1, 1]) {
    const far = back ? sd < 0 : sd > 0, k = far ? 0.72 : 1 // 3/4: the ear on the turned side is foreshortened
    ds_g.save()
    if (kind === 'up') {
      const big = sp === 'chihuahua' ? 1.45 : 1, splay = sp === 'chihuahua' ? 0.95 : 0.38
      ds_g.translate(sd * rx * (sp === 'chihuahua' ? 0.72 : 0.62) * (far ? 0.85 : 1), -ry * 0.6); ds_g.rotate(sd * (splay - e * 0.25)); ds_g.scale(k, 1)
      const h = 12 * big, w = 7.5 * big
      ds_g.beginPath(); ds_g.moveTo(-w, 3); ds_g.quadraticCurveTo(-w * 0.4, -h * 0.6, 0, -h); ds_g.quadraticCurveTo(w * 0.4, -h * 0.6, w, 3); ds_g.closePath()
      ds_vol(sp === 'screamcat' && sd < 0 ? pal.patch : pal.fur, 0, -h * 0.4, w, h * 0.6, 0.5)
      if (!back) { ds_g.beginPath(); ds_g.moveTo(-w * 0.5, 2); ds_g.quadraticCurveTo(-w * 0.2, -h * 0.45, 0, -h * 0.72); ds_g.quadraticCurveTo(w * 0.2, -h * 0.45, w * 0.5, 2); ds_g.closePath(); ds_g.fillStyle = pal.inner; ds_g.fill() }
    } else if (kind === 'round') {
      ds_g.translate(sd * rx * 0.7 * (far ? 0.85 : 1), -ry * 0.68 - e * 1.2); ds_g.scale(k, 1)
      ds_g.beginPath(); ds_g.arc(0, 0, 5.8, 0, ds_TAU); ds_vol(pal.fur, 0, 0, 5.8, 5.8, 0.4)
      if (!back) ds_ell(0, 0.6, 3.2, 2.9, pal.inner, 0)
    } else if (sp === 'pig') {
      ds_g.translate(sd * rx * 0.55 * (far ? 0.85 : 1), -ry * 0.8); ds_g.rotate(sd * (0.6 + e * 0.35)); ds_g.scale(k, 1)
      ds_g.beginPath(); ds_g.moveTo(-4.5, 1.5); ds_g.quadraticCurveTo(0, -8, 6, -4); ds_g.quadraticCurveTo(3, 1, -4.5, 1.5); ds_vol(pal.fur, 0, -3, 5, 4, 0.4)
      if (!back) { ds_g.beginPath(); ds_g.moveTo(-2.5, 0.5); ds_g.quadraticCurveTo(0.5, -5, 3.8, -3.2); ds_g.quadraticCurveTo(1.5, 0, -2.5, 0.5); ds_g.fillStyle = pal.inner; ds_g.fill() }
    } else { // long floppy dog ears
      ds_g.translate(sd * (rx - 3) * (far ? 0.85 : 1), -ry * 0.55); ds_g.rotate(sd * (0.12 - e * 0.3)); ds_g.scale(k, 1)
      ds_g.beginPath(); ds_g.moveTo(-3.5, -2); ds_g.bezierCurveTo(sd * 7 - 3, 0, sd * 8 - 2, 16, sd * 3, 17); ds_g.bezierCurveTo(-sd * 2, 17.5, -sd * 1, 6, 3.5, -2); ds_g.closePath()
      ds_vol(pal.inner, sd * 3, 7, 5, 9, 0.5)
    }
    ds_g.restore()
  }
}

/** Tail; w = pose.tail −1..1 wag. Body-local; front view: behind the body on the far side, back view: in front. */
function ds_tail(sp, pal, w, t, back) {
  const kind = SPECIES[sp]?.parts.tail
  if (!kind) return
  const a = w * 0.6 + Math.sin(t / 900) * 0.06
  ds_g.save(); back ? ds_g.translate(1, -7) : (ds_g.translate(-9.5, -9), ds_g.scale(-1, 1)); ds_g.rotate(a + (back ? -0.6 : 0))
  if (kind === 'curl' && sp === 'pig') {
    ds_g.beginPath(); for (let i = 0; i < 16; i++) { const an = i * 0.75, r = 1 + i * 0.28; ds_g.lineTo(4 + Math.cos(an) * r, -2 + Math.sin(an) * r) }
    ds_g.strokeStyle = shade(pal.muzzle, 0.75); ds_g.lineWidth = 2.8; ds_g.stroke(); ds_g.strokeStyle = pal.muzzle; ds_g.lineWidth = 1.6; ds_g.stroke()
  } else if (kind === 'curl') {
    ds_g.beginPath(); ds_g.moveTo(0, 0); ds_g.bezierCurveTo(8, -1, 11, -10, 6, -14); ds_g.bezierCurveTo(4, -9, 2, -5, 0, 0); ds_vol(pal.shade, 5, -7, 5, 7, 0.3)
  } else if (kind === 'thin') {
    ds_g.beginPath(); ds_g.moveTo(0, 0); ds_g.bezierCurveTo(9, 1, 12, -8, 9, -17)
    const c = sp === 'smugcat' ? pal.patch : sp === 'screamcat' ? pal.patch : pal.fur
    ds_g.strokeStyle = shade(c, 0.6); ds_g.lineWidth = 4.6; ds_g.stroke(); ds_g.strokeStyle = c; ds_g.lineWidth = 3.2; ds_g.stroke()
    ds_g.strokeStyle = shade(c, 1.25); ds_g.lineWidth = 1; ds_g.stroke()
  } else if (kind === 'flat') {
    ds_g.rotate(0.5); ds_g.beginPath(); ds_g.roundRect(0, -4.5, 15, 9, 4.5); ds_vol('#6e4a33', 7, 0, 7.5, 4.5, 0.3)
    for (let i = 1; i < 4; i++) ds_line(i * 3.6, -3.5, i * 3.6 + 1.5, 3.5, '#5a3a27', 0.8)
  } else if (kind === 'round') { ds_g.beginPath(); ds_g.arc(2.5, -1, 4, 0, ds_TAU); ds_vol(pal.fur, 2.5, -1, 4, 4, 0.3) }
  ds_g.restore()
}

/** Chubby body volume + belly + agent-coloured collar (shape by agentType). back = seen from behind. */
function ds_body(tr, small, back) {
  const pal = tr.pal, c = tr.colors.top, type = tr.type
  ds_blob(0, -15.5, 13.8, 12.6, 2.4); ds_vol(pal.fur, -2, -18, 14, 12.6)
  if (!back) { ds_g.beginPath(); ds_g.ellipse(3.5, -13.5, 7.2, 7.6, 0, 0, ds_TAU); ds_g.fillStyle = ds_sph(pal.belly, 2.5, -15, 7.6); ds_g.fill() }
  ds_ao(back ? 0 : 3, -26, 11, 3.4, 0.4) // under the chin / head
  const cx = back ? 0 : 3
  if (small) { ds_g.beginPath(); ds_g.ellipse(cx, -25.4, 9.5, 3, 0, 0, Math.PI); ds_g.strokeStyle = c; ds_g.lineWidth = 2.6; ds_g.stroke(); return }
  ds_g.beginPath(); ds_g.ellipse(cx, -25.6, 10.2, 3.2, 0, 0, Math.PI); ds_g.strokeStyle = shade(c, 0.6); ds_g.lineWidth = 3.6; ds_g.stroke(); ds_g.strokeStyle = c; ds_g.lineWidth = 2.4; ds_g.stroke()
  if (back) {
    if (type === 'claude' || type === '') { ds_g.beginPath(); ds_g.moveTo(-3, -24); ds_g.lineTo(3, -24); ds_g.lineTo(0, -19); ds_g.closePath(); ds_vol(c, 0, -22, 3, 3, 0) }
    return
  }
  if (type === 'claude') { // bandana
    ds_g.beginPath(); ds_g.moveTo(cx - 8.5, -25.5); ds_g.quadraticCurveTo(cx, -22.5, cx + 9, -25.5); ds_g.lineTo(cx + 1.2, -15.5); ds_g.quadraticCurveTo(cx, -14.6, cx - 0.8, -15.5); ds_g.closePath(); ds_vol(c, cx, -21, 8, 5, 0.4)
    ds_ell(cx - 2.5, -22, 0.8, 0.8, '#ffffffaa', 0); ds_ell(cx + 2.5, -20.5, 0.8, 0.8, '#ffffffaa', 0)
  } else if (type === 'codex') { // bow tie
    for (const sd of [-1, 1]) { ds_g.beginPath(); ds_g.moveTo(cx, -24.5); ds_g.lineTo(cx + sd * 6, -28); ds_g.quadraticCurveTo(cx + sd * 7, -24.5, cx + sd * 6, -21); ds_g.closePath(); ds_vol(c, cx + sd * 3, -24.5, 3.5, 3.5, 0.3) }
    ds_g.beginPath(); ds_g.arc(cx, -24.5, 2, 0, ds_TAU); ds_vol(shade(c, 0.8), cx, -24.5, 2, 2, 0)
  } else if (type === 'gemini') { // star tag
    ds_g.beginPath(); ds_g.arc(cx, -20.6, 3, 0, ds_TAU); ds_vol('#f2c84b', cx, -20.6, 3, 3, 0.3)
    ds_g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.8 : 1.9, a = -Math.PI / 2 + i * Math.PI / 5; ds_g.lineTo(cx + Math.cos(a) * r, -20.6 + Math.sin(a) * r) } ds_g.closePath(); ds_g.fillStyle = '#fff'; ds_g.fill()
  } else { // scarf tail
    ds_g.beginPath(); ds_g.moveTo(cx + 4, -23); ds_g.lineTo(cx + 4.5, -14); ds_g.lineTo(cx + 8.6, -14.6); ds_g.lineTo(cx + 8.2, -23.6); ds_g.closePath(); ds_vol(c, cx + 6, -18.5, 2.5, 5, 0.3)
  }
}

const ds_spriteCache = new Map()
let ds_spriteBakes = 0 // debug counter
/** Bakes the head (volume + face or nape + accessories) into a bitmap at scale k. */
function ds_headSprite(key, k, P, tr, expr, t, pose, small, eyesOver, back) {
  let c = ds_spriteCache.get(key)
  if (c) return c
  c = document.createElement('canvas'); c.width = Math.ceil(72 * k); c.height = Math.ceil(70 * k)
  const q = c.getContext('2d'), prev = ds_g
  q.scale(k, k); q.translate(36, 40); q.lineCap = 'round'; q.lineJoin = 'round'
  ds_g = q; ds_baking = true
  try {
    ds_drawHead(P, tr, expr, 0, pose, small, null, eyesOver, back)
    if (!small) ds_accessory(tr.acc, P, tr, 0, 0, back)
  } finally { ds_g = prev; ds_baking = false }
  if (ds_spriteCache.size > 500) ds_spriteCache.clear()
  ds_spriteCache.set(key, c); ds_spriteBakes++
  return c
}

const ds_DIRROT = { SE: -Math.PI / 2, NE: Math.PI, SW: 0, NW: Math.PI / 2 } // backrest opposite the facing
/**
 * Vẽ mascot khối 3/4 tại ô (x, y). Trả { sx, sy, hx, hy, r, hand:{x,y} } (px thế giới).
 * pose.dir 'SE'|'SW' (thấy mặt) | 'NE'|'NW' (thấy lưng); thiếu → suy từ face + act (ngồi = NE/NW).
 * opt = { small, avatar, traits, dim, skin }: skin (HTMLImageElement) → vẽ ảnh người dùng như billboard.
 */
function drawMascot(x, y, agent, pose, t, opt) {
  ds_g = g
  const [sx, sy] = iso(x, y)
  const small = !!opt?.small, s = ds_SCALE * (small ? 0.62 : 1)
  const tr = opt?.traits?.pal ? opt.traits : mascotTraits(agent, office?.config?.mascot?.[agent?.id])
  const P = ds_PBY.get(tr.personality) ?? PERSONALITIES[0], SP = SPECIES[tr.species] ?? SPECIES.mochi, pal = tr.pal
  const act = pose?.act ?? 'stand', seated = act === 'sit' || act === 'lean' || act === 'feetUp' || act === 'spin'
  const dir = ds_DIRROT[pose?.dir] !== undefined ? pose.dir : seated ? (pose?.face === -1 ? 'NW' : 'NE') : (pose?.face === -1 ? 'SW' : 'SE')
  const back = dir === 'NE' || dir === 'NW', face = dir === 'SW' || dir === 'NW' ? -1 : 1
  const bob = pose?.bob ?? 0, sq = Math.max(-0.35, Math.min(0.35, pose?.squash ?? 0)), lag = pose?.lag ?? 0
  const expr = pose?.expr ?? (pose?.mood === 'happy' ? 'happy' : pose?.mood === 'sad' ? 'sad' : P.idleExpr)
  const lean = pose?.lean ?? 0, upper = (act === 'lean' ? -0.2 : act === 'feetUp' ? -0.24 : 0) * face
  const HY = -40, [hrx, hry] = SP.head

  const cl = Math.cos(lean), sl = Math.sin(lean), kx = s * face * (1 + sq * 0.8), ky = s * (1 - sq * 0.8)
  ds_mSet(ds_M, cl * kx, sl * kx, -sl * ky, cl * ky, sx, sy + bob)
  ds_U.set(ds_M)
  if (upper) { const cu = Math.cos(upper), su = Math.sin(upper); ds_mMul(ds_U, 1, 0, 0, 1, 0, -12); ds_mMul(ds_U, cu, su, -su, cu, 0, 0); ds_mMul(ds_U, 1, 0, 0, 1, 0, 12) }

  const alpha0 = g.globalAlpha
  g.globalAlpha = alpha0 * (pose?.alpha ?? 1) * (opt?.dim ? 0.35 : 1)
  g.lineCap = 'round'; g.lineJoin = 'round'
  const hop = Math.max(0, -bob), shK = Math.max(0.45, 1 - hop / 50)
  g.save(); g.translate(sx, sy); g.scale(s * shK * (seated ? 1.25 : 1.05), s * shK * 0.5)
  g.beginPath(); g.arc(0, 0, 15, 0, ds_TAU); g.fillStyle = ds_soft('#000000', 0, 0, 15, 1); g.globalAlpha *= 0.3; g.fill()
  g.restore()

  g.save(); g.transform(ds_M[0], ds_M[1], ds_M[2], ds_M[3], ds_M[4], ds_M[5])
  const chairC = '#2a2b33', rot = act === 'spin' ? (pose?.chairRot ?? t / 400) : (pose?.chairRot ?? ds_DIRROT[dir])
  const backFront = seated && Math.sin(rot) - Math.cos(rot) > 0.1
  if (seated) {
    ds_chairBase(chairC)
    if (!backFront) ds_chairBack(rot, act === 'lean' || act === 'feetUp' ? 1 : 0, face, chairC)
  }

  // ---- user image as a billboard (PLAN 9.11) ----
  const skin = opt?.skin
  if (skin?.complete && skin.naturalWidth) {
    const Hh = 64, Ww = Math.min(70, Hh * skin.naturalWidth / skin.naturalHeight), base = seated ? -10 : 0
    g.drawImage(skin, -Ww / 2, base - Hh, Ww, Hh)
    if (backFront) ds_chairBack(rot, 0, face, chairC)
    g.restore()
    g.save(); g.transform(ds_M[0], ds_M[1], ds_M[2], ds_M[3], ds_M[4], ds_M[5]); g.translate(0, base - Hh + 16)
    const ED = ds_EXPR[expr] ?? ds_EXPR.neutral
    if (ED.extra === 'vein') ds_fxHead('vein', t, P)
    if (pose?.fx) ds_fxHead(pose.fx, t, P); else if (expr === 'sleep') ds_fxHead('zzz', t, P)
    g.restore(); g.globalAlpha = alpha0
    const top = base - Hh - 4
    return { sx, sy, hx: ds_mx(ds_M, 0, top), hy: ds_my(ds_M, 0, top) - 4, r: 26 * s, hand: { x: ds_mx(ds_M, 8, base - 24), y: ds_my(ds_M, 8, base - 24) } }
  }

  if (!back) ds_tail(tr.species, pal, pose?.tail ?? 0, t, false)
  // feet (3/4: shifted toward the facing side)
  const paw = pal.paw, fx0 = back ? 0 : 2.5
  if (act === 'feetUp') {
    for (const [hx, ex, ey] of [[-4, 17, -25], [3, 19, -21]]) { ds_arm(hx, -10, ex, ey, pal.fur, paw, 0) }
  } else if (seated) {
    for (const k of [-1, 1]) { const sw = Math.sin(t / 380 + k) * 0.8; ds_g.beginPath(); ds_g.ellipse(fx0 + k * 5.6 + sw + (back ? 0 : 2), -3.4, 4.6, 3.4, 0, 0, ds_TAU); ds_vol(paw, fx0 + k * 5.6, -3.4, 4.6, 3.4, 0.3) }
  } else {
    const ph = (pose?.step ?? 0) * ds_TAU, walking = act === 'walk'
    for (const k of [-1, 1]) {
      const sw = walking ? Math.sin(ph) * k : 0, lift = walking ? Math.max(0, sw) * 3.2 : 0, px = fx0 + k * 5.4 + sw * 2.2
      ds_g.beginPath(); ds_g.ellipse(px, -2.4 - lift, 4.8, 3.3, 0, 0, ds_TAU); ds_vol(paw, px, -2.4 - lift, 4.8, 3.3, 0.3)
    }
  }
  g.restore()

  // ----- upper body -----
  g.save(); g.transform(ds_U[0], ds_U[1], ds_U[2], ds_U[3], ds_U[4], ds_U[5])
  const H = ds_hands(pose, t, ds_hOut)
  for (const sd of ['R', 'L']) { const h = H[sd]; H[sd] = [back ? 3 + h[0] * 0.5 : 5 + h[0] * 0.55, h[1]] } // 3/4 squeeze
  const reach = pose?.reach, reach2 = pose?.reach2, m = ds_U, det = m[0] * m[3] - m[1] * m[2]
  let reachSide = null
  const inFront = { R: null, L: null }, flat = { R: false, L: false } // null = decide by arm mode
  const toLocal = (r, side) => {
    const [wx, wy] = iso(r.x, r.y, r.z ?? 0), X = wx - m[4], Y = wy - m[5]
    H[side] = [(m[3] * X - m[2] * Y) / det, (-m[1] * X + m[0] * Y) / det]
    inFront[side] = r.x + r.y > x + y + 0.1; flat[side] = r.flat ?? (r.z ?? 0) > 0
  }
  if (reach) { reachSide = reach.hand === 'L' ? 'L' : 'R'; toLocal(reach, reachSide) }
  if (reach2) toLocal(reach2, reach2.hand ?? (reachSide === 'L' ? 'R' : 'L'))
  // 3/4 front: near arm = L (screen-left shoulder), far arm = R; from the back both shoulders sit behind the body
  const shL = back ? [-8.5, -22] : [-7, -22.5], shR = back ? [8.5, -22] : [9, -23]
  const FRONT_ARMS = new Set(['type', 'cup', 'carry', 'book', 'write', 'phone', 'penMouth', 'chin', 'talk', 'point', 'mouse', 'tapPen', 'raise', 'wave', 'up', 'scratch'])
  const rFront = back ? !!inFront.R : inFront.R ?? FRONT_ARMS.has(pose?.arms), lFront = back ? !!inFront.L : inFront.L ?? true
  const props = () => {
    if (H.propL === 'notebook') ds_prop('notebook', H.L[0], H.L[1] - 1, t, pose)
    if (H.both) ds_prop(H.both, (H.R[0] + H.L[0]) / 2, (H.R[1] + H.L[1]) / 2 - 3, t, pose)
    if (H.propR) ds_prop(H.propR, H.R[0] + (H.propR === 'pen' ? 0 : 1), H.R[1] - (H.propR === 'cup' ? 2 : H.propR === 'phone' ? 4 : 0), t, pose)
  }
  if (!lFront) ds_arm(shL[0], shL[1], H.L[0], H.L[1], pal.fur, paw, 0, flat.L)
  if (!rFront && pose?.arms !== 'fold') ds_arm(shR[0], shR[1], H.R[0], H.R[1], pal.fur, paw, 0, flat.R)
  if (back) props()
  ds_body(tr, small, back)
  if (back) ds_tail(tr.species, pal, pose?.tail ?? 0, t, true)
  // head: ears, baked sprite, floppy ears, live overlays
  g.save(); g.translate(back ? 0 : 1.5, HY); g.rotate((pose?.arms === 'chin' ? 0.1 : 0) + lag * 0.04)
  const ear = pose?.ear ?? 0
  ds_ears(tr.species, pal, ear, false, back)
  if (small) { const a = lag * 0.6 + Math.sin(t / 500) * 0.15; g.save(); g.translate(0, -hry + 1); g.rotate(a); ds_line(0, 0, 0, -8, shade(tr.colors.top, 0.5), 1.4); g.beginPath(); g.arc(0, -9, 2.6, 0, ds_TAU); ds_vol(tr.colors.top, 0, -9, 2.6, 2.6, 0.4); g.restore() }
  const eyesOver = (pose?.blink ?? 0) > 0.5 ? 'closed' : null
  if (opt?.avatar) ds_drawHead(P, tr, expr, t, pose, small, opt.avatar, null, false)
  else {
    const m = g.getTransform(), k = Math.min(8, Math.max(1, Math.ceil(Math.hypot(m.a, m.b) * 2) / 2))
    const lk = back ? '' : typeof pose?.look === 'object' && pose.look ? (Math.round((pose.look.dx - pose.look.dy) * 2) + ',' + Math.round(pose.look.dx + pose.look.dy)) : pose?.look ?? ''
    const key = tr.species + tr.pal.fur + '|' + tr.personality + '|' + (back ? 'B' : expr + '|' + (eyesOver ?? '') + '|' + lk) + '|' + tr.acc + tr.colors.top + '|' + (small ? 1 : 0) + '|' + k
    g.drawImage(ds_headSprite(key, k, P, tr, expr, t, pose, small, eyesOver, back), -36, -40, 72, 70)
  }
  ds_ears(tr.species, pal, ear, true, back)
  if (!opt?.avatar && !back) ds_faceLive(P, tr, expr, t, pose, eyesOver)
  if (pose?.arms === 'penEar') { g.save(); g.translate(back ? hrx - 1 : -hrx + 1, -6); g.rotate(-0.9); ds_line(-6, 0, 6, 0, '#1d3d6b', 2.8); ds_line(-6, 0, 6, 0, '#3a7bd5', 1.8); g.restore() }
  const ED = ds_EXPR[expr] ?? ds_EXPR.neutral
  if (!back) {
    if (ED.extra === 'vein' && P.amp >= 0.8) ds_fxHead('vein', t, P)
    if (ED.extra === 'lines' || ED.extra === 'sparkle') ds_fxHead(ED.extra, t, P)
    if (expr === 'cry') ds_tears(SP, t)
  }
  if (pose?.fx) ds_fxHead(pose.fx, t, P)
  else if (expr === 'sleep') ds_fxHead('zzz', t, P)
  g.restore()
  if (backFront) { g.restore(); g.save(); g.transform(ds_M[0], ds_M[1], ds_M[2], ds_M[3], ds_M[4], ds_M[5]); ds_chairBack(rot, act === 'lean' || act === 'feetUp' ? 1 : 0, face, chairC); g.restore(); g.save(); g.transform(ds_U[0], ds_U[1], ds_U[2], ds_U[3], ds_U[4], ds_U[5]) }
  if (pose?.arms === 'fold' && !back) {
    for (const k of [1, -1]) { g.beginPath(); g.moveTo(k > 0 ? 9 : -7, -22.5); g.quadraticCurveTo(k * 9 + 3, -15, -k * 4 + 3, -16.5); g.strokeStyle = shade(pal.fur, 0.55); g.lineWidth = 6.4; g.stroke(); g.strokeStyle = pal.fur; g.lineWidth = 5; g.stroke() }
  } else {
    if (rFront) ds_arm(shR[0], shR[1], H.R[0], H.R[1], pal.fur, paw, 0, flat.R)
    if (lFront) ds_arm(shL[0], shL[1], H.L[0], H.L[1], pal.fur, paw, 0, flat.L)
  }
  if (!back) props()
  // hands resting on a desk that is drawn after us: hand the forearms + paws to that desk (ds_drawHandsOver)
  if (agent?.id && (inFront.R || inFront.L)) {
    const rec = ds_handRec.get(agent.id) ?? { h: [] }
    rec.t = t; rec.fur = pal.fur; rec.paw = paw; rec.s = s; rec.alpha = g.globalAlpha; rec.h.length = 0
    for (const [side, sh] of [['R', shR], ['L', shL]]) if (inFront[side]) {
      const [ex, ey] = ds_elbow(sh[0], sh[1], H[side][0], H[side][1])
      const mx2 = ex + (H[side][0] - ex) * 0.45, my2 = ey + (H[side][1] - ey) * 0.45
      rec.h.push([ds_mx(m, mx2, my2), ds_my(m, mx2, my2), ds_mx(m, H[side][0], H[side][1]), ds_my(m, H[side][0], H[side][1])])
    }
    if (ds_handRec.size > 200) ds_handRec.clear()
    ds_handRec.set(agent.id, rec)
  }
  g.restore()
  g.globalAlpha = alpha0

  const hs = reachSide ?? 'R', hpt = H[hs]
  const ears = SP.parts.ears === 'up' ? (tr.species === 'chihuahua' ? 12 : 10) : SP.parts.ears === 'round' ? 5 : 0
  const topY = HY - hry - Math.max(ears, tr.species === 'frog' ? 6 : 0, P.accent === 'sprout' || P.accent === 'nightcap' || small ? 10 : 0) - (pose?.fx === 'rain' ? 22 : 0)
  return { sx, sy, hx: ds_mx(ds_U, 0, topY), hy: ds_my(ds_U, 0, topY) - 4, r: 26 * s, hand: { x: ds_mx(ds_U, hpt[0], hpt[1]), y: ds_my(ds_U, hpt[0], hpt[1]) } }
}

/** Streaming tears for 'cry' (live) — head-local, on the curved face. */
function ds_tears(SP, t) {
  const ey = SP.eyeY ?? -1.5, rx = SP.head[0]
  for (const sd of [-1, 1]) {
    const [px, k] = ds_turn(sd * 0.4, rx), w = 2.2 + Math.sin(t / 110 + sd) * 0.5
    ds_g.save(); ds_g.translate(px, 0); ds_g.scale(k, 1)
    ds_g.beginPath(); ds_g.moveTo(-2, ey + 2); ds_g.quadraticCurveTo(-sd * 3, ey + 12, -sd, ey + 22)
    ds_g.lineTo(sd * 1.5 + w, ey + 22); ds_g.quadraticCurveTo(sd, ey + 11, 2.4, ey + 2); ds_g.closePath()
    ds_g.fillStyle = '#8fd0ffd0'; ds_g.fill()
    const p = (t / 500 + (sd > 0 ? 0.5 : 0)) % 1
    ds_ell(sd * 2, ey + 22 + p * 8, 1.6, 2.1, '#8fd0ffd0', 0)
    ds_g.restore()
  }
}

function ds_ahoge(c, lag) {
  ds_g.beginPath(); ds_g.moveTo(-1, -15); ds_g.bezierCurveTo(-2 + lag * 4, -24, 6 + lag * 6, -27, 5 + lag * 5, -21)
  ds_g.strokeStyle = ds_OL; ds_g.lineWidth = 4; ds_g.stroke(); ds_g.strokeStyle = c; ds_g.lineWidth = 2.2; ds_g.stroke()
}

function ds_accessory(acc, P, tr, lag, t, back) {
  const SPc = SPECIES[tr.species] ?? SPECIES.mochi, gx = SPc.eyeX ?? 7, gy = SPc.eyeY ?? -1.5
  if ((acc === 'glasses' || P.accent === 'bigglasses') && !SPc.shades && !back) {
    const r = P.accent === 'bigglasses' ? 5.6 : 4.6
    for (const s of [-1, 1]) { ds_g.beginPath(); ds_g.arc(1 + s * gx, gy, r, 0, ds_TAU); ds_g.fillStyle = '#cfe9ff33'; ds_g.fill(); ds_g.strokeStyle = '#2d2433'; ds_g.lineWidth = P.accent === 'bigglasses' ? 1.9 : 1.4; ds_g.stroke() }
    ds_line(1 - gx + r, gy, 1 + gx - r, gy, ds_OL, 1.3)
    ds_line(1 - gx - r, gy, -SPc.head[0] + 1, gy - 1.5, ds_OL, 1.2)
  }
  if (P.accent === 'nightcap') {
    ds_g.beginPath(); ds_g.moveTo(-16.5, -6); ds_g.quadraticCurveTo(-10, -22, 4, -19.5); ds_g.quadraticCurveTo(16 + lag * 3, -18, 20 + lag * 5, -4 + lag * 2)
    ds_g.quadraticCurveTo(14, -12, 16.5, -6); ds_g.quadraticCurveTo(0, -11, -16.5, -6); ds_g.closePath(); ds_fillStroke('#7b88e0')
    ds_g.beginPath(); ds_g.moveTo(-17, -5.2); ds_g.quadraticCurveTo(0, -10.5, 17, -5.2); ds_g.lineTo(17, -2.6); ds_g.quadraticCurveTo(0, -8, -17, -2.6); ds_g.closePath(); ds_fillStroke('#f4f1ea', 1.2)
    ds_ell(20.5 + lag * 5, -3 + lag * 2, 3, 3, '#f4f1ea', 1.2)
    return
  }
  if (P.accent === 'sprout') {
    const a = lag * 0.5 + Math.sin(t / 700) * 0.12
    ds_g.save(); ds_g.translate(0, -15); ds_g.rotate(a)
    ds_line(0, 0, 0, -7, '#4f8a3c', 1.6)
    for (const s of [-1, 1]) { ds_g.beginPath(); ds_g.moveTo(0, -6.5); ds_g.quadraticCurveTo(s * 5, -12, s * 7.5, -8); ds_g.quadraticCurveTo(s * 4, -5, 0, -6.5); ds_fillStroke('#7cc47a', 1.1) }
    ds_g.restore()
  }
  if (acc === 'headphones') {
    ds_g.beginPath(); ds_g.ellipse(0, -1, 19, 18, 0, Math.PI * 1.05, Math.PI * 1.95); ds_g.strokeStyle = ds_OL; ds_g.lineWidth = 4.6; ds_g.stroke(); ds_g.strokeStyle = '#4b4f63'; ds_g.lineWidth = 2.6; ds_g.stroke()
    for (const s of [-1, 1]) { ds_g.beginPath(); ds_g.roundRect(s * 17.5 - 3.4, -3, 6.8, 9.5, 3); ds_fillStroke(shade(tr.colors.top, 0.9), 1.4) }
  } else if (acc === 'cap') {
    const c = shade(tr.colors.top, 0.82)
    ds_g.beginPath(); ds_g.ellipse(0, -4.5, 17.4, 13, 0, Math.PI, 0); ds_g.closePath(); ds_fillStroke(c)
    ds_g.beginPath(); ds_g.ellipse(9, -4.4, 13, 3.6, -0.06, 0, Math.PI * 2); ds_fillStroke(shade(c, 0.85), 1.4)
    ds_ell(0, -17.2, 2, 1.4, shade(c, 0.7), 1)
  }
}

// ---------- body ----------
// ---------- chair (in the lower-body frame, un-mirrored by `face`) ----------
function ds_chairBack(rot, recline, face, color) {
  // backrest plate standing on the seat rim; rot = 0 → behind the sitter (screen up-right, peeks out beside the body)
  const tx = Math.sin(rot), ty = -Math.cos(rot)
  const bx = (tx - ty) * 8 * face, by = (tx + ty) * 4 - 10
  const px = Math.cos(rot), py = Math.sin(rot), wx = (px - py) * 10 * face, wy = (px + py) * 5
  const lx = (tx - ty) * 6 * face * recline, ly = -30 + recline * 4 // top leans back
  ds_g.beginPath(); ds_g.moveTo(bx - wx, by - wy); ds_g.lineTo(bx + wx, by + wy)
  ds_g.lineTo(bx + wx + lx, by + wy + ly + 4); ds_g.quadraticCurveTo(bx + lx, by + ly - 4, bx - wx + lx, by - wy + ly + 4); ds_g.closePath()
  ds_fillStroke(ds_soft(color, bx + lx * 0.5, by - 16, 16, 0.72), 1.5)
  ds_g.beginPath(); ds_g.moveTo(bx - wx * 0.7 + lx * 0.6, by - wy * 0.7 + ly * 0.75); ds_g.lineTo(bx + wx * 0.7 + lx * 0.6, by + wy * 0.7 + ly * 0.75)
  ds_g.strokeStyle = '#ffffff30'; ds_g.lineWidth = 1.4; ds_g.stroke()
  ds_line(bx, by, bx, by + 4, '#8a8fa3', 2)
}
const ds_baseCache = new Map()
/** Chair base (star legs, pole, seat) from a cached bitmap; it never changes with pose. */
function ds_chairBase(color) {
  const m = ds_g.getTransform(), k = Math.min(8, Math.max(1, Math.ceil(Math.hypot(m.a, m.b) * 2) / 2)), key = color + '|' + k
  let c = ds_baseCache.get(key)
  if (!c) {
    c = document.createElement('canvas'); c.width = Math.ceil(36 * k); c.height = Math.ceil(24 * k)
    const q = c.getContext('2d'), prev = ds_g
    q.setTransform(k, 0, 0, k, 18 * k, 19 * k); q.lineCap = 'round'; q.lineJoin = 'round'; ds_g = q
    try { ds_chairBaseRaw(color) } finally { ds_g = prev }
    if (ds_baseCache.size > 40) ds_baseCache.clear()
    ds_baseCache.set(key, c)
  }
  ds_g.drawImage(c, -18, -19, 36, 24)
}
function ds_chairBaseRaw(color) {
  ds_ell(0, -1, 11, 3.8, '#3a3d4c', 1.3)
  for (const [x, y] of [[-10, -0.2], [10, -0.2], [-5, 2], [5, 2], [0, -4]]) ds_ell(x, y, 1.8, 1.5, '#22242e', 0)
  ds_g.beginPath(); ds_g.rect(-1.5, -9, 3, 8.5); ds_fillStroke('#8a8fa3', 1.1)
  ds_g.beginPath(); ds_g.ellipse(0, -8, 15, 6.4, 0, 0, Math.PI); ds_g.lineTo(-15, -10.5); ds_g.ellipse(0, -10.5, 15, 6.4, 0, Math.PI, 0, true); ds_g.closePath()
  ds_fillStroke(shade(color, 0.7), 1.4)
  ds_ell(0, -10.5, 15, 6.4, ds_soft(color, -3, -12, 14, 0.8), 1.4)
}
/** pose.arms → local hand targets {R:[x,y], L:[x,y]} (+ props). */
function ds_hands(pose, t, out) {
  const arms = pose?.arms ?? 'idle', ph = pose?.armT ?? ((t / 320 * (pose?.speed ?? 1)) % 1), w = Math.sin(ph * ds_TAU)
  let R = [12.5, -13 + Math.sin(t / 700) * 0.6], L = [-12.5, -13 + Math.sin(t / 700 + 1) * 0.6], propR = null, propL = null, both = null, front = true
  switch (arms) {
    case 'type': R = [6.5, -19 - Math.max(0, w) * 2.2]; L = [-6.5, -19 - Math.max(0, -w) * 2.2]; break
    case 'raise': R = [13, -52 + w * 2]; break
    case 'wave': R = [14 + w * 4.5, -49 - Math.abs(w)]; break
    case 'up': R = [13 + w, -55]; L = [-13 - w, -55]; break
    case 'carry': R = [6, -18]; L = [-6, -18]; both = 'doc'; break
    case 'cup': R = [7, -24 + Math.max(0, w) * -4]; propR = 'cup'; break
    case 'talk': R = [11 + w * 2, -25 - Math.abs(w) * 4]; L = [-11, -20 + w]; break
    case 'point': {
      const p = pose?.point ?? { dx: 1, dy: 0 }, dx = (p.dx - p.dy) * (pose?.face ?? 1), dy = (p.dx + p.dy) * 0.5, n = Math.hypot(dx, dy) || 1
      R = [9.5 + dx / n * 15, -25 + dy / n * 15]; break
    }
    case 'book': R = [9, -20]; L = [-9, -20]; both = 'book'; break
    case 'write': L = [-6, -17]; R = [3 + w * 2.5, -18 + Math.abs(w)]; propL = 'notebook'; propR = 'pen'; break
    case 'chin': R = [3.5, -28.5]; break
    case 'scratch': R = [14.5 + w, -52 + Math.abs(w) * 2]; break
    case 'phone': R = [6, -25]; propR = 'phone'; break
    case 'penMouth': R = [5, -32.5]; propR = 'pen'; break
    case 'penEar': R = [7, -14]; L = [-7, -14]; break
    case 'fold': R = [-7, -20]; L = [7, -21]; break
    case 'mouse': R = [13 + w * 0.8, -17 + Math.cos(ph * ds_TAU) * 0.6]; propR = 'mouse'; break
    case 'tapPen': R = [9, -17 - Math.max(0, w) * 3]; propR = 'pen'; break
  }
  out.R = R; out.L = L; out.propR = propR; out.propL = propL; out.both = both
  if (pose?.holding && !both) out.propR = pose.holding === 'doc' ? 'doc' : pose.holding
  if (pose?.holding === 'doc' && arms === 'carry') out.both = 'doc'
  return out
}
const ds_hOut = {}

function ds_fxHead(kind, t, P) {
  switch (kind) {
    case 'sweat': { const y = -8 + ((t / 900) % 1) * 6; ds_g.beginPath(); ds_g.moveTo(-15, y - 5); ds_g.quadraticCurveTo(-11, y + 1, -15, y + 2); ds_g.quadraticCurveTo(-19, y + 1, -15, y - 5); ds_fillStroke('#a9dcff', 1.1); break }
    case 'vein': {
      const s = 1 + Math.sin(t / 110) * 0.15
      ds_g.save(); ds_g.translate(11, -10); ds_g.scale(s, s); ds_g.strokeStyle = '#e8322b'; ds_g.lineWidth = 1.8
      for (let i = 0; i < 4; i++) { ds_g.rotate(Math.PI / 2); ds_g.beginPath(); ds_g.moveTo(1.2, -1.2); ds_g.quadraticCurveTo(3.5, -1, 3.8, -3.8); ds_g.stroke() }
      ds_g.restore(); break
    }
    case 'sparkle':
      for (let i = 0; i < 3; i++) {
        const a = t / 600 + i * 2.1, x = Math.cos(a) * 22, y = -6 + Math.sin(a) * 12, s = 2.2 + Math.sin(t / 200 + i) * 1
        ds_g.beginPath(); ds_g.moveTo(x, y - s * 1.6); ds_g.quadraticCurveTo(x, y, x + s * 1.6, y); ds_g.quadraticCurveTo(x, y, x, y + s * 1.6); ds_g.quadraticCurveTo(x, y, x - s * 1.6, y); ds_g.quadraticCurveTo(x, y, x, y - s * 1.6)
        ds_g.fillStyle = '#ffe36b'; ds_g.fill()
      }
      break
    case 'gloom':
      ds_g.save(); ds_g.beginPath(); ds_g.ellipse(0, 0, 16.6, 15.2, 0, 0, ds_TAU); ds_g.clip(); ds_g.globalAlpha *= 0.35; ds_g.fillStyle = '#3a2f6a'; ds_g.fillRect(-17, -16, 34, 13); ds_g.restore()
      for (let i = 0; i < 4; i++) ds_line(-7 + i * 4.6, -14, -7 + i * 4.6, -6 - (i % 2) * 2, '#3a2f6a99', 1.4)
      break
    case 'zzz':
      ds_g.font = '700 9px system-ui'; ds_g.textAlign = 'center'; ds_g.textBaseline = 'middle'
      for (let i = 0; i < 3; i++) { const p = ((t / 1400) + i / 3) % 1; ds_g.globalAlpha *= 1 - p * 0.9; ds_g.fillStyle = '#6b7bd6'; ds_g.fillText('Z', 14 + p * 10, -16 - p * 18); ds_g.globalAlpha /= 1 - p * 0.9 }
      break
    case 'rain': {
      ds_ell(-8, -31, 6, 4.4, '#9aa3b5', 0); ds_ell(-2, -33.5, 7, 5.6, '#9aa3b5', 0); ds_ell(4.5, -31, 6, 4.4, '#9aa3b5', 0)
      ds_g.beginPath(); ds_g.roundRect(-13, -32, 23, 5.6, 2.8); ds_g.fillStyle = '#9aa3b5'; ds_g.fill()
      for (let i = 0; i < 4; i++) { const p = ((t / 500) + i * 0.27) % 1; ds_line(-9 + i * 5, -25 + p * 12, -10 + i * 5, -22 + p * 12, '#6aa0e0', 1.2) }
      break
    }
    case 'lines': // shock lines
      for (let i = 0; i < 5; i++) { const a = -Math.PI * (0.15 + i * 0.17); ds_line(Math.cos(a) * 21, Math.sin(a) * 19 - 2, Math.cos(a) * 26, Math.sin(a) * 24 - 2, ds_OL, 1.3) }
      break
  }
}
