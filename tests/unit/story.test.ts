import { describe, expect, it } from 'vitest'
import { findings } from '../../src/shared/checks'
import { addPiece, discard, movePiece } from '../../src/shared/edit'
import { drawer } from '../../src/shared/pieces'
import type { Plan } from '../../src/shared/plan'
import { addPlanter, addSeed, dropSeed, plantIn, seedNeeds } from '../../src/shared/story'
import { example } from './examples'

const plan = example('rpg')
const { scenes } = plan.story
const peak = scenes.find((scene) => scene.kind === 'peak')
const need = peak?.needs[0]
const planter = scenes.find((scene) => need && scene.plants.includes(need))
if (!peak || !need || !planter) throw new Error('보기에 심고 거두는 장면이 없음')

const state = (p: Plan, seed = need) => seedNeeds(p).get(peak.id)?.find((one) => one.seed.id === seed)?.state
const order = (p: Plan) => p.story.scenes.map((scene) => scene.id)

describe('심는 것과 필요한 것', () => {
  it('심는 장면이 앞에 있으면 괜찮고, 뒤로 가면 알린다', () => {
    expect(state(plan)).toBe('ok')
    const late = movePiece(plan, planter.id, null)
    expect(state(late)).toBe('late')
    const found = findings(late, new Date(2026, 0, 1)).find((one) => one.id === `late:${peak.id}:${need}`)
    expect(found).toMatchObject({ piece: planter.id, screen: 'story' })
  })
  it('새로 적은 필요한 것은 심는 장면을 바로 앞에 만들면 풀린다', () => {
    const added = addSeed(plan, peak.id, 'needs')
    expect(state(added.plan, added.id)).toBe('missing')
    const id = `missing:${peak.id}:${added.id}`
    const missing = (p: Plan) => findings(p, new Date(2026, 0, 1)).find((one) => one.id === id)
    expect(missing(added.plan)).toMatchObject({ piece: peak.id, screen: 'story' })
    const made = addPlanter(added.plan, peak.id, added.id)
    expect(missing(made.plan)).toBeUndefined()
    expect(state(made.plan, added.id)).toBe('ok')
    expect(order(made.plan).indexOf(made.id)).toBe(order(made.plan).indexOf(peak.id) - 1)
  })
  it('뒤에 있는 장면이 심게 하면 앞으로 옮겨 온다', () => {
    const added = addSeed(plan, peak.id, 'needs')
    const last = order(plan).at(-1) ?? ''
    expect(state(plantIn(added.plan, last, peak.id, added.id), added.id)).toBe('ok')
  })
  it('다른 장면이 쓰면 남고, 아무도 안 쓰면 서랍에 든다', () => {
    const once = dropSeed(plan, peak.id, 'needs', need)
    expect(drawer(once)).toHaveLength(0)
    expect(drawer(dropSeed(once, planter.id, 'plants', need)).map((ref) => ref.piece.id)).toEqual([need])
  })
  it('적다 만 것은 장면에도 남지 않는다', () => {
    const added = addSeed(plan, peak.id, 'needs')
    expect(discard(added.plan, added.id)).toEqual(plan)
  })
})

it('접어 둔 인물과 이야기는 하나 적으면 펴진다', () => {
  const folded: Plan = { ...plan, folded: ['story', 'people', 'look'] }
  expect(addPiece(folded, 'person').plan.folded).toEqual(['story', 'look'])
  expect(addPiece(folded, 'scene').plan.folded).toEqual(['people', 'look'])
  expect(addPiece(folded, 'law').plan.folded).toEqual(folded.folded)
})
