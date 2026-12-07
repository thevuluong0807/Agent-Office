// Chủ sở hữu: Animation-Agent. sfx(name, {pan, gain}), sfxBind().
// Web Audio tổng hợp (oscillator + noise + envelope), không file ngoài. Mặc định TẮT (autoplay cần thao tác);
// nút #sound bật/tắt, lăn chuột trên nút đổi âm lượng (giữ trong bộ nhớ). Lỗi audio → nút về trạng thái tắt.
// sfx() phát NGAY ở audioCtx.currentTime trong frame gọi nó; tối đa 8 voice; typing gom ≥ 45 ms.
let an_ac = null, an_on = false, an_vol = 0.6, an_voices = 0, an_noise = null, an_lastType = 0
const an_sfxLog = [] // tên@frame của các sfx gần nhất (để chụp kiểm tra khớp frame)

function sfx(name, o) {
  if (!an_QUIET.has(name)) { an_sfxLog.push(name + '@f' + an_frame); if (an_sfxLog.length > 12) an_sfxLog.shift() }
  if (!an_on || !an_ac || an_voices >= 8 || an_ac.state !== 'running') return
  try { an_play(name, o?.pan ?? 0, (o?.gain ?? 1) * an_vol) } catch { /* không để âm thanh làm hỏng frame */ }
}

