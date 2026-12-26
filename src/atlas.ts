import { avoidMobileNavigation } from "./mobile-layout"
import { bindTimeSlider } from "./time-slider"
import { portraitPicker } from "./portrait"
import { uid } from "./uid.ts"
import { touchMap, touchSlop } from "./touch"
import { configureActions, quickBar } from "./quick-ui"
import { locale, tr, term } from "./i18n.ts"
import { type Stop } from "./stops"
import { stopsFor, timeOptions, travelTo } from "./time-ui"
import { approach, entrance, floorList, houseOf, sceneLabel } from "./buildings"
import { editHouse, floorSource, imageField, transfer } from "./house-ui"
import type { House } from "./model"
import { encounters, savePack, deploy, reserves } from "./encounter-ui"
import type { Pack } from "./encounters"
import type { Place } from "./places"
import { placeDialog } from "./place-ui"
import { tokenDiameter, snap } from "./geometry"
import { Tactics } from "./tactics"
import { adjustments, labels, order, sum, turnOf } from "./combat"
import { groupDialog, modifierDialog, roundBar, stances, strikeDialog, undo } from "./battle-ui"
import { ItemView, Platform, Menu, Notice, setIcon, type WorkspaceLeaf } from "obsidian"
import type GurpsAtlas from "./main"
import {
  arrival,
  calendarDate,
  clamp,
  darkness,
  plan,
  position,
  stamp,
  stopAt,
  travelTime,
  type Actor,
  type Pin,
  type Point,
  type Scene
} from "./model"
import { editSheet, sheetPicker } from "./editor"
import { instanceDialog, templateFor } from "./board"
import { instantiate } from "./sheet"
import { button, confirmAction, Dialog, asNumber, select, type Choice } from "./ui"

export const VIEW = "gurps-atlas"
const kinds: Choice[] = [
  ["player", "Персонаж"],
  ["npc", "NPC"],
  ["enemy", "Враг"]
]
const icons = { player: "user", npc: "contact", enemy: "skull" }

const distance = (km: number) => (km < 1 ? +(km * 1000).toFixed(2) + tr(" м") : +km.toFixed(2) + tr(" км"))

export class Atlas extends ItemView {
  private get data() {
    return this.plugin.data
  }
  private get map() {
    return this.data.maps.find((m) => m.id === this.data.current)
  }
  private selected = new Set<string>()
  private back: string[] = []
  private cameras = new Map<string, { x: number; y: number; zoom: number }>()
  private stage!: HTMLElement
  private layer!: HTMLElement
  private shade!: HTMLElement
  private quickDock!: HTMLElement
  private quickFor?: Actor
  private status!: HTMLElement
  private time!: HTMLElement
  private slider!: HTMLInputElement
  private startLabel!: HTMLElement
  private endLabel!: HTMLElement
  private span = 1440
  private start = 0
  private fit = 1
  private aspect = 0
  private width = 0
  private left = 0
  private top = 0
  private markers = new Map<Actor, HTMLElement>()
  private observer?: ResizeObserver
  private panel?: HTMLElement
  private panelKey = ""
  private tactics: Tactics
  private battle = false
  private multiTouch = false
  private compactFight = false
  private clearTouch?: () => void
  private clearNavigation?: () => void
  private cancelTimeSlider?: () => void
  private get mobile() {
    return (
      Platform.isMobile || Platform.isMobileApp || this.contentEl.ownerDocument.body.hasClass("is-mobile")
    )
  }
  private get touch() {
    return (
      this.mobile || !!this.contentEl.ownerDocument.defaultView?.matchMedia("(any-pointer: coarse)").matches
    )
  }
  private undoMove?: HTMLButtonElement
  private placing?: Pack
  private placingHouse?: House | "new"
  private highlight?: Point
  private placementHint?: HTMLElement
  private opening = ""
  private zoomLock = 0

  constructor(
    leaf: WorkspaceLeaf,
    private plugin: GurpsAtlas
  ) {
    super(leaf)
    this.tactics = new Tactics(
      plugin,
      () => this.draw(),
      (a) => this.focusActor(a)
    )
  }
  getViewType() {
    return VIEW
  }
  getDisplayText() {
    return tr("Атлас GURPS")
  }
  getIcon() {
    return "map"
  }
  async onOpen() {
    this.render()
  }
  async onClose() {
    this.cancelTimeSlider?.()
    this.clearNavigation?.()
    this.clearTouch?.()
    this.observer?.disconnect()
  }

