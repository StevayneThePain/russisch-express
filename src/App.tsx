import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { setSfxEnabled, sfx } from './audio/sfx'
import { useVoiceStatus } from './audio/tts'
import { shopById } from './content'
import { dismissToast, initStore, useApp } from './db/store'
import { pendingClaims } from './logic/quests'
import { Bear } from './ui/Bear'
import { BearTab } from './ui/BearTab'
import { Home, type TabId } from './ui/Home'
import { Quests } from './ui/Quests'
import { Round, type RoundMode } from './ui/Round'
import { Settings } from './ui/Settings'
import { Stats } from './ui/Stats'

function Toasts() {
  const { toasts } = useApp()
  const first = toasts[0]
  useEffect(() => {
    if (!first) return
    sfx('done')
    const t = window.setTimeout(() => dismissToast(first.id), toasts.length > 1 ? 2400 : 4200)
    return () => window.clearTimeout(t)
  }, [first])
  if (!first) return null
  return (
    <button className="toast" role="status" onClick={() => dismissToast(first.id)}>
      <span className="toast-ico" aria-hidden="true">{first.icon}</span>
      <span>
        <b>{first.title}</b>
        <span className="muted small block">{first.text}{toasts.length > 1 ? ` · +${toasts.length - 1} weitere` : ''}</span>
      </span>
    </button>
  )
}

export default function App() {
  const app = useApp()
  const voice = useVoiceStatus()
  const [tab, setTab] = useState<TabId>('reise')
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

  useEffect(() => {
    document.documentElement.dataset.anim = app.settings.anim ? 'on' : 'off'
  }, [app.settings.anim])

  // Farbthema aus dem Laden
  const themeId = app.profile.equipped.theme
  useEffect(() => {
    const t = shopById.get(themeId)
    const root = document.documentElement
    if (t?.accent) root.style.setProperty('--accent', t.accent)
    else root.style.removeProperty('--accent')
    if (t?.accent2) root.style.setProperty('--accent2', t.accent2)
    else root.style.removeProperty('--accent2')
  }, [themeId])

  if (!app.ready)
    return (
      <div className="center-screen">
        <Bear mood="sleepy" size={120} />
      </div>
    )

  if (round)
    return (
      <>
        <Round
          key={round.n}
          mode={round.mode}
          onExit={() => setRound(null)}
          onAgain={() => setRound({ mode: round.mode, n: round.n + 1 })}
        />
        <Toasts />
      </>
    )

  const listenOk = !app.settings.muted && voice === 'ok'
  const pending = pendingClaims(app.profile, app.today, listenOk)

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
        {tab === 'reise' && <Home onStart={(mode) => setRound({ mode, n: 0 })} goTo={setTab} />}
        {tab === 'aufgaben' && <Quests />}
        {tab === 'baer' && <BearTab />}
        {tab === 'statistik' && <Stats />}
        {tab === 'mehr' && <Settings />}
      </main>
      <Toasts />
      <nav className="tabbar" aria-label="Hauptmenü">
        {(
          [
            ['reise', '🚂', 'Reise'],
            ['aufgaben', '🎯', 'Aufgaben'],
            ['baer', '🐻', 'Bär'],
            ['statistik', '📊', 'Statistik'],
            ['mehr', '⚙️', 'Mehr'],
          ] as const
        ).map(([id, icon, label]) => (
          <button key={id} className={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => { sfx('tap'); setTab(id) }}>
            <span className="tab-icon">
              {icon}
              {id === 'aufgaben' && pending > 0 && <i className="badge" aria-label={`${pending} offen`}>{pending}</i>}
            </span>
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
