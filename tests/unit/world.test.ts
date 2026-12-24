import { describe, expect, it } from 'vitest'
import { blankPlan } from '../../src/shared/blank'
import { takeOut } from '../../src/shared/edit'
import { connections } from '../../src/shared/links'
import { activePieces } from '../../src/shared/pieces'
import { cutWorld, joinedTo, joinWorld, trayGroups } from '../../src/shared/world'
import { example } from './examples'

const plan = example('rpg')
const [law] = plan.world.laws
const [place, otherPlace] = plan.world.places
const unit = plan.level.units.find((one) => !one.place)
if (!unit) throw new Error('장소 없는 단위가 보기에 없음')

describe('세계관에서 잇고 끊기', () => {
  it('규칙에 이은 것은 양쪽에서 보이고 끊으면 처음과 같다', () => {
    const joined = joinWorld(plan, law.id, unit.id)
    expect(connections(joined).get(unit.id)?.has(law.id)).toBe(true)
    expect(cutWorld(joined, law.id, unit.id)).toEqual(plan)
  })
  it('장소에 놓은 단위는 그 장소에서 일어나고, 다른 장소에 놓으면 옮겨 간다', () => {
    const at = (p: typeof plan) => p.level.units.find((one) => one.id === unit.id)?.place
    const placed = joinWorld(plan, place.id, unit.id)
    expect(at(placed)).toBe(place.id)
    expect(placed.links).toBe(plan.links)
    expect(at(joinWorld(placed, otherPlace.id, unit.id))).toBe(otherPlace.id)
    expect(at(cutWorld(placed, place.id, unit.id))).toBeNull()
  })
})

describe('이을 것의 목록', () => {
  const names = (p: typeof plan, side: 'loose' | 'used') => trayGroups(p, connections(p), 'law').flatMap((group) => group[side].map((ref) => ref.piece.id))
  it('이으면 「이미 이어진 것」으로 옮겨 가고, 그 규칙을 빼면 돌아온다', () => {
    expect(names(plan, 'loose')).toContain(unit.id)
    const joined = joinWorld(plan, law.id, unit.id)
    expect(names(joined, 'loose')).not.toContain(unit.id)
    expect(names(joined, 'used')).toContain(unit.id)
    expect(names(takeOut(joined, law.id), 'loose')).toContain(unit.id)
  })
  it('장소에는 레벨의 단위만 나온다', () => {
    const groups = trayGroups(plan, connections(plan), 'place')
    expect(groups.map((group) => group.key)).toEqual(['unit'])
  })
  it('접은 이야기의 장면은 나오지 않는다', () => {
    const folded = { ...plan, folded: ['story' as const] }
    expect(trayGroups(folded, connections(folded), 'law').some((group) => group.key === 'scene')).toBe(false)
  })
  it('아직 안 적은 빈 조각은 나오지 않는다', () => {
    const blank = blankPlan({ first: 'play', text: '', genres: [] }, new Date())
    expect(trayGroups(blank, connections(blank), 'law')).toEqual([])
  })
  it('뺀 것은 이어진 것에 나오지 않는다', () => {
    const [first] = joinedTo(activePieces(plan), connections(plan), law.id)
    const out = takeOut(plan, first.piece.id)
    expect(joinedTo(activePieces(out), connections(out), law.id).map((ref) => ref.piece.id)).not.toContain(first.piece.id)
  })
})
