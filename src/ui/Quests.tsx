import { useState } from 'react'
import { useVoiceStatus } from '../audio/tts'
import { sfx } from '../audio/sfx'
import { claim, openNextChest, useApp } from '../db/store'
import { ACHIEVEMENTS, metricsOf } from '../logic/achievements'
import { CHEST_NAMES, type Loot } from '../logic/economy'
import {
  ALL_DAILY_REWARD,
  WEEKLY_REWARD,
  WEEKLY_TARGET,
  allClaimId,
  claimId,
  dailyQuests,
  questValue,
  weekStart,
  weeklyClaimId,
  weeklyProgress,
  type QuestReward,
} from '../logic/quests'
import { Bear } from './Bear'
import { Confetti } from './Confetti'

const CHEST_ICON = { bronze: '🥉', silber: '🥈', gold: '🥇' } as const

function RewardText({ r }: { r: QuestReward }) {
  return <>+{r.rubel} ₽{r.chest ? ` + ${CHEST_NAMES[r.chest]}` : ''}</>
}

function ClaimBtn({ id, reward, ready, claimed }: { id: string; reward: QuestReward; ready: boolean; claimed: boolean }) {
  if (claimed) return <span className="claimed" aria-label="Abgeholt">✓</span>
  return (
    <button
      className="btn small-btn primary"
      disabled={!ready}
      onClick={() => {
        if (claim(id, reward)) sfx('done')
      }}
    >
      {ready ? 'Abholen' : 'Offen'}
    </button>
  )
}

function ChestModal({ loot, onClose }: { loot: Loot; onClose: () => void }) {
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label="Truhe geöffnet">
      <Confetti count={44} />
      <div className="modal chest-open">
        <div className="chest-big" aria-hidden="true">{CHEST_ICON[loot.kind]}🎁</div>
        <h3>{CHEST_NAMES[loot.kind]}</h3>
        <ul className="loot">
          <li>+{loot.rubel} ₽ Rubel{loot.swapped ? ' (du hast schon alles – Bonus!)' : ''}</li>
          {loot.item && <li>🆕 Neu im Schrank: <b>{loot.item.name}</b></li>}
          {loot.freeze && <li>🧊 Ein Streak-Freeze</li>}
        </ul>
        <button className="btn primary" onClick={onClose}>Super!</button>
      </div>
    </div>
  )
}

