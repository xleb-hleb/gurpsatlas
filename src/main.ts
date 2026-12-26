import { uid } from "./uid.ts"
import { relationsDialog } from "./relations-ui"
import { tr, term, statName, setLanguage, locale, type Message, type Language } from "./i18n.ts"
import { travelTo } from "./time-ui"
import { registerPlaces } from "./place-ui"
import { encounters } from "./encounter-ui"
import { registerAudience, syncAudience } from "./audience"
import { adjustments, sum } from "./combat"
import { breakdown } from "./battle-ui"
import { registerLibrary } from "./library"
import { Planner, PLAN, showPlan, planDialog, sessionDialog } from "./planner"
import {
  Notice,
  Plugin,
  Platform,
  TFile,
  requestUrl,
  PluginSettingTab,
  Setting,
  type Command,
  type WorkspaceLeaf
} from "obsidian"
import { Atlas, VIEW } from "./atlas"
import {
  isCampaign,
  localDate,
  rollDice,
  rollText,
  check,
  type DiceResult,
  type Actor,
  type Campaign
} from "./model"
import { mentorUrl, parseMentor, sheetText } from "./mentor"
import { damageDice, instantiate, parseEntry, readSheet } from "./sheet"
import { editSheet, sheetPicker } from "./editor"
import { Board, BOARD } from "./board"
import { asyncAction, Dialog, asNumber, button } from "./ui"
import { registerNavigation, Sidebar, SIDE } from "./sidebar"
import { registerCharacterSheets } from "./character-view"

export default class GurpsAtlas extends Plugin {
  data: Campaign = { version: 1, maps: [], current: "", minute: 480 }
  private writes = Promise.resolve()
  private log: { label: string; result: DiceResult }[] = []
  private commandLabels = new Map<Command, Message>()
  readonly redrawSheets = new Set<() => void>()
  panelIcon?: HTMLElement

  localizedCommand(command: Omit<Command, "name"> & { name: Message }) {
    const registered = this.addCommand({ ...command, name: tr(command.name) })
    this.commandLabels.set(registered, command.name)
  }

  folder(key: "Персонажи" | "Кампания" | "Карты" | "Библиотека GURPS") {
    const translated = tr(key)
    const vault = this.app.vault
    const alt = key === translated ? tr(key, "en") : key
    return vault.getFolderByPath(translated) || !vault.getFolderByPath(alt) ? translated : alt
  }

  changeLanguage(value: Language) {
    this.data.language = value
    setLanguage(value)
    for (const [command, key] of this.commandLabels) command.name = this.manifest.name + ": " + tr(key)
    this.panelIcon?.setAttribute("aria-label", tr("GURPS · Панель мастера"))
    for (const leaf of this.app.workspace.getLeavesOfType(SIDE))
      if (leaf.view instanceof Sidebar) leaf.view.render()
    for (const redraw of this.redrawSheets) redraw()
    this.refresh()
  }

