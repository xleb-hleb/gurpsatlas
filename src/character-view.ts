import { pointPanel } from "./points-ui"
import { entryCost, traitCost } from "./points"
import { tr, term, statName, itemLabel } from "./i18n.ts"
import { folderControls } from "./folder-ui"
import { layout, type Section } from "./folders"
import { MarkdownRenderChild, Notice, setIcon, TFile } from "obsidian"
import type GurpsAtlas from "./main"
import { connections, range, readable, signed } from "./dependencies"
import { button } from "./ui"
import { editSheet } from "./editor"
import { activeName, enabledName, inactive, traitName, traitLevel, type Entry } from "./rules"
import { groups, instantiate, readSheet, sheetRegion, type Sheet, type Group, type Instance } from "./sheet"

const pages = ["Лист", "Снаряжение", "Связи", "Профиль"] as const
type Page = (typeof pages)[number]
type Preferences = { page: Page; search: string; scroll: Record<string, number>; focus: string }
const statTitles: Record<string, string> = {
  ST: "Сила",
  DX: "Ловкость",
  IQ: "Интеллект",
  HT: "Здоровье",
  WILL: "Воля",
  PER: "Восприятие",
  DR: "Защита"
}
function icon(parent: HTMLElement, name: string) {
  setIcon(parent.createSpan({ cls: "ga-symbol" }), name)
}

function toggle(parent: HTMLElement, label: string, on: boolean, change: (value: boolean) => void) {
  const box = parent.createEl("input", {
    type: "checkbox",
    cls: "ga-switch",
    attr: { "aria-label": label, title: tr("Учитывать · ") + label }
  })
  box.checked = on
  box.onchange = () => change(box.checked)
}

function groupTitle(parent: HTMLElement, title: string, symbol: string, edit: () => void) {
  const bar = parent.createDiv({ cls: "ga-section-head" })
  icon(bar, symbol)
  bar.createEl("strong", { text: title })
  button(bar, tr("Редактировать · ") + title, "pencil", edit, true)
}

export function registerCharacterSheets(plugin: GurpsAtlas) {
  const states = new WeakMap<TFile, Preferences>()
  plugin.registerMarkdownCodeBlockProcessor("gurps-sheet", (source, el, ctx) => {
    const file = plugin.app.vault.getFileByPath(ctx.sourcePath)
    if (!file) return
    const prefs = states.get(file) ?? { page: "Лист", search: "", scroll: {}, focus: "" }
    states.set(file, prefs)
    const view = new CharacterView(plugin, file, el, prefs)
    view.render(source)
    const child = new MarkdownRenderChild(el)
    const redraw = () => view.translate()
    plugin.redrawSheets.add(redraw)
    child.register(() => plugin.redrawSheets.delete(redraw))
    ctx.addChild(child)
  })
}

class CharacterView {
  private sheet!: Sheet
  private low!: Instance
  private high!: Instance
  private all: Entry[] = []
  private area!: HTMLElement
  private source = ""
  private busy = false
  constructor(
    private plugin: GurpsAtlas,
    private file: TFile,
    private root: HTMLElement,
    private prefs: Preferences
  ) {
    root.addClass("ga-sheet")
    root.addEventListener("mousedown", (e) => e.stopPropagation())
    root.addEventListener("click", (e) => e.stopPropagation())
  }

  private edit(page = "Персонаж") {
    void editSheet(this.plugin, this.file, page)
  }

  private async change(apply: (s: Sheet) => void) {
    if (this.busy) return
    this.busy = true
    this.root.setAttribute("aria-busy", "true")
    try {
      const updated = await this.plugin.app.vault.process(this.file, (text) => {
        const region = sheetRegion(text)
        if (!region || region.body.trim().replace(/\r/g, "") !== this.source.trim().replace(/\r/g, ""))
          throw Error(tr("Лист обновлён в другом окне. Повторите изменение."))
        const doc = readSheet(text, this.file.basename)
        apply(doc.sheet)
        return doc.write(doc.sheet)
      })
      const region = sheetRegion(updated)
      if (region && this.root.isConnected) this.render(region.body)
    } catch (e) {
      new Notice(e instanceof Error ? e.message : String(e))
      if (this.root.isConnected) this.render(this.source)
    } finally {
      this.busy = false
      this.root.removeAttribute("aria-busy")
    }
  }

