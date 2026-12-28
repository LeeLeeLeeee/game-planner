import { describe, expect, it } from 'vitest'
import { chapterPieces, documentLevel } from '../../src/renderer/doc/chapters'
import { blankPlan } from '../../src/shared/blank'
import { findings } from '../../src/shared/checks'
import { activeDoors, floors, goodHomes, levelMinutes, levelTimeText, moneyLeft, moveGain, playOrder, reachable, reachableWith, saidMinutes, startsOf, whyStuck } from '../../src/shared/level'
import { addDocumentUnit, addPiece, addUnit, setDoorNeed, setDoorOpens, takeOut, turnDoor } from '../../src/shared/edit'
import { changeShape } from '../../src/shared/shapes'
import { example } from './examples'

const ids = (units: { id: string }[]): string[] => units.map((unit) => unit.id)

describe('새 스테이지 시간', () => {
  const fresh = (sessionMinutes: number) => {
    const plan = blankPlan({ first: 'play', text: '', genres: ['sidescroller'] }, new Date())
    return { ...plan, intro: { ...plan.intro, sessionMinutes } }
  }

  it('한 판이 5분이면 처음 세 개를 합쳐 5분으로 제안하고 초과해도 앞의 값은 유지한다', () => {
    let plan = fresh(5)
    for (let i = 0; i < 4; i++) plan = addUnit(plan, 'stages', null).plan
    expect(plan.level.units.map((unit) => unit.minutes)).toEqual([1.5, 1.5, 2, 0.5])
  })

  it('직접 정한 시간을 우선하고 서랍에 넣은 스테이지는 빼고 계산한다', () => {
    const parked = addUnit(fresh(5), 'stages', null, { minutes: 10 })
    const first = addUnit(takeOut(parked.plan, parked.id), 'stages', null, { minutes: 4 })
    const next = addUnit(first.plan, 'stages', null)
    expect(next.plan.level.units.map((unit) => unit.minutes)).toEqual([10, 4, 0.5])
  })

  it('한 판 시간이 비었거나 넉넉하면 기존 10분을 쓰고 시간표는 2분을 쓴다', () => {
    expect(addUnit(fresh(0), 'stages', null).plan.level.units[0].minutes).toBe(10)
    expect(addUnit(fresh(60), 'stages', null).plan.level.units[0].minutes).toBe(10)
    expect(addUnit(fresh(3), 'time', null).plan.level.units[0].minutes).toBe(2)
  })
})

describe('새 지역 시간', () => {
  const fresh = (totalMinutes: number) => {
    const plan = blankPlan({ first: 'play', text: '', genres: ['adventure'] }, new Date())
    return { ...plan, intro: { ...plan.intro, sessionMinutes: 2, totalMinutes } }
  }

  it('총시간이 미정이면 한 판에 맞추고, 여러 판이면 총시간으로 제안과 검사를 함께 한다', () => {
    for (const total of [0, 6]) {
      let plan = fresh(total)
      for (let i = 0; i < 3; i++) plan = addUnit(plan, 'regions', null).plan
      expect(plan.level.units.map((unit) => unit.minutes)).toEqual(total ? [2, 2, 2] : [0.5, 0.5, 1])
      expect(saidMinutes(plan)).toBe(total || 2)
      expect(levelMinutes(plan)).toBe(saidMinutes(plan))
    }
  })

  it('이미 정한 지역 시간은 그대로 두고 남은 시간만 나눈다', () => {
    const first = addUnit(fresh(0), 'regions', null, { minutes: 1 })
    const longer = { ...first.plan, intro: { ...first.plan.intro, totalMinutes: 6 } }
    const next = addUnit(longer, 'regions', null).plan
    expect(next.level.units.map((unit) => unit.minutes)).toEqual([1, 2.5])
  })
})

