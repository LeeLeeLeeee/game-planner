import { describe, expect, it } from 'vitest'
import { addPiece } from '../../src/shared/edit'
import { amountLines } from '../../src/shared/planText'
import { findings } from '../../src/shared/checks'
import { activeUnits } from '../../src/shared/level'
import {
  amountDays, betweenText, countOf, doneCount, countSource, daysLeft, endDate, endRange, inGameCount, lateDays, madeRecord, piecesOf, setCount, sortInto, spanText, toggleDone, uncounted, updateAmount, whenOf
} from '../../src/shared/make'
import { compareGame, setNoArt } from '../../src/shared/match'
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

  it('완료한 대걸레를 미뤄도 물호스에 완료 표시가 옮겨가지 않는다', () => {
    const plan = updateAmount(example('hunt'), 'item', { done: 1 })
    const days = (one: Plan) => amountDays(one, amountOf(one, 'item'))
    expect(days(plan)).toBe(14)
    const later = sortInto(plan, 't8', 'next')
    expect(days(later)).toBe(12)
    const moved = sortInto(sortInto(later, 't8', 'now'), 't1', 'next')
    expect(days(moved)).toBe(14)
    expect(amountOf(moved, 'item')).toMatchObject({ done: 0, doneIds: ['t1'] })
    const back = sortInto(updateAmount(moved, 'item', { done: 1 }), 't1', 'now')
    expect(amountOf(back, 'item')).toMatchObject({ done: 2, doneIds: ['t1', 't2'] })
    expect(days(back)).toBe(12)
  })

  it('완료 수만 적으면 처음 미루기 전까지 도구를 정하지 않는다', () => {
    const plan = updateAmount(example('hunt'), 'item', { done: 3 })
    expect(amountOf(plan, 'item').doneIds).toBeUndefined()
    const later = sortInto(plan, 't1', 'next', false)
    expect(amountOf(later, 'item')).toMatchObject({ done: 3, doneIds: ['t2', 't3', 't4'] })
    expect(amountDays(later, amountOf(later, 'item'))).toBe(8)
  })

  it('옛 기획의 완료 수는 열 때 그대로 두고 처음 미룰 때 답한 도구를 기억한다', () => {
    const plan = example('hunt')
    const tools = amountOf(plan, 'item')
    tools.done = 1
    expect(doneCount(plan, tools)).toBe(1)
    expect(tools.doneIds).toBeUndefined()
    const yes = sortInto(plan, 't8', 'next', true)
    expect(amountOf(yes, 'item')).toMatchObject({ done: 0, doneIds: ['t8'] })
    const no = sortInto(plan, 't1', 'next', false)
    expect(amountOf(no, 'item')).toMatchObject({ done: 1, doneIds: ['t2'] })
    expect(amountOf(sortInto(no, 't2', 'never'), 'item').done).toBe(0)
    expect(tools.doneIds).toBeUndefined()
  })

  it('개수를 한 글자씩 적어도 완료 개수와 개별 표시가 돌아온다', () => {
    const plan = example('hunt')
    const tools = amountOf(plan, 'item')
    tools.count = 12
    tools.done = 8
    const short = updateAmount(plan, 'item', { count: 1 })
    expect(doneCount(short, amountOf(short, 'item'))).toBe(1)
    expect(amountOf(short, 'item').done).toBe(8)
    expect(amountOf(updateAmount(short, 'item', { count: 15 }), 'item').done).toBe(8)
    const marked = updateAmount(plan, 'item', { doneIds: piecesOf(plan, tools).map(({ piece }) => piece.id), doneUnnamed: 2 })
    const larger = updateAmount(updateAmount(marked, 'item', { count: 1 }), 'item', { count: 15 })
    expect(amountOf(larger, 'item')).toMatchObject({ done: 10, doneIds: amountOf(marked, 'item').doneIds, doneUnnamed: 2 })
    tools.count = null
    expect(amountOf(setNoArt(setNoArt(plan, ['t1'], true), ['t1'], false), 'item').done).toBe(8)
  })

  it('남은 개수를 넘는 옛 기록을 제한하고 완료한 도구를 빼거나 복원할 때 다시 센다', () => {
    const plan = sortInto(sortInto(example('hunt'), 't1', 'next'), 't2', 'next')
    const tools = amountOf(plan, 'item')
    tools.done = 7
    expect(doneCount(plan, tools)).toBe(6)
    expect(tools.done).toBe(7)
    expect(amountOf(updateAmount(plan, 'item', { daysEach: 3 }), 'item').done).toBe(7)
    const moved = sortInto(plan, 't3', 'next', true)
    expect(amountOf(moved, 'item').done).toBe(5)
    const back = sortInto(moved, 't3', 'now')
    expect(amountOf(back, 'item').done).toBe(6)
    expect(amountOf(updateAmount(back, 'item', { done: 12 }), 'item').done).toBe(6)
    expect(amountOf(updateAmount(back, 'item', { count: 3 }), 'item').done).toBe(3)
  })

  it('직접 늘린 이름 없는 칸의 완료 수와 개별 도구의 표시를 함께 보존한다', () => {
    const plan = updateAmount(example('hunt'), 'item', { count: 10, done: 9 })
    const moved = sortInto(plan, 't1', 'next')
    expect(amountOf(moved, 'item')).toMatchObject({ count: 9, done: 8, doneUnnamed: 1 })
    const back = sortInto(moved, 't1', 'now')
    expect(amountOf(back, 'item')).toMatchObject({ count: 10, done: 9 })
  })

  it('세 칸 중 두 개를 완료한 뒤 남은 이름을 채워도 어느 도구인지 정하지 않은 한 개가 남는다', () => {
    const plan = example('hunt')
    plan.sets[0].items = plan.sets[0].items.slice(0, 1)
    const marked = updateAmount(plan, 'item', { count: 3, done: 2 })
    const named = addPiece(addPiece(marked, 'item', { name: '솔' }).plan, 'item', { name: '비누' }).plan
    const tools = amountOf(named, 'item')
    expect(doneCount(named, tools)).toBe(2)
    expect(tools).toMatchObject({ doneIds: ['t1'], doneUnnamed: 1 })
    expect(amountDays(named, tools)).toBe(2)
    expect(amountLines(named)).toContain('청소 도구 3개, 하나에 2일, 완료 2개 (대걸레, 1개는 어느 것인지 안 정함)')
  })

  it('이름 채우기, 완료와 취소, 미루기와 복원, 총수 변경을 섞어도 기획서와 작업일이 맞는다', () => {
    let seed = 58
    const pick = (n: number) => Math.floor(((seed = (seed * 16807) % 2147483647) / 2147483647) * n)
    for (let run = 0; run < 20; run++) {
      let plan = example('hunt')
      plan.sets[0].items = []
      let total = 6
      let pending = 3
      const finished = new Set<string>()
      plan = updateAmount(plan, 'item', { count: total, done: pending })
      for (let step = 0; step < 50; step++) {
        const tools = amountOf(plan, 'item')
        const all = plan.sets[0].items
        const here = active(all)
        const op = pick(5)
        if (op === 0 && here.length < total) {
          plan = addPiece(plan, 'item', { name: `도구 ${step}` }).plan
        } else if (op === 1 && here.length) {
          const { id } = here[pick(here.length)]
          plan = toggleDone(plan, tools, id, null)
          if (!finished.delete(id)) {
            finished.add(id)
            pending = Math.max(0, pending - 1)
          }
        } else if (op === 2 && all.length) {
          const item = all[pick(all.length)]
          plan = sortInto(plan, item.id, item.out ? 'now' : 'next')
          total += item.out ? 1 : -1
        } else {
          total = here.length + pick(6)
          plan = setCount(plan, tools, total)
        }
        const now = amountOf(plan, 'item')
        const named = active(plan.sets[0].items).filter(item => finished.has(item.id))
        const expected = Math.min(total, named.length + pending)
        expect(countOf(plan, now)).toBe(total)
        expect(doneCount(plan, now)).toBe(expected)
        expect(amountDays(plan, now)).toBe(2 * (total - expected))
        expect(new Set(now.doneIds)).toEqual(finished)
        if (total) expect(amountLines(plan).join('\n')).toContain(`청소 도구 ${total}개, 하나에 2일, 완료 ${expected}개`)
      }
    }
  })

  it('그림 없이 쓰는 동안에는 완료 수에서 빼고 다시 넣으면 표시가 돌아온다', () => {
    const plan = updateAmount(example('hunt'), 'item', { doneIds: ['t1'] })
    const hidden = setNoArt(plan, ['t1'], true)
    expect(amountOf(hidden, 'item')).toMatchObject({ done: 0, doneIds: ['t1'] })
    expect(amountOf(setNoArt(hidden, ['t1'], false), 'item').done).toBe(1)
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
