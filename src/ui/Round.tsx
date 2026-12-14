import { useEffect, useMemo, useRef, useState } from 'react'
import { speak, stopSpeaking, useVoiceStatus } from '../audio/tts'
import { sfx } from '../audio/sfx'
import { letterById, lessonById, wordById } from '../content'
import { answerCard, finishRound, introduce, roundCtx, useApp } from '../db/store'
import { retryExercise, shuffle, type ChoiceEx, type Exercise, type MatchEx } from '../logic/exercises'
import type { AnswerResult, RoundEndResult } from '../logic/progress'
import { buildLessonRound, buildPracticeRound, type RoundPlan } from '../logic/session'
import { comboMultiplier, levelFor, rankFor } from '../logic/xp'
import { Bear, type Mood } from './Bear'
import { Confetti } from './Confetti'
import { say } from './lines'

export type RoundMode = { type: 'lesson'; lessonId: string } | { type: 'practice' }

type Recorded = AnswerResult & { firstTry: boolean; correct: boolean }
type Totals = { total: number; firstCorrect: number; xp: number; maxCombo: number }

/* ───────────────────────── Rahmen: Vorbereiten, Vorstellung, Spiel, Ergebnis ───────────────────────── */

export function Round({ mode, onExit, onAgain }: { mode: RoundMode; onExit: () => void; onAgain: () => void }) {
  const app = useApp()
  const voice = useVoiceStatus()
  const listenOk = !app.settings.muted && voice === 'ok'
  const settled = app.settings.muted || voice !== 'checking'
  const [plan, setPlan] = useState<RoundPlan | null>(null)
  const [phase, setPhase] = useState<'intro' | 'play' | 'result'>('intro')
  const [totals, setTotals] = useState<Totals | null>(null)

  useEffect(() => {
    if (plan || !settled) return
    const p = mode.type === 'lesson' ? buildLessonRound(mode.lessonId, roundCtx(listenOk)) : buildPracticeRound(roundCtx(listenOk))
    setPlan(p)
    setPhase(p.newLetters.length + p.newWords.length > 0 ? 'intro' : 'play')
  }, [plan, settled, listenOk, mode])

  useEffect(() => () => stopSpeaking(), [])

  if (!plan) return <div className="center-screen"><Bear mood="think" size={120} /><p className="muted">Ich suche die passenden Aufgaben …</p></div>

  if (plan.exercises.length === 0)
    return (
      <div className="center-screen">
        <Bear mood="sleepy" size={140} />
        <h2>Nichts zu wiederholen</h2>
        <p className="muted">Spiel erst eine Lektion, dann gibt es hier Wiederholungen und Revanchen.</p>
        <button className="btn primary" onClick={onExit}>Zurück</button>
      </div>
    )

  if (phase === 'intro')
    return (
      <Intro
        plan={plan}
        title={mode.type === 'lesson' ? lessonById.get(mode.lessonId)?.title ?? '' : ''}
        bear={mode.type === 'lesson' ? lessonById.get(mode.lessonId)?.bear ?? '' : ''}
        voiceOk={listenOk || (voice === 'ok' && !app.settings.muted)}
        voiceStatus={voice}
        muted={app.settings.muted}
        onExit={onExit}
        onStart={() => {
          introduce([...plan.newLetters.map((l) => `letter:${l.id}`), ...plan.newWords.map((w) => `word:${w.id}`)])
          setPhase('play')
        }}
      />
    )

  if (phase === 'play')
    return (
      <Play
        plan={plan}
        voiceOk={listenOk}
        onExit={onExit}
        onFinish={(t) => {
          setTotals(t)
          setPhase('result')
        }}
      />
    )

  return <Result mode={mode} totals={totals!} onExit={onExit} onAgain={onAgain} />
}

/* ───────────────────────── Vorstellung neuer Inhalte ───────────────────────── */

