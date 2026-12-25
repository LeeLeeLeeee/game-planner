import type { GameReading, NewAssetRequest, NewGameRequest, NewRoomsRequest, RoomGoal, RoomSketch } from './game'
import { goalItem } from './goal'
import { activeDoors, activeUnits, startUnit } from './level'
import { heroPixels } from './look'
import type { GameView } from './match'
import { activePieces, pieceName, type PieceRef } from './pieces'
import type { Genre, Plan, Unit } from './plan'
import { CELL } from './shapes'
import { drawnBlocks, fitBlock, SKETCH } from './sketch'

// aixel과 Workbench에 보낼 요청을 기획에서 채운다. 받은 앱은 채워 놓기만 하고, 만드는 것은 사람이 거기서 누른다.

export type Built<T> = { ok: true; request: T } | { ok: false; reason: string }
export type NewAssetKind = NewAssetRequest['kind']

// 두 앱이 받는 한계. 어긋나면 그 앱이 거절하는데, 거절한 것은 여기로 돌아오지 않으므로 보내기 전에 살핀다.
const ASSET_NAME_MAX = 40
const REQUEST_MAX = 2000
const GAME_NAME_MAX = 80
const ROOM_NAME_MAX = 80
const NEED_NAME_MAX = 80
export const GOAL_TEXT_MAX = 200
const ROOMS_MAX = 100
const BLOCKS_MAX = 500
const SCREEN_MIN = 64
const SCREEN_MAX = 4096

const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim()

/** 인물, 적, 아이템 하나를 aixel의 「새 에셋」으로. `kind`를 안 정하면 아이템만 아이템, 나머지는 캐릭터다. */
export function newAssetRequest(plan: Plan, game: GameReading, pieceId: string, kind?: NewAssetKind): Built<NewAssetRequest> {
  const ref = activePieces(plan).get(pieceId)
  if (ref?.kind !== 'person' && ref?.kind !== 'foe' && ref?.kind !== 'item') return { ok: false, reason: 'aixel에서 만들 수 없는 항목입니다.' }
  const name = oneLine(ref.piece.name)
  if (!name) return { ok: false, reason: '이름을 먼저 적어 주세요.' }
  if (name.length > ASSET_NAME_MAX) return { ok: false, reason: `aixel의 이름은 ${ASSET_NAME_MAX}자까지입니다. 이름을 줄여 주세요.` }
  if (!game.library) return { ok: false, reason: 'aixel 라이브러리를 먼저 골라 주세요.' }
  const about = ref.kind === 'person' ? [ref.piece.can, ref.piece.want && `원하는 것: ${ref.piece.want}`] : [ref.piece.line, ref.piece.boss && '큰 고비에서 만나는 보스']
  return {
    ok: true,
    request: {
      library: game.library, screen: 'new-asset', kind: kind ?? (ref.kind === 'item' ? 'item' : 'character'), name,
      request: [name, ...about].filter(Boolean).join('. ').slice(0, REQUEST_MAX),
      ...(game.id && game.isInLibrary ? { gameId: game.id } : {}),
      plan: { id: plan.id, piece: pieceId }
    }
  }
}

/** Workbench가 아는 장르 셋 가운데 맞는 것. 없으면 비워 둔다. */
function workbenchGenre({ genres, look }: Plan): string | undefined {
  const isAction = (['survivors', 'roguelite', 'sidescroller', 'metroidvania'] as Genre[]).includes(genres[0])
  if (!isAction) return undefined
  return { side: 'side-action', top: 'top-shooter', angled: 'quarter-action' }[look.view]
}

export function newGameRequest(plan: Plan, folder: string): Built<NewGameRequest> {
  const name = oneLine(plan.title)
  if (!name) return { ok: false, reason: '게임 제목을 먼저 적어 주세요.' }
  if (name.length > GAME_NAME_MAX) return { ok: false, reason: `Workbench의 게임 이름은 ${GAME_NAME_MAX}자까지입니다. 제목을 줄여 주세요.` }
  const isInRange = (side: number): boolean => side >= SCREEN_MIN && side <= SCREEN_MAX
  if (!isInRange(plan.look.width) || !isInRange(plan.look.height)) return { ok: false, reason: `Workbench의 화면 크기는 가로와 세로 모두 ${SCREEN_MIN}~${SCREEN_MAX}입니다. 기획의 화면 크기를 고쳐 주세요.` }
  const heroHeight = heroPixels(plan.look.height, plan.look.heroPercent)
  if (heroHeight > plan.look.height) return { ok: false, reason: '주인공 키가 화면 높이보다 큽니다. 「화면과 조작」에서 키를 줄여 주세요.' }
  const genre = workbenchGenre(plan)
  return { ok: true, request: { screen: 'new-game', folder, name, size: [plan.look.width, plan.look.height], view: plan.look.view, ...(genre && { genre }), heroHeight, plan: { id: plan.id } } }
}

