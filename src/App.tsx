import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { setSfxEnabled, sfx } from './audio/sfx'
import { initStore, useApp } from './db/store'
import { Bear } from './ui/Bear'
import { Home } from './ui/Home'
import { Round, type RoundMode } from './ui/Round'
import { Settings } from './ui/Settings'
import { Stats } from './ui/Stats'

type Tab = 'reise' | 'statistik' | 'mehr'

export default function App() {
  const app = useApp()
  const [tab, setTab] = useState<Tab>('reise')
  const [round, setRound] = useState<{ mode: RoundMode; n: number } | null>(null)
  const sw = useRegisterSW({ onRegisterError: (e) => console.warn('Service Worker', e) })
  const [needRefresh] = sw.needRefresh
  const [offlineReady, setOfflineReady] = sw.offlineReady

  useEffect(() => {
    void initStore()
  }, [])

  useEffect(() => {
    setSfxEnabled(app.settings.sfx)
  }, [app.settings.sfx])

  useEffect(() => {
    const root = document.documentElement
    if (app.settings.theme === 'auto') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', app.settings.theme === 'hell' ? 'light' : 'dark')
  }, [app.settings.theme])

  if (!app.ready)
    return (
      <div className="center-screen">
        <Bear mood="sleepy" size={120} />
      </div>
    )

  if (round)
    return (
      <Round
        key={round.n}
        mode={round.mode}
        onExit={() => setRound(null)}
        onAgain={() => setRound({ mode: round.mode, n: round.n + 1 })}
      />
    )

  return (
    <div className="screen">
      {needRefresh && (
        <div className="banner" role="status">
          <span>🆕 Neue Version bereit. Dein Fortschritt bleibt erhalten.</span>
          <button className="btn small-btn primary" onClick={() => void sw.updateServiceWorker(true)}>Aktualisieren</button>
        </div>
      )}
      {offlineReady && !needRefresh && (
        <div className="banner" role="status">
          <span>✈️ Fertig geladen – die App läuft jetzt auch offline.</span>
          <button className="btn small-btn" onClick={() => setOfflineReady(false)}>OK</button>
        </div>
      )}
      <main className="main">
        {tab === 'reise' && <Home onStart={(mode) => setRound({ mode, n: 0 })} goTo={(t) => setTab(t)} />}
        {tab === 'statistik' && <Stats />}
        {tab === 'mehr' && <Settings />}
      </main>
      <nav className="tabbar" aria-label="Hauptmenü">
        {(
          [
            ['reise', '🚂', 'Reise'],
            ['statistik', '📊', 'Statistik'],
            ['mehr', '⚙️', 'Mehr'],
          ] as const
        ).map(([id, icon, label]) => (
          <button key={id} className={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => { sfx('tap'); setTab(id) }}>
            <span className="tab-icon">{icon}</span>
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
