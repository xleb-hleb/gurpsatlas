import { locale, tr } from "./i18n.ts"
import { Notice } from "obsidian"
import type GurpsAtlas from "./main"
import { action, parsePlace, placeLink, type Place } from "./places"
import { asNumber, Dialog, type Choice } from "./ui"

export function placeDialog(p: GurpsAtlas, spot: Place, caption: string) {
  const d = new Dialog(p.app, tr("Ссылка на место"))
  const title = d.input(tr("Подпись"), caption)
  const zoom = d.input(tr("Приближение"), String(+spot.zoom.toFixed(2)))
  const files = p.app.vault
    .getMarkdownFiles()
    .filter((f) => !p.sheetId(f) && !p.app.metadataCache.getFileCache(f)?.frontmatter?.["gurps-library"])
  const items: Choice[] = files
    .map((f) => [f.path, f.path.slice(0, -3)] as Choice)
    .sort((a, b) => a[1].localeCompare(b[1], locale()))
  const note = d.pick(tr("Добавить в конец заметки"), [["", tr("Только скопировать ссылку")], ...items])
  const link = () => {
    if (!title.value.trim()) throw Error(tr("Укажите подпись"))
    return placeLink(p.app.vault.getName(), title.value, { ...spot, zoom: asNumber(zoom, 0.3, 25000, false) })
  }
  d.help(
    tr("Ссылка откроет этот этаж и выделит выбранную точку. Её можно вставить как обычную ссылку Markdown.")
  )
  d.submit(tr("Готово"), async () => {
    const value = link()
    if (!note.value) {
      try {
        await navigator.clipboard.writeText(value)
        new Notice(tr("Ссылка скопирована"))
      } catch {
        const copy = new Dialog(p.app, tr("Скопируйте ссылку вручную"))
        const text = copy.form.createEl("textarea")
        text.value = value
        text.readOnly = true
        copy.submit(tr("Закрыть"), () => {})
        text.select()
      }
      return
    }
    const file = p.app.vault.getFileByPath(note.value)
    if (!file) throw Error(tr("Заметка не найдена"))
    await p.app.vault.process(file, (text) => {
      if (text.includes(value)) throw Error(tr("Эта ссылка уже есть в заметке"))
      return text + "\n\n" + value + "\n"
    })
    new Notice(tr("Ссылка добавлена · ") + file.basename)
  })
}

export function registerPlaces(p: GurpsAtlas) {
  async function navigate(params: Record<string, unknown>) {
    try {
      if (params.vault && params.vault !== p.app.vault.getName())
        throw Error(tr("Ссылка относится к другому хранилищу"))
      const place = parsePlace(params)
      if (!p.data.maps.some((m) => m.id === place.map)) throw Error(tr("Этот этаж или карта удалены"))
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
  p.localizedCommand({
    id: "place-link",
    name: "Вставить ссылку на метку карты",
    editorCallback: (editor) => {
      const spots = p.data.maps.flatMap((map) => map.pins.map((pin) => ({ map, pin })))
      if (!spots.length)
        return void new Notice(
          tr("Для произвольной точки используйте правую кнопку на карте → «Ссылка на это место»")
        )
      const d = new Dialog(p.app, tr("Место на карте"))
      const pick = d.pick(
        tr("Карта и метка"),
        spots.map(({ map, pin }, i) => [String(i), map.name + " / " + pin.name]),
        "0"
      )
      const zoom = d.input(tr("Приближение"), "4")
      d.submit(tr("Вставить"), () => {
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
