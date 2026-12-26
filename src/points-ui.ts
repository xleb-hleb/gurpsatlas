import type { Sheet } from "./sheet"
import { budget } from "./points"
import { tr } from "./i18n"

// Keep the disclosure open while editing, even when the totals update on each keystroke.
export function pointPanel(parent: HTMLElement) {
  const panel = parent.createEl("details", { cls: "ga-budget" })
  const summary = panel.createEl("summary", { attr: { title: tr("Расход очков") } })
  const totals = summary.createSpan({ cls: "ga-budget-totals" })
  const details = panel.createDiv({ cls: "ga-budget-info" })
  return (sheet: Sheet) => {
    totals.empty()
    details.empty()
    let result
    try {
      result = budget(sheet)
    } catch {
      totals.setText("—")
      return
    }
    const { spent, left, valid, limit, missing, costs, ranged } = result
    const total = (label: string, value: number | undefined, estimate = false) => {
      const cell = totals.createSpan()
      cell.createEl("small", { text: label })
      cell.createEl("strong", {
        text: value === undefined || !Number.isFinite(value) ? "—" : (estimate ? "≈ " : "") + value
      })
      return cell
    }
    total(tr("Максимум очков"), valid ? limit : undefined)
    total(tr("Потрачено"), spent, !!missing.length)
    total(tr("Остаток"), left, !!missing.length).toggleClass("ga-over-budget", left !== undefined && left < 0)
    if (missing.length)
      totals.createEl("small", {
        cls: "ga-budget-warning",
        text: tr("Не учтены записи без цены") + " · " + missing.length
      })
    if (ranged)
      totals.createEl("small", {
        cls: "ga-budget-warning",
        text: tr("Для шаблона взяты нижние границы диапазонов.")
      })
    if (!valid) totals.createEl("small", { cls: "ga-budget-warning", text: tr("Укажите целое число очков") })
    const parts = details.createDiv({ cls: "ga-budget-parts" })
    for (const { name, points } of costs)
      parts.createSpan({ text: name + " " + (points > 0 ? "+" : "") + points })
    if (missing.length) details.createDiv({ cls: "ga-budget-warning", text: missing.join(", ") })
    details.createDiv({
      text: tr("Цены характеристик считаются до бонусов. Отключение черты или навыка не возвращает очки.")
    })
    details.createDiv({
      text: tr(
        "Повышение уклонения стоит 15 очков за уровень, врождённая DR — 5. Броню задавайте модификатором снаряжения."
      )
    })
  }
}
