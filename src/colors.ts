import { tr } from "./i18n.ts"
import { button, type Dialog } from "./ui"

const palette = ["#e56565", "#ea904b", "#d8ac3f", "#7eaf55", "#2fb39b", "#5098e5", "#9877dc", "#da74a5"]
export function tint(element: HTMLElement, value?: string) {
  if (!value || !/^#[0-9a-f]{6}$/i.test(value)) return
  element.addClass("ga-tinted")
  element.style.setProperty("--folder-ink", value)
}

export function colorPicker(dialog: Dialog, current = "") {
  const box = dialog.form.createDiv({ cls: "ga-palette" })
  box.createSpan({ text: tr("Цвет папки") })
  const swatches = box.createDiv()
  const clear = button(swatches, tr("Без цвета"), "ban", () => apply(""), true)
  const chips = palette.map((color, i) => {
    const chip = button(
      swatches,
      [
        tr("Красный"),
        tr("Оранжевый"),
        tr("Золотой"),
        tr("Зелёный"),
        tr("Бирюзовый"),
        tr("Синий"),
        tr("Фиолетовый"),
        tr("Розовый")
      ][i],
      "",
      () => apply(color),
      true
    )
    chip.style.setProperty("--swatch", color)
    chip.addClass("ga-swatch")
    return chip
  })
  const custom = swatches.createEl("input", {
    type: "color",
    attr: { title: tr("Свой цвет"), "aria-label": tr("Свой цвет") }
  })
  custom.value = current || palette[4]
  custom.oninput = () => apply(custom.value)
  custom.onchange = custom.oninput
  function apply(value: string) {
    current = value
    clear.setAttribute("aria-pressed", String(!value))
    chips.forEach((c, i) => c.setAttribute("aria-pressed", String(palette[i] === value)))
    if (value) custom.value = value
    box.style.setProperty("--swatch", value || "transparent")
  }
  apply(current)
  return () => current
}
