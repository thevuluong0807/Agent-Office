// Chủ sở hữu: Feature-Agent. getLayout, defaultLayout, invalidateLayout (+ ft_materialize, ft_freeSpot).
// File cũ (không có rooms/furniture) → layout ảo, KHÔNG ghi ra file cho tới lần sửa bố cục đầu tiên.

let ft_layout = null, ft_layoutVer = 0
function invalidateLayout() { ft_layout = null }

const ft_SP = 4 // desk grid step (tiles)
const ft_MEET_SEATS = [[-0.5, 0.2], [2.5, 1.0], [-0.5, 1.0], [2.5, 0.2], [0.5, 2.0], [1.5, 2.0], [0.5, -0.7], [1.5, -0.7]]
// Fallback sizes for catalog types Design may not have yet (PLAN 4.3 + 9.4).
const ft_FALLBACK = {
  window: { w: 1.5, d: 0.1, layer: 'wall' }, clock: { w: 0.7, d: 0.1, layer: 'wall' }, art: { w: 1.2, d: 0.1, layer: 'wall' }, logo: { w: 1.4, d: 0.1, layer: 'wall' },
  cityWindow: { w: 3, d: 0.1, layer: 'wall' }, pinboard: { w: 1.5, d: 0.1, layer: 'wall' }, pendant: { w: 0.6, d: 0.6, layer: 'wall' },
  glass: { w: 1, d: 0.1 }, coffeeTable: { w: 1, d: 1 }, bookshelf: { w: 2, d: 0.6 }, floorLamp: { w: 0.5, d: 0.5 },
  planter: { w: 2, d: 0.6 }, partition: { w: 2, d: 0.15 }, rug: { w: 3, d: 2, layer: 'flat' }, sign: { vi: 'Biển tên', w: 0.8, d: 0.2 },
  hangingSign: { w: 1.6, d: 0.1, layer: 'wall', hang: true }, doorSign: { w: 0.7, d: 0.05, layer: 'wall', hang: true, walk: true }, downlight: { w: 0.4, d: 0.4, layer: 'wall', hang: true }, trackLight: { w: 2, d: 0.2, layer: 'wall', hang: true },
  // PLAN 10.18 (fallback sizes until Design's catalog has them)
  tv: { w: 1.8, d: 0.4 }, billiards: { w: 2.6, d: 1.5 }, cueRack: { w: 1, d: 0.1, layer: 'wall' }, pantryCounter: { w: 3, d: 0.65 },
  fridge: { w: 0.9, d: 0.75 }, microwave: { w: 0.5, d: 0.4 }, waterDispenser: { w: 0.4, d: 0.4 }, cabinet: { w: 1, d: 0.45 },
  diningTable: { w: 2, d: 0.9 }, table: { w: 1, d: 1 }, monstera: { w: 1, d: 1 }, fiddleLeaf: { w: 0.8, d: 0.8 }, snakePlant: { w: 0.5, d: 0.5 },
  hangingPlant: { w: 0.5, d: 0.5, layer: 'wall', hang: true, walk: true }, planterBox: { w: 2, d: 0.5 },
  ringChandelier: { w: 1.2, d: 1.2, layer: 'wall', hang: true, walk: true }, hoopChair: { w: 1, d: 1 }, barTable: { w: 0.7, d: 0.7 },
  beanbag: { w: 0.9, d: 0.9 }, standingDesk: { w: 1.4, d: 0.7 }, glassBoard: { w: 1.8, d: 0.2 }, mossWall: { w: 2, d: 0.25 }, bench: { w: 1.6, d: 0.45 },
  foosball: { w: 1.3, d: 0.75 }, arcade: { w: 0.8, d: 0.75 }, barCounter: { w: 2.4, d: 0.7 }, barStool: { w: 0.45, d: 0.45 }, espresso: { w: 0.6, d: 0.5 }, phoneBooth: { w: 1.1, d: 1.1 },
}
/** Catalog entry; unknown types (Design not done yet) get a fallback with the right size/layer. */
function ft_def(type) {
  const f = typeof FURNITURE === 'object' ? FURNITURE[type] : null
  return f ?? { vi: type, w: 1, d: 1, layer: 'floor', ...ft_FALLBACK[type] }
}
/** Hangs on a back/left wall (snapped to it). Pendant lamps are 'wall' layer (static) but hang anywhere. */
const ft_onWall = (def, type) => def.layer === 'wall' && type !== 'pendant' && !def.hang
/** Room size that fits n desks in the default 3-column grid plus the meeting area. */
function ft_roomSize(n) {
  const cols = Math.max(1, Math.min(3, n)), rows = Math.max(1, Math.ceil(n / 3))
  return { w: cols * ft_SP + 1, d: rows * ft_SP + 5, cols, rows }
}

/** Virtual room + furniture for a config that has none (coords relative to the room).
 *  PLAN 9.1: glass meeting room back-left, bookshelves + coffee + lounge + city window on the back wall,
 *  paired desks with low partitions in the middle, plants in the corners, planters along the front glass. */
/** Project key of an agent: Orca worktree id (worker's wsId), else workspace name. */
const ft_wsOf = (a) => a?.wsId ?? a?.workspace ?? '—'

/** CLI tab of an agent/subagent: tabId = part of the paneKey before ':' ('t1:l1' and 't1:l2#sub' → 't1'). */
const ft_tabOf = (id) => String(id ?? '').split(':')[0]
/** Live subagents of a member (bounded), in a stable order — they get their own desks (PLAN 10.8). */
function ft_subsOf(id) { return (office?.live?.agents ?? []).filter((x) => x.parent === id).slice(0, 8) }

