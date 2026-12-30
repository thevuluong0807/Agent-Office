// Chủ sở hữu: Kanban-Agent. Chế độ xem Kanban (dev/KANBAN.md), vòng 1.6: sidebar agent + thanh KPI + 4 cột To-do / In-progress / Kiểm tra / Done,
// thẻ checklist (check), tương tác phụ của mascot rảnh (kb_amb*), tua lại lịch sử (kb_rp*).
// Chỉ ĐỌC office.live (tasks, agents). Chỉ ghi config.ui.view / kanbanFilter / liveliness (ft_markDirty, bỏ qua khi readOnly).
// Hợp đồng cung cấp: kb_init() (90-boot gọi một lần), kb_active() (draw() bỏ 3D khi true). Mọi tên top-level: tiền tố kb_.
// Chuyển động: một vòng rAF (kb_loop), lò xo tắt dần trên transform/opacity; chuyến của mascot là generator (kb_trip),
// mỗi chặng chọn một phong cách (calm / rush / chill / brake / slide) theo tính cách agent + PRNG gieo theo chuyến.

const kb_dbg = { speed: 1, style: null } // tests: speed 0 = freeze; style = force one motion style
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
const kb_hide = new Set() // sub cards waiting for their split burst (not drawn yet)
const kb_splitNew = [] // new sub-task ids (sub + from) since the last diff
const kb_out = new Set() // mascots (mid) currently flying: not seated anywhere
let kb_seats = new Map(), kb_sitOf = new Map(), kb_seatSig = '' // mid → seat task id; task id → { mid } (seated) | { same: key }
let kb_splitInfo = new Map(), kb_chkInfo = new Map() // request key → { n, d } sub cards split from it / done; same for its checklist items
let kb_att = new Set() // checklist card ids drawn right under their request
let kb_doneLimit = 40, kb_byId = new Map(), kb_R = { left: 0, top: 0 }, kb_t0 = 0, kb_tick = 0, kb_diffSoon = false, kb_uid = 0
const kb_COLS = ['todo', 'doing', 'review', 'done']
const kb_WORKING = (s) => s === 'doing' || s === 'review' // a mascot sits on these
const kb_rmq = window.matchMedia?.('(prefers-reduced-motion: reduce)'), kb_rm = () => !!kb_rmq?.matches // one MediaQueryList: a fresh matchMedia() per call forced a style flush mid-frame (rigs call this every frame)
const kb_q$ = (s, el = document) => el.querySelector(s)
const kb_esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const kb_clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const kb_st = (t) => (kb_COLS.includes(t?.status) ? t.status : 'todo')
let kb_rp = null // replay state (null = live)
const kb_now = () => (kb_rp ? kb_rp.t : Date.now()) // board clock: virtual while replaying

function kb_active() { return kb_view === 'kanban' }

// ---------- icons (24×24 stroke) ----------
const kb_I = {
  board: '<rect x="3" y="4" width="5" height="16" rx="1.6"/><rect x="9.5" y="4" width="5" height="11" rx="1.6"/><rect x="16" y="4" width="5" height="7" rx="1.6"/>',
  bot: '<rect x="4.5" y="8" width="15" height="11.5" rx="4"/><path d="M12 4.6V8M9.4 13.4v.2M14.6 13.4v.2M2.5 12.5v3M21.5 12.5v3"/><circle cx="12" cy="3.8" r="1.1"/>',
  ui: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18M9 9v11"/>',
  code: '<path d="M8.5 7L4 12l4.5 5M15.5 7L20 12l-4.5 5M13.5 5l-3 14"/>',
  fix: '<path d="M9 7.5a3 3 0 0 1 6 0"/><rect x="7" y="7.5" width="10" height="11.5" rx="5"/><path d="M12 11.5v7.5M3.5 13H7M17 13h3.5M5 8l2.5 2M19 8l-2.5 2M5 19.5l2.5-2M19 19.5l-2.5-2"/>',
  docs: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  test: '<path d="M9.5 3h5M10 3v6L4.8 18.2A2 2 0 0 0 6.5 21h11a2 2 0 0 0 1.7-2.8L14 9V3"/><path d="M7.5 15h9"/>',
  research: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.8-4.8"/>',
  ops: '<path d="M12 3c3.6 2 5.2 5.6 5.2 9.2L14.8 15H9.2l-2.4-2.8C6.8 8.6 8.4 5 12 3z"/><circle cx="12" cy="9.6" r="1.8"/><path d="M9.4 15.4l-2.2 4.2 3.2-1.4M14.6 15.4l2.2 4.2-3.2-1.4"/>',
  chat: '<path d="M4 5.5h16v10.5H10.5L6 19.5V16H4z"/>',
  bolt: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  check: '<path d="M4.5 12.5l5 5 10-11"/>',
  review: '<rect x="5" y="4" width="14" height="17" rx="2.2"/><path d="M9 4V3h6v1M8.5 11l2 2 4-4.2M8.5 17h7"/>',
  replay: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/><path d="M12 8v4l2.6 1.6"/>',
  box: '<rect x="4.5" y="4.5" width="15" height="15" rx="3.5"/>',
  checkc: '<circle cx="12" cy="12" r="9"/><path d="M8 12.4l2.7 2.7L16.2 9.4"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
}
const kb_ico = (k, s = 14, cls = '') => `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${(36 / s).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${kb_I[k] ?? ''}</svg>`
// kind → [label, colour, verb used in the "doing now" mix]
const kb_KIND = { ui: ['Giao diện', '#b07cf2', 'làm giao diện'], code: ['Code', '#5aa2ff', 'viết code'], fix: ['Sửa lỗi', '#ff6b6b', 'sửa lỗi'],
  docs: ['Tài liệu', '#38c3d3', 'viết tài liệu'], test: ['Kiểm thử', '#78cf55', 'kiểm thử'], research: ['Phân tích', '#efbd45', 'phân tích'],
  ops: ['Vận hành', '#e3975a', 'vận hành'], chat: ['Trao đổi', '#f07ab8', 'trao đổi'] }
const kb_PRIO = { high: ['Ưu tiên cao', 3], normal: ['Ưu tiên thường', 2], low: ['Ưu tiên thấp', 1] }
const kb_STATE = { working: ['Đang làm', 'work'], blocked: ['Cần duyệt', 'block'], waiting: ['Chờ bạn', 'wait'], meeting: ['Đang họp', 'work'], done: ['Rảnh', 'idle'], gone: ['Đã đóng', 'gone'] }
const kb_statusIco = (st, cancel) => st === 'done'
  ? `<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="${cancel ? '#8b8898' : 'var(--kb-done)'}"/>${cancel ? '<path d="M5.5 5.5l5 5M10.5 5.5l-5 5" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>' : '<path d="M4.8 8.2l2.2 2.2 4.2-4.6" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'}</svg>`
  : st === 'review' ? '<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="var(--kb-review)" stroke-width="1.6"/><path d="M8 3.6A4.4 4.4 0 1 1 3.6 8H8z" fill="var(--kb-review)"/></svg>'
  : st === 'doing' ? '<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="var(--kb-doing)" stroke-width="1.6"/><path d="M8 3.6A4.4 4.4 0 0 1 8 12.4z" fill="var(--kb-doing)"/></svg>'
    : '<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".55"/></svg>'
const kb_prioIco = (p) => { const n = kb_PRIO[p]?.[1] ?? 2; return `<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">${[0, 1, 2].map((i) => `<rect x="${1 + i * 4.4}" y="${9 - i * 3.2}" width="3" height="${4 + i * 3.2}" rx="1" fill="currentColor" opacity="${i < n ? 1 : 0.25}"/>`).join('')}</svg>` }

// ---------- mascot identity (vòng 1.7): flat 2D stickers — bold outline, solid fills, at most one flat shadow tone ----------
// viewBox -32 -60 64 66, feet at (0,0). Views: 0 = front (sidebar, minis), 1 = 2/3 view facing LEFT (seats, flyers; a flyer mirrors when it travels right).
// Layers: body (outline + fill + tone + under-accessories) · face (ONE expression) · over (glasses, hats, headphones…). A seat stacks one static face SVG
// per expression it needs and swaps them with CSS opacity; nothing inside an SVG is ever animated.
// Family geometry: d = body paths (one union outline), back = outlined parts behind the body, deco = inner details, top/hw/hx = head top, half width, centre x;
// ey = eye line, fx = face centre x, w = half body width, ink = face colour, ears = silhouette ears (hats that fit between them only).
const kb_FAM = {
  ghost: (v) => ({ d: [v ? 'M-18 -4L-19 -27C-19 -41 -10 -48 0 -48C11 -48 19 -40 19 -26L20 -9Q24 -3 29 -4Q26 1 18 0Q14 2 10 -1Q6 2 2 -1Q-3 2 -7 -1Q-11 2 -14 -1Q-17 1 -18 -4Z'
    : 'M-19 -3L-19 -27C-19 -41 -10 -48 0 -48C10 -48 19 -41 19 -27L19 -3Q15 1 11 -2Q7 1 3 -2Q-1 1 -5 -2Q-9 1 -13 -2Q-16 1 -19 -3Z'], top: -48, hw: 14, ey: -29, w: 19 }),
  bug: (v) => ({ // pixel beetle: stepped dome shell, seam, spots, stubby legs, pixel antennae (original design)
    d: ['M-12 -40H12V-36H16V-32H20V-8H16V-4H-16V-8H-20V-32H-16V-36H-12Z'],
    back: (v ? [[-17, -5], [-8, -4], [5, -5], [13, -4]] : [[-15, -5], [-6, -5], [2, -5], [11, -5]]).map(([x, y]) => `M${x} ${y}h4v${-y}h-4Z`),
    lines: v ? ['M-10 -40V-45H-14V-49', 'M0 -40V-46H-3V-50'] : ['M-6 -40V-45H-10V-49', 'M6 -40V-45H10V-49'],
    tone: 'M12 -70H40V10H12ZM-40 -8H40V10H-40Z', deco: (c, ol) => `<path d="M${v ? 6 : 0} -40V-4" stroke="${ol}" stroke-width="1.6"/><rect x="${v ? 9 : 6}" y="-20" width="4" height="4" fill="${shade(c, 0.78)}"/><rect x="${v ? -16 : -12}" y="-14" width="4" height="4" fill="${shade(c, 0.78)}"/>`,
    top: -40, hw: 13, ey: -25, w: 20, px: 1 }),
  robot: (v) => ({
    d: [v ? 'M-19 -38Q-19 -44 -13 -44H11Q17 -44 17 -38V-10Q17 -4 11 -4H-13Q-19 -4 -19 -10Z' : 'M-18 -38Q-18 -44 -12 -44H12Q18 -44 18 -38V-10Q18 -4 12 -4H-12Q-18 -4 -18 -10Z',
      v ? 'M-12 -5h6v5h-6ZM4 -5h6v5h-6Z' : 'M-12 -5h7v5h-7ZM5 -5h7v5h-7Z'],
    back: v ? ['M15 -42L22 -39V-9L15 -6Z'] : ['M-21 -30h4v9h-4ZM17 -30h4v9h-4Z'],
    tone: 'M12 -70H40V10H12Z', deco: (c) => `<rect x="${v ? -18 : -13}" y="-38" width="${v ? 24 : 26}" height="20" rx="5" fill="#232836"/>`,
    top: -44, hw: 15, ey: -28, w: 18, fx: -6, hx: -1, ink: '#9ff3ff' }),
  blob: (v) => ({ d: [v ? 'M-24 -5C-25 -23 -14 -37 -1 -37C13 -37 23 -23 22 -5C21.6 -0.6 16 0 0 0C-17 0 -23.6 -0.6 -24 -5Z'
    : 'M-23 -4.5C-24.5 -22 -13.5 -37 0 -37C13.5 -37 24.5 -22 23 -4.5C22.6 -0.6 16 0 0 0C-16 0 -22.6 -0.6 -23 -4.5Z'], top: -37, hw: 15, ey: -20, w: 23, fx: -6 }),
  cat: (v) => ({ d: [v ? 'M-19 -4C-21.5 -18 -20 -31 -16.5 -37.5L-17 -45.5Q-16.5 -48 -14.5 -46.5L-9 -41.8C-4 -43 1 -43 5 -41.8L12 -47Q14.5 -48.5 15 -46L15.5 -37.5C20 -31 21.5 -18 19 -4C17 0.6 -17 0.6 -19 -4Z'
    : 'M-19 -4C-21.5 -18 -20 -31 -16 -37.5L-15.5 -46Q-15 -48.5 -12.8 -47L-6.5 -41.6C-2.2 -42.6 2.2 -42.6 6.5 -41.6L12.8 -47Q15 -48.5 15.5 -46L16 -37.5C20 -31 21.5 -18 19 -4C17 0.6 -17 0.6 -19 -4Z'],
    back: [v ? 'M15 -6C26 -6 31 -14 28 -24C27 -28 23 -27 24 -23C26 -16 23 -11 15 -11Z' : 'M15 -5C24 -5 27 -11 25 -18C24 -21 21 -20 22 -17C23 -12 20 -9 15 -9Z'],
    deco: (c) => `<path d="${v ? 'M-14 -42.5l-.4 -3 3.4 2.6ZM10.5 -42.4l2.6 -2.8 .5 3.6Z' : 'M-12.6 -42.6l-.2 -3 3.2 2.4ZM12.6 -42.6l.2 -3 -3.2 2.4Z'}" fill="#ff9fb6"/>`, top: -42, hw: 11, ey: -25, w: 20, ears: 1 }),
  cloud: (v) => ({ d: [v ? 'M-17 0C-25 0 -27 -10 -21 -14C-25 -23 -17 -30 -10 -27C-7 -37 6 -40 11 -32C18 -36 27 -29 23 -20C30 -16 28 -1 20 0Z'
    : 'M-18 0C-26 0 -28 -10 -22 -14C-27 -22 -20 -31 -12 -28C-10 -38 4 -42 10 -33C17 -37 26 -30 22 -21C29 -18 27 -1 19 0Z'], top: -38, hw: 12, hx: -1, ey: -18, w: 24, fx: -7 }),
  bean: (v) => ({ d: [v ? 'M-1 -46C13 -46 21 -35 21 -20C21 -6 13 0 1 0C-12 0 -19 -4 -19 -12C-19 -17 -16 -19 -17 -24C-18 -36 -12 -46 -1 -46Z'
    : 'M0 -46C13.5 -46 21 -34 21 -19.5C21 -5.5 13.5 0 0 0C-13.5 0 -21 -5.5 -21 -19.5C-21 -34 -13.5 -46 0 -46Z'], top: -46, hw: 14, ey: -28, w: 21 }),
  dino: (v) => ({ d: [v ? 'M-16 -3C-19 -12 -19 -20 -18 -25C-25 -26 -29 -30 -28 -35C-27 -42 -18 -45 -8 -45C6 -45 16 -38 18 -26C20 -16 19 -6 16 -3C12 1 -12 1 -16 -3Z'
    : 'M-18 -3C-21 -16 -20 -30 -14 -38C-9 -45 9 -45 14 -38C20 -30 21 -16 18 -3C14 1 -14 1 -18 -3Z'],
    back: v ? ['M14 -13C22 -13 28 -8 31 -1C25 -2 19 -3 14 -4Z', 'M2 -44L7 -50L9 -43Z', 'M9 -41L16 -45L15 -37Z', 'M14 -35L21 -36L17 -29Z']
      : ['M14 -9C20 -9 24 -6 26 -1C22 -2 18 -3 14 -4Z', 'M-8 -42L-6 -49L-2 -43Z', 'M-3 -43L0 -51L3 -43Z', 'M2 -43L6 -49L8 -42Z'],
    backFill: 'tone', deco: () => (v ? '<path d="M-27 -36.5h1.6M-24.5 -37.5h1.4" stroke="#2b2238" stroke-width="1.5" stroke-linecap="round"/>' : ''),
    top: -44, hw: 13, hx: v ? -6 : 0, ey: v ? -34 : -28, w: 19, fx: -14 }),
  bunny: (v) => ({ d: [v ? 'M-19 -4C-21.5 -19 -18 -32 -11 -37.5C-12 -51 -2 -57 -1.4 -43C0.6 -43.4 2.4 -43.4 4.4 -42.4C9 -55 18 -50 12 -37C18 -32 21.5 -19 19 -4C17 0.6 -17 0.6 -19 -4Z'
    : 'M-19 -4C-21.5 -19 -18 -32 -11 -37.5C-14 -50 -6 -57 -3.4 -42.8C-1 -43.4 1 -43.4 3.4 -42.8C6 -57 14 -50 11 -37.5C18 -32 21.5 -19 19 -4C17 0.6 -17 0.6 -19 -4Z'],
    deco: () => `<path d="${v ? 'M-8.6 -40C-9 -48 -5 -51 -4 -43ZM6 -41C9 -50 13 -48 10.4 -39Z' : 'M-9 -39.5C-11 -48 -7 -51 -5.6 -42.4ZM9 -39.5C11 -48 7 -51 5.6 -42.4Z'}" fill="#ff9fb6"/>`, top: -40, hw: 11, ey: -24, w: 20, ears: 1 }),
}
const kb_FAM_KEYS = Object.keys(kb_FAM), kb_famC = new Map()
function kb_fam(shape, v) {
  const k = shape + v
  let F = kb_famC.get(k)
  if (!F) { F = (kb_FAM[shape] ?? kb_FAM.blob)(v); F.v = v; F.fx = v ? F.fx ?? -5 : 0; F.hx = v ? F.hx ?? -2 : 0; F.ink ??= '#2b2238'; kb_famC.set(k, F) }
  return F
}
const kb_HEADS = ['none', 'beanie', 'cap', 'headband', 'bow', 'nightcap', 'headphones', 'antenna', 'horns', 'nightcap', 'headphones']
const kb_EARHEADS = ['none', 'headband', 'bow', 'nightcap', 'headphones', 'headphones', 'nightcap']
const kb_FACES = ['none', 'sunglasses', 'glasses', 'moustache', 'beard', 'freckles', 'none', 'glasses']
const kb_EXTRAS = ['none', 'none', 'earrings', 'scarf', 'none']
const kb_EYES = ['round', 'dot', 'bean']
const kb_PERS = [{ t: 'Nhanh nhảu', sp: 1.2, hop: 1.1, ws: 'hasty' }, { t: 'Cẩn thận', sp: 0.9, hop: 0.85, ws: 'meti' }, { t: 'Tỉ mỉ', sp: 0.95, hop: 0.9, ws: 'meti' },
  { t: 'Lạc quan', sp: 1.05, hop: 1.25, ws: 'chill' }, { t: 'Điềm tĩnh', sp: 0.92, hop: 0.9, ws: 'chill' }, { t: 'Hay lo', sp: 1.05, hop: 1.05, ws: 'anx' },
  { t: 'Cầu toàn', sp: 1, hop: 1, ws: 'anx' }, { t: 'Hăng hái', sp: 1.15, hop: 1.15, ws: 'hasty' }]
const kb_WS = { hasty: 'làm nhanh, hay vội', meti: 'soi kỹ từng dòng', chill: 'thong thả, mê cà phê', anx: 'hay lo, canh đồng hồ' }
const kb_NAMES = ['Bông', 'Mochi', 'Bơ', 'Sương', 'Mít', 'Kẹo', 'Tofu', 'Pip', 'Nimbus', 'Miso', 'Gạo', 'Mây', 'Đậu', 'Pudding',
  'Bánh Bao', 'Kiwi', 'Momo', 'Lulu', 'Bắp', 'Coco', 'Nấm', 'Tép', 'Boba', 'Su Su', 'Mầm', 'Quýt', 'Bi', 'Noo']
