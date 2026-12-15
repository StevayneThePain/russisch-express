import { addDays } from './time'
import type { ChestKind, DayStat, Profile } from './types'
import { DAILY_GOAL_XP } from './xp'

export type Metric = 'xp' | 'rounds' | 'correct' | 'listen' | 'write' | 'due' | 'perfect' | 'combo'

export type Quest = {
  id: string
  metric: Metric
  target: number
  title: string
  icon: string
  reward: number
}

type Def = Omit<Quest, 'id'>

const BASIC: Def[] = [
  { metric: 'xp', target: 60, title: 'Sammle 60 XP', icon: '⭐', reward: 12 },
  { metric: 'xp', target: 100, title: 'Sammle 100 XP', icon: '🌟', reward: 20 },
  { metric: 'rounds', target: 2, title: 'Schließe 2 Runden ab', icon: '🚂', reward: 12 },
  { metric: 'rounds', target: 3, title: 'Schließe 3 Runden ab', icon: '🚆', reward: 18 },
]

const OTHER: Def[] = [
  { metric: 'correct', target: 20, title: '20 Antworten auf Anhieb richtig', icon: '🎯', reward: 15 },
  { metric: 'listen', target: 6, title: 'Löse 6 Hörübungen richtig', icon: '👂', reward: 15 },
  { metric: 'write', target: 6, title: 'Schreibe 6 Mal richtig', icon: '✍️', reward: 15 },
  { metric: 'due', target: 8, title: 'Wiederhole 8 fällige Karten', icon: '🔁', reward: 15 },
  { metric: 'perfect', target: 1, title: 'Spiele eine fehlerfreie Runde', icon: '💎', reward: 20 },
  { metric: 'combo', target: 8, title: 'Erreiche eine 8er-Combo', icon: '🔥', reward: 15 },
]

/** Kleiner, deterministischer Zufall aus einem Text: derselbe Tag ergibt immer dieselben Aufgaben. */
function seeded(text: string): () => number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  let s = h >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

const idOf = (d: Def) => `${d.metric}${d.target}`

/** Die 3 Tagesaufgaben. Ohne Hörmöglichkeit (stumm / keine Stimme) gibt es keine Hör-Aufgabe. */
export function dailyQuests(day: string, listenOk: boolean): Quest[] {
  const rng = seeded(day)
  const pick = <T>(arr: T[]) => arr[Math.floor(rng() * arr.length)]
  const pool = [...OTHER]
  const chosen: Def[] = [pick(BASIC)]
  while (chosen.length < 3 && pool.length) chosen.push(pool.splice(Math.floor(rng() * pool.length), 1)[0])
  // Immer dieselbe Auswahl pro Tag; nur eine Hör-Aufgabe wird ersetzt, wenn Hören gerade nicht geht.
  if (!listenOk) {
    const spare = pool.filter((d) => d.metric !== 'listen')
    for (let i = 0; i < chosen.length; i++) if (chosen[i].metric === 'listen') chosen[i] = spare.shift() ?? OTHER[0]
  }
  return chosen.map((d) => ({ ...d, id: idOf(d) }))
}

export function questValue(metric: Metric, s: DayStat | undefined): number {
  if (!s) return 0
  switch (metric) {
    case 'xp':
      return s.xp
    case 'rounds':
      return s.rounds
    case 'correct':
      return s.correct
    case 'listen':
      return s.listen ?? 0
    case 'write':
      return s.write ?? 0
    case 'due':
      return s.due ?? 0
    case 'perfect':
      return s.perfect ?? 0
    case 'combo':
      return s.combo ?? 0
  }
}

export const claimId = (day: string, quest: Quest) => `${day}:${quest.id}`
export const allClaimId = (day: string) => `${day}:all`

export type QuestReward = { rubel: number; chest?: ChestKind }

export const ALL_DAILY_REWARD: QuestReward = { rubel: 10, chest: 'bronze' }
export const WEEKLY_REWARD: QuestReward = { rubel: 40, chest: 'gold' }
export const WEEKLY_TARGET = 5

/** Montag der Woche, in der `day` liegt. */
export function weekStart(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay() // 0 = Sonntag
  return addDays(day, -((dow + 6) % 7))
}

export const weeklyClaimId = (start: string) => `w:${start}`

/** An wie vielen Tagen dieser Woche wurde das Tagesziel erreicht? */
export function weeklyProgress(p: Profile, start: string): number {
  let n = 0
  for (let i = 0; i < 7; i++) if ((p.daily[addDays(start, i)]?.xp ?? 0) >= DAILY_GOAL_XP) n++
  return n
}

/** Wie viele Belohnungen warten darauf, abgeholt zu werden? (für die Markierung am Tab) */
export function pendingClaims(p: Profile, day: string, listenOk: boolean): number {
  const qs = dailyQuests(day, listenOk)
  let n = 0
  let allClaimed = true
  for (const q of qs) {
    const claimed = p.claims.includes(claimId(day, q))
    if (!claimed) allClaimed = false
    if (!claimed && questValue(q.metric, p.daily[day]) >= q.target) n++
  }
  if (allClaimed && !p.claims.includes(allClaimId(day))) n++
  const ws = weekStart(day)
  if (!p.claims.includes(weeklyClaimId(ws)) && weeklyProgress(p, ws) >= WEEKLY_TARGET) n++
  return n + p.chests.length
}
