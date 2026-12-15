import { letterById, lessonById, phraseById, stationById, wordById, type Letter, type Phrase, type Word } from '../content'
import { exerciseForCard, knownFrom, match, shuffle, type Exercise, type Known, type Rng } from './exercises'
import { cardKey, isDue } from './srs'
import type { CardRecord, ItemKind, Settings, Skill } from './types'

export type RoundCtx = {
  now: number
  rng: Rng
  /** Schon eingeführte Einträge: "letter:а", "word:мама", "phrase:on-tut". */
  introduced: Set<string>
  cards: Map<string, CardRecord>
  /** Kartenschlüssel mit offener Revanche. */
  revanche: Set<string>
  /** Hörübungen und Diktate erlaubt? (nicht stumm und russische Stimme vorhanden) */
  listenOk: boolean
  writeStyle?: Settings['writeStyle']
}

export type RoundPlan = {
  /** Neue Einträge, die vor der Runde vorgestellt werden. */
  newLetters: Letter[]
  newWords: Word[]
  newPhrases: Phrase[]
  exercises: Exercise[]
  /** Alle Buchstaben, die in dieser Runde als bekannt gelten (für Wiederholungen mitten in der Runde). */
  known: Known
}

const TARGET = 12
const MAX = 18
const BOSS_SIZE = 12

const itemKey = (kind: ItemKind, id: string) => `${kind}:${id}`

function knownLetterIds(introduced: Set<string>, extra: string[]): Set<string> {
  const ids = new Set<string>(extra)
  for (const k of introduced) if (k.startsWith('letter:')) ids.add(k.slice(7))
  return ids
}

function splitKey(key: string): { skill: Skill; kind: ItemKind; itemId: string } {
  const [skill, kind, ...rest] = key.split(':')
  return { skill: skill as Skill, kind: kind as ItemKind, itemId: rest.join(':') }
}

/** Karte → Aufgabe, solange alle Buchstaben des Eintrags bekannt sind. */
function forCard(c: CardRecord | undefined, key: string, known: Known, ctx: RoundCtx, minReps = 0): Exercise | null {
  const { skill, kind, itemId } = splitKey(key)
  if (skill === 'listen' && !ctx.listenOk) return null
  if (kind === 'word') {
    const w = wordById.get(itemId)
    if (!w || !known.wordsReadable.some((x) => x.id === w.id)) return null
  } else if (kind === 'phrase') {
    const p = phraseById.get(itemId)
    if (!p || !known.phrasesReadable.some((x) => x.id === p.id)) return null
  } else if (!known.letters.some((l) => l.id === itemId)) return null
  return exerciseForCard(skill, kind, itemId, Math.max(c?.reps ?? 0, minReps), known, ctx.rng, {
    style: ctx.writeStyle,
    audioOk: ctx.listenOk,
  })
}

/** Fällige Karten und Revanche-Karten, die nicht schon in `skip` stecken. */
function reviewKeys(ctx: RoundCtx, skip: Set<string>): string[] {
  const revanche = [...ctx.revanche].filter((k) => !skip.has(k))
  const due = [...ctx.cards.values()]
    .filter((c) => isDue(c, ctx.now) && !skip.has(c.key) && !ctx.revanche.has(c.key))
    .sort((a, b) => a.due - b.due)
    .map((c) => c.key)
  return [...shuffle(revanche, ctx.rng), ...due]
}

/**
 * Eingeführte Einträge, für die es noch keine Karte gibt, etwa weil Schreiben und Hören
 * erst später dazukamen oder weil eine Runde gekürzt wurde. So geht nichts verloren.
 */
function pendingKeys(ctx: RoundCtx, skip: Set<string>): string[] {
  const skills: Skill[] = ['read', 'write', ...(ctx.listenOk ? (['listen'] as Skill[]) : [])]
  const byKind: Record<Skill, string[]> = { read: [], write: [], listen: [] }
  for (const k of ctx.introduced) {
    const at = k.indexOf(':')
    const kind = k.slice(0, at) as ItemKind
    const id = k.slice(at + 1)
    for (const skill of skills) {
      const key = cardKey(skill, kind, id)
      if (ctx.cards.has(key) || skip.has(key)) continue
      if (skill === 'listen' && kind === 'letter' && !letterById.get(id)?.hear?.length) continue
      byKind[skill].push(key)
    }
  }
  return [...byKind.read, ...byKind.write, ...byKind.listen]
}