  translate() {
    this.render(this.source)
  }
  render(source: string) {
    this.source = source
    this.root.empty()
    try {
      this.sheet = readSheet(source, this.file.basename).sheet
      this.low = instantiate(this.sheet, () => 0)
      this.high = instantiate(this.sheet, () => 1 - Number.EPSILON)
      this.all = groups.flatMap((g) => this.sheet.lists[g])
      this.header()
      this.attributes()
      const nav = this.root.createDiv({ cls: "ga-sheet-nav" })
      for (const page of pages) {
        const tab = button(nav, term(page), "", () => {
          this.prefs.page = page
          this.prefs.search = ""
          this.prefs.focus = ""
          this.render(this.source)
        })
        tab.setAttribute("aria-pressed", String(page === this.prefs.page))
      }
      if (this.prefs.page !== "Профиль") {
        const search = nav.createEl("input", {
          type: "search",
          value: this.prefs.search,
          placeholder: tr("Поиск"),
          attr: { "aria-label": tr("Поиск по листу") }
        })
        search.oninput = () => {
          this.prefs.search = search.value
          this.prefs.focus = ""
          this.prefs.scroll = {}
          this.body()
        }
      }
      this.area = this.root.createDiv({ cls: "ga-sheet-body" })
      this.body()
    } catch (e) {
      this.root.createDiv({ cls: "ga-warnings", text: String(e) })
      button(this.root, tr("Открыть редактор"), "pencil", () => this.edit())
    }
  }

