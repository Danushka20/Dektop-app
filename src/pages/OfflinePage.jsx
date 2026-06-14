import { Button } from '@/components/ui/button'
import { PageFrame } from '@/components/shell/page-frame'

export default function OfflinePage({ onRetry }) {
  return (
    <PageFrame label="Offline">
      <div className="mx-auto flex w-full max-w-lg flex-col items-start justify-center px-8 py-20 space-y-6">
        <h1 className="font-display text-4xl font-medium tracking-tight">No connection</h1>
        <p className="text-sm leading-7 text-muted-foreground">
          Grow Ledger cannot reach your server right now. Your internet may be fine, but the
          ERP server is not responding. Check backend settings or try again in a moment.
        </p>
        <div className="flex gap-3">
          <Button className="rounded-none" onClick={() => onRetry?.()}>
            Retry
          </Button>
          <Button
            variant="outline"
            className="rounded-none"
            onClick={() => window.electronAPI.openShell('settings')}
          >
            Settings
          </Button>
        </div>
      </div>
    </PageFrame>
  )
}
