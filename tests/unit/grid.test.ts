import { describe, expect, it } from 'vitest'
import { blankPlan } from '../../src/shared/blank'
import { addPiece, putBack, takeOut } from '../../src/shared/edit'
import {
  addAxis, addOption, addSet, chooseAxis, firstHome, gridAxes, gridOf, homesOf, pairsOf, placeItem, removeAxis, removeEmptySet, removeOption,
  setTested, stepFrom, toggleHome, togglePair, type Cell
} from '../../src/shared/grid'
import { changeGenre } from '../../src/shared/genre'
import { GENRE_AXES } from '../../src/shared/genres'
import { ideaPrompt } from '../../src/shared/ideaPrompt'
import { applyIdea, ideaFields, targetKey, type Idea, type IdeaTarget } from '../../src/shared/ideas'
import { moveGain } from '../../src/shared/level'
import { addLink, connections } from '../../src/shared/links'
import { active, findPiece } from '../../src/shared/pieces'
import { GENRES, parsePlan, type Genre, type Item, type ItemSet, type Plan } from '../../src/shared/plan'
import { example, EXAMPLES } from './examples'

const setOf = (plan: Plan, id = 'item'): ItemSet => plan.sets.find((set) => set.id === id)!
const itemOf = (plan: Plan, id: string): Item => findPiece(plan, id)!.piece as Item
const saved = (plan: Plan): boolean => parsePlan(JSON.parse(JSON.stringify(plan))).ok
const countIn = (set: ItemSet): number => {
  const grid = gridOf(set)!
  return grid.rows.flat().reduce((sum, one) => sum + one.items.length, 0) + grid.unplaced.length
}

describe('격자', () => {
  it.each(EXAMPLES)('%s: 목록의 모든 것이 칸이나 「아직 자리 없음」에 한 번씩 있다', (name) => {
    for (const set of example(name).sets) expect(countIn(set)).toBe(active(set.items).length)
  })

  it.each(['x', 'y'] as const)('메뉴를 연 방향(%s)에 새 기준을 놓고 다른 기준과 카드의 값은 보존한다', (side) => {
    const plan = example('hunt')
    const { plan: added, id } = addAxis(plan, 'item', '시기', ['처음', '끝'], side)
    const other = side === 'x' ? 'y' : 'x'
    expect(setOf(added)).toMatchObject({ [side]: id, [other]: setOf(plan)[other], items: setOf(plan).items })
  })

  it('기준이 없으면 격자가 없고, 하나면 한 줄, 둘이면 격자다', () => {
    const { plan, id } = addSet(example('hunt'), 'item', '모자')
    expect(gridOf(setOf(plan, id))).toBeNull()
    const one = addAxis(plan, id, '언제 쓰나', ['처음', '끝']).plan
    expect(gridOf(setOf(one, id))).toMatchObject({ y: null, rows: [[{}, {}]] })
    const two = addAxis(one, id, '값', ['싸다', '보통', '비싸다']).plan
    expect(gridOf(setOf(two, id))!.rows.map((row) => row.length)).toEqual([2, 2, 2])
    expect(gridAxes(setOf(two, id)).x?.name).toBe('언제 쓰나')
    expect(saved(two)).toBe(true)
  })

  it('고른 기준이 파일에서 사라졌어도 남은 기준으로 보인다', () => {
    const set = setOf(example('hunt'))
    const axes = gridAxes({ ...set, x: 'gone', y: 'reach' })
    expect([axes.x?.id, axes.y?.id]).toEqual(['form', 'reach'])
    expect(gridAxes({ ...set, x: null, y: null }).y?.id).toBe('form')
  })

  it('새로 더한 것은 자리를 정할 때까지 「아직 자리 없음」에 있다', () => {
    const { plan, id } = addPiece(example('hunt'), 'item', { name: '빗자루' })
    expect(gridOf(setOf(plan))!.unplaced.map((item) => item.id)).toEqual([id])
  })
})

describe('칸 옮기기', () => {
  const plan = example('hunt')

  it('보이는 두 기준만 바꾸고 나머지는 둔다', () => {
    const moved = placeItem(plan, 't1', { reach: 'reach-2', form: 'form-1' })
    expect(itemOf(moved, 't1')).toEqual({ ...itemOf(plan, 't1'), at: { reach: 'reach-2', form: 'form-1', when: 'when-0' } })
    expect(itemOf(placeItem(plan, 't1', null), 't1').at).toEqual({ when: 'when-0' })
  })

  it('제자리에 놓으면 아무것도 바뀌지 않는다', () => {
    expect(placeItem(plan, 't1', { reach: 'reach-0', form: 'form-0' })).toBe(plan)
    expect(placeItem(plan, 'gone', { reach: 'reach-0' })).toBe(plan)
  })
})