function defaultLayout(list) {
  // PLAN 10.7 B + 9.7 density: ONE shared floor hugging its content. Back band = open space for everyone (glass
  // meeting room, shelves, coffee, lounge under the city window), filled to the floor width. Below it, one work zone
  // per project (wsId): tinted rug, name sign, plant + floor lamp + low planter, clusters of ≤ 4 face-to-face desks.
  // Each boss is followed by its live subagents so they sit at the next desks (PLAN 10.8). Aisles 1,5 tiles.
  const groups = new Map()
  for (const a of list) {
    const k = ft_wsOf(a)
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k).push(a)
  }
  // Inside a project, seat CLI tabs together (user request): each tab's panes, each followed by its subagents,
  // start a fresh cluster when they'd otherwise be split across two (padding = empty desks); > 4 spill on.
  for (const [k, ms] of groups) {
    const tabs = new Map()
    for (const a of ms) { const t = ft_tabOf(a.id); if (!tabs.has(t)) tabs.set(t, []); tabs.get(t).push(a, ...ft_subsOf(a.id)) }
    const seq = []
    for (const g of [...tabs.values()].sort((p, q) => q.length - p.length)) {
      const free = (4 - seq.length % 4) % 4
      if (g.length <= 4 && free && g.length > free) for (let i = 0; i < free; i++) seq.push(null)
      seq.push(...g)
    }
    groups.set(k, seq)
  }
  const AISLE = 2.5 // PLAN 10.17: aisles between zones ≥ 2,5 tiles
  const zones = [...groups.entries()].sort((p, q) => q[1].length - p[1].length).map(([key, ms]) => {
    const sizes = []
    for (let left = ms.length; left > 0; left -= 4) sizes.push(Math.min(4, left))
    return { key, ms, sizes }
  })
  if (!zones.length) zones.push({ key: '', ms: [], sizes: [4] })
  // PLAN 10.10: amenity zones between project zones (creative, green, games, café bar, phone booths), cycling
  const KINDS = ['fun', 'green', 'creative', 'cafe', 'booth'], nFunc = Math.max(1, zones.length - 1) // games first: billiards + TV show up even with 2 projects (10.18)
  for (let i = nFunc - 1; i >= 0; i--) zones.splice(Math.min(i + 1, zones.length), 0, { func: KINDS[i % KINDS.length], ms: [], sizes: [] })
  // 1 meeting room per 3 project zones (the glass one in the open space counts): extra ones after every 3rd project
  const nProj = zones.filter((z) => !z.func).length
  for (let k = Math.ceil(nProj / 3) - 1; k >= 1; k--) { const at = zones.findIndex((z, i) => !z.func && zones.slice(0, i + 1).filter((q) => !q.func).length === k * 3); zones.splice(at + 1, 0, { func: 'meet', ms: [], sizes: [] }) }
  const dims = (z, cols) => z.func === 'meet' ? ft_MEET_BOX : z.func ? { w: 4.4, d: 4 }
    : { w: cols * 4 + (cols - 1) * 1.5 + 1.6, d: 5.3 + (Math.ceil(z.sizes.length / cols) - 1) * 5 }
  const Y0 = 5.2 // open-space band 0..4 + aisle
  // The iso view's size grows with floor W + D, so pick each zone's shape (1 or 2 cluster columns) and how zones are
  // stacked into columns (left to right, each column a vertical stack) to minimise W + D: a squarish, gap-free floor
  // = biggest characters. ponytail: brute force over ≤ 6 projects (2^(n-1) splits × 2^n shapes).
  const pack = (colsOf, cuts) => {
    let x = 1.8, W = 0, D = 0, colW = 0, y = Y0 // 1,5-tile aisle along the left wall: the room door opens onto it
    const pos = zones.map((z, i) => {
      if (i > 0 && cuts >> (i - 1) & 1) { x += colW + AISLE; colW = 0; y = Y0 }
      const { w, d } = dims(z, colsOf[i]), p = { x, y, w, d, cols: colsOf[i] }
      y += d + AISLE; colW = Math.max(colW, w); W = Math.max(W, x + w); D = Math.max(D, p.y + d)
      return p
    })
    for (const p of pos) { const col = pos.filter((q) => q.x === p.x); p.w = Math.max(...col.map((q) => q.w)) } // align a column
    const fw = Math.max(15.5, W + 0.8), fd = D + 0.6
    return { pos, fw, fd, score: fw + fd + Math.max(0, fw / fd - 2.2, fd / fw - 1.2) * 6 }
  }
  let best = null
  const multi = zones.map((z, i) => (z.sizes.length > 1 ? i : -1)).filter((i) => i >= 0).slice(0, 6)
  const cutsMax = 1 << Math.min(Math.max(0, zones.length - 1), 10)
  for (let mask = 0; mask < 1 << multi.length; mask++) {
    const colsOf = zones.map(() => 1)
    multi.forEach((zi, b) => { if (mask >> b & 1) colsOf[zi] = 2 })
    const tryCuts = (cuts) => { const r = pack(colsOf, cuts); if (!best || r.score < best.score) best = r }
    if (zones.length <= 11) for (let cuts = 0; cuts < cutsMax; cuts++) tryCuts(cuts)
    else { // many zones: 2^(n-1) splits is too many → C columns of about equal height, C = 1..n
      const hs = zones.map((z, i) => dims(z, colsOf[i]).d + AISLE), tot = hs.reduce((a, b) => a + b, 0)
      for (let C = 1; C <= zones.length; C++) { let cuts = 0, h = 0; hs.forEach((v, i) => { if (i && h + v / 2 > tot / C) { cuts |= 1 << (i - 1); h = 0 } h += v }); tryCuts(cuts) }
    }
  }
  zones.forEach((z, i) => Object.assign(z, best.pos[i]))
  const w = Math.max(19.5, best.fw), d = best.fd // the open-space band (meeting room + pantry + lounge) needs ~19,5 tiles
  const room = { id: 'main', name: office?.config?.name ?? '', x: 0, y: 0, w, d, members: list.map((a) => a.id) }
  const F = [], put = (type, x, y, extra) => F.push({ id: type[0] + F.length, type, room: 'main', x, y, rot: 0, ...extra })
  // open space — meeting room behind glass (x 0..5, y 0..4), glass door on its front; wall TV + ring chandelier
  for (let i = 0; i < 5; i++) put('glass', i, 3.95, i === 3 ? { door: true } : null)
  for (let j = 0; j < 4; j++) put('glass', 4.95, j, { rot: 1 })
  put('meeting', 1.5, 1.4); put('tv', 1.6, 0, { mount: 'wall' }); put('pinboard', 0, 0.6, { rot: 1 }); put('ringChandelier', 1.9, 1.45)
  put('snakePlant', 0.2, 3.2); put('clock', 0, 4.4, { rot: 1 }); put('downlight', 3.6, 2.6)
  // pantry (PLAN 10.18): counter with sink, fridge, tall cabinet, water, dining table in front
  put('monstera', 5.15, 0.15); put('coffee', 6.3, 0.2); put('pantryCounter', 7.4, 0.1); put('microwave', 8.9, 0.2); put('cabinet', 7.5, 0.05, { kind: 'wall' }); put('fridge', 10.5, 0.1); put('cabinet', 11.5, 0.1, { kind: 'tall' })
  put('waterDispenser', 12.6, 0.2); put('diningTable', 7.9, 1.6); put('hangingPlant', 8.8, 0.9)
  // right end: lounge under the city window, ring chandelier, hoop chair; shelves/planters fill what's left
  const lx = w - 4.6
  put('rug', lx - 0.2, 0.6); put('sofa', lx, 0.25); put('coffeeTable', lx + 0.5, 1.55); put('floorLamp', w - 0.75, 1.5)
  put('ringChandelier', lx + 0.4, 0.95); put('hoopChair', lx - 1.3, 1.6)
  put('cityWindow', w - 3.6, 0); put('fiddleLeaf', w - 0.95, 0.15)
  for (let sx = 13.3; sx + 2 <= lx - 1.5; sx += 2.3) put(((sx - 13.3) / 2.3) % 2 === 1 ? 'planterBox' : 'bookshelf', sx, 0.1)
  // project zones
  const FUNC = { // relative item layouts inside a 4,4 × 4 amenity zone; muted rug tints (premium, not loud)
    creative: ['#5b5470', [['glassBoard', 0.4, 0.25], ['standingDesk', 2.7, 0.5], ['beanbag', 0.5, 1.7], ['beanbag', 1.7, 2.3], ['neonStrip', 1.2, 0.05]]],
    green: ['#3f5a46', [['mossWall', 0.4, 0.2], ['plant', 3.1, 0.25], ['bench', 1, 1.6], ['planter', 0.4, 3.1], ['plant', 3.1, 2.8]]],
    fun: ['#4e4a5c', [['billiards', 0.9, 0.5], ['arcade', 3.6, 0.2], ['tv', 1.3, 3.5], ['hoopChair', 3.4, 2.4], ['beanbag', 0.2, 2.6]]],
    cafe: ['#5c4b3e', [['barCounter', 0.6, 0.5], ['espresso', 3.3, 0.4], ['barStool', 0.8, 1.5], ['barStool', 1.7, 1.5], ['barStool', 2.6, 1.5],
      ['barTable', 1.0, 2.7], ['barStool', 0.3, 2.85], ['barStool', 1.9, 2.85], ['monstera', 3.2, 2.8]]],
    booth: ['#3e4652', [['phoneBooth', 0.5, 0.4], ['phoneBooth', 2.6, 0.4], ['plant', 1.7, 2.6], ['bench', 1.4, 2.9]]],
  }
  zones.forEach((z) => {
    if (z.func === 'meet') return ft_meetBox(put, z)
    if (z.func) {
      const [tint, list] = FUNC[z.func]
      put('rug', z.x, z.y, { w: z.w, d: z.d, tint })
      for (const [type, dx, dy] of list) put(type, z.x + dx, z.y + dy)
      put('downlight', z.x + z.w / 2 - 0.2, z.y + z.d / 2 - 0.2)
      return
    }
    const tint = z.key ? colorOf(z.key) : null, title = z.ms.find((a) => a && !a.parent)?.workspace ?? ''
    // PLAN 10.11: no rug/border — the zone is enclosed by black-framed glass with one door onto the shared aisle
    // (top edge), and a doorSign beside the door on the aisle side
    ft_glassBox(put, z, title, tint)
    if (z.w >= 5) put('planter', z.x + z.w / 2 - 1, z.y + z.d - 0.6)
    let m = 0
    z.sizes.forEach((size, i) => {
      const cx = z.x + 0.8 + (i % z.cols) * 5.5, cy = z.y + 1.5 + Math.floor(i / z.cols) * 5 // back chairs at cy − 0,35
      put('trackLight', cx + 1, cy + 0.4) // over the back row; the hanging sign is over the partition
      const desk = (dx, back) => { const a = z.ms[m++]; put('desk', cx + dx, back ? cy : cy + 1.15, { facing: back ? -1 : 1, ...(a && { agent: a.id }) }) }
      if (size === 1) return desk(1, false)
      for (let p = 0; p * 2 < size; p++) {
        const dx = size === 2 ? 1 : p * 2
        desk(dx, true); put('partition', cx + dx, cy + 0.95)
        if (p * 2 + 1 < size) desk(dx, false)
      }
    })
  })
  return { rooms: [room], furniture: F }
}

