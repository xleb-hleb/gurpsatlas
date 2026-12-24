import { Notice } from "obsidian"
import type GurpsAtlas from "./main"
import {
  arrive,
  buildWaves,
  capture,
  newRow,
  outcome,
  rollTable,
  validateTable,
  type Member,
  type Pack,
  type Table,
  type Step
} from "./encounters"
import type { Actor, Point, Scene } from "./model"
import { readSheet, type Sheet } from "./sheet"
import { button, confirmAction, Dialog, select, type Choice } from "./ui"
import { turnOf, record } from "./combat"

type Tools = { drop?: (pack: Pack) => void; save?: () => void }
const format = (rows: { id: string; name: string }[]): Choice[] => rows.map((t) => [t.id, t.name])
function guard(fn: () => void) {
  try {
    fn()
  } catch (e) {
    new Notice(e instanceof Error ? e.message : String(e))
  }
}
function field(parent: HTMLElement, label: string, value: string, set: (v: string) => void, type = "text") {
  const el = parent.createEl("label")
  el.createSpan({ text: label })
  const input = el.createEl("input", { value, attr: { "aria-label": label } })
  input.type = type
  input.oninput = () => set(input.value)
  return input
}
function picker(
  parent: HTMLElement,
  label: string,
  choices: Choice[],
  value: string,
  set: (v: string) => void
) {
  const el = parent.createEl("label")
  el.createSpan({ text: label })
  const control = select(el, [["", "Нет"], ...choices], value)
  control.setAttribute("aria-label", label)
  control.onchange = () => set(control.value)
  return control
}

function editTable(p: GurpsAtlas, done: (id: string) => void, source?: Table) {
  const table: Table = source
    ? structuredClone(source)
    : { id: crypto.randomUUID(), name: "", rows: [newRow()] }
  const d = new Dialog(p.app, source ? "Изменить таблицу" : "Новая таблица встреч")
  d.modalEl.addClass("ga-table-modal")
  const name = d.input("Название", table.name, "Например, Ночной тракт")
  d.help(
    "Сумма 3d6 — от 3 до 18. Пустая местность подходит для всех. Точное совпадение важнее общей строки. Пропущенная сумма означает, что встречи нет."
  )
  const list = d.form.createDiv({ cls: "ga-table-rows" })
  const files: Choice[] = p.app.vault
    .getMarkdownFiles()
    .map((f) => [f.path, f.path.slice(0, -3)] as Choice)
    .sort((a, b) => a[1].localeCompare(b[1], "ru"))
  const tables = format((p.data.tables ?? []).filter((v) => v.id !== table.id))
  const packs = format(p.data.packs ?? [])
  function draw() {
    list.empty()
    table.rows.forEach((r, i) => {
      const card = list.createDiv({ cls: "ga-table-entry" })
      const line = card.createDiv({ cls: "ga-result-fields" })
      for (const [key, text] of [
        ["min", "От"],
        ["max", "До"]
      ] as const) {
        const num = field(line, text, String(r[key]), (v) => (r[key] = +v), "number")
        num.min = "3"
        num.max = "18"
        num.required = true
      }
      field(line, "Местность", r.terrain, (v) => (r.terrain = v)).placeholder = "Любая"
      field(line, "Результат", r.text, (v) => (r.text = v)).placeholder = "Что происходит"
      button(
        line,
        "Удалить строку",
        "trash-2",
        () => {
          table.rows.splice(i, 1)
          draw()
        },
        true
      )
      const extra = card.createEl("details")
      const label = extra.createEl("summary")
      function caption() {
        label.setText(
          [
            r.file?.split("/").pop()?.replace(/\.md$/, ""),
            tables.find((t) => t[0] === r.next)?.[1],
            packs.find((t) => t[0] === r.pack)?.[1],
            r.loot
          ]
            .filter(Boolean)
            .join(" · ") || "Заметка, добыча, вложенная таблица или столкновение"
        )
      }
      caption()
      const links = extra.createDiv({ cls: "ga-links-grid" })
      picker(links, "Сцена, лист или заметка", files, r.file, (v) => (r.file = v))
      field(links, "Добыча", r.loot, (v) => (r.loot = v))
      picker(links, "Вложенная таблица", tables, r.next, (v) => (r.next = v))
      picker(links, "Столкновение", packs, r.pack, (v) => (r.pack = v))
      extra.onchange = caption
    })
  }
  draw()
  button(d.form, "Добавить строку", "plus", () => {
    const from = Math.min(18, (table.rows.at(-1)?.max ?? 2) + 1)
    table.rows.push(newRow(from, 18))
    draw()
    list.lastElementChild?.querySelector("input")?.focus()
  })
  if (source)
    button(d.form, "Удалить таблицу", "trash-2", () => {
      if (p.data.tables?.some((t) => t.rows.some((r) => r.next === table.id)))
        return void new Notice("Сначала уберите ссылки на таблицу из других таблиц.")
      confirmAction(p.app, "Удалить таблицу «" + source.name + "»?", () => {
        p.data.tables = p.data.tables?.filter((t) => t.id !== table.id)
        p.save()
        done("")
        d.close()
      })
    })
  d.submit("Сохранить таблицу", () => {
    table.name = name.value.trim()
    for (const r of table.rows) {
      r.terrain = r.terrain.trim()
      r.text = r.text.trim()
      r.loot = r.loot.trim()
    }
    const all = (p.data.tables ??= [])
    if (all.some((v) => v.name === table.name && v.id !== table.id))
      throw Error("Таблица с таким названием уже есть")
    validateTable(table, all)
    if (source) Object.assign(source, table)
    else all.push(table)
    p.save()
    done(table.id)
  })
}

