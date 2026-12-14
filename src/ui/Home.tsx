import { useEffect, useState } from 'react'
import { stations } from '../content'
import { clearStreakEvent, useApp } from '../db/store'
import { dueCount } from '../logic/session'
import { currentStreak, streakStatus } from '../logic/streak'
import { DAILY_GOAL_XP, levelFor, rankFor } from '../logic/xp'
import { Bear, type Mood } from './Bear'
import { say } from './lines'
import type { RoundMode } from './Round'

const DAY = 86_400_000

export function Home({ onStart, goTo }: { onStart: (m: RoundMode) => void; goTo: (tab: 'mehr') => void }) {
  const app = useApp()
  const { profile, settings, today } = app
  const lv = levelFor(profile.xp)
  const streak = currentStreak(profile.streak, today)
  const status = streakStatus(profile.streak, today)
  const goalXp = profile.daily[today]?.xp ?? 0
  const goalPct = Math.min(100, (goalXp / DAILY_GOAL_XP) * 100)
  const due = dueCount(app.cards, new Set(profile.revanche), Date.now())

  const [talk, setTalk] = useState<{ mood: Mood; text: string }>({ mood: 'happy', text: '' })
  useEffect(() => {
    if (!app.ready) return
    if (app.streakEvent === 'freeze-used') setTalk({ mood: 'happy', text: say('streakFreeze') })
    else if (app.streakEvent === 'lost') setTalk({ mood: 'sad', text: say('streakLost') })
    else if (settings.muted) setTalk({ mood: 'sleepy', text: say('muted') })
    else if (status === 'atRisk' && streak >= 2) setTalk({ mood: 'think', text: `Dein Streak von ${streak} Tagen wartet auf heute!` })
    else if (lv.toNext <= 30 && profile.xp > 0) setTalk({ mood: 'cheer', text: say('almost', { n: lv.toNext }) })
    else if (streak >= 3) setTalk({ mood: 'cheer', text: say('streak', { n: streak }) })
    else setTalk({ mood: 'happy', text: say('welcome') })
    if (app.streakEvent !== 'none') clearStreakEvent()
    // nur beim ersten Anzeigen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.ready])

  const backupDue =
    profile.xp > 0 &&
    Object.keys(profile.daily).length >= 3 &&
    (settings.lastBackupAt === null || Date.now() - settings.lastBackupAt > 7 * DAY)

  return (
    <div className="scroll home">
      <section className="status-card">
        <div className="status-top">
          <div>
            <div className="rank">{rankFor(lv.level)}</div>
            <div className="muted small">Level {lv.level}</div>
          </div>
          <div className="chips">
            <span className={`chip streak ${status === 'done' ? 'on' : ''}`} title="Tages-Streak">🔥 {streak}</span>
            <span className="chip" title="Streak-Freezes">🧊 {profile.streak.freezes}</span>
            <span className="chip" title="Rubel">₽ {profile.rubel}</span>
          </div>
        </div>
        <div className="bar" aria-label="XP bis zum nächsten Level"><div className="bar-fill" style={{ width: `${(lv.into / lv.needed) * 100}%` }} /></div>
        <div className="muted small">{lv.into} / {lv.needed} XP · noch {lv.toNext} bis Level {lv.level + 1}</div>
      </section>

      <div className="bear-row">
        <Bear mood={talk.mood} size={84} />
        <div className="bubble">{talk.text}</div>
      </div>

      <section className="goal">
        <div className="goal-line">
          <span>Tagesziel</span>
          <span className="muted small">{Math.min(goalXp, DAILY_GOAL_XP)} / {DAILY_GOAL_XP} XP {goalXp >= DAILY_GOAL_XP ? '✓' : ''}</span>
        </div>
        <div className="bar gold"><div className="bar-fill" style={{ width: `${goalPct}%` }} /></div>
        <div className="muted small">{goalXp >= DAILY_GOAL_XP ? 'Streak für heute gesichert.' : 'Erreichst du das Tagesziel, wächst dein Streak.'}</div>
      </section>

      {backupDue && (
        <button className="note-card" onClick={() => goTo('mehr')}>
          💾 Dein Fortschritt liegt nur auf diesem Gerät. Jetzt sichern →
        </button>
      )}

      {due > 0 && (
        <button className="revanche-card" onClick={() => onStart({ type: 'practice' })}>
          <div>
            <div className="revanche-title">⚔️ Revanche & Wiederholen</div>
            <div className="muted small">{due} {due === 1 ? 'Karte wartet' : 'Karten warten'} auf dich</div>
          </div>
          <span className="go">▶</span>
        </button>
      )}

      {stations.map((s) => (
        <section key={s.id} className={`station ${s.available ? '' : 'locked'}`}>
          <div className="station-head">
            <div>
              <div className="station-name">{s.name} <span className="ru-inline">{s.ru}</span></div>
              <div className="muted small">{s.theme}{s.available ? '' : ' · folgt später'}</div>
            </div>
            {!s.available && <span className="lock">🔒</span>}
          </div>
          {s.available && s.intro && <p className="muted small station-intro">{s.intro}</p>}
          <ol className="lessons">
            {s.lessons.map((l, i) => {
              const prog = profile.lessons[l.id]
              const prev = i === 0 ? true : (profile.lessons[s.lessons[i - 1].id]?.rounds ?? 0) > 0
              const stars = prog?.bestStars ?? 0
              return (
                <li key={l.id}>
                  <button className={`lesson ${prev ? '' : 'locked'} ${prog ? 'done' : prev ? 'next' : ''}`} disabled={!prev} onClick={() => onStart({ type: 'lesson', lessonId: l.id })}>
                    <span className="node">{prev ? (prog ? '✓' : i + 1) : '🔒'}</span>
                    <span className="lesson-text">
                      <span className="lesson-title">{l.title}</span>
                      <span className="muted small">{l.letters.length ? l.letters.map((c) => c.toUpperCase()).join(' ') : `${l.words.length} Wörter`}</span>
                    </span>
                    <span className="lesson-stars" aria-label={`${stars} Sterne`}>
                      {[1, 2, 3].map((n) => <i key={n} className={n <= stars ? 'on' : ''}>★</i>)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </section>
      ))}
    </div>
  )
}
