// Chủ sở hữu: Design-Agent. drawFace(ctx, species, expr, t, opts?) — mặt meme vẽ lên canvas 256² làm texture cho mảnh cầu
// phía trước đầu (phi ±1,0 rad, theta 0,22π..0,78π). Dùng lại bộ vẽ mắt/miệng/lông mày 2D (ds_eye, ds_mouth, ds_brow,
// ds_accentFace, SPECIES, ds_EXPR của src/25-mascot.js — biến toàn cục) để biểu cảm giống hệt 2D và bám 9.11.
// opts = { personality, pal, eyesOver, look } (tuỳ chọn). Toạ độ vẽ = toạ độ đầu 2D (px, tâm đầu = 0,0), phóng K lần.
export const FACE_K = 9.5

/** Robot visor eyes (PLAN 10.14): glowing pixel shapes per expression on a transparent 256×128 canvas. blink = squeeze. */
export function drawRobotEyes(ctx, expr = 'neutral', blink = false) {
  const W = 256, H = 128, px = 11, col = expr === 'rage' || expr === 'angry' ? '#ffb3a8' : '#c9f6ff'
  ctx.clearRect(0, 0, W, H); ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 12
  const cell = (cx, cy, pts) => { for (const [x, y] of pts) ctx.fillRect(cx + x * px, cy + y * px, px - 1, px - 1) }
  const grid = (rows) => { const out = []; rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '#') out.push([x, y]) })); return out }
  const SH = {
    neutral: ['##', '##', '##', '##'], happy: ['.##.', '#..#'], laugh: ['.##.', '#..#'], angry: ['#...', '.#..', '..##'], rage: ['#...', '.#..', '..##'],
    sad: ['####', '.#.#', '.#.#'], cry: ['####', '.#.#', '.#.#', '.#.#'], tired: ['####'], sleep: ['####'], smug: ['####', '####'],
    shock: ['.##.', '#..#', '#..#', '.##.'], focus: ['###', '###'], proud: ['..#..', '#####', '.###.', '.#.#.'], scheme: ['####', '..##'],
  }
  let shp = grid(blink ? ['####'] : SH[expr] ?? SH.neutral)
  const w = Math.max(...shp.map((p) => p[0])) + 1, h = Math.max(...shp.map((p) => p[1])) + 1
  for (const side of [-1, 1]) {
    let pts = shp
    if (!blink && (expr === 'angry' || expr === 'rage' || expr === 'scheme') && side > 0) pts = shp.map(([x, y]) => [w - 1 - x, y]) // mirror: > <
    const cx = W / 2 + side * 58 - (w * px) / 2, cy = H / 2 - (h * px) / 2 + (expr === 'smug' && side > 0 ? -px : 0)
    cell(cx, cy, pts)
  }
  if (expr === 'laugh') cell(W / 2 - 2 * px, H / 2 + 3 * px, grid(['#...#', '.###.']))
  if (expr === 'cry' && !blink) { ctx.fillStyle = '#7fd0ff'; cell(W / 2 - 52 - px, H / 2 + 2.5 * px, grid(['#', '#'])); cell(W / 2 + 52, H / 2 + 2.5 * px, grid(['#', '#'])) }
  ctx.shadowBlur = 0
} // canvas px per 2D head px
const FACE_C = 128

const MILD = new Set(['neutral', 'angry', 'focus', 'smug', 'tired', 'scheme', 'proud', 'happy'])
/** Mouth style actually used for (species, expr, personality) — mascot.mjs uses it to show 3D mouth parts. */
export function resolveMouth(species, expr, personality) {
  const S = SPECIES?.[species], E = ds_EXPR?.[expr] ?? {}
  if (!S) return null
  if (S.real && MILD.has(expr) && !(expr === 'happy' && species !== 'screamcat')) return S.mouth
  const P = ds_PBY?.get(personality)
  return E.mouth ?? (!S.real && ['tongue', 'buck', 'o', 'open', 'wavy'].includes(P?.mouth) ? P.mouth : S.mouth)
}

/** opts.part: undefined = whole face; 'upper' = no muzzle/nose/mouth/whiskers (those are 3D or on the muzzle decal);
 *  'mouth' = only the mouth, centred, for the small decal on a 3D muzzle. */
