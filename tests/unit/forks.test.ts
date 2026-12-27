import { expect, it } from 'vitest'
import { blankPlan } from '../../src/shared/blank'
import { planBrief } from '../../src/shared/brief'
import { findings } from '../../src/shared/checks'
import { addPiece } from '../../src/shared/edit'
import { digest } from '../../src/shared/ideaDigest'
import { stageElements } from '../../src/shared/level'
import { addLink } from '../../src/shared/links'
import { itemsOf } from '../../src/shared/pieces'
import type { Plan } from '../../src/shared/plan'
import { growthLine } from '../../src/shared/rules'
import { example } from './examples'

function puzzle() {
  const blank = blankPlan({ first: 'play', text: '거울을 돌린다', genres: ['puzzle'] }, new Date())
  const tool = addPiece(blank, 'item', { name: '회전 손잡이' })
  const a = addPiece(tool.plan, 'unit', { name: '빛 한 줄' })
  const b = addPiece(a.plan, 'unit', { name: '오른쪽 굽이', gains: [tool.id] })
  const { plan } = addPiece(b.plan, 'unit', { name: '막힌 수로', needs: [tool.id] })
  return { plan, id: tool.id }
}

it('앞에서 얻은 필수 도구만 배운 요소로 적고 순서를 바꾸면 다시 계산한다', () => {
  const { plan, id } = puzzle()
  const before = structuredClone(plan)
  const { text, ids } = digest(plan)
  const number = [...ids].find(([, piece]) => piece === id)?.[0]
  expect(planBrief(plan)).toContain('앞에서 배운 요소: 회전 손잡이')
  expect(text).toContain(`앞에서 배운 요소: [${number}]`)
  expect(plan).toEqual(before)
  plan.level.units.reverse()
  for (const value of [planBrief(plan), digest(plan).text]) expect(value).not.toContain('배운 요소')
})

it('같은 층의 다른 길은 앞에서 배운 것으로 세지 않고 다음 층부터 일부 길과 모든 길을 가른다', () => {
  const { plan, id } = puzzle()
  plan.level.shapes = ['fork', 'stages']
  const [a, b] = plan.level.units
  plan.level.units.forEach((unit, i) => { unit.byShape.fork = { floor: i < 2 ? 0 : 1, odds: 30 } })
  a.gains = [id]
  b.gains = []
  b.needs = [id]
  for (const value of [planBrief(plan), digest(plan).text]) {
    expect(value.match(/일부 길에서만 배운 요소/g)).toHaveLength(1)
    expect(value.indexOf('일부 길에서만 배운 요소')).toBeGreaterThan(value.indexOf('막힌 수로'))
    expect(value).not.toContain('모든 길에서 배운 요소')
  }
  b.gains = [id]
  for (const value of [planBrief(plan), digest(plan).text]) {
    expect(value.match(/모든 길에서 배운 요소/g)).toHaveLength(1)
    expect(value).not.toContain('일부 길에서만 배운 요소')
  }
})

it('성장과 도구를 하나로 세고, 반복 장치와 일부 길의 필수 도구를 함께 보여 준다', () => {
  const { plan, id } = puzzle()
  const step = addPiece(plan, 'step', { name: '회전 손잡이' })
  const mirror = addPiece(step.plan, 'foe', { name: '거울' })
  const linked = addLink(mirror.plan, step.id, id)
  linked.level.shapes = ['fork', 'stages']
  linked.level.units.forEach((unit, i) => {
    unit.byShape.fork = { floor: i < 2 ? 0 : 1, odds: 30 }
    unit.foes = [mirror.id]
  })
  const [, b, c] = linked.level.units
  c.needs.push(step.id)
  const { elementsOf } = stageElements(linked)
  expect(elementsOf(b).fresh).toEqual([id, mirror.id])
  expect(elementsOf(c).learned).toEqual([
    { label: '모든 길에서 배운 요소', ids: [mirror.id] },
    { label: '일부 길에서만 배운 요소', ids: [id] }
  ])
  b.out = true
  expect(stageElements(linked).elementsOf(c).learned).toEqual([{ label: '모든 길에서 배운 요소', ids: [mirror.id] }])
})

function dictionary() {
  const plan = example('rpg')
  plan.level.shapes = ['fork']
  plan.level.units.forEach((unit, i) => { unit.byShape.fork = { floor: [0, 1, 4, 4, 5, 6, 7][i], odds: 30 } })
  return plan
}

const warnings = (plan: Plan, kind: string) => findings(plan, new Date()).filter(({ id }) => id.startsWith(kind + ':'))

it('성장표와 경고는 같은 층, 앞선 갈림길, 적이 시험하는 능력을 똑같이 본다', () => {
  const plan = dictionary()
  const units = plan.level.units
  units[3].needs = ['w3']
  itemsOf(plan, 'foe').find((foe) => foe.id === 'e6')!.tests = 'w7'
  const compare = () => {
    const { columns } = growthLine(plan)
    expect(columns.flatMap(({ unit, missing }) => missing.map(({ piece }) => [unit.id, piece.id])))
      .toEqual(warnings(plan, 'untaught').map(({ id }) => id.split(':').slice(1)))
    return columns
  }
  const columns = compare()
  expect(columns[4].only?.get('w7')).toBe('폐교 운동장')
  expect(columns[5].only?.get('w3')).toBe('안개 염전')
  units[3].gains.push('w3')
  expect(compare()[5].missing.map(({ piece }) => piece.id)).toEqual(['w7'])
  units[2].gains.push('w7')
  expect(compare()[5].missing).toEqual([])
})

