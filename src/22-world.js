// Chủ sở hữu: Design-Agent.
// Hợp đồng cung cấp: FURNITURE (catalog), drawRoomShell(room, t, rfx), drawFurniture(item, t, fx, img).
// Vòng 2 (PLAN 9.1): văn phòng đêm — khối sàn bê tông dày, tường than, AO chân tường, lan can kính mép trước,
// thảm tối tự động dưới cụm bàn; vật liệu: mặt trên sáng, mặt trái vừa, mặt phải tối, viền highlight 1 px; bóng mềm dưới đồ.
// fx đọc: screen, screenColor, screenMode ('code'|'doc'|'web'|'term'|'off'), sway, steam, open, clock{h,m,s},
// active, bounce (px), squash, tilt (rad). Đồ trên bàn (màn hình, bàn phím, cốc) nảy mạnh hơn mặt bàn.
// desk.facing = 1 (mặc định: màn hình quay +y, ghế phía +y) | −1 (lật: màn hình quay −y, ghế phía −y → người ngồi nhìn ra).
// Ghế: mascot ngồi tự vẽ ghế; bàn/bàn họp chỉ vẽ ghế trống ở chỗ không có ai ngồi.

const FURNITURE = {
  desk: { vi: 'Bàn làm việc', w: 2, d: 1, layer: 'floor', monitors: 2 },
  meeting: { vi: 'Bàn họp', w: 2, d: 1.3, layer: 'floor' },
  plant: { vi: 'Cây xanh', w: 1, d: 1, layer: 'floor' },
  coffee: { vi: 'Máy cà phê', w: 1, d: 1, layer: 'floor' },
  shelf: { vi: 'Kệ sách thấp', w: 2, d: 0.5, layer: 'floor' },
  bookshelf: { vi: 'Kệ sách cao', w: 2, d: 0.6, layer: 'floor' },
  sofa: { vi: 'Sofa', w: 2, d: 1, layer: 'floor' },
  coffeeTable: { vi: 'Bàn trà', w: 1, d: 1, layer: 'floor' },
  whiteboard: { vi: 'Bảng trắng', w: 2, d: 0.3, layer: 'floor', thumbYaw: Math.PI / 4 },
  lamp: { vi: 'Đèn cây', w: 0.5, d: 0.5, layer: 'floor' },
  floorLamp: { vi: 'Đèn sàn', w: 0.5, d: 0.5, layer: 'floor' },
  planter: { vi: 'Kệ cây', w: 2, d: 0.6, layer: 'floor' },
  partition: { vi: 'Vách ngăn', w: 2, d: 0.15, layer: 'floor' },
  glass: { vi: 'Vách kính', w: 1, d: 0.1, layer: 'floor', h: 62 },
  rug: { vi: 'Thảm', w: 3, d: 2, layer: 'flat', walk: true, patterns: ['felt', 'stripe', 'check', 'geo', 'round', 'shag', 'parquet', 'stone'] },
  wallSeg: { vi: 'Tường', w: 2, d: 0.15, layer: 'floor', kinds: ['solid', 'glass', 'low'] },
  poster: { vi: 'Tranh & poster', w: 0.9, d: 0.06, layer: 'wall', img: true, walk: true, frames: ['wood', 'metal', 'acrylic', 'canvas'], thumbYaw: Math.PI / 4 },
  sign: { vi: 'Biển tên', w: 1.2, d: 0.3, layer: 'floor', thumbYaw: Math.PI / 4 },
  window: { vi: 'Cửa sổ', w: 1.5, d: 0.1, layer: 'wall', thumbYaw: Math.PI / 4 , walk: true },
  cityWindow: { vi: 'Cửa sổ thành phố', w: 3, d: 0.1, layer: 'wall', z0: 18, h: 44, thumbYaw: Math.PI / 4 , walk: true },
  clock: { vi: 'Đồng hồ', w: 0.7, d: 0.1, layer: 'wall', thumbYaw: Math.PI / 4 , walk: true },
  art: { vi: 'Tranh', w: 1.2, d: 0.1, layer: 'wall', img: true, thumbYaw: Math.PI / 4 , walk: true },
  logo: { vi: 'Logo', w: 1.4, d: 0.1, layer: 'wall', img: true, thumbYaw: Math.PI / 4 , walk: true },
  pinboard: { vi: 'Bảng ghim', w: 1.5, d: 0.1, layer: 'wall', thumbYaw: Math.PI / 4 , walk: true },
  pendant: { vi: 'Đèn thả', w: 0.6, d: 0.6, layer: 'wall', z: 84 , walk: true },
  // PLAN 10.10 — ceiling lights, hanging project sign, GenZ-premium function zones (hang = free placement, not on a wall)
  downlight: { vi: 'Đèn âm trần', w: 0.4, d: 0.4, layer: 'wall', hang: true, live: true , walk: true },
  trackLight: { vi: 'Ray đèn rọi', w: 2, d: 0.2, layer: 'wall', hang: true, live: true , walk: true },
  hangingSign: { vi: 'Biển treo trần', w: 1.6, d: 0.1, layer: 'wall', hang: true, thumbYaw: Math.PI / 4 , walk: true },
  doorSign: { vi: 'Biển cửa', w: 0.6, d: 0.06, layer: 'wall', hang: true, walk: true, thumbYaw: Math.PI / 4 },
  neonStrip: { vi: 'Dải neon', w: 1.6, d: 0.05, layer: 'wall', thumbYaw: Math.PI / 4 , walk: true },
  beanbag: { vi: 'Ghế lười', w: 0.9, d: 0.9, layer: 'floor' },
  standingDesk: { vi: 'Bàn đứng', w: 1.4, d: 0.7, layer: 'floor' },
  glassBoard: { vi: 'Bảng kính', w: 1.8, d: 0.2, layer: 'floor', thumbYaw: Math.PI / 4 },
  mossWall: { vi: 'Tường rêu', w: 2, d: 0.25, layer: 'floor', thumbYaw: Math.PI / 4 },
  bench: { vi: 'Ghế băng gỗ', w: 1.6, d: 0.45, layer: 'floor' },
  foosball: { vi: 'Bi lắc', w: 1.3, d: 0.75, layer: 'floor' },
  pingpong: { vi: 'Bóng bàn', w: 2.6, d: 1.5, layer: 'floor' },
  arcade: { vi: 'Máy arcade', w: 0.8, d: 0.75, layer: 'floor' },
  barCounter: { vi: 'Quầy bar', w: 2.4, d: 0.7, layer: 'floor' },
  barStool: { vi: 'Ghế cao', w: 0.45, d: 0.45, layer: 'floor' },
  espresso: { vi: 'Máy espresso', w: 0.6, d: 0.5, layer: 'floor' },
  phoneBooth: { vi: 'Phone booth', w: 1.1, d: 1.1, layer: 'floor' },
  // PLAN 10.18 — cat = inventory group: fun (Giải trí) | pantry (Pantry) | plant (Cây) | decor (Decor) | table (Bàn & tủ)
  tv: { vi: 'TV lớn', w: 2, d: 0.45, layer: 'floor', cat: 'fun', mounts: ['stand', 'wall'] },
  billiards: { vi: 'Bàn bida', w: 2.8, d: 1.6, layer: 'floor', cat: 'fun', kinds: ['green', 'wine'] },
  cueRack: { vi: 'Giá cơ bida', w: 0.9, d: 0.08, layer: 'wall', walk: true, cat: 'fun', thumbYaw: Math.PI / 4 },
  pantryCounter: { vi: 'Quầy bếp', w: 2.4, d: 0.65, layer: 'floor', cat: 'pantry' },
  fridge: { vi: 'Tủ lạnh', w: 0.9, d: 0.75, layer: 'floor', cat: 'pantry' },
  microwave: { vi: 'Lò vi sóng', w: 0.55, d: 0.42, layer: 'floor', walk: true, elev: 0.92, cat: 'pantry' }, // sits on a counter
  waterDispenser: { vi: 'Máy nước', w: 0.45, d: 0.45, layer: 'floor', cat: 'pantry' },
  cabinet: { vi: 'Tủ', w: 1, d: 0.5, layer: 'floor', cat: 'table', kinds: ['tall', 'tallFrosted', 'wall', 'wallFrosted'] }, // wall* hang at 1,45–2,15 m
  diningTable: { vi: 'Bàn ăn', w: 2.4, d: 1.7, layer: 'floor', cat: 'pantry' },
  table: { vi: 'Bàn phụ', w: 0.9, d: 0.9, layer: 'floor', cat: 'table', kinds: ['roundWood', 'roundStone', 'rectWood', 'rectStone'] },
  barTable: { vi: 'Bàn bar', w: 0.8, d: 0.8, layer: 'floor', cat: 'table', kinds: ['stone', 'wood'] },
  monstera: { vi: 'Trầu bà Nam Mỹ', w: 1, d: 1, layer: 'floor', cat: 'plant' },
  fiddleLeaf: { vi: 'Bàng Singapore', w: 0.8, d: 0.8, layer: 'floor', cat: 'plant' },
  snakePlant: { vi: 'Lưỡi hổ', w: 0.6, d: 0.6, layer: 'floor', cat: 'plant' },
  hangingPlant: { vi: 'Chậu treo', w: 0.6, d: 0.6, layer: 'wall', hang: true, walk: true, cat: 'plant' },
  planterBox: { vi: 'Bồn cây dài', w: 2, d: 0.5, layer: 'floor', cat: 'plant' },
  ringChandelier: { vi: 'Đèn chùm vòng', w: 1.4, d: 1.4, layer: 'wall', hang: true, live: true, walk: true, cat: 'decor', kinds: ['single', 'double', 'triple'] },
  hoopChair: { vi: 'Ghế vòng', w: 1.1, d: 1.1, layer: 'floor', cat: 'decor', kinds: ['hang', 'stand'] },
}
const ds_WALL = 70, ds_LOW = 20, ds_SLAB = 14
const ds_SEATED = new Set(['sit', 'lean', 'feetUp', 'spin'])
const ds_C = { floor: '#77695f', wall: '#5f5452', metal: '#1c1d24', frame: '#121319', top: '#ddd6cc', wood: '#a7764f', woodD: '#6d4a35',
  pot: '#e8e5e0', leaf: ['#2f5d3a', '#3c7348', '#4b8a55', '#5d9e62'], sofa: '#3f6b46', chair: '#2a2b33' }
