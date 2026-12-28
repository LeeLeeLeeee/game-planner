import { mainGenre } from './genres'
import { newId } from './id'
import { floorOf, playOrder } from './level'
import type { DayPart, Plan, Season, Shape, Unit } from './plan'
import { dayPartSchema } from './plan'
import { starterBlocks } from './sketch'

// 레벨의 모양 바꾸기. 단위는 그대로 두고, 새 모양에 없는 값만 채운다. 다른 모양의 값은 지우지 않으므로 돌아오면 그대로다.

/** 자리를 사람이 놓는 모양. */
export type PlacedShape = 'rooms' | 'regions' | 'free'
/** 단위 목록의 차례가 곧 겪는 차례인 모양. */
const LISTED: readonly Shape[] = ['time', 'stages', 'regions', 'free']
const PLACED: readonly PlacedShape[] = ['rooms', 'regions', 'free']

/** 단위 하나가 지도에서 차지하는 칸과, 처음 늘어놓는 간격. */
export const CELL = { width: 168, height: 94 } as const
const STEP = { x: 230, y: 170 } as const

export const SEASONS_OF_YEAR = ['봄', '여름', '가을', '겨울']
const PLAIN_SEASONS = ['처음', '중간', '나중', '끝']
const DAY_PARTS = ['아침', '낮', '저녁', '밤']
export function showDay(plan: Plan): boolean {
  if (plan.level.shapes.includes('days')) return true
  return plan.level.day.some((part, i) => !part.out && (
    part.line.trim() || part.name !== DAY_PARTS[i] || part.conf !== 'guess' ||
    plan.links.some(({ a, b }) => a === part.id || b === part.id)
  ))
}

const UNIT_NAMES: Record<Shape, string> = {
  rooms: '방', fork: '방', regions: '지역', days: '계절', stages: '스테이지', time: '구간', free: '구간'
}

/** 주된 구조의 기본 이름만 바꾼다. 장르의 원래 구조로 돌아오면 그 장르의 이름을 쓴다. */
function switchShapes(plan: Plan, shapes: Shape[]): Plan {
  const next = setShapes(plan, shapes)
  const genre = mainGenre(plan)
  const name = (shape: Shape) => shape === genre.shape ? genre.words.unit : UNIT_NAMES[shape]
  const from = plan.words.unit
  const unit = name(shapes[0])
  // 옛 기획은 구조를 바꾼 뒤에도 장르의 이름이 남아 있다.
  const isDefault = from === name(plan.level.shapes[0]) || from === genre.words.unit
  if (plan.level.shapes[0] === shapes[0] || from === unit || !isDefault) return next
  const amounts = plan.make.amounts.map((row) =>
    row.counts === 'units' && !row.customName && row.name === from ? { ...row, name: unit } : row)
  return { ...next, words: { ...plan.words, unit }, make: { ...plan.make, amounts } }
}

/** 갈림길을 처음 만들 때 층마다 놓는 칸 수. */
const FLOOR_SIZES = [1, 3, 2, 3, 2, 3, 2]

/** `index`째 모양을 바꾼다. 이미 쓰는 모양이면 그대로다. */
export function changeShape(plan: Plan, index: number, shape: Shape): Plan {
  if (plan.level.shapes.includes(shape)) return plan
  return switchShapes(plan, plan.level.shapes.map((old, i) => (i === index ? shape : old)))
}

/** 모양 둘을 함께 쓴다. 이미 둘이면 그대로다. */
export function addShape(plan: Plan, shape: Shape): Plan {
  if (plan.level.shapes.length > 1 || plan.level.shapes.includes(shape)) return plan
  return setShapes(plan, [...plan.level.shapes, shape])
}

export const keepShape = (plan: Plan, shape: Shape): Plan => switchShapes(plan, [shape])

export function setShapes(plan: Plan, shapes: Shape[], seasonNames: string[] = PLAIN_SEASONS): Plan {
  const { order, stuck } = playOrder(plan)
  const sequence = [...order, ...stuck, ...plan.level.units.filter((unit) => unit.out)]
  const wasListed = plan.level.sequenced || LISTED.includes(plan.level.shapes[0])
  const isListed = LISTED.includes(shapes[0])
  const units = isListed && !wasListed ? sequence : plan.level.units
  const changed = { ...plan, level: { ...plan.level, shapes, units, sequenced: wasListed || isListed } }
  return fillShapes(changed, sequence, seasonNames)
}

/** 쓰는 모양마다 단위에 빠진 값을 채운다. `sequence`는 처음 채울 때 따를 차례. */
export function fillShapes(plan: Plan, sequence: Unit[] = plan.level.units, seasonNames: string[] = PLAIN_SEASONS): Plan {
  return plan.level.shapes.reduce((filled, shape) => {
    if (shape === 'fork') return fillFloors(filled, sequence)
    if (shape === 'days') return fillDays(filled, sequence, seasonNames)
    if (shape === 'rooms' || shape === 'regions' || shape === 'free') return fillPlaces(filled, shape, sequence)
    return filled
  }, plan)
}

/** 단위마다 모양별 값을 채운다. `values`가 없는 단위는 그대로 둔다. */
function setByShape<S extends keyof Unit['byShape']>(plan: Plan, shape: S, values: Map<string, Unit['byShape'][S]>): Plan {
  const units = plan.level.units.map((unit) =>
    values.has(unit.id) ? { ...unit, byShape: { ...unit.byShape, [shape]: values.get(unit.id) } } : unit)
  return { ...plan, level: { ...plan.level, units } }
}

