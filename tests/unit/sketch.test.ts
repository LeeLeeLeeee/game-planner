import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { libraryProblem } from '../../src/main/game/readLibrary'
import { newGoal } from '../../src/shared/goal'
import { connections } from '../../src/shared/links'
import { updatePiece } from '../../src/shared/pieces'
import { parsePlan } from '../../src/shared/plan'
import { setShapes } from '../../src/shared/shapes'
import { blockBetween, drawnBlocks, fitBlock, moveBlock, resizeBlock } from '../../src/shared/sketch'
import { example, EXAMPLES } from './examples'
import { tempFolder } from './linkFixtures'

describe('방 스케치', () => {
  it('어느 쪽으로 끌어도 두 칸을 덮는 네모가 된다', () => {
    expect(blockBetween({ x: 10, y: 20 }, { x: 4, y: 22 })).toEqual([4, 20, 7, 3])
    expect(blockBetween({ x: 5, y: 5 }, { x: 5, y: 5 })).toEqual([5, 5, 1, 1])
  })
  it('옮기거나 키워도 판을 벗어나지 않는다', () => {
    expect(moveBlock([80, 50, 10, 3], 30, 30)).toEqual([86, 51, 10, 3])
    expect(moveBlock([3, 3, 10, 3], -9, -9)).toEqual([0, 0, 10, 3])
    expect(resizeBlock([80, 50, 10, 3], 30, 30)).toEqual([80, 50, 16, 4])
    expect(resizeBlock([80, 50, 10, 3], -30, -30)).toEqual([80, 50, 1, 1])
    expect(fitBlock([96, 0, 4, 4])).toBeNull()
  })
  it('앱이 처음 넣는 그림은 어느 차례의 방이든 그린 것으로 세지 않는다', () => {
    const plan = setShapes(example('hunt'), ['rooms'])
    expect(plan.level.units.length).toBeGreaterThan(3)
    for (const unit of plan.level.units) {
      expect(unit.byShape.rooms?.blocks).toHaveLength(2)
      expect(drawnBlocks(unit)).toEqual([])
    }
  })
})

describe('옛 기획 파일', () => {
  it('목표, 스케치, 여는 방법이 없던 파일에 새 칸을 만들지 않는다', () => {
    for (const id of EXAMPLES) {
      const { level } = example(id)
      for (const unit of level.units) for (const key of ['goal', 'sketch']) expect(unit).not.toHaveProperty(key)
      for (const door of level.doors) expect(door).not.toHaveProperty('opens')
    }
  })
  it('목표를 적은 기획은 저장했다 열어도 같고, 수는 1~999만 받는다', () => {
    const plan = updatePiece(example('lantern'), 'unit', 'ruin', { goal: newGoal({ item: 't1', count: 3 }), sketch: [[0, 50, 96, 4]] })
    expect(parsePlan(JSON.parse(JSON.stringify(plan)))).toEqual({ ok: true, plan })
    expect(connections(plan).get('t1')?.has('ruin')).toBe(true)
    const wrong = JSON.parse(JSON.stringify(plan)) as typeof plan
    for (const unit of wrong.level.units) if (unit.goal) unit.goal.count = 0
    expect(parsePlan(wrong)).toMatchObject({ ok: false, reason: expect.stringContaining('1 이상') })
  })
})

describe('라이브러리 고르기', () => {
  it('빈 폴더면 aixel에서 만드는 법을, 다른 폴더면 무엇이 없는지를 알린다', () => {
    const folder = tempFolder('empty')
    writeFileSync(join(folder, '.DS_Store'), '')
    expect(libraryProblem(folder)).toContain('새 라이브러리로 만들기')
    mkdirSync(join(folder, 'photos'))
    expect(libraryProblem(folder)).toContain('library.json')
    expect(libraryProblem(folder)).not.toContain('새 라이브러리')
    writeFileSync(join(folder, 'library.json'), '{}')
    expect(libraryProblem(folder)).toBeNull()
  })
})