  jumpToPlace(place: Place) {
    const map = this.data.maps.find((m) => m.id === place.map)
    if (!map) return void new Notice(tr("Карта больше не существует"))
    const point = map.pins.find((pin) => pin.id === place.pin)?.point ?? place.point
    this.cameras.set(map.id, { ...point, zoom: place.zoom })
    this.highlight = point
    this.visit(map.id)
  }
  choosePlacement(pack: Pack) {
    if (!this.map) return void new Notice(tr("Сначала создайте карту"))
    this.stopPlacement()
    this.placing = pack
    this.showHint(pack.name)
  }
  private showHint(name: string) {
    this.placementHint?.remove()
    const hint = (this.placementHint = this.stage.createDiv({ cls: "ga-drop-hint" }))
    hint.createSpan({ text: name + tr(" · выберите точку на карте") })
    button(hint, tr("Отмена"), "x", () => this.stopPlacement(), true)
    this.stage.addClass("ga-placing")
    this.stage.focus({ preventScroll: true })
  }
  private stopPlacement() {
    this.placing = undefined
    this.placingHouse = undefined
    this.placementHint?.remove()
    this.stage?.removeClass("ga-placing")
  }
  private drop(pack: Pack, point: Point) {
    if (!this.map || !this.aspect) return void new Notice(tr("Дождитесь загрузки изображения"))
    deploy(
      this.plugin,
      this.map,
      pack,
      point,
      this.aspect,
      (actors) => (this.selected = new Set(actors.map((a) => a.id)))
    )
  }
  private openEncounters(map: Scene, point?: Point, tab: "tables" | "packs" = "tables") {
    const group = map.actors.filter((a) => this.selected.has(a.id))
    encounters(
      this.plugin,
      {
        save: group.length ? () => savePack(this.plugin, map, group, this.aspect) : undefined,
        drop: (pack) => (point ? this.drop(pack, point) : this.choosePlacement(pack))
      },
      tab
    )
  }
  private visit(id: string, push = true) {
    if (!this.data.maps.some((m) => m.id === id)) return void new Notice(tr("Карта не найдена"))
    if (push && this.map && this.map.id !== id) this.back.push(this.map.id)
    this.data.current = id
    this.selected.clear()
    this.plugin.save()
    this.render()
  }
  private url(path: string) {
    const file = this.app.vault.getFileByPath(path)
    return file ? this.app.vault.getResourcePath(file) : ""
  }
  private notes(): Choice[] {
    return this.app.vault
      .getMarkdownFiles()
      .map((f) => {
        const prefix = this.plugin.sheetId(f) ? "★ " : ""
        return [f.path, prefix + f.path.slice(0, -3)] as Choice
      })
      .sort((a, b) => a[1].localeCompare(b[1], locale()))
  }
  private editMap(existing?: Scene, floorOf?: House, pinAt?: Point) {
    const dialog = new Dialog(
      this.app,
      existing ? tr("Настроить карту") : floorOf ? tr("Добавить этаж") : tr("Новая карта")
    )
    const source = floorOf && this.map ? floorSource(this.plugin, dialog, this.map) : undefined
    const owner = existing ? houseOf(this.data, existing) : undefined
    const name = dialog.input(
      tr("Название"),
      existing?.name ?? (floorOf ? tr("Этаж ") + (floorList(this.data, floorOf).length + 1) : ""),
      tr("Например, Старая крепость")
    )
    const getImage = imageField(this.plugin, dialog, tr("Изображение из хранилища"), existing?.image)
    const metric = !!(floorOf || owner)
    const size = dialog.input(
      metric ? tr("Ширина плана, м") : tr("Ширина всей карты в км"),
      String(existing ? existing.widthKm * (metric ? 1000 : 1) : (floorOf?.widthM ?? 100))
    )
    dialog.help(
      metric
        ? tr("Для плана шириной 50 м укажите 50.")
        : tr("Масштаб задаёт размеры гексов и расстояния. Для карты шириной 50 м укажите 0,05.")
    )
    source?.bindFields()
    if (existing)
      button(dialog.form, tr("Удалить карту"), "trash-2", () => {
        confirmAction(
          this.app,
          tr("Удалить карту «") +
            existing.name +
            tr("», её жетоны, маршруты и переходы на неё? Изображение останется в хранилище."),
          () => {
            this.data.maps = this.data.maps.filter((m) => m !== existing)
            for (const map of this.data.maps) map.pins = map.pins.filter((p) => p.map !== existing.id)
            for (const card of this.data.cards ?? []) if (card.map === existing.id) card.map = ""
            if (this.data.turns) delete this.data.turns[existing.id]
            this.back = this.back.filter((id) => id !== existing.id)
            if (owner?.house.entry === existing.id) owner.house.entry = undefined
            this.data.current = owner?.parent.id ?? this.back.pop() ?? this.data.maps[0]?.id ?? ""
            this.selected.clear()
            dialog.close()
            this.changed()
          }
        )
      })
    dialog.submit(existing ? tr("Сохранить") : tr("Создать"), async () => {
      const linked = source?.selected()
      if (floorOf && linked) {
        linked.building = floorOf.id
        floorOf.entry ??= linked.id
        this.visit(linked.id, this.map?.building !== floorOf.id)
        return
      }
      const widthKm = asNumber(size, metric ? 0.1 : 0.000001, 1e7, false) / (metric ? 1000 : 1)
      const path = await getImage()
      if (!path) throw Error(tr("Выберите изображение карты"))
      const title =
        name.value.trim() ||
        path
          .split("/")
          .pop()!
          .replace(/\.[^.]+$/, "")
      if (existing) {
        if (existing.image !== path && existing.sight) existing.sight.mask = []
        Object.assign(existing, { image: path, name: title, widthKm })
        this.changed()
        return
      }
      const map: Scene = {
        id: uid(),
        name: title,
        image: path,
        widthKm,
        building: floorOf?.id ?? uid(),
        actors: [],
        pins: []
      }
      if (pinAt && this.map)
        this.map.pins.push({ id: uid(), name: title, point: pinAt, map: map.id, file: "" })
      this.data.maps.push(map)
      if (floorOf) floorOf.entry ??= map.id
      this.visit(map.id, !floorOf || this.map?.building !== floorOf.id)
    })
  }
  private changed() {
    this.plugin.save()
    this.render()
  }
  render() {
    this.cancelTimeSlider?.()
    this.cancelTimeSlider = undefined
    this.clearNavigation?.()
    this.clearNavigation = undefined
    this.clearTouch?.()
    this.observer?.disconnect()
    this.opening = ""
    this.aspect = 0
    this.stopPlacement()
    this.markers.clear()
    this.panel = undefined
    this.panelKey = ""
    this.undoMove = undefined
    const root = this.contentEl
    root.empty()
    root.addClass("ga-root")
    root.toggleClass("ga-touch", this.touch)
    root.toggleClass("ga-mobile", this.mobile)
    const map = this.map
    for (const id of this.selected) if (!map?.actors.some((a) => a.id === id)) this.selected.delete(id)
    root.toggleClass("ga-battle", !!map && this.battle)
    const bar = root.createDiv({ cls: "ga-bar" })
    if (map) {
      const toggle = button(
        bar,
        this.battle ? tr("Карта") : tr("Бой"),
        this.battle ? "map" : "swords",
        () => {
          this.battle = !this.battle
          if (this.battle) {
            const sight = (map.sight ??= {})
            sight.grid ??= true
            this.plugin.save()
          }
          this.render()
        }
      )
      toggle.addClass("ga-switch-mode")
      toggle.setAttribute("aria-pressed", String(this.battle))
    }
    if (map) {
      if (this.touch) {
        const multi = button(
          bar,
          tr("Выбор группы"),
          "group",
          () => {
            this.multiTouch = !this.multiTouch
            multi.setAttribute("aria-pressed", String(this.multiTouch))
            if (this.multiTouch) new Notice(tr("Касайтесь жетонов, чтобы добавить или убрать их из группы"))
          },
          true
        )
        multi.setAttribute("aria-pressed", String(this.multiTouch))
        multi.addClass("ga-multiselect")
        if (this.battle) {
          const togglePanel = button(
            bar,
            this.compactFight ? tr("Развернуть панель боя") : tr("Свернуть панель боя"),
            this.compactFight ? "panel-bottom-open" : "panel-bottom-close",
            () => {
              this.compactFight = !this.compactFight
              this.render()
            },
            true
          )
          togglePanel.setAttribute("aria-expanded", String(!this.compactFight))
        }
      }
      const goBack = button(bar, tr("Назад"), "arrow-left", () => this.visit(this.back.pop()!, false), true)
      goBack.disabled = !this.back.length
      const maps = select(
        bar,
        this.data.maps
          .filter((m) => m === map || !houseOf(this.data, m))
          .map((m) => [m.id, sceneLabel(this.data, m)]),
        map.id
      )
      maps.title = tr("Все карты")
      maps.onchange = () => this.visit(maps.value)
      if (!this.battle) button(bar, tr("Создать карту"), "plus", () => this.editMap(), true)
      button(bar, tr("Настроить карту"), "settings-2", () => this.editMap(map), true)
      if (!this.battle)
        button(bar, tr("Здание"), "house-plus", () => {
          this.stopPlacement()
          this.placingHouse = "new"
          this.showHint(tr("Новое здание"))
        })
    }
    button(bar, tr("Доска мастера"), "panels-top-left", () => void this.plugin.board(), this.battle)
    if (!this.battle) {
      const sheets = button(bar, tr("Листы"), "book-user", () => {
        const menu = new Menu()
        menu.addItem((i) =>
          i
            .setTitle(tr("Редактор персонажей"))
            .setIcon("pencil")
            .onClick(() => sheetPicker(this.plugin))
        )
        menu.addItem((i) =>
          i
            .setTitle(tr("Импорт из GMentor"))
            .setIcon("download")
            .onClick(() => this.plugin.character(true))
        )
        menu.addItem((i) =>
          i
            .setTitle(tr("Создать лист"))
            .setIcon("plus")
            .onClick(() => this.plugin.character(false))
        )
        menu.addSeparator()
        for (const f of this.app.vault
          .getMarkdownFiles()
          .filter((f) => this.plugin.sheetId(f))
          .sort((a, b) => a.path.localeCompare(b.path, locale())))
          menu.addItem((i) =>
            i
              .setTitle(f.path.replace(/^(?:Персонажи|Characters)\//, "").slice(0, -3))
              .setIcon("user")
              .onClick(() => void this.plugin.openNote(f.path))
          )
        const rect = sheets.getBoundingClientRect()
        menu.showAtPosition({ x: rect.left, y: rect.bottom })
      })
    }
    button(bar, tr("Кубики"), "dices", () => this.plugin.dice()).addClass("mod-cta")
    if (!map) {
      const intro = root.createDiv({ cls: "ga-intro" })
      setIcon(intro.createDiv(), "map")
      intro.createEl("h2", { text: tr("Атлас кампании") })
      intro.createEl("p", {
        text: tr(
          "Выберите изображение мира, города или здания и задайте его ширину. Карты можно связать переходами."
        )
      })
      button(intro, tr("Создать карту"), "plus", () => this.editMap()).addClass("mod-cta")
      return
    }
    const body = root.createDiv({ cls: "ga-map-body" })
    const stage = (this.stage = body.createDiv({ cls: "ga-stage" }))
    if (this.battle) {
      if (!this.touch || !this.compactFight) {
        this.panel = body.createDiv({ cls: "ga-battle-panel" })
        this.battlePanel(map)
      }
      button(bar, tr("Поправки · ") + sum(adjustments(map)), "sliders-horizontal", () =>
        modifierDialog(this.plugin, map)
      )
    }
    this.layer = stage.createDiv({ cls: "ga-layer" })
    const image = this.layer.createEl("img")
    image.draggable = false
    this.shade = this.layer.createDiv({ cls: "ga-night" })
    button(bar, tr("Встречи"), "swords", () => this.openEncounters(map))
    if (map.waves?.length)
      button(bar, tr("Подкрепление · ") + map.waves.length, "users", () => reserves(this.plugin, map))
    this.clearTouch = touchMap(
      stage,
      () => this.aspect > 0 && this.tactics.tool === "hand" && !this.placing && !this.placingHouse,
      () => this.tactics.cancelDrag(),
      (factor, from, to) => {
        if (stage !== this.stage || performance.now() < this.zoomLock) return
        const rect = stage.getBoundingClientRect()
        const anchor = this.point(from.x - rect.left, from.y - rect.top)
        this.zoom(factor, to.x - rect.left, to.y - rect.top, anchor)
      }
    )
    stage.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") this.stopPlacement()
    })
    stage.addEventListener(
      "pointerdown",
      (ev) => {
        if (
          (!this.placing && !this.placingHouse) ||
          ev.button !== 0 ||
          (ev.target as Element).closest("button,.ga-instruments,.ga-guide,.ga-drop-hint")
        )
          return
        ev.preventDefault()
        ev.stopImmediatePropagation()
        const rect = stage.getBoundingClientRect()
        const pt = this.point(ev.clientX - rect.left, ev.clientY - rect.top)
        if (!this.aspect || pt.x < 0 || pt.y < 0 || pt.x > 1 || pt.y > 1)
          return void new Notice(tr("Выберите точку внутри карты"))
        const pack = this.placing,
          house = this.placingHouse
        this.stopPlacement()
        if (house === "new") editHouse(this.plugin, map, pt)
        else if (house) {
          house.point = pt
          this.changed()
        } else if (pack) this.drop(pack, pt)
      },
      true
    )
    this.tactics.mount(stage, bar, map, this.battle)
    const tools = stage.createDiv({ cls: "ga-tools" })
    button(tools, tr("Приблизить"), "plus", () => this.zoom(1.5), true)
    button(tools, tr("Отдалить"), "minus", () => this.zoom(1 / 1.5), true)
    button(tools, tr("Вся карта"), "maximize", () => this.reset(), true)
    this.undoMove = button(tools, tr("Отменить перетаскивание"), "undo-2", () => this.tactics.undo(), true)
    const owner = houseOf(this.data, map)
    if (owner) {
      const { house, parent } = owner
      const list = stage.createDiv({ cls: "ga-floors" })
      list.createEl("strong", { text: house.name })
      button(list, tr("Выйти"), "door-open", () => this.leave(parent, house))
      for (const m of floorList(this.data, house)) {
        const b = button(list, m.name, "layers", () => {
          if (m !== map) this.visit(m.id, false)
        })
        if (m === map) b.addClass("mod-cta")
      }
      button(list, tr("Добавить этаж"), "plus", () => this.editMap(undefined, house))
      button(list, tr("Перевести жетоны"), "footprints", () => this.changeFloor(map, parent, house))
    }
    this.quickFor = undefined
    this.quickDock = root.createDiv({ cls: "ga-quick-dock" })
    this.status = root.createDiv({ cls: "ga-status" })
    if (this.battle) roundBar(this.plugin, map, root, (a) => this.focusActor(a))
    else {
      const timeline = this.timeline(root)
      if (this.mobile) root.insertBefore(timeline, body)
    }
    if (this.mobile) {
      const spacer = root.createDiv({ cls: "ga-navigation-spacer", attr: { "aria-hidden": "true" } })
      const headerSpace = root.createDiv({ cls: "ga-header-spacer", attr: { "aria-hidden": "true" } })
      root.prepend(headerSpace)
      this.clearNavigation = avoidMobileNavigation(
        root,
        spacer,
        headerSpace,
        Platform.isPhone || !Platform.isTablet
      )
    }
    const loading = stage.createDiv({ cls: "ga-loading", text: tr("Загрузка карты…") })
    image.onload = () => {
      if (stage !== this.stage || !stage.isConnected) return
      loading.remove()
      this.aspect = image.naturalWidth / image.naturalHeight
      map.aspect = this.aspect
      this.observer = new ResizeObserver(() => this.layout())
      this.observer.observe(stage)
      this.layout()
      this.populate(map)
      if (this.highlight) {
        const ring = this.layer.createDiv({ cls: "ga-place-focus" })
        this.place(ring, this.highlight)
        this.highlight = undefined
        ring.onanimationend = () => ring.remove()
      }
      this.interactions(map)
    }
    image.onerror = () => loading.setText(tr("Изображение недоступно. Выберите файл в настройках карты."))
    image.src = this.url(map.image)
  }