/** Black-framed glass enclosure around zone box z {x,y,w,d} (room coords): door on the top edge (shared aisle),
 *  doorSign beside it, plant + floor lamp in the corners. `put(type, x, y, extra)`. */
function ft_glassBox(put, z, title, tint) {
  const x0 = z.x - 0.3, y0 = z.y - 0.25, x1 = z.x + z.w + 0.3, y1 = z.y + z.d
  const edge = (len, at) => { const n = Math.max(1, Math.round(len)); for (let i = 0; i < n; i++) at(i * len / n, len / n) }
  const doorAt = Math.min(1, Math.max(0, Math.round(x1 - x0) - 2))
  edge(x1 - x0, (o, k) => put('glass', x0 + o, y0, Math.round(o / k) === doorAt ? { door: true } : null))
  edge(x1 - x0, (o) => put('glass', x0 + o, y1 - 0.05))
  edge(y1 - y0, (o) => put('glass', x0, y0 + o, { rot: 1 }))
  edge(y1 - y0, (o) => put('glass', x1 - 0.05, y0 + o, { rot: 1 }))
  if (title) put('doorSign', x0 + (doorAt + 1) * (x1 - x0) / Math.max(1, Math.round(x1 - x0)) + 0.05, y0 - 0.06, { text: title, tint })
  put('plant', z.x + z.w - 0.95, z.y); put('floorLamp', z.x + 0.05, z.y + z.d - 0.55)
  return { x0, y0, x1, y1 }
}
const ft_MEET_BOX = { w: 4.4, d: 4.2 } // meeting table 2 × 1,3 + 8 chairs (ft_MEET_SEATS) with walking room
/** Extra glass meeting room in zone box z: table centred, chairs come from ft_MEET_SEATS. */
function ft_meetBox(put, z) {
  const b = ft_glassBox(put, z, 'Phòng họp', '#7d8aa6')
  put('meeting', z.x + (z.w - 2) / 2, z.y + 1.4); put('ringChandelier', z.x + z.w / 2 - 0.3, z.y + 1.45); put('downlight', z.x + 0.6, z.y + 0.6)
  return b
}