function Intro(props: {
  plan: RoundPlan
  title: string
  bear: string
  voiceOk: boolean
  voiceStatus: string
  muted: boolean
  onStart: () => void
  onExit: () => void
}) {
  const { plan } = props
  const app = useApp()
  return (
    <div className="screen round-screen">
      <header className="round-top">
        <button className="icon-btn" onClick={props.onExit} aria-label="Schließen">✕</button>
        <div className="round-title">{props.title}</div>
      </header>
      <div className="scroll">
        <div className="bear-row">
          <Bear mood="happy" size={72} />
          <div className="bubble">{props.bear || 'Neu für dich:'}</div>
        </div>
        {plan.newLetters.length > 0 && (
          <section>
            <h3 className="section-h">Neue Buchstaben</h3>
            <div className="intro-letters">
              {plan.newLetters.map((l) => (
                <div key={l.id} className={`intro-letter ${l.kind === 'falscher-freund' ? 'trap' : ''}`}>
                  <div className="big-letter">{l.upper} {l.lower}</div>
                  <div className="sound">„{l.sound}“</div>
                  <div className="hint">{l.hint}</div>
                </div>
              ))}
            </div>
          </section>
        )}
        {plan.newWords.length > 0 && (
          <section>
            <h3 className="section-h">Neue Wörter</h3>
            <ul className="intro-words">
              {plan.newWords.map((w) => (
                <li key={w.id}>
                  <div>
                    <div className="ru">{w.ru}</div>
                    <div className="muted small">[{w.say}] · {w.de}</div>
                  </div>
                  {props.voiceOk && (
                    <div className="row-gap">
                      <button className="icon-btn" aria-label="Anhören" onClick={() => speak(w.tts)}>🔊</button>
                      <button className="icon-btn" aria-label="Langsam anhören" onClick={() => speak(w.tts, { slow: true, slowRate: app.settings.slowRate })}>🐢</button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
        {props.muted && <p className="note">🔇 Stumm-Modus: Hörübungen werden übersprungen.</p>}
        {!props.muted && props.voiceStatus === 'missing' && (
          <p className="note">🔈 Keine russische Stimme gefunden – Hörübungen werden übersprungen. Wie du sie lädst, steht unter „Mehr“.</p>
        )}
      </div>
      <footer className="bottom-bar">
        <button className="btn primary big" onClick={() => { sfx('tap'); props.onStart() }}>Los geht’s</button>
      </footer>
    </div>
  )
}

/* ───────────────────────── Das Spiel ───────────────────────── */

function Play({ plan, voiceOk, onFinish, onExit }: { plan: RoundPlan; voiceOk: boolean; onFinish: (t: Totals) => void; onExit: () => void }) {
  const app = useApp()
  const [queue, setQueue] = useState<Exercise[]>(plan.exercises)
  const [idx, setIdx] = useState(0)
  const [combo, setCombo] = useState(0)
  const [xpShown, setXpShown] = useState(0)
  const [confirmExit, setConfirmExit] = useState(false)
  const [floatXp, setFloatXp] = useState<{ n: number; id: number } | null>(null)
  const attempted = useRef(new Set<string>())
  const comboRef = useRef(0)
  const idxRef = useRef(0)
  const totals = useRef<Totals>({ total: 0, firstCorrect: 0, xp: 0, maxCombo: 0 })
  const floatId = useRef(0)

  idxRef.current = idx

  function record(key: string, correct: boolean, ms: number): Recorded {
    const firstTry = !attempted.current.has(key)
    attempted.current.add(key)
    const res = answerCard({ key, correct, ms, combo: comboRef.current, firstTry })
    comboRef.current = correct ? comboRef.current + 1 : 0
    setCombo(comboRef.current)
    const t = totals.current
    if (firstTry) {
      t.total += 1
      if (correct) t.firstCorrect += 1
    }
    t.xp += res.xp
    t.maxCombo = Math.max(t.maxCombo, comboRef.current)
    setXpShown(t.xp)
    if (res.xp > 0) setFloatXp({ n: res.xp, id: ++floatId.current })
    if (correct) sfx(comboRef.current >= 3 && comboRef.current % 3 === 0 ? 'combo' : 'correct')
    else sfx('wrong')
    return { ...res, firstTry, correct }
  }

  function requeue(ex: ChoiceEx) {
    const retry = retryExercise(ex, plan.known, Math.random)
    if (!retry) return
    setQueue((q) => {
      const at = Math.min(idxRef.current + 3, q.length)
      return [...q.slice(0, at), retry, ...q.slice(at)]
    })
  }

  function next() {
    if (idxRef.current + 1 >= queue.length) onFinish(totals.current)
    else setIdx(idxRef.current + 1)
  }

  const ex = queue[idx]
  const mult = comboMultiplier(combo + 1)

  return (
    <div className="screen round-screen">
      <header className="round-top">
        <button className="icon-btn" onClick={() => setConfirmExit(true)} aria-label="Runde abbrechen">✕</button>
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={idx}>
          <div className="progress-fill" style={{ width: `${(idx / queue.length) * 100}%` }} />
        </div>
        <div className="chip xp-chip">⭐ {xpShown}</div>
      </header>
      <div className="combo-row">
        {combo >= 3 ? <span className="combo-badge">🔥 Combo ×{mult}</span> : <span className="combo-badge ghost">&nbsp;</span>}
        {floatXp && <span key={floatXp.id} className="xp-float">+{floatXp.n} XP</span>}
      </div>

      {ex.type === 'choice' ? (
        <ChoiceView key={ex.id} ex={ex} record={record} next={next} requeue={requeue} voiceOk={voiceOk} slowRate={app.settings.slowRate} />
      ) : (
        <MatchView key={ex.id} ex={ex} record={record} next={next} />
      )}

      {confirmExit && (
        <div className="modal-back" role="dialog" aria-modal="true">
          <div className="modal">
            <Bear mood="sad" size={88} />
            <h3>Runde abbrechen?</h3>
            <p className="muted">Was du schon beantwortet hast, bleibt gespeichert. Nur der Rundenbonus fehlt.</p>
            <button className="btn primary" onClick={() => setConfirmExit(false)}>Weiterspielen</button>
            <button className="btn ghost" onClick={onExit}>Abbrechen</button>
          </div>
        </div>
      )}
    </div>
  )
}

/* ───────────────────────── Aufgabe mit Auswahl ───────────────────────── */

function ChoiceView(props: {
  ex: ChoiceEx
  record: (key: string, correct: boolean, ms: number) => Recorded
  next: () => void
  requeue: (ex: ChoiceEx) => void
  voiceOk: boolean
  slowRate: number
}) {
  const { ex } = props
  const [sel, setSel] = useState<string | null>(null)
  const [res, setRes] = useState<Recorded | null>(null)
  const [line, setLine] = useState('')
  const t0 = useRef(performance.now())
  const isListen = ex.variant === 'listen-word'
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    t0.current = performance.now()
    if (isListen && props.voiceOk) {
      const t = window.setTimeout(() => speak(ex.audio ?? ''), 300)
      return () => window.clearTimeout(t)
    }
  }, [isListen, props.voiceOk, ex.audio])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  function pick(id: string) {
    if (sel) return
    const correct = id === ex.answerId
    const r = props.record(ex.cardKey, correct, performance.now() - t0.current)
    setSel(id)
    setRes(r)
    setLine(say(correct ? (r.leveledUp ? 'levelUp' : 'correct') : 'wrong'))
    if (!correct && r.firstTry) props.requeue(ex)
    if (props.voiceOk && ex.audio && !isListen) speak(ex.audio)
    if (correct) timer.current = window.setTimeout(props.next, 1400)
  }

  const mood: Mood = !res ? 'think' : res.correct ? 'cheer' : 'sad'
  const short = ex.options.every((o) => o.label.length <= 5)

  return (
    <>
      <div className="scroll exercise">
        <div className="question">{ex.question}</div>
        {isListen ? (
          <div className="listen-box">
            <button className="speaker-xl" onClick={() => speak(ex.audio ?? '')} aria-label="Wort anhören">🔊</button>
            <button className="btn ghost" onClick={() => speak(ex.audio ?? '', { slow: true, slowRate: props.slowRate })}>🐢 Langsam</button>
          </div>
        ) : (
          <div className={`prompt ${ex.sign ? 'sign' : ''} ${ex.variant === 'letter-sound' ? 'letter' : ''}`}>
            <div className="prompt-main">{ex.main}</div>
            {ex.sub && <div className="prompt-sub">{ex.sub}</div>}
            {props.voiceOk && ex.audio && ex.variant !== 'meaning-word' && (
              <button className="icon-btn speaker-sm" onClick={() => speak(ex.audio!)} aria-label="Anhören">🔊</button>
            )}
          </div>
        )}
        <div className={`options ${short ? 'grid' : ''}`}>
          {ex.options.map((o) => {
            const cls = sel ? (o.id === ex.answerId ? 'right' : o.id === sel ? 'wrong' : 'dim') : ''
            return (
              <button key={o.id} className={`option ${cls} ${ex.variant === 'meaning-word' || ex.variant === 'listen-word' || ex.variant === 'sound-letter' ? 'ru' : ''}`} disabled={!!sel} onClick={() => pick(o.id)}>
                {o.label}
              </button>
            )
          })}
        </div>
      </div>

      {res && (
        <div className={`sheet ${res.correct ? 'good' : 'bad'}`} role="status">
          <div className="sheet-head">
            <Bear mood={mood} size={56} />
            <div>
              <div className="sheet-title">{res.correct ? 'Richtig!' : 'Nicht ganz …'} {res.xp > 0 && <span className="xp-tag">+{res.xp} XP</span>}</div>
              <div className="muted small">{line}</div>
            </div>
          </div>
          <div className="sheet-text">{ex.feedback}</div>
          {!res.correct && <div className="muted small">Das kommt gleich noch einmal – als Revanche.</div>}
          {res.leveledUp && <div className="levelup">🎉 Level {res.level}!</div>}
          <button className="btn primary big" onClick={() => { window.clearTimeout(timer.current); props.next() }}>Weiter</button>
        </div>
      )}
    </>
  )
}

/* ───────────────────────── Zuordnen gegen die Zeit ───────────────────────── */

function MatchView(props: {
  ex: MatchEx
  record: (key: string, correct: boolean, ms: number) => Recorded
  next: () => void
}) {
  const { ex } = props
  const lefts = useMemo(() => shuffle(ex.pairs, Math.random), [ex])
  const rights = useMemo(() => shuffle(ex.pairs, Math.random), [ex])
  const [selLeft, setSelLeft] = useState<string | null>(null)
  const [done, setDone] = useState<Set<string>>(new Set())
  const [shake, setShake] = useState<string | null>(null)
  const [timeLeft, setTimeLeft] = useState(ex.seconds)
  const [finished, setFinished] = useState<null | 'done' | 'timeout'>(null)
  const mistakes = useRef(new Set<string>())
  const t0 = useRef(performance.now())
  const doneRef = useRef(done)
  doneRef.current = done
  const finishedRef = useRef(false)

  useEffect(() => {
    const iv = window.setInterval(() => {
      const left = ex.seconds - (performance.now() - t0.current) / 1000
      if (left <= 0 && !finishedRef.current) {
        finishedRef.current = true
        setTimeLeft(0)
        setFinished('timeout')
        // Nicht Geschaffte ohne Fehlversuch zählen als „nicht gewusst" → Revanche
        for (const p of ex.pairs) {
          if (!doneRef.current.has(p.itemId) && !mistakes.current.has(p.itemId)) {
            mistakes.current.add(p.itemId)
            props.record(p.cardKey, false, ex.seconds * 1000)
          }
        }
        sfx('wrong')
      } else if (!finishedRef.current) setTimeLeft(Math.max(0, left))
    }, 100)
    return () => window.clearInterval(iv)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function tapRight(id: string) {
    if (!selLeft || finishedRef.current || done.has(id)) return
    const pair = ex.pairs.find((p) => p.itemId === selLeft)!
    if (id === selLeft) {
      if (!mistakes.current.has(selLeft)) props.record(pair.cardKey, true, performance.now() - t0.current)
      else sfx('tap')
      const nd = new Set(done).add(selLeft)
      setDone(nd)
      setSelLeft(null)
      if (nd.size === ex.pairs.length) {
        finishedRef.current = true
        setFinished('done')
        sfx('done')
      }
    } else {
      if (!mistakes.current.has(selLeft)) {
        mistakes.current.add(selLeft)
        props.record(pair.cardKey, false, performance.now() - t0.current)
      } else sfx('wrong')
      setShake(id)
      window.setTimeout(() => setShake(null), 400)
      setSelLeft(null)
    }
  }

  return (
    <>
      <div className="scroll exercise">
        <div className="question">{ex.question}</div>
        <div className="timer" aria-label={`Noch ${Math.ceil(timeLeft)} Sekunden`}>
          <div className={`timer-fill ${timeLeft < 5 ? 'low' : ''}`} style={{ width: `${(timeLeft / ex.seconds) * 100}%` }} />
        </div>
        <div className="match-grid">
          <div className="match-col">
            {lefts.map((p) => (
              <button
                key={p.itemId}
                className={`tile ru ${done.has(p.itemId) ? 'gone' : ''} ${selLeft === p.itemId ? 'sel' : ''}`}
                disabled={done.has(p.itemId) || !!finished}
                onClick={() => { sfx('tap'); setSelLeft(p.itemId) }}
              >
                {p.left}
              </button>
            ))}
          </div>
          <div className="match-col">
            {rights.map((p) => (
              <button
                key={p.itemId}
                className={`tile ${done.has(p.itemId) ? 'gone' : ''} ${shake === p.itemId ? 'shake' : ''}`}
                disabled={done.has(p.itemId) || !!finished}
                onClick={() => tapRight(p.itemId)}
              >
                {p.right}
              </button>
            ))}
          </div>
        </div>
        {!selLeft && !finished && <p className="muted center small">Tippe erst links einen Buchstaben, dann rechts seinen Laut.</p>}
      </div>
      {finished && (
        <div className={`sheet ${finished === 'done' ? 'good' : 'bad'}`}>
          <div className="sheet-head">
            <Bear mood={finished === 'done' ? 'cheer' : 'think'} size={56} />
            <div className="sheet-title">{finished === 'done' ? 'Alles zugeordnet!' : 'Zeit ist um – kein Problem'}</div>
          </div>
          {finished === 'timeout' && <div className="sheet-text">Was nicht klappte, kommt als Revanche wieder.</div>}
          <button className="btn primary big" onClick={props.next}>Weiter</button>
        </div>
      )}
    </>
  )
}

/* ───────────────────────── Ergebnis ───────────────────────── */

function Result({ mode, totals, onExit, onAgain }: { mode: RoundMode; totals: Totals; onExit: () => void; onAgain: () => void }) {
  const app = useApp()
  const [res, setRes] = useState<RoundEndResult | null>(null)
  const done = useRef(false)
  const acc = totals.total ? totals.firstCorrect / totals.total : 0
  const kind = acc >= 0.9 ? 'roundGood' : acc >= 0.6 ? 'roundOk' : 'roundBad'
  const [line] = useState(() => say(kind))

  useEffect(() => {
    if (done.current) return
    done.current = true
    const r = finishRound({ lessonId: mode.type === 'lesson' ? mode.lessonId : undefined, total: totals.total, firstTryCorrect: totals.firstCorrect })
    setRes(r)
    sfx(r.stars === 3 ? 'levelup' : 'done')
  }, [mode, totals])

  if (!res) return null
  const lv = levelFor(app.profile.xp)
  const sumXp = totals.xp + res.bonus
  return (
    <div className="screen result-screen">
      {(res.stars === 3 || res.leveledUp) && <Confetti />}
      <div className="scroll center">
        <Bear mood={acc >= 0.6 ? 'cheer' : 'happy'} size={140} />
        <div className="stars" aria-label={`${res.stars} von 3 Sternen`}>
          {[1, 2, 3].map((n) => <span key={n} className={n <= res.stars ? 'on' : 'off'}>★</span>)}
        </div>
        <h2>Runde geschafft!</h2>
        <p className="bubble wide">{line}</p>
        <div className="stat-row">
          <div className="stat"><b>+{sumXp}</b><span>XP</span></div>
          <div className="stat"><b>{totals.firstCorrect}/{totals.total}</b><span>auf Anhieb</span></div>
          <div className="stat"><b>+{res.rubel} ₽</b><span>Rubel</span></div>
        </div>
        <div className="level-box">
          <div className="level-line">
            <span>Level {lv.level} · {rankFor(lv.level)}</span>
            <span className="muted small">noch {lv.toNext} XP</span>
          </div>
          <div className="bar"><div className="bar-fill" style={{ width: `${(lv.into / lv.needed) * 100}%` }} /></div>
          {lv.toNext <= 40 && <p className="almost">{say('almost', { n: lv.toNext })}</p>}
        </div>
        {res.leveledUp && <p className="levelup">🎉 Aufstieg: Level {res.level} – {rankFor(res.level)}!</p>}
        {res.streakDone && <p className="streak-msg">🔥 Streak: {app.profile.streak.count} {app.profile.streak.count === 1 ? 'Tag' : 'Tage'}!</p>}
        {res.gotFreeze && <p className="streak-msg">🧊 Du hast einen Streak-Freeze bekommen.</p>}
      </div>
      <footer className="bottom-bar">
        <button className="btn primary big" onClick={onAgain}>Noch eine Runde</button>
        <button className="btn ghost" onClick={onExit}>Fertig</button>
      </footer>
    </div>
  )
}

// Hilfsfunktionen für andere Bildschirme
export const itemLabel = (key: string): string => {
  const [, kind, ...rest] = key.split(':')
  const id = rest.join(':')
  if (kind === 'letter') {
    const l = letterById.get(id)
    return l ? `${l.upper} ${l.lower}` : id
  }
  return wordById.get(id)?.ru ?? id
}
