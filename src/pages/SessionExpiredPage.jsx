import { Button } from '@/components/ui/button'
import { PageFrame } from '@/components/shell/page-frame'

export default function SessionExpiredPage({ onSignIn }) {
  return (
    <PageFrame label="Session">
      <div className="mx-auto flex w-full max-w-lg flex-col items-start justify-center px-8 py-20 space-y-6">
        <h1 className="font-display text-4xl font-medium tracking-tight">Session expired</h1>
        <p className="text-sm leading-7 text-muted-foreground">
          Your login session has ended. Sign in again to continue using Grow Ledger.
        </p>
        <Button className="rounded-none" onClick={() => onSignIn?.()}>
          Sign in again
        </Button>
      </div>
    </PageFrame>
  )
}
