import { tr } from "./i18n.ts"
import type { Point } from "./model.ts"

export type Place = { map: string; point: Point; zoom: number; pin?: string }
export const action = "gurps-atlas-place"
export function placeLink(vault: string, title: string, spot: Place) {
  const params = {
    vault,
    map: spot.map,
    x: String(spot.point.x),
    y: String(spot.point.y),
    zoom: String(spot.zoom),
    pin: spot.pin ?? ""
  }
  const query = Object.entries(params)
    .filter(([, v]) => v)
    .map(([k, v]) => k + "=" + encodeURIComponent(v).replace(/\(/g, "%28").replace(/\)/g, "%29"))
    .join("&")
  return "[" + title.replace(/[[\]\\\r\n]/g, " ").trim() + "](obsidian://" + action + "?" + query + ")"
}
export function parsePlace(params: Record<string, unknown>): Place {
  const { map, x, y, zoom, pin } = params
  const number = (v: unknown) => (typeof v === "string" && v.trim() ? Number(v) : NaN)
  const point = { x: number(x), y: number(y) },
    factor = number(zoom)
  if (
    typeof map !== "string" ||
    !map ||
    !(point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1 && factor >= 0.3 && factor <= 25000)
  )
    throw Error(tr("Некорректная ссылка на карту"))
  return { map, point, zoom: factor, pin: typeof pin === "string" ? pin : undefined }
}
