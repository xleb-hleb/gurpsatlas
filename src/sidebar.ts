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
  return sheetText(name, crypto.randomUUID(), newBody(blank(name)))
}

export function newCharacter(plugin: GurpsAtlas, folder?: TFolder) {
  const d = new Dialog(plugin.app, "Новый лист персонажа")
  const input = d.input("Имя персонажа", "", "Новый персонаж")
  d.help("Папка · " + (folder?.path ?? "Персонажи"))
  d.submit("Создать лист", async () => {
    const name = input.value.trim() || "Новый персонаж"
    const path = await plugin.sheetPath(name, folder?.path)
    const file = await plugin.app.vault.create(path + ".md", emptySheet(name))
    await plugin.openNote(file.path, "tab")
  })
}

async function convert(plugin: GurpsAtlas, file: TFile) {
  try {
    await plugin.app.vault.process(file, (text) => {
      if (text.trim()) throw Error("В заметке уже есть текст. Создайте отдельный лист.")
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
  plugin.addRibbonIcon("panels-top-left", "GURPS · Панель мастера", () => void show())
  plugin.addCommand({ id: "panel", name: "Открыть панель мастера", callback: () => void show() })
  plugin.addCommand({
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
          .setTitle("Создать пустой лист GURPS")
          .setIcon("user-plus")
          .setSection("action")
          .onClick(() => newCharacter(plugin, folder ?? undefined))
      )
      if (!(target instanceof TFile) || target.extension !== "md") return
      if (plugin.sheetId(target))
        menu.addItem((i) =>
          i
            .setTitle("Редактировать персонажа")
            .setIcon("user-pen")
            .onClick(() => void editSheet(plugin, target))
        )
      else if (!target.stat.size)
        menu.addItem((i) =>
          i
            .setTitle("Превратить в лист GURPS")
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
            .setTitle("Превратить в лист GURPS")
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
    return "GURPS · Панель мастера"
  }
  async onOpen() {
    const root = this.contentEl
    root.empty()
    root.addClass("ga-side")
    const brand = root.createDiv({ cls: "ga-brand" })
    brand.createEl("strong", { text: "GURPS" })
    brand.createSpan({ text: "Atlas" })
    const nav = root.createDiv({ cls: "ga-nav" })
    button(nav, "Карта мира", "map", () => void this.plugin.show())
    button(nav, "Доска мастера", "panels-top-left", () => void this.plugin.board())
    button(nav, "План кампании", "gantt-chart", () => void showPlan(this.plugin))
    button(nav, "Встречи", "swords", () => encounters(this.plugin))
    button(nav, "Редактор листов", "book-user", () => sheetPicker(this.plugin))
    button(nav, "Библиотека", "library", () => library(this.plugin))
    button(nav, "Бросить кубики", "dices", () => this.plugin.dice())
    const actions = root.createDiv({ cls: "ga-side-actions" })
    button(actions, "Создать лист", "user-plus", () => void editSheet(this.plugin)).addClass("mod-cta")
    button(actions, "Импорт из GMentor", "download", () => this.plugin.character(true))
    const heading = root.createDiv({ cls: "ga-directory" })
    heading.createEl("strong", { text: "Персонажи", cls: "ga-caption" })
    button(heading, "Новая папка", "folder-plus", () => this.createDir(), true)
    this.dropTarget(heading, "Персонажи")
    this.search = root.createEl("input", {
      type: "search",
      placeholder: "Найти персонажа",
      attr: { "aria-label": "Поиск персонажей" }
    })
    this.list = root.createDiv({ cls: "ga-side-list" })
    this.search.oninput = () => this.update()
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
    this.update()
  }
  private files = new Set<TFile>()
  private closed = new Set<string>()
  private createDir(parent = "Персонажи") {
    const d = new Dialog(this.app, "Новая папка персонажей")
    const name = d.input("Название")
    const color = colorPicker(d)
    d.help("Внутри · " + parent)
    d.submit("Создать", async () => {
      const value = name.value.trim()
      if (
        !value ||
        /[\\/:*?"<>|\[\]#^\u0000-\u001f]/.test(value) ||
        value.startsWith(".") ||
        value.endsWith(".")
      )
        throw Error("Проверьте название папки")
      const path = parent + "/" + value
      if (this.app.vault.getAbstractFileByPath(path)) throw Error("Папка уже существует")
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
    if (this.app.vault.getAbstractFileByPath(path)) throw Error("В этой папке уже есть " + f.name)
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
        .setTitle("Переместить в папку")
        .setIcon("folder-input")
        .onClick(() => {
          const d = new Dialog(this.app, "Переместить · " + file.basename)
          const folders = new Set([
            "Персонажи",
            ...this.app.vault
              .getAllFolders()
              .filter((f) => f.path.startsWith("Персонажи/"))
              .map((f) => f.path)
          ])
          const dest = d.pick(
            "Папка",
            [...folders].sort().map((v) => [v, v]),
            "Персонажи"
          )
          d.submit("Переместить", () => this.move(file, dest.value))
        })
    )
    menu.addItem((i) =>
      i
        .setTitle("Удалить персонажа")
        .setIcon("trash-2")
        .onClick(() => {
          const d = new Dialog(this.app, "Удалить персонажа?")
          const original = file.path
          const count = this.plugin.data.maps
            .flatMap((m) => m.actors)
            .filter((a) => a.file === file.path || a.sheetId === this.plugin.sheetId(file)).length
          d.help(
            "Файл «" +
              original +
              "» будет перемещён в корзину хранилища (.trash). Портрет останется." +
              (count
                ? " Токены на картах (" + count + ") сохранят параметры, но потеряют связь с листом."
                : "")
          )
          d.submit(
            "В корзину",
            async () => {
              if (this.app.vault.getFileByPath(original) !== file || !this.plugin.sheetId(file))
                throw Error("Лист был изменён или перемещён")
              await this.app.vault.trash(file, false)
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
    const folders = this.app.vault.getAllFolders().filter((f) => f.path.startsWith("Персонажи/"))
    const paths = new Map<string, HTMLElement>([
      ["Персонажи", this.list],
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
        "Цвет папки",
        "palette",
        () => {
          const d = new Dialog(this.app, "Цвет · " + dir.slice(slash + 1))
          const pick = colorPicker(d, color)
          d.submit("Сохранить", () => this.folderColor(dir, pick()))
        },
        true
      )
      this.dropTarget(head, dir)
      if (dir.startsWith("Персонажи/")) {
        button(
          head,
          "Пустой лист в папке",
          "user-plus",
          () => newCharacter(this.plugin, this.app.vault.getFolderByPath(dir) ?? undefined),
          true
        )
        button(head, "Вложенная папка", "folder-plus", () => this.createDir(dir), true)
      }
      const inner = wrap.createDiv({ cls: "ga-people" })
      inner.hidden = !!collapsed
      paths.set(dir, inner)
      return inner
    }
    if (!query)
      for (const folder of folders.sort((a, b) => a.path.localeCompare(b.path, "ru"))) branch(folder.path)
    for (const f of files.sort((a, b) => a.path.localeCompare(b.path, "ru"))) {
      if (!f.path.slice(0, -3).toLowerCase().includes(query)) continue
      const row = branch(f.parent?.path ?? "/").createDiv({ cls: "ga-person" })
      row.draggable = true
      row.ondragstart = (e) => e.dataTransfer?.setData("text/x-atlas-file", f.path)
      row.oncontextmenu = (e) => this.menu(f, e)

      row.toggleClass("is-active", this.app.workspace.getActiveFile() === f)
      const open = button(row, f.basename, "", () => void this.plugin.openNote(f.path, "tab"))
      open.title = f.path
      const path = this.app.metadataCache.getFileCache(f)?.frontmatter?.["gurps-portrait"]
      const portrait = typeof path === "string" && this.app.vault.getFileByPath(path)
      const avatar = open.createSpan({ cls: "ga-mini" })
      if (portrait) avatar.createEl("img", { attr: { src: this.app.vault.getResourcePath(portrait) } })
      else avatar.setText(f.basename.slice(0, 1).toUpperCase())
      open.prepend(avatar)
      button(row, "Редактировать · " + f.basename, "pencil", () => void editSheet(this.plugin, f), true)
      const more = button(row, "Действия · " + f.basename, "ellipsis", () => {}, true)
      more.onclick = (e) => this.menu(f, e)
    }
    if (!this.list.children.length)
      this.list.createDiv({
        cls: "ga-hint",
        text: query ? "Совпадений нет" : "Создайте первый лист или импортируйте персонажа."
      })
  }
}