function fillFloors(plan: Plan, sequence: Unit[]): Plan {
  const values = new Map<string, Unit['byShape']['fork']>()
  const isFirstTime = !sequence.some((unit) => unit.byShape.fork)
  let floor = isFirstTime ? 0 : -1
  let room = FLOOR_SIZES[0]
  sequence.forEach((unit, i) => {
    if (unit.byShape.fork) {
      floor = floorOf(unit)
      return
    }
    if (!isFirstTime) {
      values.set(unit.id, { floor: ++floor, odds: 30 })
      return
    }
    // 큰 고비는 새 층에 홀로 온다.
    if (!room || (unit.boss && i)) {
      floor++
      room = unit.boss ? 1 : FLOOR_SIZES[floor % FLOOR_SIZES.length]
    }
    room--
    values.set(unit.id, { floor, odds: 30 })
  })
  return setByShape(plan, 'fork', values)
}

/** 철을 빼는 한 번의 편집에 서랍 속 작물까지 함께 정리한다. */
export function removeSeason(plan: Plan, id: string): Plan {
  const seasons = plan.level.seasons.filter((season) => season.id !== id)
  const sets = plan.sets.map((set) => ({
    ...set,
    items: set.items.map((item) => {
      if (!item.seasonIds?.includes(id)) return item
      const remaining = item.seasonIds.filter((one) => one !== id)
      return { ...item, seasonIds: remaining.length ? remaining : undefined }
    })
  }))
  return { ...plan, level: { ...plan.level, seasons }, sets }
}

function fillDays(plan: Plan, sequence: Unit[], seasonNames: string[]): Plan {
  const seasons: Season[] = plan.level.seasons.length ? plan.level.seasons : seasonNames.map((name) => ({ id: newId('season'), name }))
  const day: DayPart[] = plan.level.day.length ? plan.level.day : DAY_PARTS.map((name) => dayPartSchema.parse({ id: newId('day'), name }))
  const values = new Map<string, Unit['byShape']['days']>()
  const isFirstTime = !sequence.some((unit) => unit.byShape.days)
  let season = seasons[0].id
  sequence.forEach((unit, i) => {
    if (unit.byShape.days) {
      season = unit.byShape.days.season
      return
    }
    if (isFirstTime) season = seasons[Math.floor((i * seasons.length) / sequence.length)].id
    values.set(unit.id, { season, income: 0, spend: 0, sky: '' })
  })
  return setByShape({ ...plan, level: { ...plan.level, seasons, day } }, 'days', values)
}

function fillPlaces(plan: Plan, shape: PlacedShape, sequence: Unit[]): Plan {
  const isFirstTime = !PLACED.some((kind) => sequence.some((unit) => unit.byShape[kind]))
  const taken = sequence.flatMap((unit) => unit.byShape[shape] ?? [])
  const values = new Map<string, Unit['byShape'][PlacedShape]>()
  let last: Point | null = null
  sequence.forEach((unit, i) => {
    const own = unit.byShape[shape]
    if (own) {
      last = own
      return
    }
    const elsewhere = PLACED.map((kind) => unit.byShape[kind]).find(Boolean)
    const wanted = elsewhere ?? (isFirstTime || !last ? snake(i) : { x: last.x + STEP.x, y: last.y })
    const { x, y } = freeSpot(taken, wanted)
    last = { x, y }
    taken.push(last)
    values.set(unit.id, placeValues(shape, i, last))
  })
  const placed = setByShape(plan, shape, values)
  const isJoined = shape !== 'regions'
  if (!isJoined || !isFirstTime || plan.level.doors.length) return placed
  const chain = sequence.filter((unit) => !unit.out)
  const doors = chain.slice(1).map((unit, i) => ({ id: newId('door'), a: chain[i].id, b: unit.id, need: null }))
  return { ...placed, level: { ...placed.level, doors, start: plan.level.start ?? chain[0]?.id ?? null } }
}

function placeValues(shape: PlacedShape, i: number, { x, y }: Point): Unit['byShape'][PlacedShape] {
  if (shape === 'rooms') return { x, y, blocks: starterBlocks(i) }
  if (shape === 'regions') return { x, y, kind: '', art: '', todos: [] }
  return { x, y }
}

interface Point { x: number; y: number }

/** 다섯씩 줄을 바꾸며 지그재그로 늘어놓은 자리. */
function snake(i: number): Point {
  const row = Math.floor(i / 5)
  const column = i % 5
  return { x: (row % 2 ? 4 - column : column) * STEP.x, y: row * STEP.y + (column % 2) * 34 }
}

/** `taken`과 겹치지 않는, `wanted`에서 가장 가까운 자리. */
export function freeSpot(taken: Point[], wanted: Point): Point {
  const grid = 20
  const x = Math.round(wanted.x / grid) * grid
  const y = Math.round(wanted.y / grid) * grid
  const isFree = (at: Point): boolean =>
    !taken.some((other) => Math.abs(other.x - at.x) < CELL.width + 16 && Math.abs(other.y - at.y) < CELL.height + 34)
  for (let ring = 0; ; ring++) {
    for (let i = -ring; i <= ring; i++) {
      for (let j = -ring; j <= ring; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue
        const at = { x: x + i * grid, y: y + j * grid }
        if (isFree(at)) return at
      }
    }
  }
}