/** Lektionsrunde: Neues vorstellen, abfragen (lesen, schreiben, hören), dazu Wiederholungen. */
export function buildLessonRound(lessonId: string, ctx: RoundCtx): RoundPlan {
  const lesson = lessonById.get(lessonId)
  if (!lesson) throw new Error(`Unbekannte Lektion: ${lessonId}`)
  const lessonPhrases = lesson.phrases ?? []

  const newLetters = lesson.letters.filter((id) => !ctx.introduced.has(itemKey('letter', id))).map((id) => letterById.get(id)!)
  const newWords = lesson.words.filter((id) => !ctx.introduced.has(itemKey('word', id))).map((id) => wordById.get(id)!)
  const newPhrases = lessonPhrases.filter((id) => !ctx.introduced.has(itemKey('phrase', id))).map((id) => phraseById.get(id)!)

  const known = knownFrom(knownLetterIds(ctx.introduced, lesson.letters))
  const items: { kind: ItemKind; id: string }[] = [
    ...lesson.letters.map((id) => ({ kind: 'letter' as const, id })),
    ...lesson.words.map((id) => ({ kind: 'word' as const, id })),
    ...lessonPhrases.map((id) => ({ kind: 'phrase' as const, id })),
  ]

  const lessonKeys = new Set<string>()
  const core: Exercise[] = []
  const writeLetters: Exercise[] = []
  const writeOthers: Exercise[] = []
  const listenLetters: Exercise[] = []
  const listenOthers: Exercise[] = []

  const make = (skill: Skill, kind: ItemKind, id: string): Exercise | null => {
    const key = cardKey(skill, kind, id)
    lessonKeys.add(key)
    return forCard(ctx.cards.get(key), key, known, ctx)
  }

  for (const { kind, id } of items) {
    const read = make('read', kind, id)
    if (read) core.push(read)
    const write = make('write', kind, id)
    if (write) (kind === 'letter' ? writeLetters : writeOthers).push(write)
    if (ctx.listenOk) {
      const listen = make('listen', kind, id)
      if (listen) (kind === 'letter' ? listenLetters : listenOthers).push(listen)
    } else {
      lessonKeys.add(cardKey('listen', kind, id))
    }
  }

  const write = [...writeLetters, ...shuffle(writeOthers, ctx.rng)].slice(0, 4)
  const listen = [...shuffle(listenLetters, ctx.rng).slice(0, 1), ...shuffle(listenOthers, ctx.rng)].slice(0, 3)

  let matchEx: Exercise | null = null
  if (known.letters.filter((l) => l.kind !== 'zeichen').length >= 3) {
    const focus = lesson.letters.map((id) => letterById.get(id)!).filter((l) => l.kind !== 'zeichen')
    const rest = shuffle(
      known.letters.filter((l) => !lesson.letters.includes(l.id) && l.kind !== 'zeichen'),
      ctx.rng,
    )
    const pairs = [...focus, ...rest].slice(0, 5)
    if (pairs.length >= 3) matchEx = match(pairs)
  }

  // Wiederholungen: Revanche zuerst, dann Fälliges; ohne die Lektion selbst.
  const reviews: Exercise[] = []
  for (const key of reviewKeys(ctx, lessonKeys)) {
    if (reviews.length >= 4) break
    const ex = forCard(ctx.cards.get(key), key, known, ctx)
    if (ex) reviews.push(ex)
  }

  const out: Exercise[] = [...core]
  const room = () => MAX - out.length
  const reserved = reviews.slice(0, Math.min(2, room()))
  out.push(...reserved)
  out.push(...write.slice(0, Math.max(0, room())))
  out.push(...listen.slice(0, Math.max(0, room())))
  if (matchEx && room() > 0) out.push(matchEx)
  out.push(...reviews.slice(reserved.length, reserved.length + Math.max(0, room())))

  return { newLetters, newWords, newPhrases, exercises: shuffle(out, ctx.rng).slice(0, MAX), known }
}

