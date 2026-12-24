import { describe, expect, it } from 'vitest'
import type { GameReading } from '../../src/shared/game'
import { compareGame, fitToGame, gameLinkOf, leaveTodo, linkPiece, setNoArt, type Difference } from '../../src/shared/match'
import { findPiece, updatePiece } from '../../src/shared/pieces'
import type { Plan } from '../../src/shared/plan'
import { takeOut } from '../../src/shared/edit'
import { example } from './examples'
import { asset, reading, room } from './linkFixtures'

const plan = example('lantern')
const mark = (piece: string, id = plan.id) => ({ id, piece })
const madeOf = (from: Plan, game: GameReading, piece: string) => compareGame(from, game).made.get(piece)
const gap = (from: Plan, game: GameReading, id: string): Difference => {
  const found = compareGame(from, game).differences.find((one) => one.id === id)
  if (!found) throw new Error(`다른 곳이 없습니다: ${id}`)
  return found
}
const ids = (from: Plan, game: GameReading): string[] => compareGame(from, game).differences.map((one) => one.id)

describe('짝짓기', () => {
  it('만들 때 남은 표시로 상태 셋을 가른다', () => {
    const game = reading({ assets: [asset({ name: '창병', plannedAs: mark('spear') }), asset({ name: '방패', where: 'library', plannedAs: mark('shield') })] })
    expect(madeOf(plan, game, 'spear')).toMatchObject({ state: 'inGame', by: 'mark' })
    expect(madeOf(plan, game, 'shield')).toMatchObject({ state: 'making', by: 'mark' })
    expect(madeOf(plan, game, 'soot')).toMatchObject({ state: 'none', by: null })
  })

  it('다른 기획의 표시는 보지 않는다', () => {
    const game = reading({ assets: [asset({ name: '창병', plannedAs: mark('spear', 'plan-other') })] })
    expect(madeOf(plan, game, 'spear')?.state).toBe('none')
  })

  it('한 조각에 표시가 둘이면 게임에 있는 것을 쓰고 남은 것은 따로 보인다', () => {
    const [draft, done] = [asset({ name: '창병 1', where: 'library', plannedAs: mark('spear') }), asset({ name: '창병 2', plannedAs: mark('spear') })]
    const view = compareGame(plan, reading({ assets: [draft, done] }))
    expect(view.made.get('spear')?.asset).toBe(done)
    expect(view.loose.assets).toEqual([draft])
  })

  it('사람이 이은 것이 표시보다 먼저다', () => {
    const game = reading({ assets: [asset({ name: '표시', plannedAs: mark('spear') }), asset({ name: '고른 것' })] })
    expect(madeOf(linkPiece(plan, 'spear', 'asset-고른 것'), game, 'spear')).toMatchObject({ by: 'hand', asset: { name: '고른 것' } })
  })

  it('에셋 하나를 조각 둘이 함께 쓴다', () => {
    const game = reading({ assets: [asset({ name: '등지기', plannedAs: mark('hunter') })] })
    const both = linkPiece(plan, 'spear', 'asset-등지기')
    const view = compareGame(both, game)
    expect(view.made.get('hunter')).toMatchObject({ state: 'inGame', by: 'mark' })
    expect(view.made.get('spear')).toMatchObject({ state: 'inGame', by: 'hand' })
    expect(view.loose.assets).toEqual([])
    // 하나를 끊어도 다른 하나는 그대로다.
    const apart = compareGame(linkPiece(both, 'spear', null), game)
    expect([apart.made.get('hunter')?.state, apart.made.get('spear')?.state]).toEqual(['inGame', 'none'])
  })

  it('그림 없이 쓰기로 한 조각은 아직에 넣지 않고, 되돌리면 돌아온다', () => {
    const without = setNoArt(plan, ['spear', 'soot', 'ruin'], true)
    const game = reading({ assets: [asset({ name: '그을음 떼' })] })
    expect(madeOf(without, game, 'spear')?.state).toBe('noArt')
    expect(madeOf(without, game, 'soot')).toMatchObject({ state: 'noArt', suggest: null })
    expect(madeOf(without, game, 'ruin')?.state).toBe('none')
    expect(madeOf(setNoArt(without, ['spear'], false), game, 'spear')?.state).toBe('none')
    expect(madeOf(linkPiece(without, 'soot', 'asset-그을음 떼'), game, 'soot')?.state).toBe('inGame')
  })

  it('이었던 것이 없어지면 알린다', () => {
    expect(madeOf(linkPiece(plan, 'spear', 'gone'), reading(), 'spear')).toMatchObject({ state: 'none', lost: true })
    expect(madeOf(linkPiece(plan, 'ruin', 'gone'), reading(), 'ruin')).toMatchObject({ state: 'none', lost: true })
  })

  it('이름이 같으면 잇지 않고 권하기만 한다', () => {
    const game = reading({ assets: [asset({ name: '그을음떼' })], rooms: [room({ folder: 'bell', name: '종탑' })] })
    expect(madeOf(plan, game, 'soot')).toMatchObject({ state: 'none', suggest: { id: 'asset-그을음떼' } })
    expect(madeOf(plan, game, 'bell')).toMatchObject({ state: 'none', suggest: { id: 'bell' } })
    const twins = reading({ assets: [asset({ name: '그을음 떼', assetId: 'a' }), asset({ name: '그을음 떼', assetId: 'b' })] })
    expect(madeOf(plan, twins, 'soot')?.suggest).toBeNull()
  })

  it('aixel에서 온 것이 아니면 이을 수 없으니 권하지 않는다', () => {
    expect(madeOf(plan, reading({ assets: [asset({ name: '그을음 떼', assetId: null })] }), 'soot')?.suggest).toBeNull()
  })

  it('방은 Workbench가 남긴 표시로 짝짓는다', () => {
    const rooms = [room({ folder: 'r1' }), room({ folder: 'r2', inGame: false })]
    const game = reading({ rooms, planned: { plan: plan.id, rooms: { ruin: 'r1', tower: 'r2' } } })
    expect(madeOf(plan, game, 'ruin')?.state).toBe('inGame')
    expect(madeOf(plan, game, 'tower')?.state).toBe('making')
    expect(madeOf(plan, { ...game, planned: { plan: 'plan-other', rooms: { ruin: 'r1' } } }, 'ruin')?.state).toBe('none')
  })

  it('서랍에 든 조각은 빼고, 다른 게임을 위해 만드는 에셋은 게임에만 있는 것에 넣지 않는다', () => {
    const view = compareGame(takeOut(plan, 'spear'), reading({ assets: [asset({ name: '창병', plannedAs: mark('spear') }), asset({ name: '남의 것', where: 'library', isForGame: false })] }))
    expect(view.made.has('spear')).toBe(false)
    expect(view.loose.assets.map((one) => one.name)).toEqual(['창병'])
  })

  it('직접 잇지 않아도 이 기획에서 만든 게임을 찾는다', () => {
    const link = { folder: '/g', id: 'g', library: null }
    expect(gameLinkOf(plan, [{ link, name: 'g', plan: plan.id }])).toBe(link)
    expect(gameLinkOf(plan, [{ link, name: 'g', plan: null }])).toBeNull()
    const own = { folder: '/own', id: null, library: null }
    expect(gameLinkOf({ ...plan, game: own }, [{ link, name: 'g', plan: plan.id }])).toBe(own)
  })
})

