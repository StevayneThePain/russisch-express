import { classify, gradeFrom, newCardRecord, reviewCard } from './srs'
import { initialStreak, recordDayDone } from './streak'
import { dayKey } from './time'
import { SCHEMA_VERSION, type CardRecord, type DayStat, type ItemKind, type Profile, type Skill } from './types'
import { answerXp, DAILY_GOAL_XP, levelFor, roundBonus, rubelFor, starsFor, type XpClass } from './xp'

export const newProfile = (now: number): Profile => ({
  schemaVersion: SCHEMA_VERSION,
  createdAt: now,
  xp: 0,
  rubel: 0,
  streak: initialStreak(),
  introduced: [],
  revanche: [],
  lessons: {},
  daily: {},
  achievements: [],
})

/**
 * Bringt gespeicherte Profile (auch aus alten Sicherungen) auf den aktuellen Stand.
 * Fehlende Felder bekommen Standardwerte. Niemals Daten verwerfen!
 * Für neue Schema-Versionen hier einen Schritt `if (v < N) { … }` ergänzen.
 */
export function migrateProfile(raw: Partial<Profile> | null | undefined, now = Date.now()): Profile {
  const base = newProfile(now)
  if (!raw || typeof raw !== 'object') return base
  return {
    ...base,
    ...raw,
    streak: { ...base.streak, ...(raw.streak ?? {}) },
    introduced: Array.isArray(raw.introduced) ? raw.introduced : [],
    revanche: Array.isArray(raw.revanche) ? raw.revanche : [],
    lessons: raw.lessons ?? {},
    daily: raw.daily ?? {},
    achievements: Array.isArray(raw.achievements) ? raw.achievements : [],
    schemaVersion: SCHEMA_VERSION,
  }
}

export type AnswerInput = {
  key: string
  correct: boolean
  ms: number
  /** Richtige Antworten in Folge vor dieser. */
  combo: number
  /** Erster Versuch dieser Karte in dieser Runde? Nur dann ändert sich der Lernplan. */
  firstTry: boolean
  now: number
}

export type AnswerResult = {
  xp: number
  cls: XpClass
  level: number
  leveledUp: boolean
  streakDone: boolean
  gotFreeze: boolean
  goalReached: boolean
}

const emptyDay = (): DayStat => ({ xp: 0, rounds: 0, correct: 0, total: 0 })

function bumpStreak(p: Profile, today: string): { profile: Profile; streakDone: boolean; gotFreeze: boolean } {
  const goal = (p.daily[today]?.xp ?? 0) >= DAILY_GOAL_XP
  if (!goal || p.streak.lastDay === today) return { profile: p, streakDone: false, gotFreeze: false }
  const r = recordDayDone(p.streak, today)
  return { profile: { ...p, streak: r.state }, streakDone: true, gotFreeze: r.gotFreeze }
}

export function parseKey(key: string): { skill: Skill; kind: ItemKind; itemId: string } {
  const [skill, kind, ...rest] = key.split(':')
  return { skill: skill as Skill, kind: kind as ItemKind, itemId: rest.join(':') }
}

/** Eine Antwort verbuchen: Karte, Revanche, XP, Tagesstatistik, Streak. */
export function applyAnswer(
  profile: Profile,
  cards: Map<string, CardRecord>,
  a: AnswerInput,
): { profile: Profile; card: CardRecord | null; result: AnswerResult } {
  const today = dayKey(new Date(a.now))
  const prev = cards.get(a.key)
  const inRevanche = profile.revanche.includes(a.key)

  // Revanche-Karten zählen wie Fälliges: dort wird wirklich gelernt.
  const cls: XpClass = !a.firstTry ? 'practice' : inRevanche && prev && prev.reps > 0 ? 'due' : classify(prev, a.now)
  const xp = answerXp(a.correct, cls, a.combo)

  let card: CardRecord | null = null
  let revanche = profile.revanche
  if (a.firstTry) {
    const { skill, kind, itemId } = parseKey(a.key)
    const base = prev ?? newCardRecord(skill, kind, itemId, a.now)
    card = reviewCard(base, gradeFrom(a.correct, a.ms, prev), a.now)
    if (!a.correct && !inRevanche) revanche = [...revanche, a.key]
    if (a.correct && inRevanche) revanche = revanche.filter((k) => k !== a.key)
  }

  const before = levelFor(profile.xp).level
  const day = profile.daily[today] ?? emptyDay()
  let next: Profile = {
    ...profile,
    xp: profile.xp + xp,
    revanche,
    daily: {
      ...profile.daily,
      [today]: {
        ...day,
        xp: day.xp + xp,
        total: day.total + (a.firstTry ? 1 : 0),
        correct: day.correct + (a.firstTry && a.correct ? 1 : 0),
      },
    },
  }
  const s = bumpStreak(next, today)
  next = s.profile
  const level = levelFor(next.xp).level
  return {
    profile: next,
    card,
    result: {
      xp,
      cls,
      level,
      leveledUp: level > before,
      streakDone: s.streakDone,
      gotFreeze: s.gotFreeze,
      goalReached: (next.daily[today]?.xp ?? 0) >= DAILY_GOAL_XP,
    },
  }
}

export type RoundEndInput = {
  lessonId?: string
  total: number
  firstTryCorrect: number
  now: number
}

export type RoundEndResult = {
  bonus: number
  stars: 1 | 2 | 3
  rubel: number
  level: number
  leveledUp: boolean
  streakDone: boolean
  gotFreeze: boolean
}

/** Runde abgeschlossen: Bonus-XP, Sterne, Rubel, Lektionsfortschritt. */
export function applyRoundEnd(profile: Profile, r: RoundEndInput): { profile: Profile; result: RoundEndResult } {
  const today = dayKey(new Date(r.now))
  const bonus = roundBonus(r.total, r.firstTryCorrect)
  const stars = starsFor(r.total, r.firstTryCorrect)
  const before = levelFor(profile.xp).level
  const afterXp = profile.xp + bonus
  const leveledUp = levelFor(afterXp).level > before
  const rubel = rubelFor(stars, leveledUp)
  const day = profile.daily[today] ?? emptyDay()

  let next: Profile = {
    ...profile,
    xp: afterXp,
    rubel: profile.rubel + rubel,
    daily: { ...profile.daily, [today]: { ...day, xp: day.xp + bonus, rounds: day.rounds + 1 } },
  }
  if (r.lessonId) {
    const old = next.lessons[r.lessonId] ?? { rounds: 0, bestStars: 0 }
    next = {
      ...next,
      lessons: { ...next.lessons, [r.lessonId]: { rounds: old.rounds + 1, bestStars: Math.max(old.bestStars, stars) } },
    }
  }
  const s = bumpStreak(next, today)
  return {
    profile: s.profile,
    result: {
      bonus,
      stars,
      rubel,
      level: levelFor(s.profile.xp).level,
      leveledUp,
      streakDone: s.streakDone,
      gotFreeze: s.gotFreeze,
    },
  }
}

/** Einträge als „eingeführt" merken (nach der Vorstellung in der Lektion). */
export function applyIntroduced(profile: Profile, keys: string[]): Profile {
  const have = new Set(profile.introduced)
  const fresh = keys.filter((k) => !have.has(k))
  return fresh.length ? { ...profile, introduced: [...profile.introduced, ...new Set(fresh)] } : profile
}
