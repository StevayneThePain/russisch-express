import { shopItems, type ShopItem } from '../content'
import type { QuestReward } from './quests'
import { MAX_FREEZES } from './streak'
import type { ChestKind, Profile } from './types'

/** Rubel, Laden und Truhen. Alles reine Funktionen: Profil rein, Profil raus. */

/** Eine Belohnung abholen. Gibt null zurück, wenn sie schon abgeholt wurde. */
export function claimReward(p: Profile, id: string, reward: QuestReward): Profile | null {
  if (p.claims.includes(id)) return null
  return {
    ...p,
    claims: [...p.claims, id],
    rubel: p.rubel + reward.rubel,
    chests: reward.chest ? [...p.chests, reward.chest] : p.chests,
  }
}

export const canBuy = (p: Profile, item: ShopItem) => !p.owned.includes(item.id) && p.rubel >= item.price

export function buyItem(p: Profile, item: ShopItem): Profile | null {
  if (!canBuy(p, item)) return null
  return { ...p, rubel: p.rubel - item.price, owned: [...p.owned, item.id] }
}

export function equipItem(p: Profile, item: ShopItem): Profile | null {
  if (!p.owned.includes(item.id)) return null
  const slot = item.kind
  return { ...p, equipped: { ...p.equipped, [slot]: item.id } }
}

export type Loot = {
  kind: ChestKind
  rubel: number
  item?: ShopItem
  freeze?: boolean
  /** Der Fund hätte nichts Neues gebracht und wurde in Rubel umgewandelt. */
  swapped?: boolean
}

const TABLE: Record<ChestKind, { rubel: [number, number]; item: number; freeze: number }> = {
  bronze: { rubel: [10, 25], item: 0.12, freeze: 0.06 },
  silber: { rubel: [25, 55], item: 0.3, freeze: 0.12 },
  gold: { rubel: [60, 120], item: 0.6, freeze: 0.25 },
}

export const CHEST_NAMES: Record<ChestKind, string> = { bronze: 'Bronze-Truhe', silber: 'Silber-Truhe', gold: 'Gold-Truhe' }

/** Die erste Truhe der Warteschlange öffnen. Truhen gibt es nur als Belohnung, nie für Geld. */
export function openChest(p: Profile, rng: () => number): { profile: Profile; loot: Loot } | null {
  const kind = p.chests[0]
  if (!kind) return null
  const t = TABLE[kind]
  let rubel = t.rubel[0] + Math.floor(rng() * (t.rubel[1] - t.rubel[0] + 1))
  const loot: Loot = { kind, rubel }
  let owned = p.owned
  let streak = p.streak
  const r = rng()
  if (r < t.item) {
    const free = shopItems.filter((i) => i.price > 0 && !p.owned.includes(i.id))
    if (free.length) {
      const item = free[Math.floor(rng() * free.length)]
      loot.item = item
      owned = [...owned, item.id]
    } else {
      loot.swapped = true
      rubel += 30
      loot.rubel = rubel
    }
  } else if (r < t.item + t.freeze && streak.freezes < MAX_FREEZES) {
    loot.freeze = true
    streak = { ...streak, freezes: streak.freezes + 1 }
  }
  return {
    profile: { ...p, chests: p.chests.slice(1), rubel: p.rubel + rubel, owned, streak, chestsOpened: p.chestsOpened + 1 },
    loot,
  }
}