export function Quests() {
  const app = useApp()
  const voice = useVoiceStatus()
  const { profile, today, cards, settings } = app
  const listenOk = !settings.muted && voice === 'ok'
  const quests = dailyQuests(today, listenOk)
  const day = profile.daily[today]
  const allDone = quests.every((q) => profile.claims.includes(claimId(today, q)))
  const ws = weekStart(today)
  const wProg = weeklyProgress(profile, ws)
  const [loot, setLoot] = useState<Loot | null>(null)
  const metrics = metricsOf(profile, cards)

  const have = new Set(profile.achievements)
  const open = ACHIEVEMENTS.filter((a) => !have.has(a.id)).map((a) => {
    const [cur, goal] = a.progress(metrics)
    return { a, cur: Math.min(cur, goal), goal, frac: Math.min(1, cur / goal) }
  })
  const almost = [...open].sort((x, y) => y.frac - x.frac).slice(0, 3).filter((x) => x.frac >= 0.5)

  return (
    <div className="scroll">
      <h2 className="page-h">Aufgaben</h2>

      {profile.chests.length > 0 && (
        <section className="chest-row" aria-label="Truhen">
          <div className="chest-stack">
            {profile.chests.slice(0, 6).map((c, i) => <span key={i} className="chest-ico" aria-hidden="true">{CHEST_ICON[c]}</span>)}
          </div>
          <button
            className="btn primary"
            onClick={() => {
              const l = openNextChest()
              if (l) {
                sfx('levelup')
                setLoot(l)
              }
            }}
          >
            🎁 Truhe öffnen ({profile.chests.length})
          </button>
        </section>
      )}

      <section>
        <h3 className="section-h">Heute</h3>
        <div className="quest-list">
          {quests.map((q) => {
            const cur = Math.min(q.target, questValue(q.metric, day))
            const id = claimId(today, q)
            return (
              <div key={q.id} className="quest">
                <span className="quest-ico" aria-hidden="true">{q.icon}</span>
                <div className="quest-body">
                  <div className="quest-title">{q.title}</div>
                  <div className="bar"><div className="bar-fill" style={{ width: `${(cur / q.target) * 100}%` }} /></div>
                  <div className="muted small">{cur} / {q.target} · <RewardText r={{ rubel: q.reward }} /></div>
                </div>
                <ClaimBtn id={id} reward={{ rubel: q.reward }} ready={cur >= q.target} claimed={profile.claims.includes(id)} />
              </div>
            )
          })}
          <div className={`quest bonus ${allDone ? '' : 'dim'}`}>
            <span className="quest-ico" aria-hidden="true">🎯</span>
            <div className="quest-body">
              <div className="quest-title">Alle drei geschafft</div>
              <div className="muted small">Bonus: <RewardText r={ALL_DAILY_REWARD} /></div>
            </div>
            <ClaimBtn id={allClaimId(today)} reward={ALL_DAILY_REWARD} ready={allDone} claimed={profile.claims.includes(allClaimId(today))} />
          </div>
        </div>
      </section>

      <section>
        <h3 className="section-h">Diese Woche</h3>
        <div className="quest">
          <span className="quest-ico" aria-hidden="true">🏔️</span>
          <div className="quest-body">
            <div className="quest-title">Tagesziel an {WEEKLY_TARGET} Tagen erreichen</div>
            <div className="bar gold"><div className="bar-fill" style={{ width: `${(Math.min(wProg, WEEKLY_TARGET) / WEEKLY_TARGET) * 100}%` }} /></div>
            <div className="muted small">{Math.min(wProg, WEEKLY_TARGET)} / {WEEKLY_TARGET} Tage · <RewardText r={WEEKLY_REWARD} /></div>
          </div>
          <ClaimBtn id={weeklyClaimId(ws)} reward={WEEKLY_REWARD} ready={wProg >= WEEKLY_TARGET} claimed={profile.claims.includes(weeklyClaimId(ws))} />
        </div>
      </section>

      {almost.length > 0 && (
        <section>
          <h3 className="section-h">Fast geschafft</h3>
          <div className="quest-list">
            {almost.map(({ a, cur, goal, frac }) => (
              <div key={a.id} className="quest almost">
                <span className="quest-ico" aria-hidden="true">{a.icon}</span>
                <div className="quest-body">
                  <div className="quest-title">{a.title}</div>
                  <div className="bar"><div className="bar-fill" style={{ width: `${frac * 100}%` }} /></div>
                  <div className="muted small">Noch {goal - cur} bis: {a.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h3 className="section-h">Erfolge ({profile.achievements.length}/{ACHIEVEMENTS.length})</h3>
        <ul className="ach-grid">
          {ACHIEVEMENTS.map((a) => {
            const got = have.has(a.id)
            const [cur, goal] = a.progress(metrics)
            return (
              <li key={a.id} className={`ach ${got ? 'got' : ''}`}>
                <span className="ach-ico" aria-hidden="true">{got ? a.icon : '🔒'}</span>
                <span className="ach-title">{a.title}</span>
                <span className="muted small">{got ? 'Geschafft' : `${Math.min(cur, goal)}/${goal}`}</span>
              </li>
            )
          })}
        </ul>
      </section>

      {profile.chests.length === 0 && profile.claims.length === 0 && (
        <div className="bear-row">
          <Bear mood="think" size={72} />
          <div className="bubble">Erledige Aufgaben, hole dir Rubel und Truhen. Truhen gibt es nur als Belohnung – kaufen kannst du sie nicht.</div>
        </div>
      )}

      {loot && <ChestModal loot={loot} onClose={() => setLoot(null)} />}
    </div>
  )
}
