import { describe, expect, it } from 'vitest'
import { blankPlan } from '../../src/shared/blank'
import { findings, nextStep } from '../../src/shared/checks'
import { addPiece, addReview, addUnit, takeOut } from '../../src/shared/edit'
import { josa, minutesText, quoted } from '../../src/shared/korean'
import { moveGain } from '../../src/shared/level'
import { aboutWhen, countOf, daysLeft, endDate } from '../../src/shared/make'
import { updatePiece } from '../../src/shared/pieces'
import type { Plan } from '../../src/shared/plan'
import { example } from './examples'

const TODAY = new Date(2026, 11, 24)
const found = (plan: Plan): string[] => findings(plan, TODAY).map((one) => one.id)

describe('다시 볼 것', () => {
  it('시안의 네 게임에 넣어 둔 어긋남을 찾는다', () => {
    expect(found(example('hunt'))).toEqual(['time', 'hard:n7', 'unused:u4'])
    expect(found(example('rpg'))).toEqual(['time', 'homeless:s5', 'unused:item'])
    expect(found(example('shop'))).toEqual(['untaught:q3:i4', 'due'])
    expect(found(example('lantern'))).toEqual(['stuck', 'missing:s5:seed-beds', 'missing:s6:seed-onelamp', 'unused:item'])
  })

  it('고치면 사라진다', () => {
    expect(found(moveGain(example('lantern'), 'wall', 'hall'))).not.toContain('stuck')
    expect(found(moveGain(example('shop'), 'i4', 'q2'))).toEqual(['due'])
    const longer = example('hunt')
    expect(found({ ...longer, intro: { ...longer.intro, sessionMinutes: 20 } })).not.toContain('time')
  })

  it('장면이 일어나던 곳을 서랍에 넣으면 알린다', () => {
    const [first] = findings(takeOut(example('rpg'), 'r2'), TODAY).filter((one) => one.id === 'homeless:s2')
    expect(first).toMatchObject({ piece: 's2', why: '이 장면이 나오던 지역이 보관함에 있습니다' })
  })

  it('심는 장면이 뒤에 있거나 이야기와 레벨의 차례가 다르면 알린다', () => {
    const plan = example('rpg')
    const late = updatePiece(updatePiece(plan, 'scene', 's2', { plants: [] }), 'scene', 's6', { plants: ['seed-name'] })
    expect(found(late)).toContain('late:s5:seed-name')
    expect(found(updatePiece(plan, 'scene', 's1', { unit: 'r7' }))).toContain('order:s1')
  })

  it('적이 시험하는 행동을 아직 안 배웠으면 알린다', () => {
    expect(found(moveGain(example('lantern'), 'lamp', 'keeper'))).toContain('untaught:gate:lamp')
  })

  it('지킬 것과 부딪히는 일은 이번에 만들 때만 알린다', () => {
    expect(found(updatePiece(example('hunt'), 'work', 'w5', { when: 'now' }))).toContain('clash:w5')
  })

  it('사람이 다시 볼 것은 끝에 두고, 없어진 조각은 가리키지 않는다', () => {
    const plan = addReview(example('hunt'), { what: '뒤의 구간', why: '차례가 바뀜', screen: 'level', piece: 'n3' })
    expect(findings(plan, TODAY).at(-1)).toMatchObject({ review: plan.reviews[0].id, piece: 'n3' })
    expect(findings(takeOut(plan, 'n3'), TODAY).at(-1)).toMatchObject({ piece: null })
    expect(addReview(plan, { what: '뒤의 구간', why: '또', screen: 'level', piece: null }).reviews).toHaveLength(1)
  })
})

