// Chủ sở hữu: Feature-Agent. Panel Phòng: thêm/đổi tên/màu/kích thước/xoá, gán thành viên, ghép, tách,
// chia theo workspace, logo. Phòng xếp thành một hàng ngang SÁT nhau (một khối nhà, PLAN 10.13) — ft_pack.

function ft_toggleRooms() {
  const open = $('ft-rooms').style.display !== 'block'
  if (open) { if (ft_editing) ft_setEdit(false); selected = null; ft_renderRooms(); ft_showRight('ft-rooms') } else ft_showRight(null)
  ft_syncTools()
}
/** Every room op starts here: stored rooms/furniture exist afterwards. */
function ft_rooms() { if (ft_needMaterial()) ft_materialize(); return office.config.rooms }
function ft_pack() {
  let x = 0
  for (const r of [...office.config.rooms].sort((a, b) => a.x - b.x)) { r.x = x; r.y = 0; x += r.w }
}
function ft_done() { ft_pack(); ft_markDirty(); ft_renderRooms() }
function ft_dropDesks(ids, exceptRoom) {
  const set = new Set(ids)
  office.config.furniture = office.config.furniture.filter((f) => !(f.type === 'desk' && set.has(f.agent) && f.room !== exceptRoom))
}

function ft_moveToRoom(id, roomId) {
  const rooms = ft_rooms()
  for (const r of rooms) r.members = (r.members ?? []).filter((x) => x !== id)
  rooms.find((r) => r.id === roomId)?.members.push(id)
  ft_dropDesks([id], roomId) // a fresh desk is auto-placed in the new room
  ft_done()
}
function ft_addRoom(name, ids = []) {
  const rooms = ft_rooms(), { w, d } = ft_roomSize(Math.max(1, ids.length))
  const r = { id: ft_uid('r'), name, x: Math.max(...rooms.map((q) => q.x + q.w)), y: 0, w, d, members: [...ids] }
  rooms.push(r)
  return r
}
function ft_deleteRoom(id) {
  const rooms = ft_rooms()
  if (rooms.length < 2) return setStatus('Phải còn ít nhất một phòng')
  const gone = rooms.find((r) => r.id === id), rest = rooms.filter((r) => r.id !== id)
  rest[0].members = [...rest[0].members, ...(gone.members ?? [])]
  office.config.rooms = rest
  office.config.furniture = office.config.furniture.filter((f) => f.room !== id)
  ft_done()
}
/** B into A: members + furniture move, A grows by B's width, B's items shift right. */
function ft_mergeRooms(aId, bId) {
  const rooms = ft_rooms(), A = rooms.find((r) => r.id === aId), B = rooms.find((r) => r.id === bId)
  if (!A || !B || A === B) return setStatus('Chọn hai phòng khác nhau để ghép')
  for (const f of office.config.furniture) if (f.room === B.id) {
    f.room = A.id
    if (ft_onWall(ft_def(f.type), f.type) && f.rot) { f.rot = 0; f.x = A.w + 0.5; f.y = 0 } else f.x += A.w
  }
  A.members = [...A.members, ...(B.members ?? [])]
  A.w += B.w; A.d = Math.max(A.d, B.d)
  office.config.rooms = rooms.filter((r) => r !== B)
  ft_done()
}
function ft_splitRoom(aId, picked) {
  const A = ft_rooms().find((r) => r.id === aId), ids = picked.filter((id) => A?.members.includes(id)), set = new Set(ids)
  if (!ids.length) return setStatus('Chọn thành viên của phòng này để tách')
  A.members = A.members.filter((x) => !set.has(x))
  ft_addRoom((A.name || 'Phòng') + ' (tách)', ids)
  ft_dropDesks(ids, null)
  ft_done()
}
/** One room per workspace; the first room keeps its id and non-desk furniture. */
function ft_byWorkspace() {
  const rooms = ft_rooms(), first = rooms[0], groups = new Map()
  for (const a of members()) {
    const k = a.workspace ?? 'Khác'
    groups.set(k, [...(groups.get(k) ?? []), a.id])
  }
  if (!groups.size) return setStatus('Chưa có thành viên nào đang chạy')
  office.config.furniture = office.config.furniture.filter((f) => f.room === first.id && f.type !== 'desk')
  office.config.rooms = [...groups].map(([ws, ids], i) => {
    const { w, d } = ft_roomSize(ids.length)
    return i ? { id: ft_uid('r'), name: ws, x: 0, y: 0, w, d, members: ids }
      : { ...first, name: ws, w: Math.max(first.w, w), d: Math.max(first.d, d), members: ids }
  })
  office.config.rooms.forEach((r, i) => { r.x = i }) // keep order for ft_pack
  ft_done()
}

