import { stationById, type Postcard as PostcardData } from '../content'

/** Eine Postkarte fürs Album: Verlauf, Szene aus Emojis, Briefmarke und Gruß in Schreibschrift. */
export function Postcard({ card, compact = false }: { card: PostcardData; compact?: boolean }) {
  const st = stationById.get(card.stationId)
  return (
    <figure className={`postcard ${compact ? 'compact' : ''}`} style={{ background: `linear-gradient(145deg, ${card.colors[0]}, ${card.colors[1]})` }}>
      <div className="pc-stamp" aria-hidden="true">
        <span>{st?.ru ?? ''}</span>
      </div>
      <div className="pc-scene" aria-hidden="true">{card.scene}</div>
      <div className="pc-greeting">{card.ru}</div>
      <figcaption className="pc-caption">
        <b>{card.title}</b>
        {!compact && <span>{card.fact}</span>}
      </figcaption>
    </figure>
  )
}
