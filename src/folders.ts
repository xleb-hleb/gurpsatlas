import { uid } from "./uid.ts"
import { tr } from "./i18n.ts"
import type { Sheet, Group } from "./sheet.ts"

export type Section = Group | "Черты" | "Снаряжение" | "Модификаторы"
export type Folder = { color?: string; id: string; name: string; parent: string; closed?: boolean }
export type Layout = { folders: Folder[]; slots: string[]; labels?: string[] }
export type Organization = Partial<Record<Section, Layout>>

export function layout(s: Sheet, key: Section): Layout {
  return ((s.organization ??= {})[key] ??= { folders: [], slots: [] })
}

function labels(s: Sheet, key: Section) {
  if (key === "Черты") return [...s.traits]
  if (key === "Снаряжение") return [...s.gear]
  if (key === "Модификаторы") return s.effects.map((e) => e.source + " → " + e.target)
  return s.lists[key].map((e) => e.name)
}

// Match manually reordered Markdown rows by name and occurrence, including duplicates.
export function syncFolders(s: Sheet, save: boolean) {
  for (const key of Object.keys(s.organization ?? {}) as Section[]) {
    const tree = layout(s, key)
    const names = labels(s, key)
    if (save) {
      tree.labels = names
      tree.slots = names.map((_, i) => tree.slots[i] ?? "")
      continue
    }
    if (tree.labels) {
      const ids = new Map<string, string[]>()
      tree.labels.forEach((name, i) => {
        if (!ids.has(name)) ids.set(name, [])
        ids.get(name)!.push(tree.slots[i] || "")
      })
      tree.slots = names.map((name) => ids.get(name)?.shift() || "")
      delete tree.labels
    }
    for (const f of tree.folders) if (!pathTo(tree, f.parent, f.id)) f.parent = ""
  }
}

export function pathTo(tree: Layout, id: string, exclude = ""): string[] | undefined {
  const seen = new Set([exclude]),
    parts: string[] = []
  while (id) {
    const f = tree.folders.find((f) => f.id === id)
    if (!f || seen.has(id)) return
    seen.add(id)
    parts.unshift(f.name)
    id = f.parent
  }
  return parts
}
export function putFolder(tree: Layout, name: string, parent = "", id = uid()) {
  name = name.trim()
  if (!name || !pathTo(tree, parent, id)) throw Error(tr("Проверьте имя и расположение папки"))
  if (tree.folders.some((f) => f.id !== id && f.name === name && f.parent === parent))
    throw Error(tr("Такая папка уже есть"))
  const prev = tree.folders.find((f) => f.id === id)
  if (prev) Object.assign(prev, { name, parent })
  else tree.folders.push({ id, name, parent })
  return id
}

export function removeFolder(tree: Layout, id: string) {
  const f = tree.folders.find((f) => f.id === id)
  if (!f) return
  tree.slots = tree.slots.map((v) => (v === id ? f.parent : v))
  tree.folders = tree.folders.filter((v) => v !== f)
  for (const child of tree.folders) if (child.parent === id) child.parent = f.parent
}

export function fileUnder(s: Sheet, key: Section, index: number, parts: string[]) {
  if (!parts.length) return
  const tree = layout(s, key)
  let parent = ""
  for (const name of parts) {
    if (!name.trim()) continue
    parent =
      tree.folders.find((f) => f.parent === parent && f.name === name)?.id ?? putFolder(tree, name, parent)
  }
  tree.slots[index] = parent
}

export function dropIndex(s: Sheet, key: Section, i: number) {
  if (key === "Черты") s.traitPrices?.splice(i, 1)
  s.organization?.[key]?.slots.splice(i, 1)
}
