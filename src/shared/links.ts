import { musicUnits } from './music'
import { gainPairs } from './gains'
import { firstGains } from './level'
import { active, activePieces } from './pieces'
import type { Link, Plan } from './plan'
import { newId } from './id'

// 기획서와 AI에 보내는 글에서는 방향별로 적은 양을 두 줄로 읽는다.
export function linkLines(link: Link): Link[] {
  if (link.flow !== 'both' || link.reverseNote === undefined) return [link]
  return [
    { ...link, flow: 'to' },
    { ...link, flow: 'to', a: link.b, b: link.a, note: link.reverseNote }
  ]
}

/**
 * 이어진 것: 조각 id → 이어진 조각 id → 직접 이은 것이면 그 이음의 id, 저절로 이어진 것이면 null.
 * 저절로 이어진 것은 레벨에 나오는 적처럼 기획의 다른 칸에서 온다. 그 칸을 고쳐야 끊긴다. 서랍에 든 조각은 빠진다.
 */
export type Connections = Map<string, Map<string, string | null>>

export function connections(plan: Plan): Connections {
  const known = activePieces(plan)
  const found: Connections = new Map()
  const put = (from: string, to: string, link: string | null): void => {
    const row = found.get(from) ?? new Map<string, string | null>()
    row.set(to, link ?? row.get(to) ?? null)
    found.set(from, row)
  }
  const join = (a: string, b: string | null, link: string | null = null): void => {
    if (!b || a === b || !known.has(a) || !known.has(b)) return
    put(a, b, link)
    put(b, a, link)
  }
  for (const link of plan.links) join(link.a, link.b, link.id)
  const pairs = gainPairs(plan, known)
  const gainsOf = firstGains(plan, pairs)
  for (const unit of plan.level.units) {
    for (const id of [...unit.foes, ...gainsOf(unit), ...unit.needs.map(pairs.idOf)]) join(unit.id, id)
    join(unit.id, unit.place)
    if (unit.goal?.kind === 'collect') join(unit.id, unit.goal.item)
  }
  for (const scene of plan.story.scenes) {
    for (const id of [...scene.people, ...scene.plants, ...scene.needs]) join(scene.id, id)
    join(scene.id, scene.unit)
  }
  for (const item of plan.sets.flatMap((set) => set.items)) join(item.id, item.tests)
  for (const music of plan.look.music) for (const unit of musicUnits(music)) join(music.id, unit)
  return found
}

/**
 * 조각 하나를 고르면 함께 밝아질 것(고른 것은 빼고). 레벨의 단위는 한 다리 건너까지 밝힌다:
 * 세계의 규칙 → 그 규칙에서 나온 적 → 그 적이 나오는 곳. 단위를 골랐을 때는 바로 이어진 것만 밝힌다.
 */
export function litBy(plan: Plan, id: string, from: Connections = connections(plan)): Set<string> {
  const lit = new Set(from.get(id)?.keys())
  const units = active(plan.level.units)
  if (units.some((unit) => unit.id === id)) return lit
  const direct = new Set(lit)
  const gainsOf = firstGains(plan)
  for (const unit of units) {
    if ([...unit.foes, ...gainsOf(unit)].some((piece) => direct.has(piece))) lit.add(unit.id)
  }
  lit.delete(id)
  return lit
}

/** 두 조각을 직접 잇는다. 이미 직접 이은 것이면 그대로다. */
export function addLink(plan: Plan, a: string, b: string, note = ''): Plan {
  if (a === b || plan.links.some((link) => joins(link, a, b))) return plan
  return { ...plan, links: [...plan.links, { id: newId('link'), a, b, note }] }
}

/** 직접 이은 것을 끊는다. 저절로 이어진 것은 남는다. */
export const removeLink = (plan: Plan, a: string, b: string): Plan => ({ ...plan, links: plan.links.filter((link) => !joins(link, a, b)) })

/** 이 이음이 두 조각을 잇나. 방향은 가리지 않는다. */
export const joins = (link: { a: string; b: string }, a: string, b: string): boolean =>
  (link.a === a && link.b === b) || (link.a === b && link.b === a)
