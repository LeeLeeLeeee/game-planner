import { describe, expect, it } from 'vitest'
import { findings } from '../../src/shared/checks'
import { moveGain } from '../../src/shared/level'
import { itemsOf } from '../../src/shared/pieces'
import type { Plan } from '../../src/shared/plan'
import { example } from './examples'

function fork(plan: Plan, floors: number[]) {
  plan.level.shapes = ['fork']
  plan.level.units.forEach((unit, i) => { unit.byShape.fork = { floor: floors[i], odds: 30 } })
  return plan
}

const dictionary = () => fork(example('rpg'), [0, 1, 2, 2, 3, 4, 5])
const missing = (plan: Plan) => findings(plan, new Date()).filter(({ id }) => id.startsWith('untaught:'))

describe('한 층에 한 곳만 지나는 갈림길', () => {
  it('놓치는 길을 양쪽 다 알리고 갈림길 앞에서 얻으면 경고를 지운다', () => {
    const plan = dictionary()
    const warnings = [
      '안개 염전을 지나면 등대 고개에서 해거름이 없습니다',
      '폐교 운동장을 지나면 굿바위에서 물때가 없습니다'
    ]
    expect(missing(plan).map((f) => f.what)).toEqual(warnings)
    plan.level.units[2].byShape.fork!.odds = 70
    plan.level.units.reverse()
    expect(missing(plan).map((f) => f.what)).toEqual(warnings)
    expect(missing(moveGain(moveGain(plan, 'w7', 'r2'), 'w3', 'r2'))).toEqual([])
  })

  it('같은 층의 다른 곳에서만 얻는 것은 어느 길로 와도 없다. 그 자리에서 얻으면 쓸 수 있다', () => {
    const plan = dictionary()
    plan.level.units[3].needs = ['w3', 'w7']
    expect(missing(plan).filter((f) => f.piece === 'r4')).toMatchObject([
      { id: 'untaught:r4:w3', what: expect.stringContaining('어느 길로 와도'), why: expect.stringContaining('같은 층') }
    ])
  })

  it('여러 층에서 놓치는 길을 세되 적과 지역이 요구하는 같은 낱말은 한 번만 알린다', () => {
    const plan = fork(example('rpg'), [0, 0, 1, 1, 1, 2, 3])
    itemsOf(plan, 'foe').find((foe) => foe.id === 'e6')!.tests = 'w3'
    expect(missing(plan).filter((f) => f.piece === 'r6').map((f) => f.what)).toEqual([
      '선창 마을 → 폐교 운동장을 지나면 굿바위에서 물때가 없습니다 (외 3개 길)'
    ])
    plan.level.units[0].gains.push('w3')
    expect(missing(plan).find((f) => f.piece === 'r6')?.what).toBe(
      '미역 벼랑 → 폐교 운동장을 지나면 굿바위에서 물때가 없습니다 (외 1개 길)'
    )
  })

  it('모든 갈래에 있는 설비는 이어진 성장으로 적어도 다음 층에서 쓸 수 있다', () => {
    const plan = fork(example('shop'), [0, 0, 1, 2, 3, 4, 5, 6, 7])
    const [a, b, c] = plan.level.units
    a.gains.push('g2')
    c.needs.push('g2')
    expect(missing(plan).map((f) => f.id)).toEqual(['untaught:q3:i4'])
    b.gains.push('i4')
    expect(missing(plan)).toEqual([])
  })
})
