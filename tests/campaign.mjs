import test from "node:test"
import assert from "node:assert/strict"
import { blank, newBody, readSheet, instantiate } from "../src/sheet.ts"
import { putFolder, pathTo, layout, fileUnder, dropIndex, removeFolder } from "../src/folders.ts"
import { gcs, snapshot, parseCatalog, catalogText, addRecord } from "../src/catalog.ts"
import { isoMinute, asMinute, interval, segment } from "../src/calendar.ts"

test("Nested folders survive saves, row edits, a duplicate, and removing the parent", () => {
  const s = blank("Тест")
  s.traits = ["Талант", "Талант", "Воля"]
  fileUnder(s, "Черты", 1, ["Дары", "Магия"])
  fileUnder(s, "Черты", 2, ["Дары"])
  const first = layout(s, "Черты")
  first.folders[1].closed = true
  const doc = readSheet(newBody(s), "Тест")
  const tree = layout(doc.sheet, "Черты")
  assert.equal(tree.folders[1].closed, true)
  assert.deepEqual(pathTo(tree, tree.slots[1]), ["Дары", "Магия"])
  assert.throws(() => putFolder(tree, "Дары", tree.slots[1], tree.slots[2]))
  doc.sheet.traits.splice(0, 1)
  dropIndex(doc.sheet, "Черты", 0)
  doc.sheet.traits[0] = "(выкл.) Дар"
  removeFolder(tree, tree.slots[1])
  const saved = doc.write(doc.sheet)
  const t = layout(readSheet(saved, "").sheet, "Черты")
  assert.deepEqual(pathTo(t, t.slots[0]), ["Магия"])
  assert.equal(t.slots[1], "")
})

test("Reordered Markdown retains assignments and computed skills", () => {
  const s = blank("Тест")
  s.lists.Навыки = [
    { name: "Верховая езда", value: "DX/A@2", damage: "" },
    { name: "Стрельба", value: "12", damage: "" }
  ]
  fileUnder(s, "Навыки", 1, ["Бой"])
  const source = newBody(s).replace(/(Верховая езда = .*)\n(Стрельба = .*)/, "$2\n$1")
  const doc = readSheet(source, "Тест")
  const t = layout(doc.sheet, "Навыки")
  assert.deepEqual(pathTo(t, t.slots[0]), ["Бой"])
  assert.equal(doc.sheet.lists.Навыки[1].value, "DX/A@2")
})

test("Catalog copies rules and folders without profile or private notes", () => {
  const s = blank("Имя")
  s.notes = "Секрет"
  s.gear = ["Амулет"]
  s.effects = [{ source: "Амулет", target: "IQ", amount: 2, perLevel: false }]
  fileUnder(s, "Снаряжение", 0, ["Сумка"])
  const text = catalogText(snapshot(s))
  assert.ok(!text.includes(s.notes) && !text.includes(s.name))
  const r = parseCatalog(text)[0],
    next = blank()
  addRecord(next, r)
  assert.throws(() => addRecord(next, r))
  assert.equal(instantiate(next).stats.IQ, 12)
  assert.deepEqual(snapshot(next)[0].folders, ["Сумка"])
})

test("GCS v5 nested skills, equipment and unsupported rows", () => {
  const imported = gcs(
    JSON.stringify({
      file_type: "skill_list",
      version: 5,
      rows: [
        {
          name: "Город",
          children: [
            { name: "Ремесло", difficulty: "iq/a", points: 2, reference: "B1" },
            { name: "Неизвестный", difficulty: "?" }
          ]
        }
      ]
    })
  )
  assert.equal(imported.skipped, 1)
  const s = blank()
  addRecord(s, imported.rows[0])
  assert.equal(s.lists.Навыки[0].value, "IQ/A@2")
  assert.deepEqual(snapshot(s)[0].folders, ["Город"])
  const items = gcs(
    JSON.stringify({ file_type: "equipment_list", rows: [{ description: "Ключ", quantity: 2 }] })
  )
  assert.equal(items.rows[0].item, "Ключ × 2")
})

test("Time windows clip multi-day tasks, display instants once and preserve dates", () => {
  const epoch = "2028-02-28"
  for (const n of [-1441, -1, 0, 60, 1439, 1440, 2899]) assert.equal(asMinute(epoch, isoMinute(epoch, n)), n)
  assert.throws(() => interval(epoch, "2028-02-29T04:00", "2028-02-29T03:59"))
  assert.throws(() => asMinute(epoch, "2028-02-31T12:00"))
  assert.deepEqual(segment(-1, 15, 0, 60), { offset: 0, width: 25 })
  assert.equal(segment(60, 60, 0, 60), undefined)
  assert.deepEqual(segment(60, 60, 60, 60), { offset: 0, width: 0 })
})
test("Techniques import with a skill default and follow its changes", () => {
  const r = gcs(
    JSON.stringify({
      file_type: "skill_list",
      rows: [
        {
          name: "Финт",
          difficulty: "h",
          points: 2,
          default: { type: "skill", name: { qualifier: "Меч" }, modifier: -2 }
        }
      ]
    })
  )
  const s = blank()
  addRecord(s, r.rows[0])
  assert.equal(s.lists.Техники.length, 1)
  s.lists.Навыки.push({ name: "Меч", value: "12", damage: "" })
  assert.equal(instantiate(s).rolls[1].value, "11")
  s.lists.Навыки[0].value = "14"
  assert.equal(instantiate(s).rolls[1].value, "13")
})
