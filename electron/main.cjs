const { app, BrowserWindow, shell, ipcMain, dialog, Notification, session, Menu } = require('electron')
const path = require('path')
const fs = require('fs')
const { pathToFileURL } = require('url')
const {
  readConfig,
  readRawConfig,
  writeConfig,
  saveProfile,
  deleteProfile,
  clearConfig,
  readPreferences,
  writePreferences,
  exportConfigBundle,
  importConfigBundle,
  normalizeApiBaseUrl,
  normalizeErpUrl,
} = require('./configStore.cjs')
const { getErpInjectScript } = require('./erpInject.cjs')
const { logInfo, logError, logWarn, getLogPath } = require('./logger.cjs')
const { buildAppMenu } = require('./menu.cjs')
const { createTray } = require('./tray.cjs')
const { setupAutoUpdater, checkForUpdates, downloadUpdate, installUpdate } = require('./updater.cjs')

const STORAGE_KEY = 'grow_ledger_api_base_url'
const APP_VERSION = app.getVersion()

let mainWindow = null
let pdfPreviewWindow = null
let currentPdfPath = null
let erpOrigin = null
let networkMonitorTimer = null
let isQuitting = false

function getShellUrl(route = '') {
  const isDev = !app.isPackaged
  const hash = route ? `#${route.replace(/^#/, '')}` : ''
  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    return `${process.env.VITE_DEV_SERVER_URL}${hash}`
  }
  return `file://${path.join(__dirname, '../dist/index.html')}${hash}`
}

function getIconPath() {
  return path.join(__dirname, '../build/icon.png')
}

function isAllowedErpUrl(url, origin) {
  try {
    const parsed = new URL(url)
    return parsed.origin === origin
  } catch {
    return false
  }
}

function getPdfTempDir() {
  return path.join(app.getPath('temp'), 'grow-ledger', 'pdf')
}

