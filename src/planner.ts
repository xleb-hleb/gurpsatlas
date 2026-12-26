import { uid } from "./uid.ts"
import { tr, term, locale } from "./i18n.ts"
import { sceneLabel } from "./buildings"
import { report, inWindow, type SessionRow } from "./session"
import { placeLink } from "./places"
import { ItemView, Notice, stringifyYaml, type TFile, type WorkspaceLeaf } from "obsidian"
import type GurpsAtlas from "./main"
import { stamp } from "./model"
import { interval, isoMinute, segment } from "./calendar"
import { button, Dialog, select, type Choice } from "./ui"

export const PLAN = "gurps-plan"
const kinds = ["Событие", "Задание", "Сцена", "Улика", "Заметка", "Вопрос"]
const states = ["В планах", "В процессе", "Готово", "Отменено"]
const options = (a: string[]): Choice[] => a.map((v) => [v, term(v)])
type Row = {
  file?: TFile
  title: string
  track: string
  kind: string
  status: string
  start: number
  end: number
  map: string
  links: string[]
  detail?: string
}

function dateText(epoch: string, n: number) {
  const [date, time] = isoMinute(epoch, n).split("T")
  return (locale() === "en" ? date : date.split("-").reverse().join(".")) + " " + time
}

export function collect(p: GurpsAtlas) {
  const rows: Row[] = [],
    errors: TFile[] = []
  for (const file of p.app.vault.getMarkdownFiles()) {
    const fm = p.app.metadataCache.getFileCache(file)?.frontmatter
    if (!fm?.["gm-kind"]) continue
    const links: unknown = fm["gm-links"]
    try {
      rows.push({
        file,
        title: String(fm["gm-title"] || file.basename),
        track: String(fm["gm-track"] || tr("Основная линия")),
        kind: String(fm["gm-kind"]),
        status: String(fm["gm-status"] || states[0]),
        map: String(fm["gm-map"] || ""),
        links: (Array.isArray(links) ? links : [links]).filter(
          (link): link is string => typeof link === "string"
        ),
        ...interval(p.data.epoch!, String(fm["gm-start"] ?? ""), String(fm["gm-end"] ?? ""))
      })
    } catch {
      errors.push(file)
    }
  }
  for (const c of p.data.cards ?? []) {
    if (c.at === undefined) continue
    rows.push({
      title: c.title,
      track: tr("Журнал доски"),
      kind: kinds[0],
      status: states[2],
      map: c.map,
      start: c.at,
      end: c.at,
      links: c.file ? ["[[" + c.file + "]]"] : [],
      detail: c.text
    })
  }
  rows.sort((a, b) => a.start - b.start || a.title.localeCompare(b.title))
  return { rows, errors }
}

