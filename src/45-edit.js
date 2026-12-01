// Chủ sở hữu: Feature-Agent. Chế độ "Sắp xếp": kéo thả, thanh kho đồ (PLAN 10.7 A), xoá, xoay, drawEditOverlay.
// Một lần thả chuột = một ft_markDirty() = một applyEdit (debounce 400 ms).

let ft_editing = false
let ft_sel = null // selected furniture id
let ft_invDrag = null // { type, rot, place } while dragging a tile from the inventory bar
let ft_invCat = 'all'
let ft_drag = null // { id, gx, gy, x, y, moved }
let ft_bad = false // current drag/ghost collides
const ft_mouse = { x: 0, y: 0, in: false } // world px under the cursor
const ft_snap = (v) => Math.round(v * 2) / 2
const ft_clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

function ft_setEdit(on) {
  if (on && (readOnly || !office)) return
  ft_editing = on; ft_drawTool = null; ft_toolDrag = null; ft_sel = null; ft_selRoom = null; ft_roomDrag = null; ft_invDrag = null; ft_drag = null; ft_dragging = false
  canvas.classList.toggle('ft-edit', on)
  document.body.classList.toggle('ft-arranging', on)
  ft_mark(on ? 'bật Sắp xếp' : 'tắt Sắp xếp')
  if (ft_3d) O3D.ghost(null)
  if (on) ft_renderInv()
  if (on) { selected = null; ft_showRight(null); ft_renderEdit() }
  ft_syncTools()
}

function ft_cfgItem(id) { return office?.config?.furniture?.find((f) => f.id === id) ?? null }
function ft_needMaterial() { const c = office.config; return !c.rooms?.length || !c.furniture || getLayout().items.some((i) => i.virtual) }

// ---------- panel ----------
/** Arrange-mode hint strip above the bottom bar (replaces the old side card): selected item + shortcut chips. */
function ft_renderEdit() {
  const p = $('ft-hint')
  p.textContent = ''
  const it = ft_sel && getLayout().items.find((i) => i.id === ft_sel), room = ft_selRoom && getLayout().rooms.find((r) => r.id === ft_selRoom)
  const name = document.createElement('strong'); name.textContent = it ? it.def.vi ?? it.type : room ? `Phòng: ${room.name || 'Phòng'}` : 'Chưa chọn đồ'
  p.append(name)
  if (ft_drawTool) { name.textContent = `${ft_drawTool.type === 'rug' ? 'Trải thảm' : 'Xây tường'}${ft_drawTool.value ? ' · ' + (ft_VAR_VI[ft_drawTool.value] ?? ft_drawTool.value) : ''}` }
  const keys = ft_drawTool ? [ft_drawTool.type === 'rug' ? 'Kéo hình chữ nhật trên sàn' : 'Kéo một đoạn thẳng theo lưới', 'Esc bỏ công cụ'] : room ? ['Kéo để di chuyển phòng (hút vào cạnh phòng khác)', 'R xoay phòng 90°', 'Esc huỷ kéo'] : ['Kéo để di chuyển', 'R xoay', 'Delete / kéo vào kho để cất', 'Esc thoát']
  for (const t of keys) {
    const c = document.createElement('span'); c.className = 'chip ft-key'; c.textContent = t; p.append(c)
  }
  if (it && (it.def.img || it.type === 'art' || it.type === 'logo')) { // pictures still need a way to pick the image
    const b = document.createElement('button'); b.className = 'chip'; b.textContent = 'Gắn ảnh'; b.title = 'Chọn ảnh cho tranh/logo'
    b.addEventListener('click', async () => {
      const url = await pickImage(it.type === 'logo' ? 192 : 320), id = url && ft_addImage(url), f = id && ft_cfgItem(it.id)
      if (f) { f.img = id; ft_markDirty() }
    })
    p.append(b)
  }
}

// ---------- inventory bar (PLAN 10.7 A) ----------
const ft_INV_CATS = [['all', 'Tất cả'], ['desk', 'Bàn làm việc'], ['seat', 'Ghế & sofa'], ['plant', 'Cây'], ['light', 'Đèn'],
  ['glass', 'Kính & vách'], ['rug', 'Thảm'], ['wallseg', 'Tường'], ['poster', 'Tranh & poster'], ['wall', 'Trang trí tường'],
  ['fun', 'Giải trí'], ['pantry', 'Pantry'], ['decor', 'Decor'], ['table', 'Bàn & tủ'], ['util', 'Tiện ích']]
