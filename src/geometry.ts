import type { Point } from "./model.ts"
export type Patch = { reveal: boolean; points: Point[] }
export type Sight = { grid?: boolean; snap?: boolean; mask?: Patch[] }
export type Measure = {
  from: Point
  to: Point
  kind: "ruler" | "radius" | "cone"
  angle?: number
  actor?: string
}
export type Camera = { x: number; y: number; zoom: number }
export type Frame = { left: number; top: number; width: number; height: number }
export function frame(w: number, h: number, aspect: number, camera: Camera) {
  const width = Math.min(w, h * aspect) * camera.zoom,
    height = width / aspect
  return { width, height, left: w / 2 - camera.x * width, top: h / 2 - camera.y * height }
}
export function project(f: Frame, p: Point) {
  return { x: f.left + f.width * p.x, y: f.top + f.height * p.y }
}
export function metres(a: Point, b: Point, widthKm: number, aspect: number) {
  return Math.hypot(b.x - a.x, (b.y - a.y) / aspect) * widthKm * 1000
}
export function tokenDiameter(pixels: number) {
  // Only shrink pieces for tactical scales. Icons stay easy to find on a world map.
  return pixels < 8 ? 32 : Math.min(46, Math.max(18, Math.round(pixels * 0.86)))
}
export function scaleStep(pxPerMetre: number) {
  if (pxPerMetre >= 14) return 1
  const power = 10 ** Math.floor(Math.log10(14 / pxPerMetre))
  return [1, 2, 5, 10].find((n) => n * power * pxPerMetre >= 14)! * power
}

export const rowHeight = Math.sqrt(3) / 2
export function snap(p: Point, widthKm: number, aspect: number) {
  const w = widthKm * 1000,
    h = w / aspect,
    x = p.x * w,
    y = p.y * h
  let best = Infinity,
    result = p
  const closest = Math.round(y / rowHeight)
  for (let row = closest - 1; row <= closest + 1; row++) {
    const offset = (row % 2) / 2
    const cx = Math.round(x - offset) + offset,
      cy = row * rowHeight
    const dist = Math.hypot(cx - x, cy - y)
    if (dist < best && cx >= 0 && cx <= w && cy >= 0 && cy <= h) {
      best = dist
      result = { x: cx / w, y: cy / h }
    }
  }
  return result
}
export function groupDelta(points: Point[], delta: Point) {
  function axis(key: "x" | "y") {
    const values = points.map((p) => p[key])
    return Math.max(-Math.min(...values), Math.min(1 - Math.max(...values), delta[key]))
  }
  return { x: axis("x"), y: axis("y") }
}
export function inside(p: Point, points: Point[]) {
  let hit = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i],
      b = points[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit
  }
  return hit
}
export function visible(p: Point, mask: Patch[]) {
  for (let i = mask.length - 1; i >= 0; i--) if (inside(p, mask[i].points)) return mask[i].reveal
  return false
}
export const whole = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 }
]
