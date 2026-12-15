import { useEffect, useState } from 'react'
import { postcardByStation, stations } from '../content'
import { clearStreakEvent, useApp } from '../db/store'
import { bossBeaten, bossReady, journeyFraction, lessonDone, lessonTotals, lessonUnlocked, nextLesson, stationDone, stationProgress, stationUnlocked } from '../logic/journey'
import { dueCount } from '../logic/session'
import { currentStreak, streakStatus } from '../logic/streak'
import { DAILY_GOAL_XP, levelFor, rankFor } from '../logic/xp'
import { Bear, type Mood } from './Bear'
import { say } from './lines'
import type { RoundMode } from './Round'
import { Train } from './Train'

const DAY = 86_400_000

export type TabId = 'reise' | 'aufgaben' | 'baer' | 'statistik' | 'mehr'

export function Home({ onStart, goTo }: { onStart: (m: RoundMode) => void; goTo: (tab: TabId) => void }) {
  const app = useApp()
  const { profile, settings, today } = app
  const lv = levelFor(profile.xp)
  const streak = currentStreak(profile.streak, today)
  const status = streakStatus(profile.streak, today)
  const goalXp = profile.daily[today]?.xp ?? 0
  const goalPct = Math.min(100, (goalXp / DAILY_GOAL_XP) * 100)
  const due = dueCount(app.cards, new Set(profile.revanche), Date.now())
  const frac = journeyFraction(profile)
  const totals = lessonTotals(profile)
  const next = nextLesson(profile)
  const lastOpenIndex = stations.reduce((acc, _s, i) => (stationUnlocked(profile, i) ? i : acc), 0)
  const currentId = (next ? next.station : stations[lastOpenIndex]).id
  // Fertige Stationen sind eingeklappt; die aktuelle ist offen. Ein Tipp auf den Kopf klappt um.
  const [toggled, setToggled] = useState<Record<string, boolean>>({})

  const [talk, setTalk] = useState<{ mood: Mood; text: string }>({ mood: 'happy', text: '' })
  useEffect(() => {
    if (!app.ready) return
    if (app.streakEvent === 'freeze-used') setTalk({ mood: 'happy', text: say('streakFreeze') })
    else if (app.streakEvent === 'lost') setTalk({ mood: 'sad', text: say('streakLost') })
    else if (settings.muted) setTalk({ mood: 'sleepy', text: say('muted') })
    else if (status === 'atRisk' && streak >= 2) setTalk({ mood: 'think', text: `Dein Streak von ${streak} Tagen wartet auf heute!` })
    else if (profile.chests.length > 0) setTalk({ mood: 'cheer', text: say('chest', { n: profile.chests.length }) })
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

      {profile.chests.length > 0 && (
        <button className="chest-card" onClick={() => goTo('aufgaben')}>
          <span className="chest-ico" aria-hidden="true">🎁</span>
          <span>
            <b>{profile.chests.length === 1 ? 'Eine Truhe wartet' : `${profile.chests.length} Truhen warten`}</b>
            <span className="muted small block">Tippen zum Öffnen</span>
          </span>
          <span className="go">▶</span>
        </button>
      )}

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

      {next && (
        <button className="continue-card" onClick={() => onStart({ type: 'lesson', lessonId: next.station.lessons[next.lessonIndex].id })}>
          <span className="continue-text">
            <b>▶ Weiter lernen</b>
            <span className="small block">{next.station.name} · Lektion {next.lessonIndex + 1}: {next.station.lessons[next.lessonIndex].title}</span>
          </span>
        </button>
      )}

      <section className="journey" aria-label="Deine Reise">
        <div className="journey-top">
          <b>Moskau → Wladiwostok</b>
          <span className="muted small">{totals.done}/{totals.total} Lektionen</span>
        </div>
        <div className="track">
          <div className="rails" />
          <div className="track-dots">
            {stations.map((s, i) => (
              <i key={s.id} className={stationUnlocked(profile, i) ? 'on' : ''} title={s.name} />
            ))}
          </div>
          <div className="train-pos" style={{ left: `${frac * 100}%` }}>
            <Train wagon={profile.equipped.wagon} size={30} />
          </div>
        </div>
      </section>

      {stations.map((s, si) => {
        const open = stationUnlocked(profile, si)
        const done = stationDone(profile, s)
        const card = postcardByStation.get(s.id)
        const prevName = si > 0 ? stations[si - 1].name : ''
        const expanded = open && (toggled[s.id] ?? s.id === currentId)
        const doneCount = stationProgress(profile, s)
        return (
          <section key={s.id} className={`station ${open ? '' : 'locked'}`}>
            {open ? (
              <button className="station-head toggle" aria-expanded={expanded} onClick={() => setToggled((t) => ({ ...t, [s.id]: !expanded }))}>
                <div>
                  <div className="station-name">{s.name} <span className="ru-inline">{s.ru}</span></div>
                  <div className="muted small">{s.theme} · {doneCount}/{s.lessons.length} Lektionen</div>
                </div>
                <span className="lock" aria-label={done ? 'Station geschafft' : undefined}>{done ? '✅' : ''}<span className="chev" aria-hidden="true">{expanded ? '▾' : '▸'}</span></span>
              </button>
            ) : (
              <div className="station-head">
                <div>
                  <div className="station-name">{s.name} <span className="ru-inline">{s.ru}</span></div>
                  <div className="muted small">{s.theme}{!s.available ? ' · folgt später' : ''}</div>
                </div>
                <span className="lock">🔒</span>
              </div>
            )}
            {expanded && s.intro && <p className="muted small station-intro">{s.intro}</p>}
            {s.available && !open && si === lastOpenIndex + 1 && <p className="muted small">Schließe zuerst alle Lektionen von {prevName} ab.</p>}
            {expanded && (
              <ol className="lessons">
                {s.lessons.map((l, i) => {
                  const prog = profile.lessons[l.id]
                  const unlocked = lessonUnlocked(profile, s, i)
                  const stars = prog?.bestStars ?? 0
                  const parts = [
                    l.letters.length ? l.letters.map((c) => c.toUpperCase()).join(' ') : '',
                    l.words.length ? `${l.words.length} Wörter` : '',
                    l.phrases?.length ? `${l.phrases.length} Sätze` : '',
                  ].filter(Boolean)
                  return (
                    <li key={l.id}>
                      <button className={`lesson ${unlocked ? '' : 'locked'} ${lessonDone(profile, l.id) ? 'done' : unlocked ? 'next' : ''}`} disabled={!unlocked} onClick={() => onStart({ type: 'lesson', lessonId: l.id })}>
                        <span className="node">{unlocked ? (prog ? '✓' : i + 1) : '🔒'}</span>
                        <span className="lesson-text">
                          <span className="lesson-title">{l.title}{l.grammar ? ' 📘' : ''}</span>
                          <span className="muted small">{l.letters.length ? parts.slice(0, 1).join('') + (parts.length > 1 ? ' · ' + parts.slice(1).join(' · ') : '') : parts.join(' · ')}</span>
                        </span>
                        <span className="lesson-stars" aria-label={`${stars} Sterne`}>
                          {[1, 2, 3].map((n) => <i key={n} className={n <= stars ? 'on' : ''}>★</i>)}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ol>
            )}
            {expanded && s.boss && (
              <button className={`boss-card ${bossReady(profile, s) ? '' : 'locked'}`} disabled={!bossReady(profile, s)} onClick={() => onStart({ type: 'boss', stationId: s.id })}>
                <span className="boss-emoji small" aria-hidden="true">{s.boss.emoji}</span>
                <span className="lesson-text">
                  <span className="lesson-title">Boss: {s.boss.name}</span>
                  <span className="muted small">
                    {bossReady(profile, s)
                      ? bossBeaten(profile, s.id) ? 'Besiegt – nochmal kämpfen für Rubel und eine Bronze-Truhe' : 'Besiege ihn für Postkarte, Rubel und eine Silber-Truhe'
                      : 'Schließe erst alle Lektionen ab'}
                  </span>
                </span>
                {bossBeaten(profile, s.id) && card ? <span aria-label="Postkarte erhalten">💌</span> : <span>{bossReady(profile, s) ? '⚔️' : '🔒'}</span>}
              </button>
            )}
          </section>
        )
      })}
    </div>
  )
}
