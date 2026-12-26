import { tr, term } from "./i18n.ts"
import { arrive } from "./encounters.ts"
import { check, position, stopAt, type Actor, type Scene, type Point, type Campaign } from "./model.ts"
import { inactive } from "./rules.ts"

export type EffectTimer = { name: string; remaining?: number }
export type Stance = { maneuver: string; posture: string; effects: EffectTimer[] }
export type Adjustment = { name: string; value: number; on: boolean }
export type Turn = { actor: string; round: number }
export type Strike = { actor: string; before: number; after: number; description: string }
export type Battle = { adjustments?: Adjustment[]; last?: Strike; log?: string[] }
export const maneuvers = [
  "Без манёвра",
  "Бездействие",
  "Движение",
  "Смена позы",
  "Прицеливание",
  "Оценка",
  "Атака",
  "Финт",
  "Тотальная атака",
  "Движение и атака",
  "Тотальная защита",
  "Концентрация",
  "Подготовка",
  "Ожидание"
]
export const postures = ["Стоя", "На коленях", "Сидя", "На четвереньках", "Лёжа", "На спине"]
export function stance(a: Actor): Stance {
  return a.stance ?? { maneuver: maneuvers[0], posture: postures[0], effects: [] }
}
export function labels(a: Actor) {
  const s = stance(a)
  return [
    s.maneuver === maneuvers[0] ? "" : term(s.maneuver),
    s.posture === postures[0] ? "" : term(s.posture),
    a.instance?.status,
    ...s.effects.map((e) => e.name + (e.remaining ? " · " + e.remaining : ""))
  ]
    .filter(Boolean)
    .join(" / ")
}
export function record(map: Scene, entry: string) {
  const b = (map.battle ??= {})
  b.log = [entry, ...(b.log ?? [])].slice(0, 40)
}
export function order(map: Scene) {
  return [...map.actors].sort(
    (a, b) =>
      (b.instance?.initiative ?? 0) - (a.instance?.initiative ?? 0) ||
      (b.instance?.stats.DX ?? 0) - (a.instance?.stats.DX ?? 0)
  )
}
export function turnOf(data: Campaign, map: Scene): Turn {
  return ((data.turns ??= {})[map.id] ??= { actor: "", round: 1 })
}
export function advance(data: Campaign, map: Scene) {
  const turn = turnOf(data, map),
    actors = order(map)
  if (!actors.length) return
  const i = actors.findIndex((a) => a.id === turn.actor)
  const wrap = i === actors.length - 1
  if (wrap) {
    turn.round++
    for (const wave of map.waves ?? []) {
      if (--wave.delay > 0) continue
      arrive(map, wave)
      record(map, wave.name + tr(" · подкрепление · ") + wave.actors.length)
    }
  }
  const next = wrap ? order(map)[0] : actors[i + 1]
  turn.actor = next.id
  if (next.stance && i >= 0) {
    next.stance.maneuver = maneuvers[0]
    next.stance.effects = next.stance.effects.filter((e) => {
      if (e.remaining === undefined || --e.remaining > 0) return true
      record(map, next.name + tr(" · снято «") + e.name + "»")
      return false
    })
  }
  return next
}
export function resetTurns(data: Campaign, map: Scene) {
  Object.assign(turnOf(data, map), { actor: "", round: 1 })
  for (const a of map.actors) if (a.stance) a.stance.maneuver = maneuvers[0]
}

export function adjustments(map: Scene) {
  return (
    map.battle?.adjustments ??
    ["Освещение", "Дистанция", "Укрытие", "Ранения"].map((name) => ({ name, value: 0, on: false }))
  )
}
export function sum(items: Adjustment[]) {
  return items.reduce((total, x) => total + (x.on ? x.value : 0), 0)
}
export const checkStats = ["PER", "WILL", "ST", "DX", "IQ", "HT", "Уклонение"]
export function checks(actor: Actor) {
  const values = new Map<string, number>()
  const s = actor.instance
  if (s) {
    for (const k of checkStats) if (Number.isFinite(s.stats[k])) values.set(k, s.stats[k])
    for (const row of s.rolls) if (!row.name.startsWith(inactive)) values.set(row.name, +row.value)
  }
  return values
}
export function testRoll(base: number, mod: number, random = Math.random) {
  const dice = Array.from({ length: 3 }, () => Math.floor(random() * 6) + 1)
  const total = dice.reduce((a, b) => a + b),
    target = base + mod
  return { dice, total, target, margin: target - total, outcome: check(total, target) }
}
export const areas = [
  "Торс",
  "Жизненно важные органы",
  "Череп",
  "Шея",
  "Рука",
  "Нога",
  "Кисть",
  "Стопа"
] as const
export const damageTypes = {
  cr: "Дробящий",
  cut: "Режущий",
  imp: "Колющий",
  "pi-": "Малый пробивной",
  pi: "Пробивной",
  "pi+": "Крупный пробивной",
  "pi++": "Огромный пробивной",
  burn: "Ожог",
  cor: "Коррозия",
  tox: "Токсический"
}
export type Damage = keyof typeof damageTypes
export type Area = (typeof areas)[number]
export function injury(raw: number, dr: number, kind: Damage, area: Area, hp: number) {
  let factor = { cr: 1, cut: 1.5, imp: 2, "pi-": 0.5, pi: 1, "pi+": 1.5, "pi++": 2, burn: 1, cor: 1, tox: 1 }[
    kind
  ]
  let cap = Infinity
  if (area === "Череп" && kind !== "tox") {
    factor = 4
    dr += 2
  }
  if (area === "Жизненно важные органы" && (kind === "imp" || kind.startsWith("pi"))) factor = 3
  if (area === "Шея") {
    if (kind === "cut") factor = 2
    if (kind === "cr" || kind === "cor") factor = 1.5
  }
  if (["Рука", "Нога", "Кисть", "Стопа"].includes(area)) {
    if (["imp", "pi+", "pi++"].includes(kind)) factor = 1
    cap = Math.floor(hp / (area === "Кисть" || area === "Стопа" ? 3 : 2)) + 1
  }
  const through = Math.max(0, raw - dr)
  const loss = through ? Math.min(cap, Math.max(1, Math.floor(through * factor))) : 0
  return { dr, through, factor, cap, loss }
}
export function applyStrike(map: Scene, target: Actor, loss: number, description: string) {
  if (!target.instance || !map.actors.includes(target) || !Number.isInteger(loss) || loss < 0)
    throw Error(tr("Проверьте цель и урон"))
  const before = target.instance.hp
  target.instance.hp -= loss
  if (loss) (map.battle ??= {}).last = { actor: target.id, before, after: target.instance.hp, description }
  record(map, description)
}
export function undoStrike(map: Scene) {
  const hit = map.battle?.last
  if (!hit) return
  const state = map.actors.find((a) => a.id === hit.actor)?.instance
  if (!state || state.hp !== hit.after)
    throw Error(tr("HP цели уже изменились или жетон удалён. Отмена недоступна."))
  state.hp = hit.before
  delete map.battle!.last
  record(map, tr("Отменено · ") + hit.description)
}

// Preserve earlier travel. All drags at the same instant share a single zero-duration leg.
export function relocate(actor: Actor, at: number, destination: Point) {
  const start = position(actor, at)
  const previous = actor.legs.find((leg) => leg.start === at && leg.end === at)
  stopAt(actor, at)
  actor.legs.push({ start: at, end: at, from: previous?.from ?? start, to: destination })
}
