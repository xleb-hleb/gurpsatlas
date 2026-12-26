import { tr, term, itemLabel } from "./i18n.ts"
import { Notice, requestUrl, type TFile } from "obsidian"
import type GurpsAtlas from "./main"
import { Dialog, button, select, type Choice } from "./ui"
import { readSheet, type Sheet } from "./sheet"
import { mentorUrl, parseMentor } from "./mentor"
import {
  categories,
  titleOf,
  addRecord,
  catalogText,
  parseCatalog,
  snapshot,
  gcs,
  type Category,
  type RecordItem
} from "./catalog"

function catalogFiles(p: GurpsAtlas) {
  return p.app.vault
    .getMarkdownFiles()
    .filter((f) => p.app.metadataCache.getFileCache(f)?.frontmatter?.["gurps-library"])
}
function choices(files: TFile[]): Choice[] {
  return files.map((f) => [f.path, f.path.slice(0, -3)])
}

function browser(root: HTMLElement, rows: RecordItem[], category?: Category, add?: (r: RecordItem) => void) {
  root.empty()
  const controls = root.createDiv({ cls: "ga-tabs ga-search-controls" })
  const selectGroup = category
    ? null
    : select(controls, [["", tr("Все разделы")], ...categories.map((c) => [c, term(c)] as Choice)], "")
  const search = controls.createEl("input", { type: "search", placeholder: tr("Найти запись или папку") })
  const count = root.createDiv({ cls: "ga-hint" })
  const list = root.createDiv({ cls: "ga-library" })
  const added = new Set<RecordItem>()
  function draw() {
    list.empty()
    const key = category || selectGroup?.value
    const q = search.value.toLowerCase().trim()
    const found = rows.filter(
      (r) =>
        (!key || r.category === key) && [...r.folders, titleOf(r), r.info].join(" ").toLowerCase().includes(q)
    )
    count.setText(tr("Найдено · ") + found.length)
    let pos = 0
    function page() {
      for (const r of found.slice(pos, pos + 75)) {
        const line = list.createDiv({ cls: "ga-catalog-row" })
        const label = line.createDiv()
        label.createEl("strong", { text: itemLabel(titleOf(r)) })
        label.createEl("small", {
          text: [
            term(r.category),
            ...r.folders,
            typeof r.item === "string" ? "" : r.item.value,
            typeof r.item !== "string" && r.item.technique
              ? tr("Основа — ") + r.item.defaults?.map((d) => d.name).join(", ")
              : "",
            r.info
          ]
            .filter(Boolean)
            .join(" · ")
        })
        if (add) {
          const b = button(
            line,
            tr("Добавить в лист"),
            "plus",
            () => {
              try {
                add(r)
                added.add(r)
                b.disabled = true
                b.setText("✓")
              } catch (e) {
                new Notice(String(e))
              }
            },
            true
          )
          b.disabled = added.has(r)
        }
      }
      pos += 75
      if (pos < found.length) {
        const more = button(list, tr("Показать ещё"), "chevron-down", () => {
          more.remove()
          page()
        })
      }
    }
    page()
  }
  search.oninput = draw
  if (selectGroup) selectGroup.onchange = draw
  draw()
}

