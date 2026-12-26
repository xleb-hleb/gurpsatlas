import { traitCost, validateCosts } from "./points"
import { portraitPicker } from "./portrait"
import { pointPanel } from "./points-ui"
import { uid } from "./uid.ts"
import { locale, tr, term, statName, itemLabel } from "./i18n.ts"
import { library } from "./library"
import { editorTree } from "./folder-ui"
import { dropIndex } from "./folders"
import { activeName, enabledName, inactive, requirementLabel, training, traitName } from "./rules.ts"
import { Notice, TFile, requestUrl } from "obsidian"
import type GurpsAtlas from "./main"
import {
  attributes,
  groups,
  instantiate,
  newBody,
  profileKeys,
  readSheet,
  type Entry,
  type Sheet
} from "./sheet"
import { Dialog, asNumber, button, select, asyncAction } from "./ui"
import { sheetText, mentorUrl, parseMentor, fillMissingPrices } from "./mentor"

export function field(
  parent: HTMLElement,
  label: string,
  value: string,
  set: (v: string) => void,
  hint = ""
) {
  const box = parent.createEl("label")
  if (label) box.createSpan({ text: label })
  const input = box.createEl("input", {
    type: "text",
    value,
    placeholder: hint,
    attr: { "aria-label": label || hint }
  })
  input.oninput = () => set(input.value.trim())
  return input
}

function lines(
  plugin: GurpsAtlas,
  parent: HTMLElement,
  items: string[],
  label: string,
  sheet: Sheet,
  refresh: () => void,
  source?: string
) {
  const key = items === sheet.traits ? "Черты" : "Снаряжение"
  if (key === "Черты")
    parent.createDiv({
      cls: "ga-hint",
      text: tr("Укажите цену со знаком минус для недостатка. Ноль означает бесплатную черту.")
    })
  const draw = editorTree(plugin.app, sheet, key, parent, () => {
    render()
    refresh()
  })
  const list = parent.createDiv({ cls: "ga-lines" })
  const render = () => {
    list.empty()
    draw()(list, items.length, (box, i) => {
      const value = items[i]
      const wrapper = key === "Черты" ? box.createDiv({ cls: "ga-priced-trait" }) : box
      const row = wrapper.createDiv({ cls: "ga-line" })
      const enabled = row.createEl("input", {
        type: "checkbox",
        attr: { "aria-label": tr("Учитывать при расчёте") }
      })
      enabled.checked = !value.startsWith(inactive)
      const update = (s: string) => {
        items[i] = (enabled.checked ? "" : inactive) + s
      }
      const original = traitName(value)
      const input = field(row, "", itemLabel(activeName(value)), update, label)
      if (key === "Черты") {
        const cost = wrapper.createDiv({ cls: "ga-trait-cost" })
        const price = sheet.traitPrices?.[i]
        const change = () => {
          const next =
            base.value.trim() || per.value.trim()
              ? {
                  roundDown: price?.roundDown,
                  base: Number(base.value.replace(",", ".")),
                  perLevel: Number(per.value.replace(",", "."))
                }
              : null
          ;(sheet.traitPrices ??= [])[i] = next
          display()
        }
        const base = field(cost, tr("Базовая цена"), price ? String(price.base) : "", change, "±0")
        const per = field(cost, tr("За уровень"), price?.perLevel ? String(price.perLevel) : "", change, "±0")
        const result = cost.createEl("strong")
        function display() {
          const n = traitCost(items[i], sheet.traitPrices?.[i])
          result.setText(n === undefined || !Number.isFinite(n) ? "—" : n + tr(" очк."))
        }
        input.addEventListener("input", display)
        display()
      }
      enabled.onchange = () => {
        update(input.value.trim())
        refresh()
      }
      input.onchange = () => {
        const next = traitName(items[i])
        if (next && original && next !== original) {
          for (const effect of sheet.effects) if (effect.source === original) effect.source = next
          render()
        }
        refresh()
      }
      button(
        row,
        tr("Убрать"),
        "x",
        () => {
          const source = traitName(items[i])
          items.splice(i, 1)
          dropIndex(sheet, key, i)
          if (!items.some((item) => traitName(item) === source))
            for (let j = sheet.effects.length - 1; j >= 0; j--)
              if (sheet.effects[j].source === source) {
                sheet.effects.splice(j, 1)
                dropIndex(sheet, "Модификаторы", j)
              }
          render()
          refresh()
        },
        true
      )
    })
  }
  render()
  if (source && key === "Черты") {
    const update = button(
      parent,
      tr("Загрузить цены из GMentor"),
      "download",
      asyncAction(async () => {
        update.disabled = true
        try {
          const response = await requestUrl({ url: mentorUrl(source).data, throw: false })
          if (response.status !== 200) throw Error(tr("GMentor вернул код ") + response.status)
          const added = fillMissingPrices(sheet, parseMentor(response.text).sheet)
          render()
          refresh()
          new Notice(
            tr("Добавлено цен") + " · " + added + ". " + tr("Заполнены недостающие цены и коэффициенты.")
          )
        } finally {
          update.disabled = false
        }
      })
    )
    parent.prepend(update)
  }
  button(parent, tr("Библиотека"), "library", () =>
    library(plugin, sheet, items === sheet.traits ? "Черты" : "Снаряжение", () => {
      render()
      refresh()
    })
  )
  button(parent, tr("Добавить"), "plus", () => {
    items.push("")
    render()
    refresh()
    list.lastElementChild?.querySelector<HTMLInputElement>("input[type=text]")?.focus()
  })
}