describe('기준과 칸 빼기', () => {
  const plan = example('hunt')
  const set = setOf(plan)

  it('칸을 빼면 거기 있던 것만 자리가 없어지고, 서랍에 든 것도 되살리면 거기 모인다', () => {
    const inCell = set.items.filter((item) => item.at.reach === 'reach-1').map((item) => item.id)
    const drawn = takeOut(plan, inCell[0])
    const after = removeOption(drawn, 'item', 'reach', 'reach-1')
    expect(gridOf(setOf(after))!.unplaced.map((item) => item.id)).toEqual(inCell.slice(1))
    expect(gridOf(setOf(putBack(after, inCell[0])))!.unplaced.map((item) => item.id)).toEqual(inCell)
    expect(setOf(after).items).toHaveLength(set.items.length)
  })

  it('기준을 빼면 남은 기준으로 격자를 이루고, 모두 빼면 그냥 목록이 된다', () => {
    let after = removeAxis(plan, 'item', 'reach')
    expect([setOf(after).x, setOf(after).y].sort()).toEqual(['form', 'when'])
    expect(countIn(setOf(after))).toBe(set.items.length)
    for (const other of ['form', 'when']) {
      const one = setOf(removeAxis(after, 'item', other))
      expect(one).toMatchObject({ x: other === 'form' ? 'when' : 'form', y: null })
      expect(gridOf(one)!.rows).toHaveLength(1)
    }
    after = removeAxis(removeAxis(after, 'item', 'form'), 'item', 'when')
    expect(setOf(after)).toMatchObject({ x: null, y: null, axes: [] })
    expect(gridOf(setOf(after))).toBeNull()
    expect(setOf(after).items.map((item) => item.name)).toEqual(set.items.map((item) => item.name))
  })

  it('같은 기준을 다른 쪽에 고르면 둘이 맞바뀌고, 자리는 그대로다', () => {
    const swapped = setOf(chooseAxis(plan, 'item', 'x', 'form'))
    expect([swapped.x, swapped.y]).toEqual(['form', 'reach'])
    expect(swapped.items).toEqual(set.items)
    const other = setOf(chooseAxis(plan, 'item', 'y', 'when'))
    expect([other.x, other.y]).toEqual(['reach', 'when'])
  })

  it('칸을 더하면 빈 줄이 생긴다', () => {
    const { plan: after, id } = addOption(plan, 'item', 'form', '제자리')
    expect(gridOf(setOf(after))!.rows.at(-1)).toMatchObject([{ cell: { form: id }, items: [] }, { items: [] }, { items: [] }])
  })
})

describe('목록', () => {
  it('더하면 만들 양에서도 세고, 빈 목록만 없앨 수 있다', () => {
    const plan = example('hunt')
    const { plan: added, id } = addSet(plan, 'foe', '손님')
    expect(added.make.amounts.at(-1)).toMatchObject({ name: '손님', counts: id })
    expect(removeEmptySet(added, id)).toEqual(plan)
    expect(removeEmptySet(plan, 'item')).toBe(plan)
    const used = addPiece(added, 'foe', {}, id)
    const drawn = takeOut(used.plan, used.id)
    expect(removeEmptySet(drawn, id)).toBe(drawn)
  })
})

describe('짝과 나오는 곳', () => {
  it('짝은 같은 목록 안에서만 세고, 다시 누르면 끊긴다', () => {
    const plan = example('hunt')
    const names = (now: Plan): string[] => pairsOf(setOf(now), 't1', connections(now)).map((item) => item.id)
    const before = names(plan)
    const free = setOf(plan).items.find((item) => item.id !== 't1' && !before.includes(item.id))!
    const paired = togglePair(plan, 't1', free.id)
    expect(names(paired).sort()).toEqual([...before, free.id].sort())
    expect(names(togglePair(paired, free.id, 't1'))).toEqual(before)
    expect(names(togglePair(plan, 't1', 'e1'))).toEqual(before)
  })

  it('처음 얻는 곳은 겪는 차례에서 가장 앞이다', () => {
    const plan = example('hunt')
    const [first, second] = plan.level.units
    expect(firstHome(moveGain(plan, 't2', second.id), 't2')?.id).toBe(second.id)
    const both = { ...plan, level: { ...plan.level, units: plan.level.units.map((unit) => ([first.id, second.id].includes(unit.id) ? { ...unit, gains: ['t2'] } : unit)) } }
    expect(firstHome(both, 't2')?.id).toBe(first.id)
    expect(firstHome(plan, 'gone')).toBeNull()
  })

  it('적이 나오는 곳을 켜고 끈다', () => {
    const plan = example('hunt')
    const [unit] = homesOf(plan, 'e1')
    const without = toggleHome(plan, 'e1', unit.id)
    expect(homesOf(without, 'e1').map((one) => one.id)).not.toContain(unit.id)
    expect(homesOf(toggleHome(without, 'e1', unit.id), 'e1').map((one) => one.id)).toContain(unit.id)
  })
})