function an_play(name, pan, vol) {
  const ac = an_ac, t = ac.currentTime, R = Math.random
  if (name === 'typing') { if (t - an_lastType < 0.045) return; an_lastType = t }
  const out = ac.createGain(); out.gain.value = vol
  if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); out.connect(p).connect(ac.destination) } else out.connect(ac.destination)
  let end = t
  const env = (node, a, peak, d, t0) => {
    const e = ac.createGain()
    e.gain.setValueAtTime(0.0001, t0); e.gain.exponentialRampToValueAtTime(peak, t0 + a); e.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d)
    node.connect(e).connect(out); end = Math.max(end, t0 + a + d)
  }
  const noise = (type, f0, f1, q, a, peak, d, t0 = t) => {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter()
    s.buffer = an_noise; s.loop = true; f.type = type; f.Q.value = q
    f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(f1, t0 + a + d)
    s.connect(f); env(f, a, peak, d, t0); s.start(t0, R() * 0.9); s.stop(t0 + a + d + 0.02)
  }
  const tone = (type, f0, f1, a, peak, d, t0 = t) => {
    const o = ac.createOscillator()
    o.type = type; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + a + d)
    env(o, a, peak, d, t0); o.start(t0); o.stop(t0 + a + d + 0.02)
  }
  switch (name) {
    case 'thump': case 'slam': tone('sine', 150, 40, 0.004, 1, 0.24); tone('triangle', 95, 55, 0.002, 0.4, 0.09); noise('lowpass', 900, 200, 0.7, 0.002, 0.7, 0.12); break
    case 'paper-crumple': for (let i = 0; i < 7; i++) noise('bandpass', 2500 + R() * 2000, 1800, 1.5, 0.003, 0.25 + R() * 0.3, 0.03 + R() * 0.04, t + i * 0.05 + R() * 0.02); break
    case 'whoosh': noise('bandpass', 300, 1800, 1.2, 0.12, 0.45, 0.18); break
    case 'splat': noise('lowpass', 1800, 300, 0.8, 0.002, 0.9, 0.14); tone('sine', 260, 70, 0.002, 0.6, 0.12); break
    case 'paper-rustle': for (let i = 0; i < 10; i++) noise('highpass', 3000, 2500, 0.7, 0.01, 0.08 + R() * 0.1, 0.06, t + 0.15 + i * 0.07 + R() * 0.03); break
    case 'swish': noise('bandpass', 1200, 4500, 2, 0.04, 0.35, 0.14); break
    case 'knock': tone('sine', 300, 200, 0.002, 0.25, 0.04); break
    case 'tap': tone('sine', 520, 300, 0.002, 0.5, 0.06); noise('bandpass', 2000, 1500, 2, 0.001, 0.3, 0.03); break
    case 'door': noise('bandpass', 380, 720, 9, 0.06, 0.4, 0.4); tone('sine', 120, 60, 0.002, 0.5, 0.15, t + 0.45); break
    case 'pour': noise('bandpass', 700, 1100, 3, 0.08, 0.35, 0.8); for (let i = 0; i < 4; i++) tone('sine', 500 + R() * 400, 900, 0.005, 0.12, 0.05, t + 0.1 + i * 0.15); break
    case 'pop': tone('sine', 380, 950, 0.003, 0.6, 0.09); noise('highpass', 3000, 3000, 0.7, 0.001, 0.3, 0.04); break
    case 'sigh': noise('bandpass', 650, 300, 1.5, 0.25, 0.3, 0.7); break
    case 'typing': noise('bandpass', 3200 + R() * 900, 2800, 3, 0.001, 0.25, 0.025); break
    case 'tick': tone('square', 2200, 2000, 0.001, 0.08, 0.015); break
    case 'page': noise('highpass', 2200, 4000, 0.8, 0.03, 0.25, 0.18); break
    case 'pen': noise('bandpass', 5000, 3500, 2, 0.02, 0.12, 0.12); break
    case 'clack': tone('sine', 2400, 1800, 0.001, 0.5, 0.05); noise('bandpass', 3500, 2500, 4, 0.001, 0.45, 0.04); break // bi bida va
    case 'ding': tone('sine', 1760, 1750, 0.002, 0.35, 0.9); tone('sine', 2637, 2630, 0.002, 0.12, 0.6); break // lò vi sóng "ting"
    case 'fridge': noise('lowpass', 500, 300, 0.7, 0.02, 0.35, 0.18); tone('sine', 90, 70, 0.01, 0.2, 0.25); break // cửa tủ lạnh
    case 'chair': tone('sawtooth', 340, 420, 0.05, 0.03, 0.25); noise('bandpass', 900, 1300, 12, 0.05, 0.12, 0.25); break
    case 'ring': for (let i = 0; i < 2; i++) for (let j = 0; j < 6; j++) tone('square', j % 2 ? 1320 : 1180, j % 2 ? 1320 : 1180, 0.002, 0.08, 0.045, t + i * 0.55 + j * 0.05); break // 0.9: chuông điện thoại 2 hồi
    case 'ping': tone('sine', 880, 880, 0.002, 0.3, 0.12); tone('sine', 1320, 1320, 0.002, 0.3, 0.2, t + 0.1); break // 0.9: tin nhắn tới
    case 'chat': for (let i = 0; i < 3; i++) tone('triangle', 260 + R() * 160, 220 + R() * 120, 0.01, 0.06, 0.07, t + i * 0.09); break // 0.9: lầm bầm trò chuyện (rất nhỏ)
    default: tone('sine', 440, 440, 0.005, 0.3, 0.08)
  }
  an_voices++
  setTimeout(() => { an_voices--; try { out.disconnect() } catch {} }, (end - ac.currentTime) * 1000 + 80)
}

function sfxBind() {
  const b = typeof $ === 'function' ? $('sound') : null
  if (!b) return
  const paint = () => {
    b.classList.toggle('on', an_on); b.setAttribute('aria-pressed', String(an_on))
    b.title = (an_on ? 'Tắt âm thanh' : 'Bật âm thanh') + ` · âm lượng ${Math.round(an_vol * 100)}% (lăn chuột để chỉnh)`
  }
  paint()
  b.addEventListener('click', () => {
    try {
      if (!an_ac) {
        an_ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' })
        an_noise = an_ac.createBuffer(1, an_ac.sampleRate, an_ac.sampleRate)
        const d = an_noise.getChannelData(0)
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      }
      an_on = !an_on
      if (an_on) an_ac.resume().then(() => sfx('pop', { gain: 0.4 }), () => { an_on = false; paint() })
    } catch { an_on = false }
    paint()
  })
  b.addEventListener('wheel', (e) => { e.preventDefault(); an_vol = Math.max(0, Math.min(1, an_vol - Math.sign(e.deltaY) * 0.1)); paint() }, { passive: false })
}
