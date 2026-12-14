import { Rating } from 'ts-fsrs'
import { describe, expect, it } from 'vitest'
import { cardKey, classify, gradeFrom, isDue, masteryOf, newCardRecord, reviewCard } from '../src/logic/srs'

const DAY = 86_400_000
const t0 = Date.UTC(2026, 2, 1, 12)

describe('FSRS-Wiederholung', () => {
  it('Kartenschlüssel', () => {
    expect(cardKey('read', 'word', 'мама')).toBe('read:word:мама')
  })

  it('neue Karte ist „neu", nicht fällig', () => {
    const c = newCardRecord('read', 'letter', 'а', t0)
    expect(classify(c, t0)).toBe('new')
    expect(classify(undefined, t0)).toBe('new')
    expect(isDue(c, t0)).toBe(false)
  })

  it('richtige Antworten schieben die Fälligkeit immer weiter hinaus', () => {
    let c = newCardRecord('read', 'letter', 'а', t0)
    let now = t0
    const gaps: number[] = []
    for (let i = 0; i < 4; i++) {
      c = reviewCard(c, Rating.Good, now)
      gaps.push(c.due - now)
      now = c.due
    }
    expect(gaps[0]).toBeGreaterThanOrEqual(DAY - 1000)
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeGreaterThan(gaps[i - 1])
    expect(c.reps).toBe(4)
  })

  it('Fehler holt die Karte zurück und zählt einen Lapse', () => {
    let c = newCardRecord('read', 'word', 'мама', t0)
    c = reviewCard(c, Rating.Good, t0)
    const afterGood = c.due
    c = reviewCard(c, Rating.Good, c.due)
    const longGap = c.due - afterGood
    const stableDue = c.due
    c = reviewCard(c, Rating.Again, stableDue)
    expect(c.lapses).toBe(1)
    expect(c.due - stableDue).toBeLessThan(longGap)
  })

  it('fällig ab Fälligkeitszeit, XP-Klassen', () => {
    let c = newCardRecord('read', 'letter', 'к', t0)
    c = reviewCard(c, Rating.Good, t0)
    expect(isDue(c, c.due - 1)).toBe(false)
    expect(isDue(c, c.due)).toBe(true)
    expect(classify(c, c.due)).toBe('due')
    expect(classify(c, t0 + 1)).toBe('practice')
    const easy = { ...c, stability: 30 }
    expect(classify(easy, t0 + 1)).toBe('easy')
  })

  it('Bewertung aus Antwort und Zeit', () => {
    const c = { ...newCardRecord('read', 'letter', 'а', t0), reps: 3 }
    expect(gradeFrom(false, 500, c)).toBe(Rating.Again)
    expect(gradeFrom(true, 12_000, c)).toBe(Rating.Hard)
    expect(gradeFrom(true, 4_000, c)).toBe(Rating.Good)
    expect(gradeFrom(true, 1_000, c)).toBe(Rating.Easy)
    expect(gradeFrom(true, 1_000, undefined)).toBe(Rating.Good) // neue Karte: nie „Easy"
  })

  it('Status sitzt/wackelt/neu', () => {
    expect(masteryOf(undefined)).toBe('neu')
    const c = reviewCard(newCardRecord('read', 'letter', 'а', t0), Rating.Good, t0)
    expect(masteryOf(c)).toBe('wackelt')
    expect(masteryOf({ ...c, stability: 10, lapses: 0 })).toBe('sitzt')
    expect(masteryOf({ ...c, stability: 10, lapses: 3 })).toBe('wackelt')
  })
})