const kb_COLORS = ['#5fd3a8', '#ff8fb1', '#8fb8ff', '#ffb85c', '#b79cff', '#ffd166', '#6ed6e8', '#ff7a6b', '#9be37a', '#e9e4ff', '#d2a57c', '#7f8cff']
const kb_ACC_COL = ['#56608a', '#ff5a5f', '#3d7bff', '#f59a3a', '#7a5cff', '#22b39a', '#ff6fb5']
function kb_mix(s) { let h = ds_hash(s); h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0 } // FNV + murmur fmix32
function kb_look(id) {
  let L = kb_looks.get(id)
  if (L) return L
  const h = kb_mix('acc·' + id), h2 = kb_mix('kb·' + id), hs = kb_mix('shape·' + id)
  let n = (h2 >>> 9) % kb_NAMES.length
  const used = new Set(kb_names.values())
  for (let i = 0; i < kb_NAMES.length && used.has(kb_NAMES[n]); i++) n = (n + 1) % kb_NAMES.length
  kb_names.set(id, kb_NAMES[n])
  const shape = kb_FAM_KEYS[hs % kb_FAM_KEYS.length], F = kb_fam(shape, 0), heads = F.ears ? kb_EARHEADS : kb_HEADS, pers = kb_PERS[(h2 >>> 5) % kb_PERS.length]
  let face = kb_FACES[(h >>> 3) % kb_FACES.length]
  if (shape === 'robot' && (face === 'moustache' || face === 'beard')) face = 'none'
  L = { shape, head: heads[h % heads.length], face, extra: kb_EXTRAS[(h >>> 13) % kb_EXTRAS.length], eyes: kb_EYES[(hs >>> 7) % kb_EYES.length],
    color: kb_COLORS[h2 % kb_COLORS.length], accCol: kb_ACC_COL[(h >>> 6) % kb_ACC_COL.length], acc2: kb_ACC_COL[(h >>> 17) % kb_ACC_COL.length], pers, flavor: kb_WS[pers.ws], name: kb_NAMES[n] }
  if (L.acc2 === L.accCol) L.acc2 = kb_ACC_COL[(kb_ACC_COL.indexOf(L.accCol) + 3) % kb_ACC_COL.length]
  kb_looks.set(id, L)
  return L
}
const kb_INK = '#2b2238', kb_OW = 3.4 // outline: stroke drawn behind the fill, so 1.7 units show outside
const kb_ol = (c) => mix(c, '#1d1726', 0.74)
/** Eye centres and sizes: front = symmetric; 2/3 left = face shifted left, far (left) eye smaller. */
function kb_eyeP(F) { const v = F.v, fx = F.fx; return v ? { lx: fx - 5, rx: fx + 5.5, ls: 0.8, rs: 1, ey: F.ey, mx: fx - 0.4, my: F.ey + 6.8 } : { lx: -6.5, rx: 6.5, ls: 1, rs: 1, ey: F.ey, mx: 0, my: F.ey + 6.8 } }
/** One expression's face (eyes, brows, mouth, blush). expr: calm focus happy surprised confused worried sleepy celebrate wink blink think oops. */
const kb_face = (L, F, expr) => kb_face2(L, F, expr).join('')
/** [eyes + brows + blush, mouth] */
function kb_face2(L, F, expr) {
  const P = kb_eyeP(F), ink = F.ink, ey = P.ey, px = F.px, st = `stroke="${ink}" stroke-linecap="round" stroke-linejoin="round"`
  const R = { round: [2.8, 3.8], dot: [2.1, 2.7], bean: [1.9, 3.5] }[L.eyes] ?? [2.6, 3.4], glass = L.face === 'glasses' || L.face === 'sunglasses'
  const eye = (x, s, k = 1, dy = 0) => px ? `<rect x="${(x - 2 * s * k).toFixed(2)}" y="${(ey - 2.6 * s * k + dy).toFixed(2)}" width="${(4 * s * k).toFixed(2)}" height="${(5.2 * s * k).toFixed(2)}" fill="${ink}"/><rect x="${(x - 0.2 * s).toFixed(2)}" y="${(ey - 2.2 * s + dy).toFixed(2)}" width="${(1.4 * s).toFixed(2)}" height="${(1.4 * s).toFixed(2)}" fill="#fff"/>`
    : `<ellipse cx="${x}" cy="${ey + dy}" rx="${(R[0] * s * k).toFixed(2)}" ry="${(R[1] * s * k).toFixed(2)}" fill="${ink}"/><circle cx="${(x + R[0] * s * 0.3).toFixed(2)}" cy="${(ey - R[1] * s * 0.38 + dy).toFixed(2)}" r="${(0.95 * s * k).toFixed(2)}" fill="#fff"/>`
  const arc = (x, s, up = 1) => `<path d="M${(x - 2.8 * s).toFixed(2)} ${ey + up}Q${x} ${ey - 3.4 * up} ${(x + 2.8 * s).toFixed(2)} ${ey + up}" ${st} stroke-width="2.1" fill="none"/>`
  const line = (x, s, dy = 0, droop = 0.6) => `<path d="M${(x - 2.8 * s).toFixed(2)} ${ey + dy}Q${x} ${ey + dy + droop} ${(x + 2.8 * s).toFixed(2)} ${ey + dy}" ${st} stroke-width="1.9" fill="none"/>`
  const half = (x, s) => `<path d="M${(x - R[0] * s * 1.05).toFixed(2)} ${ey - 0.6}A${(R[0] * s * 1.05).toFixed(2)} ${(R[1] * s * 0.82).toFixed(2)} 0 0 0 ${(x + R[0] * s * 1.05).toFixed(2)} ${ey - 0.6}Z" fill="${ink}"/>`
  const by = ey - (glass ? 8.6 : 7), b = (x1, y1, x2, y2) => `<path d="M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}" ${st} stroke-width="1.8" fill="none"/>`
  const { lx, rx, ls, rs, mx, my } = P, M = (d, fill = 'none') => `<path d="${d}" ${st} stroke-width="1.7" fill="${fill}"/>`
  const blush = ink === kb_INK ? `<ellipse cx="${(lx - 3.6 * ls).toFixed(2)}" cy="${ey + 4.6}" rx="${(2.4 * ls).toFixed(2)}" ry="1.5" fill="#ff7f9f" opacity=".55"/><ellipse cx="${rx + 4}" cy="${ey + 4.6}" rx="2.6" ry="1.6" fill="#ff7f9f" opacity=".55"/>` : ''
  const smile = M(`M${mx - 2.6} ${my - 0.6}Q${mx} ${my + 2.2} ${mx + 2.6} ${my - 0.6}`), open = M(`M${mx - 3.4} ${my - 1.2}Q${mx} ${my + 4.4} ${mx + 3.4} ${my - 1.2}Z`, '#7a2a3c')
  switch (expr) {
    case 'focus': return [half(lx, ls) + half(rx, rs) + b(lx - 3 * ls, by - 0.6, lx + 2.4 * ls, by + 1.1) + b(rx - 2.4, by + 1.1, rx + 3.2, by - 0.6), M(`M${mx - 1.8} ${my + 0.3}L${mx + 2} ${my - 0.2}`)]
    case 'happy': return [arc(lx, ls) + arc(rx, rs) + blush, open]
    case 'surprised': return [eye(lx, ls, 1.22) + eye(rx, rs, 1.22) + b(lx - 2.8 * ls, by - 2.4, lx + 2.4 * ls, by - 3) + b(rx - 2.4, by - 3, rx + 3, by - 2.4), `<ellipse cx="${mx}" cy="${my + 0.8}" rx="2" ry="2.6" fill="${ink}"/>`]
    case 'confused': return [eye(lx, ls) + line(rx, rs, 0, -0.2) + b(lx - 2.8 * ls, by - 1.6, lx + 2.4 * ls, by - 2.6) + b(rx - 2.4, by + 0.6, rx + 3, by + 0.2), M(`M${mx - 2.8} ${my + 0.4}Q${mx - 1.4} ${my - 1} ${mx} ${my + 0.3}T${mx + 2.8} ${my}`)]
    case 'worried': return [eye(lx, ls) + eye(rx, rs) + b(lx - 3 * ls, by + 0.6, lx + 2.4 * ls, by - 1.6) + b(rx - 2.4, by - 1.6, rx + 3.2, by + 0.6), M(`M${mx - 2.8} ${my + 0.8}Q${mx - 1.4} ${my - 0.8} ${mx} ${my + 0.4}T${mx + 2.8} ${my + 0.2}`)]
    case 'sleepy': return [line(lx, ls, 0.6, 1.4) + line(rx, rs, 0.6, 1.4) + b(lx - 2.8 * ls, by + 1, lx + 2.4 * ls, by + 1.4) + b(rx - 2.4, by + 1.4, rx + 3, by + 1), `<ellipse cx="${mx}" cy="${my + 0.6}" rx="1.4" ry="1.7" fill="${ink}"/>`]
    case 'celebrate': return [M(`M${lx - 2.4 * ls} ${ey - 2.2}L${lx + 1.8 * ls} ${ey}L${lx - 2.4 * ls} ${ey + 2.2}`) + M(`M${rx + 2.6} ${ey - 2.4}L${rx - 2} ${ey}L${rx + 2.6} ${ey + 2.4}`) + blush, M(`M${mx - 4} ${my - 1.6}Q${mx} ${my + 5.4} ${mx + 4} ${my - 1.6}Z`, '#7a2a3c') + `<path d="M${mx - 1.8} ${my + 2}q1.8 1.6 3.6 0" fill="#ff8fa3"/>`]
    case 'wink': return [arc(lx, ls) + eye(rx, rs) + b(rx - 2.4, by - 0.8, rx + 3, by - 1.2) + blush, open]
    case 'blink': return [line(lx, ls, 0.4) + line(rx, rs, 0.4), smile]
    case 'think': return [eye(lx, ls, 0.92, -1.3) + eye(rx, rs, 0.92, -1.3) + b(rx - 2.4, by - 2, rx + 3, by - 2.8) + b(lx - 2.8 * ls, by - 0.6, lx + 2.4 * ls, by - 0.4), M(`M${mx + 0.6} ${my + 0.2}h3`)]
    case 'oops': return [eye(lx, ls, 1.12) + eye(rx, rs, 1.12) + b(lx - 2.8 * ls, by - 2, lx + 2.4 * ls, by - 1) + b(rx - 2.4, by - 1, rx + 3, by - 2), `<rect x="${mx - 3.2}" y="${my - 1.4}" width="6.4" height="3.6" rx="1.4" fill="#fff" stroke="${ink}" stroke-width="1.5"/><path d="M${mx - 3} ${my + 0.4}h6" stroke="${ink}" stroke-width="1"/>`]
    default: return [eye(lx, ls) + eye(rx, rs) + blush, smile] // calm
  }
}
/** Accessories painted under the face: beard, scarf band, freckles (clipped to the body), moustache, earrings, scarf tail. */
function kb_under(L, F, ol, clip) {
  const P = kb_eyeP(F), { lx, rx, mx, my, ey } = P, sw = `stroke="${ol}" stroke-width="${kb_OW}" paint-order="stroke" stroke-linejoin="round"`
  let inC = '', out = ''
  if (L.face === 'freckles') inC += [[lx - 2.6, ey + 4.2], [lx - 0.4, ey + 5.6], [lx - 3.4, ey + 6.4], [rx + 2.6, ey + 4.2], [rx + 0.6, ey + 5.6], [rx + 3.6, ey + 6.4]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".85" fill="${shade(L.color, 0.62)}"/>`).join('')
  if (L.face === 'beard') inC += `<path d="M${mx - 10} ${my - 2}Q${mx - 11} ${my + 11} ${mx} ${my + 12}Q${mx + 11} ${my + 11} ${mx + 10} ${my - 2}Q${mx + 6} ${my + 4.6} ${mx} ${my + 4.4}Q${mx - 6} ${my + 4.6} ${mx - 10} ${my - 2}Z" fill="#6b4632"/>`
  if (L.extra === 'scarf') { const y = Math.min(-5, ey + 12.5); inC += `<rect x="-40" y="${y}" width="80" height="5" fill="${L.acc2}"/><path d="M-40 ${y}H40M-40 ${y + 5}H40" stroke="${ol}" stroke-width="1.4"/>`; out += `<path d="M${F.v ? 9 : 6} ${y + 3}l5 9l-4 2l-4 -9Z" fill="${L.acc2}" ${sw}/>` }
  if (L.face === 'moustache') out += `<path d="M${mx} ${my - 2}C${mx - 2} ${my - 3.6} ${mx - 6} ${my - 3} ${mx - 7} ${my - 0.4}C${mx - 5} ${my - 1.4} ${mx - 2} ${my - 0.6} ${mx} ${my - 1}C${mx + 2} ${my - 0.6} ${mx + 5} ${my - 1.4} ${mx + 7} ${my - 0.4}C${mx + 6} ${my - 3} ${mx + 2} ${my - 3.6} ${mx} ${my - 2}Z" fill="#5a3a2a"/>`
  if (L.extra === 'earrings') out += (F.v ? [F.w * 0.62] : [-F.w + 1.5, F.w - 1.5]).map((x) => `<circle cx="${x}" cy="${ey + 4}" r="2.1" fill="none" stroke="#f2c14e" stroke-width="1.5"/>`).join('')
  return (inC ? `<g clip-path="url(#${clip})">${inC}</g>` : '') + out
}
/** Accessories painted over the face: glasses, hats, headphones, antenna, horns, bow. */
function kb_over(L, F, ol) {
  const P = kb_eyeP(F), { lx, rx, ls, ey } = P, v = F.v, t = F.top, hw = F.hw, hx = F.hx, ac = L.accCol, sw = `stroke="${ol}" stroke-width="${kb_OW}" paint-order="stroke" stroke-linejoin="round"`
  let s = ''
  if (L.face === 'sunglasses') s += `<path d="M${lx - 4.8 * ls} ${ey - 3.4}H${rx + 5.2}${v ? `M${rx + 5} ${ey - 3}L${F.w * 0.66} ${ey - 4}` : ''}" stroke="${ol}" stroke-width="1.6" stroke-linecap="round"/>` +
    `<path d="M${lx - 4.6 * ls} ${ey - 3.6}h${9.2 * ls}l-1 ${5.4 * ls}q-.6 1.4 -2.4 1.4h-2.6q-2 0 -2.4 -1.6z" fill="#1f1a2b"/><path d="M${rx - 5} ${ey - 3.6}h10l-1 6q-.6 1.6 -2.6 1.6h-3q-2.2 0 -2.6 -1.8z" fill="#1f1a2b"/><path d="M${rx - 3} ${ey - 2}h2.4" stroke="#fff" stroke-width="1.1" stroke-linecap="round"/>`
  else if (L.face === 'glasses') s += `<g fill="none" stroke="${ol}" stroke-width="1.5"><rect x="${lx - 4.4 * ls}" y="${ey - 4.2}" width="${8.8 * ls}" height="8" rx="2.6"/><rect x="${rx - 4.6}" y="${ey - 4.4}" width="9.2" height="8.6" rx="2.8"/><path d="M${lx + 4.4 * ls} ${ey - 1}H${rx - 4.6}${v ? `M${rx + 4.6} ${ey - 1.4}L${F.w * 0.66} ${ey - 2.6}` : ''}"/></g>`
  const H = L.head
  if (H === 'beanie') s += `<path d="M${hx - hw - 2.5} ${t + 9}C${hx - hw - 2} ${t - 4} ${hx - 6} ${t - 7} ${hx} ${t - 7}C${hx + 6} ${t - 7} ${hx + hw + 2} ${t - 4} ${hx + hw + 2.5} ${t + 9}Z" fill="${ac}" ${sw}/>` +
    `<rect x="${hx - hw - 3}" y="${t + 4.5}" width="${2 * hw + 6}" height="5.5" rx="2.6" fill="${shade(ac, 1.25)}" ${sw}/><circle cx="${hx + (v ? 1 : 0)}" cy="${t - 8}" r="2.6" fill="${shade(ac, 1.25)}" ${sw}/>`
  else if (H === 'cap') s += `<path d="M${hx - hw - 1.5} ${t + 8}C${hx - hw - 1} ${t - 3} ${hx - 5} ${t - 5.5} ${hx + 1} ${t - 5.5}C${hx + 7} ${t - 5.5} ${hx + hw + 1.5} ${t - 2} ${hx + hw + 1.5} ${t + 8}Z" fill="${ac}" ${sw}/>` +
    (v ? `<path d="M${hx - hw + 1} ${t + 6.5}L${hx - hw - 12} ${t + 8}Q${hx - hw - 13} ${t + 10.5} ${hx - hw - 10} ${t + 10.5}L${hx - hw + 3} ${t + 9.5}Z" fill="${shade(ac, 0.78)}" ${sw}/>`
      : `<path d="M${hx - hw - 3} ${t + 7}Q${hx} ${t + 13.5} ${hx + hw + 3} ${t + 7}Q${hx} ${t + 10} ${hx - hw - 3} ${t + 7}Z" fill="${shade(ac, 0.78)}" ${sw}/>`) + `<circle cx="${hx + 1}" cy="${t - 5.5}" r="1.6" fill="${shade(ac, 0.78)}"/>`
  else if (H === 'headband') s += `<path d="M${hx - hw - 1.5} ${t + 6}Q${hx} ${t + 2} ${hx + hw + 1.5} ${t + 6}V${t + 10}Q${hx} ${t + 6} ${hx - hw - 1.5} ${t + 10}Z" fill="${ac}" ${sw}/>` +
    `<path d="M${hx - hw} ${t + 8}Q${hx} ${t + 4} ${hx + hw} ${t + 8}" stroke="#fff" stroke-width="1.2" fill="none" stroke-dasharray="2 2"/>` + (v ? `<path d="M${hx + hw} ${t + 7}l6 -3l-1 4l3 3l-6 -1Z" fill="${ac}" ${sw}/>` : '')
  else if (H === 'bow') { const x = hx + hw * 0.55, y = t + 2; s += `<path d="M${x} ${y}L${x - 6} ${y - 4.5}L${x - 6} ${y + 4.5}ZM${x} ${y}L${x + 6} ${y - 4.5}L${x + 6} ${y + 4.5}Z" fill="${ac}" ${sw}/><circle cx="${x}" cy="${y}" r="2" fill="${shade(ac, 0.8)}" ${sw}/>` }
  else if (H === 'nightcap') {
    const b0 = hx - hw - 2, b1 = hx + hw + 2, tx = hx + hw + 11, ty = t + 10
    s += `<path d="M${b0} ${t + 7}C${b0 + 1} ${t - 6} ${hx + 2} ${t - 13} ${hx + hw + 5} ${t - 8}C${tx + 1} ${t - 4} ${tx + 1} ${t + 2} ${tx} ${ty - 2}C${tx - 3} ${t + 1} ${hx + hw + 2} ${t - 2} ${hx + hw * 0.4} ${t + 1}L${b1} ${t + 7}Z" fill="${ac}" ${sw}/>` +
      `<path d="M${hx - 2} ${t - 7}L${hx + 2} ${t + 2}M${hx + hw - 1} ${t - 7}L${hx + hw + 4} ${t + 1}" stroke="${shade(ac, 1.35)}" stroke-width="2.2" stroke-linecap="round"/>` +
      `<rect x="${b0 - 1}" y="${t + 4}" width="${b1 - b0 + 2}" height="5.5" rx="2.7" fill="#f6f3ff" ${sw}/><circle cx="${tx}" cy="${ty}" r="3.6" fill="#f6f3ff" ${sw}/>`
  } else if (H === 'headphones') {
    const y = ey - 2, x0 = v ? hx - hw * 0.6 - 2 : hx - hw - 4, x1 = hx + hw + 4, band = `M${x0 + 1} ${y - 2}C${x0} ${t - 6} ${x1} ${t - 6} ${x1 - 1} ${y - 2}`
    s += `<path d="${band}" stroke="${ol}" stroke-width="5.4" fill="none" stroke-linecap="round"/><path d="${band}" stroke="${shade(ac, 0.8)}" stroke-width="2.2" fill="none" stroke-linecap="round"/>` +
      (v ? `<rect x="${x0 - 1}" y="${y - 4}" width="3.4" height="9" rx="1.6" fill="${ac}" ${sw}/><rect x="${F.w * 0.42}" y="${y - 6.5}" width="8" height="12" rx="3.4" fill="${ac}" ${sw}/><rect x="${F.w * 0.42 + 2.5}" y="${y - 3.5}" width="3" height="6" rx="1.4" fill="${shade(ac, 1.35)}"/>`
        : `<rect x="${x0 - 2.5}" y="${y - 5.5}" width="6.5" height="11" rx="3" fill="${ac}" ${sw}/><rect x="${x1 - 4}" y="${y - 5.5}" width="6.5" height="11" rx="3" fill="${ac}" ${sw}/>`)
  } else if (H === 'antenna') s += `<path d="M${hx} ${t + 2}L${hx + (v ? 3 : 1)} ${t - 8}" stroke="${ol}" stroke-width="3.6" stroke-linecap="round"/><path d="M${hx} ${t + 2}L${hx + (v ? 3 : 1)} ${t - 8}" stroke="${shade(L.color, 0.8)}" stroke-width="1.4" stroke-linecap="round"/><circle cx="${hx + (v ? 3 : 1)}" cy="${t - 10}" r="2.8" fill="${ac}" ${sw}/>`
  else if (H === 'horns') s += (v ? [[hx - hw * 0.5, 0.8], [hx + hw * 0.55, 1.1]] : [[hx - hw * 0.62, 1], [hx + hw * 0.62, 1]]).map(([x, k]) => `<path d="M${x - 3 * k} ${t + 4}Q${x - 3 * k} ${t - 4 * k} ${x + (x > hx ? 3 : -3) * k} ${t - 7 * k}Q${x + 1 * k} ${t - 2 * k} ${x + 3 * k} ${t + 4}Z" fill="#f3e3c3" ${sw}/>`).join('')
  return s
}
/** Static parts of the body SVG (back parts, union outline + fill, flat tone, details, under-accessories). */
function kb_bodyArt(L, F, u) {
  const c = L.color, ol = kb_ol(c), tone = shade(c, 0.8), all = F.d.map((d) => `<path d="${d}"/>`).join('')
  const lines = (F.lines ?? []).map((d) => `<path d="${d}" fill="none" stroke="${ol}" stroke-width="5" stroke-linejoin="miter"/><path d="${d}" fill="none" stroke="${c}" stroke-width="1.8" stroke-linejoin="miter"/>`).join(''), back = lines + (F.back ?? []).map((d) => `<path d="${d}" fill="${F.backFill === 'tone' ? tone : d.includes('h4v') ? shade(c, 0.7) : c}" stroke="${ol}" stroke-width="${kb_OW}" paint-order="stroke" stroke-linejoin="round"/>`).join('')
  const tn = F.tone ?? (F.v ? `M${F.w * 0.18} -70C${F.w * 0.78} -42 ${F.w * 0.62} -14 ${F.w * 0.1} 10H40V-70Z` : `M${F.w * 0.36} -70C${F.w * 0.86} -40 ${F.w * 0.62} -12 ${F.w * 0.18} 10H40V-70Z`)
  return `<defs><clipPath id="kc${u}">${all}</clipPath></defs>${back}` +
    `<g fill="${ol}" stroke="${ol}" stroke-width="${kb_OW}" stroke-linejoin="round">${all}</g><g fill="${c}">${all}</g>` +
    `<g clip-path="url(#kc${u})"><path d="${tn}" fill="${tone}"/></g>` + (F.deco ? F.deco(c, ol) : '') + kb_under(L, F, ol, 'kc' + u)
}
/** Full mascot SVG (sidebar, minis, flyers): static art + the rig's face groups (.kb-e eyes, .kb-hp happy, .kb-zz asleep, .kb-ms / .kb-mo mouths).
 *  view 0 = front, 1 = 2/3 left. expr only changes the resting eyes/mouth. Feet at (0,0). */
function kb_svg(L, px, cls = '', expr = 'calm', view = 0) {
  const F = kb_fam(L.shape, view), u = ++kb_uid, P = kb_eyeP(F), ol = kb_ol(L.color), ink = F.ink
  const [eyes, mouth] = kb_face2(L, F, expr), hp = kb_face2(L, F, 'happy')[0], zz = kb_face2(L, F, 'sleepy')[0]
  return `<svg class="kb-m ${cls}" width="${px}" height="${(px * 66 / 64).toFixed(1)}" viewBox="-32 -60 64 66" aria-hidden="true">` +
    `<ellipse class="kb-sh" cx="1" cy="0.6" rx="${F.w - 2}" ry="3.2"/><g class="kb-r">${kb_bodyArt(L, F, u)}` +
    `<g class="kb-f"><g class="kb-e">${eyes}</g><g class="kb-hp" display="none">${hp}</g><g class="kb-zz" display="none">${zz}</g>` +
    `<g class="kb-ms">${mouth}</g><ellipse class="kb-mo" cx="${P.mx}" cy="${P.my + 0.6}" rx="2" ry="2.5" fill="${ink}" display="none"/>${kb_over(L, F, ol)}</g>` +
    `<g class="kb-prop"></g></g></svg>`
}
/** Seat layers (2/3 left): body without face, one face per expression, the over-accessories. All in mascot units, same box. */
const kb_vb = (cls, inner) => `<svg class="${cls}" viewBox="-32 -60 64 66" aria-hidden="true">${inner}</svg>`
const kb_seatBody = (L) => { const F = kb_fam(L.shape, 1); return kb_vb('kb-m', `<ellipse class="kb-sh" cx="1" cy="0.6" rx="${F.w - 2}" ry="3.2"/>${kb_bodyArt(L, F, ++kb_uid)}`) }
const kb_seatFace = (L, expr, cls) => kb_vb(cls, kb_face(L, kb_fam(L.shape, 1), expr))
const kb_seatOver = (L) => { const F = kb_fam(L.shape, 1), s = kb_over(L, F, kb_ol(L.color)); return s ? kb_vb('kb-ov2', s) : '' }

// props held against the body (always overlapping it: one solid silhouette). Grip at the origin of .kb-pa.
const kb_PROPS = {
  laptop: (S) => `<g transform="translate(0 0)"><g class="kb-pa"><path d="M-15 -1.5h30l-2.6 -15h-24.8z" fill="#3d4456"/><path d="M-13.4 -3h26.8l-2 -12h-22.8z" fill="#55607a"/><circle cx="0" cy="-9" r="1.9" fill="#ffd27a"/><rect x="-18" y="-2.6" width="36" height="3.6" rx="1.8" fill="#77809a"/></g></g>`,
  wrench: (S) => `<g transform="translate(${S.w - 6} -9)"><g class="kb-pa"><path d="M0 0L-11 -11" stroke="#8d97ab" stroke-width="4.2" stroke-linecap="round"/><path d="M-11 -11m-4.6 -1.4a5 5 0 1 0 7.2 -2.8l-2.6 3.4-2.6-.8z" fill="#aab3c6" stroke="#6e778b" stroke-width="1"/><circle r="2.6" fill="#ff8a5c"/></g></g>`,
  magnifier: (S) => `<g transform="translate(${S.w - 5} -7)"><g class="kb-pa"><path d="M0 0L-6 -7" stroke="#5a4636" stroke-width="3.6" stroke-linecap="round"/><circle cx="-10.5" cy="-12.5" r="7" fill="#dff3ff" fill-opacity=".45" stroke="#39404f" stroke-width="2.6"/><path d="M-14 -15a4.4 4.4 0 0 1 4 -2" stroke="#fff" stroke-width="1.6" stroke-linecap="round" fill="none"/></g></g>`,
  flask: (S) => `<g transform="translate(${S.w - 7} -4)"><g class="kb-pa"><path d="M-3 -18h6M-2.2 -18v6.5L-8 -1.6Q-9 1 -6 1h12q3 0 2 -2.6L2.2 -11.5V-18" fill="#eaf6ff" fill-opacity=".85" stroke="#4b5568" stroke-width="1.4" stroke-linejoin="round"/><path d="M-6.4 -4.6h12.8L7.6 -1q.4 1 -1 1H-6.6q-1.4 0 -1 -1z" fill="#7be08a"/><circle cx="-1.5" cy="-7.5" r="1.2" fill="#7be08a"/></g></g>`,
  paper: (S) => `<g transform="translate(0 -2)"><g class="kb-pa"><g transform="rotate(-7)"><rect x="-12" y="-17" width="22" height="17" rx="2" fill="#fbfaf6" stroke="#cfcab9" stroke-width="1"/><path d="M-8 -12h14M-8 -8h11M-8 -4h8" stroke="#9aa2b5" stroke-width="1.4" stroke-linecap="round"/></g><path d="M12 -4L5 -13" stroke="#f2b33d" stroke-width="3" stroke-linecap="round"/><path d="M5 -13l-1.2 -1.8" stroke="#3a3a3a" stroke-width="2" stroke-linecap="round"/></g></g>`,
  box: (S) => `<g transform="translate(0 -1)"><g class="kb-pa"><rect x="-13" y="-15" width="26" height="15" rx="2.2" fill="#d9a066" stroke="#a8743f" stroke-width="1.1"/><path d="M-13 -10h26" stroke="#a8743f" stroke-width="1"/><rect x="-3" y="-15" width="6" height="7" fill="#f3d9a8"/></g></g>`,
  clip: (S) => `<g transform="translate(-1 -3)"><g class="kb-pa"><g transform="rotate(-6)"><rect x="-11" y="-20" width="20" height="22" rx="2.4" fill="#c9925a" stroke="#8d6136" stroke-width="1"/><rect x="-9" y="-17" width="16" height="17" rx="1" fill="#fbfaf6"/><rect x="-5" y="-22" width="8" height="4" rx="1.4" fill="#6b7389"/><path d="M-7 -13l1.6 1.6 2.6-3M-7 -7l1.6 1.6 2.6-3" fill="none" stroke="#2fb57a" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M-1.5 -12.5h6M-1.5 -6.5h6M-7 -2h11" stroke="#9aa2b5" stroke-width="1.3" stroke-linecap="round"/></g></g></g>`,
  cup: (S) => `<g transform="translate(${S.w - 7} -6)"><g class="kb-pa"><path d="M-5 -11h10l-1.2 10.5q-.3 1.5 -1.8 1.5h-4q-1.5 0 -1.8 -1.5z" fill="#fff" stroke="#8a8fa0" stroke-width="1"/><path d="M5 -8.5q4 0 3.5 3.2q-.5 2.6 -4.1 2.4" fill="none" stroke="#8a8fa0" stroke-width="1.5"/><path d="M-4.6 -9h9.2" stroke="#7a4b2e" stroke-width="2"/><path d="M-1.5 -14q-1.5 -2 0 -4M1.8 -14q-1.5 -2 0 -4" stroke="#b9bfcc" stroke-width="1.1" fill="none" stroke-linecap="round"/></g></g>`,
  brush: (S) => `<g transform="translate(${S.w - 6} -8)"><g class="kb-pa"><path d="M0 0L-9 -12" stroke="#6b4b3a" stroke-width="3.2" stroke-linecap="round"/><path d="M-9 -12l-2.4 -3.4" stroke="#c7ccd8" stroke-width="3.6" stroke-linecap="round"/><path d="M-11.4 -15.4q-2.8 -4.6 -0.4 -7q2.6 3 0.4 7z" fill="#ff7eb6"/></g></g>`,
}
// ---------- springs + rig ----------
const kb_sp = (x = 0) => ({ x, v: 0, t: x })
function kb_step(s, k, c, dt) { // semi-implicit Euler in ≤ 4 ms substeps: stable for any frame time
  const n = Math.ceil(dt / 0.004)
  if (!n) return
  const h = dt / n
  for (let i = 0; i < n; i++) { s.v += (k * (s.t - s.x) - c * s.v) * h; s.x += s.v * h }
}
function kb_rig(svg, L, view = 0) {
  const q = (c) => svg.querySelector(c)
  return { svg, L, view, S: kb_fam(L.shape, view), face2: kb_sp(-1), body: q('.kb-r'), face: q('.kb-f'), eyes: q('.kb-e'), hp: q('.kb-hp'), zz: q('.kb-zz'),
    ms: q('.kb-ms'), mo: q('.kb-mo'), prop: q('.kb-prop'), sh: q('.kb-sh'), blinks: true,
    sq: kb_sp(), tilt: kb_sp(), lean: kb_sp(), wob: kb_sp(), lx: kb_sp(), pa: kb_sp(), air: kb_sp(),
    ph: Math.random() * 6.28, blinkIn: 0.6 + Math.random() * 3, blink: 0, t: 0, inAir: false, vx: 0, vy: 0, crouch: 0, leanT: 0, spin: 0,
    mood: null, state: 'done', work: null, workOn: null, away: false, last: '' }
}
const kb_SPR = ['sq', 'tilt', 'lean', 'wob', 'lx', 'air', 'blinkIn', 'ph', 't', 'face2']
function kb_copyRig(a, b) { for (const k of kb_SPR) b[k] = typeof a[k] === 'object' ? { ...a[k] } : a[k] }
// working prop motion: [prop key, rotation(T) in deg, body bob amplitude]
const kb_WORK = {
  code: ['laptop', () => 0, 0.018], chat: ['laptop', () => 0, 0.018], ops: ['box', (T) => Math.sin(T * 5) * 3, 0.03],
  fix: ['wrench', (T) => -Math.abs(Math.sin(T * 7)) * 34, 0.012], research: ['magnifier', (T) => Math.sin(T * 2.2) * 16, 0.006],
  test: ['flask', (T) => Math.sin(T * 17) * 11, 0.01], review: ['clip', (T) => Math.sin(T * 3) * 4, 0.006], coffee: ['cup', () => 0, 0], docs: ['paper', (T) => Math.sin(T * 13) * 2.5, 0.01], ui: ['brush', (T) => Math.sin(T * 6) * 22, 0.012],
}
function kb_rigTick(r, dt) {
  r.t += dt
  const T = r.t, rm = kb_rm(), gone = r.state === 'gone', W = r.state === 'working' && !r.away ? kb_WORK[r.work] ?? kb_WORK.code : null
  if ((W?.[0] ?? null) !== r.workOn) { r.workOn = W?.[0] ?? null; r.prop.innerHTML = W ? kb_PROPS[W[0]](r.S) : ''; r.pa_ = r.prop.querySelector('.kb-pa'); r.last = '' }
  r.air.t = r.inAir ? 1 : 0
  r.sq.t = r.inAir ? Math.min(0.16, Math.abs(r.vy) / 2200) : r.crouch
  r.tilt.t = r.inAir ? kb_clamp(r.vx * 0.012, -12, 12) : 0
  r.lean.t = r.leanT
  r.wob.t = kb_clamp(-r.vx * 0.012, -10, 10) // jelly follow-through: the top trails the feet
  r.lx.t = kb_clamp(r.vx * 0.004, -2.4, 2.4) + (r.workOn === 'magnifier' ? Math.sin(T * 2.2) * 1.6 : 0)
  kb_step(r.sq, 440, 12, dt); kb_step(r.tilt, 170, 15, dt); kb_step(r.lean, 210, 17, dt); kb_step(r.wob, 150, 6.5, dt)
  kb_step(r.lx, 200, 22, dt); kb_step(r.air, 140, 24, dt)
  if (r.wrap) { if (r.vx > 40) r.face2.t = 1; else if (r.vx < -40) r.face2.t = -1; kb_step(r.face2, 520, 42, dt) }
  const live = !rm && !r.inAir && !r.css, breath = live ? Math.sin(T * (gone ? 1.3 : 2.3) + r.ph) * 0.024 : 0
  const sway = live && !W ? Math.sin(T * 1.05 + r.ph) * 1.4 : 0, bob = W && !rm ? Math.abs(Math.sin(T * 9.5)) * W[2] : 0
  const sy = 1 + r.sq.x + breath - bob, sx = 1 - r.sq.x * 0.6 - breath * 0.55 + bob * 0.5
  r.blinkIn -= dt
  if (r.blinkIn <= 0) { r.blink = 0.12; r.blinkIn = Math.random() < 0.18 ? 0.22 : 2.2 + Math.random() * 3.6 }
  r.blink = Math.max(0, r.blink - dt)
  const eyeS = r.blink > 0 && r.blinks ? 0.12 : 1, ey = r.S.ey
  const mood = gone ? 'sleep' : r.mood, o = r.inAir && r.air.x > 0.5 && mood !== 'happy'
  const f2 = (v) => v.toFixed(2), rot = r.tilt.x + sway + r.lean.x
  const key = [f2(rot), f2(r.spin), f2(r.wob.x), f2(sx), f2(sy), f2(r.lx.x), eyeS, mood, o, f2(r.air.x)].join()
  if (W && r.pa_) { const pa = `rotate(${f2(rm ? 0 : W[1](T))})`; if (pa !== r.paL) { r.paL = pa; r.pa_.setAttribute('transform', pa) } }
  if (r.wrap) { // flyers: body motion folded into the flyer's one transform (kb_tick1 writes it; a second per-frame style write on a child cost ~40 ms/frame with 16 seats); SVG attributes only when the coarse look changes (blink, mood, mouth, shadow step)
    r.bodyT = `rotate(${f2(rot)}deg) translateY(-44px) rotate(${f2(r.spin)}deg) translateY(44px) skewX(${f2(r.wob.x)}deg) scale(${f2(sx * -r.face2.x)}, ${f2(sy)})`
    const k2 = [eyeS, mood, o, Math.round(r.air.x * 4)].join()
    if (k2 === r.last) return
    r.last = k2
    r.eyes.setAttribute('transform', `translate(0 ${ey}) scale(1 ${eyeS}) translate(0 ${-ey})`)
    r.eyes.setAttribute('display', mood ? 'none' : 'inline'); r.hp.setAttribute('display', mood === 'happy' ? 'inline' : 'none'); r.zz.setAttribute('display', mood === 'sleep' ? 'inline' : 'none')
    r.ms.setAttribute('display', o ? 'none' : 'inline'); r.mo.setAttribute('display', o ? 'inline' : 'none')
    const a4 = Math.round(r.air.x * 4) / 4
    r.sh.setAttribute('transform', `scale(${f2(1 - a4 * 0.5)} 1)`); r.sh.setAttribute('opacity', f2(1 - a4 * 0.85))
    return
  }
  if (key === r.last && !W) return
  r.last = key
  r.body.setAttribute('transform', `rotate(${f2(rot)}) rotate(${f2(r.spin)} 0 -22) skewX(${f2(r.wob.x)}) scale(${f2(sx)} ${f2(sy)})`)
  r.face.setAttribute('transform', `translate(${f2(r.lx.x)} 0)`)
  r.eyes.setAttribute('transform', `translate(0 ${ey}) scale(1 ${eyeS}) translate(0 ${-ey})`)
  r.eyes.setAttribute('display', mood ? 'none' : 'inline')
  r.hp.setAttribute('display', mood === 'happy' ? 'inline' : 'none')
  r.zz.setAttribute('display', mood === 'sleep' ? 'inline' : 'none')
  r.ms.setAttribute('display', o ? 'none' : 'inline'); r.mo.setAttribute('display', o ? 'inline' : 'none')
  r.sh.setAttribute('transform', `scale(${f2(sx * (1 - r.air.x * 0.5))} 1)`); r.sh.setAttribute('opacity', f2(1 - r.air.x * 0.85))
}

// ---------- geometry ----------
function kb_rect(el) { const r = el.getBoundingClientRect(); return { x: r.left - kb_R.left, y: r.top - kb_R.top, w: r.width, h: r.height } }
const kb_TEMPO = 1.45 // global trip tempo (user: faster)
const kb_DW = 46, kb_FB = 128 // sidebar mascot px; flyer base px (scaled by transform), feet at (64, 120) in the flyer
function kb_feet(svg) { // feet of a sidebar mascot in #kb coords, clamped into the visible part of the list
  const r = kb_rect(svg), list = kb_rect(kb_q$('#kb .kb-dock-list'))
  return { x: kb_clamp(r.x + r.w / 2, list.x + 16, list.x + list.w - 16), y: kb_clamp(r.y + r.h * 60 / 66, list.y + 30, list.y + list.h - 4) }
}
const kb_CHKW = 30 // mascot px on a compact checklist card (.kb-chk .kb-stg in CSS)
const kb_cardW = (r, el) => (el?.classList.contains('kb-chk') ? kb_CHKW : Math.min(r.h, 112) - 38) // mascot px (64 units) on a card: same formula as .kb-stg in CSS
/** Seated mascot's feet: vertically centred in the card's right area (equal margins above the head and below the feet), 2/3 view facing left. */
function kb_spot(el) { const r = kb_rect(el), w = kb_cardW(r, el); return { x: r.x + r.w - 6 - w * 0.42, y: r.y + Math.min(r.h, 112) / 2 + w * 26 / 64, s: w / kb_FB } }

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
  for (const a of office?.live?.agents ?? []) if (a && !a.parent) { out.push({ id: a.id, title: a.title, ws: a.workspace, state: a.state, type: a.agentType, tool: a.tool, toolInput: a.toolInput }); seen.add(a.id) }
  for (const t of kb_tasks.values()) {
    const r = kb_root(t)
    if (!r || seen.has(r)) continue
    const at = t.finished ?? t.started ?? t.created ?? 0, g = gone.get(r)
    if (!g || at > g.at) gone.set(r, { id: r, title: t.agentLabel ?? r, ws: t.workspace, state: 'gone', type: t.agentType, at })
  }
  return out.concat([...gone.values()].sort((a, b) => b.at - a.at))
}
/** Which mascot works a card: a subagent ("pane#subN") gets its own helper mascot, everything else the CLI's. */
const kb_mid = (t) => { const a = String(t?.agent ?? ''); return t?.sub && a.includes('#') ? a : kb_root(t) }
function kb_lookM(mid) {
  if (!mid.includes('#')) return kb_look(mid)
  let L = kb_looks.get(mid)
  if (!L) { const r = mid.split('#')[0], n = parseInt(mid.split('#sub')[1]) || 1, P = kb_look(r); L = { ...kb_tint(P, n - 1), name: `${P.name} ${n + 1}` }; kb_looks.set(mid, L) }
  return L
}
const kb_shows = (t) => !kb_filter || kb_filter.has(kb_root(t))
/** What the agent is doing right now, from live tool + toolInput ("Đang đọc hooks/sign.ts"). */
function kb_activity(a) {
  if (!a || a.state !== 'working' || kb_rp) return null // replay: live tools say nothing about the past
  const tool = String(a.tool ?? ''), raw = String(a.toolInput ?? '').trim()
  const first = raw.split(/\s+/)[0] ?? '', arg = /[\\/]/.test(first) ? first.split(/[\\/]/).filter(Boolean).slice(-2).join('/') : raw.slice(0, 48)
  const verb = /^(Read|NotebookRead)/.test(tool) ? 'Đang đọc' : /^(Edit|Write|MultiEdit|NotebookEdit)/.test(tool) ? 'Đang sửa'
    : /^(Bash|BashOutput)/.test(tool) ? (/\b(test|jest|vitest|pytest|mocha)\b/.test(raw) ? 'Đang chạy test' : 'Đang chạy') : /^(Grep|Glob|LS)/.test(tool) ? 'Đang tìm'
      : /^Web/.test(tool) ? 'Đang tra web' : /^(Task|Agent)/.test(tool) ? 'Đang giao subagent' : /^mcp__/.test(tool) ? 'Đang gọi công cụ' : tool ? 'Đang dùng ' + tool : 'Đang suy nghĩ'
  return verb === 'Đang chạy test' || !arg ? verb : `${verb} ${arg}`
}
/** Prop for the agent's working pose: from the live tool first, else from the kind of its newest card in progress. */
function kb_workOf(a, kind) {
  const tool = String(a?.tool ?? '')
  if (/^(Read|Grep|Glob|LS|Web)/.test(tool)) return 'research'
  if (/^Bash/.test(tool) && /\b(test|jest|vitest|pytest|mocha)\b/.test(String(a.toolInput ?? ''))) return 'test'
  return kind ?? 'code'
}

