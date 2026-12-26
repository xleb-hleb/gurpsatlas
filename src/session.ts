import { tr, term } from "./i18n.ts"
import { isoMinute } from "./calendar.ts"

export type SessionRow = {
  title: string
  kind: string
  start: number
  end: number
  status: string
  track: string
  map: string
  detail?: string
  links: string[]
  path?: string
  body?: string
}

export function inWindow(r: SessionRow, from: number, to: number) {
  return r.start < to + 1 && r.end >= from && r.status !== "Отменено"
}
export function excerpt(body: string) {
  const source = body.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "")
  const paragraph: string[] = []
  let fence = ""
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim()
    if (fence) {
      if (line === fence) fence = ""
      continue
    }
    const code = line.match(/^(`{3,}|~{3,})/)
    if (code) {
      fence = code[1]
      continue
    }
    if (/^#+\s+(вопросы|открытые вопросы|этапы|что выяснить|open questions|questions|steps)\s*$/i.test(line))
      break
    if (!line || /^#|^[-*+]\s+|^\[.*\]\(obsidian:\/\//.test(line)) {
      if (paragraph.length) break
      continue
    }
    if (!line.endsWith("?")) paragraph.push(line)
  }
  return paragraph.join(" ")
}
export function questions(text: string) {
  const lines = text.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "").split(/\r?\n/)
  const items: string[] = []
  let fence = "",
    block = false
  for (const line of lines) {
    const delimiter = line.trim().match(/^(`{3,}|~{3,})/)
    if (fence) {
      if (line.trim() === fence) fence = ""
      continue
    }
    if (delimiter) {
      fence = delimiter[1]
      continue
    }
    if (/^#+ /.test(line)) {
      block = /^#+\s+(открытые вопросы|вопросы|что выяснить|open questions|questions|steps)\s*$/i.test(line)
      continue
    }
    if (/^\s*[-*+]\s+\[[^ ]\]/.test(line)) continue
    const task = line.match(/^\s*[-*+]\s+\[ \]\s*(.*)/)
    const clean = (task?.[1] ?? line.replace(/^\s*[-*+]\s+/, "")).trim()
    if (clean && (task || block || clean.endsWith("?"))) items.push(clean)
  }
  return items
}

export function report(epoch: string, from: number, to: number, records: SessionRow[], extra: string) {
  const date = (n: number) => isoMinute(epoch, n).replace("T", " ")
  const lines = [tr("_Игровое время · ") + date(from) + " — " + date(to) + "_"]
  const rows = records.filter((r) => inWindow(r, from, to)).sort((a, b) => a.start - b.start)
  const journal: string[] = [],
    quests: string[] = [],
    planned: string[] = []
  const open = new Set<string>()
  for (const r of rows) {
    const source = r.path
      ? "[[" + r.path.replace(/\.md$/, "") + "|" + r.title.replace(/[[\]|]/g, " ") + "]]"
      : r.title
    const location = [r.track, r.map].filter(Boolean).join(" / ")
    const line = "- " + date(r.start) + " · " + source + (location ? " · " + location : "")
    const links = r.links.filter((l) => !r.detail?.includes(l))
    const detail = [r.detail?.trim() || excerpt(r.body ?? ""), links.join(" · ")]
      .filter(Boolean)
      .map((s) => "\n  " + s.replace(/\n/g, "\n  "))
      .join("")
    if (r.kind === "Задание") quests.push(line + " · " + term(r.status) + detail)
    else if (r.kind === "Вопрос") {
      if (r.status !== "Готово") open.add(source)
    } else if (r.status === "В планах") planned.push(line + detail)
    else journal.push(line + detail)
    if (r.kind !== "Вопрос" && r.status !== "В планах") {
      for (const text of questions(r.body ?? r.detail ?? "")) open.add(text + " — " + source)
    }
  }
  for (const v of extra.split(/\r?\n/)) if (v.trim()) open.add(v.trim())
  function section(title: string, items: string[]) {
    lines.push("", "## " + title, "", ...(items.length ? items : [tr("_Нет записей_")]))
  }
  section(tr("Хроника"), journal)
  section(tr("Задания"), quests)
  section(
    tr("Открытые вопросы"),
    [...open].map((v) => "- [ ] " + v)
  )
  if (planned.length) section(tr("Планы без отметки о выполнении"), planned)
  return lines.join("\n") + "\n"
}
