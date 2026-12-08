// Chủ sở hữu: Feature-Agent. Toolbar, panel Thành viên, card chi tiết, nhật ký.

// ---------- toolbar ----------
function syncBar() {
  const c = office?.config ?? {}
  if (document.activeElement !== $('name')) $('name').value = c.name ?? ''
  // unset (or the old beige/blue defaults) = night palette, as Design draws it
  const fl = c.theme?.floor, wl = c.theme?.wall
  $('floor').value = !fl || ft_OLD_FLOOR.has(fl) ? '#77695f' : fl
  $('wall').value = !wl || ft_OLD_WALL.has(wl) ? '#5f5452' : wl
  for (const id of ['name', 'pick', 'floor', 'wall']) $(id).disabled = !office || readOnly
  ft_syncTools()
  const agents = office?.live?.agents
  if (!office) setStatus('File không phải .office hợp lệ')
  else if (!agents) setStatus('Chưa có dữ liệu agent: file .office phải nằm trong thư mục workspace (sâu tối đa 2 cấp)')
  else if (office.live.saved === false) setStatus(`${members().length} agent · file chưa đặt tên: chỉnh sửa chỉ giữ tạm tới khi đóng (Orca lưu thành .md). Muốn lưu: tạo file <tên>.office trong cây thư mục rồi mở nó`)
  else setStatus(`${members().length} agent · cập nhật ${new Date(office.live.updatedAt).toLocaleTimeString()}` + (ft_saved ? '' : ' · Ctrl+S để lưu lựa chọn'))
}
const ft_OLD_FLOOR = new Set(['#d8c6a5', '#5d535b', '#77695f']), ft_OLD_WALL = new Set(['#8fa3b8', '#4a4552', '#5f5452']) // = "not set"
function setStatus(s) { const el = $('status'); el.textContent = s; el.title = s } // title: full text when narrow bars ellipsize

/** Button with Design's icon; icon-only buttons fall back to `alt` text while icon() is empty. */
function ft_btn(ic, text, title, onClick, alt) {
  const b = document.createElement('button'), svg = typeof icon === 'function' ? icon(ic) : ''
  b.className = 'btn' + (text ? '' : ' btn-icon'); b.title = title ?? text
  b.innerHTML = svg
  const label = text ?? (svg ? '' : alt ?? '')
  if (label) { const l = document.createElement('span'); l.className = text && svg ? 'ft-lbl' : ''; l.textContent = label; b.append(l) }
  b.addEventListener('click', onClick)
  return b
}
/** Shows one right-hand card (detail / edit / rooms) at a time; null hides them all. */
function ft_showRight(id) {
  for (const k of ['detail', 'ft-rooms']) if (k !== id) $(k).style.display = 'none'
  if (id) $(id).style.display = 'block'
}

const ft_LIGHT = { auto: ['sun', 'Tự động'], day: ['sun', 'Ngày'], night: ['moon', 'Đêm'] }
const ft_FILTERS = [['all', 'Tất cả'], ['working', 'Đang làm'], ['blocked', 'Cần duyệt'], ['waiting', 'Chờ bạn'], ['done', 'Xong']]
let ft_filter = 'all'
const ft_tool = {} // toolbar buttons by key

