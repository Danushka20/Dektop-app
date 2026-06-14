const { Menu, shell, app } = require('electron')

function buildAppMenu(handlers) {
  const isMac = process.platform === 'darwin'

  const template = [
    ...(isMac
      ? [
          {
            label: app.getName(),
            submenu: [
              { role: 'about' },
              { type: 'separator' },
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit' },
            ],
          },
        ]
      : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'Print',
          accelerator: 'CmdOrCtrl+P',
          click: handlers.print,
        },
        { type: 'separator' },
        {
          label: 'Settings',
          accelerator: 'CmdOrCtrl+,',
          click: handlers.openSettings,
        },
        { type: 'separator' },
        {
          label: 'Reload',
          accelerator: 'CmdOrCtrl+R',
          click: handlers.reload,
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    {
      label: 'View',
      submenu: [
        {
          label: 'Home',
          accelerator: 'Alt+Home',
          click: handlers.goHome,
        },
        { type: 'separator' },
        {
          label: 'Zoom In',
          accelerator: 'CmdOrCtrl+=',
          click: () => handlers.zoom(0.5),
        },
        {
          label: 'Zoom Out',
          accelerator: 'CmdOrCtrl+-',
          click: () => handlers.zoom(-0.5),
        },
        {
          label: 'Reset Zoom',
          accelerator: 'CmdOrCtrl+0',
          click: () => handlers.resetZoom(),
        },
        { type: 'separator' },
        {
          label: 'Toggle Full Screen',
          accelerator: 'F11',
          click: handlers.toggleFullscreen,
        },
        ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' }]),
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'About Grow Ledger',
          click: handlers.openAbout,
        },
        {
          label: 'Check for Updates',
          click: handlers.checkUpdates,
        },
        { type: 'separator' },
        {
          label: 'Support',
          click: () => shell.openExternal('https://finance.skytechsl.com/sky_erp/'),
        },
        {
          label: 'View Logs',
          click: handlers.openLogs,
        },
      ],
    },
  ]

  return Menu.buildFromTemplate(template)
}

module.exports = {
  buildAppMenu,
}
