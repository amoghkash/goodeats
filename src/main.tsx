import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.tsx'
import { AuthProvider } from './lib/auth.tsx'
import { isSupabaseConfigured } from './lib/supabase.ts'
import ConfigError from './components/ConfigError.tsx'

const root = createRoot(document.getElementById('root')!)

if (!isSupabaseConfigured) {
  // Missing env vars — show a clear message instead of a blank/grey screen.
  root.render(
    <StrictMode>
      <ConfigError />
    </StrictMode>,
  )
} else {
  // Register the service worker (handles offline shell + push notifications).
  registerSW({
    immediate: true,
    // An installed iOS PWA usually *resumes* rather than relaunches, and the
    // browser only checks for a new service worker on a fresh launch. So check
    // ourselves whenever the app comes back to the foreground (and hourly while
    // it stays open), or a new deploy wouldn't show up until a force-quit.
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => {
        if (navigator.onLine !== false) void registration.update().catch(() => {})
      }
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
      })
      setInterval(check, 60 * 60 * 1000)
    },
    // A new version is ready. Reload into it, but never while you're in the
    // middle of logging a meal: there, wait until the app is backgrounded.
    onNeedReload() {
      const busy = () =>
        document.visibilityState === 'visible' &&
        window.location.pathname.startsWith('/add')
      if (!busy()) {
        window.location.reload()
        return
      }
      document.addEventListener('visibilitychange', function onHide() {
        if (document.visibilityState === 'hidden') {
          document.removeEventListener('visibilitychange', onHide)
          window.location.reload()
        }
      })
    },
  })

  root.render(
    <StrictMode>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </StrictMode>,
  )
}