// variants offered as separate tiles (PLAN 10.17); field written on the furniture entry
const ft_VARIANTS = { rug: ['pattern', 'patterns'], wallSeg: ['kind', 'kinds'], poster: ['frame', 'frames'], tv: ['mount', 'mounts'] }
/** Variant field/list of a type: explicit table, else whichever list the catalog entry has (kinds, patterns, frames, mounts). */
const ft_variantOf = (type, def) => ft_VARIANTS[type] ?? [['kind', 'kinds'], ['pattern', 'patterns'], ['frame', 'frames'], ['mount', 'mounts']].find(([, l]) => def?.[l]?.length) ?? []
const ft_VAR_VI = { felt: 'nỉ trơn', stripe: 'kẻ sọc', check: 'caro', geo: 'hình học', round: 'tròn', shag: 'lông', parquet: 'gỗ ghép', stone: 'đá',
  solid: 'đặc', glass: 'kính', low: 'vách thấp', wood: 'khung gỗ', metal: 'kim loại đen', acrylic: 'acrylic', canvas: 'canvas',
  stand: 'chân đế', wall: 'treo tường', green: 'nỉ xanh', wine: 'đỏ rượu vang', tall: 'tủ cao', tallFrosted: 'tủ cao kính mờ', wallFrosted: 'tủ treo kính mờ',
  roundWood: 'tròn gỗ', roundStone: 'tròn đá', rectWood: 'chữ nhật gỗ', rectStone: 'chữ nhật đá', single: '1 vòng', double: '2 vòng', triple: '3 vòng', hang: 'treo' }
let ft_drawTool = null // { type, field, value } — rug / wall drawing tool (drag on the floor)
let ft_toolDrag = null // { room, x0, y0, x1, y1 } in tiles
const ft_CAT_OF = { desk: 'desk', meeting: 'desk', sofa: 'seat', chair: 'seat', plant: 'plant', planter: 'plant',
  lamp: 'light', floorLamp: 'light', pendant: 'light', glass: 'glass', partition: 'glass', window: 'wall', cityWindow: 'wall',
  clock: 'wall', art: 'wall', logo: 'wall', pinboard: 'wall', rug: 'rug', wallSeg: 'wallseg', poster: 'poster', sign: 'wall',
  tv: 'fun', billiards: 'fun', cueRack: 'fun', foosball: 'fun', pingpong: 'fun', arcade: 'fun',
  pantryCounter: 'pantry', fridge: 'pantry', microwave: 'pantry', waterDispenser: 'pantry', diningTable: 'pantry', coffee: 'pantry', espresso: 'pantry', barCounter: 'pantry',
  monstera: 'plant', fiddleLeaf: 'plant', snakePlant: 'plant', hangingPlant: 'plant', planterBox: 'plant',
  ringChandelier: 'decor', hoopChair: 'decor', neonStrip: 'decor', beanbag: 'decor', downlight: 'light', trackLight: 'light',
  table: 'table', cabinet: 'table', barTable: 'table', coffeeTable: 'table', standingDesk: 'table', bookshelf: 'table', shelf: 'table', barStool: 'seat', bench: 'seat' } // everything else: 'util'