/** Old default theme colours (beige floor / blue wall) count as "unset" → night palette. */
const ds_floorC = (c) => !c || c === '#d8c6a5' || c === '#5d535b' ? ds_C.floor : c // old + round-2 defaults = unset
const ds_wallC = (c) => !c || c === '#8fa3b8' || c === '#4a4552' ? ds_C.wall : c

/** Sets a transform mapping (u px along the plane, v px down) onto a vertical plane.
 *  dir 0: plane y = const, u along +x (back wall / +y faces). dir 1: plane x = const, u along −y (left wall / +x faces). */
function ds_plane(dir, x, y, z) {
  const [px, py] = iso(x, y, z)
  g.transform(1, dir ? -0.5 : 0.5, 0, 1, px, py)
}

// ---------- room ----------
const ds_lowCache = new WeakMap()
function ds_lowWalls(room) { // walls touching another room become low partitions (so they don't hide it)
  let L = null
  try { L = getLayout() } catch { return { back: false, left: false } }
  let m = ds_lowCache.get(L)
  if (!m) { m = new Map(); ds_lowCache.set(L, m) }
  let v = m.get(room.id)
  if (!v) {
    const ov = (a0, a1, b0, b1) => a0 < b1 - 0.01 && b0 < a1 - 0.01
    v = {
      back: L.rooms.some((r) => r !== room && Math.abs(r.y + r.d - room.y) < 1.01 && ov(r.x, r.x + r.w, room.x, room.x + room.w)),
      left: L.rooms.some((r) => r !== room && Math.abs(r.x + r.w - room.x) < 1.01 && ov(r.y, r.y + r.d, room.y, room.y + room.d)),
      desks: null,
    }
    // dark carpet under the desk cluster (desks + partitions of this room)
    const ds = L.items.filter((i) => i.room === room.id && (i.type === 'desk' || i.type === 'partition'))
    if (ds.length >= 2) v.desks = { x0: Math.min(...ds.map((i) => i.wx)) - 0.7, y0: Math.min(...ds.map((i) => i.wy)) - 0.8, x1: Math.max(...ds.map((i) => i.wx + i.w)) + 0.7, y1: Math.max(...ds.map((i) => i.wy + i.d)) + 1.3 }
    m.set(room.id, v)
  }
  return v
}
function ds_lin(x0, y0, x1, y1, a, b) { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, a); gr.addColorStop(1, b); return gr }
function ds_quad(p, fill) { g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); g.closePath(); g.fillStyle = fill; g.fill() }

function drawRoomShell(room, t, rfx) {
  const { x, y, w, d } = room, floor = ds_floorC(room.floor), wall = ds_wallC(room.wall)
  const low = ds_lowWalls(room), hB = low.back ? ds_LOW : ds_WALL, hL = low.left ? ds_LOW : ds_WALL
  g.lineJoin = 'round'; g.lineCap = 'round'
  // slab: thick, dark-edged block floating on the navy background
  const fl = [iso(x, y + d, 0), iso(x + w, y + d, 0), iso(x + w, y + d, -ds_SLAB), iso(x, y + d, -ds_SLAB)]
  ds_quad(fl, ds_lin(fl[0][0], fl[0][1], fl[0][0], fl[3][1], shade(floor, 0.62), '#0b1018'))
  const fr = [iso(x + w, y, 0), iso(x + w, y + d, 0), iso(x + w, y + d, -ds_SLAB), iso(x + w, y, -ds_SLAB)]
  ds_quad(fr, ds_lin(fr[1][0], fr[1][1], fr[1][0], fr[2][1], shade(floor, 0.45), '#05060e'))
  // concrete top: base + soft mottling + large-tile seams
  const top = [iso(x, y), iso(x + w, y), iso(x + w, y + d), iso(x, y + d)]
  ds_quad(top, floor)
  g.save(); g.beginPath(); top.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.clip()
  const seed = ds_hash(room.id)
  for (let i = 0; i < 10; i++) {
    const fx = ((seed >>> i) % 97) / 97, fy = ((seed >>> (i + 5)) % 89) / 89, [px, py] = iso(x + fx * w, y + fy * d)
    const r = 60 + ((seed >>> (i * 2)) % 70), gr = g.createRadialGradient(px, py, 0, px, py, r)
    gr.addColorStop(0, i % 3 ? '#ffffff0b' : '#0000001a'); gr.addColorStop(1, '#00000000')
    g.fillStyle = gr; g.fillRect(px - r, py - r, r * 2, r * 2)
  }
  const [cx, cy] = iso(x + w * 0.45, y + d * 0.4), lit = g.createRadialGradient(cx, cy, 20, cx, cy, (w + d) * 22)
  lit.addColorStop(0, '#ffe2b826'); lit.addColorStop(1, '#0000002a'); g.fillStyle = lit; g.fillRect(cx - 2000, cy - 2000, 4000, 4000)
  g.strokeStyle = '#0000002a'; g.lineWidth = 1; g.beginPath()
  for (let i = 2; i < w; i += 2) { const [a, b] = iso(x + i, y), [c, e] = iso(x + i, y + d); g.moveTo(a, b); g.lineTo(c, e) }
  for (let j = 2; j < d; j += 2) { const [a, b] = iso(x, y + j), [c, e] = iso(x + w, y + j); g.moveTo(a, b); g.lineTo(c, e) }
  g.stroke()
  if (low.desks) { // carpet under the desk cluster
    const k = low.desks, x0 = Math.max(x + 0.2, k.x0), y0 = Math.max(y + 0.2, k.y0), x1 = Math.min(x + w - 0.2, k.x1), y1 = Math.min(y + d - 0.2, k.y1)
    const c = [iso(x0, y0), iso(x1, y0), iso(x1, y1), iso(x0, y1)]
    ds_quad(c, '#2f2d36'); g.strokeStyle = '#3d3a45'; g.lineWidth = 2; g.beginPath(); c.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.stroke()
    g.strokeStyle = '#ffffff08'; g.lineWidth = 1; g.beginPath()
    for (let j = y0 + 0.25; j < y1; j += 0.25) { const [a, b] = iso(x0, j), [e, f] = iso(x1, j); g.moveTo(a, b); g.lineTo(e, f) }
    g.stroke()
  }
  // ambient occlusion where floor meets the walls
  const ao = (p0, p1, q0, q1, ax, ay, bx, by) => ds_quad([p0, p1, q1, q0], ds_lin(ax, ay, bx, by, '#00000070', '#00000000'))
  { const a = iso(x, y), b = iso(x + w, y), c = iso(x, y + 0.9), e = iso(x + w, y + 0.9); ao(a, b, c, e, a[0], a[1], c[0], c[1]) }
  { const a = iso(x, y), b = iso(x, y + d), c = iso(x + 0.9, y), e = iso(x + 0.9, y + d); ao(a, b, c, e, a[0], a[1], c[0], c[1]) }
  g.restore()
  // rim highlight along the front edges
  g.strokeStyle = '#ffffff26'; g.lineWidth = 1; g.beginPath(); g.moveTo(...iso(x, y + d)); g.lineTo(...iso(x + w, y + d)); g.lineTo(...iso(x + w, y)); g.stroke()
  // charcoal walls: back (plane y) and left (plane x), lighter toward the top
  const bw = [iso(x, y, 0), iso(x + w, y, 0), iso(x + w, y, hB), iso(x, y, hB)]
  ds_quad(bw, ds_lin(bw[0][0], bw[0][1], bw[0][0], bw[3][1], shade(wall, 0.82), shade(wall, 1.12)))
  const lw = [iso(x, y, 0), iso(x, y + d, 0), iso(x, y + d, hL), iso(x, y, hL)]
  ds_quad(lw, ds_lin(lw[0][0], lw[0][1], lw[0][0], lw[3][1], shade(wall, 0.66), shade(wall, 0.92)))
  // vertical panel joints
  g.strokeStyle = '#00000030'; g.lineWidth = 1; g.beginPath()
  for (let i = 3; i < w; i += 3) { const [a, b] = iso(x + i, y, 0), [c, e] = iso(x + i, y, hB); g.moveTo(a, b); g.lineTo(c, e) }
  for (let j = 3; j < d; j += 3) { const [a, b] = iso(x, y + j, 0), [c, e] = iso(x, y + j, hL); g.moveTo(a, b); g.lineTo(c, e) }
  g.stroke()
  // baseboards + caps (thickness) with a 1 px highlight
  ds_quad([iso(x, y, 0), iso(x + w, y, 0), iso(x + w, y, 5), iso(x, y, 5)], '#16161d')
  ds_quad([iso(x, y, 0), iso(x, y + d, 0), iso(x, y + d, 5), iso(x, y, 5)], '#121218')
  ds_quad([iso(x - 0.18, y - 0.18, hB), iso(x + w, y - 0.18, hB), iso(x + w, y, hB), iso(x, y, hB)], '#423d4a')
  ds_quad([iso(x - 0.18, y - 0.18, hL), iso(x, y, hL), iso(x, y + d, hL), iso(x - 0.18, y + d, hL)], '#3a3542')
  ds_quad([iso(x + w, y - 0.18, hB), iso(x + w, y, hB), iso(x + w, y, 0), iso(x + w, y - 0.18, 0)], '#16161f')
  ds_quad([iso(x - 0.18, y + d, hL), iso(x, y + d, hL), iso(x, y + d, 0), iso(x - 0.18, y + d, 0)], '#1b1b24')
  g.strokeStyle = '#ffffff1c'; g.beginPath(); g.moveTo(...iso(x, y, hB)); g.lineTo(...iso(x + w, y, hB)); g.moveTo(...iso(x, y, hL)); g.lineTo(...iso(x, y + d, hL)); g.stroke()
  // door on the left wall (dark, glass panel, warm handle), opens inward with rfx.doorOpen
  const dy = room.door?.y ?? y + 1.6, open = Math.max(0, Math.min(1, rfx?.doorOpen ?? 0))
  if (dy - 0.6 >= y && dy + 0.6 <= y + d) {
    const H = Math.min(54, hL - 6)
    ds_quad([iso(x, dy - 0.72, 0), iso(x, dy + 0.72, 0), iso(x, dy + 0.72, H + 5), iso(x, dy - 0.72, H + 5)], ds_C.frame)
    ds_quad([iso(x, dy - 0.6, 0), iso(x, dy + 0.6, 0), iso(x, dy + 0.6, H), iso(x, dy - 0.6, H)], '#07080c')
    const a = open * 1.35, ex2 = x + Math.sin(a) * 1.2, ey2 = dy - 0.6 + Math.cos(a) * 1.2
    ds_quad([iso(x, dy - 0.6, 0), iso(ex2, ey2, 0), iso(ex2, ey2, H), iso(x, dy - 0.6, H)], '#3a2c26')
    const ix = (k) => x + (ex2 - x) * k, iy = (k) => dy - 0.6 + (ey2 - dy + 0.6) * k
    ds_quad([iso(ix(0.2), iy(0.2), H * 0.35), iso(ix(0.8), iy(0.8), H * 0.35), iso(ix(0.8), iy(0.8), H * 0.9), iso(ix(0.2), iy(0.2), H * 0.9)], 'rgba(150,190,240,0.18)')
    const [kx, ky] = iso(ix(0.86), iy(0.86), H * 0.48)
    g.fillStyle = '#ffcf8a'; g.beginPath(); g.arc(kx, ky, 1.8, 0, Math.PI * 2); g.fill()
  }
}
/** Glass railing on the open front edges (theme.glass, default on). Scene calls it AFTER people + floor furniture
 *  and before bubbles: it is the nearest layer, so drawing it over things standing at the edge is the right depth. */
