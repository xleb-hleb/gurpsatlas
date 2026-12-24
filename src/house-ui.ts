import { Notice } from "obsidian"
import type GurpsAtlas from "./main"
import { floorList, houseOf } from "./buildings"
import { button, asNumber, Dialog, imageType, imageChoices, confirmAction, type Choice } from "./ui"
import type { House, Scene, Point, Actor } from "./model"

export function imageField(p: GurpsAtlas, d: Dialog, label: string, original = "") {
  const image = d.pick(label, [["", "Без изображения"], ...imageChoices(p.app)], original)
  if (original && !image.value) image.createEl("option", { value: original, text: original }).selected = true
  const upload = d.form.createEl("input", {
    type: "file",
    attr: { accept: ".png,.svg,.jpg,.jpeg,.webp,.gif,.bmp,.avif", "aria-label": label }
  })
  upload.onchange = () => {
    if (upload.files?.length) image.value = ""
  }
  image.onchange = () => {
    upload.value = ""
  }
  return async () => {
    const file = upload.files?.[0]
    if (!file) return image.value
    if (!imageType.test(file.name)) throw Error("Выберите изображение карты")
    const vault = p.app.vault
    if (!vault.getAbstractFileByPath("Карты")) await vault.createFolder("Карты")
    let path = "Карты/" + file.name
    if (vault.getAbstractFileByPath(path)) path = "Карты/" + crypto.randomUUID().slice(0, 8) + "-" + file.name
    await vault.createBinary(path, await file.arrayBuffer())
    return path
  }
}

export function floorSource(p: GurpsAtlas, d: Dialog, map: Scene, label = "Создать новый план") {
  const available = p.data.maps.filter((m) => m !== map && !houseOf(p.data, m) && !m.houses?.length)
  if (!available.length) return
  const choices: Choice[] = available.map((m) => [m.id, m.name])
  const pick = d.pick("Взять готовую карту", [["", label], ...choices])
  const offset = d.form.children.length
  return {
    selected: () => available.find((m) => m.id === pick.value),
    bindFields() {
      const fields = Array.from(d.form.children).slice(offset)
      pick.onchange = () => fields.forEach((field) => field.toggleClass("ga-hidden-floor", !!pick.value))
    }
  }
}

export function editHouse(p: GurpsAtlas, map: Scene, point: Point, existing?: House) {
  const d = new Dialog(p.app, existing ? "Настроить здание" : "Новое здание")
  d.modalEl.addClass("ga-house-dialog")
  const name = d.input("Название", existing?.name, "Ратуша")
  const width = d.input("Ширина здания, м", String(existing?.widthM ?? 12))
  const zoom = d.input("Вход при приближении ×", String(existing?.zoom ?? 3))
  const outside = imageField(p, d, "Вид снаружи · необязательно", existing?.outside)
  const floors = existing ? floorList(p.data, existing) : []
  const first = floors.length
    ? d.pick(
        "Этаж при входе",
        floors.map((f) => [f.id, f.name]),
        existing?.entry ?? floors[0].id
      )
    : null
  const source = !floors.length ? floorSource(p, d, map, "Создать новый план или добавить позже") : null
  const interior = !floors.length ? imageField(p, d, "План первого этажа · необязательно") : null
  const floorName = interior ? d.input("Название этажа", "Этаж 1") : null
  source?.bindFields()
  d.help(
    "Без внешней картинки появится значок дома. Приближайте карту над зданием для входа. Укажите 0, чтобы входить только по клику. Дополнительные этажи доступны внутри."
  )
  if (existing)
    button(d.form, "Убрать здание", "trash-2", () => {
      confirmAction(p.app, "Убрать здание? Планы его этажей останутся отдельными картами.", () => {
        map.houses = map.houses?.filter((h) => h !== existing)
        for (const m of floors) m.building = crypto.randomUUID()
        d.close()
        p.refresh()
      })
    })
  d.submit(existing ? "Сохранить" : "Добавить здание", async () => {
    if (!name.value.trim()) throw Error("Укажите название дома")
    const widthM = asNumber(width, 0.1, 1e7, false),
      threshold = asNumber(zoom, 0, 25000, false)
    if (threshold > 0 && threshold < 1) throw Error("Для автоматического входа выберите масштаб от 1")
    const linked = source?.selected()
    const image = linked ? "" : await interior?.()
    const house: House = existing ?? {
      id: crypto.randomUUID(),
      point,
      name: "",
      outside: "",
      zoom: 0,
      widthM
    }
    Object.assign(house, { name: name.value.trim(), widthM, zoom: threshold, outside: await outside() })
    if (!existing) (map.houses ??= []).push(house)
    if (linked) {
      linked.building = house.id
      house.entry = linked.id
    } else if (image) {
      const id = crypto.randomUUID()
      p.data.maps.push({
        id,
        name: floorName?.value.trim() || "Этаж 1",
        building: house.id,
        image,
        widthKm: widthM / 1000,
        actors: [],
        pins: []
      })
      house.entry = id
    } else if (first) house.entry = first.value
    p.refresh()
  })
}

export function transfer(
  p: GurpsAtlas,
  source: Scene,
  target: Scene,
  actors: Actor[],
  at: Point,
  go: () => void
) {
  if (!actors.length) return void new Notice("Выделите жетоны")
  const d = new Dialog(p.app, "Перейти · " + target.name)
  d.help(actors.map((a) => a.name).join(", "))
  d.help(
    "Жетоны перейдут на другую карту со своими HP, FP и состояниями. Их прежние маршруты будут сняты. Перемотка времени не отменяет переход между картами."
  )
  d.submit("Перевести и открыть", () => {
    if (actors.some((a) => !source.actors.includes(a))) throw Error("Состав группы изменился")
    const cols = Math.ceil(Math.sqrt(actors.length))
    const dx = Math.min(1 / (target.widthKm * 1000), 0.7 / cols),
      dy = Math.min(dx * (target.aspect ?? 1), 0.7 / cols)
    const rows = Math.ceil(actors.length / cols)
    const x = Math.max(0, Math.min(1 - dx * (cols - 1), at.x - ((cols - 1) * dx) / 2))
    const y = Math.max(0, Math.min(1 - dy * (rows - 1), at.y - ((rows - 1) * dy) / 2))
    source.actors = source.actors.filter((a) => !actors.includes(a))
    actors.forEach((a, i) => {
      a.origin = { x: x + (i % cols) * dx, y: y + Math.floor(i / cols) * dy }
      a.legs = []
      target.actors.push(a)
    })
    go()
  })
}
