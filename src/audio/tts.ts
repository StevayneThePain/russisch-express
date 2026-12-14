import { useEffect, useState } from 'react'

export type VoiceStatus = 'checking' | 'ok' | 'missing' | 'unsupported'

const supported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window

/** Beste russische Stimme: lokal gespeicherte (offline-fähige) zuerst. */
export function russianVoice(): SpeechSynthesisVoice | undefined {
  if (!supported()) return undefined
  const ru = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('ru'))
  return ru.find((v) => v.localService) ?? ru[0]
}

// Nach der ersten Wartezeit merken: sonst würde jede Runde 2,5 s auf eine fehlende Stimme warten.
let waitedForVoice = false

/** iOS liefert die Stimmenliste oft erst verzögert (Ereignis „voiceschanged"). */
export function useVoiceStatus(): VoiceStatus {
  const [status, setStatus] = useState<VoiceStatus>(() =>
    supported() ? (russianVoice() ? 'ok' : waitedForVoice ? 'missing' : 'checking') : 'unsupported',
  )
  useEffect(() => {
    if (!supported()) return
    const check = () => setStatus(russianVoice() ? 'ok' : 'checking')
    check()
    speechSynthesis.addEventListener?.('voiceschanged', check)
    const t = window.setTimeout(() => {
      waitedForVoice = true
      setStatus((s) => (s === 'ok' ? s : 'missing'))
    }, 2500)
    const poll = window.setInterval(check, 800)
    return () => {
      speechSynthesis.removeEventListener?.('voiceschanged', check)
      window.clearTimeout(t)
      window.clearInterval(poll)
    }
  }, [])
  return status
}

export type SpeakOpts = { slow?: boolean; slowRate?: number }

/** Russischen Text sprechen. Läuft komplett auf dem Gerät, sobald die Stimme geladen ist. */
export function speak(text: string, opts: SpeakOpts = {}): void {
  if (!supported()) return
  try {
    speechSynthesis.cancel() // hängende Ausgabe beenden (iOS)
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'ru-RU'
    const v = russianVoice()
    if (v) u.voice = v
    u.rate = opts.slow ? (opts.slowRate ?? 0.55) : 0.9
    u.pitch = 1
    speechSynthesis.speak(u)
  } catch {
    /* Sprachausgabe ist nur ein Bonus – nie die App stören */
  }
}

export function stopSpeaking() {
  try {
    if (supported()) speechSynthesis.cancel()
  } catch {
    /* egal */
  }
}
