import { uid } from "./uid.ts"
import { relationsDialog } from "./relations-ui"
import { locale, tr } from "./i18n.ts"
import { colorPicker, tint } from "./colors"
import { encounters } from "./encounter-ui"
import { library } from "./library"
import { showPlan } from "./planner"
import { Menu, ItemView, Notice, TFile, TFolder, type WorkspaceLeaf } from "obsidian"
import type GurpsAtlas from "./main"
import { button, Dialog } from "./ui"
import { editSheet, sheetPicker } from "./editor"
import { blank, newBody } from "./sheet"
import { sheetText } from "./mentor"

export const SIDE = "gurps-navigation"

function emptySheet(name: string) {
  return sheetText(name, uid(), newBody(blank(name)))
}

export function newCharacter(plugin: GurpsAtlas, folder?: TFolder) {
  const d = new Dialog(plugin.app, tr("Новый лист персонажа"))
  const input = d.input(tr("Имя персонажа"), "", tr("Новый персонаж"))
  d.help(tr("Папка · ") + (folder?.path ?? plugin.folder("Персонажи")))
  d.submit(tr("Создать лист"), async () => {
    const name = input.value.trim() || tr("Новый персонаж")
    const path = await plugin.sheetPath(name, folder?.path)
    const file = await plugin.app.vault.create(path + ".md", emptySheet(name))
    await plugin.openNote(file.path, "tab")
  })
}

async function convert(plugin: GurpsAtlas, file: TFile) {
  try {
    await plugin.app.vault.process(file, (text) => {
      if (text.trim()) throw Error(tr("В заметке уже есть текст. Создайте отдельный лист."))
      return emptySheet(file.basename)
    })
    await plugin.openNote(file.path, "tab")
  } catch (e) {
    new Notice(e instanceof Error ? e.message : String(e))
  }
}

export function registerNavigation(plugin: GurpsAtlas) {
  const ws = plugin.app.workspace
  plugin.registerView(SIDE, (leaf) => new Sidebar(leaf, plugin))
  async function show(reveal = true) {
    let leaf = ws.getLeavesOfType(SIDE)[0]
    if (!leaf) {
      const left = ws.getLeftLeaf(false)
      if (!left) return
      leaf = left
      await leaf.setViewState({ type: SIDE, active: reveal })
    }
    if (reveal) await ws.revealLeaf(leaf)
  }
  plugin.panelIcon = plugin.addRibbonIcon("panels-top-left", tr("GURPS · Панель мастера"), () => void show())
  plugin.localizedCommand({ id: "panel", name: "Открыть панель мастера", callback: () => void show() })
  plugin.localizedCommand({
    id: "blank",
    name: "Создать пустой лист персонажа",
    callback: () => newCharacter(plugin)
  })
  ws.onLayoutReady(() => void show(false))
  plugin.registerEvent(
    ws.on("file-menu", (menu, target) => {
      const folder = target instanceof TFolder ? target : target.parent
      menu.addItem((i) =>
        i
          .setTitle(tr("Создать пустой лист GURPS"))
          .setIcon("user-plus")
          .setSection("action")
          .onClick(() => newCharacter(plugin, folder ?? undefined))
      )
      if (!(target instanceof TFile) || target.extension !== "md") return
      if (plugin.sheetId(target))
        menu.addItem((i) =>
          i
            .setTitle(tr("Редактировать персонажа"))
            .setIcon("user-pen")
            .onClick(() => void editSheet(plugin, target))
        )
      else if (!target.stat.size)
        menu.addItem((i) =>
          i
            .setTitle(tr("Превратить в лист GURPS"))
            .setIcon("book-user")
            .onClick(() => void convert(plugin, target))
        )
    })
  )
  plugin.registerEvent(
    ws.on("editor-menu", (menu, editor, view) => {
      const file = view.file
      if (file && !editor.getValue().trim())
        menu.addItem((i) =>
          i
            .setTitle(tr("Превратить в лист GURPS"))
            .setIcon("book-user")
            .onClick(() => void convert(plugin, file))
        )
    })
  )
}