function effectsPanel(plugin: GurpsAtlas, page: HTMLElement, sheet: Sheet, refresh: () => void) {
  page.empty()
  page.createDiv({
    cls: "ga-hint",
    text: tr(
      "Источник → параметр или навык → поправка. Для поуровневой черты укажите уровень в её названии, например «Талант · ур. 2»."
    )
  })
  const sources = [...new Set([...sheet.traits, ...sheet.gear].filter(Boolean).map(traitName))]
  const targets = [...attributes, ...groups.flatMap((g) => sheet.lists[g].map((e) => e.name))]
  const options = (values: string[], selected: string): [string, string][] =>
    [...new Set([selected, ...values])].map((v) => [v, statName(v)])
  const draw = editorTree(plugin.app, sheet, "Модификаторы", page, () =>
    effectsPanel(plugin, page, sheet, refresh)
  )
  draw()(page, sheet.effects.length, (box, index) => {
    const effect = sheet.effects[index]
    const row = box.createDiv({ cls: "ga-effect" })
    const source = select(row, options(sources, effect.source), effect.source)
    const target = select(row, options(targets, effect.target), effect.target)
    source.onchange = () => {
      effect.source = source.value
      refresh()
    }
    target.onchange = () => {
      effect.target = target.value
      refresh()
    }
    field(row, "", String(effect.amount), (v) => (effect.amount = Number(v.replace(",", "."))), "±")
    const label = row.createEl("label", { cls: "ga-tick" })
    const per = label.createEl("input", { type: "checkbox" })
    label.createSpan({ text: tr("За ур.") })
    per.checked = effect.perLevel
    per.onchange = () => {
      effect.perLevel = per.checked
      refresh()
    }
    button(
      row,
      tr("Убрать"),
      "x",
      () => {
        sheet.effects.splice(index, 1)
        dropIndex(sheet, "Модификаторы", index)
        effectsPanel(plugin, page, sheet, refresh)
        refresh()
      },
      true
    )
  })
  button(page, tr("Добавить модификатор"), "plus", () => {
    if (!sources.length) return void new Notice(tr("Сначала добавьте черту или предмет"))
    sheet.effects.push({ source: sources[0], target: "DX", amount: 1, perLevel: false })
    effectsPanel(plugin, page, sheet, refresh)
    refresh()
  })
}

