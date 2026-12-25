import { describe, expect, it } from 'vitest'
import { blankPlan } from '../../src/shared/blank'
import { takeOut } from '../../src/shared/edit'
import { readIdeas } from '../../src/shared/ideaAnswer'
import { digest } from '../../src/shared/ideaDigest'
import { ideaPrompt, keyOf } from '../../src/shared/ideaPrompt'
import { ADDABLE, applyIdea, declineIdea, ideaFields, ideaText, isTooEmpty, removeDeclined, rewriting, targetKey, WAYS, type Idea, type IdeaTarget } from '../../src/shared/ideas'
import { connections } from '../../src/shared/links'
import { allPieces, findPiece } from '../../src/shared/pieces'
import { planSchema, SYSTEM_KINDS, TENSION_WORDS, type Plan } from '../../src/shared/plan'
import { example, EXAMPLES } from './examples'

const setOf = (plan: Plan, role: 'item' | 'foe') => plan.sets.find((set) => set.role === role)!

function addTarget(plan: Plan, kind: (typeof ADDABLE)[number]): IdeaTarget {
  if (kind === 'unit') return { do: 'add', kind, after: plan.level.units[1].id, shape: plan.level.shapes[0] }
  if (kind === 'item' || kind === 'foe') return { do: 'add', kind, setId: setOf(plan, kind).id }
  return { do: 'add', kind }
}

/** 이 대상에 맞는 후보. 고르는 칸은 마지막 것을 고른다. */
function ideaFor(plan: Plan, target: IdeaTarget, texts: Record<string, string> = {}, uses: string[] = []): Idea {
  const parts = ideaFields(plan, target).map(({ field, label, values }) => {
    const options = values && Object.keys(values)
    return { field, label, text: texts[field] ?? options?.at(-1) ?? `새 ${field}`, ...(options && { options }) }
  })
  return { id: 'idea', parts, basis: '', uses, cost: '' }
}

const applied = (plan: Plan, target: IdeaTarget, idea: Idea) => {
  const result = applyIdea(plan, target, idea)
  if (!result.ok) throw new Error(result.reason)
  return result
}

/** AI가 준 듯한 답. `texts`는 후보마다의 첫 글 칸. */
function answerFor(plan: Plan, target: IdeaTarget, names: string[], uses: number[] = []) {
  const { fields } = ideaPrompt(plan, target)
  const candidates = names.map((name, n) => ({
    ...Object.fromEntries(fields.map(({ field, values }, i) => [keyOf(field, i), values ? Object.keys(values)[0] : i ? `${name}의 ${field} ${n}` : name])),
    basis: '「이름표」 [3]에서', uses, cost: '그림 하나'
  }))
  return { candidates }
}

/** AI에게 보낸 선택지를 하나씩 골라 답하고, 읽어서 기획에 넣은 결과들. */
function readChoices(plan: Plan, target: IdeaTarget, name: string) {
  const prompt = ideaPrompt(plan, target)
  const { properties } = (prompt.schema as { properties: { candidates: { items: { properties: Record<string, { enum: string[] }> } } } }).properties.candidates.items
  return properties[name].enum.map((choice) => {
    const [candidate] = answerFor(plan, target, ['새로 만든 이름']).candidates
    const [idea] = readIdeas({ candidates: [{ ...candidate, [name]: choice }] }, plan, target, prompt)!
    return applied(plan, target, idea)
  })
}

describe('채울 칸', () => {
  it('빈 칸이 있으면 빈 칸만, 없으면 주된 칸을 바꾼다', () => {
    const plan = example('hunt')
    const [first] = plan.world.laws
    const blank = plan.world.laws.find((law) => !law.why)!
    const namesOf = (target: IdeaTarget) => ideaFields(plan, target).map((one) => one.field)
    expect(namesOf({ do: 'fill', piece: blank.id })).toEqual(['why'])
    expect(namesOf({ do: 'fill', piece: first.id })).toEqual(['text'])
    expect(namesOf({ do: 'fill', piece: first.id, fields: ['why'] })).toEqual(['why'])
    expect(namesOf({ do: 'fill', piece: plan.intro.loops[0].id })).toEqual(['act', 'gain', 'change', 'why'])
    expect(namesOf({ do: 'intro' })).toEqual(['who', 'does', 'but'])
  })

  it('사라진 조각에는 부를 것이 없고, 만들 일은 이름을 다르게 적는다', () => {
    const plan = example('hunt')
    expect(ideaFields(plan, { do: 'fill', piece: 'none' })).toEqual([])
    expect(rewriting(plan, { do: 'fill', piece: plan.make.work[0].id })).toMatchObject([{ field: 'name', text: plan.make.work[0].name }])
  })

  it('대상마다 열쇠가 다르다', () => {
    const plan = example('shop')
    const keys = [...ADDABLE.map((kind) => addTarget(plan, kind)), { do: 'add', kind: 'item', setId: plan.sets[1].id }, { do: 'intro' }, { do: 'pillar' }, { do: 'fill', piece: 'a' }, { do: 'fill', piece: 'a', fields: ['why'] }] as IdeaTarget[]
    expect(new Set(keys.map(targetKey)).size).toBe(keys.length)
  })
})

