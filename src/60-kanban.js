// Chủ sở hữu: Kanban-Agent. Chế độ xem Kanban (dev/KANBAN.md): dock mascot + 3 cột To-do / In-progress / Done.
// Chỉ ĐỌC office.live (tasks, agents). Chỉ ghi config.ui.view và config.ui.kanbanFilter (ft_markDirty, bỏ qua khi readOnly).
// Hợp đồng cung cấp: kb_init() (90-boot gọi một lần), kb_active() (draw() bỏ 3D khi true). Mọi tên top-level: tiền tố kb_.
// Chuyển động: một vòng rAF (kb_loop), lò xo tắt dần trên transform/opacity; chuyến nhảy của mascot là generator (kb_trip).

const kb_dbg = { speed: 1 } // tests: 0 = freeze, 0.3 = slow motion
let kb_view = 'office', kb_viewTouched = false
let kb_filter = null, kb_filterTouched = false // null = every CLI, else Set of root agent ids
let kb_seen, kb_ready = false // office object last synced (onDocument replaces it per text) / first data rendered
const kb_tasks = new Map() // id → task (latest snapshot)
const kb_known = new Map() // id → status last seen in the data
const kb_shown = new Map() // id → status drawn; lags the data while a mascot carries the card
const kb_busy = new Set() // task ids in a queued or running trip
const kb_new = new Set() // ids that appeared after the first load (pop-in)
const kb_q = new Map() // root agent → [job]
const kb_run = new Map() // root agent → trip generator
const kb_cards = new Map() // task id → card element
const kb_slots = new Map() // root agent → { slot, rig }
const kb_open = new Set() // expanded cards
const kb_flips = new Set(), kb_clones = new Set(), kb_flyers = new Set()
const kb_names = new Map(), kb_looks = new Map()
let kb_doneLimit = 40, kb_byId = new Map(), kb_R = { left: 0, top: 0 }, kb_t0 = 0, kb_tick = 0, kb_diffSoon = false
const kb_COLS = ['todo', 'doing', 'done']
const kb_rm = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const kb_q$ = (s, el = document) => el.querySelector(s)
const kb_esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const kb_clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const kb_st = (t) => (kb_COLS.includes(t?.status) ? t.status : 'todo')

function kb_active() { return kb_view === 'kanban' }

// ---------- icons (24×24 stroke) ----------
const kb_I = {
  board: '<rect x="3" y="4" width="5" height="16" rx="1.6"/><rect x="9.5" y="4" width="5" height="11" rx="1.6"/><rect x="16" y="4" width="5" height="7" rx="1.6"/>',
  ui: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18M9 9v11"/>',
  code: '<path d="M8.5 7L4 12l4.5 5M15.5 7L20 12l-4.5 5M13.5 5l-3 14"/>',
  fix: '<path d="M9 7.5a3 3 0 0 1 6 0"/><rect x="7" y="7.5" width="10" height="11.5" rx="5"/><path d="M12 11.5v7.5M3.5 13H7M17 13h3.5M5 8l2.5 2M19 8l-2.5 2M5 19.5l2.5-2M19 19.5l-2.5-2"/>',
  docs: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  test: '<path d="M9.5 3h5M10 3v6L4.8 18.2A2 2 0 0 0 6.5 21h11a2 2 0 0 0 1.7-2.8L14 9V3"/><path d="M7.5 15h9"/>',
  research: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.8-4.8"/>',
  ops: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12L4 7.5M12 12v9"/>',
  chat: '<path d="M4 5.5h16v10.5H10.5L6 19.5V16H4z"/>',
  high: '<path d="M6 13.5l6-6 6 6M6 19l6-6 6 6"/>',
  normal: '<path d="M5 9.5h14M5 14.5h14"/>',
  low: '<path d="M6 9.5l6 6 6-6"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  check: '<path d="M4.5 12.5l5 5 10-11"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  chev: '<path d="M6 9.5l6 6 6-6"/>',
}
const kb_ico = (k, s = 14, cls = '') => `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${kb_I[k] ?? ''}</svg>`
const kb_KIND = { ui: ['Giao diện', '#b07cf2'], code: ['Code', '#5aa2ff'], fix: ['Sửa lỗi', '#ff6b6b'], docs: ['Tài liệu', '#38c3d3'],
  test: ['Kiểm thử', '#78cf55'], research: ['Tìm hiểu', '#efbd45'], ops: ['Vận hành', '#e3975a'], chat: ['Trao đổi', '#f07ab8'] }
const kb_PRIO = { high: 'Ưu tiên cao', normal: 'Ưu tiên thường', low: 'Ưu tiên thấp' }
const kb_STATE = { working: ['Đang làm', 'work'], blocked: ['Cần duyệt', 'block'], waiting: ['Chờ bạn', 'wait'], meeting: ['Đang họp', 'work'], done: ['Rảnh', 'idle'], gone: ['Đã đóng', 'gone'] }

// ---------- mascot identity: deterministic from the id hash (original designs, inline SVG) ----------
function kb_roundPoly(pts, f) { // rounded closed polygon: every vertex becomes a quadratic curve, f[i] = how far the rounding reaches
  const n = pts.length, P = (i) => pts[(i + n) % n], L = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
  let d = ''
  for (let i = 0; i < n; i++) {
    const a = L(P(i), P(i - 1), f[i % f.length]), b = L(P(i), P(i + 1), f[i % f.length])
    d += (i ? 'L' : 'M') + a.map((v) => v.toFixed(1)).join(' ') + 'Q' + P(i).map((v) => v.toFixed(1)).join(' ') + ' ' + b.map((v) => v.toFixed(1)).join(' ')
  }
  return d + 'Z'
}
const kb_SHAPES = {
  bean: { d: 'M0 -40C12 -40 19 -30 19 -17C19 -5 12 0 0 0C-12 0 -19 -5 -19 -17C-19 -30 -12 -40 0 -40Z', top: -39, ey: -21, w: 19 },
  mochi: { d: 'M-21 -4C-22 -20 -12 -33 0 -33C12 -33 22 -20 21 -4C20.6 -0.5 15 0 0 0C-15 0 -20.6 -0.5 -21 -4Z', top: -32, ey: -16, w: 21 },
  tofu: { d: 'M-11 -36H11Q20 -36 20 -27V-8Q20 0 12 0H-12Q-20 0 -20 -8V-27Q-20 -36 -11 -36Z', top: -35.5, ey: -19, w: 20 },
  drop: { d: 'M0 -46C5 -37 19 -27 19 -14C19 -4.5 11 0 0 0C-11 0 -19 -4.5 -19 -14C-19 -27 -5 -37 0 -46Z', top: -34, ey: -15, w: 19 },
  cloud: { d: 'M-13 0C-21 0 -25 -8 -20.5 -14C-23.5 -22 -15.5 -29.5 -8 -26.5C-6 -35.5 7 -37.5 11 -29.5C18 -31.5 25 -24 20.5 -16C25.5 -11 22 0 13 0Z', top: -33, ey: -14, w: 21 },
  star: { d: kb_roundPoly(Array.from({ length: 10 }, (_, i) => { const a = (-90 + 36 * i) * Math.PI / 180, r = i % 2 ? 13 : 24; return [r * Math.cos(a), -19 + r * Math.sin(a) * 0.96] }), [0.36, 0.22]), top: -39, ey: -19, w: 20 },
}
const kb_SHAPE_KEYS = Object.keys(kb_SHAPES)
const kb_HATS = [['nightcap', 'ngủ gật vẫn đúng hạn'], ['beret', 'nghệ sĩ pixel'], ['headset', 'nghe ngóng mọi log'],
  ['sprout', 'lớn cùng codebase'], ['antenna', 'bắt sóng cực nhạy'], ['bow', 'gọn gàng'], ['none', 'mê đọc tài liệu']]