const ft_catOf = (type) => (typeof FURNITURE === 'object' && FURNITURE[type]?.cat) || ft_CAT_OF[type] || 'util' // Design's def.cat wins
/** Refresh only the counts / selected state of the inventory tiles (no DOM rebuild, images untouched). */
function ft_updateInv() {
  const inv = office?.config?.inventory ?? {}
  for (const t of $('ft-inv').querySelectorAll('.ft-tile')) {
    const b = t.querySelector('b'), n = inv[t.dataset.type] > 0 ? '×' + inv[t.dataset.type] : '∞'
    if (b.textContent !== n) b.textContent = n
    const v = t.dataset.value || null
    t.classList.toggle('on', !!ft_drawTool && ft_drawTool.type === t.dataset.type && ft_drawTool.value === v)
  }
}
const ft_thumbSrc = new Map() // type|variant → data URL, so a rebuilt tile shows its picture at once
function ft_renderInv() {
  const bar = $('ft-inv'), cats = bar.querySelector('.ft-inv-cats'), listEl = bar.querySelector('.ft-inv-list')
  cats.textContent = ''
  for (const [k, vi] of ft_INV_CATS) {
    const c = document.createElement('button'); c.className = 'chip' + (k === ft_invCat ? ' on' : ''); c.textContent = vi
    c.addEventListener('click', () => { ft_invCat = k; ft_renderInv() })
    cats.append(c)
  }
  cats.querySelector('.on')?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  listEl.textContent = ''
  const inv = office?.config?.inventory ?? {}
  for (const [type, def] of Object.entries(typeof FURNITURE === 'object' ? FURNITURE : {})) {
    if (ft_invCat !== 'all' && ft_catOf(type) !== ft_invCat) continue
    const [field, list] = ft_variantOf(type, def)
    for (const value of (field && def[list]?.length ? def[list] : [null])) {
      const extra = value ? { [field]: value } : {}, draw = type === 'rug' || type === 'wallSeg'
      const t = document.createElement('div'); t.className = 'ft-tile' + (draw && ft_drawTool?.type === type && ft_drawTool.value === value ? ' on' : ''); t.dataset.type = type
      if (value) t.dataset.value = value
      const label = (def.vi ?? type) + (value ? ' · ' + (ft_VAR_VI[value] ?? value) : '')
      t.title = draw ? `${label} — bấm chọn rồi kéo trên sàn để ${type === 'rug' ? 'trải thảm' : 'xây tường'} (Esc bỏ)` : `${label} — kéo vào sàn để đặt`
      const img = new Image(); img.alt = ''; t.append(img)
      const tk = type + '|' + (value ?? '')
      if (ft_thumbSrc.has(tk)) img.src = ft_thumbSrc.get(tk)
      else if (ft_3d) ft_thumbQueue.push({ type, img, extra, tk }) // rendered one per tick (first renders compile shaders: never block a frame)
      const name = document.createElement('span'); name.textContent = value ? ft_VAR_VI[value] ?? value : def.vi ?? type
      const n = document.createElement('b'); n.textContent = inv[type] > 0 ? '×' + inv[type] : '∞'
      t.append(n, name)
      t.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return
        e.preventDefault(); e.stopPropagation()
        if (draw) { ft_drawTool = ft_drawTool?.type === type && ft_drawTool.value === value ? null : { type, field, value }; ft_sel = null; ft_renderEdit(); ft_updateInv() }
        else ft_invDrag = { type, rot: 0, place: null, extra }
      })
      listEl.append(t)
    }
  }
  ft_pumpThumbs()
}
const ft_thumbQueue = []
let ft_thumbTimer = 0
function ft_pumpThumbs() {
  if (ft_thumbTimer || !ft_thumbQueue.length) return
  ft_thumbTimer = setTimeout(async () => {
    const j = ft_thumbQueue.shift()
    if (j && j.img.isConnected) {
      const src = await O3D.thumbAsync(j.type, ft_def(j.type), 96, j.extra ?? {}) // shaders compile off-frame; null until the 3D materials exist
      if (src) { j.img.src = src; ft_thumbSrc.set(j.tk, src) } else if (src === null) ft_thumbQueue.push(j)
    }
    ft_thumbTimer = 0
    ft_pumpThumbs()
  }, 120)
}
function ft_initInv() {
  const listEl = $('ft-inv').querySelector('.ft-inv-list')
  listEl.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { listEl.scrollLeft += e.deltaY; e.preventDefault() } }, { passive: false })
  let drag = null // drag-to-scroll on the strip background
  listEl.addEventListener('mousedown', (e) => { if (e.target === listEl) drag = { x: e.clientX, s: listEl.scrollLeft } })
  window.addEventListener('mousemove', (e) => { if (drag) listEl.scrollLeft = drag.s - (e.clientX - drag.x) })
  window.addEventListener('mouseup', () => { drag = null })
}
const ft_overEl = (id, e) => { const r = $(id).getBoundingClientRect(); return r.width && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom }
/** Where a new `type` would go under the cursor (css/world px): { room, f, wx, wy, w, d, bad, onWall } or null. */
function ft_placement(type, rot, px, py) {
  const def = ft_def(type), L = getLayout()
  if (ft_onWall(def, type)) {
    for (const room of L.rooms) {
      if (ft_3d) {
        const b = O3D.screenToTile(px, py, { axis: 'z', value: room.y })
        if (b.x >= room.x && b.x <= room.x + room.w && b.z >= 0 && b.z <= 2.7) {
          const x = ft_clamp(ft_snap(b.x - room.x - def.w / 2), 0, room.w - def.w)
          return { room, f: { x, y: 0, rot: 0 }, wx: room.x + x, wy: room.y, w: def.w, d: def.d, bad: false, onWall: true }
        }
        const l = O3D.screenToTile(px, py, { axis: 'x', value: room.x })
        if (l.y >= room.y && l.y <= room.y + room.d && l.z >= 0 && l.z <= 2.7) {
          const y = ft_clamp(ft_snap(l.y - room.y - def.w / 2), 0, room.d - def.w)
          return { room, f: { x: 0, y, rot: 1 }, wx: room.x, wy: room.y + y, w: def.d, d: def.w, bad: false, onWall: true }
        }
      }
    }
    const t = worldToTile(px, py), room = ft_roomAtTile(t.x, t.y) // 2D, or pointing at the floor: nearest wall
    if (!room) return null
    if (t.x - room.x < t.y - room.y) { const y = ft_clamp(ft_snap(t.y - room.y - def.w / 2), 0, room.d - def.w); return { room, f: { x: 0, y, rot: 1 }, wx: room.x, wy: room.y + y, w: def.d, d: def.w, bad: false, onWall: true } }
    const x = ft_clamp(ft_snap(t.x - room.x - def.w / 2), 0, room.w - def.w)
    return { room, f: { x, y: 0, rot: 0 }, wx: room.x + x, wy: room.y, w: def.w, d: def.d, bad: false, onWall: true }
  }
  const t = worldToTile(px, py), room = ft_roomAtTile(t.x, t.y)
  if (!room) return null
  const rf = ft_dirToRF(rot % 4), [w, d] = rf.rot ? [def.d, def.w] : [def.w, def.d] // rot = direction 0..3 while dragging
  const x = ft_clamp(ft_snap(t.x - room.x - w / 2), 0, room.w - w), y = ft_clamp(ft_snap(t.y - room.y - d / 2), 0, room.d - d)
  let wx = room.x + x, wy = room.y + y
  if (ft_WALLISH.has(type)) ({ x: wx, y: wy } = ft_wallMagnet({ type, room: room.id, w, d }, { x: wx, y: wy }, t.x - w / 2, t.y - d / 2))
  return { room, f: { x: +(wx - room.x).toFixed(3), y: +(wy - room.y).toFixed(3), rot: rf.rot, ...(rf.facing < 0 && { facing: -1 }) }, wx, wy, w, d, bad: ft_collides(room.id, wx, wy, w, d, null, def.layer), onWall: false }
}
/** Mouse move/up while dragging from the inventory (called from 30-scene with the event and world px). */
function ft_invMove(e, px, py) {
  const g = ft_invDrag, over = e.target === canvas && !ft_overEl('ft-inv', e)
  g.place = over ? ft_placement(g.type, g.rot, px, py) : null
  if (ft_3d) O3D.ghost(g.place ? { type: g.type, def: ft_def(g.type), rot: g.place.f.rot, facing: g.place.f.facing ?? 1, wx: g.place.wx, wy: g.place.wy, w: g.place.w, d: g.place.d, bad: g.place.bad, onWall: g.place.onWall } : null)
}
function ft_invUp() {
  const g = ft_invDrag
  ft_invDrag = null
  if (ft_3d) O3D.ghost(null)
  const p = g?.place
  if (!p) return // dropped outside the scene: cancelled
  if (p.bad) return setStatus('Chỗ đó đã có đồ')
  if (ft_needMaterial()) ft_materialize()
  const f = { id: ft_uid('f'), type: g.type, room: p.room.id, x: p.f.x, y: p.f.y, rot: p.f.rot, ...(p.f.facing && { facing: p.f.facing }), ...(g.extra ?? {}) }
  office.config.furniture.push(f)
  if (g.type === 'poster') pickImage(320).then((url) => { // a poster asks for its picture right away; aspect kept
    const id = url && ft_addImage(url)
    if (!id) return
    const im = new Image(); im.onload = () => { f.img = id; f.ar = +(im.naturalWidth / im.naturalHeight).toFixed(3); ft_markDirty() }; im.src = url
  })
  const inv = office.config.inventory
  if (inv?.[g.type] > 0) { if (--inv[g.type] === 0) delete inv[g.type]; if (!Object.keys(inv).length) delete office.config.inventory }
  ft_sel = f.id
  ft_markDirty(); ft_renderEdit(); ft_updateInv()
}

