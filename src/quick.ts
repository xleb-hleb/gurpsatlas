import type { Actor } from "./model.ts"
import { checkStats } from "./combat.ts"
import { activeName, inactive } from "./rules.ts"
import { statName, tr } from "./i18n.ts"
import { damageDice } from "./sheet.ts"

export type QuickAction =
  | { source: "sheet"; key: string }
  | { source: "custom"; name: string; target: number }
  | { source: "damage"; name: string; dice: string }

export type QuickRoll = { name: string } & ({ target: number } | { dice: string })

// Save the binding, never a translated label or a sampled skill level.
export function sheetRolls(actor: Actor) {
  const available = new Map<string, QuickRoll>()
  if (!actor.instance) return available
  for (const key of checkStats) {
    const target = actor.instance.stats[key]
    if (Number.isFinite(target)) available.set("stat:" + key, { name: statName(key), target })
  }
  // An attack and its governing skill may have identical names. Count disabled rows too
  // so toggling an entry cannot silently redirect a shortcut to a different roll.
  const seen = new Map<string, number>()
  for (const row of actor.instance.rolls) {
    const raw = activeName(row.name)
    const n = (seen.get(raw) ?? 0) + 1
    seen.set(raw, n)
    if (row.name.startsWith(inactive)) continue
    const suffix = n === 1 ? "" : String(n)
    const name = n === 1 ? raw : raw + " (" + n + ")"
    const key = suffix + ":" + raw
    if (Number.isFinite(+row.value)) available.set("check" + key, { name, target: +row.value })
    if (row.damage) available.set("damage" + key, { name, dice: row.damage })
  }
  return available
}

export function quickRoll(actor: Actor, action: QuickAction) {
  return action.source === "sheet" ? sheetRolls(actor).get(action.key) : action
}

export function customRoll(name: string, value: string, damage: boolean): QuickAction {
  name = name.trim()
  if (!name) throw Error(tr("Введите название действия"))
  if (damage) {
    damageDice(value)
    return { source: "damage", name, dice: value.trim() }
  }
  if (!/^-?\d{1,4}$/.test(value.trim())) throw Error(tr("Введите целый уровень от −9999 до 9999"))
  return { source: "custom", name, target: Number(value) }
}
