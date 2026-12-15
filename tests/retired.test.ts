import { Rating } from 'ts-fsrs'
import { describe, expect, it } from 'vitest'
import { exerciseForCard, knownFrom } from '../src/logic/exercises'
import { migrateProfile, newProfile } from '../src/logic/progress'
import { buildLessonRound, buildPracticeRound, dueCount } from '../src/logic/session'
import { isRetiredKey, newCardRecord, reviewCard } from '../src/logic/srs'
import type { CardRecord } from '../src/logic/types'

const now = Date.UTC(2026, 2, 10, 12)
const day = 86_400_000
const rng = () => 0.4

/** Alte Karte aus der Zeit des Nachspurens: längst fällig. */
const oldTraceCard = (id: string): CardRecord => {
  const c = reviewCard(newCardRecord('write', 'letter', id, now - 20 * day), Rating.Good, now - 20 * day)
  return c
}

describe('Buchstaben-Nachspuren ist entfallen', () => {
  it('für Buchstaben gibt es keine Schreibaufgabe mehr', () => {
    const known = knownFrom(['а', 'м', 'к', 'о'])
    for (const id of ['а', 'м', 'к']) expect(exerciseForCard('write', 'letter', id, 0, known, rng)).toBeNull()
    expect(exerciseForCard('read', 'letter', 'а', 0, known, rng)).not.toBeNull()
  })

  it('alte Schreibkarten für Buchstaben werden erkannt und ignoriert', () => {
    expect(isRetiredKey('write:letter:а')).toBe(true)
    expect(isRetiredKey('write:word:мама')).toBe(false)
    expect(isRetiredKey('read:letter:а')).toBe(false)
    const cards = new Map([['а', oldTraceCard('а')], ['м', oldTraceCard('м')]].map(([, c]) => [c.key, c] as const))
    expect(dueCount(cards, new Set(['write:letter:а']), now)).toBe(0)
    // Echte fällige Karte wird weiter gezählt
    const real = reviewCard(newCardRecord('read', 'letter', 'к', now - 20 * day), Rating.Good, now - 20 * day)
    cards.set(real.key, real)
    expect(dueCount(cards, new Set(), now)).toBe(1)
  })

  it('Übungs- und Lektionsrunden fragen sie nie ab', () => {
    const introduced = new Set(['letter:а', 'letter:м', 'letter:к', 'word:мама', 'word:мак', 'word:как'])
    const cards = new Map<string, CardRecord>()
    for (const id of ['а', 'м', 'к']) {
      const c = oldTraceCard(id)
      cards.set(c.key, c)
    }
    const ctx = { now, rng, introduced, cards, revanche: new Set(['write:letter:а']), listenOk: true }
    for (const plan of [buildPracticeRound(ctx), buildLessonRound('m2', ctx)]) {
      for (const ex of plan.exercises) {
        if (ex.type === 'match') continue
        expect(`${ex.skill}:${ex.kind}`, ex.type).not.toBe('write:letter')
      }
    }
  })

  it('Revanche-Einträge aus der alten Zeit verschwinden beim Laden des Profils', () => {
    const p = migrateProfile({ ...newProfile(now), revanche: ['write:letter:а', 'read:letter:м', 'write:word:мама'] })
    expect(p.revanche).toEqual(['read:letter:м', 'write:word:мама'])
  })
})
