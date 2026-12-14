import { letterById, letters, lettersOf, stripStress, wordById, words, type Letter, type Word } from '../content'
import { cardKey } from './srs'
import type { ItemKind, Skill } from './types'

export type Rng = () => number

export function shuffle<T>(arr: readonly T[], rng: Rng): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export type Option = { id: string; label: string; sub?: string }

export type ChoiceVariant =
  | 'letter-sound'
  | 'sound-letter'
  | 'word-meaning'
  | 'meaning-word'
  | 'sign'
  | 'listen-word'

export type ChoiceEx = {
  type: 'choice'
  id: string
  variant: ChoiceVariant
  skill: Skill
  kind: ItemKind
  itemId: string
  cardKey: string
  question: string
  main: string
  sub?: string
  /** Text für die Sprachausgabe (Hörübungen und Hör-Button). */
  audio?: string
  sign?: boolean
  options: Option[]
  answerId: string
  feedback: string
}

export type MatchPair = { itemId: string; cardKey: string; left: string; right: string }
export type MatchEx = {
  type: 'match'
  id: string
  skill: 'read'
  question: string
  pairs: MatchPair[]
  seconds: number
}

export type Exercise = ChoiceEx | MatchEx

/** Lateinische Doppelgänger: werden als Falle unter die Antworten gemischt. */
const TRAPS: Record<string, string> = { в: 'b', н: 'h', р: 'p', у: 'y', х: 'x', е: 'e' }

export type Known = { letters: Letter[]; wordsReadable: Word[] }

/** Wörter, die sich allein mit den bekannten Buchstaben lesen lassen. */
export function readableWords(knownLetterIds: Set<string>): Word[] {
  return words.filter((w) => lettersOf(w.ru).every((c) => knownLetterIds.has(c)))
}

export function knownFrom(letterIds: Iterable<string>): Known {
  const ids = new Set(letterIds)
  return {
    letters: letters.filter((l) => ids.has(l.id)),
    wordsReadable: readableWords(ids),
  }
}

let nonce = 0
const nextId = (prefix: string) => `${prefix}#${++nonce}`

const letterLabel = (l: Letter) => `${l.upper} ${l.lower}`
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function pickDistractors<T>(pool: T[], n: number, rng: Rng, key: (t: T) => string, exclude: Set<string>): T[] {
  const out: T[] = []
  const seen = new Set(exclude)
  for (const t of shuffle(pool, rng)) {
    const k = key(t)
    if (seen.has(k)) continue
    seen.add(k)
    out.push(t)
    if (out.length >= n) break
  }
  return out
}

export function letterSound(l: Letter, known: Known, rng: Rng): ChoiceEx {
  const ck = cardKey('read', 'letter', l.id)
  const others = known.letters.filter((x) => x.id !== l.id)
  const dist = pickDistractors(others, 3, rng, (x) => x.sound, new Set([l.sound]))
  const labels = dist.map((x) => x.sound)
  const trap = TRAPS[l.id]
  if (trap && !labels.includes(trap) && trap !== l.sound) {
    if (labels.length >= 3) labels[labels.length - 1] = trap
    else labels.push(trap)
  }
  const options: Option[] = shuffle([l.sound, ...labels], rng).map((s) => ({ id: s, label: s }))
  return {
    type: 'choice',
    id: nextId(ck),
    variant: 'letter-sound',
    skill: 'read',
    kind: 'letter',
    itemId: l.id,
    cardKey: ck,
    question: 'Welcher Laut ist das?',
    main: letterLabel(l),
    options,
    answerId: l.sound,
    feedback: `${letterLabel(l)} = „${l.sound}“. ${cap(l.hint)}`,
  }
}

export function soundLetter(l: Letter, known: Known, rng: Rng): ChoiceEx {
  const ck = cardKey('read', 'letter', l.id)
  const others = known.letters.filter((x) => x.id !== l.id)
  const dist = pickDistractors(others, 3, rng, (x) => x.id, new Set([l.id]))
  const options: Option[] = shuffle([l, ...dist], rng).map((x) => ({ id: x.id, label: letterLabel(x) }))
  return {
    type: 'choice',
    id: nextId(ck),
    variant: 'sound-letter',
    skill: 'read',
    kind: 'letter',
    itemId: l.id,
    cardKey: ck,
    question: 'Welcher Buchstabe klingt so?',
    main: `„${l.sound}“`,
    options,
    answerId: l.id,
    feedback: `„${l.sound}“ schreibt man ${letterLabel(l)}. ${cap(l.hint)}`,
  }
}

const wordFeedback = (w: Word) => `${w.ru} = ${w.de}  ·  [${w.say}]`

/** Wort lesen, deutsche Bedeutung wählen. `showSay`: Lautschrift unter dem Wort zeigen. */
export function wordMeaning(w: Word, known: Known, rng: Rng, showSay: boolean): ChoiceEx {
  const ck = cardKey('read', 'word', w.id)
  const pool = known.wordsReadable.filter((x) => x.id !== w.id)
  const dist = pickDistractors(pool, 3, rng, (x) => x.de, new Set([w.de]))
  const options: Option[] = shuffle([w, ...dist], rng).map((x) => ({ id: x.id, label: x.de }))
  return {
    type: 'choice',
    id: nextId(ck),
    variant: 'word-meaning',
    skill: 'read',
    kind: 'word',
    itemId: w.id,
    cardKey: ck,
    question: 'Was heißt das?',
    main: w.ru,
    sub: showSay ? `[${w.say}]` : undefined,
    audio: w.tts,
    options,
    answerId: w.id,
    feedback: wordFeedback(w),
  }
}

