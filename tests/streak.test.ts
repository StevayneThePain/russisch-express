import { describe, expect, it } from 'vitest'
import { currentStreak, initialStreak, recordDayDone, settleMissedDays, streakStatus, type StreakState } from '../src/logic/streak'
import { addDays, dayKey, daysBetween } from '../src/logic/time'

const day = (n: number) => addDays('2026-03-01', n)

describe('Tageswechsel um 04:00', () => {
  it('2 Uhr nachts zählt noch zum Vortag', () => {
    expect(dayKey(new Date(2026, 2, 5, 2, 0))).toBe('2026-03-04')
    expect(dayKey(new Date(2026, 2, 5, 3, 59))).toBe('2026-03-04')
    expect(dayKey(new Date(2026, 2, 5, 4, 0))).toBe('2026-03-05')
    expect(dayKey(new Date(2026, 2, 5, 23, 59))).toBe('2026-03-05')
  })
  it('Monats- und Jahreswechsel', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3)
  })
})

describe('Streak', () => {
  it('beginnt bei 1 und zählt einmal pro Tag', () => {
    let s = initialStreak()
    s = recordDayDone(s, day(0)).state
    expect(s.count).toBe(1)
    s = recordDayDone(s, day(0)).state
    expect(s.count).toBe(1)
    s = recordDayDone(s, day(1)).state
    expect(s.count).toBe(2)
    expect(s.best).toBe(2)
  })

  it('ein verpasster Tag verbraucht einen Freeze und rettet den Streak', () => {
    let s = initialStreak() // 1 Freeze
    s = recordDayDone(s, day(0)).state
    s = recordDayDone(s, day(1)).state
    const r = settleMissedDays(s, day(3)) // Tag 2 verpasst
    expect(r.event).toBe('freeze-used')
    expect(r.freezesUsed).toBe(1)
    expect(r.state.freezes).toBe(0)
    expect(currentStreak(s, day(3))).toBe(2)
    s = recordDayDone(s, day(3)).state
    expect(s.count).toBe(3)
  })

  it('ohne genug Freezes ist der Streak weg; Freezes bleiben', () => {
    let s = initialStreak()
    s = recordDayDone(s, day(0)).state
    s = recordDayDone(s, day(1)).state
    const r = settleMissedDays(s, day(5)) // 3 Tage verpasst, nur 1 Freeze
    expect(r.event).toBe('lost')
    expect(r.state.count).toBe(0)
    expect(r.state.freezes).toBe(1)
    expect(s.best).toBe(2)
    s = recordDayDone(s, day(5)).state
    expect(s.count).toBe(1)
    expect(s.best).toBe(2)
  })

  it('mehrere verpasste Tage brauchen mehrere Freezes', () => {
    const s: StreakState = { count: 5, best: 5, lastDay: day(0), freezes: 2 }
    const r = settleMissedDays(s, day(3)) // 2 Tage verpasst
    expect(r.event).toBe('freeze-used')
    expect(r.state.freezes).toBe(0)
    expect(r.state.count).toBe(5)
  })

  it('nach 7 Tagen gibt es einen Freeze, höchstens 2', () => {
    let s: StreakState = { count: 0, best: 0, lastDay: null, freezes: 0 }
    let got = false
    for (let i = 0; i < 7; i++) {
      const r = recordDayDone(s, day(i))
      s = r.state
      got = r.gotFreeze
    }
    expect(s.count).toBe(7)
    expect(s.freezes).toBe(1)
    expect(got).toBe(true)

    s = { count: 13, best: 13, lastDay: day(0), freezes: 2 }
    const r = recordDayDone(s, day(1))
    expect(r.state.count).toBe(14)
    expect(r.state.freezes).toBe(2) // Deckel
    expect(r.gotFreeze).toBe(false)
  })

  it('Status: erledigt / gefährdet / keiner', () => {
    let s = initialStreak()
    expect(streakStatus(s, day(0))).toBe('none')
    s = recordDayDone(s, day(0)).state
    expect(streakStatus(s, day(0))).toBe('done')
    expect(streakStatus(s, day(1))).toBe('atRisk')
    expect(streakStatus(s, day(4))).toBe('none') // 3 verpasst, 1 Freeze → weg
  })

  it('Uhr geht zurück: nichts passiert', () => {
    const s: StreakState = { count: 3, best: 3, lastDay: day(5), freezes: 1 }
    expect(settleMissedDays(s, day(4)).event).toBe('none')
  })
})