function kb_sync() {
  kb_seen = office
  const ui = office?.config?.ui
  if (!kb_viewTouched && (ui?.view === 'kanban' || ui?.view === 'office') && ui.view !== kb_view) { kb_view = ui.view; kb_applyView() }
  if (!kb_filterTouched) kb_filter = Array.isArray(ui?.kanbanFilter) && ui.kanbanFilter.length ? new Set(ui.kanbanFilter) : null
  if (!kb_liveTouched && kb_LV.includes(ui?.liveliness) && ui.liveliness !== kb_lv) { kb_lv = ui.liveliness; kb_ctl() }
  kb_byId = new Map((office?.live?.agents ?? []).map((a) => [a?.id, a]))
  kb_theme()
  if (kb_rp) { kb_rp.pend = true; kb_dock(); return } // replaying: live changes wait until the replay ends
  kb_ingest(Array.isArray(office?.live?.tasks) ? office.live.tasks : [], false)
}
/** A task list (live, or the replay's virtual one) → kb_tasks / known; snap = draw every card at its status now (no trips, no pop-ins). */
function kb_ingest(list, snap) {
  const ids = new Set(), ready = kb_ready && !snap
  for (const t of list) {
    if (!t?.id) continue
    ids.add(t.id); kb_tasks.set(t.id, t)
    const st = kb_st(t)
    if (!kb_known.has(t.id) || snap) { kb_shown.set(t.id, st); if (ready && !kb_known.has(t.id)) { kb_new.add(t.id); if (t.sub && t.from) kb_splitNew.push(t.id) } }
    kb_known.set(t.id, st)
  }
  for (const id of [...kb_tasks.keys()]) if (!ids.has(id) && !kb_busy.has(id)) {
    kb_tasks.delete(id); kb_known.delete(id); kb_shown.delete(id); kb_cards.get(id)?.remove(); kb_cards.delete(id)
  }
  if (office) kb_ready = true
  kb_dock()
  kb_diff()
}