/** PLAN 10.12: direction of a desk = side of the desk the chair is on (sitter looks at the screens across it).
 *  0: chair +y (rot 0, facing 1) · 1: chair −x (rot 1, facing 1) · 2: chair −y (rot 0, facing −1) · 3: chair +x (rot 1, facing −1). */
function deskDir(item) {
  const rot = (item.rot ?? 0) % 2, fwd = (item.facing ?? 1) >= 0
  return rot ? (fwd ? 1 : 3) : (fwd ? 0 : 2)
}
/** rot/facing pair for a direction 0..3 (inverse of deskDir). */
const ft_dirToRF = (dir) => ({ rot: dir % 2, facing: dir < 2 ? 1 : -1 })
/** Shared desk-top geometry (tiles / 3D units) — one source for layout anchors, Design's desk model and Animation's
 *  reach: keyboard centre `keyDepth` from the chair-side edge, mouse `mouseSide` to the sitter's right, desk top `top`. */
const DESK_ANCHOR = { keyDepth: 0.18, mouseSide: 0.36, top: 0.78, cupSide: 0.2, cupDepth: 0.2, screenBack: 0.25, screenZ: 1.05 }
/** Anchor points of a desk in tile coords (+ height z in 3D units): the sitter's facing/right vectors, chair-edge
 *  centre, seat, keyboard, mouse, cup, screen. Works for all 4 directions (PLAN 10.12). */
function deskAnchors(item, gap = ft_3d ? 0.35 : 0.6) {
  const dir = deskDir(item), { wx, wy, w, d } = item
  const f = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }][dir] // chair → screen
  const r = { x: -f.y, y: f.x } // sitter's right hand
  const L = dir % 2 ? d : w, D = dir % 2 ? w : d // length along the edge, depth chair → screen
  const e = [{ x: wx + w / 2, y: wy + d }, { x: wx, y: wy + d / 2 }, { x: wx + w / 2, y: wy }, { x: wx + w, y: wy + d / 2 }][dir] // chair-side edge centre
  const at = (along, depth, z) => ({ x: e.x + r.x * along + f.x * depth, y: e.y + r.y * along + f.y * depth, z })
  const A = DESK_ANCHOR
  return { dir, facing: f, right: r, edge: e, length: L, depth: D, seat: at(0, -gap, 0), keyboard: at(0, A.keyDepth, A.top),
    mouse: at(A.mouseSide, A.keyDepth, A.top), cup: at(L / 2 - A.cupSide, A.cupDepth, A.top), screen: at(0, D - A.screenBack, A.screenZ) }
}

/** PLAN 10.13: how rooms join into one building. For every room side (back y=y, left x=x, front y=y+d, right x=x+w)
 *  returns segments { from, to, kind: 'outer'|'shared', with?: roomId } along the side, an opening (1,5 tiles, centred)
 *  on each shared segment ≥ 1,5 long and on sides a corridor enters, and corridors (2 tiles wide) linking rooms that
 *  share no wall with any other room to the nearest one. curtainSide = the outer side on the right of the screen. */
function ft_linkRooms(rooms, right = { x: 1, y: -1 }) {
  const E = 0.01, corridors = []
  const sides = (r) => ({ back: { fixed: r.y, a: r.x, b: r.x + r.w, axis: 'x' }, front: { fixed: r.y + r.d, a: r.x, b: r.x + r.w, axis: 'x' },
    left: { fixed: r.x, a: r.y, b: r.y + r.d, axis: 'y' }, right: { fixed: r.x + r.w, a: r.y, b: r.y + r.d, axis: 'y' } })
  const opposite = { back: 'front', front: 'back', left: 'right', right: 'left' }
  for (const r of rooms) r.walls = { back: [], front: [], left: [], right: [] }, r.openings = []
  for (const r of rooms) {
    const S = sides(r)
    for (const side of ['back', 'front', 'left', 'right']) {
      const me = S[side], cuts = []
      for (const o of rooms) {
        if (o === r) continue
        const them = sides(o)[opposite[side]]
        if (Math.abs(them.fixed - me.fixed) > E) continue
        const a = Math.max(me.a, them.a), b = Math.min(me.b, them.b)
        if (b - a > E) cuts.push({ from: a, to: b, kind: 'shared', with: o.id })
      }
      cuts.sort((p, q) => p.from - q.from)
      let at = me.a
      for (const c of cuts) { if (c.from > at + E) r.walls[side].push({ from: at, to: c.from, kind: 'outer' }); r.walls[side].push(c); at = c.to }
      if (me.b > at + E) r.walls[side].push({ from: at, to: me.b, kind: 'outer' })
      // one opening per shared segment, on the back/left walls (the only ones a room draws)
      if (side === 'back' || side === 'left') for (const c of cuts) if (c.to - c.from >= 1.5) {
        const m = (c.from + c.to) / 2
        r.openings.push({ side, from: m - 0.75, to: m + 0.75, with: c.with })
      }
    }
  }
  // corridors: rooms sharing no wall at all get a 2-tile corridor to the nearest room (L-shaped when needed)
  const linked = (r) => Object.values(r.walls).some((l) => l.some((s) => s.kind === 'shared'))
  for (const r of rooms) {
    if (rooms.length < 2 || linked(r)) continue
    const c = (q) => ({ x: q.x + q.w / 2, y: q.y + q.d / 2 }), rc = c(r)
    const o = rooms.filter((q) => q !== r).sort((p, q) => Math.hypot(c(p).x - rc.x, c(p).y - rc.y) - Math.hypot(c(q).x - rc.x, c(q).y - rc.y))[0]
    const oc = c(o), yo = [Math.max(r.y, o.y), Math.min(r.y + r.d, o.y + o.d)], xo = [Math.max(r.x, o.x), Math.min(r.x + r.w, o.x + o.w)]
    const L = r.x + r.w <= o.x ? [r, o] : o.x + o.w <= r.x ? [o, r] : null, T = r.y + r.d <= o.y ? [r, o] : o.y + o.d <= r.y ? [o, r] : null
    const CW = 3 // PLAN 10.17: corridors 3 tiles wide, 2-tile doorways
    if (L && yo[1] - yo[0] >= CW) { // side by side: horizontal corridor; enters the right room through its left wall
      const y = (yo[0] + yo[1]) / 2 - CW / 2
      corridors.push({ x: L[0].x + L[0].w, y, w: L[1].x - (L[0].x + L[0].w), d: CW })
      L[1].openings.push({ side: 'left', from: y + 0.5, to: y + CW - 0.5, corridor: true })
    } else if (T && xo[1] - xo[0] >= CW) { // stacked: vertical corridor; enters the lower room through its back wall
      const x = (xo[0] + xo[1]) / 2 - CW / 2
      corridors.push({ x, y: T[0].y + T[0].d, w: CW, d: T[1].y - (T[0].y + T[0].d) })
      T[1].openings.push({ side: 'back', from: x + 0.5, to: x + CW - 0.5, corridor: true })
    } else { // L-shaped: out of r's front, then across to o
      const x = rc.x - CW / 2, y0 = r.y + r.d, yEnd = oc.y - CW / 2
      corridors.push({ x, y: Math.min(y0, yEnd), w: CW, d: Math.abs(yEnd - y0) + CW })
      const xa = Math.min(x, oc.x), xb = Math.max(x + CW, oc.x)
      corridors.push({ x: xa, y: yEnd, w: xb - xa, d: CW })
    }
  }
  // the outer side that faces the right of the screen gets the full-height glass (Design)
  const out = { back: { x: 0, y: -1 }, left: { x: -1, y: 0 }, front: { x: 0, y: 1 }, right: { x: 1, y: 0 } }
  const best = Object.entries(out).sort((p, q) => (q[1].x * right.x + q[1].y * right.y) - (p[1].x * right.x + p[1].y * right.y))[0][0]
  for (const r of rooms) r.curtainSide = r.walls[best].some((s) => s.kind === 'outer') ? best : null
  return corridors
}

