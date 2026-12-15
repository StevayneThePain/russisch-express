import { useRef, useState } from 'react'
import { speak, useVoiceStatus } from '../audio/tts'
import { BackupError } from '../db/backup'
import { exportBackupText, importBackupText, resetAll, updateSettings, useApp } from '../db/store'
import { dayKey } from '../logic/time'
import { Reference } from './Reference'

function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle-row">
      <span>
        <span className="toggle-label">{label}</span>
        {hint && <span className="muted small block">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={value} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch" aria-hidden="true" />
    </label>
  )
}

function VoiceHelp() {
  return (
    <div className="help">
      <b>Russische Stimme auf dem iPhone laden</b>
      <ol>
        <li>Öffne die iPhone-<b>Einstellungen</b>.</li>
        <li>Tippe auf <b>Bedienungshilfen → Gesprochene Inhalte → Stimmen</b>.</li>
        <li>Wähle <b>Russisch</b> und tippe auf eine Stimme (z. B. „Milena“ oder „Yuri“). Tippe dort auf das Download-Symbol, bis die Stimme geladen ist.</li>
        <li>Komm zurück in die App und schließe sie einmal ganz (nach oben wischen), dann neu öffnen.</li>
      </ol>
      <p className="muted small">Die Menüs heißen je nach iOS-Version leicht anders. Wenn du die Stimme nicht findest, suche in den Einstellungen nach „Stimmen“. Ist sie einmal geladen, läuft die Sprachausgabe auch im Flugmodus.</p>
    </div>
  )
}

