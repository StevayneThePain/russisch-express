import { addDays, daysBetween } from './time'

export type StreakState = {
  count: number
  best: number
  /** Letzter Tag, der zählt (Tagesschlüssel). */
  lastDay: string | null
  freezes: number
}

export const MAX_FREEZES = 2
/** Nach je 7 Tagen Streak gibt es einen Streak-Freeze. */
export const FREEZE_EVERY = 7

export const initialStreak = (): StreakState => ({ count: 0, best: 0, lastDay: null, freezes: 1 })

export type StreakEvent = 'none' | 'freeze-used' | 'lost'

/**
 * Prüft verpasste Tage. Jeder komplett verpasste Tag verbraucht einen Freeze.
 * Reichen die Freezes nicht, ist der Streak weg (Freezes bleiben dann erhalten).
 */
export function settleMissedDays(
  s: StreakState,
  today: string,
): { state: StreakState; event: StreakEvent; freezesUsed: number } {
  if (s.lastDay === null || s.count === 0) return { state: s, event: 'none', freezesUsed: 0 }
  const gap = daysBetween(s.lastDay, today)
  if (gap <= 1) return { state: s, event: 'none', freezesUsed: 0 }
  const missed = gap - 1
  if (s.freezes >= missed) {
    return {
      state: { ...s, freezes: s.freezes - missed, lastDay: addDays(today, -1) },
      event: 'freeze-used',
      freezesUsed: missed,
    }
  }
  return { state: { ...s, count: 0, lastDay: null }, event: 'lost', freezesUsed: 0 }
}

/** Heute zählt als gelernt: Streak erhöhen (höchstens einmal pro Tag). */
export function recordDayDone(s: StreakState, today: string): { state: StreakState; gotFreeze: boolean } {
  const settled = settleMissedDays(s, today).state
  if (settled.lastDay === today) return { state: settled, gotFreeze: false }
  const count = settled.count + 1
  let freezes = settled.freezes
  let gotFreeze = false
  if (count % FREEZE_EVERY === 0 && freezes < MAX_FREEZES) {
    freezes += 1
    gotFreeze = true
  }
  return { state: { count, best: Math.max(settled.best, count), lastDay: today, freezes }, gotFreeze }
}

/** 'done' = heute erledigt, 'atRisk' = Streak läuft, heute fehlt noch was, 'none' = kein Streak. */
export function streakStatus(s: StreakState, today: string): 'done' | 'atRisk' | 'none' {
  const { state } = settleMissedDays(s, today)
  if (state.count === 0 || state.lastDay === null) return 'none'
  return state.lastDay === today ? 'done' : 'atRisk'
}

/** Streak-Zahl, wie sie heute anzuzeigen ist (nach Freeze/Verlust). */
export const currentStreak = (s: StreakState, today: string) => settleMissedDays(s, today).state.count
