import { describe, expect, it } from 'vitest'
import { blankPlan } from '../../src/shared/blank'
import { addDoor, addPiece, addUnit, discard, movePiece, placeUnit, putBack, takeOut } from '../../src/shared/edit'
import { changeGenre, toggleMixedGenre } from '../../src/shared/genre'
import { GENRE_INFO, genreInfo } from '../../src/shared/genres'
import { addSet, renameSet } from '../../src/shared/grid'
import { updateAmount } from '../../src/shared/make'
import { activeUnits, floorOf, playOrder } from '../../src/shared/level'
import { addLink, connections, litBy, removeLink } from '../../src/shared/links'
import { drawer, findPiece, pieceName, updatePiece } from '../../src/shared/pieces'
import { FIRST_IDEAS, GENRES, parsePlan, SHAPES, type Plan } from '../../src/shared/plan'
import { addShape, changeShape, keepShape } from '../../src/shared/shapes'
import { example, EXAMPLES } from './examples'

const names = (plan: Plan): string[] => plan.level.units.map((unit) => unit.name).sort()
const saved = (plan: Plan): boolean => parsePlan(JSON.parse(JSON.stringify(plan))).ok
const NOW = new Date(2026, 11, 24)

describe('모양 바꾸기', () => {
  it.each(EXAMPLES)('%s: 일곱 모양을 돌고 와도 단위와 모양마다의 값이 그대로다', (id) => {
    const start = example(id)
    const [home] = start.level.shapes
    let plan = start
    for (const shape of [...SHAPES, home]) {
      plan = changeShape(plan, 0, shape)
      expect(plan.level.shapes).toEqual([shape])
      expect(names(plan)).toEqual(names(start))
      expect(saved(plan)).toBe(true)
    }
    expect(playOrder(plan).order.map((unit) => unit.id)).toEqual(playOrder(start).order.map((unit) => unit.id))
    for (const unit of start.level.units) {
      expect(plan.level.units.find((other) => other.id === unit.id)?.byShape).toMatchObject(unit.byShape)
    }
    expect(plan.level.doors.slice(0, start.level.doors.length)).toEqual(start.level.doors)
  })

  it('방에서 스테이지로 처음 가면 도는 차례를 따르고, 그 뒤에 바꾼 차례는 방에 다녀와도 남는다', () => {
    const rooms = example('lantern')
    const { order, stuck } = playOrder(rooms)
    const stages = changeShape(rooms, 0, 'stages')
    expect(playOrder(stages).order.map((unit) => unit.id)).toEqual([...order, ...stuck].map((unit) => unit.id))
    const moved = movePiece(stages, 'throne', 'ruin')
    const back = changeShape(changeShape(moved, 0, 'rooms'), 0, 'stages')
    expect(playOrder(back).order[0].id).toBe('throne')
  })

  it('지도 자리는 겹치지 않고, 내 방식으로 처음 가면 차례대로 이어진다', () => {
    const plan = changeShape(example('hunt'), 0, 'free')
    const spots = plan.level.units.map((unit) => unit.byShape.free)
    expect(new Set(spots.map((spot) => `${spot?.x},${spot?.y}`)).size).toBe(spots.length)
    expect(plan.level.doors).toHaveLength(spots.length - 1)
  })

  it('문을 모두 없앤 뒤 다른 모양에 다녀와도 문이 다시 생기지 않는다', () => {
    const plan = example('lantern')
    const bare = { ...plan, level: { ...plan.level, doors: [] } }
    expect(changeShape(changeShape(bare, 0, 'time'), 0, 'rooms').level.doors).toEqual([])
  })

  it('모양 둘을 함께 쓰다가 하나만 남긴다', () => {
    const two = addShape(example('hunt'), 'fork')
    expect(two.level.shapes).toEqual(['time', 'fork'])
    expect(two.level.units.every((unit) => unit.byShape.fork)).toBe(true)
    expect(changeShape(two, 1, 'time')).toBe(two)
    expect(keepShape(two, 'fork').level.shapes).toEqual(['fork'])
  })
})

