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

it('구간 양 끝을 포함하고 숫자가 아닌 시점과 다른 모양은 검사하지 않는다', () => {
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

function lighthouse() {
  const plan = example('hunt')
  plan.level.units = plan.level.units.slice(0, 3)
  for (const unit of plan.level.units) unit.minutes = 0.5
  for (const step of plan.rules.steps) step.at = ''
  plan.rules.systems[5].line = '1분 30초 동안 생존하면 승리'
  return plan
}

it.each([
  ['1.75분', '1.7분'], ['1분 45초', '1분42초'], ['105초', '102 초'], ['1:45', '01:42']
])('승리 %s와 해금 %s를 한 판과 구간에 맞춰 검사한다', (win, at) => {
  const plan = lighthouse()
  plan.rules.systems[5].line = win + ' 동안 생존하면 승리'
  plan.rules.steps[1].at = at
  const before = structuredClone(plan)
  expect(times(plan).map(({ piece }) => piece)).toEqual(['y6', 'g2'])
  expect(times(plan)[0].why).toContain('1분 30초')
  expect(times(plan)[1].why).toContain(at)
  expect(plan).toEqual(before)
})

it('시작과 끝은 포함하고, 짧은 생존 조건과 뒤늦은 승리 시점도 찾는다', () => {
  const plan = lighthouse()
  plan.rules.systems[5].line = '1.03분 동안 생존'
  plan.rules.steps[1].at = '61.8초'
  plan.level.units[2].minutes = 0.03
  expect(times(plan)).toEqual([])
  plan.level.units[2].minutes = 0.5
  plan.rules.systems[5].line = '1:30까지 생존'
  for (const at of ['60초', '1:30', '1분30초', '1.5분']) {
    plan.rules.steps[1].at = at
    expect(times(plan)).toEqual([])
  }
  plan.rules.systems[5].name = '구조선 도착 1:45'
  expect(times(plan).map((one) => one.field)).toEqual(['name'])
  plan.rules.systems[5].name = '구조선 도착'
  for (const line of ['1:29까지 생존', '89초를 버틴다', '1분 31초에 승리', '1:31', '승리: 1:45', '30초마다 문이 열리고 105초에 승리']) {
    plan.rules.systems[5].line = line
    expect(times(plan), line).toHaveLength(1)
  }
})

it('옛 0.83분은 화면에 50초로 보이므로 50초와 다르다고 하지 않는다', () => {
  const plan = lighthouse()
  plan.level.units = plan.level.units.slice(0, 1)
  plan.level.units[0].minutes = 0.83
  plan.level.units[0].gains = plan.rules.steps.map((step) => step.id)
  plan.rules.systems[5].line = '50초 동안 생존하면 승리'
  plan.rules.steps[1].at = '50초'
  expect(times(plan)).toEqual([])
  plan.rules.systems[5].line = '51초 동안 생존하면 승리'
  expect(times(plan)).toHaveLength(1)
  expect(plan.level.units[0].minutes).toBe(0.83)
})

it('주기, 지속 시간, 남은 시간, 범위, 게임 속 시각은 한 판의 시점으로 보지 않는다', () => {
  const plan = lighthouse()
  for (const text of [
    '30초마다', '매 2분', '2분 간격', '남은 시간: 2분', '하루 = 3분', '2분에서 3분', '2분마다 적을 처치',
    '10초 동안', '2분 동안 보호막 유지', '종료 10초 전', '종료 2분 전', '남은 시간 2분',
    '남은 시간은 2분', '종료까지 105초', '등장 주기: 2분', '발동 간격 1:45', '보호막 지속 시간 105초', '길이 120초',
    '60~90초', '60초 ~ 120초', '2분~3분', '1:00–2:00', '1분부터 2분까지', '하루가 3분', '오후 3:00', '게임 내 2분',
    '게임 내 하루는 실제 3분', '게임 시간 3:00', '매일 3:00에 승리', '1:60', '1:02:03', '1시간 2분', '1분 90초', '2:1로 승리', '두 번째 보스 뒤'
  ]) {
    plan.rules.systems[5].line = text
    plan.rules.steps[1].at = text
    expect(times(plan), text).toEqual([])
  }
})

it('농장의 하루가 3분이어도 한 판의 시간보다 하루와 계절이 먼저면 비교하지 않는다', () => {
  const plan = lighthouse()
  plan.genres = ['farming', 'survivors']
  plan.level.shapes = ['days', 'time']
  plan.rules.systems[5].line = '3분을 버티면 이긴다'
  plan.rules.steps[1].at = '2:00'
  expect(times(plan)).toEqual([])
  expect(growthLine(plan).columns.flatMap(({ gains }) => gains.filter((gain) => gain.outside))).toEqual([])
})
