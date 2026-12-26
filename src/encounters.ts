import { uid } from "./uid.ts"
import { tr } from "./i18n.ts"
import { clamp, position, type Actor, type Point, type Scene } from "./model.ts"
import { instantiate, type Sheet } from "./sheet.ts"

export type TableRow = {
  min: number
  max: number
  terrain: string
  text: string
  file: string
  next: string
  pack: string
  loot: string
}
export type Table = { id: string; name: string; rows: TableRow[] }
export type Step = { table: string; dice: number[]; total: number; row?: TableRow }
export type Member = Pick<
  Actor,
  "name" | "kind" | "portrait" | "size" | "secret" | "sheetId" | "file" | "instance" | "quick"
> & { offset: Point; delay: number }
export type Pack = { id: string; name: string; members: Member[] }
export type Wave = { name: string; delay: number; actors: Actor[] }

const norm = (s: string) => s.toLowerCase().trim()
export function newRow(min = 3, max = 18): TableRow {
  return { min, max, terrain: "", text: "", file: "", next: "", pack: "", loot: "" }
}

export function validateTable(table: Table, all: Table[]) {
  if (!table.name.trim() || !table.rows.length)
    throw Error(tr("Укажите название таблицы и хотя бы один результат"))
  const used = new Set<string>()
  for (const row of table.rows) {
    if (
      !Number.isInteger(row.min) ||
      !Number.isInteger(row.max) ||
      row.min < 3 ||
      row.max > 18 ||
      row.min > row.max
    )
      throw Error(tr("Диапазон должен быть от 3 до 18 по возрастанию"))
    if (!row.text.trim() && !row.next && !row.pack && !row.file && !row.loot.trim())
      throw Error(tr("Добавьте результат для суммы ") + row.min + "–" + row.max)
    for (let n = row.min; n <= row.max; n++) {
      const k = norm(row.terrain) + "|" + n
      if (used.has(k)) throw Error(tr("Повтор суммы ") + n + " · " + (row.terrain || tr("любая местность")))
      used.add(k)
    }
  }
  const checked = new Set<string>(),
    pending = new Set<string>()
  function walk(t: Table) {
    if (pending.has(t.id)) throw Error(tr("Циклическая ссылка на таблицу «") + t.name + "»")
    if (checked.has(t.id)) return
    pending.add(t.id)
    for (const r of t.rows)
      if (r.next) {
        const next = r.next === table.id ? table : all.find((entry) => entry.id === r.next)
        if (!next) throw Error(tr("Вложенная таблица не найдена"))
        walk(next)
      }
    pending.delete(t.id)
    checked.add(t.id)
  }
  walk(table)
}

export function outcome(table: Table, terrain: string, total: number) {
  const rows = table.rows.filter((r) => r.min <= total && r.max >= total)
  return rows.find((r) => norm(r.terrain) === norm(terrain)) ?? rows.find((r) => !norm(r.terrain))
}

export function rollTable(tables: Table[], id: string, terrain: string, random = Math.random) {
  const result: Step[] = []
  const visited = new Set<string>()
  while (id) {
    const table = tables.find((t) => t.id === id)
    if (!table) throw Error(tr("Таблица не найдена"))
    if (visited.has(id)) throw Error(tr("Таблица ссылается на себя"))
    visited.add(id)
    const dice = Array.from({ length: 3 }, () => Math.floor(random() * 6) + 1)
    const total = dice.reduce((a, b) => a + b)
    const row = outcome(table, terrain, total)
    result.push({ table: table.name, dice, total, row })
    id = row?.next ?? ""
  }
  return result
}

export function capture(map: Scene, actors: Actor[], minute: number, aspect: number): Member[] {
  if (!actors.length || !(aspect > 0)) throw Error(tr("Сначала выделите жетоны на карте"))
  const pts = actors.map((a) => position(a, minute))
  const centre = (axis: "x" | "y") => pts.reduce((a, v) => a + v[axis], 0) / pts.length
  const cx = centre("x"),
    cy = centre("y"),
    w = map.widthKm * 1000
  return actors.map(({ name, kind, portrait, file, sheetId, size, secret, instance, quick }, i) => ({
    name,
    kind,
    portrait,
    file,
    sheetId,
    size,
    secret,
    delay: 0,
    offset: { x: (pts[i].x - cx) * w, y: ((pts[i].y - cy) * w) / aspect },
    quick: structuredClone(quick),
    instance: !sheetId && instance ? structuredClone(instance) : undefined
  }))
}

export function formation(members: Member[], target: Point, map: Scene, aspect: number) {
  if (!members.length || !members.some((m) => m.delay === 0))
    throw Error(tr("Нужен хотя бы один участник первой группы"))
  if (!(aspect > 0)) throw Error(tr("Дождитесь загрузки изображения"))
  const w = map.widthKm * 1000
  const shift = (axis: "x" | "y", size: number) => {
    const values = members.map((m) => m.offset[axis] / size)
    const low = Math.min(...values),
      high = Math.max(...values)
    if (high - low > 1 + 1e-10) throw Error(tr("Расстановка не помещается на этой карте"))
    return clamp(target[axis], -low, 1 - high)
  }
  const x = shift("x", w),
    y = shift("y", w / aspect)
  return members.map((m) => ({
    x: clamp(x + m.offset.x / w, 0, 1),
    y: clamp(y + (m.offset.y * aspect) / w, 0, 1)
  }))
}

// Build every wave before changing the scene so missing sheets cannot cause partial placement.
export async function buildWaves(
  pack: Pack,
  map: Scene,
  target: Point,
  aspect: number,
  load: (member: Member) => Promise<Sheet | undefined>,
  random = Math.random
) {
  const points = formation(pack.members, target, map, aspect)
  const batches = new Map<number, Actor[]>()
  const names = new Set([...map.actors, ...(map.waves ?? []).flatMap((w) => w.actors)].map((a) => a.name))
  for (const [i, m] of pack.members.entries()) {
    const sheet = await load(m)
    if (m.sheetId && !sheet) throw Error(tr("Не найден лист · ") + m.name)
    const state = sheet ? instantiate(sheet, random) : structuredClone(m.instance)
    if (state && !sheet) {
      state.hp = state.stats.HP
      state.fp = state.stats.FP
      state.status = ""
      state.notes = ""
    }
    let name = m.name
    for (let n = 2; names.has(name); n++) name = m.name + " (" + n + ")"
    names.add(name)
    const actor: Actor = {
      id: uid(),
      origin: points[i],
      name,
      kind: m.kind,
      file: m.file,
      portrait: m.portrait,
      size: m.size,
      secret: m.secret,
      sheetId: m.sheetId,
      quick: structuredClone(m.quick),
      instance: state,
      legs: []
    }
    if (!batches.has(m.delay)) batches.set(m.delay, [])
    batches.get(m.delay)!.push(actor)
  }
  return [...batches]
    .map(([delay, actors]) => ({ name: pack.name, delay, actors }))
    .sort((a, b) => a.delay - b.delay)
}

export function arrive(map: Scene, wave: Wave) {
  if (!map.waves?.includes(wave)) return
  map.actors.push(...wave.actors)
  map.waves = map.waves.filter((w) => w !== wave)
}
