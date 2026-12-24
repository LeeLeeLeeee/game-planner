import { newId } from './id'
import { activeUnits, floorOf } from './level'
import { active, changeLists, updatePiece, type PieceKind, type PieceTypes } from './pieces'
import {
  actionSchema, dayPartSchema, itemSchema, lawSchema, loopSchema, musicSchema, pastSchema, personSchema, placeSchema, sceneSchema, seedSchema,
  setSchema, sideSchema, similarSchema, stepSchema, systemSchema, unitSchema, workSchema, type ItemSet, type Plan, type Review, type Shape, type Unit
} from './plan'
import { fillShapes, freeSpot, type PlacedShape } from './shapes'

// 더하기, 빼기, 되살리기, 차례 바꾸기. 모두 새 기획을 돌려준다.

export interface Added { plan: Plan; id: string }

const COLORS = ['#c9b8f0', '#a8d7b1']
const ICONS = ['dot', 'star', 'tag', 'stone', 'jar']

const pick = <T>(list: T[], i: number): T => list[i % list.length]

/** 새 조각의 처음 값. 겹쳐 놓이지 않게 자리와 색을 조금씩 바꾼다. */
function starting(plan: Plan, kind: PieceKind): Record<string, unknown> {
  const colors = [...plan.look.colors, ...COLORS]
  const { people, scenes } = plan.story
  const { systems } = plan.rules
  if (kind === 'person') return { icon: 'person', color: pick(colors, people.length), x: 30 + ((people.length * 17) % 50), y: 30 + ((people.length * 29) % 50) }
  if (kind === 'system') return { x: 20 + ((systems.length * 23) % 60), y: 20 + ((systems.length * 31) % 60) }
  if (kind === 'side') return { color: plan.look.colors[1] }
  if (kind === 'scene') return { kind: active(scenes).length ? 'scene' : 'ending' }
  return {}
}

const SCHEMAS = {
  loop: loopSchema, similar: similarSchema, law: lawSchema, place: placeSchema, side: sideSchema, past: pastSchema, scene: sceneSchema, seed: seedSchema,
  person: personSchema, system: systemSchema, step: stepSchema, item: itemSchema, foe: itemSchema, unit: unitSchema, day: dayPartSchema,
  action: actionSchema, music: musicSchema, work: workSchema
}

/**
 * 조각 하나를 더한다. 아이템과 적은 `setId`의 목록에, 없으면 그 종류의 첫 목록에 넣는다.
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
    icon: pick(ICONS, length), color: pick([...plan.look.colors, ...COLORS], length), at: emptyCell(target), ...values, id
  })
  return { plan: { ...plan, sets: plan.sets.map((set) => (set === target ? { ...set, items: [...set.items, item] } : set)) }, id }
}

/** 격자에서 처음 나오는 빈칸. 다른 기준은 첫 칸으로 둔다. */
function emptyCell(set: ItemSet): Record<string, string> {
  const at = Object.fromEntries(set.axes.flatMap((axis) => (axis.options[0] ? [[axis.id, axis.options[0].id]] : [])))
  const x = set.axes.find((axis) => axis.id === set.x)
  const y = set.axes.find((axis) => axis.id === set.y)
  if (!x || !y) return at
  const cells = x.options.flatMap((across) => y.options.map((down) => ({ [x.id]: across.id, [y.id]: down.id })))
  const free = cells.find((cell) => !active(set.items).some((item) => item.at[x.id] === cell[x.id] && item.at[y.id] === cell[y.id]))
  return { ...at, ...free }
}

/**
 * 레벨의 단위를 `after` 다음에 더한다(null이면 끝에). 보고 있는 모양에 맞춰 갈림길은 같은 층, 하루와 계절은 같은 철,
 * 지도는 옆자리에 놓고, 이어진 방과 내 방식은 앞의 것과 잇는다.
 */
export function addUnit(plan: Plan, shape: Shape, after: string | null, values: Partial<Unit> = {}): Added {
  const id = newId('unit')
  const { units } = plan.level
  const from = units.find((unit) => unit.id === after) ?? activeUnits(plan).at(-1)
  const unit = unitSchema.parse({ minutes: shape === 'time' ? 2 : 10, ...values, id })
  if (shape === 'fork' && from && !unit.byShape.fork) unit.byShape.fork = { floor: floorOf(from), odds: 30 }
  const at = from ? units.indexOf(from) + 1 : units.length
  const level = { ...plan.level, units: units.toSpliced(at, 0, unit), start: plan.level.start ?? id }
  const placed = fillShapes({ ...plan, level })
  if (!from || (shape !== 'rooms' && shape !== 'free')) return { plan: placed, id }
  return { plan: addDoor(placed, from.id, id).plan, id }
}

const setOut = (plan: Plan, id: string, out: boolean): Plan =>
  changeLists(plan, (_kind, list) => list.map((piece) => (piece.id === id ? { ...piece, out } : piece)))

/** 서랍에 넣는다. 이음과 가리키는 id는 그대로 두므로 되살리면 돌아온다. */
export const takeOut = (plan: Plan, id: string): Plan => setOut(plan, id, true)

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
    ...gone,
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

export const removeDoor = (plan: Plan, id: string): Plan =>
  ({ ...plan, level: { ...plan.level, doors: plan.level.doors.filter((door) => door.id !== id) } })

/** 사람이 다시 볼 것을 남긴다. 같은 것이 이미 있으면 새 까닭으로 바꾼다. */
export const addReview = (plan: Plan, review: Omit<Review, 'id'>): Plan =>
  ({ ...plan, reviews: [...plan.reviews.filter((old) => old.what !== review.what), { ...review, id: newId('review') }] })

export const removeReview = (plan: Plan, id: string): Plan => ({ ...plan, reviews: plan.reviews.filter((review) => review.id !== id) })

