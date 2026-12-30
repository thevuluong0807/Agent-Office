// Chủ sở hữu: Feature-Agent. Khởi động — file duy nhất được gọi hàm của module khác ở top-level.
window.onerror = (m) => setStatus('Lỗi: ' + m)
try { ft_3d = !!window.O3D?.init(canvas) } catch (e) { ft_3d = false; console.warn('3D lỗi, dùng 2D:', e) } // PLAN 10: 2D fallback
ft_initUI()
ft_initScene()
if (typeof sfxBind === 'function') sfxBind() // Animation: nút #sound
window.orca.document.onDidChange(onDocument)
if (typeof kb_init === 'function') kb_init() // Kanban (src/60-kanban.js)
requestAnimationFrame(draw)
