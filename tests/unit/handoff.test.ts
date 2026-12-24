import { describe, expect, it } from 'vitest'
import { planBrief } from '../../src/shared/brief'
import { newAssetRequest, newGameRequest, newRoomsRequest } from '../../src/shared/handoff'
import { compareGame, linkPiece } from '../../src/shared/match'
import { updatePiece } from '../../src/shared/pieces'
import type { Plan } from '../../src/shared/plan'
import { example, EXAMPLES } from './examples'
import { asset, GAME_ID, reading, room } from './linkFixtures'

const plan = example('lantern')

describe('aixel에서 만들기', () => {
  it('이름과 하는 일을 채운다', () => {
    expect(newAssetRequest(plan, reading(), 'spear')).toEqual({
      ok: true,
      request: {
        library: '/library', screen: 'new-asset', kind: 'character', name: '교대 못 받은 창병', request: '교대 못 받은 창병. 긴 창. 찌르고 나면 안쪽이 빈다',
        gameId: GAME_ID, plan: { id: plan.id, piece: 'spear' }
      }
    })
    expect(newAssetRequest(plan, reading(), 't1')).toMatchObject({ request: { kind: 'item' } })
    expect(newAssetRequest(plan, reading(), 't1', 'effect')).toMatchObject({ request: { kind: 'effect' } })
  })

  it('라이브러리가 모르는 게임의 ID는 보내지 않는다', () => {
    const built = newAssetRequest(plan, reading({ isInLibrary: false }), 'spear')
    expect(built.ok && built.request).not.toHaveProperty('gameId')
  })

  it('aixel이 거절할 것은 보내기 전에 알린다', () => {
    const named = (name: string): Plan => updatePiece(plan, 'foe', 'spear', { name })
    expect(newAssetRequest(named(' '), reading(), 'spear')).toMatchObject({ ok: false, reason: expect.stringContaining('이름을 먼저') })
    expect(newAssetRequest(named('창'.repeat(41)), reading(), 'spear')).toMatchObject({ ok: false, reason: expect.stringContaining('40자') })
    expect(newAssetRequest(plan, reading({ library: null }), 'spear')).toMatchObject({ ok: false, reason: expect.stringContaining('라이브러리') })
    expect(newAssetRequest(plan, reading(), 'ruin').ok).toBe(false)
    const long = newAssetRequest(updatePiece(plan, 'foe', 'spear', { line: '긴 글 '.repeat(900) }), reading(), 'spear')
    expect(long.ok && [...long.request.request].length).toBe(2000)
  })
})

