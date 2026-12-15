import { Rating } from 'ts-fsrs'
import { describe, expect, it } from 'vitest'
import { shopById, shopItems, stations } from '../src/content'
import { ACHIEVEMENTS, awardAchievements, metricsOf } from '../src/logic/achievements'
import { buyItem, canBuy, claimReward, equipItem, openChest } from '../src/logic/economy'
import { bossReady, journeyFraction, lessonUnlocked, stationDone, stationUnlocked } from '../src/logic/journey'
import { applyAnswer, applyBoss, applyRoundEnd, migrateProfile, newProfile } from '../src/logic/progress'
import {
  ALL_DAILY_REWARD,
  WEEKLY_REWARD,
  WEEKLY_TARGET,
  allClaimId,
  claimId,
  dailyQuests,
  pendingClaims,
  questValue,
  weekStart,
  weeklyClaimId,
  weeklyProgress,
} from '../src/logic/quests'
import { newCardRecord, reviewCard } from '../src/logic/srs'
import { SCHEMA_VERSION, type CardRecord, type Profile } from '../src/logic/types'
import { DAILY_GOAL_XP } from '../src/logic/xp'

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}
const at = (d: number, h = 12) => new Date(2026, 2, 1 + d, h).getTime()
const day = (d: number) => `2026-03-${String(1 + d).padStart(2, '0')}`
const p0 = () => newProfile(at(0))

describe('Tagesaufgaben', () => {
  it('pro Tag immer dieselben drei, verschiedene Arten', () => {
    const a = dailyQuests('2026-03-01', true)
    expect(a).toHaveLength(3)
    expect(dailyQuests('2026-03-01', true)).toEqual(a)
    expect(new Set(a.map((q) => q.metric)).size).toBe(3)
    expect(new Set(a.map((q) => q.id)).size).toBe(3)
  })

  it('über viele Tage: abwechslungsreich, immer drei, Ziele > 0', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 60; i++) {
      const qs = dailyQuests(`2026-04-${String(1 + (i % 28)).padStart(2, '0')}-${i}`, true)
      expect(qs).toHaveLength(3)
      for (const q of qs) {
        expect(q.target).toBeGreaterThan(0)
        expect(q.reward).toBeGreaterThan(0)
        seen.add(q.id)
      }
    }
    expect(seen.size).toBeGreaterThan(6)
  })

  it('ohne Hörmöglichkeit gibt es keine Hör-Aufgabe, der Rest bleibt gleich', () => {
    for (let i = 0; i < 40; i++) {
      const d = `2026-05-${i}`
      const mute = dailyQuests(d, false)
      expect(mute).toHaveLength(3)
      expect(mute.some((q) => q.metric === 'listen')).toBe(false)
      expect(new Set(mute.map((q) => q.metric)).size).toBe(3)
    }
  })

  it('Fortschritt aus den Tageszählern', () => {
    let p = p0()
    const cards = new Map<string, CardRecord>()
    for (let i = 0; i < 3; i++) p = applyAnswer(p, cards, { key: `listen:letter:x${i}`, correct: true, ms: 1000, combo: i, firstTry: true, now: at(0) }).profile
    for (let i = 0; i < 2; i++) p = applyAnswer(p, cards, { key: `write:letter:y${i}`, correct: true, ms: 1000, combo: 3 + i, firstTry: true, now: at(0) }).profile
    const d = p.daily[day(0)]
    expect(questValue('listen', d)).toBe(3)
    expect(questValue('write', d)).toBe(2)
    expect(questValue('correct', d)).toBe(5)
    expect(questValue('combo', d)).toBe(5) // fünfte richtige Antwort in Folge
    expect(questValue('xp', undefined)).toBe(0)
  })

  it('fehlerfreie Runde zählt „perfect“, nur ab 5 Aufgaben', () => {
    const r = applyRoundEnd(p0(), { total: 8, firstTryCorrect: 8, now: at(0) })
    expect(r.profile.daily[day(0)].perfect).toBe(1)
    const few = applyRoundEnd(p0(), { total: 3, firstTryCorrect: 3, now: at(0) })
    expect(few.profile.daily[day(0)].perfect ?? 0).toBe(0)
    const flawed = applyRoundEnd(p0(), { total: 8, firstTryCorrect: 7, now: at(0) })
    expect(flawed.profile.daily[day(0)].perfect ?? 0).toBe(0)
  })

  it('Wochenaufgabe: Montag als Start, Tage mit Tagesziel zählen', () => {
    expect(weekStart('2026-03-01')).toBe('2026-02-23') // Sonntag → Montag davor
    expect(weekStart('2026-03-02')).toBe('2026-03-02')
    expect(weekStart('2026-03-08')).toBe('2026-03-02')
    let p = p0()
    const daily = { ...p.daily }
    for (const k of ['2026-03-02', '2026-03-03', '2026-03-05']) daily[k] = { xp: DAILY_GOAL_XP, rounds: 1, correct: 1, total: 1 }
    daily['2026-03-04'] = { xp: DAILY_GOAL_XP - 1, rounds: 1, correct: 1, total: 1 }
    p = { ...p, daily }
    expect(weeklyProgress(p, '2026-03-02')).toBe(3)
    expect(WEEKLY_TARGET).toBe(5)
  })

  it('offene Belohnungen werden gezählt', () => {
    let p = p0()
    const qs = dailyQuests(day(0), true)
    expect(pendingClaims(p, day(0), true)).toBe(0)
    p = { ...p, chests: ['bronze'] }
    expect(pendingClaims(p, day(0), true)).toBe(1)
    // Eine Aufgabe erfüllt
    const q = qs[0]
    p = { ...p, daily: { [day(0)]: { xp: 0, rounds: 0, correct: 0, total: 0, ...{ [q.metric]: q.target } } } }
    expect(pendingClaims(p, day(0), true)).toBeGreaterThanOrEqual(2)
  })
})

