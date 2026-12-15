import { describe, expect, it } from 'vitest'
import {
  ALPHABET,
  allLessons,
  bearLines,
  letterById,
  letters,
  lettersOf,
  phraseById,
  phrases,
  postcardByStation,
  shopItems,
  stations,
  wordById,
  words,
} from '../src/content'

/** Nur kyrillische Buchstaben, Betonungszeichen, Leerzeichen und Satzzeichen – keine lateinischen Doppelgänger. */
const PURE_RU = /^[Ѐ-ӿ́ ,.!?:–—'-]+$/

/** Alle Buchstaben, die bis einschließlich Lektion `upTo` eingeführt sind (über alle Stationen hinweg). */
function knownBefore(): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>()
  const known = new Set<string>()
  for (const l of allLessons) {
    l.letters.forEach((c) => known.add(c))
    out.set(l.id, new Set(known))
  }
  return out
}

describe('Inhalte', () => {
  it('Lektionen verweisen nur auf vorhandene Buchstaben, Wörter und Sätze', () => {
    for (const l of allLessons) {
      for (const id of l.letters) expect(letterById.has(id), `${l.id}: Buchstabe ${id}`).toBe(true)
      for (const id of l.words) expect(wordById.has(id), `${l.id}: Wort ${id}`).toBe(true)
      for (const id of l.phrases ?? []) expect(phraseById.has(id), `${l.id}: Satz ${id}`).toBe(true)
    }
  })

  it('alle 33 Buchstaben kommen vor, jeder genau einmal eingeführt', () => {
    expect(letters).toHaveLength(33)
    expect([...ALPHABET].sort()).toEqual(letters.map((l) => l.id).sort())
    const introduced = allLessons.flatMap((l) => l.letters)
    expect(new Set(introduced).size).toBe(introduced.length)
    expect(new Set(introduced).size).toBe(33)
  })

  it('jedes Wort und jeder Satz ist lesbar, sobald seine Lektion erreicht ist (nur bekannte Buchstaben)', () => {
    const known = knownBefore()
    for (const l of allLessons) {
      const k = known.get(l.id)!
      for (const id of l.words) {
        const w = wordById.get(id)!
        const unknown = lettersOf(w.ru).filter((c) => !k.has(c))
        expect(unknown, `Lektion ${l.id}, Wort ${w.ru}: unbekannte Buchstaben ${unknown.join(',')}`).toEqual([])
      }
      for (const id of l.phrases ?? []) {
        const p = phraseById.get(id)!
        const unknown = lettersOf(p.ru).filter((c) => !k.has(c))
        expect(unknown, `Lektion ${l.id}, Satz ${p.ru}: unbekannte Buchstaben ${unknown.join(',')}`).toEqual([])
      }
    }
  })

  it('Wörter und Sätze kommen in genau einer Lektion vor, keine doppelten IDs', () => {
    expect(new Set(words.map((w) => w.id)).size).toBe(words.length)
    expect(new Set(phrases.map((p) => p.id)).size).toBe(phrases.length)
    const usedW = allLessons.flatMap((l) => l.words)
    expect(new Set(usedW).size).toBe(usedW.length)
    const usedP = allLessons.flatMap((l) => l.phrases ?? [])
    expect(new Set(usedP).size).toBe(usedP.length)
  })

  it('kein Wort und kein Satz hängt in der Luft (jedes kommt in einer Lektion vor)', () => {
    const usedW = new Set(allLessons.flatMap((l) => l.words))
    const usedP = new Set(allLessons.flatMap((l) => l.phrases ?? []))
    for (const w of words) expect(usedW.has(w.id), `Wort ${w.id} ist in keiner Lektion`).toBe(true)
    for (const p of phrases) expect(usedP.has(p.id), `Satz ${p.id} ist in keiner Lektion`).toBe(true)
  })

  it('Russischer Text ist rein kyrillisch (keine lateinischen Doppelgänger wie ó oder o)', () => {
    for (const w of words) {
      expect(w.ru, `Wort ${w.id}`).toMatch(PURE_RU)
      expect(w.tts, `tts ${w.id}`).toMatch(PURE_RU)
    }
    for (const p of phrases) {
      expect(p.ru, `Satz ${p.id}`).toMatch(PURE_RU)
      expect(p.tts, `tts ${p.id}`).toMatch(PURE_RU)
    }
    for (const l of letters) {
      expect(l.upper + l.lower, `Buchstabe ${l.id}`).toMatch(PURE_RU)
      for (const h of l.hear ?? []) expect(h, `hear ${l.id}`).toMatch(PURE_RU)
    }
    for (const l of allLessons) {
      for (const e of l.grammar?.examples ?? []) expect(e.ru, `Grammatik ${l.id}`).toMatch(PURE_RU)
    }
    for (const c of ['postcards']) void c
    for (const s of stations) {
      const card = postcardByStation.get(s.id)
      if (card) expect(card.ru, `Postkarte ${s.id}`).toMatch(PURE_RU)
    }
  })

  it('Betonungszeichen: höchstens eines je Wort, mehrsilbige Wörter sind betont (ё zählt als Betonung)', () => {
    const check = (ru: string, tts: string) => {
      const marks = (ru.match(/́/g) ?? []).length
      const yo = (ru.match(/ё/gi) ?? []).length
      const vowels = (tts.match(/[аеёиоуыэюя]/gi) ?? []).length
      expect(marks, ru).toBeLessThanOrEqual(1)
      expect(marks + yo, `${ru}: Betonung mehrfach`).toBeLessThanOrEqual(1)
      if (vowels >= 2) expect(marks + yo, `${ru} braucht ein Betonungszeichen`).toBe(1)
    }
    for (const w of words) {
      // Wörter mit Bindestrich (кто-то, где-то): jeder Teil einzeln
      const ru = w.ru.split('-')
      const tts = w.tts.split('-')
      ru.forEach((part, i) => check(part, tts[i] ?? part))
    }
  })

  it('Sätze: Betonung pro Wort, Mehrsilber betont', () => {
    for (const p of phrases) {
      for (const token of p.ru.split(/[\s,.!?–—-]+/).filter(Boolean)) {
        const marks = (token.match(/́/g) ?? []).length
        const yo = (token.match(/ё/gi) ?? []).length
        const vowels = (token.match(/[аеёиоуыэюя]/gi) ?? []).length
        expect(marks + yo, `${p.id}: ${token}`).toBeLessThanOrEqual(1)
        // Einsilbige Wörter und Mehrsilber ohne Betonung (z. B. Präpositionen) sind erlaubt; Mehrsilber sollten betont sein
        if (vowels >= 2) expect(marks + yo, `${p.id}: „${token}“ braucht ein Betonungszeichen`).toBe(1)
      }
    }
  })

  it('Lautschrift und Übersetzung sind vorhanden; Ungeprüftes wird markiert', () => {
    for (const w of words) {
      expect(w.say.length, w.id).toBeGreaterThan(0)
      expect(w.de.length, w.id).toBeGreaterThan(0)
      expect(typeof w.geprueft, w.id).toBe('boolean')
    }
    for (const p of phrases) {
      expect(p.say.length, p.id).toBeGreaterThan(0)
      expect(p.de.length, p.id).toBeGreaterThan(0)
      expect(typeof p.geprueft, p.id).toBe('boolean')
    }
  })

  it('Hörübung für Buchstaben: der Buchstabe steckt in den Hörwörtern, die Verwechslungen nicht', () => {
    for (const l of letters) {
      if (!l.hear?.length) continue
      expect(l.conf?.length ?? 0, `${l.id}: Verwechslungen fehlen`).toBeGreaterThanOrEqual(2)
      for (const h of l.hear) expect(lettersOf(h), `${l.id}: ${h}`).toContain(l.id)
      for (const c of l.conf ?? []) {
        expect(letterById.has(c), `${l.id}: Verwechslung ${c}`).toBe(true)
        expect(c, `${l.id}`).not.toBe(l.id)
        for (const h of l.hear) expect(lettersOf(h), `${l.id}: „${h}“ enthält auch ${c}`).not.toContain(c)
      }
    }
  })

  it('Stationen: Bosse und Postkarten für alle freigeschalteten, Lektionen nur dort', () => {
    for (const s of stations) {
      if (s.available) {
        expect(s.lessons.length, s.id).toBeGreaterThan(0)
        expect(s.boss, `${s.id}: Boss fehlt`).toBeTruthy()
        expect(postcardByStation.has(s.id), `${s.id}: Postkarte fehlt`).toBe(true)
      } else {
        expect(s.lessons, s.id).toHaveLength(0)
      }
    }
  })

  it('Laden: eindeutige IDs, Startausstattung kostenlos, Preise sinnvoll', () => {
    expect(new Set(shopItems.map((i) => i.id)).size).toBe(shopItems.length)
    for (const kind of ['outfit', 'theme', 'wagon'] as const) {
      const free = shopItems.filter((i) => i.kind === kind && i.price === 0)
      expect(free, kind).toHaveLength(1)
    }
    for (const i of shopItems) expect(i.price).toBeGreaterThanOrEqual(0)
    for (const i of shopItems.filter((i) => i.kind === 'theme')) expect(i.accent && i.accent2, i.id).toBeTruthy()
    for (const i of shopItems.filter((i) => i.kind === 'wagon')) expect(i.body && i.roof && i.emoji, i.id).toBeTruthy()
  })

  it('Bärensprüche für jede Situation vorhanden', () => {
    for (const k of ['welcome', 'correct', 'wrong', 'combo', 'levelUp', 'roundGood', 'roundOk', 'roundBad', 'streak', 'almost', 'chest']) {
      expect(bearLines[k]?.length, k).toBeGreaterThan(0)
    }
  })
})

describe('Umfang des Kurses', () => {
  it('jede Lektion hat höchstens 12 Lerneinheiten (damit eine Runde nicht ausufert)', () => {
    for (const s of stations) {
      for (const l of s.lessons) {
        const n = l.words.length + (l.phrases?.length ?? 0) + l.letters.length
        expect(n, `${l.id} (${l.title})`).toBeLessThanOrEqual(12)
        expect(n, `${l.id} (${l.title}) ist leer`).toBeGreaterThan(0)
      }
    }
  })

  it('alle 14 Stationen sind verfügbar und haben Lektionen', () => {
    expect(stations).toHaveLength(14)
    for (const s of stations) {
      expect(s.available, s.id).toBe(true)
      expect(s.lessons.length, s.id).toBeGreaterThan(4)
    }
  })

  it('der Kurs ist groß genug für A2: mindestens 1200 Wörter und 400 Sätze', () => {
    expect(words.length).toBeGreaterThanOrEqual(1200)
    expect(phrases.length).toBeGreaterThanOrEqual(400)
  })
})
