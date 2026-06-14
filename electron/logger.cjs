const fs = require('fs')
const path = require('path')
const { app } = require('electron')

function getLogPath() {
  return path.join(app.getPath('userData'), 'logs', 'grow-ledger.log')
}

function appendLog(level, message, meta) {
  try {
    const dir = path.dirname(getLogPath())
    fs.mkdirSync(dir, { recursive: true })

    const line = JSON.stringify({
      time: new Date().toISOString(),
      level,
      message,
      ...(meta ? { meta } : {}),
    })

    fs.appendFileSync(getLogPath(), `${line}\n`, 'utf8')
  } catch (error) {
    console.error('Failed to write log:', error)
  }
}

module.exports = {
  logInfo: (message, meta) => appendLog('info', message, meta),
  logWarn: (message, meta) => appendLog('warn', message, meta),
  logError: (message, meta) => appendLog('error', message, meta),
  getLogPath,
}
