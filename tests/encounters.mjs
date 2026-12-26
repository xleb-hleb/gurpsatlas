import test from "node:test"
import { setLanguage } from "../src/i18n.ts"
import assert from "node:assert/strict"
import {
  buildWaves,
  capture,
  formation,
  rollTable,
  outcome,
  validateTable,
  newRow
} from "../src/encounters.ts"
import { advance, turnOf } from "../src/combat.ts"
import { blank } from "../src/sheet.ts"
import { report, questions } from "../src/session.ts"
import { placeLink, parsePlace } from "../src/places.ts"

const make = (id, rows) => ({ id, name: id, rows })
const row = (min, max, text, terrain = "", next = "") => ({ ...newRow(min, max), text, terrain, next })
setLanguage("ru")

test("Terrain-specific outcomes take priority, ranges include both ends, gaps are allowed", () => {
  const table = make("road", [row(3, 14, "default"), row(10, 18, "forest", "Лес")])
  validateTable(table, [table])
  assert.equal(outcome(table, "лес", 10).text, "forest")
  assert.equal(outcome(table, "", 14).text, "default")
  assert.equal(outcome(table, " ЛЕС ", 18).text, "forest")
  assert.equal(outcome(table, "Горы", 17), undefined)
  table.rows.push(row(14, 18, "bad"))
  assert.throws(() => validateTable(table, [table]), /Повтор/)
})

test("Nested tables roll separate dice and cycles fail during validation and rolls", () => {
  const a = make("A", [row(3, 18, "", "", "B")]),
    b = make("B", [row(18, 18, "loot")])
  let i = 0
  const steps = rollTable([a, b], "A", "", () => (i++ < 3 ? 0 : 0.9999))
  assert.deepEqual(
    steps.map((t) => t.total),
    [3, 18]
  )
  assert.equal(steps[1].row.text, "loot")
  b.rows[0].next = "A"
  assert.throws(() => validateTable(a, [a, b]), /Циклическая/)
  assert.throws(() => rollTable([a, b], "A", "", () => 0.99), /себя/)
})

function actor(id, x, y) {
  return {
    id,
    name: id,
    origin: { x, y },
    legs: [],
    kind: "enemy",
    file: "Шаблон.md",
    sheetId: "ref",
    portrait: "",
    instance: { hp: 1, stats: { HP: 12 } }
  }
}
test("Capture reads the current position, preserves metres between different map scales and shifts the group at the edge", () => {
  const a = actor("a", 0, 0.1),
    b = actor("b", 0.45, 0.35)
  a.legs = [{ start: 0, end: 10, from: a.origin, to: { x: 0.5, y: 0.1 } }]
  const source = { actors: [a, b], widthKm: 0.1 }
  const m = capture(source, source.actors, 5, 2)
  const pts = formation(m, { x: 1, y: 0 }, { widthKm: 0.2 }, 1)
  assert.equal(pts[1].x, 1)
  assert.equal(pts[0].y, 0)
  assert.ok(Math.abs((pts[1].x - pts[0].x) * 200 - 20) < 1e-8)
  assert.ok(Math.abs((pts[1].y - pts[0].y) * 200 - 12.5) < 1e-8)
  assert.throws(() => formation(m, { x: 0.5, y: 0.5 }, { widthKm: 0.005 }, 1), /помещается/)
})

test("Deployment rerolls each linked sheet, handles reinforcements on round boundaries and fails atomically", async () => {
  const actors = [actor("a", 0.2, 0.3), actor("b", 0.3, 0.4)]
  const map = { id: "room", widthKm: 0.1, actors: [] }
  const pack = { id: "pack", name: "band", members: capture(map, actors, 0, 1) }
  pack.members[1].delay = 1
  const sheet = blank("sample")
  sheet.stats.HP = "8–12"
  const target = { x: 0.5, y: 0.5 }
  let i = 0
  const [initial, wave] = await buildWaves(
    pack,
    map,
    target,
    1,
    async () => sheet,
    () => (i++ === 0 ? 0 : 0.999)
  )
  assert.equal(initial.actors[0].instance.hp, 8)
  assert.equal(wave.actors[0].instance.hp, 12)
  const [again] = await buildWaves(
    pack,
    map,
    target,
    1,
    async () => sheet,
    () => 0.999
  )
  assert.equal(again.actors[0].instance.hp, 12)
  assert.notEqual(again.actors[0].id, initial.actors[0].id)
  await assert.rejects(
    buildWaves(pack, map, target, 1, async (m) => (m.delay ? undefined : sheet)),
    /Не найден лист/
  )
  assert.deepEqual(map.actors, [])
  wave.actors[0].instance.initiative = 15
  map.actors.push(...initial.actors)
  map.waves = [wave]
  const campaign = {}
  assert.equal(advance(campaign, map).name, "a")
  assert.equal(map.actors.length, 1)
  assert.equal(advance(campaign, map).name, "b")
  assert.equal(turnOf(campaign, map).round, 2)
  assert.equal(map.actors.length, 2)
  assert.equal(map.waves.length, 0)
})

test("Session recap includes the last minute, separates plans and links open questions from completed scenes", () => {
  const row = {
    title: "Сцена",
    start: 59,
    end: 60,
    status: "Готово",
    kind: "Сцена",
    track: "Побережье",
    map: "Порт",
    path: "Город.md",
    links: [],
    body: "## Вопросы\n- [ ] Где ключ?\n- [x] Решено"
  }
  const rows = [
    row,
    {
      ...row,
      kind: "Задание",
      title: "Найти тайник",
      path: "Тайник.md",
      start: 65,
      end: 69,
      status: "В процессе",
      body: ""
    },
    {
      ...row,
      start: 75.5,
      end: 75.5,
      title: "Последнее событие",
      path: undefined,
      detail: "Встретили лодку"
    },
    { ...row, start: 76, end: 76, title: "Позже" },
    { ...row, title: "Отмена", status: "Отменено" },
    { ...row, title: "Замысел", status: "В планах" }
  ]
  const result = report("2024-01-01", 60, 75, rows, "Кто дал карту?")
  assert.match(result, /Где ключ\?/)
  assert.match(result, /Тайник\|Найти тайник/)
  assert.match(result, /Встретили лодку/)
  assert.match(result, /Кто дал карту/)
  assert.ok(result.indexOf("Замысел") > result.indexOf("Планы без отметки"))
  assert.doesNotMatch(result, /Решено|Позже|Отмена/)
  assert.deepEqual(questions("---\nfoo: ?\n---\n~~~text\n- [ ] skip\n~~~\n- [ ] take"), ["take"])
})

test("Place link round-trips floor, coordinates and zoom, rejects damaged URIs", () => {
  const spot = { map: "Этаж 2", pin: "точка&1", point: { x: 0.152, y: 0.842 }, zoom: 3.25 }
  const md = placeLink("Мир (1)", "Комната [A]", spot)
  const query = Object.fromEntries(new URL(md.match(/\((obsidian:.*)\)$/)[1]).searchParams)
  assert.deepEqual(parsePlace(query), spot)
  assert.throws(() => parsePlace({ ...query, x: "1.01" }))
  assert.throws(() => parsePlace({ ...query, zoom: "NaN" }))
  assert.throws(() => parsePlace({ ...query, y: "" }))
})
