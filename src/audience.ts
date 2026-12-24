import { ItemView, type WorkspaceLeaf } from "obsidian"
import type GurpsAtlas from "./main"
import { position, darkness, type Scene } from "./model"
import { frame, project, visible, tokenDiameter, type Camera } from "./geometry"
import { canvasContext, fog, grid } from "./overlay"

export const AUDIENCE = "gurps-audience"
export function registerAudience(p: GurpsAtlas) {
  p.registerView(AUDIENCE, (leaf) => new Audience(leaf, p))
}
export function audience(p: GurpsAtlas) {
  return p.app.workspace.getLeavesOfType(AUDIENCE)
}
export async function showAudience(p: GurpsAtlas) {
  const ws = p.app.workspace
  let leaf = audience(p)[0]
  if (!leaf) {
    leaf = ws.openPopoutLeaf()
    await leaf.setViewState({ type: AUDIENCE, active: true })
  }
  await ws.revealLeaf(leaf)
}
export function syncAudience(p: GurpsAtlas, map?: Scene, camera?: Camera) {
  for (const leaf of audience(p)) {
    if (leaf.view instanceof Audience) leaf.view.draw(map, camera)
  }
}

class Audience extends ItemView {
  private canvas!: HTMLCanvasElement
  private mask!: HTMLCanvasElement
  private image?: HTMLImageElement
  private key = ""
  private camera: Camera = { x: 0.5, y: 0.5, zoom: 1 }
  private observer?: ResizeObserver
  constructor(
    leaf: WorkspaceLeaf,
    private p: GurpsAtlas
  ) {
    super(leaf)
  }
  getDisplayText() {
    return "Карта для игроков"
  }
  getViewType() {
    return AUDIENCE
  }
  getIcon() {
    return "monitor"
  }
  async onOpen() {
    const root = this.contentEl
    root.empty()
    root.addClass("ga-audience")
    this.canvas = root.createEl("canvas")
    this.mask = root.ownerDocument.createElement("canvas")
    this.observer = new ResizeObserver(() => this.draw())
    this.observer.observe(root)
    this.draw()
  }
  async onClose() {
    this.observer?.disconnect()
    if (this.image) this.image.onload = null
  }
  draw(scene?: Scene, camera?: Camera) {
    if (!this.canvas) return
    const p = this.p,
      root = this.contentEl,
      w = root.clientWidth,
      h = root.clientHeight
    const ctx = canvasContext(this.canvas, w, h)
    if (!w || !h) return
    const map = p.data.maps.find((m) => m.id === p.data.current)
    if (!map) return
    const key = map.id + "|" + map.image
    if (this.key !== key) {
      this.key = key
      this.camera = { x: 0.5, y: 0.5, zoom: 1 }
      const file = p.app.vault.getFileByPath(map.image)
      const img = (this.image = root.ownerDocument.createElement("img"))
      img.onload = () => {
        if (this.image === img) this.draw()
      }
      if (file) img.src = p.app.vault.getResourcePath(file)
    }
    if (scene === map && camera) this.camera = camera
    const img = this.image
    const patches = map.sight?.mask ?? []
    if (!img?.naturalWidth || !patches.length) return
    const f = frame(w, h, img.naturalWidth / img.naturalHeight, this.camera)
    const mask = canvasContext(this.mask, w, h)
    fog(mask, f, patches, 1)
    ctx.drawImage(img, f.left, f.top, f.width, f.height)
    ctx.fillStyle = "rgba(4,9,25," + darkness(p.data.minute) + ")"
    ctx.fillRect(f.left, f.top, f.width, f.height)
    if (map.sight?.grid) grid(ctx, f, map)
    ctx.drawImage(this.mask, 0, 0, w, h)
    ctx.font = "600 13px Segoe UI, sans-serif"
    ctx.textAlign = "center"
    const label = (title: string, x: number, y: number) => {
      const width = ctx.measureText(title).width + 16
      ctx.fillStyle = "#10191fef"
      ctx.fillRect(x - width / 2, y - 14, width, 21)
      ctx.fillStyle = "white"
      ctx.fillText(title, x, y)
    }
    for (const pin of map.pins) {
      if (!pin.public || !visible(pin.point, patches)) continue
      const { x, y } = project(f, pin.point)
      label(pin.name, x, y)
    }
    for (const actor of map.actors) {
      const at = position(actor, p.data.minute)
      if (actor.secret || !visible(at, patches)) continue
      const { x, y } = project(f, at)
      const radius = tokenDiameter(f.width / (map.widthKm * 1000)) / 2
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, 2 * Math.PI)
      ctx.fillStyle = "#14232d"
      ctx.fill()
      ctx.strokeStyle = { player: "#38cdbc", npc: "#efb353", enemy: "#fa6d68" }[actor.kind]
      ctx.lineWidth = 3
      ctx.stroke()
      ctx.fillStyle = "white"
      ctx.fillText(actor.name.slice(0, 1), x, y + 5)
      label(actor.name, x, y + radius + 18)
    }
  }
}