/** 고른 단위를 빈 방으로. 이미 있는 이웃 방도 함께 적어, 새 방의 문이 거기에 이어지게 한다. */
export function newRoomsRequest(plan: Plan, game: GameReading, view: GameView, unitIds: string[]): Built<NewRoomsRequest> {
  const chosen = activeUnits(plan).filter((unit) => unitIds.includes(unit.id) && view.made.get(unit.id)?.state === 'none')
  if (!chosen.length) return { ok: false, reason: '새로 만들 방이 없습니다.' }
  const isNew = new Set(chosen.map((unit) => unit.id))
  const isKnown = (id: string): boolean => isNew.has(id) || !!view.made.get(id)?.room
  const doors = activeDoors(plan).filter((door) => isKnown(door.a) && isKnown(door.b) && (isNew.has(door.a) || isNew.has(door.b)))
  return roomsRequest(plan, game, view, new Set([...isNew, ...doors.flatMap((door) => [door.a, door.b])]))
}

/** 이미 만든 방의 목표, 스케치, 문 조건을 다시 보낸다. 바뀐 것을 가리고 적용하는 일은 Workbench에서 한다. */
export function resendRequest(plan: Plan, game: GameReading, view: GameView): Built<NewRoomsRequest> {
  const made = activeUnits(plan).filter((unit) => view.made.get(unit.id)?.room)
  if (!made.length) return { ok: false, reason: '아직 게임에 만든 방이 없습니다.' }
  return roomsRequest(plan, game, view, new Set(made.map((unit) => unit.id)))
}

function roomsRequest(plan: Plan, game: GameReading, view: GameView, ids: Set<string>): Built<NewRoomsRequest> {
  if (game.planned && game.planned.plan !== plan.id) return { ok: false, reason: '다른 기획에서 이 게임의 방을 만들고 있어 여기서는 보낼 수 없습니다.' }
  const units = activeUnits(plan).filter((unit) => ids.has(unit.id))
  const long = units.find((unit) => oneLine(unit.name).length > ROOM_NAME_MAX)
  if (long) return { ok: false, reason: `Workbench의 방 이름은 ${ROOM_NAME_MAX}자까지입니다. 이름을 줄여 주세요: ${long.name}` }
  if (units.length > ROOMS_MAX) return { ok: false, reason: `한 번에 방 ${ROOMS_MAX}개까지 보낼 수 있습니다. 지금은 ${units.length}개입니다.` }
  const crowded = units.find((unit) => drawnBlocks(unit).length > BLOCKS_MAX)
  if (crowded) return { ok: false, reason: `스케치의 도형은 방마다 ${BLOCKS_MAX}개까지 보낼 수 있습니다. 도형을 줄여 주세요: ${crowded.name}` }
  const start = startUnit(plan)
  const pieces = activePieces(plan)
  const rooms = units.map((unit): NewRoomsRequest['rooms'][number] => {
    const ref = pieces.get(unit.id)
    const at = placeOf(unit, game)
    const made = view.made.get(unit.id)
    const byHand = made?.by === 'hand' ? made.room?.folder : undefined
    const [goal, sketch] = [goalOf(unit, pieces, view), sketchOf(unit)]
    return {
      piece: unit.id, name: oneLine(ref ? pieceName(ref) : unit.name), ...(at && { at }), ...(unit === start && { start: true }), ...(byHand && { room: byHand }),
      ...(goal && { goal }), ...(sketch && { sketch })
    }
  })
  const doors = activeDoors(plan).filter((door) => door.a !== door.b && ids.has(door.a) && ids.has(door.b)).map(({ a, b, need, opens }) => {
    const ref = need ? pieces.get(need) : undefined
    return { a, b, ...(ref && { need: { id: ref.piece.id, name: cut(pieceName(ref), NEED_NAME_MAX) } }), ...(opens && { opens }) }
  })
  return { ok: true, request: { screen: 'new-rooms', folder: game.folder, plan: { id: plan.id }, rooms, doors } }
}

const cut = (text: string, max: number): string => oneLine(text).slice(0, max).trim()

/** 아이템까지 고른 목표만 보낸다. 글로만 적은 목표는 기획판에 남는다. */
function goalOf({ goal }: Unit, pieces: Map<string, PieceRef>, view: GameView): RoomGoal | undefined {
  const ref = goalItem(goal, pieces)
  if (!goal || !ref) return undefined
  const asset = view.made.get(ref.piece.id)?.asset?.assetId
  return {
    item: ref.piece.id, name: cut(pieceName(ref), NEED_NAME_MAX), count: goal.count,
    destination: cut(goal.destination, GOAL_TEXT_MAX), action: cut(goal.action, GOAL_TEXT_MAX), ...(asset && { asset })
  }
}

function sketchOf(unit: Unit): RoomSketch | undefined {
  const blocks = drawnBlocks(unit).flatMap((block) => { const fit = fitBlock(block); return fit ? [fit] : [] })
  return blocks.length ? { size: [SKETCH.width, SKETCH.height], blocks } : undefined
}

/** 기획의 지도에서 한 칸은 게임의 화면 하나다. */
function placeOf({ byShape }: Unit, { screen }: GameReading): [number, number] | undefined {
  const at = byShape.rooms ?? byShape.regions ?? byShape.free
  return at && [Math.round((at.x / CELL.width) * screen.width), Math.round((at.y / CELL.height) * screen.height)]
}