it('기획서와 AI 요약은 빈 층을 건너뛰고 갈래를 한 층에 모아 확률과 선택 횟수를 적는다', () => {
  const plan = dictionary()
  const [, , a, b] = plan.level.units
  a.byShape.fork!.odds = 70
  a.byShape.time = { picks: 0 }
  b.byShape.time = { picks: 4 }
  for (const text of [planBrief(plan), digest(plan).text]) {
    expect(text).not.toMatch(/(선택|도구 고르기) [04]회/)
  }
  plan.level.shapes.push('time')
  for (const text of [planBrief(plan), digest(plan).text]) {
    expect(text).toContain('3층: 안개 염전 또는 폐교 운동장 중 하나(70%, 30%)')
    expect(text).toContain('4층: 등대 고개')
    expect(text).toContain('도구 고르기 0회')
    expect(text).toContain('도구 고르기 4회')
    expect(text).not.toMatch(/5(째|\.) 등대 고개/)
  }
})

it('같은 층에서는 센 곳 둘이 이어지지 않고, 앞층에서 쉬는 길로 왔을 때도 연속 난도를 검사한다', () => {
  const plan = dictionary()
  const set = (values: number[]) => plan.level.units.forEach((u, i) => { u.tension = values[i] })
  set([1, 5, 5, 4, 1, 1, 1])
  expect(warnings(plan, 'hard')).toEqual([])
  set([1, 1, 1, 5, 4, 5, 5])
  const hard = warnings(plan, 'hard')
  expect(hard.map(({ id }) => id)).toEqual(['hard:r4'])
  expect(hard[0].why).toContain('폐교 운동장')
  expect(hard[0].why).toContain('굿바위')
  expect(hard[0].why).toContain('외 1개 길')
  expect(hard[0].what).toContain('어느 길로 가도')
})

it('이야기에서 배타적인 두 장면은 비교하지 않고 건너뛴 자리 앞뒤의 역순을 찾는다', () => {
  const plan = dictionary()
  plan.story.scenes = plan.story.scenes.slice(0, 3)
  const [a, b, c] = plan.story.scenes
  a.unit = 'r4'
  b.unit = 'r3'
  c.unit = 'r5'
  expect(warnings(plan, 'order')).toEqual([])
  a.unit = 'r5'
  c.unit = 'r4'
  const order = warnings(plan, 'order')
  expect(order).toHaveLength(1)
  expect(order[0].why).toContain('안개 염전')
  expect(order[0].why).toContain('등대 고개')
  expect(order[0].why).toContain('외 1쌍')
  b.unit = 'r4'
  expect(warnings(plan, 'order')[0].why).toContain('폐교 운동장')
})

it('양쪽에서 얻는 같은 성장과 설비는 갈래마다 한 번씩 보인다', () => {
  const plan = example('shop')
  plan.level.shapes = ['fork']
  plan.level.units.forEach((unit, i) => { unit.byShape.fork = { floor: Math.max(0, i - 1), odds: 30 } })
  const [a, b] = plan.level.units
  a.gains = ['g2', 'i4']
  b.gains = ['i4']
  const first = growthLine(plan).columns.slice(0, 2)
  expect(first.map(({ gains }) => gains.map(({ ref }) => ref.piece.id))).toEqual([['g2'], ['g2']])
  expect(planBrief(plan).match(/처음 얻는 것: 제습기/g)).toHaveLength(2)
})

it('센 곳이 있는 열 층은 한 건으로 묶고 쉬는 층이 끼면 나눈다', () => {
  const plan = dictionary()
  const [unit] = plan.level.units
  plan.level.units = Array.from({ length: 30 }, (_, i) => ({
    ...unit, id: 'u' + i, tension: i % 3 ? 1 : 5, byShape: { fork: { floor: Math.floor(i / 3), odds: 30 } }
  }))
  const hard = warnings(plan, 'hard')
  expect(hard).toHaveLength(1)
  expect(hard[0].what).toContain('일부 길')
  expect(hard[0].why).toContain('외 11960개 길')
  plan.level.units[12].tension = 1
  expect(warnings(plan, 'hard').map((f) => f.id)).toEqual(['hard:u0', 'hard:u15'])
})

it('순서가 뒤집히는 장면 열다섯 쌍은 겹치는 층에서 한 건으로 묶고 떨어진 두 구간은 따로 보인다', () => {
  const plan = dictionary()
  const [unit] = plan.level.units
  const [scene] = plan.story.scenes
  plan.level.units = Array.from({ length: 12 }, (_, i) => ({
    ...unit, id: 'u' + i, byShape: { fork: { floor: i % 6, odds: 30 } }
  }))
  plan.story.scenes = plan.level.units.map((u, i) => ({ ...scene, id: 's' + i, unit: u.id }))
  const order = warnings(plan, 'order')
  expect(order).toHaveLength(1)
  expect(order[0].why).toContain('외 14쌍')
  plan.story.scenes = [1, 0, 5, 4].map((i) => plan.story.scenes[i])
  expect(warnings(plan, 'order')).toHaveLength(2)
})