function importCatalog(p: GurpsAtlas, done: (file: TFile, rows: RecordItem[]) => void) {
  const d = new Dialog(p.app, tr("Сохранить подборку в хранилище"))
  const name = d.input(tr("Название подборки"))
  const sheets = p.app.vault.getMarkdownFiles().filter((f) => p.sheetId(f))
  const type = d.pick(
    tr("Источник"),
    [
      ["sheet", tr("Лист из хранилища")],
      ["mentor", tr("Ссылка на лист GMentor")],
      ["gcs", tr("Файл библиотеки GCS")]
    ],
    "sheet"
  )
  const sheet = d.pick(tr("Лист"), [["", tr("Выберите лист")], ...choices(sheets)])
  const url = d.input(tr("Ссылка GMentor"), "", "https://mentor.gurps.ru/v…")
  const file = d.form.createEl("input", { type: "file", attr: { accept: ".gcs,.skl,.eqp,.adq,.spl,.json" } })
  const help = d.help("")
  const update = () => {
    sheet.parentElement!.hidden = type.value !== "sheet"
    url.parentElement!.hidden = type.value !== "mentor"
    file.hidden = type.value !== "gcs"
    help.setText(
      type.value === "gcs"
        ? tr(
            "GCS JSON · .skl, .eqp, .adq, .spl, .gcs. Переносятся имена, папки, ссылки на страницы и базовые формулы. Сложные условия и эффекты проверьте вручную."
          )
        : tr("Сохраняются записи и их зависимости без портрета, личных данных и дневника.")
    )
  }
  type.onchange = update
  update()
  d.submit(tr("Сохранить"), async () => {
    let rows: RecordItem[],
      label = name.value.trim(),
      skipped = 0
    if (type.value === "gcs") {
      const input = file.files?.[0]
      if (!input) throw Error(tr("Выберите файл GCS"))
      const result = gcs(await input.text())
      rows = result.rows
      skipped = result.skipped
      label ||= input.name.replace(/\.[^.]*$/, "")
    } else if (type.value === "mentor") {
      const response = await requestUrl({ url: mentorUrl(url.value.trim()).data })
      const source = parseMentor(response.text).sheet
      rows = snapshot(source)
      label ||= source.name
    } else {
      const f = sheets.find((f) => f.path === sheet.value)
      if (!f) throw Error(tr("Выберите лист"))
      rows = snapshot(readSheet(await p.app.vault.read(f), f.basename).sheet)
      label ||= f.basename
    }
    const text = catalogText(rows)
    const path = await p.sheetPath(label, p.folder("Библиотека GURPS"))
    const saved = await p.app.vault.create(path + ".md", text)
    new Notice(tr("Сохранено записей · ") + rows.length + (skipped ? tr(" · пропущено ") + skipped : ""))
    done(saved, rows)
  })
}

export function library(p: GurpsAtlas, sheet?: Sheet, group?: Category, refresh?: () => void) {
  const d = new Dialog(p.app, group ? tr("Библиотека · ") + term(group) : tr("Библиотека GURPS"))
  const catalogs = catalogFiles(p)
  const sheets = p.app.vault.getMarkdownFiles().filter((f) => p.sheetId(f))
  const source = d.pick(
    tr("Подборка или лист"),
    [["", tr("Выберите источник")], ...choices(catalogs), ...choices(sheets)],
    catalogs[0]?.path ?? ""
  )
  const area = d.form.createDiv()
  const display = (rows: RecordItem[]) =>
    browser(
      area,
      rows,
      group,
      sheet
        ? (r) => {
            addRecord(sheet, r)
            refresh?.()
          }
        : undefined
    )
  async function load() {
    area.empty()
    const file = p.app.vault.getFileByPath(source.value)
    if (!file) return
    try {
      const text = await p.app.vault.read(file)
      if (file.path !== source.value) return
      display(p.sheetId(file) ? snapshot(readSheet(text, file.basename).sheet) : parseCatalog(text))
    } catch (e) {
      new Notice(String(e))
    }
  }
  source.onchange = load
  if (source.value) void load()
  if (!sheet)
    d.help(
      tr("Чтобы перенести запись, откройте нужную вкладку в редакторе персонажа и нажмите «Библиотека».")
    )
  const bar = d.form.createDiv({ cls: "ga-tabs" })
  button(bar, tr("Новая подборка"), "library-big", () =>
    importCatalog(p, (file, rows) => {
      source.createEl("option", { value: file.path, text: file.basename })
      source.value = file.path
      display(rows)
    })
  )
  button(bar, tr("Готово"), "check", () => d.close())
  d.open()
}

export function registerLibrary(p: GurpsAtlas) {
  p.localizedCommand({ id: "library", name: "Библиотека GURPS", callback: () => library(p) })
  p.registerMarkdownCodeBlockProcessor("gurps-catalog", (text, el) => {
    try {
      browser(el, parseCatalog(text))
    } catch (e) {
      el.setText(String(e))
    }
  })
}
