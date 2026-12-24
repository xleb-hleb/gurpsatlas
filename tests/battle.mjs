import test from "node:test"
import assert from "node:assert/strict"
import {
  advance,
  turnOf,
  resetTurns,
  order,
  injury,
  applyStrike,
  undoStrike,
  checks,
  sum,
  testRoll,
  relocate
} from "../src/combat.ts"
import { position } from "../src/model.ts"
import { scaleStep, snap, metres, rowHeight, groupDelta, visible, whole } from "../src/geometry.ts"

function actor(id, initiative, DX = 10) {
  return {
    id,
    name: id,
    origin: { x: 0, y: 0 },
    legs: [],
    instance: { initiative, stats: { DX, HP: 11, PER: 12 }, rolls: [], hp: 11 }
  }
}
test("Each actor owns their timers, including across round boundaries", () => {
  const a = actor("a", 5),
    b = actor("b", 5, 12)
  const data = {},
    map = { id: "one", actors: [a, b] }
  assert.deepEqual(order(map), [b, a])
  assert.equal(advance(data, map), b)
  b.stance = {
    maneuver: "Атака",
    posture: "Сидя",
    effects: [{ name: "Шок", remaining: 1 }, { name: "Дым", remaining: 2 }, { name: "Яд" }]
  }
  advance(data, map)
  assert.equal(b.stance.effects[0].remaining, 1)
  advance(data, map)
  assert.equal(turnOf(data, map).round, 2)
  assert.equal(b.stance.posture, "Сидя")
  assert.equal(b.stance.maneuver, "Без манёвра")
  assert.deepEqual(b.stance.effects, [{ name: "Дым", remaining: 1 }, { name: "Яд" }])
  assert.equal(turnOf(data, { id: "two" }).round, 1)
  resetTurns(data, map)
  assert.deepEqual(turnOf(data, map), { actor: "", round: 1 })
})
test("Injury respects armor, minimum injury, location, and limb caps", () => {
  assert.equal(injury(6, 6, "imp", "Торс", 10).loss, 0)
  assert.equal(injury(5, 2, "cut", "Торс", 10).loss, 4)
  assert.equal(injury(3, 2, "pi-", "Торс", 10).loss, 1)
  assert.equal(injury(6, 2, "cr", "Череп", 10).loss, 8)
  assert.equal(injury(6, 2, "imp", "Жизненно важные органы", 10).loss, 12)
  assert.equal(injury(19, 1, "imp", "Кисть", 12).loss, 5)
  assert.equal(injury(6, 2, "pi++", "Рука", 10).loss, 4)
})
test("Undo won't overwrite healing or later HP edits", () => {
  const a = actor("target", 5),
    map = { actors: [a] }
  applyStrike(map, a, 4, "Торс")
  assert.equal(a.instance.hp, 7)
  undoStrike(map)
  assert.equal(a.instance.hp, 11)
  applyStrike(map, a, 8, "Торс")
  a.instance.hp += 1
  assert.throws(() => undoStrike(map))
  assert.equal(a.instance.hp, 4)
})
test("Checks skip disabled skills and apply only enabled modifiers", () => {
  const a = actor("b", 5)
  a.instance.rolls = [
    { name: "Слух", value: "12" },
    { name: "(выкл.) Меч", value: "16" }
  ]
  assert.equal(checks(a).has("(выкл.) Меч"), false)
  const bonus = sum([
    { on: true, value: -2 },
    { on: true, value: 1 },
    { on: false, value: 4 }
  ])
  const result = testRoll(checks(a).get("Слух"), bonus, () => 0.4)
  assert.deepEqual([result.target, result.margin, result.outcome], [11, 2, "Успех"])
})
test("Drag keeps travel history, cuts future legs and coalesces same-time drags", () => {
  const a = actor("a", 5)
  a.legs = [{ start: 0, end: 10, from: a.origin, to: { x: 1, y: 0 } }]
  relocate(a, 5, { x: 0.5, y: 0.5 })
  relocate(a, 5, { x: 0.7, y: 0.5 })
  assert.equal(a.legs.length, 2)
  assert.deepEqual(position(a, 3), { x: 0.3, y: 0 })
  assert.deepEqual(position(a, 5), { x: 0.7, y: 0.5 })
  assert.deepEqual(position(a, 12), { x: 0.7, y: 0.5 })
  assert.deepEqual(
    groupDelta(
      [
        { x: 0.25, y: 0.75 },
        { x: 0.75, y: 0.25 }
      ],
      { x: 0.5, y: -0.5 }
    ),
    { x: 0.25, y: -0.25 }
  )
})
test("Hex neighbours are exactly one metre apart on a non-square floor", () => {
  const p = { x: 0, y: 0 }
  for (const [x, y] of [
    [1, 0],
    [0.5, rowHeight]
  ]) {
    const q = snap({ x: (x + 0.02) / 30, y: (y + 0.02) / 15 }, 0.03, 2)
    assert.ok(Math.abs(metres(p, q, 0.03, 2) - 1) < 1e-8)
  }
  assert.equal(scaleStep(18), 1)
  assert.equal(scaleStep(4), 5)
  assert.equal(scaleStep(0.014), 1000)
})
test("Player mask is closed by default, last overlapping polygon wins", () => {
  const p = { x: 0.25, y: 0.25 }
  const mask = []
  assert.equal(visible(p, mask), false)
  mask.push({ points: whole, reveal: true })
  assert.equal(visible(p, mask), true)
  mask.push({
    points: [
      { x: 0, y: 0 },
      { x: 0, y: 0.75 },
      { x: 0.75, y: 0 }
    ],
    reveal: false
  })
  assert.equal(visible(p, mask), false)
  assert.equal(visible({ x: 0.9, y: 0.9 }, mask), true)
  mask.pop()
  assert.equal(visible(p, mask), true)
})
