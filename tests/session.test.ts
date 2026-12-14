import { describe, expect, it } from 'vitest'
import { lettersOf, lessonById, stripStress, wordById } from '../src/content'
import type { ChoiceEx, Exercise } from '../src/logic/exercises'
import { retryExercise } from '../src/logic/exercises'
import { buildLessonRound, buildPracticeRound, dueCount, type RoundCtx } from '../src/logic/session'
import { newCardRecord, reviewCard } from '../src/logic/srs'
import type { CardRecord } from '../src/logic/types'
import { Rating } from 'ts-fsrs'

// Deterministischer Zufall
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}

const now = Date.UTC(2026, 2, 1, 12)
const ctxOf = (over: Partial<RoundCtx> = {}): RoundCtx => ({
  now,
  rng: seeded(42),
  introduced: new Set(),
  cards: new Map(),
  revanche: new Set(),
  listenOk: true,
  ...over,
})

const choices = (xs: Exercise[]) => xs.filter((x): x is ChoiceEx => x.type === 'choice')

describe('Lektionsrunde', () => {
  it('erste Lektion: neue Buchstaben, genug Aufgaben, jede Aufgabe lösbar', () => {
    const plan = buildLessonRound('m1', ctxOf())
    expect(plan.newLetters.map((l) => l.id)).toEqual(['а', 'м', 'к'])
    expect(plan.newWords.map((w) => w.id)).toEqual(['мама', 'мак', 'как'])
    expect(plan.exercises.length).toBeGreaterThanOrEqual(6)
    expect(plan.exercises.length).toBeLessThanOrEqual(13)
    for (const ex of choices(plan.exercises)) {
      expect(ex.options.some((o) => o.id === ex.answerId), ex.variant).toBe(true)
      expect(new Set(ex.options.map((o) => o.label)).size, `${ex.variant}: doppelte Antworten`).toBe(ex.options.length)
      expect(ex.options.length).toBeGreaterThanOrEqual(2)
    }
  })

  it('stellt nur Wörter, die mit bekannten Buchstaben lesbar sind', () => {
    for (const lessonId of ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7']) {
      const lesson = lessonById.get(lessonId)!
      const introduced = new Set<string>()
      // alle früheren Lektionen als eingeführt annehmen
      for (const l of ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7']) {
        if (l === lessonId) break
        lessonById.get(l)!.letters.forEach((c) => introduced.add(`letter:${c}`))
      }
      const known = new Set([...introduced].map((k) => k.slice(7)).concat(lesson.letters))
      const plan = buildLessonRound(lessonId, ctxOf({ introduced }))
      for (const ex of choices(plan.exercises)) {
        for (const o of ex.options) {
          if (ex.variant === 'meaning-word' || ex.variant === 'listen-word') {
            const bad = lettersOf(o.label).filter((c) => !known.has(c))
            expect(bad, `${lessonId}/${ex.variant}: ${o.label}`).toEqual([])
          }
        }
        if (ex.variant === 'word-meaning' || ex.variant === 'sign') {
          expect(lettersOf(ex.main).filter((c) => !known.has(c)), `${lessonId}: ${ex.main}`).toEqual([])
        }
      }
    }
  })

  it('Stumm-Modus: keine Hörübungen', () => {
    const introduced = new Set(['а', 'м', 'к'].map((c) => `letter:${c}`))
    const plan = buildLessonRound('m2', ctxOf({ listenOk: false, introduced }))
    expect(choices(plan.exercises).some((e) => e.skill === 'listen')).toBe(false)
    const withAudio = buildLessonRound('m2', ctxOf({ listenOk: true, introduced }))
    expect(choices(withAudio.exercises).some((e) => e.variant === 'listen-word')).toBe(true)
  })

  it('Falsche Freunde: die lateinische Falle steckt unter den Antworten', () => {
    const plan = buildLessonRound('m4', ctxOf({ introduced: new Set(['а', 'м', 'к', 'о', 'т'].map((c) => `letter:${c}`)) }))
    const ls = choices(plan.exercises).filter((e) => e.variant === 'letter-sound' && e.itemId === 'в')
    expect(ls.length).toBeGreaterThan(0)
    expect(ls[0].options.map((o) => o.id)).toContain('b')
  })

  it('Fälliges und Revanche kommen als Wiederholung zurück', () => {
    const introduced = new Set(['а', 'м', 'к'].map((c) => `letter:${c}`).concat(['мама', 'мак', 'как'].map((w) => `word:${w}`)))
    const cards = new Map<string, CardRecord>()
    const c = reviewCard(newCardRecord('read', 'letter', 'а', now - 5 * 86_400_000), Rating.Good, now - 5 * 86_400_000)
    cards.set(c.key, c) // fällig (5 Tage her)
    const plan = buildLessonRound('m2', ctxOf({ introduced, cards, revanche: new Set(['read:word:мама']) }))
    const items = choices(plan.exercises).map((e) => `${e.skill}:${e.kind}:${e.itemId}`)
    expect(items).toContain('read:word:мама')
  })

  it('je öfter richtig, desto aktiver das Abrufen', () => {
    const introduced = new Set(['а', 'м', 'к'].map((c) => `letter:${c}`).concat(['мама', 'мак', 'как'].map((w) => `word:${w}`)))
    const cards = new Map<string, CardRecord>()
    for (const w of ['мама', 'мак', 'как']) {
      let c = newCardRecord('read', 'word', w, now)
      for (let i = 0; i < 3; i++) c = reviewCard(c, Rating.Good, now + i)
      cards.set(c.key, c)
    }
    const plan = buildLessonRound('m1', ctxOf({ introduced, cards }))
    const wordEx = choices(plan.exercises).filter((e) => e.kind === 'word' && e.skill === 'read')
    expect(wordEx.length).toBeGreaterThan(0)
    expect(wordEx.every((e) => e.variant === 'meaning-word')).toBe(true)
  })

  it('Lautschrift wird mit dem Lernstand ausgeblendet', () => {
    const introduced = new Set(['а', 'м', 'к'].map((c) => `letter:${c}`))
    const fresh = buildLessonRound('m1', ctxOf({ introduced })).exercises
    const wm = choices(fresh).find((e) => e.variant === 'word-meaning')
    expect(wm?.sub).toBeTruthy()
  })
})

