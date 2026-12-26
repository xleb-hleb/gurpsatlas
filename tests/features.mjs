import test from "node:test"
import assert from "node:assert/strict"
import { locale, setLanguage, tr, statName, itemLabel } from "../src/i18n.ts"
import { isCampaign, stamp, roll } from "../src/model.ts"
import { instantiate, blank, newBody, readSheet } from "../src/sheet.ts"
import { enabledName } from "../src/rules.ts"
import { quickRoll, customRoll, sheetRolls } from "../src/quick.ts"
import { capture, buildWaves } from "../src/encounters.ts"
import { validateRelation, relationState, relationLog } from "../src/relations.ts"
import { connections } from "../src/dependencies.ts"

test("English is the default even for legacy campaigns. Switching keeps user text and formulas intact", () => {
  const data = { version: 1, maps: [], minute: 500, current: "", epoch: "2026-03-01" }
  assert.ok(isCampaign(data))
  assert.equal(locale(), "en")
  assert.equal(tr("Доска мастера"), "GM board")
  assert.equal(statName("Уклонение"), "Dodge")
  assert.equal(itemLabel("Ловкость · ур. 2"), "Ловкость · Lv. 2")
  assert.equal(stamp(data), "2026-03-01 · 08:20:00")
  assert.match(roll(3, 0, 13), /vs\. 13/)
  setLanguage("ru")
  try {
    assert.equal(tr("Доска мастера"), "Доска мастера")
    assert.equal(stamp(data), "01.03.2026 · 08:20:00")
    const s = blank("Кагука")
    s.traits.push("Бонус · ур. 2")
    s.effects.push({ source: "Бонус", target: "DX", amount: 1, perLevel: true })
    s.lists.Навыки.push({ name: "Меч", value: "DX+1", damage: "2d6" })
    s.notes = "Factions · Быстрые действия"
    const body = newBody(s)
    setLanguage("en")
    const parsed = readSheet(body, s.name)
    assert.equal(parsed.sheet.name, s.name)
    assert.equal(parsed.sheet.lists.Навыки[0].value, "DX+1")
    const en = instantiate(parsed.sheet)
    assert.equal(en.rolls[0].value, "13")
    const text = parsed.write(parsed.sheet)
    setLanguage("ru")
    const roundTrip = readSheet(text, s.name).sheet
    assert.equal(roundTrip.notes, s.notes)
    assert.deepEqual(instantiate(roundTrip), en)
  } finally {
    setLanguage("en")
  }
})

test("Unmet requirements stay highlighted in both languages", () => {
  const sheet = blank("Hero")
  sheet.lists.Навыки.push({
    name: "Spell",
    value: "11",
    damage: "",
    requires: { names: ["Talent"], min: 2 }
  })
  for (const lang of ["ru", "en"]) {
    setLanguage(lang)
    const state = instantiate(sheet)
    assert.ok(connections(sheet, state, state).some((r) => r.to === "Spell" && r.disabled))
  }
})

test("Pinned actions follow the token, ignore disabled entries and survive a language change", () => {
  const sheet = blank("Hero")
  sheet.lists.Атаки.push({ name: "Sword", value: "DX+1", damage: "2d6-1" })
  const actor = { instance: instantiate(sheet) }
  const sword = { source: "sheet", key: "check:Sword" }
  const damage = { source: "sheet", key: "damage:Sword" }
  const dodge = { source: "sheet", key: "stat:Уклонение" }
  assert.equal(quickRoll(actor, sword).target, 11)
  assert.equal(quickRoll(actor, damage).dice, "2d6-1")
  assert.equal(quickRoll(actor, dodge).name, "Dodge")
  setLanguage("ru")
  assert.equal(quickRoll(actor, dodge).name, "Уклонение")
  setLanguage("en")
  actor.instance.rolls[0].value = "17"
  assert.equal(quickRoll(actor, sword).target, 17)
  actor.instance.rolls[0].name = enabledName("Sword", false)
  assert.equal(quickRoll(actor, sword), undefined)
  assert.equal(quickRoll(actor, damage), undefined)
  assert.equal(sheetRolls({}).size, 0)
  assert.equal(quickRoll({}, customRoll("Parry", "10", false)).target, 10)
  assert.equal(customRoll("Bow", "1d6+3", true).dice, "1d6+3")
  assert.throws(() => customRoll("Bow", "bogus", true))
  assert.throws(() => customRoll("Parry", "", false))
})

