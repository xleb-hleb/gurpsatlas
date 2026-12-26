import type { Effect, Entry, Requirement } from "./rules.ts"

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function listOf<T>(value: unknown, check: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every(check)
}

export function strings(value: unknown): value is string[] {
  return listOf(value, (v) => typeof v === "string")
}

export function effect(value: unknown): value is Effect {
  return (
    record(value) &&
    typeof value.source === "string" &&
    typeof value.target === "string" &&
    Number.isFinite(value.amount) &&
    typeof value.perLevel === "boolean"
  )
}

function requirement(v: unknown): v is Requirement {
  return (
    record(v) &&
    (v.names === undefined || strings(v.names)) &&
    (v.children === undefined || listOf(v.children, requirement)) &&
    (v.label === undefined || typeof v.label === "string") &&
    [v.min, v.max, v.count].every((n) => n === undefined || Number.isFinite(n)) &&
    [v.all, v.not].every((b) => b === undefined || typeof b === "boolean")
  )
}

export function isEntry(v: unknown): v is Entry {
  return (
    record(v) &&
    typeof v.name === "string" &&
    typeof v.value === "string" &&
    typeof v.damage === "string" &&
    (v.costFactors === undefined || (Array.isArray(v.costFactors) && v.costFactors.every(Number.isFinite))) &&
    (v.cost === undefined || Number.isSafeInteger(v.cost)) &&
    (v.technique === undefined || typeof v.technique === "boolean") &&
    (v.defaults === undefined ||
      (Array.isArray(v.defaults) &&
        v.defaults.every(
          (d: unknown) => record(d) && typeof d.name === "string" && Number.isFinite(d.modifier)
        ))) &&
    (v.requires === undefined || requirement(v.requires))
  )
}
