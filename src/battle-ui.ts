import { Notice } from "obsidian"
import type GurpsAtlas from "./main"
import { type Scene, type Actor } from "./model"
import {
  advance,
  adjustments,
  applyStrike,
  areas,
  checks,
  damageTypes,
  injury,
  labels,
  maneuvers,
  order,
  postures,
  record,
  resetTurns,
  stance,
  sum,
  testRoll,
  turnOf,
  undoStrike,
  type Adjustment,
  type Area,
  type Damage
} from "./combat"
import { Dialog, asNumber, button, type Choice } from "./ui"
import { damageDice } from "./sheet"
import { inactive } from "./rules"

const options = (names: readonly string[]): Choice[] => names.map((n) => [n, n])
const sign = (n: number) => (n > 0 ? "+" + n : String(n))
function numberInput(el: HTMLInputElement) {
  el.type = "number"
  el.step = "1"
  return el
}

export function stances(p: GurpsAtlas, map: Scene, a: Actor) {
  const d = new Dialog(p.app, a.name + " · манёвр и состояния")
  const s = structuredClone(stance(a))
  const move = d.pick("Манёвр", options(maneuvers), s.maneuver)
  const posture = d.pick("Положение", options(postures), s.posture)
  const status = a.instance ? d.input("Постоянное состояние", a.instance.status) : null
  const list = d.form.createDiv({ cls: "ga-effects-list" })
  function draw() {
    list.empty()
    s.effects.forEach((effect, i) => {
      const row = list.createDiv({ cls: "ga-line" })
      const name = row.createEl("input", {
        value: effect.name,
        placeholder: "Состояние",
        attr: { "aria-label": "Состояние" }
      })
      name.oninput = () => (effect.name = name.value.trim())
      const time = numberInput(
        row.createEl("input", {
          value: String(effect.remaining ?? ""),
          placeholder: "∞",
          attr: { "aria-label": "Ходов" }
        })
      )
      time.min = "1"
      time.max = "9999"
      time.oninput = () => (effect.remaining = time.value ? Number(time.value) : undefined)
      button(
        row,
        "Снять",
        "x",
        () => {
          s.effects.splice(i, 1)
          draw()
        },
        true
      )
    })
  }
  draw()
  const bar = d.form.createDiv({ cls: "ga-tabs" })
  for (const label of ["Оглушён", "Шок", "Горит", "Другое"])
    button(bar, label, "plus", () => {
      s.effects.push({ name: label === "Другое" ? "" : label, remaining: 1 })
      draw()
    })
  d.help(
    "Срок в ходах персонажа. 1 — до начала его следующего хода. Пустое поле оставляет эффект до ручного снятия."
  )
  d.submit("Применить", () => {
    if (
      s.effects.some(
        (e) => !e.name || (e.remaining !== undefined && (!Number.isInteger(e.remaining) || e.remaining < 1))
      )
    )
      throw Error("Укажите название и целое число ходов")
    s.maneuver = move.value
    s.posture = posture.value
    a.stance = s
    if (status && a.instance) a.instance.status = status.value.trim()
    record(map, a.name + " · " + (labels(a) || "Стоя"))
    p.refresh()
  })
}

export function breakdown(items: Adjustment[]) {
  return (
    items
      .filter((v) => v.on)
      .map((v) => v.name + " " + sign(v.value))
      .join(" · ") || "Без поправок"
  )
}
function adjustmentsForm(d: Dialog, map: Scene) {
  const items = structuredClone(adjustments(map))
  const box = d.form.createDiv({ cls: "ga-mods" })
  const readout = d.help("")
  const update = () => readout.setText(breakdown(items) + " → " + sign(sum(items)))
  for (const item of items) {
    const row = box.createEl("label")
    const tick = row.createEl("input", { type: "checkbox" })
    tick.checked = item.on
    tick.onchange = () => {
      item.on = tick.checked
      update()
    }
    row.createSpan({ text: item.name })
    const input = numberInput(
      row.createEl("input", { value: String(item.value), attr: { "aria-label": item.name } })
    )
    input.min = "-999"
    input.max = "999"
    input.oninput = () => {
      item.value = Number(input.value)
      item.on = tick.checked = true
      update()
    }
  }
  update()
  return items
}
export function modifierDialog(p: GurpsAtlas, map: Scene) {
  const d = new Dialog(p.app, "Поправки · " + map.name)
  d.help(
    "Включённые поправки действуют на проверки 3d6 на этой карте, включая проверки из листов. На урон не влияют."
  )
  const items = adjustmentsForm(d, map)
  d.submit("Сохранить на карте", () => {
    ;(map.battle ??= {}).adjustments = items
    p.refresh()
  })
}

