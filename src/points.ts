import { attributeValues, groups, type Sheet, type TraitPrice, type Entry } from "./sheet.ts"
import { activeName, training, traitLevel } from "./rules.ts"
import { tr, statName, term } from "./i18n.ts"

export function traitCost(name: string, price?: TraitPrice | null) {
  if (!price) return undefined
  const raw = Number((price.base + price.perLevel * traitLevel(name)).toFixed(8))
  return price.roundDown ? Math.floor(raw) : Math.ceil(raw)
}

// Training levels depend on full points even when a template pays part of the price.
export function entryCost(entry: Entry) {
  const skill = training(entry.value)
  if (!skill) return entry.cost
  return (entry.costFactors ?? []).reduce((cost, factor) => Math.round(cost * factor), skill.points)
}

export function budget(sheet: Sheet) {
  const max = sheet.profile.Очки?.trim()
  const limit = max ? Number(max) : undefined
  const missing: string[] = []
  const costs: { name: string; points: number }[] = []
  let spent = 0
  function charge(name: string, points: number) {
    if (!points) return
    costs.push({ name, points })
    spent += points
  }
  // Prices follow purchased stats. A temporary ST bonus must not buy ST or refund HP.
  const s = attributeValues(sheet, () => 0).stats
  const upper = attributeValues(sheet, () => 1 - Number.EPSILON).stats
  const ranged = Object.keys(s).some((k) => s[k] !== upper[k])
  for (const [k, rate] of Object.entries({ ST: 10, DX: 20, IQ: 20, HT: 10 })) charge(k, (s[k] - 10) * rate)
  charge("HP", (s.HP - s.ST) * 2)
  charge("FP", (s.FP - s.HT) * 3)
  charge("WILL", (s.WILL - s.IQ) * 5)
  charge("PER", (s.PER - s.IQ) * 5)
  const speed = s.Скорость
  const speedDelta = speed - (s.DX + s.HT) / 4
  if (Number.isInteger(speedDelta * 4)) charge(statName("Скорость"), speedDelta * 20)
  else missing.push(statName("Скорость") + " · " + tr("Значение должно быть кратно 0,25"))
  charge(statName("Ход"), (s.Ход - Math.floor(speed)) * 5)
  const dodge = s.Уклонение - (Math.floor(speed) + 3)
  if (dodge < 0) missing.push(statName("Уклонение"))
  else charge(statName("Уклонение"), dodge * 15)
  if (s.DR < 0) missing.push("DR")
  else charge("DR", s.DR * 5)
  for (const group of groups) {
    let points = 0
    for (const entry of sheet.lists[group]) {
      const cost = entryCost(entry) ?? (group === "Атаки" ? 0 : undefined)
      if (cost === undefined) missing.push(activeName(entry.name) || term(group))
      else points += cost
    }
    charge(term(group), points)
  }
  let positive = 0,
    negative = 0
  sheet.traits.forEach((name, i) => {
    const cost = traitCost(name, sheet.traitPrices?.[i])
    if (cost === undefined) missing.push(activeName(name) || tr("Черты"))
    else if (cost > 0) positive += cost
    else negative += cost
  })
  charge(tr("Преимущества"), positive)
  charge(tr("Недостатки"), negative)
  charge(tr("Прочие расходы"), sheet.adjustment ?? 0)
  const valid = limit === undefined || Number.isSafeInteger(limit)
  const left = limit === undefined || !valid ? undefined : limit - spent
  return { limit, spent, left, valid, missing, costs, ranged }
}

export function validateCosts(sheet: Sheet) {
  const max = sheet.profile.Очки?.trim()
  if (
    (max && !Number.isSafeInteger(Number(max))) ||
    (sheet.adjustment !== undefined && !Number.isSafeInteger(sheet.adjustment)) ||
    sheet.traitPrices?.some((p) => p && (!Number.isFinite(p.base) || !Number.isFinite(p.perLevel))) ||
    groups.some((group) =>
      sheet.lists[group].some((entry) => entry.cost !== undefined && !Number.isSafeInteger(entry.cost))
    )
  )
    throw Error(tr("Укажите целое число очков"))
}
