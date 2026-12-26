import { touchSlop } from "./touch"
import { tr } from "./i18n.ts"
import { Menu, Notice, Platform } from "obsidian"
import type GurpsAtlas from "./main"
import { clamp, position, type Actor, type Point, type Scene } from "./model"
import { groupDelta, metres, snap, whole, type Camera, type Frame, type Measure } from "./geometry"
import { canvasContext, draft, fog, grid, lengthLabel, measure, type Tool } from "./overlay"
import { audience, showAudience, syncAudience } from "./audience"
import { relocate } from "./combat"
import { asyncAction, button, Dialog, select } from "./ui"

export class Tactics {
  tool: Tool = "hand"
  private points: Point[] = []
  private cursor?: Point
  private measurement?: Measure
  private angle = 120
  private overlay!: HTMLCanvasElement
  private scale!: HTMLElement
  private guide!: HTMLElement
  private buttons = new Map<Tool, HTMLButtonElement>()
  private battle = false
  private scene?: Scene
  private frame?: Frame
  private showMask = false
  private drag?: { group: Actor[]; starts: Point[]; to: Point[]; minute: number; actor: Actor }
  private last?: { group: Actor[]; legs: Actor["legs"][]; saved: Actor["legs"][] }
  constructor(
    private p: GurpsAtlas,
    private redraw: () => void,
    private selectActor: (a: Actor) => void
  ) {}
  cancelDrag() {
    if (!this.drag) return
    this.drag = undefined
    this.redraw()
  }
  private get masking() {
    return this.tool === "hide" || this.tool === "reveal"
  }
  private pick(tool: Tool) {
    this.tool = tool
    this.points = []
    this.cursor = undefined
    this.updateGuide()
    this.redraw()
  }
  private updateGuide() {
    this.guide.empty()
    for (const [key, b] of this.buttons) b.setAttribute("aria-pressed", String(key === this.tool))
    this.overlay.parentElement?.toggleClass("ga-measuring", this.tool !== "hand")
    if (this.masking) {
      this.guide.createSpan({
        text: (this.tool === "hide" ? tr("Скрыть") : tr("Открыть")) + tr(" · точек ") + this.points.length
      })
      button(
        this.guide,
        tr("Убрать точку"),
        "undo-2",
        () => {
          this.points.pop()
          this.updateGuide()
          this.redraw()
        },
        true
      )
      button(this.guide, tr("Замкнуть"), "check", () => this.finish()).disabled = this.points.length < 3
    } else if (this.tool !== "hand") {
      this.guide.createSpan({ text: tr("Протяните от центра или жетона") })
      if (this.tool === "cone") {
        const angle = select(
          this.guide,
          [30, 60, 90, 120, 180, 240, 270].map((n) => [String(n), n + "°"]),
          String(this.angle)
        )
        angle.onchange = () => {
          this.angle = +angle.value
          if (this.measurement) this.measurement.angle = this.angle
          this.redraw()
        }
      }
    }
    if (this.measurement && this.tool === "hand") {
      this.guide.createSpan({
        text:
          this.measurement.kind === "ruler"
            ? tr("Линейка")
            : this.measurement.kind === "cone"
              ? tr("Дуга обзора")
              : tr("Радиус")
      })
    }
    const mark = this.measurement
    if (mark && mark.kind !== "ruler" && this.tool === "hand" && this.frame && this.scene) {
      const aspect = this.frame.width / this.frame.height,
        km = this.scene.widthKm
      const radius = metres(mark.from, mark.to, km, aspect)
      const input = this.guide.createEl("input", {
        value: String(+radius.toFixed(2)),
        attr: { "aria-label": tr("Точный радиус в метрах") }
      })
      input.type = "number"
      input.step = "any"
      input.min = "0"
      this.guide.createSpan({ text: tr("м") })
      input.onchange = () => {
        if (!input.value || !input.checkValidity() || !Number.isFinite(+input.value)) return
        const angle = Math.atan2((mark.to.y - mark.from.y) / aspect, mark.to.x - mark.from.x)
        const length = +input.value / (km * 1000)
        mark.to = {
          x: mark.from.x + Math.cos(angle) * length,
          y: mark.from.y + Math.sin(angle) * length * aspect
        }
        this.redraw()
      }
      input.onkeydown = (e) => {
        if (e.key === "Enter") input.blur()
      }
    }
    if (this.tool !== "hand" || this.measurement)
      button(
        this.guide,
        tr("Очистить · Esc"),
        "x",
        () => {
          this.measurement = undefined
          this.pick("hand")
        },
        true
      )
  }
  private commitMask(reveal: boolean, points: Point[]) {
    const sight = (this.scene!.sight ??= {})
    ;(sight.mask ??= []).push({ reveal, points })
    this.showMask = true
    this.p.save()
    this.pick("hand")
  }
  private finish() {
    if (this.points.length < 3) return void new Notice(tr("Отметьте хотя бы три точки"))
    this.commitMask(this.tool === "reveal", this.points)
  }
  private audienceMenu(b: HTMLButtonElement) {
    const menu = new Menu()
    const action = (title: string, icon: string, fn: () => void) =>
      menu.addItem((i) => i.setTitle(title).setIcon(icon).onClick(fn))
    if (Platform.isMobile || !audience(this.p).length)
      action(
        Platform.isMobile ? tr("Вкладка игроков") : tr("Окно игроков"),
        "monitor",
        asyncAction(async () => {
          await showAudience(this.p)
          this.redraw()
          if (!this.scene?.sight?.mask?.length)
            new Notice(tr("Карта закрыта. Откройте область через меню «Игроки»."))
        })
      )
    if (audience(this.p).length)
      action(
        Platform.isMobile ? tr("Закрыть вкладку игроков") : tr("Закрыть окно игроков"),
        "monitor-off",
        () => {
          for (const leaf of audience(this.p)) leaf.detach()
          this.redraw()
        }
      )
    menu.addSeparator()
    action(tr("Открыть область"), "scan", () => this.pick("reveal"))
    action(tr("Скрыть область"), "scan-line", () => this.pick("hide"))
    action(tr("Открыть всю карту"), "eye", () => {
      const d = new Dialog(this.p.app, tr("Открыть карту целиком?"))
      d.help(
        tr(
          "Игроки увидят все комнаты и все жетоны, кроме отмеченных как скрытые. Метки видны только с разрешения мастера."
        )
      )
      d.submit(tr("Открыть"), () => this.commitMask(true, whole))
    })
    action(tr("Закрыть всю карту"), "eye-off", () => this.commitMask(false, whole))
    if (this.scene?.sight?.mask?.length)
      action(tr("Отменить последнее изменение"), "undo-2", () => {
        this.scene?.sight?.mask?.pop()
        this.p.save()
        this.pick("hand")
      })
    action(this.showMask ? tr("Убрать маску у мастера") : tr("Показать маску у мастера"), "contrast", () => {
      this.showMask = !this.showMask
      this.redraw()
    })
    const rect = b.getBoundingClientRect()
    menu.showAtPosition({ x: rect.left, y: rect.bottom })
  }