function drawFrontRail(room) {
  if (office?.config?.theme?.glass === false) return
  const { x, y, w, d } = room
  ds_rail(x, y + d, x + w, y + d); ds_rail(x + w, y, x + w, y + d)
}
function ds_rail(x0, y0, x1, y1) {
  const H = 30, len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(len / 1.5))
  ds_quad([iso(x0, y0, 0), iso(x1, y1, 0), iso(x1, y1, H), iso(x0, y0, H)], 'rgba(170,205,255,0.07)')
  g.strokeStyle = '#ffffff14'; g.lineWidth = 6
  for (let i = 0; i < n; i++) { const k = (i + 0.3) / n, [a, b] = iso(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, 4), [c, e] = iso(x0 + (x1 - x0) * (k + 0.12), y0 + (y1 - y0) * (k + 0.12), H - 4); g.beginPath(); g.moveTo(a, b); g.lineTo(c, e); g.stroke() }
  g.strokeStyle = ds_C.frame; g.lineWidth = 3; g.beginPath()
  g.moveTo(...iso(x0, y0, H)); g.lineTo(...iso(x1, y1, H)); g.moveTo(...iso(x0, y0, 1)); g.lineTo(...iso(x1, y1, 1))
  for (let i = 0; i <= n; i++) { const k = i / n, px = x0 + (x1 - x0) * k, py = y0 + (y1 - y0) * k; g.moveTo(...iso(px, py, 0)); g.lineTo(...iso(px, py, H)) }
  g.stroke()
  g.strokeStyle = '#ffffff30'; g.lineWidth = 1; g.beginPath(); g.moveTo(...iso(x0, y0, H + 1.5)); g.lineTo(...iso(x1, y1, H + 1.5)); g.stroke()
}

function ds_fxBegin(fx, ax, ay, k = 1) {
  const b = (fx?.bounce ?? 0) * k, sq = (fx?.squash ?? 0) * k, tl = (fx?.tilt ?? 0) * k
  g.save()
  if (!b && !sq && !tl) return
  g.translate(ax, ay); if (tl) g.rotate(tl); if (sq) g.scale(1 + sq * 0.6, 1 - sq); g.translate(-ax, -ay - b)
}

function ds_screen(mode, t, W, H, fx, seed) {
  // draws inside a plane transform: (0,0) top-left of the screen, W×H px
  const on = Math.max(0, Math.min(1, fx?.screen ?? 0))
  if (mode === 'off' || on <= 0) {
    g.fillStyle = '#262a36'; g.fillRect(0, 0, W, H)
    g.fillStyle = '#ffffff14'; g.beginPath(); g.moveTo(W * 0.15, 0); g.lineTo(W * 0.45, 0); g.lineTo(W * 0.2, H); g.lineTo(0, H); g.lineTo(0, H * 0.6); g.closePath(); g.fill()
    return
  }
  const scroll = (t / 600 + seed) % 6
  if (mode === 'doc') {
    g.fillStyle = '#f7f8fb'; g.fillRect(0, 0, W, H)
    g.fillStyle = '#3d5a99'; g.fillRect(2, 2, W * 0.55, 2)
    g.fillStyle = '#9aa3b5'
    for (let i = 0; i < 5; i++) { const yy = 6 + ((i * 2.4 - scroll * 0.8) % 12 + 12) % 12; if (yy < H - 1) g.fillRect(2, yy, W * (i % 3 === 2 ? 0.5 : 0.85), 1.2) }
  } else if (mode === 'web') {
    g.fillStyle = '#eef3fb'; g.fillRect(0, 0, W, H)
    g.fillStyle = '#d5dbe6'; g.fillRect(0, 0, W, 3.6)
    g.fillStyle = '#ffffff'; g.fillRect(5, 0.8, W - 8, 2)
    g.fillStyle = '#ef6f5e'; g.fillRect(1.2, 1.2, 1.4, 1.4)
    g.fillStyle = '#4a90e2'; g.fillRect(2, 5.5, W * 0.38, H - 8)
    g.fillStyle = '#9aa3b5'; for (let i = 0; i < 3; i++) g.fillRect(W * 0.46, 6 + i * 3, W * 0.48, 1.3)
    g.fillStyle = '#f2c84b'; g.fillRect(W * 0.46, 15, W * 0.25, 1.4)
  } else if (mode === 'term') {
    g.fillStyle = '#0d1117'; g.fillRect(0, 0, W, H)
    g.fillStyle = '#3ddc84'
    const n = Math.floor(scroll * 2) % 6
    for (let i = 0; i < 5; i++) { const len = ((i * 7 + n * 3 + seed * 5) % 9 + 4) / 14; g.fillRect(2, 2.2 + i * 2.8, (i === 4 ? 0.12 : len) * W, 1.3) }
    if ((t / 400 | 0) % 2) g.fillRect(2 + 0.16 * W, 2.2 + 4 * 2.8, 2, 1.6)
  } else { // code
    g.fillStyle = '#1e2233'; g.fillRect(0, 0, W, H)
    const cols = ['#ff79c6', '#8be9fd', '#f1fa8c', '#50fa7b', '#bd93f9']
    for (let i = 0; i < 6; i++) {
      const yy = 2 + ((i * 2.8 - scroll * 1.4) % 16.8 + 16.8) % 16.8
      if (yy > H - 1.5) continue
      const ind = ((i + seed) % 3) * 2.4
      g.fillStyle = cols[(i + seed) % 5]; g.fillRect(2 + ind, yy, 3 + ((i * 5 + seed) % 4), 1.3)
      g.fillStyle = '#c8ccd8aa'; g.fillRect(6.5 + ind + ((i * 5 + seed) % 4), yy, 4 + ((i * 3 + seed) % 7), 1.3)
    }
  }
  if (fx?.screenColor) { g.globalAlpha *= 0.45; g.fillStyle = fx.screenColor; g.fillRect(0, 0, W, H); g.globalAlpha /= 0.45 }
  if (on < 1) { g.fillStyle = `rgba(20,22,30,${(1 - on) * 0.85})`; g.fillRect(0, 0, W, H) }
}

