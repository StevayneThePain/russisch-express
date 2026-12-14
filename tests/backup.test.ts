import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { BackupError, buildBackup, exportAll, importAll, parseBackup } from '../src/db/backup'
import { createDb } from '../src/db/db'
import { applyAnswer, newProfile } from '../src/logic/progress'
import { defaultSettings, SCHEMA_VERSION, type CardRecord } from '../src/logic/types'

const now = new Date(2026, 2, 1, 12).getTime()

describe('Export und Import', () => {
  it('Rundreise: nach dem Löschen ist alles wieder da', async () => {
    const db = createDb('test-roundtrip')
    const a = applyAnswer(newProfile(now), new Map(), { key: 'read:letter:а', correct: true, ms: 2000, combo: 0, firstTry: true, now })
    await db.cards.put(a.card!)
    await db.kv.put({ key: 'profile', value: a.profile })
    await db.kv.put({ key: 'settings', value: { ...defaultSettings(), muted: true } })
    await db.reviews.add({ ts: now, day: '2026-03-01', key: a.card!.key, skill: 'read', correct: true, ms: 2000 })

    const text = JSON.stringify(await exportAll(db))
    await db.cards.clear()
    await db.kv.clear()
    await db.reviews.clear()
    expect(await db.cards.count()).toBe(0)

    await importAll(db, parseBackup(text))
    expect(await db.cards.count()).toBe(1)
    expect((await db.kv.get('profile'))?.value).toMatchObject({ xp: 10 })
    expect((await db.kv.get('settings'))?.value).toMatchObject({ muted: true })
    expect(await db.reviews.count()).toBe(1)
  })

  it('weist fremde, kaputte und zu neue Dateien mit verständlicher Meldung ab', () => {
    expect(() => parseBackup('kein json')).toThrow(BackupError)
    expect(() => parseBackup('{"app":"andere"}')).toThrow('keine Sicherung dieser App')
    const neu = JSON.stringify({ app: 'russisch-express', schemaVersion: SCHEMA_VERSION + 1, profile: {}, cards: [] })
    expect(() => parseBackup(neu)).toThrow('neueren App-Version')
    expect(() => parseBackup(JSON.stringify({ app: 'russisch-express', schemaVersion: 1 }))).toThrow('unvollständig')
  })

  it('eine ältere Sicherung mit fehlenden Feldern wird aufgefüllt', () => {
    const alt = JSON.stringify({ app: 'russisch-express', schemaVersion: 1, profile: { xp: 77 }, cards: [] })
    const b = parseBackup(alt)
    expect(b.profile.xp).toBe(77)
    expect(b.profile.revanche).toEqual([])
    expect(b.settings.sfx).toBe(true)
  })

  it('kaputte Karten in der Sicherung werden verworfen, gute bleiben', () => {
    const good: CardRecord = { key: 'read:letter:а', skill: 'read', kind: 'letter', itemId: 'а', due: 1, stability: 1, difficulty: 5, scheduled_days: 1, learning_steps: 0, reps: 1, lapses: 0, state: 2 }
    const b = parseBackup(JSON.stringify(buildBackup(newProfile(now), defaultSettings(), [good, { key: 5 } as never], [])))
    expect(b.cards).toHaveLength(1)
  })

  it('Updates: eine Datenbank mit Altdaten lässt sich erneut öffnen', async () => {
    const db1 = createDb('test-reopen')
    await db1.cards.put({ key: 'k', skill: 'read', kind: 'letter', itemId: 'а', due: 1, stability: 1, difficulty: 5, scheduled_days: 1, learning_steps: 0, reps: 1, lapses: 0, state: 2 })
    db1.close()
    const db2 = createDb('test-reopen')
    expect(await db2.cards.count()).toBe(1)
  })
})
