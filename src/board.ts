import { sceneLabel } from "./buildings"
import { encounters, reserves } from "./encounter-ui"
import { order, advance, turnOf, resetTurns, labels } from "./combat"
import { groupDialog, modifierDialog, stances, strikeDialog, undo } from "./battle-ui"
import { planDialog, showPlan, sessionDialog } from "./planner"
import { ItemView, Notice, type WorkspaceLeaf } from "obsidian"
import type GurpsAtlas from "./main"
import { stamp, type Actor, type BoardCard, type Scene } from "./model"
import { attributes, instantiate, readSheet } from "./sheet"
import { editSheet, sheetPicker } from "./editor"
import { asNumber, button, confirmAction, Dialog, select } from "./ui"

export const BOARD = "gurps-gm-board"

export async function templateFor(plugin: GurpsAtlas, path: string) {
  if (!path) return
  const file = plugin.app.vault.getFileByPath(path)
  if (!file) return
  const text = await plugin.app.vault.read(file)
  if (!plugin.sheetId(file) && !/^gurps-id:/m.test(text) && !/^```gurps\s*$/m.test(text)) return
  return readSheet(text, file.basename).sheet
}

export function instanceDialog(plugin: GurpsAtlas, actor: Actor) {
  const dialog = new Dialog(plugin.app, actor.name + " · экземпляр")
  const state = actor.instance
  if (!state) {
    dialog.help("Загрузите параметры из привязанного листа или задайте базовые значения для этого жетона.")
    dialog.submit("Создать параметры", async () => {
      const sheet = await templateFor(plugin, actor.file)
      actor.instance = instantiate(sheet ?? readSheet("", actor.name).sheet)
      plugin.refresh()
      instanceDialog(plugin, actor)
    })
    return
  }
  dialog.modalEl.addClass("ga-large")
  const tabs = dialog.form.createDiv({ cls: "ga-tabs" })
  button(tabs, "Полное восстановление", "heart", () => {
    hp.value = String(state.stats.HP)
    fp.value = String(state.stats.FP)
  })
  const file = plugin.resolve(actor)
  if (file && plugin.sheetId(file))
    button(tabs, "Редактировать исходный лист", "pencil", () => void editSheet(plugin, file))
  const hp = dialog.input("HP из " + state.stats.HP, String(state.hp))
  const fp = dialog.input("FP из " + state.stats.FP, String(state.fp))
  const initiative = dialog.input("Инициатива", String(state.initiative))
  const status = dialog.input("Состояние", state.status, "Например, оглушён")
  const notes = dialog.form.createEl("textarea", { placeholder: "Заметки об этом экземпляре" })
  notes.value = state.notes
  const checks = dialog.form.createDiv({ cls: "ga-checks" })
  if (state.warnings?.length) dialog.form.createDiv({ cls: "ga-warnings", text: state.warnings.join("\n") })
  for (const key of attributes) {
    if (["HP", "FP", "Скорость", "Ход", "DR"].includes(key)) continue
    button(checks, key + " · " + state.stats[key], "dices", () => plugin.dice(key, state.stats[key]))
  }
  for (const row of state.rolls) {
    button(checks, row.name + " · " + row.value, "dices", () => plugin.dice(row.name, +row.value))
    if (row.damage) button(checks, "Урон " + row.damage, "swords", () => plugin.damage(row.damage))
  }
  dialog.help("Скорость " + state.stats.Скорость + " · Ход " + state.stats.Ход + " · DR " + state.stats.DR)
  dialog.submit("Сохранить", () => {
    Object.assign(state, {
      hp: asNumber(hp, -1e6, state.stats.HP),
      fp: asNumber(fp, -1e6, state.stats.FP),
      initiative: asNumber(initiative, -1e6, 1e6, false),
      status: status.value.trim(),
      notes: notes.value
    })
    plugin.refresh()
  })
}

export class Board extends ItemView {
  constructor(
    leaf: WorkspaceLeaf,
    private plugin: GurpsAtlas
  ) {
    super(leaf)
  }
  getViewType() {
    return BOARD
  }
  getDisplayText() {
    return "Доска мастера"
  }
  getIcon() {
    return "panels-top-left"
  }
  async onOpen() {
    this.render()
  }

  private card(existing?: BoardCard, event = false) {
    const data = this.plugin.data
    const d = new Dialog(
      this.app,
      existing ? "Изменить карточку" : event ? "Запись в журнал" : "Карточка мастера"
    )
    const title = d.input("Заголовок", existing?.title, "Сюжет, встреча или персонаж")
    const text = d.form.createEl("textarea", { placeholder: "Текст карточки" })
    const timing = d.pick(
      "Время записи",
      [
        ["none", "Без даты"],
        ...(existing?.at !== undefined
          ? [["keep", "Оставить · " + stamp(data, existing.at)] as [string, string]]
          : []),
        ["now", "Текущее · " + stamp(data)]
      ],
      existing?.at !== undefined ? "keep" : event ? "now" : "none"
    )
    text.value = existing?.text ?? ""
    const map = d.pick(
      "Где показать",
      [["", "Вся кампания"], ...data.maps.map((m) => [m.id, sceneLabel(data, m)] as [string, string])],
      existing?.map ?? data.current
    )
    const file = d.pick(
      "Закрепить заметку",
      [
        ["", "Без заметки"],
        ...this.app.vault.getMarkdownFiles().map((f) => [f.path, f.path] as [string, string])
      ],
      existing?.file
    )
    if (existing)
      button(d.form, "Удалить карточку", "trash-2", () => {
        confirmAction(this.app, "Убрать «" + existing.title + "» с доски?", () => {
          data.cards = data.cards?.filter((c) => c !== existing)
          this.plugin.save()
          d.close()
        })
      })
    d.submit("Сохранить", () => {
      const values = {
        title:
          title.value.trim() || this.app.vault.getFileByPath(file.value)?.basename || text.value.slice(0, 40),
        text: text.value,
        at: timing.value === "now" ? data.minute : timing.value === "keep" ? existing?.at : undefined,
        map: map.value,
        file: file.value
      }
      if (!values.title) throw Error("Добавьте заголовок, текст или заметку")
      if (existing) Object.assign(existing, values)
      else
        (data.cards ??= []).unshift({
          ...values,
          id: crypto.randomUUID()
        })
      this.plugin.save()
    })
  }
  private roster(map: Scene) {
    const plugin = this.plugin
    const root = this.contentEl
    const turn = turnOf(plugin.data, map)
    const actors = order(map)
    const current = actors.findIndex((a) => a.id === turn.actor)
    const bar = root.createDiv({ cls: "ga-tabs" })
    bar.createEl("strong", { text: "Раунд " + turn.round })
    button(bar, current < 0 ? "Начать" : "Следующий ход", "step-forward", () => {
      advance(plugin.data, map)
      plugin.refresh()
    })
    button(
      bar,
      "Сбросить ходы",
      "rotate-ccw",
      () => {
        resetTurns(plugin.data, map)
        plugin.refresh()
      },
      true
    )
    button(bar, "Попадание", "crosshair", () => strikeDialog(plugin, map))
    button(bar, "Проверка всех", "dices", () => groupDialog(plugin, map, actors))
    button(bar, "Поправки", "sliders-horizontal", () => modifierDialog(plugin, map))
    if (map.battle?.last) button(bar, "Отменить удар", "undo-2", () => undo(plugin, map))
    for (const actor of actors) {
      const row = root.createDiv({ cls: "ga-combat ga-" + actor.kind })
      if (actor.id === turn.actor) row.addClass("ga-active")
      const state = actor.instance
      const head = row.createDiv({ cls: "ga-tabs" })
      button(head, actor.name, "user", () => instanceDialog(plugin, actor))
      button(head, "Манёвр и состояния", "activity", () => stances(plugin, map, actor), true)
      if (labels(actor)) row.createDiv({ text: labels(actor) })
      if (actor.file)
        button(head, "Лист", "book-open", () => void plugin.openNote(plugin.resolve(actor)?.path ?? ""), true)
      if (!state) {
        button(head, "Параметры", "plus", () => instanceDialog(plugin, actor))
        continue
      }
      head.createSpan({ text: "ИН " + state.initiative + " · DR " + state.stats.DR, cls: "ga-hint" })
      const counters = row.createDiv({ cls: "ga-tabs" })
      for (const key of ["hp", "fp"] as const) {
        const max = state.stats[key.toUpperCase()]
        const counter = counters.createDiv({ cls: "ga-counter" })
        button(
          counter,
          "−1 " + key,
          "minus",
          () => {
            state[key] = Math.max(-1e6, state[key] - 1)
            plugin.refresh()
          },
          true
        )
        const label = counter.createSpan({ text: key.toUpperCase() + " " + state[key] + "/" + max })
        if (state[key] <= max / 3) label.addClass("ga-low")
        button(
          counter,
          "+1 " + key,
          "plus",
          () => {
            state[key] = Math.min(state[key] + 1, max)
            plugin.refresh()
          },
          true
        )
      }
    }
  }
  render() {
    const root = this.contentEl
    const data = this.plugin.data
    const scroll = root.scrollTop
    root.empty()
    root.addClass("ga-board")
    const banner = root.createDiv({ cls: "ga-banner" })
    banner.createEl("strong", { text: "Доска мастера" })
    banner.createEl("time", { text: stamp(data) })
    const top = root.createDiv({ cls: "ga-tabs" })
    button(top, "Атлас", "map", () => void this.plugin.show())
    button(top, "План кампании", "gantt-chart", () => void showPlan(this.plugin))
    button(top, "Редактор", "book-user", () => sheetPicker(this.plugin))
    button(top, "Встречи", "dices", () => encounters(this.plugin))
    button(top, "Итоги сессии", "notebook-text", () => sessionDialog(this.plugin))
    button(top, "Кубики", "dices", () => this.plugin.dice())
    const map = data.maps.find((m) => m.id === data.current)
    if (map) {
      const maps = select(
        root,
        data.maps.map((m) => [m.id, sceneLabel(data, m)]),
        map.id
      )
      maps.onchange = () => {
        data.current = maps.value
        this.plugin.refresh()
      }
    }
    if (map?.waves?.length)
      button(root, "Подкрепление · " + map.waves.length, "users", () => reserves(this.plugin, map))
    if (map?.actors.length) {
      root.createEl("strong", { cls: "ga-caption", text: "Участники · " + map.actors.length })
      this.roster(map)
    }
    root.createEl("strong", { cls: "ga-caption", text: "Заметки и события" })
    const toolbar = root.createDiv({ cls: "ga-tabs" })
    button(toolbar, "Задание", "list-plus", () => planDialog(this.plugin, "Задание"))
    button(toolbar, "Карточка", "plus", () => this.card())
    button(toolbar, "Записать событие", "notebook-pen", () => this.card(undefined, true))
    const cards = data.cards?.filter((c) => !c.map || c.map === data.current) ?? []
    if (!cards.length)
      root.createDiv({
        cls: "ga-hint",
        text: "Добавьте конспект сцены, закрепите заметку или запишите событие с игровым временем."
      })
    for (const card of cards) {
      const entry = root.createDiv({ cls: "ga-card" })
      const header = entry.createDiv({ cls: "ga-tabs" })
      header.createEl("strong", { text: card.title })
      button(header, "Изменить карточку", "pencil", () => this.card(card), true)
      if (card.at !== undefined) entry.createDiv({ cls: "ga-hint", text: stamp(data, card.at) })
      if (card.text) entry.createDiv({ cls: "ga-card-text", text: card.text })
      if (card.file)
        button(
          entry,
          this.app.vault.getFileByPath(card.file)?.basename || card.file,
          "file-text",
          () => void this.plugin.openNote(card.file)
        )
    }
    root.scrollTop = scroll
  }
}
