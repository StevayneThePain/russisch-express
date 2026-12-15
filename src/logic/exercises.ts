import {
  letterById,
  letters,
  lettersOf,
  phraseById,
  phrases,
  stripStress,
  wordById,
  words,
  type Letter,
  type Phrase,
  type Word,
} from '../content'
import { cardKey } from './srs'
import type { ItemKind, Settings, Skill } from './types'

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
  | 'letter-role'
  | 'word-meaning'
  | 'meaning-word'
  | 'sign'
  | 'listen-word'
  | 'listen-letter'
  | 'phrase-meaning'
  | 'meaning-phrase'
  | 'listen-phrase'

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

/** Buchstaben nachspuren (mit Vorlage) oder aus dem Gedächtnis schreiben. */
export type TraceEx = {
  type: 'trace'
  id: string
  skill: 'write'
  kind: 'letter'
  itemId: string
  cardKey: string
  question: string
  /** Der zu schreibende Buchstabe (groß oder klein). */
  glyph: string
  style: 'print' | 'cursive'
  assist: 'guide' | 'memory'
  sound: string
  feedback: string
}

export type Tile = { id: string; label: string }

/** Wort aus Buchstaben-Kacheln oder Satz aus Wort-Kacheln bauen. */
export type BuildEx = {
  type: 'build'
  id: string
  skill: 'write'
  kind: 'word' | 'phrase'
  itemId: string
  cardKey: string
  question: string
  prompt: string
  promptSub?: string
  audio?: string
  tiles: Tile[]
  /** Die richtige Reihenfolge, als Kachel-Beschriftungen. */
  target: string[]
  joiner: '' | ' '
  feedback: string
}

/** Wort mit der eingebauten Tastatur tippen (Übersetzung oder Diktat). */
export type TypeEx = {
  type: 'type'
  id: string
  skill: 'write'
  kind: 'word' | 'phrase'
  itemId: string
  cardKey: string
  question: string
  prompt: string
  promptKind: 'meaning' | 'audio'
  audio?: string
  /** Richtige Eingabe: kleingeschrieben, ohne Betonungszeichen. */
  answer: string
  keys: string[]
  feedback: string
}

export type Exercise = ChoiceEx | MatchEx | TraceEx | BuildEx | TypeEx

/** Lateinische Doppelgänger: werden als Falle unter die Antworten gemischt. */
const TRAPS: Record<string, string> = { в: 'b', н: 'h', р: 'p', у: 'y', х: 'x', е: 'e' }

export type Known = { letters: Letter[]; wordsReadable: Word[]; phrasesReadable: Phrase[] }

/** Wörter, die sich allein mit den bekannten Buchstaben lesen lassen. */
export function readableWords(knownLetterIds: Set<string>): Word[] {
  return words.filter((w) => lettersOf(w.ru).every((c) => knownLetterIds.has(c)))
}

export function readablePhrases(knownLetterIds: Set<string>): Phrase[] {
  return phrases.filter((p) => lettersOf(p.ru).every((c) => knownLetterIds.has(c)))
}

