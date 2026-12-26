import { tr } from "./i18n.ts"
import { record, listOf, strings, effect, isEntry } from "./validation.ts"
import { syncFolders, type Organization } from "./folders.ts"
import {
  modifiers,
  requirementLabel,
  requirementMet,
  resolveLevels,
  traitLevel,
  traitName,
  inactive,
  type Effect,
  type Entry
} from "./rules.ts"
export type { Entry } from "./rules.ts"

export const attributes = [
  "ST",
  "DX",
  "IQ",
  "HT",
  "WILL",
  "PER",
  "HP",
  "FP",
  "Скорость",
  "Ход",
  "Уклонение",
  "DR"
]
export const groups = ["Навыки", "Заклинания", "Техники", "Атаки"] as const
export const profileKeys = [
  "Игрок",
  "Кампания",
  "Раса",
  "Возраст",
  "Пол",
  "Рост",
  "Вес",
  "ТУ",
  "Очки",
  "Описание"
]
export type Group = (typeof groups)[number]
export type TraitPrice = { base: number; perLevel: number; roundDown?: boolean }
export type Sheet = {
  traitPrices?: (TraitPrice | null)[]
  adjustment?: number
  organization?: Organization
  name: string
  profile: Record<string, string>
  stats: Record<string, string>
  hp: string
  fp: string
  lists: Record<Group, Entry[]>
  traits: string[]
  effects: Effect[]
  gear: string[]
  notes: string
}
export type Instance = {
  stats: Record<string, number>
  hp: number
  fp: number
  rolls: Entry[]
  status: string
  initiative: number
  warnings: string[]
  notes: string
}

export function blank(name = ""): Sheet {
  return {
    name,
    profile: {},
    stats: { ST: "10", DX: "10", IQ: "10", HT: "10", DR: "0" },
    hp: "",
    fp: "",
    lists: { Навыки: [], Заклинания: [], Техники: [], Атаки: [] },
    traits: [],
    effects: [],
    gear: [],
    notes: ""
  }
}

export function parseEntry(line: string): Entry | null {
  const match = line.trim().match(/^(.+?)\s*=\s*([^|]+?)(?:\s*\|\s*(.+))?$/)
  if (!match) return null
  return { name: match[1].trim(), value: match[2].trim(), damage: match[3]?.trim() ?? "" }
}

export function damageDice(s: string) {
  const match = s.replace(/\s/g, "").match(/^(\d{0,3})[dд]6?([+-]\d+)?$/i)
  if (!match || +(match[1] || 1) < 1 || +(match[1] || 1) > 100)
    throw Error(tr("Урон указывается в виде 2d6+1"))
  return { count: Number(match[1] || 1), modifier: Number(match[2] || 0) }
}

export function bounds(text: string) {
  const m = text.trim().match(/^(-?\d+)\s*(?:[-–—]\s*(-?\d+))?$/)
  if (!m || +m[1] > +(m[2] ?? m[1]) || Math.abs(+m[1]) > 1e6 || Math.abs(+(m[2] ?? m[1])) > 1e6)
    throw Error(tr("Укажите число или диапазон по возрастанию, например 8–12"))
  return { min: +m[1], max: +(m[2] ?? m[1]) }
}

