import { uid } from "./uid.ts"
import type { QuickAction } from "./quick.ts"
import type { Faction, Relation } from "./relations.ts"
import { tr, term, locale, type Language } from "./i18n.ts"
import { record } from "./validation.ts"
import type { Table, Pack, Wave } from "./encounters.ts"
import type { Battle, Stance, Turn } from "./combat.ts"
import type { Sight } from "./geometry.ts"
import type { Instance } from "./sheet.ts"

export type Point = { x: number; y: number }
export type Leg = { group?: string; from: Point; to: Point; start: number; end: number }
export type Actor = {
  id: string
  name: string
  kind: "player" | "npc" | "enemy"
  portrait: string
  file: string
  sheetId: string
  origin: Point
  legs: Leg[]
  instance?: Instance
  quick?: (QuickAction | null)[]
  stance?: Stance
  size?: number
  secret?: boolean
}
export type Pin = { public?: boolean; id: string; name: string; point: Point; map: string; file: string }
export type House = {
  id: string
  name: string
  point: Point
  outside: string
  widthM: number
  zoom: number
  entry?: string
}
export type Scene = {
  houses?: House[]
  aspect?: number
  id: string
  name: string
  image: string
  widthKm: number
  waves?: Wave[]
  terrain?: string
  sight?: Sight
  battle?: Battle
  building: string
  actors: Actor[]
  pins: Pin[]
}
export type BoardCard = { id: string; title: string; text: string; file: string; map: string; at?: number }
export type Campaign = {
  language?: Language
  factions?: Faction[]
  relations?: Relation[]
  version: 1
  maps: Scene[]
  current: string
  minute: number
  epoch?: string
  tables?: Table[]
  packs?: Pack[]
  folderColors?: Record<string, string>
  pauseEvents?: boolean
  meetingMetres?: number
  cards?: BoardCard[]
  turns?: Record<string, Turn>
}

export function isCampaign(value: unknown): value is Campaign {
  if (
    !record(value) ||
    value.version !== 1 ||
    typeof value.current !== "string" ||
    !Number.isFinite(value.minute) ||
    !Array.isArray(value.maps)
  )
    return false
  return value.maps.every(
    (scene: unknown) =>
      record(scene) &&
      typeof scene.id === "string" &&
      typeof scene.name === "string" &&
      typeof scene.image === "string" &&
      typeof scene.widthKm === "number" &&
      scene.widthKm > 0 &&
      Array.isArray(scene.actors) &&
      Array.isArray(scene.pins) &&
      (scene.houses === undefined || Array.isArray(scene.houses))
  )
}

export function localDate() {
  const now = new Date()
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10)
}

// Use UTC for game days so DST changes in the host time zone never shift a journey.
export function calendarDate(epoch: string, days: number) {
  const date = new Date(epoch + "T00:00:00Z")
  if (!Number.isFinite(date.getTime()) || date.toISOString().split("T")[0] !== epoch)
    throw Error(tr("Проверьте дату"))
  date.setUTCDate(date.getUTCDate() + days)
  if (!Number.isFinite(date.getTime())) throw Error(tr("Дата выходит за пределы календаря"))
  return date.toISOString().split("T")[0]
}

export function stamp(data: Campaign, minute = data.minute, seconds = true) {
  if (minute > 9e10) return clock(minute, seconds)
  const date = calendarDate(data.epoch ?? localDate(), Math.floor(minute / 1440))
  const display = locale() === "en" ? date : date.replace(/^(\d+)-(\d\d)-(\d\d)$/, "$3.$2.$1")
  return display + " · " + clock(minute, seconds).split(" · ")[1]
}

export function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}

// Coordinates are fractions of the image width and height. Time is in campaign minutes.
export function position(actor: Actor, minute: number): Point {
  let point = actor.origin
  for (const leg of actor.legs) {
    if (minute < leg.start) break
    if (minute < leg.end) {
      const t = (minute - leg.start) / (leg.end - leg.start)
      return { x: leg.from.x + (leg.to.x - leg.from.x) * t, y: leg.from.y + (leg.to.y - leg.from.y) * t }
    }
    point = leg.to
  }
  return point
}