  private battlePanel(map: Scene) {
    const panel = this.panel
    if (!panel) return
    const turn = turnOf(this.data, map)
    const key = JSON.stringify([turn.actor, ...this.selected])
    if (key === this.panelKey) return
    this.panelKey = key
    const scroll = panel.querySelector(".ga-fighters")?.scrollTop ?? 0
    panel.empty()
    const actors = order(map)
    const current = actors.find((a) => a.id === turn.actor)
    const selected = actors.filter((a) => this.selected.has(a.id))
    const focus = selected[0] ?? current ?? actors[0]
    const group = selected.length ? selected : actors
    const header = panel.createDiv({ cls: "ga-fight-heading" })
    header.createEl("strong", { text: tr("Инициатива") })
    header.createSpan({ text: String(actors.length) })
    if (!focus) {
      panel.createDiv({ cls: "ga-empty", text: tr("Добавьте жетоны через правую кнопку мыши.") })
      return
    }
    const list = panel.createDiv({ cls: "ga-fighters" })
    for (const a of actors) {
      const row = list.createEl("button", { cls: "ga-fighter ga-" + a.kind })
      row.toggleClass("is-current", a === current)
      row.toggleClass("is-picked", selected.includes(a))
      row.setAttribute("aria-label", a.name)
      const stats = a.instance
      const top = row.createDiv()
      top.createEl("strong", { text: a.name })
      top.createSpan({ text: stats ? tr("ИН ") + stats.initiative : "—" })
      if (stats) {
        const meters = row.createDiv({ cls: "ga-resources" })
        for (const key of ["hp", "fp"] as const) {
          const max = stats.stats[key.toUpperCase()]
          const pool = meters.createSpan({ text: key.toUpperCase() + " " + stats[key] + "/" + max })
          pool.toggleClass("ga-low", stats[key] <= max / 3)
          pool.style.setProperty("--fill", 100 * clamp(stats[key] / Math.max(1, max), 0, 1) + "%")
        }
      }
      const effects = labels(a)
      if (effects) row.createEl("small", { text: effects })
      row.onclick = (e) => {
        if (this.multiTouch || e.ctrlKey || e.shiftKey || e.metaKey) {
          if (this.selected.has(a.id)) this.selected.delete(a.id)
          else this.selected.add(a.id)
          this.panelKey = ""
          this.draw()
        } else this.focusActor(a)
      }
    }
    list.scrollTop = scroll
    const target = list.querySelector<HTMLElement>(selected.length ? ".is-picked" : ".is-current")
    if (
      target &&
      selected.length <= 1 &&
      (target.offsetTop < scroll || target.offsetTop + target.offsetHeight > scroll + list.clientHeight)
    )
      list.scrollTop = target.offsetTop
    const controls = panel.createDiv({ cls: "ga-fight-controls" })
    const title = controls.createDiv({ cls: "ga-fight-heading" })
    title.createEl("strong", { text: focus.name })
    button(
      title,
      tr("Параметры экземпляра"),
      "sliders-horizontal",
      () => instanceDialog(this.plugin, focus),
      true
    )
    quickBar(this.plugin, controls, focus)
    const state = focus.instance
    if (state) {
      const quick = controls.createDiv({ cls: "ga-fight-pools" })
      for (const key of ["hp", "fp"] as const) {
        const type = key.toUpperCase()
        const box = quick.createDiv({ cls: "ga-counter" })
        const change = (by: number) => {
          state[key] = clamp(state[key] + by, -1e6, state.stats[type])
          this.plugin.refresh()
        }
        button(box, tr("Уменьшить ") + type, "minus", () => change(-1), true)
        box.createSpan({ text: type + " " + state[key] })
        button(box, tr("Восстановить ") + type, "plus", () => change(1), true).disabled =
          state[key] >= state.stats[type]
      }
    }
    const actions = controls.createDiv({ cls: "ga-action-grid" })
    button(actions, tr("Манёвр"), "activity", () => stances(this.plugin, map, focus))
    button(actions, tr("Попадание"), "crosshair", () => strikeDialog(this.plugin, map, selected[0]))
    button(actions, tr("Проверка · ") + group.length, "dices", () => groupDialog(this.plugin, map, group))
    button(actions, tr("Отменить удар"), "undo-2", () => undo(this.plugin, map)).disabled = !map.battle?.last
    const recent = map.battle?.log ?? []
    if (recent.length) {
      const history = controls.createEl("details", { cls: "ga-fight-log" })
      history.createEl("summary", { text: recent[0] })
      recent.slice(1).forEach((v) => history.createDiv({ text: v }))
    }
  }
  private focusActor(actor: Actor) {
    this.selected.clear()
    this.selected.add(actor.id)
    if (this.aspect) this.draw()
  }
  private reset() {
    this.cameras.delete(this.map!.id)
    this.layout()
  }
  private layout() {
    if (!this.map || !this.aspect || !this.stage.clientWidth || !this.stage.clientHeight) return
    const w = this.stage.clientWidth,
      h = this.stage.clientHeight
    this.fit = Math.min(w, h * this.aspect)
    const camera = this.cameras.get(this.map.id) ?? { x: 0.5, y: 0.5, zoom: 1 }
    this.width = this.fit * camera.zoom
    this.left = w / 2 - camera.x * this.width
    this.top = h / 2 - (camera.y * this.width) / this.aspect
    const size = tokenDiameter(this.width / (this.map.widthKm * 1000))
    this.layer.style.setProperty("--piece", size + "px")
    this.layer.style.setProperty("--metre", this.width / (this.map.widthKm * 1000) + "px")
    this.layer.toggleClass("ga-mini-tokens", size < 24)
    this.layer.style.width = this.width + "px"
    this.layer.style.height = this.width / this.aspect + "px"
    this.layer.style.left = this.left + "px"
    this.layer.style.top = this.top + "px"
    this.draw()
  }
  private point(x: number, y: number) {
    return { x: (x - this.left) / this.width, y: ((y - this.top) * this.aspect) / this.width }
  }
  private zoom(
    factor: number,
    x = this.stage.clientWidth / 2,
    y = this.stage.clientHeight / 2,
    anchor = this.point(x, y)
  ) {
    if (!this.aspect) return
    const zoom = clamp(
      (this.width / this.fit) * factor,
      0.3,
      Math.max(300, Math.min(25000, 16000000 / this.fit))
    )
    const map = this.map!
    const owner = houseOf(this.data, map)
    if (
      factor < 1 &&
      owner &&
      zoom < 0.78 &&
      this.tactics.tool === "hand" &&
      !this.placing &&
      !this.placingHouse
    ) {
      this.leave(owner.parent, owner.house)
      return
    }
    const width = this.fit * zoom
    if (factor > 1 && this.tactics.tool === "hand" && !this.placing && !this.placingHouse) {
      const floor = approach(this.data, map, anchor, this.aspect, width, zoom)
      if (floor) {
        this.enter(floor)
        return
      }
    }
    this.opening = ""
    this.cameras.set(this.map!.id, {
      x: clamp(anchor.x + (this.stage.clientWidth / 2 - x) / width, 0, 1),
      y: clamp(anchor.y + ((this.stage.clientHeight / 2 - y) * this.aspect) / width, 0, 1),
      zoom
    })
    this.layout()
  }
  private interactions(map: Scene) {
    const stage = this.stage
    const coords = (e: MouseEvent) => {
      const rect = stage.getBoundingClientRect()
      return { x: e.clientX - rect.left, y: e.clientY - rect.top }
    }
    const onControl = (e: MouseEvent) =>
      (e.target as Element).closest("button,.ga-tools,.ga-floors,.ga-guide,.ga-instruments")
    stage.onwheel = (e) => {
      e.preventDefault()
      if (performance.now() < this.zoomLock || (e.target as Element).closest(".ga-floors")) return
      const p = coords(e)
      this.zoom(Math.exp(-clamp(e.deltaY, -240, 240) * 0.002), p.x, p.y)
    }
    stage.onpointerdown = (e) => {
      if (e.button !== 0 || onControl(e)) return
      stage.setPointerCapture(e.pointerId)
      const a = coords(e)
      const center = this.point(stage.clientWidth / 2, stage.clientHeight / 2)
      const box = e.shiftKey ? stage.createDiv({ cls: "ga-box" }) : null
      let moved = false
      stage.onpointermove = (move) => {
        const b = coords(move),
          dx = b.x - a.x,
          dy = b.y - a.y
        if (Math.hypot(dx, dy) < (e.pointerType === "touch" ? touchSlop : 3) && !moved) return
        moved = true
        if (box) {
          Object.assign(box.style, {
            left: Math.min(a.x, b.x) + "px",
            top: Math.min(a.y, b.y) + "px",
            width: Math.abs(dx) + "px",
            height: Math.abs(dy) + "px"
          })
        } else {
          this.cameras.set(map.id, {
            x: clamp(center.x - dx / this.width, 0, 1),
            y: clamp(center.y - (dy * this.aspect) / this.width, 0, 1),
            zoom: this.width / this.fit
          })
          this.layout()
        }
      }
      stage.onlostpointercapture = () => {
        box?.remove()
        stage.onpointerup = stage.onpointermove = null
      }
      stage.onpointerup = (up) => {
        if (!moved && !box) this.selected.clear()
        if (box) {
          const b = coords(up)
          const start = this.point(a.x, a.y),
            end = this.point(b.x, b.y)
          for (const actor of map.actors) {
            const p = position(actor, this.data.minute)
            if ((p.x - start.x) * (p.x - end.x) <= 0 && (p.y - start.y) * (p.y - end.y) <= 0)
              this.selected.add(actor.id)
          }
        }
        this.draw()
      }
    }
    stage.oncontextmenu = (e) => {
      e.preventDefault()
      if (onControl(e)) return
      const p = coords(e),
        target = this.point(p.x, p.y)
      if (target.x < 0 || target.y < 0 || target.x > 1 || target.y > 1) return
      const menu = new Menu()
      const group = map.actors.filter((a) => this.selected.has(a.id))
      menu.addItem((i) =>
        i
          .setTitle(tr("Добавить здание"))
          .setIcon("house-plus")
          .onClick(() => editHouse(this.plugin, map, target))
      )
      if (group.length) {
        menu.addItem((i) =>
          i
            .setTitle(tr("Сохранить столкновение"))
            .setIcon("save")
            .onClick(() => savePack(this.plugin, map, group, this.aspect))
        )
        menu.addItem((i) =>
          i
            .setTitle(tr("Перемещение · ") + group.length)
            .setIcon("route")
            .onClick(() => this.move(group, target))
        )
        menu.addItem((i) =>
          i
            .setTitle(tr("Остановить здесь и сейчас"))
            .setIcon("pause")
            .onClick(() => {
              for (const actor of group) stopAt(actor, this.data.minute)
              this.changed()
            })
        )
        menu.addSeparator()
      }
      menu.addItem((i) =>
        i
          .setTitle(tr("Добавить жетон"))
          .setIcon("user-plus")
          .onClick(() => this.actor(map, target))
      )
      menu.addItem((i) =>
        i
          .setTitle(tr("Переход на новую карту"))
          .setIcon("map-plus")
          .onClick(() => this.editMap(undefined, undefined, target))
      )
      menu.addItem((i) =>
        i
          .setTitle(tr("Ссылка на карту или заметку"))
          .setIcon("map-pin")
          .onClick(() => this.pin(map, target))
      )
      menu.addSeparator()
      menu.addItem((i) =>
        i
          .setTitle(tr("Встреча на 3d6"))
          .setIcon("dices")
          .onClick(() => this.openEncounters(map, target))
      )
      menu.addItem((i) =>
        i
          .setTitle(tr("Разместить столкновение"))
          .setIcon("swords")
          .onClick(() => this.openEncounters(map, target, "packs"))
      )
      menu.addItem((i) =>
        i
          .setTitle(tr("Ссылка на это место"))
          .setIcon("link")
          .onClick(() =>
            placeDialog(
              this.plugin,
              { map: map.id, point: target, zoom: Math.max(3, this.width / this.fit) },
              map.name
            )
          )
      )
      menu.showAtMouseEvent(e)
    }
  }