export function groupDialog(p: GurpsAtlas, map: Scene, group: Actor[]) {
  const d = new Dialog(
    p.app,
    group.length === 1 ? "Проверка · " + group[0].name : "Групповая проверка · " + group.length
  )
  const actors = group.map((actor) => ({ actor, values: checks(actor) }))
  const keys = [...new Set(actors.flatMap((a) => [...a.values.keys()]))]
  if (!keys.length) return void new Notice("Сначала задайте параметры жетонов")
  const skill = d.pick("Характеристика или навык", options(keys), keys[0])
  const mods = adjustmentsForm(d, map)
  const extra = numberInput(d.input("Разовая поправка", "0"))
  const results = d.form.createDiv({ cls: "ga-group-results" })
  function draw(roll = false) {
    const delta = sum(mods) + asNumber(extra)
    results.empty()
    for (const { actor, values } of actors) {
      const row = results.createDiv()
      const base = values.get(skill.value)
      row.createEl("strong", { text: actor.name })
      if (base === undefined) {
        row.createSpan({ text: "Нет значения" })
        continue
      }
      row.createSpan({ text: base + " " + sign(delta) + " = " + (base + delta) })
      if (roll) {
        const result = testRoll(base, delta)
        const detail =
          result.dice.join(" + ") +
          " = " +
          result.total +
          " · " +
          result.outcome +
          " (" +
          sign(result.margin) +
          ")"
        row.createEl("small", {
          text: detail,
          cls: result.outcome.includes("успех") || result.outcome === "Успех" ? "ga-good" : "ga-low"
        })
        record(map, actor.name + " · " + skill.value + " " + result.target + " · " + detail)
      }
    }
    if (roll) p.refresh()
  }
  draw()
  extra.min = "-10000"
  extra.max = "10000"
  extra.required = true
  d.form.oninput = d.form.onchange = () => {
    if (d.form.checkValidity()) draw()
    else results.empty()
  }
  d.help("Поправки здесь разовые. Разница в скобках — итоговый уровень минус сумма 3d6.")
  const buttons = d.form.createDiv({ cls: "ga-actions" })
  button(buttons, "Готово", "check", () => d.close())
  const run = () => {
    try {
      if (d.form.reportValidity()) draw(true)
    } catch (e) {
      new Notice(String(e))
    }
  }
  button(buttons, "Бросить 3d6", "dices", run).addClass("mod-cta")
  d.form.onsubmit = (e) => {
    e.preventDefault()
    run()
  }
  d.open()
}