const kb_PERS = [{ t: 'Nhanh nhảu', sp: 1.22, hop: 1.15 }, { t: 'Cẩn thận', sp: 0.86, hop: 0.8 }, { t: 'Tỉ mỉ', sp: 0.92, hop: 0.9 },
  { t: 'Lạc quan', sp: 1.06, hop: 1.25 }, { t: 'Điềm tĩnh', sp: 0.9, hop: 0.85 }, { t: 'Tò mò', sp: 1.04, hop: 1.05 },
  { t: 'Chăm chỉ', sp: 1, hop: 1 }, { t: 'Hăng hái', sp: 1.15, hop: 1.2 }]
const kb_NAMES = ['Bông', 'Mochi', 'Bơ', 'Sương', 'Mít', 'Kẹo', 'Tofu', 'Pip', 'Nimbus', 'Miso', 'Gạo', 'Mây', 'Đậu', 'Pudding',
  'Bánh Bao', 'Kiwi', 'Momo', 'Lulu', 'Bắp', 'Coco', 'Nấm', 'Tép', 'Boba', 'Su Su', 'Mầm', 'Quýt', 'Bi', 'Noo']
const kb_COLORS = ['#ffb3a7', '#9fc8ff', '#c3b5ff', '#a8ecc0', '#ffd59e', '#94e2ef', '#ffc2e2', '#f3e28a', '#b5dccb', '#e3c1f5', '#ffcaa0', '#b9c7ff']
function kb_look(id) {
  let L = kb_looks.get(id)
  if (L) return L
  // FNV of near-identical ids ('t1:l1', 't2:l2') shares low bits: finalise (murmur3 fmix32) and use one hash per trait
  const mix = (s) => { let h = ds_hash(s); h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0 }
  const h = mix('hat·' + id), h2 = mix('kb·' + id), hs = mix('shape·' + id), hat = kb_HATS[h % kb_HATS.length]
  let n = (h2 >>> 9) % kb_NAMES.length
  const used = new Set(kb_names.values())
  for (let i = 0; i < kb_NAMES.length && used.has(kb_NAMES[n]); i++) n = (n + 1) % kb_NAMES.length
  kb_names.set(id, kb_NAMES[n])
  L = { shape: kb_SHAPE_KEYS[hs % kb_SHAPE_KEYS.length], hat: hat[0], glasses: hat[0] === 'none' || ((h >>> 8) & 3) === 0,
    color: kb_COLORS[h2 % kb_COLORS.length], pers: kb_PERS[(h2 >>> 5) % kb_PERS.length], name: kb_NAMES[n], flavor: hat[1] }
  kb_looks.set(id, L)
  return L
}
const kb_INK = '#2d2838'
function kb_hat(k, S, c) {
  const rel = S.ey - S.top // eye line below the hat anchor
  switch (k) {
    case 'nightcap': return { a: `<path d="M-13 1Q-12 -15 3 -18.5Q15 -20 22 -9Q14 -11.5 12.5 1Z" fill="#6c78f0" stroke="#4d58c8" stroke-width="1.2"/><path d="M-3 -12.5l2 3M5 -16l1.6 3.2M13 -15l.6 3.4" stroke="#fff" stroke-opacity=".5" stroke-width="1.6" stroke-linecap="round"/><rect x="-14.5" y="-2" width="29" height="5.5" rx="2.75" fill="#f6f3ff"/>`, p: [21.5, -9], b: '<circle r="3.8" fill="#fff" stroke="#d9d4f2" stroke-width="1"/>', k: 1 }
    case 'beret': return { a: '<ellipse cx="2" cy="-3.2" rx="15.5" ry="5.4" fill="#e0525b" transform="rotate(-9)"/><ellipse cx="0" cy="-1" rx="12" ry="2.4" fill="#b83a44"/>', p: [1.5, -8], b: '<path d="M0 0l.8 -4" stroke="#e0525b" stroke-width="2.6" stroke-linecap="round"/>', k: 0.8 }
    case 'headset': return { a: `<path d="M${-S.w + 1} ${rel - 1}C${-S.w + 1} -8 ${S.w - 1} -8 ${S.w - 1} ${rel - 1}" fill="none" stroke="#3e4454" stroke-width="2.8" stroke-linecap="round"/><rect x="${-S.w - 3}" y="${rel - 5}" width="6" height="10" rx="3" fill="#3e4454"/><rect x="${S.w - 3}" y="${rel - 5}" width="6" height="10" rx="3" fill="#3e4454"/><path d="M${-S.w} ${rel + 4}Q${-S.w + 2} ${rel + 11} -6 ${rel + 11}" fill="none" stroke="#3e4454" stroke-width="1.6" stroke-linecap="round"/>`, p: [-6, rel + 11], b: '<circle r="1.9" fill="#ff8a5c"/>', k: 0.25 }
    case 'sprout': return { a: '<path d="M0 0Q-1.2 -5 0 -9" fill="none" stroke="#4fa84f" stroke-width="1.9" stroke-linecap="round"/>', p: [0, -9], b: '<path d="M0 0Q-7 -5.5 -10 0.5Q-4.5 2.5 0 0Z" fill="#78cf6a"/><path d="M0 0Q6 -8 10 -3.5Q5.5 1.5 0 0Z" fill="#5fbf5c"/>', k: 1 }
    case 'antenna': return { a: `<path d="M0 0L0 -9" stroke="${shade(c, 0.6)}" stroke-width="1.8" stroke-linecap="round"/>`, p: [0, -9], b: '<circle cy="-2.4" r="3.3" fill="#ffc94d"/><circle cx="-1" cy="-3.4" r="1" fill="#fff" opacity=".8"/>', k: 1.2 }
    case 'bow': return { a: '<g transform="translate(9 1) rotate(16)"><path d="M0 0L-7.5 -5Q-9.5 0 -7.5 5Z" fill="#ff7eb6"/><path d="M0 0L7.5 -5Q9.5 0 7.5 5Z" fill="#ff7eb6"/><circle r="2.4" fill="#e85d9b"/></g>', p: [9, 1], b: '', k: 0.6 }
    default: return { a: '', p: [0, 0], b: '', k: 0 }
  }
}
/** Mascot SVG: layered parts (shadow, rig > arms, body, face(eyes/mouth), accessory > secondary piece, laptop, cog). Feet at (0,0). */
function kb_svg(L, px, cls = '') {
  const S = kb_SHAPES[L.shape], c = L.color, line = shade(c, 0.74), ey = S.ey, H = kb_hat(L.hat, S, c)
  const arm = (s) => `<g class="kb-arm${s < 0 ? 'l' : 'r'}"><path d="M${s * (S.w - 2.5)} ${ey + 7}L${s * (S.w + 2.5)} ${ey + 12.5}" stroke="${line}" stroke-width="6.6" stroke-linecap="round"/><path d="M${s * (S.w - 2.5)} ${ey + 7}L${s * (S.w + 2.5)} ${ey + 12.5}" stroke="${c}" stroke-width="4.2" stroke-linecap="round"/></g>`
  const glasses = L.glasses ? `<g fill="none" stroke="${kb_INK}" stroke-width="1.5"><circle cx="-6.5" cy="${ey}" r="5"/><circle cx="6.5" cy="${ey}" r="5"/><path d="M-1.6 ${ey - .6}Q0 ${ey - 2} 1.6 ${ey - .6}"/></g><path d="M-9 ${ey - 3}l2 -1" stroke="#fff" stroke-opacity=".7" stroke-width="1.2" stroke-linecap="round"/>` : ''
  return `<svg class="kb-m ${cls}" width="${px}" height="${(px * 66 / 64).toFixed(1)}" viewBox="-32 -60 64 66" aria-hidden="true">` +
    `<ellipse class="kb-sh" cx="0" cy="1.2" rx="15" ry="3.2"/>` +
    `<g class="kb-r">${arm(-1)}${arm(1)}` +
    `<path d="${S.d}" fill="${c}" stroke="${line}" stroke-width="1.3" stroke-linejoin="round"/>` +
    `<ellipse cx="${(-S.w * 0.45).toFixed(1)}" cy="${(S.top * 0.66).toFixed(1)}" rx="3" ry="5.4" fill="#fff" opacity=".42" transform="rotate(28 ${(-S.w * 0.45).toFixed(1)} ${(S.top * 0.66).toFixed(1)})"/>` +
    `<g class="kb-f"><g class="kb-e" fill="${kb_INK}"><ellipse cx="-6.5" cy="${ey}" rx="2.5" ry="3.3"/><ellipse cx="6.5" cy="${ey}" rx="2.5" ry="3.3"/>` +
    `<circle cx="-5.6" cy="${ey - 1.3}" r="1" fill="#fff"/><circle cx="7.4" cy="${ey - 1.3}" r="1" fill="#fff"/></g>` +
    `<path class="kb-hp" d="M-9 ${ey + 1}Q-6.5 ${ey - 3.2} -4 ${ey + 1}M4 ${ey + 1}Q6.5 ${ey - 3.2} 9 ${ey + 1}" fill="none" stroke="${kb_INK}" stroke-width="1.8" stroke-linecap="round" display="none"/>` +
    `<path class="kb-zz" d="M-9 ${ey}Q-6.5 ${ey + 2.2} -4 ${ey}M4 ${ey}Q6.5 ${ey + 2.2} 9 ${ey}" fill="none" stroke="${kb_INK}" stroke-width="1.6" stroke-linecap="round" display="none"/>` +
    `<ellipse cx="-11.5" cy="${ey + 4.6}" rx="3.1" ry="1.9" fill="#ff7f98" opacity=".5"/><ellipse cx="11.5" cy="${ey + 4.6}" rx="3.1" ry="1.9" fill="#ff7f98" opacity=".5"/>` +
    `<path class="kb-ms" d="M-2.7 ${ey + 4.4}Q0 ${ey + 6.9} 2.7 ${ey + 4.4}" fill="none" stroke="${kb_INK}" stroke-width="1.6" stroke-linecap="round"/>` +
    `<ellipse class="kb-mo" cx="0" cy="${ey + 5.6}" rx="1.8" ry="2.2" fill="${kb_INK}" display="none"/>${glasses}</g>` +
    `<g transform="translate(0 ${S.top})"><g class="kb-a">${H.a}<g transform="translate(${H.p[0]} ${H.p[1]})"><g class="kb-a2">${H.b}</g></g></g></g>` +
    `<g class="kb-lap" display="none"><path d="M-13 -1.5h26l-2.2 -13.5h-21.6z" fill="#454c5e"/><path d="M-11.5 -2.8h23l-1.8 -10.8h-19.4z" fill="#5a6378"/><circle cx="0" cy="-8.4" r="1.7" fill="#ffd27a"/><rect x="-16" y="-2.4" width="32" height="3.2" rx="1.6" fill="#6f7891"/></g>` +
    `<g transform="translate(${S.w - 1} ${S.top - 7})"><g class="kb-cog" display="none"><path d="M0 -5.2l1.3 1.6 2-.6.3 2 1.9.9-.9 1.8.9 1.8-1.9.9-.3 2-2-.6L0 5.2l-1.3-1.6-2 .6-.3-2-1.9-.9.9-1.8-.9-1.8 1.9-.9.3-2 2 .6z" fill="#ffd27a" stroke="#c98a2b" stroke-width=".8"/><circle r="1.6" fill="#c98a2b"/></g></g>` +
    `</g></svg>`
}

