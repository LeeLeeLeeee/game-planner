import { expect, it } from 'vitest'
import { blankPlan } from '../../src/shared/blank'
import { planBrief } from '../../src/shared/brief'
import { addPiece, putBack, takeOut } from '../../src/shared/edit'
import { changeGenre, toggleMixedGenre } from '../../src/shared/genre'
import { addSet } from '../../src/shared/grid'
import { digest } from '../../src/shared/ideaDigest'
import { applyIdea } from '../../src/shared/ideas'
import { plannedCount } from '../../src/shared/make'
import { planSchema, type Plan } from '../../src/shared/plan'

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