describe('Belohnungen abholen und Laden', () => {
  it('Belohnung nur einmal, Truhe landet in der Warteschlange', () => {
    const p = p0()
    const a = claimReward(p, 'x', { rubel: 15, chest: 'bronze' })!
    expect(a.rubel).toBe(15)
    expect(a.chests).toEqual(['bronze'])
    expect(claimReward(a, 'x', { rubel: 15, chest: 'bronze' })).toBeNull()
    const b = claimReward(a, 'y', { rubel: 5 })!
    expect(b.rubel).toBe(20)
    expect(b.chests).toEqual(['bronze'])
  })

  it('Tages-Belohnungs-IDs sind eindeutig pro Tag und Aufgabe', () => {
    const q = dailyQuests(day(0), true)[0]
    expect(claimId(day(0), q)).not.toBe(claimId(day(1), q))
    expect(allClaimId(day(0))).not.toBe(claimId(day(0), q))
    expect(weeklyClaimId('2026-03-02')).toBe('w:2026-03-02')
    expect(WEEKLY_REWARD.chest).toBe('gold')
    expect(ALL_DAILY_REWARD.chest).toBe('bronze')
  })

  it('Kaufen: nur mit genug Rubel, nur einmal, dann anlegen', () => {
    const item = shopById.get('o-sonne')!
    let p = { ...p0(), rubel: item.price - 1 }
    expect(canBuy(p, item)).toBe(false)
    expect(buyItem(p, item)).toBeNull()
    p = { ...p, rubel: item.price + 5 }
    const bought = buyItem(p, item)!
    expect(bought.rubel).toBe(5)
    expect(bought.owned).toContain(item.id)
    expect(buyItem(bought, item)).toBeNull()
    const worn = equipItem(bought, item)!
    expect(worn.equipped.outfit).toBe(item.id)
    expect(equipItem(p, shopById.get('o-zar')!)).toBeNull() // nicht im Besitz
  })

  it('Startausstattung ist kostenlos und gehört dir', () => {
    const p = p0()
    for (const id of ['o-ushanka', 't-standard', 'w-plazkart']) {
      expect(p.owned).toContain(id)
      expect(shopById.get(id)!.price).toBe(0)
    }
    expect(p.equipped).toEqual({ outfit: 'o-ushanka', theme: 't-standard', wagon: 'w-plazkart' })
  })

  it('Truhe: öffnen verbraucht die erste, gibt Rubel, kein Doppelfund', () => {
    let p: Profile = { ...p0(), chests: ['gold', 'bronze'] }
    const first = openChest(p, seeded(1))!
    expect(first.loot.kind).toBe('gold')
    expect(first.profile.chests).toEqual(['bronze'])
    expect(first.profile.rubel).toBe(first.loot.rubel)
    expect(first.profile.chestsOpened).toBe(1)
    expect(first.loot.rubel).toBeGreaterThanOrEqual(60)
    expect(openChest({ ...p0(), chests: [] }, seeded(1))).toBeNull()
    // viele Truhen öffnen: nie ein Duplikat, Freeze nie über dem Maximum
    for (let s = 1; s <= 200; s++) {
      p = { ...p0(), chests: ['silber'], owned: [...new Set([...p0().owned, ...shopItems.slice(0, 6).map((i) => i.id)])] }
      const r = openChest(p, seeded(s))!
      expect(new Set(r.profile.owned).size).toBe(r.profile.owned.length)
      expect(r.profile.streak.freezes).toBeLessThanOrEqual(2)
      if (r.loot.item) expect(p.owned).not.toContain(r.loot.item.id)
    }
  })

  it('Truhe, wenn schon alles gehört: Rubel-Ersatz statt nichts', () => {
    const all = shopItems.map((i) => i.id)
    let swapped = 0
    for (let s = 1; s <= 300; s++) {
      const r = openChest({ ...p0(), chests: ['gold'], owned: all }, seeded(s))!
      expect(r.loot.item).toBeUndefined()
      if (r.loot.swapped) {
        swapped++
        expect(r.loot.rubel).toBeGreaterThanOrEqual(90)
      }
    }
    expect(swapped).toBeGreaterThan(0)
  })
})

