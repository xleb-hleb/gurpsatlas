import { tr } from "./i18n.ts"
import { fileUnder, pathTo } from "./folders.ts"
import { blank, instantiate, newBody, sheetBlock, type Sheet, type TraitPrice } from "./sheet.ts"
import { activeName, traitName, training, type Requirement } from "./rules.ts"
export { skillLevel } from "./rules.ts"

const hosts = ["mentor.gurps.ru", "gurps.gmentor.ru", "gmentor.ru", "www.gmentor.ru"]

export function mentorUrl(input: string) {
  let link: URL
  try {
    link = new URL(input)
  } catch {
    throw Error(tr("Вставьте полную ссылку GMentor"))
  }
  const short = link.pathname.match(/^\/(v?)([a-f0-9]{32})\/?$/i)
  const viewer = short?.[1] ? short[2] : link.searchParams.get("v")
  const id = viewer ?? short?.[2] ?? link.searchParams.get("c")
  if (
    !hosts.includes(link.hostname) ||
    !/^https?:$/.test(link.protocol) ||
    (!short && link.pathname !== "/editor.phtml") ||
    !id ||
    !/^[a-f0-9]{32}$/i.test(id)
  )
    throw Error(tr("Вставьте ссылку на лист GMentor вида /v… или editor.phtml?v=…"))
  const key = viewer ? [...viewer].reverse().join("") : id
  return {
    data: "https://" + link.hostname + "/chars/" + key,
    view: "https://" + link.hostname + "/v" + [...key].reverse().join("")
  }
}

function field(node: Element, key: string) {
  return (
    node
      .querySelector(":scope > " + key)
      ?.textContent?.trim()
      .replace(/\s+/g, " ") ?? ""
  )
}

function number(node: Element, key: string) {
  return Number(field(node, key)) || 0
}