function ds_cyl(x, y, r, z0, h, color, top) { // small vertical cylinder at tile (x, y), radius r px
  const [px, py] = iso(x, y, z0)
  g.beginPath(); g.ellipse(px, py, r, r / 2, 0, 0, Math.PI); g.lineTo(px - r, py - h); g.ellipse(px, py - h, r, r / 2, 0, Math.PI, 0, true); g.closePath()
  g.fillStyle = shade(color, 0.78); g.fill(); g.strokeStyle = '#2d243366'; g.lineWidth = 1; g.stroke()
  g.beginPath(); g.ellipse(px, py - h, r, r / 2, 0, 0, Math.PI * 2); g.fillStyle = top ?? color; g.fill(); g.stroke()
}

function ds_isoEllipse(cx, cy, rx, ry, z) {
  g.beginPath()
  for (let i = 0; i <= 28; i++) { const a = i / 28 * Math.PI * 2, [px, py] = iso(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, z); i ? g.lineTo(px, py) : g.moveTo(px, py) }
  g.closePath()
}

function ds_steam(x, y, z, t, k) {
  const [px, py] = iso(x, y, z)
  g.lineCap = 'round'
  for (let i = 0; i < 3; i++) {
    const p = ((t / 1300) + i / 3) % 1
    g.globalAlpha *= k * (1 - p) * 0.8
    g.strokeStyle = '#ffffff'; g.lineWidth = 2 - p
    g.beginPath(); g.moveTo(px - 2 + i * 2, py - p * 4); g.bezierCurveTo(px - 5 + i * 2, py - 6 - p * 10, px + 2 + i * 2, py - 9 - p * 12, px - 1 + i * 2, py - 14 - p * 14); g.stroke()
    g.globalAlpha /= k * (1 - p) * 0.8 || 1
  }
}

// ---------- furniture ----------
const ds_bakeCache = new Map()
let ds_worldBakes = 0 // debug counter
function ds_scaleNow() { const m = g.getTransform(); return Math.min(8, Math.max(1, Math.ceil(Math.hypot(m.a, m.b) * 2) / 2)) }
/** Draws a cached bitmap of drawFn (which draws with iso() as usual). Anchor = tile (ax, ay); x0..x1, y0..y1 = bounds in
 *  world px relative to the anchor. While baking, g/ox/oy point at the offscreen canvas (restored in finally). */
function ds_sprite(key, ax, ay, x0, y0, x1, y1, drawFn) {
  const k = ds_scaleNow(), K = key + '|' + k, [px, py] = iso(ax, ay)
  let c = ds_bakeCache.get(K)
  if (!c) {
    c = document.createElement('canvas'); c.width = Math.ceil((x1 - x0) * k); c.height = Math.ceil((y1 - y0) * k)
    const q = c.getContext('2d'), pg = g, pox = ox, poy = oy
    q.setTransform(k, 0, 0, k, -x0 * k, -y0 * k)
    ox = pox - px; oy = poy - py; g = q
    try { drawFn() } finally { g = pg; ox = pox; oy = poy }
    if (ds_bakeCache.size > 400) ds_bakeCache.clear()
    ds_bakeCache.set(K, c); ds_worldBakes++
  }
  g.drawImage(c, px + x0, py + y0, x1 - x0, y1 - y0)
}
/** Soft contact shadow: two stacked translucent footprints. */
function ds_shadow(x, y, w, d, k = 1) {
  for (const [p, a] of [[0.22, 0.12], [0.06, 0.2]]) {
    g.beginPath(); g.moveTo(...iso(x - p, y - p)); g.lineTo(...iso(x + w + p, y - p)); g.lineTo(...iso(x + w + p, y + d + p)); g.lineTo(...iso(x - p, y + d + p)); g.closePath()
    g.fillStyle = `rgba(0,0,0,${a * k})`; g.fill()
  }
}
function ds_glow(px, py, r, color, a) { // additive warm/cool light pool
  const gr = g.createRadialGradient(px, py, 0, px, py, r)
  gr.addColorStop(0, color); gr.addColorStop(1, '#00000000')
  const op = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter'; g.globalAlpha *= a
  g.fillStyle = gr; g.fillRect(px - r, py - r, r * 2, r * 2)
  g.globalAlpha /= a; g.globalCompositeOperation = op
}
/** Empty office chair at tile (x, y); rot = direction of the backrest (0 = toward −y). */
function ds_emptyChair(x, y, rot) {
  if (typeof ds_chairBase !== 'function') return
  const r = Math.round(rot * 8) / 8
  ds_sprite('chair|' + r, x, y, -26, -50, 26, 10, () => {
    ds_g = g
    const [cx, cy] = iso(x, y, 0)
    g.save(); g.translate(cx, cy); g.lineCap = 'round'; g.lineJoin = 'round'
    ds_chairBase(ds_C.chair); ds_chairBack(r, 0, 1, ds_C.chair)
    g.restore()
  })
}
function ds_occupied(px, py, room) { // somebody standing/sitting within 0.35 tile of (px, py)?
  if (typeof animPos !== 'function') return false
  for (const id of office?.config?.members ?? []) { const p = animPos(id); if (p && Math.abs(p.x - px) + Math.abs(p.y - py) < 0.45) return true }
  return false
}
const ds_leafCache = new Map()
function ds_plantTop(px, py, scale, sw, seed) { // leaf cluster drawn upward from (px, py) world px (cached bitmap, rotated by sw)
  const k = ds_scaleNow(), sc = Math.round(scale * 20) / 20, key = (seed % 9973) + '|' + sc + '|' + k
  let c = ds_leafCache.get(key)
  if (!c) {
    c = document.createElement('canvas'); c.width = Math.ceil(70 * sc * k); c.height = Math.ceil(44 * sc * k)
    const q = c.getContext('2d'), pg = g
    q.setTransform(k, 0, 0, k, 35 * sc * k, 40 * sc * k); g = q
    try { ds_leaves(sc, seed) } finally { g = pg }
    if (ds_leafCache.size > 300) ds_leafCache.clear()
    ds_leafCache.set(key, c)
  }
  g.save(); g.translate(px, py); g.rotate(sw); g.drawImage(c, -35 * sc, -40 * sc, 70 * sc, 44 * sc); g.restore()
}
function ds_leaves(scale, seed) {
  g.save(); g.scale(scale, scale)
  const n = 9
  for (let i = 0; i < n; i++) {
    const a = -1.25 + (i / (n - 1)) * 2.5 + (((seed >>> i) & 3) - 1.5) * 0.06, len = 20 + ((seed >>> (i + 2)) & 7) * 1.6 - Math.abs(a) * 4
    g.save(); g.rotate(a)
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-6.5, -len * 0.55, 0, -len); g.quadraticCurveTo(6.5, -len * 0.55, 0, 0)
    g.fillStyle = ds_C.leaf[(i + seed) % 4]; g.fill(); g.strokeStyle = '#13261a99'; g.lineWidth = 0.8; g.stroke()
    g.beginPath(); g.moveTo(0, -2); g.lineTo(0, -len * 0.82); g.strokeStyle = '#ffffff22'; g.stroke()
    g.restore()
  }
  g.restore()
}

function ds_monitor(mx, my, top, facing, on, mode, t, fx, seed, w = 0.7, bodyOnly = false) {
  // thin black monitor on a stand; screen on the +y face (facing 1) or back panel visible (facing −1)
  box(mx + w / 2 - 0.08, my - 0.02, 0.16, 0.16, 1.5, ds_C.metal, top)
  box(mx + w / 2 - 0.03, my + 0.03, 0.06, 0.06, 11, '#2a2b33', top + 1.5)
  box(mx, my, w, 0.07, 25, '#15161c', top + 11)
  if (bodyOnly) return
  if (facing > 0) {
    g.save(); ds_plane(0, mx + 0.03, my + 0.07, top + 34.5); ds_screen(mode, t, (w - 0.06) * 32, 22, fx, seed); g.restore()
    if (on) { const [gx, gy] = iso(mx + w / 2, my + 0.5, top); ds_glow(gx, gy, 26, '#3d7bff', 0.35 * on) }
  } else { const [px, py] = iso(mx + w / 2, my, top + 22); g.fillStyle = '#ffffff22'; g.beginPath(); g.arc(px, py, 1.2, 0, 7); g.fill() }
}