export function savePack(p: GurpsAtlas, map: Scene, group: Actor[], aspect: number) {
  guard(() =>
    packEditor(p, { id: crypto.randomUUID(), name: "", members: capture(map, group, p.data.minute, aspect) })
  )
}
function packEditor(p: GurpsAtlas, pack: Pack, done?: () => void) {
  const d = new Dialog(p.app, done ? "Изменить столкновение" : "Сохранить расстановку")
  const name = d.input("Название", pack.name, "Например, Засада у переправы")
  d.help(
    "0 — сразу. Для подкрепления укажите, через сколько раундов оно появится. Расстояния между жетонами сохранятся в метрах."
  )
  const list = d.form.createDiv({ cls: "ga-pack-members" })
  for (const m of pack.members) {
    const row = list.createDiv()
    const info = row.createDiv()
    info.createEl("strong", { text: m.name })
    info.createEl("small", { text: m.file || "Без листа · постоянные параметры" })
    const delay = field(row, "Задержка, раундов", String(m.delay), (v) => (m.delay = +v), "number")
    delay.min = "0"
    delay.max = "999"
    delay.required = true
  }
  d.submit("Сохранить", () => {
    const all = (p.data.packs ??= [])
    pack.name = name.value.trim()
    if (!pack.name || all.some((t) => t.name === pack.name && t.id !== pack.id))
      throw Error("Укажите уникальное название")
    if (!pack.members.some((m) => m.delay === 0)) throw Error("Хотя бы один жетон должен появиться сразу")
    const old = all.find((t) => t.id === pack.id)
    if (old) Object.assign(old, pack)
    else all.push(pack)
    p.save()
    done?.()
    new Notice("Столкновение сохранено · " + pack.name)
  })
}

