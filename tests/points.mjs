import test from "node:test"
import assert from "node:assert/strict"
import { budget, validateCosts, traitCost } from "../src/points.ts"
import { blank, instantiate, readSheet, newBody } from "../src/sheet.ts"
import { dropIndex } from "../src/folders.ts"
import { addRecord, catalogText, parseCatalog, snapshot, gcs } from "../src/catalog.ts"
import { fillMissingPrices, sheetText } from "../src/mentor.ts"
import { enabledName } from "../src/rules.ts"

test("Base attributes, dependent stats, move and defenses are priced relative to their own defaults", () => {
  const s = blank("Hero")
  assert.equal(budget(s).spent, 0)
  assert.equal(budget(s).left, undefined)
  s.profile.Очки = "150"
  Object.assign(s.stats, { ST: "12", DX: "11", IQ: "12", HT: "9" })
  assert.equal(budget(s).spent, 70)
  Object.assign(s.stats, {
    HP: "ST+3",
    FP: "8",
    WILL: "IQ+2",
    PER: "11",
    Скорость: "+0.25",
    Ход: "+1",
    Уклонение: "9",
    DR: "2"
  })
  const value = 70 + 6 - 3 + 10 - 5 + 5 + 5 + 15 + 10
  assert.equal(budget(s).spent, value)
  assert.equal(budget(s).left, 150 - value)
  s.hp = "1"
  s.fp = "2"
  assert.equal(budget(s).spent, value)
  s.stats.Скорость = "5.1"
  assert.equal(budget(s).missing.length, 1)
})

test("Trait levels, disadvantages, skill purchases and fixed costs count once even with disabled effects", () => {
  const s = blank("Hero")
  s.profile.Очки = "40"
  s.traits = ["Talent · Lv. 3", "Debt"]
  s.traitPrices = [
    { base: 5, perLevel: 10 },
    { base: -10, perLevel: 0 }
  ]
  s.gear = ["Armor"]
  s.effects = [
    { source: "Talent", target: "DX", amount: 1, perLevel: true },
    { source: "Armor", target: "DR", amount: 4, perLevel: false }
  ]
  s.lists.Навыки = [{ name: "Sword", value: "DX/A@8", damage: "" }]
  s.lists.Заклинания = [{ name: "Fire", value: "IQ/H@4", damage: "" }]
  s.lists.Техники = [{ name: "Feint", value: "@Sword+1", cost: 2, damage: "" }]
  s.lists.Атаки = [{ name: "Slash", value: "@Sword", damage: "1d" }]
  s.adjustment = 3
  assert.equal(instantiate(s).stats.DX, 13)
  assert.equal(budget(s).spent, 42)
  assert.equal(budget(s).left, -2)
  s.traits[0] = enabledName(s.traits[0], false)
  assert.equal(instantiate(s).stats.DX, 10)
  assert.equal(budget(s).spent, 42)
  const text = sheetText("Hero", "id", newBody(s), "", "images/test.png")
  const doc = readSheet(text, "Hero")
  assert.deepEqual(budget(doc.sheet), budget(s))
  const next = readSheet(doc.write(doc.sheet), "Hero").sheet
  assert.deepEqual(budget(next), budget(s))
  assert.equal(next.lists.Техники[0].cost, 2)
})

test("Unpriced traits and fixed checks are distinguished from explicit zeroes", () => {
  const s = blank()
  s.traits = ["One", "Two"]
  s.traitPrices = [null, { base: 0, perLevel: 0 }]
  s.lists.Навыки = [
    { name: "Jump", value: "13", damage: "" },
    { name: "Run", value: "10", damage: "", cost: 0 }
  ]
  assert.deepEqual(budget(s).missing, ["Jump", "One"])
  assert.deepEqual(budget(readSheet(newBody(s), "").sheet).missing, ["Jump", "One"])
  s.profile.Очки = "abc"
  assert.throws(() => validateCosts(s))
  s.profile.Очки = "0"
  assert.equal(budget(s).left, 0)
  s.stats.HP = "8–12"
  assert.equal(budget(s).ranged, true)
  assert.equal(budget(s).spent, -4)
})

test("Trait prices follow names and duplicate occurrences after moving and deleting rows", () => {
  const s = blank()
  s.traits = ["Night", "Day", "Night"]
  s.traitPrices = [5, -2, 7].map((base) => ({ base, perLevel: 0 }))
  const text = newBody(s).replace("- Night\n- Day", "- Day\n- Night")
  const doc = readSheet(text, "")
  assert.deepEqual(
    doc.sheet.traitPrices.map((p) => p.base),
    [-2, 5, 7]
  )
  doc.sheet.traits.splice(1, 1)
  dropIndex(doc.sheet, "Черты", 1)
  assert.equal(budget(readSheet(doc.write(doc.sheet), "").sheet).spent, 5)
})

test("Imported prices survive copying through a vault library and never overwrite manual choices", () => {
  const s = blank()
  s.traits = ["Night", "Fear", "Fear", "Other"]
  s.traitPrices = [{ base: 12, perLevel: 0 }]
  const list = gcs(
    JSON.stringify({
      traits: [
        { name: "Night", base_points: 5 },
        { name: "Fear", base_points: -5 },
        { name: "Other", levels: 3, points_per_level: 4 }
      ]
    })
  ).rows
  const source = blank()
  for (const r of list) addRecord(source, r)
  assert.equal(budget(source).spent, 12)
  const copy = blank()
  for (const r of parseCatalog(catalogText(snapshot(source)))) addRecord(copy, r)
  assert.equal(budget(copy).spent, 12)
  assert.equal(fillMissingPrices(s, source), 3)
  assert.equal(s.traitPrices[0].base, 12)
  assert.equal(fillMissingPrices(s, source), 0)
  assert.equal(traitCost("Test", { base: 4.2, perLevel: 0 }), 5)
  assert.equal(traitCost("Test", { base: 4.2, perLevel: 0, roundDown: true }), 4)
})

test("GMentor folder modifiers discount point cost without lowering skill level", () => {
  const s = blank()
  s.lists.Навыки.push({ name: "Swim", value: "HT/E@8", costFactors: [0], damage: "" })
  assert.equal(budget(s).spent, 0)
  const original = instantiate(s).rolls[0].value
  const doc = readSheet(newBody(s), "")
  assert.equal(budget(doc.sheet).spent, 0)
  assert.equal(instantiate(doc.sheet).rolls[0].value, original)
  delete doc.sheet.lists.Навыки[0].costFactors
  assert.equal(budget(doc.sheet).spent, 8)
  assert.equal(fillMissingPrices(doc.sheet, s), 1)
  assert.equal(budget(doc.sheet).spent, 0)
})