describe('다음에 정할 것', () => {
  it('빈 기획은 한 줄 소개, 되풀이되는 일, 지킬 것, 레벨 셋 차례로 권한다', () => {
    let plan = blankPlan({ first: 'play', text: '우산으로 빗방울을 튕긴다', genres: ['sidescroller'] }, TODAY)
    expect(plan.intro.does).toBe('우산으로 빗방울을 튕긴다')
    expect(plan.intro.loops.every((loop) => !loop.act)).toBe(true)
    expect(plan.look.actions.every((action) => !action.name)).toBe(true)
    const intro = (values: Partial<Plan['intro']>): void => { plan = { ...plan, intro: { ...plan.intro, ...values } } }
    expect(nextStep(plan, TODAY)).toMatchObject({ field: 'who' })
    intro({ who: '우산 장수가' })
    expect(nextStep(plan, TODAY)).toMatchObject({ field: 'but' })
    intro({ but: '젖은 우산은 튕기지 못한다' })
    expect(nextStep(plan, TODAY)).toMatchObject({ field: 'act', piece: plan.intro.loops[0].id })
    plan = updatePiece(plan, 'loop', plan.intro.loops[0].id, { act: '우산을 편다' })
    expect(nextStep(plan, TODAY)).toMatchObject({ field: 'gain', piece: plan.intro.loops[0].id })
    plan = updatePiece(plan, 'loop', plan.intro.loops[0].id, { gain: '빗물', change: '우산이 커진다' })
    expect(nextStep(plan, TODAY)).toMatchObject({ field: 'pillar' })
    intro({ pillar: '젖으면 진다' })
    expect(nextStep(plan, TODAY)).toMatchObject({ screen: 'level', title: '스테이지 3개 만들기' })
    for (const name of ['처마', '골목', '다리']) plan = addUnit(plan, 'stages', null, { name }).plan
    expect(nextStep(plan, TODAY)).toMatchObject({ field: 'totalMinutes' })
    intro({ totalMinutes: 30 })
    expect(nextStep(plan, TODAY)?.title).toContain('테스트하기')
  })

  it('어긋난 곳이 있으면 그것부터 권한다', () => {
    expect(nextStep(example('lantern'), TODAY)).toMatchObject({ title: '막힌 길 열기', screen: 'level', piece: 'bell' })
  })
})

describe('만들 양', () => {
  it('개수를 적지 않은 것은 기획에 있는 것을 센다', () => {
    const plan = example('hunt')
    const foes = plan.make.amounts.find((amount) => amount.id === 'foe')
    if (!foes) throw new Error('적의 양이 없음')
    expect(countOf(plan, foes)).toBe(8)
    const more = addPiece(plan, 'foe', { name: '새 적' }).plan
    expect(countOf(more, foes)).toBe(9)
    expect(daysLeft(more) - daysLeft(plan)).toBeCloseTo(2)
  })

  it('끝나는 때는 계절로만 말한다', () => {
    expect(aboutWhen(endDate(example('hunt'), TODAY))).toBe('2027년 봄쯤')
    expect(aboutWhen(new Date(2027, 11, 3))).toBe('2027년 말쯤')
  })
})

it('조사와 시간을 우리말로 적는다', () => {
  expect([josa('종탑', '이', '가'), josa('방패', '이', '가'), josa('겨울', '으로', '로'), josa('봄', '으로', '로')]).toEqual(['종탑이', '방패가', '겨울로', '봄으로'])
  expect([josa('구역 1', '이', '가'), josa('구역 2', '이', '가'), josa('1', '으로', '로'), josa('3', '으로', '로'), josa('', '이', '가')]).toEqual(['구역 1이', '구역 2가', '1로', '3으로', '가'])
  expect(quoted('Undertale', '을', '를')).toBe('「Undertale」를')
  expect([minutesText(1.5), minutesText(60), minutesText(245)]).toEqual(['1분 30초', '1시간', '4시간 5분'])
})

it('분 아래의 시간은 초로 읽고 정수 분과 시간 표기는 유지한다', () => {
  expect([0, 1 / 60, 0.01, 0.83, 5 + 0.2 / 60, 0.25, 0.1 + 0.2, 3, 3.5, 60.25, 61.25, 6000000.75].map(minutesText))
    .toEqual(['0초', '1초', '1초', '50초', '5분', '15초', '18초', '3분', '3분 30초', '1시간 15초', '1시간 1분 15초', '100000시간 45초'])
})
