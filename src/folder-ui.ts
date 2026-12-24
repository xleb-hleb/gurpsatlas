import { colorPicker, tint } from "./colors"
import type { App } from "obsidian"
import { button, Dialog, confirmAction, type Choice } from "./ui"
import { layout, pathTo, putFolder, removeFolder, type Folder, type Section, type Layout } from "./folders"
import type { Sheet } from "./sheet"

type Commit = (update: (tree: Layout) => void) => void

export function folderControls(
  app: App,
  s: Sheet,
  key: Section,
  head: HTMLElement,
  commit: Commit,
  query = ""
) {
  const tree = s.organization?.[key] ?? { folders: [], slots: [] }
  const choices = (exclude = ""): Choice[] => [
    ["", "Без папки"],
    ...tree.folders.flatMap((f) => {
      const path = pathTo(tree, f.id, exclude)
      return path ? [[f.id, path.join(" / ")] as Choice] : []
    })
  ]
  function edit(parent = "", folder?: Folder) {
    const d = new Dialog(app, folder ? "Изменить папку" : "Новая папка · " + key)
    const name = d.input("Название", folder?.name)
    const dest = d.pick("Расположение", choices(folder?.id), parent)
    const color = colorPicker(d, folder?.color)
    if (folder)
      button(d.form, "Удалить папку", "trash-2", () =>
        confirmAction(app, "Содержимое «" + folder.name + "» переместится на уровень выше.", () => {
          commit((t) => removeFolder(t, folder.id))
          d.close()
        })
      )
    d.submit(folder ? "Сохранить" : "Создать", () => {
      const id = putFolder(structuredClone(tree), name.value, dest.value, folder?.id)
      commit((t) => {
        putFolder(t, name.value, dest.value, id)
        t.folders.find((f) => f.id === id)!.color = color() || undefined
      })
    })
  }
  button(head, "Новая папка", "folder-plus", () => edit(), head.hasClass("ga-section-head"))
  function move(row: HTMLElement, i: number) {
    if (!tree.folders.length) return
    const b = button(
      row,
      "Переместить в папку",
      "folder-input",
      () => {
        const d = new Dialog(app, "Переместить · " + key)
        const dest = d.pick("Папка", choices(), tree.slots[i] || "")
        d.submit("Переместить", () =>
          commit((t) => {
            t.slots[i] = dest.value
          })
        )
      },
      true
    )
    b.addClass("ga-file-move")
    row.addClass("ga-movable")
    row.draggable = !row.closest(".ga-editor")
    row.ondragstart = (e) => {
      if (e.dataTransfer) e.dataTransfer.setData("text/x-gurps-row", nonce + ":" + i)
    }
  }
  const nonce = crypto.randomUUID()
  const target = (el: HTMLElement, id: string) => {
    el.ondragover = (e) => {
      if (e.dataTransfer?.types.includes("text/x-gurps-row")) {
        e.preventDefault()
        el.addClass("ga-over")
      }
    }
    el.ondragleave = () => el.removeClass("ga-over")
    el.ondrop = (e) => {
      el.removeClass("ga-over")
      const [from, index] = (e.dataTransfer?.getData("text/x-gurps-row") ?? "").split(":")
      if (from !== nonce) return
      e.preventDefault()
      commit((t) => {
        t.slots[+index] = id
      })
    }
  }
  target(head, "")
  function draw(
    parent: HTMLElement,
    count: number,
    row: (container: HTMLElement, i: number, showAll: boolean) => void
  ) {
    const bins = new Map<string, number[]>()
    const ids = new Set(tree.folders.map((f) => f.id))
    for (let i = 0; i < count; i++) {
      const id = ids.has(tree.slots[i]) ? tree.slots[i] : ""
      if (!bins.has(id)) bins.set(id, [])
      bins.get(id)!.push(i)
    }
    function branch(box: HTMLElement, id: string, showAll: boolean) {
      let total = 0
      for (const f of tree.folders.filter((v) => v.parent === id)) {
        const wrap = box.createDiv({ cls: "ga-folder" })
        const title = wrap.createDiv({ cls: "ga-folder-title" })
        tint(title, f.color)
        target(title, f.id)
        const closed = f.closed && !query
        const fold = button(title, f.name, closed ? "chevron-right" : "chevron-down", () =>
          commit((t) => {
            const item = t.folders.find((v) => v.id === f.id)!
            item.closed = !item.closed
          })
        )
        fold.setAttribute("aria-expanded", String(!closed))
        const inner = wrap.createDiv({ cls: "ga-branch" })
        const match = showAll || f.name.toLowerCase().includes(query)
        const size = branch(inner, f.id, match)
        if (query && !match && !size) {
          wrap.remove()
          continue
        }
        total += size
        inner.hidden = !!closed
        title.createSpan({ text: String(size) })
        button(title, "Вложенная папка", "folder-plus", () => edit(f.id), true)
        button(title, "Название, цвет и расположение", "ellipsis", () => edit(f.parent, f), true)
      }
      for (const i of bins.get(id) ?? []) {
        const before = box.childElementCount
        row(box, i, showAll)
        if (before < box.childElementCount) {
          const el = box.lastElementChild as HTMLElement
          move(el.querySelector<HTMLElement>(".ga-entry") ?? el, i)
          total++
        }
      }
      return total
    }
    branch(parent, "", false)
  }
  return draw
}

export function editorTree(app: App, sheet: Sheet, key: Section, parent: HTMLElement, redraw: () => void) {
  const bar = parent.createDiv({ cls: "ga-folder-bar" })
  parent.prepend(bar)
  return () => {
    bar.empty()
    return folderControls(app, sheet, key, bar, (apply) => {
      apply(layout(sheet, key))
      redraw()
    })
  }
}