/** Status changes (data vs drawn) → mascot trips; too many at once, or the view hidden → straight to the end state. */
function kb_diff() {
  kb_splits()
  kb_render(true)
  const moved = []
  for (const t of kb_tasks.values()) if (!kb_busy.has(t.id) && kb_shown.get(t.id) !== kb_st(t)) moved.push(t)
  if (!moved.length) { for (const root of kb_q.keys()) kb_pump(root); return }
  kb_act = performance.now() // real work happened: seat loops wake up for another 90 s
  const instant = [], anim = kb_active() && !kb_rm() && moved.length <= 16, jobs = new Map() // bulk loads snap; normal traffic always animates (per-mascot queues cap at 2)
  for (const t of moved) {
    const root = kb_root(t), el = kb_cards.get(t.id)
    if (!anim || !el?.isConnected || !kb_slots.has(root)) { instant.push(t); continue }
    const mid = kb_mid(t), k = [mid, t.parentKey ?? t.key, kb_shown.get(t.id), kb_st(t)].join('|')
    if (!jobs.has(k)) jobs.set(k, { root, mid, ids: [] })
    jobs.get(k).ids.push(t.id)
  }
  for (const job of jobs.values()) {
    const q = kb_q.get(job.mid) ?? []
    if (q.length >= (kb_rp ? 3 : 2)) { for (const id of job.ids) instant.push(kb_tasks.get(id)); continue } // queue full: catch up instantly
    q.push(job); kb_q.set(job.mid, q)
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
  const A = kb_amb.get(root)
  if (A) { if (kb_q.get(root)?.length) A.abort = true; return } // real work first: an ambient visit cuts short and comes back
  const job = kb_q.get(root)?.shift()
  if (job) kb_run.set(root, job.type === 'burst' ? kb_burst(job) : kb_trip(job))
}
/** New sub cards that share `from` and were created within 4 s = one parallel split → a burst job on the parent's queue. */
function kb_splits() {
  if (!kb_splitNew.length) return
  const groups = []
  for (const id of kb_splitNew) {
    const t = kb_tasks.get(id)
    if (!t) continue
    const g = groups.find((x) => x.from === t.from && Math.abs(x.created - (t.created ?? 0)) <= 4000)
    if (g) g.ids.push(id); else groups.push({ from: t.from, created: t.created ?? 0, ids: [id] })
  }
  kb_splitNew.length = 0
  for (const g of groups) {
    const src = [...kb_tasks.values()].find((t) => t.key === g.from), el = src && kb_cards.get(src.id), root = src ? kb_root(src) : ''
    if (!kb_active() || kb_rm() || !el?.isConnected || !kb_slots.has(root) || kb_busy.has(src.id) || g.ids.length < 2) continue // plain pop-in / cross-fade
    const q = kb_q.get(root) ?? []
    q.push({ type: 'burst', root, mid: root, srcId: src.id, ids: g.ids }); kb_q.set(root, q)
    kb_busy.add(src.id)
    for (const id of g.ids) { kb_busy.add(id); kb_hide.add(id); kb_new.delete(id) }
  }
}
/** Leaving the view (or a reset): end every trip at its end state. */
function kb_flush() {
  for (const g of kb_run.values()) g.return()
  for (const A of kb_ambs) A.g.return()
  kb_ambs.clear(); kb_amb.clear()
  kb_run.clear(); kb_q.clear(); kb_busy.clear(); kb_hide.clear(); kb_out.clear()
  for (const t of kb_tasks.values()) kb_shown.set(t.id, kb_st(t))
}

// ---------- time ----------
function kb_ago(ms) {
  const s = (kb_now() - ms) / 1000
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

// ---------- cards: status circle + key, one-line title, one muted "what now" line, progress, priority bars + kind dot ----------
function kb_groups() { // request key → number of cards in that request (incl. the request itself); also fills kb_splitInfo
  const n = new Map()
  kb_splitInfo = new Map(); kb_chkInfo = new Map()
  for (const t of kb_tasks.values()) {
    if (kb_hide.has(t.id)) continue // not torn off yet
    if (t.check) { if (t.from) { const x = kb_chkInfo.get(t.from) ?? { n: 0, d: 0 }; x.n++; if ((kb_shown.get(t.id) ?? kb_st(t)) === 'done') x.d++; kb_chkInfo.set(t.from, x) } continue } // checklist items do not count as request parts
    const p = t.parentKey ?? (t.sub ? t.from : null)
    if (p) n.set(p, (n.get(p) ?? 1) + 1)
    if (t.sub && t.from) { const x = kb_splitInfo.get(t.from) ?? { n: 0, d: 0 }; x.n++; if (kb_st(t) === 'done') x.d++; kb_splitInfo.set(t.from, x) }
  }
  return n
}
function kb_fill(el, t, st, groups) {
  const kind = kb_KIND[t.kind] ? t.kind : 'code', [kindVi, kc] = kb_KIND[kind], prio = kb_PRIO[t.priority] ? t.priority : 'normal'
  if (t.check) return kb_fillChk(el, t, st, kb_KIND[t.kind] ? t.kind : 'code')
  const root = kb_root(t), sit = kb_WORKING(st) ? kb_sitOf.get(t.id) : null, L = kb_lookM(kb_mid(t)), gk = t.parentKey ?? (t.sub ? t.from : null) ?? (groups.has(t.key) ? t.key : null), cancel = t.outcome === 'cancel'
  const ag = kb_byId.get(root), cli = ag?.title ?? t.agentLabel ?? root
  let line, time, prog = 0
  if (st === 'done') { line = cancel ? 'Đã huỷ' : `Xong ${kb_ago(t.finished ?? t.created)}${t.started && t.finished ? ' · mất ' + kb_dur(t.finished - t.started) : ''}`; time = '' }
  else if (kb_WORKING(st)) {
    const a2 = kb_byId.get(t.agent) ?? ag, wait = st === 'review' && !kb_rp && (a2?.state === 'waiting' ? 'Chờ bạn trả lời' : a2?.state === 'blocked' ? 'Chờ bạn duyệt' : '')
    line = wait || (kb_activity(a2) ?? (st === 'review' ? 'Đang kiểm tra: chạy test, build' : t.sub ? 'Subagent đang xử lý' : 'Đang xử lý'))
    const el2 = t.started ? kb_now() - t.started : 0
    prog = Math.round(100 * (1 - Math.exp(-el2 / 6e5))) // no ETA in the data: eases towards full over ~20 min
    time = t.started ? kb_dur(el2) : ''
  } else { line = t.desc || 'Chờ agent nhận việc'; time = kb_ago(t.created) }
  const sp = kb_splitInfo.get(t.key)
  if (sp && st !== 'done') { line = `${sp.n} việc song song · ${sp.d}/${sp.n} xong`; prog = Math.round(100 * sp.d / sp.n) }
  const seat = sit?.mid ? kb_sit(t, L, sit.mid, st) : null, ck = kb_chkInfo.get(t.key)
  const sig = [t.title, t.desc, st, kind, prio, root, t.workspace, gk, groups.get(gk), t.outcome, t.sub, line, time, prog, L.name, seat?.key, sit?.same, ck?.n, ck?.d].join('\u0001')
  el.style.setProperty('--kc', kc)
  el.style.setProperty('--gc', kb_gc(gk))
  el.className = `kb-card kb-s-${st}` + (gk ? ' kb-g' : '') + (cancel ? ' kb-cancel' : '') + (kb_open.has(t.id) ? ' kb-open' : '') + (seat ? ' kb-seated' : '') + (prio === 'high' && st !== 'done' ? ' kb-hot' : '') + kb_keepCls(el)
  el.setAttribute('aria-expanded', String(kb_open.has(t.id)))
  if (el._sig === sig) return
  el._sig = sig
  const keep = seat && el._seat?.key === seat.key ? el.querySelector(':scope > .kb-sit') : null // text changed, seat did not: keep its layers + loop phase
  el.title = `${t.key ?? ''} · ${kindVi} · ${kb_PRIO[prio][0]}\n${L.name} (${cli})${t.workspace ? ' · ' + t.workspace : ''}`
  el.innerHTML =
    (prio === 'high' && st !== 'done' ? '<i class="kb-heat" aria-hidden="true"><b></b><b></b><b></b></i>' : '') + `<div class="kb-c-top"><span class="kb-sc">${kb_statusIco(st, cancel)}</span><span class="kb-key">${kb_esc(t.key ?? t.id)}</span>` +
    (gk ? `<span class="kb-grp" title="Cùng yêu cầu ${kb_esc(gk)}: ${groups.get(gk) ?? 1} việc">${kb_ico('link', 11)}${groups.get(gk) ?? 1}</span>` : '') +
    (ck ? `<span class="kb-cl" title="Checklist của agent: ${ck.d}/${ck.n} mục xong">${kb_ico('check', 11)}${ck.d}/${ck.n}</span>` : '') +
    (sit?.same ? `<span class="kb-same" title="${kb_esc(L.name)} đang ngồi làm ${kb_esc(sit.same)}, sẽ làm tiếp thẻ này">${kb_svg(L, 14, 'kb-mini')}cùng mascot</span>` : '') +
    (time ? `<span class="kb-time">${time}</span>` : '') + `</div>` +
    `<h4 class="kb-c-title">${kb_esc(t.title || '(không tiêu đề)')}</h4>` +
    `<p class="kb-c-act">${kb_esc(line)}</p>` +
    (kb_WORKING(st) ? `<i class="kb-bar"><b style="width:${Math.max(8, prog)}%"></b></i>` : '') +
    `<div class="kb-c-foot"><span class="kb-prio kb-p-${prio}" title="${kb_PRIO[prio][0]}">${kb_prioIco(prio)}</span>` +
    `<span class="kb-kind"><i></i>${kindVi}</span><span class="kb-who" style="--lc:${L.color}" title="${kb_esc(L.name)} · ${kb_esc(cli)}">${kb_svg(L, 20, 'kb-mini')}</span></div>` +
    `<div class="kb-c-more">${t.desc ? `<p>${kb_esc(t.desc)}</p>` : ''}<dl>` +
    `<dt>Agent</dt><dd>${kb_esc(L.name)} · ${kb_esc(cli)}${t.agentType ? ` <span class="kb-dim">(${kb_esc(t.agentType)})</span>` : ''}${t.sub ? ' · subagent' : ''}</dd>` +
    (t.workspace ? `<dt>Workspace</dt><dd>${kb_esc(t.workspace)}</dd>` : '') +
    (gk ? `<dt>Yêu cầu</dt><dd>${kb_esc(gk)} · ${groups.get(gk) ?? 1} việc</dd>` : '') +
    `<dt>Ưu tiên</dt><dd>${kb_PRIO[prio][0]}</dd>` +
    `<dt>Tạo</dt><dd>${kb_abs(t.created)}</dd><dt>Bắt đầu</dt><dd>${kb_abs(t.started)}</dd><dt>Kết thúc</dt><dd>${kb_abs(t.finished)}</dd>` +
    (t.started && t.finished ? `<dt>Thời lượng</dt><dd>${kb_dur(t.finished - t.started)}</dd>` : '') + `</dl></div>` + (seat && !keep ? seat.html() : '')
  if (keep) el.append(keep)
  el._seat = seat
}
const kb_gc = (gk) => (gk ? ds_hsl(((ds_hash(gk) % 997) * 137.508) % 360, 70, 62) : 'transparent') // request group colour
const kb_keepCls = (el) => ['kb-hold', 'kb-landed', 'kb-flash'].filter((c) => el.classList.contains(c)).map((c) => ' ' + c).join('')
/** A checklist item (the agent's own TodoWrite list): one compact row with a checkbox, tucked under its request when they share a column. */
function kb_fillChk(el, t, st, kind) {
  const sit = kb_WORKING(st) ? kb_sitOf.get(t.id) : null, L = kb_lookM(kb_mid(t)), seat = sit?.mid ? kb_sit(t, L, sit.mid, st) : null
  const gk = t.from ?? t.parentKey ?? null, att = kb_att.has(t.id), cancel = t.outcome === 'cancel'
  el.style.setProperty('--kc', kb_KIND[kind][1]); el.style.setProperty('--gc', kb_gc(gk))
  el.className = `kb-card kb-chk kb-s-${st}` + (gk ? ' kb-g' : '') + (att ? ' kb-att' : '') + (cancel ? ' kb-cancel' : '') + (seat ? ' kb-seated' : '') + kb_keepCls(el)
  const sig = ['chk', t.title, st, gk, att, cancel, seat?.key, sit?.same].join('\u0001')
  if (el._sig === sig) return
  el._sig = sig
  const keep = seat && el._seat?.key === seat.key ? el.querySelector(':scope > .kb-sit') : null
  el.title = `${t.key ?? ''} · mục checklist${gk ? ' của ' + gk : ''}\n${L.name} tự lập danh sách này khi làm`
  el.innerHTML = `<span class="kb-box">${st === 'done' ? kb_ico(cancel ? 'x' : 'check', 11) : st === 'todo' ? '' : '<i></i>'}</span><span class="kb-ck-t">${kb_esc(t.title || '(mục trống)')}</span>` +
    (!att && gk ? `<span class="kb-ck-from" title="Thuộc yêu cầu ${kb_esc(gk)}">${kb_ico('link', 10)}${kb_esc(gk)}</span>` : '') +
    (sit?.same ? `<span class="kb-ck-same" title="${kb_esc(L.name)} đang ở ${kb_esc(sit.same)}">${kb_svg(L, 14, 'kb-mini')}</span>` : '') + (seat && !keep ? seat.html() : '')
  if (keep) el.append(keep)
  el._seat = seat
}
// ---------- seated work scenes (vòng 1.7): 3–6 beat mini-scenes driven by the real data ----------
// A scene = elements (each a static SVG drawn in mascot units inside its own HTML box) + beats. Each beat says, per element, which motion it plays
// (stops in local 0..1: x/y in mascot units, r deg, s/sx/sy scale, o opacity) and which face shows. kb_scCompile turns it into ONE CSS keyframes
// rule per element over the whole cycle (beats × --bt), injected once per scene variant and cached. Faces are stacked static SVGs swapped by opacity.
// So a seat is pure CSS on HTML wrappers: compositor-only, no per-frame JS, no SVG attribute animation (perf rules 1.4).
const kb_O = (f, w = 2.4) => `fill="${f}" stroke="${kb_INK}" stroke-width="${w}" paint-order="stroke" stroke-linejoin="round" stroke-linecap="round"`
const kb_mit = (L, x, y, r = 3.1) => `<circle cx="${x}" cy="${y}" r="${r}" ${kb_O(L.color)}/>`
const kb_rep = (n, fr) => { const o = []; for (let i = 0; i < n; i++) for (const [u, s] of fr) if (!(i && u === 0)) o.push([(i + u) / n, s]); return o }
const kb_fb = (e, at = 0.72) => [[0, e], [at, 'blink'], [at + 0.07, e]] // a face with one blink in the beat
const kb_POP = [[0, { o: 0, s: 0.3 }], [0.14, { s: 1.18 }], [0.26, { s: 1 }], [0.82, {}], [1, { o: 0, y: -2 }]]
const kb_MO = { // shared motions
  still: [[0, {}], [1, {}]],
  tap: (n, a = 0.9) => kb_rep(n, [[0, {}], [0.35, { y: a, sy: 0.985 }], [1, {}]]),
  lean: [[0, {}], [0.25, { r: -5, x: -1 }], [0.8, { r: -5, x: -1 }], [1, {}]],
  back: [[0, {}], [0.2, { r: 4, x: 1 }], [0.8, { r: 4, x: 1 }], [1, {}]],
  nod: (n = 2) => kb_rep(n, [[0, {}], [0.4, { r: -5, y: 0.5 }], [1, {}]]),
  hop: [[0, {}], [0.14, { sy: 0.9, sx: 1.06 }], [0.34, { y: -8, sy: 1.06, sx: 0.96 }], [0.54, { y: 0 }], [0.62, { sy: 0.92, sx: 1.05 }], [0.78, {}], [1, {}]],
  pounce: [[0, {}], [0.18, { sy: 0.88, sx: 1.06, x: 1 }], [0.42, { x: -6, y: -9, r: -10 }], [0.6, { x: -8, y: 0, sy: 0.9, sx: 1.06 }], [0.82, { x: -5 }], [1, {}]],
  sway: (n = 2) => kb_rep(n, [[0, { r: -2 }], [0.5, { r: 2.5 }], [1, { r: -2 }]]),
  look: [[0, {}], [0.18, { r: -4 }], [0.42, { r: -4 }], [0.58, { r: 3.5 }], [0.84, { r: 3.5 }], [1, {}]],
  step: [[0, {}], [0.22, { x: 5, r: 3 }], [0.78, { x: 5, r: 3 }], [1, {}]],
  yawn: [[0, {}], [0.28, { sy: 1.07, sx: 0.96 }], [0.55, { sy: 1.07, sx: 0.96 }], [0.75, { sy: 0.95, sx: 1.04, r: 2 }], [1, {}]],
  jitter: kb_rep(8, [[0, { x: -0.45 }], [0.5, { x: 0.45 }], [1, { x: -0.45 }]]),
  sigh: [[0, {}], [0.4, { sy: 0.94, sx: 1.04 }], [0.75, { sy: 0.94, sx: 1.04 }], [1, {}]],
  jump: [[0, {}], [0.12, { sy: 0.86, sx: 1.08 }], [0.32, { y: -11, sy: 1.08, sx: 0.94, r: -6 }], [0.52, { y: 0, r: 0 }], [0.6, { sy: 0.9, sx: 1.06 }], [0.74, {}], [1, {}]],
  rise: (n = 2) => kb_rep(n, [[0, { o: 0, y: 6 }], [0.25, { o: 1, y: 2 }], [0.75, { o: 1, y: -3 }], [1, { o: 0, y: -6 }]]),
  pop: kb_POP,
  show: [[0, { o: 0, s: 0.6 }], [0.12, { s: 1.08 }], [0.22, { s: 1 }], [1, {}]],
  flick: kb_rep(3, [[0, { o: 1 }], [0.2, { o: 0.45 }], [0.35, { o: 0.95 }], [0.7, { o: 0.6 }], [1, { o: 1 }]]),
  pulse: kb_rep(2, [[0, { o: 0.5, s: 0.94 }], [0.5, { o: 1, s: 1.04 }], [1, { o: 0.5, s: 0.94 }]]),
  spin: kb_rep(2, [[0, { r: 0 }], [1, { r: 360 }]]),
}
const kb_SPARK = (x, y, k = 1) => `<path d="M${x} ${y - 3 * k}L${x + 1 * k} ${y - 1 * k}L${x + 3 * k} ${y}L${x + 1 * k} ${y + 1 * k}L${x} ${y + 3 * k}L${x - 1 * k} ${y + 1 * k}L${x - 3 * k} ${y}L${x - 1 * k} ${y - 1 * k}Z" fill="currentColor"/>`
const kb_CHECK = (x, y) => `<circle cx="${x}" cy="${y}" r="4.6" ${kb_O('#2fc27a', 2)}/><path d="M${x - 2.2} ${y}l1.6 1.7 3-3.4" stroke="#fff" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
const kb_CONF = (x, y) => [[-5, -3, '#ff6b6b', 20], [-1, -6, '#ffd166', -30], [4, -4, '#5fd3a8', 45], [6, 1, '#8fb8ff', -10], [-6, 2, '#b79cff', 60]].map(([dx, dy, c, r]) => `<rect x="${x + dx - 1}" y="${y + dy - 1.8}" width="2" height="3.6" fill="${c}" transform="rotate(${r} ${x + dx} ${y + dy})"/>`).join('')
const kb_QM = (x, y, k = 1) => `<path d="M${x - 2.2 * k} ${y - 2.4 * k}Q${x - 2.2 * k} ${y - 5.4 * k} ${x + 0.6 * k} ${y - 5.4 * k}Q${x + 3.2 * k} ${y - 5.4 * k} ${x + 3.2 * k} ${y - 3 * k}Q${x + 3.2 * k} ${y - 1.4 * k} ${x + 1} ${y - 0.4 * k}Q${x + 0.4} ${y} ${x + 0.4} ${y + 1.2 * k}" stroke="${kb_INK}" stroke-width="1.9" fill="none" stroke-linecap="round"/><circle cx="${x + 0.4}" cy="${y + 3.6 * k}" r="1.15" fill="${kb_INK}"/>`
/** Scene builders: (L, F, o) → { els, beats }. Element: box [x, y, w, h] in mascot units, art(L, F) inner SVG, o = transform origin (units), keep = visible in every beat,
 *  fx = particle (hidden when liveliness is off), xt = extra particle (only on "Nhiều"), bd = inside the body wrapper (moves with it). Beats: { f, bd, <el>: motion }. */
const kb_SCN = {
  codeEdit: (L, F, o) => {
    const ch = [F.fx - 1 + 17, F.ey + 9 + 6]
    return { els: {
      lap: { box: [-47, -33, 34, 35], keep: 1, art: () => `<path d="M-45 -1.5L-19 -1.5L-19 0.5L-45 0.5Z" ${kb_O('#8a93a8')}/><path d="M-45 -1.5L-19 -1.5L-15 -5.5L-41 -5.5Z" ${kb_O('#d3d9e6')}/><path d="M-38 -3.5h3M-33 -3.5h3M-28 -3.5h3M-23 -3.5h2" stroke="#8a93a8" stroke-width="1.1"/><path d="M-42 -4.5L-37.5 -6.5L-33.5 -30L-38 -28Z" ${kb_O('#7d869c')}/><path d="M-37.5 -6.5L-35.4 -7L-31.4 -30.5L-33.5 -30Z" fill="#9ff3ff"/><circle cx="-37.7" cy="-17" r="1.6" fill="#d3d9e6"/>` },
      glow: { box: [-36, -38, 30, 31], keep: 1, art: () => '<path d="M-35 -8L-31.5 -30L-7 -37L-7 -12Z" fill="#c9f6ff" opacity=".26"/>' },
      code: { box: [-38, -48, 16, 13], fx: 1, art: () => '<rect x="-37" y="-46" width="8" height="2.2" rx="1.1" fill="currentColor"/><rect x="-35" y="-42" width="11" height="2.2" rx="1.1" fill="#9ff3ff"/><rect x="-37" y="-38" width="6" height="2.2" rx="1.1" fill="#ffd27a"/>' },
      keys: { box: [-34, -18, 14, 10], fx: 1, art: () => kb_SPARK(-30, -12, 0.8) + '<rect x="-25" y="-15" width="2" height="2" fill="currentColor"/>' + '<rect x="-28" y="-17" width="1.6" height="1.6" fill="#fff"/>' },
      del: { box: [-56, -36, 16, 12], fx: 1, art: () => '<path d="M-54 -30l3 -3h8v6h-8z" fill="#ff6b6b" stroke="#2b2238" stroke-width="1.4" stroke-linejoin="round"/><path d="M-49 -32l2.4 2.4M-46.6 -32l-2.4 2.4" stroke="#fff" stroke-width="1.2"/>' },
      handL: { box: [-27, -12, 9, 9], o: [-22.5, -7.5], keep: 1, art: (L) => kb_mit(L, -22.5, -7.5) },
      handR: { box: [-22, -11, 9, 9], o: [-17.5, -6.5], keep: 1, art: (L) => kb_mit(L, -17.5, -6.5) },
      ok: { box: [-36, -50, 12, 12], art: () => kb_CHECK(-30, -44) },
    }, beats: [
      { f: kb_fb('focus'), bd: kb_MO.tap(6), handL: kb_rep(6, [[0, {}], [0.3, { y: 1.6 }], [1, {}]]), handR: kb_rep(6, [[0, { y: 1.2 }], [0.5, {}], [0.8, { y: 1.4 }], [1, { y: 1.2 }]]), keys: kb_rep(3, kb_POP), glow: kb_MO.flick },
      { f: 'focus', bd: kb_MO.tap(3), handL: kb_rep(3, [[0, {}], [0.3, { y: 1.6 }], [1, {}]]), code: kb_MO.rise(3), glow: kb_MO.flick },
      { f: kb_fb('think', 0.5), bd: kb_MO.back, handR: [[0, {}], [0.22, { x: ch[0], y: ch[1] }], [0.36, { x: ch[0] + 0.8, y: ch[1] - 1 }], [0.5, { x: ch[0], y: ch[1] }], [0.64, { x: ch[0] + 0.8, y: ch[1] - 1 }], [0.8, { x: ch[0], y: ch[1] }], [1, {}]] },
      { f: 'focus', bd: kb_MO.tap(8, 1.1), handL: kb_rep(8, [[0, {}], [0.3, { y: 1.8 }], [1, {}]]), handR: kb_rep(8, [[0, { y: 1.4 }], [0.5, {}], [1, { y: 1.4 }]]), del: kb_rep(3, [[0, { o: 0, x: 6 }], [0.2, { o: 1, x: 3 }], [1, { o: 0, x: -6, y: -2 }]]), glow: kb_MO.flick },
      { f: 'happy', bd: kb_MO.nod(2), ok: kb_POP },
    ] }
  },
  codeRead: (L, F) => ({ els: {
    file: { box: [-38, -46, 22, 28], o: [-27, -20], art: () => `<path d="M-35 -43h13l5 5v19h-18z" ${kb_O('#fbfaf6')}/><path d="M-22 -43v5h5" fill="#e4dfcf" stroke="#2b2238" stroke-width="1.4" stroke-linejoin="round"/><path d="M-32 -36h7M-32 -32h12M-30 -28h9M-32 -24h10" stroke="#5a6b8c" stroke-width="1.5" stroke-linecap="round"/>` },
    hl: { box: [-34, -38, 16, 4], o: [-34, -36], art: () => '<rect x="-33.5" y="-37.6" width="15" height="3.2" rx="1" fill="#ffd84a" opacity=".7"/>' },
    hands: { box: [-40, -24, 26, 9], o: [-27, -20], keep: 1, art: (L) => kb_mit(L, -35, -20) + kb_mit(L, -18.5, -19.5) },
    eye: { box: [-46, -54, 12, 10], fx: 1, art: () => kb_SPARK(-40, -49, 1) },
  }, beats: [
    { f: [[0, 'surprised'], [0.35, 'focus']], bd: kb_MO.lean, file: [[0, { o: 0, y: 8, sx: 0.05 }], [0.3, { o: 1, y: -1, sx: 1 }], [0.42, { y: 0 }], [1, {}]], hands: [[0, { y: 4 }], [0.3, { y: 0 }], [1, {}]] },
    { f: kb_fb('focus', 0.8), bd: kb_MO.nod(1), file: 'still', hl: [[0, { o: 0, sx: 0.1 }], [0.3, { o: 1, sx: 1 }], [0.55, { y: 4 }], [0.8, { y: 8 }], [1, { y: 8 }]] },
    { f: [[0, 'think'], [0.55, 'happy']], bd: kb_MO.still, file: 'still', hl: [[0, { y: 8 }], [0.4, { y: 12 }], [1, { y: 12 }]], eye: [[0, { o: 0 }], [0.55, { o: 0, s: 0.4 }], [0.7, { o: 1, s: 1.2 }], [1, { o: 0 }]] },
    { f: kb_fb('calm', 0.6), bd: kb_MO.nod(1), file: [[0, {}], [0.45, { y: 10, x: 6, r: 14, o: 0.9 }], [0.62, { y: 16, x: 8, r: 20, o: 0 }], [1, { o: 0 }]], hands: [[0, {}], [0.45, { y: 6 }], [1, { y: 6 }]] },
  ] }),
  fix: (L, F) => ({ els: {
    beam: { box: [-52, -24, 30, 24], o: [-26, -15], art: () => '<path d="M-27 -16L-51 -22L-49 -2Z" fill="#fff3b0" opacity=".42"/>' },
    torch: { box: [-32, -21, 14, 11], keep: 1, o: [-24, -15], art: (L) => `<path d="M-29 -18.5l7 1.5v4l-7 1.5z" ${kb_O('#4a5168')}/><rect x="-23" y="-17.5" width="5" height="5" rx="1.5" ${kb_O('#6b7389')}/>${kb_mit(L, -20, -14)}` },
    bug: { box: [-52, -9, 12, 10], o: [-46, -3], art: () => `<ellipse cx="-46" cy="-3.5" rx="4.4" ry="3.2" ${kb_O('#7a3b2e', 1.8)}/><path d="M-46 -6.6v6.2" stroke="#2b2238" stroke-width="1"/><path d="M-49.5 -1l-2 2M-46 -0.4v2.2M-42.5 -1l2 2M-50 -5.5l-2 -1.5M-42 -5.5l2 -1.5" stroke="#2b2238" stroke-width="1.1" stroke-linecap="round"/><circle cx="-49.6" cy="-4.2" r=".8" fill="#fff"/>` },
    splat: { box: [-54, -5, 16, 6], art: () => `<ellipse cx="-46" cy="-1.5" rx="7" ry="1.8" ${kb_O('#7a3b2e', 1.6)}/><path d="M-52 -2.5l-1.6 -1.2M-40 -2.5l1.6 -1.2" stroke="#2b2238" stroke-width="1"/>` },
    wrench: { box: [-40, -36, 22, 26], o: [-22, -14], art: (L) => `<path d="M-23 -15L-35 -29" stroke="#2b2238" stroke-width="5.4" stroke-linecap="round"/><path d="M-23 -15L-35 -29" stroke="#aab3c6" stroke-width="2.6" stroke-linecap="round"/><path d="M-35 -29m-4.2 -1.4a4.6 4.6 0 1 0 6.6 -2.6l-2.4 3.2-2.4 -.8z" ${kb_O('#aab3c6', 2)}/>${kb_mit(L, -22, -14)}` },
    bang: { box: [-56, -16, 20, 16], fx: 1, art: () => kb_SPARK(-51, -10, 1.2) + kb_SPARK(-41, -12, 0.9) + kb_SPARK(-47, -4, 0.7) },
    ok: { box: [-52, -24, 12, 12], art: () => kb_CHECK(-46, -18) },
  }, beats: [
    { f: kb_fb('think'), bd: kb_MO.lean, beam: [[0, { o: 0 }], [0.1, { o: 1, r: -8 }], [0.5, { r: 8 }], [1, { r: -4 }]], torch: [[0, {}], [0.5, { r: 6 }], [1, { r: -3 }]] },
    { f: 'surprised', bd: kb_MO.still, beam: [[0, { r: -4 }], [0.5, { r: 6 }], [1, { r: 0 }]], torch: [[0, { r: -3 }], [0.5, { r: 4 }], [1, {}]], bug: [[0, { o: 0 }], [0.08, { o: 1 }], [0.3, { x: 6 }], [0.5, { x: -2 }], [0.75, { x: 5 }], [1, { x: 0 }]] },
    { f: 'focus', bd: kb_MO.pounce, beam: 'still', bug: [[0, {}], [0.3, { x: -3 }], [0.55, { x: 2 }], [1, { x: 0 }]] },
    { f: [[0, 'focus'], [0.45, 'oops'], [0.6, 'happy']], bd: kb_MO.tap(1, 1.4), torch: [[0, { o: 1 }], [0.1, { o: 0 }], [1, { o: 0 }]], wrench: [[0, { o: 0, r: 30 }], [0.12, { o: 1, r: 40 }], [0.42, { r: -34 }], [0.5, { r: -28 }], [0.62, { r: -32 }], [1, { r: 0 }]], bug: [[0, {}], [0.42, { sy: 0.5 }], [0.46, { o: 0 }], [1, { o: 0 }]], splat: [[0, { o: 0 }], [0.44, { o: 0, sx: 0.4 }], [0.5, { o: 1, sx: 1.2 }], [0.6, { sx: 1 }], [1, {}]], bang: [[0, { o: 0 }], [0.44, { o: 0, s: 0.4 }], [0.52, { o: 1, s: 1.15 }], [0.8, { o: 0, s: 1.3 }], [1, { o: 0 }]] },
    { f: 'happy', bd: kb_MO.nod(2), torch: [[0, { o: 0 }], [0.6, { o: 0 }], [1, { o: 1 }]], splat: [[0, {}], [0.7, { o: 0.6 }], [1, { o: 0 }]], ok: kb_POP },
  ] }),
  research: (L, F) => {
    const hx = F.hx, t = F.top
    return { els: {
      notes: { box: [-62, -38, 30, 22], art: () => `<rect x="-60" y="-35" width="10" height="9" ${kb_O('#ffe27a', 1.8)} transform="rotate(-6 -55 -30)"/><rect x="-47" y="-31" width="10" height="9" ${kb_O('#9fe3ff', 1.8)} transform="rotate(5 -42 -27)"/><circle cx="-55" cy="-34.5" r="1.3" fill="#ff5a5f"/><circle cx="-42" cy="-30.5" r="1.3" fill="#ff5a5f"/>` },
      note3: { box: [-62, -22, 14, 12], art: () => `<rect x="-60" y="-20" width="10" height="9" ${kb_O('#ffb3c7', 1.8)} transform="rotate(-3 -55 -16)"/><circle cx="-55" cy="-19.5" r="1.3" fill="#ff5a5f"/>` },
      string: { box: [-57, -36, 17, 18], o: [-55, -34.5], art: () => '<path d="M-55 -34.5L-42 -30.5L-55 -19.5" stroke="#e0464c" stroke-width="1.1" fill="none" stroke-linejoin="round"/>' },
      mag: { box: [-44, -30, 26, 26], o: [-20, -10], art: (L) => `<path d="M-21 -10L-28 -17" stroke="#2b2238" stroke-width="5" stroke-linecap="round"/><path d="M-21 -10L-28 -17" stroke="#8a5a3c" stroke-width="2.6" stroke-linecap="round"/><circle cx="-33" cy="-22" r="6.4" ${kb_O('#dff6ff', 2.6)}/><path d="M-36.5 -24a4 4 0 0 1 3.4 -2.6" stroke="#fff" stroke-width="1.5" fill="none" stroke-linecap="round"/>${kb_mit(L, -20, -9.5)}` },
      bulb: { box: [hx - 26, t - 6, 16, 18], o: [hx - 18, t + 8], art: () => `<path d="M${hx - 23} ${t - 2}l-2 -1.6M${hx - 13} ${t - 2}l2 -1.6M${hx - 18} ${t - 5}v-1.6" stroke="#ffc93c" stroke-width="1.5" stroke-linecap="round"/><circle cx="${hx - 18}" cy="${t + 3}" r="4.6" ${kb_O('#ffe066', 2)}/><rect x="${hx - 20}" y="${t + 7}" width="4" height="3" rx=".8" ${kb_O('#aab3c6', 1.6)}/>` },
    }, beats: [
      { f: kb_fb('think'), bd: kb_MO.lean, mag: [[0, { o: 0, y: 6 }], [0.15, { o: 1, y: 0 }], [0.45, { x: -5, r: -8 }], [0.75, { x: 2, r: 6 }], [1, {}]] },
      { f: 'focus', bd: kb_MO.nod(1), mag: [[0, {}], [0.5, { x: -3, y: -6, r: -4 }], [1, { x: -3, y: -6, r: -4 }]], notes: [[0, { o: 0, s: 0.5 }], [0.3, { o: 1, s: 1.1 }], [0.42, { s: 1 }], [1, {}]] },
      { f: kb_fb('think', 0.6), bd: kb_MO.still, mag: [[0, { x: -3, y: -6, r: -4 }], [1, { x: -3, y: -6, r: -4 }]], notes: 'still', note3: [[0, { o: 0, s: 0.4 }], [0.25, { o: 1, s: 1.1 }], [0.35, { s: 1 }], [1, {}]], string: [[0, { o: 0, s: 0.1 }], [0.45, { o: 1, s: 0.2 }], [0.85, { s: 1 }], [1, {}]] },
      { f: [[0, 'surprised'], [0.35, 'happy']], bd: kb_MO.hop, notes: 'still', note3: 'still', string: 'still', bulb: [[0, { o: 0, s: 0.3 }], [0.2, { o: 1, s: 1.25 }], [0.32, { s: 1 }], [0.55, { s: 1.08 }], [0.7, { s: 1 }], [0.9, {}], [1, { o: 0 }]] },
    ] }
  },
  test: (L, F, o) => {
    const ring = (c, full) => `<circle cx="-30" cy="-46" r="5.4" fill="none" stroke="${kb_INK}" stroke-width="4.4"/><circle cx="-30" cy="-46" r="5.4" fill="none" stroke="#d3d9e6" stroke-width="2"/>` + (full ? `<circle cx="-30" cy="-46" r="5.4" fill="none" stroke="${c}" stroke-width="2.2"/>` : `<path d="M-30 -51.4a5.4 5.4 0 0 1 5.4 5.4" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`)
    const els = {
      flaskB: { box: [-46, -18, 16, 19], keep: 1, art: () => `<path d="M-41 -15h6M-40 -15v4.5l-4 8q-.8 2 1.4 2h9.2q2.2 0 1.4 -2l-4 -8V-15" ${kb_O('#eef8ff', 2)}/>` },
      liquid: { box: [-44, -9, 12, 8], o: [-38, -1], art: () => '<path d="M-42.4 -6h8.8l2.6 5.1h-14z" fill="#7be08a"/>' },
      flaskA: { box: [-34, -34, 16, 22], o: [-22, -16], art: (L) => `<path d="M-30 -31h5M-29.4 -31v5L-33 -19q-.6 1.6 1 1.6h7q1.6 0 1 -1.6l-3.6 -7v-5" ${kb_O('#eef8ff', 2)} transform="rotate(-30 -28 -24)"/><path d="M-31.5 -21.5l5.5 -3.2l2 3.4l-5.6 3.2z" fill="#7be08a"/>${kb_mit(L, -22.5, -16)}` },
      drip: { box: [-40, -24, 6, 12], fx: 1, art: () => '<circle cx="-37" cy="-20" r="1.3" fill="#7be08a"/><circle cx="-37" cy="-15" r="1" fill="#7be08a"/>' },
      spin: { box: [-37, -53, 14, 14], o: [-30, -46], art: () => ring('#f5a04a', 0) },
      pass: { box: [-37, -53, 14, 14], art: () => ring('#2fc27a', 1) + '<path d="M-32.2 -46l1.6 1.7 3-3.4" stroke="#2fc27a" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' },
      conf: { box: [-44, -60, 28, 20], fx: 1, art: () => kb_CONF(-34, -52) + kb_CONF(-24, -47) },
    }
    const pour = { f: kb_fb('focus'), bd: kb_MO.lean, flaskA: [[0, { o: 0, y: 6 }], [0.15, { o: 1, y: 0 }], [0.35, { r: -18 }], [0.8, { r: -22 }], [1, { r: 0 }]], drip: [[0, { o: 0 }], [0.35, { o: 0, y: -2 }], [0.5, { o: 1 }], [0.8, { o: 1, y: 3 }], [1, { o: 0, y: 4 }]], liquid: [[0, { sy: 0.4 }], [0.4, { sy: 0.4 }], [1, { sy: 1 }]] }
    const wait = { f: kb_fb('focus', 0.5), bd: kb_MO.still, flaskA: [[0, {}], [0.2, { o: 0 }], [1, { o: 0 }]], spin: [[0, { o: 0, r: 0 }], [0.1, { o: 1 }], [1, { r: 540 }]], liquid: [[0, {}], [0.5, { sy: 1.06 }], [1, {}]] }
    const win = { f: [[0, 'surprised'], [0.18, 'celebrate']], bd: kb_MO.jump, pass: kb_MO.show, conf: [[0, { o: 0, s: 0.3, y: 6 }], [0.25, { o: 1, s: 1.1, y: 0 }], [0.75, { o: 1, y: 3 }], [1, { o: 0, y: 6 }]], liquid: 'still' }
    if (!o.fail) return { els, beats: [pour, wait, win, { f: kb_fb('happy', 0.5), bd: kb_MO.nod(2), pass: 'still', liquid: 'still' }] }
    els.fail = { box: [-37, -53, 14, 14], art: () => `<circle cx="-30" cy="-46" r="5.6" ${kb_O('#ff5a5f', 2)}/><path d="M-32.2 -48.2l4.4 4.4M-27.8 -48.2l-4.4 4.4" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>` }
    els.sweat = { box: [F.hx + 6, F.top + 2, 8, 10], art: () => `<path d="M${F.hx + 10} ${F.top + 3}q3 4 0 6.4q-3 -2.4 0 -6.4z" ${kb_O('#8fd8ff', 1.6)}/>` }
    return { els, beats: [pour, wait,
      { f: [[0, 'oops'], [0.35, 'worried']], bd: kb_MO.jitter, fail: kb_MO.show, sweat: [[0, { o: 0 }], [0.2, { o: 1, y: 0 }], [0.9, { o: 1, y: 5 }], [1, { o: 0, y: 6 }]], liquid: 'still' },
      { ...wait, f: [[0, 'focus'], [0.6, 'blink'], [0.66, 'focus']] }, win] }
  },
  review: (L, F) => ({ els: {
    clip: { box: [-40, -40, 22, 28], keep: 1, o: [-29, -16], art: (L) => `<g transform="rotate(-8 -29 -26)"><rect x="-38" y="-38" width="18" height="22" rx="2.2" ${kb_O('#c9925a', 2)}/><rect x="-36" y="-35" width="14" height="17" rx="1" fill="#fbfaf6"/><rect x="-32.5" y="-40" width="7" height="4" rx="1.3" ${kb_O('#6b7389', 1.4)}/><path d="M-30 -31h6M-30 -26h6M-30 -21h6" stroke="#9aa2b5" stroke-width="1.3" stroke-linecap="round"/></g>${kb_mit(L, -22, -15)}` },
    t1: { box: [-38, -36, 6, 6], art: () => '<path d="M-36.6 -33.4l1.4 1.5 2.4 -2.9" stroke="#2fc27a" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" transform="rotate(-8 -29 -26)"/>' },
    t2: { box: [-38, -31, 6, 6], art: () => '<path d="M-36.6 -28.4l1.4 1.5 2.4 -2.9" stroke="#2fc27a" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" transform="rotate(-8 -29 -26)"/>' },
    t3: { box: [-38, -26, 6, 6], art: () => '<path d="M-36.6 -23.4l1.4 1.5 2.4 -2.9" stroke="#2fc27a" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" transform="rotate(-8 -29 -26)"/>' },
    spin: { box: [-37, -56, 14, 14], o: [-30, -49], art: () => `<circle cx="-30" cy="-49" r="5" fill="none" stroke="${kb_INK}" stroke-width="4.2"/><circle cx="-30" cy="-49" r="5" fill="none" stroke="#d3d9e6" stroke-width="2"/><path d="M-30 -54a5 5 0 0 1 5 5" fill="none" stroke="#a78bfa" stroke-width="2.4" stroke-linecap="round"/>` },
    conf: { box: [-44, -62, 28, 20], fx: 1, art: () => kb_CONF(-34, -54) + kb_CONF(-24, -49) },
  }, beats: [
    { f: kb_fb('focus'), bd: kb_MO.nod(2), clip: [[0, {}], [0.5, { y: -1, r: 2 }], [1, {}]], t1: [[0, { o: 0 }], [0.55, { o: 0, s: 0.3 }], [0.68, { o: 1, s: 1.3 }], [0.8, { s: 1 }], [1, {}]] },
    { f: kb_fb('think', 0.4), bd: kb_MO.nod(2), t1: 'still', t2: [[0, { o: 0 }], [0.3, { o: 0, s: 0.3 }], [0.42, { o: 1, s: 1.3 }], [0.55, { s: 1 }], [1, {}]], t3: [[0, { o: 0 }], [0.75, { o: 0, s: 0.3 }], [0.86, { o: 1, s: 1.3 }], [1, { s: 1 }]] },
    { f: 'focus', bd: kb_MO.still, t1: 'still', t2: 'still', t3: 'still', spin: [[0, { o: 0, r: 0 }], [0.1, { o: 1 }], [0.9, { o: 1, r: 420 }], [1, { o: 0, r: 460 }]] },
    { f: [[0, 'surprised'], [0.15, 'happy']], bd: kb_MO.hop, t1: [[0, {}], [0.85, {}], [1, { o: 0 }]], t2: [[0, {}], [0.85, {}], [1, { o: 0 }]], t3: [[0, {}], [0.85, {}], [1, { o: 0 }]], conf: [[0, { o: 0, s: 0.3, y: 6 }], [0.25, { o: 1, s: 1.1, y: 0 }], [0.75, { o: 1, y: 3 }], [1, { o: 0, y: 6 }]] },
  ] }),
  ui: (L, F) => ({ els: {
    easel: { box: [-56, -46, 30, 47], keep: 1, art: () => `<path d="M-49 0L-44 -20M-33 0L-38 -20M-41 0V-14" stroke="#2b2238" stroke-width="4" stroke-linecap="round"/><path d="M-49 0L-44 -20M-33 0L-38 -20M-41 0V-14" stroke="#b9835a" stroke-width="1.8" stroke-linecap="round"/><path d="M-52 -42L-31 -38V-17L-52 -21Z" ${kb_O('#fbfaf6')}/>` },
    p1: { box: [-50, -40, 10, 9], art: () => '<path d="M-49 -38q4 -2 7 1q1 4 -3 5q-5 0 -4 -6z" fill="currentColor"/>' },
    p2: { box: [-44, -34, 11, 10], art: () => '<path d="M-42 -32q5 -1 7 2q0 4 -4 4.5q-4 -.5 -3 -6.5z" fill="#ffd166"/>' },
    p3: { box: [-50, -30, 10, 9], art: () => '<path d="M-48.5 -28.5q3.5 -1.5 6 .5q1 3.5 -2.5 4.6q-4.4 .4 -3.5 -5.1z" fill="#5fd3a8"/>' },
    dot: { box: [-37, -30, 6, 6], art: () => '<circle cx="-34" cy="-27" r="1.6" fill="#ff5a5f"/>' },
    brush: { box: [-38, -36, 22, 24], o: [-21, -14], art: (L) => `<path d="M-22 -15L-34 -30" stroke="#2b2238" stroke-width="4.4" stroke-linecap="round"/><path d="M-22 -15L-34 -30" stroke="#8a5a3c" stroke-width="2" stroke-linecap="round"/><path d="M-34 -30l-2.4 -3.4" stroke="#c7ccd8" stroke-width="3" stroke-linecap="round"/><path d="M-36.4 -33.4q-2.6 -4 -.4 -6q2.4 2.6 .4 6z" fill="currentColor" stroke="#2b2238" stroke-width="1"/>${kb_mit(L, -21, -14)}` },
    drops: { box: [-48, -50, 20, 14], fx: 1, art: () => '<circle cx="-44" cy="-44" r="1.4" fill="currentColor"/><circle cx="-37" cy="-47" r="1.1" fill="#ffd166"/><circle cx="-32" cy="-42" r="1.2" fill="#5fd3a8"/>' },
    spk: { box: [-42, -40, 12, 12], fx: 1, art: () => kb_SPARK(-36, -34, 1.2) },
  }, beats: [
    { f: kb_fb('focus'), bd: kb_MO.lean, brush: kb_rep(3, [[0, { r: 0 }], [0.5, { r: -14, x: -2, y: -2 }], [1, { r: 0 }]]), p1: [[0, { o: 0, sx: 0.2 }], [0.5, { o: 1, sx: 1 }], [1, {}]] },
    { f: kb_fb('happy', 0.5), bd: kb_MO.tap(2), p1: 'still', brush: kb_rep(2, [[0, {}], [0.5, { r: 10, y: 3 }], [1, {}]]), p2: [[0, { o: 0, s: 0.3 }], [0.35, { o: 1, s: 1.1 }], [0.5, { s: 1 }], [1, {}]], p3: [[0, { o: 0 }], [0.55, { o: 0, s: 0.3 }], [0.8, { o: 1, s: 1.1 }], [1, { s: 1 }]], drops: [[0, { o: 0, y: 4 }], [0.3, { o: 1 }], [1, { o: 0, y: -6 }]] },
    { f: kb_fb('think', 0.55), bd: kb_MO.step, p1: 'still', p2: 'still', p3: 'still', brush: [[0, {}], [0.25, { x: 5, y: 3, r: 18 }], [0.78, { x: 5, y: 3, r: 18 }], [1, {}]] },
    { f: [[0, 'focus'], [0.5, 'wink']], bd: kb_MO.lean, p1: 'still', p2: 'still', p3: 'still', brush: [[0, {}], [0.35, { r: -10, x: -3 }], [0.45, { r: -12, x: -4 }], [0.55, { r: -10, x: -3 }], [1, {}]], dot: [[0, { o: 0 }], [0.44, { o: 0, s: 0.2 }], [0.5, { o: 1, s: 1.4 }], [0.6, { s: 1 }], [1, {}]], spk: [[0, { o: 0 }], [0.5, { o: 0, s: 0.3 }], [0.62, { o: 1, s: 1.2 }], [1, { o: 0, s: 0.8 }]] },
  ] }),
  docs: (L, F) => ({ els: {
    rod: { box: [-52, -44, 28, 7], keep: 1, art: () => `<rect x="-50" y="-42" width="24" height="3.6" rx="1.8" ${kb_O('#b9835a', 2)}/>` },
    paper: { box: [-48, -40, 20, 32], o: [-38, -40], art: () => `<path d="M-47 -40h18v26q-9 3 -18 0z" ${kb_O('#f6ecd2', 2)}/><path d="M-44 -34h12M-44 -30h10M-44 -26h12M-44 -22h8" stroke="#a08a63" stroke-width="1.3" stroke-linecap="round"/>` },
    quill: { box: [-40, -40, 22, 26], o: [-22, -16], art: (L) => `<path d="M-23 -17L-35 -36q4 -1 6 3z" ${kb_O('#ffffff', 1.8)}/><path d="M-23 -17L-36 -34" stroke="#2b2238" stroke-width="1"/>${kb_mit(L, -22, -15)}` },
    stamp: { box: [-48, -50, 16, 20], o: [-40, -32], art: () => `<rect x="-44" y="-49" width="8" height="9" rx="3" ${kb_O('#8a5a3c', 1.8)}/><rect x="-46" y="-40" width="12" height="5" rx="1.4" ${kb_O('#ff5a5f', 1.8)}/>` },
    mark: { box: [-48, -26, 16, 12], art: () => '<rect x="-46" y="-24" width="12" height="7" rx="1.6" fill="none" stroke="#e0464c" stroke-width="1.6"/><path d="M-43.5 -20.5l1.6 1.6 3 -3.2" stroke="#e0464c" stroke-width="1.6" fill="none" stroke-linecap="round"/>' },
    hit: { box: [-52, -30, 24, 12], fx: 1, art: () => kb_SPARK(-49, -24, 0.9) + kb_SPARK(-31, -25, 0.9) },
  }, beats: [
    { f: [[0, 'calm'], [0.5, 'focus']], bd: kb_MO.lean, paper: [[0, { sy: 0.06 }], [0.65, { sy: 1 }], [0.75, { sy: 0.97 }], [1, {}]], quill: [[0, { o: 0 }], [0.6, { o: 0, y: 4 }], [1, { o: 1, y: 0 }]] },
    { f: kb_fb('focus'), bd: kb_MO.tap(3, 0.6), paper: 'still', quill: kb_rep(4, [[0, {}], [0.25, { x: -2, y: 1 }], [0.5, { x: -4 }], [0.75, { x: -2, y: 1 }], [1, {}]]) },
    { f: kb_fb('think', 0.4), bd: kb_MO.back, paper: 'still', quill: [[0, {}], [0.3, { y: 2, r: 10 }], [0.7, { y: 2, r: 10 }], [1, { o: 0 }]] },
    { f: [[0, 'focus'], [0.5, 'happy']], bd: kb_MO.tap(1, 1.3), paper: 'still', stamp: [[0, { o: 0, y: -8 }], [0.15, { o: 1, y: -8 }], [0.42, { y: 10, sy: 1 }], [0.48, { y: 10, sy: 0.8 }], [0.62, { y: 2 }], [0.85, { o: 1, y: -6 }], [1, { o: 0, y: -8 }]], mark: [[0, { o: 0 }], [0.46, { o: 0, s: 0.4 }], [0.52, { o: 1, s: 1.25 }], [0.62, { s: 1 }], [1, {}]], hit: [[0, { o: 0 }], [0.46, { o: 0, s: 0.4 }], [0.54, { o: 1, s: 1.2 }], [0.8, { o: 0 }], [1, { o: 0 }]] },
  ] }),
  ops: (L, F) => ({ els: {
    belt: { box: [-58, -9, 40, 10], keep: 1, art: () => `<rect x="-56" y="-7" width="36" height="5.6" rx="2.8" ${kb_O('#5b6385', 2)}/><circle cx="-52.6" cy="-4.2" r="1.6" fill="#aab3c6"/><circle cx="-38" cy="-4.2" r="1.6" fill="#aab3c6"/><circle cx="-23.4" cy="-4.2" r="1.6" fill="#aab3c6"/>` },
    box: { box: [-30, -18, 12, 12], art: () => `<rect x="-29" y="-17" width="10" height="9" rx="1.2" ${kb_O('#d9a066', 2)}/><path d="M-29 -13.5h10" stroke="#a8743f" stroke-width="1.1"/><rect x="-25.6" y="-17" width="3.2" height="3.4" fill="#f3d9a8"/>` },
    bar: { box: [-56, -32, 26, 7], keep: 1, art: () => `<rect x="-55" y="-30.5" width="24" height="4.6" rx="2.3" ${kb_O('#2a2f3d', 1.8)}/>` },
    fill: { box: [-54.4, -30, 23, 3.6], o: [-54.4, -28.2], art: () => '<rect x="-54.4" y="-29.6" width="22.8" height="2.8" rx="1.4" fill="currentColor"/>' },
    rocket: { box: [-58, -26, 12, 20], o: [-52, -8], art: () => `<path d="M-52 -24q4 4 4 11v4h-8v-4q0 -7 4 -11z" ${kb_O('#eef1f8', 2)}/><circle cx="-52" cy="-16" r="1.8" ${kb_O('#6ed6e8', 1.2)}/><path d="M-56 -11l-2 4h2zM-48 -11l2 4h-2z" ${kb_O('#ff5a5f', 1.4)}/>` },
    flame: { box: [-56, -10, 8, 9], o: [-52, -9], art: () => '<path d="M-54.4 -9h4.8l-2.4 7z" fill="#ffb23f"/><path d="M-53.2 -9h2.4l-1.2 3.6z" fill="#fff2a8"/>' },
    smoke: { box: [-62, -8, 20, 9], fx: 1, art: () => '<circle cx="-57" cy="-3" r="3" fill="#d3d9e6"/><circle cx="-47" cy="-2.6" r="2.6" fill="#d3d9e6"/><circle cx="-52" cy="-1.6" r="2.2" fill="#e8ecf4"/>' },
  }, beats: [
    { f: kb_fb('focus'), bd: kb_MO.lean, box: [[0, { o: 0, y: -8 }], [0.2, { o: 1, y: 0, sy: 0.85 }], [0.3, { sy: 1 }], [1, { x: -12 }]] },
    { f: kb_fb('think', 0.5), bd: kb_MO.still, box: [[0, { x: -12 }], [0.8, { x: -22, o: 1 }], [1, { x: -24, o: 0 }]], fill: [[0, { sx: 0.05 }], [0.7, { sx: 0.8 }], [1, { sx: 1 }]] },
    { f: [[0, 'surprised'], [0.3, 'celebrate']], bd: kb_MO.jump, fill: 'still', rocket: [[0, { o: 0, s: 0.5 }], [0.12, { o: 1, s: 1 }], [0.3, { y: 0.6 }], [0.38, { y: -0.6 }], [0.45, { y: 0 }], [1, { y: -44, o: 0 }]], flame: [[0, { o: 0 }], [0.3, { o: 0 }], [0.4, { o: 1, sy: 1.3 }], [0.5, { sy: 0.8 }], [0.6, { sy: 1.4 }], [0.7, { sy: 0.9 }], [1, { y: -44, o: 0, sy: 1.5 }]], smoke: [[0, { o: 0 }], [0.38, { o: 0, s: 0.4 }], [0.55, { o: 1, s: 1 }], [1, { o: 0, s: 1.5 }]] },
    { f: kb_fb('happy', 0.5), bd: kb_MO.nod(2), fill: [[0, {}], [0.8, {}], [1, { o: 0 }]] },
  ] }),
  chat: (L, F) => {
    const x = F.fx - 30, y = F.ey - 26
    return { els: {
      bub: { box: [x, y, 22, 17], o: [x + 18, y + 15], art: () => `<path d="M${x + 4} ${y + 2}h14q3 0 3 3v5q0 3 -3 3h-3l3 3.2l-6 -3.2h-8q-3 0 -3 -3v-5q0 -3 3 -3z" ${kb_O('#ffffff', 2)}/>` },
      d1: { box: [x + 5, y + 6, 4, 4], art: () => `<circle cx="${x + 7}" cy="${y + 8}" r="1.4" fill="#8a93a8"/>` },
      d2: { box: [x + 9, y + 6, 4, 4], art: () => `<circle cx="${x + 11}" cy="${y + 8}" r="1.4" fill="#8a93a8"/>` },
      d3: { box: [x + 13, y + 6, 4, 4], art: () => `<circle cx="${x + 15}" cy="${y + 8}" r="1.4" fill="#8a93a8"/>` },
      rep: { box: [x - 4, y - 8, 18, 14], o: [x + 2, y + 5], art: () => `<path d="M${x - 1} ${y - 6}h12q3 0 3 3v4q0 3 -3 3h-9l-3 3v-3q-3 0 -3 -3v-4q0 -3 3 -3z" ${kb_O('#7ee2a8', 2)}/><path d="M${x + 5} ${y - 0.5}l-2.6 -2.4q-1 -1.4 .4 -2.3q1.2 -.6 2.2 .6q1 -1.2 2.2 -.6q1.4 .9 .4 2.3z" fill="#ff5a7a"/>` },
      foot: { box: [-6, -4, 10, 6], o: [-1, 0], art: (L) => `<ellipse cx="-1" cy="-0.6" rx="3.8" ry="2.2" ${kb_O(L.color, 2.2)}/>` },
    }, beats: [
      { f: kb_fb('calm'), bd: kb_MO.sway(2), bub: kb_MO.show, d1: kb_rep(3, [[0, {}], [0.25, { y: -1.6 }], [0.5, {}], [1, {}]]), d2: kb_rep(3, [[0, {}], [0.25, {}], [0.5, { y: -1.6 }], [0.75, {}], [1, {}]]), d3: kb_rep(3, [[0, {}], [0.5, {}], [0.75, { y: -1.6 }], [1, {}]]) },
      { f: 'think', bd: kb_MO.look, bub: 'still', d1: 'still', d2: 'still', d3: 'still' },
      { f: [[0, 'surprised'], [0.25, 'happy']], bd: kb_MO.hop, rep: kb_MO.show },
      { f: kb_fb('calm', 0.4), bd: kb_MO.sway(1), rep: [[0, {}], [0.7, {}], [1, { o: 0 }]], foot: kb_rep(4, [[0, {}], [0.3, { r: -16, y: -0.6 }], [0.6, {}], [1, {}]]) },
    ] }
  },
  wait: (L, F, o) => { // agent waiting for you (?) or for an approval (!)
    const hx = F.hx, t = F.top, ch = o.ov === '!' ? '!' : '?'
    return { els: {
      bub: { box: [hx - 14, t - 20, 16, 17], o: [hx - 4, t - 4], art: () => `<path d="M${hx - 11} ${t - 18}h11q3 0 3 3v6q0 3 -3 3h-3l-2 3l-1 -3h-5q-3 0 -3 -3v-6q0 -3 3 -3z" ${kb_O(ch === '!' ? '#f5a04a' : '#8fb8ff', 2)}/>` + (ch === '!' ? `<path d="M${hx - 5.5} ${t - 15.5}v5" stroke="${kb_INK}" stroke-width="2.2" stroke-linecap="round"/><circle cx="${hx - 5.5}" cy="${t - 7.4}" r="1.2" fill="${kb_INK}"/>` : kb_QM(hx - 5.8, t - 11, 0.8)) },
      foot: { box: [-6, -4, 10, 6], o: [-1, 0], art: (L) => `<ellipse cx="-1" cy="-0.6" rx="3.8" ry="2.2" ${kb_O(L.color, 2.2)}/>` },
    }, beats: [
      { f: kb_fb(ch === '!' ? 'worried' : 'think'), bd: kb_MO.still, bub: [[0, { o: 0, s: 0.4 }], [0.15, { o: 1, s: 1.1 }], [0.25, { s: 1 }], [0.6, { y: -1.2 }], [1, {}]] },
      { f: 'think', bd: kb_MO.look, bub: [[0, {}], [0.5, { y: -1.2 }], [1, {}]] },
      { f: kb_fb('calm', 0.4), bd: kb_MO.still, bub: [[0, {}], [0.5, { y: -1.2 }], [1, {}]], foot: kb_rep(4, [[0, {}], [0.3, { r: -16, y: -0.6 }], [0.6, {}], [1, {}]]) },
      { f: [[0, 'sleepy'], [0.6, 'calm']], bd: kb_MO.sigh, bub: [[0, {}], [0.5, { y: -1.2 }], [1, {}]] },
    ] }
  },
  stuck: (L, F) => { // long think with nothing happening: head scratch + "?" cloud
    const hx = F.hx, t = F.top
    return { els: {
      cloud: { box: [hx - 4, t - 22, 20, 17], o: [hx + 2, t - 6], art: () => `<path d="M${hx + 1} ${t - 8}q-4 0 -3.4 -3.6q-2 -4 2.4 -5.4q1.4 -4 6 -2.6q3.4 -2.2 6 1q4 .6 3 4.6q1.4 3.6 -2.6 4.4q-2 2 -5 .8q-3 1.6 -6.4 .8z" ${kb_O('#ffffff', 2)}/><circle cx="${hx - 1}" cy="${t - 5}" r="1.4" ${kb_O('#ffffff', 1.4)}/>` + kb_QM(hx + 7, t - 13, 0.85) },
      scr: { box: [hx - 4, t - 2, 9, 9], o: [hx, t + 2], art: (L) => kb_mit(L, hx + 0.5, t + 2.5, 3) },
    }, beats: [
      { f: kb_fb('confused'), bd: kb_MO.still, cloud: [[0, { o: 0, s: 0.3 }], [0.2, { o: 1, s: 1.08 }], [0.3, { s: 1 }], [1, {}]], scr: [[0, { o: 0, y: 6 }], [0.2, { o: 1, y: 0 }], ...kb_rep(5, [[0, { x: -1.4 }], [0.5, { x: 1.4, y: -0.6 }], [1, { x: -1.4 }]]).map(([u, s]) => [0.2 + u * 0.8, s])] },
      { f: 'worried', bd: kb_MO.jitter, cloud: [[0, {}], [0.5, { s: 1.08 }], [1, {}]], scr: kb_rep(6, [[0, { x: -1.4 }], [0.5, { x: 1.4, y: -0.6 }], [1, { x: -1.4 }]]) },
      { f: [[0, 'sleepy'], [0.7, 'blink']], bd: kb_MO.sigh, cloud: [[0, {}], [0.8, { o: 1 }], [1, { o: 0, y: -3 }]] },
      { f: kb_fb('focus'), bd: kb_MO.lean },
    ] }
  },
}
/** Persona / state beats inserted into a scene (work styles + fatigue + flourish + deep focus). */
function kb_scMods(sc, L, F, o) {
  const hx = F.hx, t = F.top, B = sc.beats
  if (o.deep) { // deep focus: headphones + a soft glow ring, no chin-rubbing breaks
    sc.els.halo = { box: [-26, -56, 52, 58], keep: 1, z: 'back', art: () => '<circle cx="0" cy="-26" r="25" fill="#ffe9a8" opacity=".2"/><circle cx="0" cy="-26" r="18" fill="#fff4cc" opacity=".2"/>' }
    if (L.head !== 'headphones') sc.els.hp = { box: [-32, -60, 64, 66], keep: 1, bd: 1, art: (L, F) => kb_over({ ...L, head: 'headphones', face: 'none', accCol: '#3d7bff' }, F, kb_ol(L.color)) }
    for (const b of B) { b.halo = kb_MO.pulse; if (b.f === 'think' || (Array.isArray(b.f) && b.f.some((s) => s[1] === 'think'))) { b.f = kb_fb('focus'); b.bd = kb_MO.tap(5); b.handR = undefined } }
  }
  if (o.ws === 'meti') { // soi lại: a second look through a small loupe before finishing
    sc.els.loupe = { box: [F.fx - 18, F.ey - 10, 16, 16], o: [F.fx - 6, F.ey + 4], art: (L) => `<circle cx="${F.fx - 11}" cy="${F.ey - 3}" r="4.4" ${kb_O('#dff6ff', 2)}/><path d="M${F.fx - 8} ${F.ey + 0.4}l3 3.4" stroke="${kb_INK}" stroke-width="2.6" stroke-linecap="round"/>${kb_mit(L, F.fx - 5, F.ey + 4, 2.8)}` }
    B.splice(B.length - 1, 0, { f: kb_fb('think', 0.55), bd: kb_MO.lean, loupe: [[0, { o: 0, y: 6 }], [0.2, { o: 1, y: 0 }], [0.45, { x: -1.6 }], [0.7, { x: 1.2 }], [0.88, { o: 1 }], [1, { o: 0, y: 4 }]] })
  } else if (o.ws === 'hasty') { // vội: papers fly, "oops"
    sc.els.sheets = { box: [-50, -44, 30, 26], fx: 0, art: () => `<rect x="-46" y="-40" width="8" height="10" ${kb_O('#fbfaf6', 1.6)} transform="rotate(-18 -42 -35)"/><rect x="-32" y="-34" width="8" height="10" ${kb_O('#fbfaf6', 1.6)} transform="rotate(14 -28 -29)"/>` }
    B.splice(1, 0, { f: [[0, 'oops'], [0.6, 'surprised'], [0.8, 'happy']], bd: kb_MO.jump, sheets: [[0, { o: 0, y: 10, s: 0.5 }], [0.25, { o: 1, y: -2, s: 1, r: -10 }], [0.7, { y: 2, r: 12 }], [1, { o: 0, y: 8, r: 20 }]] })
  } else if (o.ws === 'chill') { // chill: a coffee by the side, a slow sip
    sc.els.cup = { box: [14, -13, 13, 14], o: [20, -6], keep: 1, art: () => `<path d="M16 -11h8l-1 9.4q-.3 1.4 -1.6 1.4h-2.8q-1.3 0 -1.6 -1.4z" ${kb_O('#ffffff', 1.8)}/><path d="M24 -9q3.4 0 3 2.6q-.4 2 -3.4 2" fill="none" stroke="${kb_INK}" stroke-width="1.5"/><path d="M16.6 -9.4h6.8" stroke="#7a4b2e" stroke-width="1.8"/>` }
    sc.els.steam = { box: [16, -22, 8, 10], fx: 1, art: () => '<path d="M18.4 -14q-1.4 -2 0 -4M21.4 -14q-1.4 -2 0 -4" stroke="#c9cfdc" stroke-width="1.2" fill="none" stroke-linecap="round"/>' }
    const sip = [[0, {}], [0.3, { x: -2, y: F.ey + 12 }], [0.7, { x: -2, y: F.ey + 12, r: -22 }], [1, {}]]
    B.splice(B.length - 1, 0, { f: [[0, 'calm'], [0.3, 'blink'], [0.75, 'happy']], bd: kb_MO.back, cup: sip, steam: sip.map(([u, s]) => [u, { ...s, r: 0 }]) })
    for (const b of B) b.steam ??= kb_MO.rise(1)
  } else if (o.ws === 'anx') { // lo âu: sweat drop, glances at the clock
    sc.els.drop = { box: [hx + 6, t + 1, 8, 10], fx: 1, art: () => `<path d="M${hx + 10} ${t + 2}q3 4 0 6.4q-3 -2.4 0 -6.4z" ${kb_O('#8fd8ff', 1.6)}/>` }
    sc.els.clock = { box: [hx - 18, t - 16, 14, 14], o: [hx - 11, t - 9], art: () => `<circle cx="${hx - 11}" cy="${t - 9}" r="5.4" ${kb_O('#ffffff', 2)}/><path d="M${hx - 11} ${t - 12}v3h2.6" stroke="${kb_INK}" stroke-width="1.5" fill="none" stroke-linecap="round"/>` }
    B.splice(B.length - 1, 0, { f: [[0, 'worried'], [0.5, 'oops'], [0.7, 'worried']], bd: kb_MO.jitter, clock: [[0, { o: 0, s: 0.4 }], [0.18, { o: 1, s: 1.15 }], [0.28, { s: 1 }], [0.5, { r: 8 }], [0.6, { r: -8 }], [0.7, { r: 0 }], [1, { o: 0 }]] })
    for (const b of B) b.drop ??= [[0, { o: 0 }], [0.5, { o: 0 }], [0.62, { o: 1 }], [0.95, { o: 1, y: 5 }], [1, { o: 0, y: 6 }]]
  }
  if (o.tired) { // làm lâu: a yawn beat, "z"
    sc.els.zz = { box: [hx + 2, t - 18, 14, 16], fx: 1, art: () => `<text x="${hx + 4}" y="${t - 6}" font-size="7" font-weight="800" fill="#9aa2b5" font-family="system-ui">z</text><text x="${hx + 9}" y="${t - 12}" font-size="5" font-weight="800" fill="#9aa2b5" font-family="system-ui">z</text>` }
    B.splice(B.length - 1, 0, { f: [[0, 'calm'], [0.2, 'sleepy'], [0.85, 'blink']], bd: kb_MO.yawn, zz: [[0, { o: 0, y: 4 }], [0.3, { o: 1 }], [1, { o: 0, y: -6 }]] })
  }
  if (o.near) { // sắp xong: a flourish
    sc.els.star = { box: [hx - 14, t - 14, 28, 16], fx: 1, art: () => kb_SPARK(hx - 9, t - 6, 1.3) + kb_SPARK(hx + 8, t - 9, 1) + kb_SPARK(hx, t - 11, 0.8) }
    const last = B[B.length - 1]; last.f = [[0, 'happy'], [0.4, 'celebrate']]; last.bd = kb_MO.jump; last.star = kb_POP
  }
  return sc
}
const kb_scDone = new Map() // variant key → { cls, nb }
let kb_scSheet = null
const kb_tf = (s, w, h) => `translate(${(100 * (s.x ?? 0) / w).toFixed(2)}%, ${(100 * (s.y ?? 0) / h).toFixed(2)}%) rotate(${s.r ?? 0}deg) scale(${+((s.s ?? 1) * (s.sx ?? 1)).toFixed(3)}, ${+((s.s ?? 1) * (s.sy ?? 1)).toFixed(3)})`
/** Compile a scene variant into CSS keyframes (once per key). Returns { cls, nb }. */
function kb_scCompile(key, sc) {
  let C = kb_scDone.get(key)
  if (C) return C
  const anim = new Set(), B = sc.beats.length, cls = 'kb-S' + kb_scDone.size, eps = 0.15 / B, P = (b, u) => 100 * (b + u) / B, rules = [`.${cls}{--nb:${B}}`]
  const kf = (id, stops) => { stops.sort((a, b) => a[0] - b[0]); stops.push([100, stops[0][1]]); rules.push(`@keyframes ${cls}-${id}{${stops.map(([p, v]) => `${Math.min(100, Math.max(0, p)).toFixed(2)}%{${v}}`).join('')}}.${cls} .kb-k-${id}{animation-name:${cls}-${id}}`) }
  for (const [id, E] of Object.entries(sc.els)) {
    const [, , w, h] = E.box, hid = `transform:${kb_tf({}, w, h)};opacity:0`, st = []
    let moves = false
    for (let b = 0; b < B; b++) {
      let m = sc.beats[b][id]
      if (m === undefined) m = E.keep ? 'still' : null
      if (typeof m === 'string') m = kb_MO[m]
      if (m !== kb_MO.still && m) moves = true
      if (!m) { st.push([P(b, 0), hid], [P(b, 1) - eps, hid]); if (E.keep) moves = true; continue }
      m.forEach(([u, s]) => st.push([u >= 1 ? P(b, 1) - eps : P(b, u), `transform:${kb_tf(s, w, h)};opacity:${s.o ?? 1}`]))
    }
    if (moves || !E.keep) { anim.add(id); kf(id, st) }
  }
  const faces = new Set()
  for (const b of sc.beats) for (const [, e] of Array.isArray(b.f) ? b.f : [[0, b.f ?? 'calm']]) faces.add(e)
  if (faces.size > 1) for (const e of faces) {
    const st = []
    sc.beats.forEach((b, i) => { const seg = Array.isArray(b.f) ? b.f : [[0, b.f ?? 'calm']]; seg.forEach(([u, x], k) => { const v = `opacity:${x === e ? 1 : 0}`; st.push([P(i, u), v], [P(i, seg[k + 1]?.[0] ?? 1) - eps, v]) }) })
    kf('f-' + e, st)
  }
  kb_scSheet ??= document.head.appendChild(document.createElement('style'))
  kb_scSheet.textContent += rules.join('\n') + '\n'
  C = { cls, nb: B, anim, faces: [...faces] }
  kb_scDone.set(key, C)
  return C
}
const kb_pct = (b) => `left:${((b[0] + 32) / 64 * 100).toFixed(3)}%;top:${((b[1] + 60) / 66 * 100).toFixed(3)}%;width:${(b[2] / 64 * 100).toFixed(3)}%;height:${(b[3] / 66 * 100).toFixed(3)}%`
/** Which scene a seated mascot plays: live tool first (Read/Grep → reading, Edit/Write → editing, test commands → test, deploy/build → ops), then the card kind. */
function kb_scPick(t, a, st) {
  if (a?.state === 'waiting' || a?.state === 'blocked') return 'wait'
  if (st === 'review') return 'review'
  const tool = String(a?.tool ?? ''), inp = String(a?.toolInput ?? ''), kind = kb_KIND[t.kind] ? t.kind : 'code'
  if (/^Bash/.test(tool) && /\b(test|jest|vitest|pytest|mocha)\b/.test(inp)) return 'test'
  if (/^Bash/.test(tool) && /\b(deploy|docker|build|release|publish|push|kubectl)\b/.test(inp)) return 'ops'
  if (/^Web/.test(tool)) return 'research'
  if (/^(Read|Grep|Glob|LS|NotebookRead)/.test(tool)) return kind === 'research' || kind === 'docs' ? 'research' : 'codeRead'
  if (!tool && a?.state === 'working' && t.started && kb_now() - (t.moved ?? t.started) > 9e5) return 'stuck' // > 15 min in the column, no tool running
  return { code: 'codeEdit', fix: 'fix', research: 'research', ui: 'ui', test: 'test', docs: 'docs', ops: 'ops', chat: 'chat' }[kind] ?? 'codeEdit'
}
// layout nudges (units) so nothing climbs into the title row: '*' = every element of the scene
const kb_SHIFT = { ui: { '*': [2, 8] }, docs: { '*': [6, 8] }, chat: { bub: [2, 15], d1: [2, 15], d2: [2, 15], d3: [2, 15], rep: [0, 31] }, wait: { bub: [-10, 15] }, stuck: { cloud: [-22, 15] },
  _: { clock: [-6, 11], zz: [8, 15], star: [0, 9], bulb: [0, 0] } }
const kb_scHold = new Map() // mid → { sc, id, at }: the scene it plays and since when
function kb_sit(t, L, mid, st) {
  const a = kb_rp ? null : kb_byId.get(t.agent) ?? (mid.includes('#') ? null : kb_byId.get(mid)), el = t.started ? kb_now() - t.started : 0
  let sc = kb_scPick(t, a, st)
  const hold = kb_scHold.get(mid), now = performance.now()
  if (hold && hold.id === t.id && hold.sc !== sc && sc !== 'wait' && hold.sc !== 'wait' && now - hold.at < 8000) sc = hold.sc // a scene plays ≥ 8 s before the live tool may switch it
  else if (!hold || hold.sc !== sc || hold.id !== t.id) kb_scHold.set(mid, { sc, id: t.id, at: now })
  const ov = a?.state === 'blocked' ? '!' : a?.state === 'waiting' ? '?' : '', ck = kb_chkInfo.get(t.key) ?? kb_splitInfo.get(t.key)
  const o = { ws: L.pers.ws ?? 'meti', ov, tired: el > 6e5, near: !!ck && ck.n >= 2 && ck.d / ck.n >= 0.75, fail: kb_mix('fail·' + t.id) % 3 === 0,
    deep: (sc === 'codeEdit' || sc === 'fix') && el > 18e4 && el <= 6e5 }
  if (sc === 'wait' || sc === 'stuck') o.ws = o.tired = o.near = false
  const h = kb_mix('sit·' + mid), bt = 1.3 * { hasty: 0.74, meti: 1.18, chill: 1.1, anx: 0.94 }[o.ws || 'meti'] * (o.tired ? 1.35 : 1) * (o.near ? 0.85 : 1) * (0.92 + (h % 160) / 1000)
  const key = [sc, L.shape, o.ws, o.ov, o.tired, o.near, sc === 'test' && o.fail, o.deep].join('|')
  return {
    key: [mid, key].join(),
    html: () => {
      const F = kb_fam(L.shape, 1), S = kb_scMods(kb_SCN[sc](L, F, o), L, F, o)
      for (const [id, E] of Object.entries(S.els)) E.d = kb_SHIFT[sc]?.[id] ?? kb_SHIFT[sc]?.['*'] ?? kb_SHIFT._[id]
      S.els.bd = { box: [-32, -60, 64, 66], o: [0, 0], keep: 1, body: 1 }
      const C = kb_scCompile(key, S)
      const dl = ((h >>> 10) % 1000) / 1000 * C.nb * bt
      const el2 = (id, E) => { // E.d nudges box + art together (origins are relative to the box, so they follow)
        const [dx, dy] = E.d ?? [0, 0], b = [E.box[0] + dx, E.box[1] + dy, E.box[2], E.box[3]]
        return `<i class="kb-x${C.anim.has(id) ? ' kb-k kb-k-' + id : ''}${E.fx ? ' kb-fxp' : ''}" style="${kb_pct(b)};transform-origin:${E.o ? `${((E.o[0] - E.box[0]) / E.box[2] * 100).toFixed(1)}% ${((E.o[1] - E.box[1]) / E.box[3] * 100).toFixed(1)}%` : '50% 50%'}"><svg viewBox="${b.join(' ')}">${E.d ? `<g transform="translate(${dx} ${dy})">${E.art(L, F)}</g>` : E.art(L, F)}</svg></i>`
      }
      const E = Object.entries(S.els).filter(([, e]) => !e.body), back = E.filter(([, e]) => e.z === 'back'), inBd = E.filter(([, e]) => e.bd), front = E.filter(([, e]) => !e.bd && e.z !== 'back')
      const faces = C.faces.length > 1 ? C.faces.map((e) => kb_seatFace(L, e, `kb-fc kb-k kb-k-f-${e}`)).join('') : kb_seatFace(L, C.faces[0], 'kb-fc')
      return `<div class="kb-sit ${C.cls}" style="--bt:${bt.toFixed(3)}s;--dl:-${dl.toFixed(2)}s" aria-hidden="true"><div class="kb-stg">` +
        back.map(([id, e]) => el2(id, e)).join('') + `<div class="kb-bd${C.anim.has('bd') ? ' kb-k kb-k-bd' : ''}">${kb_seatBody(L)}${faces}${kb_seatOver(L)}${inBd.map(([id, e]) => el2(id, e)).join('')}</div>` +
        front.map(([id, e]) => el2(id, e)).join('') + `</div></div>`
    },
  }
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
  const groups = kb_groups(), cols = { todo: [], doing: [], review: [], done: [] }, counts = { todo: 0, doing: 0, review: 0, done: 0 }
  for (const t of kb_tasks.values()) {
    if (!kb_shows(t) || kb_hide.has(t.id)) continue
    const st = kb_shown.get(t.id) ?? kb_st(t)
    cols[st].push(t); counts[st]++
  }
  cols.todo.sort((a, b) => (a.created ?? 0) - (b.created ?? 0)) // queue: next up on top
  cols.doing.sort((a, b) => (b.started ?? b.created ?? 0) - (a.started ?? a.created ?? 0))
  cols.review.sort((a, b) => kb_mv(b) - kb_mv(a))
  cols.done.sort((a, b) => (b.finished ?? b.created ?? 0) - (a.finished ?? a.created ?? 0))
  kb_att = new Set()
  for (const s of kb_COLS) cols[s] = kb_attach(cols[s])
  // seats: each mascot sits on the In-progress / Kiểm tra card it moved last (unless it is flying); its other cards get a "cùng mascot" marker
  kb_seats = kb_bestSeats(cols); kb_sitOf = new Map()
  for (const [mid, id] of kb_seats) kb_sitOf.set(id, { mid })
  for (const t of [...cols.doing, ...cols.review]) { const at = kb_seats.get(kb_mid(t)); if (at != null && at !== t.id) kb_sitOf.set(t.id, { same: kb_tasks.get(at)?.key ?? '' }) }
  const doneShow = cols.done.filter((t, i) => i < kb_doneLimit || kb_busy.has(t.id)) // carried cards stay even past the cut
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
      if (n.textContent !== counts[s].toLocaleString('vi-VN')) { n.textContent = counts[s].toLocaleString('vi-VN'); if (kb_ready && !kb_rm()) n.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.3,1.6,.5,1)' }) }
      kb_q$('.kb-empty', col).hidden = want.length > 0
      if (s === 'done') {
        const more = kb_q$('.kb-more', col), rest = cols.done.length - doneShow.length
        more.hidden = rest <= 0
        if (rest > 0) more.textContent = `Xem thêm ${Math.min(rest, 40)} thẻ · còn ${rest.toLocaleString('vi-VN')}`
      }
    }
  }
  if (flip) kb_flip(apply); else apply()
  const ss = [...kb_seats].join() + '|' + [...kb_out].join()
  if (ss !== kb_seatSig) { kb_seatSig = ss; kb_dock() }
  for (const id of kb_new) { // new requests pop into their column
    const el = kb_cards.get(id)
    if (!el?.isConnected) continue
    if (kb_rm()) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' }) // reduced motion: cross-fade only
    else el.animate([{ opacity: 0, transform: 'translateY(-14px) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.25,1.45,.45,1)' })
  }
  kb_new.clear()
  kb_kpis(cols)
}
const kb_mv = (t) => t.moved ?? t.started ?? t.created ?? 0
/** mid → id of the card it sits on: among its visible In-progress / Kiểm tra cards (not carried), the one that changed column last. */
function kb_bestSeats(cols) {
  const best = new Map()
  for (const t of [...cols.doing, ...cols.review]) {
    const mid = kb_mid(t)
    if (kb_out.has(mid) || kb_cards.get(t.id)?.classList.contains('kb-hold')) continue
    const b = best.get(mid)
    if (!b || kb_mv(t) > kb_mv(b) || (kb_mv(t) === kb_mv(b) && String(t.key) > String(b.key))) best.set(mid, t)
  }
  return new Map([...best].map(([m, t]) => [m, t.id]))
}
/** Checklist items follow right under their request when both are in the column (kb_att marks them); the others stay grouped together. */
function kb_attach(list) {
  if (!list.some((t) => t.check)) return list
  const req = new Set(list.filter((t) => !t.check).map((t) => t.key)), under = new Map(), out = [], seen = new Set()
  for (const t of list) if (t.check && t.from) { const g = under.get(t.from) ?? []; g.push(t); under.set(t.from, g) }
  for (const g of under.values()) g.sort((a, b) => (a.created ?? 0) - (b.created ?? 0) || String(a.key).localeCompare(String(b.key), 'en', { numeric: true }))
  for (const t of list) {
    if (t.check && t.from) {
      if (req.has(t.from) || seen.has(t.from)) continue
      seen.add(t.from); out.push(...under.get(t.from)); continue
    }
    out.push(t)
    if (!t.check && under.has(t.key)) for (const c of under.get(t.key)) { out.push(c); kb_att.add(c.id) }
  }
  return out
}
function kb_flash(el) { if (el?.isConnected) { el.classList.remove('kb-flash'); void el.offsetWidth; el.classList.add('kb-flash') } }

// ---------- top bar: live KPIs + "what the team is doing now" mix ----------
function kb_kpis(cols) {
  const root = kb_q$('#kb'), day = new Date(kb_now()).setHours(0, 0, 0, 0)
  const all = [...kb_tasks.values()].filter((t) => kb_shows(t) && !t.check) // checklist items are steps, not requests
  const today = all.filter((t) => kb_st(t) === 'done' && t.outcome !== 'cancel' && (t.finished ?? 0) >= day)
  const bugs = today.filter((t) => t.kind === 'fix').length
  const lt = (today.length ? today : all.filter((t) => kb_st(t) === 'done' && t.outcome !== 'cancel' && t.finished && t.created).slice(-100))
  const avg = lt.length ? lt.reduce((s, t) => s + (t.finished - t.created), 0) / lt.length : 0
  const tile = (ic, v, label, cls = '') => `<div class="kb-kpi ${cls}">${kb_ico(ic, 16)}<b>${v}</b><span>${label}</span></div>`
  const n = (c) => cols[c].filter((t) => !t.check).length
  const html = tile('chat', n('todo'), 'yêu cầu chờ', 'k-todo') + tile('bolt', n('doing'), 'đang xử lý', 'k-doing') + tile('review', n('review'), 'đang kiểm tra', 'k-review') +
    tile('check', today.length, 'xong hôm nay', 'k-done') + tile('fix', bugs, 'bug đã sửa', 'k-fix') + tile('clock', avg ? kb_dur(avg) : '—', 'trung bình mỗi việc', 'k-time')
  const k = kb_q$('.kb-kpis', root)
  if (k._h !== html) { k._h = html; k.innerHTML = html }
  const mix = new Map()
  for (const t of [...cols.doing, ...cols.review]) { if (t.check) continue; const kd = kb_KIND[t.kind] ? t.kind : 'code'; mix.set(kd, (mix.get(kd) ?? 0) + 1) }
  const parts = [...mix].sort((a, b) => b[1] - a[1]), total = parts.reduce((s, p) => s + p[1], 0)
  const mhtml = total
    ? `<span class="kb-mix-l">Đang làm</span><span class="kb-mix-bar">${parts.map(([kd, n]) => `<i style="flex:${n};background:${kb_KIND[kd][1]}"></i>`).join('')}</span>` +
      `<span class="kb-mix-t">${parts.map(([kd, n]) => `<span><i style="background:${kb_KIND[kd][1]}"></i>${n} ${kb_KIND[kd][2]}</span>`).join('')}</span>`
    : '<span class="kb-mix-l">Đội đang rảnh: chưa có việc đang làm</span>'
  const m = kb_q$('.kb-mix', root)
  if (m._h !== mhtml) { m._h = mhtml; m.innerHTML = mhtml }
}

// ---------- sidebar: agents (the mascots wait here; click = CLI filter) ----------
function kb_dock() {
  const list = kb_q$('#kb .kb-dock-list')
  if (!list) return
  const agents = kb_agents(), doing = new Map()
  for (const t of kb_tasks.values()) if (kb_WORKING(kb_st(t)) && !t.check) { const r = kb_root(t), p = doing.get(r); if (!p || (t.started ?? 0) > (p.started ?? 0)) doing.set(r, t) }
  const keep = new Set()
  agents.forEach((a, i) => {
    let s = kb_slots.get(a.id)
    const L = kb_look(a.id)
    if (!s) {
      const slot = document.createElement('button')
      slot.className = 'kb-agent'; slot.dataset.id = a.id; slot.style.setProperty('--lc', L.color)
      slot.innerHTML = `<span class="kb-seat">${kb_svg(L, kb_DW)}<i class="kb-badge"></i><i class="kb-wave"></i><i class="kb-zs"><b>z</b><b>z</b><b>Z</b></i></span><span class="kb-a-txt"><span class="kb-a-row"><b class="kb-a-name"></b><span class="kb-a-cli"></span></span><span class="kb-a-now"></span></span>`
      slot.style.setProperty('--bd', `-${(kb_mix('br·' + a.id) % 3000) / 1000}s`)
      s = { slot, rig: kb_rig(kb_q$('svg', slot), L), sig: '' }
      s.rig.css = true
      kb_slots.set(a.id, s)
      if (kb_ready && a.state !== 'gone' && !kb_rp) { slot.classList.add('kb-hi'); s.hi = true; s.rig.mood = 'happy'; setTimeout(() => { s.hi = false; s.slot.classList.remove('kb-hi'); s.rig.mood = null; s.rig.last = '' }, 2600) } // a new CLI waves hello
    }
    keep.add(a.id)
    if (list.children[i] !== s.slot) list.insertBefore(s.slot, list.children[i] ?? null)
    const st = kb_STATE[a.state] ?? kb_STATE.done, cur = doing.get(a.id), on = !kb_filter || kb_filter.has(a.id)
    const act = kb_activity(a), seatKey = kb_tasks.get(kb_seats.get(a.id))?.key, away = kb_out.has(a.id) || !!seatKey
    const seatSt = kb_shown.get(kb_seats.get(a.id)), seatT = kb_tasks.get(kb_seats.get(a.id))
    const now = a.state === 'gone' ? 'Đã đóng' : seatKey ? `${seatSt === 'review' ? 'Đang kiểm tra' : seatT?.check ? 'Đang làm mục' : 'Đang làm'} ${seatKey}` : kb_out.has(a.id) ? 'Đang chạy trên bảng' : cur ? `${cur.key} · ${act ?? 'đang xử lý'}` : a.state === 'working' ? act : st[0]
    if (a.state === 'gone' && s.rig.state && s.rig.state !== 'gone' && kb_ready && !kb_rp) { s.slot.classList.add('kb-bye'); setTimeout(() => s.slot.classList.remove('kb-bye'), 3200) } // CLI closed: yawn, drift off, z z
    s.rig.away = away; s.card = kb_seats.get(a.id) ?? null
    s.rig.state = a.state; s.rig.work = kb_workOf(a, cur?.kind)
    const sig = [a.title, a.type, a.state, now, on, !!kb_filter, away].join('|')
    if (sig === s.sig) return
    s.sig = sig
    s.slot.className = `kb-agent kb-st-${st[1]}` + (on ? '' : ' kb-off') + (kb_filter && on ? ' kb-pick' : '') + (s.rig.away ? ' kb-away' : '') + (s.hi ? ' kb-hi' : '') + (s.slot.classList.contains('kb-bye') ? ' kb-bye' : '')
    s.slot.setAttribute('aria-pressed', String(!!kb_filter && on))
    s.slot.title = `${L.name} — ${a.title ?? a.id}${a.ws ? ' · ' + a.ws : ''}\nTính cách: ${L.pers.t}, ${L.flavor}${seatKey ? `\nBấm mascot để tới thẻ ${seatKey}` : ''}\nBấm để ${!kb_filter ? 'chỉ xem CLI này' : on ? 'bỏ khỏi bộ lọc' : 'thêm vào bộ lọc'}`
    kb_q$('.kb-a-name', s.slot).textContent = L.name
    kb_q$('.kb-a-cli', s.slot).textContent = a.type ?? a.title ?? ''
    kb_q$('.kb-a-now', s.slot).textContent = now
    kb_q$('.kb-badge', s.slot).textContent = a.state === 'blocked' ? '!' : a.state === 'waiting' ? '?' : a.state === 'gone' ? 'z' : ''
  })
  for (const [id, s] of kb_slots) if (!keep.has(id) && !kb_run.has(id)) { s.slot.remove(); kb_slots.delete(id) }
  const live = agents.filter((a) => a.state !== 'gone'), work = live.filter((a) => a.state === 'working').length
  kb_q$('#kb .kb-side-n').textContent = `${live.length} CLI` + (agents.length > live.length ? ` · ${agents.length - live.length} đã đóng` : '')
  kb_q$('#kb .kb-meter').innerHTML = `<span class="kb-meter-bars">${live.map((_, i) => `<i class="${i < work ? 'on' : ''}"></i>`).join('')}</span><b>${work} / ${live.length}</b> agent đang làm`
  const f = kb_q$('#kb .kb-filter')
  f.innerHTML = kb_filter
    ? `<span>Đang lọc ${kb_filter.size}/${agents.length} CLI</span><button class="kb-clear" type="button">${kb_ico('x', 12)}Bỏ lọc</button>`
    : '<span>Bấm một agent để lọc bảng theo CLI</span>'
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
function kb_fx(cls, x, y, frames, ms, css = '', ease = 'cubic-bezier(.15,.7,.3,1)') {
  if (kb_rm()) return
  const e = document.createElement('i')
  e.className = cls; e.style.cssText = `left:${x}px;top:${y}px;${css}`
  kb_q$('#kb .kb-fly').append(e)
  e.animate(frames, { duration: ms, easing: ease, fill: 'forwards' }).onfinish = () => e.remove()
}
function kb_dust(x, y, k, s = 1) {
  const n = k > 3 ? 7 : 5
  for (let i = 0; i < n; i++) {
    const q = (i / (n - 1)) * 2 - 1, dx = q * (16 + k * 5) * s, dy = (-4 - Math.random() * 6) * s, sz = (5 + Math.random() * 5) * s
    kb_fx('kb-dust', x + q * 10 * s, y, [{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 0.8 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.3)`, opacity: 0 }], 380 + Math.random() * 160, `width:${sz}px;height:${sz}px`)
  }
}
function kb_streak(x, y, dir, s = 1, a = 1) { // skid / brake marks: elongated puffs thrown backwards
  const w = (14 + Math.random() * 10) * s
  kb_fx('kb-streak', x - dir * 12 * s, y - 2 - Math.random() * 4 * s, [{ transform: 'translate(-50%,-50%) scaleX(.35)', opacity: 0.75 * a }, { transform: `translate(calc(-50% - ${dir * (22 + Math.random() * 14) * s}px), calc(-50% - ${3 * s}px)) scaleX(1.3)`, opacity: 0 }], 360 + Math.random() * 120, `width:${w}px;height:${3.5 * s}px`)
}
/** Small crisp particles (squares / diamonds) in a colour, e.g. the card's kind colour on impact. */
function kb_bits(x, y, color, n = 6, s = 1) {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * (0.1 + 0.8 * i / Math.max(1, n - 1)), d = (14 + Math.random() * 14) * s, z = (2.5 + Math.random() * 2) * s
    kb_fx('kb-bit', x, y, [{ transform: 'translate(-50%,-50%) rotate(45deg) scale(1)', opacity: 1 }, { transform: `translate(calc(-50% + ${(Math.cos(a) * d).toFixed(1)}px), calc(-50% + ${(Math.sin(a) * d + 10 * s).toFixed(1)}px)) rotate(225deg) scale(.4)`, opacity: 0 }], 420 + Math.random() * 160, `width:${z.toFixed(1)}px;height:${z.toFixed(1)}px;background:${color}`)
  }
}
/** Card micro-bounce when a mascot lands on it (additive WAAPI: composes with a running FLIP transform). */
function kb_bump(el, f) {
  if (!el?.isConnected || kb_rm()) return
  el.animate([{ transform: 'none' }, { transform: 'translateY(2.5px) scale(1.012, .975)' }, { transform: 'translateY(-1px)' }, { transform: 'none' }], { duration: 340, easing: 'ease-out', composite: 'add' })
  if (f) kb_bits(f.x, f.y, getComputedStyle(el).getPropertyValue('--kc').trim() || '#ffd27a', kb_lv === 'high' ? 8 : 5, Math.max(0.7, f.s * 2.2))
}
/** Motion trail on a fast hop: a fading smear of the mascot's colour along the velocity. */
function kb_trail(f) {
  const r = f.rig, v = Math.hypot(r.vx, r.vy), sz = 60 * f.s
  kb_fx('kb-trail', f.x, f.y - 50 * f.s, [{ transform: `translate(-50%,-50%) rotate(${Math.atan2(r.vy, r.vx).toFixed(2)}rad) scale(${Math.min(2.2, v / 700).toFixed(2)}, .7)`, opacity: 0.38 }, { transform: `translate(-50%,-50%) rotate(${Math.atan2(r.vy, r.vx).toFixed(2)}rad) scale(.4, .3)`, opacity: 0 }], 260, `width:${sz.toFixed(0)}px;height:${sz.toFixed(0)}px;background:${r.L.color}`, 'ease-out')
}
/** Done celebration variety pack: jump, spin, trophy, fireworks, dance (one per trip, seeded). */
function* kb_celebrate(f, rng) {
  const k = ['jump', 'spin', 'trophy', 'fireworks', 'dance'][Math.floor(rng() * 5)], p = { x: f.x, y: f.y }, hop = (h, d, o = {}) => kb_hop(f, () => p, { h: h * f.hop, dur: d / f.sp, ease: (u) => u, ...o })
  f.rig.mood = 'happy'
  if (k === 'spin') { yield* kb_crouch(f, 0.06); kb_land(f, yield* hop(30, 0.36, { spin: rng() < 0.5 ? 360 : -360 }), 0) }
  else if (k === 'trophy' || k === 'fireworks') {
    const h = kb_head(f)
    if (k === 'trophy') kb_fx('kb-trophy', h.x, h.y, [{ transform: 'translate(-50%,-50%) translateY(8px) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-50%) translateY(-10px) scale(1.15)', opacity: 1, offset: 0.3 }, { transform: 'translate(-50%,-50%) translateY(-14px) scale(1)', opacity: 1, offset: 0.8 }, { transform: 'translate(-50%,-50%) translateY(-18px) scale(.9)', opacity: 0 }], 1000)
    else for (let i = 0; i < 3; i++) setTimeout(() => kb_bits(h.x + (i - 1) * 16, h.y - 12 - (i % 2) * 8, ['#ffd166', '#ff6fb5', '#6ed6e8'][i], 9, 1.1), i * 160)
    yield* kb_crouch(f, 0.05); kb_land(f, yield* hop(16, 0.24), 0); yield* kb_wait(0.25)
  } else if (k === 'dance') for (let i = 0; i < 3; i++) { f.rig.face2.t = i % 2 ? -1 : 1; f.rig.wob.v += (i % 2 ? -1 : 1) * 120; kb_land(f, yield* hop(10, 0.16), 0) }
  else { yield* kb_crouch(f, 0.05); kb_land(f, yield* hop(22, 0.26), 0) }
}
function kb_sparkle(el, cancel) {
  const r = kb_rect(el)
  if (cancel) { kb_dust(r.x + r.w / 2, r.y + r.h / 2, 2); return }
  const cols = ['#ffd27a', '#7ee2a8', '#ffffff', '#9fc8ff']
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.random() * 0.3, d = 26 + Math.random() * 30
    const x = r.x + r.w / 2 + Math.cos(a) * r.w * 0.38, y = r.y + r.h / 2 + Math.sin(a) * r.h * 0.42
    kb_fx('kb-spark', x, y, [{ transform: 'translate(-50%,-50%) scale(0) rotate(0deg)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d}px)) scale(1) rotate(90deg)`, opacity: 1, offset: 0.55 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d * 1.3}px), calc(-50% + ${Math.sin(a) * d * 1.3}px)) scale(.2) rotate(160deg)`, opacity: 0 }], 700 + Math.random() * 220, `color:${cols[i % 4]}`)
  }
}

// ---------- motion: hops, styles, legs ----------
function kb_rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } } // mulberry32
const kb_STYLE_K = ['calm', 'rush', 'chill', 'brake', 'slide']
const kb_STYLE_W = { 'Nhanh nhảu': [0, 4, 0, 2, 3], 'Hăng hái': [0, 3, 1, 2, 3], 'Cẩn thận': [4, 0, 1, 3, 0], 'Điềm tĩnh': [3, 0, 3, 1, 0], 'Hay lo': [2, 2, 0, 3, 1], 'Cầu toàn': [3, 1, 0, 3, 1],
  'Tỉ mỉ': [4, 1, 0, 3, 1], 'Lạc quan': [1, 1, 4, 0, 3] }
