import { createEmptyCard, fsrs, Rating, State, type Card, type Grade } from 'ts-fsrs'
import type { CardRecord, ItemKind, Skill } from './types'
import type { XpClass } from './xp'

// Kurzzeit-Lernschritte aus: Wiederholungen innerhalb einer Runde regelt die Revanche.
// Fuzz aus, damit Tests und Planung deterministisch bleiben.
const scheduler = fsrs({ enable_short_term: false, enable_fuzz: false, request_retention: 0.9 })

export const cardKey = (skill: Skill, kind: ItemKind, itemId: string) => `${skill}:${kind}:${itemId}`

export function newCardRecord(skill: Skill, kind: ItemKind, itemId: string, now: number): CardRecord {
  const c = createEmptyCard(new Date(now))
  return fromFsrs(cardKey(skill, kind, itemId), skill, kind, itemId, c)
}

function fromFsrs(key: string, skill: Skill, kind: ItemKind, itemId: string, c: Card): CardRecord {
  return {
    key,
    skill,
    kind,
    itemId,
    due: c.due.getTime(),
    stability: c.stability,
    difficulty: c.difficulty,
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state,
    last_review: c.last_review?.getTime(),
  }
}

function toFsrs(r: CardRecord): Card {
  return {
    due: new Date(r.due),
    stability: r.stability,
    difficulty: r.difficulty,
    scheduled_days: r.scheduled_days,
    learning_steps: r.learning_steps,
    reps: r.reps,
    lapses: r.lapses,
    state: r.state as State,
    last_review: r.last_review === undefined ? undefined : new Date(r.last_review),
  }
}

/** Bewertung aus Antwort und Antwortzeit. */
export function gradeFrom(correct: boolean, ms: number, rec: CardRecord | undefined): Grade {
  if (!correct) return Rating.Again
  if (ms > 10_000) return Rating.Hard
  if (ms < 2_500 && rec && rec.reps >= 2) return Rating.Easy
  return Rating.Good
}

export function reviewCard(rec: CardRecord, grade: Grade, now: number): CardRecord {
  const next = scheduler.next(toFsrs(rec), new Date(now), grade).card
  return fromFsrs(rec.key, rec.skill, rec.kind, rec.itemId, next)
}

export const isNew = (rec: CardRecord | undefined) => !rec || rec.reps === 0
export const isDue = (rec: CardRecord | undefined, now: number) => !!rec && rec.reps > 0 && rec.due <= now

/** Einstufung für die XP-Vergabe. */
export function classify(rec: CardRecord | undefined, now: number): XpClass {
  if (isNew(rec)) return 'new'
  if (isDue(rec, now)) return 'due'
  return rec!.stability < 14 ? 'practice' : 'easy'
}

/** Wie gut sitzt die Karte? Für die Statistik. */
export type Mastery = 'neu' | 'wackelt' | 'sitzt'
export function masteryOf(rec: CardRecord | undefined): Mastery {
  if (isNew(rec)) return 'neu'
  return rec!.stability >= 7 && rec!.lapses < 3 ? 'sitzt' : 'wackelt'
}

/**
 * Karten, die es nicht mehr gibt (Buchstaben-Nachspuren wurde entfernt). Alte Einträge bleiben
 * in der Datenbank, werden aber nicht mehr abgefragt, gezählt oder als Revanche geführt.
 */
export const isRetiredKey = (key: string) => key.startsWith('write:letter:')
