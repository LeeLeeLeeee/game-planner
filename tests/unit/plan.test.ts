import { describe, expect, it } from 'vitest'
import { parsePlan, PLAN_FORMAT } from '../../src/shared/plan'
import { whyBrokenJson } from '../../src/shared/unreadable'

const parsed = (json: unknown) => {
  const result = parsePlan(json)
  if (!result.ok) throw new Error(result.reason)
  return result.plan
}

const reason = (json: unknown): string => {
  const result = parsePlan(json)
  if (result.ok) throw new Error('읽힘')
  return result.reason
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

  it('더 새로운 형식이면 앱을 새로 받으라고 한다', () => {
    expect(reason({ format: PLAN_FORMAT + 1, id: 'a' })).toBe('더 최신 버전의 기획판에서 만든 파일입니다. 앱을 업데이트해 주세요.')
  })

  it('어느 칸에 무엇이 있어야 하는지 말한다', () => {
    const plan = { format: PLAN_FORMAT, id: 'a' }
    expect(reason({ id: 'a' })).toBe('「format」 칸에는 1이 있어야 합니다. 지금은 비어 있습니다.')
    expect(reason({ ...plan, level: { units: [{ id: 'u1', name: '첫 방', tension: 9 }] } })).toBe('「level.units.0.tension」 칸(「첫 방」)에는 5 이하의 숫자가 있어야 합니다. 지금은 9입니다.')
    expect(reason({ ...plan, title: 3 })).toBe('「title」 칸에는 텍스트가 있어야 합니다. 지금은 3입니다.')
    expect(reason({ ...plan, world: { laws: [{ id: 'x' }], places: [{ id: 'x' }] } })).toBe('id 「x」가 중복됩니다.')
    expect(reason({ ...plan, title: 3, links: 1 })).toMatch(/고칠 곳이 1군데 더 있습니다\.$/)
  })

  it('어떤 칸이 틀려도 까닭에 영어 글이 섞이지 않는다', () => {
    const plan = { format: PLAN_FORMAT, id: 'a' }
    const unit = (values: object): object => ({ ...plan, level: { units: [{ id: '1', ...values }] } })
    const broken: unknown[] = [
      null, 3, [], {}, { ...plan, format: '1' }, { ...plan, id: '' }, { ...plan, genres: ['없는 장르'] }, { ...plan, intro: null }, { ...plan, words: {} },
      { ...plan, level: { shapes: [] } }, { ...plan, level: { shapes: ['time', 'fork', 'free'] } }, { ...plan, look: { colors: ['#fff'] } }, { ...plan, look: { width: 1.5 } },
      { ...plan, make: { due: '내년' } }, { ...plan, make: { daysPerWeek: 9 } }, unit({ minutes: 0 }), unit({ out: '아니오' }), unit({ foes: [1] }), unit({ byShape: { rooms: { x: 1 } } })
    ]
    for (const json of broken) {
      // 칸 이름, 고를 수 있는 값, true와 false는 파일에 적는 글자 그대로 보여야 한다.
      const words = reason(json).replace(/「[^」]*」|"[^"]*"|true나 false/g, '')
      expect(words).not.toMatch(/[A-Za-z]/)
    }
  })

  it('JSON 문법이 틀린 곳을 말한다', () => {
    const why = (text: string): string => {
      try { JSON.parse(text) } catch (error) { return whyBrokenJson(error) }
      throw new Error('읽힘')
    }
    expect(why('')).toBe('파일이 비었거나 끝이 잘렸습니다.')
    expect(why('{\n"a" 1}')).toBe('JSON 문법이 틀렸습니다. 2번째 줄 근처의 쉼표, 따옴표, 괄호를 확인해 주세요.')
    expect(why('{"a": x}')).toBe('JSON 문법이 틀렸습니다. 있으면 안 되는 글자 「x」 근처를 확인해 주세요.')
  })
})
