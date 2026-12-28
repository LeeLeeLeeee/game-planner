import { newId } from './id'
import { activeUnits, floorOf, floors, saidMinutes } from './level'
import { musicUnits, setMusicAt, updateMusicUnit } from './music'
import { newPersonSpot } from './peoplePlace'
import { active, changeLists, updatePiece, type PieceKind, type PieceTypes } from './pieces'
import {
  actionSchema, dayPartSchema, hudSchema, itemSchema, lawSchema, loopSchema, musicSchema, pastSchema, personSchema, placeSchema, sceneSchema, seedSchema,
  setSchema, sideSchema, similarSchema, stepSchema, systemSchema, unitSchema, workSchema, type DoorOpens, type ItemSet, type Plan, type Review, type Shape, type Unit
} from './plan'
import { freeRuleSpot } from './rules'
import { fillShapes, freeSpot, type PlacedShape } from './shapes'

// 더하기, 빼기, 되살리기, 차례 바꾸기. 모두 새 기획을 돌려준다.

export interface Added { plan: Plan; id: string }

const COLORS = ['#c9b8f0', '#a8d7b1']
const ICONS = ['dot', 'star', 'tag', 'stone', 'jar']

const pick = <T>(list: T[], i: number): T => list[i % list.length]

export const startingColor = (plan: Plan, index: number): string => pick([...plan.look.colors, ...COLORS], index)

/** 새 조각의 처음 값. 겹쳐 놓이지 않게 자리와 색을 조금씩 바꾼다. */
function starting(plan: Plan, kind: PieceKind): Record<string, unknown> {
  const { people, scenes } = plan.story
  const { systems } = plan.rules
  if (kind === 'person') return { icon: 'person', color: startingColor(plan, people.length), ...newPersonSpot(plan) }
  if (kind === 'system') return freeRuleSpot(active(systems))
  if (kind === 'side') return { color: plan.look.colors[1] }
  if (kind === 'scene') return { kind: active(scenes).length ? 'scene' : 'ending' }
  return {}
}

const SCHEMAS = {
  loop: loopSchema, similar: similarSchema, law: lawSchema, place: placeSchema, side: sideSchema, past: pastSchema, scene: sceneSchema, seed: seedSchema,
  person: personSchema, system: systemSchema, step: stepSchema, item: itemSchema, foe: itemSchema, unit: unitSchema, day: dayPartSchema,
  action: actionSchema, hud: hudSchema, music: musicSchema, work: workSchema
}

/**
 * 조각 하나를 더한다. 아이템과 적은 `setId`의 목록에, 없으면 그 종류의 첫 목록에 넣는다. 격자의 칸(at)은 정해 준 것만 적는다.
 * 레벨의 단위는 addUnit을 쓰면 지금 모양에 맞는 자리까지 잡는다.
 */
export function addPiece<K extends PieceKind>(plan: Plan, kind: K, values: Partial<PieceTypes[K]> = {}, setId?: string): Added {
  const id = newId(kind)
  if (kind === 'item' || kind === 'foe') return addItem(plan, kind, id, values, setId)
  // SCHEMAS[kind]가 바로 PieceTypes[K]의 형식이지만, TypeScript는 K로 고른 값의 짝을 모른다.
  const piece = SCHEMAS[kind].parse({ ...starting(plan, kind), ...values, id }) as PieceTypes[K]
  const added = changeLists(plan, (listKind, list) => {
    if ((listKind as PieceKind) !== kind) return list
    const next = [...list]
    // 결말은 늘 끝에 있으므로 새 장면은 그 앞에 넣는다.
    const ending = kind === 'scene' ? plan.story.scenes.findIndex((scene) => scene.kind === 'ending' && !scene.out) : -1
    next.splice(ending < 0 ? next.length : ending, 0, piece as unknown as (typeof list)[number])
    return next
  })
  // 이야기나 인물을 접어 둔 게임이라도 하나 적으면 편다.
  const folded = kind === 'scene' ? 'story' : kind === 'person' ? 'people' : null
  if (!folded || !added.folded.includes(folded)) return { plan: added, id }
  return { plan: { ...added, folded: added.folded.filter((area) => area !== folded) }, id }
}