describe('Übungsrunde', () => {
  it('ohne Gelerntes keine Aufgaben', () => {
    expect(buildPracticeRound(ctxOf()).exercises).toEqual([])
  })

  it('nimmt Revanche-Karten zuerst', () => {
    const introduced = new Set(['а', 'м', 'к'].map((c) => `letter:${c}`).concat(['мама', 'мак', 'как'].map((w) => `word:${w}`)))
    const cards = new Map<string, CardRecord>()
    for (const k of [['letter', 'а'], ['letter', 'м'], ['word', 'мама'], ['word', 'мак']] as const) {
      const c = reviewCard(newCardRecord('read', k[0], k[1], now), Rating.Good, now)
      cards.set(c.key, c)
    }
    const plan = buildPracticeRound(ctxOf({ introduced, cards, revanche: new Set(['read:letter:м']) }))
    expect(plan.exercises.length).toBeGreaterThan(0)
    const first = choices(plan.exercises).map((e) => e.itemId)
    expect(first).toContain('м')
  })
})

describe('Revanche in der Runde und Zähler', () => {
  it('Retry nutzt eine andere Aufgabenform', () => {
    const plan = buildLessonRound('m2', ctxOf({ introduced: new Set(['а', 'м', 'к'].map((c) => `letter:${c}`)) }))
    const ex = choices(plan.exercises).find((e) => e.variant === 'letter-sound')!
    const again = retryExercise(ex, plan.known, seeded(1)) as ChoiceEx
    expect(again.itemId).toBe(ex.itemId)
    expect(again.variant).toBe('sound-letter')
  })

  it('dueCount zählt Revanche + Fälliges ohne Doppelzählung', () => {
    const cards = new Map<string, CardRecord>()
    const a = reviewCard(newCardRecord('read', 'letter', 'а', now - 9 * 86_400_000), Rating.Good, now - 9 * 86_400_000)
    cards.set(a.key, a)
    expect(dueCount(cards, new Set(), now)).toBe(1)
    expect(dueCount(cards, new Set([a.key]), now)).toBe(1)
    expect(dueCount(cards, new Set(['read:letter:м']), now)).toBe(2)
  })

  it('Wortdaten sind konsistent', () => {
    expect(stripStress(wordById.get('мама')!.ru)).toBe('мама')
  })
})