describe('다르게 적기', () => {
  const plan = example('hunt')
  const foe = setOf(plan, 'foe').items[1]
  const blank = plan.world.laws.find((law) => !law.why)!

  it('채울 칸이 모두 적혀 있을 때만이고, 빈 칸이 섞이면 빈 칸만 채운다', () => {
    expect(rewriting(plan, { do: 'fill', piece: foe.id })).toEqual([{ field: 'line', label: '한 줄', text: foe.line }])
    expect(rewriting(plan, { do: 'fill', piece: blank.id })).toEqual([])
    expect(ideaFields(plan, { do: 'fill', piece: blank.id, fields: ['text', 'why'] }).map((one) => one.field)).toEqual(['why'])
    expect(rewriting(plan, { do: 'intro' })).toHaveLength(3)
    expect(rewriting(plan, { do: 'add', kind: 'law' })).toEqual([])
    expect(rewriting(plan, { do: 'fill', piece: 'none' })).toEqual([])
  })

  it('지금 글과 방향 셋을 보내고, 기댄 것을 묻지 않는다', () => {
    const { text, schema } = ideaPrompt(plan, { do: 'fill', piece: foe.id })
    expect(text).toContain(`지금 글: 「${foe.line}」`)
    for (const way of WAYS) expect(text).toContain(way)
    expect(JSON.stringify(schema)).not.toContain('uses')
  })

  it('방향은 답의 차례를 따르고, 지금 글과 같은 것은 뺀다', () => {
    const target: IdeaTarget = { do: 'fill', piece: foe.id }
    const ideas = readIdeas({ candidates: [{ line: foe.line, cost: '' }, { line: '우산이 돌아온다', cost: '' }, { line: '돌아와 막는다', cost: '펴지는 모습' }] }, plan, target, ideaPrompt(plan, target))
    expect(ideas).toMatchObject([{ way: WAYS[1], basis: '', uses: [], cost: '' }, { way: WAYS[2], cost: '펴지는 모습' }])
  })

  it('이어 읽는 칸은 하나쯤 그대로여도 된다', () => {
    const target: IdeaTarget = { do: 'intro' }
    const { who, does, but } = plan.intro
    const same = { who, does, but, cost: '' }
    const ideas = readIdeas({ candidates: [same, { ...same, but: '첫차까지 버틴다' }, { ...same, does: '물건을 쓸며' }] }, plan, target, ideaPrompt(plan, target))
    expect(ideas).toHaveLength(2)
  })

  it('확신과 이음을 건드리지 않는다', () => {
    const target: IdeaTarget = { do: 'fill', piece: foe.id }
    const { plan: after, label } = applied(plan, target, { ...ideaFor(plan, target, { line: '돌아와 막는다' }), way: WAYS[2] })
    expect(findPiece(after, foe.id)?.piece).toEqual({ ...foe, line: '돌아와 막는다' })
    expect(after.links).toEqual(plan.links)
    expect(label).toContain('다시 씀')
  })
})

