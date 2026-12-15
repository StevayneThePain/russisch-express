import { describe, expect, it } from 'vitest'
import { maskFromRgba, scoreTrace, tracePassed, type TraceMasks } from '../src/logic/trace'

const N = 40
const grid = (f: (x: number, y: number) => boolean) => {
  const a = new Uint8Array(N * N)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) a[y * N + x] = f(x, y) ? 1 : 0
  return a
}
/** Aufgeweitete Kopie einer Maske (wie das Aufweiten per Strichbreite). */
const widen = (m: Uint8Array, r: number) =>
  grid((x, y) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx
      const yy = y + dy
      if (xx >= 0 && yy >= 0 && xx < N && yy < N && m[yy * N + xx]) return true
    }
    return false
  })

// Ein senkrechter Balken als „Buchstabe"
const glyph = grid((x, y) => x >= 18 && x <= 21 && y >= 6 && y <= 33)
const masks = (pen: Uint8Array): TraceMasks => ({ glyph, glyphWide: widen(glyph, 3), pen, penWide: widen(pen, 3) })

describe('Nachspuren auswerten', () => {
  it('genau über die Vorlage gemalt: bestanden', () => {
    const s = scoreTrace(masks(glyph))
    expect(s.coverage).toBe(1)
    expect(s.precision).toBe(1)
    expect(tracePassed(s)).toBe(true)
  })

  it('leicht daneben (innerhalb der Toleranz) ist noch gut', () => {
    const pen = grid((x, y) => x >= 20 && x <= 23 && y >= 6 && y <= 33)
    expect(tracePassed(scoreTrace(masks(pen)))).toBe(true)
  })

  it('nichts gemalt: nicht bestanden, ohne Division durch null', () => {
    const s = scoreTrace(masks(new Uint8Array(N * N)))
    expect(s.coverage).toBe(0)
    expect(s.precision).toBe(0)
    expect(tracePassed(s)).toBe(false)
  })

  it('nur ein kleines Stück des Buchstabens: zu wenig abgedeckt', () => {
    const pen = grid((x, y) => x >= 18 && x <= 21 && y >= 6 && y <= 12)
    const s = scoreTrace(masks(pen))
    expect(s.precision).toBeGreaterThan(0.9)
    expect(s.coverage).toBeLessThan(0.6)
    expect(tracePassed(s)).toBe(false)
  })

  it('wildes Kritzeln über die ganze Fläche: zu ungenau', () => {
    const pen = grid(() => true)
    const s = scoreTrace(masks(pen))
    expect(s.coverage).toBe(1)
    expect(s.precision).toBeLessThan(0.6)
    expect(tracePassed(s)).toBe(false)
  })

  it('ein ganz anderer Strich daneben: nicht bestanden', () => {
    const pen = grid((x, y) => y >= 30 && y <= 33 && x >= 2 && x <= 12)
    expect(tracePassed(scoreTrace(masks(pen)))).toBe(false)
  })

  it('Alphakanal wird zur Maske', () => {
    const data = new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 255, 0, 0, 0, 20, 9, 9, 9, 200])
    expect([...maskFromRgba(data)]).toEqual([0, 1, 0, 1])
  })
})