export function attributeValues(sheet: Sheet, random: () => number, bonuses = new Map<string, number>()) {
  const stats: Record<string, number> = {}
  function value(input: string, field: string) {
    const s = input.replace(/\s/g, "").replace(",", ".")
    const relative = s.match(/^(ST|DX|IQ|HT|WILL|PER|HP|FP)([+-]\d+)?$/i)
    if (relative && relative[1].toUpperCase() in stats)
      return stats[relative[1].toUpperCase()] + +(relative[2] || 0)
    if (field === "Скорость" && /^\d{1,5}\.\d+$/.test(s)) return +s
    try {
      const { min, max } = bounds(s)
      return min === max ? min : min + Math.floor(random() * (max - min + 1))
    } catch (e) {
      throw Error(field + " — " + (e as Error).message)
    }
  }
  function take(key: string, fallback: number) {
    const raw = sheet.stats[key]
    const offset = (key === "Скорость" || key === "Ход") && /^[+-]\d+(?:[.,]\d+)?$/.test(raw)
    const base = offset ? fallback + Number(raw.replace(",", ".")) : raw ? value(raw, key) : fallback
    stats[key] = base + (bonuses.get(key) ?? 0)
  }
  for (const k of ["ST", "DX", "IQ", "HT"]) take(k, 10)
  take("WILL", stats.IQ)
  take("PER", stats.IQ)
  take("HP", stats.ST)
  take("FP", stats.HT)
  take("Скорость", (stats.DX + stats.HT) / 4)
  take("Ход", Math.floor(stats.Скорость))
  take("Уклонение", Math.floor(stats.Скорость) + 3)
  take("DR", 0)
  return { stats, value }
}
export function instantiate(sheet: Sheet, random = Math.random): Instance {
  const bonuses = modifiers(sheet.traits, sheet.gear, sheet.effects)
  const { stats, value } = attributeValues(sheet, random, bonuses)
  if (stats.HP < 1 || stats.FP < 0) throw Error(tr("Минимум HP — 1, FP — 0"))
  const entries = groups.flatMap((group) => sheet.lists[group])
  for (const row of entries) if (row.damage) damageDice(row.damage)
  const rolls = resolveLevels(entries, stats, bonuses, value)
  const levels = new Map(Object.entries(stats))
  for (const trait of sheet.traits)
    if (!trait.startsWith(inactive)) levels.set(traitName(trait), traitLevel(trait))
  for (const row of rolls) if (!row.name.startsWith(inactive)) levels.set(row.name, +row.value)
  const warnings: string[] = []
  for (const row of entries) {
    if (row.name.startsWith(inactive)) continue
    if (row.requires && !requirementMet(row.requires, levels))
      warnings.push(row.name + tr(" — требуется ") + requirementLabel(row.requires))
    const ref = row.value.match(/^@(.+?)([+-]\d+)?$/)
    if (ref && !levels.has(ref[1])) warnings.push(row.name + tr(" — отключён навык ") + ref[1])
  }
  const current = (v: string, key: string) => {
    if (!v) return stats[key]
    if (!/^-?\d+$/.test(v) || +v > stats[key]) throw Error(tr("Проверьте текущее значение ") + key)
    return +v
  }
  return {
    stats,
    hp: current(sheet.hp, "HP"),
    fp: current(sheet.fp, "FP"),
    rolls,
    warnings,
    status: "",
    initiative: stats.Скорость,
    notes: ""
  }
}

const health =
  /^HP \*\*(.*?)\/(.*?)\*\* · FP \*\*(.*?)\/(.*?)\*\* · Скорость \*\*(.*?)\*\* · Ход \*\*(.*?)\*\*\s*$/
const profile = /^- (.+?) — (.*)$/
const known = ["Характеристики", ...groups, "Черты", "Снаряжение", "Дневник персонажа"]

type Formula = { raw: string; display: string }
type Rules = {
  prices?: { name: string; price: TraitPrice | null }[]
  adjustment?: number
  organization?: Organization
  stats: Record<string, Formula>
  rows: Partial<Record<Group, (Formula & Entry)[]>>
  effects: Effect[]
}
function formula(v: unknown): v is Formula {
  return record(v) && typeof v.raw === "string" && typeof v.display === "string"
}