describe('Boss', () => {
  it('erster Sieg: 40 ₽, Silber-Truhe, Postkarte; später 12 ₽ und Bronze', () => {
    const a = applyBoss(p0(), 'moskau', true)
    expect(a.reward).toEqual({ rubel: 40, chest: 'silber', postcard: true, firstWin: true })
    expect(a.profile.postcards).toEqual(['moskau'])
    expect(a.profile.chests).toEqual(['silber'])
    const b = applyBoss(a.profile, 'moskau', true)
    expect(b.reward).toEqual({ rubel: 12, chest: 'bronze', postcard: false, firstWin: false })
    expect(b.profile.postcards).toEqual(['moskau'])
    expect(b.profile.bosses.moskau).toEqual({ wins: 2, attempts: 2 })
  })

  it('Niederlage: nichts gewonnen, nur Versuch gezählt', () => {
    const r = applyBoss(p0(), 'moskau', false)
    expect(r.reward).toEqual({ rubel: 0, chest: null, postcard: false, firstWin: false })
    expect(r.profile.rubel).toBe(0)
    expect(r.profile.bosses.moskau).toEqual({ wins: 0, attempts: 1 })
  })
})

describe('Erfolge', () => {
  it('werden einmal vergeben, mit Rubel und Truhe', () => {
    let p = applyRoundEnd(p0(), { lessonId: 'm1', total: 10, firstTryCorrect: 10, now: at(0) }).profile
    const cards = new Map<string, CardRecord>()
    const first = awardAchievements(p, cards)
    const ids = first.earned.map((a) => a.id)
    expect(ids).toContain('first-round')
    expect(ids).toContain('perfect-1')
    p = first.profile
    expect(p.achievements).toEqual(expect.arrayContaining(ids))
    expect(p.rubel).toBeGreaterThan(0)
    const again = awardAchievements(p, cards)
    expect(again.earned).toEqual([])
    expect(again.profile).toBe(p)
  })

  it('Alphabet-Erfolg gibt eine Silber-Truhe', () => {
    const introduced = 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя'.split('').map((c) => `letter:${c}`)
    const r = awardAchievements({ ...p0(), introduced }, new Map())
    const alpha = r.earned.find((a) => a.id === 'alphabet')
    expect(alpha).toBeTruthy()
    expect(r.profile.chests).toContain('silber')
  })

  it('IDs eindeutig, Fortschritt sinnvoll, „sitzt“ aus echten Karten', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length)
    const m = metricsOf(p0(), new Map())
    for (const a of ACHIEVEMENTS) {
      const [cur, goal] = a.progress(m)
      expect(goal, a.id).toBeGreaterThan(0)
      expect(cur, a.id).toBeLessThan(goal) // frisches Profil: nichts erreicht
    }
    // Karte, die lange hält, zählt als „sitzt“
    let c: CardRecord = newCardRecord('read', 'letter', 'а', at(0))
    for (let i = 0; i < 6; i++) c = reviewCard(c, Rating.Easy, at(i * 10))
    expect(metricsOf(p0(), new Map([[c.key, c]])).sitzt).toBe(1)
  })
})