function ds_desk(item, t, fx) {
  const { wx: x, wy: y, w, d } = item, f = (item.facing ?? 1) < 0 ? -1 : 1, top = 20
  const seat = f > 0 ? { x: x + w / 2, y: y + d + 0.6 } : { x: x + w / 2, y: y - 0.6 }
  let ownerSeated = false
  if (item.agent && typeof animPose === 'function' && typeof animPos === 'function') {
    const p = animPos(item.agent), q = animPose(item.agent)
    ownerSeated = !!p && ds_SEATED.has(q?.act) && Math.abs(p.x - seat.x) + Math.abs(p.y - seat.y) < 0.6
  }
  ownerSeated ||= ds_occupied(seat.x, seat.y)
  if (f < 0 && !ownerSeated) ds_emptyChair(seat.x, seat.y, 0) // chair behind the desk: drawn before it
  const [ax, ay] = iso(x + w / 2, y + d / 2, 0), X0 = -d * 32 - 16, X1 = w * 32 + 16, Y1 = (w + d) * 16 + 14
  const n = item.monitors ?? item.def?.monitors ?? 2, on = Math.max(0, Math.min(1, fx?.screen ?? 0))
  const mode = fx?.screenMode ?? (on > 0 ? 'code' : 'off'), seed = ds_hash(item.id) % 7
  const my = f > 0 ? y + 0.1 : y + d - 0.18, kbY = f > 0 ? y + 0.55 : y + 0.22
  const mw = n >= 2 ? 0.8 : 0.9, x0 = x + w / 2 - (n >= 2 ? mw + 0.02 : mw / 2), nm = Math.min(2, n)
  ds_fxBegin(fx, ax, ay)
  ds_sprite('deskA|' + w + 'x' + d, x, y, X0, -top - 4, X1, Y1, () => {
    ds_shadow(x, y, w, d)
    box(x + 0.04, y + 0.06, 0.07, d - 0.12, top - 2.5, ds_C.metal); box(x + w - 0.11, y + 0.06, 0.07, d - 0.12, top - 2.5, ds_C.metal)
    box(x + 0.04, y + d / 2 - 0.03, w - 0.08, 0.06, 3, ds_C.metal, top - 6)
    box(x + w - 0.62, y + 0.1, 0.5, d - 0.2, top - 3, '#2a2b33')
    for (let i = 0; i < 3; i++) { const [p, q] = iso(x + w - 0.37, y + d - 0.1, 4 + i * 5); g.fillStyle = '#ffffff30'; g.fillRect(p - 3, q, 6, 1) }
    box(x, y, w, d, 2.5, ds_C.top, top - 2.5)
  })
  g.restore()
  ds_fxBegin(fx, ax, ay, 1.35)
  ds_sprite('deskB|' + item.id + '|' + item.agent + '|' + f + n + '|' + w + 'x' + d, x, y, X0, -top - 40, X1, Y1, () => {
    for (let i = 0; i < nm; i++) ds_monitor(x0 + i * (mw + 0.04), my, top, f, 0, 'off', 0, null, 0, mw, true)
    box(x + w / 2 + 0.56, kbY + 0.06, 0.12, 0.17, 1.6, '#d8dbe2', top) // mouse
    box(x + 0.14, f > 0 ? y + 0.45 : y + 0.15, 0.32, 0.4, 2, '#f2efe8', top) // papers
    ds_cyl(x + w - 0.22, f > 0 ? y + 0.72 : y + 0.3, 3, top, 7, mix(colorOf(item.agent ?? item.id), '#ffffff', 0.25), '#5a3a24') // mug
    ds_cyl(x + 0.24, f > 0 ? y + 0.22 : y + d - 0.22, 2.8, top, 4.5, '#e8e5e0', '#4a3428') // succulent pot
    const [sx2, sy2] = iso(x + 0.24, f > 0 ? y + 0.22 : y + d - 0.22, top + 4.5); g.save(); g.translate(sx2, sy2); ds_leaves(0.32, ds_hash(item.id)); g.restore()
  })
  ds_keyboard(x + w / 2 - 0.47, kbY - 0.02, top, fx?.keys, t, item.id)
  if (f < 0 && item.agent && typeof ds_drawHandsOver === 'function') ds_drawHandsOver(item.agent, t) // sitter behind the desk: paws on the keys
  if (f > 0) for (let i = 0; i < nm; i++) {
    const mx = x0 + i * (mw + 0.04)
    g.save(); ds_plane(0, mx + 0.03, my + 0.07, top + 34.5); ds_screen(mode, t, (mw - 0.06) * 32, 22, fx, seed + i); g.restore()
    if (on) { const [gx, gy] = iso(mx + mw / 2, my + 0.5, top); ds_glow(gx, gy, 26, '#3d7bff', 0.35 * on) }
  }
  if ((fx?.steam ?? 0) > 0.05) ds_steam(x + w - 0.22, f > 0 ? y + 0.72 : y + 0.3, top + 8, t, fx.steam)
  g.restore()
  if (f > 0 && !ownerSeated) ds_emptyChair(seat.x, seat.y, 0)
}

/** Keyboard lying on the desk (0.94 × 0.3 tile), drawn live: keys = 0..1 or [left, right] press → that half's struck key sinks. */
function ds_keyboard(kx, ky, top, keys, t, id) {
  const KW = 0.94, KD = 0.3
  box(kx, ky, KW, KD, 1.4, '#1c1d24', top)
  const [ax, ay] = iso(kx, ky, top + 1.5)
  g.save(); g.transform(32, 16, -32, 16, ax, ay) // keyboard plane in tile units
  g.fillStyle = '#2c2e38'; g.fillRect(0.02, 0.02, KW - 0.04, KD - 0.04)
  const cw = (KW - 0.06) / 12, rh = (KD - 0.06) / 4
  g.beginPath()
  for (let r = 0; r < 4; r++) for (let c = 0; c < 12; c++) {
    if (r === 3 && c > 3 && c < 9) continue
    g.rect(0.03 + c * cw + cw * 0.1, 0.03 + r * rh + rh * 0.12, cw * 0.8, rh * 0.74)
  }
  g.rect(0.03 + 4 * cw + cw * 0.1, 0.03 + 3 * rh + rh * 0.12, cw * 4.8, rh * 0.74) // space bar
  g.fillStyle = '#4a4d5c'; g.fill()
  const pl = Array.isArray(keys) ? keys[0] ?? 0 : keys ?? 0, pr = Array.isArray(keys) ? keys[1] ?? 0 : keys ?? 0
  const seed = ds_hash(id ?? '') % 97, tick = Math.floor(t / 110)
  for (const [p, half] of [[pl, 0], [pr, 1]]) if (p > 0.05) {
    const n = (tick * 7 + seed + half * 13) % 18, c = half * 6 + (n % 6), r = Math.floor(n / 6)
    g.fillStyle = `rgba(10,10,16,${0.35 + 0.45 * p})`; g.fillRect(0.03 + c * cw + cw * 0.1, 0.03 + r * rh + rh * 0.12 + 0.004 * p, cw * 0.8, rh * 0.74)
    g.fillStyle = `rgba(120,175,255,${0.35 * p})`; g.fillRect(0.03 + c * cw + cw * 0.1, 0.03 + r * rh + rh * 0.12, cw * 0.8, rh * 0.15)
  }
  g.restore()
}

function ds_partition(item, t, fx) {
  const { wx: x, wy: y, w, d } = item
  box(x, y, w, d, 28, '#454957'); box(x - 0.02, y - 0.02, w + 0.04, d + 0.04, 2.5, ds_C.metal, 28)
  const [a, b] = iso(x + 0.05, y + d, 6), [c, e] = iso(x + w - 0.05, y + d, 6); g.strokeStyle = '#ffffff12'; g.lineWidth = 1; g.beginPath(); g.moveTo(a, b); g.lineTo(c, e); g.stroke()
}

function ds_glass(item, t, fx) {
  const { wx: x, wy: y, w, d } = item, H = item.def?.h ?? 62, alongX = w >= d
  const p0 = alongX ? [x, y + d / 2] : [x + w / 2, y], p1 = alongX ? [x + w, y + d / 2] : [x + w / 2, y + d]
  const pane = [iso(p0[0], p0[1], 0), iso(p1[0], p1[1], 0), iso(p1[0], p1[1], H), iso(p0[0], p0[1], H)]
  ds_quad(pane, 'rgba(120,150,195,0.13)')
  const s = (ds_hash(item.id) % 5) / 10 // diagonal reflections
  g.strokeStyle = '#ffffff17'; g.lineWidth = 5
  for (const k of [0.15 + s, 0.45 + s]) { if (k > 0.9) continue; const a = iso(p0[0] + (p1[0] - p0[0]) * k, p0[1] + (p1[1] - p0[1]) * k, 6), b = iso(p0[0] + (p1[0] - p0[0]) * (k + 0.25), p0[1] + (p1[1] - p0[1]) * (k + 0.25), H - 8); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke() }
  g.strokeStyle = ds_C.frame; g.lineWidth = 3.4; g.beginPath()
  g.moveTo(...pane[0]); g.lineTo(...pane[3]); g.lineTo(...pane[2]); g.lineTo(...pane[1]); g.moveTo(...pane[0]); g.lineTo(...pane[1]); g.stroke()
  g.strokeStyle = '#ffffff22'; g.lineWidth = 1; g.beginPath(); g.moveTo(...iso(p0[0], p0[1], H + 1.6)); g.lineTo(...iso(p1[0], p1[1], H + 1.6)); g.stroke()
  if (item.door) {
    const hx = p0[0] + (p1[0] - p0[0]) * 0.82, hy = p0[1] + (p1[1] - p0[1]) * 0.82
    g.strokeStyle = '#c9ccd6'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(...iso(hx, hy, 24)); g.lineTo(...iso(hx, hy, 40)); g.stroke()
    g.strokeStyle = ds_C.frame; g.lineWidth = 1.6; g.beginPath(); g.moveTo(...iso(p0[0], p0[1], H - 2)); g.lineTo(...iso(p0[0], p0[1], 0)); g.stroke()
  }
}

