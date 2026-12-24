import { describe, expect, it } from 'vitest'
import { joinCell, loopLinks, loopTray, placeOnStops, SESSION_STOPS, stopAt, swapCells, TOTAL_STOPS } from '../../src/shared/intro'
import { nextStep } from '../../src/shared/checks'
import { takeOut } from '../../src/shared/edit'
import { connections } from '../../src/shared/links'
import { example } from './examples'

describe('재미의 고리', () => {
  it('칸에 이으면 그 칸에만 보이고, 같은 고리의 다른 칸에 이으면 옮겨 간다', () => {
    const plan = joinCell(example('hunt'), { loop: 'lp0', part: 'gain' }, 'u1')
    const at = (now: typeof plan) => loopLinks(now, connections(now), 'lp0')
    expect(at(plan).gain.map((ref) => ref.piece.id)).toEqual(['u1'])
    const moved = joinCell(plan, { loop: 'lp0', part: 'act' }, 'u1')
    expect(at(moved).gain).toEqual([])
    expect(at(moved).act.map((ref) => ref.piece.id)).toEqual(['u1'])
    expect(moved.links).toHaveLength(plan.links.length)
  })

  it('칸을 정하지 않은 옛 이음은 고리 전체에 보이고, 읽어도 칸이 생기지 않는다', () => {
    const plan = example('lantern')
    expect(plan.links.every((link) => !('part' in link))).toBe(true)
    expect(loopLinks(plan, connections(plan), 'lp0').whole.map((ref) => ref.piece.id)).toContain('y1')
  })

  it('칸을 바꾸면 글과 이은 것이 함께 가고, 두 번 바꾸면 처음과 같다', () => {
    const plan = joinCell(example('hunt'), { loop: 'lp0', part: 'act' }, 'u1')
    const [a, b] = [{ loop: 'lp0', part: 'act' }, { loop: 'lp1', part: 'change' }] as const
    const swapped = swapCells(plan, a, b)
    expect(swapped.intro.loops[1].change).toBe(plan.intro.loops[0].act)
    expect(swapped.intro.loops[0].act).toBe(plan.intro.loops[1].change)
    expect(loopLinks(swapped, connections(swapped), 'lp1').change.map((ref) => ref.piece.id)).toEqual(['u1'])
    expect(swapCells(swapped, a, b)).toEqual(plan)
  })

  it('뺀 고리의 빈칸은 다음에 정할 것으로 권하지 않는다', () => {
    const plan = example('hunt')
    const blank = { ...plan, intro: { ...plan.intro, loops: plan.intro.loops.map((loop, i) => (i === 0 ? { ...loop, gain: '' } : loop)) } }
    const today = new Date('2026-12-24')
    expect(nextStep(blank, today)?.piece).toBe('lp0')
    expect(nextStep(takeOut(blank, 'lp0'), today)?.piece).not.toBe('lp0')
    const allOut = blank.intro.loops.reduce((now, loop) => takeOut(now, loop.id), blank)
    expect(nextStep(allOut, today)?.field ?? null).toBeNull()
  })

  it('고리에 이은 것은 이을 것의 목록에서 물러난다', () => {
    const before = example('hunt')
    const plan = joinCell(before, { loop: 'lp0', part: 'act' }, 'u1')
    const loose = (now: typeof plan) => loopTray(now, connections(now)).flatMap((group) => group.loose.map((ref) => ref.piece.id))
    expect(loose(before)).toContain('u1')
    expect(loose(plan)).not.toContain('u1')
  })
})

describe('시간의 눈금', () => {
  it('눈금의 값은 제자리에 놓이고, 사이의 값은 두 눈금 사이에 놓인다', () => {
    for (const stops of [SESSION_STOPS, TOTAL_STOPS]) for (const stop of stops) expect(stopAt(stops, placeOnStops(stops, stop.value))).toBe(stop.value)
    const at = placeOnStops(SESSION_STOPS, 25)
    expect(at).toBeGreaterThan(placeOnStops(SESSION_STOPS, 20))
    expect(at).toBeLessThan(placeOnStops(SESSION_STOPS, 30))
    expect(placeOnStops(TOTAL_STOPS, 99999)).toBe(1)
  })
})