export function planDialog(p: GurpsAtlas, kind: string, existing?: Row, track = "", minute = p.data.minute) {
  const d = new Dialog(p.app, existing ? tr("Изменить запись") : tr("План кампании · ") + term(kind))
  d.modalEl.addClass("ga-plan-modal")
  const epoch = p.data.epoch!
  const title = d.input(tr("Название"), existing?.title)
  const type = d.pick(tr("Вид"), options(kinds), kind)
  const status = d.pick(tr("Состояние"), options(states), existing?.status ?? states[0])
  const lane = d.input(tr("Сюжетная линия"), existing?.track || track || tr("Основная линия"))
  const list = d.form.createEl("datalist", { attr: { id: uid() } })
  for (const name of new Set(collect(p).rows.map((r) => r.track))) list.createEl("option", { value: name })
  lane.setAttribute("list", list.id)
  const start = d.input(tr("Начало"), isoMinute(epoch, existing?.start ?? minute))
  const end = d.input(
    tr("Конец · необязательно"),
    existing && existing.start !== existing.end ? isoMinute(epoch, existing.end) : ""
  )
  start.type = end.type = "datetime-local"
  const map = d.pick(
    tr("Карта"),
    [["", tr("Без карты")], ...p.data.maps.map((m) => [m.id, sceneLabel(p.data, m)] as Choice)],
    existing?.map ?? p.data.current
  )
  const spot = existing ? null : d.pick(tr("Метка для перехода"), [["", tr("Без метки")]])
  const fillSpots = () => {
    if (!spot) return
    spot.empty()
    spot.createEl("option", { value: "", text: tr("Без метки") })
    const scene = p.data.maps.find((m) => m.id === map.value)
    for (const pin of scene?.pins ?? []) spot.createEl("option", { value: pin.id, text: pin.name })
    spot.parentElement!.hidden = !scene?.pins.length
  }
  map.onchange = fillSpots
  fillSpots()
  const links = new Set(existing?.links ?? [])
  const files = p.app.vault
    .getMarkdownFiles()
    .filter((f) => f !== existing?.file)
    .sort((a, b) => a.path.localeCompare(b.path))
  const add = d.pick(tr("Связать с заметкой"), [
    ["", tr("Выбрать персонажа, задание или заметку…")],
    ...files.map((f) => [f.path, f.path.slice(0, -3)] as Choice)
  ])
  const chips = d.form.createDiv({ cls: "ga-tabs" })
  function draw() {
    chips.empty()
    for (const link of links)
      button(chips, link, "x", () => {
        links.delete(link)
        draw()
      })
  }
  draw()
  add.onchange = () => {
    if (add.value) links.add("[[" + add.value.slice(0, -3) + "]]")
    add.value = ""
    draw()
  }
  const body = existing
    ? null
    : d.form.createEl("textarea", { placeholder: tr("Описание, цели, условия или подсказки для мастера") })
  if (existing) d.help(tr("Описание и задачи редактируются в самой заметке."))
  d.submit(existing ? tr("Сохранить") : tr("Создать заметку"), async () => {
    const name = title.value.trim()
    if (!name || !lane.value.trim()) throw Error(tr("Заполните название и сюжетную линию"))
    interval(epoch, start.value, end.value)
    const fields = {
      "gm-title": name,
      "gm-kind": type.value,
      "gm-status": status.value,
      "gm-track": lane.value.trim(),
      "gm-start": start.value,
      "gm-end": end.value,
      "gm-map": map.value,
      "gm-links": [...links]
    }
    if (existing?.file) {
      await p.app.fileManager.processFrontMatter(existing.file, (fm: Record<string, unknown>) => {
        Object.assign(fm, fields)
      })
    } else {
      const path = await p.sheetPath(name, p.folder("Кампания"))
      const meta = stringifyYaml({ tags: ["gurps/campaign"], "gm-id": uid(), ...fields })
      const chosen = p.data.maps.find((m) => m.id === map.value)?.pins.find((pin) => pin.id === spot?.value)
      const content =
        "---\n" +
        meta.trimEnd() +
        "\n---\n\n" +
        (chosen
          ? placeLink(p.app.vault.getName(), chosen.name, {
              map: map.value,
              pin: chosen.id,
              point: chosen.point,
              zoom: 4
            }) + "\n\n"
          : "") +
        (body?.value.trim() || "") +
        (type.value === "Задание" ? tr("\n\n## Этапы\n\n- [ ] ") : "") +
        "\n"
      await p.app.vault.create(path + ".md", content)
    }
    new Notice(existing ? tr("План обновлён") : tr("В план добавлено · ") + name)
  })
}

export async function showPlan(p: GurpsAtlas) {
  const ws = p.app.workspace
  let leaf = ws.getLeavesOfType(PLAN)[0]
  if (!leaf) {
    leaf = ws.getLeaf("tab")
    await leaf.setViewState({ type: PLAN, active: true })
  }
  await ws.revealLeaf(leaf)
}