// ---------- geometry ----------
/** Screen-space (world px) outline of an item: floor footprint, or its patch of wall. */
function ft_outline(it) {
  const { wx: x, wy: y, w, d } = it
  if (!ft_onWall(it.def, it.type)) return [iso(x, y), iso(x + w, y), iso(x + w, y + d), iso(x, y + d)]
  return it.rot ? [iso(x, y, 8), iso(x, y + d, 8), iso(x, y + d, 60), iso(x, y, 60)] : [iso(x, y, 8), iso(x + w, y, 8), iso(x + w, y, 60), iso(x, y, 60)]
}
/** Topmost item whose projected box contains world px (x, y). */
// ponytail: bounding-box hit test, not exact polygons — fine at office scale.
function ft_itemAt(x, y) {
  if (ft_3d) { // exact raycast against the 3D meshes (css px); open frames (under a desk) fall back to the footprint box
    const h = O3D.pick(x, y, true) // people don't block furniture while arranging
    if (h.kind === 'item') return getLayout().items.find((i) => i.id === h.id) ?? null
  }
  let best = null, bestD = -Infinity
  for (const it of getLayout().items) {
    const pts = ft_outline(it)
    if (it.def.layer === 'floor') pts.push(iso(it.wx, it.wy, 40), iso(it.wx + it.w, it.wy, 40))
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
    if (x < Math.min(...xs) || x > Math.max(...xs) || y < Math.min(...ys) || y > Math.max(...ys)) continue
    const dpt = (it.def.layer === 'floor' ? it.wx + it.w / 2 + it.wy + it.d / 2 : ft_onWall(it.def, it.type) ? -500 : it.type === 'pendant' ? 500 : -1000) - (it.type === 'glass' ? 100 : 0) // glass is see-through: whatever stands behind it wins
    if (dpt > bestD) { best = it; bestD = dpt }
  }
  return best
}
function ft_roomAtTile(tx, ty) { return getLayout().rooms.find((r) => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.d) ?? null }
/** Would a floor item of size w×d at (wx, wy) hit another solid item in its room? */
function ft_collides(room, wx, wy, w, d, skipId, layer) {
  if (layer !== 'floor') return false
  const box = { wx, wy, w, d }
  return getLayout().items.some((o) => o.id !== skipId && o.room === room && ft_solid(o) && ft_overlap(box, o, -0.05))
}
/** Coordinate along a room wall under the cursor: rot 0 → x on the back wall, rot 1 → y on the left wall. */
function ft_wallAt(px, py, room, rot) {
  if (ft_3d) { const h = O3D.screenToTile(px, py, rot ? { axis: 'x', value: room.x } : { axis: 'z', value: room.y }); return rot ? h.y : h.x }
  const a = (px - ox) / (TW / 2)
  return rot ? room.x - a : a + room.y
}
/** Position for item `it` given the cursor (world px) and grab offset, clamped to its room/wall. */
function ft_dragPos(it, room, px, py, gx, gy) {
  if (ft_onWall(it.def, it.type)) {
    const w = ft_wallAt(px, py, room, it.rot)
    return it.rot ? { x: room.x, y: ft_clamp(ft_snap(w - gy), room.y, room.y + room.d - it.d) }
      : { x: ft_clamp(ft_snap(w - gx), room.x, room.x + room.w - it.w), y: room.y }
  }
  const t = worldToTile(px, py)
  const p = { x: ft_clamp(ft_snap(t.x - gx), room.x, room.x + room.w - it.w), y: ft_clamp(ft_snap(t.y - gy), room.y, room.y + room.d - it.d) }
  return ft_WALLISH.has(it.type) ? ft_wallMagnet(it, p, t.x - gx, t.y - gy) : p
}
const ft_WALLISH = new Set(['glass', 'wallSeg', 'partition'])
/** Wall pieces snap to the walls already there (the 0,5 grid doesn't hold them: zone glass sits at e.g. y 4,95):
 *  same line as a parallel piece, ends touching a piece's end or a crossing piece's centre line. Within 0,35 tiles. */
