import { useMemo } from 'react'
import { letters, phrases, words } from '../content'
import { useApp } from '../db/store'
import { cardKey, isRetiredKey, masteryOf, type Mastery } from '../logic/srs'
import { addDays } from '../logic/time'
import type { Skill } from '../logic/types'
import { itemLabel } from './Round'

const SKILLS: { id: Skill; label: string; icon: string }[] = [
  { id: 'read', label: 'Lesen', icon: '👀' },
  { id: 'write', label: 'Schreiben', icon: '✍️' },
  { id: 'listen', label: 'Hören', icon: '👂' },
]

export function Stats() {
  const { cards, profile, today } = useApp()

  const perSkill = useMemo(() => {
    const out: Record<string, Record<Mastery, number>> = {}
    for (const s of SKILLS) out[s.id] = { neu: 0, wackelt: 0, sitzt: 0 }
    for (const c of cards.values()) if (!isRetiredKey(c.key)) out[c.skill][masteryOf(c)]++
    return out
  }, [cards])

  const weak = useMemo(
    () =>
      [...cards.values()]
        .filter((c) => masteryOf(c) === 'wackelt' && !isRetiredKey(c.key))
        .sort((a, b) => b.lapses - a.lapses || a.stability - b.stability)
        .slice(0, 8),
    [cards],
  )

  /** Pro Buchstabe: schwächster Stand über Lesen, Schreiben, Hören. */
  const alphabet = useMemo(
    () =>
      letters.map((l) => {
        if (!profile.introduced.includes(`letter:${l.id}`)) return { l, state: 'unbekannt' as const }
        const ms = (['read', 'write', 'listen'] as const)
          .map((s) => cards.get(cardKey(s, 'letter', l.id)))
          .filter((c): c is NonNullable<typeof c> => !!c)
          .map(masteryOf)
        const state = ms.includes('wackelt') ? 'wackelt' : ms.length && ms.every((m) => m === 'sitzt') ? 'sitzt' : 'neu'
        return { l, state: state as Mastery }
      }),
    [cards, profile.introduced],
  )

  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDays(today, i - 13)), [today])
  const maxXp = Math.max(40, ...days.map((d) => profile.daily[d]?.xp ?? 0))
  const learnedLetters = profile.introduced.filter((k) => k.startsWith('letter:')).length
  const learnedWords = profile.introduced.filter((k) => k.startsWith('word:') || k.startsWith('phrase:')).length
  const totalAnswers = Object.values(profile.daily).reduce((n, d) => n + d.total, 0)
  const totalCorrect = Object.values(profile.daily).reduce((n, d) => n + d.correct, 0)

  return (
    <div className="scroll">
      <h2 className="page-h">Statistik</h2>
      <section className="stat-row wrap">
        <div className="stat"><b>{learnedLetters}/{letters.length}</b><span>Buchstaben</span></div>
        <div className="stat"><b>{learnedWords}/{words.length + phrases.length}</b><span>Wörter & Sätze</span></div>
        <div className="stat"><b>{totalAnswers ? Math.round((totalCorrect / totalAnswers) * 100) : 0} %</b><span>auf Anhieb</span></div>
      </section>

      <section>
        <h3 className="section-h">Was sitzt, was wackelt</h3>
        {SKILLS.map((s) => {
          const m = perSkill[s.id]
          const total = m.neu + m.wackelt + m.sitzt
          return (
            <div key={s.id} className="skill-row">
              <div className="skill-name">{s.icon} {s.label}</div>
              {total === 0 ? (
                <div className="muted small">Noch nichts geübt.</div>
              ) : (
                <>
                  <div className="stack" role="img" aria-label={`${m.sitzt} sitzt, ${m.wackelt} wackelt, ${m.neu} neu`}>
                    <i className="s-sitzt" style={{ flex: m.sitzt }} />
                    <i className="s-wackelt" style={{ flex: m.wackelt }} />
                    <i className="s-neu" style={{ flex: m.neu }} />
                  </div>
                  <div className="muted small">✅ {m.sitzt} sitzt · 🟠 {m.wackelt} wackelt · ⚪ {m.neu} neu</div>
                </>
              )}
            </div>
          )
        })}
      </section>

      <section>
        <h3 className="section-h">Alphabet-Karte</h3>
        <ul className="alpha-map" aria-label="Stand pro Buchstabe">
          {alphabet.map(({ l, state }) => (
            <li key={l.id} className={`am am-${state}`} title={`${l.upper}${l.lower}: ${state === 'unbekannt' ? 'noch nicht gelernt' : state}`}>
              <span>{l.upper}</span>
            </li>
          ))}
        </ul>
        <p className="muted small">Grün sitzt, orange wackelt, grau neu oder noch nicht gelernt.</p>
      </section>

      <section>
        <h3 className="section-h">Letzte 14 Tage (XP)</h3>
        <div className="history" role="img" aria-label="XP der letzten 14 Tage">
          {days.map((d) => {
            const xp = profile.daily[d]?.xp ?? 0
            return (
              <div key={d} className="hist-col" title={`${d}: ${xp} XP`}>
                <div className="hist-bar" style={{ height: `${(xp / maxXp) * 100}%` }} />
                <div className="hist-label">{Number(d.slice(8))}</div>
              </div>
            )
          })}
        </div>
      </section>

      <section>
        <h3 className="section-h">Wackelkandidaten</h3>
        {weak.length === 0 ? (
          <p className="muted small">Noch keine – oder alles sitzt. 🎉</p>
        ) : (
          <ul className="weak">
            {weak.map((c) => (
              <li key={c.key}>
                <span className="ru">{itemLabel(c.key)}</span>
                <span className="muted small">{c.skill === 'listen' ? '👂' : c.skill === 'write' ? '✍️' : '👀'} hält ca. {Math.max(1, Math.round(c.stability))} {Math.round(c.stability) <= 1 ? 'Tag' : 'Tage'}{c.lapses > 0 ? ` · ${c.lapses}× falsch` : ''}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
