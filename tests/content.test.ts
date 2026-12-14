import { describe, expect, it } from 'vitest'
import { allLessons, bearLines, letterById, lettersOf, stations, wordById, words } from '../src/content'

describe('Inhalte', () => {
  it('Lektionen verweisen nur auf vorhandene Buchstaben und Wörter', () => {
    for (const l of allLessons) {
      for (const id of l.letters) expect(letterById.has(id), `${l.id}: Buchstabe ${id}`).toBe(true)
      for (const id of l.words) expect(wordById.has(id), `${l.id}: Wort ${id}`).toBe(true)
    }
  })

  it('jedes Wort ist lesbar, sobald seine Lektion erreicht ist (nur bekannte Buchstaben)', () => {
    for (const s of stations) {
      const known = new Set<string>()
      for (const l of s.lessons) {
        l.letters.forEach((c) => known.add(c))
        for (const id of l.words) {
          const w = wordById.get(id)!
          const unknown = lettersOf(w.ru).filter((c) => !known.has(c))
          expect(unknown, `Lektion ${l.id}, Wort ${w.ru}: unbekannte Buchstaben ${unknown.join(',')}`).toEqual([])
        }
      }
    }
  })

  it('keine doppelten IDs, Wörter kommen in genau einer Lektion vor', () => {
    expect(new Set(words.map((w) => w.id)).size).toBe(words.length)
    const used = allLessons.flatMap((l) => l.words)
    expect(new Set(used).size).toBe(used.length)
  })

  it('Betonungszeichen: höchstens eines je Wort, mehrsilbige Wörter sind betont', () => {
    for (const w of words) {
      const marks = (w.ru.match(/́/g) ?? []).length
      const vowels = (w.tts.match(/[аеёиоуыэюя]/gi) ?? []).length
      expect(marks, w.ru).toBeLessThanOrEqual(1)
      if (vowels >= 2) expect(marks, `${w.ru} braucht ein Betonungszeichen`).toBe(1)
    }
  })

  it('Lautschrift und Übersetzung sind vorhanden; Ungeprüftes wird markiert', () => {
    for (const w of words) {
      expect(w.say.length).toBeGreaterThan(0)
      expect(w.de.length).toBeGreaterThan(0)
      expect(typeof w.geprueft).toBe('boolean')
    }
  })

  it('Bärensprüche für jede Situation vorhanden', () => {
    for (const k of ['welcome', 'correct', 'wrong', 'combo', 'levelUp', 'roundGood', 'roundOk', 'roundBad', 'streak', 'almost']) {
      expect(bearLines[k]?.length, k).toBeGreaterThan(0)
    }
  })
})
