import { expect, it } from 'vitest'
import { findings } from '../../src/shared/checks'
import type { Plan } from '../../src/shared/plan'
import { seedNeeds } from '../../src/shared/story'
import { example } from './examples'

function hotel() {
  const plan = example('rpg')
  plan.level.shapes = ['fork']
  plan.level.units = plan.level.units.slice(0, 4).map((unit, i) => ({
    ...unit, name: ['로비', '시계실', '주방', '옥상'][i], byShape: { fork: { floor: [0, 1, 1, 2][i], odds: 50 } }
  }))
  const [intro, plant, other, end] = plan.story.scenes
  plan.story.scenes = [
    { ...intro, unit: 'r1' }, { ...plant, unit: 'r2' }, { ...other, unit: 'r3', plants: [] },
    { ...end, unit: 'r4', needs: ['seed-name'] }
  ]
  return plan
}

const need = (p: Plan) => seedNeeds(p).get(p.story.scenes[3].id)?.[0]
const gaps = (p: Plan) => findings(p, new Date()).filter((item) => item.id.startsWith('route:'))

it('한쪽에만 심으면 필요한 장면과 검토에 놓치는 길이 뜨고, 양쪽 또는 공통 장면에 심으면 사라진다', () => {
  const p = hotel()
  expect(need(p)).toMatchObject({ state: 'route', route: '주방 → 옥상' })
  expect(gaps(p)).toMatchObject([{ piece: p.story.scenes[3].id, screen: 'story', why: expect.stringContaining('주방 → 옥상') }])
  p.story.scenes[2].plants = ['seed-name']
  expect(need(p)?.state).toBe('ok')
  expect(gaps(p)).toEqual([])
  p.story.scenes[2].plants = []
  p.story.scenes[0].plants = ['seed-name']
  expect(need(p)?.state).toBe('ok')
})

it('같은 층의 다른 방은 앞서지 않는다. 같은 방은 장면 순서로 본다', () => {
  const p = hotel()
  p.story.scenes[3].unit = 'r3'
  expect(need(p)).toMatchObject({ state: 'route', route: '주방' })
  p.story.scenes[3].unit = 'r2'
  expect(need(p)?.state).toBe('ok')
  p.story.scenes[1].plants = []
  p.story.scenes.push({ ...p.story.scenes[1], id: 'after', plants: ['seed-name'] })
  expect(need(p)?.state).toBe('late')
})

it('위치 미정은 놓친 길로 세지 않고, 한 줄 기획은 기존 순서를 따른다', () => {
  const p = hotel()
  p.story.scenes[2].unit = null
  p.story.scenes[2].plants = ['seed-name']
  expect(gaps(p)).toEqual([])
  expect(need(p)?.state).toBe('unplaced')
  p.story.scenes[2].plants = []
  p.story.scenes[3].unit = null
  expect(gaps(p)).toEqual([])
  p.story.scenes[3].unit = 'r4'
  p.level.shapes = ['regions']
  expect(need(p)?.state).toBe('ok')
})

it('80층의 갈래 조합을 펼치지 않고 한 길을 찾는다', () => {
  const p = hotel()
  const [, a, b, end] = p.level.units
  end.byShape.fork!.floor = 81
  for (let floor = 2; floor <= 80; floor++) {
    for (const unit of [a, b]) p.level.units.push({ ...unit, id: unit.id + '-' + floor, byShape: { fork: { floor, odds: 50 } } })
  }
  expect(need(p)?.state).toBe('route')
  expect(gaps(p)).toHaveLength(1)
})

it('이어진 방은 되돌아갈 수 있어도 복선 없이 갈 수 있는 실제 길만 예로 든다', () => {
  const p = hotel()
  p.level.shapes = ['rooms']
  p.level.start = 'r1'
  p.level.doors = [['r1', 'r2'], ['r2', 'r4'], ['r1', 'r3'], ['r3', 'r4']].map(([a, b]) => ({ id: a + b, a, b, need: null }))
  expect(need(p)).toMatchObject({ state: 'route', route: '로비 → 주방 → 옥상' })
  p.level.doors[3].need = 'w5'
  expect(gaps(p)).toEqual([])
  p.level.doors[3].opens = 'key'
  expect(gaps(p)).toEqual([])
  p.level.doors[3] = { ...p.level.doors[3], a: 'r4', b: 'r3' }
  expect(gaps(p)).toHaveLength(1)
  p.level.doors.pop()
  expect(gaps(p)).toEqual([])
})

it('서로 다른 두 층에 심으면 양쪽에서 놓치는 길을 이으며, 다음 층에 전부 심으면 해결된다', () => {
  const p = hotel()
  const [, a, b, end] = p.level.units
  end.byShape.fork!.floor = 3
  p.level.units.push({ ...a, id: 'desk', name: '안내소', byShape: { fork: { floor: 2, odds: 30 } } },
    { ...b, id: 'bar', name: '찻집', byShape: { fork: { floor: 2, odds: 70 } } })
  const plant = p.story.scenes[1]
  p.story.scenes.splice(3, 0, { ...plant, id: 'notice', unit: 'desk' })
  expect(gaps(p)[0]?.why).toContain('주방 → 찻집 → 옥상')
  p.story.scenes.splice(4, 0, { ...plant, id: 'receipt', unit: 'bar' })
  expect(gaps(p)).toEqual([])
})

it('한 줄로 이어진 방에서는 이야기의 앞뒤 판정을 바꾸지 않는다', () => {
  const p = hotel()
  p.level.shapes = ['rooms']
  p.level.start = 'r1'
  p.level.doors = [['r1', 'r2'], ['r2', 'r3'], ['r3', 'r4']].map(([a, b]) => ({ id: a + b, a, b, need: null }))
  p.story.scenes[1].unit = null
  expect(need(p)?.state).toBe('ok')
})

it('되돌아가는 길이 많이 얽혀도 방문 순서를 나열하지 않는다', () => {
  const p = hotel()
  p.level.shapes = ['rooms']
  p.level.start = 'r1'
  const unit = p.level.units[2]
  for (let i = 0; i < 60; i++) p.level.units.push({ ...unit, id: 'hall' + i })
  p.level.doors = p.level.units.flatMap(({ id: a }, i) => p.level.units.slice(i + 1).map(({ id: b }) => ({ id: a + '-' + b, a, b, need: null })))
  expect(need(p)?.route).toBe('로비 → 옥상')
})

it('가는 길에서 직접 얻는 열쇠만 잠긴 문에 쓴다', () => {
  const p = hotel()
  p.level.shapes = ['rooms']
  p.level.start = 'r1'
  p.level.doors = [
    { id: 'clock', a: 'r1', b: 'r2', need: null },
    { id: 'kitchen', a: 'r1', b: 'r3', need: null },
    { id: 'roof', a: 'r3', b: 'r4', need: 'w5' }
  ]
  for (const unit of p.level.units) unit.gains = []
  p.level.units[1].gains = ['w5']
  expect(gaps(p)).toEqual([])
  p.level.units[2].gains = ['w5']
  expect(need(p)?.route).toBe('로비 → 주방 → 옥상')
})
