import { tr } from "./i18n.ts"
import { App, Modal, Notice, setIcon } from "obsidian"

export function asyncAction(action: () => Promise<void>) {
  return () => {
    void action().catch(
      (error: unknown) => new Notice(error instanceof Error ? error.message : String(error))
    )
  }
}

export function button(
  parent: HTMLElement,
  title: string,
  icon: string,
  action: () => void,
  compact = false
) {
  const b = parent.createEl("button", { type: "button", attr: { "aria-label": title, title } })
  if (icon) setIcon(b.createSpan({ cls: "ga-symbol" }), icon)
  if (!compact) b.createSpan({ text: title })
  // Obsidian may ignore CreateEl options.type for <button>. A form defaults it to submit.
  b.type = "button"
  b.onclick = (event) => {
    event.preventDefault()
    action()
  }
  return b
}

export type Choice = [value: string, label: string]

export const imageType = /\.(svg|png|jpe?g|webp|gif|bmp|avif)$/i
export function imageChoices(app: App): Choice[] {
  return app.vault
    .getFiles()
    .filter((f) => imageType.test(f.path))
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((f) => [f.path, f.path])
}

export function select(parent: HTMLElement, options: Choice[], value: string) {
  const control = parent.createEl("select")
  for (const [value, text] of options) control.createEl("option", { value, text })
  control.value = value
  return control
}

export function asNumber(input: HTMLInputElement, min = -10000, max = 10000, integer = true) {
  const n = Number(input.value.trim().replace(",", "."))
  if (!input.value.trim() || !Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) {
    input.focus()
    throw Error(tr("Введите ") + (integer ? tr("целое ") : "") + tr("число от ") + min + tr(" до ") + max)
  }
  return n
}

export class Dialog extends Modal {
  form: HTMLFormElement
  constructor(app: App, title: string) {
    super(app)
    this.setTitle(title)
    this.form = this.contentEl.createEl("form", { cls: "ga-form" })
  }
  private label(name: string) {
    const row = this.form.createEl("label")
    row.createSpan({ text: name })
    return row
  }
  input(name: string, value = "", hint = "") {
    return this.label(name).createEl("input", { type: "text", value, placeholder: hint })
  }
  pick(name: string, options: Choice[], value = "") {
    const label = this.label(name)
    label.addClass("ga-select-label")
    return select(label, options, value)
  }
  help(text: string) {
    return this.form.createDiv({ cls: "ga-hint", text })
  }
  submit(title: string, action: () => void | Promise<void>, danger = false) {
    const footer = this.form.createDiv({ cls: "ga-actions" })
    button(footer, tr("Отмена"), "", () => this.close())
    const submit = footer.createEl("button", {
      text: title,
      type: "submit",
      cls: danger ? "mod-warning" : "mod-cta"
    })
    submit.type = "submit"
    this.form.onsubmit = async (e) => {
      e.preventDefault()
      if (submit.disabled || (e.submitter && e.submitter !== submit)) return
      submit.disabled = true
      try {
        await action()
        this.close()
      } catch (e) {
        new Notice(e instanceof Error ? e.message : String(e))
        submit.disabled = false
      }
    }
    this.open()
  }
}

export function confirmAction(app: App, message: string, action: () => void) {
  const dialog = new Dialog(app, tr("Подтверждение"))
  dialog.help(message)
  dialog.submit(tr("Удалить"), action, true)
}
