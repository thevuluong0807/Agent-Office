// Agentic Office desktop: the plugin's editor page in a tray app. The main process plays both Orca roles:
// the worker (polls Orca CLI + Claude Code sessions in any terminal, merges `live`) and the document host
// (window.orca.document over IPC, stored in <userData>/office.json). Light by design: one window, destroyed
// after a minute hidden, slow polling while hidden, 3D capped at 30 fps.
import { app, BrowserWindow, Tray, Menu, ipcMain, globalShortcut, Notification, nativeImage, shell } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { buildLive, mergeLive, orca } from '../worker.mjs'
import { readQueues } from '../tasks.mjs'
import { claudeSessions } from './sources.mjs'

const ROOT = path.dirname(new URL(import.meta.url).pathname)
const res = (p) => path.join(ROOT, '..', p)
const PAGE = fs.existsSync(path.join(ROOT, 'editor/index.html')) ? path.join(ROOT, 'editor/index.html') : res('editor/index.html')
const ICON = fs.existsSync(path.join(ROOT, 'icon.png')) ? path.join(ROOT, 'icon.png') : res('images/icon.png')
const POLL_SHOWN = 2000, POLL_HIDDEN = 8000, FREE_AFTER = 60000, KEY = 'CommandOrControl+Alt+O'

if (!app.requestSingleInstanceLock()) app.exit(0)

let STORE, PREFS, text, version = 1, prefs = { onTop: false, fps: 30 }
let win = null, tray = null, quitting = false, freeTimer = null, saveTimer = null, pollTimer = null, orcaOk = true, orcaRetry = 0

function load() {
  STORE = path.join(app.getPath('userData'), 'office.json'); PREFS = path.join(app.getPath('userData'), 'prefs.json')
  try { text = fs.readFileSync(STORE, 'utf8'); JSON.parse(text) } catch { text = fs.readFileSync(res('templates/empty.office'), 'utf8') }
  try { prefs = { ...prefs, ...JSON.parse(fs.readFileSync(PREFS, 'utf8')) } } catch {}
}
function persist() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => { const tmp = STORE + '.tmp'; fs.writeFileSync(tmp, text); fs.renameSync(tmp, STORE) }, 1000)
}
const doc = () => ({ version, readOnly: false, content: { kind: 'text', text } })
const visible = () => !!win && !win.isDestroyed() && win.isVisible() && !win.isMinimized()

// ---------- worker role ----------
async function tick() {
  clearTimeout(pollTimer)
  try {
    let ps = null, terms = null, inbox = null
    if (orcaOk || Date.now() > orcaRetry) { // Orca not installed / not running: retry once a minute, not every tick
      try {
        ;[ps, terms, inbox] = await Promise.all([orca(['worktree', 'ps']), orca(['terminal', 'list']), orca(['orchestration', 'inbox', '--limit', '60']).catch(() => null)])
        orcaOk = true
      } catch { orcaOk = false; orcaRetry = Date.now() + 60000 }
    }
    const live = buildLive(ps, terms, inbox)
    // Claude Code sessions in plain terminals; a session that is an Orca agent's (same current prompt) is skipped
    const cc = await claudeSessions()
    const known = Object.values(live.prompts).map((p) => p.slice(0, 60))
    for (const a of cc.agents) {
      const p = cc.prompts[a.id]
      if (known.some((k) => p.startsWith(k) || k.startsWith(p.slice(0, 60)))) continue
      live.agents.push(a); live.prompts[a.id] = p
    }
    live.todos = {}
    live.queues = await readQueues(live.agents, live.prompts, Date.now(), live.todos).catch(() => ({}))
    const next = mergeLive(text, live, Date.now(), false)
    if (next !== null) {
      text = next; version++; persist()
      if (win && !win.isDestroyed()) win.webContents.send('doc', doc())
    }
  } catch (e) { console.error('tick:', e.message) }
  pollTimer = setTimeout(tick, visible() ? POLL_SHOWN : POLL_HIDDEN)
}

