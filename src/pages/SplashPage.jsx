import { useEffect, useState } from 'react'

const SPLASH_DURATION = 2400

export default function SplashPage({ companyName = 'Grow Ledger' }) {
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const start = Date.now()
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - start
      const next = Math.min(100, Math.round((elapsed / SPLASH_DURATION) * 100))
      setProgress(next)
      if (next >= 100) window.clearInterval(timer)
    }, 40)

    return () => window.clearInterval(timer)
  }, [])

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 font-ui">
      <h1 className="font-display text-4xl font-medium tracking-tight sm:text-5xl">
        {companyName}
      </h1>

      <div className="mt-10 w-40 space-y-3">
        <div className="h-px w-full overflow-hidden bg-border">
          <div
            className="h-px bg-foreground transition-all duration-300 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className="text-center font-data text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          Loading
        </p>
      </div>
    </div>
  )
}