describe('이어진 방', () => {
  it('벽 오르기가 그것으로 열리는 종탑 안에 있으면 뒤의 방까지 못 간다', () => {
    const plan = example('lantern')
    const { order, stuck } = playOrder(plan)
    expect(ids(stuck).sort()).toEqual(['bell', 'throne', 'trial'])
    expect(reachable(plan).size).toBe(order.length)
    expect(whyStuck(plan, 'bell')).toBe('문을 열려면 벽 오르기가 필요한데, 바로 이 방 안에 있습니다')
    expect(whyStuck(plan, 'throne')).toContain('방패의 시험이 막혀 있어')
    expect(whyStuck(plan, 'ruin')).toBeNull()
  })

  it('벽 오르기를 갈 수 있는 방으로 옮기면 모두 풀리고 왕좌가 마지막이다', () => {
    const plan = example('lantern')
    const homes = goodHomes(plan, 'wall')
    expect(homes.has('hall')).toBe(true)
    expect(homes.has('bell')).toBe(false)
    const fixed = moveGain(plan, 'wall', 'hall')
    expect(playOrder(fixed).stuck).toEqual([])
    expect(playOrder(fixed).order.at(-1)?.id).toBe('throne')
    expect(plan.level.units.find((unit) => unit.id === 'bell')?.gains).toContain('wall')
  })

  it('얻은 것이 없으면 잠기지 않은 문으로 이어진 방에만 간다', () => {
    const plan = example('lantern')
    expect(reachableWith(plan, new Set()).has('barracks')).toBe(true)
    const shut = setDoorNeed(plan, 'd6', 'lamp')
    expect(reachableWith(shut, new Set()).has('barracks')).toBe(false)
    expect(reachableWith(shut, new Set(['lamp'])).has('barracks')).toBe(true)
  })

  it('망루 안에 긴 심지가 있으면 들어갈 때만 막히고, 돌아오는 쪽을 잠그면 모두 갈 수 있다', () => {
    const plan = moveGain(setDoorNeed(example('lantern'), 'd8', null), 't1', 'tower')
    const locked = setDoorNeed(setDoorOpens(plan, 'd1', 'key'), 'd1', 't1')
    expect(playOrder(locked).stuck).toHaveLength(9)
    expect(reachableWith(locked, new Set(['t1'])).has('tower')).toBe(true)
    expect(whyStuck(locked, 'tower')).toContain('긴 심지가 필요한데, 바로 이 방 안에 있습니다')
    const back = turnDoor(locked, 'd1')
    expect(reachableWith(back, new Set()).has('tower')).toBe(true)
    expect(reachable(back).size).toBe(10)
    expect(playOrder(back).order).toHaveLength(10)
    expect(whyStuck(back, 'tower')).toBeNull()
  })

  it('다른 갈래에 돌아올 열쇠가 있으면 그 방을 망루보다 먼저 들른다', () => {
    const plan = moveGain(example('lantern'), 't1', 'gate')
    plan.level.units = plan.level.units.slice(0, 3)
    plan.level.units[1].needs = ['t1']
    plan.level.doors = [
      { id: 'a', a: 'tower', b: 'ruin', opens: 'key', need: 't1' },
      { id: 'b', a: 'ruin', b: 'gate', need: null }
    ]
    expect(ids(playOrder(plan).order)).toEqual(['ruin', 'gate', 'tower'])
    expect(findings(plan, new Date()).some((one) => one.id === 'untaught:tower:t1' || one.id.startsWith('no-return:'))).toBe(false)
    const inside = moveGain(plan, 't1', 'tower')
    expect(ids(playOrder(inside).order)).toEqual(['ruin', 'tower', 'gate'])
    expect(findings(inside, new Date()).some((one) => one.id.startsWith('no-return:'))).toBe(false)

    const trapped = moveGain(plan, 't1', null)
    expect(playOrder(trapped).stuck).toEqual([])
    expect(findings(trapped, new Date()).find((one) => one.id === 'no-return:tower')).toMatchObject({
      piece: 'tower', severe: false, what: '무너진 망루에 들어가면 돌아올 수 없음'
    })
    trapped.level.doors.push({ id: 'c', a: 'tower', b: 'gate', need: null })
    expect(findings(trapped, new Date()).some((one) => one.id.startsWith('no-return:'))).toBe(false)
  })

  it('돌아오는 문 하나가 잠기면 그 문 너머 첫 방에만 알린다', () => {
    const plan = moveGain(example('lantern'), 't1', null)
    const units = plan.level.units
    plan.level.doors = units.slice(1).map((unit, i) => ({
      id: `d${i}`, a: unit.id, b: units[i].id, opens: 'key', need: i === 0 ? 't1' : null
    }))
    expect(playOrder(plan).order).toHaveLength(10)
    expect(findings(plan, new Date()).filter((one) => one.id.startsWith('no-return:')).map((one) => one.piece)).toEqual(['tower'])
  })

  it('잠금을 바꾸면 옛 열쇠를 세지 않고 저장된 값은 건드리지 않는다', () => {
    const keyed = setDoorNeed(setDoorOpens(example('lantern'), 'd1', 'key'), 'd1', 't1')
    for (const opens of ['switch', 'enemy-clear'] as const) {
      const changed = setDoorOpens(keyed, 'd1', opens)
      expect(activeDoors(changed)[0].need).toBeNull()
      expect(reachableWith(changed, new Set()).has('tower')).toBe(true)
      expect(reachableWith(turnDoor(changed, 'd1'), new Set()).has('tower')).toBe(true)
      expect(changed.level.doors[0].need).toBe('t1')
    }
    for (const id of ['wall', 'g2']) {
      const locked = setDoorNeed(keyed, 'd1', id)
      expect(reachableWith(locked, new Set()).has('tower')).toBe(false)
      expect(reachableWith(turnDoor(locked, 'd1'), new Set()).has('tower')).toBe(true)
    }
  })

  it('능력이 필요하면 문을 뒤집어도 양쪽으로 막힌다', () => {
    const plan = setDoorNeed(example('lantern'), 'd1', 'wall')
    for (const side of [plan, turnDoor(plan, 'd1')]) {
      expect(ids(playOrder(side).order)).toEqual(['ruin'])
      expect(reachable(side).size).toBe(1)
    }
  })

  it('돌아가는 길이 잠겨도 시작 방에서 갈 수 있는 다른 갈래를 막힌 방으로 세지 않는다', () => {
    const plan = example('lantern')
    plan.level.doors = [
      { id: 'a', a: 'tower', b: 'ruin', opens: 'key', need: 't1' },
      { id: 'b', a: 'gate', b: 'ruin', opens: 'key', need: 't1' }
    ]
    expect(new Set(ids(playOrder(plan).order))).toEqual(reachable(plan))
    expect(reachable(plan).size).toBe(3)
  })

  it('서랍에 든 방은 지나갈 수 없고, 서랍에 든 능력은 문을 막지 않는다', () => {
    const plan = example('lantern')
    expect(playOrder(takeOut(plan, 'tower')).order.map((unit) => unit.id)).toEqual(['ruin'])
    const alone = addPiece(plan, 'unit', { name: '외딴 방' })
    expect(whyStuck(alone.plan, alone.id)).toBe('연결된 문이 없습니다')
    expect(playOrder(takeOut(plan, 'wall')).stuck.map((unit) => unit.id)).toEqual([])
  })
})