function ft_buildTools() {
  const t = $('tools')
  t.textContent = ''
  // PLAN 10.17: colour outside the office ("Nền"), next to Sàn/Tường
  const bg = document.createElement('label'); bg.className = 'swatch'; bg.title = 'Màu nền ngoài văn phòng'
  bg.append('Nền ', ft_tool.outside = Object.assign(document.createElement('input'), { type: 'color', id: 'ft-outside' }))
  ft_tool.outside.addEventListener('change', () => { office.config.theme.outside = ft_tool.outside.value; ft_markDirty() })
  t.append(bg)
  const sep = () => { const s = document.createElement('span'); s.className = 'ft-sep'; t.append(s) }
  t.append(ft_tool.edit = ft_btn('layout', 'Sắp xếp', 'Sắp xếp bàn ghế, đồ đạc (Esc để thoát)', () => ft_setEdit(!ft_editing)),
    ft_tool.rooms = ft_btn('room', 'Phòng', 'Quản lý phòng: thêm, ghép, tách, chia theo workspace', () => ft_toggleRooms()))
  const v = $('ft-view') // floating view controls (bottom-right): status filter + zoom
  v.textContent = ''
  for (const [k, vi] of ft_FILTERS) {
    const c = document.createElement('button')
    c.className = 'chip' + (k === ft_filter ? ' on' : ''); c.textContent = vi; c.title = 'Lọc: ' + vi + ' (người khác vẽ mờ)'; c.dataset.f = k
    c.addEventListener('click', () => { ft_filter = k; for (const x of v.querySelectorAll('.chip')) x.classList.toggle('on', x.dataset.f === k) })
    v.append(c)
  }
  const s2 = document.createElement('span'); s2.className = 'ft-sep'; v.append(s2)
  v.append(ft_btn('zoom-out', null, 'Thu nhỏ', () => ft_zoomBy(1 / 1.25), '−'),
    ft_btn('zoom-in', null, 'Phóng to (hoặc lăn chuột)', () => ft_zoomBy(1.25), '+'),
    ft_btn('fit', null, 'Vừa khung (bấm lần nữa: xem toàn cảnh · bấm đúp: về góc nhìn mặc định)', () => ft_fitView(), '⤢'))
  const fitBtn = v.lastChild
  fitBtn.addEventListener('dblclick', () => { if (ft_3d) O3D.setYaw(Math.PI / 4) })
  if (ft_3d) v.append(ft_btn('rotate-left', null, 'Xoay góc nhìn sang trái 90° (Q)', () => ft_turn(-1), '↺'),
    ft_btn('rotate-right', null, 'Xoay góc nhìn sang phải 90° (E)', () => ft_turn(1), '↻'))
  sep()
  t.append(ft_tool.light = ft_btn('sun', 'Tự động', 'Ánh sáng: tự động theo giờ / ngày / đêm', () => {
    const order = ['auto', 'day', 'night'], cur = office.config.theme.light ?? 'night'
    office.config.theme.light = order[(order.indexOf(cur) + 1) % 3]
    ft_syncTools(); ft_markDirty()
  }))
}
/** Background outside the office: theme.outside, else night navy → light sky by the light level (PLAN 10.17). */
function ft_outsideColor() {
  const o = office?.config?.theme?.outside
  if (o) return o
  const k = ft_3d && O3D.lightLevel ? O3D.lightLevel() : office?.config?.theme?.light === 'day' ? 0 : 1
  const a = [0x0b, 0x10, 0x18], b = [0xb7, 0xc4, 0xd3]
  return '#' + a.map((v, i) => Math.round(b[i] + (v - b[i]) * k).toString(16).padStart(2, '0')).join('')
}
function ft_syncTools() {
  if (!ft_tool.light) return
  const off = !office || readOnly
  ft_tool.edit.disabled = ft_tool.rooms.disabled = ft_tool.light.disabled = ft_tool.outside.disabled = off
  ft_tool.outside.value = office?.config?.theme?.outside ?? '#0b1018'
  ft_tool.edit.classList.toggle('on', ft_editing)
  ft_tool.rooms.classList.toggle('on', $('ft-rooms').style.display === 'block')
  const [ic, vi] = ft_LIGHT[office?.config?.theme?.light ?? 'night'] ?? ft_LIGHT.night // night is the style default
  const svg = typeof icon === 'function' ? icon(ic) : ''
  ft_tool.light.innerHTML = svg
  const l = document.createElement('span'); l.className = svg ? 'ft-lbl' : ''; l.textContent = vi; ft_tool.light.append(l)
  ft_tool.light.title = 'Ánh sáng: ' + vi + ' (bấm để đổi Tự động / Ngày / Đêm)'
  if (off && ft_editing) ft_setEdit(false)
}

