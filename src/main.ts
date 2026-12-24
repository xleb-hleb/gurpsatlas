import { travelTo } from "./time-ui"
import { registerPlaces } from "./place-ui"
import { encounters } from "./encounter-ui"
import { registerAudience, syncAudience } from "./audience"
import { adjustments, sum } from "./combat"
import { breakdown } from "./battle-ui"
import { registerLibrary } from "./library"
import { Planner, PLAN, showPlan, planDialog, sessionDialog } from "./planner"
import { Notice, Plugin, TFile, requestUrl, type WorkspaceLeaf } from "obsidian"
import { Atlas, VIEW } from "./atlas"
import { isCampaign, localDate, roll, type Actor, type Campaign } from "./model"
import { mentorUrl, parseMentor, sheetText } from "./mentor"
import { damageDice, instantiate, parseEntry, readSheet } from "./sheet"
import { editSheet, sheetPicker } from "./editor"
import { Board, BOARD } from "./board"
import { asyncAction, Dialog, asNumber, button } from "./ui"
import { registerNavigation } from "./sidebar"
import { registerCharacterSheets } from "./character-view"

export default class GurpsAtlas extends Plugin {
  data: Campaign = { version: 1, maps: [], current: "", minute: 480 }
  private writes = Promise.resolve()
  private log: string[] = []
  async onload() {
    const data: unknown = await this.loadData()
    if (data != null) {
      if (!isCampaign(data)) throw Error("Неподдерживаемый формат GURPS Atlas")
      this.data = data
    }
    if (!this.data.epoch) {
      this.data.epoch = localDate()
      this.save()
    }
    this.registerView(VIEW, (leaf: WorkspaceLeaf) => new Atlas(leaf, this))
    this.registerView(BOARD, (leaf) => new Board(leaf, this))
    this.registerView(PLAN, (leaf) => new Planner(leaf, this))
    this.addCommand({ id: "plan", name: "План кампании", callback: () => void showPlan(this) })
    this.addCommand({ id: "quest", name: "Новое задание", callback: () => planDialog(this, "Задание") })
    this.addCommand({ id: "event", name: "Новое событие", callback: () => planDialog(this, "Событие") })
    registerPlaces(this)
    this.addCommand({
      id: "encounters",
      name: "Таблицы встреч и столкновения",
      callback: () => encounters(this)
    })
    this.addCommand({ id: "session-report", name: "Итоги сессии", callback: () => sessionDialog(this) })
    registerAudience(this)
    registerNavigation(this)
    registerCharacterSheets(this)
    registerLibrary(this)
    this.addCommand({ id: "board", name: "Доска мастера", callback: () => void this.board() })
    this.addCommand({
      id: "editor",
      name: "Редактор персонажей",
      callback: () => {
        const file = this.app.workspace.getActiveFile()
        if (file && this.sheetId(file)) void editSheet(this, file)
        else sheetPicker(this)
      }
    })
    this.addRibbonIcon("map", "GURPS Atlas", () => void this.show())
    this.addCommand({ id: "atlas", name: "Открыть атлас", callback: () => void this.show() })
    this.addCommand({ id: "dice", name: "Бросить кубики", callback: () => this.dice() })
    this.addCommand({
      id: "import",
      name: "Импортировать лист GMentor",
      callback: () => this.character(true)
    })
    this.addCommand({ id: "sheet", name: "Создать лист персонажа", callback: () => this.character(false) })
    this.registerMarkdownCodeBlockProcessor("gurps", (source, el, ctx) => {
      const file = this.app.vault.getFileByPath(ctx.sourcePath)
      if (file && this.sheetId(file) && /^ST\s*=/m.test(source))
        button(el, "Редактировать лист", "pencil", () => void editSheet(this, file))
      const grid = el.createDiv({ cls: "ga-checks" })
      for (const line of source.trim().split("\n")) {
        if (!line.trim()) continue
        const row = parseEntry(line)
        if (!row) {
          grid.createDiv({ text: "Формат проверки — Название = 12" })
          continue
        }
        const b = button(
          grid,
          row.name,
          "dices",
          asyncAction(async () => {
            if (/^-?\d+$/.test(row.value)) return this.dice(row.name, +row.value)
            if (!file) return void new Notice("Откройте заметку с листом")
            const sheet = readSheet(await this.app.vault.read(file), file.basename).sheet
            sheet.lists.Навыки.unshift(row)
            const sample = instantiate(sheet)
            this.dice(row.name + " (пример)", +sample.rolls[0].value)
          })
        )
        b.createEl("strong", { text: row.value })
        if (row.damage) button(grid, "Урон " + row.damage, "swords", () => this.damage(row.damage))
      }
    })
    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        if (!this.data.folderColors) return
        let changed = false
        for (const path of Object.keys(this.data.folderColors))
          if (path === file.path || path.startsWith(file.path + "/")) {
            delete this.data.folderColors[path]
            changed = true
          }
        if (changed) this.save()
      })
    )
    this.registerEvent(
      this.app.vault.on("rename", (file, old) => {
        let changed = false
        function update(path: string) {
          if (path !== old && !path.startsWith(old + "/")) return path
          changed = true
          return file.path + path.slice(old.length)
        }
        if (this.data.folderColors)
          this.data.folderColors = Object.fromEntries(
            Object.entries(this.data.folderColors).map(([k, v]) => [update(k), v])
          )
        for (const card of this.data.cards ?? []) card.file = update(card.file)
        for (const table of this.data.tables ?? []) for (const row of table.rows) row.file = update(row.file)
        for (const pack of this.data.packs ?? [])
          for (const m of pack.members) {
            m.file = update(m.file)
            m.portrait = update(m.portrait)
          }
        for (const map of this.data.maps) {
          map.image = update(map.image)
          for (const house of map.houses ?? []) house.outside = update(house.outside)
          for (const pin of map.pins) pin.file = update(pin.file)
          for (const actor of [...map.actors, ...(map.waves ?? []).flatMap((w) => w.actors)]) {
            actor.file = update(actor.file)
            actor.portrait = update(actor.portrait)
          }
        }
        if (changed) {
          this.save()
          for (const leaf of this.app.workspace.getLeavesOfType(VIEW))
            if (leaf.view instanceof Atlas) leaf.view.render()
        }
      })
    )
  }
  save() {
    syncAudience(this)
    for (const leaf of this.app.workspace.getLeavesOfType(PLAN))
      if (leaf.view instanceof Planner) leaf.view.render()
    for (const leaf of this.app.workspace.getLeavesOfType(BOARD))
      if (leaf.view instanceof Board) leaf.view.render()
    const snapshot = structuredClone(this.data)
    this.writes = this.writes
      .then(() => this.saveData(snapshot))
      .catch((e) => {
        new Notice("Ошибка сохранения атласа — " + e)
      })
  }
  seek(to: number) {
    travelTo(this, to, (minute) => {
      this.data.minute = minute
      this.refresh()
    })
  }
  async board() {
    const ws = this.app.workspace
    let leaf = ws.getLeavesOfType(BOARD)[0]
    if (!leaf) {
      leaf = ws.getLeaf("split", "vertical")
      await leaf.setViewState({ type: BOARD, active: true })
    }
    await ws.revealLeaf(leaf)
  }
  refresh() {
    this.save()
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW))
      if (leaf.view instanceof Atlas) leaf.view.render()
  }
  damage(expression: string) {
    try {
      const { count, modifier } = damageDice(expression)
      const result = roll(count, modifier)
      this.log.unshift(result)
      this.log.length = Math.min(20, this.log.length)
      new Notice("Урон · " + result)
    } catch (e) {
      new Notice(String(e))
    }
  }
  async show() {
    const workspace = this.app.workspace
    let leaf = workspace.getLeavesOfType(VIEW)[0]
    if (!leaf) {
      leaf = workspace.getLeaf("tab")
      await leaf.setViewState({ type: VIEW, active: true })
    }
    await workspace.revealLeaf(leaf)
    return leaf.view instanceof Atlas ? leaf.view : undefined
  }
  dice(label = "", target?: number) {
    const dialog = new Dialog(this.app, label ? label + " · " + target : "Бросок кубиков")
    let count: HTMLInputElement | undefined
    if (target === undefined) {
      const row = dialog.form.createDiv({ cls: "ga-actions" })
      for (const n of [1, 2, 3, 4, 5, 6])
        button(row, n + "d6", "", () => {
          count!.value = String(n)
        })
      count = dialog.input("Количество d6", "3")
    }
    const modifier = dialog.input(target === undefined ? "Поправка к сумме" : "Поправка к уровню · 3d6", "0")
    const scene = this.data.maps.find((m) => m.id === this.data.current)
    const mods = scene && target !== undefined ? adjustments(scene).filter((x) => x.on) : []
    const bonus = sum(mods)
    if (mods.length) {
      const preview = dialog.help("")
      const update = () =>
        preview.setText(
          breakdown(mods) +
            " · Разовая " +
            modifier.value +
            " → уровень " +
            (target! + bonus + Number(modifier.value))
        )
      modifier.oninput = update
      update()
    }
    const result = dialog.form.createDiv({ cls: "ga-result" })
    const history = dialog.form.createDiv({ cls: "ga-history" })
    const refresh = () => {
      result.setText(this.log[0] ?? "")
      history.empty()
      for (const text of this.log.slice(1)) history.createDiv({ text })
    }
    const run = () => {
      try {
        const value = roll(count ? asNumber(count, 1, 100) : 3, asNumber(modifier) + bonus, target)
        this.log.unshift(label ? label + " · " + value : value)
        this.log.length = Math.min(20, this.log.length)
        refresh()
      } catch (e) {
        new Notice(String(e))
      }
    }
    const b = dialog.form.createEl("button", { type: "submit", cls: "mod-cta", text: "Бросить" })
    dialog.form.onsubmit = (e) => {
      e.preventDefault()
      run()
    }
    if (target !== undefined && !mods.length) {
      run()
      b.setText("Бросить ещё раз")
    } else refresh()
    dialog.open()
  }
  sheetId(file: TFile) {
    return String(this.app.metadataCache.getFileCache(file)?.frontmatter?.["gurps-id"] ?? "")
  }
  portraitPath(file: TFile) {
    const path: unknown = this.app.metadataCache.getFileCache(file)?.frontmatter?.["gurps-portrait"]
    return typeof path === "string" ? path : ""
  }
  resolve(actor: Actor) {
    const file = this.app.vault.getFileByPath(actor.file)
    if (!actor.sheetId || (file && this.sheetId(file) === actor.sheetId)) return file
    return this.app.vault.getMarkdownFiles().find((f) => this.sheetId(f) === actor.sheetId)
  }
  async openNote(path: string, pane: "tab" | "split" = "split") {
    const file = this.app.vault.getFileByPath(path)
    if (!file) return void new Notice("Заметка не найдена. Проверьте привязку.")
    const ws = this.app.workspace
    let leaf = ws.getLeavesOfType("markdown").find((l) => l.getViewState().state?.file === path)
    if (!leaf) {
      leaf = pane === "tab" ? ws.getLeaf("tab") : ws.getLeaf("split", "vertical")
      await leaf.openFile(file, { state: { mode: "preview" } })
    } else if (pane === "tab") {
      const state = leaf.getViewState()
      if (state.state?.mode !== "preview")
        await leaf.setViewState({ ...state, state: { ...state.state, mode: "preview" } })
    }
    await ws.revealLeaf(leaf)
  }
  async sheetPath(name: string, folder = "Персонажи") {
    const base = name
      .replace(/[\\/:*?"<>|#^[\]\p{Cc}]/gu, " ")
      .trim()
      .replace(/[. ]+$/, "")
      .slice(0, 100)
    if (!base) throw Error("Введите имя персонажа")
    const vault = this.app.vault
    const prefix = folder && folder !== "/" ? folder + "/" : ""
    if (prefix && !vault.getAbstractFileByPath(folder)) await vault.createFolder(folder)
    let path = prefix + base
    for (let n = 2; vault.getAbstractFileByPath(path + ".md"); n++) path = prefix + base + " " + n
    return path
  }
  character(imported: boolean) {
    if (!imported) return void editSheet(this)
    const dialog = new Dialog(this.app, "Импорт из GMentor")
    const input = dialog.input("Ссылка на лист", "", "https://mentor.gurps.ru/v…")
    dialog.help("Создаст отдельную заметку в папке «Персонажи».")
    dialog.submit("Импортировать", async () => {
      const link = mentorUrl(input.value.trim())
      const response = await requestUrl({ url: link.data, throw: false })
      if (response.status !== 200) throw Error("GMentor вернул код " + response.status)
      const { name, body, portrait } = parseMentor(response.text)
      const source = link.view
      const path = await this.sheetPath(name)
      const vault = this.app.vault
      const id = crypto.randomUUID()
      let image: TFile | undefined
      const extension = portrait.startsWith("iVBOR") ? ".png" : portrait.startsWith("/9j/") ? ".jpg" : ""
      if (extension) {
        try {
          const bytes = Uint8Array.from(atob(portrait), (c) => c.charCodeAt(0))
          image = await vault.createBinary(path + "-" + id.slice(0, 8) + extension, bytes.buffer)
        } catch {
          new Notice("Портрет не загрузился")
        }
      }
      let file: TFile
      try {
        file = await vault.create(path + ".md", sheetText(name, id, body, source, image?.path))
      } catch (e) {
        if (image) await this.app.fileManager.trashFile(image)
        throw e
      }
      dialog.close()
      await this.openNote(file.path, "tab")
    })
  }
}
