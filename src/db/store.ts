import { useSyncExternalStore } from 'react'
import { db } from './db'
import { exportAll, importAll, parseBackup } from './backup'
import { shopById } from '../content'
import { awardAchievements, type Achievement } from '../logic/achievements'
import { buyItem, claimReward, equipItem, openChest, type Loot } from '../logic/economy'
import {
  applyAnswer,
  applyBoss,
  applyIntroduced,
  applyRoundEnd,
  migrateProfile,
  newProfile,
  type AnswerInput,
  type AnswerResult,
  type BossReward,
  type RoundEndInput,
  type RoundEndResult,
} from '../logic/progress'
import type { QuestReward } from '../logic/quests'
import type { RoundCtx } from '../logic/session'
import { settleMissedDays, type StreakEvent } from '../logic/streak'
import { dayKey } from '../logic/time'
import { defaultSettings, type CardRecord, type Profile, type Settings } from '../logic/types'

export type Toast = { id: number; icon: string; title: string; text: string }

export type AppState = {
  ready: boolean
  /** true, wenn das Speichern im Browser nicht klappt (z. B. privates Fenster). */
  storageError: boolean
  profile: Profile
  settings: Settings
  cards: Map<string, CardRecord>
  today: string
  /** Hinweis für den Bären: Streak wurde gerettet oder ist verloren. */
  streakEvent: StreakEvent
  /** Ob der Browser dauerhaften Speicher zugesagt hat (null = unbekannt). */
  persisted: boolean | null
  /** Neu erreichte Erfolge, die kurz eingeblendet werden. */
  toasts: Toast[]
}

let state: AppState = {
  ready: false,
  storageError: false,
  profile: newProfile(Date.now()),
  settings: defaultSettings(),
  cards: new Map(),
  today: dayKey(),
  streakEvent: 'none',
  persisted: null,
  toasts: [],
}

const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
function set(patch: Partial<AppState>) {
  state = { ...state, ...patch }
  emit()
}

export const getState = () => state
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
export const useApp = () => useSyncExternalStore(subscribe, getState)

async function safe<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn()
  } catch (e) {
    console.warn('Speichern fehlgeschlagen', e)
    if (!state.storageError) set({ storageError: true })
    return undefined
  }
}

const saveProfile = (p: Profile) => safe(() => db.kv.put({ key: 'profile', value: p }))
const saveSettings = (s: Settings) => safe(() => db.kv.put({ key: 'settings', value: s }))

/** Neues Profil übernehmen und speichern. */
function commit(profile: Profile) {
  set({ profile })
  void saveProfile(profile)
}

let toastId = 0
function toastsFor(earned: Achievement[]): Toast[] {
  return earned.map((a) => ({
    id: ++toastId,
    icon: a.icon,
    title: `Erfolg: ${a.title}`,
    text: `+${a.reward} ₽${a.chest ? ' und eine Truhe' : ''}`,
  }))
}

/** Erfolge prüfen (nach Runden, Käufen, Kämpfen …), Belohnungen verbuchen, Hinweise einblenden. */
function checkAchievements() {
  const { profile, earned } = awardAchievements(state.profile, state.cards)
  if (!earned.length) return
  set({ toasts: [...state.toasts, ...toastsFor(earned)] })
  commit(profile)
}

export const dismissToast = (id: number) => set({ toasts: state.toasts.filter((t) => t.id !== id) })

/** Beim Start und beim Zurückkehren in die App: neuer Tag? Streak prüfen. */
export function refreshToday(now = Date.now()) {
  const today = dayKey(new Date(now))
  const settled = settleMissedDays(state.profile.streak, today)
  if (settled.event !== 'none' || settled.state !== state.profile.streak) {
    const profile = { ...state.profile, streak: settled.state }
    set({ profile, today, streakEvent: settled.event !== 'none' ? settled.event : state.streakEvent })
    void saveProfile(profile)
  } else if (today !== state.today) {
    set({ today })
  }
}