function entries(
  plugin: GurpsAtlas,
  parent: HTMLElement,
  items: Entry[],
  sheet: Sheet,
  attack: boolean,
  refresh: () => void
) {
  const group = groups.find((g) => sheet.lists[g] === items)!
  const draw = editorTree(plugin.app, sheet, group, parent, () => {
    render()
    refresh()
  })
  const rows = parent.createDiv({ cls: "ga-lines" })
  const render = () => {
    rows.empty()
    draw()(rows, items.length, (box, i) => {
      const entry = items[i]
      const block = box.createDiv({ cls: "ga-skill" })
      const row = block.createDiv({ cls: "ga-line ga-entry" })
      const original = activeName(entry.name)
      const enabled = row.createEl("input", {
        type: "checkbox",
        attr: { "aria-label": tr("Учитывать навык") }
      })
      enabled.checked = !entry.name.startsWith(inactive)
      const title = field(
        row,
        "",
        original,
        (v) => (entry.name = enabledName(v, enabled.checked)),
        tr("Название")
      )
      enabled.onchange = () => {
        entry.name = enabledName(entry.name, enabled.checked)
        render()
        refresh()
      }
      title.onchange = () => {
        const next = activeName(entry.name)
        if (original && next && original !== next) {
          for (const e of sheet.effects) if (e.target === original) e.target = next
          for (const g of groups)
            for (const other of sheet.lists[g]) {
              for (const d of other.defaults ?? []) if (d.name === original) d.name = next
              if (other.value === "@" + original) other.value = "@" + next
            }
          render()
          refresh()
        }
      }
      const level = row.createEl("strong", { cls: "ga-level" })
      const index = () => groups.flatMap((group) => sheet.lists[group]).indexOf(entry)
      level.dataset.group = group
      level.dataset.index = String(i)
      button(
        row,
        tr("Проверка"),
        "dices",
        () => {
          try {
            const sample = instantiate(sheet)
            plugin.dice(entry.name, +sample.rolls[index()].value)
          } catch (e) {
            new Notice(String(e))
          }
        },
        true
      )
      button(
        row,
        tr("Убрать"),
        "x",
        () => {
          items.splice(i, 1)
          dropIndex(sheet, group, i)
          render()
          refresh()
        },
        true
      )
      const settings = block.createDiv({ cls: "ga-line ga-settings" })
      const rule = training(entry.value)
      const mode = select(
        settings,
        [
          ["fixed", tr("Значение")],
          ["trained", tr("За очки")],
          ["related", tr("От навыка")]
        ],
        rule ? "trained" : entry.value.startsWith("@") ? "related" : "fixed"
      )
      mode.onchange = () => {
        if (mode.value === "trained") delete entry.cost
        entry.value =
          mode.value === "trained"
            ? "DX/A@2"
            : mode.value === "related"
              ? "@" + (sheet.lists.Навыки.find((r) => r !== entry)?.name ?? "")
              : "10"
        render()
        refresh()
      }
      if (rule) {
        const options = (values: string[]): [string, string][] => values.map((v) => [v, statName(v)])
        const attr = select(settings, options(["ST", "DX", "IQ", "HT", "WILL", "PER"]), rule.attribute)
        const difficulty = select(settings, options(["E", "A", "H", "VH", "W"]), rule.difficulty)
        const set = () => {
          entry.value = attr.value + "/" + difficulty.value + "@" + points.value
          refresh()
        }
        const points = field(settings, "", String(rule.points), set, tr("Очки"))
        points.title = tr("Вложенные очки")
        attr.onchange = difficulty.onchange = set
        settings.createSpan({ text: tr("очк.") })
        if (entry.costFactors)
          settings.createSpan({ text: "× " + entry.costFactors.join(" × "), cls: "ga-hint" })
      } else {
        field(
          settings,
          "",
          entry.value,
          (v) => (entry.value = v),
          entry.value.startsWith("@") ? tr("@Акробатика-2") : tr("12 или DX+1")
        )
      }
      if (!rule) {
        const price = field(
          settings,
          "",
          String(entry.cost ?? ""),
          (v) => (entry.cost = v ? Number(v) : undefined),
          tr("Цена в очках")
        )
        price.title = tr("Цена в очках")
        price.inputMode = "numeric"
      }
      if (attack || entry.damage) field(settings, "", entry.damage, (v) => (entry.damage = v), tr("Урон"))
      if (entry.defaults?.length)
        block.createDiv({
          cls: "ga-hint",
          text:
            tr("По умолчанию — ") +
            entry.defaults.map((d) => d.name + (d.modifier >= 0 ? "+" : "") + d.modifier).join(", ")
        })
      const req = block.createDiv({ cls: "ga-tabs" })
      if (entry.requires) {
        req.createSpan({ cls: "ga-hint", text: tr("Требования — ") + requirementLabel(entry.requires) })
        button(
          req,
          tr("Убрать требования"),
          "x",
          () => {
            delete entry.requires
            render()
            refresh()
          },
          true
        )
      }
      button(
        req,
        tr("Добавить требование"),
        "link",
        () => {
          const dialog = new Dialog(plugin.app, tr("Требование · ") + entry.name)
          const options = [
            ...attributes,
            ...sheet.traits.map(traitName),
            ...groups.flatMap((g) => sheet.lists[g].filter((r) => r !== entry).map((r) => r.name))
          ]
          const choice = dialog.pick(
            tr("Характеристика, черта или навык"),
            options.map((v) => [v, statName(v)]),
            options[0]
          )
          const minimum = dialog.input(tr("Минимальный уровень"), "1")
          dialog.submit(tr("Добавить"), () => {
            const condition = { names: [choice.value], min: asNumber(minimum) }
            entry.requires = entry.requires ? { all: true, children: [entry.requires, condition] } : condition
            render()
            refresh()
          })
        },
        true
      )
    })
  }
  render()
  button(parent, tr("Библиотека"), "library", () =>
    library(plugin, sheet, group, () => {
      render()
      refresh()
    })
  )
  button(parent, tr("Добавить"), "plus", () => {
    items.push({ name: "", value: attack ? "DX" : "DX/A@2", damage: "" })
    render()
    refresh()
    rows.lastElementChild?.querySelector<HTMLInputElement>("input[type=text]")?.focus()
  })
}

