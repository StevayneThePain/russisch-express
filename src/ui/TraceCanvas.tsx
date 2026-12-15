import { useCallback, useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react'
import { maskFromRgba, scoreTrace, tracePassed, type TraceScore } from '../logic/trace'

export type TraceHandle = {
  clear: () => void
  /** Strich auswerten. */
  evaluate: () => TraceScore & { passed: boolean }
  /** Vorlage einblenden (z. B. zum Vergleichen aus dem Gedächtnis). */
  reveal: () => void
}

type Props = {
  glyph: string
  style: 'print' | 'cursive'
  /** guide = Vorlage sichtbar; memory = leer, Vorlage erst nach dem Schreiben. */
  assist: 'guide' | 'memory'
  disabled?: boolean
  onInk: (hasInk: boolean) => void
}

const PRINT_FONT = '700 {S}px Nunito, system-ui, sans-serif'
const CURSIVE_FONT = '400 {S}px "Marck Script", cursive'

type Pt = { x: number; y: number }

/** Quadratische Zeichenfläche zum Nachspuren mit dem Finger (oder der Maus). */
export const TraceCanvas = forwardRef<TraceHandle, Props>(function TraceCanvas({ glyph, style, assist, disabled, onInk }, ref) {
  const wrap = useRef<HTMLDivElement>(null)
  const guideRef = useRef<HTMLCanvasElement>(null)
  const penRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState(0)
  const strokes = useRef<Pt[][]>([])
  const active = useRef<number | null>(null)
  const revealed = useRef(false)

  const fontFor = useCallback((s: number) => (style === 'print' ? PRINT_FONT : CURSIVE_FONT).replace('{S}', String(Math.round(s * (style === 'print' ? 0.74 : 0.82)))), [style])
  const penWidth = (s: number) => Math.max(14, s * 0.075)
  const tolerance = (s: number) => s * 0.05

  // Größe der Fläche: so breit wie möglich, aber quadratisch und nicht höher als der Platz.
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const measure = () => setSize(Math.floor(Math.min(el.clientWidth, 380)))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const drawGuide = useCallback(
    (alpha: number, color: string) => {
      const c = guideRef.current
      if (!c || !size) return
      const ctx = c.getContext('2d')!
      ctx.clearRect(0, 0, c.width, c.height)
      if (alpha <= 0) return
      const dpr = c.width / size
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.font = fontFor(size)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      ctx.globalAlpha = alpha
      ctx.fillStyle = color
      const m = ctx.measureText(glyph)
      const asc = m.actualBoundingBoxAscent
      const desc = m.actualBoundingBoxDescent
      ctx.fillText(glyph, size / 2, size / 2 + (asc - desc) / 2)
      ctx.globalAlpha = 1
    },
    [fontFor, glyph, size],
  )

  const redrawPen = useCallback(() => {
    const c = penRef.current
    if (!c || !size) return
    const ctx = c.getContext('2d')!
    const dpr = c.width / size
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size, size)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = penWidth(size)
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--pen').trim() || '#5b9bff'
    ctx.fillStyle = ctx.strokeStyle
    for (const s of strokes.current) {
      if (s.length === 1) {
        ctx.beginPath()
        ctx.arc(s[0].x, s[0].y, ctx.lineWidth / 2, 0, Math.PI * 2)
        ctx.fill()
        continue
      }
      ctx.beginPath()
      ctx.moveTo(s[0].x, s[0].y)
      for (let i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y)
      ctx.stroke()
    }
  }, [size])

  // Canvas einrichten (scharf auf Retina) und Vorlage zeichnen, sobald die Schrift geladen ist.
  useEffect(() => {
    if (!size) return
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    for (const c of [guideRef.current, penRef.current]) {
      if (!c) continue
      c.width = Math.round(size * dpr)
      c.height = Math.round(size * dpr)
    }
    let cancelled = false
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--guide').trim() || '#9aa3b2'
    const family = style === 'print' ? '700 40px Nunito' : '400 40px "Marck Script"'
    const paint = () => {
      if (cancelled) return
      drawGuide(assist === 'guide' || revealed.current ? (assist === 'guide' ? 0.42 : 0.5) : 0, accent)
      redrawPen()
    }
    paint()
    void document.fonts.load(family, glyph).then(paint, paint)
    return () => {
      cancelled = true
    }
  }, [size, glyph, style, assist, drawGuide, redrawPen])

  const pointOf = (e: React.PointerEvent) => {
    const r = penRef.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * size, y: ((e.clientY - r.top) / r.height) * size }
  }

  const onDown = (e: React.PointerEvent) => {
    if (disabled || active.current !== null) return
    active.current = e.pointerId
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
    strokes.current.push([pointOf(e)])
    redrawPen()
    onInk(true)
  }
  const onMove = (e: React.PointerEvent) => {
    if (active.current !== e.pointerId) return
    const s = strokes.current[strokes.current.length - 1]
    const p = pointOf(e)
    const last = s[s.length - 1]
    if (Math.hypot(p.x - last.x, p.y - last.y) < 1.5) return
    s.push(p)
    redrawPen()
  }
  const onUp = (e: React.PointerEvent) => {
    if (active.current === e.pointerId) active.current = null
  }

  useImperativeHandle(
    ref,
    () => ({
      clear() {
        strokes.current = []
        revealed.current = false
        redrawPen()
        if (assist === 'memory') drawGuide(0, '#000')
        onInk(false)
      },
      reveal() {
        revealed.current = true
        drawGuide(0.5, getComputedStyle(document.documentElement).getPropertyValue('--guide').trim() || '#9aa3b2')
      },
      evaluate() {
        const S = Math.round(size)
        const mk = () => {
          const c = document.createElement('canvas')
          c.width = S
          c.height = S
          return c
        }
        const tol = tolerance(S)
        // Vorlage
        const g = mk()
        const gctx = g.getContext('2d', { willReadFrequently: true })!
        gctx.font = fontFor(S)
        gctx.textAlign = 'center'
        gctx.textBaseline = 'alphabetic'
        const m = gctx.measureText(glyph)
        const y = S / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
        gctx.fillStyle = '#000'
        gctx.fillText(glyph, S / 2, y)
        const glyphMask = maskFromRgba(gctx.getImageData(0, 0, S, S).data)
        gctx.lineWidth = tol * 2
        gctx.lineJoin = 'round'
        gctx.strokeStyle = '#000'
        gctx.strokeText(glyph, S / 2, y)
        const glyphWide = maskFromRgba(gctx.getImageData(0, 0, S, S).data)
        // Strich
        const drawPen = (extra: number) => {
          const c = mk()
          const ctx = c.getContext('2d', { willReadFrequently: true })!
          ctx.lineCap = 'round'
          ctx.lineJoin = 'round'
          ctx.lineWidth = penWidth(S) + extra
          ctx.strokeStyle = '#000'
          ctx.fillStyle = '#000'
          for (const s of strokes.current) {
            if (s.length === 1) {
              ctx.beginPath()
              ctx.arc(s[0].x, s[0].y, ctx.lineWidth / 2, 0, Math.PI * 2)
              ctx.fill()
              continue
            }
            ctx.beginPath()
            ctx.moveTo(s[0].x, s[0].y)
            for (let i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y)
            ctx.stroke()
          }
          return maskFromRgba(ctx.getImageData(0, 0, S, S).data)
        }
        const score = scoreTrace({ glyph: glyphMask, glyphWide, pen: drawPen(0), penWide: drawPen(tol * 2) })
        return { ...score, passed: tracePassed(score) }
      },
    }),
    [assist, drawGuide, fontFor, glyph, onInk, redrawPen, size],
  )

  return (
    <div ref={wrap} className="trace-wrap">
      <div className="trace-box" style={{ width: size || undefined, height: size || undefined }}>
        <div className="trace-lines" aria-hidden="true" />
        <canvas ref={guideRef} className="trace-canvas" aria-hidden="true" />
        <canvas
          ref={penRef}
          className="trace-canvas pen"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          role="img"
          aria-label={`Zeichenfläche für den Buchstaben ${glyph}`}
        />
      </div>
    </div>
  )
})