export function deploy(
  p: GurpsAtlas,
  map: Scene,
  pack: Pack,
  target: Point,
  aspect: number,
  selectGroup: (actors: Actor[]) => void
) {
  const d = new Dialog(p.app, "Разместить · " + pack.name)
  const members = structuredClone(pack.members)
  const groups = new Map<number, string[]>()
  for (const m of members) {
    if (!groups.has(m.delay)) groups.set(m.delay, [])
    groups.get(m.delay)!.push(m.name)
  }
  for (const [n, names] of [...groups].sort(([a], [b]) => a - b)) {
    d.form.createEl("strong", { text: n ? "Раунд " + (turnOf(p.data, map).round + n) : "Сразу" })
    d.help(names.join(", "))
  }
  d.help("Листы будут прочитаны заново. Для каждого жетона диапазоны разыгрываются независимо.")
  d.submit("Разместить на карте", async () => {
    const cache = new Map<string, Sheet>()
    async function load(member: Member) {
      if (!member.file && !member.sheetId) return
      const vault = p.app.vault
      const file = member.sheetId
        ? vault.getMarkdownFiles().find((f) => p.sheetId(f) === member.sheetId)
        : vault.getFileByPath(member.file)
      if (!file) {
        if (member.file && !member.sheetId) throw Error("Файл не найден · " + member.file)
        return
      }
      member.file = file.path
      if (!cache.has(file.path)) {
        const text = await vault.read(file)
        if (!p.sheetId(file) && !/^gurps-id:/m.test(text) && !/^```gurps\s*$/m.test(text)) return
        cache.set(file.path, readSheet(text, file.basename).sheet)
      }
      return cache.get(file.path)
    }
    const [first, ...rest] = await buildWaves({ ...pack, members }, map, target, aspect, load)
    if (!p.data.maps.includes(map) || p.data.current !== map.id)
      throw Error("Карта изменилась. Выберите точку заново.")
    map.actors.push(...first.actors)
    ;(map.waves ??= []).push(...rest)
    record(map, "Расстановка · " + pack.name + " · " + first.actors.length)
    selectGroup(first.actors)
    p.refresh()
  })
}

export function reserves(p: GurpsAtlas, map: Scene) {
  const d = new Dialog(p.app, "Подкрепление · " + map.name)
  const round = turnOf(p.data, map).round
  for (const wave of map.waves ?? []) {
    d.form.createEl("strong", { text: "Раунд " + (round + wave.delay) + " · " + wave.name })
    d.help(wave.actors.map((a) => a.name).join(", "))
    const bar = d.form.createDiv({ cls: "ga-tabs" })
    button(bar, "Ввести сейчас", "users", () => {
      arrive(map, wave)
      record(map, wave.name + " · подкрепление введено")
      d.close()
      p.refresh()
    })
    button(bar, "Отменить волну", "trash-2", () =>
      confirmAction(p.app, "Убрать ожидающую группу?", () => {
        map.waves = map.waves?.filter((v) => v !== wave)
        p.refresh()
        d.close()
      })
    )
  }
  button(d.form, "Закрыть", "x", () => d.close())
  d.open()
}

function journal(p: GurpsAtlas, steps: Step[], terrain: string) {
  const first = steps[0]
  const links = steps.map((s) => s.row?.file).filter(Boolean)
  const detail = steps
    .map(({ table, total, row }) =>
      [
        table + " · " + total,
        row?.text || (!row ? "Без встречи" : ""),
        row?.loot ? "Добыча — " + row.loot : "",
        row?.file ? "[[" + row.file.slice(0, -3) + "]]" : "",
        p.data.packs?.find((t) => t.id === row?.pack)?.name
      ]
        .filter(Boolean)
        .join(" · ")
    )
    .join("\n")
  ;(p.data.cards ??= []).unshift({
    id: crypto.randomUUID(),
    at: p.data.minute,
    map: p.data.current,
    file: links.at(-1) ?? "",
    title: [first.table, terrain].filter(Boolean).join(" · "),
    text: detail
  })
  p.save()
  new Notice("Встреча добавлена в журнал")
}

export function encounters(p: GurpsAtlas, tools: Tools = {}, start: "tables" | "packs" = "tables") {
  const d = new Dialog(p.app, "Встречи")
  d.modalEl.addClass("ga-encounters")
  const nav = d.form.createDiv({ cls: "ga-tabs" })
  const inner = d.form.createDiv({ cls: "ga-encounter-body" })
  const map = p.data.maps.find((m) => m.id === p.data.current)
  let selected = p.data.tables?.[0]?.id ?? ""
  let terrain = map?.terrain ?? ""
  const tablesTab = button(nav, "Таблицы 3d6", "dices", () => tables())
  const packsTab = button(nav, "Столкновения", "swords", packs)
  button(nav, "Закрыть", "x", () => d.close(), true)
  function reset(tab: HTMLElement) {
    for (const t of [tablesTab, packsTab]) t.toggleClass("mod-cta", t === tab)
    inner.empty()
  }
  function drop(pack: Pack) {
    d.close()
    if (tools.drop) return tools.drop(pack)
    void p.show().then((atlas) => atlas?.choosePlacement(pack))
  }
  function packs() {
    reset(packsTab)
    if (tools.save)
      button(inner, "Сохранить выделение", "save", () => {
        d.close()
        tools.save?.()
      })
    if (map?.waves?.length)
      button(inner, "Ожидают подкрепления · " + map.waves.length, "users", () => {
        d.close()
        reserves(p, map)
      })
    if (!p.data.packs?.length)
      inner.createDiv({
        cls: "ga-hint",
        text: "Выделите жетоны в атласе и нажмите правой кнопкой на свободном месте карты → «Сохранить столкновение»."
      })
    for (const pack of p.data.packs ?? []) {
      const card = inner.createDiv({ cls: "ga-table-entry" })
      card.createEl("strong", { text: pack.name })
      card.createDiv({
        cls: "ga-hint",
        text: pack.members.map((m) => m.name + (m.delay ? " (+" + m.delay + ")" : "")).join(", ")
      })
      const bar = card.createDiv({ cls: "ga-tabs" })
      button(bar, "Разместить", "map-pin", () => drop(pack))
      button(bar, "Изменить", "pencil", () => packEditor(p, structuredClone(pack), packs), true)
      button(
        bar,
        "Удалить",
        "trash-2",
        () => {
          if (p.data.tables?.some((t) => t.rows.some((r) => r.pack === pack.id)))
            return void new Notice("Сначала уберите столкновение из таблиц встреч.")
          confirmAction(p.app, "Удалить шаблон «" + pack.name + "»? Жетоны на карте останутся.", () => {
            p.data.packs = p.data.packs?.filter((a) => a !== pack)
            p.save()
            packs()
          })
        },
        true
      )
    }
  }
  function tables() {
    reset(tablesTab)
    const all = p.data.tables ?? []
    const table = all.find((t) => t.id === selected) ?? all[0]
    const bar = inner.createDiv({ cls: "ga-tabs" })
    function change(id: string) {
      selected = id
      tables()
    }
    if (table) {
      selected = table.id
      const choice = select(bar, format(all), selected)
      choice.onchange = () => change(choice.value)
      button(bar, "Изменить таблицу", "pencil", () => editTable(p, change, table), true)
    }
    button(bar, "Новая таблица", "plus", () => editTable(p, change))
    if (!table) {
      inner.createDiv({
        cls: "ga-hint",
        text: "Задайте диапазоны сумм от 3 до 18. К каждому исходу можно добавить добычу, заметку или следующую таблицу."
      })
      return
    }
    const places = [...new Set(all.flatMap((t) => t.rows.map((r) => r.terrain)).filter(Boolean))]
    if (terrain && !places.includes(terrain)) places.push(terrain)
    const site = picker(
      inner,
      "Местность",
      places.map((name) => [name, name]),
      terrain,
      (v) => {
        terrain = v
        if (map) {
          map.terrain = v
          p.save()
        }
        tables()
      }
    )
    site.options[0].text = "Без условий"
    const bands = inner.createDiv({ cls: "ga-roll-bands" })
    for (let n = 3; n <= 18; n++) {
      const r = outcome(table, terrain, n)
      const cell = bands.createSpan({ text: String(n) })
      cell.toggleClass("has-result", !!r)
      cell.title =
        r?.text ||
        r?.loot ||
        r?.file ||
        all.find((t) => t.id === r?.next)?.name ||
        p.data.packs?.find((t) => t.id === r?.pack)?.name ||
        "Без встречи"
    }
    const result = inner.createDiv({ cls: "ga-rolled" })
    function roll() {
      const steps = rollTable(all, selected, terrain)
      result.empty()
      for (const step of steps) {
        if (step === steps[0])
          for (const [i, cell] of [...bands.children].entries())
            cell.toggleClass("is-rolled", i + 3 === step.total)
        const card = result.createDiv({ cls: "ga-table-entry" })
        const { dice, total, row } = step
        card.createEl("small", { text: step.table + " · " + dice.join(" + ") + " = " + total })
        if (!row) {
          card.createEl("strong", { text: "Без встречи" })
          continue
        }
        if (row.text) card.createEl("strong", { text: row.text })
        if (row.loot) card.createDiv({ text: "Добыча — " + row.loot })
        if (row.file)
          button(card, row.file.slice(0, -3), "file-text", () => {
            d.close()
            void p.openNote(row.file, "tab")
          })
        const pack = p.data.packs?.find((t) => t.id === row.pack)
        if (pack) button(card, "Разместить · " + pack.name, "swords", () => drop(pack))
      }
      const log = button(result, "Записать в журнал", "notebook-pen", () => {
        journal(p, steps, terrain)
        log.disabled = true
      })
    }
    const cast = button(inner, "Бросить 3d6", "dices", () => guard(roll))
    cast.addClass("mod-cta")
    inner.insertBefore(cast, result)
  }
  if (start === "packs") packs()
  else tables()
  d.form.onsubmit = (e) => e.preventDefault()
  d.open()
}