function ft_wallMagnet(it, p, rx, ry) {
  const R = 0.35, along = it.w >= it.d, o = getLayout().items.filter((i) => i !== it && i.room === it.room && ft_WALLISH.has(i.type))
  const best = (v, cands) => { let b = null, bd = R; for (const c of cands) if (Math.abs(c - v) < bd) { bd = Math.abs(c - v); b = c } return b }
  const line = (i) => (i.w >= i.d ? i.wy + i.d / 2 : i.wx + i.w / 2) // centre line of a piece
  const par = o.filter((i) => (i.w >= i.d) === along), cross = o.filter((i) => (i.w >= i.d) !== along)
  if (along) {
    const y = best(ry + it.d / 2, par.map(line)), x = best(rx, [...par.flatMap((i) => [i.wx + i.w, i.wx - it.w]), ...cross.flatMap((i) => [line(i), line(i) - it.w])])
    return { x: x ?? p.x, y: y != null ? y - it.d / 2 : p.y }
  }
  const x = best(rx + it.w / 2, par.map(line)), y = best(ry, [...par.flatMap((i) => [i.wy + i.d, i.wy - it.d]), ...cross.flatMap((i) => [line(i), line(i) - it.d])])
  return { x: x != null ? x - it.w / 2 : p.x, y: y ?? p.y }
}

