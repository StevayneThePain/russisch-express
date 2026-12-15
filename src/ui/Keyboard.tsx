import { ALPHABET } from '../content'

const ROWS = ['йцукенгшщзхъ', 'фывапролджэё', 'ячсмитьбю']

type Props = {
  /** Erlaubte (bekannte) Buchstaben. */
  keys: string[]
  layout: 'abc' | 'jcuken'
  onKey: (c: string) => void
  onBack: () => void
  disabled?: boolean
}

/** Eingebaute russische Tastatur. Zeigt nur Buchstaben, die du schon kennst. */
export function Keyboard({ keys, layout, onKey, onBack, disabled }: Props) {
  const have = new Set(keys)
  const key = (c: string) => (
    <button key={c} className="key" disabled={disabled} onClick={() => onKey(c)} aria-label={`Buchstabe ${c}`}>
      {c}
    </button>
  )
  return (
    <div className={`keyboard ${layout}`} role="group" aria-label="Russische Tastatur">
      {layout === 'abc' ? (
        <div className="key-grid">{[...ALPHABET].filter((c) => have.has(c)).map(key)}</div>
      ) : (
        ROWS.map((row, i) => (
          <div key={row} className="key-row">
            {[...row].filter((c) => have.has(c)).map(key)}
            {i === ROWS.length - 1 && (
              <button className="key back" disabled={disabled} onClick={onBack} aria-label="Letzten Buchstaben löschen">
                ⌫
              </button>
            )}
          </div>
        ))
      )}
      {layout === 'abc' && (
        <button className="key back wide" disabled={disabled} onClick={onBack} aria-label="Letzten Buchstaben löschen">
          ⌫ Löschen
        </button>
      )}
    </div>
  )
}
