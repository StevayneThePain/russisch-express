import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { speak, stopSpeaking, useVoiceStatus } from '../audio/tts'
import { sfx } from '../audio/sfx'
import { letterById, lessonById, phraseById, postcardByStation, stationById, stripStress, wordById, type Phrase } from '../content'
import { answerCard, finishBoss, finishRound, introduce, roundCtx, useApp } from '../db/store'
import { retryExercise, shuffle, type BuildEx, type ChoiceEx, type Exercise, type MatchEx, type TraceEx, type TypeEx } from '../logic/exercises'
import type { AnswerResult, BossReward, RoundEndResult } from '../logic/progress'
import { buildBossRound, buildLessonRound, buildPracticeRound, type RoundPlan } from '../logic/session'
import type { TraceScore } from '../logic/trace'
import { comboMultiplier, levelFor, rankFor } from '../logic/xp'
import { Bear, type Mood } from './Bear'
import { Confetti } from './Confetti'
import { Keyboard } from './Keyboard'
import { say } from './lines'
import { Postcard } from './Postcard'
import { TraceCanvas, type TraceHandle } from './TraceCanvas'

export type RoundMode = { type: 'lesson'; lessonId: string } | { type: 'practice' } | { type: 'boss'; stationId: string }

type Recorded = AnswerResult & { firstTry: boolean; correct: boolean }
type RecordFn = (key: string, correct: boolean, ms: number) => Recorded
type Totals = { total: number; firstCorrect: number; xp: number; maxCombo: number; lost?: boolean }

const BOSS_LIVES = 3

/* ───────────────────────── Rahmen: Vorbereiten, Vorstellung, Spiel, Ergebnis ───────────────────────── */

export function Round({ mode, onExit, onAgain }: { mode: RoundMode; onExit: () => void; onAgain: () => void }) {
  const app = useApp()
  const voice = useVoiceStatus()
  const listenOk = !app.settings.muted && voice === 'ok'
  const settled = app.settings.muted || voice !== 'checking'
  const [plan, setPlan] = useState<RoundPlan | null>(null)
  const [phase, setPhase] = useState<'bossintro' | 'intro' | 'play' | 'result'>('intro')
  const [totals, setTotals] = useState<Totals | null>(null)

  useEffect(() => {
    if (plan || !settled) return
    const ctx = roundCtx(listenOk)
    const p = mode.type === 'lesson' ? buildLessonRound(mode.lessonId, ctx) : mode.type === 'boss' ? buildBossRound(mode.stationId, ctx) : buildPracticeRound(ctx)
    setPlan(p)
    setPhase(mode.type === 'boss' ? 'bossintro' : p.newLetters.length + p.newWords.length + p.newPhrases.length > 0 ? 'intro' : 'play')
  }, [plan, settled, listenOk, mode])

  useEffect(() => () => stopSpeaking(), [])

  if (!plan)
    return (
      <div className="center-screen">
        <Bear mood="think" size={120} />
        <p className="muted">Ich suche die passenden Aufgaben …</p>
      </div>
    )

  if (plan.exercises.length === 0)
    return (
      <div className="center-screen">
        <Bear mood="sleepy" size={140} />
        <h2>Nichts zu wiederholen</h2>
        <p className="muted">Spiel erst eine Lektion, dann gibt es hier Wiederholungen und Revanchen.</p>
        <button className="btn primary" onClick={onExit}>Zurück</button>
      </div>
    )

  if (phase === 'bossintro' && mode.type === 'boss') {
    const boss = stationById.get(mode.stationId)?.boss
    return (
      <div className="screen round-screen">
        <header className="round-top">
          <button className="icon-btn" onClick={onExit} aria-label="Schließen">✕</button>
          <div className="round-title">Boss-Kampf</div>
        </header>
        <div className="scroll center boss-intro">
          <div className="boss-emoji" aria-hidden="true">{boss?.emoji}</div>
          <h2>{boss?.name}</h2>
          <p className="bubble wide">{boss?.intro}</p>
          <div className="boss-rules">
            <span>❤️❤️❤️ Drei Leben</span>
            <span>🎯 {plan.exercises.length} Aufgaben, nur Wiederholung</span>
          </div>
          <Bear mood="think" size={96} />
        </div>
        <footer className="bottom-bar">
          <button className="btn primary big" onClick={() => { sfx('tap'); setPhase('play') }}>Kampf beginnen</button>
        </footer>
      </div>
    )
  }

  if (phase === 'intro' && mode.type !== 'boss')
    return (
      <Intro
        plan={plan}
        lessonId={mode.type === 'lesson' ? mode.lessonId : undefined}
        voiceOk={listenOk || (voice === 'ok' && !app.settings.muted)}
        voiceStatus={voice}
        muted={app.settings.muted}
        onExit={onExit}
        onStart={() => {
          introduce([
            ...plan.newLetters.map((l) => `letter:${l.id}`),
            ...plan.newWords.map((w) => `word:${w.id}`),
            ...plan.newPhrases.map((p) => `phrase:${p.id}`),
          ])
          setPhase('play')
        }}
      />
    )

  if (phase === 'play')
    return (
      <Play
        plan={plan}
        voiceOk={listenOk}
        boss={mode.type === 'boss' ? mode.stationId : undefined}
        onExit={onExit}
        onFinish={(t) => {
          setTotals(t)
          setPhase('result')
        }}
      />
    )

  if (mode.type === 'boss') return <BossResult stationId={mode.stationId} totals={totals!} onExit={onExit} onAgain={onAgain} />
  return <Result mode={mode} totals={totals!} onExit={onExit} onAgain={onAgain} />
}

