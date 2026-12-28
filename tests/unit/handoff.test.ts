import { describe, expect, it } from 'vitest'
import { planBrief } from '../../src/shared/brief'
import { setDoorNeed, setDoorOpens, takeOut, turnDoor } from '../../src/shared/edit'
import { newGoal } from '../../src/shared/goal'
import { newAssetRequest, newGameRequest, newRoomsRequest, resendRequest, type Built } from '../../src/shared/handoff'
import { gameSummary, roomsSummary } from '../../src/shared/handoffSummary'
import type { NewRoomsRequest } from '../../src/shared/game'
import { compareGame, linkPiece } from '../../src/shared/match'
import { updatePiece } from '../../src/shared/pieces'
import type { Block, Goal, Plan, Unit } from '../../src/shared/plan'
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
      ok: true, request: { screen: 'new-game', folder: '/games/등불', name: '마지막 등불', size: [960, 540], view: 'side', genre: 'side-action', heroHeight: 92, plan: { id: plan.id } }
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

describe('목표, 스케치, 문 조건', () => {
  const unit = (from: Plan, values: Partial<Unit>, id = 'ruin'): Plan => updatePiece(from, 'unit', id, values)
  const goal = (values: Partial<Goal> = {}): Goal => newGoal({ item: 't1', count: 3, destination: '괘종시계\n앞', action: '시계추가 흔들림', ...values })
  const send = (from: Plan, ids = ['ruin'], game = reading()): Built<NewRoomsRequest> => newRoomsRequest(from, game, compareGame(from, game), ids)
  const roomOf = (built: Built<NewRoomsRequest>, id = 'ruin') => (built.ok ? built.request.rooms.find((one) => one.piece === id) : undefined)
  const t1 = plan.sets.flatMap((set) => set.items).find((item) => item.id === 't1')?.name

  it('목표의 아이템과 수, 갈 곳, 연출을 보낸다', () => {
    expect(roomOf(send(unit(plan, { goal: goal() })))?.goal).toEqual({ item: 't1', name: t1, count: 3, destination: '괘종시계 앞', action: '시계추가 흔들림' })
    expect(roomOf(send(plan))).not.toHaveProperty('goal')
  })

  it('아이템에 이은 에셋이 있으면 함께 적는다', () => {
    const game = reading({ assets: [asset({ name: '태엽', assetId: 'spring', kind: 'item' })] })
    expect(roomOf(send(linkPiece(unit(plan, { goal: goal() }), 't1', 'spring'), ['ruin'], game))?.goal?.asset).toBe('spring')
  })

  it('안 고르거나 서랍에 든 아이템, 글로만 적은 목표는 보내지 않고 까닭을 보인다', () => {
    const cases: [Plan, string][] = [
      [unit(plan, { goal: goal({ item: null }) }), '아직 고르지 않아'],
      [takeOut(unit(plan, { goal: goal() }), 't1'), '아직 고르지 않아'],
      [unit(plan, { goal: goal({ kind: 'note', note: '새벽까지 버티기' }) }), '새벽까지 버티기']
    ]
    for (const [from, why] of cases) {
      const built = send(from)
      expect(roomOf(built)).not.toHaveProperty('goal')
      expect(built.ok && roomsSummary(from, compareGame(from, reading()), built.request).stay.map((row) => row.detail).join()).toContain(why)
    }
  })

  it.each(['top', 'angled', 'side'] as const)('%s 시점에서 고를 수 있는 도형의 용도를 기획서와 전송 전에 안내한다', (value) => {
    const from = { ...plan, look: { ...plan.look, view: value } }
    const game = reading({ view: { value, isDefault: false } })
    const built = send(from, ['ruin'], game)
    if (!built.ok) throw new Error(built.reason)
    const brief = planBrief(from)
    const detail = roomsSummary(from, compareGame(from, game), built.request).choose.find(({ what }) => what === '노을 폐허의 스케치')?.detail
    if (value === 'side') {
      expect(brief).toContain('방 스케치: 발판 4개를 그려 둠')
      expect(brief).not.toContain('막힌 바닥')
      expect(detail).toBe('도형 4개를 방에 겹쳐 보고 발판, 바닥, 장식으로 나눕니다')
      return
    }
    expect(brief).toContain('방 스케치: 도형 4개를 그려 둠')
    expect(brief).not.toContain('방 스케치: 발판')
    for (const text of [brief.split('## 방 배치표')[1], detail]) {
      expect(text).toMatch(/막힌 바닥.*장식/)
      expect(text).not.toContain('발판')
    }
  })

  it('스케치는 칸에 맞추고 밖을 잘라 보낸다. 앱이 넣은 그림은 보내지 않는다', () => {
    const rooms = { x: 0, y: 0, blocks: [[0, 44, 96, 10], [29, 28, 26, 3]] as Block[] }
    expect(roomOf(send(unit(plan, { byShape: { rooms } })))).not.toHaveProperty('sketch')
    expect(roomOf(send(unit(plan, { byShape: { rooms }, sketch: [[-4, 50.4, 20, 10], [200, 0, 5, 5], [10, 10, 4, 2]] })))?.sketch).toEqual({ size: [96, 54], blocks: [[0, 50, 16, 4], [10, 10, 4, 2]] })
    expect(roomOf(send(plan))?.sketch?.blocks).toEqual([[0, 42, 96, 12], [0, 31, 40, 3], [44, 21, 26, 3], [74, 31, 22, 3]])
    expect(roomOf(send(unit(plan, { sketch: [] })))).not.toHaveProperty('sketch')
  })

  it('문 조건을 방향대로 보내고, 능력이 필요한 문은 메모라고 알린다', () => {
    const keyed = setDoorNeed(setDoorOpens(turnDoor(plan, 'd1'), 'd1', 'key'), 'd1', 't1')
    const built = send(setDoorNeed(keyed, 'd2', 'lamp'), ['ruin', 'tower', 'gate'])
    expect(built.ok && built.request.doors).toEqual([{ a: 'tower', b: 'ruin', need: { id: 't1', name: t1 }, opens: 'key' }, { a: 'tower', b: 'gate', need: { id: 'lamp', name: expect.any(String) } }])
    if (!built.ok) throw new Error(built.reason)
    const summary = roomsSummary(keyed, compareGame(keyed, reading()), built.request)
    expect(summary.apply.map((row) => row.detail)).toContain(`열쇠: ${t1}`)
    expect(summary.stay.map((row) => row.detail).join()).toContain('아직 지원하지 않습니다')
    expect(setDoorOpens(keyed, 'd1', null).level.doors[0].opens).toBeUndefined()
  })

  it('이미 만든 방을 다시 보낼 때는 그 방들과 사이의 문만, 있는 것을 모두 적는다', () => {
    const game = reading({ rooms: [room({ folder: 'r1' }), room({ folder: 'r2' })], planned: { plan: plan.id, rooms: { ruin: 'r1', tower: 'r2' } } })
    const from = unit(plan, { goal: goal() })
    const view = compareGame(from, game)
    const built = resendRequest(from, game, view)
    expect(built).toMatchObject({ ok: true, request: { screen: 'new-rooms', rooms: [{ piece: 'ruin', goal: { count: 3 }, sketch: { size: [96, 54] } }, { piece: 'tower' }], doors: [{ a: 'ruin', b: 'tower' }] } })
    expect(built.ok && roomsSummary(from, view, built.request).apply[0]).toMatchObject({ what: '이미 만든 방 2개', detail: expect.stringContaining('그대로 둡니다') })
    // 이웃이라 끼운 방에도 목표와 스케치를 적는다. 없으면 기획에서 뺀 것으로 읽힌다.
    expect(roomOf(send(from, ['gate'], game), 'tower')).toHaveProperty('sketch')
    expect(resendRequest(plan, reading(), compareGame(plan, reading()))).toMatchObject({ ok: false })
  })

  it('새 게임의 주인공 키는 화면 높이로 센 정수다', () => {
    const usual = { ...plan, look: { ...plan.look, heroPercent: 16 } }
    const built = newGameRequest(usual, '/g')
    expect(built).toMatchObject({ request: { heroHeight: 86 } })
    expect(built.ok && gameSummary(usual, built.request).choose[0].detail).toContain('기획 86px (화면 높이 540px의 16%)')
    expect(newGameRequest({ ...plan, look: { ...plan.look, heroPercent: 120 } }, '/g')).toMatchObject({ ok: false, reason: expect.stringContaining('주인공 키') })
  })

  it('기획서에 목표와 문 조건을 적는다', () => {
    const brief = planBrief(setDoorOpens(unit(plan, { goal: goal() }), 'd1', 'switch'))
    expect(brief).toContain(`목표: ${t1} 3개 이상 모으기. 도착할 곳: 괘종시계`)
    expect(brief).toContain('(스위치 필요)')
  })
})

describe('기획 글', () => {
  it.each(EXAMPLES)('보기 %s의 세계관, 이야기, 규칙, 레벨을 모두 적고 id는 적지 않는다', (id) => {
    const from = example(id)
    const text = planBrief(from)
    const written = [...from.world.laws.map((law) => law.text), ...from.story.scenes.map((scene) => scene.title), ...from.rules.steps.map((step) => step.name), ...from.level.units.map((unit) => unit.name)]
    for (const words of written) expect(text).toContain(words)
    expect(text).toContain('게임에 자동으로 반영되지는 않습니다')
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