  async onload() {
    const data: unknown = await this.loadData()
    if (data != null) {
      if (!isCampaign(data)) throw Error(tr("Неподдерживаемый формат GURPS Atlas"))
      this.data = data
    }
    setLanguage(this.data.language === "ru" ? "ru" : "en")
    this.addSettingTab(new AtlasSettings(this))
    if (!this.data.epoch) {
      this.data.epoch = localDate()
      this.save()
    }
    this.registerView(VIEW, (leaf: WorkspaceLeaf) => new Atlas(leaf, this))
    this.registerView(BOARD, (leaf) => new Board(leaf, this))
    this.registerView(PLAN, (leaf) => new Planner(leaf, this))
    this.localizedCommand({ id: "plan", name: "План кампании", callback: () => void showPlan(this) })
    this.localizedCommand({ id: "quest", name: "Новое задание", callback: () => planDialog(this, "Задание") })
    this.localizedCommand({ id: "event", name: "Новое событие", callback: () => planDialog(this, "Событие") })
    registerPlaces(this)
    this.localizedCommand({
      id: "encounters",
      name: "Таблицы встреч и столкновения",
      callback: () => encounters(this)
    })
    this.localizedCommand({ id: "session-report", name: "Итоги сессии", callback: () => sessionDialog(this) })
    registerAudience(this)
    registerNavigation(this)
    registerCharacterSheets(this)
    registerLibrary(this)
    this.localizedCommand({
      id: "factions",
      name: "Открыть отношения фракций",
      callback: () => relationsDialog(this)
    })
    this.localizedCommand({ id: "board", name: "Доска мастера", callback: () => void this.board() })
    this.localizedCommand({
      id: "editor",
      name: "Редактор персонажей",
      callback: () => {
        const file = this.app.workspace.getActiveFile()
        if (file && this.sheetId(file)) void editSheet(this, file)
        else sheetPicker(this)
      }
    })
    this.addRibbonIcon("map", "GURPS Atlas", () => void this.show())
    this.localizedCommand({ id: "atlas", name: "Открыть атлас", callback: () => void this.show() })
    this.localizedCommand({ id: "dice", name: "Бросить кубики", callback: () => this.dice() })
    this.localizedCommand({
      id: "import",
      name: "Импортировать лист GMentor",
      callback: () => this.character(true)
    })
    this.localizedCommand({
      id: "sheet",
      name: "Создать лист персонажа",
      callback: () => this.character(false)
    })
    this.registerMarkdownCodeBlockProcessor("gurps", (source, el, ctx) => {
      const file = this.app.vault.getFileByPath(ctx.sourcePath)
      if (file && this.sheetId(file) && /^ST\s*=/m.test(source))
        button(el, tr("Редактировать лист"), "pencil", () => void editSheet(this, file))
      const grid = el.createDiv({ cls: "ga-checks" })
      for (const line of source.trim().split("\n")) {
        if (!line.trim()) continue
        const row = parseEntry(line)
        if (!row) {
          grid.createDiv({ text: tr("Формат проверки — Название = 12") })
          continue
        }
        const b = button(
          grid,
          statName(row.name),
          "dices",
          asyncAction(async () => {
            if (/^-?\d+$/.test(row.value)) return this.dice(statName(row.name), +row.value)
            if (!file) return void new Notice(tr("Откройте заметку с листом"))
            const sheet = readSheet(await this.app.vault.read(file), file.basename).sheet
            sheet.lists.Навыки.unshift(row)
            const sample = instantiate(sheet)
            this.dice(statName(row.name) + tr(" (пример)"), +sample.rolls[0].value)
          })
        )
        b.createEl("strong", { text: row.value })
        if (row.damage) button(grid, tr("Урон ") + row.damage, "swords", () => this.damage(row.damage))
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
        new Notice(tr("Ошибка сохранения атласа — ") + e)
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
      leaf = Platform.isMobile ? ws.getLeaf("tab") : ws.getLeaf("split", "vertical")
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
      const result = rollDice(count, modifier)
      this.log.unshift({ label: tr("Урон"), result })
      this.log.length = Math.min(20, this.log.length)
      new Notice(tr("Урон · ") + rollText(result))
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
    const dialog = new Dialog(this.app, label ? label + " · " + target : tr("Бросок кубиков"))
    dialog.modalEl.addClass("ga-dice-dialog")
    const generic = target === undefined
    const input = dialog.input(
      generic ? tr("Формула кубиков") : tr("Поправка к уровню · 3d6"),
      generic ? "3d6" : "0",
      generic ? "3d6+2" : "0"
    )
    input.addClass("ga-dice-input")
    if (generic) {
      const row = dialog.form.createDiv({ cls: "ga-dice-presets" })
      for (const count of [1, 2, 3, 4, 5, 6]) {
        button(row, count + "d6", "", () => {
          let modifier = 0
          try {
            modifier = damageDice(input.value).modifier
          } catch {
            /* Start with a valid formula. */
          }
          input.value = count + "d6" + (modifier ? (modifier > 0 ? "+" : "") + modifier : "")
          input.focus()
        })
      }
      dialog.help(tr("Например, 3d6+2 или 2d6-1."))
    }
    const scene = this.data.maps.find((m) => m.id === this.data.current)
    const mods = scene && target !== undefined ? adjustments(scene).filter((x) => x.on) : []
    const bonus = sum(mods)
    if (mods.length) {
      const preview = dialog.help("")
      const update = () =>
        preview.setText(
          breakdown(mods) +
            tr(" · Разовая ") +
            input.value +
            tr(" → уровень ") +
            (target! + bonus + Number(input.value))
        )
      input.oninput = update
      update()
    }
    const result = dialog.form.createDiv({
      cls: "ga-result",
      attr: { "aria-live": "polite", "aria-atomic": "true" }
    })
    const history = dialog.form.createDiv({ cls: "ga-history" })
    let rolled = false
    const refresh = () => {
      result.empty()
      history.empty()
      const latest = this.log[0]
      if (latest) {
        const { result: value, label } = latest
        result.createDiv({
          cls: "ga-dice-kicker",
          text: [rolled ? tr("Результат") : tr("Последний бросок"), label, value.formula]
            .filter(Boolean)
            .join(" · ")
        })
        const total = result.createDiv({ cls: "ga-dice-total" })
        total.createEl("strong", { text: String(value.total) })
        if (value.target !== undefined) {
          total.createSpan({ text: tr("против") + " " + value.target })
          const outcome = check(value.total, value.target)
          result.createDiv({
            cls:
              "ga-dice-outcome " +
              (outcome === "Успех" || outcome === "Критический успех"
                ? "ga-dice-success"
                : "ga-dice-failure"),
            text: term(outcome)
          })
        }
        const faces = result.createDiv({ cls: "ga-dice-faces" })
        for (const face of value.dice) faces.createSpan({ text: String(face) })
        if (value.target === undefined && value.modifier)
          faces.createSpan({
            cls: "ga-dice-modifier",
            text: (value.modifier > 0 ? "+" : "") + value.modifier
          })
      }
      if (this.log.length > 1) {
        history.createEl("strong", { text: tr("История бросков") })
        for (const entry of this.log.slice(1))
          history.createDiv({ text: [entry.label, rollText(entry.result)].filter(Boolean).join(" · ") })
      }
    }
    const parseFormula = (formula: string) => {
      try {
        return damageDice(formula)
      } catch {
        input.focus()
        throw Error(tr("Введите формулу вида 3d6+2 (от 1 до 100 кубиков)."))
      }
    }
    const run = () => {
      try {
        const { count, modifier } = generic
          ? parseFormula(input.value)
          : { count: 3, modifier: asNumber(input) + bonus }
        const value = rollDice(count, modifier, target)
        rolled = true
        this.log.unshift({ label, result: value })
        this.log.length = Math.min(20, this.log.length)
        refresh()
        submit.setText(tr("Бросить ещё раз"))
      } catch (e) {
        new Notice(String(e))
      }
    }
    const submit = dialog.form.createEl("button", { type: "submit", cls: "mod-cta", text: tr("Бросить") })
    submit.type = "submit"
    dialog.form.onsubmit = (e) => {
      e.preventDefault()
      run()
    }
    if (target !== undefined && !mods.length) run()
    else refresh()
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
    if (!file) return void new Notice(tr("Заметка не найдена. Проверьте привязку."))
    const ws = this.app.workspace
    let leaf = ws.getLeavesOfType("markdown").find((l) => l.getViewState().state?.file === path)
    if (!leaf) {
      leaf = pane === "tab" || Platform.isMobile ? ws.getLeaf("tab") : ws.getLeaf("split", "vertical")
      await leaf.openFile(file, { state: { mode: "preview" } })
    } else if (pane === "tab") {
      const state = leaf.getViewState()
      if (state.state?.mode !== "preview")
        await leaf.setViewState({ ...state, state: { ...state.state, mode: "preview" } })
    }
    await ws.revealLeaf(leaf)
  }
  async sheetPath(name: string, folder = this.folder("Персонажи")) {
    const base = name
      .replace(/[\\/:*?"<>|#^[\]\p{Cc}]/gu, " ")
      .trim()
      .replace(/[. ]+$/, "")
      .slice(0, 100)
    if (!base) throw Error(tr("Введите имя персонажа"))
    const vault = this.app.vault
    const prefix = folder && folder !== "/" ? folder + "/" : ""
    if (prefix && !vault.getAbstractFileByPath(folder)) await vault.createFolder(folder)
    let path = prefix + base
    for (let n = 2; vault.getAbstractFileByPath(path + ".md"); n++) path = prefix + base + " " + n
    return path
  }
  character(imported: boolean) {
    if (!imported) return void editSheet(this)
    const dialog = new Dialog(this.app, tr("Импорт из GMentor"))
    const input = dialog.input(tr("Ссылка на лист"), "", "https://mentor.gurps.ru/v…")
    dialog.help(tr("Создаст отдельную заметку в папке ") + this.folder("Персонажи") + ".")
    dialog.submit(tr("Импортировать"), async () => {
      const link = mentorUrl(input.value.trim())
      const response = await requestUrl({ url: link.data, throw: false })
      if (response.status !== 200) throw Error(tr("GMentor вернул код ") + response.status)
      const { name, body, portrait } = parseMentor(response.text)
      const source = link.view
      const path = await this.sheetPath(name)
      const vault = this.app.vault
      const id = uid()
      let image: TFile | undefined
      const extension = portrait.startsWith("iVBOR") ? ".png" : portrait.startsWith("/9j/") ? ".jpg" : ""
      if (extension) {
        try {
          const bytes = Uint8Array.from(atob(portrait), (c) => c.charCodeAt(0))
          image = await vault.createBinary(path + "-" + id.slice(0, 8) + extension, bytes.buffer)
        } catch {
          new Notice(tr("Портрет не загрузился"))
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

class AtlasSettings extends PluginSettingTab {
  constructor(private atlas: GurpsAtlas) {
    super(atlas.app, atlas)
  }
  getSettingDefinitions() {
    return [
      {
        name: tr("Язык интерфейса"),
        desc: tr("Настройка действует в этом хранилище. Имена, заметки и формулы сохраняются."),
        render: (setting: Setting) => {
          setting.addDropdown((control) =>
            control
              .addOptions({ en: "English", ru: "Русский" })
              .setValue(locale())
              .onChange((value) => {
                this.atlas.changeLanguage(value === "ru" ? "ru" : "en")
                this.display()
              })
          )
        }
      }
    ]
  }
  // Also render on hosts predating searchable setting definitions.
  display() {
    this.containerEl.empty()
    for (const def of this.getSettingDefinitions())
      def.render(new Setting(this.containerEl).setName(def.name).setDesc(def.desc))
  }
}
