import Dexie, { type EntityTable } from 'dexie'
import type { CardRecord, Skill } from '../logic/types'

export type ReviewLog = { id?: number; ts: number; day: string; key: string; skill: Skill; correct: boolean; ms: number }
export type KV = { key: string; value: unknown }

/**
 * Datenbank des Lernfortschritts.
 *
 * WICHTIG für Updates: Bestehende `version(n)`-Blöcke NIE ändern oder löschen.
 * Neue Tabellen oder Indizes kommen als `version(n+1)` dazu (mit `.upgrade()` bei Bedarf).
 * So bleibt der Fortschritt bei jedem App-Update erhalten.
 */
class AppDB extends Dexie {
  cards!: EntityTable<CardRecord, 'key'>
  reviews!: EntityTable<ReviewLog, 'id'>
  kv!: EntityTable<KV, 'key'>

  constructor(name = 'russisch-express') {
    super(name)
    this.version(1).stores({
      cards: 'key, due, skill',
      reviews: '++id, day, skill, key',
      kv: 'key',
    })
  }
}

export const createDb = (name?: string) => new AppDB(name)
export type { AppDB }
export const db = createDb()