function sanitizeFilename(name) {
  return (name || 'document.pdf').replace(/[<>:"/\\|?*]+/g, '_')
}

function notify(title, body) {
  if (Notification.isSupported()) {
    new Notification({ title, body, icon: getIconPath() }).show()
  }
}

async function injectBackendConfig(window, apiBaseUrl) {
  await window.webContents.executeJavaScript(`
    (function () {
      const key = ${JSON.stringify(STORAGE_KEY)};
      const value = ${JSON.stringify(apiBaseUrl)};
      const current = localStorage.getItem(key);
      if (current !== value) {
        localStorage.setItem(key, value);
        return true;
      }
      return false;
    })()
  `)
}

async function injectErpHelpers(window) {
  await window.webContents.executeJavaScript(getErpInjectScript())
}

function saveWindowBounds() {
  if (!mainWindow || mainWindow.isDestroyed()) return
  const bounds = mainWindow.getBounds()
  writePreferences({ windowBounds: bounds })
}

function restoreWindowBounds(window) {
  const prefs = readPreferences()
  if (prefs.windowBounds) {
    window.setBounds(prefs.windowBounds)
  }
}

function applyStartWithWindows(enabled) {
  if (process.platform !== 'win32') return
  app.setLoginItemSettings({
    openAtLogin: enabled,
    path: process.execPath,
  })
}

function setupPdfWindowMenu(window, filePath, title) {
  const menu = Menu.buildFromTemplate([
    {
      label: 'File',
      submenu: [
        {
          label: 'Save as',
          click: async () => {
            const { canceled, filePath: savePath } = await dialog.showSaveDialog(window, {
              title: 'Save PDF',
              defaultPath: sanitizeFilename(title),
              filters: [{ name: 'PDF', extensions: ['pdf'] }],
            })
            if (!canceled && savePath) {
              fs.copyFileSync(filePath, savePath)
              notify('PDF saved', path.basename(savePath))
            }
          },
        },
        {
          label: 'Print',
          click: () => printPdfFile(filePath, false),
        },
        {
          label: 'Silent print',
          click: () => printPdfFile(filePath, true),
        },
        { type: 'separator' },
        { role: 'close' },
      ],
    },
  ])

  window.setMenu(menu)
}

function openPdfPreview(filePath, title = 'PDF Preview') {
  if (pdfPreviewWindow && !pdfPreviewWindow.isDestroyed()) {
    pdfPreviewWindow.close()
  }

  currentPdfPath = filePath
  const safeTitle = sanitizeFilename(title)

  pdfPreviewWindow = new BrowserWindow({
    width: 960,
    height: 720,
    minWidth: 640,
    minHeight: 480,
    title: safeTitle,
    icon: getIconPath(),
    parent: mainWindow ?? undefined,
    show: false,
    autoHideMenuBar: false,
    backgroundColor: '#525659',
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  setupPdfWindowMenu(pdfPreviewWindow, filePath, safeTitle)

  pdfPreviewWindow.once('ready-to-show', () => {
    pdfPreviewWindow.show()
    pdfPreviewWindow.focus()
  })

  pdfPreviewWindow.webContents.on('did-fail-load', (_event, code, description) => {
    logError('PDF preview failed to load', { code, description, filePath })
  })

  pdfPreviewWindow.loadURL(pathToFileURL(filePath).href)
}

function printPdfFile(filePath, silent = false) {
  const printWindow = new BrowserWindow({ show: false })
  printWindow.loadURL(pathToFileURL(filePath).href)
  printWindow.webContents.once('did-finish-load', () => {
    printWindow.webContents.print({ silent }, () => {
      if (!printWindow.isDestroyed()) printWindow.close()
    })
  })
}

function loadShellRoute(route = '') {
  if (!mainWindow || mainWindow.isDestroyed()) return
  mainWindow.loadURL(getShellUrl(route))
  mainWindow.webContents.send('app:navigate', route.replace(/^#/, ''))
}

async function loadErpApp(config) {
  const erpUrl = normalizeErpUrl(config.erpUrl)
  const apiBaseUrl = normalizeApiBaseUrl(config.apiBaseUrl || config.backendUrl)
  erpOrigin = new URL(erpUrl).origin

  const configData = readConfig()
  mainWindow.setTitle(configData.companyName ? `${configData.companyName} — Grow Ledger` : 'Grow Ledger')

  attachErpSessionHandlers(mainWindow.webContents.session)
  attachErpNavigationHandlers(mainWindow, erpOrigin)

  await mainWindow.loadURL(erpUrl)
  const needsReload = await injectBackendConfig(mainWindow, apiBaseUrl)
  if (needsReload) {
    await mainWindow.loadURL(erpUrl)
  }

  await injectErpHelpers(mainWindow)
  startNetworkMonitor(erpUrl)
}

function isNetworkError(error) {
  const code = error?.cause?.code || error?.code
  return (
    code === 'ENOTFOUND' ||
    code === 'ECONNREFUSED' ||
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT' ||
    code === 'EAI_AGAIN' ||
    error?.name === 'AbortError'
  )
}

function startNetworkMonitor(erpUrl) {
  stopNetworkMonitor()

  let consecutiveFailures = 0

  networkMonitorTimer = setInterval(async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return

    const currentUrl = mainWindow.webContents.getURL()
    if (!currentUrl.startsWith('http')) return

    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 15000)

      const res = await fetch(erpUrl, {
        method: 'HEAD',
        signal: controller.signal,
        redirect: 'follow',
      })
      clearTimeout(timeout)

      // Any HTTP response means the server is reachable (even 404/502).
      consecutiveFailures = 0
      mainWindow.webContents.send('app:network-status', true)
    } catch (error) {
      if (!isNetworkError(error)) {
        return
      }

      consecutiveFailures += 1
      logWarn('Network check failed', {
        attempt: consecutiveFailures,
        message: error.message,
      })

      if (consecutiveFailures < 3) {
        return
      }

      mainWindow.webContents.send('app:network-status', false)
      notify('Connection lost', 'Cannot reach the Grow Ledger server.')
      loadShellRoute('offline')
    }
  }, 60000)
}

function stopNetworkMonitor() {
  if (networkMonitorTimer) {
    clearInterval(networkMonitorTimer)
    networkMonitorTimer = null
  }
}

function attachErpSessionHandlers(targetSession) {
  targetSession.on('will-download', (event, item) => {
    const mimeType = item.getMimeType()
    const filename = item.getFilename()

    if (!mimeType.includes('pdf') && !filename.toLowerCase().endsWith('.pdf')) {
      return
    }

    event.preventDefault()

    const tempDir = getPdfTempDir()
    fs.mkdirSync(tempDir, { recursive: true })
    const savePath = path.join(tempDir, sanitizeFilename(filename))
    item.setSavePath(savePath)

    item.once('done', (_event, state) => {
      if (state === 'completed') {
        openPdfPreview(savePath, filename)
        notify('PDF ready', filename)
      }
    })
  })
}

function attachErpNavigationHandlers(window, origin) {
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('blob:')) return { action: 'deny' }

    if (isAllowedErpUrl(url, origin)) {
      window.loadURL(url)
      return { action: 'deny' }
    }

    shell.openExternal(url)
    return { action: 'deny' }
  })

  window.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('blob:')) {
      event.preventDefault()
      return
    }

    if (!isAllowedErpUrl(url, origin)) {
      event.preventDefault()
      shell.openExternal(url)
    }
  })

  window.webContents.on('did-finish-load', async () => {
    const currentUrl = window.webContents.getURL()
    if (!currentUrl.startsWith('http')) return

    try {
      await injectErpHelpers(window)
    } catch (error) {
      logError('Failed to inject ERP helpers', { message: error.message })
    }
  })

  if (app.isPackaged) {
    window.webContents.on('before-input-event', (event, input) => {
      const devtools =
        input.key === 'F12' ||
        (input.control && input.shift && input.key.toLowerCase() === 'i')
      if (devtools) event.preventDefault()
    })
  }
}

