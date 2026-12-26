import test from "node:test"
import assert from "node:assert/strict"
import { bindTimeSlider } from "../src/time-slider.ts"
import { rollDice, rollText } from "../src/model.ts"
import { damageDice } from "../src/sheet.ts"

test("Touch scrub follows both directions, commits once on release and cancels a lost gesture", () => {
  const values = [],
    commits = []
  let cancelled = 0
  const slider = Object.assign(new EventTarget(), {
    min: "0",
    max: "100",
    value: "0",
    getBoundingClientRect: () => ({ left: 0, width: 120 }),
    setPointerCapture() {}
  })
  const cleanup = bindTimeSlider(
    slider,
    (value) => values.push(value),
    (value) => commits.push(value),
    () => cancelled++
  )
  const event = (clientX, pointerId = 7) => ({
    clientX,
    pointerId,
    pointerType: "touch",
    button: 0,
    preventDefault() {},
    stopPropagation() {}
  })
  slider.onpointerdown(event(20))
  slider.onpointermove(event(100))
  slider.onpointerdown(event(50, 8))
  slider.onpointercancel(event(50, 8))
  slider.onpointermove(event(40))
  assert.deepEqual(values, [10, 90, 30])
  assert.deepEqual(commits, [])
  slider.onpointerup(event(40))
  slider.onlostpointercapture(event(40))
  assert.deepEqual(commits, [30])
  assert.equal(cancelled, 0)
  slider.onpointerdown(event(70))
  slider.onlostpointercapture(event(70))
  assert.equal(cancelled, 1)
  assert.deepEqual(commits, [30])
  slider.value = "80"
  slider.oninput()
  slider.onchange()
  assert.equal(values.at(-1), 80)
  assert.deepEqual(commits, [30, 80])
  cleanup()
  assert.equal(cancelled, 2)
})

test("Formula result exposes the exact faces, sum and adjusted GURPS check target", () => {
  const { count, modifier } = damageDice("3d6 + 2")
  const result = rollDice(count, modifier, undefined, () => 0.5)
  assert.deepEqual(result.dice, [4, 4, 4])
  assert.equal(result.total, 14)
  assert.equal(result.formula, "3d6+2")
  assert.equal(rollText(result), "3d6+2  [4 · 4 · 4] = 14")
  const check = rollDice(3, -2, 13, () => 0.5)
  assert.equal(check.total, 12)
  assert.equal(check.target, 11)
  assert.equal(check.formula, "3d6")
})
