import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { normalizeApiBaseUrl } from '@/utils/backendConfig'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PageFrame } from '@/components/shell/page-frame'

export default function BackendConfigPage({ defaults, onSaved }) {
  const [companyName, setCompanyName] = useState(defaults?.companyName || 'Grow Ledger')
  const [erpUrl, setErpUrl] = useState(defaults?.erpUrl || '')
  const [backendUrl, setBackendUrl] = useState(defaults?.backendUrl || '')
  const [previewApiUrl, setPreviewApiUrl] = useState('')
  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setPreviewApiUrl(backendUrl.trim() ? normalizeApiBaseUrl(backendUrl) : '')
  }, [backendUrl])

  const handleTest = async () => {
    if (!backendUrl.trim()) {
      toast.error('Enter a backend URL first.')
      return
    }

    setTesting(true)
    const id = toast.loading('Testing connection…')

    try {
      const result = await window.electronAPI.testConnection(backendUrl)

      if (result.ok) {
        toast.success(result.message, { id })
      } else {
        toast.error(result.message, { id })
      }
    } catch (err) {
      toast.error(err.message || 'Connection test failed.', { id })
    } finally {
      setTesting(false)
    }
  }

  const handleSave = async () => {
    if (!backendUrl.trim()) {
      toast.error('Enter a backend URL first.')
      return
    }

    setSaving(true)
    const id = toast.loading('Saving configuration…')

    try {
      await window.electronAPI.saveConfig({ erpUrl, backendUrl, companyName })
      const result = await window.electronAPI.testConnection(backendUrl)

      if (!result.ok) {
        toast.error('Saved, but the server did not respond. Verify the URL.', { id })
        return
      }

      toast.success('Configuration saved. Opening Grow Ledger…', { id })
      setTimeout(() => onSaved(), 600)
    } catch (err) {
      toast.error(err.message || 'Failed to save configuration.', { id })
    } finally {
      setSaving(false)
    }
  }

  return (
    <PageFrame label="Initial setup" step="02 / 02">
      <div className="flex flex-1">
        <section className="hidden w-[42%] flex-col justify-between border-r border-border px-12 py-16 lg:flex">
          <div className="space-y-8">
            <p className="font-data text-[11px] uppercase tracking-[0.28em] text-muted-foreground">
              One-time only
            </p>
            <h1 className="font-display max-w-sm text-5xl font-medium leading-[1.02] tracking-[-0.03em]">
              Connect your backend.
            </h1>
            <p className="max-w-sm text-[15px] leading-7 text-muted-foreground">
              Set the ERP and API addresses once. The application remembers them and
              opens directly to login on every future launch.
            </p>
          </div>

          <ol className="space-y-5 border-t border-border pt-8">
            {[
              'Enter the hosted ERP application URL.',
              'Enter the Laravel backend public directory.',
              'Test the connection, then save.',
            ].map((item, index) => (
              <li key={item} className="flex gap-4 text-sm leading-6">
                <span className="font-data mt-0.5 text-[11px] text-muted-foreground">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="flex flex-1 flex-col justify-center px-8 py-12 lg:px-16">
          <div className="mx-auto w-full max-w-lg space-y-10">
            <div className="space-y-2 lg:hidden">
              <h2 className="font-display text-3xl font-medium tracking-tight">
                Backend configuration
              </h2>
              <p className="text-sm leading-6 text-muted-foreground">
                Required once before your first login.
              </p>
            </div>

            <div className="space-y-7">
              <div className="space-y-2">
                <Label htmlFor="company-name" className="font-data text-[11px] uppercase tracking-[0.16em]">
                  Company name
                </Label>
                <Input
                  id="company-name"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="h-11 rounded-none border-border bg-transparent font-data text-sm shadow-none"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="erp-url" className="font-data text-[11px] uppercase tracking-[0.16em]">
                  ERP URL
                </Label>
                <Input
                  id="erp-url"
                  type="url"
                  value={erpUrl}
                  onChange={(e) => setErpUrl(e.target.value)}
                  placeholder="https://finance.skytechsl.com/sky_erp/"
                  className="h-11 rounded-none border-border bg-transparent font-data text-sm shadow-none"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="backend-url" className="font-data text-[11px] uppercase tracking-[0.16em]">
                  Backend URL
                </Label>
                <Input
                  id="backend-url"
                  type="url"
                  value={backendUrl}
                  onChange={(e) => setBackendUrl(e.target.value)}
                  placeholder="https://finance.skytechsl.com/sky_erp/backend/public"
                  className="h-11 rounded-none border-border bg-transparent font-data text-sm shadow-none"
                />
                <p className="text-xs leading-5 text-muted-foreground">
                  Resolves to <span className="font-data">…/index.php/api</span> for all requests.
                </p>
              </div>

              {previewApiUrl && (
                <div className="border border-border px-4 py-3">
                  <p className="font-data text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                    Resolved endpoint
                  </p>
                  <p className="mt-2 break-all font-data text-xs leading-5">{previewApiUrl}</p>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3 border-t border-border pt-8 sm:flex-row">
              <Button
                variant="outline"
                className="h-11 flex-1 rounded-none font-data text-[11px] uppercase tracking-[0.16em]"
                onClick={handleTest}
                disabled={testing || !backendUrl.trim()}
              >
                {testing ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Testing
                  </>
                ) : (
                  'Test connection'
                )}
              </Button>
              <Button
                className="h-11 flex-1 rounded-none font-data text-[11px] uppercase tracking-[0.16em]"
                onClick={handleSave}
                disabled={saving || !backendUrl.trim()}
              >
                {saving ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Saving
                  </>
                ) : (
                  'Save and continue'
                )}
              </Button>
            </div>
          </div>
        </section>
      </div>
    </PageFrame>
  )
}
