import { addPiece, movePiece, takeOut, type Added } from './edit'
import { active, activePieces, updatePiece } from './pieces'
import type { Plan, Scene, Seed } from './plan'

// 이야기 화면: 심는 것과 필요한 것, 장면 끼워 넣기.

export interface SeedNeed {
  seed: Seed
  /** ok: 앞에서 심음. late: 심는 장면이 뒤에 있음. missing: 아직 아무 장면도 안 심음. */
  state: 'ok' | 'late' | 'missing'
  /** 가장 먼저 심는 장면. */
  planter: Scene | null
}

/** 장면마다 그 앞에서 알아야 하는 것과, 정말 앞에서 심었는지. */
export function seedNeeds(plan: Plan): Map<string, SeedNeed[]> {
  const pieces = activePieces(plan)
  const scenes = active(plan.story.scenes)
  return new Map(scenes.map((scene, at) => [scene.id, scene.needs.flatMap((id): SeedNeed[] => {
    const ref = pieces.get(id)
    if (ref?.kind !== 'seed') return []
    const planted = scenes.findIndex((other) => other.plants.includes(id))
    const state = planted < 0 ? 'missing' : planted > at ? 'late' : 'ok'
    return [{ seed: ref.piece, state, planter: scenes[planted] ?? null }]
  })]))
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
