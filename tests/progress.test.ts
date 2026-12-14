import { describe, expect, it } from 'vitest'
import { applyAnswer, applyIntroduced, applyRoundEnd, migrateProfile, newProfile } from '../src/logic/progress'
import { dayKey } from '../src/logic/time'
import { SCHEMA_VERSION, type CardRecord } from '../src/logic/types'
import { DAILY_GOAL_XP } from '../src/logic/xp'

const at = (d: number, h = 12) => new Date(2026, 2, 1 + d, h).getTime()
const cards = () => new Map<string, CardRecord>()

describe('Antwort verbuchen', () => {
  it('richtig: XP, Karte, Tagesstatistik', () => {
    const p = newProfile(at(0))
    const r = applyAnswer(p, cards(), { key: 'read:letter:а', correct: true, ms: 3000, combo: 0, firstTry: true, now: at(0) })
    expect(r.result.xp).toBe(10)
    expect(r.result.cls).toBe('new')
    expect(r.card?.reps).toBe(1)
    expect(r.profile.xp).toBe(10)
    const d = r.profile.daily[dayKey(new Date(at(0)))]
    expect(d).toMatchObject({ xp: 10, total: 1, correct: 1 })
  })

  it('falsch: keine XP, aber Revanche; später richtig löst die Revanche auf', () => {
    let p = newProfile(at(0))
    const c = cards()
    let r = applyAnswer(p, c, { key: 'read:letter:в', correct: false, ms: 3000, combo: 4, firstTry: true, now: at(0) })
    expect(r.result.xp).toBe(0)
    expect(r.profile.revanche).toEqual(['read:letter:в'])
    expect(r.card?.lapses).toBeGreaterThanOrEqual(0)
    c.set(r.card!.key, r.card!)
    p = r.profile
    // Wiederholungsversuch in derselben Runde: kleine XP, Revanche bleibt, Karte unverändert
    r = applyAnswer(p, c, { key: 'read:letter:в', correct: true, ms: 2000, combo: 0, firstTry: false, now: at(0) })
    expect(r.result.cls).toBe('practice')
    expect(r.card).toBeNull()
    expect(r.profile.revanche).toEqual(['read:letter:в'])
    // Nächste Runde, erster Versuch richtig: Revanche weg, zählt als „fällig"
    r = applyAnswer(r.profile, c, { key: 'read:letter:в', correct: true, ms: 3000, combo: 0, firstTry: true, now: at(1) })
    expect(r.profile.revanche).toEqual([])
    expect(r.result.cls).toBe('due')
    expect(r.result.xp).toBe(8)
  })

  it('Wiederholen von Leichtem gibt kaum XP', () => {
    const c = cards()
    let p = newProfile(at(0))
    let r = applyAnswer(p, c, { key: 'read:letter:а', correct: true, ms: 3000, combo: 0, firstTry: true, now: at(0) })
    c.set(r.card!.key, r.card!)
    p = r.profile
    // gleich nochmal (nicht fällig, Stabilität gering) → 'practice'
    r = applyAnswer(p, c, { key: 'read:letter:а', correct: true, ms: 3000, combo: 0, firstTry: true, now: at(0, 13) })
    expect(r.result.cls).toBe('practice')
    expect(r.result.xp).toBeLessThan(10)
  })

  it('Level-Aufstieg wird gemeldet', () => {
    const p = { ...newProfile(at(0)), xp: 99 } // Level 2 ab 100
    const r = applyAnswer(p, cards(), { key: 'read:letter:а', correct: true, ms: 3000, combo: 0, firstTry: true, now: at(0) })
    expect(r.result.leveledUp).toBe(true)
    expect(r.result.level).toBe(2)
  })

  it('Tagesziel erreicht → Streak zählt genau einmal', () => {
    let p = newProfile(at(0))
    const c = cards()
    let streakEvents = 0
    for (let i = 0; i < 6; i++) {
      const r = applyAnswer(p, c, { key: `read:letter:x${i}`, correct: true, ms: 3000, combo: 0, firstTry: true, now: at(0) })
      p = r.profile
      if (r.result.streakDone) streakEvents++
    }
    expect(p.daily[dayKey(new Date(at(0)))].xp).toBeGreaterThanOrEqual(DAILY_GOAL_XP)
    expect(streakEvents).toBe(1)
    expect(p.streak.count).toBe(1)
  })

  it('Nachtlerner: 02:00 Uhr zählt zum Vortag', () => {
    const p = newProfile(at(0))
    const r = applyAnswer(p, cards(), { key: 'read:letter:а', correct: true, ms: 3000, combo: 0, firstTry: true, now: at(1, 2) })
    expect(Object.keys(r.profile.daily)).toEqual([dayKey(new Date(at(0)))])
  })
})

describe('Rundenende', () => {
  it('Bonus, Sterne, Rubel und Lektionsfortschritt', () => {
    const p = newProfile(at(0))
    const r = applyRoundEnd(p, { lessonId: 'm1', total: 10, firstTryCorrect: 10, now: at(0) })
    expect(r.result.stars).toBe(3)
    expect(r.result.bonus).toBe(30)
    expect(r.profile.xp).toBe(30)
    expect(r.profile.rubel).toBe(r.result.rubel)
    expect(r.profile.lessons.m1).toEqual({ rounds: 1, bestStars: 3 })
    const again = applyRoundEnd(r.profile, { lessonId: 'm1', total: 10, firstTryCorrect: 5, now: at(0) })
    expect(again.profile.lessons.m1).toEqual({ rounds: 2, bestStars: 3 }) // bestes Ergebnis bleibt
  })

  it('Streak über mehrere Tage inkl. Freeze', () => {
    let p = newProfile(at(0))
    p = applyRoundEnd({ ...p, daily: { [dayKey(new Date(at(0)))]: { xp: 50, rounds: 0, correct: 0, total: 0 } } }, { total: 10, firstTryCorrect: 9, now: at(0) }).profile
    expect(p.streak.count).toBe(1)
    // Tag 1 verpasst, Tag 2 wieder aktiv → Freeze rettet den Streak
    p = applyRoundEnd({ ...p, daily: { ...p.daily, [dayKey(new Date(at(2)))]: { xp: 50, rounds: 0, correct: 0, total: 0 } } }, { total: 10, firstTryCorrect: 9, now: at(2) }).profile
    expect(p.streak.count).toBe(2)
    expect(p.streak.freezes).toBe(0)
  })
})

describe('Migration und Einführung', () => {
  it('alte oder lückenhafte Profile werden aufgefüllt, nichts geht verloren', () => {
    const p = migrateProfile({ xp: 123, introduced: ['letter:а'], schemaVersion: 0 } as never, at(0))
    expect(p.xp).toBe(123)
    expect(p.introduced).toEqual(['letter:а'])
    expect(p.revanche).toEqual([])
    expect(p.streak.freezes).toBe(1)
    expect(p.schemaVersion).toBe(SCHEMA_VERSION)
    expect(migrateProfile(null, at(0)).xp).toBe(0)
  })

  it('Einführen ohne Doppelte', () => {
    let p = newProfile(at(0))
    p = applyIntroduced(p, ['letter:а', 'letter:а', 'word:мама'])
    expect(p.introduced).toEqual(['letter:а', 'word:мама'])
    expect(applyIntroduced(p, ['letter:а'])).toBe(p)
  })
})