function kb_pickStyle(L, rng) {
  if (kb_dbg.style) return kb_dbg.style
  const w = kb_STYLE_W[L.pers.t] ?? [1, 1, 1, 1, 1]
  let x = rng() * w.reduce((a, b) => a + b, 0)
  for (let i = 0; i < w.length; i++) { x -= w[i]; if (x < 0) return kb_STYLE_K[i] }
  return 'calm'
}
function kb_flyer(root) { return kb_flyerL(kb_slots.get(root).rig.L) }
function kb_flyerL(L) {
  const el = document.createElement('div')
  el.className = 'kb-flyer'; el.innerHTML = kb_svg(L, kb_FB, '', 'calm', 1)
  kb_q$('#kb .kb-fly').append(el)
  const rig = kb_rig(el.querySelector('svg'), L, 1)
  rig.wrap = true; rig.bodyT = ''
  const f = { el, rig, x: 0, y: 0, s: kb_DW / kb_FB, sp: L.pers.sp * kb_TEMPO, hop: L.pers.hop }
  kb_flyers.add(f)
  return f
}
function* kb_wait(s) { let t = 0; while (t < s) t += yield }
function* kb_crouch(f, s = 0.08) { // anticipation: squash down, then spring up into the stretch
  f.rig.crouch = -0.2
  yield* kb_wait(s / f.sp)
  f.rig.crouch = 0; f.rig.sq.v += 4.8
}
function kb_land(f, k, dir = 0) {
  const r = f.rig
  r.sq.v -= k; r.wob.v += dir * 90 * k
  if (k > 1.4) kb_dust(f.x, f.y, k, f.s * 2)
}
/** One hop to a (possibly moving) target. o: h, dur, peak (0..1, where the apex sits), side (sideways bulge), ease, spin, sTo (scale target). Returns impact. */
function* kb_hop(f, to, o) {
  const ax = f.x, ay = f.y, s0 = f.s, r = f.rig
  r.inAir = true
  let t = 0, px = ax, py = ay
  while (t < o.dur) {
    const dt = yield
    if (!dt) continue
    t = Math.min(o.dur, t + dt)
    const b = to(), u = t / o.dur, e = o.ease(u), pk = o.peak ?? 0.5
    const s = u < pk ? 0.5 * u / pk : 0.5 + 0.5 * (u - pk) / (1 - pk)
    const dx = b.x - ax, dy = b.y - ay, len = Math.hypot(dx, dy) || 1, bulge = (o.side ?? 0) * Math.sin(Math.PI * u) * Math.min(70, len * 0.18)
    f.x = ax + dx * e - (dy / len) * bulge; f.y = ay + dy * e + (dx / len) * bulge - o.h * 4 * s * (1 - s)
    if (o.sTo) f.s = s0 + (o.sTo() - s0) * Math.min(1, e * 1.15)
    if (o.spin) r.spin = o.spin * (u * u * (3 - 2 * u))
    r.vx = (f.x - px) / dt; r.vy = (f.y - py) / dt; px = f.x; py = f.y
    if (kb_lv !== 'off' && Math.hypot(r.vx, r.vy) > 900 && t - (f.trailAt ?? -1) > 0.035) { f.trailAt = t; kb_trail(f) }
  }
  f.trailAt = -1
  r.inAir = false; r.spin = 0
  const k = kb_clamp(r.vy / 180, 0.8, 4.5)
  r.vx = r.vy = 0
  return k
}
const kb_easeIO = (u) => u * u * (3 - 2 * u) * 0.45 + u * 0.55
/** One leg of a trip (dock → card, carry, card → dock) in a motion style. */
function* kb_leg(f, to, style, rng, sTo, carry) {
  const r = f.rig, sp = f.sp
  let b = to()
  const dist = Math.hypot(b.x - f.x, b.y - f.y), dir = Math.sign(b.x - f.x) || 1
  if (dist < 3) return
  const side = rng() * 2 - 1, peak = 0.36 + rng() * 0.26
  if (style === 'rush') { // vội vã: leaning forward, quick small hops
    const n = kb_clamp(Math.round(dist / 95), 2, 6)
    r.leanT = dir * 12
    for (let i = 0; i < n; i++) {
      const sx = f.x, sy = f.y, k = 1 / (n - i), bb = to(), mid = { x: sx + (bb.x - sx) * k, y: sy + (bb.y - sy) * k }
      yield* kb_crouch(f, 0.03)
      const imp = yield* kb_hop(f, i === n - 1 ? to : () => mid, { h: (12 + rng() * 14) * f.hop, dur: (0.11 + rng() * 0.04) / sp, peak: 0.42 + rng() * 0.1, side: side * 0.25, ease: (u) => u, sTo })
      kb_land(f, imp * 0.55, dir)
    }
    r.leanT = 0
  } else if (style === 'chill') { // chill: lazy floaty arc, maybe a spin
    yield* kb_crouch(f, 0.1)
    const imp = yield* kb_hop(f, to, { h: kb_clamp(60 + dist * 0.26, 60, 170) * f.hop, dur: kb_clamp(0.36 + dist / 2000, 0.4, 0.72) / sp, peak, side, ease: (u) => u * u * (3 - 2 * u), spin: !carry && rng() < 0.6 ? 360 * dir : 0, sTo })
    kb_land(f, imp * 0.75, dir)
  } else if (style === 'brake') { // phanh: fast low arc that decelerates hard, then a lean-back
    yield* kb_crouch(f, 0.05)
    r.leanT = dir * 9
    const imp = yield* kb_hop(f, to, { h: kb_clamp(22 + dist * 0.1, 22, 70) * f.hop, dur: kb_clamp(0.2 + dist / 2800, 0.22, 0.42) / sp, peak: 0.28 + rng() * 0.1, side: side * 0.5, ease: (u) => 1 - Math.pow(1 - u, 3.4), sTo })
    r.leanT = -dir * 16; r.tilt.v -= dir * 140
    kb_land(f, imp, dir)
    for (let i = 0; i < 3; i++) kb_streak(f.x, f.y, dir, f.s * 2)
    yield* kb_wait(0.1)
    r.leanT = 0
  } else if (style === 'slide') { // trượt: land short with momentum and skid to a stop
    const short = Math.min(80, dist * 0.34), land = () => { const bb = to(); return { x: bb.x - dir * short, y: bb.y } }
    yield* kb_crouch(f, 0.05)
    r.leanT = dir * 6
    const imp = yield* kb_hop(f, land, { h: kb_clamp(26 + dist * 0.13, 26, 100) * f.hop, dur: kb_clamp(0.22 + dist / 2400, 0.24, 0.46) / sp, peak, side, ease: kb_easeIO, sTo })
    kb_land(f, imp * 0.7, dir)
    r.leanT = -dir * 12; r.crouch = -0.1
    const sx = f.x, sy = f.y, dur = (0.2 + short / 700) / sp
    let t = 0, dust = 0
    while (t < dur) {
      const dt = yield
      if (!dt) continue
      t = Math.min(dur, t + dt)
      const u = t / dur, e = 1 - Math.pow(1 - u, 2.4), bb = to()
      f.x = sx + (bb.x - sx) * e; f.y = sy + (bb.y - sy) * e
      r.vx = 0
      if (sTo) f.s = sTo()
      if (t - dust > 0.045 && u < 0.8) { dust = t; kb_streak(f.x, f.y, dir, f.s * 2, 1 - u) }
    }
    r.crouch = 0; r.leanT = 0; r.wob.v += dir * 160; r.sq.v += 1.4
  } else { // từ tốn: one (or two) unhurried arcs
    const n = dist > 440 ? 2 : 1
    for (let i = 0; i < n; i++) {
      const sx = f.x, sy = f.y, bb = to(), k = 1 / (n - i), mid = { x: sx + (bb.x - sx) * k, y: sy + (bb.y - sy) * k }, leg = Math.hypot(mid.x - sx, mid.y - sy)
      yield* kb_crouch(f, 0.08)
      const imp = yield* kb_hop(f, i === n - 1 ? to : () => mid, { h: kb_clamp(30 + leg * 0.17, 32, 110) * f.hop, dur: kb_clamp(0.28 + leg / 2100, 0.3, 0.55) / sp, peak, side: side * 0.6, ease: kb_easeIO, sTo })
      kb_land(f, imp, dir)
    }
  }
}

