/**
 * Auswertung beim Nachspuren. Die Masken sind gleich große 0/1-Felder:
 *  - glyph:     die Pixel des Buchstabens (Vorlage)
 *  - glyphWide: der Buchstabe, rundherum aufgeweitet (Toleranz)
 *  - pen:       die Pixel, die der Finger gemalt hat
 *  - penWide:   der Strich, rundherum aufgeweitet (Toleranz)
 */
export type TraceMasks = { glyph: Uint8Array; glyphWide: Uint8Array; pen: Uint8Array; penWide: Uint8Array }

export type TraceScore = {
  /** Wie viel vom Buchstaben wurde getroffen (0–1)? */
  coverage: number
  /** Wie viel vom Strich liegt auf dem Buchstaben (0–1)? */
  precision: number
  glyphPixels: number
  penPixels: number
}

export function scoreTrace(m: TraceMasks): TraceScore {
  let glyph = 0
  let covered = 0
  let pen = 0
  let onGlyph = 0
  const n = m.glyph.length
  for (let i = 0; i < n; i++) {
    if (m.glyph[i]) {
      glyph++
      if (m.penWide[i]) covered++
    }
    if (m.pen[i]) {
      pen++
      if (m.glyphWide[i]) onGlyph++
    }
  }
  return {
    coverage: glyph ? covered / glyph : 0,
    precision: pen ? onGlyph / pen : 0,
    glyphPixels: glyph,
    penPixels: pen,
  }
}

/** Ab wann gilt ein Nachspuren als gelungen? Bewusst großzügig: Finger sind keine Stifte. */
export const TRACE_PASS = { coverage: 0.6, precision: 0.6 }

export const tracePassed = (s: TraceScore) => s.coverage >= TRACE_PASS.coverage && s.precision >= TRACE_PASS.precision

/** Alpha-Kanal eines Bildes in eine 0/1-Maske umwandeln. */
export function maskFromRgba(data: ArrayLike<number>, threshold = 40): Uint8Array {
  const out = new Uint8Array(data.length / 4)
  for (let i = 0; i < out.length; i++) out[i] = data[i * 4 + 3] > threshold ? 1 : 0
  return out
}