  private header() {
    const s = this.sheet
    const head = this.root.createDiv({ cls: "ga-identity" })
    const avatar = head.createDiv({ cls: "ga-avatar" })
    const vault = this.plugin.app.vault
    const path = this.plugin.portraitPath(this.file) || this.source.match(/!\[\[([^|\]]+)/)?.[1]
    const img = typeof path === "string" && vault.getFileByPath(path)
    if (img) avatar.createEl("img", { attr: { src: vault.getResourcePath(img), alt: s.name } })
    else icon(avatar, "user-round")
    const details = head.createDiv({ cls: "ga-bio" })
    const title = details.createDiv({ cls: "ga-title" })
    title.createEl("strong", { text: s.name })

    const meta = [s.profile.Игрок, s.profile.Раса, s.profile.ТУ ? tr("ТУ ") + s.profile.ТУ : ""].filter(
      Boolean
    )
    if (meta.length) details.createDiv({ cls: "ga-subtle", text: meta.join(" · ") })
    pointPanel(details)(s)
    const health = details.createDiv({ cls: "ga-pools" })
    for (const key of ["hp", "fp"] as const) {
      const pool = health.createDiv({ cls: "ga-pool ga-" + key })
      const stat = key.toUpperCase()
      const max = this.low.stats[stat]
      const varying = max !== this.high.stats[stat]
      const text = varying ? range(max, this.high.stats[stat]) : this.low[key] + " / " + max
      const adjust = (by: number) =>
        void this.change((sheet) => {
          const value = Math.min(max, this.low[key] + by)
          sheet[key] = value === max ? "" : String(value)
        })
      pool.createEl("strong", { text: stat })
      if (!varying) button(pool, tr("Уменьшить ") + stat, "minus", () => adjust(-1), true)
      pool.createSpan({ text })
      if (!varying)
        button(pool, tr("Восстановить ") + stat, "plus", () => adjust(1), true).disabled =
          this.low[key] >= max
      const meter = pool.createDiv({ cls: "ga-meter" })
      meter.createDiv().style.width = (max ? Math.max(0, Math.min(1, this.low[key] / max)) * 100 : 0) + "%"
    }
    const actions = head.createDiv({ cls: "ga-sheet-actions" })
    button(actions, tr("Изменить"), "pencil", () => this.edit()).addClass("mod-cta")
    button(actions, tr("Кубики"), "dices", () => this.plugin.dice())
  }

  private attributes() {
    const base = this.root.createDiv({ cls: "ga-stats" })
    const derived = this.root.createDiv({ cls: "ga-derived" })
    for (const key of ["ST", "DX", "IQ", "HT", "WILL", "PER", "Скорость", "Ход", "Уклонение", "DR"]) {
      const primary = ["ST", "DX", "IQ", "HT"].includes(key)
      const group = primary ? base : derived
      const canRoll = !["Скорость", "Ход", "DR"].includes(key)
      const block = group.createEl("button", { type: "button", cls: "ga-stat" })
      const label = term(statTitles[key] ?? key)
      block.title = canRoll ? tr("Проверка · ") + label : tr("Показать зависимости · ") + label
      const caption = block.createSpan()
      if (primary) caption.createEl("b", { text: key })
      caption.createSpan({ text: label })
      block.createEl("strong", { text: range(this.low.stats[key], this.high.stats[key]) })
      if (primary) icon(block, "dices")
      block.onclick = () =>
        canRoll ? this.plugin.dice(statName(key), instantiate(this.sheet).stats[key]) : this.connections(key)
    }
    if (this.low.warnings.length) {
      const alerts = this.root.createEl("details", { cls: "ga-issues" })
      alerts.createEl("summary", { text: tr("Невыполненные требования · ") + this.low.warnings.length })
      for (const warning of this.low.warnings) alerts.createDiv({ text: warning })
    }
  }

  private includes(...values: string[]) {
    return values.join(" ").toLowerCase().includes(this.prefs.search.trim().toLowerCase())
  }
  private panel(caption: string, iconName: string, page: string) {
    const section = this.area.createDiv({ cls: "ga-section" })
    groupTitle(section, term(caption), iconName, () => this.edit(page))
    const list = section.createDiv({ cls: "ga-rows" })
    list.onscroll = () => {
      this.prefs.scroll[page] = list.scrollTop
    }
    return list
  }
  private restore(list: HTMLElement, key: string) {
    if (!list.children.length) {
      if (this.prefs.search) list.createDiv({ cls: "ga-empty", text: tr("Совпадений нет") })
      else button(list, tr("Добавить"), "plus", () => this.edit(key)).addClass("ga-add")
    }
    list.scrollTop = this.prefs.scroll[key] ?? 0
  }
  private connections(target: string) {
    this.prefs.page = "Связи"
    this.prefs.focus = target
    this.prefs.search = ""
    this.render(this.source)
  }
  private body() {
    this.area.empty()
    if (this.prefs.page === "Профиль") return this.profile()
    if (this.prefs.page === "Связи") return this.dependencies()
    if (this.prefs.page === "Снаряжение") return this.items("gear")
    this.area.addClass("ga-columns")
    const col = this.area.createDiv({ cls: "ga-stack" })
    for (const group of groups) {
      if (
        !this.sheet.lists[group].length &&
        group !== "Навыки" &&
        !this.sheet.organization?.[group]?.folders.length
      )
        continue
      this.skills(group)
      col.append(this.area.lastElementChild!)
    }
    this.items("traits")
  }

  private tree(list: HTMLElement, key: Section) {
    return folderControls(
      this.plugin.app,
      this.sheet,
      key,
      list.previousElementSibling as HTMLElement,
      (apply) => void this.change((s) => apply(layout(s, key))),
      this.prefs.search.trim().toLowerCase()
    )
  }
  private skills(group: Group) {
    const list = this.panel(group, group === "Атаки" ? "swords" : "graduation-cap", group)
    this.tree(list, group)(list, this.sheet.lists[group].length, (box, i, showAll) => {
      const entry = this.sheet.lists[group][i]
      const name = activeName(entry.name)
      const description = readable(entry)
      if (!showAll && !this.includes(name, description)) return
      const index = this.all.indexOf(entry)
      const active = !entry.name.startsWith(inactive)
      const row = box.createDiv({ cls: "ga-sheet-row" })
      row.toggleClass("is-off", !active)
      toggle(
        row,
        name,
        active,
        (on) =>
          void this.change((s) => {
            s.lists[group][i].name = enabledName(entry.name, on)
          })
      )
      const info = row.createEl("button", {
        type: "button",
        cls: "ga-row-title",
        attr: { title: tr("Связи · ") + name }
      })
      info.createSpan({ text: name })
      const bonuses = this.effectText(name)
      if (entry.cost !== undefined || entry.costFactors)
        bonuses.push(tr("Цена в очках") + " " + entryCost(entry))
      const issue = this.low.warnings.find((w) => w.startsWith(entry.name + " — "))
      info.createEl("small", { text: [description, ...bonuses].join(" · ") })
      if (issue) info.createEl("small", { cls: "ga-problem", text: issue.slice(entry.name.length + 3) })
      info.onclick = () => this.connections(name)
      const lo = +this.low.rolls[index].value,
        hi = +this.high.rolls[index].value
      const roll = button(row, range(lo, hi), "dices", () =>
        this.plugin.dice(name, +instantiate(this.sheet).rolls[index].value)
      )
      roll.title = tr("Бросить 3d6 · ") + name
      roll.setAttribute("aria-label", roll.title)
      roll.addClass("ga-throw")
      roll.disabled = !active
      if (entry.damage)
        button(row, entry.damage, "", () => this.plugin.damage(entry.damage)).disabled = !active
    })
    this.restore(list, group)
  }

  private items(key: "traits" | "gear") {
    const traits = key === "traits",
      title = traits ? "Черты" : "Снаряжение"
    const list = this.panel(title, traits ? "sparkles" : "backpack", title)
    this.tree(list, title)(list, this.sheet[key].length, (box, i, showAll) => {
      const item = this.sheet[key][i]
      const name = traitName(item)
      const notes = this.sheet.effects
        .filter((e) => e.source === name)
        .map((e) => statName(e.target) + " " + signed(e.amount * (e.perLevel ? traitLevel(item) : 1)))
      const cost = traits ? traitCost(item, this.sheet.traitPrices?.[i]) : undefined
      if (cost !== undefined) notes.push(cost + tr(" очк."))
      if (!showAll && !this.includes(item, ...notes)) return
      const active = !item.startsWith(inactive)
      const row = box.createDiv({ cls: "ga-sheet-row" })
      row.toggleClass("is-off", !active)
      toggle(
        row,
        name,
        active,
        (on) =>
          void this.change((s) => {
            s[key][i] = enabledName(item, on)
            // Keep damage already taken when a change reduces the maximum.
            const lower = instantiate({ ...s, hp: "", fp: "" }, () => 0)
            for (const pool of ["hp", "fp"] as const) {
              if (!s[pool]) continue
              const damage = this.low.stats[pool.toUpperCase()] - this.low[pool]
              s[pool] = damage ? String(lower[pool] - damage) : ""
            }
          })
      )
      const info = row.createEl("button", { type: "button", cls: "ga-row-title" })
      info.createSpan({ text: itemLabel(activeName(item)) })
      if (notes.length) info.createEl("small", { text: notes.join(" · ") })
      info.onclick = () => this.connections(name)
      info.title = tr("Показать связи · ") + name
      if (notes.length > (cost === undefined ? 0 : 1))
        button(row, tr("Связи · ") + name, "git-branch", () => this.connections(name), true)
    })
    this.restore(list, title)
  }

  private effectText(name: string) {
    const items = [...this.sheet.traits, ...this.sheet.gear]
    const result: string[] = []
    for (const effect of this.sheet.effects) {
      if (activeName(effect.target) !== name) continue
      const source = items.find((t) => traitName(t) === effect.source && !t.startsWith(inactive))
      if (source)
        result.push(effect.source + " " + signed(effect.amount * (effect.perLevel ? traitLevel(source) : 1)))
    }
    return result
  }

  private dependencies() {
    const list = this.panel("Зависимости", "git-branch", "Модификаторы")
    const focus = this.prefs.focus
    if (focus) button(list, statName(focus), "x", () => this.connections("")).addClass("ga-reset")
    const rows = connections(this.sheet, this.low, this.high, focus).filter((r) =>
      this.includes(r.from, r.to, r.detail)
    )
    for (const { from, to, detail, disabled } of rows) {
      const row = list.createDiv({ cls: "ga-relation" })
      row.toggleClass("is-off", disabled)
      row.createSpan({ text: statName(from) })
      icon(row, "arrow-right")
      const target = button(row, statName(to), "", () => this.connections(to))
      target.title = tr("Все связи · ") + statName(to)
      row.createEl("small", { text: detail })
    }
    if (!rows.length)
      list.createDiv({
        cls: "ga-empty",
        text: focus ? tr("Для этой записи связи не заданы") : tr("Совпадений нет")
      })
  }
  private profile() {
    const list = this.panel("Персонаж", "user-round", "Персонаж")
    for (const [key, value] of Object.entries(this.sheet.profile)) {
      if (!value) continue
      const row = list.createDiv({ cls: "ga-profile-field" })
      row.createSpan({ text: key === "Очки" ? tr("Максимум очков") : term(key) })
      row.createEl("strong", { text: value })
    }
    const link = this.source.match(/\[(?:Открыть в GMentor|Open in GMentor)\]\((https:\/\/[^)\s]+)\)/)
    if (link)
      list.createEl("a", {
        text: tr("Открыть в GMentor"),
        cls: "external-link",
        href: link[1],
        attr: { target: "_blank", rel: "noopener" }
      })
    this.restore(list, "Персонаж")
    const journal = this.panel("Дневник", "notebook-pen", "Дневник")
    if (this.sheet.notes) journal.createDiv({ cls: "ga-journal", text: this.sheet.notes })
    this.restore(journal, "Дневник")
  }
}