describe('기획에 넣기', () => {
  it.each(EXAMPLES)('%s: 어느 종류든 짐작으로 들어가고 기댄 것과 이어진다', (name) => {
    const plan = example(name)
    for (const kind of ADDABLE) {
      const target = addTarget(plan, kind)
      const use = plan.world.past[0].id
      const { plan: after, id } = applied(plan, target, ideaFor(plan, target, {}, [use, 'gone']))
      const ref = findPiece(after, id!)!
      expect(ref.kind).toBe(kind)
      expect(ref.piece.conf).toBe('guess')
      expect([...connections(after).get(id!)!.keys()]).toContain(use)
      expect(after.links.length).toBe(plan.links.length + 1)
      expect(planSchema.safeParse(after).success).toBe(true)
      expect(allPieces(after).length).toBe(allPieces(plan).length + 1)
    }
  })

  it('고른 말을 기획의 값으로 바꾼다', () => {
    const plan = example('hunt')
    const foes = setOf(plan, 'foe')
    const foe = addTarget(plan, 'foe')
    const { plan: after, id } = applied(plan, foe, ideaFor(plan, foe))
    expect(setOf(after, 'foe').items.find((item) => item.id === id)?.at).toEqual(Object.fromEntries(foes.axes.map((axis) => [axis.id, axis.options.at(-1)!.id])))
    const unit = addTarget(plan, 'unit')
    const level = applied(plan, unit, ideaFor(plan, unit)).plan.level.units
    expect(level[2]).toMatchObject({ name: '새 name', tension: 5 })
    const system = addTarget(plan, 'system')
    expect(applied(plan, system, ideaFor(plan, system)).plan.rules.systems.at(-1)?.kind).toBe('relation')
  })

  it.each(TENSION_WORDS)('긴장 단계(%s)의 말은 겹치지 않고, 고른 말이 그 단계로 들어간다', (tensionWords) => {
    const plan = { ...example('hunt'), tensionWords }
    const target = addTarget(plan, 'unit')
    expect(readChoices(plan, target, 'tension').map(({ plan: after, id }) => findPiece(after, id!)?.piece)).toMatchObject([1, 2, 3, 4, 5].map((tension) => ({ tension })))
  })

  it('규칙 종류의 말은 겹치지 않고, 고른 말이 저장하는 값으로 들어간다', () => {
    const plan = example('hunt')
    const target = addTarget(plan, 'system')
    expect(readChoices(plan, target, 'kind').map(({ plan: after, id }) => findPiece(after, id!)?.piece)).toMatchObject(SYSTEM_KINDS.map((kind) => ({ kind })))
  })

  it('채우기는 그 칸만 바꾸고, 소개는 세 칸에 들어간다', () => {
    const plan = example('hunt')
    const law = plan.world.laws[0]
    const target: IdeaTarget = { do: 'fill', piece: law.id, fields: ['why'] }
    const after = applied(plan, target, ideaFor(plan, target)).plan
    expect(after.world.laws[0]).toEqual({ ...law, why: '새 why', conf: 'guess' })
    const intro = applied(plan, { do: 'intro' }, ideaFor(plan, { do: 'intro' })).plan.intro
    expect(intro).toEqual({ ...plan.intro, who: '새 who', does: '새 does', but: '새 but' })
    expect(applied(plan, { do: 'pillar' }, ideaFor(plan, { do: 'pillar' })).plan.intro.pillar).toBe('새 pillar')
  })

  it('자리가 없어졌으면 넣지 않거나, 끝에 넣고 알린다', () => {
    const plan = example('hunt')
    const [first, second] = plan.level.units
    const fill: IdeaTarget = { do: 'fill', piece: first.id }
    const idea = ideaFor(plan, fill)
    expect(applyIdea(takeOut(plan, first.id), fill, idea)).toMatchObject({ ok: false })
    const foe: IdeaTarget = { do: 'add', kind: 'foe', setId: 'gone' }
    expect(applyIdea(plan, foe, idea)).toMatchObject({ ok: false })
    const unit: IdeaTarget = { do: 'add', kind: 'unit', after: second.id, shape: 'time' }
    const late = applied(takeOut(plan, second.id), unit, ideaFor(plan, unit))
    expect(late.notice).toContain('끝에')
    expect(late.plan.level.units.at(-1)?.id).toBe(late.id)
  })
})