/** PLAN 10.17: everything people must not walk through, as thin rects (thickness 0,15): each room's back/left walls
 *  (shared or outer) and outer front/right edges, minus openings, room doors and corridor mouths; every glass pane
 *  that isn't a door; every wallSeg. Animation's A* rasterises these. */
function ft_blockers(rooms, items) {
  const T = 0.15, out = []
  const cut = (from, to, holes) => { // [from,to] minus holes → pieces
    let parts = [[from, to]]
    for (const h of holes) parts = parts.flatMap(([a, b]) => (h.to <= a || h.from >= b ? [[a, b]] : [[a, Math.max(a, h.from)], [Math.min(b, h.to), b]].filter(([x, y]) => y - x > 0.01)))
    return parts
  }
  for (const r of rooms) {
    const holes = { back: r.openings.filter((o) => o.side === 'back'), left: [...r.openings.filter((o) => o.side === 'left'), { from: r.door.y - 0.6, to: r.door.y + 0.6 }], front: [], right: [] }
    for (const side of ['back', 'left', 'front', 'right']) for (const seg of r.walls[side]) {
      if ((side === 'front' || side === 'right') && seg.kind === 'shared') continue // drawn as the neighbour's back/left wall
      for (const [a, b] of cut(seg.from, seg.to, holes[side])) {
        if (side === 'back') out.push({ x: a, y: r.y - T / 2, w: b - a, d: T, kind: 'wall' })
        else if (side === 'front') out.push({ x: a, y: r.y + r.d - T / 2, w: b - a, d: T, kind: 'rail' })
        else if (side === 'left') out.push({ x: r.x - T / 2, y: a, w: T, d: b - a, kind: 'wall' })
        else out.push({ x: r.x + r.w - T / 2, y: a, w: T, d: b - a, kind: 'rail' })
      }
    }
  }
  for (const it of items) if ((it.type === 'glass' && !it.door) || it.type === 'wallSeg') {
    const thinX = it.w < it.d
    out.push({ x: thinX ? it.wx + it.w / 2 - T / 2 : it.wx, y: thinX ? it.wy : it.wy + it.d / 2 - T / 2, w: thinX ? T : it.w, d: thinX ? it.d : T, kind: it.type })
  }
  return out
}

/** Rect overlap of two floor footprints {wx, wy, w, d}; pad grows `a`. */
function ft_overlap(a, b, pad = 0) {
  return a.wx - pad < b.wx + b.w && b.wx < a.wx + a.w + pad && a.wy - pad < b.wy + b.d && b.wy < a.wy + a.d + pad
}
const ft_solid = (it) => it.def.layer === 'floor' && !it.walk // walk items (on-counter microwave, wall cabinets) never collide