  private actor(map: Scene, origin: Point, actor?: Actor) {
    const dialog = new Dialog(this.app, actor ? tr("Настроить жетон") : tr("Новый жетон"))
    const name = dialog.input(tr("Имя"), actor?.name, tr("Можно взять из заметки"))
    const kind = dialog.pick(
      tr("Тип"),
      kinds.map(([id, label]) => [id, term(label)]),
      actor?.kind ?? "player"
    )
    const file = dialog.pick(
      tr("Лист или заметка"),
      [["", tr("Без привязки")], ...this.notes()],
      actor && this.plugin.resolve(actor)?.path
    )
    const portrait = portraitPicker(this.app, dialog.form, actor?.portrait, tr("Из листа или значок типа"))
    const size = dialog.pick(
      tr("Диаметр жетона"),
      [
        ["1", tr("1 гекс · 1 м")],
        ["1.25", tr("1,25 гекса")],
        ["1.5", tr("1,5 гекса")],
        ["2", tr("2 гекса")]
      ],
      String(actor?.size ?? 1)
    )
    const hidden = dialog.pick(
      tr("В окне игроков"),
      [
        ["no", tr("Показывать на открытой местности")],
        ["yes", tr("Скрыть")]
      ],
      actor?.secret ? "yes" : "no"
    )
    const count = actor ? null : dialog.input(tr("Количество жетонов"), "1")
    const previous = file.value
    dialog.help(
      actor
        ? tr("При смене листа параметры экземпляра будут созданы заново.")
        : tr("Диапазоны из листа разыгрываются отдельно для каждого жетона.")
    )
    dialog.submit(tr("Сохранить"), async () => {
      const note = this.app.vault.getFileByPath(file.value)
      const title = name.value.trim() || note?.basename
      if (!title) throw Error(tr("Укажите имя или выберите заметку"))
      await portrait(file.value, async (portraitPath) => {
        const fields = {
          name: title,
          kind: kind.value as Actor["kind"],
          file: file.value,
          portrait: portraitPath,
          size: Number(size.value),
          secret: hidden.value === "yes",
          sheetId: note ? this.plugin.sheetId(note) : ""
        }
        if (actor) {
          if (previous !== file.value || !actor.instance) {
            const sheet = await templateFor(this.plugin, fields.file)
            actor.instance = sheet ? instantiate(sheet) : undefined
          }
          if (previous !== file.value) delete actor.quick
          Object.assign(actor, fields)
        } else {
          const n = count ? asNumber(count, 1, 100) : 1
          const columns = Math.ceil(Math.sqrt(n))
          const spacing = Math.max(24, tokenDiameter(this.width / (map.widthKm * 1000)) * +size.value)
          const dx = Math.min(spacing / this.width, 0.85 / columns)
          const dy = Math.min((spacing * this.aspect) / this.width, 0.85 / columns)
          const x = Math.min(origin.x, 1 - (columns - 1) * dx)
          const y = Math.min(origin.y, 1 - (Math.ceil(n / columns) - 1) * dy)
          const created: Actor[] = []
          const sheet = await templateFor(this.plugin, fields.file)
          for (let i = 0; i < n; i++) {
            const point = { x: x + (i % columns) * dx, y: y + Math.floor(i / columns) * dy }
            const instance = sheet ? instantiate(sheet) : undefined
            created.push({
              ...fields,
              name: n === 1 ? title : title + " " + (i + 1),
              origin: map.sight?.snap ? snap(point, map.widthKm, this.aspect) : point,
              id: uid(),
              legs: [],
              instance
            })
          }
          map.actors.push(...created)
          this.selected = new Set(created.map((a) => a.id))
        }
      })
      this.changed()
    })
  }
  private pin(map: Scene, point: Point, pin?: Pin) {
    const dialog = new Dialog(this.app, tr("Метка на карте"))
    const name = dialog.input(tr("Подпись"), pin?.name)
    const scene = dialog.pick(
      tr("Карта"),
      [
        ["", tr("Выберите карту")],
        ...this.data.maps.filter((m) => m !== map).map((m) => [m.id, m.name] as Choice)
      ],
      pin?.map
    )
    const note = dialog.pick(tr("Или заметка"), [["", tr("Выберите заметку")], ...this.notes()], pin?.file)
    const share = dialog.pick(
      tr("В окне игроков"),
      [
        ["no", tr("Секретная метка")],
        ["yes", tr("Показать подпись на открытой местности")]
      ],
      pin?.public ? "yes" : "no"
    )
    note.onchange = () => {
      if (note.value) scene.value = ""
    }
    scene.onchange = () => {
      if (scene.value) note.value = ""
    }
    dialog.submit(tr("Сохранить"), () => {
      const fallback =
        this.data.maps.find((m) => m.id === scene.value)?.name ||
        this.app.vault.getFileByPath(note.value)?.basename
      if (!fallback) throw Error(tr("Выберите карту или заметку"))
      const fields = {
        name: name.value.trim() || fallback,
        map: scene.value,
        file: note.value,
        public: share.value === "yes"
      }
      if (pin) Object.assign(pin, fields)
      else map.pins.push({ ...fields, point, id: uid() })
      this.changed()
    })
  }
  private move(group: Actor[], destination: Point) {
    const now = this.data.minute
    const route = plan(group, destination, now, this.map!.widthKm, this.aspect)
    if (!route.km) return void new Notice(tr("Выберите другую точку"))
    const dialog = new Dialog(this.app, tr("Перемещение · ") + distance(route.km))
    dialog.help(group.map((a) => a.name).join(", "))
    const speed = dialog.input(tr("Скорость в км/ч"), "5")
    const info = dialog.help("")
    const update = () => {
      const duration = (route.km * 60) / Number(speed.value.replace(",", "."))
      info.setText(
        duration > 0 && Number.isFinite(duration)
          ? tr("В пути ") +
              travelTime(duration) +
              tr(" · прибытие ") +
              stamp(this.data, arrival(now + duration))
          : tr("Проверьте скорость")
      )
    }
    speed.oninput = update
    update()
    if (group.some((a) => (a.legs.at(-1)?.end ?? 0) > now))
      dialog.help(tr("Новый курс заменит будущую часть маршрута выделенных жетонов."))
    if (group.length > 1)
      dialog.help(
        tr("Группа сохранит строй. У края карты она остановится, когда первый жетон достигнет границы.")
      )
    dialog.submit(tr("Задать маршрут"), () => {
      const end = route.apply(asNumber(speed, 0.0001, 1e7, false))
      if (end - now < 1 && this.span > 1) {
        this.span = 1
        this.start = now
      } else if (end > this.start + this.span) {
        this.start = Math.floor(now)
        this.span = Math.max(60, Math.ceil(end - this.start))
      }
      this.changed()
    })
  }