// ---------- mouse (called from 30-scene with world px) ----------
function ft_editDown(px, py) {
  if (ft_drawTool) { // drawing a rug (rectangle) or a wall (straight segment)
    const t = worldToTile(px, py), room = ft_roomAtTile(t.x, t.y)
    if (!room) return setStatus('Bấm lên sàn của một phòng')
    const x = ft_snap(t.x), y = ft_snap(t.y)
    ft_toolDrag = { room, x0: x, y0: y, x1: x, y1: y }; ft_dragging = true
    return
  }
  const it = ft_itemAt(px, py)
  ft_sel = it?.id ?? null
  ft_selRoom = null
  if (!it) return ft_roomDown(px, py) // empty floor: select / drag the whole room (PLAN 10.13)
  ft_renderEdit()
  if (ft_needMaterial()) ft_materialize()
  const L = getLayout(), cur = L.items.find((i) => i.id === it.id), room = L.rooms.find((r) => r.id === cur.room)
  const t = worldToTile(px, py), onWall = ft_onWall(cur.def, cur.type)
  const gx = onWall ? ft_wallAt(px, py, room, 0) - cur.wx : t.x - cur.wx
  const gy = onWall ? ft_wallAt(px, py, room, 1) - cur.wy : t.y - cur.wy
  ft_drag = { id: cur.id, gx, gy, x: cur.wx, y: cur.wy, moved: false }
  ft_dragging = true
  canvas.classList.add('ft-grab')
}
function ft_editMove(px, py) {
  ft_mouse.x = px; ft_mouse.y = py; ft_mouse.in = true
  if (ft_toolDrag) { const t = worldToTile(px, py), r = ft_toolDrag.room; ft_toolDrag.x1 = ft_clamp(ft_snap(t.x), r.x, r.x + r.w); ft_toolDrag.y1 = ft_clamp(ft_snap(t.y), r.y, r.y + r.d); return }
  if (ft_roomDrag) return ft_roomMove(px, py)
  if (!ft_drag) return
  const L = getLayout(), it = L.items.find((i) => i.id === ft_drag.id), f = ft_cfgItem(ft_drag.id)
  if (!it || !f) return
  const room = L.rooms.find((r) => r.id === it.room), p = ft_dragPos(it, room, px, py, ft_drag.gx, ft_drag.gy)
  if (p.x === it.wx && p.y === it.wy) return
  ft_drag.moved = true
  f.x = p.x - room.x; f.y = p.y - room.y
  invalidateLayout()
  ft_bad = ft_collides(room.id, p.x, p.y, it.w, it.d, it.id, it.def.layer)
}
/** Highlight the inventory as a drop target while a placed item is dragged over it. */
function ft_editHoverInv(e) { if (ft_drag) $('ft-inv').classList.toggle('ft-drop', ft_overEl('ft-inv', e)) }
/** Rug: normalised rectangle (≥ 1×1). Wall: dominant-axis segment (≥ 1 long, 0,15 thick). In tiles, absolute. */
function ft_toolRect(d, type) {
  if (type === 'rug') {
    const x = Math.min(d.x0, d.x1), y = Math.min(d.y0, d.y1)
    return { x, y, w: Math.max(1, Math.abs(d.x1 - d.x0)), d: Math.max(1, Math.abs(d.y1 - d.y0)), rot: 0 }
  }
  const horiz = Math.abs(d.x1 - d.x0) >= Math.abs(d.y1 - d.y0), len = Math.max(1, Math.abs(horiz ? d.x1 - d.x0 : d.y1 - d.y0))
  return horiz ? { x: Math.min(d.x0, d.x1), y: d.y0 - 0.075, w: len, d: 0.15, rot: 0 } : { x: d.x0 - 0.075, y: Math.min(d.y0, d.y1), w: 0.15, d: len, rot: 1 }
}
function ft_editUp(e) {
  if (ft_toolDrag) {
    const d = ft_toolDrag, room = d.room, r = ft_toolRect(d, ft_drawTool.type)
    ft_toolDrag = null; ft_dragging = false
    if (ft_needMaterial()) ft_materialize()
    // stored size is before rotation: wall pieces store their length as w (rot 1 swaps it onto y)
    const f = { id: ft_uid('f'), type: ft_drawTool.type, room: room.id, x: +(r.x - room.x).toFixed(2), y: +(r.y - room.y).toFixed(2), rot: r.rot,
      w: r.rot ? r.d : r.w, d: r.rot ? r.w : r.d, ...(ft_drawTool.value ? { [ft_drawTool.field]: ft_drawTool.value } : {}) }
    office.config.furniture.push(f)
    ft_sel = f.id; ft_markDirty(); ft_renderEdit()
    return
  }
  if (ft_roomDrag) return ft_roomUp()
  if (!ft_drag) return
  const d = ft_drag, f = ft_cfgItem(d.id), room = getLayout().rooms.find((r) => r.id === f?.room)
  ft_drag = null; ft_dragging = false
  canvas.classList.remove('ft-grab'); $('ft-inv').classList.remove('ft-drop')
  if (e && f && ft_overEl('ft-inv', e)) { ft_bad = false; ft_sel = d.id; return ft_deleteSel() } // dragged back into the inventory
  const back = f && ft_bad && room
  if (back) { f.x = d.x - room.x; f.y = d.y - room.y; invalidateLayout(); setStatus('Chỗ đó đã có đồ — trả về vị trí cũ') }
  ft_bad = false
  if (d.moved && !back) ft_markDirty()
}

