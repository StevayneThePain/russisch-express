import lettersJson from './letters.json'
import wordsJson from './words.json'
import stationsJson from './stations.json'
import bearJson from './bear-lines.json'

export type Letter = {
  id: string
  upper: string
  lower: string
  sound: string
  kind: 'vertraut' | 'falscher-freund' | 'neu'
  hint: string
  group: number
  geprueft: boolean
}

export type Word = {
  id: string
  ru: string // mit Betonungszeichen
  tts: string
  say: string
  de: string
  schild?: boolean
  geprueft: boolean
}

export type Lesson = { id: string; title: string; letters: string[]; words: string[]; bear: string }
export type Station = {
  id: string
  name: string
  ru: string
  theme: string
  available: boolean
  intro?: string
  lessons: Lesson[]
}

export const letters = lettersJson.letters as Letter[]
export const words = wordsJson.words as Word[]
export const stations = stationsJson.stations as Station[]
export const bearLines = bearJson as unknown as Record<string, string[]>

export const letterById = new Map(letters.map((l) => [l.id, l]))
export const wordById = new Map(words.map((w) => [w.id, w]))

export const allLessons: (Lesson & { stationId: string })[] = stations.flatMap((s) =>
  s.lessons.map((l) => ({ ...l, stationId: s.id })),
)
export const lessonById = new Map(allLessons.map((l) => [l.id, l]))

/** Betonungszeichen (U+0301) entfernen, z. B. für Vergleiche und Tastatureingaben. */
export const stripStress = (s: string) => s.replace(/́/g, '')

/** Buchstaben eines Wortes (kleingeschrieben, ohne Betonungszeichen). */
export const lettersOf = (s: string) => [...stripStress(s).toLowerCase()].filter((c) => /[а-яё]/.test(c))
