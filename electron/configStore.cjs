const fs = require('fs')
const path = require('path')
const { app } = require('electron')

const CONFIG_FILE = 'grow-ledger-config.json'
const PREFS_FILE = 'grow-ledger-preferences.json'

const DEFAULTS = {
  configured: false,
  erpUrl: 'https://finance.skytechsl.com/sky_erp/',
  backendUrl: 'https://finance.skytechsl.com/sky_erp/backend/public',
  activeProfileId: 'default',
  profiles: [
    {
      id: 'default',
      name: 'Default',
      companyName: 'Grow Ledger',
      erpUrl: 'https://finance.skytechsl.com/sky_erp/',
      backendUrl: 'https://finance.skytechsl.com/sky_erp/backend/public',
    },
  ],
}

const DEFAULT_PREFS = {
  startWithWindows: false,
  minimizeToTray: true,
  zoomLevel: 0,
  windowBounds: null,
}

function getConfigPath() {
  return path.join(app.getPath('userData'), CONFIG_FILE)
}

function getPrefsPath() {
  return path.join(app.getPath('userData'), PREFS_FILE)
}

function normalizeApiBaseUrl(input) {
  let url = input.trim()
  if (!url) return ''

  url = url.replace(/\/+$/, '')

  if (url.endsWith('/api')) return url
  if (url.endsWith('/index.php')) return `${url}/api`
  if (url.includes('/public')) return `${url}/index.php/api`
  if (/^https?:\/\//i.test(url)) return `${url}/api`

  return url
}

function normalizeErpUrl(input) {
  let url = input.trim()
  if (!url) return DEFAULTS.erpUrl
  if (!url.endsWith('/')) url += '/'
  return url
}

function migrateLegacyConfig(parsed) {
  if (parsed.profiles?.length) {
    return { ...DEFAULTS, ...parsed }
  }

  const profile = {
    id: 'default',
    name: parsed.profileName || 'Default',
    companyName: parsed.companyName || 'Grow Ledger',
    erpUrl: parsed.erpUrl || DEFAULTS.erpUrl,
    backendUrl: parsed.backendUrl || DEFAULTS.backendUrl,
  }

  return {
    ...DEFAULTS,
    ...parsed,
    activeProfileId: 'default',
    profiles: [profile],
  }
}

function getActiveProfile(config) {
  const profiles = config.profiles || []
  return (
    profiles.find((profile) => profile.id === config.activeProfileId) ||
    profiles[0] ||
    DEFAULTS.profiles[0]
  )
}

function readConfig() {
  try {
    const raw = fs.readFileSync(getConfigPath(), 'utf8')
    const parsed = migrateLegacyConfig(JSON.parse(raw))
    const active = getActiveProfile(parsed)

    return {
      ...DEFAULTS,
      ...parsed,
      erpUrl: active.erpUrl,
      backendUrl: active.backendUrl,
      apiBaseUrl: normalizeApiBaseUrl(active.backendUrl),
      companyName: active.companyName || 'Grow Ledger',
      configured: Boolean(parsed.configured && active.backendUrl),
    }
  } catch {
    return { ...DEFAULTS, companyName: 'Grow Ledger' }
  }
}

function readRawConfig() {
  try {
    const raw = fs.readFileSync(getConfigPath(), 'utf8')
    return migrateLegacyConfig(JSON.parse(raw))
  } catch {
    return { ...DEFAULTS }
  }
}

function writeConfig(partial) {
  const current = readRawConfig()
  const next = { ...current, ...partial }

  if (partial.profiles) {
    next.profiles = partial.profiles
  }

  if (partial.activeProfileId) {
    next.activeProfileId = partial.activeProfileId
  }

  const active = getActiveProfile(next)
  if (partial.erpUrl !== undefined || partial.backendUrl !== undefined || partial.companyName !== undefined) {
    next.profiles = (next.profiles || []).map((profile) =>
      profile.id === next.activeProfileId
        ? {
            ...profile,
            erpUrl: partial.erpUrl !== undefined ? normalizeErpUrl(partial.erpUrl) : profile.erpUrl,
            backendUrl:
              partial.backendUrl !== undefined
                ? partial.backendUrl.trim().replace(/\/+$/, '')
                : profile.backendUrl,
            companyName:
              partial.companyName !== undefined ? partial.companyName : profile.companyName,
            name: partial.profileName !== undefined ? partial.profileName : profile.name,
          }
        : profile,
    )
  }

  const updatedActive = getActiveProfile(next)
  next.erpUrl = updatedActive.erpUrl
  next.backendUrl = updatedActive.backendUrl
  next.apiBaseUrl = normalizeApiBaseUrl(updatedActive.backendUrl)
  next.configured = Boolean(updatedActive.backendUrl && updatedActive.erpUrl)

  fs.mkdirSync(path.dirname(getConfigPath()), { recursive: true })
  fs.writeFileSync(getConfigPath(), JSON.stringify(next, null, 2), 'utf8')
  return readConfig()
}

function saveProfile(profile) {
  const current = readRawConfig()
  const profiles = [...(current.profiles || [])]
  const index = profiles.findIndex((item) => item.id === profile.id)

  const normalized = {
    ...profile,
    erpUrl: normalizeErpUrl(profile.erpUrl),
    backendUrl: profile.backendUrl.trim().replace(/\/+$/, ''),
  }

  if (index >= 0) {
    profiles[index] = { ...profiles[index], ...normalized }
  } else {
    profiles.push(normalized)
  }

  return writeConfig({
    profiles,
    activeProfileId: profile.id,
    configured: true,
  })
}

function deleteProfile(profileId) {
  const current = readRawConfig()
  const profiles = (current.profiles || []).filter((profile) => profile.id !== profileId)

  if (!profiles.length) {
    throw new Error('At least one profile is required.')
  }

  return writeConfig({
    profiles,
    activeProfileId:
      current.activeProfileId === profileId ? profiles[0].id : current.activeProfileId,
  })
}

function clearConfig() {
  try {
    fs.unlinkSync(getConfigPath())
  } catch {
    /* ignore */
  }
  return { ...DEFAULTS }
}

function readPreferences() {
  try {
    const raw = fs.readFileSync(getPrefsPath(), 'utf8')
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) }
  } catch {
    return { ...DEFAULT_PREFS }
  }
}

function writePreferences(partial) {
  const next = { ...readPreferences(), ...partial }
  fs.mkdirSync(path.dirname(getPrefsPath()), { recursive: true })
  fs.writeFileSync(getPrefsPath(), JSON.stringify(next, null, 2), 'utf8')
  return next
}

function exportConfigBundle() {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    config: readRawConfig(),
    preferences: readPreferences(),
  }
}

function importConfigBundle(bundle) {
  if (!bundle?.config) {
    throw new Error('Invalid configuration file.')
  }

  const config = migrateLegacyConfig(bundle.config)
  fs.mkdirSync(path.dirname(getConfigPath()), { recursive: true })
  fs.writeFileSync(getConfigPath(), JSON.stringify(config, null, 2), 'utf8')

  if (bundle.preferences) {
    writePreferences(bundle.preferences)
  }

  return readConfig()
}

module.exports = {
  DEFAULTS,
  DEFAULT_PREFS,
  normalizeApiBaseUrl,
  normalizeErpUrl,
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
  getActiveProfile,
}