  private place(el: HTMLElement, p: Point) {
    el.style.left = p.x * 100 + "%"
    el.style.top = p.y * 100 + "%"
  }
  private enter(floor: Scene) {
    if (this.opening === floor.id) return
    this.opening = floor.id
    const stage = this.stage
    const img = stage.ownerDocument.createDocumentFragment().createEl("img")
    img.onload = () => {
      if (stage !== this.stage || this.opening !== floor.id || !stage.isConnected) return
      this.zoomLock = performance.now() + 240
      this.cameras.set(floor.id, { x: 0.5, y: 0.5, zoom: 1 })
      this.visit(floor.id)
    }
    img.onerror = () => {
      if (stage !== this.stage || this.opening !== floor.id) return
      this.opening = ""
      new Notice(tr("План недоступен. Проверьте изображение этажа."))
    }
    img.src = this.url(floor.image)
  }
  private leave(parent: Scene, house: House) {
    if (this.back.at(-1) === parent.id) this.back.pop()
    if (!this.cameras.has(parent.id)) this.cameras.set(parent.id, { ...house.point, zoom: 1 })
    this.zoomLock = performance.now() + 240
    this.visit(parent.id, false)
  }
  private changeFloor(map: Scene, parent: Scene, house: House) {
    const group = map.actors.filter((a) => this.selected.has(a.id))
    if (!group.length) return void new Notice(tr("Сначала выделите жетоны"))
    const menu = new Menu()
    for (const to of [parent, ...floorList(this.data, house)])
      if (to !== map) {
        const outside = to === parent
        menu.addItem((i) =>
          i.setTitle(outside ? tr("Выйти · ") + parent.name : to.name).onClick(() => {
            const at = outside ? house.point : { x: 0.5, y: 0.5 }
            transfer(this.plugin, map, to, group, at, () => {
              this.cameras.set(to.id, { ...at, zoom: 1 })
              if (outside) this.leave(parent, house)
              else this.visit(to.id, false)
            })
          })
        )
      }
    const rect = this.stage.getBoundingClientRect()
    menu.showAtPosition({ x: rect.left + 20, y: rect.top + 55 })
  }
  private populate(map: Scene) {
    for (const house of map.houses ?? []) {
      const door = button(this.layer, house.name, "house", () => {
        const floor = entrance(this.data, house)
        if (floor) this.enter(floor)
        else this.editMap(undefined, house)
      })
      door.addClass("ga-house")
      this.place(door, house.point)
      const exterior = house.outside && this.url(house.outside)
      if (exterior) {
        const roof = door.createEl("img", { attr: { src: exterior, alt: "" } })
        roof.style.width = "calc(var(--metre) * " + house.widthM + ")"
        roof.draggable = false
        door.addClass("ga-with-roof")
        roof.onerror = () => {
          door.removeClass("ga-with-roof")
          roof.remove()
        }
      }
      door.oncontextmenu = (e) => {
        e.preventDefault()
        e.stopPropagation()
        const menu = new Menu()
        menu.addItem((i) =>
          i
            .setTitle(tr("Перенести здание"))
            .setIcon("move")
            .onClick(() => {
              this.stopPlacement()
              this.placingHouse = house
              this.showHint(house.name)
            })
        )
        menu.addItem((i) =>
          i
            .setTitle(tr("Настроить здание"))
            .setIcon("settings")
            .onClick(() => editHouse(this.plugin, map, house.point, house))
        )
        menu.addItem((i) =>
          i
            .setTitle(tr("Добавить этаж"))
            .setIcon("layers")
            .onClick(() => this.editMap(undefined, house))
        )
        const group = map.actors.filter((a) => this.selected.has(a.id))
        for (const floor of floorList(this.data, house)) {
          menu.addItem((i) => i.setTitle(tr("Войти · ") + floor.name).onClick(() => this.enter(floor)))
          if (group.length)
            menu.addItem((i) =>
              i.setTitle(tr("Перевести выделенных · ") + floor.name).onClick(() =>
                transfer(this.plugin, map, floor, group, { x: 0.5, y: 0.5 }, () => {
                  this.cameras.delete(floor.id)
                  this.visit(floor.id)
                })
              )
            )
        }
        menu.addItem((i) =>
          i
            .setTitle(tr("Ссылка на это место"))
            .setIcon("link")
            .onClick(() =>
              placeDialog(
                this.plugin,
                { map: map.id, point: house.point, zoom: Math.max(1, this.width / this.fit) },
                house.name
              )
            )
        )
        menu.showAtMouseEvent(e)
      }
    }
    for (const pin of map.pins) {
      const el = button(this.layer, pin.name, pin.map ? "door-open" : "file-text", () => {
        if (pin.map) this.visit(pin.map)
        else void this.plugin.openNote(pin.file)
      })
      el.addClass("ga-pin")
      el.title = pin.name + (pin.public ? tr(" · видна игрокам") : tr(" · только мастер"))
      this.place(el, pin.point)
      el.oncontextmenu = (e) => {
        e.preventDefault()
        const menu = new Menu()
        menu.addItem((i) =>
          i
            .setTitle(tr("Ссылка на это место"))
            .setIcon("link")
            .onClick(() =>
              placeDialog(
                this.plugin,
                { map: map.id, pin: pin.id, point: pin.point, zoom: Math.max(3, this.width / this.fit) },
                pin.name
              )
            )
        )
        menu.addItem((i) => i.setTitle(tr("Изменить метку")).onClick(() => this.pin(map, pin.point, pin)))
        menu.addItem((i) =>
          i.setTitle(tr("Удалить метку")).onClick(() => {
            map.pins = map.pins.filter((p) => p !== pin)
            this.changed()
          })
        )
        menu.showAtMouseEvent(e)
      }
    }
    for (const actor of map.actors) {
      const marker = this.layer.createEl("button", {
        cls: "ga-token ga-" + actor.kind,
        attr: { "aria-label": actor.name }
      })
      const note = this.plugin.resolve(actor)
      const src = this.url(actor.portrait || (note ? this.plugin.portraitPath(note) : ""))
      if (src) marker.createEl("img", { attr: { src } })
      else setIcon(marker.createSpan({ cls: "ga-symbol" }), icons[actor.kind])
      marker.style.setProperty("--piece-factor", String(actor.size ?? 1))
      marker.toggleClass("ga-concealed", !!actor.secret)
      if (this.battle) {
        const caption = labels(actor)
        if (caption) marker.createSpan({ cls: "ga-condition", text: caption })
        marker.toggleClass("ga-current-token", turnOf(this.data, map).actor === actor.id)
      }
      this.tactics.draggable(marker, actor, this.selected)
      const state = actor.instance
      const name = marker.createSpan({ cls: "ga-name", text: actor.name })
      if (state)
        name.createSpan({
          cls: state.hp <= state.stats.HP / 3 ? "ga-low" : "",
          text: " · " + state.hp + "/" + state.stats.HP + " HP"
        })
      marker.onclick = (e) => {
        const multi = this.multiTouch || e.ctrlKey || e.metaKey || e.shiftKey
        if (!multi) this.selected.clear()
        if (multi && this.selected.has(actor.id)) this.selected.delete(actor.id)
        else this.selected.add(actor.id)
        this.draw()
      }
      const open = () => void this.plugin.openNote(this.plugin.resolve(actor)?.path ?? "")
      if (actor.instance && actor.kind !== "player")
        marker.ondblclick = () => instanceDialog(this.plugin, actor)
      else if (actor.file) marker.ondblclick = open
      marker.oncontextmenu = (e) => {
        e.preventDefault()
        const menu = new Menu()
        menu.addItem((i) =>
          i
            .setTitle(tr("Быстрые действия"))
            .setIcon("pin")
            .onClick(() => configureActions(this.plugin, actor))
        )
        menu.addItem((i) =>
          i
            .setTitle(tr("Манёвр и состояния"))
            .setIcon("activity")
            .onClick(() => stances(this.plugin, map, actor))
        )
        if (actor.instance) {
          menu.addItem((i) =>
            i
              .setTitle(tr("Рассчитать попадание"))
              .setIcon("crosshair")
              .onClick(() => strikeDialog(this.plugin, map, actor))
          )
          const group = this.selected.has(actor.id)
            ? map.actors.filter((a) => this.selected.has(a.id))
            : [actor]
          menu.addItem((i) =>
            i
              .setTitle(tr("Проверка · ") + group.length)
              .setIcon("dices")
              .onClick(() => groupDialog(this.plugin, map, group))
          )
        }
        menu.addItem((i) =>
          i
            .setTitle(actor.secret ? tr("Показать игрокам") : tr("Скрыть от игроков"))
            .setIcon(actor.secret ? "eye" : "eye-off")
            .onClick(() => {
              actor.secret = !actor.secret
              this.changed()
            })
        )
        menu.addSeparator()
        menu.addItem((i) =>
          i
            .setTitle(tr("Параметры экземпляра"))
            .setIcon("heart")
            .onClick(() => instanceDialog(this.plugin, actor))
        )
        if (note && this.plugin.sheetId(note))
          menu.addItem((i) =>
            i
              .setTitle(tr("Редактировать исходный лист"))
              .setIcon("pencil")
              .onClick(() => void editSheet(this.plugin, note))
          )
        if (actor.file) menu.addItem((i) => i.setTitle(tr("Открыть лист")).setIcon("book-open").onClick(open))
        menu.addItem((i) =>
          i.setTitle(tr("Настроить жетон")).onClick(() => this.actor(map, actor.origin, actor))
        )
        if (actor.legs.length) {
          menu.addItem((i) =>
            i.setTitle(tr("К прибытию")).onClick(() => this.jump(arrival(actor.legs.at(-1)!.end)))
          )
          menu.addItem((i) =>
            i.setTitle(tr("Остановить")).onClick(() => {
              stopAt(actor, this.data.minute)
              this.changed()
            })
          )
        }
        menu.addItem((i) =>
          i.setTitle(tr("Удалить жетон")).onClick(() => {
            confirmAction(this.app, tr("Удалить жетон «") + actor.name + tr("» и его маршруты?"), () => {
              this.selected.delete(actor.id)
              map.actors = map.actors.filter((a) => a !== actor)
              this.changed()
            })
          })
        )
        menu.showAtMouseEvent(e)
      }
      this.markers.set(actor, marker)
    }
    this.draw()
  }
  private draw() {
    const scene = this.map
    if (!this.aspect || !scene) return
    this.shade.style.opacity = String(darkness(this.data.minute))
    if (!this.battle) this.time.setText(stamp(this.data))
    if (this.undoMove) this.undoMove.disabled = !this.tactics.canUndo
    this.tactics.draw(
      { left: this.left, top: this.top, width: this.width, height: this.width / this.aspect },
      this.cameras.get(scene.id) ?? { x: 0.5, y: 0.5, zoom: 1 }
    )
    if (this.battle) this.battlePanel(scene)
    else {
      const current = this.selected.size === 1 ? scene.actors.find((a) => this.selected.has(a.id)) : undefined
      if (current !== this.quickFor) {
        this.quickFor = current
        this.quickDock.empty()
        if (current) {
          this.quickDock.createEl("strong", { text: current.name })
          quickBar(this.plugin, this.quickDock, current)
        }
      }
    }
    const info: string[] = []
    this.layer.querySelectorAll(".ga-route").forEach((el) => el.remove())
    for (const [actor, marker] of this.markers) {
      const p = this.tactics.preview(actor) ?? position(actor, this.data.minute)
      this.place(marker, p)
      const selected = this.selected.has(actor.id)
      marker.toggleClass("is-chosen", selected)
      const end = actor.legs.at(-1)?.end
      const summary = end && end > this.data.minute ? " → " + stamp(this.data, arrival(end)) : ""
      marker.title = actor.name + summary + (actor.secret ? tr(" · скрыт от игроков") : "")
      if (selected) info.push(marker.title)
      if (this.battle) continue
      for (const leg of actor.legs) {
        if (leg.end === leg.start) continue
        if (leg.end <= this.data.minute && !selected) continue
        const start = selected || leg.start >= this.data.minute ? leg.from : p
        const dx = (leg.to.x - start.x) * this.width
        const dy = ((leg.to.y - start.y) * this.width) / this.aspect
        const line = this.layer.createDiv({ cls: "ga-route ga-" + actor.kind })
        this.place(line, start)
        line.style.width = Math.hypot(dx, dy) + "px"
        line.style.transform = "rotate(" + Math.atan2(dy, dx) + "rad)"
        line.toggleClass("ga-past", leg.end <= this.data.minute)
      }
    }
    if (this.contentEl.hasClass("ga-touch")) {
      this.status.setText(
        info.length
          ? info.join(" · ") + (this.battle ? "" : " · " + tr("Удерживайте точку назначения для перемещения"))
          : tr("Удерживайте карту или жетон для меню · Сведите пальцы для масштаба")
      )
      return
    }
    this.status.setText(
      this.battle
        ? (info.length ? info.join(" · ") + "   |   " : "") +
            tr("Тяните жетон для движения · Ctrl — группа · Alt — без привязки")
        : info.length
          ? info.join(" · ") + tr("   |   ПКМ по карте — перемещение")
          : tr(
              "ПКМ — жетон или переход   ·   Ctrl + клик / Shift + рамка — группа   ·   Двойной клик — параметры или лист"
            )
    )
  }