// ---------- springs + rig ----------
const kb_sp = (x = 0) => ({ x, v: 0, t: x })
function kb_step(s, k, c, dt) { // semi-implicit Euler in ≤ 4 ms substeps: stable for any frame time
  const n = Math.ceil(dt / 0.004)
  if (!n) return
  const h = dt / n
  for (let i = 0; i < n; i++) { s.v += (k * (s.t - s.x) - c * s.v) * h; s.x += s.v * h }
}
function kb_rig(svg, L) {
  const q = (c) => svg.querySelector(c), S = kb_SHAPES[L.shape]
  return { svg, L, S, accK: kb_hat(L.hat, S, L.color).k, body: q('.kb-r'), face: q('.kb-f'), eyes: q('.kb-e'), hp: q('.kb-hp'), zz: q('.kb-zz'),
    ms: q('.kb-ms'), mo: q('.kb-mo'), acc: q('.kb-a'), acc2: q('.kb-a2'), al: q('.kb-arml'), ar: q('.kb-armr'), lap: q('.kb-lap'), cog: q('.kb-cog'), sh: q('.kb-sh'),
    sq: kb_sp(), tilt: kb_sp(), ay: kb_sp(), aR: kb_sp(), a2: kb_sp(), lx: kb_sp(), armL: kb_sp(), armR: kb_sp(), air: kb_sp(),
    ph: Math.random() * 6.28, blinkIn: 0.6 + Math.random() * 3, blink: 0, t: 0, inAir: false, vx: 0, vy: 0, crouch: 0,
    pose: 'idle', mood: null, state: 'done', away: false, last: '' }
}
const kb_SPR = ['sq', 'tilt', 'ay', 'aR', 'a2', 'lx', 'armL', 'armR', 'air', 'blinkIn', 'ph', 't']
function kb_copyRig(a, b) { for (const k of kb_SPR) b[k] = typeof a[k] === 'object' ? { ...a[k] } : a[k] }
const kb_ARMS = { idle: [0, 0], grab: [34, -34], carry: [40, -40], yay: [-128, 128], wave: [0, 135] }
function kb_rigTick(r, dt) {
  r.t += dt
  const T = r.t, rm = kb_rm(), work = r.state === 'working' && !r.away && r.pose === 'idle', gone = r.state === 'gone'
  // targets
  r.air.t = r.inAir ? 1 : 0
  r.sq.t = r.inAir ? Math.min(0.15, Math.abs(r.vy) / 2400) : r.crouch
  r.tilt.t = r.inAir ? kb_clamp(r.vx * 0.014, -13, 13) : 0
  r.ay.t = r.inAir ? kb_clamp(-r.vy * 0.0055, -5, 5) : 0
  r.aR.t = kb_clamp(r.tilt.x * 0.5 - r.vx * 0.011, -18, 18) * r.accK
  r.a2.t = r.aR.x * 1.7
  r.lx.t = kb_clamp(r.vx * 0.004, -2.4, 2.4)
  const arms = kb_ARMS[r.pose] ?? kb_ARMS.idle
  r.armL.t = arms[0]; r.armR.t = arms[1]
  if (work) { r.armL.t = 46 + Math.sin(T * 19) * 9; r.armR.t = -46 + Math.sin(T * 19 + 2.2) * 9 }
  kb_step(r.sq, 430, 12, dt); kb_step(r.tilt, 170, 15, dt); kb_step(r.ay, 260, 8, dt); kb_step(r.aR, 190, 8, dt)
  kb_step(r.a2, 110, 5, dt); kb_step(r.lx, 200, 22, dt); kb_step(r.armL, 320, 19, dt); kb_step(r.armR, 320, 19, dt); kb_step(r.air, 120, 22, dt)
  // idle life: breathing, sway (off for reduced motion and in the air), typing bob
  const live = !rm && !r.inAir, breath = live ? Math.sin(T * (gone ? 1.3 : 2.3) + r.ph) * 0.022 : 0
  const sway = live && !work ? Math.sin(T * 1.05 + r.ph) * 1.6 : 0, bob = work && !rm ? Math.abs(Math.sin(T * 9.5)) * 0.018 : 0
  const sy = 1 + r.sq.x + breath - bob, sx = 1 - r.sq.x * 0.55 - breath * 0.5 + bob * 0.5
  // blink (double blink now and then); closed eyes when asleep (gone)
  r.blinkIn -= dt
  if (r.blinkIn <= 0) { r.blink = 0.13; r.blinkIn = Math.random() < 0.18 ? 0.22 : 2.2 + Math.random() * 3.6 }
  r.blink = Math.max(0, r.blink - dt)
  const eyeS = r.blink > 0 ? 0.12 : 1, ey = r.S.ey
  const mood = gone ? 'sleep' : r.mood, o = r.inAir && r.air.x > 0.5 && mood !== 'happy'
  const f2 = (v) => v.toFixed(2)
  const key = [f2(r.tilt.x + sway), f2(sx), f2(sy), f2(r.ay.x), f2(r.aR.x + sway * 0.7), f2(r.a2.x + sway * 1.4), f2(r.lx.x), f2(r.armL.x), f2(r.armR.x), eyeS, mood, o, work, f2(r.air.x)].join()
  if (key === r.last && !work) return
  r.last = key
  r.body.setAttribute('transform', `rotate(${f2(r.tilt.x + sway)}) scale(${f2(sx)} ${f2(sy)})`)
  r.acc.setAttribute('transform', `translate(0 ${f2(r.ay.x)}) rotate(${f2(r.aR.x + sway * 0.7)})`)
  r.acc2.setAttribute('transform', `rotate(${f2(r.a2.x + sway * 1.4)})`)
  r.face.setAttribute('transform', `translate(${f2(r.lx.x)} 0)`)
  r.eyes.setAttribute('transform', `translate(0 ${ey}) scale(1 ${eyeS}) translate(0 ${-ey})`)
  const sh = r.S.w - 2.5, shy = ey + 7
  r.al.setAttribute('transform', `rotate(${f2(r.armL.x)} ${-sh} ${shy})`)
  r.ar.setAttribute('transform', `rotate(${f2(r.armR.x)} ${sh} ${shy})`)
  r.eyes.setAttribute('display', mood ? 'none' : 'inline')
  r.hp.setAttribute('display', mood === 'happy' ? 'inline' : 'none')
  r.zz.setAttribute('display', mood === 'sleep' ? 'inline' : 'none')
  r.ms.setAttribute('display', o ? 'none' : 'inline'); r.mo.setAttribute('display', o ? 'inline' : 'none')
  r.lap.setAttribute('display', work ? 'inline' : 'none'); r.cog.setAttribute('display', work ? 'inline' : 'none')
  if (work) r.cog.setAttribute('transform', `rotate(${((T * 160) % 360).toFixed(1)})`)
  r.sh.setAttribute('transform', `scale(${f2(sx * (1 - r.air.x * 0.5))} 1)`); r.sh.setAttribute('opacity', f2(1 - r.air.x * 0.85))
}

