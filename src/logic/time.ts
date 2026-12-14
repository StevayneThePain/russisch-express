/** Der Lerntag wechselt um 04:00 Uhr Ortszeit – wer nachts lernt, verliert keinen Streak. */
export const ROLLOVER_HOUR = 4

const pad = (n: number) => String(n).padStart(2, '0')

/** Tagesschlüssel "JJJJ-MM-TT" in Ortszeit mit Tageswechsel um 04:00. */
export function dayKey(d: Date = new Date(), rolloverHour = ROLLOVER_HOUR): string {
  const shifted = new Date(d.getTime() - rolloverHour * 3_600_000)
  return `${shifted.getFullYear()}-${pad(shifted.getMonth() + 1)}-${pad(shifted.getDate())}`
}

const toUtc = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

/** Anzahl Tage von a bis b (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000)
}

export function addDays(key: string, n: number): string {
  const d = new Date(toUtc(key) + n * 86_400_000)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}