function ds_meeting(item, t, fx) {
  const { wx: x, wy: y, w, d } = item, cx = x + w / 2, cy = y + d / 2
  const L = typeof getLayout === 'function' ? getLayout() : null
  const seats = (L?.meetingSeats(item.room) ?? []).filter((s) => Math.abs(s.x - cx) < w / 2 + 1.2 && Math.abs(s.y - cy) < d / 2 + 1.2)
  const free = seats.filter((s) => !ds_occupied(s.x, s.y))
  const rotOf = (s) => Math.atan2(s.x - cx, -(s.y - cy))
  for (const s of free) if (s.x + s.y < cx + cy) ds_emptyChair(s.x, s.y, rotOf(s))
  ds_shadow(x, y, w, d)
  const [ax, ay] = iso(cx, cy, 0)
  ds_fxBegin(fx, ax, ay)
  for (const [lx, ly] of [[x + 0.15, y + 0.15], [x + w - 0.25, y + 0.15], [x + 0.15, y + d - 0.25], [x + w - 0.25, y + d - 0.25]]) box(lx, ly, 0.1, 0.1, 17, ds_C.metal)
  box(x, y, w, d, 3, fx?.active ? '#a8774f' : ds_C.wood, 17)
  g.restore()
  ds_fxBegin(fx, ax, ay, 1.3)
  box(cx - 0.55, cy - 0.2, 0.38, 0.28, 1, '#f2efe8', 20)
  if (fx?.active) { box(cx + 0.2, cy + 0.05, 0.34, 0.26, 1, '#fff3c4', 20); ds_cyl(cx + 0.6, cy - 0.32, 2.6, 20, 5, '#e8e5e0', '#5a3a24') }
  box(cx - 0.05, cy - 0.45, 0.42, 0.24, 1.2, '#23242c', 20) // laptop base
  g.restore()
  for (const s of free) if (s.x + s.y >= cx + cy) ds_emptyChair(s.x, s.y, rotOf(s))
}

function ds_plant(item, t, fx) {
  const { wx: x, wy: y, w, d } = item, cx = x + w / 2, cy = y + d / 2, big = Math.min(w, d)
  const [ax, ay] = iso(cx, cy, 0)
  g.fillStyle = '#00000038'; g.beginPath(); g.ellipse(ax, ay, 12 * big + 4, 6 * big + 2, 0, 0, 7); g.fill()
  ds_fxBegin(fx, ax, ay)
  ds_cyl(cx, cy, 9.5 * big, 0, 17 * big, ds_C.pot, '#3a2a22')
  const [px, py] = iso(cx, cy, 17 * big), sw = (fx?.sway ?? 0) * 0.22 + Math.sin(t / 1300 + x) * 0.025
  ds_plantTop(px, py, 1.3 * big, sw, ds_hash(item.id))
  g.restore()
}

function ds_planter(item, t, fx) {
  const { wx: x, wy: y, w, d } = item
  ds_shadow(x, y, w, d)
  box(x, y, w, d, 15, ds_C.woodD); box(x + 0.04, y + 0.04, w - 0.08, d - 0.08, 1, '#2a1f19', 15)
  const along = w >= d, n = Math.max(2, Math.round((along ? w : d) / 0.7)), seed = ds_hash(item.id)
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n, [px, py] = iso(along ? x + w * k : x + w / 2, along ? y + d / 2 : y + d * k, 16)
    ds_plantTop(px, py, 0.62 + ((seed >>> i) & 3) * 0.06, Math.sin(t / 1500 + i) * 0.03 + (fx?.sway ?? 0) * 0.15, seed + i * 7)
  }
}

const ds_shelfCache = new Map()
/** Shelf face (cells with books, plants, boxes) baked once per (id, size). */
function ds_shelfFace(id, len, H, rows) {
  const key = id + '|' + len + '|' + H
  let c = ds_shelfCache.get(key)
  if (c) return c
  c = document.createElement('canvas'); c.width = Math.ceil(len * 2); c.height = Math.ceil(H * 2)
  const q = c.getContext('2d'); q.scale(2, 2)
  const cols = ['#c0504d', '#4a74b8', '#d9a441', '#4f9a6e', '#8a6bb8', '#d97a5a', '#e8e2d0', '#3f8f9a'], seed = ds_hash(id)
  q.fillStyle = '#8a5f43'; q.fillRect(0, 0, len, H)
  const ch = (H - 4) / rows, nc = Math.max(1, Math.round(len / 22)), cw = (len - 4) / nc
  for (let r = 0; r < rows; r++) for (let k = 0; k < nc; k++) {
    const x0 = 2 + k * cw + 1.5, y0 = 2 + r * ch + 1.5, iw = cw - 3, ih = ch - 3, v = (seed >>> ((r * nc + k) % 24)) & 7
    q.fillStyle = '#2b1d16'; q.fillRect(x0, y0, iw, ih)
    q.fillStyle = '#0000004d'; q.fillRect(x0, y0, iw, 2)
    if (v === 0) { q.fillStyle = '#e8e5e0'; q.fillRect(x0 + iw / 2 - 3, y0 + ih - 6, 6, 6); q.fillStyle = '#4b8a55'; q.beginPath(); q.ellipse(x0 + iw / 2, y0 + ih - 8, 5, 4, 0, 0, 7); q.fill() }
    else if (v === 1) { q.fillStyle = '#b89470'; q.fillRect(x0 + 2, y0 + ih - 7, iw - 4, 7); q.fillStyle = '#ffffff22'; q.fillRect(x0 + 2, y0 + ih - 7, iw - 4, 1) }
    else {
      let bx = x0 + 1
      for (let i = 0; bx < x0 + iw - 3; i++) {
        const bw = 2 + ((seed >>> (i + r + k)) & 1) * 1.2, bh = ih * (0.62 + ((seed >>> (i * 3 + k)) & 3) * 0.09)
        q.fillStyle = cols[(i * 3 + r * 5 + k + seed) % cols.length]; q.fillRect(bx, y0 + ih - bh, bw, bh)
        q.fillStyle = '#ffffff40'; q.fillRect(bx, y0 + ih - bh + 1.5, bw, 0.8)
        bx += bw + 0.4
        if (v === 2 && i === 3) { q.save(); q.translate(bx + 1, y0 + ih); q.rotate(-0.35); q.fillStyle = cols[(i + 2) % 8]; q.fillRect(0, -bh, bw, bh); q.restore(); break }
      }
    }
  }
  if (ds_shelfCache.size > 64) ds_shelfCache.clear()
  ds_shelfCache.set(key, c)
  return c
}
function ds_bookshelf(item, t, fx, H, rows) {
  const { wx: x, wy: y, w, d, rot } = item
  ds_shadow(x, y, w, d)
  const [ax, ay] = iso(x + w / 2, y + d / 2, 0)
  ds_fxBegin(fx, ax, ay)
  box(x, y, w, d, H, '#7a5139')
  const len = (rot ? d : w) * 32
  g.save()
  rot ? ds_plane(1, x + w, y + d, H - 2) : ds_plane(0, x, y + d, H - 2)
  g.drawImage(ds_shelfFace(item.id, len, H - 4, rows), 0, 0, len, H - 4)
  g.restore()
  g.restore()
}

function ds_coffee(item, t, fx) {
  const { wx: x, wy: y, w, d } = item
  ds_shadow(x, y, w, d)
  const [ax, ay] = iso(x + w / 2, y + d / 2, 0)
  ds_fxBegin(fx, ax, ay)
  box(x, y, w, d, 22, '#3a2c26')
  box(x - 0.03, y - 0.03, w + 0.06, d + 0.06, 2, '#cfc9c0', 22)
  box(x + 0.15, y + 0.1, 0.62, 0.52, 22, '#23242c', 24) // machine
  box(x + 0.17, y + 0.12, 0.58, 0.48, 2.5, '#b9bec9', 46)
  g.save(); ds_plane(0, x + 0.24, y + 0.62, 43); g.fillStyle = '#0d0e12'; g.fillRect(0, 0, 15, 6)
  g.fillStyle = (fx?.steam ?? 0) > 0.05 ? '#3ddc84' : '#ff6b5e'; g.beginPath(); g.arc(12.5, 3, 1.4, 0, Math.PI * 2); g.fill()
  g.fillStyle = '#4fc3ff'; g.fillRect(2, 2, 6, 2.4); g.restore()
  ds_cyl(x + 0.46, y + 0.8, 3.2, 24, 6, '#e8e5e0', '#5a3a24')
  ds_cyl(x + 0.84, y + 0.84, 2.5, 24, 5, '#c0504d', '#5a3a24')
  if ((fx?.steam ?? 0) > 0.05) ds_steam(x + 0.46, y + 0.8, 31, t, fx.steam)
  g.restore()
}

function ds_sofa(item, t, fx) {
  const { wx: x, wy: y, w, d, rot } = item
  ds_shadow(x, y, w, d)
  const [ax, ay] = iso(x + w / 2, y + d / 2, 0)
  ds_fxBegin(fx, ax, ay)
  const c = ds_C.sofa, hi = shade(c, 1.14)
  box(x + 0.06, y + 0.06, w - 0.12, d - 0.12, 4, '#1c1d24')
  box(x, y, w, d, 10, shade(c, 0.88), 3)
  if (!rot) {
    box(x, y, w, 0.32, 27, c); box(x, y + 0.32, 0.26, d - 0.32, 19, c); box(x + w - 0.26, y + 0.32, 0.26, d - 0.32, 19, c)
    box(x + 0.28, y + 0.34, w / 2 - 0.3, d - 0.38, 5, hi, 13); box(x + w / 2 + 0.02, y + 0.34, w / 2 - 0.3, d - 0.38, 5, hi, 13)
    box(x + 0.36, y + 0.34, 0.42, 0.14, 11, '#d9a441', 17); box(x + w - 0.8, y + 0.34, 0.42, 0.14, 11, '#e8e2d0', 17)
  } else {
    box(x, y, 0.32, d, 27, c); box(x + 0.32, y, w - 0.32, 0.26, 19, c); box(x + 0.32, y + d - 0.26, w - 0.32, 0.26, 19, c)
    box(x + 0.34, y + 0.28, w - 0.38, d / 2 - 0.3, 5, hi, 13); box(x + 0.34, y + d / 2 + 0.02, w - 0.38, d / 2 - 0.3, 5, hi, 13)
    box(x + 0.34, y + 0.36, 0.14, 0.42, 11, '#d9a441', 17)
  }
  g.restore()
}