export async function editSheet(plugin: GurpsAtlas, file?: TFile, initial = "Персонаж") {
  try {
    const vault = plugin.app.vault
    const original = file ? await vault.read(file) : ""
    const parsed = readSheet(original, file?.basename ?? "")
    const sheet = parsed.sheet
    const dialog = new Dialog(plugin.app, file ? tr("Лист · ") + file.basename : tr("Создать лист"))
    dialog.modalEl.addClass("ga-large", "ga-sheet-editor")
    dialog.form.addClass("ga-editor")
    dialog.form.addEventListener("keydown", (event) => {
      if (
        event.key === "Enter" &&
        event.target &&
        "tagName" in event.target &&
        event.target.tagName === "INPUT"
      )
        event.preventDefault()
    })
    const tabs = dialog.form.createDiv({ cls: "ga-tabs ga-editor-nav" })
    const pages = dialog.form.createDiv({ cls: "ga-pages" })
    const icons: Record<string, string> = {
      Персонаж: "user-round",
      Параметры: "sliders-horizontal",
      Навыки: "graduation-cap",
      Заклинания: "wand-sparkles",
      Техники: "target",
      Атаки: "swords",
      Черты: "sparkles",
      Снаряжение: "backpack",
      Модификаторы: "git-branch",
      Дневник: "notebook-pen"
    }
    let activeTab: HTMLButtonElement | undefined
    const tab = (name: string, onShow?: () => void) => {
      const page = pages.createDiv({ cls: "ga-page" })
      const b = button(tabs, term(name), icons[name], () => {
        pages.scrollTop = 0
        for (const other of pages.children) other.toggleClass("ga-hide", other !== page)
        for (const other of tabs.children) other.toggleClass("mod-cta", other === b)
        onShow?.()
      })
      if (name === initial) activeTab = b
      if (pages.children.length === 1) b.addClass("mod-cta")
      else page.addClass("ga-hide")
      return page
    }
    const base = tab("Персонаж")
    const top = base.createDiv({ cls: "ga-grid" })
    const location = !file
      ? select(
          top,
          [
            ...new Set([
              plugin.folder("Персонажи"),
              ...vault
                .getAllFolders()
                .filter((f) => f.path.startsWith(plugin.folder("Персонажи") + "/"))
                .map((f) => f.path)
            ])
          ].map((f) => [f, f]),
          plugin.folder("Персонажи")
        )
      : null
    if (location) location.title = tr("Папка для нового листа")
    field(top, tr("Имя"), sheet.name, (v) => (sheet.name = v))
    const previous = file ? plugin.portraitPath(file) : ""
    const portrait = portraitPicker(plugin.app, top, previous)
    const max = field(
      top,
      tr("Максимум очков"),
      sheet.profile.Очки ?? "",
      (v) => (sheet.profile.Очки = v),
      "150"
    )
    max.inputMode = "numeric"
    const adjustment = field(
      top,
      tr("Прочие расходы"),
      String(sheet.adjustment ?? ""),
      (v) => (sheet.adjustment = v ? Number(v) : undefined),
      "±0"
    )
    adjustment.title = tr("Включает покупки вне листа и поправки мастера. Для возврата очков укажите минус.")
    for (const key of profileKeys)
      if (key !== "Очки") field(top, term(key), sheet.profile[key] ?? "", (v) => (sheet.profile[key] = v))
    const stats = tab("Параметры")
    stats.createDiv({
      cls: "ga-hint",
      text: tr(
        "Число или диапазон, например 8–12. Пустое поле берёт расчётное значение. Для шаблона оставьте текущие HP и FP пустыми."
      )
    })
    const grid = stats.createDiv({ cls: "ga-grid" })
    const hints: Record<string, string> = {
      WILL: "IQ",
      PER: "IQ",
      HP: "ST",
      FP: "HT",
      Скорость: "(DX + HT) / 4",
      Ход: tr("⌊Скорость⌋"),
      Уклонение: tr("⌊Скорость⌋ + 3")
    }
    const current: Record<string, HTMLInputElement> = {}
    for (const key of attributes) {
      field(
        grid,
        statName(key),
        sheet.stats[key] ?? "",
        (v) => {
          sheet.stats[key] = v
          if (key === "HP" || key === "FP") {
            current[key].value = ""
            if (key === "HP") sheet.hp = ""
            else sheet.fp = ""
          }
        },
        hints[key] ?? "10"
      )
    }
    current.HP = field(grid, tr("Текущие HP"), sheet.hp, (v) => (sheet.hp = v), tr("Максимум"))
    current.FP = field(grid, tr("Текущие FP"), sheet.fp, (v) => (sheet.fp = v), tr("Максимум"))
    const showPoints = pointPanel(dialog.form)
    const summary = dialog.form.createDiv({ cls: "ga-summary" })
    const warnings = dialog.form.createDiv({ cls: "ga-warnings" })
    const preview = () => {
      try {
        showPoints(sheet)
        const sample = instantiate(sheet, () => 0)
        const high = instantiate(sheet, () => 1 - Number.EPSILON)
        const value = (k: string) =>
          sample.stats[k] + (sample.stats[k] === high.stats[k] ? "" : "–" + high.stats[k])
        summary.setText(attributes.map((k) => statName(k) + " " + value(k)).join(" · "))
        warnings.setText(sample.warnings.join("\n"))
        const all = groups.flatMap((g) => sheet.lists[g])
        for (const el of pages.querySelectorAll<HTMLElement>(".ga-level")) {
          const entry = sheet.lists[el.dataset.group as (typeof groups)[number]][Number(el.dataset.index)]
          const index = all.indexOf(entry)
          const lo = sample.rolls[index].value,
            hi = high.rolls[index].value
          el.setText(lo === hi ? lo : lo + "–" + hi)
        }
      } catch (e) {
        warnings.setText(String(e))
        summary.setText("")
        for (const el of pages.querySelectorAll<HTMLElement>(".ga-level")) el.setText("—")
      }
    }
    pages.addEventListener("input", preview)
    for (const group of groups) {
      const page = tab(group)
      page.createDiv({
        cls: "ga-hint",
        text:
          tr("Уровень — число, диапазон или зависимость от характеристики, например DX+2.") +
          (group === "Атаки" ? tr(" Урон — например 2d6+1.") : "")
      })
      entries(plugin, page, sheet.lists[group], sheet, group === "Атаки", preview)
    }
    const source = original.match(/\[(?:Открыть в GMentor|Open in GMentor)\]\((https:\/\/[^)\s]+)\)/)?.[1]
    lines(plugin, tab("Черты"), sheet.traits, tr("Черта · ур. 1"), sheet, preview, source)
    lines(plugin, tab("Снаряжение"), sheet.gear, tr("Предмет и количество"), sheet, preview)
    const effects = tab("Модификаторы", () => effectsPanel(plugin, effects, sheet, preview))
    preview()
    const page = tab("Дневник")
    const notes = page.createEl("textarea", { placeholder: tr("Биография, цели и заметки мастера") })
    notes.value = sheet.notes
    activeTab?.click()
    dialog.submit(tr("Сохранить лист"), async () => {
      if (!sheet.name || /[\r\n]/.test(sheet.name)) throw Error(tr("Укажите имя на вкладке «Персонаж»"))
      for (const group of groups) {
        for (const entry of sheet.lists[group]) {
          if (!activeName(entry.name) || /[=\r\n]/.test(entry.name) || !entry.value)
            throw Error(term(group) + tr(" — заполните название и уровень каждой строки"))
        }
      }
      validateCosts(sheet)
      sheet.notes = notes.value
      if ([...sheet.traits, ...sheet.gear].some((t) => !traitName(t)))
        throw Error(tr("Заполните или удалите пустые строки черт и снаряжения"))
      if (sheet.effects.some((e) => !Number.isFinite(e.amount)))
        throw Error(tr("Проверьте значения модификаторов"))
      instantiate(sheet, () => 0)
      instantiate(sheet, () => 1 - Number.EPSILON)
      if (file) {
        await portrait(file.path, (portraitPath) =>
          vault.process(file, (text) => {
            if (text !== original)
              throw Error(tr("Заметка изменилась. Откройте редактор заново, чтобы сохранить внешние правки."))
            const updated = parsed.write(sheet)
            if (previous === portraitPath) return updated
            const newline = updated.includes("\r\n") ? "\r\n" : "\n"
            const prop = portraitPath ? "gurps-portrait: " + JSON.stringify(portraitPath) + newline : ""
            const embed = portraitPath ? "![[" + portraitPath + "|200]]" + newline + newline : ""
            const cleaned = previous ? updated.replace("![[" + previous + "|200]]" + newline, "") : updated
            return cleaned
              .replace(/^gurps-portrait:[^\n]*\n/m, "")
              .replace(/^---\r?\n/, (start) => start + prop)
              .replace(/^# [^\n]*\n(?:\r?\n)?/m, (title) => title + embed)
          })
        )
        new Notice(tr("Лист сохранён"))
      } else {
        const path = await plugin.sheetPath(sheet.name, location?.value)
        const saved = await portrait(path + ".md", (portraitPath) =>
          vault.create(path + ".md", sheetText(sheet.name, uid(), newBody(sheet), "", portraitPath))
        )
        await plugin.openNote(saved.path, "tab")
      }
    })
  } catch (e) {
    new Notice(String(e))
  }
}

export function sheetPicker(plugin: GurpsAtlas) {
  const dialog = new Dialog(plugin.app, tr("Редактор персонажей"))
  const list = plugin.app.vault.getMarkdownFiles().filter((f) => plugin.sheetId(f))
  const choice = select(
    dialog.form,
    list.sort((a, b) => a.path.localeCompare(b.path, locale())).map((f) => [f.path, f.path.slice(0, -3)]),
    list[0]?.path ?? ""
  )
  if (!list.length) choice.remove()
  button(dialog.form, tr("Создать лист"), "user-plus", () => {
    dialog.close()
    void editSheet(plugin)
  })
  button(dialog.form, tr("Импорт из GMentor"), "download", () => {
    dialog.close()
    plugin.character(true)
  })
  if (list.length)
    dialog.submit(tr("Редактировать"), () =>
      editSheet(
        plugin,
        list.find((f) => f.path === choice.value)
      )
    )
  else dialog.open()
}
