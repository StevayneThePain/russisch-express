import { shopById } from '../content'

/** Kleiner Zug: Lok plus der gewählte Wagen. */
export function Train({ wagon, size = 64 }: { wagon?: string; size?: number }) {
  const w = shopById.get(wagon ?? 'w-plazkart')
  const body = w?.body ?? '#2f6db5'
  const roof = w?.roof ?? '#1d4a82'
  const emoji = w?.emoji ?? '🍵'
  return (
    <svg viewBox="0 0 200 64" width={size * (200 / 64)} height={size} role="img" aria-label={`Zug mit ${w?.name ?? 'Wagen'}`} className="train">
      {/* Wagen */}
      <rect x="86" y="14" width="108" height="38" rx="7" fill={body} />
      <rect x="86" y="10" width="108" height="9" rx="4" fill={roof} />
      <rect x="96" y="24" width="18" height="14" rx="3" fill="#cfeaff" />
      <rect x="122" y="24" width="18" height="14" rx="3" fill="#cfeaff" />
      <rect x="148" y="24" width="18" height="14" rx="3" fill="#cfeaff" />
      <text x="177" y="40" fontSize="15" textAnchor="middle">{emoji}</text>
      {/* Lok */}
      <rect x="10" y="22" width="70" height="30" rx="6" fill="#c62828" />
      <rect x="10" y="16" width="34" height="14" rx="4" fill="#8e1b1b" />
      <rect x="56" y="10" width="14" height="14" rx="2" fill="#2b2b2b" />
      <rect x="50" y="30" width="16" height="12" rx="3" fill="#cfeaff" />
      <circle cx="96" cy="52" r="0" />
      {/* Räder und Kupplung */}
      <rect x="80" y="40" width="8" height="5" fill="#2b2b2b" />
      {[26, 52, 76, 112, 150, 176].map((cx) => (
        <circle key={cx} cx={cx} cy="54" r="7" fill="#2b2b2b" stroke="#9aa3b2" strokeWidth="2" />
      ))}
    </svg>
  )
}
