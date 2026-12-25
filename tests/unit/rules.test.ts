import { describe, expect, it } from 'vitest'
import type { Plan } from '../../src/shared/plan'
import { blankPlan } from '../../src/shared/blank'
import { findings } from '../../src/shared/checks'
import { takeOut } from '../../src/shared/edit'
import { addLink, removeLink } from '../../src/shared/links'
import { pieceName } from '../../src/shared/pieces'
import { addFlow, flowsOf, freeRuleSpot, growthLine, joinSame, maybeSame, moveOpening, oneSided, turnFlow } from '../../src/shared/rules'
import { example, EXAMPLES } from './examples'

const TODAY = new Date('2026-01-05T00:00')
const flowFindings = (plan: ReturnType<typeof example>): string[] => findings(plan, TODAY).filter((one) => one.id.startsWith('flow:')).map((one) => one.what)

/** 화살표도, 성장을 얻는 곳도 없던 때의 기획. */
function old(id: (typeof EXAMPLES)[number]): Plan {
  const plan = example(id)
  const steps = new Set(plan.rules.steps.map((step) => step.id))
  const units = plan.level.units.map((unit) => ({ ...unit, gains: unit.gains.filter((gain) => !steps.has(gain)) }))
  return { ...plan, links: plan.links.map(({ flow: _, ...link }) => link), level: { ...plan.level, units } }
}
const homes = (plan: Plan, id: string): string[] => plan.level.units.filter((unit) => unit.gains.includes(id)).map((unit) => unit.id)
const cards = (plan: Plan): string[] => {
  const { columns, loose } = growthLine(plan)
  return [...columns.flatMap((column) => column.gains), ...loose].map(({ ref }) => pieceName(ref))
}

describe('들고 남', () => {
  it('화살표를 잇지 않은 옛 기획에는 새 알림이 없다', () => {
    for (const id of EXAMPLES) {
      expect(flowFindings(old(id))).toEqual([])
      expect(old(id).links.every((link) => !('flow' in link))).toBe(true)
    }
  })
  it('자원이 들어오기만 하면 알리고, 나갈 곳을 이으면 그친다', () => {
    const inOnly = addFlow(old('lantern'), 'y1', 'y2')
    expect(flowFindings(inOnly)).toEqual(['「불씨」의 사용처가 없음'])
    const both = addFlow(inOnly, 'y2', 'y3')
    expect(flowFindings(both)).toEqual([])
    expect(flowFindings(takeOut(both, 'y1'))).toEqual(['「불씨」의 획득처가 없음'])
  })
  it('반대로 다시 이으면 양쪽이 되고, 그냥 이은 것은 화살표가 된다', () => {
    const plan = addLink(removeLink(old('shop'), 'y4', 'y6'), 'y4', 'y6', '설비 값')
    const count = plan.links.length
    const one = addFlow(plan, 'y4', 'y6')
    expect(one.links).toHaveLength(count)
    const link = one.links.at(-1)
    expect(link).toMatchObject({ a: 'y4', b: 'y6', flow: 'to', note: '설비 값' })
    const both = addFlow(one, 'y6', 'y4')
    expect(flowsOf(both, 'y4').in.map(pieceName)).toEqual(['설비 들이기'])
    expect(flowsOf(both, 'y4').out.map(pieceName)).toEqual(['설비 들이기'])
    expect(turnFlow(one, link?.id ?? '').links.at(-1)).toMatchObject({ a: 'y6', b: 'y4', flow: 'to' })
  })
  it('보기 게임의 규칙 사이는 모두 얼마나인지 적힌 화살표이고, 한쪽뿐인 자원이 없다', () => {
    for (const id of EXAMPLES) {
      const plan = example(id)
      const systems = new Set(plan.rules.systems.map((system) => system.id))
      const between = plan.links.filter((link) => systems.has(link.a) && systems.has(link.b))
      expect(between.every((link) => link.flow && link.note)).toBe(true)
      for (const system of plan.rules.systems.filter((one) => one.kind === 'resource')) {
        const flows = flowsOf(plan, system.id)
        expect([system.name, flows.in.length > 0, flows.out.length > 0]).toEqual([system.name, true, true])
      }
    }
  })
  it('자원이 아닌 규칙은 한쪽뿐이어도 알리지 않는다', () => {
    const plan = addFlow(old('lantern'), 'y2', 'y3')
    const growth = plan.rules.systems.find((system) => system.id === 'y3')
    expect(growth && oneSided(plan, growth)).toBeNull()
  })
  it('새 규칙 열둘은 서로 겹치지 않는다', () => {
    const spots: { x: number; y: number }[] = []
    for (let i = 0; i < 12; i++) spots.push(freeRuleSpot(spots))
    expect(new Set(spots.map(({ x, y }) => `${x},${y}`)).size).toBe(12)
  })
})

describe('성장의 줄', () => {
  it('보기 게임 넷에서 레벨의 차례대로 처음 얻는 것이 놓이고, 모두 언제인지 정해져 있다', () => {
    for (const id of EXAMPLES) {
      const plan = example(id)
      const { columns, loose } = growthLine(plan)
      expect(columns).toHaveLength(plan.level.units.length)
      expect(loose).toEqual([])
    }
  })
  it('이어진 성장과 행동, 아이템은 한 번만 나오고 정한 것으로 센다', () => {
    for (const id of ['lantern', 'shop'] as const) {
      const names = cards(old(id))
      expect(new Set(names).size).toBe(names.length)
    }
    expect(growthLine(old('lantern')).loose.map(({ ref }) => ref.piece.id)).toEqual(['g2'])
    expect(growthLine(old('shop')).loose.map(({ ref }) => ref.piece.id)).toEqual(['g1'])
  })
  it('이름만 같으면 그대로 두고, 합치면 하나가 된다', () => {
    const apart = removeLink(old('lantern'), 'g1', 'lamp')
    expect(cards(apart).filter((name) => name === '등불 던지기')).toHaveLength(2)
    expect(maybeSame(apart, 'g1')?.piece.id).toBe('lamp')
    const joined = joinSame(apart, 'g1', 'lamp')
    expect(cards(joined).filter((name) => name === '등불 던지기')).toHaveLength(1)
    expect(maybeSame(joined, 'g1')).toBeNull()
    expect(homes(joined, 'lamp')).toEqual(['tower'])
  })
  it('성장만 놓여 있던 것을 합치면 그 자리를 아이템이 이어받는다', () => {
    const apart = moveOpening(moveOpening(removeLink(old('lantern'), 'g1', 'lamp'), 'lamp', null), 'g1', 'gate')
    const joined = joinSame(apart, 'g1', 'lamp')
    expect([homes(joined, 'lamp'), homes(joined, 'g1')]).toEqual([['gate'], []])
  })
  it('하나로 보이는 것을 옮기면 행동의 얻는 곳이 바뀐다', () => {
    const moved = moveOpening(example('lantern'), 'g3', 'hall')
    expect([homes(moved, 'wall'), homes(moved, 'g3')]).toEqual([['hall'], []])
    expect(growthLine(moveOpening(moved, 'g3', null)).loose.map(({ ref, same }) => [ref.piece.id, same?.piece.id])).toEqual([['g3', 'wall']])
  })
  it('이어져 있어도 이름이 다르면 따로 보인다', () => {
    expect(growthLine(old('hunt')).loose.map(({ same }) => same)).toEqual([null, null, null, null, null])
  })
  it('빈 기획에서도 비어 있을 뿐이다', () => {
    expect(growthLine(blankPlan({ first: 'play', text: '', genres: [] }, TODAY)).loose).toEqual([])
  })
})