function createWindow() {
  const prefs = readPreferences()

  mainWindow = new BrowserWindow({
    width: prefs.windowBounds?.width || 1280,
    height: prefs.windowBounds?.height || 800,
    x: prefs.windowBounds?.x,
    y: prefs.windowBounds?.y,
    minWidth: 1024,
    minHeight: 600,
    title: 'Grow Ledger',
    icon: getIconPath(),
    show: false,
    backgroundColor: '#0a0a0a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
      partition: 'persist:sky_erp',
      devTools: !app.isPackaged,
    },
    autoHideMenuBar: false,
  })

  if (prefs.windowBounds) {
    restoreWindowBounds(mainWindow)
  }

  if (typeof prefs.zoomLevel === 'number') {
    mainWindow.webContents.setZoomLevel(prefs.zoomLevel)
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.on('close', (event) => {
    saveWindowBounds()
    const preferences = readPreferences()
    if (preferences.minimizeToTray && !isQuitting) {
      event.preventDefault()
      mainWindow.hide()
    }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
    stopNetworkMonitor()
  })

  mainWindow.loadURL(getShellUrl())
}

function setupApplicationMenu() {
  const menu = buildAppMenu({
    print: () => mainWindow?.webContents.print({ silent: false }),
    openSettings: () => loadShellRoute('settings'),
    openAbout: () => loadShellRoute('about'),
    reload: () => mainWindow?.webContents.reload(),
    goHome: async () => {
      const config = readConfig()
      if (config.configured) await loadErpApp(config)
    },
    zoom: (delta) => {
      if (!mainWindow) return
      const level = mainWindow.webContents.getZoomLevel() + delta
      mainWindow.webContents.setZoomLevel(level)
      writePreferences({ zoomLevel: level })
    },
    resetZoom: () => {
      if (!mainWindow) return
      mainWindow.webContents.setZoomLevel(0)
      writePreferences({ zoomLevel: 0 })
    },
    toggleFullscreen: () => {
      if (!mainWindow) return
      mainWindow.setFullScreen(!mainWindow.isFullScreen())
    },
    checkUpdates: async () => {
      if (!app.isPackaged) {
        dialog.showMessageBox(mainWindow, {
          type: 'info',
          title: 'Updates',
          message: 'Updates are checked automatically in the installed app.',
        })
        return
      }
      await checkForUpdates()
    },
    openLogs: () => shell.openPath(path.dirname(getLogPath())),
  })

  Menu.setApplicationMenu(menu)
}

