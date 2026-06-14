import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { normalizeApiBaseUrl } from '@/utils/backendConfig'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PageFrame } from '@/components/shell/page-frame'

function createProfileId() {
  return `profile_${Date.now()}`
}

export default function SettingsPage({ onSaved, onOpenErp }) {
  const [rawConfig, setRawConfig] = useState(null)
  const [prefs, setPrefs] = useState(null)
  const [activeProfileId, setActiveProfileId] = useState('default')
  const [profileName, setProfileName] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [erpUrl, setErpUrl] = useState('')
  const [backendUrl, setBackendUrl] = useState('')
  const [previewApiUrl, setPreviewApiUrl] = useState('')
  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)

  const loadData = async () => {
    const [config, preferences] = await Promise.all([
      window.electronAPI.getRawConfig(),
      window.electronAPI.getPreferences(),
    ])
    setRawConfig(config)
    setPrefs(preferences)

    const active =
      config.profiles?.find((profile) => profile.id === config.activeProfileId) ||
      config.profiles?.[0]

    if (active) {
      setActiveProfileId(active.id)
      setProfileName(active.name || '')
      setCompanyName(active.companyName || 'Grow Ledger')
      setErpUrl(active.erpUrl || '')
      setBackendUrl(active.backendUrl || '')
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    setPreviewApiUrl(backendUrl.trim() ? normalizeApiBaseUrl(backendUrl) : '')
  }, [backendUrl])

  useEffect(() => {
    const profile = rawConfig?.profiles?.find((item) => item.id === activeProfileId)
    if (!profile) return
    setProfileName(profile.name || '')
    setCompanyName(profile.companyName || 'Grow Ledger')
    setErpUrl(profile.erpUrl || '')
    setBackendUrl(profile.backendUrl || '')
  }, [activeProfileId, rawConfig])

  const handleSave = async () => {
    if (!backendUrl.trim()) {
      toast.error('Enter a backend URL first.')
      return
    }

    setSaving(true)
    const id = toast.loading('Saving settings…')

    try {
      await window.electronAPI.saveProfile({
        id: activeProfileId,
        name: profileName || 'Default',
        companyName: companyName || 'Grow Ledger',
        erpUrl,
        backendUrl,
      })

      const result = await window.electronAPI.testConnection(backendUrl)
      if (!result.ok) {
        toast.error(result.message, { id })
        return
      }

      toast.success('Settings saved.', { id })
      await loadData()
      onSaved?.()
    } catch (error) {
      toast.error(error.message || 'Failed to save settings.', { id })
    } finally {
      setSaving(false)
    }
  }

  const handleTest = async () => {
    if (!backendUrl.trim()) {
      toast.error('Enter a backend URL first.')
      return
    }

    setTesting(true)
    const id = toast.loading('Testing connection…')
    try {
      const result = await window.electronAPI.testConnection(backendUrl)
      if (result.ok) toast.success(result.message, { id })
      else toast.error(result.message, { id })
    } finally {
      setTesting(false)
    }
  }

  const handleAddProfile = () => {
    const id = createProfileId()
    const nextProfile = {
      id,
      name: `Profile ${(rawConfig?.profiles?.length || 0) + 1}`,
      companyName: 'Grow Ledger',
      erpUrl: 'https://finance.skytechsl.com/sky_erp/',
      backendUrl: 'https://finance.skytechsl.com/sky_erp/backend/public',
    }

    setRawConfig({
      ...rawConfig,
      profiles: [...(rawConfig?.profiles || []), nextProfile],
    })
    setActiveProfileId(id)
  }

  const handleDeleteProfile = async () => {
    if ((rawConfig?.profiles?.length || 0) <= 1) {
      toast.error('At least one profile is required.')
      return
    }

    try {
      await window.electronAPI.deleteProfile(activeProfileId)
      toast.success('Profile deleted.')
      await loadData()
    } catch (error) {
      toast.error(error.message || 'Failed to delete profile.')
    }
  }

  const handlePreferenceChange = async (key, value) => {
    const next = await window.electronAPI.savePreferences({ [key]: value })
    setPrefs(next)
    toast.success('Preference updated.')
  }

  const handleExport = async () => {
    const filePath = await window.electronAPI.exportConfig()
    if (filePath) toast.success('Configuration exported.')
  }

  const handleImport = async () => {
    const imported = await window.electronAPI.importConfig()
    if (imported) {
      toast.success('Configuration imported.')
      await loadData()
    }
  }

  const handleClearCache = async () => {
    await window.electronAPI.clearCache()
    toast.success('Cache cleared.')
  }

  const handleReset = async () => {
    await window.electronAPI.resetApp()
    toast.success('Application reset.')
  }

  if (!rawConfig || !prefs) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <PageFrame label="Settings" step="Desktop">
      <div className="mx-auto w-full max-w-3xl px-8 py-10 space-y-10">
        <section className="space-y-4">
          <div>
            <h2 className="font-display text-3xl font-medium tracking-tight">Backend profiles</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Switch between office, branch, or test servers.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {rawConfig.profiles?.map((profile) => (
              <Button
                key={profile.id}
                variant={profile.id === activeProfileId ? 'default' : 'outline'}
                className="rounded-none font-data text-[11px] uppercase tracking-[0.14em]"
                onClick={() => setActiveProfileId(profile.id)}
              >
                {profile.name}
              </Button>
            ))}
            <Button
              variant="outline"
              className="rounded-none font-data text-[11px] uppercase tracking-[0.14em]"
              onClick={handleAddProfile}
            >
              Add profile
            </Button>
          </div>

          <div className="grid gap-5 border border-border p-5">
            <div className="space-y-2">
              <Label className="font-data text-[11px] uppercase tracking-[0.16em]">Profile name</Label>
              <Input
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                className="h-11 rounded-none font-data text-sm shadow-none"
              />
            </div>

            <div className="space-y-2">
              <Label className="font-data text-[11px] uppercase tracking-[0.16em]">Company name</Label>
              <Input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="h-11 rounded-none font-data text-sm shadow-none"
              />
            </div>

            <div className="space-y-2">
              <Label className="font-data text-[11px] uppercase tracking-[0.16em]">ERP URL</Label>
              <Input
                value={erpUrl}
                onChange={(e) => setErpUrl(e.target.value)}
                className="h-11 rounded-none font-data text-sm shadow-none"
              />
            </div>

            <div className="space-y-2">
              <Label className="font-data text-[11px] uppercase tracking-[0.16em]">Backend URL</Label>
              <Input
                value={backendUrl}
                onChange={(e) => setBackendUrl(e.target.value)}
                className="h-11 rounded-none font-data text-sm shadow-none"
              />
              {previewApiUrl && (
                <p className="break-all font-data text-xs text-muted-foreground">{previewApiUrl}</p>
              )}
            </div>

            <div className="flex flex-wrap gap-3">
              <Button
                variant="outline"
                className="rounded-none font-data text-[11px] uppercase tracking-[0.14em]"
                onClick={handleTest}
                disabled={testing}
              >
                {testing ? 'Testing…' : 'Test connection'}
              </Button>
              <Button
                className="rounded-none font-data text-[11px] uppercase tracking-[0.14em]"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? 'Saving…' : 'Save profile'}
              </Button>
              <Button
                variant="outline"
                className="rounded-none font-data text-[11px] uppercase tracking-[0.14em]"
                onClick={handleDeleteProfile}
              >
                Delete profile
              </Button>
            </div>
          </div>
        </section>

        <section className="space-y-4 border-t border-border pt-8">
          <h3 className="font-display text-xl font-medium">Desktop preferences</h3>
          <div className="space-y-3 text-sm">
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={prefs.startWithWindows}
                onChange={(e) => handlePreferenceChange('startWithWindows', e.target.checked)}
              />
              Start Grow Ledger when Windows starts
            </label>
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={prefs.minimizeToTray}
                onChange={(e) => handlePreferenceChange('minimizeToTray', e.target.checked)}
              />
              Minimize to system tray instead of closing
            </label>
          </div>
        </section>

        <section className="space-y-4 border-t border-border pt-8">
          <h3 className="font-display text-xl font-medium">Maintenance</h3>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" className="rounded-none" onClick={handleExport}>
              Export config
            </Button>
            <Button variant="outline" className="rounded-none" onClick={handleImport}>
              Import config
            </Button>
            <Button variant="outline" className="rounded-none" onClick={handleClearCache}>
              Clear cache
            </Button>
            <Button variant="outline" className="rounded-none" onClick={handleReset}>
              Reset app
            </Button>
          </div>
        </section>

        <div className="flex flex-wrap gap-3 border-t border-border pt-8">
          <Button
            className="rounded-none font-data text-[11px] uppercase tracking-[0.14em]"
            onClick={() => onOpenErp?.()}
          >
            Open application
          </Button>
          <Button
            variant="outline"
            className="rounded-none font-data text-[11px] uppercase tracking-[0.14em]"
            onClick={() => window.electronAPI.openShell('about')}
          >
            About
          </Button>
        </div>
      </div>
    </PageFrame>
  )
}