export function stopAt(actor: Actor, minute: number) {
  const here = position(actor, minute)
  actor.legs = actor.legs.filter((leg) => leg.start < minute)
  const last = actor.legs.at(-1)
  if (last && last.end > minute) {
    last.to = here
    last.end = minute
  }
}

export function plan(actors: Actor[], destination: Point, minute: number, widthKm: number, aspect: number) {
  const starts = actors.map((actor) => position(actor, minute))
  function displacement(axis: keyof Point) {
    const values = starts.map((p) => p[axis])
    const center = values.reduce((sum, v) => sum + v, 0) / values.length
    return clamp(destination[axis] - center, -Math.min(...values), 1 - Math.max(...values))
  }
  const dx = displacement("x")
  const dy = displacement("y")
  const km = Math.hypot(dx, dy / aspect) * widthKm
  return {
    km,
    apply(speed: number) {
      if (!(km > 0 && speed > 0 && Number.isFinite(speed))) throw Error(tr("Проверьте скорость и расстояние"))
      const end = minute + (60 * km) / speed
      const group = uid()
      actors.forEach((actor, i) => {
        stopAt(actor, minute)
        const from = starts[i]
        actor.legs.push({ group, start: minute, end, from, to: { x: from.x + dx, y: from.y + dy } })
      })
      return end
    }
  }
}

export function clock(minute: number, seconds = false) {
  const ticks = Math.floor(minute * 60 + 1e-6)
  const value = Math.floor(ticks / 60)
  const digits = (n: number) => String(n).padStart(2, "0")
  const time = digits(Math.floor(value / 60) % 24) + ":" + digits(value % 60)
  return (
    tr("День ") + (1 + Math.floor(value / 1440)) + " · " + time + (seconds ? ":" + digits(ticks % 60) : "")
  )
}

export function arrival(minute: number) {
  return Math.ceil(minute * 60 - 1e-6) / 60
}

export function travelTime(minutes: number) {
  const seconds = Math.max(1, Math.ceil(minutes * 60 - 1e-6))
  const units = [
    [Math.floor(seconds / 86400), tr("дн.")],
    [Math.floor(seconds / 3600) % 24, tr("ч")],
    [Math.floor(seconds / 60) % 60, tr("мин")],
    [seconds % 60, tr("с")]
  ]
  return units
    .filter(([n]) => n)
    .map((pair) => pair.join(" "))
    .join(" ")
}

export function darkness(minute: number) {
  return 0.54 * clamp(0.5 + 1.65 * Math.cos((minute * Math.PI) / 720), 0, 1)
}

export function check(total: number, target: number) {
  if (total <= 4 || (total === 5 && target >= 15) || (total === 6 && target >= 16)) return "Критический успех"
  if (total === 18 || (total === 17 && target <= 15) || total >= target + 10) return "Критический провал"
  if (total >= 17 || total > target) return "Провал"
  return "Успех"
}

export type DiceResult = {
  dice: number[]
  modifier: number
  total: number
  target?: number
  formula: string
}
export function rollDice(count: number, modifier: number, target?: number, random = Math.random): DiceResult {
  if (!Number.isInteger(count) || count < 1 || count > 100 || !Number.isSafeInteger(modifier))
    throw Error(tr("Введите от 1 до 100 кубиков и целую поправку"))
  const dice = Array.from({ length: count }, () => 1 + Math.floor(6 * random()))
  const sum = dice.reduce((a, b) => a + b, 0)
  const sign = modifier ? (modifier > 0 ? "+" : "") + modifier : ""
  return {
    dice,
    modifier,
    total: target === undefined ? sum + modifier : sum,
    target: target === undefined ? undefined : target + modifier,
    formula: count + "d6" + (target === undefined ? sign : "")
  }
}
export function rollText(result: DiceResult) {
  const faces = "[" + result.dice.join(" · ") + "]"
  if (result.target === undefined) return `${result.formula}  ${faces} = ${result.total}`
  return `${faces} = ${result.total} ${tr("против")} ${result.target} · ${term(check(result.total, result.target))}`
}
export function roll(count: number, modifier: number, target?: number) {
  return rollText(rollDice(count, modifier, target))
}