describe('장르 바꾸기', () => {
  it('모든 장르를 거쳐 돌아오면 모양, 이름, 접은 영역이 돌아온다', () => {
    const start = example('shop')
    let plan = start
    for (const genre of GENRES) {
      plan = changeGenre(plan, genre)
      expect(plan.words.unit).toBe(genre === 'management' ? start.words.unit : plan.words.unit)
      expect(names(plan)).toEqual(names(start))
    }
    plan = changeGenre(changeGenre(plan, null), 'management')
    expect(plan.level.shapes).toEqual(start.level.shapes)
    expect(plan.sets.map((set) => set.name)).toEqual(start.sets.map((set) => set.name))
    expect({ words: plan.words, folded: plan.folded, center: plan.intro.center }).toEqual({ words: start.words, folded: start.folded, center: start.intro.center })
  })

  const market = () => blankPlan({ first: 'play', text: '', genres: ['management'] }, NOW)

  it('모든 장르를 두 바퀴 돌아도 단위와 두 목록을 세는 행의 이름만 바뀐다', () => {
    const start = market()
    const unit = start.make.amounts.find((row) => row.counts === 'units')!
    const initial = updateAmount(start, unit.id, { count: 8, done: 3, doneIds: [], doneUnnamed: 3 })
    let plan = initial
    for (const genre of [...GENRES, null, ...GENRES, 'management'] as const) {
      plan = changeGenre(plan, genre)
      const words = genreInfo(genre).words
      const rows = initial.make.amounts.map((row) => {
        const role = row.counts === 'units' ? 'unit' : start.sets.find((set) => set.id === row.counts)?.role
        return role ? { ...row, name: words[role] } : row
      })
      expect(plan.make).toEqual({ ...initial.make, amounts: rows })
      expect(plan.sets.map((set) => set.name)).toEqual(plan.sets.map((set) => words[set.role]))
    }
  })

  it('직접 적은 기본 이름도 보존하고, 새 이름과 겹치는 행은 합치지 않는다', () => {
    const start = market()
    const item = start.sets.find((set) => set.role === 'item')!
    const named = renameSet(start, item.id, '설비')
    const extra = addSet(named, 'foe', '적').plan
    const unit = extra.make.amounts.find((row) => row.counts === 'units')!
    const plan = changeGenre(updateAmount(extra, unit.id, { name: '계절' }), 'metroidvania')
    expect(plan.make.amounts.map((row) => row.name)).toEqual(['주인공', '적', '설비', '계절', '배경과 소품', '소리', '적'])
    expect(plan.make.amounts.map((row) => row.counts)).toEqual(extra.make.amounts.map((row) => row.counts))
    expect(plan.sets.find((set) => set.id === item.id)?.name).toBe('설비')
    expect(changeGenre(plan, 'management').make.amounts).toEqual(updateAmount(extra, unit.id, { name: '계절' }).make.amounts)
  })

  it('이전 장르로 돌아갈 때도 직접 고친 목록과 옛 파일의 별도 이름을 지킨다', () => {
    const start = market()
    const item = start.sets.find((set) => set.role === 'item')!
    start.make.amounts.find((row) => row.counts === 'units')!.name = '방'
    start.make.amounts.find((row) => row.counts === null)!.name = '손님'
    const changed = renameSet(changeGenre(start, 'metroidvania'), item.id, '온실')
    const back = changeGenre(changed, 'management')
    expect(back.sets.find((set) => set.id === item.id)?.name).toBe('온실')
    expect(back.make.amounts.map((row) => row.name)).toEqual(['주인공', '손님', '온실', '방', '손님', '소리'])
  })

  it('이미 적은 이야기가 있으면 접지 않는다', () => {
    expect(changeGenre(example('rpg'), 'survivors').folded).toEqual([])
    expect(changeGenre(blankPlan({ first: 'play', text: '', genres: ['rpg'] }, NOW), 'puzzle').folded).toEqual(['story', 'people'])
  })

  it('다른 장르를 섞고 뺀다', () => {
    const mixed = toggleMixedGenre(example('rpg'), 'survival')
    expect(mixed.genres).toEqual(['rpg', 'survival'])
    expect(mixed.level.shapes).toEqual(['regions'])
    expect(toggleMixedGenre(mixed, 'survival').genres).toEqual(['rpg'])
  })
})

describe('빈 기획', () => {
  it('떠오른 것 여섯과 장르 열둘을 어떻게 짝지어도 저장할 수 있는 기획이 나온다', () => {
    for (const first of FIRST_IDEAS) {
      for (const genre of [null, ...GENRES]) {
        for (const text of ['', '해가 지면 바다가 굳는다']) {
          const plan = blankPlan({ first, text, genres: genre ? [genre] : [] }, NOW)
          expect(saved(plan)).toBe(true)
          if (text) expect(JSON.stringify({ ...plan, first: null })).toContain(text)
          if (genre) expect(plan.level.shapes).toEqual([GENRE_INFO[genre].shape])
        }
      }
    }
  })

  it('어느 모양에서든 단위 다섯을 이어 더할 수 있다', () => {
    for (const shape of SHAPES) {
      let plan = changeShape(blankPlan({ first: 'play', text: '', genres: [] }, NOW), 0, shape)
      let last: string | null = null
      for (const name of ['하나', '둘', '셋', '넷', '다섯']) {
        const added = addUnit(plan, shape, last, { name })
        plan = added.plan
        last = added.id
      }
      expect(playOrder(plan).order.map((unit) => unit.name)).toEqual(['하나', '둘', '셋', '넷', '다섯'])
      expect(saved(plan)).toBe(true)
    }
  })
})

