import { groups, type Entry, type Group, type Sheet } from "./sheet.ts"
import { fileUnder, pathTo } from "./folders.ts"
import { activeName, traitName, training, type Effect } from "./rules.ts"

export type Category = Group | "Черты" | "Снаряжение"
export type RecordItem = {
  category: Category
  item: Entry | string
  folders: string[]
  effects?: Effect[]
  info?: string
}
export const categories: Category[] = [...groups, "Черты", "Снаряжение"]
export const titleOf = (r: RecordItem) => (typeof r.item === "string" ? r.item : r.item.name)

export function snapshot(s: Sheet) {
  const rows: RecordItem[] = []
  for (const category of categories) {
    const list = category === "Черты" ? s.traits : category === "Снаряжение" ? s.gear : s.lists[category]
    const tree = s.organization?.[category]
    list.forEach((item, i) => {
      const folders = (tree && pathTo(tree, tree.slots[i])) || []
      const effects =
        typeof item === "string" ? s.effects.filter((e) => e.source === traitName(item)) : undefined
      rows.push({ category, item, folders, effects })
    })
  }
  return rows
}

export function addRecord(s: Sheet, r: RecordItem) {
  const { category, item, folders } = r
  if (category === "Черты" || category === "Снаряжение") {
    if (typeof item !== "string") throw Error("Некорректная запись")
    const list = category === "Черты" ? s.traits : s.gear
    if (list.some((x) => traitName(x) === traitName(item))) throw Error("Уже есть в листе")
    fileUnder(s, category, list.length, folders)
    list.push(item)
    if (r.effects) s.effects.push(...structuredClone(r.effects))
  } else {
    if (typeof item === "string") throw Error("Некорректная запись")
    const list = s.lists[category]
    if (list.some((x) => activeName(x.name) === activeName(item.name))) throw Error("Уже есть в листе")
    fileUnder(s, category, list.length, folders)
    list.push(structuredClone(item))
  }
}

type GcsDefault = {
  type: string
  name?: { qualifier?: string }
  specialization?: { qualifier?: string }
  modifier?: number
}
type GcsRow = {
  name?: string
  description?: string
  specialization?: string
  difficulty?: string
  points?: number
  quantity?: number
  levels?: number
  children?: GcsRow[]
  reference?: string
  local_notes?: string
  tags?: string[]
  defaults?: GcsDefault[]
  default?: GcsDefault
}
const clean = (s: unknown) =>
  String(s ?? "")
    .replace(/[\r\n=`|]/g, " ")
    .trim()

export function gcs(source: string) {
  const data = JSON.parse(source.replace(/^\uFEFF/, ""))
  const rows: RecordItem[] = []
  let skipped = 0
  function walk(group: Category, items: GcsRow[], path: string[]) {
    if (!Array.isArray(items)) return
    for (const entry of items) {
      const base = clean(entry.name || entry.description)
      if (entry.children?.length) {
        walk(group, entry.children, base ? [...path, base] : path)
        continue
      }
      if (!base) {
        skipped++
        continue
      }
      const name = base + (entry.specialization ? " (" + clean(entry.specialization) + ")" : "")
      const folders = path.length ? path : entry.tags?.length ? [clean(entry.tags[0])] : []
      const info = [
        entry.reference,
        String(entry.local_notes || "")
          .replace(/<script[\s\S]*?<\/script>/gi, "")
          .trim()
      ]
        .filter(Boolean)
        .join(" · ")
      let category = group
      let item: Entry | string
      if (group === "Черты") item = name + (entry.levels ? " · ур. " + entry.levels : "")
      else if (group === "Снаряжение") item = name + ((entry.quantity ?? 0) > 1 ? " × " + entry.quantity : "")
      else {
        const difficulty = clean(entry.difficulty).toUpperCase()
        const technique = group === "Навыки" && !!entry.default && ["A", "H"].includes(difficulty)
        if (technique) category = "Техники"
        const diff = technique ? "DX/" + difficulty : difficulty
        const value = diff + "@" + Math.max(diff.endsWith("/W") ? 3 : 1, Number(entry.points) || 0)
        if (!training(value)) {
          skipped++
          continue
        }
        const defaults = (technique ? [entry.default!] : (entry.defaults ?? [])).flatMap((d) => {
          const type = clean(d.type).toUpperCase()
          const name =
            type === "SKILL"
              ? clean(d.name?.qualifier) +
                (d.specialization?.qualifier ? " (" + clean(d.specialization.qualifier) + ")" : "")
              : ["ST", "DX", "IQ", "HT", "WILL", "PER"].includes(type)
                ? type
                : ""
          return name ? [{ name, modifier: Number(d.modifier) || 0 }] : []
        })
        if (technique && !defaults.length) {
          skipped++
          continue
        }
        item = { name, value, damage: "", defaults, technique }
      }
      rows.push({ category, item, folders, info })
    }
  }
  for (const [type, category] of [
    ["skill", "Навыки"],
    ["spell", "Заклинания"],
    ["trait", "Черты"],
    ["equipment", "Снаряжение"]
  ] as const) {
    if (data.file_type === type + "_list") walk(category, data.rows, [])
    else walk(category, data[type === "equipment" ? "equipment" : type + "s"], [])
  }
  if (!rows.length) throw Error("Нет поддерживаемых записей GCS. Проверьте формат файла.")
  return { rows, skipped }
}

export function catalogText(rows: RecordItem[]) {
  if (!rows.length) throw Error("В подборке нет записей")
  const json = JSON.stringify(rows).replace(/`/g, "\\u0060").replace(/</g, "\\u003c")
  return "---\ngurps-library: true\ntags: [gurps/library]\n---\n\n```gurps-catalog\n" + json + "\n```\n"
}

export function parseCatalog(text: string): RecordItem[] {
  const match = /^```gurps-catalog\s*\n([\s\S]*?)\n```/m.exec(text)
  const rows = JSON.parse(match?.[1] ?? text)
  if (
    !Array.isArray(rows) ||
    !rows.every(
      (r) => categories.includes(r.category) && Array.isArray(r.folders) && typeof titleOf(r) === "string"
    )
  )
    throw Error("Неверный формат подборки")
  return rows
}
