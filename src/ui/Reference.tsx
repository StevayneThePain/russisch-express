import { useMemo, useState } from 'react'
import { speak, useVoiceStatus } from '../audio/tts'
import { letters, phrases, stations, stripStress, words } from '../content'
import { useApp } from '../db/store'

/** Spickzettel: Alphabet mit Druck- und Schreibschrift, freigeschaltete Grammatik, gelernte Wörter. */
export function Reference({ onBack }: { onBack: () => void }) {
  const app = useApp()
  const voice = useVoiceStatus()
  const { profile, settings } = app
  const voiceOk = voice === 'ok' && !settings.muted
  const [q, setQ] = useState('')
  const [shown, setShown] = useState(100)
  const known = useMemo(() => new Set(profile.introduced), [profile.introduced])

  const grammar = stations.flatMap((s) =>
    s.lessons.filter((l) => l.grammar && (profile.lessons[l.id]?.rounds ?? 0) > 0).map((l) => ({ id: l.id, station: s.name, g: l.grammar! })),
  )

  const entries = useMemo(() => {
    const all = [
      ...words.filter((w) => known.has(`word:${w.id}`)).map((w) => ({ id: `w:${w.id}`, ru: w.ru, tts: w.tts, say: w.say, de: w.de })),
      ...phrases.filter((p) => known.has(`phrase:${p.id}`)).map((p) => ({ id: `p:${p.id}`, ru: p.ru, tts: p.tts, say: p.say, de: p.de })),
    ]
    const n = q.trim().toLowerCase()
    if (!n) return all
    return all.filter((e) => stripStress(e.ru).toLowerCase().includes(n) || e.de.toLowerCase().includes(n) || e.say.toLowerCase().includes(n))
  }, [known, q])

  return (
    <div className="scroll">
      <div className="row-gap ref-top">
        <button className="icon-btn" onClick={onBack} aria-label="Zurück">←</button>
        <h2 className="page-h">Spickzettel</h2>
      </div>

      <section>
        <h3 className="section-h">Alphabet</h3>
        <p className="muted small">Gelernte Buchstaben sind hell. Links die Druckschrift, rechts die Schreibschrift.</p>
        <ul className="alpha-grid">
          {letters.map((l) => {
            const k = known.has(`letter:${l.id}`)
            return (
              <li key={l.id} className={`alpha ${k ? 'known' : ''} ${l.kind === 'falscher-freund' ? 'trap' : ''}`}>
                <div className="alpha-forms">
                  <span className="alpha-print">{l.upper}{l.lower}</span>
                  <span className="alpha-cursive" aria-hidden="true">{l.upper}{l.lower}</span>
                </div>
                <div className="alpha-sound">{k ? `„${l.sound}“` : '?'}</div>
              </li>
            )
          })}
        </ul>
      </section>

      <section>
        <h3 className="section-h">Grammatik</h3>
        {grammar.length === 0 ? (
          <p className="muted small">Sobald du eine Lektion mit Grammatik spielst (📘 auf der Reise), steht sie hier.</p>
        ) : (
          <>
            <p className="muted small">{grammar.length} Grammatik-Karten. Tippe auf einen Titel zum Aufklappen.</p>
            {grammar.map(({ id, station, g }) => (
              <details key={id} className="grammar-card">
                <summary className="grammar-title">{g.title}<span className="muted small block">{station}</span></summary>
                <p>{g.text}</p>
                <ul className="grammar-ex">
                  {g.examples.map((e) => (
                    <li key={e.ru}>
                      <span className="ru">{e.ru}</span>
                      <span className="muted small">{e.de}</span>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </>
        )}
      </section>

      <section>
        <h3 className="section-h">Meine Wörter ({entries.length})</h3>
        <input className="search" type="search" placeholder="Suchen (Russisch oder Deutsch)" value={q} onChange={(e) => { setQ(e.target.value); setShown(100) }} aria-label="Wörter suchen" />
        {entries.length === 0 ? (
          <p className="muted small">{q ? 'Nichts gefunden.' : 'Noch keine Wörter gelernt.'}</p>
        ) : (
          <ul className="intro-words">
            {entries.slice(0, shown).map((e) => (
              <li key={e.id}>
                <div>
                  <div className="ru">{e.ru}</div>
                  <div className="muted small">[{e.say}] · {e.de}</div>
                </div>
                {voiceOk && <button className="icon-btn" aria-label="Anhören" onClick={() => speak(e.tts)}>🔊</button>}
              </li>
            ))}
          </ul>
        )}
        {entries.length > shown && (
          <button className="btn ghost" onClick={() => setShown((n) => n + 200)}>Mehr anzeigen ({entries.length - shown} weitere)</button>
        )}
      </section>
    </div>
  )
}
