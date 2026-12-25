import { describe, expect, it } from 'vitest'
import { findings } from '../../src/shared/checks'
import { activeUnits } from '../../src/shared/level'
import {
  betweenText, countOf, countSource, daysLeft, endDate, endRange, inGameCount, lateDays, madeRecord, piecesOf, setCount, sortInto, spanText, uncounted, updateAmount, whenOf
} from '../../src/shared/make'
import { compareGame } from '../../src/shared/match'
import { active, findPiece, updatePiece } from '../../src/shared/pieces'
import type { Amount, Plan } from '../../src/shared/plan'
import { example, EXAMPLES } from './examples'
import { asset, reading } from './linkFixtures'

const TODAY = new Date(2026, 11, 24)
const amountOf = (plan: Plan, id: string): Amount => {
  const found = plan.make.amounts.find((amount) => amount.id === id)
  if (!found) throw new Error(`${id}의 양이 없음`)
  return found
}

describe('끝나는 때', () => {
  it.each(EXAMPLES)('%s: 새 칸이 없는 기획의 날수는 전과 같다', (id) => {
    const plan = example(id)
    const before = (amount: Amount): number => {
      if (amount.count !== null) return amount.count
      if (amount.counts === 'units') return activeUnits(plan).length
      if (amount.counts === 'people') return active(plan.story.people).length || 1
      return active(plan.sets.find((set) => set.id === amount.counts)?.items ?? []).length
    }
    const things = plan.make.amounts.reduce((sum, amount) => sum + Math.max(0, before(amount) - amount.done) * amount.daysEach, 0)
    expect(daysLeft(plan)).toBeCloseTo(things + active(plan.make.work).filter((one) => one.when === 'now').reduce((sum, one) => sum + one.days, 0))
    expect(JSON.stringify(plan)).not.toMatch(/"later"|"said"/)
  })

  it('폭으로 말하고, 만든 기록으로 센 것이 많으면 좁아진다', () => {
    const plan = example('shop')
    const width = (one: Plan): number => endRange(one, TODAY).to.getTime() - endRange(one, TODAY).from.getTime()
    const { from, to } = endRange(plan, TODAY)
    expect(from < endDate(plan, TODAY) && endDate(plan, TODAY) < to).toBe(true)
    expect(width(updateAmount(plan, 'foe', { recorded: true }))).toBeLessThan(width(plan))
    expect(betweenText({ from: new Date(2027, 2, 3), to: new Date(2027, 4, 1) })).toBe('2027년 3월에서 5월 사이')
    expect(betweenText({ from: new Date(2026, 11, 3), to: new Date(2027, 1, 1) })).toBe('2026년 12월에서 2027년 2월 사이')
    expect(betweenText({ from: new Date(2027, 2, 3), to: new Date(2027, 2, 9) })).toBe('2027년 3월쯤')
    expect([3, 21, 90].map(spanText)).toEqual(['3일', '3주', '3달'])
  })

  it('「다시 볼 것」의 늦음과 같은 셈이고, 만들 양에서 열린다', () => {
    const plan = example('shop')
    const late = findings(plan, TODAY).find((one) => one.id === 'due')
    expect(late).toMatchObject({ screen: 'amount', what: `목표일보다 ${spanText(lateDays(plan, TODAY))}쯤 늦어질 것으로 예상됨` })
    const less = plan.make.amounts.reduce((lighter, amount) => updateAmount(lighter, amount.id, { count: 0 }), plan)
    expect(lateDays(less, TODAY)).toBe(0)
    expect(findings(less, TODAY).some((one) => one.id === 'due')).toBe(false)
    const clash = updatePiece(example('hunt'), 'work', 'w5', { when: 'now' })
    expect(findings(clash, TODAY).find((one) => one.id === 'clash:w5')).toMatchObject({ screen: 'amount', piece: 'w5' })
  })
})

