import { Rating } from 'ts-fsrs'
import { describe, expect, it } from 'vitest'
import { allLessons, letterById, lettersOf, stationById, stripStress } from '../src/content'
import type { BuildEx, ChoiceEx, Exercise, TraceEx, TypeEx } from '../src/logic/exercises'
import { applyIntroduced, newProfile } from '../src/logic/progress'
import { buildBossRound, buildLessonRound, buildPracticeRound, type RoundCtx, type RoundPlan } from '../src/logic/session'
import { cardKey, newCardRecord, reviewCard } from '../src/logic/srs'
import type { CardRecord } from '../src/logic/types'

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}
const now = Date.UTC(2026, 2, 1, 12)

/** Gültigkeit einer einzelnen Aufgabe: lösbar, eindeutig, nur mit bekannten Buchstaben. */
function checkExercise(ex: Exercise, known: Set<string>, where: string) {
  const unknown = (s: string) => lettersOf(s).filter((c) => !known.has(c))
  switch (ex.type) {
    case 'choice': {
      const e = ex as ChoiceEx
      expect(e.options.some((o) => o.id === e.answerId), `${where}: ${e.variant} ohne richtige Antwort`).toBe(true)
      expect(new Set(e.options.map((o) => o.id)).size, `${where}: ${e.variant} doppelte IDs`).toBe(e.options.length)
      expect(new Set(e.options.map((o) => o.label)).size, `${where}: ${e.variant} doppelte Antworten`).toBe(e.options.length)
      expect(e.options.length, where).toBeGreaterThanOrEqual(2)
      if (e.kind !== 'letter') expect(unknown(e.main), `${where}: ${e.variant} „${e.main}“`).toEqual([])
      if (['meaning-word', 'listen-word', 'meaning-phrase', 'listen-phrase'].includes(e.variant))
        for (const o of e.options) expect(unknown(o.label), `${where}: ${e.variant} Option ${o.label}`).toEqual([])
      return
    }
    case 'trace': {
      const e = ex as TraceEx
      expect(known.has(e.glyph.toLowerCase()), `${where}: Spur-Buchstabe ${e.glyph} unbekannt`).toBe(true)
      expect(letterById.has(e.itemId)).toBe(true)
      return
    }
    case 'build': {
      const e = ex as BuildEx
      const tiles = e.tiles.map((t) => t.label).sort()
      const target = [...e.target].sort()
      // jede Ziel-Kachel ist vorhanden (Ablenker dürfen zusätzlich da sein)
      const pool = [...tiles]
      for (const t of target) {
        const i = pool.indexOf(t)
        expect(i, `${where}: Kachel „${t}“ fehlt für ${e.prompt}`).toBeGreaterThanOrEqual(0)
        pool.splice(i, 1)
      }
      expect(new Set(e.tiles.map((t) => t.id)).size, `${where}: Kachel-IDs doppelt`).toBe(e.tiles.length)
      for (const t of e.tiles) expect(unknown(t.label), `${where}: Kachel ${t.label}`).toEqual([])
      return
    }
    case 'type': {
      const e = ex as TypeEx
      expect(e.answer, where).toBe(stripStress(e.answer).toLowerCase())
      for (const c of [...e.answer].filter((c) => /[а-яё]/.test(c))) expect(e.keys, `${where}: Taste ${c} fehlt für ${e.answer}`).toContain(c)
      return
    }
    case 'match':
      expect(ex.pairs.length).toBeGreaterThanOrEqual(3)
      for (const p of ex.pairs) expect(known.has(p.itemId), `${where}: Zuordnung ${p.itemId}`).toBe(true)
  }
}

function checkPlan(plan: RoundPlan, known: Set<string>, where: string, max = 18) {
  expect(plan.exercises.length, where).toBeLessThanOrEqual(max)
  for (const ex of plan.exercises) checkExercise(ex, known, where)
  const ids = plan.exercises.map((e) => e.id)
  expect(new Set(ids).size, `${where}: doppelte Aufgaben-IDs`).toBe(ids.length)
}