describe('다른 곳', () => {
  const hero = asset({ name: '사냥꾼', role: 'player', height: 84 })
  const spear = asset({ name: '창병', role: 'enemy', plannedAs: mark('spear') })
  const shield = asset({ name: '방패병', role: 'enemy' })
  const ruin = room({ folder: 'room', foes: [{ folder: '창병', count: 1 }, { folder: '방패병', count: 1 }] })
  const game = reading({ assets: [hero, spear, shield], rooms: [ruin], planned: { plan: plan.id, rooms: { ruin: 'room' } } })

  it('시안의 두 곳을 찾는다', () => {
    expect(ids(plan, game)).toEqual(['hero', 'foes:ruin'])
    expect(gap(plan, game, 'hero')).toMatchObject({ plan: '화면 높이의 17%', game: '화면 높이의 15.6% (84px)' })
    expect(gap(plan, game, 'foes:ruin')).toMatchObject({ what: '노을 폐허의 적', plan: '교대 못 받은 창병', game: '교대 못 받은 창병 하나, 방패병 하나' })
  })

  it('기획을 게임에 맞추면 다른 곳이 없어진다', () => {
    const fitted = compareGame(plan, game).differences.reduce(fitToGame, plan)
    expect(ids(fitted, game)).toEqual([])
    expect(fitted.look.heroPercent).toBe(15.6)
    const added = fitted.level.units.find((unit) => unit.id === 'ruin')?.foes.at(-1) ?? ''
    expect(findPiece(fitted, added)?.piece).toMatchObject({ name: '방패병', asset: 'asset-방패병' })
  })

  it('할 일로 남기면 만들 일에 하나만 생기고, 나중에 맞추면 서랍에 들어간다', () => {
    const one = gap(plan, game, 'foes:ruin')
    const left = leaveTodo(plan, one)
    expect(leaveTodo(left, one)).toBe(left)
    expect(left.make.work).toHaveLength(plan.make.work.length + 1)
    expect(gap(left, game, 'foes:ruin').isTodo).toBe(true)
    expect(fitToGame(left, one).make.work.at(-1)).toMatchObject({ gap: 'foes:ruin', out: true })
  })

  it('같은 에셋을 쓰는 적 둘은 하나만 놓여도 둘 다 있는 것이다', () => {
    const both = updatePiece(linkPiece(plan, 'shield', 'asset-창병'), 'unit', 'ruin', { foes: ['spear', 'shield'] })
    expect(ids(both, { ...game, rooms: [{ ...ruin, foes: [{ folder: '창병', count: 2 }] }] })).toEqual(['hero'])
  })

  it('화면 크기와 보는 방향은 기본값이면 기본값이라고 말한다', () => {
    const plain = reading({ screen: { width: 480, height: 270, isDefault: true }, view: { value: 'top', isDefault: false } })
    expect(gap(plan, plain, 'screen').game).toBe('480×270 (따로 정하지 않은 기본값)')
    expect(gap(plan, plain, 'view').game).toBe('위에서 봄')
    const fitted = compareGame(plan, plain).differences.reduce(fitToGame, plan)
    expect(fitted.look).toMatchObject({ width: 480, height: 270, view: 'top' })
  })

  it('아직 안 만든 적은 다르다고 하지 않는다', () => {
    const empty = reading({ rooms: [room({ folder: 'room' })], planned: game.planned })
    expect(ids(plan, empty)).toEqual([])
  })

  it('만드는 중인 방의 적은 견주지 않는다', () => {
    expect(ids(plan, { ...game, rooms: [{ ...ruin, inGame: false }] })).toEqual(['hero'])
  })

  it('보스인지 아닌지를 견준다', () => {
    const boss = reading({ assets: [{ ...spear, role: 'boss' }] })
    expect(gap(plan, boss, 'boss:spear')).toMatchObject({ plan: '보통 적', game: '보스' })
    expect(ids(fitToGame(plan, gap(plan, boss, 'boss:spear')), boss)).toEqual([])
  })

  it('문은 양쪽 방이 모두 있을 때만 견주고, 양쪽으로 맞춘다', () => {
    const rooms = [room({ folder: 'a', leads: ['c'] }), room({ folder: 'b' }), room({ folder: 'c' })]
    const linked = reading({ rooms, planned: { plan: plan.id, rooms: { ruin: 'a', tower: 'b', gate: 'c' } } })
    expect(ids(plan, linked)).toEqual(['door:ruin+tower', 'door:gate+ruin', 'door:gate+tower'])
    const fitted = compareGame(plan, linked).differences.reduce(fitToGame, plan)
    expect(ids(fitted, linked)).toEqual([])
  })
})