describe('Reise', () => {
  const done = (p: Profile, ids: string[]): Profile => ({ ...p, lessons: { ...p.lessons, ...Object.fromEntries(ids.map((i) => [i, { rounds: 1, bestStars: 1 }])) } })

  it('Lektionen und Stationen schalten der Reihe nach frei', () => {
    let p = p0()
    const moskau = stations[0]
    expect(stationUnlocked(p, 0)).toBe(true)
    expect(stationUnlocked(p, 1)).toBe(false)
    expect(lessonUnlocked(p, moskau, 0)).toBe(true)
    expect(lessonUnlocked(p, moskau, 1)).toBe(false)
    p = done(p, [moskau.lessons[0].id])
    expect(lessonUnlocked(p, moskau, 1)).toBe(true)
    expect(bossReady(p, moskau)).toBe(false)
    p = done(p, moskau.lessons.map((l) => l.id))
    expect(stationDone(p, moskau)).toBe(true)
    expect(bossReady(p, moskau)).toBe(true)
    expect(stationUnlocked(p, 1)).toBe(true)
  })

  it('Stationen ohne Inhalt bleiben gesperrt (auch wenn davor alles fertig ist)', () => {
    const all = stations.flatMap((s) => s.lessons.map((l) => l.id))
    const p = done(p0(), all)
    stations.forEach((s, i) => expect(stationUnlocked(p, i), s.id).toBe(s.available))
    expect(journeyFraction(p)).toBeGreaterThan(0)
    expect(journeyFraction(p)).toBeLessThanOrEqual(1)
  })

  it('Fortschritt der Reise wächst mit den Lektionen', () => {
    expect(journeyFraction(p0())).toBe(0)
    const a = journeyFraction(done(p0(), [stations[0].lessons[0].id]))
    const b = journeyFraction(done(p0(), stations[0].lessons.map((l) => l.id)))
    expect(a).toBeGreaterThan(0)
    expect(b).toBeGreaterThan(a)
  })
})

describe('Profil-Migration (Etappe 1 → 2)', () => {
  it('altes Profil behält Fortschritt und bekommt Startausstattung', () => {
    const old = { schemaVersion: 1, xp: 321, rubel: 17, introduced: ['letter:а'], lessons: { m1: { rounds: 2, bestStars: 3 } } }
    const p = migrateProfile(old as never, at(0))
    expect(p.schemaVersion).toBe(SCHEMA_VERSION)
    expect(p.xp).toBe(321)
    expect(p.rubel).toBe(17)
    expect(p.lessons.m1).toEqual({ rounds: 2, bestStars: 3 })
    expect(p.owned).toEqual(expect.arrayContaining(['o-ushanka', 't-standard', 'w-plazkart']))
    expect(p.equipped.outfit).toBe('o-ushanka')
    expect(p.chests).toEqual([])
    expect(p.claims).toEqual([])
    expect(p.bosses).toEqual({})
  })

  it('neue Felder bleiben erhalten, Gekauftes geht nicht verloren', () => {
    const cur = { ...p0(), owned: [...p0().owned, 'o-zar'], equipped: { outfit: 'o-zar', theme: 't-eis', wagon: 'w-gold' }, chests: ['gold' as const] }
    const p = migrateProfile(cur)
    expect(p.owned).toContain('o-zar')
    expect(p.equipped).toEqual({ outfit: 'o-zar', theme: 't-eis', wagon: 'w-gold' })
    expect(p.chests).toEqual(['gold'])
  })
})
