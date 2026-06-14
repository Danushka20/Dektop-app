import { useCallback, useEffect, useState } from 'react'
import SplashPage from './pages/SplashPage'
import BackendConfigPage from './pages/BackendConfigPage'
import SettingsPage from './pages/SettingsPage'
import AboutPage from './pages/AboutPage'
import OfflinePage from './pages/OfflinePage'
import SessionExpiredPage from './pages/SessionExpiredPage'
import { ThemeProvider } from '@/components/theme-provider'
import { Toaster } from '@/components/ui/sonner'
import { toast } from 'sonner'

const SPLASH_MS = 2400

function getRouteFromHash() {
  return window.location.hash.replace(/^#\/?/, '') || 'splash'
}

function LoadingScreen({ companyName = 'Grow Ledger' }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 font-ui">
      <h1 className="font-display text-4xl font-medium tracking-tight sm:text-5xl">
        {companyName}
      </h1>
      <div className="mt-10 h-px w-40 overflow-hidden bg-border">
        <div className="h-px w-1/2 animate-[loaderSlide_1.2s_ease-in-out_infinite] bg-foreground" />
      </div>
    </div>
  )
}

function AppShell() {
  const [screen, setScreen] = useState('splash')
  const [config, setConfig] = useState(null)
  const [loading, setLoading] = useState(true)

  const refreshConfig = useCallback(async () => {
    const saved = await window.electronAPI.getConfig()
    setConfig(saved)
    return saved
  }, [])

  const setRoute = useCallback((route) => {
    const next = route || 'splash'
    setScreen(next)
    window.location.hash = `#/${next}`
  }, [])

  const openErp = useCallback(async () => {
    setScreen('loading')
    await window.electronAPI.openErp()
  }, [])

  const proceedAfterSplash = useCallback(async () => {
    const saved = await refreshConfig()

    if (saved.configured) {
      await openErp()
      return
    }

    setRoute('configure')
  }, [openErp, refreshConfig, setRoute])

  useEffect(() => {
    let cancelled = false

    async function init() {
      try {
        const saved = await window.electronAPI.getConfig()
        if (cancelled) return
        setConfig(saved)

        const hashRoute = getRouteFromHash()
        if (hashRoute !== 'splash') {
          setScreen(hashRoute)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    init()

    const unsubscribeNavigate = window.electronAPI.onNavigate((route) => {
      setScreen(route || 'splash')
      window.location.hash = `#/${route || 'splash'}`
    })

    const unsubscribeNetwork = window.electronAPI.onNetworkStatus(() => {
      // Main process handles offline navigation after repeated real network failures.
    })

    const unsubscribeUpdate = window.electronAPI.onUpdateAvailable(({ version }) => {
      toast.info(`Update ${version} is available`, {
        action: {
          label: 'Download',
          onClick: () => window.electronAPI.downloadUpdate(),
        },
      })
    })

    const unsubscribeDownloaded = window.electronAPI.onUpdateDownloaded(({ version }) => {
      toast.success(`Update ${version} downloaded`, {
        action: {
          label: 'Restart',
          onClick: () => window.electronAPI.installUpdate(),
        },
      })
    })

    const onHashChange = () => {
      setScreen(getRouteFromHash())
    }
    window.addEventListener('hashchange', onHashChange)

    return () => {
      cancelled = true
      unsubscribeNavigate?.()
      unsubscribeNetwork?.()
      unsubscribeUpdate?.()
      unsubscribeDownloaded?.()
      window.removeEventListener('hashchange', onHashChange)
    }
  }, [setRoute])

  useEffect(() => {
    if (loading || screen !== 'splash') return undefined

    const timer = window.setTimeout(() => {
      proceedAfterSplash()
    }, SPLASH_MS)

    return () => window.clearTimeout(timer)
  }, [loading, screen, proceedAfterSplash])

  if (loading) {
    return <LoadingScreen companyName={config?.companyName} />
  }

  if (screen === 'splash') {
    return <SplashPage companyName={config?.companyName} />
  }

  if (screen === 'configure') {
    return (
      <BackendConfigPage
        defaults={config}
        onSaved={openErp}
      />
    )
  }

  if (screen === 'settings') {
    return (
      <SettingsPage
        onSaved={refreshConfig}
        onOpenErp={openErp}
      />
    )
  }

  if (screen === 'about') {
    return (
      <AboutPage
        onOpenSettings={() => setRoute('settings')}
        onOpenErp={openErp}
      />
    )
  }

  if (screen === 'offline') {
    return <OfflinePage onRetry={openErp} />
  }

  if (screen === 'session-expired') {
    return <SessionExpiredPage onSignIn={openErp} />
  }

  return <LoadingScreen companyName={config?.companyName} />
}

export default function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} storageKey="grow-ledger-theme">
      <AppShell />
      <Toaster position="bottom-right" richColors closeButton />
    </ThemeProvider>
  )
}
