import { tr } from "./i18n.ts"
import { record, listOf, strings, effect, isEntry } from "./validation.ts"
import { groups, isPrice, type TraitPrice, type Entry, type Group, type Sheet } from "./sheet.ts"
import { fileUnder, pathTo } from "./folders.ts"
import { activeName, traitName, training, type Effect } from "./rules.ts"

export type Category = Group | "Черты" | "Снаряжение"
export type RecordItem = {
  category: Category
  price?: TraitPrice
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
      rows.push({
        category,
        item,
        folders,
        effects,
        price: category === "Черты" ? (s.traitPrices?.[i] ?? undefined) : undefined
      })
    })
  }
  return rows
}

export function addRecord(s: Sheet, r: RecordItem) {
  const { category, item, folders } = r
  if (category === "Черты" || category === "Снаряжение") {
    if (typeof item !== "string") throw Error(tr("Некорректная запись"))
    const list = category === "Черты" ? s.traits : s.gear
    if (list.some((x) => traitName(x) === traitName(item))) throw Error(tr("Уже есть в листе"))
    fileUnder(s, category, list.length, folders)
    if (category === "Черты" && r.price) (s.traitPrices ??= [])[list.length] = { ...r.price }
    list.push(item)
    if (r.effects) s.effects.push(...structuredClone(r.effects))
  } else {
    if (typeof item === "string") throw Error(tr("Некорректная запись"))
    const list = s.lists[category]
    if (list.some((x) => activeName(x.name) === activeName(item.name))) throw Error(tr("Уже есть в листе"))
    fileUnder(s, category, list.length, folders)
    list.push(structuredClone(item))
  }
}

const clean = (s: unknown) =>
  (typeof s === "string" || typeof s === "number" ? String(s) : "").replace(/[\r\n=`|]/g, " ").trim()

export function gcs(source: string) {
  const data: unknown = JSON.parse(source.replace(/^\uFEFF/, ""))
  if (!record(data)) throw Error(tr("Ожидался файл GCS в формате JSON"))
  const rows: RecordItem[] = []
  let skipped = 0
  function walk(group: Category, items: unknown, path: string[]) {
    if (!Array.isArray(items)) return
    for (const entry of items) {
      if (!record(entry)) {
        skipped++
        continue
      }
      const base = clean(entry.name || entry.description)
      if (Array.isArray(entry.children) && entry.children.length) {
        walk(group, entry.children, base ? [...path, base] : path)
        continue
      }
      if (!base) {
        skipped++
        continue
      }
      const name = base + (entry.specialization ? " (" + clean(entry.specialization) + ")" : "")
      const folders = path.length
        ? path
        : Array.isArray(entry.tags) && entry.tags.length
          ? [clean(entry.tags[0])]
          : []
      const info = [
        clean(entry.reference),
        (typeof entry.local_notes === "string" ? entry.local_notes : "")
          .replace(/<script[\s\S]*?<\/script>/gi, "")
          .trim()
      ]
        .filter(Boolean)
        .join(" · ")
      let category = group
      let item: Entry | string
      if (group === "Черты") item = name + (entry.levels ? " · ур. " + clean(entry.levels) : "")
      else if (group === "Снаряжение")
        item = name + (Number(entry.quantity) > 1 ? " × " + clean(entry.quantity) : "")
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
        const baseDefaults: unknown[] = technique
          ? [entry.default]
          : Array.isArray(entry.defaults)
            ? entry.defaults
            : []
        const defaults = baseDefaults.flatMap((d) => {
          if (!record(d)) return []
          const spec = record(d.specialization) ? clean(d.specialization.qualifier) : ""
          const type = clean(d.type).toUpperCase()
          const name =
            type === "SKILL"
              ? (record(d.name) ? clean(d.name.qualifier) : clean(d.name)) + (spec ? " (" + spec + ")" : "")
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
      let price: TraitPrice | undefined
      if (category === "Черты") {
        if (record(entry.calc) && Number.isFinite(entry.calc.points)) {
          price = { base: Number(entry.calc.points), perLevel: 0 }
        } else if (
          (entry.base_points !== undefined || entry.points_per_level !== undefined) &&
          (!Array.isArray(entry.modifiers) || !entry.modifiers.some((m) => record(m) && !m.disabled))
        ) {
          const raw = { base: Number(entry.base_points ?? 0), perLevel: Number(entry.points_per_level ?? 0) }
          if (isPrice(raw)) price = raw
        }
      }
      rows.push({ category, item, folders, info, price })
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
  if (!rows.length) throw Error(tr("Нет поддерживаемых записей GCS. Проверьте формат файла."))
  return { rows, skipped }
}

export function catalogText(rows: RecordItem[]) {
  if (!rows.length) throw Error(tr("В подборке нет записей"))
  const json = JSON.stringify(rows).replace(/`/g, "\\u0060").replace(/</g, "\\u003c")
  return "---\ngurps-library: true\ntags: [gurps/library]\n---\n\n```gurps-catalog\n" + json + "\n```\n"
}

export function parseCatalog(text: string): RecordItem[] {
  const match = /^```gurps-catalog\s*\n([\s\S]*?)\n```/m.exec(text)
  const rows: unknown = JSON.parse(match?.[1] ?? text)
  if (!listOf(rows, isRecordItem)) throw Error(tr("Неверный формат подборки"))
  return rows
}

function isRecordItem(v: unknown): v is RecordItem {
  if (
    !record(v) ||
    !categories.some((category) => v.category === category) ||
    !strings(v.folders) ||
    (v.price !== undefined && !isPrice(v.price)) ||
    (v.info !== undefined && typeof v.info !== "string") ||
    (v.effects !== undefined && !listOf(v.effects, effect))
  )
    return false
  return v.category === "Черты" || v.category === "Снаряжение" ? typeof v.item === "string" : isEntry(v.item)
}
