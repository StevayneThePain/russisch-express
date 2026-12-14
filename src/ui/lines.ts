import { bearLines } from '../content'

/** Zufälliger Bärenspruch zu einer Situation; {n} usw. werden ersetzt. */
export function say(kind: string, vars: Record<string, string | number> = {}): string {
  const arr = bearLines[kind]
  if (!arr?.length) return ''
  let s = arr[Math.floor(Math.random() * arr.length)]
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v))
  return s
}