describe('시험하는 행동', () => {
  const plan = example('lantern')

  it.each(['hard-0', 'hard-1'])('세로 행동을 옮기면 난이도(%s)와 함께 반영하고 직접 연결한 행동은 남긴다', (hard) => {
    const swapped = chooseAxis(plan, 'foe', 'y', 'test')
    const linked = addLink(swapped, 'spear', 'lamp')
    const at = { test: 'test-3', hard }
    const moved = placeItem(linked, 'spear', at)
    expect(itemOf(moved, 'spear')).toMatchObject({ at, tests: 'wall' })
    expect(moved.links).toEqual(linked.links)
    expect(connections(moved).get('spear')?.has('lamp')).toBe(true)
    expect(itemOf(linked, 'spear').tests).toBe('run')
  })

  it('대각선으로 옮겨 서로 다른 두 행동이 겹치면 기존 요구 행동을 유지한다', () => {
    const both = example('lantern')
    setOf(both, 'foe').axes[1].options[1].name = '구르기'
    const at = { test: 'test-3', hard: 'hard-1' }
    expect(itemOf(placeItem(both, 'spear', at), 'spear')).toMatchObject({ at, tests: 'run' })
  })

  it('난이도만 바꾸면 요구 행동을 보존하고, 다른 열로 옮길 때만 그 열의 행동을 쓴다', () => {
    const blank = blankPlan({ first: 'play', text: '밟기', genres: ['metroidvania'] }, new Date())
    const { plan, id: throwId } = addPiece(blank, 'action', { name: '던지기' })
    const set = plan.sets.find((one) => one.role === 'foe')!
    const [across, down] = set.axes
    across.options[0].name = '던지기'
    across.options[1].name = '밟기'
    down.options[0].name = '던지기'
    const rows = gridOf(set)!.rows
    const original = plan.look.actions[0].id
    const foe = addPiece(plan, 'foe', { at: rows[1][0].cell, tests: original })
    const up = placeItem(foe.plan, foe.id, rows[0][0].cell)
    expect(itemOf(up, foe.id)).toMatchObject({ at: rows[0][0].cell, tests: original })
    const swapped = chooseAxis(foe.plan, set.id, 'y', across.id)
    expect(itemOf(placeItem(swapped, foe.id, rows[0][0].cell), foe.id).tests).toBe(original)
    const downAgain = placeItem(up, foe.id, rows[1][0].cell)
    expect(itemOf(downAgain, foe.id).tests).toBe(original)
    const right = placeItem(downAgain, foe.id, rows[1][1].cell)
    expect(itemOf(placeItem(right, foe.id, rows[1][0].cell), foe.id).tests).toBe(throwId)
  })

  it('칸의 이름이 행동과 같으면 옮길 때 함께 바뀌고, 행동을 바꾸면 칸도 따라간다', () => {
    const moved = placeItem(plan, 'spear', { test: 'test-3', hard: 'hard-0' })
    expect(itemOf(moved, 'spear').tests).toBe('wall')
    expect(itemOf(setTested(plan, 'spear', 'lamp'), 'spear')).toMatchObject({ tests: 'lamp', at: { test: 'test-2', hard: 'hard-0' } })
  })

  it('맞는 칸이 없는 행동으로 바꾸면 자리가 없어지고, 행동과 상관없는 기준은 그대로다', () => {
    expect(itemOf(setTested(plan, 'spear', 'roll'), 'spear')).toMatchObject({ tests: 'roll', at: { hard: 'hard-0' } })
    const hunt = example('hunt')
    expect(itemOf(setTested(hunt, 'e1', 'a2'), 'e1').at).toEqual(itemOf(hunt, 'e1').at)
    expect(itemOf(placeItem(hunt, 'e1', { move: 'move-2', big: 'big-2' }), 'e1').tests).toBe(itemOf(hunt, 'e1').tests)
  })
})