export function isPrice(v: unknown): v is TraitPrice {
  return (
    record(v) &&
    Number.isFinite(v.base) &&
    Number.isFinite(v.perLevel) &&
    (v.roundDown === undefined || typeof v.roundDown === "boolean")
  )
}
function validRules(v: unknown): v is Rules {
  if (
    !record(v) ||
    (v.adjustment !== undefined && !Number.isSafeInteger(v.adjustment)) ||
    (v.prices !== undefined &&
      (!Array.isArray(v.prices) ||
        !v.prices.every(
          (item: unknown) =>
            record(item) && typeof item.name === "string" && (item.price === null || isPrice(item.price))
        ))) ||
    !record(v.stats) ||
    !Object.values(v.stats).every(formula) ||
    !record(v.rows) ||
    !listOf(v.effects, effect)
  )
    return false
  for (const rows of Object.values(v.rows)) {
    if (!Array.isArray(rows) || !rows.every((row: unknown) => formula(row) && isEntry(row))) return false
  }
  if (v.organization === undefined) return true
  if (!record(v.organization)) return false
  for (const [section, tree] of Object.entries(v.organization)) {
    if (
      ![...groups, "Черты", "Снаряжение", "Модификаторы"].includes(section) ||
      !record(tree) ||
      !Array.isArray(tree.slots)
    )
      return false
    // Older notes can have sparse folder assignments, serialized as null.
    tree.slots = tree.slots.map((slot: unknown) => (slot === null ? "" : slot))
    if (
      !strings(tree.slots) ||
      (tree.labels !== undefined && !strings(tree.labels)) ||
      !Array.isArray(tree.folders) ||
      !tree.folders.every(
        (folder: unknown) =>
          record(folder) &&
          typeof folder.id === "string" &&
          typeof folder.name === "string" &&
          typeof folder.parent === "string" &&
          (folder.color === undefined || typeof folder.color === "string")
      )
    )
      return false
  }
  return true
}

const metaPrefix = "%%gurps-rules "

