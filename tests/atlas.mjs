import test from "node:test"
import { setLanguage } from "../src/i18n.ts"
import assert from "node:assert/strict"
import { position, plan, stopAt, darkness, clock, arrival, travelTime, check, roll } from "../src/model.ts"
import { skillLevel, mentorUrl } from "../src/mentor.ts"

const token = (x, y) => ({ origin: { x, y }, legs: [] })
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-8, x + " != " + y)

setLanguage("ru")

test("Independent groups meet at the same minute and rewind without drift", () => {
  const west = token(0, 0.5),
    north = token(0.5, 0)
  plan([west], { x: 1, y: 0.5 }, 480, 100, 2).apply(10)
  plan([north], { x: 0.5, y: 1 }, 480, 100, 2).apply(5)
  assert.deepEqual(position(west, 780), position(north, 780))
  assert.equal(position(north, 1200).y, 1)
  assert.deepEqual(position(north, 480), north.origin)
  assert.deepEqual(position(west, 780), { x: 0.5, y: 0.5 })
})

test("A formation reaches the edge together and a course change only alters future travel", () => {
  const a = token(0.1, 0.2),
    b = token(0.3, 0.2)
  const movement = plan([a, b], { x: 1, y: 0.2 }, 0, 100, 1)
  near(movement.km, 70)
  near(movement.apply(10), 420)
  near(position(b, 420).x, 1)
  near(position(a, 420).x, 0.8)
  const past = position(a, 120)
  plan([a], { x: 0.45, y: 1 }, 210, 100, 1).apply(10)
  near(position(a, 120).x, past.x)
  near(position(a, 210).x, 0.45)
  stopAt(a, 270)
  near(position(a, 800).y, 0.3)
  near(position(b, 800).y, 0.2)
})

test("A 50 metre floor takes 36 seconds at walking speed", () => {
  const a = token(0, 0.5)
  const end = plan([a], { x: 1, y: 0.5 }, 480, 0.05, 1).apply(5)
  assert.equal(clock(arrival(end), true), "День 1 · 08:00:36")
  assert.equal(travelTime(end - 480), "36 с")
  near(position(a, 480.3).x, 0.5)
})

test("Midnight and sunrise repeat over a multiday trip", () => {
  assert.equal(clock(1440), "День 2 · 00:00")
  assert.equal(darkness(720), 0)
  assert.equal(darkness(0), darkness(1440))
  assert.ok(darkness(1440) > darkness(1080))
})

test("Skill and dice thresholds", () => {
  assert.equal(skillLevel("DX/H", 4, { DX: 12 }), 12)
  assert.equal(skillLevel("DX/VH", 20, { DX: 12 }), 15)
  assert.equal(skillLevel("IQ/W", 6, { IQ: 12 }), 10)
  assert.equal(check(6, 16), "Критический успех")
  assert.equal(check(17, 16), "Провал")
  assert.equal(check(17, 15), "Критический провал")
  assert.equal(check(15, 5), "Критический провал")
  assert.throws(() => roll(0, 0))
  for (const n of [1, 3, 4]) {
    const result = roll(n, -2)
    const faces = result
      .match(/\[(.+)\]/)[1]
      .split(" · ")
      .map(Number)
    assert.equal(faces.length, n)
    assert.ok(faces.every((x) => x >= 1 && x <= 6))
    assert.equal(+result.split(" = ")[1], faces.reduce((a, b) => a + b, 0) - 2)
  }
})

test("Short links and legacy viewer links retrieve the same GMentor file", () => {
  const id = "0123456789abcdef".repeat(2)
  const origin = "https://mentor.gurps.ru"
  const short = mentorUrl(origin + "/v" + id)
  assert.deepEqual(short, mentorUrl(origin + "/editor.phtml?v=" + id))
  assert.deepEqual(short, mentorUrl(origin + "/editor.phtml?c=" + [...id].reverse().join("")))
  assert.throws(() => mentorUrl("https://example.org/v" + id))
})
