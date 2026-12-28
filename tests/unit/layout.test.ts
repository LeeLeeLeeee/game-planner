import { describe, expect, it } from 'vitest'
import { besideSpot } from '../../src/renderer/detail/besideSpot'
import { fitView, gapLine } from '../../src/renderer/level/view'
import { columnsOf, hardRuns, tensionAt, tensionY, tickStep } from '../../src/renderer/score/layout'
import { dropBefore } from '../../src/renderer/ui/useReorder'

const box = { left: 100, right: 500, top: 20, bottom: 120 }

describe('화면의 자리 계산', () => {
  it('긴장의 높이는 다시 읽어도 같고 1~5를 넘지 않는다', () => {
    for (const tension of [1, 2, 3, 4, 5]) expect(tensionAt(tensionY(tension, box), box)).toBe(tension)
    expect(tensionAt(-999, box)).toBe(5)
    expect(tensionAt(999, box)).toBe(1)
  })
  it('시간이 있으면 그 비율로 칸을 나눈다', () => {
    expect(columnsOf(['a', 'b'], box, [1, 3]).map(({ x, width }) => [x, width])).toEqual([[100, 100], [200, 300]])
  })
  it('아주 긴 게임도 한 시간마다 눈금을 그리지 않는다', () => {
    expect(tickStep(120)).toBe(60)
    expect(6000000 / tickStep(6000000)).toBeLessThanOrEqual(24)
  })
  it('어려운 곳이 셋 이어질 때만 알린다', () => {
    expect([...hardRuns([4, 5, 3, 4, 4, 5])]).toEqual([3, 4, 5])
  })
  it('뒤로 끌면 뒤에, 앞으로 끌면 앞에 놓는다', () => {
    const ids = ['a', 'b', 'c']
    expect(dropBefore(ids, 'a', 'b')).toBe('c')
    expect(dropBefore(ids, 'a', 'c')).toBeNull()
    expect(dropBefore(ids, 'c', 'a')).toBe('a')
    expect(dropBefore(ids, 'a', 'a')).toBeUndefined()
  })
  it('방을 모두 화면 안에 넣고, 문의 선은 방 사이에만 긋는다', () => {
    const card = { width: 100, height: 50 }
    const view = fitView([{ x: -500, y: 0 }, { x: 900, y: 400 }], card, { width: 800, height: 400 })
    expect(-500 * view.scale + view.left).toBeGreaterThanOrEqual(0)
    expect(1000 * view.scale + view.left).toBeLessThanOrEqual(800)
    expect(gapLine({ x: 0, y: 0 }, { x: 200, y: 0 }, card)).toMatchObject({ x1: 100, x2: 200, x: 150 })
  })
  it('옆 창은 조각을 가리지 않고, 오른쪽이 좁으면 왼쪽에 뜬다', () => {
    const at = { left: 900, right: 980, top: 300, bottom: 320 }
    expect(besideSpot(at, { width: 278, height: 200 }, { width: 1000, height: 800, top: 60 }).left + 278).toBeLessThan(900)
  })
  it('옆 창은 양옆이 모두 좁으면 넓은 위나 아래에서 높이를 줄인다', () => {
    const at = { left: 50, right: 950, top: 300, bottom: 400 }
    const spot = besideSpot(at, { width: 278, height: 600 }, { width: 1000, height: 800, top: 60 })
    expect(spot.top).toBeGreaterThan(400)
    expect(spot.top + spot.maxHeight).toBeLessThan(800)
  })
})