  mount(stage: HTMLElement, bar: HTMLElement, map: Scene, battle: boolean) {
    if (map !== this.scene) {
      this.measurement = undefined
      this.last = undefined
      this.showMask = false
    }
    this.frame = undefined
    this.scene = map
    this.battle = battle
    this.tool = "hand"
    this.points = []
    this.drag = undefined
    this.buttons.clear()
    const players = button(bar, tr("Игроки"), "monitor", () => this.audienceMenu(players))
    this.overlay = stage.createEl("canvas", { cls: "ga-overlay" })
    const bar2 = stage.createDiv({ cls: "ga-instruments" })
    const tool = (id: Tool, name: string, icon: string) => {
      const b = button(bar2, name, icon, () => this.pick(this.tool === id ? "hand" : id), true)
      this.buttons.set(id, b)
    }
    tool("hand", tr("Выбор и перетаскивание"), "hand")
    tool("ruler", tr("Линейка"), "ruler")
    tool("radius", tr("Радиус"), "circle-dashed")
    tool("cone", tr("Дуга обзора"), "scan-eye")
    const sight = (map.sight ??= {})
    const hex = button(
      bar2,
      tr("Метровые гексы"),
      "hexagon",
      () => {
        sight.grid = !(sight.grid ?? battle)
        hex.setAttribute("aria-pressed", String(sight.grid))
        this.p.save()
        this.redraw()
      },
      true
    )
    hex.setAttribute("aria-pressed", String(sight.grid ?? battle))
    const magnet = button(
      bar2,
      tr("Привязка к гексам 1 м"),
      "magnet",
      () => {
        sight.snap = !sight.snap
        magnet.setAttribute("aria-pressed", String(!!sight.snap))
        this.p.save()
      },
      true
    )
    magnet.setAttribute("aria-pressed", String(!!sight.snap))
    this.scale = bar2.createSpan()
    this.guide = stage.createDiv({ cls: "ga-guide" })
    this.updateGuide()
    stage.tabIndex = 0
    stage.onkeydown = (e) => {
      if (e.key === "Escape") {
        this.measurement = undefined
        this.pick("hand")
      }
      if (this.masking && e.key === "Enter") {
        e.preventDefault()
        this.finish()
      }
    }
    stage.addEventListener(
      "pointerdown",
      (e) => {
        if (
          e.button !== 0 ||
          this.tool === "hand" ||
          (e.target as Element).closest(".ga-tools,.ga-instruments,.ga-floors,.ga-guide") ||
          !this.frame
        )
          return
        e.preventDefault()
        e.stopPropagation()
        stage.focus({ preventScroll: true })
        const at = this.coords(e)
        if (this.masking) {
          if (
            this.points.length >= 3 &&
            (metres(at, this.points[0], map.widthKm, this.frame.width / this.frame.height) *
              this.frame.width) /
              (map.widthKm * 1000) <
              9
          )
            return this.finish()
          this.points.push(at)
          this.updateGuide()
          this.redraw()
          return
        }
        const token = (e.target as Element).closest<HTMLElement>(".ga-token")
        const a = map.actors.find((a) => a.id === token?.dataset.actor)
        this.measurement = {
          kind: this.tool as Measure["kind"],
          from: a ? position(a, this.p.data.minute) : at,
          to: at,
          angle: this.angle,
          actor: a?.id
        }
        stage.setPointerCapture(e.pointerId)
        const update = (ev: PointerEvent) => {
          if (this.measurement) this.measurement.to = this.coords(ev)
          this.redraw()
        }
        stage.onpointermove = update
        stage.onpointerup = (ev) => {
          update(ev)
          this.pick("hand")
        }
        stage.onlostpointercapture = () => {
          stage.onpointermove = stage.onpointerup = null
        }
      },
      true
    )
    stage.addEventListener("pointermove", (e) => {
      if (!this.masking || !this.frame) return
      this.cursor = this.coords(e)
      this.redraw()
    })
    stage.addEventListener(
      "contextmenu",
      (e) => {
        if (this.tool === "hand") return
        e.preventDefault()
        e.stopPropagation()
        if (this.masking && this.points.length >= 3) this.finish()
        else this.pick("hand")
      },
      true
    )
  }
  private coords(e: MouseEvent) {
    const rect = this.overlay.getBoundingClientRect(),
      f = this.frame!
    return {
      x: clamp((e.clientX - rect.left - f.left) / f.width, 0, 1),
      y: clamp((e.clientY - rect.top - f.top) / f.height, 0, 1)
    }
  }
  draw(f: Frame, camera: Camera) {
    const firstFrame = !this.frame
    this.frame = f
    if (firstFrame && this.measurement) this.updateGuide()
    const map = this.scene!
    const w = this.overlay.clientWidth,
      h = this.overlay.clientHeight
    const ctx = canvasContext(this.overlay, w, h)
    if (this.masking || this.showMask) fog(ctx, f, map.sight?.mask ?? [], 0.56)
    const enabled = map.sight?.grid ?? this.battle
    this.scale.setText(enabled ? lengthLabel(grid(ctx, f, map)) : "")
    if (this.measurement) {
      const mark = this.measurement
      const a = map.actors.find((a) => a.id === mark.actor)
      if (a && mark.kind !== "ruler" && this.tool === "hand") {
        const origin = this.preview(a) ?? position(a, this.p.data.minute)
        measure(ctx, f, map, {
          ...mark,
          from: origin,
          to: { x: origin.x + mark.to.x - mark.from.x, y: origin.y + mark.to.y - mark.from.y }
        })
      } else measure(ctx, f, map, mark)
    }
    if (this.masking)
      draft(ctx, f, this.cursor ? [...this.points, this.cursor] : this.points, this.tool === "reveal")
    if (this.drag) {
      const i = this.drag.group.indexOf(this.drag.actor)
      measure(ctx, f, map, { kind: "ruler", from: this.drag.starts[i], to: this.drag.to[i] })
    }
    syncAudience(this.p, map, camera)
  }
  preview(a: Actor) {
    if (this.drag) return this.drag.to[this.drag.group.indexOf(a)]
  }
  get canUndo() {
    return (
      !!this.last &&
      this.last.group.every(
        (a, i) =>
          this.scene?.actors.includes(a) && JSON.stringify(a.legs) === JSON.stringify(this.last!.saved[i])
      )
    )
  }
  undo() {
    if (!this.canUndo) return
    this.last!.group.forEach((a, i) => (a.legs = this.last!.legs[i]))
    this.last = undefined
    this.p.save()
    this.redraw()
  }
  draggable(el: HTMLButtonElement, a: Actor, selected: Set<string>) {
    el.dataset.actor = a.id
    el.ondragstart = (e) => e.preventDefault()
    let suppress = false
    el.addEventListener(
      "click",
      (e) => {
        if (suppress) {
          e.stopImmediatePropagation()
          e.preventDefault()
          suppress = false
        }
      },
      true
    )
    el.onpointerdown = (e) => {
      if (e.button !== 0 || this.tool !== "hand" || !this.frame) return
      e.stopPropagation()
      suppress = false
      const map = this.scene!,
        minute = this.p.data.minute,
        f = this.frame
      const group = selected.has(a.id) ? map.actors.filter((v) => selected.has(v.id)) : [a]
      const starts = group.map((actor) => position(actor, minute))
      const first = starts[group.indexOf(a)]
      el.setPointerCapture(e.pointerId)
      const update = (ev: PointerEvent) => {
        const x = ev.clientX - e.clientX,
          y = ev.clientY - e.clientY
        if (!suppress && Math.hypot(x, y) < (e.pointerType === "touch" ? touchSlop : 4)) return
        if (!suppress && !selected.has(a.id)) this.selectActor(a)
        suppress = true
        const pt = { x: first.x + x / f.width, y: first.y + y / f.height }
        const destination = map.sight?.snap && !ev.altKey ? snap(pt, map.widthKm, f.width / f.height) : pt
        const delta = groupDelta(starts, { x: destination.x - first.x, y: destination.y - first.y })
        const to = starts.map((p) => ({ x: p.x + delta.x, y: p.y + delta.y }))
        this.drag = { group, minute, actor: a, starts, to }
        this.redraw()
      }
      el.onpointermove = update
      el.onpointerup = (ev) => {
        update(ev)
        const pending = this.drag
        this.drag = undefined
        if (!pending) return
        if (pending.to.every((pt, i) => pt.x === starts[i].x && pt.y === starts[i].y)) {
          this.redraw()
          return
        }
        const apply = () => {
          const legs = structuredClone(group.map((v) => v.legs))
          group.forEach((v, i) => relocate(v, minute, pending.to[i]))
          this.last = { group, legs, saved: structuredClone(group.map((v) => v.legs)) }
          this.p.save()
          this.redraw()
        }
        if (group.some((v) => v.legs.some((l) => l.end > minute))) {
          this.redraw()
          const d = new Dialog(this.p.app, tr("Изменить позицию сейчас?"))
          d.help(
            tr("Будущие участки маршрутов выделенных жетонов будут отменены. Уже пройденный путь сохранится.")
          )
          d.submit(tr("Переставить"), apply)
        } else apply()
      }
      el.onlostpointercapture = () => {
        el.onpointermove = el.onpointerup = null
        if (this.drag) {
          this.drag = undefined
          this.redraw()
        }
      }
    }
  }
}
