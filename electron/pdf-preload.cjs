const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('pdfPreview', {
  saveAs: (filename) => ipcRenderer.invoke('pdf:save-as', filename),
  print: (silent) => ipcRenderer.invoke('pdf:print', silent),
})
