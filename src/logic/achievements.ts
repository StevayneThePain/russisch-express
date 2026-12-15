import { letters, phrases, stations, words } from '../content'
import { lessonTotals } from './journey'
import { isRetiredKey, masteryOf } from './srs'
import type { ChestKind, CardRecord, Profile } from './types'
import { levelFor } from './xp'

export type Metrics = {
  rounds: number
  letters: number
  words: number
  streakBest: number
  bestCombo: number
  perfect: number
  listen: number
  write: number
  bosses: number
  sitzt: number
  level: number
  bought: number
  chestsOpened: number
  lessons: number
}

export function metricsOf(p: Profile, cards: Map<string, CardRecord>): Metrics {
  const days = Object.values(p.daily)
  const sum = (f: (d: (typeof days)[number]) => number) => days.reduce((n, d) => n + f(d), 0)
  let sitzt = 0
  for (const c of cards.values()) if (!isRetiredKey(c.key) && masteryOf(c) === 'sitzt') sitzt++
  return {
    rounds: sum((d) => d.rounds),
    letters: p.introduced.filter((k) => k.startsWith('letter:')).length,
    words: p.introduced.filter((k) => k.startsWith('word:')).length + p.introduced.filter((k) => k.startsWith('phrase:')).length,
    streakBest: p.streak.best,
    bestCombo: days.reduce((m, d) => Math.max(m, d.combo ?? 0), 0),
    perfect: sum((d) => d.perfect ?? 0),
    listen: sum((d) => d.listen ?? 0),
    write: sum((d) => d.write ?? 0),
    bosses: Object.values(p.bosses).filter((b) => b.wins > 0).length,
    sitzt,
    level: levelFor(p.xp).level,
    bought: p.owned.filter((id) => !['o-ushanka', 't-standard', 'w-plazkart'].includes(id)).length,
    chestsOpened: p.chestsOpened,
    lessons: lessonTotals(p).done,
  }
}

export type Achievement = {
  id: string
  icon: string
  title: string
  desc: string
  reward: number
  chest?: ChestKind
  /** Fortschritt als [aktuell, Ziel]; erreicht, wenn aktuell ≥ Ziel. */
  progress: (m: Metrics) => [number, number]
}

