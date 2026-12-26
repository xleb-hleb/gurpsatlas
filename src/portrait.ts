import type { App } from "obsidian"
import { button, imageChoices, imageType, select } from "./ui"
import { tr } from "./i18n"

export function portraitPicker(app: App, parent: HTMLElement, previous = "", empty = tr("Без портрета")) {
  const root = parent.createDiv({ cls: "ga-portrait-picker" })
  const preview = root.createEl("img", { attr: { alt: tr("Портрет") } })
  const controls = root.createDiv()
  const label = controls.createEl("label", { text: tr("Портрет") })
  const picker = select(label, [["", empty], ...imageChoices(app)], previous)
  if (previous && !picker.value)
    picker.createEl("option", { value: previous, text: previous }).selected = true
  const upload = controls.createEl("input", {
    type: "file",
    attr: { accept: ".png,.jpg,.jpeg,.webp,.gif,.svg,.bmp,.avif", "aria-label": tr("Загрузить портрет") }
  })
  upload.hidden = true
  const row = controls.createDiv({ cls: "ga-tabs" })
  button(row, tr("Загрузить портрет"), "upload", () => upload.click())
  const clear = button(
    row,
    tr("Убрать выбранный файл"),
    "x",
    () => {
      upload.value = ""
      show()
    },
    true
  )
  const hint = controls.createDiv({ cls: "ga-hint" })
  let ready = Promise.resolve(true)
  function show() {
    const file = upload.files?.[0]
    const existing = picker.value && app.vault.getFileByPath(picker.value)
    const url = file ? URL.createObjectURL(file) : existing ? app.vault.getResourcePath(existing) : ""
    clear.hidden = !file
    hint.setText(file ? file.name + " · " + tr("Файл будет скопирован в хранилище при сохранении.") : "")
    preview.hidden = !url
    if (!url) {
      preview.removeAttribute("src")
      return
    }
    preview.src = url
    if (file) {
      ready = preview
        .decode()
        .then(
          () => imageType.test(file.name),
          () => false
        )
        .then((ok) => {
          if (!ok && upload.files?.[0] === file)
            hint.setText(tr("Не удалось открыть изображение. Выберите другой файл."))
          return ok
        })
        .finally(() => URL.revokeObjectURL(url))
    }
  }
  picker.onchange = () => {
    upload.value = ""
    show()
  }
  upload.onchange = show
  show()
  // Do not write anything on selection. Old attachments may be shared by other notes.
  return async <T>(sourcePath: string, save: (path: string) => Promise<T>) => {
    const file = upload.files?.[0]
    if (!file) return save(picker.value)
    if (!(await ready) || upload.files?.[0] !== file)
      throw Error(tr("Не удалось открыть изображение. Выберите другой файл."))
    const clean = file.name.replace(/[\\/:*?"<>|#^[\]\p{Cc}]/gu, "-").replace(/^[. ]+/, "")
    const path = await app.fileManager.getAvailablePathForAttachment(
      clean.includes(".") ? clean : "portrait." + file.name.split(".").at(-1),
      sourcePath || undefined
    )
    const image = await app.vault.createBinary(path, await file.arrayBuffer())
    try {
      return await save(image.path)
    } catch (error) {
      await app.fileManager.trashFile(image)
      throw error
    }
  }
}