export function knownFrom(letterIds: Iterable<string>): Known {
  const ids = new Set(letterIds)
  return {
    letters: letters.filter((l) => ids.has(l.id)),
    wordsReadable: readableWords(ids),
    phrasesReadable: readablePhrases(ids),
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

/* ───────────────────────── Lesen: Buchstaben ───────────────────────── */

export function letterSound(l: Letter, known: Known, rng: Rng): ChoiceEx {
  const ck = cardKey('read', 'letter', l.id)
  const others = known.letters.filter((x) => x.id !== l.id && x.kind !== 'zeichen')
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
  const others = known.letters.filter((x) => x.id !== l.id && x.kind !== 'zeichen')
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

/** Zeichen ohne Laut (Ь, Ъ): Was machen sie? */
export function letterRole(l: Letter, known: Known, rng: Rng): ChoiceEx {
  const ck = cardKey('read', 'letter', l.id)
  const roles = letters.filter((x) => x.kind === 'zeichen')
  const voiced = known.letters.filter((x) => x.kind !== 'zeichen')
  const fillers = shuffle(voiced, rng)
    .slice(0, 2)
    .map((x) => `klingt wie „${x.sound}“`)
  const labels = [...new Set([...roles.map((x) => x.sound), ...fillers])]
  const options: Option[] = shuffle(labels, rng).map((s) => ({ id: s, label: s }))
  return {
    type: 'choice',
    id: nextId(ck),
    variant: 'letter-role',
    skill: 'read',
    kind: 'letter',
    itemId: l.id,
    cardKey: ck,
    question: 'Was macht dieses Zeichen?',
    main: letterLabel(l),
    options,
    answerId: l.sound,
    feedback: `${letterLabel(l)}: ${cap(l.hint)}`,
  }
}

/** Hör-Übung zu einem Buchstaben: Welcher dieser Buchstaben steckt im gehörten Wort? */
export function listenLetter(l: Letter, known: Known, rng: Rng): ChoiceEx | null {
  if (!l.hear?.length) return null
  const word = l.hear[Math.floor(rng() * l.hear.length)]
  const present = new Set(lettersOf(word))
  const conf = (l.conf ?? [])
    .map((id) => known.letters.find((k) => k.id === id))
    .filter((x): x is Letter => !!x && !present.has(x.id))
  const dist: Letter[] = [...conf]
  const pool = known.letters.filter((x) => x.id !== l.id && x.kind !== 'zeichen' && !present.has(x.id) && !dist.includes(x))
  for (const x of shuffle(pool, rng)) {
    if (dist.length >= 3) break
    dist.push(x)
  }
  const chosen = dist.slice(0, 3)
  if (chosen.length < 1) return null
  const ck = cardKey('listen', 'letter', l.id)
  const options: Option[] = shuffle([l, ...chosen], rng).map((x) => ({ id: x.id, label: letterLabel(x) }))
  return {
    type: 'choice',
    id: nextId(ck),
    variant: 'listen-letter',
    skill: 'listen',
    kind: 'letter',
    itemId: l.id,
    cardKey: ck,
    question: 'Welchen dieser Buchstaben hörst du im Wort?',
    main: '🔊',
    audio: word,
    options,
    answerId: l.id,
    feedback: `Im Wort „${word}“ steckt ${letterLabel(l)} = „${l.sound}“.`,
  }
}

/* ───────────────────────── Lesen und Hören: Wörter ───────────────────────── */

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

/* ───────────────────────── Lesen und Hören: Sätze ───────────────────────── */

const phraseFeedback = (p: Phrase) => `${p.ru}  =  ${p.de}  ·  [${p.say}]`

export function phraseMeaning(p: Phrase, known: Known, rng: Rng, showSay: boolean): ChoiceEx | null {
  const pool = known.phrasesReadable.filter((x) => x.id !== p.id)
  const dist = pickDistractors(pool, 3, rng, (x) => x.de, new Set([p.de]))
  if (dist.length < 1) return null
  const ck = cardKey('read', 'phrase', p.id)
  const options: Option[] = shuffle([p, ...dist], rng).map((x) => ({ id: x.id, label: x.de }))
  return {
    type: 'choice',
    id: nextId(ck),
    variant: 'phrase-meaning',
    skill: 'read',
    kind: 'phrase',
    itemId: p.id,
    cardKey: ck,
    question: 'Was heißt das?',
    main: p.ru,
    sub: showSay ? `[${p.say}]` : undefined,
    audio: p.tts,
    options,
    answerId: p.id,
    feedback: phraseFeedback(p),
  }
}

export function meaningPhrase(p: Phrase, known: Known, rng: Rng): ChoiceEx | null {
  const pool = known.phrasesReadable.filter((x) => x.id !== p.id)
  const dist = pickDistractors(pool, 3, rng, (x) => x.id, new Set([p.id]))
  if (dist.length < 1) return null
  const ck = cardKey('read', 'phrase', p.id)
  const options: Option[] = shuffle([p, ...dist], rng).map((x) => ({ id: x.id, label: x.ru }))
  return {
    type: 'choice',
    id: nextId(ck),
    variant: 'meaning-phrase',
    skill: 'read',
    kind: 'phrase',
    itemId: p.id,
    cardKey: ck,
    question: 'Wie sagt man das auf Russisch?',
    main: p.de,
    options,
    answerId: p.id,
    feedback: phraseFeedback(p),
  }
}

export function listenPhrase(p: Phrase, known: Known, rng: Rng): ChoiceEx | null {
  const pool = known.phrasesReadable.filter((x) => x.id !== p.id)
  const dist = pickDistractors(pool, 3, rng, (x) => x.de, new Set([p.de]))
  if (dist.length < 1) return null
  const ck = cardKey('listen', 'phrase', p.id)
  const options: Option[] = shuffle([p, ...dist], rng).map((x) => ({ id: x.id, label: x.de }))
  return {
    type: 'choice',
    id: nextId(ck),
    variant: 'listen-phrase',
    skill: 'listen',
    kind: 'phrase',
    itemId: p.id,
    cardKey: ck,
    question: 'Was bedeutet das, was du hörst?',
    main: '🔊',
    audio: p.tts,
    options,
    answerId: p.id,
    feedback: phraseFeedback(p),
  }
}

/* ───────────────────────── Zuordnen ───────────────────────── */

export function match(ls: Letter[]): MatchEx {
  const voiced = ls.filter((l) => l.kind !== 'zeichen')
  const pairs: MatchPair[] = voiced.map((l) => ({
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

/* ───────────────────────── Schreiben ───────────────────────── */

/** Schriftart und Hilfe fürs Nachspuren: erst mit Vorlage, später aus dem Gedächtnis. */
export function traceMode(writeStyle: Settings['writeStyle'], reps: number): { style: 'print' | 'cursive'; assist: 'guide' | 'memory' } {
  const style = writeStyle === 'druck' ? 'print' : writeStyle === 'schreib' ? 'cursive' : reps % 2 === 0 ? 'print' : 'cursive'
  return { style, assist: reps < 2 ? 'guide' : 'memory' }
}

export function trace(l: Letter, mode: { style: 'print' | 'cursive'; assist: 'guide' | 'memory' }, rng: Rng): TraceEx {
  const ck = cardKey('write', 'letter', l.id)
  const upper = rng() < 0.35
  const glyph = upper ? l.upper : l.lower
  const styleName = mode.style === 'print' ? 'Druckschrift' : 'Schreibschrift'
  const caseName = upper ? 'Großbuchstabe' : 'Kleinbuchstabe'
  return {
    type: 'trace',
    id: nextId(ck),
    skill: 'write',
    kind: 'letter',
    itemId: l.id,
    cardKey: ck,
    question: mode.assist === 'guide' ? `Fahre nach · ${styleName}, ${caseName}` : `Schreibe aus dem Kopf · ${styleName}, ${caseName}`,
    glyph,
    style: mode.style,
    assist: mode.assist,
    sound: l.sound,
    feedback: `${letterLabel(l)} = „${l.sound}“`,
  }
}

const tokensOf = (p: Phrase) => p.ru.split(/\s+/).filter(Boolean)

/** Ein Wort (oder ein Ein-Wort-Satz) als Buchstabenfolge. */
const asLetterWord = (item: Word | Phrase) => lettersOf(item.ru).join('')

/** Alle Buchstaben-Kacheln: die richtigen plus ein paar Ablenker. */
function letterTiles(answer: string, known: Known, rng: Rng, extra: number): Tile[] {
  const have = new Set(answer)
  const pool = known.letters.filter((l) => l.kind !== 'zeichen' && !have.has(l.id)).map((l) => l.id)
  const dist = shuffle(pool, rng).slice(0, extra)
  return shuffle([...answer, ...dist], rng).map((label, i) => ({ id: `t${i}`, label }))
}

export function buildWord(item: Word | Phrase, kind: 'word' | 'phrase', known: Known, rng: Rng): BuildEx {
  const answer = asLetterWord(item)
  const ck = cardKey('write', kind, item.id)
  return {
    type: 'build',
    id: nextId(ck),
    skill: 'write',
    kind,
    itemId: item.id,
    cardKey: ck,
    question: 'Baue das Wort aus den Buchstaben',
    prompt: item.de,
    audio: item.tts,
    tiles: letterTiles(answer, known, rng, answer.length <= 3 ? 2 : 3),
    target: [...answer],
    joiner: '',
    feedback: kind === 'word' ? wordFeedback(item as Word) : phraseFeedback(item as Phrase),
  }
}

export function buildPhrase(p: Phrase, known: Known, rng: Rng, extra: number): BuildEx {
  const tokens = tokensOf(p)
  const have = new Set(tokens.map((t) => stripStress(t).toLowerCase()))
  const pool = known.phrasesReadable
    .filter((x) => x.id !== p.id)
    .flatMap(tokensOf)
    .filter((t) => !have.has(stripStress(t).toLowerCase()))
  const dist = [...new Set(shuffle(pool, rng))].slice(0, extra)
  const ck = cardKey('write', 'phrase', p.id)
  return {
    type: 'build',
    id: nextId(ck),
    skill: 'write',
    kind: 'phrase',
    itemId: p.id,
    cardKey: ck,
    question: 'Bringe die Wörter in die richtige Reihenfolge',
    prompt: p.de,
    audio: p.tts,
    tiles: shuffle([...tokens, ...dist], rng).map((label, i) => ({ id: `t${i}`, label })),
    target: tokens,
    joiner: ' ',
    feedback: phraseFeedback(p),
  }
}

export function typeWord(item: Word | Phrase, kind: 'word' | 'phrase', known: Known, mode: 'meaning' | 'audio'): TypeEx {
  const ck = cardKey('write', kind, item.id)
  return {
    type: 'type',
    id: nextId(ck),
    skill: 'write',
    kind,
    itemId: item.id,
    cardKey: ck,
    question: mode === 'audio' ? 'Diktat: Schreibe, was du hörst' : 'Schreibe das Wort auf Russisch',
    prompt: mode === 'audio' ? '🔊' : item.de,
    promptKind: mode,
    audio: item.tts,
    answer: asLetterWord(item),
    keys: known.letters.map((l) => l.id),
    feedback: kind === 'word' ? wordFeedback(item as Word) : phraseFeedback(item as Phrase),
  }
}

/* ───────────────────────── Aufgabe für eine Karte ───────────────────────── */

export type ExOpts = {
  preferVariant?: ChoiceVariant | 'build'
  style?: Settings['writeStyle']
  /** Sprachausgabe verfügbar? Nur dann gibt es Diktate. */
  audioOk?: boolean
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
  opts: ExOpts = {},
): Exercise | null {
  if (kind === 'letter') {
    const l = letterById.get(itemId)
    if (!l) return null
    if (skill === 'listen') return listenLetter(l, known, rng)
    if (skill === 'write') return trace(l, traceMode(opts.style ?? 'beide', reps), rng)
    if (l.kind === 'zeichen') return letterRole(l, known, rng)
    const active = opts.preferVariant ? opts.preferVariant === 'sound-letter' : reps >= 2
    // Mit nur zwei bekannten Buchstaben gibt es keine sinnvolle Auswahl für „Laut → Buchstabe".
    if (known.letters.filter((x) => x.kind !== 'zeichen').length < 3) return letterSound(l, known, rng)
    return active ? soundLetter(l, known, rng) : letterSound(l, known, rng)
  }

  if (kind === 'word') {
    const w = wordById.get(itemId)
    if (!w) return null
    if (skill === 'listen') return listenWord(w, known, rng)
    if (skill === 'write') {
      if (opts.preferVariant === 'build' || reps < 2) return buildWord(w, 'word', known, rng)
      return typeWord(w, 'word', known, opts.audioOk && reps >= 4 && rng() < 0.6 ? 'audio' : 'meaning')
    }
    const active = opts.preferVariant ? opts.preferVariant === 'meaning-word' : reps >= 2
    if (active && known.wordsReadable.length >= 3) return meaningWord(w, known, rng)
    if (w.schild && reps < 4 && rng() < 0.5) return sign(w, known, rng)
    return wordMeaning(w, known, rng, reps < 3)
  }

  const p = phraseById.get(itemId)
  if (!p) return null
  if (skill === 'listen') return listenPhrase(p, known, rng)
  if (skill === 'write') {
    if (tokensOf(p).length === 1) {
      if (opts.preferVariant === 'build' || reps < 2) return buildWord(p, 'phrase', known, rng)
      return typeWord(p, 'phrase', known, 'meaning')
    }
    return buildPhrase(p, known, rng, reps < 3 ? 2 : 3)
  }
  const active = opts.preferVariant ? opts.preferVariant === 'meaning-phrase' : reps >= 2
  if (active) {
    const ex = meaningPhrase(p, known, rng)
    if (ex) return ex
  }
  return phraseMeaning(p, known, rng, reps < 3)
}

/** Andere Aufgabenform für dieselbe Karte, z. B. für die Revanche in der laufenden Runde. */
export function retryExercise(ex: Exercise, known: Known, rng: Rng, opts: ExOpts = {}): Exercise | null {
  switch (ex.type) {
    case 'match':
      return null
    case 'trace': {
      const l = letterById.get(ex.itemId)
      return l ? trace(l, { style: ex.style === 'print' ? 'cursive' : 'print', assist: 'guide' }, rng) : null
    }
    case 'type':
    case 'build':
      return exerciseForCard('write', ex.kind, ex.itemId, 0, known, rng, { ...opts, preferVariant: 'build' })
    case 'choice': {
      const flip: Partial<Record<ChoiceVariant, ChoiceVariant>> = {
        'letter-sound': 'sound-letter',
        'sound-letter': 'letter-sound',
        'word-meaning': 'meaning-word',
        sign: 'meaning-word',
        'meaning-word': 'word-meaning',
        'phrase-meaning': 'meaning-phrase',
        'meaning-phrase': 'phrase-meaning',
      }
      return exerciseForCard(ex.skill, ex.kind, ex.itemId, 0, known, rng, { ...opts, preferVariant: flip[ex.variant] })
    }
  }
}
