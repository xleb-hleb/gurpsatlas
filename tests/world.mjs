import test from "node:test"
import assert from "node:assert/strict"
import { plan } from "../src/model.ts"
import { tokenDiameter } from "../src/geometry.ts"
import { houseOf, entrance, floorList, approach, sceneLabel } from "../src/buildings.ts"
import { timelineStops, nextStops } from "../src/stops.ts"
import { blank, newBody, readSheet } from "../src/sheet.ts"
import { layout, putFolder } from "../src/folders.ts"
const actor = (name, x, y) => ({ name, origin: { x, y }, legs: [] })
const world = (actors) => ({ maps: [{ id: "A", actors, widthKm: 1, aspect: 2 }] })
test("Houses own their floors, entry point and zoom independently", () => {
  const a = { id: "tower", name: "Башня", point: { x: 0.5, y: 0.5 }, zoom: 3, widthM: 12, entry: "top" }
  const b = { id: "shed", name: "Склад", point: { x: 0.8, y: 0.5 }, zoom: 5, widthM: 6 }
  const map = { id: "town", building: "out", houses: [a, b], widthKm: 1 }
  const floor = { id: "low", building: "tower", name: "Низ" },
    top = { id: "top", building: "tower", name: "Верх" },
    shed = { id: "only", building: "shed" }
  const c = { maps: [map, floor, top, shed] }
  assert.equal(houseOf(c, map), undefined)
  assert.equal(houseOf(c, top).parent, map)
  assert.equal(sceneLabel(c, top), "Башня · Верх")
  assert.deepEqual(floorList(c, a), [floor, top])
  assert.equal(approach(c, map, a.point, 1, 4000, 2.9), undefined)
  assert.equal(approach(c, map, a.point, 1, 4000, 3), top)
  assert.equal(approach(c, map, b.point, 1, 4000, 3), undefined)
  assert.equal(approach(c, map, b.point, 1, 6000, 6), shed)
  assert.equal(approach(c, map, { x: 0, y: 0.5 }, 1, 5000, 8), undefined)
  a.zoom = 0
  assert.equal(approach(c, map, a.point, 1, 4000, 5), undefined)
  c.maps.splice(c.maps.indexOf(top), 1)
  assert.equal(entrance(c, a), floor)
})
test("Diameter follows one metre through close zoom and remains clickable at a distance", () => {
  assert.equal(tokenDiameter(25), 25)
  assert.equal(tokenDiameter(150), 150)
  assert.equal(tokenDiameter(0.1), 16)
})
test("Single scrub visits deadline, exact group crossing, simultaneous arrivals and a later scene", () => {
  const west = actor("a", 0, 0.45),
    south = actor("b", 0, 0.55),
    north = actor("c", 0.5, 0)
  const c = world([west, south, north])
  plan([west, south], { x: 1, y: 0.5 }, 0, 1, 2).apply(1)
  plan([north], { x: 0.5, y: 1 }, 0, 1, 2).apply(0.5)
  const row = {
    kind: "Задание",
    title: "Срок",
    start: 0,
    end: 10,
    status: "В процессе",
    map: "A",
    file: { path: "Q.md" }
  }
  const events = timelineStops(c, [
    row,
    { ...row, kind: "Сцена", start: 70 },
    { ...row, end: 20, status: "Отменено" },
    { ...row, end: 40, status: "Готово" }
  ])
  assert.deepEqual(
    events.map((v) => v.at),
    [10, 30, 60, 60, 70]
  )
  assert.equal(nextStops(events, 0, 80)[0].kind, "Срок задания")
  assert.deepEqual(nextStops(events, 10, 80)[0].point, { x: 0.5, y: 0.5 })
  assert.equal(nextStops(events, 30, 80).length, 2)
  assert.equal(nextStops(events, 61, 0).length, 2)
  assert.equal(nextStops(events, 60, 0)[0].at, 30)
  assert.deepEqual(nextStops(events, 10, 29.9), [])
  assert.deepEqual(timelineStops({ ...c, pauseEvents: false }, [row]), [])
})
test("Parallel travel, distinct maps, jumps and spatial crossings at different times do not cause encounters", () => {
  const a = actor("a", 0, 0.5),
    b = actor("b", 0.5, 0)
  const c = world([a, b])
  plan([a], { x: 1, y: 0.5 }, 0, 1, 2).apply(1)
  plan([b], { x: 0.5, y: 1 }, 0, 1, 2).apply(1)
  assert.equal(timelineStops(c, []).filter((s) => s.kind === "Встреча").length, 0)
  b.legs[0].end = 60
  c.maps[0].actors.pop()
  c.maps.push({ id: "B", actors: [b], widthKm: 1, aspect: 2 })
  assert.equal(timelineStops(c, []).length, 2)
  b.legs[0].end = 0
  assert.equal(timelineStops(c, []).length, 1)
})
test("Threshold accounts for the image aspect and waiting actors", () => {
  const a = actor("a", 0, 0.5),
    b = actor("b", 0.5, 0.502)
  const c = world([a, b])
  plan([a], { x: 1, y: 0.5 }, 0, 1, 2).apply(1)
  assert.equal(timelineStops(c, [])[0].at, 30)
  c.meetingMetres = 0.99
  assert.equal(timelineStops(c, [])[0].kind, "Прибытие")
})
test("Sheet folder colours survive renaming, nesting and Markdown saves", () => {
  const s = blank("Тест"),
    tree = layout(s, "Снаряжение")
  const id = putFolder(tree, "Пояс")
  const child = putFolder(tree, "Сумка", id)
  tree.folders[1].color = "#2fb39b"
  putFolder(tree, "Подсумок", id, child)
  const t = layout(readSheet(newBody(s), "Тест").sheet, "Снаряжение")
  assert.equal(t.folders[1].color, "#2fb39b")
  assert.equal(t.folders[1].name, "Подсумок")
})