/** Removes the selected item from the floor and puts it back into the inventory (+1). */
function ft_deleteSel() {
  if (!ft_sel) return
  if (ft_needMaterial()) ft_materialize()
  const f = ft_cfgItem(ft_sel)
  if (!f) return
  office.config.furniture = office.config.furniture.filter((x) => x !== f)
  const inv = (office.config.inventory ??= {})
  inv[f.type] = (inv[f.type] ?? 0) + 1
  ft_sel = null
  ft_markDirty(); ft_renderEdit(); ft_updateInv()
}
function ft_rotateSel() {
  if (!ft_sel) return
  if (ft_needMaterial()) ft_materialize()
  const L = getLayout(), it = L.items.find((i) => i.id === ft_sel), f = ft_cfgItem(ft_sel)
  if (!it || !f) return
  const room = L.rooms.find((r) => r.id === it.room), old = { ...f }, def = it.def
  if (ft_onWall(def, it.type)) f.rot = (f.rot ?? 0) ? 0 : 1 // back wall ↔ left wall
  else { // every floor item turns through 4 directions (PLAN 10.12 rot + facing, as desks do)
    const rf = ft_dirToRF((deskDir(it) + 1) % 4)
    f.rot = rf.rot; if (rf.facing < 0) f.facing = -1; else delete f.facing
  }
  const [w, d] = f.rot ? [def.d, def.w] : [def.w, def.d]
  if (ft_onWall(def, it.type)) { if (f.rot) { f.y = ft_clamp(old.x, 0, room.d - d); f.x = 0 } else { f.x = ft_clamp(old.y, 0, room.w - w); f.y = 0 } }
  else {
    // turn around the centre, then keep it inside the room
    f.x = ft_clamp(ft_snap(old.x + (it.w - w) / 2), 0, room.w - w); f.y = ft_clamp(ft_snap(old.y + (it.d - d) / 2), 0, room.d - d)
    if (ft_collides(room.id, room.x + f.x, room.y + f.y, w, d, it.id, def.layer)) { Object.assign(f, old); if (!('facing' in old)) delete f.facing; return setStatus('Không đủ chỗ để xoay') }
  }
  ft_markDirty()
}