function ds_coffeeTable(item, t, fx) {
  const { wx: x, wy: y, w, d } = item, cx = x + w / 2, cy = y + d / 2, r = Math.min(w, d) * 0.45
  const [ax, ay] = iso(cx, cy, 0)
  g.fillStyle = '#0000004a'; ds_isoEllipse(cx + 0.05, cy + 0.05, r + 0.06, r + 0.06, 0); g.fill()
  ds_fxBegin(fx, ax, ay)
  ds_cyl(cx, cy, 3, 0, 10, ds_C.metal)
  ds_isoEllipse(cx, cy, r, r, 10); g.fillStyle = shade(ds_C.wood, 0.7); g.fill()
  ds_isoEllipse(cx, cy, r, r, 13); g.fillStyle = ds_C.wood; g.fill(); g.strokeStyle = '#ffffff22'; g.lineWidth = 1; g.stroke()
  g.restore()
  ds_fxBegin(fx, ax, ay, 1.3)
  ds_cyl(cx + 0.15, cy - 0.1, 2.6, 13, 5, '#e8e5e0', '#5a3a24')
  box(cx - 0.3, cy + 0.02, 0.3, 0.22, 2, '#4a74b8', 13)
  g.restore()
}

function ds_floorLamp(item, t, fx) {
  const { wx: x, wy: y, w, d } = item, cx = x + w / 2, cy = y + d / 2
  const [ax, ay] = iso(cx, cy, 0)
  g.fillStyle = '#0000004a'; g.beginPath(); g.ellipse(ax, ay, 9, 4.5, 0, 0, 7); g.fill()
  ds_fxBegin(fx, ax, ay)
  ds_cyl(cx, cy, 6, 0, 2, ds_C.metal)
  const [bx, by] = iso(cx, cy, 2), [tx, ty] = iso(cx, cy, 58)
  g.strokeStyle = ds_C.metal; g.lineWidth = 2.6; g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty); g.stroke()
  ds_glow(tx, ty + 4, 70, '#ffcf8a', 0.55)
  g.beginPath(); g.moveTo(tx - 6, ty - 9); g.lineTo(tx + 6, ty - 9); g.lineTo(tx + 9.5, ty + 5); g.quadraticCurveTo(tx, ty + 9, tx - 9.5, ty + 5); g.closePath()
  g.fillStyle = ds_lin(tx, ty - 9, tx, ty + 6, '#f6e2b8', '#e8c98e'); g.fill(); g.strokeStyle = '#00000055'; g.lineWidth = 1; g.stroke()
  g.beginPath(); g.ellipse(tx, ty + 5.5, 9, 2.6, 0, 0, Math.PI * 2); g.fillStyle = '#fff3cf'; g.fill()
  g.restore()
}

function ds_whiteboard(item, t, fx) {
  const { wx: x, wy: y, w, d, rot } = item
  ds_shadow(x, y, w, d, 0.6)
  const [ax, ay] = iso(x + w / 2, y + d / 2, 0)
  ds_fxBegin(fx, ax, ay)
  const len = rot ? d : w
  for (const k of [0.1, len - 0.16]) rot ? box(x + w / 2 - 0.03, y + k, 0.06, 0.06, 22, ds_C.metal) : box(x + k, y + d / 2 - 0.03, 0.06, 0.06, 22, ds_C.metal)
  rot ? box(x + w / 2 - 0.05, y, 0.1, d, 34, '#9aa0ad', 20) : box(x, y + d / 2 - 0.05, w, 0.1, 34, '#9aa0ad', 20)
  g.save()
  rot ? ds_plane(1, x + w / 2 + 0.05, y + d, 52) : ds_plane(0, x, y + d / 2 + 0.05, 52)
  const L = len * 32
  g.fillStyle = '#e9ecf2'; g.fillRect(2, 0, L - 4, 30)
  g.lineCap = 'round'; g.lineWidth = 1.4
  g.strokeStyle = '#3d7bff'; g.beginPath(); g.moveTo(6, 22); g.lineTo(14, 14); g.lineTo(20, 18); g.lineTo(30, 6); g.stroke()
  g.strokeStyle = '#d9534f'; g.beginPath(); g.arc(L * 0.62, 12, 6, 0, Math.PI * 2); g.stroke()
  g.fillStyle = '#f2c84b'; g.fillRect(L - 16, 4, 9, 9); g.fillStyle = '#9bcf53'; g.fillRect(L - 14, 16, 9, 9)
  g.restore()
  g.restore()
}

function ds_rug(item, t, fx) {
  const { wx: x, wy: y, w, d } = item
  const r = (i) => [iso(x + i, y + i), iso(x + w - i, y + i), iso(x + w - i, y + d - i), iso(x + i, y + d - i)]
  ds_quad(r(-0.04), '#00000033'); ds_quad(r(0), '#4b4250'); ds_quad(r(0.14), '#5a4f5c'); ds_quad(r(0.2), '#4b4250')
  g.strokeStyle = '#ffffff0a'; g.lineWidth = 1; g.beginPath()
  for (let j = 0.4; j < d - 0.3; j += 0.3) { g.moveTo(...iso(x + 0.3, y + j)); g.lineTo(...iso(x + w - 0.3, y + j)) }
  g.stroke()
}

function ds_pendant(item) { // ceiling canopy only; Animation draws the swinging cord + shade + light pool
  const [px, py] = iso(item.wx + item.w / 2, item.wy + item.d / 2, item.def?.z ?? 84)
  g.fillStyle = ds_C.metal; g.beginPath(); g.ellipse(px, py, 4, 2, 0, 0, Math.PI * 2); g.fill()
}

