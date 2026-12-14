import type { AppDB, ReviewLog } from './db'
import { migrateProfile } from '../logic/progress'
import { defaultSettings, SCHEMA_VERSION, type CardRecord, type Profile, type Settings } from '../logic/types'

export const BACKUP_APP = 'russisch-express'

export type BackupFile = {
  app: typeof BACKUP_APP
  schemaVersion: number
  exportedAt: string
  profile: Profile
  settings: Settings
  cards: CardRecord[]
  reviews: Omit<ReviewLog, 'id'>[]
}

export function buildBackup(profile: Profile, settings: Settings, cards: CardRecord[], reviews: ReviewLog[]): BackupFile {
  return {
    app: BACKUP_APP,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    profile,
    settings,
    cards,
    reviews: reviews.map(({ id: _id, ...r }) => r),
  }
}

export class BackupError extends Error {}

/** Prüft eine Sicherungsdatei. Wirft BackupError mit verständlicher Meldung. */
export function parseBackup(text: string): BackupFile {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new BackupError('Die Datei ist keine gültige Sicherung (kein JSON).')
  }
  const b = raw as Partial<BackupFile>
  if (!b || b.app !== BACKUP_APP) throw new BackupError('Das ist keine Sicherung dieser App.')
  if (typeof b.schemaVersion !== 'number') throw new BackupError('Die Sicherung hat keine Versionsnummer.')
  if (b.schemaVersion > SCHEMA_VERSION)
    throw new BackupError('Die Sicherung stammt aus einer neueren App-Version. Bitte zuerst die App aktualisieren.')
  if (!b.profile || !Array.isArray(b.cards)) throw new BackupError('Die Sicherung ist unvollständig.')
  const cards = b.cards.filter(
    (c): c is CardRecord => !!c && typeof c.key === 'string' && typeof c.due === 'number' && typeof c.stability === 'number',
  )
  return {
    app: BACKUP_APP,
    schemaVersion: b.schemaVersion,
    exportedAt: b.exportedAt ?? '',
    profile: migrateProfile(b.profile),
    settings: { ...defaultSettings(), ...(b.settings ?? {}) },
    cards,
    reviews: Array.isArray(b.reviews) ? b.reviews : [],
  }
}

export async function exportAll(db: AppDB): Promise<BackupFile> {
  const [profileRow, settingsRow, cards, reviews] = await Promise.all([
    db.kv.get('profile'),
    db.kv.get('settings'),
    db.cards.toArray(),
    db.reviews.toArray(),
  ])
  return buildBackup(
    migrateProfile(profileRow?.value as Partial<Profile> | undefined),
    { ...defaultSettings(), ...((settingsRow?.value as Partial<Settings>) ?? {}) },
    cards,
    reviews,
  )
}

/** Ersetzt den gesamten Fortschritt durch die Sicherung (in einer Transaktion: ganz oder gar nicht). */
export async function importAll(db: AppDB, b: BackupFile): Promise<void> {
  await db.transaction('rw', db.cards, db.reviews, db.kv, async () => {
    await db.cards.clear()
    await db.reviews.clear()
    await db.kv.clear()
    await db.cards.bulkPut(b.cards)
    await db.reviews.bulkAdd(b.reviews)
    await db.kv.bulkPut([
      { key: 'profile', value: b.profile },
      { key: 'settings', value: b.settings },
    ])
  })
}
