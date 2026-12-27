import { describe, expect, it } from 'vitest'
import { blankPlan } from '../../src/shared/blank'
import { addPiece } from '../../src/shared/edit'
import { nameChanges } from '../../src/shared/personName'

const empty = () => blankPlan({ first: 'play', text: '', genres: [] }, new Date())

describe('인물의 옛 이름이 남은 문장', () => {
  it('고른 문장만 바꾸고 붙은 조사와 이름의 경계를 살핀다', () => {
    const line = '소라가 참소라를 줍는다. 소라의 소라빛 돌은 소라에게 준다. 소라2와 소라별.'
    const { plan } = addPiece(empty(), 'scene', { line, people: ['소라'] })
    const { hits, next } = nameChanges(plan, '소라', '은별')
    expect(next).toEqual(plan)
    expect(hits.map((hit) => hit.after.trim())).toEqual(['은별이 참소라를 줍는다.', '은별의 소라빛 돌은 은별에게 준다.'])
    const result = nameChanges(plan, '소라', '은별', new Set([hits[1].key])).next
    expect(result.story.scenes[0]).toMatchObject({ line: '소라가 참소라를 줍는다. 은별의 소라빛 돌은 은별에게 준다. 소라2와 소라별.', people: ['소라'] })
    expect(plan.story.scenes[0].line).toBe(line)
  })

  it('세계관과 장면, 두 번 쓰는 복선의 원문을 한 번씩 찾는다', () => {
    let plan = addPiece(empty(), 'law', { why: '첫 편찬원이 썼다' }).plan
    plan = addPiece(plan, 'place', { line: '첫 편찬원의 집', art: '첫 편찬원' }).plan
    plan = addPiece(plan, 'past', { name: '첫 편찬원과 약속' }).plan
    const seed = addPiece(plan, 'seed', { text: '첫 편찬원을 찾아라' })
    plan = addPiece(seed.plan, 'scene', { title: '첫 편찬원', plants: [seed.id] }).plan
    plan = addPiece(plan, 'scene', { needs: [seed.id] }).plan
    plan = addPiece(plan, 'person', { name: '첫 편찬원', picture: '첫 편찬원' }).plan
    const { hits } = nameChanges(plan, '첫 편찬원', '소라')
    expect(hits).toHaveLength(5)
    const { next } = nameChanges(plan, '첫 편찬원', '소라', new Set(hits.map((one) => one.key)))
    expect(next.world.laws[0].why).toBe('소라가 썼다')
    expect(next.world.places[0]).toMatchObject({ line: '소라의 집', art: '첫 편찬원' })
    expect(next.world.past[0].name).toBe('소라와 약속')
    expect(next.story.seeds[0].text).toBe('소라를 찾아라')
    expect(next.story.people).toEqual(plan.story.people)
    expect(next.story.scenes.flatMap((one) => one.needs)).toEqual([seed.id])
    expect(next.story.scenes.flatMap((one) => one.plants)).toEqual([seed.id])
  })

  it('사용 중인 관계만 찾고 이랑과 랑을 받침에 맞춘다', () => {
    const a = addPiece(empty(), 'person', { name: '은별' })
    const b = addPiece(a.plan, 'person', { name: '나리' })
    const { plan, id } = addPiece(b.plan, 'person', { name: '여름', out: true })
    plan.links = [
      { id: 'l1', a: a.id, b: b.id, note: '소라랑 같이 간다' },
      { id: 'l2', a: a.id, b: id, note: '소라랑 돌아온다' }
    ]
    expect(nameChanges(plan, '소라', '은별').hits.map((hit) => hit.after)).toEqual(['은별이랑 같이 간다'])
  })

  it('기호를 그대로 찾고 고른 뒤 고친 문장을 덮어쓰지 않는다', () => {
    const plan = empty()
    plan.story.backdrop = 'A+B, AB, AAAB'
    const { hits } = nameChanges(plan, 'A+B', '$1')
    expect(hits[0].after).toBe('$1, AB, AAAB')
    plan.story.backdrop = 'A+B 변경'
    expect(nameChanges(plan, 'A+B', '$1', new Set([hits[0].key])).next.story.backdrop).toBe('A+B 변경')
  })
})