// ---------- the trip: sidebar → card → new column → sidebar ----------
function kb_clone(el, i, f) {
  const r = kb_rect(el), c = el.cloneNode(true)
  c.classList.add('kb-clone'); c.removeAttribute('tabindex'); c.removeAttribute('role'); c.removeAttribute('title'); c.style.width = r.w + 'px'; c.style.zIndex = String(10 - i)
  const gx = f.x - r.x, gy = f.y - r.y
  c.style.transformOrigin = `${gx}px ${gy}px`
  c.style.transform = `translate3d(${r.x}px, ${r.y}px, 0)`
  kb_q$('#kb .kb-fly').append(c)
  el.classList.add('kb-hold')
  if (el._f) { el._f = null; el.style.transform = ''; kb_flips.delete(el) }
  const o = { el, c, f, i, gx, gy, px: kb_sp(r.x), py: kb_sp(r.y), rot: kb_sp(0), lift: kb_sp(0), free: false, delay: 0, prev: null }
  kb_clones.add(o)
  return o
}
function kb_unclone(o) { o.c.remove(); o.el.classList.remove('kb-hold'); kb_clones.delete(o) }
function kb_cloneTick(o, dt) {
  let tx, ty, k = 380, c = 24
  if (o.free) {
    if (o.delay > 0) { o.delay -= dt; tx = o.px.t; ty = o.py.t } else { const r = kb_rect(o.el); tx = r.x; ty = r.y; k = 260; c = 17 }
  } else if (!o.prev) { tx = o.f.x - o.gx; ty = o.f.y - o.gy - o.lift.x * 5 }
  else { tx = o.prev.px.x - 8; ty = o.prev.py.x + 7; k = 160; c = 14 }
  o.px.t = tx; o.py.t = ty
  // carried cards swing clearly (8–12°) towards where they are being hauled, then settle flat
  o.rot.t = o.free ? 0 : kb_clamp((tx - o.px.x) * 0.12 + o.f.rig.vx * 0.01, -12, 12) - 7 * o.lift.x * (o.i % 2 ? -1 : 1)
  kb_step(o.px, k, c, dt); kb_step(o.py, k, c, dt); kb_step(o.rot, 190, 13, dt); kb_step(o.lift, 220, 20, dt)
  o.c.style.transform = `translate3d(${o.px.x.toFixed(1)}px, ${o.py.x.toFixed(1)}px, 0) rotate(${o.rot.x.toFixed(2)}deg) scale(${(1 + o.lift.x * 0.04).toFixed(4)})`
  o.c.classList.toggle('kb-lifted', o.lift.t > 0.5)
}
/** Where a mascot is now: its seat card, else (CLI mascot) its sidebar seat. null = nowhere (helper not seated). */
function kb_where(mid) {
  const c = kb_cards.get(kb_seats.get(mid))
  if (c?.isConnected && !kb_out.has(mid)) return () => kb_spot(c)
  const d = !mid.includes('#') && kb_slots.get(mid)
  return d ? () => ({ ...kb_feet(d.rig.svg), s: kb_DW / kb_FB }) : null
}
/** First In-progress card (display order) this mascot should sit on after a trip. */
function kb_seatFor(mid) {
  const cols = { doing: [], review: [] }
  for (const t of kb_tasks.values()) { const st = kb_shown.get(t.id); if (kb_WORKING(st) && kb_mid(t) === mid && kb_shows(t) && !kb_hide.has(t.id)) cols[st].push(t) }
  const was = kb_out.has(mid)
  kb_out.delete(mid) // pick as if seated
  const id = kb_bestSeats(cols).get(mid)
  if (was) kb_out.add(mid)
  const el = kb_cards.get(id)
  return el?.isConnected ? el : null
}
/** Take a mascot off its seat (card or sidebar) into a flyer at the same spot. */
function kb_takeOff(mid, root) {
  const at = kb_where(mid), dock = kb_slots.get(root), L = kb_lookM(mid), f = kb_flyerL(L)
  const p = at?.() ?? kb_where(root)?.() ?? { x: 0, y: 0, s: 0.05 }
  Object.assign(f, { x: p.x, y: p.y, s: at ? p.s : 0.05 }) // a helper with no seat pops out of its CLI mascot
  if (!mid.includes('#') && dock && !kb_seats.has(mid)) kb_copyRig(dock.rig, f.rig)
  kb_out.add(mid)
  kb_render(false); kb_dock()
  return f
}
/** End of a trip: sit on the mascot's next In-progress card, else go home (CLI mascot) or merge back into the CLI mascot (helper). */
function* kb_settle(f, mid, root, L, rng) {
  const card = kb_seatFor(mid)
  if (card) { yield* kb_leg(f, () => kb_spot(card), kb_pickStyle(L, rng), rng, () => kb_spot(card).s); kb_bump(card, f); f.rig.face2.t = -1; yield* kb_wait(0.12); return } // turn to face left (the seat pose) before sitting
  if (!mid.includes('#')) { const d = kb_slots.get(root); if (d) yield* kb_home(f, d, rng); return }
  const to = kb_where(root)
  if (!to) return
  { const a = kb_head(f), b = to(), dx = b.x - a.x, dy = b.y - b.s * 90 - a.y, fr = [] // hand-back: a mini card arcs from the helper to the CLI mascot
    for (let i = 0; i <= 8; i++) { const u = i / 8; fr.push({ transform: `translate(-50%,-50%) translate(${(dx * u).toFixed(1)}px, ${(dy * u - 60 * u * (1 - u)).toFixed(1)}px) rotate(${(u * 200).toFixed(0)}deg) scale(${(1 - 0.4 * u).toFixed(2)})`, opacity: i < 8 ? 1 : 0 }) }
    kb_fx('kb-hand', a.x, a.y, fr, 480 / Math.min(2, f.sp), '', 'linear'); f.rig.mood = 'happy'; yield* kb_wait(0.3 / f.sp) }
  yield* kb_crouch(f, 0.05)
  yield* kb_hop(f, () => { const p = to(); return { x: p.x, y: p.y - p.s * 40 } }, { h: 44, dur: 0.36 / f.sp, ease: kb_easeIO, sTo: () => 0.04 })
  const host = [...kb_flyers].find((g) => g !== f && g.rig.L === kb_lookM(root))
  if (host) host.rig.sq.v -= 2.4; else { const d = kb_slots.get(root); if (d) d.rig.sq.v -= 2.4 }
}
/** Back to the sidebar seat: anticipation crouch, 2–3 eased hops of falling height (≈ 0.9–1.3 s), the size easing from board to
 *  sidebar over the whole flight (smoothstep of total time: no pop at either end), squash into the seat and a small settle wobble. */
