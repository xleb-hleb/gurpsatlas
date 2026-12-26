import { tr } from "./i18n.ts"
import type { Point, Scene } from "./model"
import { scaleStep, rowHeight, project, metres, type Frame, type Patch, type Measure } from "./geometry"
export type Tool = "hand" | "ruler" | "radius" | "cone" | "reveal" | "hide"
export function canvasContext(canvas: HTMLCanvasElement, w: number, h: number) {
  const ratio = Math.min(2, canvas.ownerDocument.defaultView?.devicePixelRatio ?? 1)
  const width = Math.round(w * ratio),
    height = Math.round(h * ratio)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const ctx = canvas.getContext("2d")!
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, w, h)
  return ctx
}

export function grid(ctx: CanvasRenderingContext2D, f: Frame, map: Scene) {
  const scale = f.width / (map.widthKm * 1000),
    step = scaleStep(scale)
  const dx = step * scale,
    dy = dx * rowHeight,
    r = dx / Math.sqrt(3)
  const w = ctx.canvas.clientWidth,
    h = ctx.canvas.clientHeight
  ctx.save()
  ctx.beginPath()
  ctx.rect(f.left, f.top, f.width, f.height)
  ctx.clip()
  ctx.beginPath()
  const start = Math.max(0, Math.floor(-f.top / dy) - 1),
    end = Math.ceil((Math.min(h, f.top + f.height) - f.top) / dy) + 1
  const first = Math.max(-1, Math.floor(-f.left / dx) - 1),
    last = Math.ceil((Math.min(w, f.left + f.width) - f.left) / dx) + 1
  for (let row = start; row <= end; row++) {
    const y = f.top + row * dy
    for (let col = first; col <= last; col++) {
      const x = f.left + (col + (row % 2) / 2) * dx
      ctx.moveTo(x - dx / 2, y + r / 2)
      ctx.lineTo(x - dx / 2, y - r / 2)
      ctx.lineTo(x, y - r)
      ctx.lineTo(x + dx / 2, y - r / 2)
    }
  }
  ctx.lineWidth = 2
  ctx.strokeStyle = "rgba(0,10,20,.32)"
  ctx.stroke()
  ctx.lineWidth = 0.85
  ctx.strokeStyle = "rgba(248,246,226,.58)"
  ctx.stroke()
  ctx.restore()
  return step
}

function path(ctx: CanvasRenderingContext2D, f: Frame, points: Point[]) {
  ctx.beginPath()
  for (const [i, p] of points.entries()) {
    const { x, y } = project(f, p)
    if (i) ctx.lineTo(x, y)
    else ctx.moveTo(x, y)
  }
  ctx.closePath()
}

// Draw on a transparent surface. Clearing a hole must never erase the GM's map.
export function fog(ctx: CanvasRenderingContext2D, f: Frame, mask: Patch[], opacity: number) {
  ctx.save()
  ctx.fillStyle = "rgba(5,10,18," + opacity + ")"
  ctx.fillRect(f.left, f.top, f.width, f.height)
  for (const patch of mask) {
    path(ctx, f, patch.points)
    ctx.globalCompositeOperation = "destination-out"
    ctx.fill("evenodd")
    if (!patch.reveal) {
      ctx.globalCompositeOperation = "source-over"
      ctx.fill("evenodd")
    }
  }
  ctx.restore()
}
export function draft(ctx: CanvasRenderingContext2D, f: Frame, points: Point[], show: boolean) {
  ctx.save()
  ctx.strokeStyle = show ? "#7af5ce" : "#ff896f"
  ctx.fillStyle = show ? "#7af5ce33" : "#ff896f33"
  path(ctx, f, points)
  ctx.fill("evenodd")
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = ctx.strokeStyle
  for (const pt of points) {
    const { x, y } = project(f, pt)
    ctx.beginPath()
    ctx.arc(x, y, 4, 0, 2 * Math.PI)
    ctx.fill()
  }
  ctx.restore()
}

export const lengthLabel = (m: number) =>
  m < 1000 ? +m.toFixed(2) + tr(" м") : +(m / 1000).toFixed(3) + tr(" км")
export function measure(ctx: CanvasRenderingContext2D, f: Frame, map: Scene, mark: Measure) {
  const a = project(f, mark.from),
    b = project(f, mark.to),
    r = Math.hypot(b.x - a.x, b.y - a.y)
  const theta = Math.atan2(b.y - a.y, b.x - a.x)
  const half = ((mark.angle ?? 120) * Math.PI) / 360
  const value = metres(mark.from, mark.to, map.widthKm, f.width / f.height)
  ctx.save()
  ctx.lineWidth = 2
  ctx.strokeStyle = "#ffdb87"
  ctx.fillStyle = "#ffbc432b"
  ctx.shadowColor = "#12171e"
  ctx.shadowBlur = 3
  ctx.beginPath()
  if (mark.kind === "cone") {
    ctx.moveTo(a.x, a.y)
    ctx.arc(a.x, a.y, r, theta - half, theta + half)
    ctx.closePath()
  } else if (mark.kind === "radius") ctx.arc(a.x, a.y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  ctx.lineTo(b.x, b.y)
  ctx.stroke()
  ctx.fillStyle = "#ffdb87"
  for (const pt of [a, b]) {
    ctx.beginPath()
    ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2)
    ctx.fill()
  }
  const caption =
    (mark.kind === "radius" ? "R · " : mark.kind === "cone" ? (mark.angle ?? 120) + "° · " : "") +
    lengthLabel(value)
  ctx.font = "bold 13px Segoe UI, sans-serif"
  const w = ctx.measureText(caption).width + 18
  const x = Math.max(0, Math.min(ctx.canvas.clientWidth - w, b.x + 9)),
    y = Math.max(1, Math.min(ctx.canvas.clientHeight - 27, b.y - 32))
  ctx.fillStyle = "#14232d"
  ctx.beginPath()
  if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, 26, 6)
  else ctx.rect(x, y, w, 26)
  ctx.fill()
  ctx.fillStyle = "#ffdb87"
  ctx.fillText(caption, x + 9, y + 18)
  ctx.restore()
}