function setupTray() {
  createTray({
    showWindow: () => {
      if (!mainWindow) createWindow()
      else {
        mainWindow.show()
        mainWindow.focus()
      }
    },
    openSettings: () => loadShellRoute('settings'),
    quitApp: () => {
      isQuitting = true
      app.quit()
    },
  })
}

async function testApiConnection(backendUrl) {
  const base = normalizeApiBaseUrl(backendUrl)
  const url = `${base}/item-categories`

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
    })

    if (res.ok) {
      return { ok: true, status: res.status, message: 'Connected successfully.' }
    }

    const text = await res.text()
    let detail = text.slice(0, 120)
    try {
      const json = JSON.parse(text)
      detail = json.message ?? detail
    } catch {
      /* ignore */
    }

    return {
      ok: false,
      status: res.status,
      message: `Server responded with ${res.status}: ${detail}`,
    }
  } catch (err) {
    return {
      ok: false,
      status: 0,
      message: `Cannot reach API. Check URL and network. (${err.message})`,
    }
  }
}

function registerIpcHandlers() {
  ipcMain.handle('config:get', () => readConfig())
  ipcMain.handle('config:get-raw', () => readRawConfig())

  ipcMain.handle('config:save', async (_event, payload) => {
    const erpUrl = normalizeErpUrl(payload.erpUrl || readConfig().erpUrl)
    const backendUrl = payload.backendUrl?.trim()

    if (!backendUrl) throw new Error('Backend URL is required.')

    const apiBaseUrl = normalizeApiBaseUrl(backendUrl)
    if (!/^https?:\/\//i.test(apiBaseUrl)) {
      throw new Error('URL must start with http:// or https://')
    }

    return writeConfig({
      erpUrl,
      backendUrl,
      apiBaseUrl,
      companyName: payload.companyName,
      profileName: payload.profileName,
      configured: true,
    })
  })

  ipcMain.handle('config:save-profile', (_event, profile) => saveProfile(profile))
  ipcMain.handle('config:delete-profile', (_event, profileId) => deleteProfile(profileId))
  ipcMain.handle('config:test', async (_event, backendUrl) => testApiConnection(backendUrl))

  ipcMain.handle('config:export', async () => {
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Export configuration',
      defaultPath: 'grow-ledger-config.json',
      filters: [{ name: 'JSON', extensions: ['json'] }],
    })
    if (canceled || !filePath) return null
    fs.writeFileSync(filePath, JSON.stringify(exportConfigBundle(), null, 2), 'utf8')
    return filePath
  })

  ipcMain.handle('config:import', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: 'Import configuration',
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile'],
    })
    if (canceled || !filePaths?.[0]) return null
    const bundle = JSON.parse(fs.readFileSync(filePaths[0], 'utf8'))
    return importConfigBundle(bundle)
  })

  ipcMain.handle('prefs:get', () => readPreferences())
  ipcMain.handle('prefs:save', (_event, payload) => {
    const prefs = writePreferences(payload)
    if (typeof payload.startWithWindows === 'boolean') {
      applyStartWithWindows(payload.startWithWindows)
    }
    return prefs
  })

  ipcMain.handle('app:info', () => ({
    version: APP_VERSION,
    config: readConfig(),
    logPath: getLogPath(),
  }))

  ipcMain.handle('app:open-erp', async () => {
    const config = readConfig()
    if (!config.configured) throw new Error('Backend is not configured yet.')
    await loadErpApp(config)
  })

  ipcMain.handle('app:open-shell', (_event, route) => {
    loadShellRoute(route || '')
  })

  ipcMain.handle('app:clear-cache', async () => {
    await session.fromPartition('persist:sky_erp').clearStorageData()
    notify('Cache cleared', 'Application cache has been reset.')
    return true
  })

  ipcMain.handle('app:reset', async () => {
    clearConfig()
    writePreferences({ ...readPreferences(), windowBounds: null })
    await session.fromPartition('persist:sky_erp').clearStorageData()
    loadShellRoute('configure')
    return true
  })

  ipcMain.handle('print:page', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false
    return new Promise((resolve) => {
      mainWindow.webContents.print({ silent: false }, (success) => resolve(success))
    })
  })

  ipcMain.handle('pdf:preview', async (_event, buffer, filename) => {
    const tempDir = getPdfTempDir()
    fs.mkdirSync(tempDir, { recursive: true })
    const safeName = sanitizeFilename(filename)
    const filePath = path.join(tempDir, safeName)
    fs.writeFileSync(filePath, Buffer.from(buffer))
    openPdfPreview(filePath, safeName)
    notify('PDF generated', safeName)
    return filePath
  })

  ipcMain.handle('pdf:save-as', async (_event, filename) => {
    if (!currentPdfPath) return null
    const { canceled, filePath } = await dialog.showSaveDialog(pdfPreviewWindow, {
      title: 'Save PDF',
      defaultPath: sanitizeFilename(filename),
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    })
    if (canceled || !filePath) return null
    fs.copyFileSync(currentPdfPath, filePath)
    notify('PDF saved', path.basename(filePath))
    return filePath
  })

  ipcMain.handle('pdf:print', async (_event, silent) => {
    if (!currentPdfPath) return false
    printPdfFile(currentPdfPath, Boolean(silent))
    return true
  })

  ipcMain.handle('app:check-updates', async () => {
    if (!app.isPackaged) return { available: false }
    await checkForUpdates()
    return { available: true }
  })

  ipcMain.handle('app:download-update', async () => {
    await downloadUpdate()
    return true
  })

  ipcMain.handle('app:install-update', () => {
    installUpdate()
  })
}

