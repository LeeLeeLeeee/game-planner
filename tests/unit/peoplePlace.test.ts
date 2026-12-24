import { describe, expect, it } from 'vitest'
import { addPiece } from '../../src/shared/edit'
import { newPersonSpot, overlapped, spreadPeople } from '../../src/shared/peoplePlace'
import type { Plan } from '../../src/shared/plan'
import { example } from './examples'

const plan = example('rpg')
const grow = (from: Plan, count: number): Plan => Array.from({ length: count }).reduce<Plan>((now) => addPiece(now, 'person').plan, from)
const spots = (p: Plan) => p.story.people.map(({ id, x, y }) => ({ id, x, y }))
const pile = (count: number): Plan => {
  const many = grow(plan, count)
  return { ...many, story: { ...many.story, people: many.story.people.map((one, i) => (i < 2 ? one : { ...one, x: 50 + (i % 3), y: 50 })) } }
}

describe('새 인물의 자리', () => {
  it('마흔 명까지 더해도 겹치지 않고, 이미 놓은 카드는 그대로다', () => {
    const many = grow(plan, 36)
    expect(many.story.people).toHaveLength(40)
    expect(overlapped(many).size).toBe(0)
    expect(spots(many).slice(0, 4)).toEqual(spots(plan))
  })
  it('사람이 아무 데나 놓은 카드도 피하고, 서랍에 든 카드의 자리는 쓴다', () => {
    const first = newPersonSpot({ ...plan, story: { ...plan.story, people: [] } })
    const one = { ...plan.story.people[0], ...first }
    const at = (out: boolean) => newPersonSpot({ ...plan, story: { ...plan.story, people: [{ ...one, out }] } })
    expect(at(false)).not.toEqual(first)
    expect(at(true)).toEqual(first)
  })
})

describe('겹친 것 펴기', () => {
  it('겹친 카드만 옮기고, 다시 눌러도 더 움직이지 않는다', () => {
    const piled = pile(12)
    expect(overlapped(piled).size).toBe(14)
    const spread = spreadPeople(piled)
    expect(overlapped(spread).size).toBe(0)
    // 처음 둘은 겹치지 않았고, 셋째는 겹친 것 가운데 먼저 있던 카드다.
    expect(spots(spread).slice(0, 3)).toEqual(spots(piled).slice(0, 3))
    expect(spreadPeople(spread)).toBe(spread)
  })
})
