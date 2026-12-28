import { expect, it } from 'vitest'
import { blankPlan } from '../../src/shared/blank'
import { planBrief } from '../../src/shared/brief'
import { findings } from '../../src/shared/checks'
import { addPiece, addUnit, putBack, takeOut } from '../../src/shared/edit'
import { gainVerb } from '../../src/shared/gains'
import { changeGenre, toggleMixedGenre } from '../../src/shared/genre'
import { addSet } from '../../src/shared/grid'
import { digest } from '../../src/shared/ideaDigest'
import { applyIdea } from '../../src/shared/ideas'
import { reachable, stageElements } from '../../src/shared/level'
import { plannedCount } from '../../src/shared/make'
import { planSchema, type Plan } from '../../src/shared/plan'
import { growthLine, joinSame } from '../../src/shared/rules'

const blank = () => blankPlan({ first: 'play', text: '수문지기의 패', genres: ['deckbuilder'] }, new Date())
const texts = (plan: Plan) => [planBrief(plan), digest(plan).text]

it('시작 덱 합계에는 보관한 카드와 적을 빼고 제작 분량은 종류만 센다', () => {
  const first = addPiece(blank(), 'item', { name: '자갈 둑', startCopies: 6 })
  const second = addPiece(first.plan, 'item', { name: '돌팔매', startCopies: 2 })
  const third = addPiece(second.plan, 'item', { name: '징검돌' })
  const { plan } = addPiece(third.plan, 'foe', { name: '물살' })
  for (const text of texts(plan)) {
    expect(text).toContain('3종 · 시작 덱 8장')
    expect(text).toMatch(/자갈 둑.*시작 덱 6장/)
    expect(text).toMatch(/징검돌.*시작 덱 0장/)
    expect(text).not.toMatch(/물살.*시작 덱/)
  }
  const amount = plan.make.amounts.find((a) => a.counts === plan.sets[0].id)!
  expect(plannedCount(plan, amount)).toBe(3)
  const out = takeOut(plan, first.id)
  for (const text of texts(out)) expect(text).toContain('2종 · 시작 덱 2장')
  expect(texts(putBack(out, first.id))).toEqual(texts(plan))
})

it('옛 파일에 장수를 채우지 않고 다른 장르에서는 숨겼다가 돌아오면 살린다', () => {
  const { plan } = addPiece(blank(), 'item', { name: '물길' })
  expect(JSON.stringify(planSchema.parse(plan))).not.toContain('startCopies')
  const deck = addPiece(plan, 'item', { name: '여울', startCopies: 4 }).plan
  const other = changeGenre(deck, 'roguelite')
  for (const text of texts(other)) expect(text).not.toContain('시작 덱')
  for (const text of texts(changeGenre(other, 'deckbuilder'))) expect(text).toContain('2종 · 시작 덱 4장')
  for (const startCopies of [-1, 1.5]) expect(() => addPiece(plan, 'item', { startCopies })).toThrow()
})

it('AI로 설명을 다시 써도 장수를 유지한다', () => {
  const { plan, id } = addPiece(blank(), 'item', { name: '자갈 둑', line: '물이 차는 걸 막는다', startCopies: 3 })
  const result = applyIdea(plan, { do: 'fill', piece: id }, {
    id: 'short', way: '더 짧게', parts: [{ field: 'line', label: '설명', text: '물을 막는다' }], uses: [], basis: '', cost: ''
  })
  if (!result.ok) throw new Error(result.reason)
  for (const text of texts(result.plan)) expect(text).toMatch(/자갈 둑.*물을 막는다.*시작 덱 3장/)
})

it('덱빌딩을 섞은 기획에서도 카드 목록마다 따로 더한다', () => {
  const mixed = toggleMixedGenre(changeGenre(blank(), 'roguelite'), 'deckbuilder')
  const first = addPiece(mixed, 'item', { name: '자갈 둑', startCopies: 5 })
  const second = addSet(first.plan, 'item', '다른 인물의 패')
  const { plan } = addPiece(second.plan, 'item', { name: '돌팔매', startCopies: 7 }, second.id)
  for (const text of texts(plan)) {
    expect(text).toContain('1종 · 시작 덱 5장')
    expect(text).toContain('1종 · 시작 덱 7장')
  }
})

