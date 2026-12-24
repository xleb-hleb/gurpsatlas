import type { Campaign, Scene, House, Point } from "./model.ts"

export function houseOf(data: Campaign, scene: Scene) {
  for (const parent of data.maps) {
    const house = parent.houses?.find((h) => h.id === scene.building)
    if (house) return { house, parent }
  }
}
export function floorList(data: Campaign, house: House) {
  return data.maps.filter((m) => m.building === house.id)
}
export function entrance(data: Campaign, house: House) {
  const floors = floorList(data, house)
  return floors.find((f) => f.id === house.entry) ?? floors[0]
}
export function sceneLabel(data: Campaign, scene: Scene) {
  const owner = houseOf(data, scene)
  return owner ? owner.house.name + " · " + scene.name : scene.name
}

export function approach(
  data: Campaign,
  scene: Scene,
  anchor: Point,
  aspect: number,
  pixelWidth: number,
  zoom: number
) {
  let nearest = Infinity
  let found: Scene | undefined
  for (const h of scene.houses ?? []) {
    if (!h.zoom || zoom < h.zoom) continue
    const dx = h.point.x - anchor.x,
      dy = (h.point.y - anchor.y) / aspect
    const distance = Math.hypot(dx, dy) * pixelWidth
    const reach = Math.max(24, (h.widthM * pixelWidth) / (scene.widthKm * 2000))
    const floor = entrance(data, h)
    if (distance <= reach && distance < nearest && floor) {
      found = floor
      nearest = distance
    }
  }
  return found
}
