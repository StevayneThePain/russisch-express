import { stations, type Station } from '../content'
import type { Profile } from './types'

/** Reiseverlauf: Was ist freigeschaltet, was geschafft? Alles abgeleitet aus dem Profil. */

export const lessonDone = (p: Profile, lessonId: string) => (p.lessons[lessonId]?.rounds ?? 0) > 0

export const stationDone = (p: Profile, st: Station) => st.lessons.length > 0 && st.lessons.every((l) => lessonDone(p, l.id))

/** Eine Station ist offen, wenn sie verfügbar ist und die vorherige geschafft wurde. */
export function stationUnlocked(p: Profile, index: number): boolean {
  const st = stations[index]
  if (!st || !st.available) return false
  return index === 0 || stationDone(p, stations[index - 1])
}

export const lessonUnlocked = (p: Profile, st: Station, index: number) => index === 0 || lessonDone(p, st.lessons[index - 1].id)

export const bossReady = (p: Profile, st: Station) => !!st.boss && stationDone(p, st)

export const bossBeaten = (p: Profile, stationId: string) => (p.bosses[stationId]?.wins ?? 0) > 0

/** Fortschritt der Reise von 0 bis 1 (für den Zug auf der Karte). */
export function journeyFraction(p: Profile): number {
  const last = stations.length - 1
  if (last <= 0) return 0
  let pos = 0
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i]
    if (!st.available || st.lessons.length === 0) break
    const done = st.lessons.filter((l) => lessonDone(p, l.id)).length
    if (done === st.lessons.length) {
      pos = i + 1
      continue
    }
    pos = i + done / st.lessons.length
    break
  }
  return Math.min(1, pos / last)
}

/** Wie viele Lektionen sind geschafft, wie viele gibt es (nur verfügbare Stationen)? */
export function lessonTotals(p: Profile): { done: number; total: number } {
  let done = 0
  let total = 0
  for (const st of stations) {
    if (!st.available) continue
    for (const l of st.lessons) {
      total++
      if (lessonDone(p, l.id)) done++
    }
  }
  return { done, total }
}

/** Die nächste offene Lektion der Reise: erste freigeschaltete, noch nicht gespielte Lektion. */
export function nextLesson(p: Profile): { stationIndex: number; station: Station; lessonIndex: number } | null {
  for (let i = 0; i < stations.length; i++) {
    if (!stationUnlocked(p, i)) break
    const st = stations[i]
    const idx = st.lessons.findIndex((l) => !lessonDone(p, l.id))
    if (idx >= 0) return { stationIndex: i, station: st, lessonIndex: idx }
  }
  return null
}

/** Wie viele Lektionen einer Station sind geschafft? */
export const stationProgress = (p: Profile, st: Station) => st.lessons.filter((l) => lessonDone(p, l.id)).length