function ft_editKey(e) {
  if (!ft_editing || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return
  if (e.key === 'Escape') { if (ft_invDrag) { ft_invDrag = null; if (ft_3d) O3D.ghost(null) } else if (ft_toolDrag) { ft_toolDrag = null; ft_dragging = false } else if (ft_drawTool) { ft_drawTool = null; ft_updateInv(); ft_renderEdit() } else if (ft_roomDrag) ft_roomCancel(); else ft_setEdit(false) }
  else if (e.key === 'Delete' || e.key === 'Backspace') ft_deleteSel()
  else if (e.key === 'r' || e.key === 'R') { if (ft_invDrag) ft_invDrag.rot = (ft_invDrag.rot + 1) % 4; else if (ft_selRoom) ft_rotateRoom(); else ft_rotateSel() }
  else return
  e.preventDefault()
}

// ---------- rooms: select, drag (snap + edge magnet, no overlap), rotate 90° (PLAN 10.13) ----------
let ft_selRoom = null, ft_roomDrag = null // { id, gx, gy, x, y, moved, bad }
const ft_roomOverlap = (a, b) => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.d - 0.01 && b.y < a.y + a.d - 0.01
function ft_roomDown(px, py) {
  const t = worldToTile(px, py), r = ft_roomAtTile(t.x, t.y)
  ft_selRoom = r?.id ?? null
  ft_renderEdit()
  if (!r) return
  if (ft_needMaterial()) ft_materialize()
  ft_roomDrag = { id: r.id, gx: t.x - r.x, gy: t.y - r.y, x: r.x, y: r.y, moved: false, bad: false }
  ft_dragging = true
  canvas.classList.add('ft-grab')
}
/** Snap to 0,5 tiles, then pull to any other room's edge within 0,75 (edge to edge, or aligned edges). */
function ft_roomSnap(rm, x, y, others) {
  x = ft_snap(x); y = ft_snap(y)
  let bx = null, by = null
  for (const o of others) {
    for (const cx of [o.x - rm.w, o.x + o.w, o.x, o.x + o.w - rm.w]) if (Math.abs(cx - x) < 0.75 && (bx === null || Math.abs(cx - x) < Math.abs(bx - x))) bx = cx
    for (const cy of [o.y - rm.d, o.y + o.d, o.y, o.y + o.d - rm.d]) if (Math.abs(cy - y) < 0.75 && (by === null || Math.abs(cy - y) < Math.abs(by - y))) by = cy
  }
  return { x: bx ?? x, y: by ?? y }
}
function ft_roomMove(px, py) {
  const d = ft_roomDrag, rm = office.config.rooms.find((r) => r.id === d.id)
  if (!rm) return
  const t = worldToTile(px, py), others = office.config.rooms.filter((r) => r !== rm)
  const p = ft_roomSnap(rm, t.x - d.gx, t.y - d.gy, others)
  if (p.x === rm.x && p.y === rm.y) return
  rm.x = p.x; rm.y = p.y; d.moved = true
  d.bad = others.some((o) => ft_roomOverlap(rm, o))
  invalidateLayout()
}
function ft_roomUp() {
  const d = ft_roomDrag, rm = office.config.rooms.find((r) => r.id === d.id)
  ft_roomDrag = null; ft_dragging = false
  canvas.classList.remove('ft-grab')
  if (!rm || !d.moved) return
  if (d.bad) { rm.x = d.x; rm.y = d.y; invalidateLayout(); return setStatus('Phòng chồng lên phòng khác — trả về chỗ cũ') }
  ft_markDirty() // openings / corridors are recomputed by the layout (ft_linkRooms)
}
function ft_roomCancel() {
  const d = ft_roomDrag, rm = office.config.rooms.find((r) => r.id === d?.id)
  if (rm) { rm.x = d.x; rm.y = d.y; invalidateLayout() }
  ft_roomDrag = null; ft_dragging = false; canvas.classList.remove('ft-grab')
}
/** Turns the selected room 90° around its centre; furniture follows (desks change deskDir, wall items stay on walls). */
function ft_rotateRoom() {
  if (ft_needMaterial()) ft_materialize()
  const rm = office.config.rooms.find((r) => r.id === ft_selRoom)
  if (!rm) return
  const W = rm.w, D = rm.d, others = office.config.rooms.filter((r) => r !== rm)
  const turned = { ...rm, w: D, d: W, x: ft_snap(rm.x + (W - D) / 2), y: ft_snap(rm.y + (D - W) / 2) }
  if (others.some((o) => ft_roomOverlap(turned, o))) return setStatus('Không đủ chỗ để xoay phòng')
  // (x, y) → (y, W − x): back wall → left wall, desk direction (dir + 3) % 4
  for (const f of office.config.furniture.filter((f) => f.room === rm.id)) {
    const def = ft_def(f.type), rot = (f.rot ?? 0) % 2
    const w = (def.layer === 'flat' ? f.w ?? def.w : def.w), d = (def.layer === 'flat' ? f.d ?? def.d : def.d)
    const [iw, id] = rot ? [d, w] : [w, d]
    if (ft_onWall(def, f.type)) { // back wall item (rot 0) → left wall; left wall item (rot 1) → back wall
      if (rot) { f.x = ft_clamp(f.y, 0, D - def.w); f.y = 0; f.rot = 0 } else { f.y = ft_clamp(W - f.x - def.w, 0, W - def.w); f.x = 0; f.rot = 1 }
      continue
    }
    const nx = f.y, ny = W - (f.x + iw)
    f.x = nx; f.y = ny
    if (f.type === 'desk') { const rf = ft_dirToRF((deskDir({ rot, facing: f.facing ?? 1 }) + 3) % 4); f.rot = rf.rot; if (rf.facing < 0) f.facing = -1; else delete f.facing }
    else f.rot = rot ? 0 : 1
  }
  Object.assign(rm, { w: turned.w, d: turned.d, x: turned.x, y: turned.y })
  ft_markDirty()
}

// ---------- overlay ----------
function drawEditOverlay(L) {
  g.lineWidth = 1; g.strokeStyle = '#ffffff30'
  g.beginPath()
  for (const r of L.rooms) {
    for (let x = r.x; x <= r.x + r.w; x++) { const [a, b] = iso(x, r.y), [c, d] = iso(x, r.y + r.d); g.moveTo(a, b); g.lineTo(c, d) }
    for (let y = r.y; y <= r.y + r.d; y++) { const [a, b] = iso(r.x, y), [c, d] = iso(r.x + r.w, y); g.moveTo(a, b); g.lineTo(c, d) }
  }
  g.stroke()
  const outline = (pts, color, fill) => {
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath()
    if (fill) { g.fillStyle = fill; g.fill() }
    g.strokeStyle = color; g.lineWidth = 2; g.setLineDash([6, 4]); g.stroke(); g.setLineDash([])
  }
  const sr = ft_selRoom && L.rooms.find((r) => r.id === ft_selRoom)
  if (sr) outline([iso(sr.x, sr.y), iso(sr.x + sr.w, sr.y), iso(sr.x + sr.w, sr.y + sr.d), iso(sr.x, sr.y + sr.d)], ft_roomDrag?.bad ? '#ff4d4d' : '#ffd400', ft_roomDrag ? (ft_roomDrag.bad ? '#ff4d4d22' : '#ffd40014') : null)
  const sel = ft_sel && L.items.find((i) => i.id === ft_sel)
  if (sel) outline(ft_outline(sel), ft_drag && ft_bad ? '#ff4d4d' : '#ffd400', ft_drag ? (ft_bad ? '#ff4d4d33' : '#ffd40022') : null)
  if (ft_toolDrag) { const r = ft_toolRect(ft_toolDrag, ft_drawTool.type); outline([iso(r.x, r.y), iso(r.x + r.w, r.y), iso(r.x + r.w, r.y + r.d), iso(r.x, r.y + r.d)], '#7CFC9A', '#7CFC9A22') }
  const gp = ft_invDrag?.place // footprint of the item being dragged in from the inventory
  if (gp) outline([iso(gp.wx, gp.wy), iso(gp.wx + gp.w, gp.wy), iso(gp.wx + gp.w, gp.wy + gp.d), iso(gp.wx, gp.wy + gp.d)], gp.bad ? '#ff4d4d' : '#7CFC9A', gp.bad ? '#ff4d4d33' : '#7CFC9A22')
}
