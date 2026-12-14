export type Mood = 'happy' | 'cheer' | 'sad' | 'think' | 'sleepy'

const EYE_Y = 292

/** Der Bär. Gesichtsausdruck je nach Stimmung; später kommen Outfits dazu. */
export function Bear({ mood = 'happy', size = 96 }: { mood?: Mood; size?: number }) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} role="img" aria-label={`Bär, ${mood}`} className={`bear bear-${mood}`}>
      {mood === 'cheer' && (
        <>
          <circle cx="118" cy="190" r="34" fill="#8d5a36" />
          <circle cx="394" cy="190" r="34" fill="#8d5a36" />
          <path d="M146 300 118 212M366 300 394 212" stroke="#8d5a36" strokeWidth="38" strokeLinecap="round" />
        </>
      )}
      <circle cx="148" cy="250" r="40" fill="#6f4223" />
      <circle cx="364" cy="250" r="40" fill="#6f4223" />
      <circle cx="148" cy="254" r="20" fill="#d9a273" />
      <circle cx="364" cy="254" r="20" fill="#d9a273" />
      <circle cx="256" cy="310" r="124" fill="#8d5a36" />
      <ellipse cx="256" cy="352" rx="62" ry="46" fill="#e3b88b" />
      <ellipse cx="256" cy="330" rx="21" ry="15" fill="#2b1b12" />

      {/* Mund */}
      {mood === 'cheer' && (
        <>
          <path d="M226 354q30 6 60 0q-4 38-30 38t-30-38z" fill="#5a1d1d" />
          <path d="M240 380q16-12 32 0q-8 8-16 8t-16-8z" fill="#e0707a" />
        </>
      )}
      {(mood === 'happy' || mood === 'sleepy') && (
        <path d="M256 344v14M256 358q-16 14-32 2M256 358q16 14 32 2" fill="none" stroke="#2b1b12" strokeWidth="7" strokeLinecap="round" />
      )}
      {mood === 'sad' && (
        <path d="M256 344v10M226 378q30-26 60 0" fill="none" stroke="#2b1b12" strokeWidth="7" strokeLinecap="round" />
      )}
      {mood === 'think' && <path d="M256 344v10M238 372h34" fill="none" stroke="#2b1b12" strokeWidth="7" strokeLinecap="round" />}

      {/* Augen */}
      {(mood === 'happy' || mood === 'think') && (
        <>
          <circle cx="212" cy={EYE_Y} r="14" fill="#1b1b1b" />
          <circle cx="300" cy={EYE_Y} r="14" fill="#1b1b1b" />
          <circle cx="217" cy={EYE_Y - 5} r="5" fill="#fff" />
          <circle cx="305" cy={EYE_Y - 5} r="5" fill="#fff" />
        </>
      )}
      {mood === 'think' && <path d="M286 262l32-10" stroke="#2b1b12" strokeWidth="7" strokeLinecap="round" />}
      {mood === 'cheer' && (
        <path d="M194 300q18-24 36 0M282 300q18-24 36 0" fill="none" stroke="#1b1b1b" strokeWidth="8" strokeLinecap="round" />
      )}
      {mood === 'sad' && (
        <>
          <circle cx="212" cy={EYE_Y + 2} r="14" fill="#1b1b1b" />
          <circle cx="300" cy={EYE_Y + 2} r="14" fill="#1b1b1b" />
          <circle cx="217" cy={EYE_Y - 3} r="5" fill="#fff" />
          <circle cx="305" cy={EYE_Y - 3} r="5" fill="#fff" />
          <path d="M192 266l36 10M320 266l-36 10" stroke="#2b1b12" strokeWidth="7" strokeLinecap="round" />
          <path d="M222 316q-8 16 0 24q8-8 0-24z" fill="#6cc4ff" />
        </>
      )}
      {mood === 'sleepy' && (
        <path d="M196 296h32M284 296h32" stroke="#1b1b1b" strokeWidth="8" strokeLinecap="round" />
      )}

      {/* Uschanka */}
      <path d="M138 232Q138 128 256 128Q374 128 374 232Z" fill="#c62828" />
      <rect x="126" y="212" width="260" height="50" rx="25" fill="#f1ece0" />
      <polygon
        points="256,148 263,167 283,167 267,179 273,198 256,187 239,198 245,179 229,167 249,167"
        fill="#f9c846"
      />
      {mood === 'sleepy' && (
        <text x="372" y="140" fontSize="64" fontWeight="800" fill="#9aa3b2" fontFamily="sans-serif">
          z
        </text>
      )}
    </svg>
  )
}
