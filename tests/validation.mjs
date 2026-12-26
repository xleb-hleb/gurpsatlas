import test from "node:test"
import { setLanguage } from "../src/i18n.ts"
import assert from "node:assert/strict"
import { gcs, parseCatalog } from "../src/catalog.ts"
import { blank, newBody, readSheet } from "../src/sheet.ts"
import { fileUnder, layout, pathTo } from "../src/folders.ts"
import { isCampaign } from "../src/model.ts"

setLanguage("ru")

test("Only load supported campaigns with map and clock data", () => {
  const campaign = { version: 1, minute: 480, current: "", maps: [] }
  assert.ok(isCampaign(campaign))
  for (const data of [
    null,
    [],
    { ...campaign, version: 2 },
    { ...campaign, minute: "480" },
    { ...campaign, maps: [null] }
  ])
    assert.equal(isCampaign(data), false)
})

test("Read sparse folder slots from previous releases and save explicit root positions", () => {
  const sheet = blank("Test")
  sheet.gear = ["Map", "Torch"]
  fileUnder(sheet, "Снаряжение", 1, ["Pack"])
  const original = newBody(sheet)
  const legacy = original.replace('"slots":["",', '"slots":[null,')
  assert.notEqual(legacy, original)
  const doc = readSheet(legacy, "Test")
  const tree = layout(doc.sheet, "Снаряжение")
  assert.equal(tree.slots[0], "")
  assert.deepEqual(pathTo(tree, tree.slots[1]), ["Pack"])
  assert.ok(!doc.write(doc.sheet).includes('"slots":[null,'))
})

test("Reject malformed formula metadata and library records before editing", () => {
  const bad = newBody(blank("Test")).replace('"effects":[]', '"effects":[null]')
  assert.throws(() => readSheet(bad, "Test"), /gurps-rules/)
  const row = { category: "Навыки", folders: [], item: { name: "Skill", value: "12", damage: "" } }
  assert.deepEqual(parseCatalog(JSON.stringify([row])), [row])
  for (const malformed of [
    null,
    { ...row, folders: [false] },
    { ...row, item: "invalid" },
    { ...row, item: { ...row.item, requires: { children: [1] } } }
  ]) {
    assert.throws(() => parseCatalog(JSON.stringify([malformed])), /формат подборки/)
  }
})

test("Ignore malformed GCS rows and defaults without dropping the remaining skills", () => {
  const data = {
    file_type: "skill_list",
    rows: [null, { name: "Skill", difficulty: "iq/a", defaults: [null, { type: "iq", modifier: -3 }] }]
  }
  const { rows, skipped } = gcs(JSON.stringify(data))
  assert.equal(skipped, 1)
  assert.deepEqual(rows[0].item.defaults, [{ name: "IQ", modifier: -3 }])
  assert.throws(() => gcs("null"), /GCS/)
})
