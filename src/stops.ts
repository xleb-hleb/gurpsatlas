import type { Scene, Point, Campaign } from "./model.ts"

export type Stop = {
  at: number
  kind: "Встреча" | "Прибытие" | "Срок задания" | "Событие" | "Сцена"
  title: string
  map: string
  file?: string
  point?: Point
}
type Motion = {
  name: string
  from: Point
  to: Point
  start: number
  end: number
  members: number
  group?: string
}
type Appointment = {
  title: string
  start: number
  end: number
  status: string
  kind: string
  map: string
  file?: { path: string }
}

function movingPieces(scene: Scene) {
  const mobile = new Map<string, Motion>()
  const waiting: Motion[] = []
  for (const [index, actor] of scene.actors.entries()) {
    let here = actor.origin,
      at = 0
    function wait(end: number) {
      if (end > at) waiting.push({ name: actor.name, from: here, to: here, start: at, end, members: 1 })
    }
    for (const leg of actor.legs) {
      wait(leg.start)
      if (leg.end > leg.start) {
        const key = JSON.stringify([leg.group ?? index, leg.start, leg.end])
        const prior = mobile.get(key)
        if (!prior) mobile.set(key, { ...leg, name: actor.name, members: 1 })
        else {
          prior.members++
          prior.name += ", " + actor.name
          for (const k of ["from", "to"] as const) {
            const a = prior[k],
              b = leg[k]
            prior[k] = { x: a.x + (b.x - a.x) / prior.members, y: a.y + (b.y - a.y) / prior.members }
          }
        }
      }
      at = leg.end
      here = leg.to
    }
    wait(Infinity)
  }
  return { moving: [...mobile.values()], waiting }
}

function sample(m: Motion, t: number) {
  const f = (t - m.start) / (m.end - m.start)
  return { x: m.from.x + (m.to.x - m.from.x) * f, y: m.from.y + (m.to.y - m.from.y) * f }
}

// Minimise the squared distance between the moving centres during their common time interval.
function meeting(a: Motion, b: Motion, map: Scene, threshold: number): Stop | undefined {
  const start = Math.max(a.start, b.start),
    end = Math.min(a.end, b.end)
  if (end <= start || (a.group && a.group === b.group)) return
  const aspect = map.aspect ?? 1
  const a0 = sample(a, start),
    b0 = sample(b, start),
    a1 = sample(a, end),
    b1 = sample(b, end)
  const x = a0.x - b0.x,
    y = (a0.y - b0.y) / aspect
  const dx = a1.x - b1.x - x,
    dy = (a1.y - b1.y) / aspect - y
  const norm = dx * dx + dy * dy
  if (norm < 1e-24) return
  const fraction = Math.min(1, -(x * dx + y * dy) / norm)
  if (
    fraction <= 1e-10 ||
    Math.hypot(x + dx * fraction, y + dy * fraction) * map.widthKm * 1000 > threshold + 1e-8
  )
    return
  const at = start + (end - start) * fraction
  const first = sample(a, at),
    second = sample(b, at)
  return {
    at,
    kind: "Встреча",
    title: a.name + " ↔ " + b.name,
    map: map.id,
    point: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }
  }
}

export function timelineStops(data: Campaign, rows: Appointment[]) {
  const result: Stop[] = []
  if (data.pauseEvents === false) return result
  for (const r of rows) {
    if (!r.file || r.status === "Готово" || r.status === "Отменено") continue
    const common = { title: r.title, map: r.map, file: r.file.path }
    if (r.kind === "Задание") result.push({ ...common, kind: "Срок задания", at: r.end })
    else if (r.kind === "Сцена" || r.kind === "Событие") result.push({ ...common, kind: r.kind, at: r.start })
  }
  for (const map of data.maps) {
    const { moving, waiting } = movingPieces(map)
    for (const [i, a] of moving.entries()) {
      result.push({ at: a.end, kind: "Прибытие", title: a.name, map: map.id, point: a.to })
      const compare = (b: Motion) => {
        const crossing = meeting(a, b, map, data.meetingMetres ?? 1)
        if (crossing) result.push(crossing)
      }
      for (let j = i + 1; j < moving.length; j++) compare(moving[j])
      for (const stationary of waiting) compare(stationary)
    }
  }
  return result.sort((a, b) => a.at - b.at)
}

export function nextStops(stops: Stop[], from: number, to: number) {
  const direction = Math.sign(to - from)
  const eps = 1e-8
  const inRange = (s: Stop) => direction * (s.at - from) > eps && direction * (to - s.at) >= -eps
  const first = direction > 0 ? stops.find(inRange) : [...stops].reverse().find(inRange)
  return first ? stops.filter((s) => Math.abs(s.at - first.at) < eps) : []
}