/** Aktives Abrufen: deutsches Wort sehen, das russische wählen. */
export function meaningWord(w: Word, known: Known, rng: Rng): ChoiceEx {
  const ck = cardKey('read', 'word', w.id)
  const pool = known.wordsReadable.filter((x) => x.id !== w.id)
  // Ähnliche Länge zuerst: macht die Auswahl anspruchsvoller.
  const sorted = [...pool].sort(
    (a, b) => Math.abs(stripStress(a.ru).length - stripStress(w.ru).length) - Math.abs(stripStress(b.ru).length - stripStress(w.ru).length),
  )
  const near = shuffle(sorted.slice(0, 6), rng)
  const dist = pickDistractors(near, 3, rng, (x) => x.id, new Set([w.id]))
  const options: Option[] = shuffle([w, ...dist], rng).map((x) => ({ id: x.id, label: x.ru }))
  return {
    type: 'choice',
    id: nextId(ck),
    variant: 'meaning-word',
    skill: 'read',
    kind: 'word',
    itemId: w.id,
    cardKey: ck,
    question: 'Wie heißt das auf Russisch?',
    main: w.de,
    options,
    answerId: w.id,
    feedback: wordFeedback(w),
  }
}

/** Schild in Großbuchstaben entziffern. */
export function sign(w: Word, known: Known, rng: Rng): ChoiceEx {
  const ex = wordMeaning(w, known, rng, false)
  return {
    ...ex,
    variant: 'sign',
    question: 'Was steht auf dem Schild?',
    main: stripStress(w.ru).toUpperCase(),
    sign: true,
    audio: undefined,
  }
}

/** Wort hören, geschriebenes Wort wählen. */
export function listenWord(w: Word, known: Known, rng: Rng): ChoiceEx {
  const ck = cardKey('listen', 'word', w.id)
  const pool = known.wordsReadable.filter((x) => x.id !== w.id)
  const dist = pickDistractors(pool, 3, rng, (x) => x.id, new Set([w.id]))
  const options: Option[] = shuffle([w, ...dist], rng).map((x) => ({ id: x.id, label: x.ru }))
  return {
    type: 'choice',
    id: nextId(ck),
    variant: 'listen-word',
    skill: 'listen',
    kind: 'word',
    itemId: w.id,
    cardKey: ck,
    question: 'Welches Wort hörst du?',
    main: '🔊',
    audio: w.tts,
    options,
    answerId: w.id,
    feedback: wordFeedback(w),
  }
}

export function match(ls: Letter[]): MatchEx {
  const pairs: MatchPair[] = ls.map((l) => ({
    itemId: l.id,
    cardKey: cardKey('read', 'letter', l.id),
    left: letterLabel(l),
    right: l.sound,
  }))
  return {
    type: 'match',
    id: nextId('match'),
    skill: 'read',
    question: 'Ordne zu – gegen die Uhr!',
    pairs,
    seconds: 8 + 4 * pairs.length,
  }
}

/**
 * Baut eine passende Aufgabe für eine Karte. Je öfter die Karte schon
 * richtig war, desto aktiver wird das Abrufen (erst erkennen, dann abrufen).
 */
export function exerciseForCard(
  skill: Skill,
  kind: ItemKind,
  itemId: string,
  reps: number,
  known: Known,
  rng: Rng,
  opts: { preferVariant?: ChoiceVariant } = {},
): Exercise | null {
  if (kind === 'letter') {
    const l = letterById.get(itemId)
    if (!l) return null
    if (skill !== 'read') return null
    const active = opts.preferVariant ? opts.preferVariant === 'sound-letter' : reps >= 2
    // Mit nur zwei bekannten Buchstaben gibt es keine sinnvolle Auswahl für „Laut → Buchstabe".
    if (known.letters.length < 3) return letterSound(l, known, rng)
    return active ? soundLetter(l, known, rng) : letterSound(l, known, rng)
  }
  const w = wordById.get(itemId)
  if (!w) return null
  if (skill === 'listen') return listenWord(w, known, rng)
  const active = opts.preferVariant ? opts.preferVariant === 'meaning-word' : reps >= 2
  if (active && known.wordsReadable.length >= 3) return meaningWord(w, known, rng)
  if (w.schild && reps < 4 && rng() < 0.5) return sign(w, known, rng)
  return wordMeaning(w, known, rng, reps < 3)
}

/** Andere Aufgabenform für dieselbe Karte, z. B. für die Revanche in der laufenden Runde. */
export function retryExercise(ex: ChoiceEx, known: Known, rng: Rng): Exercise | null {
  const flip: Partial<Record<ChoiceVariant, ChoiceVariant>> = {
    'letter-sound': 'sound-letter',
    'sound-letter': 'letter-sound',
    'word-meaning': 'meaning-word',
    sign: 'meaning-word',
    'meaning-word': 'word-meaning',
  }
  const prefer = flip[ex.variant]
  return exerciseForCard(ex.skill, ex.kind, ex.itemId, 0, known, rng, { preferVariant: prefer })
}
