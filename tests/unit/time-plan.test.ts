import { expect, it } from 'vitest'
import { planBrief } from '../../src/shared/brief'
import { findings } from '../../src/shared/checks'
import { joinCell } from '../../src/shared/intro'
import type { Plan } from '../../src/shared/plan'
import { growthLine } from '../../src/shared/rules'
import { example } from './examples'

function shorter() {
  const plan = example('hunt')
  plan.level.units.forEach((unit, i) => { unit.minutes = [1.5, 1.5, 2, 1, 1.5, 2, 2, 2, 1.5][i] })
  return plan
}

const times = (plan: Plan) => findings(plan, new Date()).filter(({ id }) => /^(win|step)-time:/.test(id))

it('20분에서 15분으로 줄이면 승리 조건과 어긋난 성장 시점 둘을 알리고 직접 고치면 사라진다', () => {
  const plan = shorter()
  const before = structuredClone(plan)
  expect(times(plan).map(({ screen, piece }) => [screen, piece])).toEqual([['rules', 'y6'], ['rules', 'g2'], ['rules', 'g3']])
  expect(times(plan)[0].why).toMatch(/15분.*20분/)
  expect(growthLine(plan).columns.flatMap(({ gains }) => gains.map((gain) => gain.outside).filter(Boolean))).toEqual(['3~5분', '7분 30초~9분 30초'])
  expect(plan).toEqual(before)
  plan.rules.systems[5].line = '15분을 버티면 이긴다'
  plan.rules.steps[1].at = '4분'
  plan.rules.steps[2].at = '9분'
  expect(times(plan)).toEqual([])
})

it('한 판이 길어졌을 때도 명시한 생존 시간을 다시 확인하되 중간 목표는 남긴다', () => {
  const plan = example('hunt')
  plan.level.units[0].minutes += 1
  expect(times(plan).map((one) => one.piece)).toEqual(['y6'])
  plan.rules.systems[5].line = '10분에 문을 열고 21분 동안 생존한다'
  expect(times(plan)).toEqual([])
})

it('구간 양 끝을 포함하고 분이 아닌 시점과 다른 모양은 검사하지 않는다', () => {
  const plan = shorter()
  plan.rules.steps[1].at = '3분'
  plan.rules.steps[2].at = '9.5 분'
  plan.rules.steps[4].at = '두 번째 보스 뒤'
  plan.rules.systems[5].line = '3분마다 나타나는 적을 모두 잡는다'
  expect(times(plan)).toEqual([])
  plan.rules.steps[2].at = '7.4분'
  expect(times(plan).map((one) => one.piece)).toEqual(['g3'])
  plan.level.shapes = ['days', 'time']
  expect(times(plan)).toEqual([])
  expect(growthLine(plan).columns.some(({ gains }) => gains.some((gain) => gain.outside))).toBe(false)
})

it('한 판의 시간 기획서에 구간별 선택 횟수를 0회까지 적는다', () => {
  const plan = example('hunt')
  const before = planBrief(plan)
  plan.level.units[3].byShape.time = { picks: 0 }
  const after = planBrief(plan)
  expect(before).toMatch(/### 4\. 승강기 점검[^#]*도구 고르기 1회/)
  expect(after).toMatch(/### 4\. 승강기 점검[^#]*도구 고르기 0회/)
  expect(after.match(/도구 고르기 \d+회/g)).toHaveLength(9)
  expect(planBrief(example('shop'))).not.toContain('도구 고르기')
})

it('재미 루프에서 규칙을 옮긴 칸과 전체 연결을 구별하고 방향과 메모를 보존한다', () => {
  const gain = joinCell(example('shop'), { loop: 'lp1', part: 'gain' }, 'y5')
  expect(planBrief(gain)).toContain('하루 · 약속한 날에 돌려준다 → 단골')
  const change = joinCell(gain, { loop: 'lp1', part: 'change' }, 'y5')
  expect(planBrief(change)).toContain('하루 · 손님이 한마디 더 한다 → 단골')
  expect(planBrief(change)).toContain('하루 전체 → 약속한 날')
  const link = change.links.find(({ a, b }) => a === 'lp1' && b === 'y5')!
  Object.assign(link, { a: 'y5', b: 'lp1', flow: 'both', note: '두 번째부터' })
  expect(planBrief(change)).toContain('단골 ↔ 하루 · 손님이 한마디 더 한다: 두 번째부터')
})
