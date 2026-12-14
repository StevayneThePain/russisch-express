import { letterById, lessonById, wordById, type Letter, type Word } from '../content'
import { exerciseForCard, knownFrom, match, shuffle, type Exercise, type Known, type Rng } from './exercises'
import { cardKey, isDue } from './srs'
import type { CardRecord } from './types'

export type RoundCtx = {
  now: number
  rng: Rng
  /** Schon eingeführte Einträge: "letter:а", "word:мама". */
  introduced: Set<string>
  cards: Map<string, CardRecord>
  /** Kartenschlüssel mit offener Revanche. */
  revanche: Set<string>
  /** Hörübungen erlaubt? (nicht stumm und russische Stimme vorhanden) */
  listenOk: boolean
}

export type RoundPlan = {
  /** Neue Einträge, die vor der Runde vorgestellt werden. */
  newLetters: Letter[]
  newWords: Word[]
  exercises: Exercise[]
  /** Alle Buchstaben, die in dieser Runde als bekannt gelten (für Wiederholungen mitten in der Runde). */
  known: Known
}

const TARGET = 10
const MAX = 13

const itemKey = (kind: 'letter' | 'word', id: string) => `${kind}:${id}`

function knownLetterIds(introduced: Set<string>, extra: string[]): Set<string> {
  const ids = new Set<string>(extra)
  for (const k of introduced) if (k.startsWith('letter:')) ids.add(k.slice(7))
  return ids
}

/** Karte → Aufgabe, solange alle Buchstaben des Wortes bekannt sind. */
function forCard(c: CardRecord | undefined, key: string, known: Known, ctx: RoundCtx): Exercise | null {
  const [skill, kind, ...rest] = key.split(':')
  const itemId = rest.join(':')
  if (skill === 'listen' && !ctx.listenOk) return null
  if (kind === 'word') {
    const w = wordById.get(itemId)
    if (!w || !known.wordsReadable.some((x) => x.id === w.id)) return null
  } else if (!known.letters.some((l) => l.id === itemId)) return null
  return exerciseForCard(skill as 'read' | 'listen', kind as 'letter' | 'word', itemId, c?.reps ?? 0, known, ctx.rng)
}

/** Fällige Karten und Revanche-Karten, die nicht schon in `skip` stecken. */
function reviewKeys(ctx: RoundCtx, skip: Set<string>): string[] {
  const revanche = [...ctx.revanche].filter((k) => !skip.has(k))
  const due = [...ctx.cards.values()]
    .filter((c) => isDue(c, ctx.now) && !skip.has(c.key) && !ctx.revanche.has(c.key))
    .sort((a, b) => a.due - b.due)
    .map((c) => c.key)
  return [...shuffle(revanche, ctx.rng), ...due]
}

/** Lektionsrunde: Neues vorstellen, abfragen, dazu Wiederholungen. */
export function buildLessonRound(lessonId: string, ctx: RoundCtx): RoundPlan {
  const lesson = lessonById.get(lessonId)
  if (!lesson) throw new Error(`Unbekannte Lektion: ${lessonId}`)

  const newLetters = lesson.letters.filter((id) => !ctx.introduced.has(itemKey('letter', id))).map((id) => letterById.get(id)!)
  const newWords = lesson.words.filter((id) => !ctx.introduced.has(itemKey('word', id))).map((id) => wordById.get(id)!)

  const known = knownFrom(knownLetterIds(ctx.introduced, lesson.letters))
  const lessonKeys: string[] = []
  const exercises: Exercise[] = []

  for (const id of lesson.letters) {
    const key = cardKey('read', 'letter', id)
    lessonKeys.push(key)
    const ex = forCard(ctx.cards.get(key), key, known, ctx)
    if (ex) exercises.push(ex)
  }
  for (const id of lesson.words) {
    const key = cardKey('read', 'word', id)
    lessonKeys.push(key)
    const ex = forCard(ctx.cards.get(key), key, known, ctx)
    if (ex) exercises.push(ex)
  }
  if (ctx.listenOk) {
    for (const id of shuffle(lesson.words, ctx.rng).slice(0, 2)) {
      const key = cardKey('listen', 'word', id)
      lessonKeys.push(key)
      const ex = forCard(ctx.cards.get(key), key, known, ctx)
      if (ex) exercises.push(ex)
    }
  }
  if (known.letters.length >= 3) {
    const focus = lesson.letters.map((id) => letterById.get(id)!)
    const rest = shuffle(
      known.letters.filter((l) => !lesson.letters.includes(l.id)),
      ctx.rng,
    )
    exercises.push(match([...focus, ...rest].slice(0, 5)))
  }

  // Wiederholungen: Revanche zuerst, dann Fälliges; ohne die Lektion selbst.
  const skip = new Set(lessonKeys)
  const slots = Math.min(4, Math.max(0, MAX - exercises.length), Math.max(2, TARGET - exercises.length))
  let added = 0
  for (const key of reviewKeys(ctx, skip)) {
    if (added >= slots) break
    const ex = forCard(ctx.cards.get(key), key, known, ctx)
    if (ex) {
      exercises.push(ex)
      added++
    }
  }

  return { newLetters, newWords, exercises: shuffle(exercises, ctx.rng).slice(0, MAX), known }
}

/** Übungsrunde („Revanche & Wiederholen"): nur schon Gelerntes. */
export function buildPracticeRound(ctx: RoundCtx): RoundPlan {
  const known = knownFrom(knownLetterIds(ctx.introduced, []))
  const exercises: Exercise[] = []
  const used = new Set<string>()

  for (const key of reviewKeys(ctx, used)) {
    if (exercises.length >= TARGET) break
    const ex = forCard(ctx.cards.get(key), key, known, ctx)
    if (ex) {
      exercises.push(ex)
      used.add(key)
    }
  }

  // Zu wenig Fälliges? Mit den wackeligsten bekannten Karten auffüllen.
  if (exercises.length < 6) {
    const weakest = [...ctx.cards.values()]
      .filter((c) => !used.has(c.key))
      .sort((a, b) => a.stability - b.stability)
    for (const c of weakest) {
      if (exercises.length >= 8) break
      const ex = forCard(c, c.key, known, ctx)
      if (ex) {
        exercises.push(ex)
        used.add(c.key)
      }
    }
  }

  if (known.letters.length >= 3 && exercises.length >= 4) {
    exercises.push(match(shuffle(known.letters, ctx.rng).slice(0, 5)))
  }

  return { newLetters: [], newWords: [], exercises: shuffle(exercises, ctx.rng).slice(0, MAX), known }
}

/** Wie viele Karten sind fällig oder in Revanche? Für die Anzeige auf der Startseite. */
export function dueCount(cards: Map<string, CardRecord>, revanche: Set<string>, now: number): number {
  let n = revanche.size
  for (const c of cards.values()) if (isDue(c, now) && !revanche.has(c.key)) n++
  return n
}