/* ───────────────────────── Vorstellung neuer Inhalte ───────────────────────── */

function PhraseList({ phrases, voiceOk, slowRate }: { phrases: Phrase[]; voiceOk: boolean; slowRate: number }) {
  return (
    <ul className="intro-words">
      {phrases.map((p) => (
        <li key={p.id} className={p.dialog ? `dialog sp-${p.speaker ?? 'x'}` : ''}>
          <div>
            {p.speaker && <span className="speaker-tag">{p.speaker === 'A' ? 'Du' : 'Gegenüber'}</span>}
            <div className="ru">{p.ru}</div>
            <div className="muted small">[{p.say}] · {p.de}</div>
          </div>
          {voiceOk && (
            <div className="row-gap">
              <button className="icon-btn" aria-label="Anhören" onClick={() => speak(p.tts)}>🔊</button>
              <button className="icon-btn" aria-label="Langsam anhören" onClick={() => speak(p.tts, { slow: true, slowRate })}>🐢</button>
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

function Intro(props: {
  plan: RoundPlan
  lessonId?: string
  voiceOk: boolean
  voiceStatus: string
  muted: boolean
  onStart: () => void
  onExit: () => void
}) {
  const { plan } = props
  const app = useApp()
  const lesson = props.lessonId ? lessonById.get(props.lessonId) : undefined
  return (
    <div className="screen round-screen">
      <header className="round-top">
        <button className="icon-btn" onClick={props.onExit} aria-label="Schließen">✕</button>
        <div className="round-title">{lesson?.title ?? ''}</div>
      </header>
      <div className="scroll">
        <div className="bear-row">
          <Bear mood="happy" size={72} />
          <div className="bubble">{lesson?.bear || 'Neu für dich:'}</div>
        </div>
        {lesson?.grammar && (
          <section className="grammar-card">
            <h3 className="section-h">Kleine Grammatik</h3>
            <div className="grammar-title">{lesson.grammar.title}</div>
            <p>{lesson.grammar.text}</p>
            <ul className="grammar-ex">
              {lesson.grammar.examples.map((e) => (
                <li key={e.ru}>
                  <span className="ru">{e.ru}</span>
                  <span className="muted small">{e.de}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {plan.newLetters.length > 0 && (
          <section>
            <h3 className="section-h">Neue Buchstaben</h3>
            <div className="intro-letters">
              {plan.newLetters.map((l) => (
                <div key={l.id} className={`intro-letter ${l.kind === 'falscher-freund' ? 'trap' : ''}`}>
                  <div className="big-letter">
                    {l.upper} {l.lower}
                    <span className="cursive-form" aria-label="Schreibschrift">{l.upper} {l.lower}</span>
                  </div>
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
                    <div className="muted small">[{w.say}] · {w.de}{w.geprueft ? '' : ' ⚠️'}</div>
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
        {plan.newPhrases.length > 0 && (
          <section>
            <h3 className="section-h">{plan.newPhrases.some((p) => p.dialog) ? 'Neue Sätze und Gespräche' : 'Neue Sätze'}</h3>
            <PhraseList phrases={plan.newPhrases} voiceOk={props.voiceOk} slowRate={app.settings.slowRate} />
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

function Play({ plan, voiceOk, boss, onFinish, onExit }: { plan: RoundPlan; voiceOk: boolean; boss?: string; onFinish: (t: Totals) => void; onExit: () => void }) {
  const app = useApp()
  const bossInfo = boss ? stationById.get(boss)?.boss : undefined
  const [queue, setQueue] = useState<Exercise[]>(plan.exercises)
  const [idx, setIdx] = useState(0)
  const [combo, setCombo] = useState(0)
  const [xpShown, setXpShown] = useState(0)
  const [lives, setLives] = useState(boss ? BOSS_LIVES : 0)
  const [confirmExit, setConfirmExit] = useState(false)
  const [floatXp, setFloatXp] = useState<{ n: number; id: number } | null>(null)
  const attempted = useRef(new Set<string>())
  const comboRef = useRef(0)
  const idxRef = useRef(0)
  const livesRef = useRef(boss ? BOSS_LIVES : 0)
  const totals = useRef<Totals>({ total: 0, firstCorrect: 0, xp: 0, maxCombo: 0 })
  const floatId = useRef(0)

  idxRef.current = idx

  const record: RecordFn = (key, correct, ms) => {
    const firstTry = !attempted.current.has(key)
    attempted.current.add(key)
    const res = answerCard({ key, correct, ms, combo: comboRef.current, firstTry })
    comboRef.current = correct ? comboRef.current + 1 : 0
    setCombo(comboRef.current)
    const t = totals.current
    if (firstTry) {
      t.total += 1
      if (correct) t.firstCorrect += 1
      if (!correct && boss) {
        livesRef.current -= 1
        setLives(livesRef.current)
      }
    }
    t.xp += res.xp
    t.maxCombo = Math.max(t.maxCombo, comboRef.current)
    setXpShown(t.xp)
    if (res.xp > 0) setFloatXp({ n: res.xp, id: ++floatId.current })
    if (correct) sfx(comboRef.current >= 3 && comboRef.current % 3 === 0 ? 'combo' : 'correct')
    else sfx('wrong')
    return { ...res, firstTry, correct }
  }

  function requeue(ex: Exercise) {
    if (boss) return // im Boss-Kampf gibt es keine zweite Chance
    const retry = retryExercise(ex, plan.known, Math.random, { style: app.settings.writeStyle, audioOk: voiceOk })
    if (!retry) return
    setQueue((q) => {
      const at = Math.min(idxRef.current + 3, q.length)
      return [...q.slice(0, at), retry, ...q.slice(at)]
    })
  }

  function next() {
    if (boss && livesRef.current <= 0) onFinish({ ...totals.current, lost: true })
    else if (idxRef.current + 1 >= queue.length) onFinish(totals.current)
    else setIdx(idxRef.current + 1)
  }

  const ex = queue[idx]
  const mult = comboMultiplier(combo + 1)
  const common = { record, next, requeue, voiceOk, slowRate: app.settings.slowRate }
  const bossHp = Math.max(0, ((queue.length - idx) / queue.length) * 100)

  return (
    <div className="screen round-screen">
      <header className="round-top">
        <button className="icon-btn" onClick={() => setConfirmExit(true)} aria-label="Runde abbrechen">✕</button>
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={idx}>
          <div className="progress-fill" style={{ width: `${(idx / queue.length) * 100}%` }} />
        </div>
        <div className="chip xp-chip">⭐ {xpShown}</div>
      </header>
      {boss && (
        <div className="boss-hud">
          <span className="boss-mini" aria-hidden="true">{bossInfo?.emoji}</span>
          <div className="boss-hp" role="img" aria-label={`${bossInfo?.name}: ${Math.round(bossHp)} Prozent Leben`}>
            <div className="boss-hp-fill" style={{ width: `${bossHp}%` }} />
          </div>
          <span className="hearts" aria-label={`${lives} Leben`}>
            {Array.from({ length: BOSS_LIVES }, (_, i) => <i key={i} className={i < lives ? 'on' : ''}>❤</i>)}
          </span>
        </div>
      )}
      <div className="combo-row">
        {combo >= 3 ? <span className="combo-badge">🔥 Combo ×{mult}</span> : <span className="combo-badge ghost">&nbsp;</span>}
        {floatXp && <span key={floatXp.id} className="xp-float">+{floatXp.n} XP</span>}
      </div>

      {ex.type === 'choice' && <ChoiceView key={ex.id} ex={ex} {...common} />}
      {ex.type === 'match' && <MatchView key={ex.id} ex={ex} record={record} next={next} />}
      {ex.type === 'trace' && <TraceView key={ex.id} ex={ex} {...common} />}
      {ex.type === 'build' && <BuildView key={ex.id} ex={ex} {...common} />}
      {ex.type === 'type' && <TypeView key={ex.id} ex={ex} {...common} />}

      {confirmExit && (
        <div className="modal-back" role="dialog" aria-modal="true">
          <div className="modal">
            <Bear mood="sad" size={88} />
            <h3>{boss ? 'Kampf aufgeben?' : 'Runde abbrechen?'}</h3>
            <p className="muted">{boss ? 'Der Boss zählt das als Niederlage. Was du beantwortet hast, bleibt gespeichert.' : 'Was du schon beantwortet hast, bleibt gespeichert. Nur der Rundenbonus fehlt.'}</p>
            <button className="btn primary" onClick={() => setConfirmExit(false)}>Weiterspielen</button>
            <button className="btn ghost" onClick={onExit}>Abbrechen</button>
          </div>
        </div>
      )}
    </div>
  )
}

type ViewProps<E> = {
  ex: E
  record: RecordFn
  next: () => void
  requeue: (ex: Exercise) => void
  voiceOk: boolean
  slowRate: number
}

/** Untere Rückmeldung nach einer Antwort. */
function Sheet({ res, line, feedback, onNext, extra }: { res: Recorded; line: string; feedback: ReactNode; onNext: () => void; extra?: ReactNode }) {
  const mood: Mood = res.correct ? 'cheer' : 'sad'
  return (
    <div className={`sheet ${res.correct ? 'good' : 'bad'}`} role="status">
      <div className="sheet-head">
        <Bear mood={mood} size={56} />
        <div>
          <div className="sheet-title">{res.correct ? 'Richtig!' : 'Nicht ganz …'} {res.xp > 0 && <span className="xp-tag">+{res.xp} XP</span>}</div>
          <div className="muted small">{line}</div>
        </div>
      </div>
      <div className="sheet-text">{feedback}</div>
      {extra}
      {!res.correct && <div className="muted small">Das kommt gleich noch einmal – als Revanche.</div>}
      {res.leveledUp && <div className="levelup">🎉 Level {res.level}!</div>}
      <button className="btn primary big" onClick={onNext}>Weiter</button>
    </div>
  )
}

const lineFor = (r: Recorded) => say(r.correct ? (r.leveledUp ? 'levelUp' : 'correct') : 'wrong')

/* ───────────────────────── Aufgabe mit Auswahl ───────────────────────── */

const RU_OPTION: ChoiceEx['variant'][] = ['meaning-word', 'listen-word', 'sound-letter', 'listen-letter', 'meaning-phrase']

function ChoiceView(props: ViewProps<ChoiceEx>) {
  const { ex } = props
  const [sel, setSel] = useState<string | null>(null)
  const [res, setRes] = useState<Recorded | null>(null)
  const [line, setLine] = useState('')
  const t0 = useRef(performance.now())
  const isListen = ex.variant.startsWith('listen')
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
    setLine(lineFor(r))
    if (!correct && r.firstTry) props.requeue(ex)
    if (props.voiceOk && ex.audio && !isListen) speak(ex.audio)
    if (correct) timer.current = window.setTimeout(props.next, 1400)
  }

  const short = ex.options.every((o) => o.label.length <= 5)
  const long = ex.main.length > 14

  return (
    <>
      <div className="scroll exercise">
        <div className="question">{ex.question}</div>
        {isListen ? (
          <div className="listen-box">
            <button className="speaker-xl" onClick={() => speak(ex.audio ?? '')} aria-label="Anhören">🔊</button>
            <button className="btn ghost" onClick={() => speak(ex.audio ?? '', { slow: true, slowRate: props.slowRate })}>🐢 Langsam</button>
          </div>
        ) : (
          <div className={`prompt ${ex.sign ? 'sign' : ''} ${ex.variant === 'letter-sound' || ex.variant === 'letter-role' ? 'letter' : ''}`}>
            <div className={`prompt-main ${long ? 'long' : ''}`}>{ex.main}</div>
            {ex.sub && <div className="prompt-sub">{ex.sub}</div>}
            {props.voiceOk && ex.audio && ex.variant !== 'meaning-word' && ex.variant !== 'meaning-phrase' && (
              <button className="icon-btn speaker-sm" onClick={() => speak(ex.audio!)} aria-label="Anhören">🔊</button>
            )}
          </div>
        )}
        <div className={`options ${short ? 'grid' : ''}`}>
          {ex.options.map((o) => {
            const cls = sel ? (o.id === ex.answerId ? 'right' : o.id === sel ? 'wrong' : 'dim') : ''
            return (
              <button key={o.id} className={`option ${cls} ${RU_OPTION.includes(ex.variant) ? 'ru' : ''}`} disabled={!!sel} onClick={() => pick(o.id)}>
                {o.label}
              </button>
            )
          })}
        </div>
      </div>
      {res && <Sheet res={res} line={line} feedback={ex.feedback} onNext={() => { window.clearTimeout(timer.current); props.next() }} />}
    </>
  )
}

/* ───────────────────────── Schreiben: Nachspuren ───────────────────────── */

function TraceView(props: ViewProps<TraceEx>) {
  const { ex } = props
  const handle = useRef<TraceHandle>(null)
  const [ink, setInk] = useState(false)
  const [phase, setPhase] = useState<'draw' | 'rate' | 'done'>('draw')
  const [res, setRes] = useState<Recorded | null>(null)
  const [score, setScore] = useState<TraceScore | null>(null)
  const [line, setLine] = useState('')
  const t0 = useRef(performance.now())

  function settle(correct: boolean) {
    const r = props.record(ex.cardKey, correct, performance.now() - t0.current)
    setRes(r)
    setLine(lineFor(r))
    setPhase('done')
    if (!correct && r.firstTry) props.requeue(ex)
  }

  function check() {
    const h = handle.current
    if (!h) return
    if (ex.assist === 'guide') {
      const s = h.evaluate()
      setScore(s)
      settle(s.passed)
    } else {
      h.reveal()
      setPhase('rate')
    }
  }

  const hint =
    score && res && !res.correct
      ? score.precision < 0.6
        ? 'Der Strich ging oft neben die Vorlage. Fahre die graue Linie langsam nach.'
        : 'Es fehlten noch Teile des Buchstabens. Fahre die ganze Form nach.'
      : null

  return (
    <>
      <div className="scroll exercise">
        <div className="question">{ex.question}</div>
        <div className="trace-sound">„{ex.sound}“</div>
        <TraceCanvas ref={handle} glyph={ex.glyph} style={ex.style} assist={ex.assist} disabled={phase !== 'draw'} onInk={setInk} />
        {phase === 'draw' && (
          <div className="row-gap trace-actions">
            <button className="btn" onClick={() => handle.current?.clear()} disabled={!ink}>↺ Neu</button>
            <button className="btn primary grow" onClick={check} disabled={!ink}>{ex.assist === 'guide' ? 'Fertig' : 'Vergleichen'}</button>
          </div>
        )}
        {phase === 'draw' && <p className="muted small center">{ex.assist === 'guide' ? 'Mit dem Finger über die graue Form fahren. Die Strichfolge wird nicht geprüft.' : 'Schreibe den Buchstaben ohne Vorlage. Danach siehst du sie zum Vergleichen.'}</p>}
        {phase === 'rate' && (
          <div className="rate-box">
            <p className="center"><b>Sieht dein Buchstabe so ähnlich aus?</b></p>
            <div className="row-gap">
              <button className="btn grow good-btn" onClick={() => settle(true)}>✓ Ja, passt</button>
              <button className="btn grow bad-btn" onClick={() => settle(false)}>✗ Nicht ganz</button>
            </div>
          </div>
        )}
      </div>
      {res && (
        <Sheet
          res={res}
          line={line}
          feedback={ex.feedback}
          extra={
            <>
              {score && <div className="muted small">Genauigkeit: {Math.round(Math.min(score.coverage, score.precision) * 100)} %{hint ? ` · ${hint}` : ''}</div>}
            </>
          }
          onNext={props.next}
        />
      )}
    </>
  )
}

/* ───────────────────────── Schreiben: Kacheln ───────────────────────── */

function BuildView(props: ViewProps<BuildEx>) {
  const { ex } = props
  const [placed, setPlaced] = useState<number[]>([])
  const [res, setRes] = useState<Recorded | null>(null)
  const [line, setLine] = useState('')
  const t0 = useRef(performance.now())
  const isWord = ex.joiner === ''
  const norm = (s: string) => stripStress(s).toLowerCase()

  useEffect(() => {
    t0.current = performance.now()
  }, [ex.id])

  function check() {
    const got = placed.map((i) => ex.tiles[i].label)
    const correct = got.length === ex.target.length && got.every((g, i) => norm(g) === norm(ex.target[i]))
    const r = props.record(ex.cardKey, correct, performance.now() - t0.current)
    setRes(r)
    setLine(lineFor(r))
    if (!correct && r.firstTry) props.requeue(ex)
    if (props.voiceOk && ex.audio) speak(ex.audio)
  }

  const done = !!res
  return (
    <>
      <div className="scroll exercise">
        <div className="question">{ex.question}</div>
        <div className="prompt">
          <div className={`prompt-main ${ex.prompt.length > 14 ? 'long' : ''}`}>{ex.prompt}</div>
          {props.voiceOk && ex.audio && (
            <button className="icon-btn speaker-sm" onClick={() => speak(ex.audio!)} aria-label="Anhören">🔊</button>
          )}
        </div>
        <div className={`answer-row ${res ? (res.correct ? 'right' : 'wrong') : ''}`} aria-label="Dein Wort">
          {placed.length === 0 && <span className="muted small placeholder">Tippe die Kacheln in der richtigen Reihenfolge an</span>}
          {placed.map((i, n) => (
            <button key={i} className="tile-btn placed ru" disabled={done} onClick={() => { sfx('tap'); setPlaced(placed.filter((_, k) => k !== n)) }}>
              {ex.tiles[i].label}
            </button>
          ))}
        </div>
        <div className={`tile-pool ${isWord ? 'letters' : 'words'}`}>
          {ex.tiles.map((t, i) => (
            <button key={t.id} className="tile-btn ru" disabled={done || placed.includes(i)} onClick={() => { sfx('tap'); setPlaced([...placed, i]) }}>
              {t.label}
            </button>
          ))}
        </div>
        {!done && (
          <div className="row-gap trace-actions">
            <button className="btn" onClick={() => setPlaced([])} disabled={placed.length === 0}>↺ Neu</button>
            <button className="btn primary grow" onClick={check} disabled={placed.length === 0}>Prüfen</button>
          </div>
        )}
      </div>
      {res && <Sheet res={res} line={line} feedback={ex.feedback} onNext={props.next} />}
    </>
  )
}

/* ───────────────────────── Schreiben: Tastatur ───────────────────────── */

function TypeView(props: ViewProps<TypeEx>) {
  const { ex } = props
  const app = useApp()
  const [text, setText] = useState('')
  const [res, setRes] = useState<Recorded | null>(null)
  const [line, setLine] = useState('')
  const t0 = useRef(performance.now())
  const textRef = useRef('')
  const doneRef = useRef(false)
  textRef.current = text

  useEffect(() => {
    t0.current = performance.now()
    if (ex.promptKind === 'audio' && props.voiceOk) {
      const t = window.setTimeout(() => speak(ex.audio ?? ''), 300)
      return () => window.clearTimeout(t)
    }
  }, [ex.id, ex.promptKind, ex.audio, props.voiceOk])

  function check() {
    if (doneRef.current || !textRef.current) return
    doneRef.current = true
    const correct = textRef.current === ex.answer
    const r = props.record(ex.cardKey, correct, performance.now() - t0.current)
    setRes(r)
    setLine(lineFor(r))
    if (!correct && r.firstTry) props.requeue(ex)
    if (props.voiceOk && ex.audio && ex.promptKind !== 'audio') speak(ex.audio)
  }

  const add = (c: string) => {
    if (doneRef.current || textRef.current.length >= 24) return
    sfx('tap')
    setText((t) => t + c)
  }
  const back = () => {
    if (!doneRef.current) setText((t) => t.slice(0, -1))
  }

  // Auch mit einer echten Tastatur (am PC) tippen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'Backspace') back()
      else if (e.key === 'Enter') check()
      else if (e.key.length === 1 && ex.keys.includes(e.key.toLowerCase())) add(e.key.toLowerCase())
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ex])

  const chars = [...text]
  return (
    <>
      <div className="scroll exercise">
        <div className="question">{ex.question}</div>
        {ex.promptKind === 'audio' ? (
          <div className="listen-box">
            <button className="speaker-xl" onClick={() => speak(ex.audio ?? '')} aria-label="Anhören">🔊</button>
            <button className="btn ghost" onClick={() => speak(ex.audio ?? '', { slow: true, slowRate: props.slowRate })}>🐢 Langsam</button>
          </div>
        ) : (
          <div className="prompt">
            <div className={`prompt-main ${ex.prompt.length > 14 ? 'long' : ''}`}>{ex.prompt}</div>
            {props.voiceOk && ex.audio && <button className="icon-btn speaker-sm" onClick={() => speak(ex.audio!)} aria-label="Anhören">🔊</button>}
          </div>
        )}
        <div className={`typed ${res ? (res.correct ? 'right' : 'wrong') : ''}`} aria-live="polite">
          {chars.length === 0 && <span className="muted small placeholder">Tippe das Wort mit der Tastatur unten</span>}
          {chars.map((c, i) => (
            <span key={i} className={res ? (c === ex.answer[i] ? 'ok' : 'bad') : ''}>{c}</span>
          ))}
          {!res && <i className="caret" aria-hidden="true" />}
        </div>
        {res && !res.correct && (
          <div className="correct-answer">Richtig: <span className="ru">{[...ex.answer].join('')}</span></div>
        )}
      </div>
      {!res && (
        <div className="kb-area">
          <Keyboard keys={ex.keys} layout={app.settings.keyboard} onKey={add} onBack={back} />
          <button className="btn primary big" onClick={check} disabled={text.length === 0}>Prüfen</button>
        </div>
      )}
      {res && <Sheet res={res} line={line} feedback={ex.feedback} onNext={props.next} />}
    </>
  )
}

/* ───────────────────────── Zuordnen gegen die Zeit ───────────────────────── */

function MatchView(props: { ex: MatchEx; record: RecordFn; next: () => void }) {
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

function BossResult({ stationId, totals, onExit, onAgain }: { stationId: string; totals: Totals; onExit: () => void; onAgain: () => void }) {
  const st = stationById.get(stationId)
  const boss = st?.boss
  const card = postcardByStation.get(stationId)
  const won = !totals.lost
  const [reward, setReward] = useState<BossReward | null>(null)
  const done = useRef(false)

  useEffect(() => {
    if (done.current) return
    done.current = true
    if (won) finishRound({ total: totals.total, firstTryCorrect: totals.firstCorrect })
    setReward(finishBoss(stationId, won))
    sfx(won ? 'levelup' : 'wrong')
  }, [stationId, totals, won])

  if (!reward) return null
  return (
    <div className="screen result-screen">
      {won && <Confetti />}
      <div className="scroll center">
        <div className="boss-emoji small" aria-hidden="true">{boss?.emoji}</div>
        <Bear mood={won ? 'cheer' : 'sad'} size={112} />
        <h2>{won ? `${boss?.name} besiegt!` : `${boss?.name} war stärker`}</h2>
        <p className="bubble wide">{won ? boss?.win : 'Keine Sorge: Der Boss fragt nur, was du schon geübt hast. Spiel ein paar Wiederholungen und versuch es noch einmal.'}</p>
        {won && (
          <div className="stat-row">
            <div className="stat"><b>{totals.firstCorrect}/{totals.total}</b><span>auf Anhieb</span></div>
            <div className="stat"><b>+{reward.rubel} ₽</b><span>Rubel</span></div>
            <div className="stat"><b>{reward.chest ? '🎁' : '–'}</b><span>{reward.chest ? `${reward.chest === 'silber' ? 'Silber' : 'Bronze'}-Truhe` : 'Truhe'}</span></div>
          </div>
        )}
        {won && reward.postcard && card && (
          <>
            <p className="levelup">💌 Neue Postkarte fürs Album!</p>
            <Postcard card={card} />
          </>
        )}
      </div>
      <footer className="bottom-bar">
        {!won && <button className="btn primary big" onClick={onAgain}>Nochmal kämpfen</button>}
        <button className={`btn ${won ? 'primary big' : 'ghost'}`} onClick={onExit}>{won ? 'Weiter reisen' : 'Zurück'}</button>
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
  if (kind === 'phrase') return phraseById.get(id)?.ru ?? id
  return wordById.get(id)?.ru ?? id
}