export class Planner extends ItemView {
  private lane = ""
  private filter = ""
  private query = ""
  private step = 1440
  private base?: number
  private table!: HTMLElement
  constructor(
    leaf: WorkspaceLeaf,
    private p: GurpsAtlas
  ) {
    super(leaf)
  }
  getDisplayText() {
    return tr("План кампании")
  }
  getViewType() {
    return PLAN
  }
  getIcon() {
    return "gantt-chart"
  }
  async onOpen() {
    this.contentEl.addClass("ga-plan")
    this.registerEvent(this.app.metadataCache.on("resolved", () => this.render()))
    this.registerEvent(
      this.app.metadataCache.on("changed", (_file, _text, cache) => {
        if (cache.frontmatter?.["gm-kind"]) this.render()
      })
    )
    this.registerEvent(this.app.vault.on("delete", () => this.render()))
    this.registerEvent(this.app.vault.on("rename", () => this.render()))
    this.render()
  }
  render() {
    const root = this.contentEl
    if (root.querySelector("input:focus")) {
      this.draw()
      return
    }
    root.empty()
    const header = root.createDiv({ cls: "ga-plan-head" })
    header.createEl("h2", { text: this.getDisplayText() })
    button(header, tr("Событие"), "calendar-plus", () =>
      planDialog(this.p, kinds[0], undefined, this.lane, this.base ?? this.p.data.minute)
    ).addClass("mod-cta")
    button(header, tr("Задание"), "list-plus", () =>
      planDialog(this.p, kinds[1], undefined, this.lane, this.base ?? this.p.data.minute)
    )
    button(header, tr("Заметка"), "notebook-pen", () =>
      planDialog(this.p, kinds[4], undefined, this.lane, this.base ?? this.p.data.minute)
    )
    button(header, tr("Итоги сессии"), "notebook-text", () => sessionDialog(this.p))
    const bar = root.createDiv({ cls: "ga-tabs ga-search-controls" })
    const { rows, errors } = collect(this.p)
    const names = [...new Set(rows.map((r) => r.track))]
    if (!names.includes(this.lane)) this.lane = ""
    const lane = select(bar, [["", tr("Все линии")], ...names.map((n) => [n, n] as Choice)], this.lane)
    lane.onchange = () => {
      this.lane = lane.value
      this.draw()
    }
    const status = select(bar, [["", tr("Все состояния")], ...options(states)], this.filter)
    status.onchange = () => {
      this.filter = status.value
      this.draw()
    }
    const search = bar.createEl("input", {
      type: "search",
      value: this.query,
      placeholder: tr("Название, вид, связь…")
    })
    search.oninput = () => {
      this.query = search.value
      this.draw()
    }
    const scale = select(
      bar,
      [
        ["60", tr("Часы")],
        ["1440", tr("Дни")],
        ["10080", tr("Недели")]
      ],
      String(this.step)
    )
    scale.onchange = () => {
      this.step = Number(scale.value)
      this.draw()
    }
    for (const file of errors)
      button(
        root,
        tr("Проверьте даты · ") + file.basename,
        "triangle-alert",
        () => void this.p.openNote(file.path)
      )
    this.table = root.createDiv({ cls: "ga-plan-body" })
    this.draw()
  }
  private draw() {
    const root = this.table
    if (!root) return
    const data = this.p.data,
      epoch = data.epoch!
    const center = this.base ?? data.minute
    const count = this.step === 60 ? 12 : 10
    const left = (Math.floor(center / this.step) - 1) * this.step,
      span = this.step * count
    const { rows } = collect(this.p)
    const visible = rows.filter(
      (r) =>
        (!this.lane || r.track === this.lane) &&
        (!this.filter || r.status === this.filter) &&
        [r.title, r.track, term(r.kind), ...r.links]
          .join(" ")
          .toLowerCase()
          .includes(this.query.trim().toLowerCase())
    )
    root.empty()
    const nav = root.createDiv({ cls: "ga-plan-head" })
    const shift = (by: number) => {
      this.base = center + by
      this.draw()
    }
    button(nav, tr("Назад"), "chevron-left", () => shift(-span), true)
    nav.createEl("strong", {
      text: dateText(epoch, left).split(" ")[0] + " — " + dateText(epoch, left + span - 1).split(" ")[0]
    })
    button(nav, tr("Вперёд"), "chevron-right", () => shift(span), true)
    button(nav, tr("Сейчас · ") + stamp(data, data.minute, false), "clock", () => {
      this.base = undefined
      this.draw()
    })
    const board = root.createDiv({ cls: "ga-gantt" })
    board.style.setProperty("--ga-cols", String(count))
    const line = (cls = "") => board.createDiv({ cls: "ga-plan-row " + cls })
    const labels = line("ga-plan-labels")
    labels.createSpan({ text: tr("Записи · ") + visible.length })
    const ticks = labels.createDiv({ cls: "ga-plan-ticks" })
    for (let i = 0; i < count; i++) {
      const at = left + this.step * i
      const value = dateText(epoch, at)
      const tick = button(ticks, this.step === 60 ? value.slice(-5) : value.slice(0, 5), "", () =>
        planDialog(this.p, kinds[0], undefined, this.lane, at)
      )
      tick.title = tr("Добавить событие · ") + value
      tick.toggleClass("is-now", data.minute >= at && data.minute < at + this.step)
    }
    if (!visible.length)
      root.createDiv({
        cls: "ga-empty",
        text: rows.length
          ? tr("Нет записей по заданным фильтрам")
          : tr(
              "Нажмите на дату или создайте задание. Для параллельного сюжета укажите другое название линии."
            )
      })
    for (const name of new Set(visible.map((r) => r.track))) {
      const section = line("ga-plan-track")
      section.createEl("strong", { text: name })
      const items = visible.filter((r) => r.track === name)
      section.createSpan({
        text:
          items.filter((i) => i.status === states[2]).length + tr(" из ") + items.length + tr(" завершено")
      })
      for (const r of items) {
        const row = line()
        const info = row.createDiv({ cls: "ga-task" })
        const tools = info.createDiv({ cls: "ga-task-name" })
        const open = () => (r.file ? void this.p.openNote(r.file.path, "tab") : void this.p.board())
        button(tools, r.title, r.kind === "Задание" ? "list-checks" : "calendar", open)
        if (r.file) button(tools, tr("Изменить запись"), "pencil", () => planDialog(this.p, r.kind, r), true)
        const scene = data.maps.find((m) => m.id === r.map)
        if (scene)
          button(
            tools,
            scene.name,
            "map",
            () => {
              data.current = scene.id
              this.p.refresh()
              void this.p.show()
            },
            true
          )
        button(
          tools,
          tr("Перевести часы карты на начало"),
          "clock-arrow-up",
          () => {
            if (r.start < 0) return void new Notice(tr("Эта дата раньше первого дня кампании"))
            this.base = undefined
            this.p.seek(r.start)
          },
          true
        )
        const when = dateText(epoch, r.start) + (r.end !== r.start ? " — " + dateText(epoch, r.end) : "")
        const meta = info.createEl("small", { text: term(r.kind) + " · " + term(r.status) + " · " + when })
        meta.title = r.detail || when
        if (r.links.length) {
          const links = info.createDiv({ cls: "ga-task-links" })
          for (const l of r.links) {
            const path = l.replace(/^\[\[/, "").replace(/\]\]$/, "").split("|")[0]
            button(
              links,
              path.split("/").pop() || path,
              "",
              () => void this.app.workspace.openLinkText(path, r.file?.path ?? "", "tab")
            )
          }
        }
        const area = row.createDiv({ cls: "ga-plan-area" })
        const part = segment(r.start, r.end, left, span)
        if (part) {
          const bar = button(area, r.title, "", () => (r.file ? planDialog(this.p, r.kind, r) : open()))
          bar.title = r.title + " · " + when
          bar.addClass("ga-plan-bar", "ga-state-" + states.indexOf(r.status))
          bar.toggleClass("ga-point", r.start === r.end)
          bar.style.left = part.offset + "%"
          if (r.start !== r.end) bar.style.width = part.width + "%"
        } else {
          const before = r.start < left
          const goto = button(
            area,
            tr("Показать · ") + dateText(epoch, r.start),
            before ? "arrow-left" : "arrow-right",
            () => {
              this.base = r.start
              this.draw()
            }
          )
          goto.addClass("ga-offscreen")
          if (!before) goto.addClass("ga-after-range")
        }
        if (data.minute >= left && data.minute < left + span)
          area.createDiv({ cls: "ga-now" }).style.left = ((data.minute - left) / span) * 100 + "%"
      }
    }
  }
}
export function sessionDialog(p: GurpsAtlas) {
  const d = new Dialog(p.app, tr("Итоги сессии"))
  const epoch = p.data.epoch!,
    now = p.data.minute
  const name = d.input(tr("Название"), tr("Сессия ") + isoMinute(epoch, now).split("T")[0])
  const start = d.input(tr("С"), isoMinute(epoch, Math.floor(now / 1440) * 1440))
  const end = d.input(tr("По"), isoMinute(epoch, now))
  start.type = end.type = "datetime-local"
  const scope = d.pick(tr("Место"), [
    ["", tr("Вся кампания")],
    ...p.data.maps.map((m) => [m.id, sceneLabel(p.data, m)] as Choice)
  ])
  const info = d.help("")
  const extra = d.form.createEl("textarea", {
    placeholder: tr("Дополнительные открытые вопросы, по одному в строке")
  })
  function read() {
    if (!end.value) throw Error(tr("Укажите конец сессии"))
    const range = interval(epoch, start.value, end.value)
    const { rows, errors } = collect(p)
    const result = rows.filter(
      (r) => (!scope.value || r.map === scope.value) && inWindow(r, range.start, range.end)
    )
    info.setText(
      tr("Записей за интервал · ") +
        result.length +
        tr(" · заданий ") +
        result.filter((r) => r.kind === "Задание").length +
        (errors.length ? tr(" · с неверной датой пропущено ") + errors.length : "")
    )
    return { range, result }
  }
  function update() {
    try {
      read()
    } catch {
      info.setText(tr("Проверьте границы интервала"))
    }
  }
  start.onchange = end.onchange = scope.onchange = update
  update()
  d.help(
    tr(
      "Соберутся датированные карточки доски и записи плана. Открытые вопросы включают незакрытые задачи. Невыполненные планы будут выделены отдельно."
    )
  )
  d.submit(tr("Создать итоги"), async () => {
    const title = name.value.trim()
    if (!title) throw Error(tr("Укажите название сессии"))
    const { range, result } = read()
    const rows: SessionRow[] = []
    for (const r of result) {
      rows.push({
        ...r,
        map: p.data.maps.find((m) => m.id === r.map)?.name ?? "",
        path: r.file?.path,
        body: r.file ? await p.app.vault.cachedRead(r.file) : undefined
      })
    }
    const folder = p.folder("Кампания")
    if (!p.app.vault.getAbstractFileByPath(folder)) await p.app.vault.createFolder(folder)
    const path = await p.sheetPath(title, folder + tr("/Сессии"))
    const meta = stringifyYaml({ tags: ["gurps/session"], "gm-from": start.value, "gm-to": end.value })
    const body = report(epoch, range.start, range.end, rows, extra.value)
    const saved = await p.app.vault.create(
      path + ".md",
      "---\n" + meta.trimEnd() + "\n---\n\n# " + title + "\n\n" + body
    )
    const leaf = p.app.workspace.getLeaf("tab")
    await leaf.openFile(saved, { state: { mode: "source" } })
  })
}
