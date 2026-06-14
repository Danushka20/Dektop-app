import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { PageFrame } from '@/components/shell/page-frame'

export default function AboutPage({ onOpenSettings, onOpenErp }) {
  const [info, setInfo] = useState(null)

  useEffect(() => {
    window.electronAPI.getAppInfo().then(setInfo)
  }, [])

  return (
    <PageFrame label="About">
      <div className="mx-auto flex w-full max-w-xl flex-col justify-center px-8 py-16 space-y-8">
        <div className="space-y-3">
          <h1 className="font-display text-4xl font-medium tracking-tight">Grow Ledger</h1>
          <p className="text-sm text-muted-foreground">
            Desktop client for SkyTech ERP — accounting, inventory, and operations.
          </p>
        </div>

        <dl className="space-y-4 border border-border p-5 text-sm">
          <div>
            <dt className="font-data text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
              Version
            </dt>
            <dd className="mt-1">{info?.version || '—'}</dd>
          </div>
          <div>
            <dt className="font-data text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
              Company
            </dt>
            <dd className="mt-1">{info?.config?.companyName || 'Grow Ledger'}</dd>
          </div>
          <div>
            <dt className="font-data text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
              ERP URL
            </dt>
            <dd className="mt-1 break-all">{info?.config?.erpUrl || '—'}</dd>
          </div>
          <div>
            <dt className="font-data text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
              Backend URL
            </dt>
            <dd className="mt-1 break-all">{info?.config?.backendUrl || '—'}</dd>
          </div>
          <div>
            <dt className="font-data text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
              Support
            </dt>
            <dd className="mt-1">SkyTech Systems</dd>
          </div>
        </dl>

        <div className="flex flex-wrap gap-3">
          <Button className="rounded-none" onClick={() => onOpenErp?.()}>
            Open application
          </Button>
          <Button variant="outline" className="rounded-none" onClick={() => onOpenSettings?.()}>
            Settings
          </Button>
          <Button
            variant="outline"
            className="rounded-none"
            onClick={() => window.electronAPI.checkUpdates()}
          >
            Check for updates
          </Button>
        </div>
      </div>
    </PageFrame>
  )
}
