import test from "node:test"
import assert from "node:assert/strict"
import { touchMap, holdMs, touchSlop } from "../src/touch.ts"
import { uid } from "../src/uid.ts"

function surface() {
  const menus = [],
    pinches = [],
    timers = new Map()
  let cancelled = 0,
    next = 0
  class Mouse extends Event {
    constructor(type, props) {
      super(type, props)
      this.clientX = props.clientX
      this.clientY = props.clientY
    }
  }
  const stage = Object.assign(new EventTarget(), {
    ownerDocument: {
      defaultView: {
        MouseEvent: Mouse,
        setTimeout(fn, ms) {
          timers.set(++next, { fn, ms })
          return next
        },
        clearTimeout(id) {
          timers.delete(id)
        }
      }
    },
    isConnected: true,
    closest() {
      return null
    },
    setPointerCapture() {}
  })
  const dispose = touchMap(
    stage,
    () => true,
    () => cancelled++,
    (...args) => pinches.push(args)
  )
  stage.addEventListener("contextmenu", (e) => menus.push([e.clientX, e.clientY]))
  function send(type, id = 1, x = 50, y = 75, pointerType = "touch") {
    const e = Object.assign(new Event(type, { cancelable: true }), {
      pointerType,
      pointerId: id,
      clientX: x,
      clientY: y,
      detail: 1,
      isPrimary: id === 1
    })
    return stage.dispatchEvent(e)
  }
  function hold() {
    for (const [id, t] of timers) {
      timers.delete(id)
      assert.equal(t.ms, holdMs)
      t.fn()
    }
  }
  return { send, hold, menus, pinches, dispose, cancelled: () => cancelled }
}

test("A stationary hold opens the map menu at the original point and cannot fire a click or move", () => {
  const s = surface()
  s.send("pointerdown")
  s.send("pointermove", 1, 52, 74)
  s.hold()
  assert.deepEqual(s.menus, [[50, 75]])
  assert.equal(s.send("pointerup"), false)
  assert.equal(s.send("click"), false)
  assert.equal(s.send("pointerdown"), true)
  assert.equal(s.send("pointerup"), true)
  assert.equal(s.send("click"), true)
})
test("A pan, cancellation, view close and mouse actions never trigger a touch menu", () => {
  for (const end of ["pan", "cancel", "dispose", "mouse"]) {
    const s = surface()
    s.send("pointerdown", 1, 50, 75, end === "mouse" ? "mouse" : "touch")
    if (end === "pan") s.send("pointermove", 1, 50 + touchSlop)
    if (end === "cancel") s.send("pointercancel")
    if (end === "dispose") s.dispose()
    s.hold()
    assert.deepEqual(s.menus, [])
  }
})
test("Pinching uses the moving midpoint, cancels preview and ignores both releases", () => {
  const s = surface()
  s.send("pointerdown", 1, 50, 70)
  assert.equal(s.send("pointerdown", 2, 150, 70), false)
  assert.equal(s.send("pointermove", 2, 250, 70), false)
  assert.deepEqual(s.pinches, [[2, { x: 100, y: 70 }, { x: 150, y: 70 }]])
  assert.equal(s.cancelled(), 1)
  assert.equal(s.send("pointerup", 2), false)
  assert.equal(s.send("pointermove", 1), false)
  assert.equal(s.send("pointerup", 1), false)
  s.hold()
  assert.deepEqual(s.menus, [])
})
test("Embedded browsers without randomUUID can still create standard record identifiers", () => {
  const fallback = { getRandomValues: (b) => crypto.getRandomValues(b) }
  const a = uid(fallback)
  assert.match(a, /^[0-9a-f]{8}-(?:[0-9a-f]{4})-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  assert.notEqual(a, uid(fallback))
})
