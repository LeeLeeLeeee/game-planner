import { describe, expect, it } from 'vitest'
import { enlarged, heroPercentOf, heroPixels, hudRows, keyClashes, offScreen, placedActions, putOnScreen, shapeOf, snapSpot, spotOf, stepSize, tempoAt, tempoPlace, tempoRows } from '../../src/shared/look'
import { active, updatePiece } from '../../src/shared/pieces'
import { planBrief } from '../../src/shared/brief'
import { example, EXAMPLES } from './examples'

describe('화면 크기', () => {
  it('같은 모양 안에서 한 단계씩 바뀌고, 끝에서는 멈춘다', () => {
    expect(stepSize({ width: 640, height: 360 }, 1)).toEqual({ width: 960, height: 540 })
    expect(stepSize({ width: 320, height: 180 }, -3)).toEqual({ width: 320, height: 180 })
    expect(shapeOf({ width: 360, height: 640 }).id).toBe('tall')
    expect(stepSize({ width: 640, height: 480 }, -1)).toEqual({ width: 512, height: 384 })
  })
  it('정수로 안 커지는 크기를 가려낸다', () => {
    expect(enlarged({ width: 480, height: 270 })).toMatchObject({ times: 4, isEven: true })
    expect(enlarged({ width: 400, height: 300 })).toMatchObject({ times: 3.6, isEven: false })
    expect(enlarged({ width: 360, height: 640 })).toMatchObject({ times: 3, isEven: true, on: '휴대폰' })
  })
  it('주인공 키는 점의 수로 바꿨다 되돌려도 같다', () => {
    for (const height of [180, 270, 540]) for (const pixels of [16, 33, 80]) expect(heroPixels(height, heroPercentOf(height, pixels))).toBe(pixels)
  })
})

describe('옛 기획', () => {
  it('새 칸이 없으면 기획 글에 새 줄이 생기지 않는다', () => {
    for (const id of EXAMPLES) {
      const plan = example(id)
      expect(plan.look.hud).toEqual([])
      expect(plan.look.actions.every((action) => action.pad === null)).toBe(true)
      expect(planBrief(plan)).not.toMatch(/HUD|패드/)
    }
  })
})

describe('조작', () => {
  it('손으로 적은 키 이름도 그림의 자리를 찾는다', () => {
    expect(spotOf('key', 'space')).toBe('Space')
    expect(spotOf('key', '왼쪽 클릭')).toBe('마우스 왼쪽')
    expect(spotOf('key', 'F13')).toBeNull()
    expect(spotOf('pad', 'a')).toBe('A')
  })
  it('보기 기획의 키는 모두 그림에 있고 겹치지 않는다', () => {
    for (const id of EXAMPLES) {
      expect(placedActions(example(id), 'key').elsewhere).toEqual([])
      expect(keyClashes(example(id), 'key')).toEqual([])
    }
  })
  it('같은 키 둘과, 묶음 속의 키를 겹친 것으로 본다', () => {
    const plan = example('lantern')
    expect(keyClashes(updatePiece(plan, 'action', 'roll', { key: 'z' }), 'key')).toMatchObject([{ spot: 'Z', actions: [{ id: 'cut' }, { id: 'roll' }] }])
    const wasd = updatePiece(updatePiece(plan, 'action', 'run', { key: 'WASD' }), 'action', 'roll', { key: 'A' })
    expect(keyClashes(wasd, 'key')).toMatchObject([{ spot: 'WASD' }])
    expect(keyClashes(wasd, 'pad')).toEqual([])
  })
})

describe('화면에 늘 보이는 것', () => {
  it('규칙을 놓으면 이름을 가져와 잇고, 놓을 것에서 빠진다', () => {
    const plan = example('hunt')
    const [rule] = offScreen(plan)
    const { plan: next, id } = putOnScreen(plan, rule.piece.id, 98, 3)
    expect(active(next.look.hud)).toMatchObject([{ id, x: 100, y: 0 }])
    expect(offScreen(next).map((ref) => ref.piece.id)).not.toContain(rule.piece.id)
    expect(snapSpot(30, 47)).toEqual({ x: 30, y: 50 })
  })
  it('같은 구석이면 줄을 나눈다', () => {
    const plan = example('hunt')
    const rules = offScreen(plan)
    const both = putOnScreen(putOnScreen(plan, rules[0].piece.id, 0, 0).plan, rules[1].piece.id, 0, 0).plan
    const list = [...both.look.hud, { ...both.look.hud[0], id: 'third' }]
    const heights = [24, 34, 24]
    expect([...hudRows(list, heights).values()]).toEqual([0, 30, 70])
    expect([...hudRows(list.map((one) => ({ ...one, y: 100 })), heights).values()]).toEqual([0, -30, -70])
    expect([...hudRows(list.map((one) => ({ ...one, y: 50 })), heights).values()]).toEqual([0, 35, 70])
  })
})

describe('음악의 빠르기', () => {
  it('자리와 빠르기를 오가고, 가까우면 줄을 나눈다', () => {
    for (const tempo of [30, 32, 40, 97, 180, 200, 240]) expect(tempoAt(tempoPlace(tempo))).toBe(tempo)
    const rows = tempoRows([{ id: 'a', tempo: 60 }, { id: 'b', tempo: 66 }, { id: 'c', tempo: 170 }], 0.2)
    expect([rows.get('a'), rows.get('b'), rows.get('c')]).toEqual([0, 1, 0])
  })
})