test("Duplicate names and disabled skills never shadow a pinned attack or attribute", () => {
  const actor = {
    instance: {
      stats: { DX: 11 },
      rolls: [
        { name: enabledName("Sword", false), value: "10" },
        { name: "Sword", value: "12", damage: "2d6" },
        { name: "DX", value: "14" }
      ]
    }
  }
  const options = sheetRolls(actor)
  assert.equal(options.get("stat:DX").target, 11)
  assert.equal(options.get("check:DX").target, 14)
  assert.equal(options.get("check2:Sword").target, 12)
  assert.equal(options.get("damage2:Sword").dice, "2d6")
  assert.equal(options.has("check:Sword"), false)
})

test("Encounter templates retain slots but use each deployed actor's own stats", async () => {
  const sheet = blank("Guard")
  sheet.stats.DX = "9-13"
  const point = { x: 0.5, y: 0.5 }
  const map = { actors: [], widthKm: 0.1 }
  const token = {
    origin: point,
    legs: [],
    name: "Guard",
    sheetId: "hero",
    quick: [null, { source: "sheet", key: "stat:DX" }, null]
  }
  const pack = { members: capture(map, [token], 0, 1) }
  const spawn = async (n) =>
    (
      await buildWaves(
        pack,
        map,
        point,
        1,
        async () => sheet,
        () => n
      )
    )[0].actors[0]
  const low = await spawn(0),
    high = await spawn(0.999)
  assert.equal(quickRoll(low, low.quick[1]).target, 9)
  assert.equal(quickRoll(high, high.quick[1]).target, 13)
  low.quick[1] = null
  assert.deepEqual(high.quick, token.quick)
})

const factions = [{ id: "A" }, { id: "B" }]
const debt = { id: "d", from: "A", to: "B", at: 25, settledAt: 65, kind: "debt", detail: "10 silver" }
const rep = { id: "r", from: "A", to: "B", at: 10, kind: "reputation", delta: 3, detail: "Rescue" }
test("Dated relations preserve direction and rewind debt settlement, secrets and reputation", () => {
  const secret = { ...debt, id: "s", kind: "secret", settledAt: undefined, at: 80 }
  const list = [debt, secret, rep, { ...rep, at: 70, delta: -2 }, { ...rep, from: "B", to: "A", delta: 4 }]
  for (const row of list) validateRelation(row, factions)
  assert.deepEqual(relationState(list, 80).active, [secret])
  assert.deepEqual(
    relationState(list, 80).reputation.map((r) => r.delta),
    [1, 4]
  )
  assert.equal(relationState(list, 65).active.length, 0)
  assert.deepEqual(relationState(list, 25).active, [debt])
  assert.equal(relationState(list, 25).reputation[0].delta, 3)
  assert.deepEqual(
    relationLog(list, 25).map((r) => r.at),
    [25, 10, 10]
  )
  assert.deepEqual(
    relationLog(list, 25, true).map((r) => r.at),
    [80, 70, 65, 25, 10, 10]
  )
  assert.equal(relationLog(list, 65)[0].settlement, true)
  assert.equal(relationLog(list, 9).length, 0)
})
test("Reject impossible faction entries", () => {
  for (const patch of [
    { from: "B" },
    { to: "unknown" },
    { detail: " " },
    { settledAt: 24 },
    { at: -1 },
    { kind: "reputation", delta: 0 }
  ])
    assert.throws(() => validateRelation({ ...debt, ...patch }, factions))
})
