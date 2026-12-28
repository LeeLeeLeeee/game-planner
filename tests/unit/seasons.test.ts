import { expect, it } from 'vitest'
import { blankPlan } from '../../src/shared/blank'
import { planBrief } from '../../src/shared/brief'
import { addPiece, putBack, takeOut } from '../../src/shared/edit'
import { digest } from '../../src/shared/ideaDigest'
import { plannedCount } from '../../src/shared/make'
import { planSchema, type Plan } from '../../src/shared/plan'
import { removeSeason, setShapes } from '../../src/shared/shapes'

const blank = () => blankPlan({ first: 'play', text: '바람밭', genres: ['farming'] }, new Date())
const texts = (plan: Plan) => [planBrief(plan), digest(plan).text]

it('두 철에 심어도 작물 하나로 세고 표 순서대로 한 줄에 적는다', () => {
  const farm = blank()
  const [spring, , fall] = farm.level.seasons
  const { plan, id } = addPiece(farm, 'item', { name: '별무', seasonIds: [fall.id, spring.id] })
  const amount = plan.make.amounts.find((row) => row.counts === plan.sets[0].id)!
  expect(plannedCount(plan, amount)).toBe(1)
  for (const text of texts(plan)) {
    expect(text.replaceAll('**', '')).toContain('별무 · 심는 철 봄, 가을')
    expect(text.match(/별무/g)).toHaveLength(1)
  }
  const out = takeOut(plan, id)
  for (const text of texts(out)) expect(text).not.toContain('심는 철')
  expect(texts(putBack(out, id))).toEqual(texts(plan))
})

it('계절을 지우면 보관 중인 작물도 그 철만 빼고 마지막 선택은 파일에 남기지 않는다', () => {
  const farm = blank()
  const [first, second] = farm.level.seasons
  const { plan, id } = addPiece(farm, 'item', { name: '별무', seasonIds: [first.id, second.id] })
  const kept = putBack(removeSeason(takeOut(plan, id), first.id), id)
  expect(kept.sets[0].items[0].seasonIds).toEqual([second.id])
  const empty = removeSeason(kept, second.id)
  expect(JSON.stringify(planSchema.parse(empty))).not.toContain('seasonIds')
  for (const text of texts(empty)) expect(text).not.toContain('심는 철')
})

it.each(['management', 'survival'] as const)('%s 기획의 철 이름과 수를 따르고 계절표를 숨기면 글에서도 뺀다', (genre) => {
  const base = blankPlan({ first: 'play', text: '긴 비', genres: [genre] }, new Date())
  base.level.seasons = [{ id: 'rain', name: '우기' }, { id: 'dry', name: '건기' }]
  const { plan } = addPiece(base, 'item', { name: '물통', seasonIds: ['dry', 'rain'] })
  plan.level.seasons[0].name = '장마'
  for (const text of texts(plan)) expect(text).toContain('쓰는 철 장마, 건기')
  const other = setShapes(plan, ['rooms'])
  for (const text of texts(other)) expect(text).not.toContain('쓰는 철')
  for (const text of texts(setShapes(other, ['rooms', 'days']))) expect(text).toContain('쓰는 철 장마, 건기')
})
