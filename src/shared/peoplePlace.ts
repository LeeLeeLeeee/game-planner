import { active } from './pieces'
import type { Person, Plan } from './plan'

// 인물 관계 그림의 자리. 저장하는 값은 바탕 크기의 백분율이고, 바탕이 모자라면 y가 100을 넘어 아래로 넓어진다.

export const PERSON_CARD = { width: 220, height: 58 }
/** 선 가운데에 적는 「어떤 사이」의 크기. */
export const TIE_NOTE = { width: 150, height: 28 }
/** 바탕은 창이 작아도 이보다 줄지 않는다. 이 크기에서 겹치지 않으면 더 큰 창에서도 겹치지 않는다. */
export const SMALLEST = { width: 1120, height: 300 }

type Size = typeof SMALLEST
type Spot = Pick<Person, 'x' | 'y'>

const X_SPOTS = [12.5, 25, 37.5, 50, 62.5, 75, 87.5]
const FIRST_Y = 14
const STEP_Y = 10
/** 새 자리는 카드 사이에 선과 글이 들어갈 틈을 둔다(px). */
const GAP = { width: 20, height: 22 }

/** 카드가 바탕의 왼쪽과 위, 오른쪽으로 나가지 않게 그려지는 자리(px). */
function drawn({ x, y }: Spot, field: Size): Spot {
  const half = { x: PERSON_CARD.width / 2, y: PERSON_CARD.height / 2 }
  return { x: Math.max(half.x, Math.min((x / 100) * field.width, field.width - half.x)), y: Math.max(half.y, (y / 100) * field.height) }
}

function isNear(a: Spot, b: Spot, field: Size, gap: Size = { width: 0, height: 0 }): boolean {
  const [from, to] = [drawn(a, field), drawn(b, field)]
  return Math.abs(from.x - to.x) < PERSON_CARD.width + gap.width && Math.abs(from.y - to.y) < PERSON_CARD.height + gap.height
}

/** 두 인물 사이의 글이 놓이는 자리. 카드가 이 글을 덮거나 글에 덮이지 않게 피한다. */
function noteSpots(plan: Plan, people: Pick<Person, 'id' | 'x' | 'y'>[]): Spot[] {
  const byId = new Map(people.map((one) => [one.id, one]))
  return plan.links.flatMap(({ a, b }) => {
    const [from, to] = [byId.get(a), byId.get(b)]
    return from && to ? [{ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }] : []
  })
}

function isOnNote(spot: Spot, note: Spot): boolean {
  const card = drawn(spot, SMALLEST)
  const at = { x: (note.x / 100) * SMALLEST.width, y: (note.y / 100) * SMALLEST.height }
  return Math.abs(card.x - at.x) < (PERSON_CARD.width + TIE_NOTE.width) / 2 && Math.abs(card.y - at.y) < (PERSON_CARD.height + TIE_NOTE.height) / 2
}

/** 비어 있는 자리. `near`가 있으면 거기서 가장 가까운 곳, 없으면 위에서부터. */
function freeSpot(taken: Spot[], notes: Spot[], near?: Spot): Spot {
  // 가장 아래 카드의 다음 줄까지 보면 빈 자리가 반드시 있다.
  const bottom = Math.max(0, ...[...taken, ...notes].map((spot) => spot.y)) + 40
  const rows = Array.from({ length: Math.ceil(bottom / STEP_Y) + 1 }, (_, i) => FIRST_Y + i * STEP_Y)
  const free = rows.flatMap((y) => X_SPOTS.map((x) => ({ x, y }))).filter((spot) => !taken.some((other) => isNear(spot, other, SMALLEST, GAP)) && !notes.some((note) => isOnNote(spot, note)))
  if (!near) return free[0]
  const from = drawn(near, SMALLEST)
  const far = (spot: Spot): number => {
    const to = drawn(spot, SMALLEST)
    return Math.hypot(to.x - from.x, to.y - from.y)
  }
  return free.reduce((best, spot) => (far(spot) < far(best) ? spot : best))
}

/** 새 인물을 놓을 자리. 이미 있는 카드는 그대로 둔다. */
export function newPersonSpot(plan: Plan): Spot {
  const people = active(plan.story.people)
  return freeSpot(people, noteSpots(plan, people))
}

/** 이 크기의 바탕에서 다른 카드와 겹친 인물. */
export function overlapped(plan: Plan, field: Size = SMALLEST): Set<string> {
  const people = active(plan.story.people)
  return new Set(people.filter((one) => people.some((other) => other !== one && isNear(one, other, field))).map((one) => one.id))
}

/** 겹친 카드만 가까운 빈 자리로 옮긴다. 겹치지 않은 카드와, 겹친 것 가운데 먼저 있던 카드는 그대로다. */
export function spreadPeople(plan: Plan): Plan {
  const crowded = overlapped(plan)
  if (!crowded.size) return plan
  const people = active(plan.story.people)
  const taken = people.filter((one) => !crowded.has(one.id)).map(({ id, x, y }) => ({ id, x, y }))
  const moved = new Map<string, Spot>()
  for (const person of people) {
    if (!crowded.has(person.id)) continue
    const isFree = !taken.some((other) => isNear(person, other, SMALLEST))
    const spot = isFree ? { x: person.x, y: person.y } : freeSpot(taken, noteSpots(plan, taken), person)
    if (!isFree) moved.set(person.id, spot)
    taken.push({ id: person.id, ...spot })
  }
  return { ...plan, story: { ...plan.story, people: plan.story.people.map((one) => ({ ...one, ...moved.get(one.id) })) } }
}