describe('더하기와 빼기', () => {
  it('갈림길은 같은 층에, 하루와 계절은 같은 철에 더한다', () => {
    const fork = changeShape(example('hunt'), 0, 'fork')
    const target = fork.level.units[2]
    const added = addUnit(fork, 'fork', target.id)
    expect(floorOf(added.plan.level.units[3])).toBe(floorOf(target))
    const shop = example('shop')
    const winter = addUnit(shop, 'days', 'q9')
    expect(winter.plan.level.units.at(-1)?.byShape.days?.season).toBe('season-3')
  })

  it('뺀 조각은 종류와 상관없이 서랍에 있고, 되살리면 이음까지 돌아온다', () => {
    const plan = example('hunt')
    const before = connections(plan)
    for (const id of ['u1', 'c2', 'e2', 'n3', 'y2']) {
      const without = takeOut(plan, id)
      expect(drawer(without).map((ref) => ref.piece.id)).toEqual([id])
      expect(connections(without).has(id)).toBe(false)
      expect(connections(putBack(without, id)).get(id)).toEqual(before.get(id))
    }
  })

  it('되살린 방은 그사이 놓인 방을 피한다', () => {
    const plan = example('lantern')
    const at = plan.level.units[1].byShape.rooms
    const moved = placeUnit(takeOut(plan, 'tower'), 'rooms', 'throne', at?.x ?? 0, at?.y ?? 0)
    const back = putBack(moved, 'tower')
    const spot = (id: string) => back.level.units.find((unit) => unit.id === id)?.byShape.rooms
    expect(Math.abs((spot('tower')?.x ?? 0) - (spot('throne')?.x ?? 0)) >= 184 || Math.abs((spot('tower')?.y ?? 0) - (spot('throne')?.y ?? 0)) >= 128).toBe(true)
  })

  it('빈 조각을 그만두면 문까지 지워진다', () => {
    const plan = example('lantern')
    const { plan: added, id } = addUnit(plan, 'rooms', 'throne')
    expect(added.level.doors).toHaveLength(plan.level.doors.length + 1)
    expect(discard(added, id)).toEqual(plan)
  })

  it('새 장면은 결말 앞에, 새 아이템은 격자의 빈칸에 들어간다', () => {
    const scene = addPiece(example('rpg'), 'scene', { title: '새 장면' }).plan
    expect(scene.story.scenes.slice(-2).map((one) => one.title)).toEqual(['새 장면', '배 위에서 소리 내어 읽는다'])
    const { plan, id } = addPiece(example('hunt'), 'item', { name: '비상벨' })
    const item = findPiece(plan, id)
    const [set] = plan.sets
    if (item?.kind !== 'item') throw new Error('아이템이 없음')
    expect(set.items.filter((one) => one.at.reach === item.piece.at.reach && one.at.form === item.piece.at.form)).toHaveLength(1)
  })

  it('모든 종류를 더하고 고칠 수 있다', () => {
    const kinds = ['loop', 'similar', 'law', 'place', 'side', 'past', 'scene', 'seed', 'person', 'system', 'step', 'item', 'foe', 'unit', 'day', 'action', 'music', 'work'] as const
    for (const kind of kinds) {
      const { plan, id } = addPiece(example('rpg'), kind)
      expect(findPiece(plan, id)?.kind).toBe(kind)
      expect(saved(plan)).toBe(true)
    }
    const renamed = updatePiece(example('rpg'), 'person', 'c1', { name: '새 이름' })
    const person = findPiece(renamed, 'c1')
    expect(person && pieceName(person)).toBe('새 이름')
  })

  it('이미 있는 문은 다시 만들지 않는다', () => {
    const plan = example('lantern')
    expect(addDoor(plan, 'tower', 'ruin')).toEqual({ plan, id: 'd1' })
    expect(activeUnits(plan)).toHaveLength(10)
  })
})

describe('이음', () => {
  it('직접 이은 것과 저절로 이어진 것을 가른다', () => {
    const plan = example('hunt')
    const links = connections(plan)
    expect(links.get('u1')?.get('e1')).toMatch(/^link-/)
    expect(links.get('n1')?.get('e1')).toBeNull()
    expect(connections(addLink(plan, 'n1', 'e1')).get('e1')?.get('n1')).toMatch(/^link-/)
    expect(connections(removeLink(plan, 'e1', 'u1')).get('u1')?.has('e1')).toBe(false)
  })

  it('규칙을 고르면 거기서 나온 적이 나오는 구간까지 밝아진다', () => {
    const plan = example('hunt')
    const lit = litBy(plan, 'u1')
    expect(lit.has('e2')).toBe(true)
    expect(lit.has('n3')).toBe(true)
    expect(lit.has('u1')).toBe(false)
    expect(litBy(plan, 'n1').has('n2')).toBe(false)
  })
})