export function Settings() {
  const app = useApp()
  const { settings } = app
  const voice = useVoiceStatus()
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [confirmReset, setConfirmReset] = useState(0)
  const fileRef = useRef<HTMLInputElement>(null)
  const [page, setPage] = useState<'main' | 'ref'>('main')

  async function doExport() {
    try {
      const text = await exportBackupText()
      const name = `russisch-express-${dayKey()}.json`
      const file = new File([text], name, { type: 'application/json' })
      let saved = false
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: 'Russisch-Express Sicherung' })
          saved = true
        } catch (e) {
          if ((e as Error).name === 'AbortError') return
        }
      }
      if (!saved) {
        const url = URL.createObjectURL(file)
        const a = document.createElement('a')
        a.href = url
        a.download = name
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(url), 5000)
      }
      updateSettings({ lastBackupAt: Date.now() })
      setMsg({ kind: 'ok', text: 'Sicherung erstellt. Bewahre die Datei sicher auf (z. B. in „Dateien“ oder iCloud Drive).' })
    } catch (e) {
      setMsg({ kind: 'err', text: `Sichern fehlgeschlagen: ${(e as Error).message}` })
    }
  }

  async function doImport(file: File | undefined) {
    if (!file) return
    try {
      const text = await file.text()
      await importBackupText(text)
      setMsg({ kind: 'ok', text: 'Sicherung eingespielt. Dein Fortschritt ist wieder da.' })
    } catch (e) {
      setMsg({ kind: 'err', text: e instanceof BackupError ? e.message : `Einspielen fehlgeschlagen: ${(e as Error).message}` })
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const last = settings.lastBackupAt ? new Date(settings.lastBackupAt).toLocaleDateString('de-DE') : 'noch nie'

  if (page === 'ref') return <Reference onBack={() => setPage('main')} />

  return (
    <div className="scroll">
      <h2 className="page-h">Mehr</h2>

      <button className="note-card ref-link" onClick={() => setPage('ref')}>📒 Spickzettel: Alphabet, Grammatik, meine Wörter →</button>

      <section className="card">
        <h3 className="section-h">Ton</h3>
        <Toggle label="Stumm-Modus" hint="Für Bus und Bahn: Hörübungen werden übersprungen, nichts wird vorgelesen." value={settings.muted} onChange={(v) => updateSettings({ muted: v })} />
        <Toggle label="Soundeffekte" hint="Kleine Klänge bei richtig, falsch und Level-Aufstieg." value={settings.sfx} onChange={(v) => updateSettings({ sfx: v })} />
        <div className="voice-box">
          <div>
            <b>Russische Stimme:</b>{' '}
            {voice === 'ok' && <span className="ok">gefunden ✓</span>}
            {voice === 'checking' && <span className="muted">suche …</span>}
            {voice === 'missing' && <span className="bad">nicht gefunden</span>}
            {voice === 'unsupported' && <span className="bad">wird hier nicht unterstützt</span>}
          </div>
          {voice === 'ok' && (
            <div className="row-gap">
              <button className="btn small-btn" onClick={() => speak('Привет! Как дела?')}>🔊 Probe</button>
              <button className="btn small-btn" onClick={() => speak('Привет! Как дела?', { slow: true, slowRate: settings.slowRate })}>🐢 Langsam</button>
            </div>
          )}
        </div>
        {voice === 'ok' && (
          <label className="slider-row">
            <span>Tempo „langsam“</span>
            <input type="range" min={0.3} max={0.85} step={0.05} value={settings.slowRate} onChange={(e) => updateSettings({ slowRate: Number(e.target.value) })} />
          </label>
        )}
        {(voice === 'missing' || voice === 'unsupported') && <VoiceHelp />}
        {voice === 'ok' && (
          <details>
            <summary>Wie klingt’s schlecht? Bessere Stimme laden</summary>
            <VoiceHelp />
          </details>
        )}
      </section>

      <section className="card">
        <h3 className="section-h">Schreiben</h3>
        <div className="muted small">Tastatur-Anordnung</div>
        <div className="segmented" role="radiogroup" aria-label="Tastatur">
          {([['abc', 'Raster (ABC)'], ['jcuken', 'Wie am Computer']] as const).map(([id, label]) => (
            <button key={id} role="radio" aria-checked={settings.keyboard === id} className={settings.keyboard === id ? 'on' : ''} onClick={() => updateSettings({ keyboard: id })}>{label}</button>
          ))}
        </div>
        <div className="muted small">Nachspuren</div>
        <div className="segmented" role="radiogroup" aria-label="Schriftart zum Nachspuren">
          {([['beide', 'Beides'], ['druck', 'Druckschrift'], ['schreib', 'Schreibschrift']] as const).map(([id, label]) => (
            <button key={id} role="radio" aria-checked={settings.writeStyle === id} className={settings.writeStyle === id ? 'on' : ''} onClick={() => updateSettings({ writeStyle: id })}>{label}</button>
          ))}
        </div>
        <p className="muted small">Beim Nachspuren wird geprüft, ob dein Strich die Form trifft. Die Strichrichtung und -reihenfolge prüft die App nicht.</p>
      </section>

      <section className="card">
        <h3 className="section-h">Aussehen</h3>
        <Toggle label="Animationen und Konfetti" hint="Aus = ruhige Oberfläche ohne Bewegung." value={settings.anim} onChange={(v) => updateSettings({ anim: v })} />
        <div className="segmented" role="radiogroup" aria-label="Darstellung">
          {(['auto', 'hell', 'dunkel'] as const).map((t) => (
            <button key={t} role="radio" aria-checked={settings.theme === t} className={settings.theme === t ? 'on' : ''} onClick={() => updateSettings({ theme: t })}>
              {t === 'auto' ? 'Automatisch' : t === 'hell' ? 'Hell' : 'Dunkel'}
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <h3 className="section-h">Sicherung</h3>
        <p className="muted small">Dein Fortschritt liegt nur auf diesem Gerät, nirgends sonst. Sichere ihn regelmäßig, besonders vor einem Gerätewechsel. Zuletzt gesichert: <b>{last}</b>.</p>
        <div className="row-gap">
          <button className="btn primary" onClick={doExport}>Sicherung erstellen</button>
          <button className="btn" onClick={() => fileRef.current?.click()}>Sicherung einspielen</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => doImport(e.target.files?.[0])} />
        {msg && <p className={msg.kind === 'ok' ? 'ok-msg' : 'err-msg'} role="status">{msg.text}</p>}
        <p className="muted small">
          Dauerhafter Speicher:{' '}
          {app.persisted === true ? 'vom Browser zugesagt ✓' : app.persisted === false ? 'nicht zugesagt – sichere öfter' : 'unbekannt'}.
          {app.storageError && <b className="bad"> Speichern im Browser klappt gerade nicht (privates Fenster?). Fortschritt geht verloren!</b>}
        </p>
      </section>

      <section className="card">
        <h3 className="section-h">Über die App</h3>
        <p className="muted small">
          Russisch-Express · Version 0.4 (Moskau bis Jekaterinburg, mit Schreiben, Hören, Bossen und Laden). Kein Konto, kein Server, keine Tracker – alles bleibt auf deinem Gerät.
          Wörter, Betonung und Übersetzungen wurden mit KI erstellt und sorgfältig geprüft. Unsicheres würde hier mit ⚠️ markiert; trotzdem keine Gewähr – bei Zweifeln bitte in einem Wörterbuch nachschlagen.
          Die Lautschrift ist eine Lesehilfe für Deutsche, keine exakte Aussprache.
        </p>
      </section>

      <section className="card danger">
        <h3 className="section-h">Alles zurücksetzen</h3>
        <p className="muted small">Löscht deinen gesamten Fortschritt auf diesem Gerät. Erstelle vorher eine Sicherung!</p>
        {confirmReset === 0 && <button className="btn ghost" onClick={() => setConfirmReset(1)}>Fortschritt löschen …</button>}
        {confirmReset === 1 && (
          <div className="row-gap">
            <button className="btn danger-btn" onClick={async () => { await resetAll(); setConfirmReset(0); setMsg({ kind: 'ok', text: 'Alles gelöscht.' }) }}>Ja, endgültig löschen</button>
            <button className="btn" onClick={() => setConfirmReset(0)}>Doch nicht</button>
          </div>
        )}
      </section>
    </div>
  )
}
