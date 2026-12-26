import { tr } from "./i18n.ts"
import { calendarDate } from "./model.ts"

export function isoMinute(epoch: string, minute: number) {
  const day = Math.floor(minute / 1440)
  const minutes = Math.floor(minute - day * 1440)
  const two = (n: number) => String(n).padStart(2, "0")
  return calendarDate(epoch, day) + "T" + two(Math.floor(minutes / 60)) + ":" + two(minutes % 60)
}

export function asMinute(epoch: string, value: string) {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[T ]([01]\d|2[0-3]):([0-5]\d)(?::00)?)?$/.exec(value)
  if (!m) throw Error(tr("Проверьте дату и время"))
  return (
    (Date.parse(calendarDate(m[1], 0)) - Date.parse(epoch)) / 60000 +
    Number(m[2] || 0) * 60 +
    Number(m[3] || 0)
  )
}

export function interval(epoch: string, start: string, end: string) {
  const a = asMinute(epoch, start),
    b = end ? asMinute(epoch, end) : a
  if (b < a) throw Error(tr("Окончание раньше начала"))
  return { start: a, end: b }
}

export function segment(start: number, end: number, left: number, span: number) {
  if (end < left || start >= left + span || (end === left && end !== start)) return
  const x = Math.max(0, start - left)
  return { offset: (x / span) * 100, width: ((Math.min(end - left, span) - x) / span) * 100 }
}