export function strikeDialog(p: GurpsAtlas, map: Scene, preferred?: Actor) {
  const targets = order(map).filter((a) => a.instance)
  if (!targets.length) return void new Notice("Для расчёта урона задайте параметры хотя бы одному жетону")
  const attacker = map.actors.find((a) => a.id === turnOf(p.data, map).actor)
  const d = new Dialog(p.app, "Попадание" + (attacker ? " · " + attacker.name : ""))
  d.form.addClass("ga-strike")
  const target = d.pick(
    "Цель",
    targets.map((a) => [a.id, a.name + " · " + a.instance!.hp + " HP"]),
    (preferred?.instance ? preferred : (targets.find((a) => a !== attacker) ?? targets[0])).id
  )
  const get = () => targets.find((a) => a.id === target.value)!
  const zone = d.pick("Зона", options(areas), areas[0])
  const type = d.pick(
    "Тип урона",
    Object.entries(damageTypes).map(([v, n]) => [v, n + " · " + v]),
    "cr"
  )
  const armor = numberInput(d.input("DR зоны без костей", String(get().instance!.stats.DR)))
  const raw = numberInput(d.input("Базовый урон", "1"))
  const dice = d.input("Бросок урона", "1d6")
  const attacks = attacker?.instance?.rolls.filter((r) => r.damage && !r.name.startsWith(inactive)) ?? []
  if (attacks.length) {
    const pick = d.pick(
      "Атака",
      attacks.map((r, i) => [String(i), r.name + " · " + r.damage]),
      "0"
    )
    dice.value = attacks[0].damage
    pick.onchange = () => {
      dice.value = attacks[+pick.value].damage
    }
  }
  const faces = d.help("")
  button(d.form, "Бросить урон", "dices", () => {
    try {
      const { count, modifier } = damageDice(dice.value)
      if (count < 1 || count > 100) throw Error("От 1 до 100 кубиков")
      const values = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * 6))
      const total = values.reduce((a, b) => a + b) + modifier
      raw.value = String(Math.max(type.value === "cr" ? 0 : 1, total))
      faces.setText(values.join(" + ") + " " + sign(modifier) + " = " + total)
      update()
    } catch (e) {
      new Notice(String(e))
    }
  })
  const preview = d.form.createDiv({ cls: "ga-impact" })
  function calculate() {
    const victim = get(),
      s = victim.instance!
    const result = injury(
      asNumber(raw, 0, 1e6),
      asNumber(armor, 0, 1e6),
      type.value as Damage,
      zone.value as Area,
      s.stats.HP
    )
    const detail =
      raw.value +
      " − DR " +
      result.dr +
      " → " +
      result.through +
      " × " +
      result.factor +
      (Number.isFinite(result.cap) ? " · предел " + result.cap : "")
    return { victim, s, result, detail }
  }
  function update() {
    try {
      const { s, result, detail } = calculate()
      preview.empty()
      preview.createSpan({ text: detail })
      preview.createEl("strong", {
        text: "−" + result.loss + " HP   ·   " + s.hp + " → " + (s.hp - result.loss)
      })
    } catch {
      preview.setText("Проверьте значения урона и DR")
    }
  }
  target.onchange = () => {
    armor.value = String(get().instance!.stats.DR)
    update()
  }
  d.form.oninput = update
  d.form.onchange = update
  update()
  d.help(
    "Расчёт для обычного человека. Для черепа добавляется DR 2. Особые свойства, делитель брони и последствия травмы учитывайте вручную."
  )
  d.submit("Применить к HP", () => {
    const { victim, result } = calculate()
    applyStrike(
      map,
      victim,
      result.loss,
      victim.name + " · " + zone.value + " · " + type.value + " · −" + result.loss + " HP"
    )
    p.refresh()
  })
}
export function undo(p: GurpsAtlas, map: Scene) {
  try {
    undoStrike(map)
    p.refresh()
  } catch (e) {
    new Notice(String(e))
  }
}

export function roundBar(p: GurpsAtlas, map: Scene, root: HTMLElement, focus: (a: Actor) => void) {
  const turn = turnOf(p.data, map)
  const orderList = order(map)
  const strip = root.createDiv({ cls: "ga-rounds" })
  const here = orderList.findIndex((a) => a.id === turn.actor)
  strip.createEl("strong", { text: "Раунд " + turn.round })
  const track = strip.createDiv({ cls: "ga-turn-track" })
  for (const [i, a] of orderList.entries()) {
    const b = button(track, i + 1 + "  " + a.name, "", () => focus(a))
    b.toggleClass("is-done", i < here)
    b.toggleClass("is-current", i === here)
  }
  const active = track.querySelector<HTMLElement>(".is-current")
  if (active) track.scrollLeft = active.offsetLeft - track.clientWidth / 2 + active.clientWidth / 2
  button(
    strip,
    "Сбросить ходы",
    "rotate-ccw",
    () => {
      resetTurns(p.data, map)
      p.refresh()
    },
    true
  )
  button(strip, here < 0 ? "Начать бой" : "Следующий ход", "step-forward", () => {
    const next = advance(p.data, map)
    if (next) focus(next)
    p.refresh()
  }).addClass("mod-cta")
}
