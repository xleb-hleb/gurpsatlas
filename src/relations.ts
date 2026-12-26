import { tr } from "./i18n.ts"

export type Faction = { id: string; name: string; notes: string }
export const kinds = { debt: "Долг", secret: "Секрет", reputation: "Репутация" } as const
export type Relation = {
  id: string
  from: string
  to: string
  kind: keyof typeof kinds
  at: number
  detail: string
  delta?: number
  settledAt?: number
}

export function validateRelation(entry: Relation, factions: Faction[]) {
  if (entry.from === entry.to || ![entry.from, entry.to].every((id) => factions.some((f) => f.id === id)))
    throw Error(tr("Выберите две разные фракции"))
  if (!Number.isFinite(entry.at) || entry.at < 0) throw Error(tr("Эта дата раньше первого дня кампании"))
  if (!entry.detail.trim()) throw Error(tr("Укажите подробности"))
  if (entry.kind === "reputation" && (!entry.delta || !Number.isInteger(entry.delta)))
    throw Error(tr("Укажите ненулевое изменение"))
  if (entry.settledAt !== undefined && entry.settledAt < entry.at)
    throw Error(tr("Нельзя погасить долг раньше его появления"))
}

// A settlement is a second event. Rewinding time restores the outstanding debt.
export function relationLog(entries: Relation[], now: number, future = false) {
  const events: { entry: Relation; at: number; settlement: boolean }[] = []
  for (const entry of entries) {
    if (future || entry.at <= now) events.push({ entry, at: entry.at, settlement: false })
    if (entry.settledAt !== undefined && (future || entry.settledAt <= now))
      events.push({ entry, at: entry.settledAt, settlement: true })
  }
  return events.sort((a, b) => b.at - a.at || Number(b.settlement) - Number(a.settlement))
}

export function relationState(entries: Relation[], now: number) {
  const reputation = new Map<string, { from: string; to: string; delta: number }>()
  const active: Relation[] = []
  for (const entry of entries) {
    const { from, to, kind, at, settledAt } = entry
    if (at > now) continue
    if (kind === "reputation") {
      const key = JSON.stringify([from, to])
      const pair = reputation.get(key) ?? { from, to, delta: 0 }
      pair.delta += entry.delta ?? 0
      reputation.set(key, pair)
    } else if (settledAt === undefined || settledAt > now) active.push(entry)
  }
  return { active, reputation: [...reputation.values()] }
}