function* kb_home(f, d, rng = Math.random, fast = 1) {
  const r = f.rig, to = () => kb_feet(d.rig.svg), s0 = f.s, s1 = kb_DW / kb_FB
  const dist = Math.hypot(to().x - f.x, to().y - f.y), n = dist > 520 ? 3 : dist > 160 ? 2 : 1
  const durs = [0.42, 0.33, 0.26].slice(0, n).map((x) => (x + Math.min(0.08, dist / 8000)) / fast), total = durs.reduce((a, b) => a + b, 0)
  const dir = Math.sign(to().x - f.x) || -1
  let T = 0
  r.crouch = -0.16; r.leanT = -dir * 4
  yield* kb_wait(0.13 / fast) // anticipation: sink and lean back before the leap
  r.crouch = 0; r.sq.v += 4.2; r.leanT = dir * 7
  for (let i = 0; i < n; i++) {
    const ax = f.x, ay = f.y, dur = durs[i], k = 1 / (n - i), h = [64, 34, 18][i] * f.hop * (n === 1 ? 1.1 : 1), side = (rng() * 2 - 1) * 0.3
    r.inAir = true
    let t = 0, px = f.x, py = f.y
    while (t < dur) {
      const dt = yield
      if (!dt) continue
      t = Math.min(dur, t + dt); T += dt
      const b = to(), tx = ax + (b.x - ax) * k, ty = ay + (b.y - ay) * k, u = t / dur, e = u * u * (3 - 2 * u) // ease in-out along each hop
      const len = Math.hypot(tx - ax, ty - ay) || 1, bulge = side * Math.sin(Math.PI * u) * Math.min(40, len * 0.15)
      f.x = ax + (tx - ax) * e - ((ty - ay) / len) * bulge; f.y = ay + (ty - ay) * e + ((tx - ax) / len) * bulge - h * 4 * u * (1 - u)
      const g = Math.min(1, T / total); f.s = s0 + (s1 - s0) * g * g * (3 - 2 * g)
      r.vx = (f.x - px) / dt; r.vy = (f.y - py) / dt; px = f.x; py = f.y
    }
    r.inAir = false; r.vx = r.vy = 0
    if (i < n - 1) { r.sq.v -= 2.2; kb_dust(f.x, f.y, 1.2, f.s * 2); r.crouch = -0.08; yield* kb_wait(0.05 / fast); r.crouch = 0; r.sq.v += 3 } // rebound into the next hop
  }
  f.s = s1; r.leanT = 0
  r.sq.v -= 3.6; r.wob.v += dir * 130 // squash into the seat, then a settle wobble (continues on the sidebar rig after the hand-over)
  yield* kb_wait(0.22)
}
function kb_land2(mid, f, dock) { // the flyer becomes the seat again (card or sidebar) in the same frame
  kb_out.delete(mid)
  if (f) { if (!mid.includes('#') && dock && !kb_seatFor(mid)) kb_copyRig(f.rig, dock.rig); f.el.remove(); kb_flyers.delete(f) }
  if (dock) dock.rig.last = ''
  kb_render(false); kb_dock()
}
function* kb_trip(job) {
  const dock = kb_slots.get(job.root), clones = [], mid = job.mid ?? job.root
  let f = null, departed = false
  try {
    const els = job.ids.map((id) => kb_cards.get(id)).filter((e) => e?.isConnected)
    if (!els.length || (!dock && !mid.includes('#'))) return
    const L = kb_lookM(mid), rng = kb_rng(ds_hash(job.ids.join() + '>' + kb_st(kb_tasks.get(job.ids[0]))))
    f = kb_takeOff(mid, job.root)
    if ((kb_q.get(mid)?.length ?? 0) > 0) f.sp *= 1.3 // more work waiting: hurry
    if (kb_rp) f.sp *= 2 // replay: compressed but still readable
    const lead = els[0], spot = () => kb_spot(lead), sCard = () => kb_spot(lead).s
    if (dock) { kb_reveal(dock.slot, dock.slot.parentElement, 'y'); kb_reveal(dock.slot, dock.slot.parentElement, 'x') }
    kb_revealCard(lead)
    // 1. onto the card (already there when it sits on it), landing inside its right-hand side
    const was = Math.hypot(spot().x - f.x, spot().y - f.y) > 3
    yield* kb_leg(f, spot, kb_pickStyle(L, rng), rng, sCard)
    if (was) kb_bump(lead, f)
    // 2. grab: the card dips on contact, then lifts and tilts with a shadow
    f.rig.crouch = -0.12
    yield* kb_wait(0.05 / f.sp)
    els.forEach((el, i) => clones.push(kb_clone(el, i, f)))
    clones.forEach((o, i) => { o.prev = clones[i - 1] ?? null; o.lift.t = 1 })
    clones[0].py.v += 110; f.rig.crouch = 0; f.rig.sq.v += 2.6
    yield* kb_wait(0.12 / f.sp)
    // 3. ride the card to its new column: the old column closes the gap, the landing slot opens (FLIP)
    for (const id of job.ids) { const t = kb_tasks.get(id); if (t) kb_shown.set(id, kb_st(t)) }
    departed = true
    kb_render(true)
    kb_revealCard(lead)
    if (kb_shown.get(job.ids[0]) === 'done' && kb_tasks.get(job.ids[0])?.outcome !== 'cancel') kb_ambFive(lead, job.root) // an idle friend may come for a high-five
    yield* kb_leg(f, spot, kb_pickStyle(L, rng), rng, sCard, true)
    // 4. drop: settle with a little overshoot; sparkle in Done
    clones.forEach((o, i) => { o.free = true; o.delay = i * 0.05; o.lift.t = 0; o.py.v -= 50 })
    f.rig.sq.v -= 1.4
    yield* kb_wait(0.22 + clones.length * 0.05)
    for (const o of clones) kb_unclone(o)
    clones.length = 0
    const t0 = kb_tasks.get(job.ids[0]), done = kb_shown.get(job.ids[0]) === 'done', cancel = t0?.outcome === 'cancel'
    for (const el of els) { el.classList.remove('kb-landed'); void el.offsetWidth; el.classList.add('kb-landed') }
    if (done) kb_sparkle(lead, cancel)
    if (done && !cancel) yield* kb_celebrate(f, rng)
    else yield* kb_wait(0.08)
    yield* kb_wait(0.06)
    f.rig.mood = null
    // 5. sit down on its In-progress card, or go home / merge back
    yield* kb_settle(f, mid, job.root, L, rng)
    yield* kb_wait(0.03)
  } finally {
    for (const o of clones) kb_unclone(o)
    if (!departed) for (const id of job.ids) { const t = kb_tasks.get(id); if (t) kb_shown.set(id, kb_st(t)) }
    for (const id of job.ids) kb_busy.delete(id)
    kb_land2(mid, f, dock)
    kb_diffSoon = true // the data may have moved on while we travelled
  }
}

// ---------- split burst: helpers pull the request card apart into N parallel sub cards ----------
let kb_act = 0, kb_calmOn = null
function kb_calm() { const c = !document.hasFocus() || performance.now() - kb_act > 9e4; if (c !== kb_calmOn) { kb_calmOn = c; kb_q$('#kb')?.classList.toggle('kb-calm', c) } return c }
let kb_stop = 0, kb_idle = 0 // hit-stop seconds left; idle time accumulated for the 10 Hz sidebar tick
const kb_rigBusy = (r) => r.blink > 0 || Math.abs(r.sq.v) + Math.abs(r.wob.v) + Math.abs(r.tilt.v) + Math.abs(r.lean.v) + Math.abs(r.lx.v) > 0.3 || Math.abs(r.sq.x - r.sq.t) + Math.abs(r.wob.x - r.wob.t) + Math.abs(r.tilt.x - r.tilt.t) + Math.abs(r.lean.x - r.lean.t) > 0.05 || (r.state === 'working' && !r.away)
function* kb_all(gs) { let dt = 0; for (;;) { gs = gs.filter((g) => !g.next(dt).done); if (!gs.length) return; dt = yield } }
function* kb_after(s, g) { yield* kb_wait(s); yield* g }
const kb_tint = (L, i) => ({ ...L, color: shade(L.color, [1.2, 0.84, 1.34, 0.74, 1.1, 0.92][i % 6]), head: i % 2 ? 'none' : L.head, extra: i % 3 === 1 ? 'scarf' : L.extra, eyes: kb_EYES[(kb_EYES.indexOf(L.eyes) + i + 1) % 3] })
function kb_shard(x, y, vx, vy, spin) { // one torn crumb: ballistic path (gravity) sampled into keyframes, so the motion is real, not eased
  const T = 0.55 + Math.random() * 0.3, sz = 4 + Math.random() * 7, fr = []
  for (let i = 0; i <= 10; i++) { const t = T * i / 10; fr.push({ transform: `translate(-50%,-50%) translate(${(vx * t).toFixed(1)}px, ${(vy * t + 900 * t * t).toFixed(1)}px) rotate(${(spin * t).toFixed(0)}deg) scale(${(1 - 0.45 * i / 10).toFixed(2)})`, opacity: i < 6 ? 1 : (10 - i) / 4 }) }
  kb_fx('kb-shard', x, y, fr, T * 1000, `width:${sz.toFixed(1)}px;height:${(sz * (0.5 + Math.random())).toFixed(1)}px`, 'linear')
}
/** Pull geometry for piece i of n: outward direction, where the hand grabs the card edge. */
function kb_pull(r, i, n) {
  const q = ((i + 0.5) / n) * 2 - 1, dx0 = q * 1.6, dy0 = (n === 2 ? 0.35 * (i ? 1 : -1) : (i % 2 ? 1 : -1) * (1 - Math.abs(q)) * 1.5) || -0.3
  const l = Math.hypot(dx0, dy0), d = { x: dx0 / l, y: dy0 / l }, c = { x: r.x + (i + 0.5) * r.w / n, y: r.y + r.h / 2 }
  const k = Math.min(Math.abs(d.x) > 1e-3 ? (d.x > 0 ? r.x + r.w - c.x : c.x - r.x) / Math.abs(d.x) : 1e9, Math.abs(d.y) > 1e-3 ? (r.h / 2) / Math.abs(d.y) : 1e9)
  return { d, c, q, g: { x: c.x + d.x * k, y: c.y + d.y * k } }
}
function* kb_burst(job) {
  const dock = kb_slots.get(job.root), src = kb_cards.get(job.srcId), parts = [], helpers = [], fx = [], near = [], ex = [] // ex: idle friends pulling along (ambient)
  let f = null, torn = false
  const subs = job.ids.map((id) => kb_tasks.get(id)).filter(Boolean)
  try {
    if (!dock || !src?.isConnected || subs.length < 2) return
    subs.sort((a, b) => String(a.key).localeCompare(String(b.key), 'en', { numeric: true }))
    const n = subs.length, L = dock.rig.L, rng = kb_rng(ds_hash(job.ids.join() + '/burst'))
    f = kb_takeOff(job.root, job.root)
    for (const t of subs) kb_out.add(kb_mid(t))
    kb_reveal(dock.slot, dock.slot.parentElement, 'y'); kb_reveal(dock.slot, dock.slot.parentElement, 'x'); kb_revealCard(src)
    // 1. gather: the agent hops onto the request, its helpers pop out of it and grab the edges
    yield* kb_leg(f, () => kb_spot(src), kb_pickStyle(L, rng), rng, () => kb_spot(src).s)
    const r = kb_rect(src), hs = kb_cardW(r) * 0.6 / kb_FB, hpx = hs * kb_FB, P = subs.map((_, i) => kb_pull(r, i, n))
    const stand = P.map((p) => ({ x: p.g.x + p.d.x * hpx * 0.26, y: p.g.y + p.d.y * hpx * 0.22 + hpx * 0.3 }))
    const ups = P.filter((p) => p.d.y < -0.5).map((p) => p.c.x), fx0 = [0.22, 0.5, 0.78].map((k) => r.x + r.w * k).sort((a, b) => Math.min(...ups.map((u) => Math.abs(u - b)), 1e9) - Math.min(...ups.map((u) => Math.abs(u - a)), 1e9))[0]
    const boss = { x: fx0, y: r.y + 3 } // the agent itself supervises from the top edge
    for (const id of kb_ambBorrow(job.root, Math.min(n, kb_lv === 'high' ? 2 : 1))) { // each grabs the waist of puller i and leans back with it
      const i = ex.length % n, e = kb_takeOff(id, id)
      ex.push({ id, f: e, i, S: hs, at: { x: stand[i].x + P[i].d.x * hpx * 0.42, y: stand[i].y + Math.max(0, P[i].d.y) * hpx * 0.2 } })
    }
    yield* kb_crouch(f, 0.06)
    kb_land(f, yield* kb_hop(f, () => boss, { h: 26, dur: 0.24 / f.sp, ease: kb_easeIO, sTo: () => hs * 1.25 }), 0)
    yield* kb_all(subs.map((t, i) => kb_after(i * 0.07 / f.sp, (function* () {
      const h = kb_flyerL(kb_lookM(kb_mid(t)))
      Object.assign(h, { x: f.x, y: f.y - hpx * 0.35, s: 0.05, sp: f.sp })
      helpers[i] = h; f.rig.sq.v += 3.2; f.rig.wob.v += (i % 2 ? 1 : -1) * 120 // each helper pops out of the agent
      const imp = yield* kb_hop(h, () => stand[i], { h: 30 + rng() * 34, dur: (0.26 + rng() * 0.1) / h.sp, peak: 0.42, side: rng() * 2 - 1, ease: kb_easeIO, sTo: () => hs })
      kb_land(h, imp * 0.6, Math.sign(P[i].d.x)); h.rig.crouch = -0.08
    })())).concat(ex.map((x, j) => kb_after(0.12 + j * 0.1, (function* () {
      kb_land(x.f, 0.6 * (yield* kb_hop(x.f, () => x.at, { h: 50 + rng() * 30, dur: (0.42 + rng() * 0.1) / x.f.sp, peak: 0.45, side: rng() * 2 - 1, ease: kb_easeIO, sTo: () => x.S })), Math.sign(P[x.i].d.x))
      x.f.rig.crouch = -0.1
    })()))))
    // 2. tension: the card is cut into n strips along torn seams; ease-in pull, rising high-frequency tremble, glowing seams, neighbours drawn in
    const seamPts = [null]
    for (let j = 1; j < n; j++) { const x0 = j * r.w / n, pts = [[x0, -40]]; for (let k = 0; k <= 6; k++) pts.push([x0 + (k % 2 ? 1 : -1) * (2.5 + rng() * 3.5), k * r.h / 6]); pts.push([x0, r.h + 40]); seamPts.push(pts) }
    const px = (a) => a.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')
    for (let i = 0; i < n; i++) {
      const c = src.cloneNode(true), R = i === n - 1 ? [[r.w + 40, -40], [r.w + 40, r.h + 40]] : seamPts[i + 1], Lp = i === 0 ? [[-40, r.h + 40], [-40, -40]] : [...seamPts[i]].reverse()
      c.classList.remove('kb-hold', 'kb-landed', 'kb-flash'); c.classList.add('kb-clone', 'kb-piece')
      for (const a of ['tabindex', 'role', 'title']) c.removeAttribute(a)
      c.style.width = r.w + 'px'; c.style.clipPath = `polygon(${px([...R, ...Lp])})`
      c.style.transformOrigin = `${((i + 0.5) * r.w / n).toFixed(1)}px ${(r.h / 2).toFixed(1)}px`; c.style.transform = `translate3d(${r.x}px, ${r.y}px, 0)`
      c.style.zIndex = '5'
      kb_q$('#kb .kb-fly').append(c)
      parts.push({ strip: c, p: P[i], t: subs[i], sub: null, card: null, x: kb_sp(P[i].c.x), y: kb_sp(P[i].c.y), r: kb_sp(0), sx: kb_sp(1), sy: kb_sp(1), done: false })
    }
    for (let j = 1; j < n; j++) { const e = document.createElement('i'); e.className = 'kb-seam'; e.style.height = r.h + 'px'; kb_q$('#kb .kb-fly').append(e); fx.push(e) }
    src.classList.add('kb-hold')
    for (const [el, sgn] of [[src.previousElementSibling, 1], [src.nextElementSibling, -1]]) if (el?.classList.contains('kb-card')) { el._f ??= { x: kb_sp(), y: kb_sp() }; Object.assign(el._f, { k: 260, c: 30 }); kb_flips.add(el); near.push([el, sgn]) }
    const T = 0.52
    let t = 0, ph = 0
    while (t < T) {
      const dt = yield
      if (!dt) continue
      t = Math.min(T, t + dt)
      const u = t / T, e = u * u * (0.4 + 0.6 * u) // ease-in: load builds slowly, then hard
      ph += dt * (36 + 110 * e)
      const off = parts.map((o, i) => { const j = Math.sin(ph * (1 + i * 0.11) + i * 1.9) * 1.7 * e; return { x: o.p.d.x * 9 * e - o.p.d.y * j, y: o.p.d.y * 9 * e + o.p.d.x * j } })
      parts.forEach((o, i) => {
        const d = o.p.d
        o.strip.style.transform = `translate3d(${(r.x + off[i].x).toFixed(1)}px, ${(r.y + off[i].y).toFixed(1)}px, 0) rotate(${(o.p.q * 2.6 * e).toFixed(2)}deg) skewY(${(d.y * d.x * -5 * e).toFixed(2)}deg) scale(${(1 + 0.05 * e * Math.abs(d.x)).toFixed(4)}, ${(1 + 0.05 * e * Math.abs(d.y)).toFixed(4)})`
        const h = helpers[i]
        h.x = stand[i].x + off[i].x * 1.25; h.y = stand[i].y + off[i].y * 1.25
        h.rig.leanT = d.x * (8 + 16 * e); h.rig.crouch = -0.06 - 0.14 * e
      })
      for (const x of ex) { const o = off[x.i], d = parts[x.i].p.d; x.f.x = x.at.x + o.x * 1.5; x.f.y = x.at.y + o.y * 1.5; x.f.rig.leanT = d.x * (12 + 18 * e); x.f.rig.crouch = -0.08 - 0.16 * e }
      fx.forEach((el, j) => { const a = off[j], b = off[j + 1]; el.style.opacity = (e ** 1.4).toFixed(3); el.style.transform = `translate3d(${(r.x + (j + 1) * r.w / n + (a.x + b.x) / 2 - 8).toFixed(1)}px, ${(r.y + (a.y + b.y) / 2).toFixed(1)}px, 0) scaleX(${(0.6 + 1.4 * e).toFixed(3)})` })
      f.rig.leanT = Math.sin(ph * 0.5) * 3 * e; f.rig.crouch = -0.12 * e
      for (const [el, sgn] of near) { (el._f ??= { x: kb_sp(), y: kb_sp(), k: 260, c: 30 }).y.t = sgn * 6 * e; kb_flips.add(el) }
    }
    // 3. snap: hit-stop, flash along the seams, tear; shards fly with gravity, pullers recoil
    kb_stop = 0.05
    yield* kb_wait(0.05)
    torn = true
    for (const el of fx) { const tr = el.style.transform; el.animate([{ opacity: 1, transform: tr + ' scaleX(2.6)' }, { opacity: 0, transform: tr + ' scaleX(6) scaleY(1.15)' }], { duration: 300, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'forwards' }) }
    kb_fx('kb-boom', r.x + r.w / 2, r.y + r.h / 2, [{ transform: 'translate(-50%,-50%) scale(.35)', opacity: 0.85 }, { transform: 'translate(-50%,-50%) scale(1.6)', opacity: 0 }], 380, `width:${r.w}px;height:${r.h * 1.8}px`)
    for (let j = 1; j < n; j++) for (let k = 0; k < 6; k++) { const s = rng() < 0.5 ? -1 : 1; kb_shard(r.x + j * r.w / n, r.y + r.h * (0.1 + 0.8 * rng()), s * (90 + rng() * 260), -(140 + rng() * 320), (rng() * 2 - 1) * 900) }
    for (const [el, sgn] of near) { el._f ??= { x: kb_sp(), y: kb_sp() }; el._f.y.t = 0; el._f.y.v = -sgn * 280; Object.assign(el._f, { k: 230, c: 8.5 }); kb_flips.add(el) } // shockwave, then a damped wobble
    // the sub cards take their slots (dashed until their piece lands); the request reforms as a compact parent card
    for (const id of job.ids) kb_hide.delete(id)
    for (const id of [job.srcId, ...job.ids]) { const x = kb_tasks.get(id); if (x) kb_shown.set(id, kb_st(x)) }
    src.classList.remove('kb-hold')
    kb_render(true)
    for (const o of parts) { o.sub = kb_cards.get(o.t.id); o.sub?.classList.add('kb-hold') }
    src.animate([{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'scale(1.03)', offset: 0.6 }, { opacity: 1, transform: 'none' }], { duration: 560, delay: 300, easing: 'cubic-bezier(.3,1.2,.5,1)', fill: 'backwards' })
    const fly = function* (o, i) { // 4. each piece is flung out, morphs into its sub card and springs (underdamped) into the slot
      if (!o.sub?.isConnected) return
      const s0 = kb_rect(o.sub), c = o.sub.cloneNode(true), d = o.p.d
      c.classList.remove('kb-hold'); c.classList.add('kb-clone', 'kb-piece'); c.querySelector('.kb-who')?.replaceChildren() // no duplicate SVG ids mid-flight for (const a of ['tabindex', 'role', 'title']) c.removeAttribute(a)
      c.style.width = s0.w + 'px'; c.style.transformOrigin = '50% 50%'; c.style.opacity = '0.001'; c.style.zIndex = String(6 + i)
      kb_q$('#kb .kb-fly').append(c); o.card = c
      o.x.v = d.x * (420 + rng() * 220); o.y.v = d.y * (420 + rng() * 220) - 160; o.r.v = (rng() * 2 - 1) * 380 + o.p.q * 300
      o.sx.x = r.w / n / s0.w; o.sy.x = r.h / s0.h; o.sy.v = -3
      let t = 0
      while (t < 1.8) {
        const dt = yield
        if (!dt) continue
        t += dt
        const tg = kb_rect(o.sub)
        o.x.t = tg.x + tg.w / 2; o.y.t = tg.y + tg.h / 2
        kb_step(o.x, 140, 12, dt); kb_step(o.y, 140, 12, dt); kb_step(o.r, 170, 9, dt); kb_step(o.sx, 300, 9.5, dt); kb_step(o.sy, 300, 9.5, dt)
        const m = kb_clamp((t - 0.06) / 0.16, 0, 1)
        o.strip.style.opacity = (1 - m).toFixed(3)
        o.strip.style.transform = `translate3d(${(r.x + o.x.x - o.p.c.x).toFixed(1)}px, ${(r.y + o.y.x - o.p.c.y).toFixed(1)}px, 0) rotate(${o.r.x.toFixed(2)}deg)`
        c.style.opacity = Math.max(0.001, m).toFixed(3)
        c.style.transform = `translate3d(${(o.x.x - s0.w / 2).toFixed(1)}px, ${(o.y.x - tg.h / 2).toFixed(1)}px, 0) rotate(${o.r.x.toFixed(2)}deg) scale(${o.sx.x.toFixed(4)}, ${o.sy.x.toFixed(4)})`
        if (t > 0.45 && Math.hypot(o.x.x - o.x.t, o.y.x - o.y.t) < 1.2 && Math.abs(o.x.v) + Math.abs(o.y.v) < 40 && Math.abs(o.r.x) < 0.6 && Math.abs(o.sx.x - 1) < 0.01) break
      }
      c.remove(); o.strip.remove(); o.card = null; o.done = true
      o.sub.classList.remove('kb-hold', 'kb-landed'); void o.sub.offsetWidth; o.sub.classList.add('kb-landed')
    }
    const crew = function* (h, i) { // recoil (skid or bum landing), ride the new card with its tool, then pop back into the agent
      const o = parts[i], d = o.p.d, dir = Math.sign(d.x) || 1, sp = h.sp
      h.rig.crouch = 0; h.rig.leanT = -dir * 12; h.rig.tilt.v += dir * 260
      const back = { x: h.x + d.x * 34 + dir * 6, y: h.y + Math.max(-14, d.y * 26) }
      const imp = yield* kb_hop(h, () => back, { h: 10 + rng() * 10, dur: 0.17 / sp, ease: (u) => 1 - (1 - u) ** 3, sTo: () => hs })
      kb_land(h, imp * 0.8, dir)
      if (rng() < 0.5) { h.rig.crouch = -0.3; h.rig.tilt.v -= dir * 320; yield* kb_wait(0.2); h.rig.crouch = 0; h.rig.sq.v += 3.4 } // plop on its bum, bounce up
      else { // skid
        const sx = h.x, dur = 0.22 / sp
        let t = 0
        while (t < dur) { const dt = yield; if (!dt) continue; t = Math.min(dur, t + dt); h.x = sx + dir * 22 * (1 - (1 - t / dur) ** 2.4); if (rng() < 0.5) kb_streak(h.x, h.y, dir, h.s * 2, 1 - t / dur) }
        h.rig.wob.v += dir * 160
      }
      h.rig.leanT = 0
      yield* kb_wait(0.05 + rng() * 0.08)
      if (!o.sub?.isConnected) return
      const spot = () => kb_spot(o.sub)
      yield* kb_leg(h, spot, rng() < 0.5 ? 'chill' : 'calm', rng, () => spot().s)
      // sits down on its sub card for good: the flyer becomes the card's seated mascot
      while (!o.done) yield
      kb_land2(kb_mid(o.t), h, null); helpers[i] = null
    }
    const boss2 = function* () { // the agent is tossed up by the snap, then lands on the reformed request card
      f.rig.mood = 'happy'; f.rig.sq.v += 4
      kb_land(f, yield* kb_hop(f, () => kb_spot(src), { h: 46, dur: 0.42 / f.sp, ease: kb_easeIO, spin: rng() < 0.5 ? 360 : -360, sTo: () => kb_spot(src).s }), 0)
      f.rig.mood = null
    }
    const extra = function* (x) { // the friend flies off backwards when the rope snaps, lands on its bum, then wanders home
      const d = parts[x.i].p.d, dir = Math.sign(d.x) || 1, f2 = x.f
      f2.rig.crouch = 0; f2.rig.leanT = -dir * 16; f2.rig.tilt.v += dir * 340; f2.rig.mood = 'happy'
      kb_land(f2, 1.2 * (yield* kb_hop(f2, () => ({ x: x.at.x + d.x * 62 + dir * 10, y: x.at.y + Math.max(-20, d.y * 34) }), { h: 22 + rng() * 14, dur: 0.26 / f2.sp, ease: (u) => 1 - (1 - u) ** 3, spin: rng() < 0.4 ? -dir * 360 : 0, sTo: () => x.S })), dir)
      f2.rig.crouch = -0.32; yield* kb_wait(0.28); f2.rig.crouch = 0; f2.rig.sq.v += 3.2
      kb_say(kb_head(f2).x, kb_head(f2).y, '★', 'kb-say-n')
      yield* kb_wait(0.25)
      yield* kb_ambHome({ abort: false }, f2, x.id)
      kb_land2(x.id, f2, kb_slots.get(x.id)); x.f = null
    }
    yield* kb_all([...parts.map(fly), ...helpers.map(crew), boss2(), ...ex.map(extra)])
    // 5. the agent sits on the request card (or its next In-progress card), else goes home
    yield* kb_settle(f, job.root, job.root, L, rng)
    yield* kb_wait(0.03)
  } finally {
    for (const o of parts) { o.strip.remove(); o.card?.remove(); o.sub?.classList.remove('kb-hold') }
    helpers.forEach((h, i) => { if (h) kb_land2(kb_mid(subs[i]), h, null) })
    for (const el of fx) el.remove()
    for (const [el] of near) if (el._f) { el._f.y.t = 0; el._f.k = el._f.c = undefined }
    src?.classList.remove('kb-hold')
    for (const id of job.ids) kb_hide.delete(id)
    if (!torn) for (const id of [job.srcId, ...job.ids]) { const x = kb_tasks.get(id); if (x) kb_shown.set(id, kb_st(x)) }
    for (const id of [job.srcId, ...job.ids]) kb_busy.delete(id)
    for (const t of subs) kb_out.delete(kb_mid(t))
    for (const x of ex) { if (x.f) kb_land2(x.id, x.f, kb_slots.get(x.id)); kb_amb.delete(x.id) }
    kb_land2(job.root, f, dock)
    for (const x of ex) kb_pump(x.id)
    kb_diffSoon = true
  }
}

