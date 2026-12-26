import type GurpsAtlas from "./main"
import type { Actor } from "./model"
import { type QuickAction, type QuickRoll, customRoll, sheetRolls, quickRoll } from "./quick"
import { Dialog, button, type Choice } from "./ui"
import { tr } from "./i18n"

function caption(roll: QuickRoll) {
  return roll.name + " · " + ("dice" in roll ? roll.dice : roll.target)
}

export function configureActions(p: GurpsAtlas, actor: Actor) {
  const d = new Dialog(p.app, actor.name + " · " + tr("Быстрые действия"))
  d.help(tr("Оставьте слот пустым, чтобы убрать действие. Уровни берутся из параметров жетона."))
  const available = sheetRolls(actor)
  const slots = Array.from({ length: 3 }, (_, i) => {
    const old = actor.quick?.[i]
    const options: Choice[] = [["", tr("Пусто")]]
    for (const [key, roll] of available)
      options.push([
        key,
        ("dice" in roll ? tr("Урон из листа") : tr("Проверка из листа")) + " · " + caption(roll)
      ])
    if (old?.source === "sheet" && !available.has(old.key))
      options.push([old.key, tr("Нет в листе") + " · " + old.key.slice(old.key.indexOf(":") + 1)])
    options.push(["custom", tr("Своя проверка")], ["damage", tr("Свой урон")])
    const mode = d.pick(tr("Действие ") + (i + 1), options, old?.source === "sheet" ? old.key : old?.source)
    const name = d.input(
      tr("Название действия"),
      old && "name" in old ? old.name : "",
      tr("Например, Парирование")
    )
    const value = d.input(
      "",
      old && "dice" in old ? old.dice : old && "target" in old ? String(old.target) : ""
    )
    const update = () => {
      const custom = mode.value === "custom" || mode.value === "damage"
      name.parentElement!.hidden = value.parentElement!.hidden = !custom
      value.parentElement!.firstElementChild?.setText(mode.value === "damage" ? tr("Урон") : tr("Уровень"))
      value.placeholder = mode.value === "damage" ? "2d6+1" : "12"
    }
    mode.onchange = update
    update()
    return (): QuickAction | null => {
      if (!mode.value) return null
      if (mode.value === "custom" || mode.value === "damage")
        return customRoll(name.value, value.value, mode.value === "damage")
      if (!available.has(mode.value) && old?.source === "sheet") return old
      return { source: "sheet", key: mode.value }
    }
  })
  d.submit(tr("Сохранить"), () => {
    actor.quick = slots.map((read) => read())
    p.refresh()
  })
}

export function quickBar(p: GurpsAtlas, parent: HTMLElement, actor: Actor) {
  const bar = parent.createDiv({ cls: "ga-quick" })
  const actions = actor.quick?.filter((a) => a !== null) ?? []
  for (const action of actions) {
    const roll = quickRoll(actor, action)
    if (!roll) {
      button(bar, tr("Нет в листе"), "triangle-alert", () => configureActions(p, actor))
      continue
    }
    button(bar, caption(roll), "dice-3", () => {
      const current = quickRoll(actor, action)
      if (!current) return configureActions(p, actor)
      if ("dice" in current) p.damage(current.dice)
      else p.dice(actor.name + " · " + current.name, current.target)
    })
  }
  button(
    bar,
    actions.length ? tr("Настроить действия") : tr("Быстрые действия"),
    "pin",
    () => configureActions(p, actor),
    !!actions.length
  )
}