describe('파일로 알 수 없는 것', () => {
  const coded = { isCoded: true, planned: { plan: plan.id, rooms: { ruin: 'a', tower: 'b' } }, rooms: [room({ folder: 'a' }), room({ folder: 'b' })] }

  it('코드로 짠 게임의 빈 방과 이어지지 않은 문은 모른다고 한다', () => {
    const game = reading({ ...coded, assets: [asset({ name: '창병', role: 'enemy', plannedAs: mark('spear') })] })
    expect(ids(plan, game)).toEqual([])
    expect(compareGame(plan, game).unknown.map((one) => one.id)).toEqual(expect.arrayContaining(['foes:ruin', 'doors']))
  })

  it('주인공이 둘이면 모른다고 하고, 하나를 이으면 견준다', () => {
    const game = reading({ assets: [asset({ name: '토리', role: 'player', height: 40 }), asset({ name: '토리 새판', role: 'player', height: 90 })] })
    expect(ids(plan, game)).toEqual([])
    expect(compareGame(plan, game).unknown[0]).toMatchObject({ id: 'hero', why: expect.stringContaining('토리, 토리 새판') })
    expect(gap(updatePiece(plan, 'person', 'hunter', { asset: 'asset-토리' }), game, 'hero').game).toContain('40px')
  })

  it('게임의 규칙은 언제나 해 봐야 안다', () => {
    const { unknown } = compareGame(plan, reading())
    expect(unknown.length).toBeGreaterThan(0)
    expect(unknown.every((one) => one.why.includes('코드로 짠 규칙'))).toBe(true)
  })
})
