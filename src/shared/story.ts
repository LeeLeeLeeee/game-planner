import { addPiece, movePiece, takeOut, type Added } from './edit'
import { activeUnits, floorOf, floors, missedForks, roomBypass, visitElements } from './level'
import { active, activePieces, updatePiece } from './pieces'
import type { Plan, Scene, Seed, Unit } from './plan'

// 이야기 화면: 심는 것과 필요한 것, 장면 끼워 넣기.

export interface SeedNeed {
  seed: Seed
  /** ok: 앞에서 심음. late: 심는 장면이 뒤에 있음. missing: 아직 아무 장면도 안 심음. */
  state: 'ok' | 'late' | 'missing' | 'route' | 'unplaced'
  /** 복선을 만나지 않고 오는 길 한 가지. */
  route?: string
  /** 가장 먼저 심는 장면. */
  planter: Scene | null
}

/** 장면마다 그 앞에서 알아야 하는 것과, 정말 앞에서 심었는지. */
export function seedNeeds(plan: Plan, rows?: Unit[][]): Map<string, SeedNeed[]> {
  const pieces = activePieces(plan)
  const scenes = active(plan.story.scenes)
  const position = new Map(scenes.map((scene, i) => [scene, i]))
  const first = new Map<string, number>()
  scenes.forEach((scene, i) => {
    for (const id of scene.plants) if (!first.has(id)) first.set(id, i)
  })
  const needs = new Map(scenes.map((scene, at) => [scene.id, scene.needs.flatMap((id): SeedNeed[] => {
    const ref = pieces.get(id)
    if (ref?.kind !== 'seed') return []
    const planted = first.get(id) ?? -1
    const state = planted < 0 ? 'missing' : planted > at ? 'late' : 'ok'
    return [{ seed: ref.piece, state, planter: scenes[planted] ?? null }]
  })]))

  const shape = plan.level.shapes[0]
  if (!first.size || (shape !== 'fork' && shape !== 'rooms')) return needs
  const levels = shape === 'fork' ? rows ?? floors(plan).map(({ units }) => units) : []
  const forks = levels.filter((row) => row.length > 1)
  const bypass = shape === 'rooms' ? roomBypass(plan) : undefined
  if (!forks.length && !bypass) return needs

  const plants = new Map<string, Set<string>>()
  const unplaced = new Map<string, number>()
  const byUnit = new Map<string, Scene[]>()
  for (const [i, scene] of scenes.entries()) {
    if (!scene.unit || pieces.get(scene.unit)?.kind !== 'unit') {
      for (const id of scene.plants) if (!unplaced.has(id)) unplaced.set(id, i)
      for (const need of needs.get(scene.id)!) if (need.state === 'ok') need.state = 'unplaced'
      continue
    }
    const list = byUnit.get(scene.unit) ?? []
    list.push(scene)
    byUnit.set(scene.unit, list)
    for (const id of scene.plants) {
      const places = plants.get(id) ?? new Set<string>()
      places.add(scene.unit)
      plants.set(id, places)
    }
  }

  // 갈림길에서는 복선을 심은 층만 예에 넣고, 같은 방 안에서는 이야기 순서를 지킨다.
  function missed(places: Set<string>, unit: Unit) {
    if (bypass) return bypass(places, unit.id)
    const earlier = forks.filter((row) => floorOf(row[0]) < floorOf(unit) && row.some((one) => places.has(one.id)))
    const path = missedForks(earlier, (one) => places.has(one.id))
    return [...path.map(([one]) => one), unit]
  }

  const at = (unit: Unit) => byUnit.get(unit.id) ?? []
  const inspect = (unit: Unit, have: ReadonlySet<string>) => {
    const here = new Set<string>()
    for (const scene of at(unit)) {
      for (const id of scene.plants) here.add(id)
      for (const need of needs.get(scene.id)!) {
        const id = need.seed.id
        if (need.state !== 'ok' || have.has(id) || here.has(id)) continue
        if ((unplaced.get(id) ?? Infinity) <= position.get(scene)!) {
          need.state = 'unplaced'
          continue
        }
        const route = missed(plants.get(id)!, unit)
        if (!route.length) continue
        need.state = 'route'
        need.route = route.map((one) => one.name || plan.words.unit).join(' → ')
      }
    }
  }
  if (bypass) {
    for (const unit of activeUnits(plan)) if (byUnit.has(unit.id)) inspect(unit, new Set())
  } else {
    visitElements(levels, (unit) => at(unit).flatMap((scene) => scene.plants), (unit, _here, have) => inspect(unit, have))
  }
  return needs
}

export type SeedField = 'plants' | 'needs'

/** 장면에 심는 것이나 필요한 것을 적는다. `seed`가 없으면 새로 만든다. */
export function addSeed(plan: Plan, sceneId: string, field: SeedField, seed?: string): Added {
  const added = seed ? { plan, id: seed } : addPiece(plan, 'seed')
  const scene = plan.story.scenes.find((one) => one.id === sceneId)
  if (!scene || scene[field].includes(added.id)) return added
  return { ...added, plan: updatePiece(added.plan, 'scene', sceneId, { [field]: [...scene[field], added.id] }) }
}

/** 장면에서 뺀다. 어느 장면에도 안 남으면 서랍에 넣는다. */
export function dropSeed(plan: Plan, sceneId: string, field: SeedField, seed: string): Plan {
  const scene = plan.story.scenes.find((one) => one.id === sceneId)
  if (!scene) return plan
  const next = updatePiece(plan, 'scene', sceneId, { [field]: scene[field].filter((id) => id !== seed) })
  const isUsed = next.story.scenes.some((one) => one.plants.includes(seed) || one.needs.includes(seed))
  return isUsed ? next : takeOut(next, seed)
}

/** `before` 장면 바로 앞에 심는 장면을 새로 만든다. */
export function addPlanter(plan: Plan, before: string, seed: string): Added {
  const added = addPiece(plan, 'scene', { kind: 'plant', plants: [seed] })
  return { plan: movePiece(added.plan, added.id, before), id: added.id }
}

/** 이미 있는 장면이 심게 한다. 필요한 장면보다 뒤에 있으면 그 앞으로 옮긴다. */
export function plantIn(plan: Plan, sceneId: string, before: string, seed: string): Plan {
  const planted = addSeed(plan, sceneId, 'plants', seed).plan
  const order = planted.story.scenes.map((scene) => scene.id)
  return order.indexOf(sceneId) > order.indexOf(before) ? movePiece(planted, sceneId, before) : planted
}