  private jump(minute: number, stops?: Stop[]) {
    travelTo(this.plugin, Math.max(0, minute), (at) => this.setTime(at), stops)
  }
  private setTime(minute: number) {
    this.data.minute = Math.max(0, minute)
    if (minute < this.start || minute > this.start + this.span)
      this.start = Math.max(0, Math.floor(this.data.minute / this.span) * this.span)
    if (!this.battle) this.range()
    this.draw()
    this.plugin.save()
  }
  private range() {
    this.slider.min = String(Math.round(this.start * 60))
    this.slider.max = String(Math.round((this.start + this.span) * 60))
    this.slider.value = String(Math.round(this.data.minute * 60))
    this.startLabel.setText(stamp(this.data, this.start, this.span < 60))
    this.endLabel.setText(stamp(this.data, this.start + this.span, this.span < 60))
  }
  private timeline(root: HTMLElement) {
    if (this.data.minute < this.start || this.data.minute > this.start + this.span)
      this.start = Math.floor(this.data.minute / this.span) * this.span
    const bar = root.createDiv({ cls: "ga-timeline" })
    this.time = bar.createEl("button", { cls: "ga-clock", text: stamp(this.data) })
    this.time.title = tr("Изменить дату и время кампании")
    this.time.onclick = () => {
      const dialog = new Dialog(this.app, tr("Дата и время кампании"))
      const minute = this.data.minute
      const today = Math.floor(minute / 1440)
      const date = dialog.input(tr("Игровая дата"), calendarDate(this.data.epoch!, today))
      date.type = "date"
      const mode = dialog.pick(
        tr("Календарь"),
        [
          ["set", tr("Назначить дату текущему дню")],
          ["jump", tr("Перемотать к выбранной дате")]
        ],
        "set"
      )
      dialog.help(
        tr("День 1 — ") +
          stamp(this.data, 0, false).split(" · ")[0] +
          tr(". Назначение даты сдвигает календарь всей кампании. Перемотка двигает жетоны.")
      )
      const hour = dialog.input(tr("Часы"), String(Math.floor(minute / 60) % 24))
      const mins = dialog.input(tr("Минуты"), String(Math.floor(minute) % 60))
      const seconds = dialog.input(tr("Секунды"), String(Math.round(minute * 60) % 60))
      dialog.submit(tr("Применить"), () => {
        const time = asNumber(hour, 0, 23) * 60 + asNumber(mins, 0, 59) + asNumber(seconds, 0, 59) / 60
        if (!/^\d{4}-/.test(date.value)) throw Error(tr("Выберите дату с годом от 0001 до 9999"))
        const day =
          mode.value === "set" ? today : (Date.parse(date.value) - Date.parse(this.data.epoch!)) / 86400000
        if (day < 0) throw Error(tr("Дата раньше начала кампании. Назначьте её текущему дню."))
        if (mode.value === "set") this.data.epoch = calendarDate(date.value, -today)
        this.jump(day * 1440 + time, mode.value === "set" ? [] : undefined)
      })
    }
    const pause = button(bar, tr("Остановки времени"), "circle-pause", () => timeOptions(this.plugin), true)
    pause.setAttribute("aria-pressed", String(this.data.pauseEvents !== false))
    const shift = (direction: number) => {
      const next = Math.max(0, this.start + direction * this.span)
      const minute = this.data.minute + next - this.start
      this.start = next
      this.jump(next === 0 && minute === this.data.minute && direction < 0 ? 0 : minute)
    }
    button(bar, tr("Предыдущий интервал"), "chevron-left", () => shift(-1), true)
    const track = bar.createDiv({ cls: "ga-track" })
    this.slider = track.createEl("input", {
      type: "range",
      attr: { step: "1", "aria-label": tr("Время кампании") }
    })
    this.startLabel = track.createSpan()
    this.endLabel = track.createSpan()
    let scrub: { origin: number; stops: Stop[] } | undefined
    this.cancelTimeSlider = bindTimeSlider(
      this.slider,
      (seconds) => {
        scrub ??= { origin: this.data.minute, stops: stopsFor(this.plugin) }
        this.data.minute = seconds / 60
        this.time.setText(stamp(this.data))
        this.draw()
      },
      (seconds) => {
        if (scrub) this.data.minute = scrub.origin
        const events = scrub?.stops
        scrub = undefined
        this.jump(seconds / 60, events)
      },
      () => {
        if (!scrub) return
        this.data.minute = scrub.origin
        scrub = undefined
        this.range()
        this.time.setText(stamp(this.data))
        this.draw()
      }
    )
    this.range()
    button(bar, tr("Следующий интервал"), "chevron-right", () => shift(1), true)
    const spans: Choice[] = [
      ["1", tr("Минута")],
      ["10", tr("10 минут")],
      ["60", tr("Час")],
      ["1440", tr("Сутки")],
      ["10080", tr("Неделя")],
      ["43200", tr("30 дней")]
    ]
    if (!spans.some(([value]) => +value === this.span)) spans.push([String(this.span), tr("До прибытия")])
    const span = select(bar, spans, String(this.span))
    span.onchange = () => {
      this.span = Number(span.value)
      this.start = Math.floor(this.data.minute / this.span) * this.span
      this.range()
    }
    return bar
  }
}
