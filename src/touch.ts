import type { Point } from "./model.ts"

export const touchSlop = 9
export const holdMs = 520

const controls = ".ga-tools,.ga-floors,.ga-guide,.ga-instruments,.ga-drop-hint"
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

// The normal pointer handlers still own one-finger pans and token drags.
// A second finger or a hold consumes the rest of that gesture, including the final click.
export function touchMap(
  stage: HTMLElement,
  enabled: () => boolean,
  cancelDrag: () => void,
  zoom: (factor: number, from: Point, to: Point) => void
) {
  const view = stage.ownerDocument.defaultView!
  const fingers = new Map<number, Point>()
  let start: Point | undefined
  let held: number | undefined
  let consumed = false
  let blockClick = false
  let lastTouch = -Infinity

  function clearHold() {
    if (held !== undefined) view.clearTimeout(held)
    held = undefined
  }
  function consume() {
    clearHold()
    if (!consumed) cancelDrag()
    consumed = true
    blockClick = true
  }
  const point = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY })
  const block = (e: Event) => {
    e.stopImmediatePropagation()
    if (e.cancelable) e.preventDefault()
  }
  // Swipes on the map belong to the atlas, not to the surrounding drawer.
  stage.addEventListener("touchstart", (e) => e.stopPropagation(), { passive: true })
  stage.addEventListener(
    "pointerdown",
    (e) => {
      if (!fingers.size) blockClick = false
      if (e.pointerType !== "touch") return
      const target = e.target as HTMLElement
      if (target.closest(controls)) return
      lastTouch = performance.now()
      if (!enabled() && !fingers.size) {
        if (!e.isPrimary) block(e)
        return
      }
      fingers.set(e.pointerId, point(e))
      if (fingers.size > 1) {
        consume()
        stage.setPointerCapture(e.pointerId)
        block(e)
        return
      }
      consumed = false
      start = point(e)
      const item = target.closest<HTMLElement>(".ga-token,.ga-house,.ga-pin") ?? stage
      held = view.setTimeout(() => {
        if (!item.isConnected || !enabled() || fingers.size !== 1) return
        consume()
        item.dispatchEvent(
          new view.MouseEvent("contextmenu", {
            clientX: e.clientX,
            clientY: e.clientY,
            button: 2,
            view,
            bubbles: true,
            cancelable: true
          })
        )
      }, holdMs)
    },
    true
  )
  stage.addEventListener(
    "pointermove",
    (e) => {
      if (!fingers.has(e.pointerId)) return
      const next = point(e)
      if (start && distance(next, start) >= touchSlop) {
        clearHold()
        blockClick = true
      }
      if (fingers.size === 2) {
        const [a, b] = fingers.values()
        fingers.set(e.pointerId, next)
        const [c, d] = fingers.values()
        const before = distance(a, b),
          after = distance(c, d)
        if (before > 8 && after > 8) zoom(after / before, middle(a, b), middle(c, d))
      } else fingers.set(e.pointerId, next)
      if (consumed) block(e)
    },
    true
  )
  const finish = (e: PointerEvent) => {
    if (!fingers.delete(e.pointerId)) return
    lastTouch = performance.now()
    clearHold()
    if (e.type === "pointercancel") consume()
    if (consumed) block(e)
    if (!fingers.size) start = undefined
  }
  stage.addEventListener("pointerup", finish, true)
  stage.addEventListener("pointercancel", finish, true)
  stage.addEventListener("lostpointercapture", finish, true)
  stage.addEventListener(
    "click",
    (e) => {
      if (blockClick && e.detail > 0 && !(e.target as Element).closest(controls)) block(e)
    },
    true
  )
  // Suppress a second menu generated natively by some WebViews after a hold.
  stage.addEventListener(
    "contextmenu",
    (e) => {
      if (e.isTrusted && (fingers.size || performance.now() - lastTouch < 700)) block(e)
    },
    true
  )
  return clearHold
}
