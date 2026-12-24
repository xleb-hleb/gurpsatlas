import { Notice } from "obsidian"
import type GurpsAtlas from "./main"
import { action, parsePlace, placeLink, type Place } from "./places"
import { asNumber, Dialog, type Choice } from "./ui"

export function placeDialog(p: GurpsAtlas, spot: Place, caption: string) {
  const d = new Dialog(p.app, "Ссылка на место")
  const title = d.input("Подпись", caption)
  const zoom = d.input("Приближение", String(+spot.zoom.toFixed(2)))
  const files = p.app.vault
    .getMarkdownFiles()
    .filter((f) => !p.sheetId(f) && !p.app.metadataCache.getFileCache(f)?.frontmatter?.["gurps-library"])
  const items: Choice[] = files
    .map((f) => [f.path, f.path.slice(0, -3)] as Choice)
    .sort((a, b) => a[1].localeCompare(b[1], "ru"))
  const note = d.pick("Добавить в конец заметки", [["", "Только скопировать ссылку"], ...items])
  const link = () => {
    if (!title.value.trim()) throw Error("Укажите подпись")
    return placeLink(p.app.vault.getName(), title.value, { ...spot, zoom: asNumber(zoom, 0.3, 25000, false) })
  }
  d.help("Ссылка откроет этот этаж и выделит выбранную точку. Её можно вставить как обычную ссылку Markdown.")
  d.submit("Готово", async () => {
    const value = link()
    if (!note.value) {
      await navigator.clipboard.writeText(value)
      new Notice("Ссылка скопирована")
      return
    }
    const file = p.app.vault.getFileByPath(note.value)
    if (!file) throw Error("Заметка не найдена")
    await p.app.vault.process(file, (text) => {
      if (text.includes(value)) throw Error("Эта ссылка уже есть в заметке")
      return text + "\n\n" + value + "\n"
    })
    new Notice("Ссылка добавлена · " + file.basename)
  })
}

export function registerPlaces(p: GurpsAtlas) {
  async function navigate(params: Record<string, unknown>) {
    try {
      if (params.vault && params.vault !== p.app.vault.getName())
        throw Error("Ссылка относится к другому хранилищу")
      const place = parsePlace(params)
      if (!p.data.maps.some((m) => m.id === place.map)) throw Error("Этот этаж или карта удалены")
      const view = await p.show()
      view?.jumpToPlace(place)
    } catch (e) {
      new Notice(e instanceof Error ? e.message : String(e))
    }
  }
  p.registerObsidianProtocolHandler(action, (params) => void navigate(params))
  p.registerMarkdownPostProcessor((el) => {
    for (const a of el.querySelectorAll<HTMLAnchorElement>('a[href^="obsidian://' + action + '?"]')) {
      a.addClass("ga-place-link")
      a.onclick = (e) => {
        e.preventDefault()
        e.stopPropagation()
        void navigate(Object.fromEntries(new URL(a.href).searchParams))
      }
    }
  })
  p.addCommand({
    id: "place-link",
    name: "Вставить ссылку на метку карты",
    editorCallback: (editor) => {
      const spots = p.data.maps.flatMap((map) => map.pins.map((pin) => ({ map, pin })))
      if (!spots.length)
        return void new Notice(
          "Для произвольной точки используйте правую кнопку на карте → «Ссылка на это место»"
        )
      const d = new Dialog(p.app, "Место на карте")
      const pick = d.pick(
        "Карта и метка",
        spots.map(({ map, pin }, i) => [String(i), map.name + " / " + pin.name]),
        "0"
      )
      const zoom = d.input("Приближение", "4")
      d.submit("Вставить", () => {
        const { map, pin } = spots[+pick.value]
        editor.replaceSelection(
          placeLink(p.app.vault.getName(), pin.name, {
            map: map.id,
            pin: pin.id,
            point: pin.point,
            zoom: asNumber(zoom, 0.3, 25000, false)
          })
        )
      })
    }
  })
}
