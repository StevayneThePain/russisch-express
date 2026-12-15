import { describe, expect, it } from 'vitest'
import { answerXp, comboMultiplier, levelFor, rankFor, roundBonus, starsFor, xpForNext } from '../src/logic/xp'

describe('Combo', () => {
  it('steigt in Stufen', () => {
    expect(comboMultiplier(0)).toBe(1)
    expect(comboMultiplier(2)).toBe(1)
    expect(comboMultiplier(3)).toBe(1.2)
    expect(comboMultiplier(6)).toBe(1.5)
    expect(comboMultiplier(10)).toBe(2)
    expect(comboMultiplier(99)).toBe(2)
  })
})

describe('XP pro Antwort', () => {
  it('falsch gibt nichts', () => {
    expect(answerXp(false, 'new', 5)).toBe(0)
  })
  it('Neues und Fälliges zählt mehr als Übertrainiertes', () => {
    expect(answerXp(true, 'new', 0)).toBeGreaterThan(answerXp(true, 'practice', 0))
    expect(answerXp(true, 'due', 0)).toBeGreaterThan(answerXp(true, 'easy', 0))
    expect(answerXp(true, 'easy', 0)).toBe(2)
  })
  it('Combo wirkt ab der dritten richtigen Antwort in Folge', () => {
    // combo = Antworten davor; 2 davor => dies ist die 3.
    expect(answerXp(true, 'new', 1)).toBe(10)
    expect(answerXp(true, 'new', 2)).toBe(12)
    expect(answerXp(true, 'new', 9)).toBe(20)
  })
})

describe('Rundenbonus und Sterne', () => {
  it('Bonus steigt mit der Genauigkeit', () => {
    expect(roundBonus(10, 10)).toBe(30)
    expect(roundBonus(10, 8)).toBe(23)
    expect(roundBonus(10, 3)).toBe(15)
    expect(roundBonus(0, 0)).toBe(0)
  })
  it('Sterne', () => {
    expect(starsFor(10, 10)).toBe(3)
    expect(starsFor(10, 8)).toBe(2)
    expect(starsFor(10, 5)).toBe(1)
  })
})

describe('Level und Rang', () => {
  it('Level 1 bei 0 XP, Aufstieg an der Schwelle', () => {
    expect(levelFor(0).level).toBe(1)
    expect(levelFor(xpForNext(1) - 1).level).toBe(1)
    expect(levelFor(xpForNext(1)).level).toBe(2)
    expect(levelFor(xpForNext(1) + xpForNext(2)).level).toBe(3)
  })
  it('„Noch X XP bis zum nächsten Level" stimmt', () => {
    const info = levelFor(30)
    expect(info.into).toBe(30)
    expect(info.toNext).toBe(xpForNext(1) - 30)
  })
  it('Ränge', () => {
    expect(rankFor(1)).toBe('Tourist')
    expect(rankFor(5)).toBe('Schaffner')
    expect(rankFor(30)).toBe('Zar')
    expect(rankFor(35)).toBe('Zar')
    expect(rankFor(100)).toBe('Taiga-Legende')
  })
})