// ---------- wall items (plane transform: u along the wall, v down; 32 u per tile) ----------
function ds_wallBegin(item, z, fx) {
  const len = (item.rot ? item.d : item.w) * 32
  g.save()
  const b = fx?.bounce ?? 0, tl = fx?.tilt ?? 0
  item.rot ? ds_plane(1, item.wx, item.wy + item.d, z + b) : ds_plane(0, item.wx, item.wy, z + b)
  if (tl) { g.translate(len / 2, 0); g.rotate(tl); g.translate(-len / 2, 0) }
  return len
}
const ds_skyCache = new Map()
function ds_window(item, t, fx) {
  const len = ds_wallBegin(item, 60, fx), H = 36
  const hr = new Date().getHours(), night = office?.config?.theme?.light === 'night' || (office?.config?.theme?.light !== 'day' && (hr < 6 || hr >= 18))
  let sky = ds_skyCache.get(night + ':' + len)
  if (!sky) { sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, night ? '#1b2550' : '#7cc3f2'); sky.addColorStop(1, night ? '#3b3f7a' : '#d8f0ff'); ds_skyCache.set(night + ':' + len, sky) }
  g.fillStyle = '#f1ede4'; g.beginPath(); g.roundRect(-2, -2, len + 4, H + 4, 2); g.fill(); g.strokeStyle = '#2d243355'; g.lineWidth = 1; g.stroke()
  g.fillStyle = sky; g.fillRect(1, 1, len - 2, H - 2)
  if (night) { g.fillStyle = '#fff'; for (let i = 0; i < 5; i++) g.fillRect((i * 13.7 + 5) % (len - 4) + 2, (i * 7.3) % 18 + 3, 1, 1); g.fillStyle = '#fff6c8'; g.beginPath(); g.arc(len * 0.75, 9, 4, 0, 7); g.fill() }
  else { g.save(); g.beginPath(); g.rect(1, 1, len - 2, H - 2); g.clip(); g.fillStyle = '#ffffffcc'; const cx = (t / 400) % (len + 20) - 10; g.beginPath(); g.ellipse(cx, 10, 7, 3, 0, 0, 7); g.ellipse(cx + 6, 8, 5, 3, 0, 0, 7); g.fill(); g.restore() }
  g.fillStyle = '#ffffff30'; g.beginPath(); g.moveTo(4, H - 2); g.lineTo(14, 1); g.lineTo(20, 1); g.lineTo(10, H - 2); g.fill()
  // frame bars; open pane swings with fx.open
  g.fillStyle = '#f1ede4'; g.fillRect(len / 2 - 1.2, 0, 2.4, H); g.fillRect(0, H / 2 - 1, len, 2)
  const op = fx?.open ?? 0
  if (op > 0.02) { g.fillStyle = '#d8f0ff66'; g.strokeStyle = '#f1ede4'; g.lineWidth = 2; g.beginPath(); g.moveTo(len / 2, 0); g.lineTo(len / 2 + (len / 2) * (1 - op * 0.6), op * 4); g.lineTo(len / 2 + (len / 2) * (1 - op * 0.6), H + op * 4); g.lineTo(len / 2, H); g.closePath(); g.fill(); g.stroke() }
  g.fillStyle = '#e6dfd1'; g.fillRect(-4, H + 1, len + 8, 3)
  g.restore()
}
function ds_clock(item, t, fx) {
  const len = ds_wallBegin(item, 62, fx), r = Math.min(len, 22) / 2, cx = len / 2, cy = r + 1
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = '#fbfaf5'; g.fill(); g.strokeStyle = '#2d2433'; g.lineWidth = 2; g.stroke()
  g.fillStyle = '#2d2433'; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.fillRect(cx + Math.sin(a) * (r - 2.6) - 0.6, cy - Math.cos(a) * (r - 2.6) - 0.6, 1.2, 1.2) }
  let c = fx?.clock
  if (!c) { const n = new Date(); c = { h: n.getHours(), m: n.getMinutes(), s: n.getSeconds() } }
  const hand = (a, l, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(a) * l, cy - Math.cos(a) * l); g.stroke() }
  hand(((c.h % 12) + c.m / 60) * Math.PI / 6, r * 0.5, 2, '#2d2433')
  hand((c.m + (c.s ?? 0) / 60) * Math.PI / 30, r * 0.75, 1.5, '#2d2433')
  if (c.s !== undefined) hand(c.s * Math.PI / 30, r * 0.82, 0.8, '#e5484d')
  g.fillStyle = '#e5484d'; g.beginPath(); g.arc(cx, cy, 1.4, 0, 7); g.fill()
  g.restore()
}
function ds_art(item, t, fx, img) {
  const len = ds_wallBegin(item, 58, fx), H = 28
  g.fillStyle = '#00000022'; g.fillRect(2, 2, len, H)
  g.fillStyle = '#7a5a3c'; g.fillRect(-2, -2, len + 4, H + 4)
  if (img?.complete && img.naturalWidth) {
    const s = Math.max(len / img.naturalWidth, H / img.naturalHeight), iw = img.naturalWidth * s, ih = img.naturalHeight * s
    g.save(); g.beginPath(); g.rect(0, 0, len, H); g.clip(); g.drawImage(img, (len - iw) / 2, (H - ih) / 2, iw, ih); g.restore()
  } else {
    g.fillStyle = '#ffe2b8'; g.fillRect(0, 0, len, H)
    g.fillStyle = '#ef6f5e'; g.beginPath(); g.arc(len * 0.72, 9, 4.5, 0, 7); g.fill()
    g.fillStyle = '#5aa954'; g.beginPath(); g.moveTo(0, H); g.lineTo(len * 0.3, 10); g.lineTo(len * 0.55, H); g.fill()
    g.fillStyle = '#3f8f6b'; g.beginPath(); g.moveTo(len * 0.35, H); g.lineTo(len * 0.65, 14); g.lineTo(len, H); g.fill()
  }
  g.strokeStyle = '#ffffff40'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, len - 1, H - 1)
  g.restore()
}
function ds_logo(item, t, fx, img) {
  const len = ds_wallBegin(item, 62, fx), H = 30
  g.fillStyle = '#00000022'; g.beginPath(); g.roundRect(2, 2, len, H, 6); g.fill()
  g.fillStyle = '#fbfaf5'; g.beginPath(); g.roundRect(0, 0, len, H, 6); g.fill(); g.strokeStyle = '#2d243366'; g.lineWidth = 1; g.stroke()
  if (img?.complete && img.naturalWidth) {
    const s = Math.min((len - 6) / img.naturalWidth, (H - 6) / img.naturalHeight), iw = img.naturalWidth * s, ih = img.naturalHeight * s
    g.drawImage(img, (len - iw) / 2, (H - ih) / 2, iw, ih)
  } else {
    const name = String(office?.config?.name ?? 'Office').trim() || 'Office'
    const wide = len >= 70, cx = wide ? 14 : len / 2
    g.fillStyle = colorOf(name); g.beginPath(); g.arc(cx, H / 2, 10, 0, 7); g.fill()
    g.fillStyle = '#fff'; g.font = '700 12px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name[0].toUpperCase(), cx, H / 2 + 0.5)
    if (wide) {
      g.fillStyle = '#2d2433'; g.font = '600 8.5px system-ui'; g.textAlign = 'left'
      let s = name; while (s.length > 1 && g.measureText(s).width > len - 30) s = s.slice(0, -1)
      g.fillText(s, 26, H / 2 + 0.5)
    }
  }
  g.restore()
}

const ds_cityCache = new Map()
/** Night city behind glass: gradient sky, building silhouettes, warm lit windows (baked per size). */
function ds_cityFace(len, H, seed) {
  const key = len + '|' + H + '|' + seed
  let c = ds_cityCache.get(key)
  if (c) return c
  c = document.createElement('canvas'); c.width = Math.ceil(len * 2); c.height = Math.ceil(H * 2)
  const q = c.getContext('2d'); q.scale(2, 2)
  const sky = q.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0e1236'); sky.addColorStop(0.6, '#2a2763'); sky.addColorStop(1, '#4a3a7a')
  q.fillStyle = sky; q.fillRect(0, 0, len, H)
  q.fillStyle = '#ffffff'; for (let i = 0; i < 12; i++) q.fillRect(((seed * (i + 3)) % 997) / 997 * len, ((seed >>> i) % 13), 0.7, 0.7)
  let r = seed
  const rnd = () => ((r = (r * 1103515245 + 12345) >>> 0) % 1000) / 1000
  for (const layer of [0, 1]) {
    let bx = -2
    while (bx < len) {
      const bw = 5 + rnd() * 9, bh = H * (layer ? 0.3 + rnd() * 0.45 : 0.45 + rnd() * 0.45)
      q.fillStyle = layer ? '#0b0d22' : '#171a3e'; q.fillRect(bx, H - bh, bw, bh)
      for (let wy = H - bh + 2; wy < H - 2; wy += 3) for (let wx = bx + 1.5; wx < bx + bw - 1.5; wx += 2.5)
        if (rnd() < (layer ? 0.32 : 0.18)) { q.fillStyle = rnd() < 0.8 ? '#ffcf8a' : '#8fc7ff'; q.globalAlpha = layer ? 0.9 : 0.55; q.fillRect(wx, wy, 1, 1.2); q.globalAlpha = 1 }
      bx += bw + (layer ? 1 : 3)
    }
  }
  if (ds_cityCache.size > 32) ds_cityCache.clear()
  ds_cityCache.set(key, c)
  return c
}
function ds_cityWindow(item, t, fx) {
  const H = item.def?.h ?? 44, z0 = item.def?.z0 ?? 18
  const len = ds_wallBegin(item, z0 + H, fx)
  g.fillStyle = ds_C.frame; g.fillRect(-3, -3, len + 6, H + 6)
  g.drawImage(ds_cityFace(len, H, ds_hash(item.id) % 1000 + 7), 0, 0, len, H)
  g.fillStyle = '#ffffff10'; g.beginPath(); g.moveTo(len * 0.1, H); g.lineTo(len * 0.3, 0); g.lineTo(len * 0.38, 0); g.lineTo(len * 0.18, H); g.fill()
  g.fillStyle = ds_C.frame; for (let u = 32; u < len - 4; u += 32) g.fillRect(u - 1.5, 0, 3, H)
  g.fillRect(0, H * 0.62, len, 2)
  g.fillStyle = '#ffffff22'; g.fillRect(-3, -3, len + 6, 1)
  g.restore()
}
function ds_pinboard(item, t, fx) {
  const len = ds_wallBegin(item, 56, fx), H = 26
  g.fillStyle = '#00000044'; g.fillRect(2, 2, len, H)
  g.fillStyle = ds_C.frame; g.fillRect(-2, -2, len + 4, H + 4)
  g.fillStyle = '#a8794e'; g.fillRect(0, 0, len, H)
  const seed = ds_hash(item.id), cols = ['#f2e9c9', '#f6c453', '#9fd3c7', '#f3a6a0', '#ffffff']
  for (let i = 0; i < 7; i++) {
    const nx = 3 + ((seed >>> i) % Math.max(1, Math.floor(len - 12))), ny = 2 + ((seed >>> (i + 3)) % 14)
    g.save(); g.translate(nx + 4, ny + 4); g.rotate((((seed >>> (i * 2)) & 7) - 3.5) * 0.04)
    g.fillStyle = cols[i % cols.length]; g.fillRect(-4, -4, i % 3 ? 8 : 10, i % 3 ? 8 : 7)
    g.fillStyle = '#9aa3b5'; g.fillRect(-2.5, -1, 5, 0.6); g.fillRect(-2.5, 1, 4, 0.6)
    g.fillStyle = ['#d9534f', '#3d7bff', '#3ddc84'][i % 3]; g.beginPath(); g.arc(0, -3.2, 1, 0, 7); g.fill()
    g.restore()
  }
  g.restore()
}

const ds_DRAW = { desk: ds_desk, meeting: ds_meeting, plant: ds_plant, coffee: ds_coffee, shelf: (i, t, f) => ds_bookshelf(i, t, f, 40, 2),
  bookshelf: (i, t, f) => ds_bookshelf(i, t, f, 74, 4),
  sofa: ds_sofa, coffeeTable: ds_coffeeTable, whiteboard: ds_whiteboard, lamp: ds_floorLamp, floorLamp: ds_floorLamp,
  planter: ds_planter, partition: ds_partition, glass: ds_glass, rug: ds_rug, pendant: ds_pendant,
  window: ds_window, cityWindow: ds_cityWindow, clock: ds_clock, art: ds_art, logo: ds_logo, pinboard: ds_pinboard }

function drawFurniture(item, t, fx, img) {
  g.lineCap = 'round'; g.lineJoin = 'round'
  const f = ds_DRAW[item.type]
  if (f) return f(item, t, fx, img)
  box(item.wx, item.wy, item.w, item.d, 20, '#5a5d68')
}