describe('Workbench에서 만들기', () => {
  it('새 게임에 이름, 화면 크기, 보는 방향을 채운다', () => {
    expect(newGameRequest(plan, '/games/등불')).toEqual({
      ok: true, request: { screen: 'new-game', folder: '/games/등불', name: '마지막 등불', size: [960, 540], view: 'side', genre: 'side-action', plan: { id: plan.id } }
    })
    expect(newGameRequest(example('rpg'), '/g')).not.toHaveProperty('request.genre')
  })

  it('Workbench가 거절할 새 게임은 보내기 전에 알린다', () => {
    expect(newGameRequest({ ...plan, title: ' ' }, '/g').ok).toBe(false)
    expect(newGameRequest({ ...plan, title: '등'.repeat(81) }, '/g')).toMatchObject({ ok: false, reason: expect.stringContaining('80자') })
    expect(newGameRequest({ ...plan, title: ' 마지막\n등불 ' }, '/g')).toMatchObject({ request: { name: '마지막 등불' } })
    for (const width of [63, 4097]) expect(newGameRequest({ ...plan, look: { ...plan.look, width } }, '/g')).toMatchObject({ ok: false, reason: expect.stringContaining('64~4096') })
  })

  it('고른 방과 그 사이의 문만 보낸다', () => {
    const game = reading()
    const built = newRoomsRequest(plan, game, compareGame(plan, game), ['ruin', 'tower', 'bell'])
    expect(built).toMatchObject({
      ok: true,
      request: { folder: game.folder, rooms: [{ piece: 'ruin', name: '노을 폐허', at: [0, 1091], start: true }, { piece: 'tower' }, { piece: 'bell' }], doors: [{ a: 'ruin', b: 'tower' }] }
    })
  })

  it('이미 있는 이웃 방을 함께 적고, 손으로 이은 방은 폴더 이름까지 적는다', () => {
    const game = reading({ rooms: [room({ folder: 'r1' }), room({ folder: 'r2' })], planned: { plan: plan.id, rooms: { ruin: 'r1' } } })
    const linked = linkPiece(plan, 'gate', 'r2')
    const built = newRoomsRequest(linked, game, compareGame(linked, game), ['tower'])
    expect(built.ok && built.request.rooms.map(({ piece, room }) => [piece, room])).toEqual([['ruin', undefined], ['tower', undefined], ['gate', 'r2']])
    expect(built.ok && built.request.doors).toEqual([{ a: 'ruin', b: 'tower' }, { a: 'tower', b: 'gate' }])
  })

  it('이름이 너무 긴 방은 보내지 않고, 줄이 나뉜 이름은 한 줄로 보낸다', () => {
    const named = (name: string): Plan => updatePiece(plan, 'unit', 'ruin', { name })
    const send = (from: Plan) => newRoomsRequest(from, reading(), compareGame(from, reading()), ['ruin'])
    expect(send(named('방'.repeat(81)))).toMatchObject({ ok: false, reason: expect.stringContaining('80자') })
    expect(send(named(' 노을\n폐허 '))).toMatchObject({ request: { rooms: [{ name: '노을 폐허' }] } })
  })

  it('만들 방이 없거나 다른 기획의 게임이면 보내지 않는다', () => {
    const made = reading({ rooms: [room({ folder: 'r1' })], planned: { plan: plan.id, rooms: { ruin: 'r1' } } })
    expect(newRoomsRequest(plan, made, compareGame(plan, made), ['ruin']).ok).toBe(false)
    const other = reading({ planned: { plan: 'plan-other', rooms: {} } })
    expect(newRoomsRequest(plan, other, compareGame(plan, other), ['ruin'])).toMatchObject({ ok: false, reason: expect.stringContaining('다른 기획') })
  })
})

describe('기획 글', () => {
  it.each(EXAMPLES)('보기 %s의 세계관, 이야기, 규칙, 레벨을 모두 적고 id는 적지 않는다', (id) => {
    const from = example(id)
    const text = planBrief(from)
    const written = [...from.world.laws.map((law) => law.text), ...from.story.scenes.map((scene) => scene.title), ...from.rules.steps.map((step) => step.name), ...from.level.units.map((unit) => unit.name)]
    for (const words of written) expect(text).toContain(words)
    expect(text).toContain('게임에 저절로 들어가지 않습니다')
    expect(text).not.toMatch(/undefined|\[object|이름 없음/)
  })

  it('이은 게임에서는 폴더 이름과 다른 곳을 알려 준다', () => {
    const game = reading({ assets: [asset({ name: 'aixel_1', plannedAs: { id: plan.id, piece: 'spear' } })], screen: { width: 480, height: 270, isDefault: false } })
    const text = planBrief(plan, { game, view: compareGame(plan, game) })
    expect(text).toContain('교대 못 받은 창병: 게임에 있음, 에셋 폴더 `aixel_1`')
    expect(text).toContain('화면 크기: 기획은 960×540, 게임은 480×270')
  })

  it('빈 기획도 적는다', () => {
    expect(planBrief({ ...plan, title: '', sets: [], links: [], level: { ...plan.level, units: [], doors: [] } })).toContain('# 이름 없는 게임 기획')
  })
})
