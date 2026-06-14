const { autoUpdater } = require('electron-updater')
const { logInfo, logError } = require('./logger.cjs')

function setupAutoUpdater(mainWindow) {
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true

  autoUpdater.on('update-available', (info) => {
    logInfo('Update available', info)
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('app:update-available', {
        version: info.version,
      })
    }
  })

  autoUpdater.on('update-not-available', () => {
    logInfo('No update available')
  })

  autoUpdater.on('error', (error) => {
    logError('Auto-update failed', { message: error.message })
  })

  autoUpdater.on('download-progress', (progress) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('app:update-progress', progress)
    }
  })

  autoUpdater.on('update-downloaded', (info) => {
    logInfo('Update downloaded', info)
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('app:update-downloaded', {
        version: info.version,
      })
    }
  })
}

async function checkForUpdates() {
  try {
    await autoUpdater.checkForUpdates()
  } catch (error) {
    logError('Update check failed', { message: error.message })
    throw error
  }
}

async function downloadUpdate() {
  await autoUpdater.downloadUpdate()
}

function installUpdate() {
  autoUpdater.quitAndInstall()
}

module.exports = {
  setupAutoUpdater,
  checkForUpdates,
  downloadUpdate,
  installUpdate,
}