export async function initStore(): Promise<void> {
  try {
    const [p, s, cards] = await Promise.all([db.kv.get('profile'), db.kv.get('settings'), db.cards.toArray()])
    const profile = migrateProfile(p?.value as Partial<Profile> | undefined)
    set({
      profile,
      settings: { ...defaultSettings(), ...((s?.value as Partial<Settings>) ?? {}) },
      cards: new Map(cards.map((c) => [c.key, c])),
      today: dayKey(),
      ready: true,
    })
    // Neues Format oder neuer Fortschritt: einmal zurückschreiben.
    if (!p || (p.value as Partial<Profile>).schemaVersion !== profile.schemaVersion) await saveProfile(profile)
  } catch (e) {
    console.warn('Datenbank nicht verfügbar', e)
    set({ storageError: true, ready: true })
  }
  refreshToday()
  checkAchievements()
  // Bitte den Browser, die Daten nicht von sich aus zu löschen.
  try {
    const ok = await navigator.storage?.persist?.()
    set({ persisted: ok ?? null })
  } catch {
    /* egal */
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshToday()
  })
}

export function roundCtx(listenOk: boolean, now = Date.now()): RoundCtx {
  return {
    now,
    rng: Math.random,
    introduced: new Set(state.profile.introduced),
    cards: state.cards,
    revanche: new Set(state.profile.revanche),
    listenOk,
    writeStyle: state.settings.writeStyle,
  }
}

export function introduce(keys: string[]) {
  const profile = applyIntroduced(state.profile, keys)
  if (profile === state.profile) return
  commit(profile)
  checkAchievements()
}

export function answerCard(a: Omit<AnswerInput, 'now'>, now = Date.now()): AnswerResult {
  const r = applyAnswer(state.profile, state.cards, { ...a, now })
  let cards = state.cards
  if (r.card) {
    cards = new Map(state.cards)
    cards.set(r.card.key, r.card)
    const card = r.card
    void safe(() => db.cards.put(card))
    void safe(() =>
      db.reviews.add({ ts: now, day: dayKey(new Date(now)), key: card.key, skill: card.skill, correct: a.correct, ms: a.ms }),
    )
  }
  set({ profile: r.profile, cards })
  void saveProfile(r.profile)
  return r.result
}

export function finishRound(r: Omit<RoundEndInput, 'now'>, now = Date.now()): RoundEndResult {
  const res = applyRoundEnd(state.profile, { ...r, now })
  commit(res.profile)
  checkAchievements()
  return res.result
}

/** Boss-Kampf ausgewertet: Postkarte, Truhe, Rubel. */
export function finishBoss(stationId: string, won: boolean): BossReward {
  const { profile, reward } = applyBoss(state.profile, stationId, won)
  commit(profile)
  checkAchievements()
  return reward
}

/** Aufgaben-Belohnung abholen. */
export function claim(id: string, reward: QuestReward): boolean {
  const profile = claimReward(state.profile, id, reward)
  if (!profile) return false
  commit(profile)
  checkAchievements()
  return true
}

export function buy(itemId: string): boolean {
  const item = shopById.get(itemId)
  if (!item) return false
  const profile = buyItem(state.profile, item)
  if (!profile) return false
  commit(equipItem(profile, item) ?? profile)
  checkAchievements()
  return true
}

export function equip(itemId: string): boolean {
  const item = shopById.get(itemId)
  if (!item) return false
  const profile = equipItem(state.profile, item)
  if (!profile) return false
  commit(profile)
  return true
}

/** Die nächste Truhe öffnen. */
export function openNextChest(): Loot | null {
  const r = openChest(state.profile, Math.random)
  if (!r) return null
  commit(r.profile)
  checkAchievements()
  return r.loot
}

export function updateSettings(patch: Partial<Settings>) {
  const settings = { ...state.settings, ...patch }
  set({ settings })
  void saveSettings(settings)
}

export const clearStreakEvent = () => set({ streakEvent: 'none' })

/** Sicherungsdatei als Text erzeugen. */
export async function exportBackupText(): Promise<string> {
  return JSON.stringify(await exportAll(db), null, 1)
}

export async function importBackupText(text: string): Promise<void> {
  const b = parseBackup(text)
  await importAll(db, b)
  set({
    profile: b.profile,
    settings: b.settings,
    cards: new Map(b.cards.map((c) => [c.key, c])),
    streakEvent: 'none',
  })
  refreshToday()
  checkAchievements()
}

/** Alles löschen (nur nach ausdrücklicher Bestätigung in der Oberfläche). */
export async function resetAll(): Promise<void> {
  await db.transaction('rw', db.cards, db.reviews, db.kv, async () => {
    await db.cards.clear()
    await db.reviews.clear()
    await db.kv.clear()
  })
  set({ profile: newProfile(Date.now()), settings: defaultSettings(), cards: new Map(), streakEvent: 'none', toasts: [] })
}