/** Spielt den ganzen Lehrplan durch: jede Lektion, jede Runde richtig beantwortet. */
function playThrough(listenOk: boolean, seed: number) {
  const introduced = new Set<string>()
  const cards = new Map<string, CardRecord>()
  let t = now
  let profile = newProfile(now)
  const knownLetters = new Set<string>()
  for (const lesson of allLessons) {
    const ctx: RoundCtx = { now: t, rng: seeded(seed), introduced, cards, revanche: new Set(), listenOk, writeStyle: 'beide' }
    lesson.letters.forEach((c) => knownLetters.add(c))
    const plan = buildLessonRound(lesson.id, ctx)
    checkPlan(plan, knownLetters, `${lesson.id}/${seed}`)
    expect(plan.exercises.length, `${lesson.id}: zu wenig Aufgaben`).toBeGreaterThanOrEqual(4)
    // einführen und beantworten
    const keys = [
      ...plan.newLetters.map((l) => `letter:${l.id}`),
      ...plan.newWords.map((w) => `word:${w.id}`),
      ...plan.newPhrases.map((p) => `phrase:${p.id}`),
    ]
    profile = applyIntroduced(profile, keys)
    keys.forEach((k) => introduced.add(k))
    for (const ex of plan.exercises) {
      const list = ex.type === 'match' ? ex.pairs.map((p) => p.cardKey) : [ex.cardKey]
      for (const key of list) {
        const [skill, kind, ...rest] = key.split(':')
        const id = rest.join(':')
        const old = cards.get(key) ?? newCardRecord(skill as never, kind as never, id, t)
        cards.set(key, reviewCard(old, Rating.Good, t))
      }
    }
    t += 86_400_000
  }
  return { introduced, cards, knownLetters, t }
}

describe('Lehrplan komplett durchgespielt', () => {
  for (const listenOk of [true, false]) {
    for (const seed of [1, 7, 99]) {
      it(`alle Lektionen liefern gültige Aufgaben (Hören ${listenOk ? 'an' : 'aus'}, Seed ${seed})`, () => {
        const { cards } = playThrough(listenOk, seed)
        // Es gibt Lese- und Schreibkarten, bei aktivem Hören auch Hörkarten
        const skills = new Set([...cards.values()].map((c) => c.skill))
        expect(skills.has('read')).toBe(true)
        expect(skills.has('write')).toBe(true)
        expect(skills.has('listen')).toBe(listenOk)
      })
    }
  }

  it('Stumm: nirgends Hörübungen oder Diktate', () => {
    const introduced = new Set<string>()
    const cards = new Map<string, CardRecord>()
    for (const lesson of allLessons.slice(0, 12)) {
      const plan = buildLessonRound(lesson.id, { now, rng: seeded(3), introduced, cards, revanche: new Set(), listenOk: false })
      for (const ex of plan.exercises) {
        if (ex.type === 'choice') expect(ex.skill).not.toBe('listen')
        if (ex.type === 'type') expect(ex.promptKind).toBe('meaning')
      }
      for (const l of plan.newLetters) introduced.add(`letter:${l.id}`)
      for (const w of plan.newWords) introduced.add(`word:${w.id}`)
    }
  })

  it('erste Lektion enthält Nachspuren und Wortbauen', () => {
    const plan = buildLessonRound('m1', { now, rng: seeded(5), introduced: new Set(), cards: new Map(), revanche: new Set(), listenOk: true })
    expect(plan.exercises.some((e) => e.type === 'trace')).toBe(true)
    expect(plan.exercises.some((e) => e.type === 'build')).toBe(true)
    expect(plan.exercises.some((e) => e.type === 'choice' && e.skill === 'listen')).toBe(true)
  })

  it('Spur-Übung wechselt mit dem Lernstand von Vorlage zu Gedächtnis', () => {
    const mk = (reps: number) => {
      const cards = new Map<string, CardRecord>()
      let c = newCardRecord('write', 'letter', 'а', now)
      for (let i = 0; i < reps; i++) c = reviewCard(c, Rating.Good, now + i)
      cards.set(c.key, c)
      const introduced = new Set(['letter:а', 'letter:м', 'letter:к'])
      return buildLessonRound('m1', { now, rng: seeded(11), introduced, cards, revanche: new Set(), listenOk: false, writeStyle: 'druck' })
    }
    const fresh = mk(0).exercises.find((e): e is TraceEx => e.type === 'trace' && e.itemId === 'а')
    const trained = mk(3).exercises.find((e): e is TraceEx => e.type === 'trace' && e.itemId === 'а')
    expect(fresh?.assist).toBe('guide')
    expect(trained?.assist).toBe('memory')
    expect(fresh?.style).toBe('print')
  })
})

