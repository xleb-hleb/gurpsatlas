import { uid } from "./uid.ts"
import { Notice } from "obsidian"
import type GurpsAtlas from "./main"
import { stamp } from "./model"
import { isoMinute, asMinute } from "./calendar"
import { Dialog, button, select, confirmAction, asNumber, type Choice } from "./ui"
import { tr } from "./i18n"
import { kinds, validateRelation, relationLog, relationState, type Faction, type Relation } from "./relations"

export function relationsDialog(p: GurpsAtlas) {
  const d = new Dialog(p.app, tr("Отношения фракций"))
  d.modalEl.addClass("ga-large", "ga-factions")
  const data = p.data
  const factions = (data.factions ??= [])
  const entries = (data.relations ??= [])
  const options = (): Choice[] => factions.map((f) => [f.id, f.name])
  const types: Choice[] = Object.entries(kinds).map(([id, name]) => [id, tr(name)])
  const faction = (id: string) => factions.find((f) => f.id === id)?.name ?? "?"
  let filter = "",
    kind = "",
    future = false

  function save() {
    p.save()
    draw()
  }
  function editFaction(old?: Faction) {
    const form = new Dialog(p.app, old ? tr("Изменить фракцию") : tr("Новая фракция"))
    const name = form.input(tr("Название"), old?.name)
    const notes = form.form.createEl("label", { text: tr("Сведения о фракции") }).createEl("textarea")
    notes.value = old?.notes ?? ""
    if (old)
      button(form.form, tr("Удалить фракцию"), "trash", () => {
        if (entries.some((e) => e.from === old.id || e.to === old.id)) {
          new Notice(tr("Сначала удалите связанные записи истории."))
          return
        }
        confirmAction(p.app, tr("Удалить фракцию") + " · " + old.name, () => {
          factions.splice(factions.indexOf(old), 1)
          if (filter === old.id) filter = ""
          form.close()
          save()
        })
      })
    form.submit(tr("Сохранить"), () => {
      const title = name.value.trim()
      if (!title) throw Error(tr("Введите название фракции"))
      if (factions.some((f) => f !== old && f.name.toLowerCase() === title.toLowerCase()))
        throw Error(tr("Фракция уже существует"))
      const fields = { name: title, notes: notes.value.trim() }
      if (old) Object.assign(old, fields)
      else factions.push({ id: uid(), ...fields })
      save()
    })
  }
  function edit(old?: Relation) {
    const form = new Dialog(p.app, old ? tr("Изменить") : tr("Добавить запись"))
    const mode = form.pick(tr("Отношения фракций"), types, old?.kind || kind || "debt")
    const from = form.pick("", options(), old?.from || filter || factions[0].id)
    const to = form.pick("", options(), old?.to ?? factions.find((f) => f.id !== from.value)?.id)
    const date = form.input(tr("Дата и время"))
    date.type = "datetime-local"
    date.value = isoMinute(data.epoch!, old?.at ?? data.minute)
    const delta = form.input(tr("Изменение репутации"), String(old?.delta ?? 1))
    const label = form.form.createEl("label")
    const prompt = label.createSpan()
    const detail = label.createEl("textarea")
    detail.value = old?.detail ?? ""
    const update = () => {
      const debt = mode.value === "debt",
        secret = mode.value === "secret"
      from.parentElement!.firstElementChild?.setText(
        debt ? tr("Кто должен") : secret ? tr("Кто знает") : tr("Чья репутация")
      )
      to.parentElement!.firstElementChild?.setText(
        debt ? tr("Кому должен") : secret ? tr("Чей секрет") : tr("В чьих глазах")
      )
      delta.parentElement!.hidden = debt || secret
      prompt.setText(debt ? tr("Что должны") : secret ? tr("Содержание секрета") : tr("Причина"))
    }
    mode.onchange = update
    update()
    form.submit(tr("Сохранить"), () => {
      const entry: Relation = {
        id: old?.id ?? uid(),
        kind: mode.value as Relation["kind"],
        from: from.value,
        to: to.value,
        at: asMinute(data.epoch!, date.value),
        detail: detail.value.trim(),
        delta: mode.value === "reputation" ? asNumber(delta) : undefined,
        settledAt: mode.value === "debt" ? old?.settledAt : undefined
      }
      validateRelation(entry, factions)
      if (old) entries[entries.indexOf(old)] = entry
      else entries.push(entry)
      if (filter && filter !== entry.from && filter !== entry.to) filter = ""
      if (kind && entry.kind !== kind) kind = ""
      if (entry.at > data.minute) future = true
      save()
    })
  }
  function rep(from: string, to: string, n: number) {
    return faction(from) + " → " + faction(to) + " · " + tr("Репутация") + " " + (n > 0 ? "+" : "") + n
  }
  function title(e: Relation) {
    if (e.kind === "reputation") return rep(e.from, e.to, e.delta ?? 0)
    return [faction(e.from), e.kind === "debt" ? tr("должен") : tr("знает секрет"), faction(e.to)].join(" ")
  }
  function draw() {
    const root = d.form
    root.empty()
    const top = root.createDiv({ cls: "ga-tabs" })
    button(top, tr("Новая фракция"), "plus", () => editFaction())
    const add = button(top, tr("Добавить запись"), "book-plus", () => edit())
    add.addClass("mod-cta")
    add.disabled = factions.length < 2
    const list = root.createDiv({ cls: "ga-tabs" })
    for (const f of factions) {
      const chip = button(list, f.name, "pencil", () => editFaction(f))
      if (f.notes) chip.title = f.notes
    }
    if (factions.length < 2) {
      d.help(tr("Создайте две фракции, чтобы записать долг, секрет или изменение репутации."))
      return
    }
    const filters = root.createDiv({ cls: "ga-rel-filters" })
    const who = select(filters, [["", tr("Все фракции")], ...options()], filter)
    const type = select(filters, [["", tr("Все типы")], ...types], kind)
    const show = filters.createEl("label", { cls: "ga-tick" })
    const check = show.createEl("input", { type: "checkbox" })
    check.checked = future
    show.createSpan({ text: tr("Показать будущие записи") })
    who.onchange =
      type.onchange =
      check.onchange =
        () => {
          filter = who.value
          kind = type.value
          future = check.checked
          draw()
        }
    const visible = entries.filter(
      (e) => (!kind || e.kind === kind) && (!filter || e.from === filter || e.to === filter)
    )
    const now = data.minute
    const current = root.createDiv({ cls: "ga-rel-current" })
    current.createEl("strong", { text: tr("На текущую дату") + " · " + stamp(data, now, false) })
    const { active, reputation } = relationState(visible, now)
    for (const pair of reputation) current.createDiv({ text: rep(pair.from, pair.to, pair.delta) })
    for (const e of active) current.createDiv({ text: title(e) + " · " + e.detail })
    if (!active.length && !reputation.length) current.createDiv({ text: tr("Нет записей"), cls: "ga-hint" })
    root.createEl("strong", { text: tr("История отношений") })
    const events = relationLog(visible, now, future)
    if (!events.length) d.help(tr("Нет записей"))
    for (const { entry: e, at, settlement } of events) {
      const row = root.createDiv({ cls: "ga-rel-row" })
      const info = row.createDiv()
      info.createDiv({
        cls: "ga-hint",
        text: stamp(data, at, false) + (at > now ? " · " + tr("Будущее") : "")
      })
      info.createEl("strong", {
        text: settlement ? tr("Погашение долга") + " · " + faction(e.from) + " → " + faction(e.to) : title(e)
      })
      info.createDiv({ text: e.detail })
      const bar = row.createDiv({ cls: "ga-actions" })
      if (settlement) {
        button(bar, tr("Снять отметку"), "undo-2", () => {
          delete e.settledAt
          save()
        })
        continue
      }
      if (e.kind === "debt" && e.at <= now && (e.settledAt === undefined || e.settledAt > now))
        button(bar, tr("Погасить"), "check", () => {
          e.settledAt = now
          save()
        })
      button(bar, tr("Изменить"), "pencil", () => edit(e), true)
      button(
        bar,
        tr("Удалить"),
        "trash",
        () =>
          confirmAction(p.app, tr("Удалить запись?") + " · " + e.detail, () => {
            entries.splice(entries.indexOf(e), 1)
            save()
          }),
        true
      )
    }
  }
  draw()
  d.open()
}