describe('시간과 차례', () => {
  it('한 판의 시간은 차례와 길이로 시작 분을 센다', () => {
    const plan = example('hunt')
    expect([...startsOf(plan).values()]).toEqual([0, 2, 4, 7, 8.5, 11, 14, 16.5, 18.5])
    expect(levelMinutes(plan)).toBe(20)
    expect(saidMinutes(plan)).toBe(15)
    expect(saidMinutes(example('rpg'))).toBe(360)
  })

  it('갈림길은 층마다 하나만 지나므로 나올 확률로 평균을 낸다', () => {
    const plan = changeShape(example('hunt'), 0, 'fork')
    const [, second] = floors(plan)
    expect(second.units).toHaveLength(3)
    const average = floors(plan).reduce((sum, { units }) => sum + units.reduce((all, unit) => all + unit.minutes, 0) / units.length, 0)
    expect(levelMinutes(plan)).toBeCloseTo(average)
    expect(levelMinutes(plan)).toBeLessThan(20)
    second.units[0].minutes = 0.25
    expect(levelTimeText(plan)).toMatch(/^약 /)
    for (const unit of plan.level.units) unit.minutes = 1
    expect(levelTimeText(plan)).toBe(floors(plan).length + '분')
  })

  it('철의 차례대로 남은 돈을 센다', () => {
    const plan = example('shop')
    const left = [...moneyLeft(plan).values()]
    expect(left.slice(0, 3)).toEqual([6, 22, 14])
    expect(left).toHaveLength(9)
    plan.level.startingMoney = 500
    expect([...moneyLeft(plan).values()]).toEqual(left.map((balance) => balance + 500))
  })
})

describe('문서에서 갈림길 편집', () => {
  const fresh = () => changeShape(blankPlan({ first: 'play', text: '', genres: ['sidescroller'] }, new Date()), 0, 'fork')
  const branch = (name: string, floor: number, odds = 30) => ({ name, byShape: { fork: { floor, odds } } })

  it('문서와 목차는 층순으로 읽고 같은 층 안에서는 적은 순서를 지킨다', () => {
    const a = addUnit(fresh(), 'fork', null, branch('도착', 6))
    const b = addUnit(a.plan, 'fork', null, branch('폭풍', 1, 20))
    const c = addUnit(b.plan, 'fork', null, branch('안개', 1))
    const plan = c.plan
    expect(chapterPieces(plan, 'level').map(({ piece }) => piece.id)).toEqual([b.id, c.id, a.id])
    const { units, labels } = documentLevel(plan)
    expect(ids(units)).toEqual([b.id, c.id, a.id])
    expect(units.map((unit) => labels.get(unit.id))).toEqual(['1층 · 40%', '1층 · 60%', '2층'])
    expect(ids(plan.level.units)).toEqual([a.id, b.id, c.id])
    expect(ids(documentLevel(changeShape(plan, 0, 'stages')).units)).toEqual([a.id, b.id, c.id])
  })

  it('문서 끝에서는 서랍을 빼고 마지막 층 다음에 더해 기존 갈래의 비율을 지킨다', () => {
    const first = addDocumentUnit(fresh(), 'fork')
    expect(floors(first.plan)[0].floor).toBe(0)
    const top = addUnit(first.plan, 'fork', null, branch('도착', 5))
    const parked = addUnit(top.plan, 'fork', null, branch('서랍', 9))
    const plan = addUnit(takeOut(parked.plan, parked.id), 'fork', null, branch('갈래', 0, 70)).plan
    const next = addDocumentUnit(plan, 'fork')
    expect(floors(next.plan).slice(0, -1)).toEqual(floors(plan))
    expect(floors(next.plan).at(-1)?.floor).toBe(6)
    expect(levelMinutes(next.plan)).toBe(levelMinutes(plan) + 10)
  })
})
