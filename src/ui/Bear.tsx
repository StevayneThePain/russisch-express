import { useApp } from '../db/store'

export type Mood = 'happy' | 'cheer' | 'sad' | 'think' | 'sleepy'

const EYE_Y = 292

/** Kopfbedeckung und Zubehör je nach Outfit. Alles in den Koordinaten des 512er-Rahmens. */
function Outfit({ id }: { id: string }) {
  switch (id) {
    case 'o-zar':
      return (
        <g>
          <path d="M160 214L176 124L224 172L256 112L288 172L336 124L352 214Z" fill="#f5c542" stroke="#b88a12" strokeWidth="8" strokeLinejoin="round" />
          <rect x="156" y="204" width="200" height="30" rx="12" fill="#e0a82a" stroke="#b88a12" strokeWidth="6" />
          <circle cx="256" cy="150" r="11" fill="#e5484d" />
          <circle cx="206" cy="168" r="8" fill="#3b82f6" />
          <circle cx="306" cy="168" r="8" fill="#3b82f6" />
          <circle cx="256" cy="219" r="8" fill="#e5484d" />
        </g>
      )
    case 'o-schaffner':
      return (
        <g>
          <path d="M146 228Q146 148 256 148Q366 148 366 228Z" fill="#1f3a6e" />
          <rect x="136" y="214" width="240" height="30" rx="15" fill="#13264a" />
          <path d="M150 242Q256 276 362 242L372 252Q256 292 140 252Z" fill="#0d1b36" />
          <polygon points="256,168 262,184 279,184 265,194 270,210 256,200 242,210 247,194 233,184 250,184" fill="#f9c846" />
        </g>
      )
    case 'o-kosmonaut':
      return (
        <g>
          <path d="M124 262Q116 116 256 112Q396 116 388 262Z" fill="#f4f6fa" stroke="#c9d1df" strokeWidth="8" />
          <path d="M148 276Q144 196 256 196Q368 196 364 276Q364 352 256 352Q148 352 148 276Z" fill="rgba(90,170,255,0.28)" stroke="#aeb9cc" strokeWidth="10" />
          <rect x="226" y="136" width="60" height="22" rx="11" fill="#e5484d" />
          <circle cx="256" cy="108" r="10" fill="#e5484d" />
        </g>
      )
    default:
      // Uschanka (auch unter Sonnenbrille und Schal)
      return (
        <g>
          <path d="M138 232Q138 128 256 128Q374 128 374 232Z" fill="#c62828" />
          <rect x="126" y="212" width="260" height="50" rx="25" fill="#f1ece0" />
          <polygon points="256,148 263,167 283,167 267,179 273,198 256,187 239,198 245,179 229,167 249,167" fill="#f9c846" />
        </g>
      )
  }
}

function Extras({ id }: { id: string }) {
  if (id === 'o-sonne')
    return (
      <g>
        <rect x="170" y="270" width="78" height="48" rx="18" fill="#12141a" />
        <rect x="264" y="270" width="78" height="48" rx="18" fill="#12141a" />
        <path d="M246 288h20" stroke="#12141a" strokeWidth="9" />
        <path d="M184 282l22 0M278 282l22 0" stroke="rgba(255,255,255,0.45)" strokeWidth="6" strokeLinecap="round" />
      </g>
    )
  if (id === 'o-winter')
    return (
      <g>
        <path d="M160 410Q256 462 352 410L360 446Q256 500 152 446Z" fill="#2f6db5" />
        <path d="M184 424l-8 38M222 438l-6 40M262 442l-4 40M302 438l-2 40M338 424l6 36" stroke="#f1ece0" strokeWidth="14" strokeLinecap="round" />
        <rect x="320" y="440" width="38" height="74" rx="16" fill="#2f6db5" />
        <path d="M326 470h26M326 490h26" stroke="#f1ece0" strokeWidth="9" strokeLinecap="round" />
      </g>
    )
  return null
}

/** Der Bär. Gesichtsausdruck je nach Stimmung, Kleidung aus dem Laden (oder per `outfit` zur Vorschau). */
export function Bear({ mood = 'happy', size = 96, outfit }: { mood?: Mood; size?: number; outfit?: string }) {
  const app = useApp()
  const id = outfit ?? app.profile.equipped.outfit
  const hat = id === 'o-zar' || id === 'o-schaffner' || id === 'o-kosmonaut' ? id : 'o-ushanka'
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

      <Extras id={id} />
      <Outfit id={hat} />
      {mood === 'sleepy' && (
        <text x="372" y="140" fontSize="64" fontWeight="800" fill="#9aa3b2" fontFamily="sans-serif">
          z
        </text>
      )}
    </svg>
  )
}
