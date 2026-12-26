import test from "node:test"
import { setLanguage } from "../src/i18n.ts"
import assert from "node:assert/strict"
import { blank, instantiate, newBody, readSheet } from "../src/sheet.ts"
import { sheetText } from "../src/mentor.ts"
import { calendarDate, stamp } from "../src/model.ts"
import { connections } from "../src/dependencies.ts"
import { enabledName } from "../src/rules.ts"

setLanguage("ru")

test("Identical templates produce independent actors, including both endpoints", () => {
  const sheet = blank("Волк")
  sheet.stats.HP = "8–12"
  sheet.stats.DX = "9-11"
  sheet.lists.Атаки.push({ name: "Укус", value: "DX+1", damage: "1d6-1" })
  const restored = readSheet(sheetText(sheet.name, "id", newBody(sheet)), sheet.name).sheet
  const weak = instantiate(restored, () => 0)
  const strong = instantiate(restored, () => 0.999)
  assert.equal(weak.hp, 8)
  assert.equal(strong.hp, 12)
  assert.equal(strong.rolls[0].value, "12")
  weak.hp -= 5
  assert.equal(weak.stats.HP, 8)
  assert.equal(JSON.parse(JSON.stringify(strong)).hp, 12)
  assert.equal(restored.stats.HP, "8–12")
  restored.stats.HP = "8-3"
  assert.throws(() => instantiate(restored))
})

test("Trait switches change derived attributes, dependent skills and requirements after saving", () => {
  const sheet = blank("Персонаж")
  sheet.stats.DX = "12"
  sheet.traits = ["Ловкость · ур. 6", "Талант"]
  sheet.effects = [
    { source: "Ловкость", target: "DX", amount: 1, perLevel: true },
    { source: "Талант", target: "Меч", amount: 2, perLevel: false }
  ]
  sheet.lists.Навыки = [{ name: "Меч", value: "DX/A@16", damage: "", requires: { names: ["Талант"] } }]
  sheet.lists.Техники = [{ name: "Финт", value: "@Меч-1", damage: "" }]
  const note = sheetText(sheet.name, "unchanged", newBody(sheet)) + "\n## Сюжет\n\n[[Башня]]\n"
  const editor = readSheet(note, "Персонаж")
  const active = instantiate(editor.sheet)
  assert.equal(active.stats.DX, 18)
  assert.equal(active.stats.Скорость, 7)
  assert.equal(active.rolls[0].value, "24")
  assert.equal(active.rolls[1].value, "23")
  assert.deepEqual(active.warnings, [])
  editor.sheet.traits = editor.sheet.traits.map((t) => "(выкл.) " + t)
  const result = editor.write(editor.sheet)
  assert.ok(result.includes("Меч = 16"))
  assert.ok(result.includes("[[Башня]]"))
  assert.ok(result.includes("gurps-id: unchanged"))
  const reopened = readSheet(result, "Персонаж")
  assert.equal(instantiate(reopened.sheet).warnings.length, 1)
  assert.equal(reopened.write(reopened.sheet), result)
})

test("Defaults use trained skills, cycles in explicit references are rejected", () => {
  const sheet = blank()
  sheet.lists.Навыки = [
    { name: "Меч", value: "DX/A@16", damage: "" },
    { name: "Сабля", value: "DX/A@0", damage: "", defaults: [{ name: "Меч", modifier: -2 }] }
  ]
  assert.equal(instantiate(sheet).rolls[1].value, "12")
  sheet.lists.Навыки[0].value = "@Сабля"
  sheet.lists.Навыки[1].value = "@Меч"
  assert.throws(() => instantiate(sheet), /Циклическая/)
})

test("Calendar follows game time through leap day and midnight", () => {
  const campaign = { epoch: "2028-02-28", minute: 1440 }
  assert.equal(stamp(campaign), "29.02.2028 · 00:00:00")
  assert.equal(stamp(campaign, 2880), "01.03.2028 · 00:00:00")
  assert.equal(calendarDate("2028-03-01", -2), campaign.epoch)
  assert.throws(() => calendarDate("2027-02-29", 0))
})

test("A sheet toggle retains formulas and leaves other Markdown in the note alone", () => {
  const sheet = blank("Герой")
  sheet.lists.Навыки.push({ name: "Меч", value: "DX/A@16", damage: "" })
  sheet.lists.Техники.push({ name: "Финт", value: "@Меч-1", damage: "" })
  const extra = "## Черты\n- [[Личная заметка]]\n\n```gurps\nТест = 17\n```\n"
  const original = sheetText(sheet.name, "id", newBody(sheet)) + extra
  const parsed = readSheet(original, "test")
  const skill = parsed.sheet.lists.Навыки[0]
  skill.name = enabledName(skill.name, false)
  const changed = parsed.write(parsed.sheet)
  assert.ok(changed.endsWith(extra))
  const reopened = readSheet(changed, "test")
  assert.equal(instantiate(reopened.sheet).warnings.length, 1)
  const restored = reopened.sheet.lists.Навыки[0]
  restored.name = enabledName(restored.name, true)
  assert.equal(reopened.write(reopened.sheet), original)
})

test("Focused dependencies include upstream bonuses and exclude sibling skills", () => {
  const sheet = blank("Герой")
  sheet.traits = ["Ловкость · ур. 6"]
  sheet.effects.push({ source: "Ловкость", target: "DX", amount: 1, perLevel: true })
  for (const name of ["Меч", "Акробатика"]) sheet.lists.Навыки.push({ name, value: "DX/H@4", damage: "" })
  const state = instantiate(sheet)
  const links = connections(sheet, state, state, "Меч")
  assert.ok(links.some((link) => link.from === "Ловкость" && link.to === "DX"))
  assert.ok(links.some((link) => link.to === "Меч" && link.detail === "16"))
  assert.ok(!links.some((link) => link.to === "Акробатика"))
})
