import type { StreakState } from './streak'

/** Fertigkeit, die eine Karteikarte trainiert. 'write' kommt in Etappe 2. */
export type Skill = 'read' | 'listen'
export type ItemKind = 'letter' | 'word'

/** Eine Wiederholungskarte (FSRS-Zustand). Zeiten als Millisekunden. */
export type CardRecord = {
  key: string // z. B. "read:word:мама"
  skill: Skill
  kind: ItemKind
  itemId: string
  due: number
  stability: number
  difficulty: number
  scheduled_days: number
  learning_steps: number
  reps: number
  lapses: number
  state: number // ts-fsrs State: 0 neu, 1 lernt, 2 Review, 3 Wiederlernen
  last_review?: number
}

export type DayStat = { xp: number; rounds: number; correct: number; total: number }

export type LessonProgress = { rounds: number; bestStars: number }

export const SCHEMA_VERSION = 1

export type Profile = {
  schemaVersion: number
  createdAt: number
  xp: number
  rubel: number
  streak: StreakState
  /** Buchstaben und Wörter, die in einer Lektion schon eingeführt wurden ("letter:а", "word:мама"). */
  introduced: string[]
  /** Kartenschlüssel, die falsch beantwortet wurden und als Revanche zurückkommen. */
  revanche: string[]
  lessons: Record<string, LessonProgress>
  daily: Record<string, DayStat>
  /** Etappe 3: Achievements, Outfits usw. */
  achievements: string[]
}

export type Settings = {
  sfx: boolean
  /** Stumm-Modus: Hörübungen werden übersprungen, Sprachausgabe bleibt aus. */
  muted: boolean
  theme: 'auto' | 'hell' | 'dunkel'
  /** Sprechtempo für „langsam" (0.1–1). */
  slowRate: number
  /** Zeitpunkt der letzten Sicherung (ms) – für die Erinnerung. */
  lastBackupAt: number | null
}

export const defaultSettings = (): Settings => ({ sfx: true, muted: false, theme: 'auto', slowRate: 0.55, lastBackupAt: null })
