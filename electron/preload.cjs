const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  getConfig: () => ipcRenderer.invoke('config:get'),
  getRawConfig: () => ipcRenderer.invoke('config:get-raw'),
  saveConfig: (payload) => ipcRenderer.invoke('config:save', payload),
  saveProfile: (profile) => ipcRenderer.invoke('config:save-profile', profile),
  deleteProfile: (profileId) => ipcRenderer.invoke('config:delete-profile', profileId),
  testConnection: (backendUrl) => ipcRenderer.invoke('config:test', backendUrl),
  getPreferences: () => ipcRenderer.invoke('prefs:get'),
  savePreferences: (payload) => ipcRenderer.invoke('prefs:save', payload),
  exportConfig: () => ipcRenderer.invoke('config:export'),
  importConfig: () => ipcRenderer.invoke('config:import'),
  clearCache: () => ipcRenderer.invoke('app:clear-cache'),
  resetApp: () => ipcRenderer.invoke('app:reset'),
  openErp: () => ipcRenderer.invoke('app:open-erp'),
  openShell: (route) => ipcRenderer.invoke('app:open-shell', route),
  printPage: () => ipcRenderer.invoke('print:page'),
  previewPdf: (buffer, filename) => ipcRenderer.invoke('pdf:preview', buffer, filename),
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  checkUpdates: () => ipcRenderer.invoke('app:check-updates'),
  downloadUpdate: () => ipcRenderer.invoke('app:download-update'),
  installUpdate: () => ipcRenderer.invoke('app:install-update'),
  onNavigate: (callback) => {
    const listener = (_event, route) => callback(route)
    ipcRenderer.on('app:navigate', listener)
    return () => ipcRenderer.removeListener('app:navigate', listener)
  },
  onNetworkStatus: (callback) => {
    const listener = (_event, online) => callback(online)
    ipcRenderer.on('app:network-status', listener)
    return () => ipcRenderer.removeListener('app:network-status', listener)
  },
  onUpdateAvailable: (callback) => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('app:update-available', listener)
    return () => ipcRenderer.removeListener('app:update-available', listener)
  },
  onUpdateDownloaded: (callback) => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('app:update-downloaded', listener)
    return () => ipcRenderer.removeListener('app:update-downloaded', listener)
  },
})