const missing = (plan: Plan) => findings(plan, new Date()).filter(({ id }) => id.startsWith('untaught:'))

it('시작 카드가 한쪽 길의 추가 보상이어도 모든 길에서 쓸 수 있다', () => {
  const card = addPiece(blank(), 'item', { name: '통행증', startCopies: 1 })
  const pier = addUnit(card.plan, 'fork', null, { name: '옛 부두', gains: [card.id] })
  const other = addUnit(pier.plan, 'fork', null, { name: '새 부두' })
  const { plan } = addUnit(other.plan, 'fork', null, { name: '갑문', needs: [card.id], byShape: { fork: { floor: 1, odds: 30 } } })
  const saved = JSON.stringify(plan)
  expect(missing(plan)).toEqual([])
  const { columns } = growthLine(plan)
  expect(columns[0].gains[0].ref.piece.id).toBe(card.id)
  expect(columns[2].missing).toEqual([])
  expect(columns[2].fromDeck).toMatchObject([{ count: 1, ref: { piece: { id: card.id } } }])
  expect(stageElements(plan).elementsOf(plan.level.units[0]).fresh).toEqual([])
  const [brief, ai] = texts(plan)
  expect(brief).toMatch(/옛 부두[^#]*- 얻는 것: 통행증/)
  expect(brief).toMatch(/갑문[^#]*- 처음부터 가진 카드: 통행증/)
  expect(ai).toMatch(/옛 부두.*얻는 것: (\[\d+\]).*처음부터 가진 카드: \1/)
  expect(ai).toMatch(/갑문.*처음부터 가진 카드: (\[\d+\]).*있어야 하는 것: \1/)
  for (const text of [brief, ai]) expect(text).not.toMatch(/처음 얻는 것|일부 길에서만 배운 요소/)
  expect(JSON.stringify(plan)).toBe(saved)
  const empty = addPiece(blank(), 'item', { name: '통행증', startCopies: 0 })
  expect(missing(addUnit(empty.plan, 'fork', null, { needs: [empty.id] }).plan)).toHaveLength(1)
})

it('시작 덱은 덱빌딩에서만 적용하고 이은 성장도 같은 카드로 본다', () => {
  const card = addPiece(blank(), 'item', { name: '지름길', startCopies: 3 })
  const step = addPiece(card.plan, 'step', { name: '지름길' })
  const first = addUnit(step.plan, 'fork', null, { name: '골목', needs: [step.id] })
  expect(missing(first.plan)).toHaveLength(1)
  const plan = joinSame(first.plan, step.id, card.id)
  expect(missing(plan)).toEqual([])
  const other = changeGenre(plan, 'roguelite')
  expect(missing(other)).toHaveLength(1)
  expect(gainVerb(other)).toBe('처음 얻는')
  for (const text of texts(other)) expect(text).not.toContain('처음부터 가진 카드')
  const back = changeGenre(other, 'deckbuilder')
  expect(missing(back)).toEqual([])
  expect(gainVerb(back)).toBe('얻는')
  expect(growthLine(back).columns[0].fromDeck).toMatchObject([{ count: 3 }])
})

it('이어진 방에서도 시작 덱에 문을 여는 카드가 있으면 지나간다', () => {
  const mixed = toggleMixedGenre(changeGenre(blank(), 'metroidvania'), 'deckbuilder')
  const card = addPiece(mixed, 'item', { name: '나루표', startCopies: 1 })
  const a = addUnit(card.plan, 'rooms', null, { name: '나루' })
  const b = addUnit(a.plan, 'rooms', null, { name: '섬' })
  b.plan.level.doors = [{ id: 'ferry', a: a.id, b: b.id, need: card.id }]
  expect(reachable(b.plan).has(b.id)).toBe(true)
  expect(reachable(toggleMixedGenre(b.plan, 'deckbuilder')).has(b.id)).toBe(false)
})
