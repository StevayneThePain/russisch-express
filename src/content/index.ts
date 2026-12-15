import lettersJson from './letters.json'
import wordsJson from './words.json'
import phrasesJson from './phrases.json'
import stationsJson from './stations.json'
import bearJson from './bear-lines.json'
import postcardsJson from './postcards.json'
import shopJson from './shop.json'

export type Letter = {
  id: string
  upper: string
  lower: string
  sound: string
  kind: 'vertraut' | 'falscher-freund' | 'neu' | 'zeichen'
  hint: string
  group: number
  geprueft: boolean
  /** Wörter für die Hör-Übung: Der Buchstabe kommt darin vor. */
  hear?: string[]
  /** Verwechselbare Buchstaben, die in den Hör-Wörtern nicht vorkommen. */
  conf?: string[]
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

export type Phrase = {
  id: string
  ru: string
  tts: string
  say: string
  de: string
  dialog?: string
  speaker?: 'A' | 'B'
  geprueft: boolean
}

export type Grammar = { title: string; text: string; examples: { ru: string; de: string }[] }

export type Lesson = {
  id: string
  title: string
  letters: string[]
  words: string[]
  phrases?: string[]
  bear: string
  grammar?: Grammar
}

export type Boss = { name: string; emoji: string; intro: string; win: string }

export type Station = {
  id: string
  name: string
  ru: string
  theme: string
  available: boolean
  intro?: string
  lessons: Lesson[]
  boss?: Boss
}

export type Postcard = { stationId: string; title: string; scene: string; colors: [string, string]; ru: string; fact: string }

export type ShopKind = 'outfit' | 'theme' | 'wagon'
export type ShopItem = {
  id: string
  kind: ShopKind
  name: string
  desc: string
  price: number
  accent?: string
  accent2?: string
  body?: string
  roof?: string
  emoji?: string
}

export const letters = lettersJson.letters as Letter[]
export const words = wordsJson.words as Word[]
export const phrases = phrasesJson.phrases as Phrase[]
export const stations = stationsJson.stations as Station[]
export const postcards = postcardsJson.postcards as Postcard[]
export const shopItems = shopJson.items as ShopItem[]
export const bearLines = bearJson as unknown as Record<string, string[]>

export const letterById = new Map(letters.map((l) => [l.id, l]))
export const wordById = new Map(words.map((w) => [w.id, w]))
export const phraseById = new Map(phrases.map((p) => [p.id, p]))
export const postcardByStation = new Map(postcards.map((p) => [p.stationId, p]))
export const shopById = new Map(shopItems.map((i) => [i.id, i]))
export const stationById = new Map(stations.map((s) => [s.id, s]))

export const allLessons: (Lesson & { stationId: string })[] = stations.flatMap((s) =>
  s.lessons.map((l) => ({ ...l, stationId: s.id })),
)
export const lessonById = new Map(allLessons.map((l) => [l.id, l]))

/** Betonungszeichen (U+0301) entfernen, z. B. für Vergleiche und Tastatureingaben. */
export const stripStress = (s: string) => s.replace(/\u0301/g, '')

/** Buchstaben eines Textes (kleingeschrieben, ohne Betonungszeichen und Satzzeichen). */
export const lettersOf = (s: string) => [...stripStress(s).toLowerCase()].filter((c) => /[а-яё]/.test(c))

/** Reihenfolge des Alphabets, wie es in der App gelernt wird. */
export const ALPHABET = 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя'