// ---------- panel ----------
function ft_renderRooms() {
  const p = $('ft-rooms'), L = getLayout(), c = office?.config
  if (!c) return
  p.textContent = ''
  const el = (tag, props = {}) => Object.assign(document.createElement(tag), props)
  const row = (...kids) => { const r = el('div', { className: 'row' }); r.append(...kids); return r }
  const title = (x) => (x || 'Phòng')
  const name = (id) => (office.live?.agents ?? []).find((a) => a.id === id)?.title ?? id
  const opts = (sel) => { for (const r of L.rooms) sel.append(new Option(title(r.name), r.id)); return sel }
  p.append(el('h4', { textContent: 'Phòng' }))

  for (const r of L.rooms) {
    const box = el('div', { className: 'ft-room' })
    const nm = el('input', { type: 'text', value: r.name, title: 'Tên phòng' })
    nm.addEventListener('change', () => { ft_rooms().find((x) => x.id === r.id).name = nm.value.trim(); ft_done() })
    const color = (k, vi) => {
      const i = el('input', { type: 'color', value: r[k], title: 'Màu ' + vi })
      i.addEventListener('change', () => { ft_rooms().find((x) => x.id === r.id)[k] = i.value; ft_done() })
      return el('label', { textContent: vi + ' ' }).appendChild(i).parentNode
    }
    const num = (k, vi) => {
      const i = el('input', { type: 'number', min: 3, max: 40, step: 1, value: r[k], title: vi + ' (ô)' })
      i.addEventListener('change', () => { ft_rooms().find((x) => x.id === r.id)[k] = ft_clamp(Math.round(+i.value) || 3, 3, 40); ft_done() })
      return el('label', { textContent: vi + ' ' }).appendChild(i).parentNode
    }
    box.append(row(nm, ...(L.rooms.length > 1 ? [Object.assign(ft_btn('trash', null, 'Xoá phòng (thành viên về phòng đầu)', () => ft_deleteRoom(r.id), '✕'), { className: 'btn btn-icon danger' })] : [])),
      row(color('floor', 'Sàn'), color('wall', 'Tường'), num('w', 'Rộng'), num('d', 'Sâu')))
    const mem = el('div', { className: 'row' })
    for (const id of r.members) {
      const s = opts(el('select', { title: 'Chuyển ' + name(id) + ' sang phòng khác' }))
      s.value = r.id
      s.addEventListener('change', () => ft_moveToRoom(id, s.value))
      mem.append(row(el('span', { textContent: name(id) }), s))
    }
    if (!r.members.length) mem.append(el('span', { className: 'muted', textContent: 'Chưa có thành viên' }))
    box.append(mem)
    p.append(box)
  }

  // PLAN 10.7 B: rebuild the default zones (one floor, a work zone per project + open space). Two-step, no confirm().
  const zb = ft_btn('users', 'Chia khu theo project', 'Làm lại bố cục: mỗi project một khu làm việc + open space chung (xoá bố cục tự sắp)', () => {
    if (!zb.dataset.armed) {
      zb.dataset.armed = '1'; zb.classList.add('danger'); zb.lastChild.textContent = 'Bấm lần nữa để làm lại bố cục'
      setTimeout(() => { if (zb.isConnected) ft_renderRooms() }, 4000)
      return
    }
    delete c.rooms; delete c.furniture
    ft_markDirty(); ft_renderRooms()
  })
  p.append(row(zb))
  p.append(row(ft_btn('plus', 'Thêm phòng', 'Thêm phòng trống bên phải', () => { ft_addRoom('Phòng mới'); ft_done() }),
    ft_btn('users', 'Chia theo workspace', 'Mỗi workspace một phòng', ft_byWorkspace)))
  if (L.rooms.length > 1) {
    const a = opts(el('select', { title: 'Phòng giữ lại' })), b = opts(el('select', { title: 'Phòng ghép vào' }))
    b.selectedIndex = 1
    p.append(el('h4', { textContent: 'Ghép phòng' }), row(b, el('span', { textContent: '→' }), a,
      ft_btn('merge', 'Ghép', 'Ghép phòng bên trái vào phòng bên phải', () => ft_mergeRooms(a.value, b.value))))
  }
  const src = opts(el('select', { title: 'Phòng cần tách' })), picks = el('div', { className: 'row' })
  const fill = () => {
    picks.textContent = ''
    for (const id of L.rooms.find((r) => r.id === src.value)?.members ?? []) {
      const cb = el('input', { type: 'checkbox', value: id })
      picks.append(el('label').appendChild(cb).parentNode); cb.after(' ' + name(id))
    }
  }
  src.addEventListener('change', fill); fill()
  p.append(el('h4', { textContent: 'Tách phòng' }), row(src), picks,
    row(ft_btn('split', 'Tách ra phòng mới', 'Thành viên đã chọn sang phòng mới bên phải', () =>
      ft_splitRoom(src.value, [...picks.querySelectorAll('input:checked')].map((x) => x.value)))))

  // PLAN 10.14: office-wide default avatar (robot unless chosen); only written when the user picks one
  if (typeof SPECIES === 'object' && SPECIES) {
    const sel = el('select', { title: 'Avatar mặc định cho agent chưa chọn avatar riêng' })
    for (const [id, vi] of ft_avatarOpts()) sel.append(new Option(vi, id, false, id === (c.defaultSpecies ?? 'robot')))
    sel.addEventListener('change', () => { if (sel.value === 'robot') delete c.defaultSpecies; else c.defaultSpecies = sel.value; ft_markDirty() })
    p.append(el('h4', { textContent: 'Avatar mặc định' }), row(sel))
  }
  // PLAN 10.16: status-bubble pictures, named by state (lam-viec1.jpg, suy-nghi2.png, huy3.jpeg, …)
  const file = el('input', { type: 'file', accept: 'image/*', multiple: true, style: 'display:none' })
  file.addEventListener('change', () => { ft_importBubbles([...file.files]); file.value = '' })
  p.append(el('h4', { textContent: 'Ảnh bong bóng trạng thái' }),
    el('p', { className: 'muted', textContent: 'Tên file quyết định trạng thái: ' + BUBBLE_KEYS.join(', ') + ' (vd. lam-viec1.jpg). Chọn nhiều file, dán hoặc kéo-thả vào đây / vào văn phòng.' }),
    row(ft_btn('image', 'Nhập ảnh bong bóng', 'Chọn nhiều ảnh', () => file.click()), file))
  for (const [key, ids] of Object.entries(c.bubbles ?? {})) {
    const r = row(el('span', { textContent: (ft_BUBBLE_VI[key] ?? key) + ' ' }))
    for (const id of ids) {
      const src = ft_imgSrc(id)
      if (!src) continue
      const im = el('img', { src, alt: key, title: 'Bấm để xoá ảnh này' })
      im.style.cssText = 'width:36px;height:36px;object-fit:contain;border-radius:6px;cursor:pointer;background:#0002'
      im.addEventListener('click', () => ft_removeBubble(key, id))
      r.append(im)
    }
    p.append(r)
  }
  p.append(el('h4', { textContent: 'Logo văn phòng' }), row(ft_btn('image', c.logo ? 'Đổi logo' : 'Chọn logo', 'Logo treo trên tường sau phòng đầu', async () => {
    const url = await pickImage(192), id = url && ft_addImage(url)
    if (!id) return
    const old = c.logo
    c.logo = id
    for (const f of c.furniture ?? []) if (f.type === 'logo' && (!f.img || f.img === old)) f.img = id
    ft_markDirty(); ft_renderRooms()
  }), ...(c.logo ? [ft_btn('trash', 'Xoá logo', 'Gỡ logo', () => {
    for (const f of c.furniture ?? []) if (f.type === 'logo' && f.img === c.logo) delete f.img
    delete c.logo; ft_markDirty(); ft_renderRooms()
  })] : [])))
}