/** Übungsrunde („Revanche & Wiederholen"): nur schon Gelerntes. */
export function buildPracticeRound(ctx: RoundCtx): RoundPlan {
  const known = knownFrom(knownLetterIds(ctx.introduced, []))
  const exercises: Exercise[] = []
  const used = new Set<string>()

  const add = (key: string, c?: CardRecord): boolean => {
    const ex = forCard(c, key, known, ctx)
    if (!ex) return false
    exercises.push(ex)
    used.add(key)
    return true
  }

  for (const key of reviewKeys(ctx, used)) {
    if (exercises.length >= TARGET) break
    add(key, ctx.cards.get(key))
  }

  // Zu wenig Fälliges? Erst Neues nachholen (Schreiben/Hören), dann die wackeligsten Karten.
  if (exercises.length < 8) {
    let added = 0
    for (const key of pendingKeys(ctx, used)) {
      if (exercises.length >= 8 || added >= 6) break
      if (add(key)) added++
    }
  }
  if (exercises.length < 6) {
    const weakest = [...ctx.cards.values()].filter((c) => !used.has(c.key)).sort((a, b) => a.stability - b.stability)
    for (const c of weakest) {
      if (exercises.length >= 8) break
      add(c.key, c)
    }
  }

  const voiced = known.letters.filter((l) => l.kind !== 'zeichen')
  if (voiced.length >= 3 && exercises.length >= 4) {
    exercises.push(match(shuffle(voiced, ctx.rng).slice(0, 5)))
  }

  return { newLetters: [], newWords: [], newPhrases: [], exercises: shuffle(exercises, ctx.rng).slice(0, MAX), known }
}

/** Alle Einträge einer Station, die schon eingeführt sind. */
function stationItems(stationId: string, ctx: RoundCtx): { kind: ItemKind; id: string }[] {
  const st = stationById.get(stationId)
  if (!st) return []
  const out: { kind: ItemKind; id: string }[] = []
  for (const l of st.lessons) {
    for (const id of l.letters) out.push({ kind: 'letter', id })
    for (const id of l.words) out.push({ kind: 'word', id })
    for (const id of l.phrases ?? []) out.push({ kind: 'phrase', id })
  }
  return out.filter((i) => ctx.introduced.has(itemKey(i.kind, i.id)))
}

/** Boss-Runde: das Schwierigste der Station, gemischt aus Lesen, Schreiben und Hören, immer „aktiv" abgefragt. */
export function buildBossRound(stationId: string, ctx: RoundCtx): RoundPlan {
  const known = knownFrom(knownLetterIds(ctx.introduced, []))
  const items = stationItems(stationId, ctx)
  const weakness = (i: { kind: ItemKind; id: string }) => {
    let s = Infinity
    for (const skill of ['read', 'write', 'listen'] as const) {
      const c = ctx.cards.get(cardKey(skill, i.kind, i.id))
      s = Math.min(s, c ? c.stability : 0)
    }
    return s + ctx.rng() * 0.5
  }
  const hardest = [...items].sort((a, b) => weakness(a) - weakness(b)).slice(0, BOSS_SIZE + 4)
  const cycle: Skill[] = ctx.listenOk ? ['read', 'write', 'listen', 'read', 'write', 'read'] : ['read', 'write', 'read', 'write', 'read', 'read']

  const exercises: Exercise[] = []
  let n = 0
  for (const item of shuffle(hardest, ctx.rng)) {
    if (exercises.length >= BOSS_SIZE) break
    const start = n++
    for (let t = 0; t < cycle.length; t++) {
      const skill = cycle[(start + t) % cycle.length]
      const key = cardKey(skill, item.kind, item.id)
      const ex = forCard(ctx.cards.get(key), key, known, ctx, 2)
      if (ex) {
        exercises.push(ex)
        break
      }
    }
  }
  return { newLetters: [], newWords: [], newPhrases: [], exercises, known }
}

/** Wie viele Karten sind fällig oder in Revanche? Für die Anzeige auf der Startseite. */
export function dueCount(cards: Map<string, CardRecord>, revanche: Set<string>, now: number): number {
  let n = revanche.size
  for (const c of cards.values()) if (isDue(c, now) && !revanche.has(c.key)) n++
  return n
}
