import { ThemeToggle } from '@/components/theme-toggle'

export function PageFrame({ children, label, step }) {
  return (
    <div className="flex min-h-screen flex-col bg-background font-ui text-foreground">
      <header className="flex items-center justify-between border-b border-border px-8 py-5">
        <div className="flex items-baseline gap-6">
          <span className="font-display text-lg font-medium tracking-tight">Grow Ledger</span>
          {label && (
            <span className="font-data text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
              {label}
            </span>
          )}
        </div>
        <div className="flex items-center gap-6">
          {step && (
            <span className="font-data text-[11px] text-muted-foreground">{step}</span>
          )}
          <ThemeToggle />
        </div>
      </header>

      <main className="flex flex-1 flex-col">{children}</main>

      <footer className="flex items-center justify-between border-t border-border px-8 py-4">
        <span className="font-data text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
          SkyTech Systems
        </span>
        <span className="font-data text-[11px] text-muted-foreground">Desktop Client</span>
      </footer>
    </div>
  )
}