describe('Übungsrunde holt Fehlendes nach', () => {
  it('eingeführte Wörter ohne Schreib-/Hörkarte kommen als Aufgaben', () => {
    const introduced = new Set(['letter:а', 'letter:м', 'letter:к', 'word:мама', 'word:мак', 'word:как'])
    const cards = new Map<string, CardRecord>()
    for (const k of ['letter:а', 'letter:м', 'word:мама']) {
      const [kind, id] = k.split(':')
      const c = reviewCard(newCardRecord('read', kind as never, id, now), Rating.Good, now)
      cards.set(c.key, c)
    }
    const plan = buildPracticeRound({ now, rng: seeded(2), introduced, cards, revanche: new Set(), listenOk: true })
    expect(plan.exercises.length).toBeGreaterThan(3)
    expect(plan.exercises.some((e) => e.type !== 'choice' && e.type !== 'match')).toBe(true)
    checkPlan(plan, new Set(['а', 'м', 'к']), 'practice')
  })
})

describe('Boss-Runde', () => {
  it('mischt Fertigkeiten, bleibt bei der Station, nur Bekanntes', () => {
    const { introduced, cards, knownLetters } = playThrough(true, 4)
    for (const stationId of ['moskau', 'nischni', 'kasan', 'perm', 'jekat']) {
      const plan = buildBossRound(stationId, { now, rng: seeded(8), introduced, cards, revanche: new Set(), listenOk: true })
      checkPlan(plan, knownLetters, `boss ${stationId}`, 12)
      expect(plan.exercises.length, stationId).toBeGreaterThanOrEqual(8)
      const station = stationById.get(stationId)!
      const items = new Set(station.lessons.flatMap((l) => [...l.letters, ...l.words, ...(l.phrases ?? [])]))
      for (const ex of plan.exercises) {
        if (ex.type === 'match') continue
        expect(items.has(ex.itemId), `${stationId}: ${ex.itemId} gehört nicht zur Station`).toBe(true)
      }
      const types = new Set(plan.exercises.map((e) => (e.type === 'choice' ? `choice:${e.skill}` : e.type)))
      expect(types.size, `${stationId}: zu einseitig`).toBeGreaterThanOrEqual(2)
    }
  })

  it('ohne Hörmöglichkeit keine Hörübungen im Kampf', () => {
    const { introduced, cards } = playThrough(false, 4)
    const plan = buildBossRound('moskau', { now, rng: seeded(8), introduced, cards, revanche: new Set(), listenOk: false })
    expect(plan.exercises.some((e) => e.type === 'choice' && e.skill === 'listen')).toBe(false)
    expect(plan.exercises.some((e) => e.type === 'type' && e.promptKind === 'audio')).toBe(false)
  })
})

describe('Karten-Schlüssel', () => {
  it('cardKey ist skill:kind:id', () => {
    expect(cardKey('write', 'phrase', 'x')).toBe('write:phrase:x')
  })
})