describe('빈 칸에서 부른 후보', () => {
  const plan = example('hunt')
  const cell: Cell = { reach: 'reach-1', form: 'form-0' }
  const target: IdeaTarget = { do: 'add', kind: 'item', setId: 'item', at: cell }
  const idea: Idea = { id: 'idea', basis: '', uses: [], cost: '', parts: [{ field: 'name', label: '이름', text: '빗자루' }, { field: 'axis:when', label: '언제 좋나', text: '큰 것 하나', options: [] }] }

  it('정한 두 기준은 묻지 않고 글로 알리며, 나머지 기준만 묻는다', () => {
    expect(ideaFields(plan, target).map((one) => one.field)).toEqual(['name', 'line', 'axis:when'])
    const { text } = ideaPrompt(plan, target)
    expect(text).toContain('셋 모두 아래 자리에 놓인다')
    expect(text).toContain('- 「닿는 거리」 기준에서 「몇 걸음」. 이미 여기 있는 것: 「물호스」')
    expect(text).toContain('- 「나가는 모양」 기준에서 「둥글게」. 이미 여기 있는 것: 「대걸레」, 「안내 방송」')
    expect(ideaPrompt(plan, { do: 'add', kind: 'item', setId: 'item' }).text).not.toContain('셋 모두')
  })

  it('고르면 그 칸에 들어간다', () => {
    const result = applyIdea(plan, target, idea)
    if (!result.ok) throw new Error(result.reason)
    expect(itemOf(result.plan, result.id!).at).toEqual({ ...cell, when: 'when-2' })
    expect(result.notice).toBeNull()
  })

  it('그사이 칸이 없어졌으면 「아직 자리 없음」에 넣고 알린다', () => {
    const result = applyIdea(removeOption(plan, 'item', 'form', 'form-0'), target, idea)
    if (!result.ok) throw new Error(result.reason)
    expect(gridOf(setOf(result.plan))!.unplaced.map((item) => item.id)).toContain(result.id)
    expect(result.notice).toContain('아직 자리 없음')
  })

  it('칸마다 열쇠가 다르고, 기준의 차례는 상관없다', () => {
    const keyOf = (at?: Cell): string => targetKey({ do: 'add', kind: 'item', setId: 'item', at })
    expect(new Set([keyOf(), keyOf(cell), keyOf({ ...cell, form: 'form-1' })]).size).toBe(3)
    expect(keyOf({ form: 'form-0', reach: 'reach-1' })).toBe(keyOf(cell))
  })
})

describe('방향키로 옮기기', () => {
  const grid = gridOf(setOf(example('hunt')))!
  const step = (id: string, dx: number, dy: number) => stepFrom(grid, id, dx, dy)

  it('옆 칸으로 가고, 가장자리에서는 멈춘다', () => {
    expect(step('t1', 1, 0)).toEqual({ reach: 'reach-1', form: 'form-0' })
    expect(step('t1', 0, 1)).toEqual({ reach: 'reach-0', form: 'form-1' })
    expect(step('t1', -1, 0)).toBeUndefined()
    expect(step('t1', 0, -1)).toBeUndefined()
  })

  it('맨 아래에서 더 내려가면 자리가 없어지고, 위로 올리면 격자로 돌아온다', () => {
    const bottom = grid.rows[2].flatMap((one) => one.items)[0]
    expect(step(bottom.id, 0, 1)).toBeNull()
    const off = gridOf(setOf(placeItem(example('hunt'), bottom.id, null)))!
    expect(stepFrom(off, bottom.id, 0, -1)).toEqual({ reach: 'reach-0', form: 'form-2' })
    expect(stepFrom(off, bottom.id, 1, 0)).toBeUndefined()
  })
})

describe('장르와 처음 기준', () => {
  const blank = (genres: Genre[]): Plan => blankPlan({ first: 'play', text: '', genres }, new Date(2026, 11, 24))
  const axesOf = (plan: Plan): string[][] => plan.sets.map((set) => set.axes.map((axis) => axis.name))

  it('장르를 안 정하면 그냥 목록이고, 정하면 그 장르의 격자다', () => {
    for (const set of blank([]).sets) expect(gridOf(set)).toBeNull()
    for (const genre of GENRES) for (const set of blank([genre]).sets) {
      expect(gridOf(set)!.rows).toHaveLength(3)
      expect(set.axes.map((axis) => axis.name)).toEqual(GENRE_AXES[genre][set.role].map(([name]) => name))
    }
  })

  it('빈 목록의 기준은 장르를 따라 바뀌고, 안 정함으로 돌아가면 없어진다', () => {
    const puzzle = changeGenre(blank(['survivors']), 'puzzle')
    expect(axesOf(puzzle)).toEqual(axesOf(blank(['puzzle'])))
    expect(axesOf(changeGenre(puzzle, null))).toEqual([[], []])
    expect(axesOf(changeGenre(changeGenre(puzzle, null), 'puzzle'))).toEqual(axesOf(puzzle))
  })

  it('적은 것이 있거나 기준을 고쳤으면 장르를 바꿔도 그대로다', () => {
    const start = blank(['survivors'])
    const [items, foes] = start.sets
    const used = addPiece(removeOption(start, foes.id, foes.axes[0].id, foes.axes[0].options[0].id), 'item', { name: '우산' }).plan
    expect(axesOf(changeGenre(used, 'puzzle'))).toEqual(axesOf(start))
    expect(changeGenre(used, 'puzzle').sets[0].axes).toEqual(items.axes)
  })
})