/** Free spot (absolute) for a w×d floor item in `room`: desk grid first, then a 0.5-tile scan. */
// ponytail: O(cells × items) scan, fine for ~50 items; spatial grid if rooms get huge.
function ft_freeSpot(room, items, w, d, isDesk, near, zone) {
  // what a new piece must keep clear of: solid furniture, rugs (amenity areas), every desk WITH its chair zone
  // (1,2 on the chair side), glass panes and wall pieces
  const others = items.filter((i) => i.room === room.id && (ft_solid(i) || i.type === 'rug' || (i.type === 'glass' && !i.door) || i.type === 'wallSeg')).map((i) => {
    if (i.type !== 'desk') return i
    const dir = deskDir(i), C = 1.2
    return { wx: i.wx - (dir === 1 ? C : 0), wy: i.wy - (dir === 2 ? C : 0), w: i.w + (dir % 2 ? C : 0), d: i.d + (dir % 2 ? 0 : C) }
  })
  const box = { w, d: isDesk ? d + 1.2 : d } // desk keeps room for its chair (+y)
  const free = (x, y, pad = 0.25) => {
    box.wx = room.x + x; box.wy = room.y + y
    return x >= 0 && y >= 0 && x + box.w <= room.w && y + box.d <= room.d && !others.some((o) => ft_overlap(box, o, pad))
  }
  if (zone) { // inside a project's glass zone only (closest to `near`); null = the zone is full
    let best = null, bd = Infinity
    for (let y = zone.y0 + 0.4; y + box.d <= zone.y1 - 0.3; y += 0.25) for (let x = zone.x0 + 0.4; x + w <= zone.x1 - 0.4; x += 0.25) {
      const dd = y * 100 + x // tidy: fill rows left to right, top to bottom
      if (dd < bd && free(x - room.x, y - room.y)) { bd = dd; best = { x, y } }
    }
    return best
  }
  if (near) { // 1. right beside the boss / teammates (same cluster), never out in an aisle or amenity area
    let best = null, bd = 2.6
    for (let y = 0.5; y + box.d <= room.d; y += 0.25) for (let x = 0.5; x + w <= room.w; x += 0.25) {
      const dd = Math.hypot(room.x + x + w / 2 - near.x, room.y + y - near.y)
      if (dd < bd && free(x, y)) { bd = dd; best = { x: room.x + x, y: room.y + y } }
    }
    if (best) return best
  }
  if (!isDesk) { for (let y = 0.5; y + box.d <= room.d; y += 0.5) for (let x = 0.5; x + w <= room.w; x += 0.5) if (free(x, y)) return { x: room.x + x, y: room.y + y } }
  // 2. desks: tidy rows in a strip added at the front of the room (the room grows; saved on the next arrange)
  room.d0 ??= room.d
  const SX = w + 0.9, SY = box.d + 1.3 // 1,3-tile aisle between rows
  for (let row = 0; ; row++) {
    const y = room.d0 + 0.4 + row * SY
    for (let x = 1.8; x + w <= room.w - 0.5; x += SX) {
      if (room.d < y + box.d + 0.8) room.d = Math.ceil((y + box.d + 0.8) * 2) / 2
      if (free(x, y, 0.1)) return { x: room.x + x, y: room.y + y }
    }
    if (row > 50) return { x: room.x + 1.8, y: room.y + y }
  }
}

/** The glass enclosure (project zone) around point `pt`: nearest pane line on each side that spans it. */
function ft_zoneAt(items, roomId, pt) {
  const G = items.filter((i) => i.room === roomId && (i.type === 'glass' || i.type === 'wallSeg'))
  const H = G.filter((i) => i.w >= i.d), V = G.filter((i) => i.w < i.d)
  const near = (list, key, span, lo, hi, dir) => {
    let b = null
    for (const i of list) {
      const v = i[key] + (key === 'wy' ? i.d : i.w) / 2, [a0, a1] = span(i)
      if (a0 - 0.6 > lo || a1 + 0.6 < hi) continue // must span the point (doors leave gaps: be lenient)
      if (dir * (v - (key === 'wy' ? pt.y : pt.x)) > 0 && (b == null || Math.abs(v - (key === 'wy' ? pt.y : pt.x)) < Math.abs(b - (key === 'wy' ? pt.y : pt.x)))) b = v
    }
    return b
  }
  const y0 = near(H, 'wy', (i) => [i.wx, i.wx + i.w], pt.x, pt.x, -1), y1 = near(H, 'wy', (i) => [i.wx, i.wx + i.w], pt.x, pt.x, 1)
  const x0 = near(V, 'wx', (i) => [i.wy, i.wy + i.d], pt.y, pt.y, -1), x1 = near(V, 'wx', (i) => [i.wy, i.wy + i.d], pt.y, pt.y, 1)
  return [x0, y0, x1, y1].some((v) => v == null) || x1 - x0 > 30 || y1 - y0 > 30 ? null : { x0, y0, x1, y1 }
}
/** Lengthen zone Z by dy at its front edge: everything at/after that edge in the zone's column moves down, the side
 *  glass is extended with new panes (via `addPane`), the room grows. Runtime only: it shrinks back when not needed. */
function ft_growZone(room, items, Z, dy, addPane) {
  // the column widens until it holds whole items: a zone straddling its edge moves as one piece (no torn glass)
  const below = items.filter((i) => i.room === room.id && i.wy >= Z.y1 - 0.2)
  let a = Z.x0 - 0.5, b = Z.x1 + 0.5, moved
  do { moved = false; for (const i of below) if (i.wx < b && i.wx + i.w > a && (i.wx < a || i.wx + i.w > b)) { a = Math.min(a, i.wx); b = Math.max(b, i.wx + i.w); moved = true } } while (moved)
  for (const i of below) if (i.wx < b && i.wx + i.w > a) i.wy += dy
  for (let k = 0; k < Math.ceil(dy); k++) {
    const y = Z.y1 + k * dy / Math.ceil(dy), len = dy / Math.ceil(dy)
    addPane(Z.x0 - 0.05, y, len); addPane(Z.x1 - 0.05, y, len)
  }
  Z.y1 += dy; room.d += dy
}

/** Runtime zone: free floor (else a new strip at the room front) for a box + 1-tile aisle around it; `build(put, z)`
 *  furnishes it via virtual items with ids auto:<key>:<n> (stable across recomputes). Returns the glass bounds. */