function addItem(plan: Plan, role: ItemSet['role'], id: string, values: object, setId?: string): Added {
  const target = plan.sets.find((set) => (setId ? set.id === setId : set.role === role))
  if (!target) {
    const set = setSchema.parse({ id: newId('set'), name: plan.words[role], role })
    return addItem({ ...plan, sets: [...plan.sets, set] }, role, id, values, set.id)
  }
  const { length } = target.items
  const item = itemSchema.parse({
    icon: pick(ICONS, length), color: startingColor(plan, length), ...values, id
  })
  return { plan: { ...plan, sets: plan.sets.map((set) => (set === target ? { ...set, items: [...set.items, item] } : set)) }, id }
}

/**
 * 레벨의 단위를 `after` 다음에 더한다(null이면 끝에). 보고 있는 모양에 맞춰 갈림길은 같은 층, 하루와 계절은 같은 철,
 * 지도는 옆자리에 놓고, 이어진 방과 내 방식은 앞의 것과 잇는다.
 */
export function addUnit(plan: Plan, shape: Shape, after: string | null, values: Partial<Unit> = {}): Added {
  const id = newId('unit')
  const { units } = plan.level
  const current = activeUnits(plan)
  const from = units.find((unit) => unit.id === after) ?? current.at(-1)
  let minutes = shape === 'time' ? 2 : 10
  const budget = shape === 'regions' ? saidMinutes(plan, shape) : shape === 'stages' ? plan.intro.sessionMinutes : 0
  if (budget > 0) {
    // 처음 권하는 세 곳에 남은 시간을 30초 단위로 나눈다.
    const remaining = budget - current.reduce((sum, unit) => sum + unit.minutes, 0)
    const slots = Math.max(1, 3 - current.length)
    minutes = Math.max(0.5, Math.min(10, Math.floor(remaining * 2 / slots) / 2))
  }
  const unit = unitSchema.parse({ minutes, ...values, id })
  if (shape === 'fork' && from && !unit.byShape.fork) unit.byShape.fork = { floor: floorOf(from), odds: 30 }
  const at = from ? units.indexOf(from) + 1 : units.length
  const level = { ...plan.level, units: units.toSpliced(at, 0, unit), start: plan.level.start ?? id }
  // 원본 단위를 통째로 복제할 때만 그 곡도 이어 쓴다. 바로 뒤에 새로 더할 때는 비워 둔다.
  const source = values.id
  const song = source && active(plan.look.music).find((one) => musicUnits(one).includes(source))
  const placed = fillShapes({ ...plan, level })
  const next = song ? setMusicAt(placed, song.id, id, 'on') : placed
  if (!from || (shape !== 'rooms' && shape !== 'free')) return { plan: next, id }
  return { plan: addDoor(next, from.id, id).plan, id }
}

// 문서 끝에서 더한 방은 앞 층의 확률에 영향을 주지 않는다.
export function addDocumentUnit(plan: Plan, shape: Shape): Added {
  if (plan.level.shapes[0] !== 'fork') return addUnit(plan, shape, null)
  const floor = (floors(plan).at(-1)?.floor ?? -1) + 1
  return addUnit(plan, 'fork', null, { byShape: { fork: { floor, odds: 30 } } })
}

const setOut = (plan: Plan, id: string, out: boolean, later = false): Plan => {
  const next = changeLists(plan, (_kind, list) => list.map((piece) => (piece.id === id ? { ...piece, out, ...(later || piece.later ? { later } : {}) } : piece)))
  return updateMusicUnit(next, id)
}

/** 서랍에 넣는다. 이음과 가리키는 id는 그대로 두므로 되살리면 돌아온다. `later`는 다음 게임으로 미룬 것. */
export const takeOut = (plan: Plan, id: string, later = false): Plan => setOut(plan, id, true, later)

/** 서랍에서 되살린다. 단위의 자리에 그사이 다른 것이 놓였으면 옆으로 비켜 놓는다. */
export function putBack(plan: Plan, id: string): Plan {
  const back = setOut(plan, id, false)
  const unit = back.level.units.find((other) => other.id === id)
  if (!unit) return back
  const shapes = (['rooms', 'regions', 'free'] as const).filter((shape) => unit.byShape[shape])
  return shapes.reduce((moved, shape) => {
    const at = unit.byShape[shape]
    return at ? placeUnit(moved, shape, id, at.x, at.y) : moved
  }, back)
}