const bossCount = stations.filter((s) => s.available && s.boss).length
const lessonCount = stations.filter((s) => s.available).reduce((n, s) => n + s.lessons.length, 0)

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-round', icon: '🚂', title: 'Erste Fahrt', desc: 'Schließe deine erste Runde ab.', reward: 10, progress: (m) => [m.rounds, 1] },
  { id: 'rounds-25', icon: '🛤️', title: 'Vielfahrer', desc: 'Schließe 25 Runden ab.', reward: 30, progress: (m) => [m.rounds, 25] },
  { id: 'letters-10', icon: '🔤', title: 'Zehn Buchstaben', desc: 'Lerne 10 Buchstaben kennen.', reward: 15, progress: (m) => [m.letters, 10] },
  { id: 'letters-20', icon: '🔠', title: 'Zwanzig Buchstaben', desc: 'Lerne 20 Buchstaben kennen.', reward: 25, progress: (m) => [m.letters, 20] },
  { id: 'alphabet', icon: '🎓', title: 'Das ganze Alphabet', desc: `Lerne alle ${letters.length} Buchstaben kennen.`, reward: 60, chest: 'silber', progress: (m) => [m.letters, letters.length] },
  { id: 'words-25', icon: '📖', title: '25 Wörter', desc: 'Lerne 25 Wörter und Sätze.', reward: 15, progress: (m) => [m.words, 25] },
  { id: 'words-75', icon: '📚', title: '75 Wörter', desc: 'Lerne 75 Wörter und Sätze.', reward: 30, progress: (m) => [m.words, 75] },
  { id: 'words-150', icon: '🏛️', title: '150 Wörter', desc: `Lerne 150 Wörter und Sätze (es gibt ${words.length + phrases.length}).`, reward: 60, chest: 'bronze', progress: (m) => [m.words, 150] },
  { id: 'words-300', icon: '📜', title: '300 Wörter', desc: 'Lerne 300 Wörter und Sätze.', reward: 80, progress: (m) => [m.words, 300] },
  { id: 'words-600', icon: '🗝️', title: '600 Wörter', desc: 'Lerne 600 Wörter und Sätze.', reward: 120, chest: 'bronze', progress: (m) => [m.words, 600] },
  { id: 'words-1000', icon: '🌟', title: 'Tausend Wörter', desc: 'Lerne 1000 Wörter und Sätze.', reward: 200, chest: 'silber', progress: (m) => [m.words, 1000] },
  { id: 'words-1500', icon: '👑', title: 'Wörter-Zar', desc: 'Lerne 1500 Wörter und Sätze.', reward: 300, chest: 'gold', progress: (m) => [m.words, 1500] },
  { id: 'lessons-25', icon: '🧭', title: '25 Lektionen', desc: 'Schließe 25 Lektionen ab.', reward: 40, progress: (m) => [m.lessons, 25] },
  { id: 'lessons-100', icon: '🗺️', title: '100 Lektionen', desc: 'Schließe 100 Lektionen ab.', reward: 120, chest: 'silber', progress: (m) => [m.lessons, 100] },
  { id: 'lessons-all', icon: '🏁', title: 'Alle Lektionen', desc: `Schließe alle ${lessonCount} Lektionen ab.`, reward: 300, chest: 'gold', progress: (m) => [m.lessons, lessonCount] },
  { id: 'streak-3', icon: '🔥', title: 'Drei Tage am Stück', desc: 'Erreiche einen 3-Tage-Streak.', reward: 10, progress: (m) => [m.streakBest, 3] },
  { id: 'streak-7', icon: '🔥', title: 'Eine ganze Woche', desc: 'Erreiche einen 7-Tage-Streak.', reward: 25, chest: 'bronze', progress: (m) => [m.streakBest, 7] },
  { id: 'rounds-100', icon: '🚃', title: 'Hundert Fahrten', desc: 'Schließe 100 Runden ab.', reward: 60, progress: (m) => [m.rounds, 100] },
  { id: 'rounds-300', icon: '🚄', title: 'Dauerläufer', desc: 'Schließe 300 Runden ab.', reward: 150, chest: 'silber', progress: (m) => [m.rounds, 300] },
  { id: 'streak-30', icon: '🌋', title: 'Ein ganzer Monat', desc: 'Erreiche einen 30-Tage-Streak.', reward: 100, chest: 'gold', progress: (m) => [m.streakBest, 30] },
  { id: 'perfect-1', icon: '💎', title: 'Makellos', desc: 'Spiele eine Runde ohne einen einzigen Fehler.', reward: 15, progress: (m) => [m.perfect, 1] },
  { id: 'combo-10', icon: '⚡', title: 'Funkenflug', desc: 'Erreiche eine 10er-Combo.', reward: 15, progress: (m) => [m.bestCombo, 10] },
  { id: 'write-50', icon: '✍️', title: 'Schönschreiber', desc: 'Schreibe 50 Mal richtig.', reward: 20, progress: (m) => [m.write, 50] },
  { id: 'write-250', icon: '🖋️', title: 'Meisterschreiber', desc: 'Schreibe 250 Mal richtig.', reward: 60, progress: (m) => [m.write, 250] },
  { id: 'listen-250', icon: '🎧', title: 'Ohren wie ein Luchs', desc: 'Löse 250 Hörübungen richtig.', reward: 60, progress: (m) => [m.listen, 250] },
  { id: 'listen-50', icon: '👂', title: 'Gute Ohren', desc: 'Löse 50 Hörübungen richtig.', reward: 20, progress: (m) => [m.listen, 50] },
  { id: 'boss-1', icon: '🥊', title: 'Erster Boss', desc: 'Besiege deinen ersten Boss.', reward: 30, progress: (m) => [m.bosses, 1] },
  { id: 'boss-all', icon: '🏆', title: 'Alle Bosse', desc: `Besiege alle ${bossCount} Bosse.`, reward: 100, chest: 'gold', progress: (m) => [m.bosses, bossCount] },
  { id: 'level-5', icon: '⬆️', title: 'Level 5', desc: 'Erreiche Level 5.', reward: 20, progress: (m) => [m.level, 5] },
  { id: 'level-10', icon: '🚀', title: 'Level 10', desc: 'Erreiche Level 10.', reward: 40, progress: (m) => [m.level, 10] },
  { id: 'sitzt-100', icon: '🧠', title: 'Gedächtnis wie ein Elefant', desc: '100 Karten sitzen fest im Gedächtnis.', reward: 60, progress: (m) => [m.sitzt, 100] },
  { id: 'sitzt-500', icon: '🐘', title: 'Unvergesslich', desc: '500 Karten sitzen fest im Gedächtnis.', reward: 200, chest: 'gold', progress: (m) => [m.sitzt, 500] },
  { id: 'level-20', icon: '🌠', title: 'Level 20', desc: 'Erreiche Level 20.', reward: 80, progress: (m) => [m.level, 20] },
  { id: 'level-30', icon: '👑', title: 'Level 30', desc: 'Erreiche Level 30.', reward: 150, chest: 'silber', progress: (m) => [m.level, 30] },
  { id: 'sitzt-20', icon: '✅', title: 'Das sitzt!', desc: '20 Karten sitzen fest im Gedächtnis.', reward: 25, progress: (m) => [m.sitzt, 20] },
  { id: 'shop-1', icon: '🛍️', title: 'Shopping-Bär', desc: 'Besorge dir etwas aus dem Laden oder aus einer Truhe.', reward: 10, progress: (m) => [m.bought, 1] },
  { id: 'chests-5', icon: '🎁', title: 'Schatzsucher', desc: 'Öffne 5 Truhen.', reward: 20, progress: (m) => [m.chestsOpened, 5] },
]

export const achievementById = new Map(ACHIEVEMENTS.map((a) => [a.id, a]))

/** Welche Erfolge sind jetzt neu erreicht? Vergibt Belohnungen und merkt sich die Erfolge. */
export function awardAchievements(p: Profile, cards: Map<string, CardRecord>): { profile: Profile; earned: Achievement[] } {
  const m = metricsOf(p, cards)
  const have = new Set(p.achievements)
  const earned = ACHIEVEMENTS.filter((a) => !have.has(a.id) && a.progress(m)[0] >= a.progress(m)[1])
  if (!earned.length) return { profile: p, earned }
  let profile: Profile = { ...p, achievements: [...p.achievements, ...earned.map((a) => a.id)] }
  for (const a of earned) {
    profile = { ...profile, rubel: profile.rubel + a.reward, chests: a.chest ? [...profile.chests, a.chest] : profile.chests }
  }
  return { profile, earned }
}
