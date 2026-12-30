// window.orca for the plugin's editor page, the same surface Orca's frame shell gives a custom editor.
const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('AO_FPS', ipcRenderer.sendSync('fps'))
contextBridge.exposeInMainWorld('AO_DESKTOP', true)
contextBridge.exposeInMainWorld('orca', {
  on() {},
  host: { call: (method, params) => ipcRenderer.invoke('host', method, params), has: (m) => m === 'notifications.show' },
  document: {
    get: () => ipcRenderer.invoke('get'),
    onDidChange(fn) {
      ipcRenderer.on('doc', (_, d) => fn(d))
      ipcRenderer.invoke('get').then(fn)
      return { dispose() {} }
    },
    async applyEdit(edit) {
      const r = await ipcRenderer.invoke('edit', edit)
      if (r?.error) throw { code: r.error.code, message: r.error.message } // plain object: survives the context bridge
      return null
    }
  }
})
