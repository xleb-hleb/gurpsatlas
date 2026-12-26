import { tr, statName } from "./i18n.ts"
export type Effect = { source: string; target: string; amount: number; perLevel: boolean }
export type Default = { name: string; modifier: number }
export type Requirement = {
  all?: boolean
  children?: Requirement[]
  names?: string[]
  label?: string
  not?: boolean
  min?: number
  max?: number
  count?: number
}
export type Entry = {
  cost?: number
  costFactors?: number[]
  name: string
  value: string
  damage: string
  defaults?: Default[]
  requires?: Requirement
  technique?: boolean
}
export const inactive = "(выкл.) "
export function activeName(value: string) {
  return value.startsWith(inactive) ? value.slice(inactive.length) : value
}
export function enabledName(value: string, enabled: boolean) {
  return (enabled ? "" : inactive) + activeName(value)
}
export function traitName(s: string) {
  return activeName(s).replace(/ · (?:ур|Lv)\. -?[\d.]+$/, "")
}
export function traitLevel(s: string) {
  return Number(s.match(/ · (?:ур|Lv)\. (-?[\d.]+)$/)?.[1] ?? 1)
}
export function modifiers(traits: string[], gear: string[], effects: Effect[]) {
  const values = new Map<string, number>()
  for (const effect of effects) {
    const source = [...traits, ...gear].find(
      (s) => !s.startsWith(inactive) && traitName(s) === traitName(effect.source)
    )
    if (!source) continue
    const amount = effect.amount * (effect.perLevel ? traitLevel(source) : 1)
    if (!Number.isFinite(amount)) throw Error(tr("Проверьте модификатор ") + effect.source)
    const target = activeName(effect.target)
    values.set(target, (values.get(target) ?? 0) + amount)
  }
  return values
}

export function requirementMet(rule: Requirement, levels: Map<string, number>): boolean {
  const test = (child: Requirement) => requirementMet(child, levels)
  let ok: boolean
  if (rule.children) ok = rule.all ? rule.children.every(test) : rule.children.some(test)
  else {
    const hits = (rule.names ?? []).filter((name) => {
      const level = levels.get(name)
      return level !== undefined && level >= (rule.min ?? -Infinity) && level <= (rule.max ?? Infinity)
    })
    ok = hits.length >= (rule.count ?? 1)
  }
  return rule.not ? !ok : ok
}
export function requirementLabel(rule: Requirement): string {
  const label = rule.children
    ? rule.children.map(requirementLabel).join(rule.all ? tr(" и ") : tr(" или "))
    : (rule.label || rule.names?.map(statName).join(" / ") || tr("условие GMentor")) +
      (rule.min !== undefined ? " ≥ " + rule.min : "") +
      (rule.max !== undefined ? " ≤ " + rule.max : "")
  return (rule.not ? tr("исключает ") : "") + label
}

export function training(value: string) {
  const match = value.toUpperCase().match(/^(ST|DX|IQ|HT|WILL|PER)\/(E|A|H|VH|W)@(\d+)$/)
  if (!match) return
  const [, attribute, difficulty, points] = match
  return { attribute, difficulty, points: Number(points) }
}

export function skillLevel(diff: string, points: number, stats: Record<string, number>) {
  const [base, difficulty] = diff.toUpperCase().split("/")
  const penalty: Record<string, number> = { E: 0, A: 1, H: 2, VH: 3, W: 3 }
  if (difficulty === "W") points /= 3
  if (points < 1 || !Object.hasOwn(stats, base) || !Object.hasOwn(penalty, difficulty)) return undefined
  return stats[base] - penalty[difficulty] + (points < 2 ? 0 : 1 + Math.floor(points / 4))
}

export function resolveLevels(
  entries: Entry[],
  stats: Record<string, number>,
  bonuses: Map<string, number>,
  evaluate: (value: string, key: string) => number
) {
  const base = new Map<string, number>()
  const byName = new Map<string, Entry>()
  const cache = new Map<Entry, number>()
  const pending = new Set<Entry>()
  for (const row of entries) {
    byName.set(activeName(row.name), row)
    const learned = training(row.value)
    if (!learned || row.name.startsWith(inactive)) continue
    const score = skillLevel(learned.attribute + "/" + learned.difficulty, learned.points, stats)
    if (score !== undefined) base.set(row.name, score)
  }
  function calculate(row: Entry): number {
    if (cache.has(row)) return cache.get(row)!
    if (pending.has(row)) throw Error(tr("Циклическая зависимость навыков — ") + row.name)
    pending.add(row)
    const learned = training(row.value)
    const reference = row.value.match(/^@(.+?)([+-]\d+)?$/)
    let result: number
    if (reference) {
      const parent = byName.get(reference[1])
      if (!parent) throw Error(tr("Нет базового навыка — ") + reference[1])
      result = calculate(parent) + Number(reference[2] ?? 0)
    } else if (learned) {
      const diff = learned.attribute + "/" + learned.difficulty
      let best = -Infinity,
        bestSkill = -Infinity
      for (const d of row.defaults ?? []) {
        const parent = byName.get(activeName(d.name))
        const source = row.technique && parent ? calculate(parent) : base.get(d.name)
        if (source !== undefined) bestSkill = Math.max(bestSkill, source + d.modifier)
        if (Object.hasOwn(stats, d.name)) best = Math.max(best, stats[d.name] + d.modifier)
      }
      best = Math.max(best, bestSkill)
      if (row.technique) result = best + Math.max(0, learned.points - (learned.difficulty === "H" ? 1 : 0))
      else if (!learned.points) result = best
      else {
        const first = skillLevel(diff, learned.difficulty === "W" ? 3 : 1, stats)!
        const delta = bestSkill - first
        const credit = delta < 0 ? 0 : delta === 0 ? 1 : delta === 1 ? 2 : 4 * (delta - 1)
        result = skillLevel(diff, learned.points + credit, stats) ?? best
      }
      if (!Number.isFinite(result))
        throw Error(row.name + tr(" — нет уровня по умолчанию. Укажите очки или фиксированный уровень."))
    } else result = evaluate(row.value, row.name)
    pending.delete(row)
    result += bonuses.get(activeName(row.name)) ?? 0
    cache.set(row, result)
    return result
  }
  return entries.map((row) => ({ name: row.name, value: String(calculate(row)), damage: row.damage }))
}
