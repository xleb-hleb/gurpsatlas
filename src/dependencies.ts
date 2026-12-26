import { tr, statName } from "./i18n.ts"
import {
  activeName,
  inactive,
  requirementLabel,
  training,
  traitName,
  traitLevel,
  type Entry,
  type Requirement
} from "./rules.ts"
import { groups, type Instance, type Sheet } from "./sheet.ts"

export type Relation = { from: string; sources: string[]; to: string; detail: string; disabled: boolean }
export const range = (min: number, max: number) => (min === max ? String(min) : min + "–" + max)
export const signed = (n: number) => (n > 0 ? "+" + n : String(n))
export function readable(entry: Entry) {
  const skill = training(entry.value)
  if (skill) return skill.attribute + " / " + skill.difficulty + " · " + skill.points + tr(" очк.")
  return entry.value.replace(/^@/, "")
}
function requirementSources(req: Requirement): string[] {
  return req.children?.flatMap(requirementSources) ?? req.names ?? []
}
function formulaSources(formula: string) {
  return formula.match(/\b(ST|DX|IQ|HT|WILL|PER|HP|FP)\b|Скорость/g) ?? []
}

export function connections(sheet: Sheet, low: Instance, high: Instance, focus: string) {
  const links: Relation[] = []
  function add(from: string, to: string, detail: string, disabled = false, sources = [from]) {
    links.push({ from, to, detail, disabled, sources })
  }
  const items = [...sheet.traits, ...sheet.gear]
  for (const e of sheet.effects) {
    const item = items.find((t) => traitName(t) === e.source)
    const active = item && !item.startsWith(inactive)
    const level = traitLevel(item ?? "")
    const amount = e.perLevel
      ? signed(e.amount) + " × " + level + " = " + signed(e.amount * level)
      : signed(e.amount)
    add(e.source, activeName(e.target), active ? amount : tr("Отключено · ") + amount, !active)
  }
  const defaults: Record<string, string> = {
    ST: "10",
    DX: "10",
    IQ: "10",
    HT: "10",
    HP: "ST",
    FP: "HT",
    WILL: "IQ",
    PER: "IQ",
    Скорость: "(DX + HT) / 4",
    Ход: "Скорость",
    Уклонение: "Скорость + 3",
    DR: "0"
  }
  for (const [key, formula] of Object.entries(defaults)) {
    const raw = sheet.stats[key] || ""
    const from = raw.match(/^[+-]/) ? formula + " " + raw : raw || formula
    const sources = formulaSources(from)
    const display = sources.length ? from.replace(/Скорость/g, statName("Скорость")) : tr("База ") + from
    add(display, key, range(low.stats[key], high.stats[key]), false, sources)
  }
  const rows = groups.flatMap((g) => sheet.lists[g])
  for (const [i, entry] of rows.entries()) {
    const name = activeName(entry.name),
      disabled = entry.name.startsWith(inactive)
    const ref = entry.value.match(/^@(.+?)([+-]\d+)?$/)
    add(
      readable(entry),
      name,
      range(+low.rolls[i].value, +high.rolls[i].value),
      disabled,
      ref ? [ref[1]] : formulaSources(entry.value)
    )
    if (entry.requires) {
      const unmet = low.warnings.some((w) => w.startsWith(entry.name + tr(" — требуется ")))
      add(
        requirementLabel(entry.requires),
        name,
        unmet ? tr("Требование не выполнено") : tr("Требование выполнено"),
        unmet,
        requirementSources(entry.requires)
      )
    }
    for (const d of entry.defaults ?? [])
      add(d.name, name, tr("По умолчанию ") + signed(d.modifier), disabled)
  }
  if (!focus) return links
  // Follow each direction separately. A common parent doesn't make sibling skills dependent.
  const upstream = new Set([focus]),
    downstream = new Set([focus])
  for (const target of upstream) {
    for (const edge of links) if (edge.to === target) for (const key of edge.sources) upstream.add(key)
  }
  for (const source of downstream) {
    for (const edge of links) if (edge.sources.includes(source)) downstream.add(edge.to)
  }
  return links.filter((edge) => upstream.has(edge.to) || edge.sources.some((key) => downstream.has(key)))
}