app.whenReady().then(() => {
  logInfo('Application started', { version: APP_VERSION })
  registerIpcHandlers()
  setupApplicationMenu()
  setupTray()
  createWindow()

  const prefs = readPreferences()
  applyStartWithWindows(prefs.startWithWindows)

  if (app.isPackaged) {
    setupAutoUpdater(mainWindow)
    setTimeout(() => {
      checkForUpdates().catch(() => {})
    }, 5000)
  }

  app.on('certificate-error', (event, _webContents, url, error, _certificate, callback) => {
    if (!erpOrigin || !url.startsWith(erpOrigin)) {
      callback(false)
      return
    }

    event.preventDefault()
    dialog
      .showMessageBox(mainWindow, {
        type: 'warning',
        title: 'Security certificate issue',
        message: 'The backend SSL certificate could not be verified.',
        detail: `${error}\n\n${url}`,
        buttons: ['Go back', 'Continue anyway'],
        defaultId: 0,
        cancelId: 0,
      })
      .then(({ response }) => {
        callback(response === 1)
        if (response === 0) loadShellRoute('settings')
      })
  })

  app.on('before-quit', () => {
    isQuitting = true
    saveWindowBounds()
  })
})

app.on('window-all-closed', () => {
  const prefs = readPreferences()
  if (prefs.minimizeToTray) return
  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
  else mainWindow?.show()
})

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
  })
}