export class Sidebar extends ItemView {
  private list!: HTMLElement
  private search!: HTMLInputElement
  constructor(
    leaf: WorkspaceLeaf,
    private plugin: GurpsAtlas
  ) {
    super(leaf)
  }
  getViewType() {
    return SIDE
  }
  getIcon() {
    return "panels-top-left"
  }
  getDisplayText() {
    return tr("GURPS · Панель мастера")
  }
  render() {
    const root = this.contentEl
    root.empty()
    root.addClass("ga-side")
    const brand = root.createDiv({ cls: "ga-brand" })
    brand.createEl("strong", { text: "GURPS" })
    brand.createSpan({ text: "Atlas" })
    const nav = root.createDiv({ cls: "ga-nav" })
    button(nav, tr("Карта мира"), "map", () => void this.plugin.show())
    button(nav, tr("Доска мастера"), "panels-top-left", () => void this.plugin.board())
    button(nav, tr("План кампании"), "gantt-chart", () => void showPlan(this.plugin))
    button(nav, tr("Встречи"), "swords", () => encounters(this.plugin))
    button(nav, tr("Редактор листов"), "book-user", () => sheetPicker(this.plugin))
    button(nav, tr("Библиотека"), "library", () => library(this.plugin))
    button(nav, tr("Фракции"), "network", () => relationsDialog(this.plugin))
    button(nav, tr("Бросить кубики"), "dices", () => this.plugin.dice())
    const actions = root.createDiv({ cls: "ga-side-actions" })
    button(actions, tr("Создать лист"), "user-plus", () => void editSheet(this.plugin)).addClass("mod-cta")
    button(actions, tr("Импорт из GMentor"), "download", () => this.plugin.character(true))
    const heading = root.createDiv({ cls: "ga-directory" })
    heading.createEl("strong", { text: tr("Персонажи"), cls: "ga-caption" })
    button(heading, tr("Новая папка"), "folder-plus", () => this.createDir(), true)
    this.dropTarget(heading, this.plugin.folder("Персонажи"))
    this.search = root.createEl("input", {
      type: "search",
      placeholder: tr("Найти персонажа"),
      attr: { "aria-label": tr("Поиск персонажей") }
    })
    this.list = root.createDiv({ cls: "ga-side-list" })
    this.search.oninput = () => this.update()
    this.update()
  }
  async onOpen() {
    this.render()
    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        if (this.plugin.sheetId(file) || this.files.has(file)) this.update()
      })
    )
    this.registerEvent(
      this.app.vault.on("create", (f) => {
        if (f instanceof TFolder) this.update()
      })
    )
    this.registerEvent(this.app.vault.on("delete", () => this.update()))
    this.registerEvent(this.app.vault.on("rename", () => this.update()))
    this.registerEvent(this.app.workspace.on("file-open", () => this.update()))
    this.registerEvent(this.app.metadataCache.on("resolved", () => this.update()))
  }
  private files = new Set<TFile>()
  private closed = new Set<string>()
  private createDir(parent = this.plugin.folder("Персонажи")) {
    const d = new Dialog(this.app, tr("Новая папка персонажей"))
    const name = d.input(tr("Название"))
    const color = colorPicker(d)
    d.help(tr("Внутри · ") + parent)
    d.submit(tr("Создать"), async () => {
      const value = name.value.trim()
      if (!value || /[\\/:*?"<>|[\]#^\p{Cc}]/u.test(value) || value.startsWith(".") || value.endsWith("."))
        throw Error(tr("Проверьте название папки"))
      const path = parent + "/" + value
      if (this.app.vault.getAbstractFileByPath(path)) throw Error(tr("Папка уже существует"))
      if (!this.app.vault.getAbstractFileByPath(parent)) await this.app.vault.createFolder(parent)
      this.closed.delete(parent)
      await this.app.vault.createFolder(path)
      if (color()) this.folderColor(path, color())
      this.update()
    })
  }
  private folderColor(dir: string, value: string) {
    const colors = (this.plugin.data.folderColors ??= {})
    if (value) colors[dir] = value
    else delete colors[dir]
    this.plugin.save()
    this.update()
  }
  private async move(f: TFile, dir: string) {
    const path = dir + "/" + f.name
    if (f.path === path) return
    if (this.app.vault.getAbstractFileByPath(path)) throw Error(tr("В этой папке уже есть ") + f.name)
    if (!this.app.vault.getAbstractFileByPath(dir)) await this.app.vault.createFolder(dir)
    this.closed.delete(dir)
    await this.app.fileManager.renameFile(f, path)
    this.update()
  }
  private dropTarget(el: HTMLElement, dir: string) {
    el.ondragover = (e) => {
      if (e.dataTransfer?.types.includes("text/x-atlas-file")) {
        e.preventDefault()
        el.addClass("ga-over")
      }
    }
    el.ondragleave = () => el.removeClass("ga-over")
    el.ondrop = (e) => {
      el.removeClass("ga-over")
      const file = this.app.vault.getFileByPath(e.dataTransfer?.getData("text/x-atlas-file") || "")
      if (!file || !this.files.has(file)) return
      e.preventDefault()
      void this.move(file, dir).catch((err) => new Notice(String(err)))
    }
  }
  private menu(file: TFile, event: MouseEvent) {
    event.preventDefault()
    const menu = new Menu()
    menu.addItem((i) =>
      i
        .setTitle(tr("Переместить в папку"))
        .setIcon("folder-input")
        .onClick(() => {
          const d = new Dialog(this.app, tr("Переместить · ") + file.basename)
          const folders = new Set([
            this.plugin.folder("Персонажи"),
            ...this.app.vault
              .getAllFolders()
              .filter((f) => f.path.startsWith(this.plugin.folder("Персонажи") + "/"))
              .map((f) => f.path)
          ])
          const dest = d.pick(
            tr("Папка"),
            [...folders].sort().map((v) => [v, v]),
            this.plugin.folder("Персонажи")
          )
          d.submit(tr("Переместить"), () => this.move(file, dest.value))
        })
    )
    menu.addItem((i) =>
      i
        .setTitle(tr("Удалить персонажа"))
        .setIcon("trash-2")
        .onClick(() => {
          const d = new Dialog(this.app, tr("Удалить персонажа?"))
          const original = file.path
          const count = this.plugin.data.maps
            .flatMap((m) => m.actors)
            .filter((a) => a.file === file.path || a.sheetId === this.plugin.sheetId(file)).length
          d.help(
            tr("Файл «") +
              original +
              tr("» будет удалён согласно настройкам Obsidian. Портрет останется.") +
              (count
                ? tr(" Токены на картах (") + count + tr(") сохранят параметры, но потеряют связь с листом.")
                : "")
          )
          d.submit(
            tr("Удалить лист"),
            async () => {
              if (this.app.vault.getFileByPath(original) !== file || !this.plugin.sheetId(file))
                throw Error(tr("Лист был изменён или перемещён"))
              if (!(await this.app.fileManager.trashFile(file))) throw Error(tr("Не удалось удалить лист"))
              this.update()
              this.plugin.refresh()
            },
            true
          )
        })
    )
    menu.showAtMouseEvent(event)
  }
  private update() {
    const query = this.search.value.toLowerCase().trim()
    const files = this.app.vault.getMarkdownFiles().filter((f) => this.plugin.sheetId(f))
    this.files = new Set(files)
    this.list.empty()
    const folders = this.app.vault
      .getAllFolders()
      .filter((f) => f.path.startsWith(this.plugin.folder("Персонажи") + "/"))
    const paths = new Map<string, HTMLElement>([
      [this.plugin.folder("Персонажи"), this.list],
      ["/", this.list]
    ])
    const branch = (dir: string): HTMLElement => {
      const existing = paths.get(dir)
      if (existing) return existing
      const slash = dir.lastIndexOf("/")
      const parent = slash < 0 ? this.list : branch(dir.slice(0, slash))
      const wrap = parent.createDiv({ cls: "ga-directory-wrap" })
      const head = wrap.createDiv({ cls: "ga-directory" })
      const collapsed = this.closed.has(dir) && !query
      const label = button(head, dir.slice(slash + 1), collapsed ? "folder" : "folder-open", () => {
        if (collapsed) this.closed.delete(dir)
        else this.closed.add(dir)
        this.update()
      })
      label.title = dir
      label.setAttribute("aria-expanded", String(!collapsed))
      const color = this.plugin.data.folderColors?.[dir]
      tint(head, color)
      button(
        head,
        tr("Цвет папки"),
        "palette",
        () => {
          const d = new Dialog(this.app, tr("Цвет · ") + dir.slice(slash + 1))
          const pick = colorPicker(d, color)
          d.submit(tr("Сохранить"), () => this.folderColor(dir, pick()))
        },
        true
      )
      this.dropTarget(head, dir)
      if (dir.startsWith(this.plugin.folder("Персонажи") + "/")) {
        button(
          head,
          tr("Пустой лист в папке"),
          "user-plus",
          () => newCharacter(this.plugin, this.app.vault.getFolderByPath(dir) ?? undefined),
          true
        )
        button(head, tr("Вложенная папка"), "folder-plus", () => this.createDir(dir), true)
      }
      const inner = wrap.createDiv({ cls: "ga-people" })
      inner.hidden = !!collapsed
      paths.set(dir, inner)
      return inner
    }
    if (!query)
      for (const folder of folders.sort((a, b) => a.path.localeCompare(b.path, locale()))) branch(folder.path)
    for (const f of files.sort((a, b) => a.path.localeCompare(b.path, locale()))) {
      if (!f.path.slice(0, -3).toLowerCase().includes(query)) continue
      const row = branch(f.parent?.path ?? "/").createDiv({ cls: "ga-person" })
      row.draggable = true
      row.ondragstart = (e) => e.dataTransfer?.setData("text/x-atlas-file", f.path)
      row.oncontextmenu = (e) => this.menu(f, e)

      row.toggleClass("is-active", this.app.workspace.getActiveFile() === f)
      const open = button(row, f.basename, "", () => void this.plugin.openNote(f.path, "tab"))
      open.title = f.path
      const path = this.plugin.portraitPath(f)
      const portrait = path && this.app.vault.getFileByPath(path)
      const avatar = open.createSpan({ cls: "ga-mini" })
      if (portrait) avatar.createEl("img", { attr: { src: this.app.vault.getResourcePath(portrait) } })
      else avatar.setText(f.basename.slice(0, 1).toUpperCase())
      open.prepend(avatar)
      button(row, tr("Редактировать · ") + f.basename, "pencil", () => void editSheet(this.plugin, f), true)
      const more = button(row, tr("Действия · ") + f.basename, "ellipsis", () => {}, true)
      more.onclick = (e) => this.menu(f, e)
    }
    if (!this.list.children.length)
      this.list.createDiv({
        cls: "ga-hint",
        text: query ? tr("Совпадений нет") : tr("Создайте первый лист или импортируйте персонажа.")
      })
  }
}