export function sheetBlock(body: string) {
  const longest = Math.max(3, ...Array.from(body.matchAll(/^`+/gm), (match) => match[0].length))
  const fence = "`".repeat(longest + 1)
  const newline = body.includes("\r\n") ? "\r\n" : "\n"
  return [fence + "gurps-sheet", body.trimEnd(), fence].join(newline)
}

export function sheetRegion(text: string) {
  const start = /^(`{4,})gurps-sheet[ \t]*\r?\n/m.exec(text)
  if (!start) return
  const offset = start.index + start[0].length
  const end = new RegExp("^" + start[1] + "[ \\t]*(?=\\r?$)", "m").exec(text.slice(offset))
  if (!end) throw Error(tr("Блок листа персонажа не закрыт"))
  return {
    before: text.slice(0, start.index),
    body: text.slice(offset, offset + end.index),
    after: text.slice(offset + end.index + end[0].length)
  }
}

// Record only lines owned by the sheet. Other Markdown, including unrecognised
// code blocks and free text inside a section, survives editor saves.
export function readSheet(text: string, fallback: string) {
  const region = sheetRegion(text)
  if (!region) return readFields(text, fallback)
  const parsed = readFields(region.body, fallback)
  return {
    sheet: parsed.sheet,
    write: (next: Sheet) => region.before + sheetBlock(parsed.write(next)) + region.after
  }
}

function readFields(text: string, fallback: string) {
  const sheet = blank(fallback)
  const lines = text.split(/\r?\n/)
  const slots = new Map<number, string>()
  const headings = new Map<string, number>()
  let rules: Rules | undefined
  const otherStats: string[] = []
  let section = ""
  let fence = ""
  let checks = false
  let frontmatter = lines[0]?.trim() === "---"
  let named = false
  lines.forEach((line, i) => {
    if (frontmatter) {
      if (i && line.trim() === "---") frontmatter = false
      return
    }
    if (fence) {
      if (line.trim() === fence) {
        fence = ""
        if (checks) slots.set(i, section)
        checks = false
      } else if (checks) {
        const row = parseEntry(line)
        if (!row) return
        if (section === "Характеристики") {
          if (!attributes.includes(row.name)) otherStats.push(line)
          else sheet.stats[row.name] = row.value
        } else sheet.lists[section as Group].push(row)
        slots.set(i, section)
      }
      return
    }
    if (line.startsWith(metaPrefix) && line.endsWith("%%")) {
      const metadata: unknown = JSON.parse(line.slice(metaPrefix.length, -2))
      if (!validRules(metadata)) throw Error(tr("Проверьте данные правил в блоке gurps-rules"))
      rules = metadata
      slots.set(i, "metadata")
      return
    }
    const block = line.match(/^(`{3,}|~{3,})(.*)$/)
    if (block) {
      fence = block[1]
      checks =
        block[2].trim() === "gurps" && (section === "Характеристики" || groups.includes(section as Group))
      if (checks) slots.set(i, section)
      return
    }
    if (/^# /.test(line) && !named) {
      sheet.name = line.slice(2).trim()
      slots.set(i, "title")
      named = true
      return
    }
    if (/^#{1,6} /.test(line)) {
      section = line.startsWith("## ") ? line.slice(3).trim() : "other"
      if (known.includes(section)) headings.set(section, i)
      return
    }
    const info = line.match(profile)
    if (!section && info && profileKeys.includes(info[1])) {
      sheet.profile[info[1]] = info[2]
      slots.set(i, "profile")
    }
    const hp = line.match(health)
    if (section === "Характеристики" && hp) {
      const [, currentHP, maxHP, currentFP, maxFP, speed, move] = hp
      sheet.hp = currentHP === "авто" ? "" : currentHP
      sheet.fp = currentFP === "авто" ? "" : currentFP
      Object.assign(sheet.stats, { HP: maxHP, FP: maxFP, Скорость: speed, Ход: move })
      for (const key of ["HP", "FP", "Скорость", "Ход"])
        if (sheet.stats[key] === "авто") sheet.stats[key] = ""
      slots.set(i, section)
      if (lines[i + 1] === "" && lines[i + 2] === "```gurps") slots.set(i + 1, section)
    }
    if ((section === "Черты" || section === "Снаряжение") && line.startsWith("- ")) {
      const items = section === "Черты" ? sheet.traits : sheet.gear
      items.push(line.slice(2))
      slots.set(i, section)
    }
    if (section === "Дневник персонажа" && line.startsWith("> ")) {
      sheet.notes += (sheet.notes ? "\n" : "") + line.slice(2)
      slots.set(i, section)
    }
  })
  if ((fence && checks) || frontmatter) throw Error(tr("Сначала закройте блок кода или свойства в заметке"))
  if (rules) {
    sheet.effects = rules.effects
    if (rules.adjustment !== undefined) sheet.adjustment = rules.adjustment
    if (rules.prices) {
      const byName = new Map<string, (TraitPrice | null)[]>()
      for (const { name, price } of rules.prices) {
        const prices = byName.get(name) ?? []
        prices.push(price)
        byName.set(name, prices)
      }
      sheet.traitPrices = sheet.traits.map((t) => byName.get(traitName(t))?.shift() ?? null)
    }
    if (rules.organization) {
      sheet.organization = rules.organization
      syncFolders(sheet, false)
    }
    for (const [key, formula] of Object.entries(rules.stats)) {
      if (key === "hp" || key === "fp") {
        if (sheet[key] === formula.display) sheet[key] = formula.raw
      } else if (sheet.stats[key] === formula.display) sheet.stats[key] = formula.raw
    }
    for (const group of groups) {
      const saved = rules.rows[group] ?? []
      for (const entry of sheet.lists[group]) {
        const index = saved.findIndex((s) => s.name === entry.name && s.display === entry.value)
        if (index < 0) continue
        const row = saved.splice(index, 1)[0]
        Object.assign(entry, {
          value: row.raw,
          cost: row.cost,
          costFactors: row.costFactors,
          defaults: row.defaults,
          technique: row.technique,
          requires: row.requires
        })
      }
    }
  }
  return {
    sheet,
    write: (next: Sheet) => {
      const blocks = format(next, otherStats)
      const result: string[] = []
      const written = new Set<string>()
      const add = (key: string) => {
        if (written.has(key)) return
        written.add(key)
        if (blocks[key]) result.push(blocks[key])
      }
      for (const [i, line] of lines.entries()) {
        if (i === headings.get("Характеристики")) {
          if (!named) add("title")
          if (!written.has("profile")) add("profile")
        }
        const key = slots.get(i)
        if (key) add(key)
        else result.push(line)
        for (const [heading, index] of headings) {
          if (index === i && ![...slots.values()].includes(heading)) add(heading)
        }
      }
      if (!named) add("title")
      add("profile")
      for (const key of known) {
        if (!written.has(key) && blocks[key]) {
          result.push("", "## " + key, "")
          add(key)
        }
      }
      if (!written.has("metadata") && result.at(-1) !== "") result.push("")
      add("metadata")
      return (
        result
          .join("\n")
          .trimEnd()
          .replace(/\n/g, text.includes("\r\n") ? "\r\n" : "\n") + "\n"
      )
    }
  }
}