function ft_newZone(r, items, add, key, box, build) {
  const q = ft_freeSpot(r, items, box.w + 2.6, box.d + 2.25, false)
  const z = { x: q.x - r.x + 1.3, y: q.y - r.y + 1.25, w: box.w, d: box.d }
  let n = 0
  const b = build((type, x, y, extra) => add({ id: `auto:${key}:${n++}`, type, room: r.id, x, y, rot: 0, ...extra }, true), z)
  return { x0: b.x0 + r.x, y0: b.y0 + r.y, x1: b.x1 + r.x, y1: b.y1 + r.y } // absolute, like ft_zoneAt
}
function getLayout() {
  if (ft_layout) return ft_layout
  const c = office?.config ?? {}, theme = c.theme ?? {}, list = members()
  const subs = list.flatMap((a) => ft_subsOf(a.id)) // PLAN 10.8: subagents get desks too
  const present = new Set([...list, ...subs].map((a) => a.id)), seen = new Set()
  const virt = c.rooms?.length && c.furniture ? null : defaultLayout(list)
  const rooms = (c.rooms?.length ? c.rooms : virt.rooms).map((r) => ({
    id: r.id, name: r.name ?? '', x: r.x ?? 0, y: r.y ?? 0, w: Math.max(3, r.w ?? 9), d: Math.max(3, r.d ?? 9),
    floor: r.floor ?? theme.floor ?? '#d8c6a5', wall: r.wall ?? theme.wall ?? '#8fa3b8',
    members: (r.members ?? []).filter((id) => present.has(id) && !seen.has(id) && seen.add(id)),
    door: { x: (r.x ?? 0) + 0.5, y: (r.y ?? 0) + Math.max(1.6, (r.d ?? 9) - 2.2) }, // front-left, clear of the meeting room
  }))
  for (const a of list) if (!seen.has(a.id)) rooms[0].members.push(a.id)
  const byId = new Map(rooms.map((r) => [r.id, r]))
  const roomOfId = new Map(rooms.flatMap((r) => r.members.map((m) => [m, r.id])))
  for (const sb of subs) roomOfId.set(sb.id, roomOfId.get(sb.parent)) // a subagent works in its boss's room

  const items = [], desks = new Map()
  const add = (f, virtual) => {
    const r = byId.get(f.room) ?? rooms[0], rot = (f.rot ?? 0) % 2
    let def = ft_def(f.type)
    if (f.mount === 'wall' && def.layer !== 'wall') def = { ...def, layer: 'wall', walk: true } // wall-mounted TV (10.18)
    if (f.type === 'cabinet' && /^wall/.test(f.kind ?? '')) def = { ...def, walk: true } // wall cabinets hang 1,45–2,15 m: not in the walk grid
    const sizable = def.layer === 'flat' || f.type === 'wallSeg' // rugs and wall pieces carry their own size (10.17)
    const bw = sizable ? f.w ?? def.w : def.w, bd = sizable ? f.d ?? def.d : def.d
    const [w, d] = rot ? [bd, bw] : [bw, bd]
    const wall = ft_onWall(def, f.type)
    const it = {
      id: f.id, type: f.type, room: r.id, w, d, rot, agent: null, img: f.img ?? null, def, virtual, door: !!f.door, facing: f.facing === -1 ? -1 : 1, tint: f.tint ?? null, text: f.text ?? null, pattern: f.pattern ?? null, kind: f.kind ?? null, frame: f.frame ?? null, ar: f.ar ?? null, mount: f.mount ?? null,
      walk: def.walk ?? (def.layer !== 'floor'), // PLAN 10.11: false = blocks walking (footprint wx..wx+w × wy..wy+d); doors open
      wx: r.x + (wall && rot ? 0 : f.x ?? 0), wy: r.y + (wall && !rot ? 0 : f.y ?? 0),
    }
    if (f.type === 'desk') it.seatGap = ft_3d ? 0.35 : 0.6 // chair distance from the desk edge (L.seat) — Design places the chair here
    if (f.type === 'desk' && f.agent) it.owner = f.agent
    if (f.type === 'desk' && f.agent && present.has(f.agent) && !desks.has(f.agent) && roomOfId.get(f.agent) === r.id) {
      it.agent = f.agent; desks.set(f.agent, it)
    }
    items.push(it)
  }
  for (const f of c.furniture ?? virt.furniture) add(f, !c.furniture)
  const agentOf = new Map([...list, ...subs].map((a) => [a.id, a]))
  const needDesk = (r) => [...r.members, ...subs.filter((sb) => roomOfId.get(sb.id) === r.id).map((sb) => sb.id)]
  for (const r of rooms) for (const id of needDesk(r)) if (!desks.has(id)) {
    const ag = agentOf.get(id), boss = ag?.parent && desks.get(ag.parent)
    // a new subagent sits at the desk a gone sibling (same parent) left, instead of getting one more desk
    const spare = ag?.parent && items.find((i) => i.type === 'desk' && !i.agent && i.room === r.id && i.owner?.startsWith(ag.parent + '#') && !present.has(i.owner))
    if (spare) { spare.agent = id; desks.set(id, spare); continue }
    // nearest free spot to: the boss (subagent) › same CLI tab › same project
    const ws = ft_wsOf(ag?.parent ? agentOf.get(ag.parent) : ag), inRoom = [...desks.values()].filter((d) => d.room === r.id)
    const tabMates = inRoom.filter((d) => ft_tabOf(d.agent) === ft_tabOf(id))
    const mates = tabMates.length ? tabMates : inRoom.filter((d) => ft_wsOf(agentOf.get(d.agent)) === ws)
    const near = boss ? { x: boss.wx + boss.w / 2, y: boss.wy } : mates.length ? { x: mates.reduce((n, d) => n + d.wx + d.w / 2, 0) / mates.length, y: mates.reduce((n, d) => n + d.wy, 0) / mates.length } : null
    const def = ft_def('desk')
    // same project already seated inside a glass zone → the new desk goes in that zone; full → the zone grows a row
    const anchor = boss ?? mates[0], Z = anchor && ft_zoneAt(items, r.id, { x: anchor.wx + anchor.w / 2, y: anchor.wy + anchor.d / 2 })
    let p = Z && ft_freeSpot(r, items, def.w, def.d, true, near, Z)
    if (!anchor && !ag?.parent) { // a project with nobody seated yet → its own glass zone (not a lone desk in the aisle)
      const zb = ft_newZone(r, items, add, 'zn:' + ws, { w: 5.6, d: 5.3 }, (put, z) => ft_glassBox(put, z, ag?.workspace ?? '', colorOf(ws)))
      p = ft_freeSpot(r, items, def.w, def.d, true, null, zb)
    }
    if (Z && !p) {
      let n = 0
      ft_growZone(r, items, Z, def.d + 2.5, (x, y, len) => add({ id: `auto:zg:${Z.x0}:${Z.y0}:${n++}`, type: 'glass', room: r.id, x: x - r.x, y: y - r.y, rot: 1 }, true) || Object.assign(items[items.length - 1], { d: len }))
      p = ft_freeSpot(r, items, def.w, def.d, true, near, Z)
    }
    p ??= ft_freeSpot(r, items, def.w, def.d, true, near)
    add({ id: 'auto:' + id, type: 'desk', room: r.id, x: p.x - r.x, y: p.y - r.y, rot: 0, agent: id }, true)
  }
  // 1 meeting room per 3 project zones (stored layouts: projects added after the layout was saved)
  for (const r of rooms) {
    const projs = new Set([...desks.values()].filter((d) => d.room === r.id).map((d) => ft_wsOf(agentOf.get(d.agent))))
    let n = items.filter((i) => i.type === 'meeting' && i.room === r.id).length
    while (n && n < Math.ceil(projs.size / 3)) ft_newZone(r, items, add, 'mt:' + n++, ft_MEET_BOX, ft_meetBox)
  }
  if (c.logo && !items.some((i) => i.type === 'logo'))
    add({ id: 'auto:logo', type: 'logo', room: rooms[0].id, x: Math.max(0, rooms[0].w / 2 - 1), y: 0, rot: 0, img: c.logo }, true)

  const seats = new Map()
  // every meeting table of the room, in order (1 room per 3 projects): a meeting fills the first table, spills to the next
  for (const t of items) if (t.type === 'meeting') { if (!seats.has(t.room)) seats.set(t.room, []); seats.get(t.room).push(...ft_MEET_SEATS.map(([dx, dy]) => ({ x: t.wx + dx, y: t.wy + dy }))) }
  // the room door (left wall) must not sit inside a zone's glass or furniture: slide it along the wall to the
  // nearest clear 1,2-tile band (agents enter/leave through it)
  for (const r of rooms) {
    const busy = (y) => items.some((i) => i.room === r.id && ((i.type === 'glass' && !i.door) || i.type === 'wallSeg' || ft_solid(i)) &&
      ft_overlap({ wx: r.x, wy: y - 0.6, w: 1.2, d: 1.2 }, i))
    const y0 = r.door.y
    for (let k = 0; k < 4 * r.d; k++) {
      const y = y0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.25
      if (y < r.y + 0.8 || y > r.y + r.d - 0.8) continue
      if (!busy(y)) { r.door.y = y; break }
    }
  }
  const corridors = ft_linkRooms(rooms, ft_3d && O3D.screenRight ? O3D.screenRight() : undefined)
  const blockers = ft_blockers(rooms, items)
  ft_layoutVer++
  ft_layout = {
    rooms, items, ver: ft_layoutVer, corridors, // PLAN 10.13: rooms[i].walls / openings / curtainSide; corridors: [{x,y,w,d}]
    blockers, // PLAN 10.17: [{x,y,w,d,kind}] thin rects (0,15) every wall / glass / wallSeg blocks walking with; doors left open
    // 3D: chair 0,35 from the desk edge so hands reach the keyboard (REQ Animation 11:03); 2D art keeps 0,6
    seat: (id) => { const d = desks.get(id); if (!d) return null; const s = deskAnchors(d).seat; return { x: s.x, y: s.y } },
    desk: (id) => desks.get(id) ?? null, // the agent's desk item → deskAnchors(item) for keyboard/mouse/screen
    subSpot: (id, k) => { // behind the boss's chair, spread along the desk edge (fallback only since 10.8)
      const d = desks.get(id)
      if (!d) return { x: rooms[0].x + 1, y: rooms[0].y + 1 }
      const a = deskAnchors(d, 1.5), o = (k - 1.5) * 0.6
      return { x: a.seat.x + a.right.x * o, y: a.seat.y + a.right.y * o }
    },
    meetingSeats: (roomId) => seats.get(roomId) ?? [],
    spots: (type, roomId) => items.filter((i) => i.type === type && (!roomId || i.room === roomId)).map((i) => {
      const r = byId.get(i.room) // stand in front of the item, always on the floor
      const f = i.facing < 0 ? -1 : 1, [nx, ny] = i.rot % 2 ? [f, 0] : [0, f] // the item's front (rot + facing)
      return { x: ft_clamp(i.wx + i.w / 2 + nx * (i.w / 2 + 0.6), r.x + 0.4, r.x + r.w - 0.4), y: ft_clamp(i.wy + i.d / 2 + ny * (i.d / 2 + 0.6), r.y + 0.4, r.y + r.d - 0.4) }
    }),
    roomOf: (id) => roomOfId.get(id) ?? rooms[0].id,
    door: rooms[0].door,
    bounds: {
      minX: Math.min(...rooms.map((r) => r.x), ...corridors.map((c) => c.x)), minY: Math.min(...rooms.map((r) => r.y), ...corridors.map((c) => c.y)),
      maxX: Math.max(...rooms.map((r) => r.x + r.w), ...corridors.map((c) => c.x + c.w)), maxY: Math.max(...rooms.map((r) => r.y + r.d), ...corridors.map((c) => c.y + c.d)),
    },
  }
  return ft_layout
}