export function drawFace(ctx, species, expr, t = 0, opts = {}) {
  ctx.clearRect(0, 0, 256, 256)
  if (typeof SPECIES === 'undefined' || typeof ds_eye !== 'function') return
  const S = SPECIES[species] ?? SPECIES.mochi, pal = opts.pal ?? S.palette
  // real-animal memes (9.11) keep their signature face on mild expressions; only strong ones change it
  const E0 = ds_EXPR[expr] ?? ds_EXPR.neutral, E = S.real && MILD.has(expr) ? { ...E0, eyes: expr === 'happy' && species !== 'screamcat' ? E0.eyes : undefined, mouth: expr === 'happy' && species !== 'screamcat' ? E0.mouth : undefined } : E0
  const P = (typeof ds_PBY !== 'undefined' && ds_PBY.get(opts.personality)) || PERSONALITIES[0]
  const prev = ds_g
  ds_g = ctx
  const part = opts.part
  if (part === 'mouth') {
    ctx.save(); ctx.translate(FACE_C, FACE_C + 24); ctx.scale(19, 19); ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    try { const m = resolveMouth(species, expr, opts.personality); const P0 = ds_PBY?.get(opts.personality) ?? PERSONALITIES[0]; if (m && m !== 'scream') ds_mouth(m === 'teeth' ? 'smile' : m, 0, 0, 1, t, pal.fur) } finally { ctx.restore(); ds_g = prev }
    return
  }
  ctx.save(); ctx.translate(FACE_C, FACE_C - 3.5 * FACE_K); ctx.scale(FACE_K, FACE_K); ctx.lineCap = 'round'; ctx.lineJoin = 'round' // features raised: the chin sinks into the collar in 3D
  try {
    const [rx] = S.head, my = S.muzzle ? S.muzzle[2] : 5
    if (S.mark === 'stripes') for (let i = -1; i <= 1; i++) ds_curve(i * 3.6, -8.7, i * 3.9, -7.4, i * 3.3, -6, pal.patch, 2.2) // whole stripe inside the decal (top edge = −10)
    if (E.tint === 'rage') { ctx.fillStyle = '#ff3b3b38'; ctx.beginPath(); ctx.ellipse(0, 0, rx, 15, 0, 0, 7); ctx.fill() }
    if (S.cheeks) for (const sd of [-1, 1]) { ctx.fillStyle = 'rgba(255,240,220,0.22)'; ctx.beginPath(); ctx.ellipse(sd * 10, 6, 7, 5, 0, 0, 7); ctx.fill() }
    if (S.muzzle && !part) { ctx.fillStyle = pal.muzzle; ctx.beginPath(); ctx.ellipse(0, S.muzzle[2], S.muzzle[0], S.muzzle[1], 0, 0, 7); ctx.fill() }
    if (pal.nose && !S.snout && !part) {
      const ny = S.muzzle ? my - 2.6 : 2.6, cat = species.endsWith('cat'), w = cat ? 1.9 : 2.9
      ctx.beginPath(); ctx.moveTo(-w, ny - 1.2); ctx.quadraticCurveTo(0, ny - (cat ? 2 : 2.6), w, ny - 1.2); ctx.quadraticCurveTo(0, ny + (cat ? 1.4 : 2.2), -w, ny - 1.2)
      ctx.fillStyle = pal.nose; ctx.fill(); ds_ell(-0.8, ny - 1.5, 0.9, 0.5, '#ffffffaa', 0)
    }
    if (S.whiskers && !part) { // white on dark fur, soft grey on light fur (screamcat); starts from the muzzle edge
      const f = parseInt((pal.fur ?? '#888').slice(1, 7), 16), lum = ((f >> 16) * 0.3 + ((f >> 8) & 255) * 0.59 + (f & 255) * 0.11) / 255, wc = lum > 0.8 ? 'rgba(150,135,128,0.9)' : 'rgba(255,255,255,0.9)'
      for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) ds_curve(sd * 5, my - 1 + i * 1.5, sd * 10.5, my - 1.4 + i * 1.8, sd * 15.5, my - 2 + i * 2.6, wc, 0.5)
    }
    // eyes (frog eyes are 3D domes; pig eyes hidden under its 3D shades unless the expression needs them)
    let eyes = typeof ds_eyeStyle === 'function' ? ds_eyeStyle(P, { species, pal }, expr, opts.eyesOver ?? null) : S.eyes
    if (eyes && S.real && MILD.has(expr) && !opts.eyesOver) eyes = E.eyes ?? S.eyes
    const ex = S.eyeX ?? 7, ey = S.eyeY ?? -1.5
    let lx = 0, ly = 0
    if (typeof ds_look === 'function' && opts.look) { const v = ds_look({ look: opts.look, face: 1 }); lx = v[0]; ly = v[1] }
    if (eyes && species !== 'frog' && !opts.no3dEyes) for (const side of [-1, 1]) ds_eye(side * ex, ey, eyes, side, P, t, lx + (eyes === 'side' ? 1.6 : 0), ly, pal.fur)
    if (S.tears && eyes !== 'cry' && species !== 'frog') for (const side of [-1, 1]) { const x = side * (ex + 3.4); ctx.beginPath(); ctx.moveTo(x, ey + 2); ctx.quadraticCurveTo(x + side * 1.8, ey + 5.5, x, ey + 6.5); ctx.quadraticCurveTo(x - side * 1.8, ey + 5.5, x, ey + 2); ctx.fillStyle = '#9fd8ff'; ctx.fill() }
    if (expr === 'cry' && species !== 'frog') for (const sd of [-1, 1]) { const x = sd * ex; ctx.beginPath(); ctx.moveTo(x - 2, ey + 2); ctx.quadraticCurveTo(x - sd * 3, ey + 9, x - sd, ey + 15); ctx.lineTo(x + sd * 1.5 + 2.2, ey + 15); ctx.quadraticCurveTo(x + sd, ey + 8, x + 2.4, ey + 2); ctx.fillStyle = 'rgba(143,208,255,0.85)'; ctx.fill() }
    const brows = S.real && MILD.has(expr) ? null : E.brows ?? (P.brows === 'thick' && !S.real ? 'thick' : null)
    if (brows && species !== 'frog') for (const side of [-1, 1]) ds_brow(side * ex, ey - 7, brows, side, '#3a2a22')
    if (P.blush || E.blush || S.blush) for (const sd of [-1, 1]) ds_ell(sd * 11, 4.6, 3.4, 2, 'rgba(255,138,154,0.45)', 0)
    if (!S.real && !['bigglasses', 'headband', 'nightcap', 'sprout', 'ahoge', 'sweat'].includes(P.accent)) ds_accentFace(P.accent, P, 0, pal.fur, pal.shade, 0)
    // mouth
    let mouth = E.mouth ?? (!S.real && ['tongue', 'buck', 'o', 'open', 'wavy'].includes(P.mouth) ? P.mouth : S.mouth)
    if (P.amp < 0.7 && !S.real && (mouth === 'open' || mouth === 'smile')) mouth = 'gentle'
    const mY = S.snout ? 11 : S.muzzle ? my + 2.6 : 6.6
    if (part || (opts.skipScream && mouth === 'scream')) {} else if (mouth === 'teeth') ds_curve(-3.4, mY - 0.6, 0, mY + 1.6, 3.4, mY - 0.6, '#3a2a22', 1.5)
    else ds_mouth(mouth, 0, mY, Math.min(1.3, 0.75 + P.amp * 0.3), t, pal.fur)
    if (!part && species === 'beaver' && !['open', 'O', 'shout', 'wail', 'grin', 'tongue', 'scream'].includes(mouth)) { ctx.beginPath(); ctx.rect(-3.1, mY + 0.2, 3, 4.8); ctx.rect(0.1, mY + 0.2, 3, 4.8); ctx.fillStyle = '#fffdf6'; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 0.6; ctx.stroke() }
    if (E.extra === 'snot') ds_ell(-3, my + 1, 2.6, 2.6, 'rgba(191,230,255,0.6)', 0.8)
  } finally { ctx.restore(); ds_g = prev }
}
