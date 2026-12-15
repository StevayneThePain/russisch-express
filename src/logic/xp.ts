/** Wofür es wie viele Punkte gibt: Neues und Fälliges zählt, Übertrainiertes kaum. */
export type XpClass = 'new' | 'due' | 'practice' | 'easy'

export const BASE_XP: Record<XpClass, number> = { new: 10, due: 8, practice: 4, easy: 2 }

/** Tagesziel in XP. Wer es erreicht, verlängert den Streak. */
export const DAILY_GOAL_XP = 40

export function comboMultiplier(combo: number): number {
  if (combo >= 10) return 2
  if (combo >= 6) return 1.5
  if (combo >= 3) return 1.2
  return 1
}

/** XP für eine Antwort. `combo` = Anzahl richtiger Antworten in Folge VOR dieser. */
export function answerXp(correct: boolean, cls: XpClass, combo: number): number {
  if (!correct) return 0
  return Math.round(BASE_XP[cls] * comboMultiplier(combo + 1))
}

/** Bonus am Rundenende. `total` = Aufgaben der Runde, `firstTryCorrect` = beim ersten Versuch richtig. */
export function roundBonus(total: number, firstTryCorrect: number): number {
  if (total <= 0) return 0
  const acc = firstTryCorrect / total
  return 15 + (acc >= 0.9 ? 15 : acc >= 0.7 ? 8 : 0)
}

export function starsFor(total: number, firstTryCorrect: number): 1 | 2 | 3 {
  if (total <= 0) return 1
  const acc = firstTryCorrect / total
  return acc >= 0.95 ? 3 : acc >= 0.8 ? 2 : 1
}

export function rubelFor(stars: number, leveledUp: boolean): number {
  return 5 + stars * 3 + (leveledUp ? 10 : 0)
}

/** XP, die von Level n zu Level n+1 nötig sind. */
export const xpForNext = (level: number) => 80 + 20 * level

export type LevelInfo = { level: number; into: number; needed: number; toNext: number }

export function levelFor(totalXp: number): LevelInfo {
  let level = 1
  let rest = Math.max(0, Math.floor(totalXp))
  while (rest >= xpForNext(level)) {
    rest -= xpForNext(level)
    level += 1
  }
  const needed = xpForNext(level)
  return { level, into: rest, needed, toNext: needed - rest }
}

const RANKS: { minLevel: number; name: string }[] = [
  { minLevel: 1, name: 'Tourist' },
  { minLevel: 3, name: 'Fahrgast' },
  { minLevel: 5, name: 'Schaffner' },
  { minLevel: 8, name: 'Lokführer' },
  { minLevel: 12, name: 'Bahnhofsvorsteher' },
  { minLevel: 17, name: 'Gouverneur' },
  { minLevel: 23, name: 'Fürst' },
  { minLevel: 30, name: 'Zar' },
  { minLevel: 40, name: 'Imperator' },
  { minLevel: 50, name: 'Taiga-Legende' },
]

export function rankFor(level: number): string {
  let name = RANKS[0].name
  for (const r of RANKS) if (level >= r.minLevel) name = r.name
  return name
}
