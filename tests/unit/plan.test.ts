import { describe, expect, it } from 'vitest'
import { parsePlan, PLAN_FORMAT } from '../../src/shared/plan'

const parsed = (json: unknown) => {
  const result = parsePlan(json)
  if (!result.ok) throw new Error(result.reason)
  return result.plan
}

describe('기획 형식', () => {
  it('일부만 적은 파일을 기본값으로 채워 연다', () => {
    const plan = parsed({ format: PLAN_FORMAT, id: 'a', level: { units: [{ id: 'u1', name: '첫 방' }] } })
    expect(plan.level.shapes).toEqual(['free'])
    expect(plan.level.units[0]).toMatchObject({ conf: 'guess', out: false, tension: 2, minutes: 10, byShape: {} })
    expect(plan.intro.sessionMinutes).toBe(30)
  })

  it('모르는 칸을 어느 깊이에서든 지킨다', () => {
    const plan = parsed({ format: PLAN_FORMAT, id: 'a', later: 1, level: { mood: 'x', units: [{ id: 'u1', smell: '비', byShape: { spiral: { turn: 3 } } }] } })
    const again = parsed(JSON.parse(JSON.stringify(plan)))
    expect(again).toMatchObject({ later: 1, level: { mood: 'x', units: [{ smell: '비', byShape: { spiral: { turn: 3 } } }] } })
  })

  it('못 읽는 파일은 까닭을 말한다', () => {
    expect(parsePlan({ format: PLAN_FORMAT + 1, id: 'a' })).toMatchObject({ ok: false, reason: expect.stringContaining('더 새로운') })
    expect(parsePlan({ format: PLAN_FORMAT, id: 'a', level: { units: [{ id: 'u1', tension: 9 }] } })).toMatchObject({ ok: false, reason: expect.stringContaining('level.units.0.tension') })
    expect(parsePlan({ format: PLAN_FORMAT, id: 'a', world: { laws: [{ id: 'x' }], places: [{ id: 'x' }] } })).toMatchObject({ ok: false, reason: expect.stringContaining('「x」') })
    expect(parsePlan(null).ok).toBe(false)
  })
})
