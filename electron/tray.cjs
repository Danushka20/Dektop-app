const { Tray, Menu, nativeImage } = require('electron')
const path = require('path')

let tray = null

function getTrayIcon() {
  const iconPath = path.join(__dirname, '../build/icon.png')
  const image = nativeImage.createFromPath(iconPath)
  return image.isEmpty() ? nativeImage.createEmpty() : image.resize({ width: 16, height: 16 })
}

function createTray(handlers) {
  if (tray) return tray

  tray = new Tray(getTrayIcon())
  tray.setToolTip('Grow Ledger')

  const contextMenu = Menu.buildFromTemplate([
    { label: 'Show Grow Ledger', click: handlers.showWindow },
    { label: 'Settings', click: handlers.openSettings },
    { type: 'separator' },
    { label: 'Quit', click: handlers.quitApp },
  ])

  tray.setContextMenu(contextMenu)
  tray.on('double-click', handlers.showWindow)

  return tray
}

function destroyTray() {
  if (tray) {
    tray.destroy()
    tray = null
  }
}

module.exports = {
  createTray,
  destroyTray,
}
