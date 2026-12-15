import type { StreakState } from './streak'

/** Fertigkeit, die eine Karteikarte trainiert. */
export type Skill = 'read' | 'write' | 'listen'
export type ItemKind = 'letter' | 'word' | 'phrase'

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

/** Zähler pro Lerntag. Die optionalen Felder gibt es erst seit Etappe 3 (fehlend = 0). */
export type DayStat = {
  xp: number
  rounds: number
  correct: number
  total: number
  listen?: number
  write?: number
  due?: number
  perfect?: number
  combo?: number
}

export type LessonProgress = { rounds: number; bestStars: number }

export type ChestKind = 'bronze' | 'silber' | 'gold'

export type Equipped = { outfit: string; theme: string; wagon: string }

export type BossRecord = { wins: number; attempts: number }

/** Version des gespeicherten Profils. Beim Erhöhen: `migrateProfile` ergänzen, nie Daten verwerfen. */
export const SCHEMA_VERSION = 2

export type Profile = {
  schemaVersion: number
  createdAt: number
  xp: number
  rubel: number
  streak: StreakState
  /** Buchstaben, Wörter und Sätze, die in einer Lektion schon eingeführt wurden ("letter:а", "word:мама", "phrase:on-tut"). */
  introduced: string[]
  /** Kartenschlüssel, die falsch beantwortet wurden und als Revanche zurückkommen. */
  revanche: string[]
  lessons: Record<string, LessonProgress>
  daily: Record<string, DayStat>
  achievements: string[]
  /** Abgeholte Aufgaben ("2026-03-01:xp60", "…:all", "w:2026-02-23"). */
  claims: string[]
  /** Ungeöffnete Truhen. */
  chests: ChestKind[]
  /** Gekaufte oder gefundene Laden-Sachen. */
  owned: string[]
  equipped: Equipped
  /** Stationen, deren Postkarte im Album klebt. */
  postcards: string[]
  bosses: Record<string, BossRecord>
  /** Wie viele Truhen schon geöffnet wurden (für Erfolge). */
  chestsOpened: number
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
  /** Konfetti und Bewegung. Aus = ruhige Oberfläche. */
  anim: boolean
  /** Anordnung der eingebauten Tastatur: Raster (ABC-Reihenfolge) oder echtes Russisch-Layout. */
  keyboard: 'abc' | 'jcuken'
  /** Welche Schrift beim Nachspuren dran ist. */
  writeStyle: 'beide' | 'druck' | 'schreib'
}

export const defaultSettings = (): Settings => ({
  sfx: true,
  muted: false,
  theme: 'auto',
  slowRate: 0.55,
  lastBackupAt: null,
  anim: true,
  keyboard: 'abc',
  writeStyle: 'beide',
})