// ---------- geometry ----------
function kb_rect(el) { const r = el.getBoundingClientRect(); return { x: r.left - kb_R.left, y: r.top - kb_R.top, w: r.width, h: r.height } }
const kb_MW = 60, kb_FX = 30, kb_FY = 60 * 60 / 64 // dock/flyer mascot px, feet offset inside its svg
function kb_feet(svg) { // feet of a dock mascot in #kb coords, clamped into the visible part of the dock strip
  const r = kb_rect(svg), list = kb_rect(kb_q$('#kb .kb-dock-list'))
  return { x: kb_clamp(r.x + kb_FX, list.x + 24, list.x + list.w - 24), y: r.y + kb_FY }
}

/** Scroll only the given box (never #kb/body, which are overflow:hidden but still scrollable from script). */
function kb_reveal(el, box, axis) {
  if (!el || !box) return
  const r = el.getBoundingClientRect(), b = box.getBoundingClientRect(), y = axis === 'y'
  const lo = (y ? r.top - b.top : r.left - b.left) - 10, hi = (y ? r.bottom - b.bottom : r.right - b.right) + 10
  const d = lo < 0 ? lo : hi > 0 ? Math.min(hi, lo) : 0
  if (d) box.scrollBy({ [y ? 'top' : 'left']: d, behavior: kb_rm() ? 'auto' : 'smooth' })
}
function kb_revealCard(el) { kb_reveal(el, el.closest('.kb-list'), 'y'); kb_reveal(el.closest('.kb-col'), kb_q$('#kb .kb-board'), 'x') }

// ---------- data ----------
function kb_root(t) {
  const id = String(t?.agent ?? ''), a = kb_byId.get(id)
  return a?.parent || (id.includes('#') ? id.split('#')[0] : id)
}
function kb_agents() {
  const out = [], seen = new Set(), gone = new Map()
  for (const a of office?.live?.agents ?? []) if (a && !a.parent) { out.push({ id: a.id, title: a.title, ws: a.workspace, state: a.state, type: a.agentType }); seen.add(a.id) }
  for (const t of kb_tasks.values()) {
    const r = kb_root(t)
    if (!r || seen.has(r)) continue
    const at = t.finished ?? t.started ?? t.created ?? 0, g = gone.get(r)
    if (!g || at > g.at) gone.set(r, { id: r, title: t.agentLabel ?? r, ws: t.workspace, state: 'gone', type: t.agentType, at })
  }
  return out.concat([...gone.values()].sort((a, b) => b.at - a.at))
}
const kb_shows = (t) => !kb_filter || kb_filter.has(kb_root(t))

function kb_sync() {
  kb_seen = office
  const ui = office?.config?.ui
  if (!kb_viewTouched && (ui?.view === 'kanban' || ui?.view === 'office') && ui.view !== kb_view) { kb_view = ui.view; kb_applyView() }
  if (!kb_filterTouched) kb_filter = Array.isArray(ui?.kanbanFilter) && ui.kanbanFilter.length ? new Set(ui.kanbanFilter) : null
  kb_byId = new Map((office?.live?.agents ?? []).map((a) => [a?.id, a]))
  const list = Array.isArray(office?.live?.tasks) ? office.live.tasks : [], ids = new Set()
  for (const t of list) {
    if (!t?.id) continue
    ids.add(t.id); kb_tasks.set(t.id, t)
    const st = kb_st(t)
    if (!kb_known.has(t.id)) { kb_shown.set(t.id, st); if (kb_ready) kb_new.add(t.id) }
    kb_known.set(t.id, st)
  }
  for (const id of [...kb_tasks.keys()]) if (!ids.has(id) && !kb_busy.has(id)) {
    kb_tasks.delete(id); kb_known.delete(id); kb_shown.delete(id); kb_cards.get(id)?.remove(); kb_cards.delete(id)
  }
  if (office) kb_ready = true
  kb_theme()
  kb_dock()
  kb_diff()
}

/** Status changes (data vs drawn) → mascot trips; too many at once, or the view hidden → straight to the end state. */
function kb_diff() {
  kb_render(true)
  const moved = []
  for (const t of kb_tasks.values()) if (!kb_busy.has(t.id) && kb_shown.get(t.id) !== kb_st(t)) moved.push(t)
  if (!moved.length) return
  const instant = [], anim = kb_active() && !kb_rm() && moved.length <= 8, jobs = new Map()
  for (const t of moved) {
    const root = kb_root(t), el = kb_cards.get(t.id)
    if (!anim || !el?.isConnected || !kb_slots.has(root)) { instant.push(t); continue }
    const k = [root, t.parentKey ?? t.key, kb_shown.get(t.id), kb_st(t)].join('|')
    if (!jobs.has(k)) jobs.set(k, { root, ids: [] })
    jobs.get(k).ids.push(t.id)
  }
  for (const job of jobs.values()) {
    const q = kb_q.get(job.root) ?? []
    if (q.length >= 2) { for (const id of job.ids) instant.push(kb_tasks.get(id)); continue } // queue full: catch up instantly
    q.push(job); kb_q.set(job.root, q)
    for (const id of job.ids) kb_busy.add(id)
  }
  if (instant.length) {
    for (const t of instant) kb_shown.set(t.id, kb_st(t))
    kb_render(true)
    for (const t of instant) kb_flash(kb_cards.get(t.id))
  }
  for (const root of kb_q.keys()) kb_pump(root)
}
function kb_pump(root) {
  if (kb_run.has(root)) return
  const job = kb_q.get(root)?.shift()
  if (job) kb_run.set(root, kb_trip(job))
}
/** Leaving the view (or a reset): end every trip at its end state. */
function kb_flush() {
  for (const g of kb_run.values()) g.return()
  kb_run.clear(); kb_q.clear(); kb_busy.clear()
  for (const t of kb_tasks.values()) kb_shown.set(t.id, kb_st(t))
}