/** First layout edit: write the virtual rooms/furniture (and auto desks) into config, keeping ids. */
function ft_materialize() {
  const c = office.config, L = getLayout()
  const stored = new Map((c.rooms ?? []).map((r) => [r.id, r]))
  c.rooms = L.rooms.map((r) => {
    const s = stored.get(r.id) ?? {}
    return { ...s, id: r.id, name: r.name, x: r.x, y: r.y, w: r.w, d: r.d, members: [...new Set([...(s.members ?? []), ...r.members])] }
  })
  c.furniture ??= []
  const byId = new Map(c.furniture.map((f) => [f.id, f]))
  for (const it of L.items) {
    if (it.virtual) { c.furniture.push(ft_store(it, L)); continue }
    const f = byId.get(it.id), r = L.rooms.find((x) => x.id === it.room) // keep runtime moves (a zone that grew pushed these down)
    if (f && r && !ft_onWall(it.def, it.type)) { f.x = +(it.wx - r.x).toFixed(2); f.y = +(it.wy - r.y).toFixed(2) }
  }
  invalidateLayout()
}
/** Layout item → stored furniture entry (room-relative). */
function ft_store(it, L) {
  const r = L.rooms.find((x) => x.id === it.room)
  const f = { id: it.id, type: it.type, room: it.room, x: +(it.wx - r.x).toFixed(2), y: +(it.wy - r.y).toFixed(2), rot: it.rot }
  if (it.agent) f.agent = it.agent
  if (it.img) f.img = it.img
  if (it.door) f.door = true
  if (it.facing === -1) f.facing = -1
  if (it.tint) f.tint = it.tint
  if (it.text) f.text = it.text
  if ((it.def.layer === 'flat' || it.type === 'wallSeg') && (it.w !== it.def.w || it.d !== it.def.d)) { f.w = it.rot ? it.d : it.w; f.d = it.rot ? it.w : it.d }
  for (const k of ['pattern', 'kind', 'frame', 'ar', 'mount']) if (it[k] != null) f[k] = it[k]
  return f
}
