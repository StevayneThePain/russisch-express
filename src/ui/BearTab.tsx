import { useState } from 'react'
import { sfx } from '../audio/sfx'
import { postcards, shopItems, stationById, type ShopItem, type ShopKind } from '../content'
import { buy, equip, useApp } from '../db/store'
import { Bear } from './Bear'
import { Postcard } from './Postcard'
import { Train } from './Train'

type Section = ShopKind | 'album'

const TABS: [Section, string][] = [
  ['outfit', 'Kleidung'],
  ['theme', 'Farben'],
  ['wagon', 'Wagen'],
  ['album', 'Album'],
]

function Preview({ item }: { item: ShopItem }) {
  if (item.kind === 'outfit') return <Bear mood="happy" size={72} outfit={item.id} />
  if (item.kind === 'wagon') return <Train wagon={item.id} size={36} />
  return <span className="swatch" style={{ background: `linear-gradient(135deg, ${item.accent}, ${item.accent2})` }} aria-hidden="true" />
}

export function BearTab() {
  const app = useApp()
  const { profile } = app
  const [sec, setSec] = useState<Section>('outfit')
  const [msg, setMsg] = useState('')

  return (
    <div className="scroll">
      <h2 className="page-h">Mein Bär</h2>
      <section className="bear-stage">
        <Bear mood="cheer" size={150} />
        <div className="stage-side">
          <span className="chip">₽ {profile.rubel}</span>
          <Train wagon={profile.equipped.wagon} size={34} />
        </div>
      </section>

      <div className="segmented" role="tablist" aria-label="Bereich">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={sec === id} className={sec === id ? 'on' : ''} onClick={() => { sfx('tap'); setSec(id); setMsg('') }}>
            {label}
          </button>
        ))}
      </div>

      {msg && <p className="note" role="status">{msg}</p>}

      {sec !== 'album' && (
        <ul className="shop-list">
          {shopItems.filter((i) => i.kind === sec).map((item) => {
            const owned = profile.owned.includes(item.id)
            const on = profile.equipped[item.kind] === item.id
            const missing = item.price - profile.rubel
            return (
              <li key={item.id} className={`shop-item ${on ? 'on' : ''}`}>
                <div className="shop-prev"><Preview item={item} /></div>
                <div className="shop-text">
                  <div className="shop-name">{item.name}</div>
                  <div className="muted small">{item.desc}</div>
                  {!owned && missing > 0 && <div className="muted small">Noch {missing} ₽ fehlen</div>}
                </div>
                {owned ? (
                  <button className={`btn small-btn ${on ? '' : 'primary'}`} disabled={on} onClick={() => { equip(item.id); sfx('tap') }}>{on ? 'Aktiv' : 'Anziehen'}</button>
                ) : (
                  <button
                    className="btn small-btn primary"
                    disabled={missing > 0}
                    onClick={() => {
                      if (buy(item.id)) {
                        sfx('done')
                        setMsg(`${item.name} gekauft und angelegt.`)
                      }
                    }}
                  >
                    {item.price} ₽
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {sec === 'album' && (
        <>
          <p className="muted small">Pro besiegtem Boss gibt es eine Postkarte. {profile.postcards.length}/{postcards.length} gesammelt.</p>
          <div className="album">
            {postcards.map((c) => {
              const got = profile.postcards.includes(c.stationId)
              const st = stationById.get(c.stationId)
              return got ? (
                <Postcard key={c.stationId} card={c} />
              ) : (
                <div key={c.stationId} className="postcard empty">
                  <div className="pc-scene" aria-hidden="true">❔</div>
                  <div className="pc-caption"><b>{st?.name}</b><span>Besiege {st?.boss?.name ?? 'den Boss'}, um die Karte zu bekommen.</span></div>
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