/** 이름도 적지 않고 그만둔 빈 조각을 지운다. 사람이 적은 조각은 takeOut으로 뺀다. */
export function discard(plan: Plan, id: string): Plan {
  const gone = changeLists(plan, (_kind, list) => list.filter((piece) => piece.id !== id))
  const without = (ids: string[]): string[] => ids.filter((one) => one !== id)
  const { level } = gone
  return {
    ...updateMusicUnit(gone, id, true),
    links: gone.links.filter((link) => link.a !== id && link.b !== id),
    story: { ...gone.story, scenes: gone.story.scenes.map((scene) => (scene.plants.includes(id) || scene.needs.includes(id) ? { ...scene, plants: without(scene.plants), needs: without(scene.needs) } : scene)) },
    level: { ...level, doors: level.doors.filter((door) => door.a !== id && door.b !== id), start: level.start === id ? null : level.start }
  }
}

/** 같은 목록 안에서 `before` 앞으로 옮긴다. null이면 끝으로. */
export function movePiece(plan: Plan, id: string, before: string | null): Plan {
  if (id === before) return plan
  return changeLists(plan, (_kind, list) => {
    const piece = list.find((other) => other.id === id)
    if (!piece) return list
    const rest = list.filter((other) => other !== piece)
    const at = rest.findIndex((other) => other.id === before)
    return rest.toSpliced(at < 0 ? rest.length : at, 0, piece)
  })
}

/** 단위를 지도에 놓는다. 다른 단위와 겹치면 가장 가까운 빈자리에 놓는다. */
export function placeUnit(plan: Plan, shape: PlacedShape, id: string, x: number, y: number): Plan {
  const unit = plan.level.units.find((other) => other.id === id)
  const old = unit?.byShape[shape]
  if (!unit || !old) return plan
  const taken = activeUnits(plan).filter((other) => other.id !== id).flatMap((other) => other.byShape[shape] ?? [])
  return updatePiece(plan, 'unit', id, { byShape: { ...unit.byShape, [shape]: { ...old, ...freeSpot(taken, { x, y }) } } })
}

/** 두 단위 사이에 문을 낸다. 이미 있으면 있는 문을 알려 준다. */
export function addDoor(plan: Plan, a: string, b: string): Added {
  const old = plan.level.doors.find((door) => (door.a === a && door.b === b) || (door.a === b && door.b === a))
  if (old) return { plan, id: old.id }
  const id = newId('door')
  return { plan: { ...plan, level: { ...plan.level, doors: [...plan.level.doors, { id, a, b, need: null }] } }, id }
}

export const setDoorNeed = (plan: Plan, id: string, need: string | null): Plan =>
  ({ ...plan, level: { ...plan.level, doors: plan.level.doors.map((door) => (door.id === id ? { ...door, need } : door)) } })

/** 문을 여는 방법. null이면 그냥 지나간다. */
export const setDoorOpens = (plan: Plan, id: string, opens: DoorOpens | null): Plan =>
  ({ ...plan, level: { ...plan.level, doors: plan.level.doors.map((door) => (door.id === id ? { ...door, opens: opens ?? undefined } : door)) } })

/** 잠기는 쪽을 바꾼다. 문은 a에서 b로 갈 때 잠긴다. */
export const turnDoor = (plan: Plan, id: string): Plan =>
  ({ ...plan, level: { ...plan.level, doors: plan.level.doors.map((door) => (door.id === id ? { ...door, a: door.b, b: door.a } : door)) } })

export const removeDoor = (plan: Plan, id: string): Plan =>
  ({ ...plan, level: { ...plan.level, doors: plan.level.doors.filter((door) => door.id !== id) } })

/** 사람이 다시 볼 것을 남긴다. 같은 것이 이미 있으면 새 까닭으로 바꾼다. */
export const addReview = (plan: Plan, review: Omit<Review, 'id'>): Plan =>
  ({ ...plan, reviews: [...plan.reviews.filter((old) => old.what !== review.what), { ...review, id: newId('review') }] })

export const removeReview = (plan: Plan, id: string): Plan => ({ ...plan, reviews: plan.reviews.filter((review) => review.id !== id) })