// ---------- ambient life (vòng 1.6): idle sidebar mascots visit the board. Never moves cards, never touches data. ----------
// Rate by "Độ sống động" (config.ui.liveliness): off | medium (≈ one visit per 20–40 s) | high (every 5–10 s, more actors).
// Paused in calm mode (unfocused / no input for 90 s), when the page is hidden, under reduced motion and during a replay.
const kb_LV = ['off', 'medium', 'high']
let kb_lv = 'medium', kb_liveTouched = false, kb_ambNext = 8000, kb_fiveAt = 0
const kb_amb = new Map() // mid → event it is part of: its trips wait (a queued trip sets abort and the visit cuts short)
const kb_ambs = new Set() // running events { g, actors, fs, abort }
const kb_coffee = new Map() // task id → when it last got a coffee
function kb_setLive(v) {
  if (!kb_LV.includes(v)) return
  kb_lv = v; kb_liveTouched = true
  kb_saveUi({ liveliness: v }); kb_ctl()
  if (v === 'off') for (const A of kb_ambs) A.abort = true
  kb_ambNext = performance.now() + (v === 'high' ? 1200 : 4000)
}
const kb_ambOk = () => kb_lv !== 'off' && kb_active() && !kb_rp && !kb_calmOn && !document.hidden && !kb_rm()
/** Sidebar mascots free to wander: live CLI, not seated, not flying, nothing queued, not filtered off. */
function kb_idleMascots() {
  const out = []
  for (const [id, d] of kb_slots) {
    const a = kb_byId.get(id)
    if (a && (a.state === 'done' || a.state === 'working') && !kb_seats.has(id) && !kb_out.has(id) && !kb_run.has(id) && !kb_amb.has(id) && !kb_q.get(id)?.length && !d.slot.classList.contains('kb-off')) out.push(id)
  }
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]] }
  return out
}
/** Card fully visible inside its scrolled list and the board (one read per event start, never per frame). */
function kb_vis(el) {
  if (!el?.isConnected || el.classList.contains('kb-hold')) return false
  const r = el.getBoundingClientRect(), l = el.closest('.kb-list')?.getBoundingClientRect(), b = kb_q$('#kb .kb-board').getBoundingClientRect()
  return !!l && r.height > 0 && r.top >= l.top - 2 && r.bottom <= l.bottom + 2 && r.left >= b.left - 2 && r.right <= b.right + 2
}
/** On-card mascot scale (what a trip carries): measured from a full-size card in view, else the 92 px card default. Visitors keep it. */
function kb_boardS() { const el = [...kb_cards.values()].find((c) => c.isConnected && !c.classList.contains('kb-chk') && !c.classList.contains('kb-hold') && c.offsetHeight > 60); return el ? kb_spot(el).s : (92 - 30) * 1.08 / kb_FB }
const kb_live2 = (el) => el?.isConnected && !el.classList.contains('kb-hold')
const kb_head = (f) => ({ x: f.x + 4 * f.s, y: f.y - 118 * f.s }) // top of a flyer's head
/** Standing spot left of the mascot seated on el (k = how far along the queue of visitors). */
const kb_beside = (el, k = 1) => () => { const p = kb_spot(el), w = p.s * kb_FB; return { x: p.x - w * (0.62 + 0.5 * (k - 1)), y: p.y, s: p.s } }
function kb_say(x, y, txt, cls = '') { // a one-shot speech bubble above a head
  if (kb_rm()) return
  const e = document.createElement('i')
  e.className = 'kb-say ' + cls; e.textContent = txt; e.style.cssText = `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px`
  kb_q$('#kb .kb-fly').append(e)
  e.animate([{ transform: 'translate(-50%,-100%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-100%) scale(1.12)', opacity: 1, offset: 0.2 }, { transform: 'translate(-50%,-100%) scale(1)', opacity: 1, offset: 0.78 },
    { transform: 'translate(-50%,-125%) scale(.92)', opacity: 0 }], { duration: 1050, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' }).onfinish = () => e.remove()
}
function kb_poke(el, h = 7) { // the seated mascot on el bounces (WAAPI on the body wrapper overrides its work loop for 0.45 s)
  const bd = el?.querySelector(':scope > .kb-sit .kb-bd')
  if (bd && !kb_rm()) bd.animate([{ transform: 'none' }, { transform: `translateY(-${h}px) scale(.96,1.05)`, offset: 0.32, easing: 'ease-in' }, { transform: 'translateY(0) scale(1.07,.92)', offset: 0.62 }, { transform: 'scale(.98,1.02)', offset: 0.82 }, { transform: 'none' }], { duration: 460, easing: 'ease-out' })
}
const kb_seatHead = (el) => { const p = kb_spot(el); return { x: p.x + 2 * p.s, y: p.y - 112 * p.s } }
function* kb_jig(f, h = 16) { yield* kb_crouch(f, 0.04); const p = { x: f.x, y: f.y }; kb_land(f, yield* kb_hop(f, () => p, { h: h * f.hop, dur: 0.22 / f.sp, ease: (u) => u }), 0) }
function* kb_ambHome(A, f, id) {
  const d = kb_slots.get(id)
  if (!d) return
  f.rig.mood = null; f.rig.leanT = 0; f.rig.crouch = 0; f.rig.state = 'done'
  yield* kb_home(f, d, Math.random, A.abort ? 1.6 : 1)
}
/** Start an ambient event: actors take off from the sidebar, body(A, ...flyers) plays, everyone hops home (fast if aborted). */
function kb_ambRun(actors, body) {
  const A = { actors, fs: [], abort: false }
  for (const id of actors) kb_amb.set(id, A)
  A.g = (function* () {
    try {
      for (const id of actors) A.fs.push(kb_takeOff(id, id))
      yield* body(A, ...A.fs)
      yield* kb_all(A.fs.map((f, i) => kb_ambHome(A, f, actors[i])))
    } finally {
      A.fs.forEach((f, i) => kb_land2(actors[i], f, kb_slots.get(actors[i])))
      for (const id of actors) kb_amb.delete(id)
      kb_ambs.delete(A)
      for (const id of actors) kb_pump(id)
    }
  })()
  kb_ambs.add(A)
  return A
}
function kb_ambTick(now) {
  if (!kb_ambOk()) { kb_ambNext = Math.max(kb_ambNext, now + 3000); return }
  if (now < kb_ambNext) return
  const hi = kb_lv === 'high'
  kb_ambNext = now + (hi ? 5000 + Math.random() * 5000 : 20000 + Math.random() * 20000)
  if (kb_ambs.size < (hi ? 3 : 1)) kb_ambPick(hi)
}
/** Choose one event whose preconditions hold (weights), with idle actors. */
function kb_ambPick(hi) {
  const idle = kb_idleMascots()
  if (!idle.length) return
  const R = kb_q$('#kb').getBoundingClientRect(); kb_R = { left: R.left, top: R.top }
  const now = kb_now(), rnd = (a) => a[Math.floor(Math.random() * a.length)]
  const seated = [...kb_seats].map(([mid, id]) => ({ mid, id, el: kb_cards.get(id), t: kb_tasks.get(id) })).filter((x) => x.t && kb_vis(x.el))
  const long = seated.filter((x) => !x.t.check && x.t.started && now - x.t.started > 6e5 && now - (kb_coffee.get(x.id) ?? 0) > 9e5)
  const waited = [...kb_q$('#kb .kb-col[data-s="todo"] .kb-list').children].filter((el) => { const t = kb_tasks.get(el.dataset.id); return t && now - (t.created ?? now) > 6e4 && kb_vis(el) })
  const cols = [...document.querySelectorAll('#kb .kb-col')].filter((c) => { const r = c.getBoundingClientRect(), b = kb_q$('#kb .kb-board').getBoundingClientRect(); return r.left >= b.left - 2 && r.right <= b.right + 2 })
  const opts = []
  if (long.length) opts.push([6, () => kb_ambRun([idle[0]], (A, f) => kb_evCoffee(A, f, rnd(long)))])
  if (seated.length) {
    opts.push([3, () => kb_ambRun([idle[0]], (A, f) => kb_evPeek(A, f, rnd(seated)))])
    const n = Math.min(idle.length, hi ? 3 : 1 + (Math.random() < 0.4))
    opts.push([2.5, () => kb_ambRun(idle.slice(0, n), (A, ...fs) => kb_evCheer(A, fs, rnd(seated)))])
  }
  if (waited.length) opts.push([2.5, () => kb_ambRun([idle[0]], (A, f) => kb_evTap(A, f, waited[0]))])
  if (idle.length >= 2) opts.push([hi ? 3 : 2, () => kb_ambRun(idle.slice(0, 2), (A, a, b) => kb_evChase(A, a, b))])
  if (cols.length) opts.push([2, () => kb_ambRun([idle[0]], (A, f) => kb_evEdge(A, f, rnd(cols)))])
  let x = Math.random() * opts.reduce((s, o) => s + o[0], 0)
  for (const [w, go] of opts) { x -= w; if (x < 0) return go() }
}
/** peek: tiptoe up beside a working mascot, lean in to look, it notices and hops. */
function* kb_evPeek(A, f, tg) {
  const to = kb_beside(tg.el)
  yield* kb_leg(f, to, kb_pickStyle(f.rig.L, Math.random), Math.random, () => to().s)
  if (A.abort || !kb_live2(tg.el)) return
  f.rig.leanT = 15; f.rig.crouch = -0.08
  yield* kb_wait(0.45)
  kb_say(kb_head(f).x + 8, kb_head(f).y, '…')
  yield* kb_wait(0.7)
  if (A.abort || !kb_live2(tg.el)) return
  kb_poke(tg.el, 9); const h = kb_seatHead(tg.el); kb_say(h.x, h.y, '!', 'kb-say-o')
  f.rig.leanT = -8; f.rig.crouch = 0; f.rig.mood = 'happy'
  yield* kb_jig(f, 14)
  yield* kb_wait(0.35)
}
/** cheer: one to three friends line up beside a working mascot and bounce in turn, notes popping. */
function* kb_evCheer(A, fs, tg) {
  yield* kb_all(fs.map((f, i) => kb_after(i * 0.14, (function* () { const to = kb_beside(tg.el, 1 + i); yield* kb_leg(f, to, kb_pickStyle(f.rig.L, Math.random), Math.random, () => to().s) })())))
  for (let beat = 0; beat < 3; beat++) {
    if (A.abort || !kb_live2(tg.el)) return
    yield* kb_all(fs.map((f, i) => kb_after(i * 0.09, (function* () { f.rig.mood = 'happy'; if (beat !== 1) kb_say(kb_head(f).x, kb_head(f).y, beat ? '★' : '♪', 'kb-say-n'); yield* kb_jig(f, 18 + 6 * (beat === 2)) })())))
    if (beat === 1) kb_poke(tg.el, 6)
  }
  for (const f of fs) f.rig.mood = null
  yield* kb_wait(0.2)
}
/** coffee: a friend carries a cup to a mascot that has worked > 10 min; the cup stays steaming by its seat a while. */
function* kb_evCoffee(A, f, tg) {
  f.rig.state = 'working'; f.rig.work = 'coffee'; f.rig.away = false // the rig shows the cup prop while walking
  const to = kb_beside(tg.el)
  yield* kb_leg(f, to, 'calm', Math.random, () => to().s, true)
  if (A.abort || !kb_live2(tg.el)) return
  f.rig.leanT = 10; f.rig.crouch = -0.1
  yield* kb_wait(0.3)
  f.rig.state = 'done'; f.rig.leanT = 0; f.rig.crouch = 0
  const sit = tg.el.querySelector(':scope > .kb-sit')
  if (sit && !sit.querySelector('.kb-cup')) { sit.insertAdjacentHTML('beforeend', `<i class="kb-cup"><svg viewBox="-12 -21 24 24">${kb_PROPS.cup({ w: 7 }).replace(/^<g transform="[^"]*">/, '<g>')}</svg><b></b><b></b></i>`); const c = sit.lastElementChild; setTimeout(() => c.remove(), 6e4) }
  kb_coffee.set(tg.id, kb_now())
  kb_poke(tg.el, 6); const h = kb_seatHead(tg.el); kb_say(h.x, h.y, '♥', 'kb-say-h')
  f.rig.mood = 'happy'
  yield* kb_wait(0.5)
}
/** tap: a friend walks up to a request that has waited long, knocks on it twice ("anyone?"). */
function* kb_evTap(A, f, el) {
  const S = kb_boardS(), to = () => { const r = kb_rect(el); return { x: r.x + r.w * 0.24, y: r.y + r.h - 4, s: S } }
  yield* kb_leg(f, to, kb_pickStyle(f.rig.L, Math.random), Math.random, () => S)
  for (let i = 0; i < 2; i++) {
    if (A.abort || !kb_live2(el)) return
    f.rig.leanT = 12; yield* kb_wait(0.16)
    f.rig.leanT = -4; f.rig.sq.v -= 2.2
    el._f ??= { x: kb_sp(), y: kb_sp() }; Object.assign(el._f, { k: 420, c: 11 }); el._f.x.v += 70; el._f.y.v += 40; kb_flips.add(el)
    if (!i) kb_say(kb_head(f).x, kb_head(f).y, '!', 'kb-say-o')
    yield* kb_wait(0.3)
  }
  f.rig.leanT = 0
  yield* kb_wait(0.4)
}
/** chase: one runs off across the top of the board, the other bounds after it and tags it. */
function* kb_evChase(A, a, b) {
  const B = kb_rect(kb_q$('#kb .kb-board')), pts = [], S = kb_boardS()
  for (let i = 0; i < 3 + (Math.random() < 0.5); i++) pts.push({ x: B.x + 50 + Math.random() * (B.w - 100), y: B.y + 70 + Math.random() * Math.min(150, B.h * 0.3), s: S })
  let run = true
  const lead = (function* () { for (const p of pts) { if (A.abort) break; yield* kb_leg(a, () => p, 'rush', Math.random, () => p.s) } run = false })()
  const chase = (function* () {
    yield* kb_wait(0.3)
    b.sp *= 1.1
    while (run && !A.abort) {
      const dir = Math.sign(a.x - b.x) || 1
      b.rig.leanT = dir * 12
      yield* kb_crouch(b, 0.03)
      kb_land(b, 0.6 * (yield* kb_hop(b, () => ({ x: a.x - dir * 30, y: a.y }), { h: 16 + Math.random() * 12, dur: 0.17 / b.sp, ease: (u) => u, sTo: () => S })), dir)
    }
    b.rig.leanT = 0
  })()
  yield* kb_all([lead, chase])
  if (A.abort) return
  const dir = Math.sign(a.x - b.x) || 1 // tag!
  yield* kb_hop(b, () => ({ x: a.x - dir * 18, y: a.y }), { h: 12, dur: 0.14, ease: (u) => u })
  a.rig.sq.v -= 3; a.rig.tilt.v += dir * 260; b.rig.sq.v -= 2
  kb_say(kb_head(a).x, kb_head(a).y, '!', 'kb-say-o')
  a.rig.mood = b.rig.mood = 'happy'
  yield* kb_all([kb_jig(a, 22), kb_after(0.1, kb_jig(b, 16))])
  yield* kb_wait(0.25)
}
/** edge: perch on the top edge of a column, swing a little, maybe doze off. */
function* kb_evEdge(A, f, col) {
  const S = kb_boardS(), k = 0.25 + Math.random() * 0.55, to = () => { const r = kb_rect(col); return { x: r.x + r.w * k, y: r.y + 1, s: S } }
  yield* kb_leg(f, to, kb_pickStyle(f.rig.L, Math.random), Math.random, () => S)
  f.rig.crouch = -0.16
  const T = 3.5 + Math.random() * 3.5, nap = Math.random() < 0.45
  let t = 0
  while (t < T && !A.abort) {
    t += yield
    f.rig.leanT = Math.sin(t * 2.1) * 4 // legs dangling: a slow sway
    if (nap && t > 1.2 && f.rig.mood !== 'sleep' && t < T - 0.8) { f.rig.mood = 'sleep'; kb_say(kb_head(f).x + 6, kb_head(f).y, 'z', 'kb-say-z') }
    if (nap && t >= T - 0.8 && f.rig.mood === 'sleep') { f.rig.mood = null; f.rig.sq.v += 2.4 } // wakes with a start
  }
  f.rig.crouch = 0; f.rig.leanT = 0; f.rig.mood = null
}
/** high-five: called when a card leaves for Done; a friend meets the carrier at the card and they slap hands mid-air. */
function kb_ambFive(lead, carrier) {
  const now = performance.now(), hi = kb_lv === 'high'
  if (!kb_ambOk() || now < kb_fiveAt || kb_ambs.size >= (hi ? 3 : 1) || (!hi && Math.random() < 0.5)) return
  const id = kb_idleMascots().find((x) => x !== carrier)
  if (!id) return
  kb_fiveAt = now + (hi ? 3000 : 15000)
  if (!hi) kb_ambNext = Math.max(kb_ambNext, now + 20000)
  kb_ambRun([id], function* (A, f) {
    const to = () => { const p = kb_spot(lead), w = p.s * kb_FB; return { x: p.x - w * 1.1, y: p.y, s: p.s } }
    yield* kb_leg(f, to, 'rush', Math.random, () => to().s)
    let t = 0
    while (lead.classList.contains('kb-hold') && t < 2.5 && !A.abort) t += yield // wait for the drop
    if (A.abort || !lead.isConnected) return
    yield* kb_wait(0.12)
    const p = kb_spot(lead), host = [...kb_flyers].find((g) => g !== f && g.rig.L === kb_lookM(carrier))
    const mx = (f.x + p.x) / 2, my = f.y - 78 * f.s
    f.rig.mood = 'happy'; f.rig.leanT = 14
    yield* kb_crouch(f, 0.05)
    yield* kb_all([kb_hop(f, () => ({ x: f.x + 0.0001, y: f.y }), { h: 26, dur: 0.3 / f.sp, ease: (u) => u }), kb_after(0.13 / f.sp, (function* () {
      kb_clap(mx, my); if (host) { host.rig.sq.v += 3; host.rig.tilt.v -= 200 }
      yield
    })())])
    kb_land(f, 1.2, 1); f.rig.leanT = 0
    yield* kb_wait(0.3)
  })
}
function kb_clap(x, y) { // starburst where the hands meet
  const cols = ['#ffd27a', '#ffffff', '#7ee2a8', '#ff9fc3']
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, d = 16 + Math.random() * 10
    kb_fx('kb-spark', x, y, [{ transform: 'translate(-50%,-50%) scale(0)', opacity: 1 }, { transform: `translate(calc(-50% + ${(Math.cos(a) * d).toFixed(1)}px), calc(-50% + ${(Math.sin(a) * d).toFixed(1)}px)) scale(.9) rotate(80deg)`, opacity: 1, offset: 0.5 }, { transform: `translate(calc(-50% + ${(Math.cos(a) * d * 1.4).toFixed(1)}px), calc(-50% + ${(Math.sin(a) * d * 1.4).toFixed(1)}px)) scale(.2)`, opacity: 0 }], 520, `color:${cols[i % 4]}`)
  }
  kb_say(x, y - 8, '✋', 'kb-say-n')
}
/** Burst helpers: borrow up to n idle mascots to pull with the crew (they wait out the burst like an ambient event). */
function kb_ambBorrow(root, n) {
  if (kb_lv === 'off' || kb_rp || kb_rm() || n <= 0) return []
  const ids = kb_idleMascots().filter((x) => x !== root).slice(0, n)
  for (const id of ids) kb_amb.set(id, { abort: false, burst: true })
  return ids
}
function kb_ctl() {
  for (const b of document.querySelectorAll('#kb .kb-live button')) b.setAttribute('aria-pressed', String(b.dataset.lv === kb_lv))
  const r = kb_q$('#kb'); if (r) for (const v of kb_LV) r.classList.toggle('kb-lv-' + v, v === kb_lv) // scales seat beat tempo + particle density (CSS)
}

// ---------- replay / time-lapse (vòng 1.6): today's or the last hour's moves, from created / started / moved / finished ----------
// The board shows a virtual task list at clock τ; the clock runs ×kb_RATE, skips idle stretches and holds while a mascot still has a
// trip waiting, so every move gets its trip (2× faster). Live documents meanwhile only mark kb_rp.pend; they apply on exit.
const kb_RATE = 40
function kb_rpStart(span) {
  if (!kb_active()) return
  if (kb_rp) kb_rpStop(false)
  const now = Date.now(), t0 = span === 'hour' ? now - 36e5 : new Date().setHours(0, 0, 0, 0)
  const src = (Array.isArray(office?.live?.tasks) ? office.live.tasks : []).filter((t) => t?.id)
  const ev = [...new Set(src.flatMap((t) => [t.created, t.started, t.moved, t.finished]).filter((x) => x > t0 && x <= now))].sort((a, b) => a - b)
  for (const A of kb_ambs) A.abort = true
  kb_rp = { span, t0, t1: now, t: t0, src, ev, i: 0, pend: false, end: 0, ui: 0, seek: null }
  kb_rpSeek(t0)
  kb_rpUi(true)
}
/** Task t as it stood at τ (null = not created yet). moved only says when it entered its current column; older review trips are lost. */
function kb_rpAt(t, τ) {
  if ((t.created ?? 0) > τ) return null
  const st = t.finished && t.finished <= τ ? 'done' : kb_st(t) === 'review' && t.moved && t.moved <= τ ? 'review' : t.started && t.started <= τ ? 'doing' : 'todo'
  if (st === kb_st(t)) return t
  return { ...t, status: st, started: st === 'todo' ? null : t.started, finished: null, outcome: null, moved: st === 'doing' ? t.started : st === 'todo' ? t.created : t.moved }
}
const kb_rpList = (τ) => kb_rp.src.map((t) => kb_rpAt(t, τ)).filter(Boolean)
function kb_rpSeek(τ) {
  const R = kb_rp
  kb_flush()
  R.t = kb_clamp(τ, R.t0, R.t1); R.end = 0
  R.i = R.ev.findIndex((x) => x > R.t); if (R.i < 0) R.i = R.ev.length
  kb_ingest(kb_rpList(R.t), true)
  kb_rpUi(true)
}
function kb_rpTick(dt) {
  const R = kb_rp
  if (R.seek != null) { const v = R.seek; R.seek = null; kb_rpSeek(v); return }
  if (R.i >= R.ev.length) { R.t = R.t1; if (!kb_run.size && ![...kb_q.values()].some((q) => q.length)) { R.end += dt; if (R.end > 1.8) return kb_rpStop(true) } kb_rpUi(); return }
  if (![...kb_q.values()].some((q) => q.length)) { // hold the clock while any mascot still has a trip waiting
    R.t += dt * 1000 * kb_RATE
    if (R.ev[R.i] - R.t > 1200 * kb_RATE) R.t = R.ev[R.i] - 250 * kb_RATE // idle stretch: skip ahead, keep a short lead-in
  }
  if (R.t >= R.ev[R.i]) {
    while (R.i < R.ev.length && R.ev[R.i] <= R.t) R.i++
    kb_ingest(kb_rpList(R.t), false)
  }
  kb_rpUi()
}
function kb_rpStop(atEnd) {
  if (!kb_rp) return
  kb_rp = null
  kb_flush()
  kb_ingest(Array.isArray(office?.live?.tasks) ? office.live.tasks : [], !atEnd) // finished: animate what changed meanwhile; cut short: snap
  kb_render(false); kb_dock()
  kb_rpUi(true)
}
function kb_rpUi(force) {
  const root = kb_q$('#kb'), box = root && kb_q$('.kb-rp', root)
  if (!box) return
  root.classList.toggle('kb-replay', !!kb_rp)
  for (const b of root.querySelectorAll('[data-rp]')) b.setAttribute('aria-pressed', String(kb_rp?.span === b.dataset.rp))
  if (!kb_rp) { box.hidden = true; return }
  const now = performance.now(), R = kb_rp
  if (!force && now - R.ui < 120) return
  R.ui = now
  box.hidden = false
  const hm = (ms) => new Date(ms).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  kb_q$('.kb-rp-lbl', box).textContent = R.span === 'hour' ? '1 giờ qua' : 'hôm nay'
  kb_q$('.kb-rp-clk', box).textContent = `${hm(R.t)} → ${hm(R.t1)}`
  const bar = kb_q$('.kb-rp-bar', box)
  if (document.activeElement !== bar || force) bar.value = String(Math.round(1000 * (R.t - R.t0) / Math.max(1, R.t1 - R.t0)))
  kb_q$('.kb-rp-x2', box).textContent = !R.ev.length ? 'Không có hoạt động trong khoảng này' : R.i >= R.ev.length ? 'Đã tua xong' : `×${kb_RATE} · còn ${R.ev.length - R.i} mốc`
}

// ---------- frame loop ----------
function kb_loop(now) {
  let slow = false // unfocused window or hidden board with nothing moving: poll at 4 Hz instead of every frame
  try { slow = kb_tick1(now) } finally { if (slow) setTimeout(() => requestAnimationFrame(kb_loop), 250); else requestAnimationFrame(kb_loop) }
}
function kb_tick1(now) {
  const raw = kb_t0 ? Math.min(0.05, (now - kb_t0) / 1000) : 0.016
  kb_t0 = now
  try {
    if (office !== kb_seen) kb_sync()
    if (!kb_active()) return true
    const dt = raw * kb_dbg.speed
    if (kb_rp) kb_rpTick(dt)
    kb_ambTick(now)
    if (now - kb_tick > 20000) { kb_tick = now; kb_render(false) } // relative times
    // idle (nothing flying, no card springs, sidebar springs at rest): no layout reads, sidebar rigs at 10 Hz (blinks only)
    if (!kb_run.size && !kb_ambs.size && !kb_rp && !kb_flyers.size && !kb_clones.size && !kb_flips.size && !kb_diffSoon && kb_stop <= 0 && ![...kb_slots.values()].some((s) => !s.rig.away && kb_rigBusy(s.rig))) {
      kb_idle += dt
      if (kb_idle >= 0.1) { for (const s of kb_slots.values()) if (!s.rig.away) kb_rigTick(s.rig, kb_idle); kb_idle = 0 }
      return kb_calm()
    }
    kb_idle = 0
    const R = kb_q$('#kb').getBoundingClientRect()
    kb_R = { left: R.left, top: R.top }
    for (const [root, g] of kb_run) if (g.next(dt).done) { kb_run.delete(root); kb_pump(root) }
    for (const A of kb_ambs) A.g.next(dt) // finishes by itself: its finally removes it from kb_ambs
    if (kb_diffSoon) { kb_diffSoon = false; kb_diff() }
    const dtF = kb_stop > 0 ? 0 : dt // hit-stop freezes mascots and card springs for a couple of frames
    kb_stop -= dt
    for (const s of kb_slots.values()) if (!s.rig.away) kb_rigTick(s.rig, dt)
    for (const f of kb_flyers) { kb_rigTick(f.rig, dtF); f.el.style.transform = `translate3d(${(f.x - 64).toFixed(1)}px, ${(f.y - 120).toFixed(1)}px, 0) scale(${f.s.toFixed(4)}) ${f.rig.bodyT}` }
    for (const o of kb_clones) kb_cloneTick(o, dt)
    for (const el of kb_flips) {
      const s = el._f
      if (!s) { kb_flips.delete(el); continue }
      kb_step(s.x, s.k ?? 300, s.c ?? 29, dtF); kb_step(s.y, s.k ?? 300, s.c ?? 29, dtF)
      if (!s.x.t && !s.y.t && Math.abs(s.x.x) + Math.abs(s.y.x) < 0.3 && Math.abs(s.x.v) + Math.abs(s.y.v) < 4) { el._f = null; el.style.transform = ''; kb_flips.delete(el) }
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
  if (v !== 'kanban') { kb_rpStop(false); kb_flush() }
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
  kb_q$('.kb-logo', root).innerHTML = kb_ico('bot', 20)
  for (const b of root.querySelectorAll('[data-rp]')) b.insertAdjacentHTML('afterbegin', kb_ico(b.dataset.rp === 'day' ? 'replay' : 'clock', 13))
  const ctl = kb_q$('.kb-ctl', root)
  ctl.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b?.dataset.lv) kb_setLive(b.dataset.lv); else if (b?.dataset.rp) kb_rpStart(b.dataset.rp) })
  const rp = kb_q$('.kb-rp', root), rb = kb_q$('.kb-rp-bar', rp)
  kb_q$('.kb-rp-x', rp).addEventListener('click', () => kb_rpStop(false))
  rb.addEventListener('input', () => { if (kb_rp) kb_rp.seek = kb_rp.t0 + (+rb.value / 1000) * (kb_rp.t1 - kb_rp.t0) }) // applied by the frame loop (one seek per frame)
  rb.addEventListener('change', () => rb.blur())
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && kb_rp && kb_active()) kb_rpStop(false) })
  kb_ctl()
  for (const [s, ic] of [['todo', 'chat'], ['doing', 'bolt'], ['review', 'review'], ['done', 'checkc']]) kb_q$(`.kb-col[data-s="${s}"] .kb-col-ico`, root).innerHTML = kb_ico(ic, 15)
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
  const side = kb_q$('.kb-side', root)
  side.addEventListener('click', (e) => {
    if (e.target.closest('.kb-clear')) return kb_setFilter(null)
    const s = e.target.closest('.kb-agent'), c = s && e.target.closest('.kb-seat') && kb_cards.get(kb_slots.get(s.dataset.id)?.card)
    if (c?.isConnected) { kb_revealCard(c); kb_flash(c); return } // away seat: jump to the card the mascot sits on
    if (s) kb_toggleFilter(s.dataset.id)
  })
  // the floating #bar can wrap to several rows: keep the board right under it
  const bar = kb_q$('#bar'), fit = () => root.style.setProperty('--kb-top', Math.round(bar.getBoundingClientRect().bottom + 10) + 'px')
  new ResizeObserver(fit).observe(bar); fit()
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', kb_theme)
  // calm = unfocused window or no input for 90 s: every CSS loop freezes on its current pose, the frame loop drops to 4 Hz when idle
  const wake = () => { kb_act = performance.now(); kb_calm() }
  for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'focus', 'blur']) addEventListener(ev, wake, { passive: true })
  wake()
  kb_applyView()
  requestAnimationFrame(kb_loop)
}
