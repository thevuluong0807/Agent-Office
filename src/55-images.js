// Chủ sở hữu: Feature-Agent. pickImage, imageOf, pruneImages (+ ft_addImage).
// CSP chỉ cho img-src data: → không dùng URL.createObjectURL. Nguồn ảnh: chọn file, dán (Ctrl+V), kéo-thả.

const ft_IMG_MAX = 1.5e6 // total chars of config.images
const ft_imgCache = new Map() // id -> { src, img }
let ft_imgLoads = 0 // bumps when an image finishes loading → static layer rebakes

/** Opens the image card; resolves with a webp data: URL scaled to maxPx on the long side, or null. */
function pickImage(maxPx) {
  const card = $('ft-img'), file = $('ft-img-file')
  return new Promise((resolve) => {
    const done = (v) => {
      card.style.display = 'none'
      document.removeEventListener('paste', onPaste)
      card.ondrop = card.ondragover = file.onchange = $('ft-img-cancel').onclick = null
      file.value = ''
      resolve(v)
    }
    const take = async (blob) => {
      if (!blob || !/^image\//.test(blob.type)) return setStatus('Không phải ảnh')
      try { done(await ft_shrink(blob, maxPx)) } catch (e) { setStatus('Không đọc được ảnh: ' + (e?.message ?? e)) }
    }
    const onPaste = (e) => take([...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'))?.getAsFile())
    document.addEventListener('paste', onPaste)
    card.ondragover = (e) => e.preventDefault()
    card.ondrop = (e) => { e.preventDefault(); take(e.dataTransfer?.files?.[0]) }
    file.onchange = () => take(file.files?.[0])
    $('ft-img-cancel').onclick = () => done(null)
    card.style.display = 'block'
  })
}

/** Image blob → webp data: URL, long side ≤ maxPx, aspect kept (alpha kept). */
async function ft_shrink(blob, maxPx) {
  const bmp = await createImageBitmap(blob), k = Math.min(1, maxPx / Math.max(bmp.width, bmp.height))
  const cv = document.createElement('canvas')
  cv.width = Math.max(1, Math.round(bmp.width * k)); cv.height = Math.max(1, Math.round(bmp.height * k))
  cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height)
  return cv.toDataURL('image/webp', 0.8)
}

// ---------- status-bubble pictures (PLAN 10.16) ----------
const BUBBLE_KEYS = ['huy', 'can-duyet', 'cho-ban', 'lap-ke-hoach', 'suy-nghi', 'lam-viec', 'xong', 'ranh-roi']
const ft_BUBBLE_VI = { huy: 'Huỷ / lỗi', 'can-duyet': 'Cần duyệt', 'cho-ban': 'Chờ bạn', 'lap-ke-hoach': 'Lập kế hoạch', 'suy-nghi': 'Suy nghĩ', 'lam-viec': 'Làm việc', xong: 'Xong', 'ranh-roi': 'Rảnh rỗi' }
/** File name → bubble key: drop the extension, strip accents (đ → d), lowercase, spaces/_ → '-', drop trailing
 *  digits / '-' / '_' / spaces, then the longest key it starts with ('lap-ke-hoach-1.jpg' → 'lap-ke-hoach'). */
function ft_bubbleKeyOf(name) {
  const n = String(name).replace(/\.[^.]+$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd')
    .toLowerCase().replace(/[\s_]+/g, '-').replace(/[-\d\s_]+$/, '')
  return BUBBLE_KEYS.filter((k) => n.startsWith(k)).sort((a, b) => b.length - a.length)[0] ?? null
}
/** Imports many image files into config.bubbles; returns { added: {key: n}, bad: [names] }. One commit. */
async function ft_importBubbles(files) {
  if (readOnly || !office) return { added: {}, bad: [] }
  const c = office.config, added = {}, bad = []
  ft_ownBubbles()
  for (const f of files) {
    const key = f && /^image\//.test(f.type) ? ft_bubbleKeyOf(f.name) : null
    if (!key) { bad.push(f?.name ?? '?'); continue }
    let url
    try { url = await ft_shrink(f, 160) } catch { bad.push(f.name); continue }
    const id = ft_addImage(url)
    if (!id) break // over the 1,5 MB budget (status already says so)
    ;((c.bubbles ??= {})[key] ??= []).push(id)
    added[key] = (added[key] ?? 0) + 1
  }
  const n = Object.values(added).reduce((a, b) => a + b, 0)
  if (n) ft_markDirty()
  setStatus(`Ảnh bong bóng: +${n}` + (bad.length ? ` · không khớp tên: ${bad.join(', ')}` : ''))
  if ($('ft-rooms').style.display === 'block') ft_renderRooms()
  return { added, bad }
}
function ft_removeBubble(key, id) {
  const wasDefault = typeof id === 'string' && id.startsWith('def:'), idx = office.config.bubbles?.[key]?.indexOf(id) ?? -1
  ft_ownBubbles()
  const list = office.config.bubbles?.[key]
  if (!list) return
  office.config.bubbles[key] = list.filter((x, i) => (wasDefault ? i !== idx : x !== id))
  if (!office.config.bubbles[key].length) delete office.config.bubbles[key]
  if (!Object.keys(office.config.bubbles).length) { delete office.config.bubbles; office.config.bubblesDefault = false } // all gone: don't bring the built-ins back
  ft_markDirty(); ft_renderRooms()
}

/** Stores a data: URL in config.images; returns its id, or null (and a status) if over budget. */
function ft_addImage(url) {
  const imgs = (office.config.images ??= {})
  pruneImages()
  const used = Object.values(imgs).reduce((n, s) => n + s.length, 0)
  if (used + url.length > ft_IMG_MAX) { setStatus(`Ảnh quá lớn: tổng ảnh vượt ${(ft_IMG_MAX / 1e6).toFixed(1)} MB`); return null }
  const id = ft_uid('i')
  imgs[id] = url
  return id
}

/** Data URL of an image id: config.images, or a built-in default bubble 'def:<key>:<i>' (PLAN 10.17). */
function ft_imgSrc(id) {
  if (typeof id === 'string' && id.startsWith('def:')) { const [, k, i] = id.split(':'); return window.DEFAULT_BUBBLES?.[k]?.[+i]?.src ?? null }
  return id ? office?.config?.images?.[id] ?? null : null
}
/** First user change to bubbles: copy the built-in set into the file (images + config.bubbles), keeping order. */
function ft_ownBubbles() {
  const c = office.config
  if (Object.prototype.propertyIsEnumerable.call(c, 'bubbles') || !c.bubbles) return
  const v = c.bubbles, own = {}
  delete c.bubbles
  for (const [k, ids] of Object.entries(v)) own[k] = ids.map((id) => (id.startsWith('def:') ? ft_addImage(ft_imgSrc(id)) : id)).filter(Boolean)
  c.bubbles = own
}

function imageOf(id) {
  const src = ft_imgSrc(id)
  if (!src) return null
  let e = ft_imgCache.get(id)
  if (!e || e.src !== src) { e = { src, img: new Image() }; e.img.onload = () => ft_imgLoads++; e.img.src = src; ft_imgCache.set(id, e) }
  return e.img.complete && e.img.naturalWidth ? e.img : null
}

/** Drops images nothing references (furniture, logo, avatars, skins). */
function pruneImages() {
  const c = office?.config, imgs = c?.images
  if (!imgs) return
  const used = new Set([c.logo, ...Object.values(c.avatars ?? {}), ...Object.values(c.skins ?? {}), ...Object.values(c.bubbles ?? {}).flat(), ...(c.furniture ?? []).map((f) => f.img)])
  for (const id of Object.keys(imgs)) if (!used.has(id)) { delete imgs[id]; ft_imgCache.delete(id) }
}
