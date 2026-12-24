import { describe, expect, it } from 'vitest'
import { blankPlan } from '../../src/shared/blank'
import { findings } from '../../src/shared/checks'
import { takeOut } from '../../src/shared/edit'
import { addLink, removeLink } from '../../src/shared/links'
import { pieceName } from '../../src/shared/pieces'
import { addFlow, flowsOf, freeRuleSpot, growthLine, moveGain, oneSided, turnFlow } from '../../src/shared/rules'
import { example, EXAMPLES } from './examples'

const TODAY = new Date('2026-01-05T00:00')
const flowFindings = (plan: ReturnType<typeof example>): string[] => findings(plan, TODAY).filter((one) => one.id.startsWith('flow:')).map((one) => one.what)

describe('들고 남', () => {
  it('화살표를 잇지 않은 옛 기획에는 새 알림이 없다', () => {
    for (const id of EXAMPLES) {
      expect(flowFindings(example(id))).toEqual([])
      expect(example(id).links.every((link) => !('flow' in link))).toBe(true)
    }
  })
  it('자원이 들어오기만 하면 알리고, 나갈 곳을 이으면 그친다', () => {
    const inOnly = addFlow(example('lantern'), 'y1', 'y2')
    expect(flowFindings(inOnly)).toEqual(['「불씨」가 들어오기만 함'])
    const both = addFlow(inOnly, 'y2', 'y3')
    expect(flowFindings(both)).toEqual([])
    expect(flowFindings(takeOut(both, 'y1'))).toEqual(['「불씨」가 나가기만 함'])
  })
  it('반대로 다시 이으면 양쪽이 되고, 그냥 이은 것은 화살표가 된다', () => {
    const plan = addLink(removeLink(example('shop'), 'y4', 'y6'), 'y4', 'y6', '설비 값')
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
  it('자원이 아닌 규칙은 한쪽뿐이어도 알리지 않는다', () => {
    const plan = addFlow(example('lantern'), 'y2', 'y3')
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
  it('네 장르에서 레벨의 차례대로 처음 얻는 것이 놓이고, 안 정한 성장은 따로 모인다', () => {
    for (const id of EXAMPLES) {
      const plan = example(id)
      const { columns, loose } = growthLine(plan)
      expect(columns).toHaveLength(plan.level.units.filter((unit) => !unit.out).length)
      expect(columns.some((column) => column.gains.length)).toBe(true)
      expect(loose.filter((ref) => ref.kind === 'step')).toHaveLength(plan.rules.steps.length)
    }
  })
  it('얻는 곳을 옮기면 한 곳에만 있고, 되돌려 놓으면 다시 안 정한 것이 된다', () => {
    const plan = example('hunt')
    const [first, second] = plan.level.units
    const moved = moveGain(moveGain(plan, 'g1', first.id), 'g1', second.id)
    expect(moved.level.units.filter((unit) => unit.gains.includes('g1')).map((unit) => unit.id)).toEqual([second.id])
    expect(growthLine(moved).loose.map((ref) => ref.piece.id)).not.toContain('g1')
    expect(moveGain(moved, 'g1', null).level).toEqual(plan.level)
  })
  it('빈 기획에서도 비어 있을 뿐이다', () => {
    expect(growthLine(blankPlan({ first: 'play', text: '', genres: [] }, TODAY)).loose).toEqual([])
  })
})