// ---------- document host role ----------
ipcMain.handle('get', () => doc())
ipcMain.on('fps', (e) => { e.returnValue = prefs.fps })
ipcMain.handle('edit', (_, e) => {
  if (e?.baseVersion !== version) return { error: { code: 'conflict', message: 'The file changed outside this editor; edit the latest document.' } }
  if (e.content?.kind !== 'text' || typeof e.content.text !== 'string') return { error: { code: 'invalid_params', message: 'text edits only' } }
  text = e.content.text; persist() // like Orca: an accepted edit keeps the version and is not echoed back
  return { ok: true }
})
ipcMain.handle('host', (_, method, params) => {
  if (method === 'notifications.show' && Notification.isSupported()) new Notification({ title: String(params?.title ?? ''), body: String(params?.body ?? ''), icon: ICON }).show()
  return null
})

// ---------- window + tray ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 560, minHeight: 380, show: false, title: 'Agentic Office', icon: ICON,
    backgroundColor: '#16181d', autoHideMenuBar: true, alwaysOnTop: prefs.onTop,
    webPreferences: { preload: path.join(ROOT, 'preload.cjs'), contextIsolation: true, sandbox: true, spellcheck: false, backgroundThrottling: true }
  })
  win.loadFile(PAGE)
  win.once('ready-to-show', () => win.show())
  win.on('close', (e) => { if (!quitting) { e.preventDefault(); hide() } })
  win.on('show', () => { clearTimeout(freeTimer); tick() })
  win.on('closed', () => { win = null })
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' } })
}
function show() {
  clearTimeout(freeTimer)
  if (!win || win.isDestroyed()) return createWindow()
  win.show(); win.focus()
}
function hide() {
  if (!win || win.isDestroyed()) return
  win.hide()
  clearTimeout(freeTimer)
  freeTimer = setTimeout(() => { if (win && !win.isVisible()) win.destroy() }, FREE_AFTER) // hidden a minute → free the renderer (~150 MB)
}
const toggle = () => (visible() && win.isFocused() ? hide() : show())

const AUTOSTART = path.join(os.homedir(), '.config/autostart/agentic-office.desktop')
function autostart(on) {
  if (process.platform !== 'linux') return on === undefined ? app.getLoginItemSettings().openAtLogin : app.setLoginItemSettings({ openAtLogin: on, args: ['--hidden'] })
  if (on === undefined) return fs.existsSync(AUTOSTART)
  if (!on) return fs.rmSync(AUTOSTART, { force: true })
  const exec = app.isPackaged ? `"${process.execPath}" --hidden` : `"${process.execPath}" "${ROOT}" --hidden`
  fs.mkdirSync(path.dirname(AUTOSTART), { recursive: true })
  fs.writeFileSync(AUTOSTART, `[Desktop Entry]\nType=Application\nName=Agentic Office\nExec=${exec}\nIcon=${ICON}\nX-GNOME-Autostart-enabled=true\n`)
}
function savePrefs() { fs.writeFileSync(PREFS, JSON.stringify(prefs)) }
function menu() {
  return Menu.buildFromTemplate([
    { label: 'Hiện / ẩn (Ctrl+Alt+O)', click: toggle },
    { type: 'separator' },
    { label: 'Luôn nổi trên cùng', type: 'checkbox', checked: prefs.onTop, click: (m) => { prefs.onTop = m.checked; savePrefs(); win?.setAlwaysOnTop(m.checked) } },
    { label: 'Tiết kiệm (3D 20 fps)', type: 'checkbox', checked: prefs.fps <= 20, click: (m) => { prefs.fps = m.checked ? 20 : 30; savePrefs(); if (win) { win.destroy(); show() } } },
    { label: 'Chạy cùng hệ thống', type: 'checkbox', checked: !!autostart(), click: (m) => autostart(m.checked) },
    { type: 'separator' },
    { label: 'Thoát', click: () => { quitting = true; app.quit() } }
  ])
}

app.on('second-instance', show)
app.on('window-all-closed', () => {}) // tray app: keep running
app.on('before-quit', () => { quitting = true; clearTimeout(saveTimer); if (STORE) fs.writeFileSync(STORE, text) })
app.whenReady().then(() => {
  load()
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 22, height: 22 }))
  tray.setToolTip('Agentic Office')
  tray.setContextMenu(menu())
  tray.on('click', toggle)
  globalShortcut.register(KEY, toggle)
  if (!process.argv.includes('--hidden')) show()
  tick()
})