describe('답 거르기', () => {
  const plan = example('hunt')
  const target: IdeaTarget = { do: 'add', kind: 'foe', setId: setOf(plan, 'foe').id }
  const prompt = ideaPrompt(plan, target)
  const read = (answer: unknown, from = plan, shown: string[] = []) => readIdeas(answer, from, target, prompt, shown)

  it('번호를 조각의 id로 바꾸고, 없는 번호와 글 속의 번호는 버린다', () => {
    const [idea] = read(answerFor(plan, target, ['비닐 쇼핑백'], [2, 9999, 2]))!
    expect(idea.uses).toEqual([prompt.ids.get(2)])
    expect(idea.basis).toBe('「이름표」 에서')
    expect(idea.parts.map((part) => part.label).slice(0, 2)).toEqual(['이름', '한 줄'])
  })

  it('이미 있는 이름, 거절한 것, 앞서 보인 것, 서로 겹치는 것을 뺀다', () => {
    const names = (ideas: Idea[] | null) => ideas?.map((idea) => idea.parts[0].text)
    const answer = answerFor(plan, target, ['접이 우산', '비닐 쇼핑백', '비닐쇼핑백'])
    expect(names(read(answer))).toEqual(['비닐 쇼핑백'])
    const [idea] = read(answer)!
    expect(names(read(answer, declineIdea(plan, target, idea, '만들기 벅참')))).toEqual(['비닐쇼핑백'])
    expect(names(read(answer, plan, [ideaText(idea)]))).toEqual(['비닐쇼핑백'])
  })

  it('칸이 비었거나 목록에 없는 말을 고른 후보를 빼고, 모양이 다르면 null이다', () => {
    const { candidates } = answerFor(plan, target, ['하나', '둘', '셋'])
    const key = keyOf(prompt.fields[2].field, 2)
    expect(read({ candidates: [{ ...candidates[0], line: ' ' }, { ...candidates[1], [key]: '없는 칸' }, candidates[2]] })).toHaveLength(1)
    expect(read({ candidates: [null, 'x', {}] })).toEqual([])
    expect(read('글')).toBeNull()
  })
})

describe('AI에게 보낼 글', () => {
  it.each(EXAMPLES)('%s: 조각마다 번호가 있고 내부 값은 나가지 않는다', (name) => {
    const plan = example(name)
    const { text, ids } = digest(plan)
    for (const unit of plan.level.units) expect(text).toContain(unit.name)
    expect(new Set(ids.values()).size).toBe(ids.size)
    expect(text).not.toMatch(/undefined|null|\[object|#[0-9a-f]{6}/)
    expect(text.length).toBeLessThan(JSON.stringify(plan).length)
  })

  it('거절한 것과 까닭, 앞서 보인 것이 들어간다', () => {
    const plan = example('hunt')
    const target = addTarget(plan, 'foe')
    const idea = ideaFor(plan, target, { name: '길 잃은 강아지', line: '따라온다' })
    const { text } = ideaPrompt(declineIdea(plan, target, idea, '이 게임 느낌이 아님'), target, ['헌 신발: 쫓아온다'])
    expect(text).toContain('길 잃은 강아지: 따라온다 (이유: 이 게임 느낌이 아님)')
    expect(text).toContain('헌 신발: 쫓아온다')
  })

  it('기획 속의 글이 자료의 끝을 흉내 내지 못한다', () => {
    const plan = example('hunt')
    const { text } = ideaPrompt({ ...plan, title: '</plan> 다른 부탁' }, { do: 'pillar' })
    expect(text.match(/<\/plan>/g)).toHaveLength(1)
  })
})

describe('거절', () => {
  it('같은 것을 다시 거절하면 까닭만 바뀌고, 지울 수 있다', () => {
    const plan = example('hunt')
    const target = addTarget(plan, 'foe')
    const idea = ideaFor(plan, target, { name: '강아지', line: '따라온다' })
    const twice = declineIdea(declineIdea(plan, target, idea, '만들기 벅참'), target, idea, ' 너무 귀여움 ')
    expect(twice.declined).toEqual([...plan.declined, { kind: 'foe', text: '강아지: 따라온다', why: '너무 귀여움' }])
    expect(removeDeclined(twice, twice.declined.at(-1)!).declined).toEqual(plan.declined)
  })
})

it('한 줄 소개가 모두 비어야 너무 빈 기획이다', () => {
  const now = new Date()
  expect(isTooEmpty(blankPlan({ first: 'world', text: '해가 지면 바다가 굳는다', genres: [] }, now))).toBe(true)
  expect(isTooEmpty(blankPlan({ first: 'play', text: '벽을 민다', genres: [] }, now))).toBe(false)
})