function ft_initUI() {
  ft_buildTools()
  $('name').addEventListener('change', () => { office.config.name = $('name').value.trim() || 'Văn phòng'; ft_markDirty() })
  for (const k of ['floor', 'wall']) $(k).addEventListener('change', () => { office.config.theme[k] = $(k).value; ft_markDirty() })
  $('pick').addEventListener('click', () => {
    const m = $('members')
    m.style.display = m.style.display === 'block' ? 'none' : 'block'
    if (m.style.display === 'block') renderMembers()
  })
}

/** Turn the 3D view by ±90° (Q/E, ↺/↻), animated; a view setting, never written to the file. */
function ft_turn(sign) { O3D.setYaw(O3D.getYaw() + sign * Math.PI / 2) }

// ---------- members panel ----------
let ft_lastMembersKey = '', ft_lastDetailKey = '', ft_lastLogKey = ''
function ft_membersKey() {
  return JSON.stringify([(office?.live?.agents ?? []).filter((a) => !a.parent).map((a) => [a.id, a.title, a.workspace]), office?.config?.members])
}
function ft_detailKey() {
  const ag = office?.live?.agents ?? [], a = ag.find((x) => x.id === selected)
  const act = a && typeof animPose === 'function' ? animPose(a.id)?.activity : null
  return JSON.stringify([a, ag.filter((x) => x.parent === selected).map((x) => [x.title, x.state]), act, readOnly, ft_cfgGen])
}
function renderMembers() {
  ft_lastMembersKey = ft_membersKey()
  const m = $('members'), all = (office?.live?.agents ?? []).filter((a) => !a.parent)
  const chosen = new Set(office.config.members)
  m.textContent = ''
  const h = document.createElement('h4')
  h.textContent = all.length ? 'Chọn tab CLI cho văn phòng này' : 'Chưa thấy agent nào đang chạy'
  m.append(h)
  let ws = null
  for (const a of all) {
    if (a.workspace !== ws) {
      ws = a.workspace
      const d = document.createElement('div'); d.className = 'ws'; d.textContent = ws ?? '—'; m.append(d)
    }
    const l = document.createElement('label'), cb = document.createElement('input'), dot = document.createElement('span')
    cb.type = 'checkbox'; cb.checked = chosen.has(a.id)
    dot.className = 'dot'; dot.style.background = colorOf(a.id)
    cb.addEventListener('change', () => {
      const set = new Set(office.config.members)
      cb.checked ? set.add(a.id) : set.delete(a.id)
      office.config.members = [...set]
      renderLog()
      ft_markDirty()
    })
    l.append(cb, dot, document.createTextNode(a.title))
    m.append(l)
  }
}

// ---------- detail card ----------
const ft_ACT_VI = { read: 'Đang đọc tài liệu', web: 'Đang tra cứu web', write: 'Đang viết code', run: 'Đang chạy lệnh',
  delegate: 'Đang giao việc', think: 'Đang suy nghĩ', idle: 'Đang nghỉ' }
