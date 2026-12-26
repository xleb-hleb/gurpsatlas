import { tr, term } from "./i18n.ts"
import type GurpsAtlas from "./main"
import { stamp } from "./model"
import { collect } from "./planner"
import { timelineStops, nextStops } from "./stops"
import { sceneLabel } from "./buildings"
import { asyncAction, Dialog, asNumber, button } from "./ui"

export function stopsFor(p: GurpsAtlas) {
  return p.data.pauseEvents === false ? [] : timelineStops(p.data, collect(p).rows)
}

export function timeOptions(p: GurpsAtlas) {
  const d = new Dialog(p.app, tr("Остановки времени"))
  const active = d.pick(
    tr("При перемотке"),
    [
      ["yes", tr("Останавливаться на событиях")],
      ["no", tr("Перематывать без остановок")]
    ],
    p.data.pauseEvents === false ? "no" : "yes"
  )
  const distance = d.input(tr("Расстояние встречи, м"), String(p.data.meetingMetres ?? 1))
  d.help(
    tr(
      "Часы остановятся на сроке задания, сцене, событии, прибытии или при наибольшем сближении групп. Для группы учитывается её центр. Работает в обе стороны."
    )
  )
  d.submit(tr("Сохранить"), () => {
    p.data.meetingMetres = asNumber(distance, 0, 1e7, false)
    p.data.pauseEvents = active.value === "yes"
    p.refresh()
  })
}

export function travelTo(p: GurpsAtlas, to: number, apply: (at: number) => void, stops = stopsFor(p)) {
  const hits = nextStops(stops, p.data.minute, to)
  if (!hits.length) {
    apply(to)
    return
  }
  const at = hits[0].at
  apply(at)
  const d = new Dialog(p.app, tr("Остановка · ") + stamp(p.data, at))
  for (const hit of hits) {
    const row = d.form.createDiv({ cls: "ga-time-hit" })
    const map = p.data.maps.find((m) => m.id === hit.map)
    row.createEl("small", { text: term(hit.kind) + (map ? " · " + sceneLabel(p.data, map) : "") })
    row.createEl("strong", { text: hit.title })
    const tools = row.createDiv({ cls: "ga-tabs" })
    if (hit.file)
      button(tools, tr("Открыть сцену"), "book-open", () => {
        d.close()
        void p.openNote(hit.file!, "tab")
      })
    if (map)
      button(
        tools,
        hit.file ? tr("Открыть карту") : tr("Открыть сцену"),
        "map",
        asyncAction(async () => {
          d.close()
          const view = await p.show()
          view?.jumpToPlace({
            map: map.id,
            point: hit.point ?? { x: 0.5, y: 0.5 },
            zoom: hit.point ? Math.max(1, Math.min(25000, (map.widthKm * 1000) / 40)) : 1
          })
        })
      )
  }
  const bar = d.form.createDiv({ cls: "ga-actions" })
  button(bar, tr("Остаться"), "pause", () => d.close())
  if (Math.abs(to - at) > 1e-8) {
    d.help(tr("Цель перемотки · ") + stamp(p.data, to))
    button(bar, tr("Продолжить"), "fast-forward", () => {
      d.close()
      travelTo(p, to, apply, stops)
    }).addClass("mod-cta")
  }
  d.open()
}