// ---------- time ----------
function kb_ago(ms) {
  const s = (Date.now() - ms) / 1000
  if (s < 45) return 'vừa xong'
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} phút trước`
  if (s < 86400) return `${Math.round(s / 3600)} giờ trước`
  if (s < 30 * 86400) return `${Math.round(s / 86400)} ngày trước`
  return new Date(ms).toLocaleDateString('vi-VN')
}
function kb_dur(ms) {
  const s = Math.max(0, ms / 1000)
  if (s < 60) return `${Math.round(s)} giây`
  const m = Math.round(s / 60)
  return m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ${m % 60 ? ' ' + (m % 60) + ' phút' : ''}`
}
const kb_abs = (ms) => (ms ? new Date(ms).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '—')

// ---------- cards ----------
function kb_groups() { // parentKey → number of cards in that request (incl. the parent itself)
  const n = new Map()
  for (const t of kb_tasks.values()) if (t.parentKey) n.set(t.parentKey, (n.get(t.parentKey) ?? 1) + 1)
  return n
}
function kb_fill(el, t, st, groups) {
  const kind = kb_KIND[t.kind] ? t.kind : 'code', [kindVi, kc] = kb_KIND[kind], prio = kb_PRIO[t.priority] ? t.priority : 'normal'
  const root = kb_root(t), L = kb_look(root), gk = t.parentKey ?? (groups.has(t.key) ? t.key : null), cancel = t.outcome === 'cancel'
  let time
  if (st === 'done') time = `${kb_ico(cancel ? 'x' : 'check', 12)}<span>${cancel ? 'Huỷ' : 'Xong'} ${kb_ago(t.finished ?? t.created)}</span>${t.started && t.finished ? `<em>${kb_dur(t.finished - t.started)}</em>` : ''}`
  else if (st === 'doing') time = `${kb_ico('clock', 12)}<span>Đang làm ${t.started ? kb_dur(Date.now() - t.started) : ''}</span>`
  else time = `${kb_ico('clock', 12)}<span>${kb_ago(t.created)}</span>`
  const sig = [t.title, t.desc, st, kind, prio, root, t.workspace, gk, groups.get(gk), t.outcome, t.sub, time, L.name].join('\u0001')
  el.style.setProperty('--kc', kc)
  el.style.setProperty('--gc', gk ? ds_hsl(((ds_hash(gk) % 997) * 137.508) % 360, 70, 62) : 'transparent')
  el.className = `kb-card kb-s-${st}` + (gk ? ' kb-g' : '') + (cancel ? ' kb-cancel' : '') + (kb_open.has(t.id) ? ' kb-open' : '') +
    ['kb-hold', 'kb-landed', 'kb-flash'].filter((c) => el.classList.contains(c)).map((c) => ' ' + c).join('')
  el.setAttribute('aria-expanded', String(kb_open.has(t.id)))
  if (el._sig === sig) return
  el._sig = sig
  const ag = kb_byId.get(root), cli = ag?.title ?? t.agentLabel ?? root
  el.innerHTML =
    `<div class="kb-c-top"><span class="kb-kind">${kb_ico(kind, 13)}${kindVi}</span><span class="kb-key">${kb_esc(t.key ?? t.id)}</span>` +
    `<span class="kb-prio kb-p-${prio}" title="${kb_PRIO[prio]}">${kb_ico(prio, 15)}</span></div>` +
    `<h4 class="kb-c-title">${kb_esc(t.title || '(không tiêu đề)')}</h4>` +
    (t.desc ? `<p class="kb-c-desc">${kb_esc(t.desc)}</p>` : '') +
    `<div class="kb-c-tags">${cancel ? '<span class="kb-tag kb-t-cancel">Đã huỷ</span>' : ''}` +
    (gk ? `<span class="kb-tag kb-t-link" title="Cùng yêu cầu ${kb_esc(gk)}">${kb_ico('link', 12)}${kb_esc(gk)}<b>${groups.get(gk) ?? 1} việc</b></span>` : '') +
    (t.workspace ? `<span class="kb-tag" title="Workspace">${kb_ico('folder', 12)}${kb_esc(t.workspace)}</span>` : '') + `</div>` +
    `<div class="kb-c-foot"><span class="kb-who" title="${kb_esc(L.name)} · ${kb_esc(cli)}" style="--lc:${L.color}">${kb_svg(L, 20, 'kb-mini')}<b>${kb_esc(L.name)}</b><span>${kb_esc(cli)}${t.sub ? ' · subagent' : ''}</span></span>` +
    `<span class="kb-time" title="Tạo ${kb_abs(t.created)}">${time}</span></div>` +
    `<div class="kb-c-more">${t.desc ? `<p>${kb_esc(t.desc)}</p>` : ''}<dl>` +
    `<dt>CLI</dt><dd>${kb_esc(cli)}${t.agentType ? ` <span class="kb-dim">(${kb_esc(t.agentType)})</span>` : ''}</dd>` +
    (gk ? `<dt>Yêu cầu</dt><dd>${kb_esc(gk)} · ${groups.get(gk) ?? 1} việc</dd>` : '') +
    `<dt>Tạo</dt><dd>${kb_abs(t.created)}</dd><dt>Bắt đầu</dt><dd>${kb_abs(t.started)}</dd><dt>Kết thúc</dt><dd>${kb_abs(t.finished)}</dd>` +
    (t.started && t.finished ? `<dt>Thời lượng</dt><dd>${kb_dur(t.finished - t.started)}</dd>` : '') +
    (t.outcome ? `<dt>Kết quả</dt><dd>${t.outcome === 'ok' ? 'Hoàn tất' : 'Đã huỷ'}</dd>` : '') + `</dl></div>`
}
function kb_card(t) {
  let el = kb_cards.get(t.id)
  if (!el) {
    el = document.createElement('article')
    el.className = 'kb-card'; el.tabIndex = 0; el.setAttribute('role', 'listitem'); el.dataset.id = t.id
    kb_cards.set(t.id, el)
  }
  return el
}
/** FLIP: measure, change the DOM, then let springs carry every card from where it was to where it now is. */
function kb_flip(fn) {
  if (kb_rm() || !kb_active()) return fn()
  const before = new Map()
  for (const el of kb_cards.values()) if (el.isConnected) before.set(el, el.getBoundingClientRect())
  fn()
  for (const [el, b] of before) {
    if (!el.isConnected || el.classList.contains('kb-hold')) { if (el._f) { el._f = null; el.style.transform = ''; kb_flips.delete(el) } continue }
    const a = el.getBoundingClientRect(), dx = b.left - a.left, dy = b.top - a.top
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue
    el._f ??= { x: kb_sp(), y: kb_sp() }
    el._f.x.x += dx; el._f.y.x += dy
    kb_flips.add(el)
  }
}
function kb_render(flip) {
  const root = kb_q$('#kb')
  if (!root || !kb_active()) return
  const groups = kb_groups(), cols = { todo: [], doing: [], done: [] }, counts = { todo: 0, doing: 0, done: 0 }
  for (const t of kb_tasks.values()) {
    if (!kb_shows(t)) continue
    const st = kb_shown.get(t.id) ?? kb_st(t)
    cols[st].push(t); counts[st]++
  }
  cols.todo.sort((a, b) => (a.created ?? 0) - (b.created ?? 0)) // queue: next up on top
  cols.doing.sort((a, b) => (b.started ?? b.created ?? 0) - (a.started ?? a.created ?? 0))
  cols.done.sort((a, b) => (b.finished ?? b.created ?? 0) - (a.finished ?? a.created ?? 0))
  // keep cards that are being carried in the list even past the "show more" cut
  const doneShow = cols.done.filter((t, i) => i < kb_doneLimit || kb_busy.has(t.id))
  const apply = () => {
    for (const s of kb_COLS) {
      const col = kb_q$(`.kb-col[data-s="${s}"]`, root), list = kb_q$('.kb-list', col), want = s === 'done' ? doneShow : cols[s]
      const keep = new Set()
      want.forEach((t, i) => {
        const el = kb_card(t)
        kb_fill(el, t, s, groups); keep.add(el)
        if (list.children[i] !== el) list.insertBefore(el, list.children[i] ?? null)
      })
      for (const el of [...list.children]) if (!keep.has(el)) el.remove()
      const n = kb_q$('.kb-count', col)
      if (n.textContent !== String(counts[s])) { n.textContent = counts[s].toLocaleString('vi-VN'); if (kb_ready && !kb_rm()) n.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.3,1.6,.5,1)' }) }
      kb_q$('.kb-empty', col).hidden = want.length > 0
      if (s === 'done') {
        const more = kb_q$('.kb-more', col), rest = cols.done.length - doneShow.length
        more.hidden = rest <= 0
        if (rest > 0) more.textContent = `Xem thêm ${Math.min(rest, 40)} thẻ · còn ${rest.toLocaleString('vi-VN')}`
      }
    }
  }
  if (flip) kb_flip(apply); else apply()
  for (const id of kb_new) { // new requests pop into their column
    const el = kb_cards.get(id)
    if (el?.isConnected && !kb_rm()) el.animate([{ opacity: 0, transform: 'translateY(-14px) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.25,1.45,.45,1)' })
  }
  kb_new.clear()
  const all = kb_tasks.size, vis = counts.todo + counts.doing + counts.done
  kb_q$('.kb-total', root).textContent = `${vis.toLocaleString('vi-VN')} thẻ` + (vis !== all ? ` / ${all.toLocaleString('vi-VN')}` : '')
}
function kb_flash(el) { if (el?.isConnected) { el.classList.remove('kb-flash'); void el.offsetWidth; el.classList.add('kb-flash') } }

// ---------- dock ----------
function kb_dock() {
  const list = kb_q$('#kb .kb-dock-list')
  if (!list) return
  const agents = kb_agents(), doing = new Map()
  for (const t of kb_tasks.values()) if (kb_st(t) === 'doing') { const r = kb_root(t); doing.set(r, (doing.get(r) ?? 0) + 1) }
  const keep = new Set()
  agents.forEach((a, i) => {
    let s = kb_slots.get(a.id)
    const L = kb_look(a.id)
    if (!s) {
      const slot = document.createElement('button')
      slot.className = 'kb-agent'; slot.dataset.id = a.id; slot.style.setProperty('--lc', L.color)
      slot.innerHTML = `<span class="kb-seat">${kb_svg(L, kb_MW)}<i class="kb-badge"></i></span><span class="kb-a-txt"><span class="kb-a-row"><b class="kb-a-name"></b><span class="kb-a-st"></span></span><span class="kb-a-cli"></span><span class="kb-a-trait"></span></span>`
      s = { slot, rig: kb_rig(kb_q$('svg', slot), L), sig: '' }
      s.rig.slot = slot
      kb_slots.set(a.id, s)
    }
    keep.add(a.id)
    if (list.children[i] !== s.slot) list.insertBefore(s.slot, list.children[i] ?? null)
    const st = kb_STATE[a.state] ?? kb_STATE.done, n = doing.get(a.id) ?? 0, on = !kb_filter || kb_filter.has(a.id)
    const sig = [a.title, a.ws, a.state, n, on, !!kb_filter].join('|')
    s.rig.state = a.state
    if (sig === s.sig) return
    s.sig = sig
    s.slot.className = `kb-agent kb-st-${st[1]}` + (on ? '' : ' kb-off') + (kb_filter && on ? ' kb-pick' : '') + (s.rig.away ? ' kb-away' : '')
    s.slot.setAttribute('aria-pressed', String(!!kb_filter && on))
    s.slot.title = `${L.name} — ${a.title ?? a.id}${a.ws ? ' · ' + a.ws : ''}\n${L.pers.t}, ${L.flavor}\nBấm để ${!kb_filter ? 'chỉ xem CLI này' : on ? 'bỏ khỏi bộ lọc' : 'thêm vào bộ lọc'}`
    kb_q$('.kb-a-name', s.slot).textContent = L.name
    kb_q$('.kb-a-cli', s.slot).textContent = (a.title ?? a.id) + (a.ws ? ' · ' + a.ws : '')
    kb_q$('.kb-a-trait', s.slot).textContent = `${L.pers.t} · ${L.flavor}`
    kb_q$('.kb-a-st', s.slot).innerHTML = `<i></i>${st[0]}${n ? ` · ${n}` : ''}`
    kb_q$('.kb-a-st', s.slot).title = n ? `${n} thẻ đang làm` : ''
    kb_q$('.kb-badge', s.slot).textContent = a.state === 'blocked' ? '!' : a.state === 'waiting' ? '?' : a.state === 'gone' ? 'z' : ''
  })
  for (const [id, s] of kb_slots) if (!keep.has(id) && !kb_run.has(id)) { s.slot.remove(); kb_slots.delete(id) }
  const live = agents.filter((a) => a.state !== 'gone'), work = live.filter((a) => a.state === 'working').length
  kb_q$('#kb .kb-dock-n').innerHTML = `<b>${live.length}</b> CLI`
  kb_q$('#kb .kb-dock-sum').textContent = `${work} đang làm · ${live.length - work} rảnh` + (agents.length > live.length ? ` · ${agents.length - live.length} đã đóng` : '')
  // filter strip in the toolbar
  const f = kb_q$('#kb .kb-filter')
  f.innerHTML = kb_filter
    ? `<span class="kb-chip kb-on">${kb_ico('board', 13)}Đang lọc ${kb_filter.size}/${agents.length} CLI</span><button class="kb-chip kb-clear" type="button">${kb_ico('x', 12)}Bỏ lọc</button>`
    : `<span class="kb-chip kb-on">${kb_ico('board', 13)}Tất cả CLI</span><span class="kb-hint">Bấm mascot để lọc theo CLI</span>`
}
function kb_toggleFilter(id) {
  const all = kb_agents().map((a) => a.id)
  let f = kb_filter ? new Set(kb_filter) : null
  if (!f) f = new Set([id])
  else if (f.has(id)) f.delete(id)
  else f.add(id)
  if (!f.size || f.size === all.length) f = null
  kb_setFilter(f)
}
function kb_setFilter(f) {
  kb_filter = f; kb_filterTouched = true
  kb_saveUi({ kanbanFilter: f ? [...f] : null })
  kb_flush() // trips of now-hidden cards would carry ghosts
  kb_dock(); kb_render(true)
}
function kb_saveUi(patch) {
  if (readOnly || !office?.config) return // read-only: the choice stays in memory
  office.config.ui = { ...(office.config.ui ?? {}), ...patch }
  ft_markDirty()
}

// ---------- particles (one-shot, WAAPI on transform/opacity) ----------
function kb_fx(cls, x, y, frames, ms, css = '') {
  if (kb_rm()) return
  const e = document.createElement('i')
  e.className = cls; e.style.cssText = `left:${x}px;top:${y}px;${css}`
  kb_q$('#kb .kb-fly').append(e)
  e.animate(frames, { duration: ms, easing: 'cubic-bezier(.15,.7,.3,1)', fill: 'forwards' }).onfinish = () => e.remove()
}
function kb_dust(x, y, k) {
  const n = k > 3 ? 7 : 5
  for (let i = 0; i < n; i++) {
    const s = (i / (n - 1)) * 2 - 1, dx = s * (14 + k * 4), dy = -4 - Math.random() * 6, sz = 4 + Math.random() * 4
    kb_fx('kb-dust', x, y, [{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 0.85 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.3)`, opacity: 0 }], 420 + Math.random() * 160, `width:${sz}px;height:${sz}px`)
  }
}
function kb_sparkle(el, cancel) {
  const r = kb_rect(el)
  if (cancel) { kb_dust(r.x + r.w / 2, r.y + r.h / 2, 2); return }
  const cols = ['#ffd27a', '#7ee2a8', '#ffffff', '#9fc8ff']
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.random() * 0.3, d = 26 + Math.random() * 30
    const x = r.x + r.w / 2 + Math.cos(a) * r.w * 0.38, y = r.y + r.h / 2 + Math.sin(a) * r.h * 0.42
    kb_fx('kb-spark', x, y, [{ transform: 'translate(-50%,-50%) scale(0) rotate(0deg)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d}px)) scale(1) rotate(90deg)`, opacity: 1, offset: 0.55 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d * 1.3}px), calc(-50% + ${Math.sin(a) * d * 1.3}px)) scale(.2) rotate(160deg)`, opacity: 0 }], 760 + Math.random() * 240, `color:${cols[i % 4]}`)
  }
}

// ---------- the trip: dock → card → new column → dock ----------
function kb_flyer(root) {
  const s = kb_slots.get(root), L = s.rig.L, el = document.createElement('div')
  el.className = 'kb-flyer'; el.innerHTML = kb_svg(L, kb_MW)
  kb_q$('#kb .kb-fly').append(el)
  const f = { el, rig: kb_rig(el.firstChild, L), x: 0, y: 0, sp: L.pers.sp, hop: L.pers.hop }
  f.rig.state = 'done'
  kb_flyers.add(f)
  return f
}
function* kb_wait(s) { let t = 0; while (t < s) t += yield }
function* kb_crouch(f, s = 0.13) { // anticipation: squash down, then spring up into the stretch
  f.rig.crouch = -0.19
  yield* kb_wait(s / f.sp)
  f.rig.crouch = 0; f.rig.sq.v += 4.6; f.rig.ay.v += 46
}
function kb_land(f, k) {
  const r = f.rig
  r.sq.v -= k; r.ay.v += k * 24; r.a2.v += (Math.random() < 0.5 ? -1 : 1) * 120 * k
  if (k > 1.5) kb_dust(f.x, f.y, k)
}
function* kb_jump(f, to, h, dur) { // ballistic-looking arc to a (possibly moving) target; stretch in the air, squash on landing
  const ax = f.x, ay = f.y
  let b = to()
  const dist = Math.hypot(b.x - ax, b.y - ay)
  dur ??= kb_clamp(0.3 + dist / 1500, 0.34, 0.8) / f.sp
  h ??= kb_clamp(34 + dist * 0.2, 40, 150) * f.hop
  const r = f.rig
  r.inAir = true
  let t = 0, px = ax, py = ay
  while (t < dur) {
    const dt = yield
    if (!dt) continue
    t = Math.min(dur, t + dt); b = to()
    const u = t / dur, e = u * u * (3 - 2 * u) * 0.4 + u * 0.6
    f.x = ax + (b.x - ax) * e; f.y = ay + (b.y - ay) * e - h * 4 * u * (1 - u)
    r.vx = (f.x - px) / dt; r.vy = (f.y - py) / dt; px = f.x; py = f.y
  }
  r.inAir = false
  kb_land(f, kb_clamp(r.vy / 170, 1, 5))
  r.vx = r.vy = 0
}
function kb_clone(el, i, f) {
  const r = kb_rect(el), c = el.cloneNode(true)
  c.classList.add('kb-clone'); c.removeAttribute('tabindex'); c.removeAttribute('role'); c.style.width = r.w + 'px'; c.style.zIndex = String(10 - i)
  c.style.transform = `translate3d(${r.x}px, ${r.y}px, 0)`
  kb_q$('#kb .kb-fly').append(c)
  el.classList.add('kb-hold')
  if (el._f) { el._f = null; el.style.transform = ''; kb_flips.delete(el) }
  const o = { el, c, f, i, w: r.w, px: kb_sp(r.x), py: kb_sp(r.y), rot: kb_sp(0), lift: kb_sp(0), free: false, delay: 0, prev: null }
  kb_clones.add(o)
  return o
}
function kb_unclone(o) { o.c.remove(); o.el.classList.remove('kb-hold'); kb_clones.delete(o) }
function kb_cloneTick(o, dt) {
  let tx, ty, k = 360, c = 24
  if (o.free) {
    if (o.delay > 0) { o.delay -= dt; tx = o.px.t; ty = o.py.t } else { const r = kb_rect(o.el); tx = r.x; ty = r.y; k = 240; c = 17 }
  } else if (!o.prev) { tx = o.f.x - o.w * 0.72; ty = o.f.y - 9 - o.lift.x * 4 }
  else { tx = o.prev.px.x + 7; ty = o.prev.py.x + 6; k = 150; c = 14 }
  o.px.t = tx; o.py.t = ty
  o.rot.t = o.free ? 0 : kb_clamp((tx - o.px.x) * 0.09, -9, 9) - 1.8 * o.lift.x + o.i * 2.4
  kb_step(o.px, k, c, dt); kb_step(o.py, k, c, dt); kb_step(o.rot, 200, 15, dt); kb_step(o.lift, 210, 20, dt)
  o.c.style.transform = `translate3d(${o.px.x.toFixed(1)}px, ${o.py.x.toFixed(1)}px, 0) rotate(${o.rot.x.toFixed(2)}deg) scale(${(1 + o.lift.x * 0.035).toFixed(4)})`
  o.c.classList.toggle('kb-lifted', o.lift.t > 0.5)
}
function* kb_trip(job) {
  const dock = kb_slots.get(job.root), clones = []
  let f = null, departed = false
  try {
    const els = job.ids.map((id) => kb_cards.get(id)).filter((e) => e?.isConnected)
    if (!dock || !els.length) return
    f = kb_flyer(job.root)
    const home = () => kb_feet(dock.rig.svg)
    Object.assign(f, home())
    kb_copyRig(dock.rig, f.rig)
    dock.rig.away = true; dock.slot.classList.add('kb-away')
    if ((kb_q.get(job.root)?.length ?? 0) > 0) f.sp *= 1.35 // more work waiting: hurry
    const lead = els[0], grip = () => { const r = kb_rect(lead); return { x: r.x + r.w * 0.72, y: r.y + 9 } }
    kb_reveal(dock.slot, dock.slot.parentElement, 'x'); kb_revealCard(lead)
    // 1. anticipation + jump down onto the card
    yield* kb_crouch(f)
    yield* kb_jump(f, grip)
    yield* kb_wait(0.07 / f.sp)
    // 2. grab: arms down, the card dips on contact then lifts with a shadow and a slight tilt
    f.rig.pose = 'grab'
    yield* kb_wait(0.09 / f.sp)
    els.forEach((el, i) => clones.push(kb_clone(el, i, f)))
    clones.forEach((o, i) => { o.prev = clones[i - 1] ?? null; o.lift.t = 1 })
    clones[0].py.v += 120; f.rig.sq.v -= 1.6
    yield* kb_wait(0.24 / f.sp)
    // 3. hop across, dragging the card: the old column closes the gap and the landing slot opens (FLIP)
    for (const id of job.ids) { const t = kb_tasks.get(id); if (t) kb_shown.set(id, kb_st(t)) }
    departed = true
    kb_render(true)
    f.rig.pose = 'carry'
    kb_revealCard(lead)
    let b = grip()
    const n = kb_clamp(Math.round(Math.hypot(b.x - f.x, b.y - f.y) / 190), 1, 4)
    for (let i = 0; i < n; i++) {
      b = grip()
      const sx = f.x, sy = f.y, k = 1 / (n - i), mid = { x: sx + (b.x - sx) * k, y: sy + (b.y - sy) * k }
      const leg = Math.hypot(mid.x - sx, mid.y - sy)
      yield* kb_crouch(f, 0.07)
      yield* kb_jump(f, i === n - 1 ? grip : () => mid, (26 + leg * 0.08) * f.hop, kb_clamp(0.24 + leg / 1600, 0.26, 0.5) / f.sp)
    }
    // 4. drop: the card settles into its slot with a little overshoot; sparkle when it lands in Done
    f.rig.pose = 'idle'
    clones.forEach((o, i) => { o.free = true; o.delay = i * 0.07; o.lift.t = 0; o.py.v -= 60 })
    f.rig.sq.v -= 1.2
    yield* kb_wait(0.34 + clones.length * 0.07)
    for (const o of clones) kb_unclone(o)
    clones.length = 0
    const t0 = kb_tasks.get(job.ids[0]), done = kb_shown.get(job.ids[0]) === 'done', cancel = t0?.outcome === 'cancel'
    for (const el of els) { el.classList.remove('kb-landed'); void el.offsetWidth; el.classList.add('kb-landed') }
    if (done) kb_sparkle(lead, cancel)
    if (done && !cancel) { // 5a. a happy hop on the spot
      f.rig.mood = 'happy'; f.rig.pose = 'yay'
      const spot = { x: f.x, y: f.y }
      yield* kb_crouch(f, 0.08)
      yield* kb_jump(f, () => spot, 22 * f.hop, 0.3 / f.sp)
      yield* kb_wait(0.12)
    } else yield* kb_wait(0.18)
    f.rig.pose = 'idle'
    yield* kb_wait(0.1)
    f.rig.mood = null
    // 5b. back to the dock slot and settle
    yield* kb_crouch(f)
    yield* kb_jump(f, home)
    yield* kb_wait(0.05)
  } finally {
    for (const o of clones) kb_unclone(o)
    if (!departed) for (const id of job.ids) { const t = kb_tasks.get(id); if (t) kb_shown.set(id, kb_st(t)) }
    for (const id of job.ids) kb_busy.delete(id)
    if (f) { kb_copyRig(f.rig, dock.rig); f.el.remove(); kb_flyers.delete(f) }
    if (dock) { dock.rig.away = false; dock.slot.classList.remove('kb-away'); dock.rig.last = '' }
    kb_diffSoon = true // the data may have moved on while we travelled
  }
}

// ---------- frame loop ----------
function kb_loop(now) {
  requestAnimationFrame(kb_loop)
  const raw = kb_t0 ? Math.min(0.05, (now - kb_t0) / 1000) : 0.016
  kb_t0 = now
  try {
    if (office !== kb_seen) kb_sync()
    if (!kb_active()) return
    const dt = raw * kb_dbg.speed, R = kb_q$('#kb').getBoundingClientRect()
    kb_R = { left: R.left, top: R.top }
    if (now - kb_tick > 20000) { kb_tick = now; kb_render(false) } // relative times
    for (const [root, g] of kb_run) if (g.next(dt).done) { kb_run.delete(root); kb_pump(root) }
    if (kb_diffSoon) { kb_diffSoon = false; kb_diff() }
    for (const s of kb_slots.values()) if (!s.rig.away) kb_rigTick(s.rig, dt)
    for (const f of kb_flyers) { kb_rigTick(f.rig, dt); f.el.style.transform = `translate3d(${(f.x - kb_FX).toFixed(1)}px, ${(f.y - kb_FY).toFixed(1)}px, 0)` }
    for (const o of kb_clones) kb_cloneTick(o, dt)
    for (const el of kb_flips) {
      const s = el._f
      if (!s) { kb_flips.delete(el); continue }
      kb_step(s.x, 300, 29, dt); kb_step(s.y, 300, 29, dt)
      if (Math.abs(s.x.x) + Math.abs(s.y.x) < 0.3 && Math.abs(s.x.v) + Math.abs(s.y.v) < 4) { el._f = null; el.style.transform = ''; kb_flips.delete(el) }
      else el.style.transform = `translate3d(${s.x.x.toFixed(1)}px, ${s.y.x.toFixed(1)}px, 0)`
    }
  } catch (e) { console.warn('kanban:', e) }
}

// ---------- view switch + theme ----------
function kb_applyView() {
  const on = kb_active(), root = kb_q$('#kb')
  if (!root) return
  if (on && typeof ft_editing !== 'undefined' && ft_editing && typeof ft_setEdit === 'function') ft_setEdit(false)
  document.body.classList.toggle('kb-on', on)
  root.hidden = !on
  for (const b of document.querySelectorAll('.kb-seg button')) b.setAttribute('aria-pressed', String(b.dataset.v === kb_view))
  if (on) { kb_theme(); kb_dock(); kb_render(false) }
}
function kb_setView(v) {
  if (v === kb_view) return
  if (v !== 'kanban') kb_flush()
  kb_view = v; kb_viewTouched = true
  kb_saveUi({ view: v })
  kb_applyView()
}
function kb_theme() { // light when Orca's background is light (reads the resolved --bg through a probe)
  const root = kb_q$('#kb')
  if (!root) return
  const p = kb_q$('.kb-probe', root) ?? root.appendChild(Object.assign(document.createElement('i'), { className: 'kb-probe' }))
  const c = getComputedStyle(p).backgroundColor, m = c.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0]
  const light = /^okl/.test(c) ? m[0] > (m[0] > 1 ? 60 : 0.6) : 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2] > 150
  root.classList.toggle('kb-light', light)
}

function kb_init() {
  const root = kb_q$('#kb'), name = kb_q$('#name')
  if (!root || !name) return
  const seg = document.createElement('span'), sep = document.createElement('span')
  seg.className = 'kb-seg'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Chế độ xem')
  seg.innerHTML = `<button class="btn" type="button" data-v="office" title="Văn phòng 3D">${typeof icon === 'function' ? icon('room') : ''}<span class="ft-lbl">Văn phòng</span></button>` +
    `<button class="btn" type="button" data-v="kanban" title="Bảng Kanban: To-do / In-progress / Done">${kb_ico('board', 18, 'ico')}<span class="ft-lbl">Kanban</span></button>`
  sep.className = 'sep kb-sep'
  name.after(sep, seg)
  seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) kb_setView(b.dataset.v) })
  // cards: click / Enter / Space expands details (FLIP keeps the column smooth)
  const toggle = (el) => {
    const id = el.dataset.id
    kb_flip(() => { kb_open.has(id) ? kb_open.delete(id) : kb_open.add(id); el.classList.toggle('kb-open', kb_open.has(id)); el.setAttribute('aria-expanded', String(kb_open.has(id))) })
  }
  const board = kb_q$('.kb-board', root)
  board.addEventListener('click', (e) => {
    if (e.target.closest('.kb-more')) { kb_doneLimit += 40; kb_render(true); return }
    const el = e.target.closest('.kb-card'); if (el && !el.classList.contains('kb-hold')) toggle(el)
  })
  board.addEventListener('keydown', (e) => {
    const el = e.target.closest?.('.kb-card')
    if (!el || e.target !== el) return
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(el) }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); (e.key === 'ArrowDown' ? el.nextElementSibling : el.previousElementSibling)?.focus() }
  })
  const dock = kb_q$('.kb-dock-list', root)
  dock.addEventListener('click', (e) => { const s = e.target.closest('.kb-agent'); if (s) kb_toggleFilter(s.dataset.id) })
  dock.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { dock.scrollLeft += e.deltaY; e.preventDefault() } }, { passive: false })
  kb_q$('.kb-toolbar', root).addEventListener('click', (e) => { if (e.target.closest('.kb-clear')) kb_setFilter(null) })
  // the floating #bar can wrap to several rows: keep the board right under it
  const bar = kb_q$('#bar'), fit = () => root.style.setProperty('--kb-top', Math.round(bar.getBoundingClientRect().bottom + 10) + 'px')
  new ResizeObserver(fit).observe(bar); fit()
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', kb_theme)
  kb_applyView()
  requestAnimationFrame(kb_loop)
}