function format(original: Sheet, otherStats: string[] = []) {
  const sheet = structuredClone(original)
  const low = instantiate(sheet, () => 0)
  const high = instantiate(sheet, () => 1 - Number.EPSILON)
  const display = (lo: number, hi: number) => (lo === hi ? String(lo) : lo + "–" + hi)
  syncFolders(sheet, true)
  const rules: Rules = { organization: sheet.organization, effects: sheet.effects, stats: {}, rows: {} }
  if (sheet.adjustment) rules.adjustment = sheet.adjustment
  if (sheet.traitPrices?.some(Boolean))
    rules.prices = sheet.traits.map((t, i) => ({ name: traitName(t), price: sheet.traitPrices?.[i] ?? null }))
  for (const key of attributes) {
    const raw = sheet.stats[key] ?? ""
    const shown = display(low.stats[key], high.stats[key])
    sheet.stats[key] = shown
    if (shown !== raw) rules.stats[key] = { raw, display: shown }
  }
  for (const key of ["hp", "fp"] as const) {
    if (!sheet[key] && low[key] === high[key]) {
      sheet[key] = String(low[key])
      rules.stats[key] = { raw: "", display: sheet[key] }
    }
  }
  let index = 0
  for (const group of groups) {
    for (const row of sheet.lists[group]) {
      const shown = display(+low.rolls[index].value, +high.rolls[index].value)
      if (shown !== row.value || row.requires || row.defaults || row.cost !== undefined || row.costFactors)
        (rules.rows[group] ??= []).push({ ...row, raw: row.value, display: shown })
      row.value = shown
      index++
    }
  }
  const out: Record<string, string> = {}
  out.metadata = metaPrefix + JSON.stringify(rules).replace(/%/g, "\\u0025").replace(/</g, "\\u003c") + "%%"
  out.title = "# " + sheet.name
  out.profile = profileKeys
    .filter((k) => sheet.profile[k])
    .map((k) => "- " + k + " — " + sheet.profile[k])
    .join("\n")
  const stats = sheet.stats
  const auto = (v: string) => v || "авто"
  const fence = (lines: string[]) => ["```gurps", ...lines, "```"].join("\n")
  out.Характеристики =
    "HP **" +
    auto(sheet.hp) +
    "/" +
    auto(stats.HP) +
    "** · FP **" +
    auto(sheet.fp) +
    "/" +
    auto(stats.FP) +
    "** · Скорость **" +
    auto(stats.Скорость) +
    "** · Ход **" +
    auto(stats.Ход) +
    "**\n\n" +
    fence([
      ...attributes
        .filter((k) => !["HP", "FP", "Скорость", "Ход"].includes(k) && stats[k])
        .map((k) => k + " = " + stats[k]),
      ...otherStats
    ])
  for (const group of groups) {
    if (sheet.lists[group].length)
      out[group] = fence(
        sheet.lists[group].map((r) => r.name + " = " + r.value + (r.damage ? " | " + r.damage : ""))
      )
  }
  out.Черты = sheet.traits.map((t) => "- " + t).join("\n")
  out.Снаряжение = sheet.gear.map((t) => "- " + t).join("\n")
  out["Дневник персонажа"] = sheet.notes
    ? sheet.notes
        .split("\n")
        .map((line) => "> " + line)
        .join("\n")
    : ""
  return out
}

export function newBody(sheet: Sheet) {
  const blocks = format(sheet)
  return [
    blocks.profile,
    ...known.filter((k) => blocks[k]).map((k) => "## " + k + "\n\n" + blocks[k]),
    blocks.metadata
  ]
    .filter(Boolean)
    .join("\n\n")
}