function renderDetail() {
  const d = $('detail'), a = (office?.live?.agents ?? []).find((x) => x.id === selected)
  if (!a) { d.style.display = 'none'; selected = null; return }
  if (d.style.display === 'block' && d.contains(document.activeElement) && document.activeElement.tagName === 'SELECT') return // don't close an open dropdown
  ft_lastDetailKey = ft_detailKey()
  d.textContent = ''
  const h = document.createElement('h4'); h.textContent = a.title; d.append(h)
  const dl = document.createElement('dl')
  const row = (k, v) => { if (!v) return; const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; dl.append(dt, dd) }
  row('Workspace', a.workspace)
  row('Trạng thái', (STATE_VI[a.state] ?? a.state) + (a.state === 'done' && a.outcome ? ` (${a.outcome})` : ''))
  const act = typeof animPose === 'function' ? animPose(a.id)?.activity : null
  row('Hoạt động', ft_ACT_VI[act] ?? null)
  row('Tool', a.tool && a.state === 'working' ? a.tool + (a.toolInput ? '\n' + a.toolInput : '') : null)
  row('Yêu cầu', a.prompt)
  row('Trả lời', a.said)
  const subs = office.live.agents.filter((x) => x.parent === a.id)
  row('Subagent', subs.length ? subs.map((s) => `• ${s.title} — ${STATE_VI[s.state] ?? s.state}`).join('\n') : null)
  d.append(dl)
  if (!readOnly && office.config.members.includes(a.id)) ft_agentControls(d, a)
  ft_showRight('detail')
}

/** Card buttons: room, avatar, look, personality, leave. Config-only changes. */
function ft_agentControls(d, a) {
  const c = office.config, L = getLayout()
  const row = () => { const r = document.createElement('div'); r.className = 'row'; d.append(r); return r }
  const select = (title, opts, value, onChange) => {
    const s = document.createElement('select'); s.title = title
    for (const [v, t] of opts) s.append(new Option(t, v, false, v === value))
    s.addEventListener('change', () => onChange(s.value))
    return s
  }
  const r1 = row()
  r1.append(document.createTextNode('Phòng '), select('Chuyển phòng', L.rooms.map((r) => [r.id, r.name || 'Phòng']), L.roomOf(a.id), (v) => ft_moveToRoom(a.id, v)))
  const r2 = row(), av = c.avatars?.[a.id]
  r2.append(ft_btn('image', 'Ảnh đại diện', 'Chọn ảnh đại diện cho agent', async () => {
    const url = await pickImage(96), id = url && ft_addImage(url)
    if (id) { (c.avatars ??= {})[a.id] = id; ft_markDirty() }
  }))
  if (av) r2.append(ft_btn('trash', 'Xoá ảnh', 'Xoá ảnh đại diện', () => { delete c.avatars[a.id]; ft_markDirty(); renderDetail() }))
  r2.append(ft_btn('rotate', 'Đổi kiểu', 'Đổi kiểu nhân vật (tóc, áo, phụ kiện, da)', () => {
    const m = (c.mascot ??= {}), cur = m[a.id] ?? {}, rnd = (n, not) => { let v; do v = Math.floor(Math.random() * n); while (v === not && n > 1); return v }
    const ACC = ['none', 'glasses', 'headphones', 'cap', 'scarf']
    m[a.id] = { ...cur, hair: rnd(5, cur.hair), top: rnd(6, cur.top), acc: ACC[rnd(5, ACC.indexOf(cur.acc))], skin: rnd(4, cur.skin) }
    ft_markDirty()
  }))
  // own picture as the mascot (PLAN 9.11): per agent or per species; webp keeps alpha, ≤ 256 px
  const sp = ft_speciesOf(a), sk = c.skins ?? {}
  const pickSkin = (key) => async () => {
    const url = await pickImage(256), id = url && ft_addImage(url)
    if (id) { (c.skins ??= {})[key] = id; ft_markDirty(); renderDetail() }
  }
  const r3 = row()
  r3.append(ft_btn('image', 'Ảnh làm nhân vật', 'Dùng ảnh của bạn làm nhân vật cho agent này', pickSkin(a.id)))
  if (sp) r3.append(ft_btn('users', 'Áp cho cả loài', `Dùng ảnh làm nhân vật cho mọi agent loài ${(typeof SPECIES === 'object' && SPECIES?.[sp]?.vi) || sp}`, pickSkin(sp)))
  if (sk[a.id] || (sp && sk[sp])) r3.append(ft_btn('trash', 'Bỏ ảnh', sk[a.id] ? 'Bỏ ảnh nhân vật của agent này' : 'Bỏ ảnh nhân vật của cả loài', () => {
    delete c.skins[sk[a.id] ? a.id : sp]; ft_markDirty(); renderDetail()
  }))
  if (typeof PERSONALITIES !== 'undefined' && PERSONALITIES?.length) {
    const cur = c.mascot?.[a.id]?.personality ?? (typeof personalityOf === 'function' ? personalityOf(a) : '')
    row().append(document.createTextNode('Tính cách '), select('Tính cách nhân vật', PERSONALITIES.map((p) => [p.id, p.vi ?? p.id]), cur, (v) => {
      const m = (c.mascot ??= {}); m[a.id] = { ...m[a.id], personality: v }; ft_markDirty()
    }))
  }
  // PLAN 10.14: "Avatar" = Robot (default) + the 10 animals + "Ảnh của bạn" (skin, 9.11)
  if (typeof SPECIES === 'object' && SPECIES && Object.keys(SPECIES).length) {
    const own = c.skins?.[a.id] ? 'skin' : null
    const cur = own ?? (typeof speciesOf === 'function' ? speciesOf(a) : c.mascot?.[a.id]?.species ?? 'robot')
    const opts = ft_avatarOpts()
    opts.push(['skin', 'Ảnh của bạn…'])
    row().append(document.createTextNode('Avatar '), select('Avatar nhân vật (Robot mặc định)', opts, cur, (v) => {
      if (v === 'skin') return pickSkin(a.id)()
      const m = (c.mascot ??= {}); m[a.id] = { ...m[a.id], species: v }
      if (c.skins?.[a.id]) delete c.skins[a.id]
      ft_markDirty(); renderDetail()
    }))
  }
  const leave = ft_btn('close', 'Rời văn phòng', 'Bỏ agent khỏi văn phòng này (không dừng agent)', () => {
    c.members = c.members.filter((x) => x !== a.id)
    for (const r of c.rooms ?? []) r.members = (r.members ?? []).filter((x) => x !== a.id)
    selected = null; ft_markDirty(); renderDetail(); renderLog()
  })
  leave.classList.add('danger')
  row().append(leave)
}