describe('나누기', () => {
  it('적을 다음 게임으로 미루면 서랍에 들고 그만큼 줄고, 되돌려 놓으면 전과 같다', () => {
    const plan = example('hunt')
    const foe = piecesOf(plan, amountOf(plan, 'foe'))[0].piece.id
    const later = sortInto(plan, foe, 'next')
    const refOf = (one: Plan) => findPiece(one, foe) ?? (() => { throw new Error('없어짐') })()
    expect(refOf(later).piece).toMatchObject({ out: true, later: true })
    expect(daysLeft(plan) - daysLeft(later)).toBeCloseTo(amountOf(plan, 'foe').daysEach)
    expect(whenOf(refOf(later))).toBe('next')
    expect(whenOf(refOf(sortInto(later, foe, 'never')))).toBe('never')
    const back = sortInto(later, foe, 'now')
    expect([whenOf(refOf(back)), daysLeft(back)]).toEqual(['now', daysLeft(plan)])
    expect(sortInto(plan, foe, 'now')).toBe(plan)
  })

  it('개수를 사람이 적은 양에서도 하나를 빼면 하나 줄고, 기획보다 적게 적었으면 그대로다', () => {
    const plan = example('rpg')
    const word = amountOf(plan, plan.sets[0].id)
    const id = piecesOf(plan, word)[0].piece.id
    const later = sortInto(plan, id, 'next')
    expect([word.count, amountOf(later, word.id).count, amountOf(sortInto(later, id, 'never'), word.id).count, amountOf(sortInto(later, id, 'now'), word.id).count]).toEqual([40, 39, 39, 40])
    const few = updateAmount(plan, word.id, { count: 3 })
    expect(amountOf(sortInto(few, id, 'next'), word.id).count).toBe(3)
  })

  it('할 일은 칸만 바뀐다', () => {
    const plan = example('hunt')
    expect(findPiece(sortInto(plan, 'w1', 'next'), 'w1')?.piece).toMatchObject({ when: 'next', out: false })
  })
})

describe('개수', () => {
  it('기획에서 센 것과 같게 끌면 다시 기획을 따라가고, 그림 없이 쓰는 것은 세지 않는다', () => {
    const plan = example('hunt')
    const foes = amountOf(plan, 'foe')
    const fewer = setCount(plan, foes, 5)
    expect(countOf(fewer, amountOf(fewer, 'foe'))).toBe(5)
    expect(amountOf(setCount(fewer, amountOf(fewer, 'foe'), 8), 'foe').count).toBeNull()
    const plain = updatePiece(plan, 'foe', piecesOf(plan, foes)[0].piece.id, { noArt: true })
    expect(countOf(plain, foes)).toBe(7)
  })

  it('안 센 것을 알려 주고, 세면 줄로 들어간다', () => {
    const plan = example('rpg')
    expect(uncounted(plan)).toContainEqual({ source: 'words', count: 13 })
    const counted = countSource(plan, 'words')
    expect(uncounted(counted).some(({ source }) => source === 'words')).toBe(false)
    expect(daysLeft(counted) - daysLeft(plan)).toBeCloseTo(1.3)
  })
})

describe('게임에 만든 기록', () => {
  const day = (date: number): string => new Date(2026, 10, date, 12).toISOString()
  function recordOf(dates: ([number, number] | null)[]) {
    const plan = example('hunt')
    const foes = amountOf(plan, 'foe')
    const game = reading({ assets: piecesOf(plan, foes).slice(0, dates.length).map(({ piece }, i) => {
      const span = dates[i]
      return asset({ name: `적 ${i}`, plannedAs: { id: plan.id, piece: piece.id }, ...(span ? { dates: { from: day(span[0]), to: day(span[1]) } } : {}) })
    }) })
    const view = compareGame(plan, game)
    return { record: madeRecord(plan, view, foes), inGame: inGameCount(plan, view, foes) }
  }

  it('겹친 날은 한 번만 세어 개수로 나눈다', () => {
    // 2일부터 4일, 4일부터 5일, 5일: 나흘에 셋.
    expect(recordOf([[2, 4], [4, 5], [5, 5]])).toMatchObject({ record: { count: 3, daysEach: 1.3, from: new Date(2026, 10, 2), to: new Date(2026, 10, 5) }, inGame: 3 })
  })

  it('한 주가 넘으면 쉬는 날을 빼고, 하나뿐이거나 날짜가 없으면 말하지 않는다', () => {
    // 열나흘 가운데 한 주에 나흘씩 일함: 여드레에 둘.
    expect(recordOf([[1, 7], [8, 14]]).record?.daysEach).toBe(4)
    expect(recordOf([[2, 4], null]).record).toBeNull()
    expect(madeRecord(example('hunt'), null, amountOf(example('hunt'), 'foe'))).toBeNull()
  })
})