function clean(s: string) {
  return s
    .replace(/[\p{Cc}`<>[\]#*|~{}\\]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function label(item: Element) {
  const title =
    field(item, "name-loc") ||
    field(item, "name") ||
    field(item, "description-loc") ||
    field(item, "description")
  const spec = field(item, "specialization")
  const prefix = item.getAttribute("stopped") === "yes" ? "(выкл.) " : ""
  return prefix + clean(title + (spec && !title.includes(spec) ? " (" + spec + ")" : ""))
}

function matches(condition: Element | null, value: string) {
  if (!condition) return true
  const mode = condition.getAttribute("compare") ?? "is"
  const needle = condition.textContent.trim().toLowerCase()
  const subject = value.toLowerCase()
  switch (mode) {
    case "is anything":
      return true
    case "is":
      return needle === subject
    case "is not":
      return needle !== subject
    case "contains":
      return subject.includes(needle)
    case "does not contain":
      return !subject.includes(needle)
    case "starts with":
      return subject.startsWith(needle)
    case "does not starts with":
      return !subject.startsWith(needle)
    case "ends with":
      return subject.endsWith(needle)
    case "does not ends with":
      return !subject.endsWith(needle)
    default:
      return false
  }
}

function attribute(name: string) {
  const aliases: Record<string, string> = {
    perception: "PER",
    speed: "Скорость",
    move: "Ход",
    dodge: "Уклонение"
  }
  return aliases[name.toLowerCase()] ?? name.toUpperCase()
}
function prerequisite(node: Element, objects: Element[]): Requirement {
  const rule: Requirement = { not: node.getAttribute("has") === "no" }
  if (node.localName === "prereq_list") {
    rule.all = node.getAttribute("all") === "yes"
    rule.children = [...node.children]
      .filter((c) => c.localName !== "when_tl")
      .map((c) => prerequisite(c, objects))
    return rule
  }
  const stat = node.localName === "attribute_prereq"
  if (stat) rule.names = [attribute(node.getAttribute("which") ?? "")]
  else {
    const tag = node.localName.replace("_prereq", "")
    const conditions = [...node.children].filter(
      (c) => !["level", "levels", "quantity", "any"].includes(c.localName)
    )
    rule.names = objects
      .filter(
        (obj) =>
          obj.localName === tag &&
          conditions.every((c) => /^[a-z_-]+$/.test(c.localName) && matches(c, field(obj, c.localName)))
      )
      .map((obj) => traitName(label(obj)))
    if (!rule.names.length) rule.label = clean(field(node, "name") || field(node, "college") || tag)
    rule.count = number(node, "quantity") || 1
  }
  const level = stat ? node : node.querySelector(":scope > level, :scope > levels")
  if (level) {
    if (level.getAttribute("compare") !== "at most") rule.min = Number(level.textContent)
    if (level.getAttribute("compare") !== "at least") rule.max = Number(level.textContent)
  }
  return rule
}

function advantagePrice(obj: Element): TraitPrice | null {
  const basic = field(obj, "base_points"),
    levels = field(obj, "points_per_level")
  let base = Number(basic),
    perLevel = Number(levels)
  let known = !!basic || !!levels
  let basePercent = 0,
    levelPercent = 0
  let multiplier =
    new Map([
      [6, 2],
      [9, 1.5],
      [15, 0.5]
    ]).get(number(obj, "cr")) ?? 1
  for (let parent = obj.parentElement; parent; parent = parent.parentElement) {
    if (parent.localName !== "advantage_container") continue
    for (const cost of parent.querySelectorAll(":scope > modifier > cost"))
      multiplier *= 1 + Number(cost.textContent) / 100
  }
  for (const mod of obj.querySelectorAll(':scope > modifier:not([enabled="no"])')) {
    const cost = mod.querySelector(":scope > cost")
    if (!cost) continue
    const amount = Number(cost.textContent)
    const n = Number(field(mod, "levels") || 1)
    const affects = field(mod, "affects")
    switch (cost.getAttribute("type")) {
      case "points":
        if (affects === "levels only") perLevel += amount * n
        else base += amount * n
        known = true
        break
      case "percentage":
        if (affects !== "levels only") basePercent += amount * n
        if (affects !== "base only") levelPercent += amount * n
        break
      case "multiplier":
        multiplier *= amount * n
        break
      default:
        return null
    }
  }
  base *= (Math.max(20, 100 + basePercent) * multiplier) / 100
  perLevel *= (Math.max(20, 100 + levelPercent) * multiplier) / 100
  return known && Number.isFinite(base) && Number.isFinite(perLevel)
    ? { base, perLevel, roundDown: obj.getAttribute("round_down") === "yes" }
    : null
}

// Never replace edited prices or match ambiguous duplicates by position.
export function fillMissingPrices(sheet: Sheet, source: Sheet) {
  const traitFolder = (s: Sheet, i: number) => {
    const tree = s.organization?.Черты
    return JSON.stringify(tree && tree.slots[i] ? pathTo(tree, tree.slots[i]) : [])
  }
  const imported = new Map<string, number[]>()
  source.traits.forEach((text, i) => {
    const name = traitName(text)
    const indices = imported.get(name) ?? []
    indices.push(i)
    imported.set(name, indices)
  })
  let added = 0
  sheet.traits.forEach((text, i) => {
    let candidates = imported.get(traitName(text)) ?? []
    if (candidates.length > 1)
      candidates = candidates.filter((j) => traitFolder(source, j) === traitFolder(sheet, i))
    if (candidates.length !== 1) return
    const price = source.traitPrices?.[candidates[0]]
    if (price && !sheet.traitPrices?.[i]) {
      ;(sheet.traitPrices ??= [])[i] = { ...price }
      added++
    }
  })
  for (const key of ["Навыки", "Заклинания", "Техники"] as const) {
    const byName = new Map<string, number[] | undefined>()
    for (const entry of source.lists[key]) {
      const name = activeName(entry.name)
      byName.set(name, byName.has(name) ? undefined : entry.costFactors)
    }
    for (const entry of sheet.lists[key]) {
      const factors = byName.get(activeName(entry.name))
      if (factors && training(entry.value) && !entry.costFactors && entry.cost === undefined) {
        entry.costFactors = [...factors]
        added++
      }
    }
  }
  return added
}

export function parseMentor(source: string) {
  // GMentor includes HTML void tags and entities. Read only data from a detached document.
  const parsed = new DOMParser().parseFromString(source, "text/html")
  const root = parsed.querySelector("character")
  const profile = root?.querySelector(":scope > profile")
  if (!root || !profile || !["st", "dx", "iq", "ht"].every((k) => field(root, k)))
    throw Error(tr("В ответе нет листа GURPS. Проверьте ссылку и доступ к просмотру."))
  const name = clean(field(profile, "name")) || tr("Без имени")
  const sheet = blank(name)
  const details: Record<string, string> = {
    player_name: "Игрок",
    campaign: "Кампания",
    race: "Раса",
    age: "Возраст",
    gender: "Пол",
    height: "Рост",
    weight: "Вес",
    tech_level: "ТУ",
    notes: "Описание"
  }
  for (const [k, v] of Object.entries(details)) sheet.profile[v] = clean(field(profile, k))
  sheet.profile.Очки = String(number(root, "total_points") + number(root, "earn_points"))
  const delta = (key: string) => {
    const n = number(root, key)
    return n ? (n > 0 ? "+" : "") + n : ""
  }
  for (const k of ["st", "dx", "iq", "ht"]) sheet.stats[k.toUpperCase()] = field(root, k)
  for (const k of ["will", "perception"]) {
    sheet.stats[attribute(k)] =
      root.getAttribute("will-free") === "yes" ? String(10 + number(root, k)) : "IQ" + delta(k)
  }
  Object.assign(sheet.stats, {
    HP: "ST" + delta("hp"),
    FP: "HT" + delta("fp"),
    Скорость: delta("speed"),
    Ход: delta("move")
  })
  const traits = [...root.querySelectorAll("advantage_list advantage")]
  const gear = [...root.querySelectorAll("equipment_list equipment")]
  const skills = [...root.querySelectorAll("skill_list skill, spell_list spell, skill_list technique")]
  function containers(obj: Element) {
    const parts: string[] = []
    for (let node = obj.parentElement; node; node = node.parentElement) {
      if (node.localName.endsWith("_container")) parts.unshift(label(node) || tr("Группа"))
    }
    return parts
  }
  const objects = [...traits, ...skills]
  for (const obj of [...traits, ...gear]) {
    const item = obj.localName === "equipment"
    const level = field(obj, "levels")
    const qty = number(obj, "quantity")
    const disabled = item && ["not carried", "carried"].includes(obj.getAttribute("state") ?? "")
    const text =
      (disabled ? "(выкл.) " : "") +
      label(obj) +
      (level ? " · ур. " + clean(level) : "") +
      (qty > 1 ? " × " + qty : "")
    if (!text) continue
    const list = item ? sheet.gear : sheet.traits
    fileUnder(sheet, item ? "Снаряжение" : "Черты", list.length, containers(obj))
    if (!item) (sheet.traitPrices ??= []).push(advantagePrice(obj))
    list.push(text)
    for (const parent of [obj, ...obj.querySelectorAll(':scope > modifier[enabled="yes"]')]) {
      for (const rule of parent.querySelectorAll(
        ":scope > attribute_bonus, :scope > skill_bonus, :scope > spell_bonus"
      )) {
        const amount = number(rule, "amount")
        const perLevel = !!rule.querySelector(':scope > amount[per_level="yes"]')
        const add = (target: string) => {
          if (amount) sheet.effects.push({ source: traitName(text), target, amount, perLevel })
        }
        if (rule.localName === "attribute_bonus") {
          const key = attribute(field(rule, "attribute"))
          if (
            !rule.querySelector("attribute[limitation]") &&
            [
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
            ].includes(key)
          )
            add(key)
          continue
        }
        const spell = rule.localName === "spell_bonus"
        for (const skill of skills) {
          if (spell !== (skill.localName === "spell")) continue
          const nameRule = rule.querySelector(":scope > name")
          if (!matches(nameRule, field(skill, "name"))) continue
          if (!matches(rule.querySelector(":scope > specialization"), field(skill, "specialization")))
            continue
          if (
            spell &&
            !nameRule &&
            rule.getAttribute("all_colleges") !== "yes" &&
            !matches(rule.querySelector(":scope > college_name"), field(skill, "college"))
          )
            continue
          add(label(skill))
        }
      }
    }
  }
  const untrained: string[] = []
  for (const item of skills) {
    const spell = item.localName === "spell"
    const technique = item.localName === "technique"
    const points = number(item, "points")
    const costFactors: number[] = []
    for (let node = item.parentElement; node; node = node.parentElement) {
      if (!["skill_container", "spell_container"].includes(node.localName)) continue
      const cost = node.querySelector(":scope > modifier > cost")
      if (cost && Number.isFinite(Number(cost.textContent)))
        costFactors.unshift(1 + Number(cost.textContent) / 100)
    }
    const diff = spell
      ? (item.getAttribute("base_stat") || "IQ") + (item.getAttribute("very_hard") === "yes" ? "/VH" : "/H")
      : (technique ? "DX/" : "") + field(item, "difficulty")
    const value = diff.toUpperCase().replace("PERCEPTION/", "PER/") + "@" + points
    const defaults = [...item.querySelectorAll(":scope > default")].flatMap((d) => {
      const type = field(d, "type")
      const modifier = number(d, "modifier")
      if (["ST", "DX", "IQ", "HT", "WILL", "PER"].includes(attribute(type)))
        return [{ name: attribute(type), modifier }]
      return skills
        .filter(
          (s) =>
            s !== item &&
            !s.hasAttribute("stopped") &&
            number(s, "points") > 0 &&
            [field(s, "name"), field(s, "name-loc")].includes(field(d, "name")) &&
            (!field(d, "specialization") || field(d, "specialization") === field(s, "specialization"))
        )
        .map((s) => ({ name: label(s), modifier }))
    })
    if (
      !training(value) ||
      ((!points || technique) && !defaults.length) ||
      (diff.endsWith("/W") && points < 3)
    ) {
      if (points)
        sheet.adjustment =
          (sheet.adjustment ?? 0) + costFactors.reduce((sum, k) => Math.round(sum * k), points)
      untrained.push(label(item) + " · " + clean(diff) + " · " + points + tr(" очк."))
      continue
    }
    const group = spell ? "Заклинания" : technique ? "Техники" : "Навыки"
    const req = item.querySelector(":scope > prereq_list")
    fileUnder(sheet, group, sheet.lists[group].length, containers(item))
    sheet.lists[group].push({
      name: label(item),
      value,
      damage: "",
      costFactors: costFactors.length ? costFactors : undefined,
      defaults,
      technique,
      requires: req ? prerequisite(req, objects) : undefined
    })
  }
  const initial = instantiate(sheet)
  if (number(root, "hp_lost") > 0) sheet.hp = String(initial.hp - number(root, "hp_lost"))
  if (number(root, "fp_lost") > 0) sheet.fp = String(initial.fp - number(root, "fp_lost"))
  sheet.notes = [clean(field(root, "notes")), ...untrained].filter(Boolean).join("\n")
  const portrait = field(profile, "portrait").replace(/\s/g, "")
  return { name, body: newBody(sheet), portrait, sheet }
}

export function sheetText(name: string, id: string, body: string, source = "", portrait = "") {
  const lines = ["---", "tags:", "  - gurps/character/" + id, "gurps-id: " + id]
  if (portrait) lines.push("gurps-portrait: " + JSON.stringify(portrait))
  lines.push("cssclasses: [ga-character-note]", "---", "")
  const content = ["# " + name, ""]
  if (portrait) content.push("![[" + portrait + "|200]]", "")
  if (source) content.push(tr("[Открыть в GMentor](") + source + ")", "")
  return [...lines, sheetBlock([...content, body].join("\n")), "", ""].join("\n")
}