/** Species id of an agent (config override, else Design's speciesOf), or '' before Design has species. */
function ft_speciesOf(a) {
  return office?.config?.mascot?.[a.id]?.species ?? (typeof speciesOf === 'function' ? speciesOf(a) : '') ?? ''
}

/** Avatar choices: robot first, then the animals (labels from SPECIES). */
function ft_avatarOpts() {
  const all = Object.entries(typeof SPECIES === 'object' && SPECIES ? SPECIES : {})
  return [...all.filter(([id]) => id === 'robot'), ...all.filter(([id]) => id !== 'robot')].map(([id, sp]) => [id, sp.vi ?? (id === 'robot' ? 'Robot' : id)])
}

// ---------- message log ----------
function ft_nameOf(pane, fallback) {
  const a = (office?.live?.agents ?? []).find((x) => x.id === pane)
  return a ? a.title : fallback ?? '?'
}
function renderLog() {
  const el = $('log'), ids = new Set(office?.config?.members ?? [])
  const rows = (office?.live?.messages ?? []).filter((m) => ids.has(m.from) || ids.has(m.to)).slice(-8).reverse()
  const lines = rows.map((m) => {
    const time = new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    return `${time} ${MSG_ICON[m.type] ?? '💬'} ${ft_nameOf(m.from, m.fromLabel)} → ${ft_nameOf(m.to, m.toLabel)} · ${MSG_VI[m.type] ?? m.type}: ${m.subject ?? ''}`
  })
  const key = lines.join('\n')
  if (key === ft_lastLogKey) return // unchanged: keep the DOM (and its scroll)
  ft_lastLogKey = key
  el.style.display = rows.length ? 'block' : 'none'
  el.textContent = ''
  for (const t of lines) { const d = document.createElement('div'); d.textContent = t; el.append(d) }
}
