// Kleine Klänge, im Browser erzeugt – keine Audiodateien nötig, funktioniert offline.
let ctx: AudioContext | null = null
let enabled = true

export const setSfxEnabled = (on: boolean) => {
  enabled = on
}

type Note = { f: number; t: number; d: number; type?: OscillatorType; g?: number }

function play(notes: Note[]) {
  if (!enabled) return
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    ctx ??= new AC()
    if (ctx.state === 'suspended') void ctx.resume()
    const t0 = ctx.currentTime
    for (const n of notes) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = n.type ?? 'sine'
      o.frequency.value = n.f
      const vol = n.g ?? 0.15
      g.gain.setValueAtTime(0.0001, t0 + n.t)
      g.gain.exponentialRampToValueAtTime(vol, t0 + n.t + 0.015)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.t + n.d)
      o.connect(g).connect(ctx.destination)
      o.start(t0 + n.t)
      o.stop(t0 + n.t + n.d + 0.05)
    }
  } catch {
    /* Ton ist nur Bonus */
  }
}

export type Sfx = 'tap' | 'correct' | 'wrong' | 'combo' | 'levelup' | 'done' | 'star'

const SOUNDS: Record<Sfx, Note[]> = {
  tap: [{ f: 520, t: 0, d: 0.06, g: 0.06 }],
  correct: [
    { f: 660, t: 0, d: 0.12 },
    { f: 880, t: 0.08, d: 0.18 },
  ],
  wrong: [
    { f: 220, t: 0, d: 0.18, type: 'triangle', g: 0.12 },
    { f: 175, t: 0.12, d: 0.22, type: 'triangle', g: 0.1 },
  ],
  combo: [
    { f: 784, t: 0, d: 0.1 },
    { f: 988, t: 0.07, d: 0.1 },
    { f: 1175, t: 0.14, d: 0.2 },
  ],
  levelup: [
    { f: 523, t: 0, d: 0.15 },
    { f: 659, t: 0.12, d: 0.15 },
    { f: 784, t: 0.24, d: 0.15 },
    { f: 1047, t: 0.36, d: 0.35 },
  ],
  star: [{ f: 988, t: 0, d: 0.25, g: 0.1 }, { f: 1319, t: 0.1, d: 0.3, g: 0.1 }],
  done: [
    { f: 523, t: 0, d: 0.12 },
    { f: 659, t: 0.1, d: 0.12 },
    { f: 784, t: 0.2, d: 0.25 },
  ],
}

export const sfx = (name: Sfx) => play(SOUNDS[name])
